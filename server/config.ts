/**
 * @fileoverview Centralized configuration for the Guru AI Maths Tutor backend.
 *
 * This module groups all configurable items—such as Gemini model identifiers,
 * Live API audio/video parameters, TTS model/voice settings, thinking levels,
 * anti-copy step gap thresholds, retry settings, rate-limiting & HTTP security
 * bounds, and supported Indian school class levels and languages—in a single place.
 */

import { ThinkingLevel } from '@google/genai';

export type TutorLanguage = 'Hinglish' | 'Hindi' | 'English' | 'Tamil';

export const GURU_SERVER_CONFIG = {
  server: {
    defaultPort: 3000,
    jsonBodyLimit: '14mb',
    userAgent: 'aistudio-build',
    keepAliveTimeoutMs: 65_000,
    headersTimeoutMs: 66_000,
    requestTimeoutMs: 120_000,
  },
  rateLimit: {
    windowMs: 60_000,
    standardMaxRequests: 60,
    heavyMaxRequests: 20,
    liveConnectionsPerMin: 15,
    maxConcurrentLivePerIp: 4,
    maxWsMessageBytes: 256 * 1024,
  },
  models: {
    multimodalReasoning: 'gemini-4-hydrogen',
    liveTutor: 'gemini-4-live',
    tts: 'gemini-3.8-flash-lite-tts',
  },
  liveApi: {
    apiVersion: 'v1beta' as const,
    prebuiltVoiceName: 'Puck',
    thinkingLevel: ThinkingLevel.LOW,
    inputAudioMimeType: 'audio/pcm;rate=16000',
    videoFrameMimeType: 'image/jpeg',
  },
  ttsApi: {
    apiVersion: 'v1beta' as const,
    defaultVoiceName: 'Kore',
    defaultParentLanguageCode: 'hi-IN',
  },
  thinkingLevels: {
    stepAnalysis: 'medium' as const,
    quickHint: 'low' as const,
    weakSpotReport: 'medium' as const,
    twinGeneration: 'low' as const,
    teachGeneration: 'medium' as const,
    textbookImport: 'low' as const,
    dailyRevision: 'low' as const,
    testPaperCheck: 'medium' as const,
  },
  pedagogy: {
    antiCopyMinStepGap: 2,
    twinTokenTtlMs: 60 * 60 * 1000,
    teachTokenTtlMs: 60 * 60 * 1000,
    maxHintLevel: 3,
  },
  testPaper: {
    maxPages: 4,
    maxTwinDrills: 3,
  },
  retry: {
    maxAttempts: 3,
    initialDelayMs: 600,
    backoffMultiplier: 2,
    retryableStatusCodes: [429, 503],
  },
  limits: {
    maxImageBase64Length: 8_000_000,
    maxPdfBase64Length: 9_000_000,
    maxTokenLength: 4000,
    maxProblemStatementLength: 1000,
    maxProblemTitleLength: 200,
    maxTopicLength: 80,
    maxClassLevelLength: 20,
    maxQuestionLength: 600,
    maxStudentNoteLength: 400,
    maxExplanationLength: 800,
    maxPreviousStepsContext: 8,
    maxReportStepsTrace: 30,
  },
  supportedLanguages: ['Hinglish', 'Hindi', 'English', 'Tamil'] as readonly TutorLanguage[],
  supportedClassLevels: ['Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'] as const,
};
