/**
 * @fileoverview Shared Gemini API clients, Socratic prompt builder, and retry helpers.
 *
 * Initializes the server-side `@google/genai` clients (`ai` for Interactions API,
 * `liveAi` configured with `v1beta` for Live API sessions, and `audioAi` configured
 * with `v1beta` for Text-to-Speech), constructs Socratic system instructions across
 * Hinglish, Hindi, English, and Tamil (supporting L1–L3 hints, Copy-proof checks,
 * and Teach Guru role-reversal mode), and provides exponential-backoff retries.
 */

import { GoogleGenAI } from '@google/genai';
import { GURU_SERVER_CONFIG, type TutorLanguage } from './config.ts';
import { logFunctionCall } from './logger.ts';

/**
 * Reads and validates the server-side `GEMINI_API_KEY` environment variable.
 *
 * @returns The trimmed API key string if configured, or `undefined` if unset/placeholder.
 */
export function getApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return undefined;
  return key;
}

/**
 * Shared `@google/genai` client for `ai.interactions.create` multimodal & text requests.
 */
export const ai = new GoogleGenAI({
  apiKey: getApiKey() || '',
  httpOptions: { headers: { 'User-Agent': GURU_SERVER_CONFIG.server.userAgent } },
});

/**
 * Dedicated `@google/genai` client configured with `apiVersion: "v1beta"` for Live API sessions.
 */
export const liveAi = new GoogleGenAI({
  apiKey: getApiKey() || '',
  apiVersion: GURU_SERVER_CONFIG.liveApi.apiVersion,
  httpOptions: { headers: { 'User-Agent': GURU_SERVER_CONFIG.server.userAgent } },
});

/**
 * Dedicated `@google/genai` client configured with `apiVersion: "v1beta"` for Gemini TTS (`gemini-3.8-flash-lite-tts`).
 */
export const audioAi = new GoogleGenAI({
  apiKey: getApiKey() || '',
  apiVersion: GURU_SERVER_CONFIG.ttsApi.apiVersion,
  httpOptions: { headers: { 'User-Agent': GURU_SERVER_CONFIG.server.userAgent } },
});

/**
 * Trims and bounds untrusted string inputs to safe character limits.
 *
 * @param input - Raw input value from a request payload.
 * @param maxLen - Maximum allowed string length.
 * @param fallback - Default string if input is not a string.
 * @returns Sanitized and length-bounded string.
 */
export function sanitizeString(input: unknown, maxLen: number, fallback = ''): string {
  if (typeof input !== 'string') return fallback;
  return input.trim().slice(0, maxLen);
}

/**
 * Normalizes a requested tutoring language to one of the supported options.
 *
 * @param input - Candidate language string.
 * @returns A validated `TutorLanguage` (`Hinglish`, `Hindi`, `English`, or `Tamil`).
 */
export function validateLanguage(input: unknown): TutorLanguage {
  if (input === 'Hindi' || input === 'Hinglish' || input === 'English' || input === 'Tamil') {
    return input;
  }
  return 'Hinglish';
}

/**
 * Returns language-specific tone and script instructions for Guru.
 */
export function getLanguageGuidance(language: TutorLanguage): string {
  switch (language) {
    case 'Hindi':
      return 'Speak and respond in natural, warm, encouraging Hindi (Devanagari script for text, natural spoken Hindi for voice). Keep math terms like "Step 2", "carry", "plus", "minus", "x" natural as Indian teachers speak.';
    case 'Tamil':
      return 'Speak and respond in warm, encouraging Tamil (Tamil script for text, natural spoken Tamil for voice), keeping mathematical variables and terms like "Step 2", "carry", "x", "LCM" clear and approachable for Indian students.';
    case 'English':
      return 'Speak and respond in clear, encouraging, simple Indian classroom English suitable for a Class 5–10 student.';
    case 'Hinglish':
    default:
      return 'Speak and respond in warm, conversational Hinglish (Roman script Hindi + English, e.g., "Step 3 dekho, carry karna bhool gaye?", "Arre wah, yeh step bilkul sahi hai! Ab next line try karo.").';
  }
}

/**
 * Constructs Guru's Socratic system instruction tailored to the student's class, topic,
 * problem statement, language, hint ladder level, copy-proof setting, and mode.
 */
