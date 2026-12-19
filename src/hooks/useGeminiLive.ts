/**
 * @fileoverview React hook managing the real-time Gemini Live voice and vision WebSocket session.
 *
 * Captures 16kHz microphone PCM audio, samples 1 FPS JPEG frames from either the live camera
 * or the interactive ruled notebook canvas, plays back 24kHz PCM audio gaplessly, and
 * emits transcripts and structured step observations including P1 `box` highlights,
 * P5 `teach` role-reversal mode, P6 `explainRequired` checks, and P8 hesitation check-ins.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GURU_CLIENT_CONFIG } from '../config/tutorConfig';
import type {
  ClassLevel,
  LiveTranscriptItem,
  MistakeBox,
  StepVerdict,
  TutorLanguage,
  TutorMode,
} from '../types/guru';

export interface LiveStepPayload {
  stepNumber: number;
  stepIndex?: number;
  expressionRead: string;
  verdict: StepVerdict;
  mistakeType: string;
  hintText: string;
  explainRequired?: boolean;
  mistakeBox?: MistakeBox;
}

interface UseGeminiLiveOptions {
  onStepObserved: (step: LiveStepPayload) => void;
  getFrameBase64: () => string | null;
  onStudentActivity?: () => void;
}

function pcmFloatToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToInt16(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

function parseBox(raw: unknown): MistakeBox | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const nums = raw.map((n) => Math.max(0, Math.min(1000, Math.round(Number(n)))));
  if (nums.some((n) => Number.isNaN(n)) || nums[2] <= nums[0] || nums[3] <= nums[1]) {
    return undefined;
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

export function useGeminiLive({ onStepObserved, getFrameBase64, onStudentActivity }: UseGeminiLiveOptions) {
  const [connectionState, setConnectionState] = useState<
    'idle' | 'connecting' | 'connected' | 'error'
  >('idle');
  const [tutorActivity, setTutorActivity] = useState<'listening' | 'thinking' | 'speaking'>(
    'listening'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);
  const [isMicMuted, setIsMicMuted] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const workletBlobUrlRef = useRef<string | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const frameIntervalRef = useRef<number | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const lastStudentSpeechAtRef = useRef<number>(Date.now());

  const isMicMutedRef = useRef(isMicMuted);
  isMicMutedRef.current = isMicMuted;

  const onStepObservedRef = useRef(onStepObserved);
  onStepObservedRef.current = onStepObserved;

  const getFrameBase64Ref = useRef(getFrameBase64);
  getFrameBase64Ref.current = getFrameBase64;

  const onStudentActivityRef = useRef(onStudentActivity);
  onStudentActivityRef.current = onStudentActivity;

  const stopAudioQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const playPcm24kChunk = useCallback((base64Data: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;

    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }

    const int16 = base64ToInt16(base64Data);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const buffer = outCtx.createBuffer(1, float32.length, GURU_CLIENT_CONFIG.liveAudio.outputSampleRate);
    buffer.copyToChannel(float32, 0);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    setTutorActivity('speaking');

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
      if (activeSourcesRef.current.length === 0) {
        setTutorActivity('listening');
      }
    };
  }, []);

  const stopLive = useCallback(() => {
    if (frameIntervalRef.current !== null) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (workletNodeRef.current) {
      try {
        workletNodeRef.current.port.onmessage = null;
        workletNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      workletNodeRef.current = null;
    }
    if (workletBlobUrlRef.current) {
      URL.revokeObjectURL(workletBlobUrlRef.current);
      workletBlobUrlRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    stopAudioQueue();
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setConnectionState('idle');
    setTutorActivity('listening');
  }, [stopAudioQueue]);

  useEffect(() => {
    return () => {
      stopLive();
    };
  }, [stopLive]);

  const appendTranscript = useCallback((speaker: 'student' | 'guru', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    if (speaker === 'student') {
      lastStudentSpeechAtRef.current = Date.now();
      onStudentActivityRef.current?.();
    }
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker && Date.now() - last.timestampMs < 4000) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${clean}`.replace(/\s+/g, ' ').trim(),
          timestampMs: Date.now(),
        };
        return updated.slice(-14);
      }
      return [
        ...prev.slice(-13),
        {
          id: `${speaker}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          speaker,
          text: clean,
          timestampMs: Date.now(),
        },
      ];
    });
  }, []);

  const startLive = useCallback(
    async (params: {
      problemStatement: string;
      topic: string;
      classLevel: ClassLevel;
      language: TutorLanguage;
      hintLevel?: number;
      copyProofMode?: boolean;
      mode?: TutorMode;
    }) => {
      stopLive();
      setErrorMessage(null);
      setTranscripts([]);
      setConnectionState('connecting');

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const { inputSampleRate, outputSampleRate } = GURU_CLIENT_CONFIG.liveAudio;
        const inputCtx = new AudioCtx({ sampleRate: inputSampleRate });
        const outputCtx = new AudioCtx({ sampleRate: outputSampleRate });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: inputSampleRate,
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
        micStreamRef.current = micStream;

        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'start',
              problemStatement: params.problemStatement,
              topic: params.topic,
              classLevel: params.classLevel,
              language: params.language,
              hintLevel: params.hintLevel ?? 1,
              copyProofMode: params.copyProofMode ?? true,
              mode: params.mode === 'teach' ? 'teach' : 'solve',
            })
          );
        };

        ws.onmessage = async (event) => {
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(event.data);
          } catch {
            return;
          }

          if (msg.type === 'ready') {
            setConnectionState('connected');

            const source = inputCtx.createMediaStreamSource(micStream);
            const targetChunkSize = GURU_CLIENT_CONFIG.liveAudio.scriptBufferSize;

            const emitAudioChunk = (channel: Float32Array) => {
              if (isMicMutedRef.current) return;
              if (ws.readyState !== WebSocket.OPEN) return;
              let sumSq = 0;
              for (let i = 0; i < channel.length; i += 16) {
                sumSq += channel[i] * channel[i];
              }
              if (sumSq / Math.max(1, channel.length / 16) > 0.0008) {
                lastStudentSpeechAtRef.current = Date.now();
              }
              const pcm = pcmFloatToBase64(channel);
              ws.send(JSON.stringify({ type: 'audio', data: pcm }));
            };

            let attachedWorklet = false;
            if (typeof inputCtx.audioWorklet?.addModule === 'function') {
              try {
                const processorCode = `
                  class GuruPcmCaptureProcessor extends AudioWorkletProcessor {
                    constructor(options) {
                      super();
                      this.chunkSize = (options.processorOptions && options.processorOptions.chunkSize) || 4096;
                      this.buffer = new Float32Array(this.chunkSize);
                      this.offset = 0;
                    }
                    process(inputs) {
                      const input = inputs[0];
                      if (!input || !input[0]) return true;
                      const samples = input[0];
                      let i = 0;
                      while (i < samples.length) {
                        const remaining = this.chunkSize - this.offset;
                        const take = Math.min(remaining, samples.length - i);
                        this.buffer.set(samples.subarray(i, i + take), this.offset);
                        this.offset += take;
                        i += take;
                        if (this.offset >= this.chunkSize) {
                          const out = new Float32Array(this.buffer);
                          this.port.postMessage(out, [out.buffer]);
                          this.offset = 0;
                        }
                      }
                      return true;
                    }
                  }
                  registerProcessor('guru-pcm-capture', GuruPcmCaptureProcessor);
                `;
                const blob = new Blob([processorCode], { type: 'application/javascript' });
                const blobUrl = URL.createObjectURL(blob);
                workletBlobUrlRef.current = blobUrl;
                await inputCtx.audioWorklet.addModule(blobUrl);

                const workletNode = new AudioWorkletNode(inputCtx, 'guru-pcm-capture', {
                  numberOfInputs: 1,
                  numberOfOutputs: 0,
                  channelCount: 1,
                  processorOptions: { chunkSize: targetChunkSize },
                });
                workletNode.port.onmessage = (ev: MessageEvent<Float32Array>) => {
                  if (ev.data instanceof Float32Array) {
                    emitAudioChunk(ev.data);
                  }
                };
                workletNodeRef.current = workletNode;
                source.connect(workletNode);
                attachedWorklet = true;
              } catch {
                attachedWorklet = false;
              }
            }

            if (!attachedWorklet) {
              const processor = inputCtx.createScriptProcessor(targetChunkSize, 1, 1);
              processorRef.current = processor;
              source.connect(processor);
              processor.connect(inputCtx.destination);
              processor.onaudioprocess = (e) => {
                emitAudioChunk(e.inputBuffer.getChannelData(0));
              };
            }

            frameIntervalRef.current = window.setInterval(() => {
              if (ws.readyState !== WebSocket.OPEN) return;
              const base64Frame = getFrameBase64Ref.current();
              if (base64Frame) {
                ws.send(JSON.stringify({ type: 'video', data: base64Frame }));
              }
            }, GURU_CLIENT_CONFIG.liveAudio.videoFrameIntervalMs);
          } else if (msg.type === 'audio' && typeof msg.data === 'string') {
            playPcm24kChunk(msg.data);
          } else if (msg.type === 'interrupted') {
            stopAudioQueue();
            setTutorActivity('listening');
          } else if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
            appendTranscript('student', msg.text);
          } else if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
            appendTranscript('guru', msg.text);
          } else if (msg.type === 'status') {
            setTutorActivity(msg.status === 'thinking' ? 'thinking' : 'listening');
          } else if (msg.type === 'stepObservation' && msg.step && typeof msg.step === 'object') {
            const raw = msg.step as Record<string, unknown>;
            const verdict: StepVerdict =
              raw.verdict === 'mistake' || raw.verdict === 'needs_clarity'
                ? raw.verdict
                : 'correct';
            onStepObservedRef.current({
              stepNumber: Number(raw.stepNumber || 1),
              stepIndex: Number(raw.stepIndex || raw.stepNumber || 1),
              expressionRead: String(raw.expressionRead || 'Working line'),
              verdict,
              mistakeType: String(raw.mistakeType || 'None'),
              hintText: String(raw.hintText || 'Keep checking each step carefully.'),
              explainRequired: Boolean(raw.explainRequired),
              mistakeBox: verdict === 'mistake' ? parseBox(raw.box) : undefined,
            });
          } else if (msg.type === 'error') {
            setErrorMessage(String(msg.message || 'Live tutoring connection error.'));
            setConnectionState('error');
          } else if (msg.type === 'closed') {
            setConnectionState('idle');
          }
        };

        ws.onerror = () => {
          setErrorMessage('WebSocket connection to Guru Live failed.');
          setConnectionState('error');
        };

        ws.onclose = () => {
          if (frameIntervalRef.current !== null) {
            window.clearInterval(frameIntervalRef.current);
            frameIntervalRef.current = null;
          }
          setConnectionState((prev) => (prev === 'error' ? 'error' : 'idle'));
        };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Microphone permission is needed for Live Voice tutoring.';
        setErrorMessage(message);
        setConnectionState('error');
      }
    },
    [appendTranscript, playPcm24kChunk, stopAudioQueue, stopLive]
  );

  const sendLiveText = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
      appendTranscript('student', clean);
    },
    [appendTranscript]
  );

  const sendContextUpdate = useCallback(
    (params: {
      problemStatement: string;
      topic: string;
      classLevel: ClassLevel;
      language: TutorLanguage;
      hintLevel?: number;
      copyProofMode?: boolean;
      mode?: TutorMode;
      hesitationCheckIn?: boolean;
    }) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      wsRef.current.send(
        JSON.stringify({
          type: 'context',
          problemStatement: params.problemStatement,
          topic: params.topic,
          classLevel: params.classLevel,
          language: params.language,
          hintLevel: params.hintLevel ?? 1,
          copyProofMode: params.copyProofMode ?? true,
          mode: params.mode === 'teach' ? 'teach' : 'solve',
          hesitationCheckIn: Boolean(params.hesitationCheckIn),
        })
      );
    },
    []
  );

  const isStudentSpeakingRecently = useCallback(
    (windowMs = 4000) => Date.now() - lastStudentSpeechAtRef.current < windowMs,
    []
  );

  return {
    connectionState,
    tutorActivity,
    errorMessage,
    transcripts,
    isMicMuted,
    setIsMicMuted,
    startLive,
    stopLive,
    sendLiveText,
    sendContextUpdate,
    isStudentSpeakingRecently,
  };
}
