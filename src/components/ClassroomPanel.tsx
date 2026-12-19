/**
 * @fileoverview Lightweight Classroom Code component for Guru (Teacher & Student views).
 *
 * Allows teachers to create class codes, inspect summary-only class topic weak spots
 * across joined students, and broadcast follow-up drills; allows students to join via
 * class code, sync only their report summaries (never raw photos), and solve drills.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  Copy,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { GURU_CLIENT_CONFIG } from '../config/tutorConfig';
import type { TutorLocaleStrings } from '../i18n/tutorStrings';
import {
  assignClassroomDrill,
  createClassroom,
  listClassroomStudentSummaries,
  listStudentJoinedClassrooms,
  listTeacherClassrooms,
  joinClassroomAndSyncSummary,
  normalizeClassCode,
  syncJoinedClassroomsSummary,
} from '../services/firestoreService';
import type {
  ClassLevel,
  ClassroomRecord,
  ClassroomStudentSummary,
  WeakSpotReport,
} from '../types/guru';

interface ClassroomPanelProps {
  user: User | null;
  classLevel: ClassLevel;
  reports: WeakSpotReport[];
  mistakesFixedThisWeek: number;
  strings: TutorLocaleStrings['classroom'];
  onSignIn: () => void;
  onPracticeDrill: (problemStatement: string, topic: string, classLevel: ClassLevel) => void;
  onJoinedCodesChange?: (codes: string[]) => void;
}

export function ClassroomPanel({
  user,
  classLevel,
  reports,
  mistakesFixedThisWeek,
  strings,
  onSignIn,
  onPracticeDrill,
  onJoinedCodesChange,
}: ClassroomPanelProps) {
  const [activeTab, setActiveTab] = useState<'student' | 'teacher'>('student');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Student Join State
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinedClasses, setJoinedClasses] = useState<ClassroomRecord[]>([]);
  const [loadingJoined, setLoadingJoined] = useState(false);

  // Teacher View State
  const [teacherClasses, setTeacherClasses] = useState<ClassroomRecord[]>([]);
  const [selectedTeacherCode, setSelectedTeacherCode] = useState<string | null>(null);
  const [newClassTitle, setNewClassTitle] = useState('');
  const [newClassLevel, setNewClassLevel] = useState<ClassLevel>(classLevel);
  const [creatingClass, setCreatingClass] = useState(false);
  const [summaries, setSummaries] = useState<ClassroomStudentSummary[]>([]);
  const [loadingSummaries, setLoadingSummaries] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Teacher Assign Drill Form
  const [drillTitle, setDrillTitle] = useState('');
  const [drillTopic, setDrillTopic] = useState('');
  const [drillPrompt, setDrillPrompt] = useState('');
  const [assigningDrill, setAssigningDrill] = useState(false);

  useEffect(() => {
    setNewClassLevel(classLevel);
  }, [classLevel]);

  const loadClassroomData = useCallback(async () => {
    if (!user || !user.emailVerified) {
      setJoinedClasses([]);
      setTeacherClasses([]);
      setSummaries([]);
      onJoinedCodesChange?.([]);
      return;
    }

    setLoadingJoined(true);
    try {
      const [joined, owned] = await Promise.all([
        listStudentJoinedClassrooms(user.uid),
        listTeacherClassrooms(user.uid),
      ]);
      setJoinedClasses(joined);
      onJoinedCodesChange?.(joined.map((c) => c.code));
      setTeacherClasses(owned);
      setSelectedTeacherCode((prev) => {
        if (prev && owned.some((c) => c.code === prev)) return prev;
        return owned[0]?.code || null;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load classroom records.');
    } finally {
      setLoadingJoined(false);
    }
  }, [onJoinedCodesChange, user]);

  useEffect(() => {
    void loadClassroomData();
  }, [loadClassroomData]);

  const activeTeacherClass = useMemo(
    () => teacherClasses.find((c) => c.code === selectedTeacherCode) || teacherClasses[0] || null,
    [selectedTeacherCode, teacherClasses]
  );

  const loadSummariesForClass = useCallback(async (code: string | null) => {
    if (!code || !user || !user.emailVerified) {
      setSummaries([]);
      return;
    }
    setLoadingSummaries(true);
    try {
      const list = await listClassroomStudentSummaries(code);
      setSummaries(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load student summaries.');
    } finally {
      setLoadingSummaries(false);
    }
  }, [user]);

  useEffect(() => {
    if (activeTab === 'teacher' && activeTeacherClass) {
      void loadSummariesForClass(activeTeacherClass.code);
    }
  }, [activeTab, activeTeacherClass, loadSummariesForClass]);

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified || joining) return;
    const code = normalizeClassCode(joinCodeInput);
    if (code.length < 4) {
      setErrorMsg('Enter a valid class code (at least 4 letters/numbers).');
      return;
    }

    setJoining(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const room = await joinClassroomAndSyncSummary({
        classCode: code,
        studentUid: user.uid,
        studentName: user.displayName || 'Student',
        classLevel,
        reports,
        mistakesFixedWeek: mistakesFixedThisWeek,
      });
      setJoinCodeInput('');
      setJoinedClasses((prev) => {
        const next = [room, ...prev.filter((c) => c.code !== room.code)];
        onJoinedCodesChange?.(next.map((c) => c.code));
        return next;
      });
      setInfoMsg(`Joined ${room.title} (${room.code}) — summary synced cleanly.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to join class.');
    } finally {
      setJoining(false);
    }
  };

  const handleSyncNow = async () => {
    if (!user || !user.emailVerified || joinedClasses.length === 0) return;
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await syncJoinedClassroomsSummary({
        classCodes: joinedClasses.map((c) => c.code),
        studentUid: user.uid,
        studentName: user.displayName || 'Student',
        classLevel,
        reports,
        mistakesFixedWeek: mistakesFixedThisWeek,
      });
      setInfoMsg('Latest report summary synced to your joined classes.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not sync summary.');
    }
  };

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified || creatingClass) return;
    setCreatingClass(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const created = await createClassroom({
        title: newClassTitle.trim() || `${newClassLevel} Maths`,
        classLevel: newClassLevel,
        teacherUid: user.uid,
        teacherName: user.displayName || 'Teacher',
      });
      setTeacherClasses((prev) => [created, ...prev]);
      setSelectedTeacherCode(created.code);
      setNewClassTitle('');
      setInfoMsg(`Classroom created — share code ${created.code} with students.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create classroom.');
    } finally {
      setCreatingClass(false);
    }
  };

  const handleAssignDrill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeacherClass || !drillPrompt.trim() || assigningDrill) return;
    setAssigningDrill(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const topicVal = drillTopic.trim() || activeTeacherClass.classLevel + ' Revision';
      const drill = await assignClassroomDrill({
        classCode: activeTeacherClass.code,
        title: drillTitle.trim() || `Class Drill: ${topicVal}`,
        topic: topicVal,
        problemStatement: drillPrompt.trim(),
        classLevel: activeTeacherClass.classLevel,
      });
      setTeacherClasses((prev) =>
        prev.map((c) => (c.code === activeTeacherClass.code ? { ...c, assignedDrill: drill } : c))
      );
      setDrillTitle('');
      setDrillPrompt('');
      setInfoMsg(`Follow-up drill assigned to all students in ${activeTeacherClass.code}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not assign drill.');
    } finally {
      setAssigningDrill(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setInfoMsg(`Class code: ${code}`);
    }
  };

  const aggregatedClassWeakSpots = useMemo(() => {
    const topicCounts = new Map<string, number>();
    const mistakeCounts = new Map<string, number>();
    let accSum = 0;
    let indepSum = 0;

    for (const s of summaries) {
      accSum += s.avgAccuracy;
      indepSum += s.avgIndependence;
      for (const tp of s.weakTopics) {
        topicCounts.set(tp, (topicCounts.get(tp) || 0) + 1);
      }
      for (const mk of s.recurringMistakes) {
        mistakeCounts.set(mk, (mistakeCounts.get(mk) || 0) + 1);
      }
    }

    return {
      studentCount: summaries.length,
      avgAccuracy: summaries.length > 0 ? Math.round(accSum / summaries.length) : 0,
      avgIndependence: summaries.length > 0 ? Math.round(indepSum / summaries.length) : 0,
      topics: Array.from(topicCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
      mistakes: Array.from(mistakeCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
    };
  }, [summaries]);

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-700" />
            <h3 className="text-base font-semibold text-slate-900">{strings.title}</h3>
          </div>
          <p className="text-xs text-slate-600">{strings.subtitle}</p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('student');
              setErrorMsg(null);
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              activeTab === 'student'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {strings.studentTab}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('teacher');
              setErrorMsg(null);
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              activeTab === 'teacher'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {strings.teacherTab}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {infoMsg}
        </div>
      )}

      {!user ? (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-700">{strings.signInPrompt}</p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Sign In with Google
          </button>
        </div>
      ) : activeTab === 'student' ? (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleJoinClass(e)} className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(normalizeClassCode(e.target.value))}
              placeholder={strings.joinPlaceholder}
              maxLength={16}
              className="px-3.5 py-2 text-sm font-mono-math tracking-wider uppercase bg-white border border-slate-200 rounded-lg text-slate-900 w-64 min-h-[42px]"
            />
            <button
              type="submit"
              disabled={joining || normalizeClassCode(joinCodeInput).length < 4}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 min-h-[42px]"
            >
              {joining ? strings.joiningButton : strings.joinButton}
            </button>

            {joinedClasses.length > 0 && (
              <button
                type="button"
                onClick={() => void handleSyncNow()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 min-h-[42px]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sync Summary
              </button>
            )}
          </form>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{strings.syncNote}</span>
          </div>

          {loadingJoined ? (
            <div className="text-xs text-slate-500">Loading joined classes...</div>
          ) : joinedClasses.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-700">
                {strings.joinedClassesLabel} ({joinedClasses.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {joinedClasses.map((room) => (
                  <div
                    key={room.code}
                    className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">{room.title}</h4>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {room.classLevel} · {room.teacherName}
                        </div>
                      </div>
                      <span className="text-xs font-mono-math font-bold text-slate-900">
                        {room.code}
                      </span>
                    </div>

                    {room.assignedDrill ? (
                      <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-amber-900">
                            {strings.assignedDrillLabel}
                          </span>
                          <span className="text-amber-800">{room.assignedDrill.topic}</span>
                        </div>
                        <p className="text-xs font-mono-math text-slate-800 leading-relaxed">
                          {room.assignedDrill.problemStatement}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            onPracticeDrill(
                              room.assignedDrill!.problemStatement,
                              room.assignedDrill!.topic,
                              room.assignedDrill!.classLevel
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-900 min-h-[36px]"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          {strings.practiceAssignedButton}
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500">
                        No follow-up drill assigned by teacher yet.
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Create Classroom Code */}
          <form
            onSubmit={(e) => void handleCreateClassroom(e)}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3"
          >
            <input
              type="text"
              value={newClassTitle}
              onChange={(e) => setNewClassTitle(e.target.value)}
              placeholder={strings.createTitlePlaceholder}
              maxLength={120}
              className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 flex-1 min-w-[210px] min-h-[40px]"
            />
            <select
              value={newClassLevel}
              onChange={(e) => setNewClassLevel(e.target.value as ClassLevel)}
              aria-label="Classroom level"
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 min-h-[40px]"
            >
              {GURU_CLIENT_CONFIG.classLevels.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={creatingClass}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {creatingClass ? strings.creatingButton : strings.createButton}
            </button>
          </form>

          {teacherClasses.length > 0 && (
            <div className="space-y-4">
              {/* Classroom Switcher & Shareable Code Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
                <div className="flex flex-wrap items-center gap-2">
                  {teacherClasses.map((room) => (
                    <button
                      key={room.code}
                      type="button"
                      onClick={() => setSelectedTeacherCode(room.code)}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                        activeTeacherClass?.code === room.code
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {room.title} · {room.code}
                    </button>
                  ))}
                </div>

                {activeTeacherClass && (
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">{strings.classCodeLabel}</div>
                      <div className="text-lg font-bold font-mono-math tracking-wider text-slate-900">
                        {activeTeacherClass.code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(activeTeacherClass.code)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[40px]"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          {strings.copiedLabel}
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          {strings.copyCodeButton}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadSummariesForClass(activeTeacherClass.code)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 min-h-[40px]"
                      aria-label="Refresh student summaries"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingSummaries ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                )}
              </div>

              {/* Class Topic Weak Spots & Roster */}
              {activeTeacherClass && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-slate-900">
                        {strings.weakTopicsLabel}
                      </h4>
                      <span className="text-xs font-mono-math tabular-nums text-slate-500">
                        {aggregatedClassWeakSpots.studentCount} students ·{' '}
                        {aggregatedClassWeakSpots.avgAccuracy}% avg acc
                      </span>
                    </div>

                    {aggregatedClassWeakSpots.topics.length === 0 ? (
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {strings.noStudentsYet}
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {aggregatedClassWeakSpots.topics.map(([topicName, count]) => (
                          <div
                            key={topicName}
                            className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 last:border-b-0 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-slate-900">{topicName}</span>
                              <span className="text-slate-500 ml-2 font-mono-math tabular-nums">
                                ({count} {count === 1 ? 'student' : 'students'})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setDrillTopic(topicName);
                                setDrillTitle(`Follow-up: ${topicName}`);
                              }}
                              className="text-amber-700 font-semibold hover:text-amber-800 whitespace-nowrap"
                            >
                              Focus →
                            </button>
                          </div>
                        ))}

                        {aggregatedClassWeakSpots.mistakes.length > 0 && (
                          <div className="pt-2 space-y-1">
                            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                              Top Class Mistakes
                            </div>
                            <ul className="space-y-1 text-xs text-slate-700">
                              {aggregatedClassWeakSpots.mistakes.map(([mistake, count]) => (
                                <li key={mistake} className="flex items-center justify-between gap-2">
                                  <span className="truncate">• {mistake}</span>
                                  <span className="font-mono-math tabular-nums text-slate-500 shrink-0">
                                    ×{count}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Roster Summaries */}
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-slate-900">
                        {strings.studentsRosterLabel}
                      </h4>
                      <span className="text-xs text-slate-500">Summaries only · No raw photos</span>
                    </div>

                    {loadingSummaries ? (
                      <div className="text-xs text-slate-500">Loading student summaries...</div>
                    ) : summaries.length === 0 ? (
                      <p className="text-xs text-slate-500">{strings.noStudentsYet}</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-2 pr-3 font-medium">Student</th>
                              <th className="py-2 px-2 font-medium text-right">Sessions</th>
                              <th className="py-2 px-2 font-medium text-right">Accuracy</th>
                              <th className="py-2 px-2 font-medium text-right">Indep.</th>
                              <th className="py-2 px-2 font-medium text-right">Fixed/Wk</th>
                              <th className="py-2 pl-3 font-medium">Weak Topics</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {summaries.map((st) => (
                              <tr key={st.studentUid} className="text-slate-800">
                                <td className="py-2.5 pr-3 font-semibold">{st.studentName}</td>
                                <td className="py-2.5 px-2 text-right font-mono-math tabular-nums">
                                  {st.sessionsCount}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono-math tabular-nums font-semibold">
                                  {st.avgAccuracy}%
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono-math tabular-nums text-emerald-700 font-semibold">
                                  {st.avgIndependence}%
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono-math tabular-nums">
                                  {st.mistakesFixedWeek}
                                </td>
                                <td className="py-2.5 pl-3 text-slate-600">
                                  {st.weakTopics.slice(0, 2).join(', ') || st.latestReportTitle}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Assign Follow-Up Drill to Everyone */}
              {activeTeacherClass && (
                <form
                  onSubmit={(e) => void handleAssignDrill(e)}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">
                      {strings.assignDrillTitle} ({activeTeacherClass.code})
                    </h4>
                    {activeTeacherClass.assignedDrill && (
                      <span className="text-xs text-emerald-700 font-medium">
                        Active drill: {activeTeacherClass.assignedDrill.topic}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={drillTopic}
                      onChange={(e) => setDrillTopic(e.target.value)}
                      placeholder={strings.assignTopicPlaceholder}
                      maxLength={80}
                      className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 min-h-[40px]"
                    />
                    <input
                      type="text"
                      value={drillTitle}
                      onChange={(e) => setDrillTitle(e.target.value)}
                      placeholder="Drill Title (optional)"
                      maxLength={140}
                      className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 min-h-[40px]"
                    />
                  </div>

                  <textarea
                    value={drillPrompt}
                    onChange={(e) => setDrillPrompt(e.target.value)}
                    placeholder={strings.assignPromptPlaceholder}
                    rows={2}
                    maxLength={600}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={assigningDrill || !drillPrompt.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 min-h-[40px]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {assigningDrill ? strings.assigningButton : strings.assignButton}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