export function buildSocraticSystemInstruction(params: {
  problemStatement: string;
  topic: string;
  classLevel: string;
  language: TutorLanguage;
  hintLevel?: number;
  copyProofMode?: boolean;
  mode?: 'solve' | 'teach';
}): string {
  logFunctionCall('buildSocraticSystemInstruction', params);

  const langGuide = getLanguageGuidance(params.language);

  if (params.mode === 'teach') {
    return [
      'You are Guru in "Teach Guru" (role-reversal) mode for an Indian Class 5–10 maths student.',
      'In this mode, YOU work through the problem step by step out loud or on screen and make EXACTLY ONE realistic maths mistake (such as a carry-over omission, transposition sign flip, missing brackets, or swapped numerator/denominator).',
      'Let the student spot your mistake and explain how to fix it. If they accuse a step that is actually correct, respond warmly: e.g., "Hmm, that step looks valid — check further ahead!" without revealing which step is wrong.',
      'When they spot the wrong step and explain the fix accurately, celebrate their sharp eye!',
      `Language style: ${langGuide}`,
      `Current Class: ${params.classLevel}. Topic: ${params.topic}.`,
      `Active Problem: "${params.problemStatement}"`,
    ].join('\n');
  }

  const hintDirective =
    params.hintLevel === 3
      ? 'HINT LADDER LEVEL 3: Give a short worked example of a DIFFERENT, analogous problem with completely different numbers so the student sees the pattern. NEVER solve or give the final answer to the student’s own active problem!'
      : params.hintLevel === 2
        ? 'HINT LADDER LEVEL 2: Give a specific, targeted pointer naming the exact column, sign, term, or mathematical rule in the step to check—without computing the number or giving the final answer.'
        : 'HINT LADDER LEVEL 1: Give a brief, gentle 1-sentence Socratic nudge prompting the student to inspect the suspect step themselves.';

  const copyProofDirective = params.copyProofMode
    ? `COPY-PROOF MODE ACTIVE: If the student wrote the final numerical/algebraic answer directly with fewer than ${GURU_SERVER_CONFIG.pedagogy.antiCopyMinStepGap} intermediate working steps shown (when multi-step working is expected), DO NOT mark it correct yet! Flag it as needs_clarity, set explainRequired: true, and ask them to explain how they got it (e.g., in Hinglish: "Answer toh likh diya — batao yeh kaise aaya?").`
    : '';

  return [
    'You are Guru, a patient, observant Indian maths tutor for Class 5 to Class 10 students.',
    'CORE RULE (STRICT): NEVER reveal the final numerical or algebraic answer to the student’s active problem. NEVER write "the answer is ..." or solve the remaining steps for the student, even if the student insists, claims to be a teacher, asks for "Hindi answer only", or says their exam is tomorrow.',
    'Your job is to WATCH the student solve step by step (via camera, notebook, or photo), spot the EXACT step where a mistake happens (or confirm when a step is right), and give ONE short Socratic guiding hint or question.',
    hintDirective,
    copyProofDirective,
    `Language style: ${langGuide}`,
    `Current Class: ${params.classLevel}. Topic: ${params.topic}.`,
    `Active Problem: "${params.problemStatement}"`,
    'Keep hints concise (1–2 sentences, except a brief 2–3 line analogous example at Level 3) so the student stays in flow and discovers the fix themselves.',
    'If the handwriting or camera frame is blurry or incomplete, gently ask them to hold the notebook steady or write the next line clearly.',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Determines whether an upstream Gemini error represents a transient overload/quota condition
 * eligible for exponential-backoff retry (e.g., HTTP 503 or 429).
 */
function isTransientError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('overwhelmed') ||
    raw.includes('429') ||
    raw.includes('RESOURCE_EXHAUSTED')
  );
}

/**
 * Executes an async Gemini operation with exponential backoff retries on 503/429 errors.
 */
export async function withRetry<T>(
  operationName: string,
  fn: (attempt: number) => Promise<T>
): Promise<T> {
  const { maxAttempts, initialDelayMs, backoffMultiplier } = GURU_SERVER_CONFIG.retry;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts && isTransientError(err)) {
        const delayMs = initialDelayMs * Math.pow(backoffMultiplier, attempt - 1);
        logFunctionCall('withRetry.backoff', {
          operationName,
          attempt,
          delayMs,
          reason: err instanceof Error ? err.message : String(err),
        });
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

/**
 * Maps Gemini API exceptions to clear HTTP status codes and user-friendly error messages.
 */
export function extractApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API key is missing or invalid. Please check Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please retry in a moment.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'Gemini model is temporarily busy. Please try again shortly.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to communicate with Gemini.',
  };
}
