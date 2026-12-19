/**
 * @fileoverview Interactive 4-Step Guru Solution Flow strip matching the explainer deck.
 *
 * Presents the four core stages of a Guru tutoring session ("Point the camera",
 * "Guru follows along", "A hint, not the answer", and "Weak-spot report") in the
 * student's active tutoring language (Hinglish, Hindi, or English) as actionable cards.
 *
 * Use cases:
 * - Orienting first-time students, parents, and judges to how Guru works in 5 seconds.
 * - Letting users jump directly into Camera mode, Ruled Notebook, or Weak-Spot Reports.
 */

import type { TutorLocaleStrings } from '../i18n/tutorStrings';
import type { TutorMode } from '../types/guru';

interface SolutionFlowStripProps {
  activeMode: TutorMode;
  strings: TutorLocaleStrings['flowSteps'];
  onSelectMode: (mode: TutorMode) => void;
  onOpenReports: () => void;
}

/**
 * Renders the 4-stage interactive workflow explaining Guru's step-by-step tutoring loop.
 *
 * @param props - Active mode, localized strings, and navigation callbacks.
 */
export function SolutionFlowStrip({
  activeMode,
  strings,
  onSelectMode,
  onOpenReports,
}: SolutionFlowStripProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <button
        type="button"
        onClick={() => onSelectMode('live')}
        className={`text-left p-4 rounded-xl border transition-colors ${
          activeMode === 'live'
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="text-xs font-mono-math font-semibold text-amber-600 mb-1.5">01.</div>
        <h3 className="text-sm font-semibold mb-1">{strings.step1Title}</h3>
        <p className={`text-xs leading-relaxed ${activeMode === 'live' ? 'text-slate-300' : 'text-slate-600'}`}>
          {strings.step1Desc}
        </p>
      </button>

      <button
        type="button"
        onClick={() => onSelectMode('notebook')}
        className={`text-left p-4 rounded-xl border transition-colors ${
          activeMode === 'notebook'
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="text-xs font-mono-math font-semibold text-amber-600 mb-1.5">02.</div>
        <h3 className="text-sm font-semibold mb-1">{strings.step2Title}</h3>
        <p className={`text-xs leading-relaxed ${activeMode === 'notebook' ? 'text-slate-300' : 'text-slate-600'}`}>
          {strings.step2Desc}
        </p>
      </button>

      <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/70 text-slate-900">
        <div className="text-xs font-mono-math font-semibold text-amber-700 mb-1.5">03.</div>
        <h3 className="text-sm font-semibold mb-1">{strings.step3Title}</h3>
        <p className="text-xs text-slate-700 leading-relaxed mb-2">
          {strings.step3Desc}
        </p>
        <div className="px-2.5 py-1.5 rounded-lg bg-amber-400/90 text-slate-950 text-xs font-semibold">
          {strings.step3Quote}
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenReports}
        className="text-left p-4 rounded-xl border border-slate-200 bg-white text-slate-900 hover:border-slate-300 transition-colors"
      >
        <div className="text-xs font-mono-math font-semibold text-amber-600 mb-1.5">04.</div>
        <h3 className="text-sm font-semibold mb-1">{strings.step4Title}</h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          {strings.step4Desc}
        </p>
      </button>
    </div>
  );
}
