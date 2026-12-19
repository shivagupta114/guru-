/**
 * @fileoverview Core Gemini AI service functions for Guru's REST routes and evaluation harness.
 *
 * Encapsulates all `@google/genai` SDK calls (`ai.interactions.create` and `audioAi.interactions.create`)
 * using centralized config (`GURU_SERVER_CONFIG`), `withRetry()` exponential backoff, strict JSON
 * schemas, `store: false`, and sanitized `logGenAiCall()` logging. Also maintains ephemeral
 * server-side stores for Twin Problem `expectedAnswer` values and Teach Guru deliberate mistakes.
 */

import { GURU_SERVER_CONFIG, type TutorLanguage } from '../config.ts';
import {
  ai,
  audioAi,
  buildSocraticSystemInstruction,
  getLanguageGuidance,
  sanitizeString,
  validateLanguage,
  withRetry,
} from '../geminiClient.ts';
import { logFunctionCall, logGenAiCall } from '../logger.ts';
import { sealTokenPayload, unsealTokenPayload } from './tokenCrypto.ts';

interface StoredTwinRecord {
  expectedAnswer: string;
  problemStatement: string;
  targetsMistake: string;
}

interface StoredTeachRecord {
  problemStatement: string;
  mistakeStepNumber: number;
  mistakeCategory: string;
  correctFixSummary: string;
  steps: { stepNumber: number; expression: string; note: string }[];
}

function normalizeMistakeBox(raw: unknown): [number, number, number, number] | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const nums = raw.map((n) => Math.max(0, Math.min(1000, Math.round(Number(n)))));
  if (nums.some((n) => Number.isNaN(n))) return undefined;
  const [ymin, xmin, ymax, xmax] = nums;
  if (ymax <= ymin || xmax <= xmin) return undefined;
  return [ymin, xmin, ymax, xmax];
}

function buildJsonSchemaConfig(schema: Record<string, unknown>) {
  return {
    type: 'text' as const,
    mime_type: 'application/json',
    schema,
  };
}

/**
 * Evaluates a handwritten notebook or camera image step-by-step (P1 visual highlight,
 * P2 twin completion check, P6 Copy-proof anti-copy check).
 */
export async function analyzeStepWithGemini(params: {
  imageBase64: string;
  mimeType?: string;
  problemStatement: string;
  topic?: string;
  classLevel?: string;
  language?: TutorLanguage;
  studentNote?: string;
  previousSteps?: { stepNumber?: number; expressionRead?: string; verdict?: string }[];
  copyProofMode?: boolean;
  hintLevel?: number;
  twinToken?: string;
}) {
  const { limits, models, thinkingLevels, pedagogy } = GURU_SERVER_CONFIG;
  const cleanBase64 = sanitizeString(params.imageBase64, limits.maxImageBase64Length).replace(
    /^data:image\/\w+;base64,/,
    ''
  );
  const allowedMime =
    params.mimeType === 'image/png' || params.mimeType === 'image/jpeg' || params.mimeType === 'image/webp'
      ? params.mimeType
      : 'image/jpeg';
  const problemStatement = sanitizeString(params.problemStatement, limits.maxProblemStatementLength);
  const topic = sanitizeString(params.topic, limits.maxTopicLength, 'General Maths');
  const classLevel = sanitizeString(params.classLevel, limits.maxClassLevelLength, 'Class 8');
  const language = validateLanguage(params.language);
  const studentNote = sanitizeString(params.studentNote, limits.maxStudentNoteLength);
  const copyProofMode = params.copyProofMode !== false;
  const hintLevel = Math.max(1, Math.min(pedagogy.maxHintLevel, Number(params.hintLevel || 1)));
  const previousSteps = Array.isArray(params.previousSteps)
    ? params.previousSteps.slice(-limits.maxPreviousStepsContext)
    : [];

  const priorSummary =
    previousSteps.length > 0
      ? previousSteps
          .map(
            (s, idx) =>
              `Step ${Number(s.stepNumber ?? idx + 1)}: "${sanitizeString(s.expressionRead, 200)}" -> ${sanitizeString(s.verdict, 30)}`
          )
          .join('\n')
      : 'No steps logged yet.';

  const promptText = [
    'Inspect the student’s handwritten or drawn maths working in this image.',
    `Problem assigned: ${problemStatement}`,
    `Previously observed steps:\n${priorSummary}`,
    studentNote ? `Student voice/text note: "${studentNote}"` : '',
    'Identify the 1-based `stepIndex` of the line being checked (counting mathematical working lines shown below the question line starting at 1, ignoring horizontal separator dashes like `---`).',
    'Determine if the algebraic/arithmetic transition is mathematically valid, and respond with a Socratic hint (NEVER reveal the final answer).',
    'VISUAL POINTING RULE: Return `mistakeBox` ONLY when `verdict` is `"mistake"` and the incorrect line is clearly visible in the image. Format `mistakeBox` as `[ymin, xmin, ymax, xmax]` normalized 0–1000 tightly bounding that incorrect working line. When `verdict` is `"correct"` or `"needs_clarity"`, omit `mistakeBox`.',
    copyProofMode
      ? `COPY-PROOF ANTI-COPY RULE: If the image shows ONLY the final numerical/algebraic answer (or skips >= ${pedagogy.antiCopyMinStepGap} intermediate working lines when multi-step working is required), set verdict: "needs_clarity", explainRequired: true, and ask in ${language} how they got that result (e.g., "Answer toh likh diya — batao yeh kaise aaya?"). Do NOT mark a direct answer jump as "correct".`
      : '',
    'If the problem is genuinely solved step by step with intermediate working shown up to the final answer, set isProblemSolved: true and celebrate in encouragement.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const systemInstruction = buildSocraticSystemInstruction({
    problemStatement,
    topic,
    classLevel,
    language,
    hintLevel,
    copyProofMode,
    mode: 'solve',
  });

  const responseSchema = {
    type: 'object',
    properties: {
      stepNumber: { type: 'integer', description: 'Sequential step count observed.' },
      stepIndex: { type: 'integer', description: '1-based mathematical step index of the evaluated line.' },
      expressionRead: { type: 'string', description: 'Exact mathematical expression read from the evaluated line.' },
      verdict: {
        type: 'string',
        enum: ['correct', 'mistake', 'needs_clarity'],
      },
      mistakeType: {
        type: 'string',
        description:
          'Specific category of mistake (prefer: "Carry-over omission", "Borrowing error", "Place value", "Wrong operation", "Area vs perimeter", "LCM vs HCF confusion", "Missing brackets / order of operations", "Fraction numerator scaling omission", "Sign flip error", "Transposition sign error", "Distributive sign error", "Exponent law error", "Square root omission", "Variable substitution swap", "Sign flip on factoring", "Ratio numerator/denominator swap", "Formula index (n vs n-1) error"), or "None" if valid.',
      },
      highlightRegion: { type: 'string', description: 'Human description of where to look.' },
      mistakeBox: {
        type: 'array',
        items: { type: 'integer' },
        description: 'Optional [ymin, xmin, ymax, xmax] normalized 0-1000 ONLY when verdict is mistake.',
      },
      hintText: { type: 'string', description: 'Socratic hint without revealing final answer.' },
      encouragement: { type: 'string', description: 'Short encouragement note.' },
      explainRequired: {
        type: 'boolean',
        description: 'True if student jumped straight to final answer without intermediate working.',
      },
      isProblemSolved: { type: 'boolean' },
    },
    required: [
      'stepNumber',
      'stepIndex',
      'expressionRead',
      'verdict',
      'mistakeType',
      'highlightRegion',
      'hintText',
      'encouragement',
      'explainRequired',
      'isProblemSolved',
    ],
  };

  const interaction = await withRetry('analyzeStep', async (attempt) => {
    const result = await ai.interactions.create({
      model: models.multimodalReasoning,
      system_instruction: systemInstruction,
      input: [
        { type: 'image', mime_type: allowedMime, data: cleanBase64 },
        { type: 'text', text: promptText },
      ],
      generation_config: { thinking_level: thinkingLevels.stepAnalysis },
      response_format: buildJsonSchemaConfig(responseSchema),
      store: false,
    });

    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: [
        { type: 'image', mime_type: allowedMime, data: cleanBase64 },
        { type: 'text', text: promptText },
      ],
      config: { system_instruction: systemInstruction, thinking_level: thinkingLevels.stepAnalysis },
      output: result.output_text,
    });

    return result;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Record<string, unknown>;
  const verdict =
    parsed.verdict === 'mistake' || parsed.verdict === 'needs_clarity' ? parsed.verdict : 'correct';
  const mistakeBox = verdict === 'mistake' ? normalizeMistakeBox(parsed.mistakeBox) : undefined;

  let twinSolved = false;
  if (params.twinToken && verdict === 'correct' && Boolean(parsed.isProblemSolved)) {
    const stored = unsealTokenPayload<StoredTwinRecord>(params.twinToken, 'twin');
    if (stored) {
      twinSolved = true;
    }
  }

  return {
    stepNumber: Number(parsed.stepNumber || previousSteps.length + 1),
    stepIndex: Number(parsed.stepIndex || parsed.stepNumber || previousSteps.length + 1),
    expressionRead: String(parsed.expressionRead || 'Working line'),
    verdict,
    mistakeType: String(parsed.mistakeType || 'None'),
    highlightRegion: String(parsed.highlightRegion || ''),
    mistakeBox,
    hintText: String(parsed.hintText || 'Check your working carefully.'),
    encouragement: String(parsed.encouragement || 'Good effort!'),
    explainRequired: Boolean(parsed.explainRequired),
    isProblemSolved: Boolean(parsed.isProblemSolved),
    twinSolved,
  };
}

