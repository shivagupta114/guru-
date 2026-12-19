/**
 * @fileoverview "Teach Guru" role-reversal interactive workspace (P5).
 *
 * Displays Guru's step-by-step attempt containing ONE deliberate, realistic maths mistake.
 * Students tap the flawed step card (or explain via Live Voice) and submit the correction;
 * Guru responds warmly without leaking the mistake until the student spots and fixes it.
 */

import { useState } from 'react';
import { CheckCircle2, GraduationCap, RefreshCw, Send } from 'lucide-react';
import type { TutorLocaleStrings } from '../i18n/tutorStrings';
import type { TeachGuruExercise } from '../types/guru';

interface TeachGuruPanelProps {
  exercise: TeachGuruExercise | null;
  loadingExercise: boolean;
  onGenerateExercise: () => Promise<void>;
  onCheckFix: (stepNumber: number, explanation: string) => Promise<void>;
  checkingFix: boolean;
  caught: boolean;
  attempts: number;
  feedback: string | null;
  strings: TutorLocaleStrings['teachMode'];
}

export function TeachGuruPanel({
  exercise,
  loadingExercise,
  onGenerateExercise,
  onCheckFix,
  checkingFix,
  caught,
  attempts,
  feedback,
  strings,
}: TeachGuruPanelProps) {
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [explanation, setExplanation] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStep || !explanation.trim() || checkingFix) return;
    await onCheckFix(selectedStep, explanation.trim());
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <GraduationCap className="w-4 h-4 text-amber-700" />
            <span>{strings.heading}</span>
            {caught && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {strings.caughtBadge}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">{strings.subheading}</p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs text-slate-600 font-mono-math tabular-nums">
            {strings.attemptsLabel}: {attempts}
          </span>
          <button
            type="button"
            disabled={loadingExercise}
            onClick={() => {
              setSelectedStep(null);
              setExplanation('');
              void onGenerateExercise();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap min-h-[40px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingExercise ? 'animate-spin' : ''}`} />
            {loadingExercise ? strings.generatingButton : strings.generateButton}
          </button>
        </div>
      </div>

      {!exercise ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center space-y-3">
          <GraduationCap className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-700 font-medium">{strings.subheading}</p>
          <button
            type="button"
            disabled={loadingExercise}
            onClick={() => void onGenerateExercise()}
            className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-50 min-h-[40px]"
          >
            {loadingExercise ? strings.generatingButton : strings.generateButton}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="text-xs font-semibold text-slate-600">{strings.instructionBanner}</div>
          <div className="space-y-2.5">
            {exercise.steps.map((step) => {
              const isSelected = selectedStep === step.stepNumber;
              return (
                <button
                  key={step.stepNumber}
                  type="button"
                  onClick={() => setSelectedStep(step.stepNumber)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div
                      className={`text-xs font-semibold ${
                        isSelected ? 'text-amber-400' : 'text-slate-500'
                      }`}
                    >
                      Step {step.stepNumber} · {step.note}
                    </div>
                    <div className="text-sm font-mono-math break-words">{step.expression}</div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                      isSelected ? 'text-amber-300' : 'text-amber-700'
                    }`}
                  >
                    {isSelected ? 'Selected' : strings.stepButtonPrompt}
                  </span>
                </button>
              );
            })}
          </div>

          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-sm ${
                caught
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-sky-50 border-sky-200 text-slate-800'
              }`}
            >
              <span className="font-semibold">Guru: </span>
              {feedback}
            </div>
          )}

          {!caught && (
            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder={
                  selectedStep
                    ? `Step ${selectedStep}: ${strings.fixPlaceholder}`
                    : strings.fixPlaceholder
                }
                className="flex-1 px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
              <button
                type="submit"
                disabled={!selectedStep || !explanation.trim() || checkingFix}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-40 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Send className="w-3.5 h-3.5" />
                {checkingFix ? strings.checkingFix : strings.submitFix}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
