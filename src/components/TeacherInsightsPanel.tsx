/**
 * @fileoverview Cross-session Parent & Teacher Weak-Spot Insights aggregator.
 *
 * Aggregates all saved Weak-Spot Reports to highlight per-topic step accuracy,
 * P4 Independence Score progression across sessions, and recurring mistake themes.
 */

import { useMemo } from 'react';
import { BookOpenCheck, Layers } from 'lucide-react';
import type { WeakSpotReport } from '../types/guru';

interface TeacherInsightsPanelProps {
  reports: WeakSpotReport[];
  onPracticeTopic: (prompt: string, topic: string, classLevel: WeakSpotReport['classLevel']) => void;
}

export function TeacherInsightsPanel({ reports, onPracticeTopic }: TeacherInsightsPanelProps) {
  const topicBreakdown = useMemo(() => {
    const grouped = new Map<
      string,
      {
        topic: string;
        classLevel: WeakSpotReport['classLevel'];
        sessions: number;
        accuracySum: number;
        independenceSum: number;
        independenceCount: number;
        mistakes: string[];
        latestPrompt: string;
      }
    >();

    for (const r of reports) {
      const existing = grouped.get(r.topic);
      const hasIndep = typeof r.independenceScore === 'number';
      if (!existing) {
        grouped.set(r.topic, {
          topic: r.topic,
          classLevel: r.classLevel,
          sessions: 1,
          accuracySum: r.accuracyScore,
          independenceSum: hasIndep ? (r.independenceScore as number) : 0,
          independenceCount: hasIndep ? 1 : 0,
          mistakes: [...r.recurringMistakes],
          latestPrompt: r.nextPracticePrompt,
        });
      } else {
        existing.sessions += 1;
        existing.accuracySum += r.accuracyScore;
        if (hasIndep) {
          existing.independenceSum += r.independenceScore as number;
          existing.independenceCount += 1;
        }
        existing.mistakes.push(...r.recurringMistakes);
      }
    }

    return Array.from(grouped.values()).map((entry) => ({
      ...entry,
      avgAccuracy: Math.round(entry.accuracySum / entry.sessions),
      avgIndependence:
        entry.independenceCount > 0
          ? Math.round(entry.independenceSum / entry.independenceCount)
          : null,
      topMistakes: Array.from(new Set(entry.mistakes)).slice(0, 2),
    }));
  }, [reports]);

  if (reports.length === 0) {
    return null;
  }

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-amber-700" />
          <h3 className="text-base font-semibold text-slate-900">
            Parent &amp; Teacher Topic Mastery Breakdown
          </h3>
        </div>
        <span className="text-xs text-slate-500 font-mono-math tabular-nums">
          {topicBreakdown.length} {topicBreakdown.length === 1 ? 'topic' : 'topics'} tracked
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {topicBreakdown.map((item) => (
          <div
            key={item.topic}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  {item.classLevel} · {item.sessions}{' '}
                  {item.sessions === 1 ? 'session' : 'sessions'}
                </span>
                <div className="flex items-center gap-2 text-xs font-mono-math tabular-nums">
                  <span className="font-bold text-slate-900">{item.avgAccuracy}% acc</span>
                  {item.avgIndependence !== null && (
                    <span className="font-semibold text-emerald-700">
                      · {item.avgIndependence}% indep
                    </span>
                  )}
                </div>
              </div>
              <h4 className="text-sm font-semibold text-slate-900">{item.topic}</h4>
              {item.topMistakes.length > 0 ? (
                <ul className="space-y-1 text-xs text-slate-600">
                  {item.topMistakes.map((m, idx) => (
                    <li key={idx} className="leading-relaxed">
                      • {m}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-emerald-700 flex items-center gap-1">
                  <BookOpenCheck className="w-3.5 h-3.5" />
                  Clean method execution across recorded steps
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onPracticeTopic(item.latestPrompt, item.topic, item.classLevel)}
              className="text-left text-xs font-semibold text-amber-700 hover:text-amber-800"
            >
              Assign Follow-Up Drill →
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