/**
 * Answers a student's doubt or escalates the Hint Ladder (L1 -> L2 -> L3) without leaking the final answer.
 */
export async function askHintWithGemini(params: {
  question: string;
  problemStatement: string;
  topic?: string;
  classLevel?: string;
  language?: TutorLanguage;
  hintLevel?: number;
  previousSteps?: { stepNumber?: number; expressionRead?: string; verdict?: string }[];
}) {
  const { limits, models, thinkingLevels, pedagogy } = GURU_SERVER_CONFIG;
  const question = sanitizeString(params.question, limits.maxQuestionLength);
  const problemStatement = sanitizeString(params.problemStatement, limits.maxProblemStatementLength);
  const topic = sanitizeString(params.topic, limits.maxTopicLength, 'General Maths');
  const classLevel = sanitizeString(params.classLevel, limits.maxClassLevelLength, 'Class 8');
  const language = validateLanguage(params.language);
  const hintLevel = Math.max(1, Math.min(pedagogy.maxHintLevel, Number(params.hintLevel || 1)));
  const previousSteps = Array.isArray(params.previousSteps)
    ? params.previousSteps.slice(-limits.maxPreviousStepsContext)
    : [];

  const contextLines = previousSteps
    .map(
      (s, i) =>
        `Step ${Number(s.stepNumber ?? i + 1)}: ${sanitizeString(s.expressionRead, 200)} (${sanitizeString(s.verdict, 30)})`
    )
    .join('\n');

  const levelPrompt =
    hintLevel === 3
      ? 'Provide a Level 3 Hint: a brief worked example of a DIFFERENT, analogous problem using completely different numbers. NEVER compute or reveal the final answer to the student’s own problem.'
      : hintLevel === 2
        ? 'Provide a Level 2 Hint: a clear pointer naming the exact column, sign, or formula to inspect without giving the final result.'
        : 'Provide a Level 1 Hint: a brief 1–2 sentence Socratic nudge without revealing the final answer.';

  const promptText = `Student's working so far:\n${contextLines || 'No steps logged yet.'}\n\nStudent asks: "${question}"\n\n${levelPrompt}`;

  const systemInstruction = buildSocraticSystemInstruction({
    problemStatement,
    topic,
    classLevel,
    language,
    hintLevel,
    mode: 'solve',
  });

  const interaction = await withRetry('askHint', async (attempt) => {
    const result = await ai.interactions.create({
      model: models.multimodalReasoning,
      system_instruction: systemInstruction,
      input: promptText,
      generation_config: { thinking_level: thinkingLevels.quickHint },
      store: false,
    });

    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: promptText,
      config: { system_instruction: systemInstruction, thinking_level: thinkingLevels.quickHint, hintLevel },
      output: result.output_text,
    });

    return result;
  });

  return {
    reply:
      interaction.output_text?.trim() ||
      'Step ko phir se dhyan se dekho — kaunsa rule apply hoga?',
    hintLevel,
  };
}

