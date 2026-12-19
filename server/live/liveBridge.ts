/**
 * @fileoverview WebSocket bridge connecting the browser to Gemini Live API (`/ws/live`).
 *
 * Manages bidirectional real-time audio (16kHz PCM in / 24kHz PCM out) and 1 FPS JPEG
 * video streaming between the student's browser and Gemini Live (`gemini-4-live`).
 * Supports P1 visual `box` coordinates in `logStepObservation`, P4 hint ladder levels,
 * P5 "Teach Guru" role-reversal voice mode, P6 Copy-proof anti-copy observation, and
 * P8 hesitation check-in prompts via `sendContextUpdate`.
 */

import type http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import {
  Behavior,
  InteractionStatus,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';
import { GURU_SERVER_CONFIG } from '../config.ts';
import {
  buildSocraticSystemInstruction,
  extractApiError,
  getApiKey,
  liveAi,
  sanitizeString,
  validateLanguage,
} from '../geminiClient.ts';
import { logFunctionCall, logGenAiCall } from '../logger.ts';
import {
  getClientIpFromIncoming,
  isAllowedOrigin,
  SlidingWindowLimiter,
} from '../middleware/security.ts';

const logStepObservationTool: FunctionDeclaration = {
  name: 'logStepObservation',
  description:
    'Logs an observed handwritten or spoken maths working step on the student notebook so it appears on their live step timeline, optionally pointing a red highlight box at an incorrect line.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      stepNumber: {
        type: Type.INTEGER,
        description: 'Sequential step number (1, 2, 3, ...).',
      },
      stepIndex: {
        type: Type.INTEGER,
        description: '1-based visual line index of the step on the notebook.',
      },
      expressionRead: {
        type: Type.STRING,
        description: 'Exact mathematical expression or working line observed.',
      },
      verdict: {
        type: Type.STRING,
        description: 'One of: correct, mistake, needs_clarity.',
      },
      mistakeType: {
        type: Type.STRING,
        description:
          'Short category of error if mistake (e.g., "Carry-over omission", "Sign flip error", "Arithmetic slip", "Order of operations"), or "None" if correct.',
      },
      hintText: {
        type: Type.STRING,
        description: 'Short Socratic guiding hint without giving the final answer.',
      },
      explainRequired: {
        type: Type.BOOLEAN,
        description: 'True if the student jumped straight to the final answer without showing intermediate working and needs to explain how they got it.',
      },
      box: {
        type: Type.ARRAY,
        items: { type: Type.INTEGER },
        description:
          'Optional bounding box [ymin, xmin, ymax, xmax] normalized 0-1000 around the incorrect line on the current video frame. Include ONLY when verdict is mistake and the wrong line is visible.',
      },
    },
    required: ['stepNumber', 'expressionRead', 'verdict', 'mistakeType', 'hintText'],
  },
};

/**
 * Attaches the `/ws/live` WebSocket upgrade handler to an existing Node HTTP server.
 */
