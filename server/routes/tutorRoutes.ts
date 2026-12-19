/**
 * @fileoverview Express REST API routes for Guru tutoring, Twin problems, Teach Guru,
 * anti-copy explanations, Parent Voice Notes, textbook snap import, and daily revision.
 */

import { Router, type Request, type Response } from 'express';
import { GURU_SERVER_CONFIG } from '../config.ts';
import { extractApiError, getApiKey, sanitizeString, validateLanguage } from '../geminiClient.ts';
import { logFunctionCall } from '../logger.ts';
import { createIpRateLimiter } from '../middleware/security.ts';
import {
  analyzeStepWithGemini,
  askHintWithGemini,
  checkTeachFixWithGemini,
  checkTestPaperWithGemini,
  generateDailyRevisionWithGemini,
  generateParentVoiceNoteWithGemini,
  generateTeachProblemWithGemini,
  generateTwinProblemWithGemini,
  generateWeakSpotReportWithGemini,
  importTextbookProblemsWithGemini,
  verifyExplanationWithGemini,
  verifyTwinSolutionWithGemini,
} from '../services/tutorService.ts';

function ensureKeyOr503(res: Response): boolean {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
    });
    return false;
  }
  return true;
}

/**
 * Registers Guru's REST API routes on an Express router mounted at `/api`.
 */
