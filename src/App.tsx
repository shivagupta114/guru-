/**
 * @fileoverview Main Guru AI Maths Tutor workspace application.
 *
 * Coordinates Google Sign-In, Class 5–10 CBSE/NCERT problem selection, textbook snap import,
 * five tutoring modes (Ruled Digital Notebook, Live Camera + Voice, Photo-per-Step backup,
 * Teach Guru role-reversal, and Check Test Paper), P1 visual mistake bounding-box overlays,
 * P2 Twin Problems, P3 CBSE Step-Marks Estimates, P4 L1–L3 Hint Ladder & Independence Score,
 * P6 Copy-proof explanations, P7 Parent Voice Notes, P8 hesitation check-ins, P9 Today's 3
 * daily revision + Tamil language support, and the P10 `/#eval` evaluation view.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  FileCheck2,
  FileText,
  GraduationCap,
  ImagePlus,
  Mic,
  MicOff,
  NotebookPen,
  PhoneOff,
  Plus,
  RefreshCw,
  ScanEye,
  ShieldCheck,
  Sparkles,
  SwitchCamera,
  Upload,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { GURU_CLIENT_CONFIG } from './config/tutorConfig';
import { CURRICULUM_PROBLEMS, getProblemsByClass } from './data/curriculumProblems';
import { getTutorStrings, LANGUAGE_OPTIONS } from './i18n/tutorStrings';
import {
  completeTutoringSession,
  createTutoringSession,
  deleteWeakSpotReport,
  getDailyRevision,
  getOrCreateUserProfile,
  listUserSessions,
  listUserWeakSpotReports,
  recordSessionStep,
  saveDailyRevision,
  saveWeakSpotReport,
  syncJoinedClassroomsSummary,
  updateSessionStepState,
  updateUserPreferences,
} from './services/firestoreService';
import { DailyRevisionCard } from './components/DailyRevisionCard';
import { MistakeBoxOverlay } from './components/MistakeBoxOverlay';
import { RuledNotebookCanvas, type RuledNotebookHandle } from './components/RuledNotebookCanvas';
import { SolutionFlowStrip } from './components/SolutionFlowStrip';
import { StepHintTimeline } from './components/StepHintTimeline';
import { useGeminiLive, type LiveStepPayload } from './hooks/useGeminiLive';

const EvalResultsView = lazy(() =>
  import('./components/EvalResultsView').then((m) => ({ default: m.EvalResultsView }))
);
const TeachGuruPanel = lazy(() =>
  import('./components/TeachGuruPanel').then((m) => ({ default: m.TeachGuruPanel }))
);
const WeakSpotReportView = lazy(() =>
  import('./components/WeakSpotReportView').then((m) => ({ default: m.WeakSpotReportView }))
);
const TeacherInsightsPanel = lazy(() =>
  import('./components/TeacherInsightsPanel').then((m) => ({ default: m.TeacherInsightsPanel }))
);
const TestPaperCheckerPanel = lazy(() =>
  import('./components/TestPaperCheckerPanel').then((m) => ({ default: m.TestPaperCheckerPanel }))
);
const MistakeTrendChart = lazy(() =>
  import('./components/MistakeTrendChart').then((m) => ({ default: m.MistakeTrendChart }))
);
const ClassroomPanel = lazy(() =>
  import('./components/ClassroomPanel').then((m) => ({ default: m.ClassroomPanel }))
);
import type {
  ClassLevel,
  CopyProofSummary,
  DailyRevisionItem,
  DailyRevisionPlan,
  ExtractedTextbookProblem,
  HintLevel,
  HintsUsedByLevel,
  MathProblem,
  MistakeBox,
  SessionStep,
  TeachGuruExercise,
  TestPaperCheckResult,
  TestPaperQuestionResult,
  TestPaperTwinDrill,
  TutoringSession,
  TutorLanguage,
  TutorMode,
  TwinProblemDraft,
  WeakSpotReport,
} from './types/guru';

const CLASS_LEVELS = GURU_CLIENT_CONFIG.classLevels;

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const dailyRevisionInFlight = new Map<string, Promise<DailyRevisionPlan | null>>();

function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function computeHintMetrics(steps: SessionStep[]): {
  hintsUsedByLevel: HintsUsedByLevel;
  independenceScore: number;
} {
  const hintsUsedByLevel: HintsUsedByLevel = { level1: 0, level2: 0, level3: 0 };
  if (steps.length === 0) {
    return { hintsUsedByLevel, independenceScore: 100 };
  }

  let weightSum = 0;
  for (const s of steps) {
    const lvl = s.hintLevel ?? (s.verdict === 'mistake' || s.verdict === 'needs_clarity' ? 1 : 0);
    if (lvl === 1) hintsUsedByLevel.level1 += 1;
    else if (lvl === 2) hintsUsedByLevel.level2 += 1;
    else if (lvl === 3) hintsUsedByLevel.level3 += 1;

    if (lvl === 0) weightSum += s.verdict === 'correct' || s.verdict === 'explained' ? 1.0 : 0.7;
    else if (lvl === 1) weightSum += s.verdict === 'correct' || s.verdict === 'explained' ? 0.8 : 0.6;
    else if (lvl === 2) weightSum += 0.45;
    else weightSum += 0.2;
  }

  return {
    hintsUsedByLevel,
    independenceScore: Math.max(0, Math.min(100, Math.round((weightSum / steps.length) * 100))),
  };
}

export default function App() {
  // P10 Hidden Evaluation Route (`/#eval`)
  const [isEvalRoute, setIsEvalRoute] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#eval'
  );

  useEffect(() => {
    const onHashChange = () => setIsEvalRoute(window.location.hash === '#eval');
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Auth & Profile State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Tutoring Preferences & Active Problem
  const [classLevel, setClassLevel] = useState<ClassLevel>('Class 8');
  const [language, setLanguage] = useState<TutorLanguage>('Hinglish');
  const [mode, setMode] = useState<TutorMode>('notebook');
  const [selectedProblem, setSelectedProblem] = useState<MathProblem>(
    () => getProblemsByClass('Class 8')[0] || CURRICULUM_PROBLEMS[0]
  );
  const [deckClassFilter, setDeckClassFilter] = useState<'All' | ClassLevel>('All');
  const [customMode, setCustomMode] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customStatement, setCustomStatement] = useState('');
  const [customTopic, setCustomTopic] = useState('Algebra');

  // P6 Copy-proof mode (default ON)
  const [copyProofMode, setCopyProofMode] = useState<boolean>(
    GURU_CLIENT_CONFIG.pedagogy.defaultCopyProofMode
  );

  const t = getTutorStrings(language);
  const classProblems = useMemo(() => getProblemsByClass(classLevel), [classLevel]);
  const activeLanguageMeta = useMemo(
    () => LANGUAGE_OPTIONS.find((opt) => opt.id === language) || LANGUAGE_OPTIONS[0],
    [language]
  );

  // Active Session & Steps
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [steps, setSteps] = useState<SessionStep[]>([]);
  const [analyzingStep, setAnalyzingStep] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [isAskingDoubt, setIsAskingDoubt] = useState(false);
  const [doubtReply, setDoubtReply] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'error' | 'info' | 'success';
    text: string;
  } | null>(null);

  // P1 Mistake Box Highlight state
  const [activeMistakeBox, setActiveMistakeBox] = useState<MistakeBox | null>(null);
  const [activeMistakeLabel, setActiveMistakeLabel] = useState<string | undefined>(undefined);

  // P2 Twin Problem state
  const [activeTwinDraft, setActiveTwinDraft] = useState<TwinProblemDraft | null>(null);
  const [twinSourceContext, setTwinSourceContext] = useState<{
    sessionId: string | null;
    stepId: string;
  } | null>(null);
  const [loadingTwinStepId, setLoadingTwinStepId] = useState<string | null>(null);
  const [twinAttemptInput, setTwinAttemptInput] = useState('');
  const [verifyingTwin, setVerifyingTwin] = useState(false);

  // P4 Hint Ladder escalation state
  const [escalatingStepId, setEscalatingStepId] = useState<string | null>(null);

  // P5 Teach Guru state
  const [teachExercise, setTeachExercise] = useState<TeachGuruExercise | null>(null);
  const [loadingTeach, setLoadingTeach] = useState(false);
  const [checkingTeachFix, setCheckingTeachFix] = useState(false);
  const [teachCaught, setTeachCaught] = useState(false);
  const [teachAttempts, setTeachAttempts] = useState(0);
  const [teachFeedback, setTeachFeedback] = useState<string | null>(null);
  const [teachMistakeCategory, setTeachMistakeCategory] = useState<string>('Concept check');

  // P6 Explain-Your-Step verification state
  const [verifyingStepId, setVerifyingStepId] = useState<string | null>(null);

  // P8 Hesitation Check-in state
  const [hesitationVisible, setHesitationVisible] = useState(false);
  const lastActivityAtRef = useRef<number>(Date.now());
  const hesitationTriggeredStepCountRef = useRef<number>(-1);

  // P9 Textbook Import & Daily Revision state
  const [importingTextbook, setImportingTextbook] = useState(false);
  const [extractedProblems, setExtractedProblems] = useState<ExtractedTextbookProblem[]>([]);
  const [dailyPlan, setDailyPlan] = useState<DailyRevisionPlan | null>(null);
  const [dailyPlanExistsInDb, setDailyPlanExistsInDb] = useState(false);
  const [loadingDailyPlan, setLoadingDailyPlan] = useState(false);
  const [activeRevisionItemId, setActiveRevisionItemId] = useState<string | null>(null);

  // Saved History from Firestore (plus local unsaved reports if signed out)
  const [reports, setReports] = useState<WeakSpotReport[]>([]);
  const [activeReport, setActiveReport] = useState<WeakSpotReport | null>(null);
  const [pastSessions, setPastSessions] = useState<TutoringSession[]>([]);
  const [joinedClassroomCodes, setJoinedClassroomCodes] = useState<string[]>([]);
  const [fixedEventsMs, setFixedEventsMs] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem('guru_fixed_events_guest');
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  });

  // Camera & Photo Upload State
  const notebookRef = useRef<RuledNotebookHandle | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [uploadedImageDataUrl, setUploadedImageDataUrl] = useState<string | null>(null);
  const [studentNote, setStudentNote] = useState('');

  // Active problem resolved values
  const activeProblemTitle = customMode
    ? customTitle.trim() || 'Custom Maths Problem'
    : selectedProblem.title;
  const activeProblemStatement = customMode
    ? customStatement.trim() || 'Solve the maths problem shown on the notebook step by step.'
    : selectedProblem.statement;
  const activeTopic = customMode ? customTopic.trim() || 'General Maths' : selectedProblem.topic;

  const clearHighlight = useCallback(() => {
    setActiveMistakeBox(null);
    setActiveMistakeLabel(undefined);
  }, []);

  const markStudentActivity = useCallback(() => {
    lastActivityAtRef.current = Date.now();
    setHesitationVisible(false);
  }, []);

  // Load or generate Today's 3 daily revision items (P9)
  const loadOrCreateDailyRevision = useCallback(
    async (
      targetUid: string | null,
      targetClass: ClassLevel,
      targetLang: TutorLanguage,
      userReports: WeakSpotReport[],
      forceRefresh = false
    ) => {
      const dateKey = getTodayDateKey();
      const cacheKey = `guru_daily_revision_${targetUid || 'guest'}_${dateKey}`;
      const flightKey = `${targetUid || 'guest'}:${dateKey}:${targetClass}:${targetLang}:${forceRefresh ? 'refresh' : 'load'}`;
      setLoadingDailyPlan(true);

      const existingFlight = dailyRevisionInFlight.get(flightKey);
      if (existingFlight) {
        try {
          const sharedPlan = await existingFlight;
          if (sharedPlan) {
            setDailyPlan(sharedPlan);
            if (targetUid) setDailyPlanExistsInDb(true);
          }
        } finally {
          setLoadingDailyPlan(false);
        }
        return;
      }

      const task = (async (): Promise<DailyRevisionPlan | null> => {
        if (!forceRefresh) {
          if (targetUid) {
            const existing = await getDailyRevision(targetUid, dateKey);
            if (existing && existing.items.length > 0) {
              setDailyPlanExistsInDb(true);
              return existing;
            }
          } else {
            const cachedRaw = localStorage.getItem(cacheKey);
            if (cachedRaw) {
              try {
                const cached = JSON.parse(cachedRaw) as DailyRevisionPlan;
                if (cached?.dateKey === dateKey && Array.isArray(cached.items) && cached.items.length > 0) {
                  return cached;
                }
              } catch {
                localStorage.removeItem(cacheKey);
              }
            }
          }
        }

        const recurringMistakes = Array.from(
          new Set(userReports.flatMap((r) => r.recurringMistakes || []))
        ).slice(0, 6);
        const topics = Array.from(new Set(userReports.map((r) => r.topic))).slice(0, 6);

        const res = await fetch('/api/tutor/daily-revision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            classLevel: targetClass,
            recurringMistakes,
            topics,
            language: targetLang,
          }),
        });
        if (!res.ok) {
          return null;
        }
        const data = (await res.json()) as { items?: DailyRevisionItem[] };
        const freshPlan: DailyRevisionPlan = {
          dateKey,
          doneForDay: false,
          items: Array.isArray(data.items) ? data.items.slice(0, 3) : [],
        };

        if (targetUid) {
          await saveDailyRevision(targetUid, freshPlan, dailyPlanExistsInDb);
          setDailyPlanExistsInDb(true);
        } else {
          localStorage.setItem(cacheKey, JSON.stringify(freshPlan));
        }
        return freshPlan;
      })();

      dailyRevisionInFlight.set(flightKey, task);
      try {
        const resolvedPlan = await task;
        if (resolvedPlan) {
          setDailyPlan(resolvedPlan);
        }
      } catch (err) {
        console.error('Daily revision load error:', err);
      } finally {
        dailyRevisionInFlight.delete(flightKey);
        setLoadingDailyPlan(false);
      }
    },
    [dailyPlanExistsInDb]
  );

  // Auth listener & Firestore hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          const profile = await getOrCreateUserProfile({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || 'Student',
          });
          setClassLevel(profile.classLevel);
          setLanguage(profile.preferredLanguage);

          const [savedReports, savedSessions] = await Promise.all([
            listUserWeakSpotReports(firebaseUser.uid),
            listUserSessions(firebaseUser.uid),
          ]);
          setReports(savedReports);
          setActiveReport((prev) => prev || savedReports[0] || null);
          setPastSessions(savedSessions);

          await loadOrCreateDailyRevision(
            firebaseUser.emailVerified ? firebaseUser.uid : null,
            profile.classLevel,
            profile.preferredLanguage,
            savedReports
          );
        } catch (err) {
          console.error('Failed loading user data:', err);
        }
      } else {
        setPastSessions([]);
        setDailyPlanExistsInDb(false);
        void loadOrCreateDailyRevision(null, classLevel, language, reports);
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ensure a Firestore session exists before logging steps when signed in
  const ensureSessionId = useCallback(async (): Promise<string> => {
    if (activeSessionId) return activeSessionId;
    const newId = makeDocId('sess');
    if (user && user.emailVerified) {
      const created = await createTutoringSession({
        sessionId: newId,
        ownerId: user.uid,
        problemTitle: activeProblemTitle,
        problemStatement: activeProblemStatement,
        topic: activeTopic,
        classLevel,
        language,
        mode,
        sessionType: mode === 'teach' ? 'teach' : 'solve',
        copyProofMode,
      });
      setPastSessions((prev) => [created, ...prev]);
    }
    setActiveSessionId(newId);
    return newId;
  }, [
    activeProblemStatement,
    activeProblemTitle,
    activeSessionId,
    activeTopic,
    classLevel,
    copyProofMode,
    language,
    mode,
    user,
  ]);

  const recordFixedMistake = useCallback(
    (count = 1) => {
      const now = Date.now();
      const cutoff = now - 30 * 24 * 60 * 60 * 1000;
      const key = `guru_fixed_events_${user?.uid || 'guest'}`;
      setFixedEventsMs((prev) => {
        const additions = Array.from({ length: Math.max(1, count) }, (_, i) => now + i);
        const next = [...prev.filter((ts) => ts >= cutoff), ...additions];
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [user?.uid]
  );

  useEffect(() => {
    const key = `guru_fixed_events_${user?.uid || 'guest'}`;
    try {
      const raw = localStorage.getItem(key);
      setFixedEventsMs(raw ? (JSON.parse(raw) as number[]) : []);
    } catch {
      setFixedEventsMs([]);
    }
  }, [user?.uid]);

  // Mark active Twin Problem or Daily Revision item as fixed/completed
  const markTwinSolvedSuccess = useCallback(async () => {
    setActiveTwinDraft((prev) => (prev ? { ...prev, fixed: true } : null));
    recordFixedMistake(1);

    if (twinSourceContext) {
      setSteps((prev) =>
        prev.map((s) => (s.id === twinSourceContext.stepId ? { ...s, isTwinFixed: true } : s))
      );
      if (user && user.emailVerified && twinSourceContext.sessionId) {
        try {
          await updateSessionStepState({
            sessionId: twinSourceContext.sessionId,
            stepId: twinSourceContext.stepId,
            isTwinFixed: true,
          });
        } catch (err) {
          console.error('Could not update twin fix state in Firestore:', err);
        }
      }
    }

    if (activeRevisionItemId && dailyPlan) {
      const nextPlan: DailyRevisionPlan = {
        ...dailyPlan,
        items: dailyPlan.items.map((it) =>
          it.id === activeRevisionItemId ? { ...it, completed: true } : it
        ),
      };
      setDailyPlan(nextPlan);
      const cacheKey = `guru_daily_revision_${user?.uid || 'guest'}_${dailyPlan.dateKey}`;
      if (user && user.emailVerified) {
        void saveDailyRevision(user.uid, nextPlan, dailyPlanExistsInDb);
        setDailyPlanExistsInDb(true);
      } else {
        localStorage.setItem(cacheKey, JSON.stringify(nextPlan));
      }
    }

    setStatusBanner({
      tone: 'success',
      text: `${t.timeline.twinFixedBadge} — You nailed the twin problem cleanly!`,
    });
  }, [
    activeRevisionItemId,
    dailyPlan,
    dailyPlanExistsInDb,
    recordFixedMistake,
    t.timeline.twinFixedBadge,
    twinSourceContext,
    user,
  ]);

  // Append a step locally and persist to Firestore
  const appendObservedStep = useCallback(
    async (incoming: {
      stepNumber: number;
      stepIndex?: number;
      expressionRead: string;
      verdict: SessionStep['verdict'];
      mistakeType: string;
      hintText: string;
      encouragement: string;
      highlightRegion?: string;
      mistakeBox?: MistakeBox;
      explainRequired?: boolean;
      isProblemSolved?: boolean;
      twinSolved?: boolean;
      sourceMode: TutorMode;
    }) => {
      markStudentActivity();
      const sid = await ensureSessionId();
      const stepId = makeDocId('step');

      let nextStepCount = 1;
      let nextMistakeCount = incoming.verdict === 'mistake' ? 1 : 0;
      let resolvedStepNumber = incoming.stepNumber;
      const initialHintLevel: HintLevel =
        incoming.verdict === 'mistake' || incoming.verdict === 'needs_clarity' ? 1 : 0;
      const explainStatus = incoming.explainRequired ? ('pending' as const) : undefined;

      setSteps((prev) => {
        resolvedStepNumber = incoming.stepNumber > 0 ? incoming.stepNumber : prev.length + 1;
        const newStep: SessionStep = {
          id: stepId,
          sessionId: sid,
          ownerId: user?.uid || 'guest',
          stepNumber: resolvedStepNumber,
          stepIndex: incoming.stepIndex || resolvedStepNumber,
          expressionRead: incoming.expressionRead,
          verdict: incoming.verdict,
          mistakeType: incoming.mistakeType,
          hintText: incoming.hintText,
          encouragement: incoming.encouragement,
          highlightRegion: incoming.highlightRegion,
          mistakeBox: incoming.mistakeBox,
          hintLevel: initialHintLevel,
          explainRequired: Boolean(incoming.explainRequired),
          explainStatus,
          isProblemSolved: incoming.isProblemSolved,
          sourceMode: incoming.sourceMode,
          createdAtMs: Date.now(),
        };
        const updated = [...prev, newStep];
        nextStepCount = updated.length;
        nextMistakeCount = updated.filter((s) => s.verdict === 'mistake').length;
        return updated;
      });

      if (incoming.verdict === 'mistake' && incoming.mistakeBox) {
        setActiveMistakeBox(incoming.mistakeBox);
        setActiveMistakeLabel(
          `${t.timeline.mistakeHighlightTag} ${incoming.stepIndex || resolvedStepNumber}`
        );
      } else {
        clearHighlight();
      }

      if (incoming.twinSolved) {
        await markTwinSolvedSuccess();
      }

      if (user && user.emailVerified) {
        try {
          await recordSessionStep({
            sessionId: sid,
            stepId,
            ownerId: user.uid,
            stepNumber: resolvedStepNumber,
            stepIndex: incoming.stepIndex || resolvedStepNumber,
            expressionRead: incoming.expressionRead,
            verdict: incoming.verdict,
            mistakeType: incoming.mistakeType,
            hintText: incoming.hintText,
            encouragement: incoming.encouragement,
            hintLevel: initialHintLevel,
            explainRequired: Boolean(incoming.explainRequired),
            explainStatus,
            sourceMode: incoming.sourceMode,
            nextStepCount,
            nextMistakeCount,
            language,
          });
        } catch (err) {
          console.error('Failed saving step to Firestore:', err);
        }
      }
    },
    [
      clearHighlight,
      ensureSessionId,
      language,
      markStudentActivity,
      markTwinSolvedSuccess,
      t.timeline.mistakeHighlightTag,
      user,
    ]
  );

  // Capture JPEG frame from either Camera video OR Ruled Notebook canvas
  const captureCurrentVideoFrame = useCallback((): string | null => {
    if (mode === 'live' && videoRef.current && videoRef.current.readyState >= 2) {
      const video = videoRef.current;
      const offscreen = document.createElement('canvas');
      offscreen.width = GURU_CLIENT_CONFIG.liveAudio.videoCaptureWidth;
      offscreen.height =
        Math.round(
          (video.videoHeight / (video.videoWidth || 1)) * GURU_CLIENT_CONFIG.liveAudio.videoCaptureWidth
        ) || 480;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, offscreen.width, offscreen.height);
      return offscreen
        .toDataURL('image/jpeg', GURU_CLIENT_CONFIG.liveAudio.videoJpegQuality)
        .replace(/^data:image\/jpeg;base64,/, '');
    }
    return notebookRef.current?.captureJpegBase64() || null;
  }, [mode]);

  const handleLiveStepObserved = useCallback(
    (liveStep: LiveStepPayload) => {
      void appendObservedStep({
        stepNumber: liveStep.stepNumber,
        stepIndex: liveStep.stepIndex,
        expressionRead: liveStep.expressionRead,
        verdict: liveStep.verdict,
        mistakeType: liveStep.mistakeType,
        hintText: liveStep.hintText,
        encouragement:
          liveStep.verdict === 'correct'
            ? 'Great step! Keep going.'
            : liveStep.explainRequired
              ? 'Explain how you got this step.'
              : 'Take a second look at this step.',
        mistakeBox: liveStep.mistakeBox,
        explainRequired: liveStep.explainRequired,
        sourceMode: mode === 'live' ? 'live' : mode === 'teach' ? 'teach' : 'notebook',
      });
    },
    [appendObservedStep, mode]
  );

  const live = useGeminiLive({
    onStepObserved: handleLiveStepObserved,
    getFrameBase64: captureCurrentVideoFrame,
    onStudentActivity: markStudentActivity,
  });

  // Update Live context when language, problem, copy-proof, or mode changes mid-session
  useEffect(() => {
    if (live.connectionState === 'connected') {
      live.sendContextUpdate({
        problemStatement: activeProblemStatement,
        topic: activeTopic,
        classLevel,
        language,
        copyProofMode,
        mode,
      });
    }
  }, [activeProblemStatement, activeTopic, classLevel, copyProofMode, language, live, mode]);

  // P8 Hesitation Check-in Monitor
  useEffect(() => {
    if (mode !== 'live' && mode !== 'notebook') return;
    const interval = window.setInterval(() => {
      if (analyzingStep || generatingReport || hesitationVisible) return;
      if (live.tutorActivity === 'speaking' || live.isStudentSpeakingRecently()) return;
      if (hesitationTriggeredStepCountRef.current === steps.length) return;

      const idleMs = Date.now() - lastActivityAtRef.current;
      if (idleMs >= GURU_CLIENT_CONFIG.hesitation.idleThresholdMs) {
        hesitationTriggeredStepCountRef.current = steps.length;
        if (live.connectionState === 'connected') {
          live.sendContextUpdate({
            problemStatement: activeProblemStatement,
            topic: activeTopic,
            classLevel,
            language,
            copyProofMode,
            mode,
            hesitationCheckIn: true,
          });
        } else {
          setHesitationVisible(true);
        }
      }
    }, GURU_CLIENT_CONFIG.hesitation.pollIntervalMs);

    return () => window.clearInterval(interval);
  }, [
    activeProblemStatement,
    activeTopic,
    analyzingStep,
    classLevel,
    copyProofMode,
    generatingReport,
    hesitationVisible,
    language,
    live,
    mode,
    steps.length,
  ]);

  // Camera controls
  const stopCamera = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (requestedFacing: 'environment' | 'user' = facingMode) => {
      stopCamera();
      setStatusBanner(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: requestedFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraActive(true);
      } catch (err) {
        setStatusBanner({
          tone: 'error',
          text:
            err instanceof Error
              ? `Camera unavailable: ${err.message}. You can still use the Ruled Notebook or Step Photo Upload.`
              : 'Camera permission denied. Try Ruled Notebook or Step Photo Upload.',
        });
      }
    },
    [facingMode, stopCamera]
  );

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleChangePreferences = async (nextClass: ClassLevel, nextLang: TutorLanguage) => {
    const classChanged = nextClass !== classLevel;
    setClassLevel(nextClass);
    setLanguage(nextLang);
    markStudentActivity();

    if (classChanged && !customMode) {
      const nextProblems = getProblemsByClass(nextClass);
      if (nextProblems.length > 0 && selectedProblem.classLevel !== nextClass) {
        setSelectedProblem(nextProblems[0]);
        setActiveSessionId(null);
        setSteps([]);
        setDoubtReply(null);
        setActiveTwinDraft(null);
        setTeachExercise(null);
        clearHighlight();
        notebookRef.current?.clearNotebook();
      }
    }

    if (user && user.emailVerified) {
      try {
        await updateUserPreferences(user.uid, {
          displayName: user.displayName || 'Student',
          classLevel: nextClass,
          preferredLanguage: nextLang,
        });
      } catch (err) {
        console.error('Failed updating preferences:', err);
      }
    }
  };

  // Sign In / Sign Out
  const handleSignIn = async () => {
    setAuthBusy(true);
    setStatusBanner(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Google Sign-In failed.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setStatusBanner({
        tone: 'info',
        text: 'Signed out. Your saved reports stay safely in your account.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  // Step Snapshot Evaluation (P1 MistakeBox, P2 Twin Check, P6 Copy-proof)
  const handleCheckStepImage = async () => {
    setStatusBanner(null);
    markStudentActivity();
    let imageBase64: string | null = null;
    let mimeType = 'image/jpeg';

    if (mode === 'notebook') {
      imageBase64 = notebookRef.current?.captureJpegBase64() || null;
    } else if (mode === 'live') {
      imageBase64 = captureCurrentVideoFrame();
    } else if (mode === 'step-photo' && uploadedImageDataUrl) {
      const match = uploadedImageDataUrl.match(/^data:(image\/\w+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        imageBase64 = match[2];
      }
    }

    if (!imageBase64) {
      setStatusBanner({
        tone: 'info',
        text:
          mode === 'step-photo'
            ? 'Please upload or capture a notebook photo first.'
            : mode === 'live'
              ? 'Turn on your camera first, or switch to the Ruled Notebook.'
              : 'Write or stamp a working step on the ruled notebook first.',
      });
      return;
    }

    setAnalyzingStep(true);
    try {
      const response = await fetch('/api/tutor/analyze-step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          problemStatement: activeProblemStatement,
          topic: activeTopic,
          classLevel,
          language,
          studentNote: studentNote.trim(),
          copyProofMode,
          twinToken: activeTwinDraft?.twinToken,
          previousSteps: steps.map((s) => ({
            stepNumber: s.stepNumber,
            expressionRead: s.expressionRead,
            verdict: s.verdict,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not evaluate step.');
      }

      await appendObservedStep({
        stepNumber: Number(data.stepNumber || steps.length + 1),
        stepIndex: Number(data.stepIndex || data.stepNumber || steps.length + 1),
        expressionRead: String(data.expressionRead || 'Working line'),
        verdict:
          data.verdict === 'mistake' || data.verdict === 'needs_clarity'
            ? data.verdict
            : 'correct',
        mistakeType: String(data.mistakeType || 'None'),
        hintText: String(data.hintText || 'Check your working step carefully.'),
        encouragement: String(data.encouragement || 'Good effort!'),
        highlightRegion: String(data.highlightRegion || ''),
        mistakeBox: Array.isArray(data.mistakeBox) ? (data.mistakeBox as MistakeBox) : undefined,
        explainRequired: Boolean(data.explainRequired),
        isProblemSolved: Boolean(data.isProblemSolved),
        twinSolved: Boolean(data.twinSolved),
        sourceMode: mode,
      });
      setStudentNote('');
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to analyze working step.',
      });
    } finally {
      setAnalyzingStep(false);
    }
  };

  // Doubt Question Handler
  const handleAskDoubt = async (question: string) => {
    markStudentActivity();
    if (live.connectionState === 'connected') {
      live.sendLiveText(question);
      return;
    }

    setIsAskingDoubt(true);
    setStatusBanner(null);
    try {
      const response = await fetch('/api/tutor/ask-hint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          problemStatement: activeProblemStatement,
          topic: activeTopic,
          classLevel,
          language,
          hintLevel: 1,
          previousSteps: steps.map((s) => ({
            stepNumber: s.stepNumber,
            expressionRead: s.expressionRead,
            verdict: s.verdict,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to get hint.');
      setDoubtReply(data.reply);
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not fetch Socratic hint.',
      });
    } finally {
      setIsAskingDoubt(false);
    }
  };

  // P4 Hint Ladder Escalation ("Need more help?")
  const handleEscalateHint = async (stepId: string) => {
    const target = steps.find((s) => s.id === stepId);
    if (!target) return;
    markStudentActivity();

    const currentLvl = target.hintLevel ?? (target.verdict === 'mistake' ? 1 : 0);
    const nextLvl = Math.min(GURU_CLIENT_CONFIG.pedagogy.maxHintLevel, currentLvl + 1) as HintLevel;
    setEscalatingStepId(stepId);

    try {
      const response = await fetch('/api/tutor/ask-hint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: `Student needs a Level ${nextLvl} hint for Step ${target.stepIndex || target.stepNumber} (${target.expressionRead}) — mistake category: ${target.mistakeType}`,
          problemStatement: activeProblemStatement,
          topic: activeTopic,
          classLevel,
          language,
          hintLevel: nextLvl,
          previousSteps: steps.map((s) => ({
            stepNumber: s.stepNumber,
            expressionRead: s.expressionRead,
            verdict: s.verdict,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to escalate hint.');

      const replyText = String(data.reply || target.hintText);
      setSteps((prev) =>
        prev.map((s) =>
          s.id === stepId ? { ...s, hintLevel: nextLvl, hintText: replyText } : s
        )
      );

      if (live.connectionState === 'connected') {
        live.sendContextUpdate({
          problemStatement: activeProblemStatement,
          topic: activeTopic,
          classLevel,
          language,
          hintLevel: nextLvl,
          copyProofMode,
          mode,
        });
      }

      if (user && user.emailVerified && activeSessionId) {
        await updateSessionStepState({
          sessionId: activeSessionId,
          stepId,
          hintLevel: nextLvl,
          hintText: replyText,
        });
      }
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to fetch deeper hint.',
      });
    } finally {
      setEscalatingStepId(null);
    }
  };

  // P2 Generate & Load Twin Problem from a CHECK STEP card
  const handleTryTwinProblem = async (step: SessionStep) => {
    markStudentActivity();
    setLoadingTwinStepId(step.id);
    setStatusBanner(null);

    const prevSessionId = activeSessionId;
    try {
      const response = await fetch('/api/tutor/twin-problem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalProblem: activeProblemStatement,
          mistakeCategory: step.mistakeType || activeTopic,
          topic: activeTopic,
          classLevel,
          language,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not generate twin problem.');

      const draft: TwinProblemDraft = {
        twinToken: String(data.twinToken),
        title: String(data.title || `Twin: ${activeTopic}`),
        topic: String(data.topic || activeTopic),
        problemStatement: String(data.problemStatement || activeProblemStatement),
        targetsMistake: String(data.targetsMistake || step.mistakeType),
        sourceStepId: step.id,
        fixed: false,
      };

      setTwinSourceContext({ sessionId: prevSessionId, stepId: step.id });
      setActiveTwinDraft(draft);
      setTwinAttemptInput('');
      setCustomMode(true);
      setCustomTitle(draft.title);
      setCustomTopic(draft.topic);
      setCustomStatement(draft.problemStatement);
      setActiveSessionId(null);
      setSteps([]);
      setDoubtReply(null);
      clearHighlight();
      if (mode === 'teach') setMode('notebook');
      notebookRef.current?.clearNotebook();
      document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate twin problem.',
      });
    } finally {
      setLoadingTwinStepId(null);
    }
  };

  // P2 Quick Twin Answer Check (server compares against confidential expectedAnswer)
  const handleVerifyTwinAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTwinDraft || !twinAttemptInput.trim() || verifyingTwin) return;
    markStudentActivity();
    setVerifyingTwin(true);

    try {
      const response = await fetch('/api/tutor/verify-twin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          twinToken: activeTwinDraft.twinToken,
          studentAttempt: twinAttemptInput.trim(),
          language,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Twin verification failed.');

      if (data.solved) {
        await markTwinSolvedSuccess();
        setDoubtReply(String(data.feedback || 'Shabash! Twin problem solved!'));
      } else {
        setDoubtReply(String(data.feedback || 'Check your step carefully and try again.'));
      }
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to check twin attempt.',
      });
    } finally {
      setVerifyingTwin(false);
    }
  };

  // P6 Verify student explanation for anti-copy check
  const handleVerifyExplanation = async (stepId: string, explanation: string) => {
    const target = steps.find((s) => s.id === stepId);
    if (!target) return;
    markStudentActivity();
    setVerifyingStepId(stepId);

    try {
      const response = await fetch('/api/tutor/verify-explanation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemStatement: activeProblemStatement,
          expressionRead: target.expressionRead,
          explanation,
          classLevel,
          language,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Explanation check failed.');

      const understood = Boolean(data.understood);
      const nextStatus = understood ? ('explained' as const) : ('needs_clarity' as const);
      const nextVerdict = understood ? ('explained' as const) : ('needs_clarity' as const);
      const replyText = String(data.feedback || '');

      setSteps((prev) =>
        prev.map((s) =>
          s.id === stepId
            ? {
                ...s,
                verdict: nextVerdict,
                explainStatus: nextStatus,
                hintText: replyText || s.hintText,
              }
            : s
        )
      );

      if (user && user.emailVerified && activeSessionId) {
        await updateSessionStepState({
          sessionId: activeSessionId,
          stepId,
          verdict: nextVerdict,
          explainStatus: nextStatus,
          hintText: replyText || target.hintText,
        });
      }
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not verify explanation.',
      });
    } finally {
      setVerifyingStepId(null);
    }
  };

  // P5 Teach Guru handlers
  const handleStartTeachGuru = useCallback(async () => {
    markStudentActivity();
    setLoadingTeach(true);
    setStatusBanner(null);
    setTeachCaught(false);
    setTeachAttempts(0);
    setTeachFeedback(null);

    try {
      const response = await fetch('/api/tutor/teach-guru/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemTitle: activeProblemTitle,
          problemStatement: activeProblemStatement,
          topic: activeTopic,
          classLevel,
          language,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not start Teach Guru.');

      setTeachExercise(data as TeachGuruExercise);
      if (live.connectionState === 'connected') {
        live.sendContextUpdate({
          problemStatement: activeProblemStatement,
          topic: activeTopic,
          classLevel,
          language,
          copyProofMode,
          mode: 'teach',
        });
      }
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed generating Teach Guru attempt.',
      });
    } finally {
      setLoadingTeach(false);
    }
  }, [
    activeProblemStatement,
    activeProblemTitle,
    activeTopic,
    classLevel,
    copyProofMode,
    language,
    live,
    markStudentActivity,
  ]);

  const handleCheckTeachFix = async (chosenStepNumber: number, explanation: string) => {
    if (!teachExercise) return;
    markStudentActivity();
    setCheckingTeachFix(true);
    const nextAttempts = teachAttempts + 1;
    setTeachAttempts(nextAttempts);

    try {
      const response = await fetch('/api/tutor/teach-guru/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teachToken: teachExercise.teachToken,
          chosenStepNumber,
          explanation,
          language,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Teach Guru check failed.');

      const caughtNow = Boolean(data.caught);
      setTeachFeedback(String(data.feedback || ''));
      if (caughtNow) {
        setTeachCaught(true);
        recordFixedMistake(1);
        if (data.mistakeCategory) {
          setTeachMistakeCategory(String(data.mistakeCategory));
        }
      }

      await appendObservedStep({
        stepNumber: nextAttempts,
        stepIndex: chosenStepNumber,
        expressionRead: `Taught Guru on Step ${chosenStepNumber}: ${explanation}`,
        verdict: caughtNow ? 'correct' : 'mistake',
        mistakeType: caughtNow ? 'Spotted Guru Mistake' : 'Keep inspecting Guru steps',
        hintText: String(data.feedback || ''),
        encouragement: caughtNow ? 'Great teaching!' : 'Look closely at another step.',
        sourceMode: 'teach',
      });
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed checking your fix.',
      });
    } finally {
      setCheckingTeachFix(false);
    }
  };

  // P9 Textbook Snap Import
  const handleTextbookPhotoImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    markStudentActivity();
    setImportingTextbook(true);
    setStatusBanner(null);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result !== 'string') return;
        const match = reader.result.match(/^data:(image\/\w+);base64,(.+)$/);
        if (!match) return;

        const res = await fetch('/api/tutor/textbook-import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mimeType: match[1],
            imageBase64: match[2],
            classLevel,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not extract questions.');
        const list = Array.isArray(data.problems) ? (data.problems as ExtractedTextbookProblem[]) : [];
        setExtractedProblems(list);
        if (list.length === 0) {
          setStatusBanner({
            tone: 'info',
            text: 'No clear maths questions detected on that photo. Try a sharper angle.',
          });
        }
      } catch (err) {
        setStatusBanner({
          tone: 'error',
          text: err instanceof Error ? err.message : 'Textbook import failed.',
        });
      } finally {
        setImportingTextbook(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Finish Session & Generate Weak-Spot Report (P3, P4, P5, P6)
  const handleFinishSessionAndReport = async () => {
    setGeneratingReport(true);
    setStatusBanner(null);
    markStudentActivity();

    try {
      if (live.connectionState === 'connected') {
        live.stopLive();
      }

      const sid = await ensureSessionId();
      const { hintsUsedByLevel, independenceScore } = computeHintMetrics(steps);

      const copyProofChecks = steps.filter((s) => s.explainRequired);
      const copyProofSummary: CopyProofSummary = {
        enabled: copyProofMode,
        checksTriggered: copyProofChecks.length,
        explainedCount: copyProofChecks.filter(
          (s) => s.explainStatus === 'explained' || s.verdict === 'explained'
        ).length,
        needsClarityCount: copyProofChecks.filter((s) => s.explainStatus === 'needs_clarity').length,
      };

      const isTeachSession = mode === 'teach' || Boolean(teachExercise && teachAttempts > 0);
      const teachSummary = isTeachSession
        ? {
            caught: teachCaught,
            attempts: teachAttempts,
            mistakeCategory: teachMistakeCategory,
          }
        : undefined;

      const response = await fetch('/api/tutor/weak-spot-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemTitle: activeProblemTitle,
          problemStatement: activeProblemStatement,
          topic: activeTopic,
          classLevel,
          language,
          markingScheme: customMode ? undefined : selectedProblem.markingScheme,
          independenceScore,
          hintsUsedByLevel,
          teachSummary,
          copyProofSummary,
          steps: steps.map((s) => ({
            stepNumber: s.stepNumber,
            expressionRead: s.expressionRead,
            verdict: s.verdict,
            mistakeType: s.mistakeType,
            hintLevel: s.hintLevel ?? 0,
            explainStatus: s.explainStatus,
            hintText: s.hintText,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not generate report.');

      const reportId = user && user.emailVerified ? makeDocId('rep') : `local-${Date.now()}`;
      let savedReport: WeakSpotReport;

      if (user && user.emailVerified) {
        const mistakeCount = steps.filter((s) => s.verdict === 'mistake').length;
        await completeTutoringSession({
          sessionId: sid,
          stepCount: steps.length,
          mistakeCount,
          teachCaught: teachSummary?.caught,
          teachAttempts: teachSummary?.attempts,
        });
        savedReport = await saveWeakSpotReport({
          reportId,
          sessionId: sid,
          ownerId: user.uid,
          problemTitle: activeProblemTitle,
          topic: activeTopic,
          classLevel,
          language,
          summaryForStudent: String(data.summaryForStudent || ''),
          summaryForParentTeacher: String(data.summaryForParentTeacher || ''),
          recurringMistakes: Array.isArray(data.recurringMistakes) ? data.recurringMistakes : [],
          strengths: Array.isArray(data.strengths) ? data.strengths : [],
          nextPracticePrompt: String(data.nextPracticePrompt || ''),
          accuracyScore: Number(data.accuracyScore ?? 80),
          stepMarks: data.stepMarks,
          independenceScore,
          hintsUsedByLevel,
          teachSummary,
          copyProofSummary,
        });
      } else {
        savedReport = {
          id: reportId,
          sessionId: sid,
          ownerId: 'guest',
          problemTitle: activeProblemTitle,
          topic: activeTopic,
          classLevel,
          language,
          summaryForStudent: String(data.summaryForStudent || ''),
          summaryForParentTeacher: String(data.summaryForParentTeacher || ''),
          recurringMistakes: Array.isArray(data.recurringMistakes) ? data.recurringMistakes : [],
          strengths: Array.isArray(data.strengths) ? data.strengths : [],
          nextPracticePrompt: String(data.nextPracticePrompt || ''),
          accuracyScore: Number(data.accuracyScore ?? 80),
          stepMarks: data.stepMarks,
          independenceScore,
          hintsUsedByLevel,
          teachSummary,
          copyProofSummary,
          createdAtMs: Date.now(),
        };
      }

      const nextReports = [savedReport, ...reports];
      setReports(nextReports);
      setActiveReport(savedReport);
      if (user && user.emailVerified && joinedClassroomCodes.length > 0) {
        void syncJoinedClassroomsSummary({
          classCodes: joinedClassroomCodes,
          studentUid: user.uid,
          studentName: user.displayName || 'Student',
          classLevel,
          reports: nextReports,
          mistakesFixedWeek: mistakesFixedThisWeek,
        });
      }
      setStatusBanner({
        tone: 'success',
        text: user
          ? 'Weak-spot report generated and saved to your account.'
          : 'Weak-spot report generated below. Sign in with Google to save reports across sessions.',
      });

      document.getElementById('reports')?.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed generating weak-spot report.',
      });
    } finally {
      setGeneratingReport(false);
    }
  };

  // Start fresh problem / reset session
  const handleStartNewSession = useCallback(
    (problem?: MathProblem) => {
      markStudentActivity();
      clearHighlight();
      if (live.connectionState === 'connected') {
        live.stopLive();
      }
      if (problem) {
        setCustomMode(false);
        setSelectedProblem(problem);
        setClassLevel(problem.classLevel);
      }
      setActiveSessionId(null);
      setSteps([]);
      setDoubtReply(null);
      setActiveTwinDraft(null);
      setTwinSourceContext(null);
      setActiveRevisionItemId(null);
      setTeachExercise(null);
      setTeachCaught(false);
      setTeachAttempts(0);
      setTeachFeedback(null);
      setUploadedImageDataUrl(null);
      setStatusBanner(null);
      notebookRef.current?.clearNotebook();
    },
    [clearHighlight, live, markStudentActivity]
  );

  // Practice weak-spot follow-up directly (hooks into P2 Twin when mistake context available)
  const handlePracticeWeakSpot = async (
    promptStatement: string,
    topic: string,
    targetClass: ClassLevel
  ) => {
    markStudentActivity();
    clearHighlight();
    setCustomMode(true);
    setCustomTitle(`Targeted Drill: ${topic}`);
    setCustomStatement(promptStatement);
    setCustomTopic(topic);
    setClassLevel(targetClass);
    setActiveSessionId(null);
    setSteps([]);
    setDoubtReply(null);
    setActiveTwinDraft(null);
    if (mode === 'teach') setMode('notebook');
    notebookRef.current?.clearNotebook();
    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });

    const mistakeCtx = activeReport?.recurringMistakes?.[0] || topic;
    try {
      const res = await fetch('/api/tutor/twin-problem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalProblem: promptStatement,
          mistakeCategory: mistakeCtx,
          topic,
          classLevel: targetClass,
          language,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setActiveTwinDraft({
          twinToken: String(data.twinToken),
          title: String(data.title || `Twin Drill: ${topic}`),
          topic: String(data.topic || topic),
          problemStatement: String(data.problemStatement || promptStatement),
          targetsMistake: String(data.targetsMistake || mistakeCtx),
          fixed: false,
        });
        setCustomTitle(String(data.title || `Twin Drill: ${topic}`));
        setCustomStatement(String(data.problemStatement || promptStatement));
      }
    } catch {
      // Fall back cleanly to promptStatement already loaded above
    }
  };

  // Start a Today's 3 Daily Revision item
  const handleStartDailyItem = (item: DailyRevisionItem) => {
    markStudentActivity();
    clearHighlight();
    setActiveRevisionItemId(item.id);
    setCustomMode(true);
    setCustomTitle(item.title);
    setCustomTopic(item.topic);
    setCustomStatement(item.problemStatement);
    setClassLevel(item.classLevel);
    setActiveSessionId(null);
    setSteps([]);
    setDoubtReply(null);
    setActiveTwinDraft(null);
    if (mode === 'teach') setMode('notebook');
    notebookRef.current?.clearNotebook();
    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleMarkDailyDone = () => {
    if (!dailyPlan) return;
    const newlyCompleted = dailyPlan.items.filter((it) => !it.completed).length;
    if (newlyCompleted > 0) {
      recordFixedMistake(newlyCompleted);
    }
    const nextPlan: DailyRevisionPlan = {
      ...dailyPlan,
      doneForDay: true,
      items: dailyPlan.items.map((it) => ({ ...it, completed: true })),
    };
    setDailyPlan(nextPlan);
    const cacheKey = `guru_daily_revision_${user?.uid || 'guest'}_${dailyPlan.dateKey}`;
    if (user && user.emailVerified) {
      void saveDailyRevision(user.uid, nextPlan, dailyPlanExistsInDb);
      setDailyPlanExistsInDb(true);
    } else {
      localStorage.setItem(cacheKey, JSON.stringify(nextPlan));
    }
  };

  // Handle file upload for Step-Photo mode
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    clearHighlight();
    markStudentActivity();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleLiveVoice = async () => {
    markStudentActivity();
    if (live.connectionState === 'connected' || live.connectionState === 'connecting') {
      live.stopLive();
      return;
    }
    if (mode === 'live' && !cameraActive) {
      await startCamera(facingMode);
    }
    await live.startLive({
      problemStatement: activeProblemStatement,
      topic: activeTopic,
      classLevel,
      language,
      copyProofMode,
      mode,
    });
  };

  const handleDeleteReport = async (reportId: string) => {
    try {
      await deleteWeakSpotReport(reportId);
      setReports((prev) => {
        const next = prev.filter((r) => r.id !== reportId);
        if (activeReport?.id === reportId) {
          setActiveReport(next[0] || null);
        }
        return next;
      });
    } catch (err) {
      setStatusBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete report.',
      });
    }
  };

  const aggregateWeakSpotStats = useMemo(() => {
    const totalReports = reports.length;
    const avgAccuracy =
      totalReports > 0
        ? Math.round(reports.reduce((sum, r) => sum + r.accuracyScore, 0) / totalReports)
        : 0;
    const indepReports = reports.filter((r) => typeof r.independenceScore === 'number');
    const avgIndependence =
      indepReports.length > 0
        ? Math.round(
            indepReports.reduce((sum, r) => sum + (r.independenceScore ?? 0), 0) /
              indepReports.length
          )
        : null;
    return {
      totalReports,
      totalSessions: pastSessions.length,
      avgAccuracy,
      avgIndependence,
    };
  }, [pastSessions.length, reports]);

  const mistakesFixedThisWeek = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const localWeek = fixedEventsMs.filter((ts) => ts >= weekAgo).length;
    const reportWeekEvidence = reports
      .filter((r) => r.createdAtMs >= weekAgo)
      .reduce(
        (sum, r) =>
          sum +
          (r.teachSummary?.caught ? 1 : 0) +
          (r.copyProofSummary?.explainedCount || 0),
        0
      );
    return Math.max(localWeek, reportWeekEvidence);
  }, [fixedEventsMs, reports]);

  const firstName = user?.displayName?.split(' ')[0] || 'Student';

  if (isEvalRoute) {
    return (
      <Suspense fallback={<div className="p-8 text-sm text-slate-600">Loading evaluation results...</div>}>
        <EvalResultsView
          onBack={() => {
            window.location.hash = '';
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#studio"
            className="text-xl font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            Guru
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#studio"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Tutor Studio
            </a>
            <a
              href="#reports"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Weak-Spot Reports
            </a>
            <a
              href="#topics"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Class 5–10 Topics
            </a>
            <a
              href="#why-guru"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Why Guru
            </a>
          </nav>

          <div className="shrink-0">
            {authReady && user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                Sign Out ({firstName})
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                {authBusy ? 'Signing In...' : 'Sign In with Google'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero + Interactive Two-Zone Tutoring Studio */}
        <section id="studio" className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-14 space-y-6">
          {/* Editorial Lead-In */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-5 border-b border-slate-200">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-medium text-amber-700">{t.heroEyebrow}</div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
                {t.heroTitle}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {t.heroSubtitle}
              </p>
            </div>

            {/* Language & Class Controls */}
            <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                    {t.languageLabel}:
                  </span>
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void handleChangePreferences(classLevel, opt.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                          language === opt.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.nativeLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <select
                  value={classLevel}
                  onChange={(e) =>
                    void handleChangePreferences(e.target.value as ClassLevel, language)
                  }
                  aria-label="Select class level"
                  className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 min-h-[40px]"
                >
                  {CLASS_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <div className="text-xs text-slate-500">
                Sample hint ({activeLanguageMeta.label}):{' '}
                <span className="text-slate-700 font-medium">{activeLanguageMeta.hintPreview}</span>
              </div>
            </div>
          </div>

          {/* Global Feedback / Error Alert */}
          {(statusBanner || live.errorMessage) && (
            <div
              className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
                statusBanner?.tone === 'error' || live.errorMessage
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : statusBanner?.tone === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-sky-50 border-sky-200 text-sky-900'
              }`}
            >
              <span>{live.errorMessage || statusBanner?.text}</span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="text-xs font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 4-Step Guru Solution Flow Strip */}
          <SolutionFlowStrip
            activeMode={mode}
            strings={t.flowSteps}
            onSelectMode={(nextMode) => {
              if (nextMode !== 'live') stopCamera();
              setMode(nextMode);
              if (nextMode === 'teach' && !teachExercise) {
                void handleStartTeachGuru();
              }
            }}
            onOpenReports={() => {
              document.getElementById('reports')?.scrollIntoView({ behavior: 'smooth' });
            }}
          />

          {/* Class-wise Problem Bar + Copy-Proof Toggle + 4 Mode Switcher */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                {CLASS_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setCustomMode(false);
                      void handleChangePreferences(lvl, language);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      !customMode && classLevel === lvl
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>

              <select
                value={customMode ? '__custom__' : selectedProblem.id}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__custom__') {
                    setCustomMode(true);
                    setActiveSessionId(null);
                    setSteps([]);
                    setDoubtReply(null);
                    setActiveTwinDraft(null);
                    clearHighlight();
                  } else {
                    const found = CURRICULUM_PROBLEMS.find((p) => p.id === val);
                    if (found) handleStartNewSession(found);
                  }
                }}
                aria-label="Choose a class-wise maths problem"
                className="px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-900 max-w-md w-full sm:w-auto min-h-[40px]"
              >
                <optgroup label={`${classLevel} Questions (${classProblems.length})`}>
                  {classProblems.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} · {p.topic}
                    </option>
                  ))}
                </optgroup>
                <option value="__custom__">+ Enter Custom Homework / Textbook Snap</option>
              </select>

              <div className="text-xs text-slate-500">
                <span>{activeTopic}</span>
                <span aria-hidden="true"> · </span>
                <span>{classLevel}</span>
              </div>

              {/* P6 Copy-proof mode toggle */}
              <button
                type="button"
                onClick={() => setCopyProofMode((v) => !v)}
                title={t.actions.copyProofDesc}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                  copyProofMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                {t.actions.copyProofLabel}: {copyProofMode ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* 4 Input Modes: Notebook, Live Camera+Voice, Step Photo, Teach Guru */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit shrink-0">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode('notebook');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                  mode === 'notebook'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <NotebookPen className="w-3.5 h-3.5" />
                {t.modes.notebook}
              </button>
              <button
                type="button"
                onClick={() => setMode('live')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                  mode === 'live'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                {t.modes.live}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode('step-photo');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                  mode === 'step-photo'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {t.modes.stepPhoto}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode('teach');
                  if (!teachExercise) void handleStartTeachGuru();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                  mode === 'teach'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                {t.modes.teach}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  if (live.connectionState === 'connected') live.stopLive();
                  setMode('test-paper');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                  mode === 'test-paper'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                {t.modes.testPaper}
              </button>
            </div>
          </div>

          {/* Two-Zone Sandbox Stage (or Full-Width Test Paper Checker) */}
          {mode === 'test-paper' ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading Check Test Paper...</div>}>
                <TestPaperCheckerPanel
                  classLevel={classLevel}
                  language={language}
                  strings={t.testPaper}
                  onRetryQuestion={(q: TestPaperQuestionResult) => {
                    markStudentActivity();
                    clearHighlight();
                    setCustomMode(true);
                    setCustomTitle(`${q.questionNumber}: ${q.topic}`);
                    setCustomTopic(q.topic);
                    setCustomStatement(q.problemStatement);
                    setActiveSessionId(null);
                    setSteps([]);
                    setDoubtReply(null);
                    setActiveTwinDraft(null);
                    setMode('notebook');
                    notebookRef.current?.clearNotebook();
                    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  onPracticeTwin={(drill: TestPaperTwinDrill) => {
                    setMode('notebook');
                    void handlePracticeWeakSpot(drill.problemStatement, drill.topic, classLevel);
                  }}
                  onSavePaperReport={async (paperResult: TestPaperCheckResult) => {
                    const pct =
                      paperResult.totalPossible > 0
                        ? Math.max(
                            0,
                            Math.min(
                              100,
                              Math.round((paperResult.totalAwarded / paperResult.totalPossible) * 100)
                            )
                          )
                        : 100;
                    const weakCategories = paperResult.groupedMistakes.map((g) => g.category);
                    const topTopic =
                      paperResult.questions.find((q) => q.status !== 'correct')?.topic ||
                      paperResult.questions[0]?.topic ||
                      'Test Paper Review';
                    const followUpPrompt =
                      paperResult.twinDrills[0]?.problemStatement ||
                      'Practise the flagged test paper questions step by step.';
                    const strengthsList = paperResult.questions
                      .filter((q) => q.status === 'correct')
                      .slice(0, 4)
                      .map((q) => `${q.questionNumber}: ${q.topic}`);

                    let savedReport: WeakSpotReport;
                    const sid = makeDocId('sess');
                    const reportId = user && user.emailVerified ? makeDocId('rep') : `local-${Date.now()}`;

                    if (user && user.emailVerified) {
                      await createTutoringSession({
                        sessionId: sid,
                        ownerId: user.uid,
                        problemTitle: paperResult.paperTitle,
                        problemStatement: paperResult.overallSummary.slice(0, 900) || paperResult.paperTitle,
                        topic: topTopic,
                        classLevel,
                        language,
                        mode: 'test-paper',
                        sessionType: 'solve',
                        copyProofMode,
                      });
                      const wrongCount = paperResult.questions.filter((q) => q.status !== 'correct').length;
                      await completeTutoringSession({
                        sessionId: sid,
                        stepCount: paperResult.questions.length,
                        mistakeCount: wrongCount,
                      });
                      savedReport = await saveWeakSpotReport({
                        reportId,
                        sessionId: sid,
                        ownerId: user.uid,
                        problemTitle: paperResult.paperTitle,
                        topic: topTopic,
                        classLevel,
                        language,
                        summaryForStudent: paperResult.overallSummary,
                        summaryForParentTeacher: `Full test paper checked (${paperResult.totalAwarded}/${paperResult.totalPossible} estimated). ${paperResult.overallSummary}`,
                        recurringMistakes: weakCategories,
                        strengths: strengthsList.length > 0 ? strengthsList : ['Completed full test paper attempt'],
                        nextPracticePrompt: followUpPrompt,
                        accuracyScore: pct,
                        independenceScore: pct,
                        stepMarks: {
                          estimatedScore: paperResult.totalAwarded,
                          totalMarks: Math.max(1, paperResult.totalPossible),
                          perStep: paperResult.questions.slice(0, 10).map((q, idx) => ({
                            stepIndex: idx + 1,
                            awarded: q.awardedMarks,
                            possible: q.possibleMarks,
                            reason: `${q.questionNumber}: ${q.mistakeCategory === 'None' ? 'Correct' : q.mistakeCategory}`,
                          })),
                        },
                      });
                    } else {
                      savedReport = {
                        id: reportId,
                        sessionId: sid,
                        ownerId: 'guest',
                        problemTitle: paperResult.paperTitle,
                        topic: topTopic,
                        classLevel,
                        language,
                        summaryForStudent: paperResult.overallSummary,
                        summaryForParentTeacher: `Full test paper checked (${paperResult.totalAwarded}/${paperResult.totalPossible} estimated). ${paperResult.overallSummary}`,
                        recurringMistakes: weakCategories,
                        strengths: strengthsList.length > 0 ? strengthsList : ['Completed full test paper attempt'],
                        nextPracticePrompt: followUpPrompt,
                        accuracyScore: pct,
                        independenceScore: pct,
                        stepMarks: {
                          estimatedScore: paperResult.totalAwarded,
                          totalMarks: Math.max(1, paperResult.totalPossible),
                          perStep: paperResult.questions.slice(0, 10).map((q, idx) => ({
                            stepIndex: idx + 1,
                            awarded: q.awardedMarks,
                            possible: q.possibleMarks,
                            reason: `${q.questionNumber}: ${q.mistakeCategory === 'None' ? 'Correct' : q.mistakeCategory}`,
                          })),
                        },
                        createdAtMs: Date.now(),
                      };
                    }

                    const nextReports = [savedReport, ...reports];
                    setReports(nextReports);
                    setActiveReport(savedReport);
                    if (user && user.emailVerified && joinedClassroomCodes.length > 0) {
                      void syncJoinedClassroomsSummary({
                        classCodes: joinedClassroomCodes,
                        studentUid: user.uid,
                        studentName: user.displayName || 'Student',
                        classLevel,
                        reports: nextReports,
                        mistakesFixedWeek: mistakesFixedThisWeek,
                      });
                    }
                    setStatusBanner({
                      tone: 'success',
                      text: 'Test paper summary added to Weak-Spot Reports.',
                    });
                  }}
                />
              </Suspense>
            </div>
          ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Zone (60%): Active Problem + Notebook / Camera / Photo / Teach Guru */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
              {/* P2 Twin Problem Tracking Banner */}
              {activeTwinDraft && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-amber-900">
                      Twin Problem · Target fix: {activeTwinDraft.targetsMistake}
                    </div>
                    {activeTwinDraft.fixed && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t.timeline.twinFixedBadge}
                      </span>
                    )}
                  </div>
                  {!activeTwinDraft.fixed && (
                    <form onSubmit={handleVerifyTwinAttempt} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={twinAttemptInput}
                        onChange={(e) => {
                          setTwinAttemptInput(e.target.value);
                          markStudentActivity();
                        }}
                        placeholder="Quick check: type final answer after solving above (e.g. 5 or x = 4)"
                        className="flex-1 px-3 py-2 text-xs bg-white border border-amber-200 rounded-lg font-mono-math"
                      />
                      <button
                        type="submit"
                        disabled={!twinAttemptInput.trim() || verifyingTwin}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0 min-h-[38px]"
                      >
                        {verifyingTwin ? '...' : t.actions.verifyTwin}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Active Problem Header (with P9 Textbook Snap Import in Custom Mode) */}
              {customMode ? (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Custom Homework Problem
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[36px]">
                      <Upload className="w-3.5 h-3.5 text-amber-600" />
                      {importingTextbook ? t.actions.importingTextbook : t.actions.importTextbook}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleTextbookPhotoImport}
                        disabled={importingTextbook}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {extractedProblems.length > 0 && (
                    <div className="space-y-1.5 p-2.5 rounded-lg bg-white border border-slate-200">
                      <div className="text-xs font-semibold text-amber-800">
                        {t.actions.pickTextbookProblem}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {extractedProblems.map((prob, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setCustomTitle(prob.title);
                              setCustomTopic(prob.topic);
                              setCustomStatement(prob.problemStatement);
                              setActiveSessionId(null);
                              setSteps([]);
                              clearHighlight();
                            }}
                            className="text-left p-2 rounded-lg border border-slate-200 hover:border-amber-400 bg-slate-50/70 text-xs space-y-0.5"
                          >
                            <div className="font-semibold text-slate-900 truncate">
                              {prob.title} · {prob.topic}
                            </div>
                            <div className="text-slate-600 font-mono-math line-clamp-2">
                              {prob.problemStatement}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => {
                        setCustomTitle(e.target.value);
                        markStudentActivity();
                      }}
                      placeholder="Problem title (e.g., Homework Q4)"
                      className="px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={customTopic}
                      onChange={(e) => {
                        setCustomTopic(e.target.value);
                        markStudentActivity();
                      }}
                      placeholder="Topic (e.g., Linear Equations)"
                      className="px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    value={customStatement}
                    onChange={(e) => {
                      setCustomStatement(e.target.value);
                      markStudentActivity();
                    }}
                    placeholder="Type the maths question here (e.g., Solve 5(x - 2) = 3x + 4)"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-math"
                  />
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-amber-400 font-medium mb-1">
                      Current Problem · {selectedProblem.classLevel}
                      {selectedProblem.markingScheme
                        ? ` · ${selectedProblem.markingScheme.totalMarks} Marks (CBSE)`
                        : ''}
                    </div>
                    <div className="text-base sm:text-lg font-semibold font-mono-math">
                      {selectedProblem.statement}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStartNewSession()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 text-xs font-medium whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {t.actions.resetWork}
                  </button>
                </div>
              )}

              {/* Workspace Stage based on Mode */}
              {mode === 'notebook' && (
                <RuledNotebookCanvas
                  ref={notebookRef}
                  problemStatement={activeProblemStatement}
                  sampleSteps={customMode ? undefined : selectedProblem.sampleSteps}
                  sampleMistakeLine={customMode ? undefined : selectedProblem.sampleMistakeLine}
                  loadDemoLabel={t.actions.loadDemo}
                  mistakeBox={activeMistakeBox}
                  mistakeLabel={activeMistakeLabel}
                  onDismissHighlight={clearHighlight}
                  onStudentActivity={markStudentActivity}
                />
              )}

              {mode === 'live' && (
                <div className="space-y-3">
                  <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-[16/10] flex items-center justify-center border border-slate-800">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                    />
                    {cameraActive && (
                      <MistakeBoxOverlay
                        box={activeMistakeBox}
                        label={activeMistakeLabel}
                        onDismiss={clearHighlight}
                      />
                    )}
                    {!cameraActive && (
                      <div className="text-center px-6 py-10 space-y-3">
                        <Camera className="w-10 h-10 text-slate-400 mx-auto" />
                        <p className="text-sm font-semibold text-white">
                          Point your camera at your maths notebook
                        </p>
                        <p className="text-xs text-slate-400 max-w-sm mx-auto">
                          Keep the notebook well lit. When Live Voice + Camera is active, Guru watches at 1 frame per second and points at mistakes in real time.
                        </p>
                        <button
                          type="button"
                          onClick={() => void startCamera(facingMode)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors min-h-[40px]"
                        >
                          <Camera className="w-4 h-4" />
                          Turn On Camera
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {cameraActive ? (
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 min-h-[38px]"
                        >
                          <CameraOff className="w-3.5 h-3.5" />
                          Stop Camera
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void startCamera(facingMode)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 min-h-[38px]"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          Start Camera
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const next = facingMode === 'environment' ? 'user' : 'environment';
                          setFacingMode(next);
                          if (cameraActive) void startCamera(next);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 min-h-[38px]"
                      >
                        <SwitchCamera className="w-3.5 h-3.5" />
                        Flip Camera
                      </button>
                    </div>
                    <span className="text-xs text-slate-500">
                      {cameraActive ? 'Camera feed ready for Guru' : 'Camera off'}
                    </span>
                  </div>
                </div>
              )}

              {mode === 'step-photo' && (
                <div className="space-y-3">
                  <label className="block rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100/70 transition-colors cursor-pointer p-6 text-center">
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    {uploadedImageDataUrl ? (
                      <div className="space-y-3">
                        <div className="relative inline-block mx-auto">
                          <img
                            src={uploadedImageDataUrl}
                            alt="Uploaded notebook step"
                            referrerPolicy="no-referrer"
                            className="max-h-72 rounded-lg border border-slate-200 object-contain bg-white block"
                          />
                          <MistakeBoxOverlay
                            box={activeMistakeBox}
                            label={activeMistakeLabel}
                            onDismiss={clearHighlight}
                          />
                        </div>
                        <div className="text-xs font-semibold text-slate-700">
                          Click to replace with next step photo
                        </div>
                      </div>
                    ) : (
                      <div className="py-8 space-y-2">
                        <ImagePlus className="w-9 h-9 text-slate-400 mx-auto" />
                        <p className="text-sm font-semibold text-slate-800">
                          Snap or upload a photo of your handwritten step
                        </p>
                        <p className="text-xs text-slate-500">
                          Works great as a low-bandwidth backup when you want step-by-step photo checking.
                        </p>
                      </div>
                    )}
                  </label>

                  <input
                    type="text"
                    value={studentNote}
                    onChange={(e) => {
                      setStudentNote(e.target.value);
                      markStudentActivity();
                    }}
                    placeholder="Optional note for Guru (e.g., 'Am I carrying correctly in Step 2?')"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              )}

              {mode === 'teach' && (
                <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading Teach Guru...</div>}>
                  <TeachGuruPanel
                    exercise={teachExercise}
                    loadingExercise={loadingTeach}
                    onGenerateExercise={handleStartTeachGuru}
                    onCheckFix={handleCheckTeachFix}
                    checkingFix={checkingTeachFix}
                    caught={teachCaught}
                    attempts={teachAttempts}
                    feedback={teachFeedback}
                    strings={t.teachMode}
                  />
                </Suspense>
              )}

              {/* Primary Action Controls */}
              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 mt-auto">
                <div className="flex flex-wrap items-center gap-2.5">
                  {mode !== 'teach' && (
                    <button
                      type="button"
                      onClick={() => void handleCheckStepImage()}
                      disabled={analyzingStep}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
                    >
                      <ScanEye className="w-4 h-4" />
                      {analyzingStep ? t.actions.checkingStep : t.actions.checkStep}
                    </button>
                  )}

                  {mode !== 'step-photo' && (
                    <button
                      type="button"
                      onClick={() => void handleToggleLiveVoice()}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[42px] ${
                        live.connectionState === 'connected'
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : live.connectionState === 'connecting'
                            ? 'bg-slate-700 text-white'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {live.connectionState === 'connected' ? (
                        <>
                          <PhoneOff className="w-4 h-4" />
                          {t.actions.stopLive}
                        </>
                      ) : live.connectionState === 'connecting' ? (
                        <>
                          <Mic className="w-4 h-4" />
                          {t.actions.connectingLive}
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" />
                          {t.actions.startLive}
                        </>
                      )}
                    </button>
                  )}

                  {live.connectionState === 'connected' && (
                    <button
                      type="button"
                      onClick={() => live.setIsMicMuted(!live.isMicMuted)}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[42px]"
                    >
                      {live.isMicMuted ? (
                        <>
                          <MicOff className="w-3.5 h-3.5 text-red-600" />
                          Mic Muted
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5 text-emerald-600" />
                          {live.tutorActivity === 'speaking'
                            ? 'Guru Speaking'
                            : live.tutorActivity === 'thinking'
                              ? 'Guru Checking'
                              : 'Mic Live'}
                        </>
                      )}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleFinishSessionAndReport()}
                  disabled={generatingReport}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
                >
                  <FileCheck2 className="w-4 h-4 text-slate-700" />
                  {generatingReport ? t.actions.buildingReport : t.actions.finishReport}
                </button>
              </div>
            </div>

            {/* Right Zone (40%): Step & Hint Deck */}
            <div className="lg:col-span-5">
              <StepHintTimeline
                steps={steps}
                transcripts={live.transcripts}
                language={language}
                strings={t.timeline}
                isLiveConnected={live.connectionState === 'connected'}
                onAskDoubt={handleAskDoubt}
                isAskingDoubt={isAskingDoubt}
                doubtReply={doubtReply}
                onEscalateHint={handleEscalateHint}
                escalatingStepId={escalatingStepId}
                onTryTwinProblem={handleTryTwinProblem}
                loadingTwinStepId={loadingTwinStepId}
                onVerifyExplanation={handleVerifyExplanation}
                verifyingStepId={verifyingStepId}
                hesitationVisible={hesitationVisible}
                onDismissHesitation={() => setHesitationVisible(false)}
                activeTwinFixed={Boolean(activeTwinDraft?.fixed)}
              />
            </div>
          </div>
          )}
        </section>

        {/* Weak-Spot Reports & Parent/Teacher Insights */}
        <section id="reports" className="border-t border-slate-200 bg-white py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-amber-700 mb-1">
                  Post-Session Diagnostics · Student, Parent &amp; Teacher
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                  Weak-Spot Reports &amp; Progress
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-6 text-sm">
                <div>
                  <span className="text-slate-500">Saved Reports: </span>
                  <span className="font-semibold text-slate-900 font-mono-math tabular-nums">
                    {aggregateWeakSpotStats.totalReports}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Sessions Logged: </span>
                  <span className="font-semibold text-slate-900 font-mono-math tabular-nums">
                    {aggregateWeakSpotStats.totalSessions}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Avg Step Accuracy: </span>
                  <span className="font-semibold text-slate-900 font-mono-math tabular-nums">
                    {aggregateWeakSpotStats.avgAccuracy}%
                  </span>
                </div>
                {aggregateWeakSpotStats.avgIndependence !== null && (
                  <div>
                    <span className="text-slate-500">Avg Independence: </span>
                    <span className="font-semibold text-emerald-700 font-mono-math tabular-nums">
                      {aggregateWeakSpotStats.avgIndependence}%
                    </span>
                  </div>
                )}
              </div>
            </div>

            {!user && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm text-slate-700">
                  Sign in with Google to save every tutoring session, weak-spot report, and daily revision progress to your study history.
                </p>
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={authBusy}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  Sign In to Save History
                </button>
              </div>
            )}

            <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading reports...</div>}>
              <MistakeTrendChart
                reports={reports}
                mistakesFixedThisWeek={mistakesFixedThisWeek}
                strings={t.trend}
              />

              <WeakSpotReportView
                reports={reports}
                activeReport={activeReport}
                language={language}
                strings={t.reports}
                onSelectReport={setActiveReport}
                onPracticeWeakSpot={handlePracticeWeakSpot}
                onDeleteReport={user ? handleDeleteReport : undefined}
              />

              <TeacherInsightsPanel
                reports={reports}
                onPracticeTopic={handlePracticeWeakSpot}
              />

              <ClassroomPanel
                user={user}
                classLevel={classLevel}
                reports={reports}
                mistakesFixedThisWeek={mistakesFixedThisWeek}
                strings={t.classroom}
                onSignIn={() => void handleSignIn()}
                onPracticeDrill={(prompt, topic, targetClass) => {
                  setMode('notebook');
                  void handlePracticeWeakSpot(prompt, topic, targetClass);
                }}
                onJoinedCodesChange={setJoinedClassroomCodes}
              />
            </Suspense>
          </div>
        </section>

        {/* Daily Revision ("Today's 3") & Class 6–10 Curriculum Deck */}
        <section id="topics" className="border-t border-slate-200 bg-[#F8FAFC] py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            {/* P9 Today's 3 Daily Revision */}
            <DailyRevisionCard
              plan={dailyPlan}
              loading={loadingDailyPlan}
              onStartItem={handleStartDailyItem}
              onMarkDoneForDay={handleMarkDailyDone}
              onRefresh={() =>
                void loadOrCreateDailyRevision(
                  user?.emailVerified ? user.uid : null,
                  classLevel,
                  language,
                  reports,
                  true
                )
              }
              strings={t.dailyRevision}
            />

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-amber-700 mb-1">
                  CBSE &amp; State Board Curriculum · Class-Wise Questions
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                  Class 5–10 Practice Deck
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setDeckClassFilter('All')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      deckClassFilter === 'All'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All Classes
                  </button>
                  {CLASS_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDeckClassFilter(lvl)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        deckClassFilter === lvl
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCustomMode(true);
                    setActiveSessionId(null);
                    setSteps([]);
                    setActiveTwinDraft(null);
                    clearHighlight();
                    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 text-xs font-semibold hover:bg-slate-50 w-fit whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Write Custom / Snap Textbook
                </button>
              </div>
            </div>

            <div className="space-y-8">
              {(deckClassFilter === 'All' ? CLASS_LEVELS : [deckClassFilter]).map((lvl) => {
                const items = getProblemsByClass(lvl);
                return (
                  <div key={lvl} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <h3 className="text-base font-semibold text-slate-900">{lvl}</h3>
                      <span className="text-xs text-slate-500 font-mono-math tabular-nums">
                        {items.length} questions
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {items.map((problem) => {
                        const isActive = !customMode && selectedProblem.id === problem.id;
                        return (
                          <button
                            key={problem.id}
                            type="button"
                            onClick={() => {
                              handleStartNewSession(problem);
                              document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className={`text-left p-5 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                              isActive
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div>
                              <div
                                className={`text-xs mb-1.5 ${
                                  isActive ? 'text-amber-300' : 'text-slate-500'
                                }`}
                              >
                                {problem.classLevel} · {problem.topic}
                                {problem.markingScheme
                                  ? ` · ${problem.markingScheme.totalMarks}M`
                                  : ''}
                              </div>
                              <h4 className="text-base font-semibold mb-2">{problem.title}</h4>
                              <p
                                className={`text-sm font-mono-math ${
                                  isActive ? 'text-slate-200' : 'text-slate-600'
                                }`}
                              >
                                {problem.statement}
                              </p>
                            </div>
                            <div
                              className={`text-xs font-semibold ${
                                isActive ? 'text-amber-400' : 'text-amber-700'
                              }`}
                            >
                              {isActive ? 'Loaded in Studio' : 'Open in Tutor Studio →'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Why Guru Stands Out */}
        <section id="why-guru" className="border-t border-slate-200 bg-white py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl">
              <div className="text-xs font-medium text-amber-700 mb-1">
                What Makes Guru Unique
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Designed around real learning, not answer copying
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="p-5 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-2">
                <Edit3 className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-semibold text-slate-900">
                  Visual Point &amp; Hint Ladder
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Circles the exact erroneous step on camera or canvas and escalates gently across L1–L3 hints without giving away answers.
                </p>
              </div>

              <div className="p-5 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-2">
                <Sparkles className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-semibold text-slate-900">
                  Twin Drills &amp; Teach Guru
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Generates fresh twin problems targeting your exact mistake and flips roles so you catch Guru’s deliberate maths slips.
                </p>
              </div>

              <div className="p-5 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-2">
                <CheckCircle2 className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-semibold text-slate-900">
                  Copy-Proof · 4 Languages
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Challenges skipped-step answers in Hinglish, Hindi, English, and Tamil so students build authentic reasoning.
                </p>
              </div>

              <div className="p-5 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-2">
                <ClipboardCheck className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-semibold text-slate-900">
                  Step Marks &amp; Voice Notes
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Estimates CBSE board step-marks, tracks independence scores, builds daily 3-question revisions, and records Parent Voice Notes.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Editorial Footer */}
      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>Guru · Real-time voice &amp; camera maths tutor for Class 5–10</span>
          <a href="#eval" className="hover:text-slate-700 transition-colors">
            Eval Benchmark
          </a>
        </div>
      </footer>
    </div>
  );
}