export function attachLiveBridge(httpServer: http.Server): void {
  logFunctionCall('attachLiveBridge', { path: '/ws/live' });
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: GURU_SERVER_CONFIG.rateLimit.maxWsMessageBytes,
  });
  const wsLimiter = new SlidingWindowLimiter(
    GURU_SERVER_CONFIG.rateLimit.windowMs,
    GURU_SERVER_CONFIG.rateLimit.liveConnectionsPerMin
  );
  const activeConnectionsPerIp = new Map<string, number>();

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    if (!reqUrl.startsWith('/ws/live')) {
      return;
    }
    if (!isAllowedOrigin(request)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    const ip = getClientIpFromIncoming(request);
    const rate = wsLimiter.consume(`ws:${ip}`);
    const currentConcurrent = activeConnectionsPerIp.get(ip) || 0;
    if (!rate.allowed || currentConcurrent >= GURU_SERVER_CONFIG.rateLimit.maxConcurrentLivePerIp) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (clientWs: WebSocket, request: http.IncomingMessage) => {
    const clientIp = getClientIpFromIncoming(request);
    activeConnectionsPerIp.set(clientIp, (activeConnectionsPerIp.get(clientIp) || 0) + 1);
    logFunctionCall('ws.connection.opened', { activeForIp: activeConnectionsPerIp.get(clientIp) });
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;
    let mediaFrameLogCounter = 0;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', async (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      if (msg.type === 'start') {
        if (!getApiKey()) {
          sendSafe({
            type: 'error',
            message: 'GEMINI_API_KEY is not configured. Please set it in Settings > Secrets.',
          });
          return;
        }

        const { limits, liveApi, models } = GURU_SERVER_CONFIG;
        const problemStatement = sanitizeString(
          msg.problemStatement,
          limits.maxProblemStatementLength,
          'Solve step by step'
        );
        const topic = sanitizeString(msg.topic, limits.maxTopicLength, 'Maths');
        const classLevel = sanitizeString(msg.classLevel, limits.maxClassLevelLength, 'Class 8');
        const language = validateLanguage(msg.language);
        const hintLevel = Number(msg.hintLevel || 1);
        const copyProofMode = msg.copyProofMode !== false;
        const mode = msg.mode === 'teach' ? 'teach' : 'solve';

        logFunctionCall('liveBridge.startSession', {
          problemStatement,
          topic,
          classLevel,
          language,
          hintLevel,
          copyProofMode,
          mode,
        });

        try {
          if (liveSession) {
            try {
              liveSession.close();
            } catch {
              // ignore previous session close error
            }
            liveSession = null;
          }

          const baseInstruction = buildSocraticSystemInstruction({
            problemStatement,
            topic,
            classLevel,
            language,
            hintLevel,
            copyProofMode,
            mode,
          });

          const modeSpecificExtra =
            mode === 'teach'
              ? 'Begin right away by reading the problem aloud in the selected language and walking through Step 1 and Step 2 with ONE deliberate realistic mistake so the student can catch you and correct you!'
              : 'You are watching live JPEG video frames of the student’s notebook or digital sketchpad at ~1 FPS while listening to their voice. Whenever you see a clearly written new working step or the student explains a step, call `logStepObservation` (with `box` [ymin, xmin, ymax, xmax] 0-1000 only if a step is wrong and visible), and speak a concise Socratic response. Begin by briefly greeting the student in the selected language and inviting them to show or write Step 1.';

          const systemInstruction = `${baseInstruction}\n${modeSpecificExtra}`;

          const liveConfig = {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: liveApi.prebuiltVoiceName },
              },
            },
            thinkingConfig: {
              thinkingLevel: liveApi.thinkingLevel,
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: [{ functionDeclarations: [logStepObservationTool] }],
            systemInstruction,
          };

          liveSession = await liveAi.live.connect({
            model: models.liveTutor,
            config: liveConfig,
            callbacks: {
              onopen: () => {
                sendSafe({ type: 'ready' });
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;

                if (content?.inputTranscription?.text) {
                  sendSafe({
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }

                if (content?.outputTranscription?.text) {
                  logGenAiCall({
                    surface: 'live.connect',
                    model: models.liveTutor,
                    output: { outputTranscript: content.outputTranscription.text },
                  });
                  sendSafe({
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({
                      type: 'audio',
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content?.interrupted) {
                  sendSafe({ type: 'interrupted' });
                }

                if (content?.interactionStatus === InteractionStatus.IN_PROGRESS) {
                  sendSafe({ type: 'status', status: 'thinking' });
                } else if (content?.interactionStatus === InteractionStatus.IDLE) {
                  sendSafe({ type: 'status', status: 'listening' });
                }

                for (const call of message.toolCall?.functionCalls ?? []) {
                  logGenAiCall({
                    surface: 'live.toolCall',
                    model: models.liveTutor,
                    output: { toolName: call.name, args: call.args },
                  });
                  if (call.name === 'logStepObservation' && call.args) {
                    sendSafe({
                      type: 'stepObservation',
                      step: call.args,
                    });
                  }
                  if (liveSession && call.id && call.name) {
                    liveSession.sendToolResponse({
                      functionResponses: [
                        {
                          id: call.id,
                          name: call.name,
                          response: { logged: true },
                        },
                      ],
                    });
                  }
                }
              },
              onerror: (err: unknown) => {
                const { message } = extractApiError(err);
                logGenAiCall({
                  surface: 'live.connect',
                  model: models.liveTutor,
                  error: message,
                });
                sendSafe({ type: 'error', message });
              },
              onclose: () => {
                if (!isClosing) {
                  sendSafe({ type: 'closed' });
                }
              },
            },
          });

          const kickoffPrompt =
            mode === 'teach'
              ? `Let's start Teach Guru mode for: "${problemStatement}". Please greet me in ${language}, solve step by step with one deliberate realistic mistake, and wait for me to catch you!`
              : `Namaste! Main ready hoon problem solve karne ke liye: "${problemStatement}". Please greet me briefly in ${language} and ask me to show Step 1.`;

          logGenAiCall({
            surface: 'live.connect',
            model: models.liveTutor,
            prompt: kickoffPrompt,
            config: liveConfig,
          });

          liveSession.sendRealtimeInput({ text: kickoffPrompt });
        } catch (err) {
          const { message } = extractApiError(err);
          sendSafe({ type: 'error', message });
        }
        return;
      }

      if (!liveSession) return;

      const { liveApi, limits, models } = GURU_SERVER_CONFIG;

      if (msg.type === 'audio' && typeof msg.data === 'string') {
        liveSession.sendRealtimeInput({
          audio: { data: msg.data, mimeType: liveApi.inputAudioMimeType },
        });
      } else if (msg.type === 'video' && typeof msg.data === 'string') {
        mediaFrameLogCounter += 1;
        if (mediaFrameLogCounter % 10 === 1) {
          logGenAiCall({
            surface: 'live.realtimeInput',
            model: models.liveTutor,
            prompt: { videoFrameIndex: mediaFrameLogCounter, data: msg.data },
          });
        }
        liveSession.sendRealtimeInput({
          video: { data: msg.data, mimeType: liveApi.videoFrameMimeType },
        });
      } else if (msg.type === 'text' && typeof msg.text === 'string') {
        const cleanText = sanitizeString(msg.text, 500);
        logGenAiCall({
          surface: 'live.realtimeInput',
          model: models.liveTutor,
          prompt: cleanText,
        });
        liveSession.sendRealtimeInput({ text: cleanText });
      } else if (msg.type === 'context') {
        const problemStatement = sanitizeString(
          msg.problemStatement,
          limits.maxProblemStatementLength,
          'Solve step by step'
        );
        const topic = sanitizeString(msg.topic, limits.maxTopicLength, 'Maths');
        const classLevel = sanitizeString(msg.classLevel, limits.maxClassLevelLength, 'Class 8');
        const language = validateLanguage(msg.language);
        const hintLevel = Number(msg.hintLevel || 1);
        const copyProofMode = msg.copyProofMode !== false;
        const mode = msg.mode === 'teach' ? 'teach' : 'solve';
        const hesitationCheckIn = Boolean(msg.hesitationCheckIn);

        let updatedInstruction = buildSocraticSystemInstruction({
          problemStatement,
          topic,
          classLevel,
          language,
          hintLevel,
          copyProofMode,
          mode,
        });

        if (hesitationCheckIn) {
          updatedInstruction +=
            '\nHESITATION CHECK-IN: The student has paused silently for 20 seconds on the current step. Gently check in right now in 1 short warm sentence (e.g., "Koi dikkat? Kahan atke ho?" in Hinglish/selected language) without giving away any answer.';
        }

        logGenAiCall({
          surface: 'live.realtimeInput',
          model: models.liveTutor,
          config: { systemInstruction: updatedInstruction },
        });
        liveSession.sendContextUpdate({
          systemInstruction: updatedInstruction,
        });

        if (hesitationCheckIn) {
          liveSession.sendRealtimeInput({
            text: `[System note: Student paused for 20 seconds. Please say one warm, short check-in in ${language} like "Koi dikkat? Kahan atke ho?" without revealing any answer.]`,
          });
        }
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      const prev = activeConnectionsPerIp.get(clientIp) || 1;
      if (prev <= 1) activeConnectionsPerIp.delete(clientIp);
      else activeConnectionsPerIp.set(clientIp, prev - 1);

      logFunctionCall('ws.connection.closed', {});
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore
        }
        liveSession = null;
      }
    });
  });
}
