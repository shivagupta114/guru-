/**
 * @fileoverview Centralized client-side configuration for the Guru AI Maths Tutor UI.
 *
 * Groups all configurable browser constants—audio sample rates, live video frame
 * interval, hesitation check-in threshold, visual mistake highlight duration,
 * ruled notebook canvas geometry, pen palette, class levels, languages, and
 * Firestore query bounds—in one shared location.
 */

import type { ClassLevel, TutorLanguage } from '../types/guru';

export const GURU_CLIENT_CONFIG = {
  classLevels: ['Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'] as readonly ClassLevel[],
  languages: ['Hinglish', 'Hindi', 'English', 'Tamil'] as readonly TutorLanguage[],
  liveAudio: {
    inputSampleRate: 16000,
    outputSampleRate: 24000,
    scriptBufferSize: 4096,
    videoFrameIntervalMs: 1000,
    videoCaptureWidth: 640,
    videoJpegQuality: 0.8,
  },
  highlights: {
    fadeDurationMs: 6000,
    pulsePeriodMs: 1200,
  },
  hesitation: {
    idleThresholdMs: 20000,
    pollIntervalMs: 2000,
  },
  pedagogy: {
    maxHintLevel: 3,
    defaultCopyProofMode: true,
    dailyRevisionCount: 3,
  },
  testPaper: {
    maxPages: 4,
    maxImageWidthPx: 1400,
    imageJpegQuality: 0.82,
    maxPdfBytes: 6 * 1024 * 1024,
  },
  notebook: {
    canvasWidth: 880,
    canvasHeight: 440,
    lineSpacing: 38,
    marginX: 62,
    penColors: [
      { id: 'ink', label: 'Ink', hex: '#0F172A' },
      { id: 'blue', label: 'Blue Pen', hex: '#1D4ED8' },
      { id: 'amber', label: 'Highlight', hex: '#D97706' },
    ],
  },
  firestore: {
    maxSessionsFetched: 25,
    maxStepsFetched: 50,
    maxReportsFetched: 25,
  },
};
