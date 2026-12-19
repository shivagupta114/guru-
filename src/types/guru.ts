/**
 * @fileoverview Shared TypeScript domain types for the Guru AI Maths Tutor frontend.
 *
 * Defines class levels, supported languages (including Tamil), solving modes
 * (including Teach Guru), step evaluation verdicts, CBSE step-marking estimates,
 * hint ladder levels, twin problem state, and daily revision records.
 */

export type ClassLevel = 'Class 5' | 'Class 6' | 'Class 7' | 'Class 8' | 'Class 9' | 'Class 10';
export type TutorLanguage = 'Hinglish' | 'Hindi' | 'English' | 'Tamil';
export type TutorMode = 'live' | 'step-photo' | 'notebook' | 'teach' | 'test-paper';
export type StepVerdict = 'correct' | 'mistake' | 'needs_clarity' | 'explained';
export type HintLevel = 0 | 1 | 2 | 3;

/**
 * Normalized bounding box `[ymin, xmin, ymax, xmax]` in `0–1000` image coordinates.
 */
export type MistakeBox = [number, number, number, number];

export interface MarkingSchemeStep {
  label: string;
  marks: number;
}

export interface MarkingScheme {
  totalMarks: number;
  steps: MarkingSchemeStep[];
}

export interface StepMarkAward {
  stepIndex: number;
  awarded: number;
  possible: number;
  reason: string;
}

export interface StepMarksEstimate {
  estimatedScore: number;
  totalMarks: number;
  perStep: StepMarkAward[];
}

export interface HintsUsedByLevel {
  level1: number;
  level2: number;
  level3: number;
}

export interface TeachSessionSummary {
  caught: boolean;
  attempts: number;
  mistakeCategory: string;
}

export interface CopyProofSummary {
  enabled: boolean;
  checksTriggered: number;
  explainedCount: number;
  needsClarityCount: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  classLevel: ClassLevel;
  preferredLanguage: TutorLanguage;
}

export interface MathProblem {
  id: string;
  title: string;
  statement: string;
  topic: string;
  classLevel: ClassLevel;
  sampleSteps?: string[];
  sampleMistakeLine?: string;
  expectedMistakeIndex?: number;
  expectedMistakeCategory?: string;
  knownAnswer?: string;
  markingScheme?: MarkingScheme;
}

export interface SessionStep {
  id: string;
  sessionId: string;
  ownerId: string;
  stepNumber: number;
  stepIndex?: number;
  expressionRead: string;
  verdict: StepVerdict;
  mistakeType: string;
  hintText: string;
  encouragement: string;
  highlightRegion?: string;
  mistakeBox?: MistakeBox;
  hintLevel?: HintLevel;
  explainRequired?: boolean;
  explainStatus?: 'pending' | 'explained' | 'needs_clarity';
  isProblemSolved?: boolean;
  isTwinFixed?: boolean;
  sourceMode: TutorMode;
  createdAtMs: number;
}

export interface TutoringSession {
  id: string;
  ownerId: string;
  problemTitle: string;
  problemStatement: string;
  topic: string;
  classLevel: ClassLevel;
  language: TutorLanguage;
  mode: TutorMode;
  sessionType?: 'solve' | 'teach';
  status: 'active' | 'completed';
  stepCount: number;
  mistakeCount: number;
  copyProofMode?: boolean;
  teachCaught?: boolean;
  teachAttempts?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WeakSpotReport {
  id: string;
  sessionId: string;
  ownerId: string;
  problemTitle: string;
  topic: string;
  classLevel: ClassLevel;
  language: TutorLanguage;
  summaryForStudent: string;
  summaryForParentTeacher: string;
  recurringMistakes: string[];
  strengths: string[];
  nextPracticePrompt: string;
  accuracyScore: number;
  stepMarks?: StepMarksEstimate;
  independenceScore?: number;
  hintsUsedByLevel?: HintsUsedByLevel;
  teachSummary?: TeachSessionSummary;
  copyProofSummary?: CopyProofSummary;
  createdAtMs: number;
}

export interface LiveTranscriptItem {
  id: string;
  speaker: 'student' | 'guru';
  text: string;
  timestampMs: number;
}

export interface TwinProblemDraft {
  twinToken: string;
  title: string;
  topic: string;
  problemStatement: string;
  targetsMistake: string;
  sourceStepId?: string;
  fixed: boolean;
}

export interface TeachGuruStep {
  stepNumber: number;
  expression: string;
  note: string;
}

export interface TeachGuruExercise {
  teachToken: string;
  problemTitle: string;
  problemStatement: string;
  topic: string;
  classLevel: ClassLevel;
  steps: TeachGuruStep[];
  mistakeCategoryHint?: string;
}

export interface ExtractedTextbookProblem {
  title: string;
  topic: string;
  problemStatement: string;
}

export interface DailyRevisionItem {
  id: string;
  title: string;
  topic: string;
  classLevel: ClassLevel;
  problemStatement: string;
  targetsMistake: string;
  completed: boolean;
}

export interface DailyRevisionPlan {
  dateKey: string;
  items: DailyRevisionItem[];
  doneForDay: boolean;
}

// --- C1: Full Test-Paper Check ---
export interface TestPaperPageUpload {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
  previewUrl?: string;
}

export interface TestPaperQuestionResult {
  questionNumber: string;
  topic: string;
  problemStatement: string;
  status: 'correct' | 'wrong' | 'partial';
  awardedMarks: number;
  possibleMarks: number;
  pageIndex: number;
  firstWrongLineBox?: MistakeBox;
  firstWrongLineText?: string;
  mistakeCategory: string;
  l1Hint: string;
}

export interface TestPaperMistakeGroup {
  category: string;
  count: number;
  questionNumbers: string[];
}

export interface TestPaperTwinDrill {
  title: string;
  topic: string;
  problemStatement: string;
  targetsMistake: string;
}

export interface TestPaperCheckResult {
  paperTitle: string;
  totalAwarded: number;
  totalPossible: number;
  overallSummary: string;
  questions: TestPaperQuestionResult[];
  groupedMistakes: TestPaperMistakeGroup[];
  twinDrills: TestPaperTwinDrill[];
}

// --- C3: Classroom Code (Teacher & Student Views) ---
export interface ClassroomAssignedDrill {
  title: string;
  topic: string;
  problemStatement: string;
  classLevel: ClassLevel;
  assignedAtMs: number;
}

export interface ClassroomRecord {
  code: string;
  title: string;
  classLevel: ClassLevel;
  teacherUid: string;
  teacherName: string;
  assignedDrill?: ClassroomAssignedDrill;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ClassroomStudentSummary {
  classCode: string;
  studentUid: string;
  studentName: string;
  classLevel: ClassLevel;
  sessionsCount: number;
  avgAccuracy: number;
  avgIndependence: number;
  weakTopics: string[];
  recurringMistakes: string[];
  latestReportTitle: string;
  latestAccuracy: number;
  mistakesFixedWeek: number;
  updatedAtMs: number;
}
