/**
 * @fileoverview Post-Session Weak-Spot Report view for Student, Parent, and Teacher.
 *
 * Displays P3 CBSE Step-Marks Estimate (clearly labeled as an estimate), P4 Independence
 * Score & Hint Ladder breakdown, P5 Teach Guru / P6 Copy-proof summaries, P7 Parent Voice
 * Note (Gemini TTS WAV playback, download, Web Share API for WhatsApp, and speechSynthesis
 * fallback), plus session history switching and deletion.
 */

import { useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Share2,
  Trash2,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import { LANGUAGE_OPTIONS, type TutorLocaleStrings } from '../i18n/tutorStrings';
import type { TutorLanguage, WeakSpotReport } from '../types/guru';

interface WeakSpotReportViewProps {
  reports: WeakSpotReport[];
  activeReport: WeakSpotReport | null;
  language: TutorLanguage;
  strings: TutorLocaleStrings['reports'];
  onSelectReport: (report: WeakSpotReport) => void;
  onPracticeWeakSpot: (
    promptStatement: string,
    topic: string,
    classLevel: WeakSpotReport['classLevel']
  ) => void;
  onDeleteReport?: (reportId: string) => Promise<void>;
}

function buildStepMarksHeadline(report: WeakSpotReport, prefix: string): string | null {
  if (!report.stepMarks) return null;
  const { estimatedScore, totalMarks, perStep } = report.stepMarks;
  const lost = perStep.find((s) => s.awarded < s.possible);
  if (lost) {
    return `${prefix}: ${estimatedScore}/${totalMarks} — lost ${Number((lost.possible - lost.awarded).toFixed(1))} mark(s) at Step ${lost.stepIndex}`;
  }
  return `${prefix}: ${estimatedScore}/${totalMarks} — full method marks`;
}

export function WeakSpotReportView({
  reports,
  activeReport,
  language,
  strings,
  onSelectReport,
  onPracticeWeakSpot,
  onDeleteReport,
}: WeakSpotReportViewProps) {
  const [audience, setAudience] = useState<'student' | 'parent-teacher'>('student');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // P7 Parent Voice Note state (kept strictly client-side, never stored in Firestore)
  const [generatingVoice, setGeneratingVoice] = useState(false);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [voiceScript, setVoiceScript] = useState<string | null>(null);
  const [voiceFallbackActive, setVoiceFallbackActive] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const report = activeReport || reports[0] || null;

  const handleCopySummary = async (item: WeakSpotReport) => {
    const marksLine = buildStepMarksHeadline(item, strings.cbseEstimatePrefix);
    const shareText = [
      `Guru Maths Session Report — ${item.problemTitle} (${item.classLevel} · ${item.topic})`,
      `Step Accuracy: ${item.accuracyScore}%`,
      typeof item.independenceScore === 'number'
        ? `${strings.independenceLabel}: ${item.independenceScore}%`
        : null,
      marksLine ? `${marksLine} (${strings.estimateDisclaimer})` : null,
      `Observation for Parent/Teacher: ${item.summaryForParentTeacher}`,
      `Recurring Weak Spots: ${item.recurringMistakes.length ? item.recurringMistakes.join('; ') : 'None observed'}`,
      `Recommended Next Practice: ${item.nextPracticePrompt}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // clipboard fallback omitted cleanly
    }
  };

  const speakBrowserFallback = (text: string, targetLang: TutorLanguage) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const langMeta = LANGUAGE_OPTIONS.find((l) => l.id === targetLang);
    utter.lang = langMeta?.ttsLocale || 'hi-IN';
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
    setVoiceFallbackActive(true);
  };

  const handleGenerateParentVoiceNote = async (item: WeakSpotReport) => {
    setGeneratingVoice(true);
    setVoiceError(null);
    setVoiceFallbackActive(false);

    if (voiceUrl) {
      URL.revokeObjectURL(voiceUrl);
      setVoiceUrl(null);
    }

    const parentLang: TutorLanguage = language === 'Tamil' || language === 'English' ? language : 'Hindi';

    try {
      const response = await fetch('/api/tutor/parent-voice-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summaryForParentTeacher: item.summaryForParentTeacher,
          problemTitle: item.problemTitle,
          topic: item.topic,
          classLevel: item.classLevel,
          accuracyScore: item.accuracyScore,
          independenceScore: item.independenceScore,
          stepMarks: item.stepMarks
            ? {
                estimatedScore: item.stepMarks.estimatedScore,
                totalMarks: item.stepMarks.totalMarks,
              }
            : undefined,
          language: parentLang,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Voice generation unavailable.');
      }

      const script = String(data.script || item.summaryForParentTeacher);
      setVoiceScript(script);

      if (data.audioBase64) {
        const binary = atob(String(data.audioBase64));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: String(data.mimeType || 'audio/wav') });
        const url = URL.createObjectURL(blob);
        setVoiceUrl(url);
      } else {
        speakBrowserFallback(script, parentLang);
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'TTS fallback active');
      speakBrowserFallback(item.summaryForParentTeacher, parentLang);
    } finally {
      setGeneratingVoice(false);
    }
  };

  const handleShareVoiceNote = async (item: WeakSpotReport) => {
    const shareTitle = `Guru Parent Voice Note — ${item.problemTitle}`;
    const shareText = voiceScript || item.summaryForParentTeacher;
    try {
      if (voiceUrl && navigator.canShare) {
        const resp = await fetch(voiceUrl);
        const blob = await resp.blob();
        const file = new File([blob], `guru-parent-note-${item.id}.wav`, { type: 'audio/wav' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title: shareTitle, text: shareText, files: [file] });
          return;
        }
      }
      if (navigator.share) {
        await navigator.share({ title: shareTitle, text: shareText });
      } else {
        await handleCopySummary(item);
      }
    } catch {
      // User cancelled share sheet
    }
  };

  if (!report) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <TrendingUp className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h3 className="text-lg font-semibold text-slate-900 mb-1">
          No Weak-Spot Reports Yet
        </h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Complete a guided solving session above and click “Finish &amp; Generate Weak-Spot Report” to see recurring mistake patterns, CBSE step-marks estimates, and independence scores.
        </p>
      </div>
    );
  }

  const marksHeadline = buildStepMarksHeadline(report, strings.cbseEstimatePrefix);
  const hintsUsed = report.hintsUsedByLevel || { level1: 0, level2: 0, level3: 0 };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Selected Report Detail */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <span>{report.classLevel}</span>
              <span aria-hidden="true">·</span>
              <span>{report.topic}</span>
              <span aria-hidden="true">·</span>
              <span>{report.language}</span>
            </div>
            <h3 className="text-xl font-semibold text-slate-900">{report.problemTitle}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-500">Step Accuracy</div>
              <div className="text-2xl font-bold text-slate-900 font-mono-math tabular-nums">
                {report.accuracyScore}%
              </div>
            </div>

            {typeof report.independenceScore === 'number' && (
              <div className="text-right">
                <div className="text-xs text-slate-500">{strings.independenceLabel}</div>
                <div className="text-2xl font-bold text-emerald-700 font-mono-math tabular-nums">
                  {report.independenceScore}%
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleCopySummary(report)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {copiedId === report.id ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Share Summary
                </>
              )}
            </button>
          </div>
        </div>

        {/* P3 CBSE Step-Marks Estimate & P4 Hint Usage Strip */}
        {(marksHeadline || typeof report.independenceScore === 'number') && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            {marksHeadline && report.stepMarks && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Award className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{marksHeadline}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">{strings.estimateDisclaimer}</span>
                </div>

                {report.stepMarks.perStep.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {report.stepMarks.perStep.map((st, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-2 rounded-lg bg-white border border-slate-200/80 text-xs flex items-start justify-between gap-2"
                      >
                        <span className="text-slate-700">
                          <span className="font-semibold text-slate-900">
                            Step {st.stepIndex}:
                          </span>{' '}
                          {st.reason}
                        </span>
                        <span className="font-mono-math font-semibold text-slate-900 shrink-0">
                          {st.awarded}/{st.possible}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1 border-t border-slate-200/70">
              <span>
                {strings.hintsByLevelLabel}:{' '}
                <span className="font-mono-math font-semibold text-slate-900">
                  L1: {hintsUsed.level1} · L2: {hintsUsed.level2} · L3: {hintsUsed.level3}
                </span>
              </span>
              {report.teachSummary && (
                <span>
                  {strings.teachSummaryLabel}:{' '}
                  <span className="font-semibold text-slate-900">
                    {report.teachSummary.caught ? 'Caught mistake' : 'Missed'} (
                    {report.teachSummary.attempts} attempts)
                  </span>
                </span>
              )}
              {report.copyProofSummary && report.copyProofSummary.checksTriggered > 0 && (
                <span>
                  {strings.copyProofSummaryLabel}:{' '}
                  <span className="font-semibold text-slate-900">
                    {report.copyProofSummary.explainedCount}/
                    {report.copyProofSummary.checksTriggered} explained
                  </span>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Audience Toggle + P7 Parent Voice Note Trigger */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setAudience('student')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                audience === 'student'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student Feedback
            </button>
            <button
              type="button"
              onClick={() => setAudience('parent-teacher')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                audience === 'parent-teacher'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Parent &amp; Teacher Note
            </button>
          </div>

          <button
            type="button"
            disabled={generatingVoice}
            onClick={() => {
              setAudience('parent-teacher');
              void handleGenerateParentVoiceNote(report);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            {generatingVoice ? strings.generatingVoice : strings.parentVoiceNote}
          </button>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          {audience === 'student' ? report.summaryForStudent : report.summaryForParentTeacher}
          {audience === 'parent-teacher' && marksHeadline ? ` (${marksHeadline}.)` : ''}
        </p>

        {/* P7 Audio Player + Download + WhatsApp Share */}
        {(voiceUrl || voiceFallbackActive || voiceScript) && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            {voiceScript && <p className="text-xs text-slate-700 leading-relaxed">“{voiceScript}”</p>}
            {voiceUrl && (
              <audio controls src={voiceUrl} className="w-full h-10" />
            )}
            {voiceFallbackActive && (
              <p className="text-xs text-slate-500">
                {strings.voiceFallbackNotice}
                {voiceError ? ` (${voiceError})` : ''}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {voiceUrl && (
                <a
                  href={voiceUrl}
                  download={`guru-parent-note-${report.id}.wav`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="w-3.5 h-3.5" />
                  {strings.downloadAudio}
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleShareVoiceNote(report)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-600" />
                {strings.shareAudio}
              </button>
            </div>
          </div>
        )}

        {/* Weak Spots & Strengths Split */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200">
            <h4 className="text-sm font-semibold text-slate-900 mb-2.5">
              Recurring Weak Spots Observed
            </h4>
            {report.recurringMistakes.length === 0 ? (
              <p className="text-xs text-slate-600">No recurring mistakes detected in this session.</p>
            ) : (
              <ul className="space-y-2">
                {report.recurringMistakes.map((item, i) => (
                  <li key={i} className="text-xs text-slate-800 leading-relaxed flex items-start gap-2">
                    <span className="font-mono-math text-amber-700 font-semibold">0{i + 1}.</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200">
            <h4 className="text-sm font-semibold text-slate-900 mb-2.5">Method Strengths</h4>
            {report.strengths.length === 0 ? (
              <p className="text-xs text-slate-600">Keep practising step-by-step verification.</p>
            ) : (
              <ul className="space-y-2">
                {report.strengths.map((item, i) => (
                  <li key={i} className="text-xs text-slate-800 leading-relaxed flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Next Recommended Practice */}
        <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-amber-400 mb-1">Targeted Follow-Up Drill</div>
            <div className="text-sm font-mono-math text-slate-100">{report.nextPracticePrompt}</div>
          </div>
          <button
            type="button"
            onClick={() =>
              onPracticeWeakSpot(report.nextPracticePrompt, report.topic, report.classLevel)
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Practice This Now
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Report History List */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-900">Session History</h4>
          <span className="text-xs text-slate-500 font-mono-math tabular-nums">
            {reports.length} saved
          </span>
        </div>
        <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
          {reports.map((r) => {
            const isSelected = r.id === report.id;
            return (
              <div
                key={r.id}
                className={`p-3.5 flex items-center justify-between gap-2 transition-colors ${
                  isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectReport(r)}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="text-xs text-slate-500 mb-0.5 truncate">
                    {r.classLevel} · {r.topic}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 truncate">{r.problemTitle}</div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-semibold font-mono-math tabular-nums text-slate-700">
                    {r.accuracyScore}%
                  </span>
                  {onDeleteReport && !r.id.startsWith('local-') && (
                    <button
                      type="button"
                      onClick={() => void onDeleteReport(r.id)}
                      className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                      title="Delete report"
                      aria-label="Delete report"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
