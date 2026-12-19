/**
 * @fileoverview "Today's 3" Daily Revision card component (P9).
 *
 * Displays three targeted short problems generated from the student's recurring weak
 * spots, tracks per-item and daily completion, and lets the user launch any drill
 * directly into the Tutor Studio.
 */

import { CalendarCheck2, CheckCircle2, RefreshCw } from 'lucide-react';
import type { TutorLocaleStrings } from '../i18n/tutorStrings';
import type { DailyRevisionItem, DailyRevisionPlan } from '../types/guru';

interface DailyRevisionCardProps {
  plan: DailyRevisionPlan | null;
  loading: boolean;
  onStartItem: (item: DailyRevisionItem) => void;
  onMarkDoneForDay: () => void;
  onRefresh: () => void;
  strings: TutorLocaleStrings['dailyRevision'];
}

export function DailyRevisionCard({
  plan,
  loading,
  onStartItem,
  onMarkDoneForDay,
  onRefresh,
  strings,
}: DailyRevisionCardProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-amber-600" />
            <h3 className="text-base font-semibold text-slate-900">{strings.title}</h3>
            {plan?.doneForDay && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {strings.completedBadge}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{strings.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap min-h-[40px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {strings.refreshButton}
          </button>
          {plan && !plan.doneForDay && (
            <button
              type="button"
              onClick={onMarkDoneForDay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap min-h-[40px]"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              {strings.doneButton}
            </button>
          )}
        </div>
      </div>

      {loading && !plan ? (
        <p className="text-xs text-slate-500 py-2">{strings.loadingText}</p>
      ) : plan && plan.items.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plan.items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onStartItem(item)}
              className="text-left p-4 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:border-slate-300 transition-colors flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className="text-xs text-slate-500 mb-1">
                  0{idx + 1}. {item.classLevel} · {item.topic}
                </div>
                <div className="text-sm font-semibold text-slate-900 mb-1">{item.title}</div>
                <p className="text-xs font-mono-math text-slate-600 line-clamp-2">
                  {item.problemStatement}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-slate-500 truncate">{item.targetsMistake}</span>
                <span className="font-semibold text-amber-700 shrink-0">
                  {item.completed ? 'Solved ✓' : strings.openQuestion}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