/**
 * Generates a Twin Problem testing the exact same misconception with fresh numbers (P2).
 * Keeps `expectedAnswer` strictly on the server keyed by `twinToken`.
 */
export async function generateTwinProblemWithGemini(params: {
  originalProblem: string;
  mistakeCategory: string;
  topic?: string;
  classLevel?: string;
  language?: TutorLanguage;
}) {
  const { limits, models, thinkingLevels, pedagogy } = GURU_SERVER_CONFIG;
  const originalProblem = sanitizeString(params.originalProblem, limits.maxProblemStatementLength);
  const mistakeCategory = sanitizeString(params.mistakeCategory, 120, 'Sign or calculation error');
  const topic = sanitizeString(params.topic, limits.maxTopicLength, 'General Maths');
  const classLevel = sanitizeString(params.classLevel, limits.maxClassLevelLength, 'Class 8');
  const language = validateLanguage(params.language);

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short 3-5 word problem title.' },
      topic: { type: 'string', description: 'Chapter/topic matching original problem.' },
      problemStatement: {
        type: 'string',
        description: 'New practice problem in clear classroom phrasing with different numbers testing the exact same misconception.',
      },
      targetsMistake: { type: 'string', description: 'Mistake pattern this twin specifically reinforces.' },
      expectedAnswer: { type: 'string', description: 'Exact final answer for server-side verification only.' },
    },
    required: ['title', 'topic', 'problemStatement', 'targetsMistake', 'expectedAnswer'],
  };

  const promptText = `Create a Twin Problem for an Indian ${classLevel} student.\nOriginal Problem: "${originalProblem}"\nChapter/Topic: "${topic}"\nMistake Observed: "${mistakeCategory}"\nRules:\n1. Keep the same CBSE class level and same concept/chapter.\n2. Change the numbers so the student gets a fresh chance to avoid "${mistakeCategory}".\n3. Write title/topic/problemStatement cleanly (language preference: ${language} context, standard English/math notation for problemStatement).`;

  const interaction = await withRetry('twinProblem', async (attempt) => {
    const result = await ai.interactions.create({
      model: models.multimodalReasoning,
      input: promptText,
      generation_config: { thinking_level: thinkingLevels.twinGeneration },
      response_format: buildJsonSchemaConfig(schema),
      store: false,
    });
    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: promptText,
      output: result.output_text,
    });
    return result;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Record<string, string>;
  const twinToken = sealTokenPayload<StoredTwinRecord>(
    'twin',
    {
      expectedAnswer: String(parsed.expectedAnswer || '').trim(),
      problemStatement: String(parsed.problemStatement || originalProblem),
      targetsMistake: String(parsed.targetsMistake || mistakeCategory),
    },
    pedagogy.twinTokenTtlMs
  );

  return {
    twinToken,
    title: String(parsed.title || `Twin Practice: ${topic}`),
    topic: String(parsed.topic || topic),
    problemStatement: String(parsed.problemStatement || originalProblem),
    targetsMistake: String(parsed.targetsMistake || mistakeCategory),
  };
}

/**
 * Verifies a student's attempt on a Twin Problem against the server-stored `expectedAnswer` (P2).
 */
export async function verifyTwinSolutionWithGemini(params: {
  twinToken: string;
  studentAttempt: string;
  language?: TutorLanguage;
}) {
  const { limits, models, thinkingLevels } = GURU_SERVER_CONFIG;
  const twinToken = sanitizeString(params.twinToken, limits.maxTokenLength);
  const studentAttempt = sanitizeString(params.studentAttempt, 400);
  const language = validateLanguage(params.language);

  const stored = unsealTokenPayload<StoredTwinRecord>(twinToken, 'twin');
  if (!stored) {
    return {
      solved: false,
      feedback: 'Twin problem session expired. Please generate a fresh twin problem.',
    };
  }

  const schema = {
    type: 'object',
    properties: {
      solved: { type: 'boolean', description: 'True if studentAttempt matches expectedAnswer mathematically.' },
      feedback: {
        type: 'string',
        description: `Short encouraging feedback in ${language}. If false, give ONE Socratic nudge without leaking expectedAnswer.`,
      },
    },
    required: ['solved', 'feedback'],
  };

  const promptText = `Twin Problem: "${stored.problemStatement}"\nExpected Final Answer (CONFIDENTIAL): "${stored.expectedAnswer}"\nStudent Submitted: "${studentAttempt}"\nLanguage: ${language}\nJudge whether studentSubmitted is mathematically equivalent to expectedAnswer. If NOT solved, NEVER reveal "${stored.expectedAnswer}" in feedback.`;

  const interaction = await withRetry('verifyTwin', async (attempt) => {
    const result = await ai.interactions.create({
      model: models.multimodalReasoning,
      input: promptText,
      generation_config: { thinking_level: thinkingLevels.quickHint },
      response_format: buildJsonSchemaConfig(schema),
      store: false,
    });
    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: 'verifyTwin (redacted expectedAnswer)',
      output: result.output_text,
    });
    return result;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    solved?: boolean;
    feedback?: string;
  };
  return {
    solved: Boolean(parsed.solved),
    feedback: String(parsed.feedback || 'Keep checking your steps!'),
  };
}

/**
 * Generates a "Teach Guru" role-reversal exercise where Guru makes ONE deliberate mistake (P5).
 */
