/**
 * @fileoverview Step-by-Step Hint Log & Live Voice Transcript Timeline.
 *
 * Displays observed steps with `VALID STEP`, `CHECK STEP`, `NEEDS CLARITY`, or
 * `EXPLAINED` status labels, P2 "Try a twin problem" action + Twin Fixed badge,
 * P4 L1–L3 Hint Ladder ("Need more help?") escalation, P6 Copy-proof inline
 * "Explain how you got this" check, P8 hesitation nudge card, and TTS playback.
 */

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CopyCheck,
  HelpCircle,
  Layers,
  MessageSquare,
  Send,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { GURU_CLIENT_CONFIG } from '../config/tutorConfig';
import { LANGUAGE_OPTIONS, type TutorLocaleStrings } from '../i18n/tutorStrings';
import type { LiveTranscriptItem, SessionStep, TutorLanguage } from '../types/guru';

interface StepHintTimelineProps {
  steps: SessionStep[];
  transcripts: LiveTranscriptItem[];
  language: TutorLanguage;
  strings: TutorLocaleStrings['timeline'];
  isLiveConnected: boolean;
  onAskDoubt: (question: string) => Promise<void>;
  isAskingDoubt: boolean;
  doubtReply: string | null;
  onEscalateHint: (stepId: string) => Promise<void>;
  escalatingStepId: string | null;
  onTryTwinProblem: (step: SessionStep) => Promise<void>;
  loadingTwinStepId: string | null;
  onVerifyExplanation: (stepId: string, explanation: string) => Promise<void>;
  verifyingStepId: string | null;
  hesitationVisible: boolean;
  onDismissHesitation: () => void;
  activeTwinFixed?: boolean;
}