export function createTutorRouter(): Router {
  logFunctionCall('createTutorRouter', {});
  const router = Router();
  const standardLimiter = createIpRateLimiter(
    GURU_SERVER_CONFIG.rateLimit.standardMaxRequests,
    'tutor-std'
  );
  const heavyLimiter = createIpRateLimiter(
    GURU_SERVER_CONFIG.rateLimit.heavyMaxRequests,
    'tutor-heavy'
  );

  router.use('/tutor', standardLimiter);

  router.get('/health', (_req: Request, res: Response) => {
    logFunctionCall('GET /api/health', {});
    res.json({ ok: true, hasApiKey: Boolean(getApiKey()) });
  });

  // P1 + P2 + P6: Analyze handwritten/camera step with mistakeBox & anti-copy check
  router.post('/tutor/analyze-step', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const { limits } = GURU_SERVER_CONFIG;
    const imageBase64 = sanitizeString(body.imageBase64, limits.maxImageBase64Length);
    const problemStatement = sanitizeString(body.problemStatement, limits.maxProblemStatementLength);

    logFunctionCall('POST /api/tutor/analyze-step', {
      problemStatement,
      language: validateLanguage(body.language),
      copyProofMode: body.copyProofMode !== false,
      hintLevel: Number(body.hintLevel || 1),
      imageBase64Length: imageBase64.length,
    });

    if (!ensureKeyOr503(res)) return;
    if (!imageBase64 || !problemStatement) {
      res.status(400).json({ error: 'Both imageBase64 and problemStatement are required.' });
      return;
    }

    try {
      const result = await analyzeStepWithGemini({
        imageBase64,
        mimeType: body.mimeType,
        problemStatement,
        topic: body.topic,
        classLevel: body.classLevel,
        language: body.language,
        studentNote: body.studentNote,
        previousSteps: body.previousSteps,
        copyProofMode: body.copyProofMode,
        hintLevel: body.hintLevel,
        twinToken: body.twinToken,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P4: Socratic Hint / Hint Ladder L1-L3
  router.post('/tutor/ask-hint', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const { limits } = GURU_SERVER_CONFIG;
    const question = sanitizeString(body.question, limits.maxQuestionLength);
    const problemStatement = sanitizeString(body.problemStatement, limits.maxProblemStatementLength);

    logFunctionCall('POST /api/tutor/ask-hint', {
      question,
      problemStatement,
      hintLevel: Number(body.hintLevel || 1),
      language: validateLanguage(body.language),
    });

    if (!ensureKeyOr503(res)) return;
    if (!question || !problemStatement) {
      res.status(400).json({ error: 'Both question and problemStatement are required.' });
      return;
    }

    try {
      const result = await askHintWithGemini({
        question,
        problemStatement,
        topic: body.topic,
        classLevel: body.classLevel,
        language: body.language,
        hintLevel: body.hintLevel,
        previousSteps: body.previousSteps,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P2: Generate Twin Problem (expectedAnswer stored server-side only)
  router.post('/tutor/twin-problem', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const originalProblem = sanitizeString(body.originalProblem, GURU_SERVER_CONFIG.limits.maxProblemStatementLength);
    const mistakeCategory = sanitizeString(body.mistakeCategory, 120);

    logFunctionCall('POST /api/tutor/twin-problem', {
      originalProblem,
      mistakeCategory,
      classLevel: body.classLevel,
      language: validateLanguage(body.language),
    });

    if (!ensureKeyOr503(res)) return;
    if (!originalProblem) {
      res.status(400).json({ error: 'originalProblem is required.' });
      return;
    }

    try {
      const result = await generateTwinProblemWithGemini({
        originalProblem,
        mistakeCategory,
        topic: body.topic,
        classLevel: body.classLevel,
        language: body.language,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P2: Verify student attempt on Twin Problem against server-side expectedAnswer
  router.post('/tutor/verify-twin', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const twinToken = sanitizeString(body.twinToken, GURU_SERVER_CONFIG.limits.maxTokenLength);
    const studentAttempt = sanitizeString(body.studentAttempt, 400);

    logFunctionCall('POST /api/tutor/verify-twin', { hasTwinToken: Boolean(twinToken), studentAttempt });

    if (!ensureKeyOr503(res)) return;
    if (!twinToken || !studentAttempt) {
      res.status(400).json({ error: 'twinToken and studentAttempt are required.' });
      return;
    }

    try {
      const result = await verifyTwinSolutionWithGemini({
        twinToken,
        studentAttempt,
        language: body.language,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P3 + P4 + P5 + P6: Weak-Spot Report with CBSE step-marks & independence score
  router.post('/tutor/weak-spot-report', heavyLimiter, async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const { limits } = GURU_SERVER_CONFIG;
    const problemStatement = sanitizeString(body.problemStatement, limits.maxProblemStatementLength);

    logFunctionCall('POST /api/tutor/weak-spot-report', {
      problemTitle: sanitizeString(body.problemTitle, limits.maxProblemTitleLength),
      classLevel: body.classLevel,
      language: validateLanguage(body.language),
      stepsCount: Array.isArray(body.steps) ? body.steps.length : 0,
    });

    if (!ensureKeyOr503(res)) return;
    if (!problemStatement) {
      res.status(400).json({ error: 'problemStatement is required.' });
      return;
    }

    try {
      const result = await generateWeakSpotReportWithGemini({
        problemTitle: body.problemTitle,
        problemStatement,
        topic: body.topic,
        classLevel: body.classLevel,
        language: body.language,
        steps: body.steps,
        markingScheme: body.markingScheme,
        independenceScore: body.independenceScore,
        hintsUsedByLevel: body.hintsUsedByLevel,
        teachSummary: body.teachSummary,
        copyProofSummary: body.copyProofSummary,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P5: Start Teach Guru role-reversal exercise
  router.post('/tutor/teach-guru/start', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const problemStatement = sanitizeString(
      body.problemStatement,
      GURU_SERVER_CONFIG.limits.maxProblemStatementLength
    );

    logFunctionCall('POST /api/tutor/teach-guru/start', {
      problemStatement,
      classLevel: body.classLevel,
      language: validateLanguage(body.language),
    });

    if (!ensureKeyOr503(res)) return;
    if (!problemStatement) {
      res.status(400).json({ error: 'problemStatement is required.' });
      return;
    }

    try {
      const result = await generateTeachProblemWithGemini({
        problemTitle: body.problemTitle || 'Maths Practice',
        problemStatement,
        topic: body.topic || 'General Maths',
        classLevel: body.classLevel || 'Class 8',
        language: body.language,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P5: Verify student's Teach Guru fix
  router.post('/tutor/teach-guru/check', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const teachToken = sanitizeString(body.teachToken, GURU_SERVER_CONFIG.limits.maxTokenLength);
    const explanation = sanitizeString(body.explanation, GURU_SERVER_CONFIG.limits.maxExplanationLength);

    logFunctionCall('POST /api/tutor/teach-guru/check', {
      hasTeachToken: Boolean(teachToken),
      chosenStepNumber: Number(body.chosenStepNumber || 1),
    });

    if (!ensureKeyOr503(res)) return;
    if (!teachToken || !explanation) {
      res.status(400).json({ error: 'teachToken and explanation are required.' });
      return;
    }

    try {
      const result = await checkTeachFixWithGemini({
        teachToken,
        chosenStepNumber: body.chosenStepNumber,
        explanation,
        language: body.language,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P6: Explain-Your-Step copy-proof verification
  router.post('/tutor/verify-explanation', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const problemStatement = sanitizeString(
      body.problemStatement,
      GURU_SERVER_CONFIG.limits.maxProblemStatementLength
    );
    const expressionRead = sanitizeString(body.expressionRead, 400);
    const explanation = sanitizeString(body.explanation, GURU_SERVER_CONFIG.limits.maxExplanationLength);

    logFunctionCall('POST /api/tutor/verify-explanation', {
      problemStatement,
      expressionRead,
    });

    if (!ensureKeyOr503(res)) return;
    if (!problemStatement || !explanation) {
      res.status(400).json({ error: 'problemStatement and explanation are required.' });
      return;
    }

    try {
      const result = await verifyExplanationWithGemini({
        problemStatement,
        expressionRead,
        explanation,
        classLevel: body.classLevel,
        language: body.language,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P7: Parent Voice Note (Hindi / selected language WAV audio via Gemini TTS)
  router.post('/tutor/parent-voice-note', heavyLimiter, async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const summaryForParentTeacher = sanitizeString(body.summaryForParentTeacher, 900);

    logFunctionCall('POST /api/tutor/parent-voice-note', {
      problemTitle: sanitizeString(body.problemTitle, 200),
      language: validateLanguage(body.language || 'Hindi'),
    });

    if (!ensureKeyOr503(res)) return;
    if (!summaryForParentTeacher) {
      res.status(400).json({ error: 'summaryForParentTeacher is required.' });
      return;
    }

    try {
      const result = await generateParentVoiceNoteWithGemini({
        summaryForParentTeacher,
        problemTitle: body.problemTitle || 'Maths Session',
        topic: body.topic || 'Maths',
        classLevel: body.classLevel || 'Class 8',
        accuracyScore: Number(body.accuracyScore ?? 80),
        independenceScore: body.independenceScore,
        stepMarks: body.stepMarks,
        language: body.language || 'Hindi',
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P9: Textbook snap import
  router.post('/tutor/textbook-import', heavyLimiter, async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const imageBase64 = sanitizeString(body.imageBase64, GURU_SERVER_CONFIG.limits.maxImageBase64Length);

    logFunctionCall('POST /api/tutor/textbook-import', {
      classLevel: body.classLevel,
      imageBase64Length: imageBase64.length,
    });

    if (!ensureKeyOr503(res)) return;
    if (!imageBase64) {
      res.status(400).json({ error: 'imageBase64 is required.' });
      return;
    }

    try {
      const result = await importTextbookProblemsWithGemini({
        imageBase64,
        mimeType: body.mimeType,
        classLevel: body.classLevel,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // P9: Daily revision ("Today's 3")
  router.post('/tutor/daily-revision', heavyLimiter, async (req: Request, res: Response) => {
    const body = req.body ?? {};
    logFunctionCall('POST /api/tutor/daily-revision', {
      classLevel: body.classLevel,
      mistakesCount: Array.isArray(body.recurringMistakes) ? body.recurringMistakes.length : 0,
    });

    if (!ensureKeyOr503(res)) return;

    try {
      const result = await generateDailyRevisionWithGemini({
        classLevel: body.classLevel || 'Class 8',
        recurringMistakes: body.recurringMistakes || [],
        topics: body.topics || [],
        language: body.language,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // C1: Full Test-Paper Check (1-4 photos or PDF)
  router.post('/tutor/check-test-paper', heavyLimiter, async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const { limits, testPaper } = GURU_SERVER_CONFIG;
    const rawPages = Array.isArray(body.pages) ? body.pages.slice(0, testPaper.maxPages) : [];

    const pages: { mimeType: string; dataBase64: string; name?: string }[] = [];
    for (const p of rawPages) {
      if (!p || typeof p !== 'object') continue;
      const item = p as Record<string, unknown>;
      const mimeType = sanitizeString(item.mimeType, 60, 'image/jpeg');
      const maxLen =
        mimeType === 'application/pdf' ? limits.maxPdfBase64Length : limits.maxImageBase64Length;
      const dataBase64 = sanitizeString(item.dataBase64, maxLen);
      if (dataBase64) {
        pages.push({
          mimeType,
          dataBase64,
          name: sanitizeString(item.name, 120),
        });
      }
    }

    logFunctionCall('POST /api/tutor/check-test-paper', {
      classLevel: body.classLevel,
      language: validateLanguage(body.language),
      pageCount: pages.length,
    });

    if (!ensureKeyOr503(res)) return;
    if (pages.length === 0) {
      res.status(400).json({ error: 'Upload 1 to 4 test-paper images or a PDF document.' });
      return;
    }

    try {
      const result = await checkTestPaperWithGemini({
        pages,
        classLevel: body.classLevel,
        language: body.language,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  return router;
}