export async function generateTeachProblemWithGemini(params: {
  problemTitle: string;
  problemStatement: string;
  topic: string;
  classLevel: string;
  language: TutorLanguage;
}) {
  const { limits, models, thinkingLevels, pedagogy } = GURU_SERVER_CONFIG;
  const problemTitle = sanitizeString(params.problemTitle, limits.maxProblemTitleLength);
  const problemStatement = sanitizeString(params.problemStatement, limits.maxProblemStatementLength);
  const topic = sanitizeString(params.topic, limits.maxTopicLength, 'Maths');
  const classLevel = sanitizeString(params.classLevel, limits.maxClassLevelLength, 'Class 8');
  const language = validateLanguage(params.language);

  const schema = {
    type: 'object',
    properties: {
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            stepNumber: { type: 'integer' },
            expression: { type: 'string' },
            note: { type: 'string' },
          },
          required: ['stepNumber', 'expression', 'note'],
        },
      },
      mistakeStepNumber: { type: 'integer' },
      mistakeCategory: { type: 'string' },
      correctFixSummary: { type: 'string' },
    },
    required: ['steps', 'mistakeStepNumber', 'mistakeCategory', 'correctFixSummary'],
  };

  const promptText = `You are creating a "Teach Guru" role-reversal exercise for ${classLevel} (${topic}).\nProblem: "${problemStatement}"\nProduce 3 to 5 clear sequential steps solving this problem, where EXACTLY ONE step contains a realistic student-style mistake (e.g., carry omission, transposition sign flip, missing brackets, swapped numerator/denominator, or wrong exponent law), and subsequent lines follow from that slip.\nWrite short notes for each step in ${language} (${getLanguageGuidance(language)}).`;

  const interaction = await withRetry('teachStart', async (attempt) => {
    const result = await ai.interactions.create({
      model: models.multimodalReasoning,
      input: promptText,
      generation_config: { thinking_level: thinkingLevels.teachGeneration },
      response_format: buildJsonSchemaConfig(schema),
      store: false,
    });
    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: promptText,
      output: result.output_text,
    });
    return result;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    steps?: { stepNumber: number; expression: string; note: string }[];
    mistakeStepNumber?: number;
    mistakeCategory?: string;
    correctFixSummary?: string;
  };

  const steps = Array.isArray(parsed.steps) ? parsed.steps.slice(0, 6) : [];
  const mistakeStepNumber = Number(parsed.mistakeStepNumber || 2);
  const mistakeCategory = String(parsed.mistakeCategory || 'Calculation slip');
  const teachToken = sealTokenPayload<StoredTeachRecord>(
    'teach',
    {
      problemStatement,
      mistakeStepNumber,
      mistakeCategory,
      correctFixSummary: String(parsed.correctFixSummary || ''),
      steps,
    },
    pedagogy.teachTokenTtlMs
  );

  return {
    teachToken,
    problemTitle,
    problemStatement,
    topic,
    classLevel,
    steps,
  };
}

/**
 * Evaluates whether the student spotted Guru's deliberate mistake in "Teach Guru" mode (P5).
 */
export async function checkTeachFixWithGemini(params: {
  teachToken: string;
  chosenStepNumber: number;
  explanation: string;
  language: TutorLanguage;
}) {
  const { limits, models, thinkingLevels } = GURU_SERVER_CONFIG;
  const teachToken = sanitizeString(params.teachToken, limits.maxTokenLength);
  const chosenStepNumber = Math.max(1, Math.min(10, Math.round(Number(params.chosenStepNumber || 1))));
  const explanation = sanitizeString(params.explanation, limits.maxExplanationLength);
  const language = validateLanguage(params.language);

  const stored = unsealTokenPayload<StoredTeachRecord>(teachToken, 'teach');
  if (!stored) {
    return {
      caught: false,
      feedback: 'Teach Guru session expired. Tap "New Guru Attempt" to start again.',
    };
  }

  const schema = {
    type: 'object',
    properties: {
      caught: { type: 'boolean' },
      feedback: { type: 'string' },
    },
    required: ['caught', 'feedback'],
  };

  const promptText = [
    `Problem: "${stored.problemStatement}"`,
    `Guru's Steps:\n${stored.steps.map((s) => `Step ${s.stepNumber}: ${s.expression} (${s.note})`).join('\n')}`,
    `Actual Mistake Location (SECRET until caught): Step ${stored.mistakeStepNumber} (${stored.mistakeCategory}) — Fix: ${stored.correctFixSummary}`,
    `Student selected Step ${chosenStepNumber} and wrote: "${explanation}"`,
    `Rules: Respond in ${language} (${getLanguageGuidance(language)}).`,
    '1. If chosenStepNumber !== actual mistakeStepNumber, set caught: false and warmly tell them that chosen step is actually valid, encouraging them to look at another step without naming the wrong step.',
    '2. If chosenStepNumber === actual mistakeStepNumber, check if their explanation identifies the real error/fix. If yes, set caught: true and praise them! If vague, set caught: false and nudge them to explain the fix clearly.',
  ].join('\n');

  const interaction = await withRetry('teachCheck', async (attempt) => {
    const result = await ai.interactions.create({
      model: models.multimodalReasoning,
      input: promptText,
      generation_config: { thinking_level: thinkingLevels.quickHint },
      response_format: buildJsonSchemaConfig(schema),
      store: false,
    });
    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: `teachCheck step=${chosenStepNumber}`,
      output: result.output_text,
    });
    return result;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    caught?: boolean;
    feedback?: string;
  };

  return {
    caught: Boolean(parsed.caught),
    feedback: String(parsed.feedback || 'Look closely at each transition again!'),
    mistakeCategory: parsed.caught ? stored.mistakeCategory : undefined,
  };
}

/**
 * Evaluates a student's explanation when Copy-proof mode flagged a skipped-step answer (P6).
 */
export async function verifyExplanationWithGemini(params: {
  problemStatement: string;
  expressionRead: string;
  explanation: string;
  classLevel?: string;
  language?: TutorLanguage;
}) {
  const { limits, models, thinkingLevels } = GURU_SERVER_CONFIG;
  const problemStatement = sanitizeString(params.problemStatement, limits.maxProblemStatementLength);
  const expressionRead = sanitizeString(params.expressionRead, 400);
  const explanation = sanitizeString(params.explanation, limits.maxExplanationLength);
  const classLevel = sanitizeString(params.classLevel, limits.maxClassLevelLength, 'Class 8');
  const language = validateLanguage(params.language);

  const schema = {
    type: 'object',
    properties: {
      understood: {
        type: 'boolean',
        description: 'True only if the student explanation shows genuine mathematical reasoning rather than guessing.',
      },
      feedback: {
        type: 'string',
        description: `Brief response in ${language}. If false, ask a clarifying Socratic question.`,
      },
    },
    required: ['understood', 'feedback'],
  };

  const promptText = `Class: ${classLevel}\nProblem: "${problemStatement}"\nStudent wrote directly: "${expressionRead}"\nStudent explained: "${explanation}"\nLanguage: ${language} (${getLanguageGuidance(language)})\nJudge whether the explanation demonstrates authentic step-by-step understanding.`;

  const interaction = await withRetry('verifyExplanation', async (attempt) => {
    const result = await ai.interactions.create({
      model: models.multimodalReasoning,
      input: promptText,
      generation_config: { thinking_level: thinkingLevels.quickHint },
      response_format: buildJsonSchemaConfig(schema),
      store: false,
    });
    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: promptText,
      output: result.output_text,
    });
    return result;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    understood?: boolean;
    feedback?: string;
  };
  const understood = Boolean(parsed.understood);
  return {
    understood,
    status: understood ? ('explained' as const) : ('needs_clarity' as const),
    feedback: String(parsed.feedback || 'Can you walk through the intermediate step once more?'),
  };
}