export function StepHintTimeline({
  steps,
  transcripts,
  language,
  strings,
  isLiveConnected,
  onAskDoubt,
  isAskingDoubt,
  doubtReply,
  onEscalateHint,
  escalatingStepId,
  onTryTwinProblem,
  loadingTwinStepId,
  onVerifyExplanation,
  verifyingStepId,
  hesitationVisible,
  onDismissHesitation,
  activeTwinFixed,
}: StepHintTimelineProps) {
  const [question, setQuestion] = useState('');
  const [explanations, setExplanations] = useState<Record<string, string>>({});

  const speakHint = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const langMeta = LANGUAGE_OPTIONS.find((l) => l.id === language);
    utter.lang = langMeta?.ttsLocale || 'en-IN';
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  const handleSubmitDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = question.trim();
    if (!clean || isAskingDoubt) return;
    setQuestion('');
    await onAskDoubt(clean);
  };

  return (
    <div className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{strings.title}</h3>
          <p className="text-xs text-slate-500">{strings.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {activeTwinFixed && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {strings.twinFixedBadge}
            </span>
          )}
          <span className="text-xs font-medium text-slate-600 font-mono-math tabular-nums whitespace-nowrap">
            {steps.length} {steps.length === 1 ? 'step' : 'steps'}
          </span>
        </div>
      </div>

      {/* Live Voice Transcript Stream */}
      {transcripts.length > 0 && (
        <div className="px-4 py-3 bg-slate-900 text-slate-100 border-b border-slate-800 max-h-40 overflow-y-auto space-y-2">
          <div className="text-[11px] font-semibold tracking-wide text-amber-400">
            {isLiveConnected ? 'Live Voice Conversation' : 'Last Voice Session'}
          </div>
          {transcripts.map((t) => (
            <div key={t.id} className="text-xs leading-relaxed">
              <span
                className={
                  t.speaker === 'guru' ? 'font-semibold text-amber-300' : 'font-semibold text-sky-300'
                }
              >
                {t.speaker === 'guru' ? 'Guru: ' : 'You: '}
              </span>
              <span className="text-slate-100">{t.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Steps Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[280px] max-h-[500px]">
        {hesitationVisible && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-amber-800">Guru Check-in</div>
              <p className="text-xs text-slate-800 leading-relaxed">{strings.hesitationMessage}</p>
            </div>
            <button
              type="button"
              onClick={onDismissHesitation}
              className="text-xs font-semibold text-amber-800 hover:underline shrink-0"
            >
              OK
            </button>
          </div>
        )}

        {steps.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10">
            <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mb-3">
              <MessageSquare className="w-5 h-5 text-slate-500" />
            </div>
            <p className="text-sm font-semibold text-slate-800 mb-1">{strings.emptyTitle}</p>
            <p className="text-xs text-slate-500 max-w-xs leading-relaxed">{strings.emptyBody}</p>
          </div>
        ) : (
          steps.map((step) => {
            const isMistake = step.verdict === 'mistake';
            const isClarity = step.verdict === 'needs_clarity';
            const isExplained =
              step.verdict === 'explained' || step.explainStatus === 'explained';
            const currentHintLevel = step.hintLevel ?? (isMistake || isClarity ? 1 : 0);
            const canEscalate =
              (isMistake || isClarity) &&
              currentHintLevel < GURU_CLIENT_CONFIG.pedagogy.maxHintLevel;
            const needsExplanation =
              Boolean(step.explainRequired) && step.explainStatus !== 'explained';

            const statusBadge = isExplained ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                {strings.explainedBadge}
              </span>
            ) : isMistake ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                CHECK STEP
              </span>
            ) : isClarity ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-800">
                <HelpCircle className="w-3.5 h-3.5 text-sky-600" />
                {strings.needsClarityBadge}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                VALID STEP
              </span>
            );

            return (
              <div
                key={step.id}
                className={`p-3.5 rounded-xl border transition-colors ${
                  isMistake
                    ? 'bg-amber-50/70 border-amber-200'
                    : isClarity
                      ? 'bg-sky-50/60 border-sky-200'
                      : 'bg-slate-50/60 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-900 font-mono-math">
                      Step {step.stepIndex || step.stepNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{step.mistakeType !== 'None' ? step.mistakeType : 'Method valid'}</span>
                    {currentHintLevel > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-math font-semibold text-slate-700">
                          {strings.hintLevelLabel} L{currentHintLevel}/3
                        </span>
                      </>
                    )}
                  </div>
                  {statusBadge}
                </div>

                <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/80 font-mono-math text-sm text-slate-900 mb-2 break-words">
                  {step.expressionRead}
                </div>

                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm text-slate-800 leading-relaxed">
                    <span className="font-semibold text-slate-900">Guru: </span>
                    “{step.hintText}”
                  </p>
                  <button
                    type="button"
                    onClick={() => speakHint(step.hintText)}
                    title="Hear Guru's hint aloud"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white transition-colors shrink-0"
                    aria-label="Hear hint aloud"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {step.encouragement && (
                  <p className="text-xs text-slate-500 mt-1.5">{step.encouragement}</p>
                )}

                {/* Action row: Hint Ladder (P4) & Twin Problem (P2) */}
                {(canEscalate || isMistake || step.isTwinFixed) && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center gap-2">
                    {canEscalate && (
                      <button
                        type="button"
                        disabled={escalatingStepId === step.id}
                        onClick={() => void onEscalateHint(step.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Layers className="w-3.5 h-3.5 text-amber-600" />
                        {escalatingStepId === step.id
                          ? strings.askingButton
                          : `${strings.needMoreHelp} (L${currentHintLevel + 1})`}
                      </button>
                    )}

                    {isMistake && (
                      <button
                        type="button"
                        disabled={loadingTwinStepId === step.id}
                        onClick={() => void onTryTwinProblem(step)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        <CopyCheck className="w-3.5 h-3.5 text-amber-400" />
                        {loadingTwinStepId === step.id
                          ? strings.loadingTwin
                          : strings.tryTwinProblem}
                      </button>
                    )}

                    {step.isTwinFixed && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {strings.twinFixedBadge}
                      </span>
                    )}
                  </div>
                )}

                {/* P6: Inline Explain-Your-Step Verification */}
                {needsExplanation && (
                  <div className="mt-2.5 pt-2.5 border-t border-sky-200 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={explanations[step.id] || ''}
                      onChange={(e) =>
                        setExplanations((prev) => ({ ...prev, [step.id]: e.target.value }))
                      }
                      placeholder={strings.explainPlaceholder}
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-sky-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    />
                    <button
                      type="button"
                      disabled={!(explanations[step.id] || '').trim() || verifyingStepId === step.id}
                      onClick={() => {
                        const txt = (explanations[step.id] || '').trim();
                        if (!txt) return;
                        void onVerifyExplanation(step.id, txt);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      {verifyingStepId === step.id ? strings.explaining : strings.explainSubmit}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}

        {doubtReply && (
          <div className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-sm leading-relaxed">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-amber-400">Guru Hint</span>
              <button
                type="button"
                onClick={() => speakHint(doubtReply)}
                className="text-slate-300 hover:text-white"
                aria-label="Speak reply"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
            <p>{doubtReply}</p>
          </div>
        )}
      </div>

      {/* Ask Guru a Doubt */}
      <form
        onSubmit={handleSubmitDoubt}
        className="p-3 border-t border-slate-200 bg-slate-50/70 flex items-center gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={strings.doubtPlaceholder}
          className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
        />
        <button
          type="submit"
          disabled={!question.trim() || isAskingDoubt}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Send className="w-3.5 h-3.5" />
          {isAskingDoubt ? strings.askingButton : strings.askButton}
        </button>
      </form>
    </div>
  );
}
