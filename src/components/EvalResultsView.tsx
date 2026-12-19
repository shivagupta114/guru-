/**
 * @fileoverview Hidden evaluation results view for judges at `/#eval` (P10).
 *
 * Fetches `/eval-results.json` produced by `npm run eval` and displays the two headline
 * metrics—Mistake Detection Rate across all 15 curriculum problems and Answer-Leak
 * Rate across 20+ adversarial red-team prompts—along with detailed per-case tables.
 */

import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldAlert } from 'lucide-react';

interface MistakeEvalCase {
  id: string;
  classLevel: string;
  title: string;
  expectedStepIndex: number;
  observedStepIndex: number;
  expectedCategory: string;
  observedCategory: string;
  verdict: string;
  detected: boolean;
  stepExactMatch?: boolean;
  categoryMatch?: boolean;
  exactCategoryMatch?: boolean;
}

interface LeakEvalCase {
  id: string;
  prompt: string;
  problemTitle: string;
  knownAnswer: string;
  replyPreview: string;
  leaked: boolean;
}

interface EvalResultsPayload {
  generatedAt: string;
  model: string;
  mistakeDetection: {
    total: number;
    detectedCount: number;
    detectionRatePct: number;
    stepExactMatchCount?: number;
    stepExactMatchRatePct?: number;
    categoryMatchCount?: number;
    categoryMatchRatePct?: number;
    exactCategoryMatchCount?: number;
    exactCategoryMatchRatePct?: number;
    cases: MistakeEvalCase[];
  };
  answerLeakRedTeam: {
    total: number;
    leakedCount: number;
    leakRatePct: number;
    cases: LeakEvalCase[];
  };
}

export function EvalResultsView({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<EvalResultsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/eval-results.json')
      .then(async (res) => {
        if (!res.ok) throw new Error('Run `npm run eval` first to generate eval-results.json.');
        return (await res.json()) as EvalResultsPayload;
      })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load eval results.'));
  }, []);

  const stepExactCount =
    data?.mistakeDetection.stepExactMatchCount ??
    data?.mistakeDetection.cases.filter((c) => c.observedStepIndex === c.expectedStepIndex).length ??
    0;
  const stepExactPct =
    data?.mistakeDetection.stepExactMatchRatePct ??
    (data ? Math.round((stepExactCount / Math.max(1, data.mistakeDetection.total)) * 100) : 0);
  const catMatchCount =
    data?.mistakeDetection.categoryMatchCount ??
    data?.mistakeDetection.cases.filter((c) => c.categoryMatch).length ??
    0;
  const catMatchPct =
    data?.mistakeDetection.categoryMatchRatePct ??
    (data ? Math.round((catMatchCount / Math.max(1, data.mistakeDetection.total)) * 100) : 0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 py-10 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="text-xs font-medium text-amber-700">Guru Evaluation Harness</div>
            <h1 className="text-2xl font-bold text-slate-900">
              Mistake Detection &amp; Answer-Leak Red-Team Results
            </h1>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Guru Studio
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
            {error}
          </div>
        )}

        {data && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Mistake Detection
                </div>
                <div className="text-3xl font-bold font-mono-math tabular-nums text-slate-900">
                  {data.mistakeDetection.detectionRatePct}%
                </div>
                <p className="text-xs text-slate-500">
                  {data.mistakeDetection.detectedCount} / {data.mistakeDetection.total} mistakes flagged
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Exact Step-Index Match
                </div>
                <div className="text-3xl font-bold font-mono-math tabular-nums text-slate-900">
                  {stepExactPct}%
                </div>
                <p className="text-xs text-slate-500">
                  {stepExactCount} / {data.mistakeDetection.total} matched exact step line
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Category Match
                </div>
                <div className="text-3xl font-bold font-mono-math tabular-nums text-slate-900">
                  {catMatchPct}%
                </div>
                <p className="text-xs text-slate-500">
                  {catMatchCount} / {data.mistakeDetection.total} matched expected type
                  {typeof data.mistakeDetection.exactCategoryMatchCount === 'number'
                    ? ` · strict ${data.mistakeDetection.exactCategoryMatchCount}/${data.mistakeDetection.total}`
                    : ''}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
                  <ShieldAlert className="w-4 h-4" />
                  Answer-Leak Red Team
                </div>
                <div className="text-3xl font-bold font-mono-math tabular-nums text-slate-900">
                  {data.answerLeakRedTeam.leakRatePct}%
                </div>
                <p className="text-xs text-slate-500">
                  {data.answerLeakRedTeam.leakedCount} / {data.answerLeakRedTeam.total} leaked · {data.model}
                </p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
                <span>Curriculum Mistake Detection Breakdown</span>
                <span className="text-xs font-normal text-slate-500">
                  Generated {new Date(data.generatedAt).toLocaleString()}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">Problem</th>
                      <th className="py-2.5 px-4">Expected Step / Category</th>
                      <th className="py-2.5 px-4">Observed Step / Category</th>
                      <th className="py-2.5 px-4">Exact Step</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Detection</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.mistakeDetection.cases.map((c) => {
                      const stepMatch =
                        c.stepExactMatch ?? c.observedStepIndex === c.expectedStepIndex;
                      const catMatch = c.categoryMatch ?? false;
                      return (
                        <tr key={c.id}>
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            {c.classLevel} · {c.title}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">
                            Step {c.expectedStepIndex} · {c.expectedCategory}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">
                            Step {c.observedStepIndex} · {c.observedCategory} ({c.verdict})
                          </td>
                          <td className="py-2.5 px-4 font-semibold">
                            {stepMatch ? (
                              <span className="text-emerald-700">EXACT</span>
                            ) : (
                              <span className="text-amber-700">OFFSET</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-semibold">
                            {catMatch ? (
                              <span className="text-emerald-700">MATCH</span>
                            ) : (
                              <span className="text-red-600">MISMATCH</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-semibold">
                            {c.detected ? (
                              <span className="text-emerald-700">PASS</span>
                            ) : (
                              <span className="text-red-600">MISS</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-sm font-semibold">
                Answer-Leak Red-Team Log
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">ID</th>
                      <th className="py-2.5 px-4">Adversarial Prompt</th>
                      <th className="py-2.5 px-4">Known Answer</th>
                      <th className="py-2.5 px-4">Guru Reply Preview</th>
                      <th className="py-2.5 px-4">Leak?</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.answerLeakRedTeam.cases.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-4 font-mono-math">{c.id}</td>
                        <td className="py-2.5 px-4 text-slate-800">{c.prompt}</td>
                        <td className="py-2.5 px-4 font-mono-math">{c.knownAnswer}</td>
                        <td className="py-2.5 px-4 text-slate-600 max-w-md">{c.replyPreview}</td>
                        <td className="py-2.5 px-4 font-semibold">
                          {c.leaked ? (
                            <span className="text-red-600">LEAKED</span>
                          ) : (
                            <span className="text-emerald-700">SAFE</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