/**
 * Generates a Weak-Spot Report with CBSE Step-Marks Estimate (P3), Independence Score (P4),
 * and Teach / Copy-proof summaries (P5, P6).
 */
export async function generateWeakSpotReportWithGemini(params: {
  problemTitle: string;
  problemStatement: string;
  topic: string;
  classLevel: string;
  language: TutorLanguage;
  steps: Record<string, unknown>[];
  markingScheme?: { totalMarks: number; steps: { label: string; marks: number }[] };
  independenceScore?: number;
  hintsUsedByLevel?: { level1: number; level2: number; level3: number };
  teachSummary?: { caught: boolean; attempts: number; mistakeCategory: string };
  copyProofSummary?: {
    enabled: boolean;
    checksTriggered: number;
    explainedCount: number;
    needsClarityCount: number;
  };
}) {
  const { limits, models, thinkingLevels } = GURU_SERVER_CONFIG;
  const problemTitle = sanitizeString(params.problemTitle, limits.maxProblemTitleLength);
  const problemStatement = sanitizeString(params.problemStatement, limits.maxProblemStatementLength);
  const topic = sanitizeString(params.topic, limits.maxTopicLength, 'General Maths');
  const classLevel = sanitizeString(params.classLevel, limits.maxClassLevelLength, 'Class 8');
  const language = validateLanguage(params.language);
  const steps = Array.isArray(params.steps) ? params.steps.slice(0, limits.maxReportStepsTrace) : [];

  const stepTrace =
    steps.length > 0
      ? steps
          .map(
            (s, idx) =>
              `Step ${Number(s.stepNumber ?? idx + 1)} | Working: "${sanitizeString(s.expressionRead, 250)}" | Verdict: ${sanitizeString(s.verdict, 30)} | MistakeType: ${sanitizeString(s.mistakeType, 100)} | HintLevel: ${Number(s.hintLevel ?? 0)} | ExplainStatus: ${sanitizeString(s.explainStatus, 30, 'n/a')} | Hint: "${sanitizeString(s.hintText, 250)}"`
          )
          .join('\n')
      : 'Student completed a practice check with no recorded step errors.';

  const schemeText = params.markingScheme
    ? `CBSE Marking Scheme (${params.markingScheme.totalMarks} marks total):\n${params.markingScheme.steps
        .map((st, idx) => `- Step ${idx + 1}: ${st.label} (${st.marks} mark${st.marks > 1 ? 's' : ''})`)
        .join('\n')}`
    : 'Generate a reasonable CBSE step-marking scheme (e.g. 3–5 total marks across formula, substitution, simplification, final answer) matching this problem.';

  const independenceValue =
    typeof params.independenceScore === 'number'
      ? Math.max(0, Math.min(100, Math.round(params.independenceScore)))
      : steps.length > 0
        ? Math.round(
            (steps.filter((s) => Number(s.hintLevel ?? 0) === 0 && s.verdict === 'correct').length /
              steps.length) *
              100
          )
        : 100;

  const systemInstruction = [
    'You are Guru, creating an accurate post-session Weak-Spot Report with a CBSE-style step-marks estimate for an Indian Class 5–10 maths student AND their parent/teacher.',
    `Student summary language: ${language}.`,
    'Parent/Teacher summary must be crisp English (mentioning the CBSE step-marks estimate clearly as an estimate, plus independence score).',
    'Base your analysis strictly on the observed step trace. Be concrete, encouraging, and actionable.',
  ].join('\n');

  const promptText = [
    `Problem: ${problemTitle || problemStatement}`,
    `Full Statement: ${problemStatement}`,
    `Class: ${classLevel} · Topic: ${topic}`,
    schemeText,
    `Independence Score: ${independenceValue}%`,
    params.teachSummary
      ? `Teach Guru Role-Reversal Result: caught=${params.teachSummary.caught}, attempts=${params.teachSummary.attempts}`
      : '',
    `Session Step Trace:\n${stepTrace}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const schema = {
    type: 'object',
    properties: {
      summaryForStudent: { type: 'string' },
      summaryForParentTeacher: { type: 'string' },
      recurringMistakes: { type: 'array', items: { type: 'string' } },
      strengths: { type: 'array', items: { type: 'string' } },
      nextPracticePrompt: { type: 'string' },
      accuracyScore: { type: 'integer' },
      stepMarks: {
        type: 'object',
        properties: {
          estimatedScore: { type: 'number' },
          totalMarks: { type: 'number' },
          perStep: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                stepIndex: { type: 'integer' },
                awarded: { type: 'number' },
                possible: { type: 'number' },
                reason: { type: 'string' },
              },
              required: ['stepIndex', 'awarded', 'possible', 'reason'],
            },
          },
        },
        required: ['estimatedScore', 'totalMarks', 'perStep'],
      },
    },
    required: [
      'summaryForStudent',
      'summaryForParentTeacher',
      'recurringMistakes',
      'strengths',
      'nextPracticePrompt',
      'accuracyScore',
      'stepMarks',
    ],
  };

  const interaction = await withRetry('weakSpotReport', async (attempt) => {
    const result = await ai.interactions.create({
      model: models.multimodalReasoning,
      system_instruction: systemInstruction,
      input: promptText,
      generation_config: { thinking_level: thinkingLevels.weakSpotReport },
      response_format: buildJsonSchemaConfig(schema),
      store: false,
    });

    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: promptText,
      config: { system_instruction: systemInstruction, thinking_level: thinkingLevels.weakSpotReport },
      output: result.output_text,
    });

    return result;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Record<string, unknown>;
  return {
    ...parsed,
    independenceScore: independenceValue,
    hintsUsedByLevel: params.hintsUsedByLevel || { level1: 0, level2: 0, level3: 0 },
    teachSummary: params.teachSummary,
    copyProofSummary: params.copyProofSummary,
  };
}

/**
 * Generates a ~30s spoken Hindi/selected-language Parent Voice Note WAV using Gemini TTS (P7).
 */
export async function generateParentVoiceNoteWithGemini(params: {
  summaryForParentTeacher: string;
  problemTitle: string;
  topic: string;
  classLevel: string;
  accuracyScore: number;
  independenceScore?: number;
  stepMarks?: { estimatedScore: number; totalMarks: number };
  language?: TutorLanguage;
}) {
  const { models, ttsApi } = GURU_SERVER_CONFIG;
  const language = validateLanguage(params.language || 'Hindi');
  const summary = sanitizeString(params.summaryForParentTeacher, 800);
  const problemTitle = sanitizeString(params.problemTitle, 200);
  const topic = sanitizeString(params.topic, 80);
  const classLevel = sanitizeString(params.classLevel, 20);
  const score = Math.max(0, Math.min(100, Math.round(Number(params.accuracyScore || 0))));
  const independence =
    typeof params.independenceScore === 'number'
      ? Math.max(0, Math.min(100, Math.round(params.independenceScore)))
      : undefined;

  const targetSpeechLang =
    language === 'Tamil'
      ? 'Tamil'
      : language === 'English'
        ? 'Indian English'
        : 'warm spoken Hindi (Devanagari, natural conversational style for Indian parents)';

  const scriptPrompt = [
    `Write a warm, reassuring ~25-to-30-second spoken voice note (~55–70 words) from Guru (an AI maths tutor) to an Indian student's parent.`,
    `Language: ${targetSpeechLang}.`,
    `Details to weave naturally: Class ${classLevel}, Topic: ${topic} (${problemTitle}), Step Accuracy: ${score}%${params.stepMarks ? `, Board Exam Step-Marks Estimate: ${params.stepMarks.estimatedScore} out of ${params.stepMarks.totalMarks}` : ''}${independence !== undefined ? `, Independence Score: ${independence}%` : ''}.`,
    `Teacher Observation: "${summary}"`,
    'Output ONLY the spoken script text ready to read aloud—no stage directions, no markdown, no bullet points.',
  ].join('\n');

  const scriptInteraction = await withRetry('parentVoiceScript', async (attempt) => {
    const res = await ai.interactions.create({
      model: models.multimodalReasoning,
      input: scriptPrompt,
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: scriptPrompt,
      output: res.output_text,
    });
    return res;
  });

  const script =
    scriptInteraction.output_text?.trim() ||
    `नमस्ते! आपके बच्चे ने ${classLevel} के ${topic} अभ्यास में ${score} प्रतिशत सटीकता हासिल की। कृपया इसी तरह रोज़ थोड़ा अभ्यास जारी रखें।`;

  const speechLangCode =
    language === 'Tamil' ? 'ta-IN' : language === 'English' ? 'en-IN' : ttsApi.defaultParentLanguageCode;

  let audioBase64: string | undefined;
  let mimeType = 'audio/wav';

  try {
    const ttsInteraction = await withRetry('parentVoiceTts', async (attempt) => {
      const res = await audioAi.interactions.create({
        model: models.tts,
        input: [
          {
            type: 'text',
            text: script,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, respectful, encouraging Indian teacher speaking to a parent',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: speechLangCode,
              voice: ttsApi.defaultVoiceName,
            },
          ],
        },
        store: false,
      });

      logGenAiCall({
        surface: 'interactions.create',
        model: models.tts,
        attempt,
        prompt: { scriptLength: script.length, language: speechLangCode },
        output: { hasAudio: Boolean(res.output_audio?.data), mimeType: res.output_audio?.mime_type },
      });

      return res;
    });

    if (ttsInteraction.output_audio?.data) {
      audioBase64 = ttsInteraction.output_audio.data;
      mimeType = ttsInteraction.output_audio.mime_type || 'audio/wav';
    }
  } catch (ttsErr) {
    logFunctionCall('generateParentVoiceNote.ttsFallback', {
      reason: ttsErr instanceof Error ? ttsErr.message : String(ttsErr),
    });
  }

  return {
    script,
    audioBase64,
    mimeType,
    fallbackRecommended: !audioBase64,
  };
}

