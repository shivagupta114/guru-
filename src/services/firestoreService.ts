/**
 * @fileoverview Cloud Firestore persistence layer for Guru profiles, sessions, steps, reports, and daily revisions.
 *
 * Encapsulates all owner-scoped reads, writes, and deletes against Cloud Firestore while
 * enforcing schema payload bounds matching `firebase-blueprint.json` and `firestore.rules`.
 * Strips undefined optional properties prior to SDK writes and delegates permission/quota
 * diagnostics to `handleFirestoreError`.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { GURU_CLIENT_CONFIG } from '../config/tutorConfig';
import type {
  ClassLevel,
  ClassroomAssignedDrill,
  ClassroomRecord,
  ClassroomStudentSummary,
  CopyProofSummary,
  DailyRevisionItem,
  DailyRevisionPlan,
  HintLevel,
  HintsUsedByLevel,
  SessionStep,
  StepMarksEstimate,
  StepVerdict,
  TeachSessionSummary,
  TutoringSession,
  TutorLanguage,
  TutorMode,
  UserProfile,
  WeakSpotReport,
} from '../types/guru';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function clampStr(val: string | undefined, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

const VALID_CLASS_LEVELS: readonly ClassLevel[] = GURU_CLIENT_CONFIG.classLevels;
const VALID_LANGUAGES: readonly TutorLanguage[] = GURU_CLIENT_CONFIG.languages;

function safeClassLevel(val: unknown): ClassLevel {
  return VALID_CLASS_LEVELS.includes(val as ClassLevel) ? (val as ClassLevel) : 'Class 8';
}

function safeLanguage(val: unknown): TutorLanguage {
  return VALID_LANGUAGES.includes(val as TutorLanguage) ? (val as TutorLanguage) : 'Hinglish';
}

function sanitizeStepMarks(raw?: StepMarksEstimate): StepMarksEstimate | undefined {
  if (!raw) return undefined;
  const totalMarks = Math.max(1, Math.min(100, Number(raw.totalMarks || 5)));
  const estimatedScore = Math.max(0, Math.min(100, Number(raw.estimatedScore || 0)));
  const perStep = Array.isArray(raw.perStep)
    ? raw.perStep.slice(0, 10).map((s, idx) => ({
        stepIndex: Math.max(1, Math.min(200, Math.round(Number(s.stepIndex || idx + 1)))),
        awarded: Math.max(0, Math.min(100, Number(s.awarded || 0))),
        possible: Math.max(0, Math.min(100, Number(s.possible || 1))),
        reason: clampStr(s.reason, 200) || 'Method evaluated',
      }))
    : [];
  return { estimatedScore, totalMarks, perStep };
}

function sanitizeHintsByLevel(raw?: HintsUsedByLevel): HintsUsedByLevel | undefined {
  if (!raw) return undefined;
  return {
    level1: Math.max(0, Math.min(200, Math.round(Number(raw.level1 || 0)))),
    level2: Math.max(0, Math.min(200, Math.round(Number(raw.level2 || 0)))),
    level3: Math.max(0, Math.min(200, Math.round(Number(raw.level3 || 0)))),
  };
}

function sanitizeTeachSummary(raw?: TeachSessionSummary): TeachSessionSummary | undefined {
  if (!raw) return undefined;
  return {
    caught: Boolean(raw.caught),
    attempts: Math.max(0, Math.min(50, Math.round(Number(raw.attempts || 0)))),
    mistakeCategory: clampStr(raw.mistakeCategory, 120) || 'Concept check',
  };
}

function sanitizeCopyProofSummary(raw?: CopyProofSummary): CopyProofSummary | undefined {
  if (!raw) return undefined;
  return {
    enabled: Boolean(raw.enabled),
    checksTriggered: Math.max(0, Math.min(200, Math.round(Number(raw.checksTriggered || 0)))),
    explainedCount: Math.max(0, Math.min(200, Math.round(Number(raw.explainedCount || 0)))),
    needsClarityCount: Math.max(0, Math.min(200, Math.round(Number(raw.needsClarityCount || 0)))),
  };
}

export async function getOrCreateUserProfile(params: {
  uid: string;
  displayName: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: params.uid,
        displayName: String(data.displayName || params.displayName || 'Student'),
        classLevel: safeClassLevel(data.classLevel),
        preferredLanguage: safeLanguage(data.preferredLanguage),
      };
    }

    const profilePayload = {
      uid: params.uid,
      displayName: clampStr(params.displayName || 'Student', 100) || 'Student',
      classLevel: 'Class 8' as ClassLevel,
      preferredLanguage: 'Hinglish' as TutorLanguage,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    return {
      uid: params.uid,
      displayName: profilePayload.displayName,
      classLevel: profilePayload.classLevel,
      preferredLanguage: profilePayload.preferredLanguage,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: {
    displayName: string;
    classLevel: ClassLevel;
    preferredLanguage: TutorLanguage;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampStr(updates.displayName, 100) || 'Student',
      classLevel: safeClassLevel(updates.classLevel),
      preferredLanguage: safeLanguage(updates.preferredLanguage),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createTutoringSession(params: {
  sessionId: string;
  ownerId: string;
  problemTitle: string;
  problemStatement: string;
  topic: string;
  classLevel: ClassLevel;
  language: TutorLanguage;
  mode: TutorMode;
  sessionType?: 'solve' | 'teach';
  copyProofMode?: boolean;
}): Promise<TutoringSession> {
  const path = `sessions/${params.sessionId}`;
  const sessionType = params.sessionType ?? (params.mode === 'teach' ? 'teach' : 'solve');
  const copyProofMode = params.copyProofMode ?? GURU_CLIENT_CONFIG.pedagogy.defaultCopyProofMode;

  try {
    const payload = {
      ownerId: params.ownerId,
      problemTitle: clampStr(params.problemTitle, 200) || 'Maths Practice',
      problemStatement: clampStr(params.problemStatement, 1000) || 'Solve step by step',
      topic: clampStr(params.topic, 80) || 'General Maths',
      classLevel: safeClassLevel(params.classLevel),
      language: safeLanguage(params.language),
      mode: params.mode,
      sessionType,
      status: 'active' as const,
      stepCount: 0,
      mistakeCount: 0,
      copyProofMode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'sessions', params.sessionId), payload);
    const now = Date.now();
    return {
      id: params.sessionId,
      ownerId: params.ownerId,
      problemTitle: payload.problemTitle,
      problemStatement: payload.problemStatement,
      topic: payload.topic,
      classLevel: payload.classLevel,
      language: payload.language,
      mode: payload.mode,
      sessionType,
      status: 'active',
      stepCount: 0,
      mistakeCount: 0,
      copyProofMode,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordSessionStep(params: {
  sessionId: string;
  stepId: string;
  ownerId: string;
  stepNumber: number;
  stepIndex?: number;
  expressionRead: string;
  verdict: StepVerdict;
  mistakeType: string;
  hintText: string;
  encouragement: string;
  hintLevel?: HintLevel;
  explainRequired?: boolean;
  explainStatus?: 'pending' | 'explained' | 'needs_clarity';
  isTwinFixed?: boolean;
  sourceMode: TutorMode;
  nextStepCount: number;
  nextMistakeCount: number;
  language: TutorLanguage;
}): Promise<void> {
  const stepPath = `sessions/${params.sessionId}/steps/${params.stepId}`;
  try {
    const stepPayload: Record<string, unknown> = {
      sessionId: params.sessionId,
      ownerId: params.ownerId,
      stepNumber: Math.max(1, Math.min(200, Math.round(params.stepNumber))),
      expressionRead: clampStr(params.expressionRead, 500) || 'Working line observed',
      verdict: params.verdict,
      mistakeType: clampStr(params.mistakeType, 120) || 'None',
      hintText: clampStr(params.hintText, 600) || 'Check your working carefully.',
      encouragement: clampStr(params.encouragement, 300) || 'Keep going!',
      sourceMode: params.sourceMode,
      createdAt: serverTimestamp(),
    };
    if (typeof params.stepIndex === 'number' && params.stepIndex >= 1) {
      stepPayload.stepIndex = Math.max(1, Math.min(200, Math.round(params.stepIndex)));
    }
    if (typeof params.hintLevel === 'number') {
      stepPayload.hintLevel = Math.max(0, Math.min(3, Math.round(params.hintLevel)));
    }
    if (typeof params.explainRequired === 'boolean') {
      stepPayload.explainRequired = params.explainRequired;
    }
    if (params.explainStatus) {
      stepPayload.explainStatus = params.explainStatus;
    }
    if (typeof params.isTwinFixed === 'boolean') {
      stepPayload.isTwinFixed = params.isTwinFixed;
    }

    await setDoc(doc(db, 'sessions', params.sessionId, 'steps', params.stepId), stepPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, stepPath);
  }

  const sessionPath = `sessions/${params.sessionId}`;
  try {
    await updateDoc(doc(db, 'sessions', params.sessionId), {
      stepCount: Math.max(0, Math.min(200, params.nextStepCount)),
      mistakeCount: Math.max(0, Math.min(200, params.nextMistakeCount)),
      mode: params.sourceMode,
      language: safeLanguage(params.language),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, sessionPath);
  }
}

export async function updateSessionStepState(params: {
  sessionId: string;
  stepId: string;
  hintLevel?: HintLevel;
  hintText?: string;
  verdict?: StepVerdict;
  explainStatus?: 'pending' | 'explained' | 'needs_clarity';
  isTwinFixed?: boolean;
}): Promise<void> {
  const stepPath = `sessions/${params.sessionId}/steps/${params.stepId}`;
  const updates: Record<string, unknown> = {};
  if (typeof params.hintLevel === 'number') {
    updates.hintLevel = Math.max(0, Math.min(3, Math.round(params.hintLevel)));
  }
  if (typeof params.hintText === 'string' && params.hintText.trim()) {
    updates.hintText = clampStr(params.hintText, 600);
  }
  if (params.verdict) {
    updates.verdict = params.verdict;
  }
  if (params.explainStatus) {
    updates.explainStatus = params.explainStatus;
  }
  if (typeof params.isTwinFixed === 'boolean') {
    updates.isTwinFixed = params.isTwinFixed;
  }
  if (Object.keys(updates).length === 0) return;

  try {
    await updateDoc(doc(db, 'sessions', params.sessionId, 'steps', params.stepId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, stepPath);
  }
}

export async function completeTutoringSession(params: {
  sessionId: string;
  stepCount: number;
  mistakeCount: number;
  teachCaught?: boolean;
  teachAttempts?: number;
}): Promise<void> {
  const path = `sessions/${params.sessionId}`;
  const payload: Record<string, unknown> = {
    status: 'completed',
    stepCount: Math.max(0, Math.min(200, params.stepCount)),
    mistakeCount: Math.max(0, Math.min(200, params.mistakeCount)),
    updatedAt: serverTimestamp(),
  };
  if (typeof params.teachCaught === 'boolean') {
    payload.teachCaught = params.teachCaught;
  }
  if (typeof params.teachAttempts === 'number') {
    payload.teachAttempts = Math.max(0, Math.min(50, Math.round(params.teachAttempts)));
  }

  try {
    await updateDoc(doc(db, 'sessions', params.sessionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveWeakSpotReport(params: {
  reportId: string;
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
}): Promise<WeakSpotReport> {
  const path = `weakSpotReports/${params.reportId}`;
  const cleanMistakes = params.recurringMistakes
    .slice(0, 8)
    .map((m) => clampStr(m, 200))
    .filter(Boolean);
  const cleanStrengths = params.strengths
    .slice(0, 6)
    .map((s) => clampStr(s, 200))
    .filter(Boolean);

  const stepMarks = sanitizeStepMarks(params.stepMarks);
  const independenceScore =
    typeof params.independenceScore === 'number'
      ? Math.max(0, Math.min(100, Math.round(params.independenceScore)))
      : undefined;
  const hintsUsedByLevel = sanitizeHintsByLevel(params.hintsUsedByLevel);
  const teachSummary = sanitizeTeachSummary(params.teachSummary);
  const copyProofSummary = sanitizeCopyProofSummary(params.copyProofSummary);

  try {
    const basePayload: Record<string, unknown> = {
      sessionId: params.sessionId,
      ownerId: params.ownerId,
      problemTitle: clampStr(params.problemTitle, 200) || 'Maths Practice',
      topic: clampStr(params.topic, 80) || 'General Maths',
      classLevel: safeClassLevel(params.classLevel),
      language: safeLanguage(params.language),
      summaryForStudent: clampStr(params.summaryForStudent, 1000) || 'Good effort solving step by step.',
      summaryForParentTeacher:
        clampStr(params.summaryForParentTeacher, 1000) ||
        'Student completed a guided problem-solving session.',
      recurringMistakes: cleanMistakes,
      strengths: cleanStrengths,
      nextPracticePrompt: clampStr(params.nextPracticePrompt, 500) || 'Try another problem in this topic.',
      accuracyScore: Math.max(0, Math.min(100, Math.round(params.accuracyScore))),
      createdAt: serverTimestamp(),
    };
    if (stepMarks) basePayload.stepMarks = stepMarks;
    if (independenceScore !== undefined) basePayload.independenceScore = independenceScore;
    if (hintsUsedByLevel) basePayload.hintsUsedByLevel = hintsUsedByLevel;
    if (teachSummary) basePayload.teachSummary = teachSummary;
    if (copyProofSummary) basePayload.copyProofSummary = copyProofSummary;

    await setDoc(doc(db, 'weakSpotReports', params.reportId), basePayload);

    return {
      id: params.reportId,
      sessionId: params.sessionId,
      ownerId: params.ownerId,
      problemTitle: String(basePayload.problemTitle),
      topic: String(basePayload.topic),
      classLevel: safeClassLevel(basePayload.classLevel),
      language: safeLanguage(basePayload.language),
      summaryForStudent: String(basePayload.summaryForStudent),
      summaryForParentTeacher: String(basePayload.summaryForParentTeacher),
      recurringMistakes: cleanMistakes,
      strengths: cleanStrengths,
      nextPracticePrompt: String(basePayload.nextPracticePrompt),
      accuracyScore: Number(basePayload.accuracyScore),
      stepMarks,
      independenceScore,
      hintsUsedByLevel,
      teachSummary,
      copyProofSummary,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserSessions(ownerId: string): Promise<TutoringSession[]> {
  const path = 'sessions';
  try {
    const q = query(
      collection(db, 'sessions'),
      where('ownerId', '==', ownerId),
      orderBy('createdAt', 'desc'),
      limit(GURU_CLIENT_CONFIG.firestore.maxSessionsFetched)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        problemTitle: String(data.problemTitle || ''),
        problemStatement: String(data.problemStatement || ''),
        topic: String(data.topic || ''),
        classLevel: safeClassLevel(data.classLevel),
        language: safeLanguage(data.language),
        mode: (data.mode as TutorMode) || 'notebook',
        sessionType: data.sessionType === 'teach' ? 'teach' : 'solve',
        status: data.status === 'completed' ? 'completed' : 'active',
        stepCount: Number(data.stepCount || 0),
        mistakeCount: Number(data.mistakeCount || 0),
        copyProofMode: typeof data.copyProofMode === 'boolean' ? data.copyProofMode : undefined,
        teachCaught: typeof data.teachCaught === 'boolean' ? data.teachCaught : undefined,
        teachAttempts: typeof data.teachAttempts === 'number' ? data.teachAttempts : undefined,
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listSessionSteps(sessionId: string, ownerId: string): Promise<SessionStep[]> {
  const path = `sessions/${sessionId}/steps`;
  try {
    const q = query(
      collection(db, 'sessions', sessionId, 'steps'),
      where('ownerId', '==', ownerId),
      orderBy('stepNumber', 'asc'),
      limit(GURU_CLIENT_CONFIG.firestore.maxStepsFetched)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        sessionId: String(data.sessionId),
        ownerId: String(data.ownerId),
        stepNumber: Number(data.stepNumber || 1),
        stepIndex: typeof data.stepIndex === 'number' ? data.stepIndex : undefined,
        expressionRead: String(data.expressionRead || ''),
        verdict: (data.verdict as StepVerdict) || 'correct',
        mistakeType: String(data.mistakeType || 'None'),
        hintText: String(data.hintText || ''),
        encouragement: String(data.encouragement || ''),
        hintLevel: typeof data.hintLevel === 'number' ? (data.hintLevel as HintLevel) : undefined,
        explainRequired: typeof data.explainRequired === 'boolean' ? data.explainRequired : undefined,
        explainStatus: data.explainStatus as SessionStep['explainStatus'],
        isTwinFixed: typeof data.isTwinFixed === 'boolean' ? data.isTwinFixed : undefined,
        sourceMode: (data.sourceMode as TutorMode) || 'notebook',
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listUserWeakSpotReports(ownerId: string): Promise<WeakSpotReport[]> {
  const path = 'weakSpotReports';
  try {
    const q = query(
      collection(db, 'weakSpotReports'),
      where('ownerId', '==', ownerId),
      orderBy('createdAt', 'desc'),
      limit(GURU_CLIENT_CONFIG.firestore.maxReportsFetched)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        sessionId: String(data.sessionId || ''),
        ownerId: String(data.ownerId || ''),
        problemTitle: String(data.problemTitle || ''),
        topic: String(data.topic || ''),
        classLevel: safeClassLevel(data.classLevel),
        language: safeLanguage(data.language),
        summaryForStudent: String(data.summaryForStudent || ''),
        summaryForParentTeacher: String(data.summaryForParentTeacher || ''),
        recurringMistakes: Array.isArray(data.recurringMistakes)
          ? data.recurringMistakes.map(String)
          : [],
        strengths: Array.isArray(data.strengths) ? data.strengths.map(String) : [],
        nextPracticePrompt: String(data.nextPracticePrompt || ''),
        accuracyScore: Number(data.accuracyScore ?? 0),
        stepMarks: data.stepMarks as StepMarksEstimate | undefined,
        independenceScore:
          typeof data.independenceScore === 'number' ? data.independenceScore : undefined,
        hintsUsedByLevel: data.hintsUsedByLevel as HintsUsedByLevel | undefined,
        teachSummary: data.teachSummary as TeachSessionSummary | undefined,
        copyProofSummary: data.copyProofSummary as CopyProofSummary | undefined,
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteWeakSpotReport(reportId: string): Promise<void> {
  const path = `weakSpotReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'weakSpotReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getDailyRevision(
  uid: string,
  dateKey: string
): Promise<DailyRevisionPlan | null> {
  const path = `users/${uid}/dailyRevisions/${dateKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'dailyRevisions', dateKey));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      dateKey: String(data.dateKey || dateKey),
      doneForDay: Boolean(data.doneForDay),
      items: Array.isArray(data.items) ? (data.items as DailyRevisionItem[]).slice(0, 3) : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveDailyRevision(
  uid: string,
  plan: DailyRevisionPlan,
  existsAlready: boolean
): Promise<void> {
  const path = `users/${uid}/dailyRevisions/${plan.dateKey}`;
  const ref = doc(db, 'users', uid, 'dailyRevisions', plan.dateKey);
  const cleanItems = plan.items.slice(0, 3).map((it, idx) => ({
    id: clampStr(it.id, 60) || `rev_${idx + 1}`,
    title: clampStr(it.title, 140) || 'Revision Drill',
    topic: clampStr(it.topic, 80) || 'Maths',
    classLevel: safeClassLevel(it.classLevel),
    problemStatement: clampStr(it.problemStatement, 400) || 'Solve step by step.',
    targetsMistake: clampStr(it.targetsMistake, 140) || 'Concept practice',
    completed: Boolean(it.completed),
  }));

  try {
    const docExists = existsAlready || (await getDoc(ref)).exists();
    if (docExists) {
      await updateDoc(ref, {
        doneForDay: Boolean(plan.doneForDay),
        items: cleanItems,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        dateKey: plan.dateKey,
        doneForDay: Boolean(plan.doneForDay),
        items: cleanItems,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- C3: Classroom Code (Teacher & Student Summary Sync) ---

export function normalizeClassCode(raw: string): string {
  return (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

function generateClassCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function parseClassroomDoc(id: string, data: Record<string, unknown>): ClassroomRecord {
  const rawDrill = data.assignedDrill as Record<string, unknown> | undefined;
  const assignedDrill: ClassroomAssignedDrill | undefined =
    rawDrill && typeof rawDrill.problemStatement === 'string'
      ? {
          title: String(rawDrill.title || 'Follow-Up Drill'),
          topic: String(rawDrill.topic || 'Maths'),
          problemStatement: String(rawDrill.problemStatement),
          classLevel: safeClassLevel(rawDrill.classLevel),
          assignedAtMs: Number(rawDrill.assignedAtMs || Date.now()),
        }
      : undefined;

  return {
    code: String(data.code || id),
    title: String(data.title || 'Maths Class'),
    classLevel: safeClassLevel(data.classLevel),
    teacherUid: String(data.teacherUid || ''),
    teacherName: String(data.teacherName || 'Teacher'),
    assignedDrill,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function createClassroom(params: {
  title: string;
  classLevel: ClassLevel;
  teacherUid: string;
  teacherName: string;
}): Promise<ClassroomRecord> {
  let code = generateClassCode();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const checkSnap = await getDoc(doc(db, 'classrooms', code));
    if (!checkSnap.exists()) break;
    code = generateClassCode();
  }

  const path = `classrooms/${code}`;
  const lvl = safeClassLevel(params.classLevel);
  const title = clampStr(params.title, 120) || `${lvl} Maths`;
  const teacherName = clampStr(params.teacherName, 100) || 'Teacher';

  try {
    await setDoc(doc(db, 'classrooms', code), {
      code,
      title,
      classLevel: lvl,
      teacherUid: params.teacherUid,
      teacherName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      code,
      title,
      classLevel: lvl,
      teacherUid: params.teacherUid,
      teacherName,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listTeacherClassrooms(teacherUid: string): Promise<ClassroomRecord[]> {
  const path = 'classrooms';
  try {
    const q = query(
      collection(db, 'classrooms'),
      where('teacherUid', '==', teacherUid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => parseClassroomDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getClassroomByCode(rawCode: string): Promise<ClassroomRecord | null> {
  const code = normalizeClassCode(rawCode);
  if (code.length < 4) return null;
  const path = `classrooms/${code}`;
  try {
    const snap = await getDoc(doc(db, 'classrooms', code));
    if (!snap.exists()) return null;
    return parseClassroomDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function assignClassroomDrill(params: {
  classCode: string;
  title: string;
  topic: string;
  problemStatement: string;
  classLevel: ClassLevel;
}): Promise<ClassroomAssignedDrill> {
  const code = normalizeClassCode(params.classCode);
  const path = `classrooms/${code}`;
  const drill: ClassroomAssignedDrill = {
    title: clampStr(params.title, 140) || 'Class Follow-Up Drill',
    topic: clampStr(params.topic, 80) || 'General Maths',
    problemStatement: clampStr(params.problemStatement, 600) || 'Solve step by step.',
    classLevel: safeClassLevel(params.classLevel),
    assignedAtMs: Math.floor(Date.now()),
  };
  try {
    await updateDoc(doc(db, 'classrooms', code), {
      assignedDrill: drill,
      updatedAt: serverTimestamp(),
    });
    return drill;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function buildClassroomSummaryPayload(params: {
  classCode: string;
  studentUid: string;
  studentName: string;
  classLevel: ClassLevel;
  reports: WeakSpotReport[];
  mistakesFixedWeek: number;
}) {
  const reports = params.reports;
  const sessionsCount = Math.max(0, Math.min(1000, Math.round(reports.length)));
  const avgAccuracy =
    reports.length > 0
      ? Math.round(reports.reduce((sum, r) => sum + r.accuracyScore, 0) / reports.length)
      : 0;
  const indepReports = reports.filter((r) => typeof r.independenceScore === 'number');
  const avgIndependence =
    indepReports.length > 0
      ? Math.round(
          indepReports.reduce((sum, r) => sum + (r.independenceScore ?? 0), 0) / indepReports.length
        )
      : avgAccuracy;

  const weakTopicCandidates = reports
    .filter((r) => r.accuracyScore < 85 || (r.recurringMistakes && r.recurringMistakes.length > 0))
    .map((r) => clampStr(r.topic, 80))
    .filter(Boolean);
  const fallbackTopics = reports.map((r) => clampStr(r.topic, 80)).filter(Boolean);
  const weakTopics = Array.from(
    new Set(weakTopicCandidates.length > 0 ? weakTopicCandidates : fallbackTopics)
  ).slice(0, 8);

  const recurringMistakes = Array.from(
    new Set(
      reports
        .flatMap((r) => r.recurringMistakes || [])
        .map((m) => clampStr(m, 200))
        .filter(Boolean)
    )
  ).slice(0, 8);

  const latestReportTitle =
    clampStr(reports[0]?.problemTitle, 200) || 'Joined Classroom';
  const latestAccuracy =
    reports.length > 0 ? Math.max(0, Math.min(100, Math.round(reports[0].accuracyScore))) : 0;

  return {
    classCode: params.classCode,
    studentUid: params.studentUid,
    studentName: clampStr(params.studentName, 100) || 'Student',
    classLevel: safeClassLevel(params.classLevel),
    sessionsCount,
    avgAccuracy: Math.max(0, Math.min(100, avgAccuracy)),
    avgIndependence: Math.max(0, Math.min(100, avgIndependence)),
    weakTopics,
    recurringMistakes,
    latestReportTitle,
    latestAccuracy,
    mistakesFixedWeek: Math.max(0, Math.min(1000, Math.round(params.mistakesFixedWeek))),
    updatedAt: serverTimestamp(),
  };
}

export async function joinClassroomAndSyncSummary(params: {
  classCode: string;
  studentUid: string;
  studentName: string;
  classLevel: ClassLevel;
  reports: WeakSpotReport[];
  mistakesFixedWeek: number;
}): Promise<ClassroomRecord> {
  const code = normalizeClassCode(params.classCode);
  const room = await getClassroomByCode(code);
  if (!room) {
    throw new Error('Class code not found. Check the code with your teacher.');
  }

  const joinedPath = `users/${params.studentUid}/joinedClasses/${room.code}`;
  try {
    const joinedRef = doc(db, 'users', params.studentUid, 'joinedClasses', room.code);
    const joinedSnap = await getDoc(joinedRef);
    if (!joinedSnap.exists()) {
      await setDoc(joinedRef, {
        ownerId: params.studentUid,
        classCode: room.code,
        joinedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, joinedPath);
  }

  const summaryPath = `classrooms/${room.code}/summaries/${params.studentUid}`;
  try {
    const payload = buildClassroomSummaryPayload({
      classCode: room.code,
      studentUid: params.studentUid,
      studentName: params.studentName,
      classLevel: params.classLevel,
      reports: params.reports,
      mistakesFixedWeek: params.mistakesFixedWeek,
    });
    await setDoc(doc(db, 'classrooms', room.code, 'summaries', params.studentUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, summaryPath);
  }

  return room;
}

export async function syncJoinedClassroomsSummary(params: {
  classCodes: string[];
  studentUid: string;
  studentName: string;
  classLevel: ClassLevel;
  reports: WeakSpotReport[];
  mistakesFixedWeek: number;
}): Promise<void> {
  for (const rawCode of params.classCodes.slice(0, 10)) {
    const code = normalizeClassCode(rawCode);
    if (code.length < 4) continue;
    try {
      const payload = buildClassroomSummaryPayload({
        classCode: code,
        studentUid: params.studentUid,
        studentName: params.studentName,
        classLevel: params.classLevel,
        reports: params.reports,
        mistakesFixedWeek: params.mistakesFixedWeek,
      });
      await setDoc(doc(db, 'classrooms', code, 'summaries', params.studentUid), payload);
    } catch (err) {
      console.warn(`Could not sync classroom summary for ${code}:`, err);
    }
  }
}

export async function listStudentJoinedClassrooms(studentUid: string): Promise<ClassroomRecord[]> {
  const path = `users/${studentUid}/joinedClasses`;
  try {
    const q = query(
      collection(db, 'users', studentUid, 'joinedClasses'),
      where('ownerId', '==', studentUid),
      limit(20)
    );
    const snap = await getDocs(q);
    const codes = snap.docs
      .map((d) => String(d.data().classCode || d.id))
      .filter((c) => c.length >= 4);
    const rooms = await Promise.all(codes.map((code) => getClassroomByCode(code).catch(() => null)));
    return rooms.filter((r): r is ClassroomRecord => r !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listClassroomStudentSummaries(
  rawCode: string
): Promise<ClassroomStudentSummary[]> {
  const code = normalizeClassCode(rawCode);
  if (code.length < 4) return [];
  const path = `classrooms/${code}/summaries`;
  try {
    const q = query(collection(db, 'classrooms', code, 'summaries'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          classCode: String(data.classCode || code),
          studentUid: String(data.studentUid || d.id),
          studentName: String(data.studentName || 'Student'),
          classLevel: safeClassLevel(data.classLevel),
          sessionsCount: Number(data.sessionsCount || 0),
          avgAccuracy: Number(data.avgAccuracy || 0),
          avgIndependence: Number(data.avgIndependence || 0),
          weakTopics: Array.isArray(data.weakTopics) ? data.weakTopics.map(String) : [],
          recurringMistakes: Array.isArray(data.recurringMistakes)
            ? data.recurringMistakes.map(String)
            : [],
          latestReportTitle: String(data.latestReportTitle || ''),
          latestAccuracy: Number(data.latestAccuracy || 0),
          mistakesFixedWeek: Number(data.mistakesFixedWeek || 0),
          updatedAtMs: toMillis(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