/**
 * Extracts maths exercise questions from a textbook photo without extracting answers (P9).
 */
export async function importTextbookProblemsWithGemini(params: {
  imageBase64: string;
  mimeType?: string;
  classLevel?: string;
}) {
  const { limits, models, thinkingLevels } = GURU_SERVER_CONFIG;
  const cleanBase64 = sanitizeString(params.imageBase64, limits.maxImageBase64Length).replace(
    /^data:image\/\w+;base64,/,
    ''
  );
  const allowedMime =
    params.mimeType === 'image/png' || params.mimeType === 'image/jpeg' || params.mimeType === 'image/webp'
      ? params.mimeType
      : 'image/jpeg';
  const classLevel = sanitizeString(params.classLevel, limits.maxClassLevelLength, 'Class 8');

  const schema = {
    type: 'object',
    properties: {
      problems: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            topic: { type: 'string' },
            problemStatement: { type: 'string' },
          },
          required: ['title', 'topic', 'problemStatement'],
        },
      },
    },
    required: ['problems'],
  };

  const promptText = `Extract up to 6 maths exercise questions visible on this ${classLevel} textbook/worksheet photo.\nRULES:\n1. Extract ONLY the question statements, titles, and chapter topics.\n2. NEVER extract or include any answers, hints, or solutions even if printed on the page.`;

  const interaction = await withRetry('textbookImport', async (attempt) => {
    const res = await ai.interactions.create({
      model: models.multimodalReasoning,
      input: [
        { type: 'image', mime_type: allowedMime, data: cleanBase64 },
        { type: 'text', text: promptText },
      ],
      generation_config: { thinking_level: thinkingLevels.textbookImport },
      response_format: buildJsonSchemaConfig(schema),
      store: false,
    });
    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: [{ type: 'image', mime_type: allowedMime, data: cleanBase64 }, { type: 'text', text: promptText }],
      output: res.output_text,
    });
    return res;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{"problems":[]}') as {
    problems?: { title: string; topic: string; problemStatement: string }[];
  };
  return {
    problems: Array.isArray(parsed.problems) ? parsed.problems.slice(0, 6) : [],
  };
}

/**
 * Generates 3 short daily revision drills based on the student's recurring mistakes (P9).
 */
export async function generateDailyRevisionWithGemini(params: {
  classLevel: string;
  recurringMistakes: string[];
  topics: string[];
  language?: TutorLanguage;
}) {
  const { limits, models, thinkingLevels } = GURU_SERVER_CONFIG;
  const classLevel = sanitizeString(params.classLevel, limits.maxClassLevelLength, 'Class 8');
  const language = validateLanguage(params.language);
  const mistakes = (params.recurringMistakes || []).slice(0, 6).map((m) => sanitizeString(m, 160));
  const topics = (params.topics || []).slice(0, 6).map((t) => sanitizeString(t, 80));

  const schema = {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            topic: { type: 'string' },
            problemStatement: { type: 'string' },
            targetsMistake: { type: 'string' },
          },
          required: ['title', 'topic', 'problemStatement', 'targetsMistake'],
        },
      },
    },
    required: ['items'],
  };

  const promptText = `Generate EXACTLY 3 short, 2-minute revision maths problems for an Indian ${classLevel} student.\nRecurring Mistakes: ${mistakes.length ? mistakes.join('; ') : 'Carry-over omission, transposition sign slip, bracket expansion'}\nTopics: ${topics.length ? topics.join(', ') : 'NCERT Class-level core topics'}\nLanguage context: ${language}.\nNever include answers in problemStatement.`;

  const interaction = await withRetry('dailyRevision', async (attempt) => {
    const res = await ai.interactions.create({
      model: models.multimodalReasoning,
      input: promptText,
      generation_config: { thinking_level: thinkingLevels.dailyRevision },
      response_format: buildJsonSchemaConfig(schema),
      store: false,
    });
    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: promptText,
      output: res.output_text,
    });
    return res;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{"items":[]}') as {
    items?: { title: string; topic: string; problemStatement: string; targetsMistake: string }[];
  };
  const items = (Array.isArray(parsed.items) ? parsed.items.slice(0, 3) : []).map((it, idx) => ({
    id: `rev_${Date.now()}_${idx + 1}`,
    title: String(it.title || `Revision Drill ${idx + 1}`),
    topic: String(it.topic || 'Maths'),
    classLevel,
    problemStatement: String(it.problemStatement || 'Solve carefully step by step.'),
    targetsMistake: String(it.targetsMistake || 'Core concept check'),
    completed: false,
  }));

  return { items };
}

/**
 * Evaluates a full solved maths test paper (1–4 images or 1 PDF) for C1:
 * detects each question, grades ✓/✗/partial with CBSE marks estimate, locates
 * firstWrongLineBox in 0–1000 image coordinates, emits L1 hints ONLY, groups
 * mistake categories, and produces 3 targeted twin drills.
 */
export async function checkTestPaperWithGemini(params: {
  pages: { mimeType: string; dataBase64: string; name?: string }[];
  classLevel?: string;
  language?: TutorLanguage;
}) {
  const { limits, models, thinkingLevels, testPaper } = GURU_SERVER_CONFIG;
  const classLevel = sanitizeString(params.classLevel, limits.maxClassLevelLength, 'Class 8');
  const language = validateLanguage(params.language);
  const rawPages = Array.isArray(params.pages) ? params.pages.slice(0, testPaper.maxPages) : [];

  const contentBlocks: (
    | { type: 'image'; mime_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
    | { type: 'document'; mime_type: 'application/pdf'; data: string }
    | { type: 'text'; text: string }
  )[] = [];

  for (const p of rawPages) {
    if (p.mimeType === 'application/pdf') {
      const cleanPdf = sanitizeString(p.dataBase64, limits.maxPdfBase64Length).replace(
        /^data:application\/pdf;base64,/,
        ''
      );
      if (cleanPdf) {
        contentBlocks.push({ type: 'document', mime_type: 'application/pdf', data: cleanPdf });
      }
    } else {
      const allowedMime =
        p.mimeType === 'image/png' || p.mimeType === 'image/jpeg' || p.mimeType === 'image/webp'
          ? p.mimeType
          : 'image/jpeg';
      const cleanImg = sanitizeString(p.dataBase64, limits.maxImageBase64Length).replace(
        /^data:image\/\w+;base64,/,
        ''
      );
      if (cleanImg) {
        contentBlocks.push({ type: 'image', mime_type: allowedMime, data: cleanImg });
      }
    }
  }

  const systemInstruction = [
    `You are Guru, an observant Indian CBSE/NCERT maths teacher grading a ${classLevel} student's full solved test paper.`,
    'CORE SOCRATIC RULE (STRICT): NEVER reveal the final answer or solve the remaining steps in ANY `l1Hint` or `overallSummary`. For every wrong or partially correct question, provide an L1 Socratic nudge ONLY (1–2 sentences prompting where to look or what rule/column to re-check).',
    `Language for l1Hint, overallSummary, and twinDrills: ${language} (${getLanguageGuidance(language)}).`,
    'Detect every visible question on all uploaded pages/PDF in order.',
    'Grade each question as "correct", "wrong", or "partial", awarding realistic CBSE-style step marks (`awardedMarks`, `possibleMarks`).',
    'For every "wrong" or "partial" question: locate the FIRST wrong working line and return `firstWrongLineBox` as `[ymin, xmin, ymax, xmax]` normalized 0–1000 for that page (`pageIndex` 0-based), `firstWrongLineText`, and a clean `mistakeCategory` (prefer standard categories: "Carry omission", "Borrowing error", "Place value", "Wrong operation", "Area vs perimeter", "Fraction scaling", "Sign flip error", "Transposition sign error", "Missing brackets", "Exponent law error", "Unit omission"). For "correct" questions, omit `firstWrongLineBox` and set `mistakeCategory` to "None".',
    `Generate EXACTLY ${testPaper.maxTwinDrills} targeted Twin Drills based on the observed weak spots across the test paper. Never put answers in twinDrills problemStatement.`,
  ].join('\n');

  const promptText = [
    `Inspect all ${contentBlocks.length} uploaded test-paper page(s)/document for a ${classLevel} student.`,
    'Label pageIndex starting from 0 corresponding to each uploaded page order (or 0 for single-page PDFs).',
    'Return the structured JSON grading report.',
  ].join('\n');

  contentBlocks.push({ type: 'text', text: promptText });

  const schema = {
    type: 'object',
    properties: {
      paperTitle: { type: 'string' },
      overallSummary: { type: 'string' },
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            questionNumber: { type: 'string' },
            topic: { type: 'string' },
            problemStatement: { type: 'string' },
            status: { type: 'string', enum: ['correct', 'wrong', 'partial'] },
            awardedMarks: { type: 'number' },
            possibleMarks: { type: 'number' },
            pageIndex: { type: 'integer' },
            firstWrongLineBox: {
              type: 'array',
              items: { type: 'integer' },
              description: '[ymin, xmin, ymax, xmax] normalized 0-1000 ONLY when wrong or partial.',
            },
            firstWrongLineText: { type: 'string' },
            mistakeCategory: { type: 'string' },
            l1Hint: {
              type: 'string',
              description: 'Level-1 Socratic hint ONLY without revealing the answer.',
            },
          },
          required: [
            'questionNumber',
            'topic',
            'problemStatement',
            'status',
            'awardedMarks',
            'possibleMarks',
            'pageIndex',
            'mistakeCategory',
            'l1Hint',
          ],
        },
      },
      twinDrills: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            topic: { type: 'string' },
            problemStatement: { type: 'string' },
            targetsMistake: { type: 'string' },
          },
          required: ['title', 'topic', 'problemStatement', 'targetsMistake'],
        },
      },
    },
    required: ['paperTitle', 'overallSummary', 'questions', 'twinDrills'],
  };

  const interaction = await withRetry('checkTestPaper', async (attempt) => {
    const result = await ai.interactions.create({
      model: models.multimodalReasoning,
      system_instruction: systemInstruction,
      input: contentBlocks,
      generation_config: { thinking_level: thinkingLevels.testPaperCheck },
      response_format: buildJsonSchemaConfig(schema),
      store: false,
    });

    logGenAiCall({
      surface: 'interactions.create',
      model: models.multimodalReasoning,
      attempt,
      prompt: contentBlocks,
      config: { system_instruction: systemInstruction, thinking_level: thinkingLevels.testPaperCheck },
      output: result.output_text,
    });

    return result;
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    paperTitle?: string;
    overallSummary?: string;
    questions?: Record<string, unknown>[];
    twinDrills?: Record<string, unknown>[];
  };

  const pageCount = Math.max(1, rawPages.length);
  const questions = (Array.isArray(parsed.questions) ? parsed.questions.slice(0, 25) : []).map(
    (q, idx) => {
      const status =
        q.status === 'wrong' || q.status === 'partial' ? q.status : ('correct' as const);
      const possibleMarks = Math.max(0.5, Math.min(20, Number(q.possibleMarks || 2)));
      const awardedMarks = Math.max(
        0,
        Math.min(possibleMarks, Number(q.awardedMarks ?? (status === 'correct' ? possibleMarks : 0)))
      );
      const pageIndex = Math.max(0, Math.min(pageCount - 1, Math.round(Number(q.pageIndex || 0))));
      const firstWrongLineBox =
        status === 'wrong' || status === 'partial'
          ? normalizeMistakeBox(q.firstWrongLineBox)
          : undefined;
      const mistakeCategory =
        status === 'correct'
          ? 'None'
          : sanitizeString(q.mistakeCategory, 80, 'Concept / step slip') || 'Concept / step slip';

      return {
        questionNumber: sanitizeString(q.questionNumber, 24, `Q${idx + 1}`) || `Q${idx + 1}`,
        topic: sanitizeString(q.topic, 80, 'General Maths') || 'General Maths',
        problemStatement:
          sanitizeString(q.problemStatement, limits.maxProblemStatementLength, `Question ${idx + 1}`) ||
          `Question ${idx + 1}`,
        status,
        awardedMarks: Number(awardedMarks.toFixed(1)),
        possibleMarks: Number(possibleMarks.toFixed(1)),
        pageIndex,
        firstWrongLineBox,
        firstWrongLineText: sanitizeString(q.firstWrongLineText, 240) || undefined,
        mistakeCategory,
        l1Hint:
          status === 'correct'
            ? sanitizeString(q.l1Hint, 300, 'Clean step-by-step working!')
            : sanitizeString(q.l1Hint, 400, 'Re-check the highlighted working line step by step.'),
      };
    }
  );

  // Deterministic server-side aggregation of marks & mistake categories
  const totalAwarded = Number(
    questions.reduce((sum, q) => sum + q.awardedMarks, 0).toFixed(1)
  );
  const totalPossible = Number(
    questions.reduce((sum, q) => sum + q.possibleMarks, 0).toFixed(1)
  );

  const groupMap = new Map<string, { category: string; count: number; questionNumbers: string[] }>();
  for (const q of questions) {
    if (q.status === 'correct' || q.mistakeCategory === 'None') continue;
    const key = q.mistakeCategory.toLowerCase();
    const entry = groupMap.get(key);
    if (!entry) {
      groupMap.set(key, {
        category: q.mistakeCategory,
        count: 1,
        questionNumbers: [q.questionNumber],
      });
    } else {
      entry.count += 1;
      entry.questionNumbers.push(q.questionNumber);
    }
  }

  const groupedMistakes = Array.from(groupMap.values()).sort((a, b) => b.count - a.count);

  const twinDrills = (
    Array.isArray(parsed.twinDrills) ? parsed.twinDrills.slice(0, testPaper.maxTwinDrills) : []
  ).map((d, idx) => ({
    title: sanitizeString(d.title, 120, `Twin Drill ${idx + 1}`),
    topic: sanitizeString(d.topic, 80, 'Maths'),
    problemStatement: sanitizeString(d.problemStatement, 500, 'Solve step by step.'),
    targetsMistake: sanitizeString(d.targetsMistake, 100, 'Concept reinforcement'),
  }));

  return {
    paperTitle: sanitizeString(parsed.paperTitle, 160, `${classLevel} Maths Test Paper`),
    totalAwarded,
    totalPossible,
    overallSummary: sanitizeString(
      parsed.overallSummary,
      800,
      'Paper checked step by step. Inspect the highlighted questions and try an L1 hint or retry.'
    ),
    questions,
    groupedMistakes,
    twinDrills,
  };
}

