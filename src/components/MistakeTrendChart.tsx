/**
 * @fileoverview Mistake Trend Over Time chart & weekly fixed counter (C2).
 *
 * Plots Step Accuracy (%) and Independence Score (%) across the student's
 * last 10 sessions chronologically, alongside "Mistakes fixed this week: N".
 */

import { useMemo, useState } from 'react';
import { CheckCircle2, TrendingUp } from 'lucide-react';
import type { TutorLocaleStrings } from '../i18n/tutorStrings';
import type { WeakSpotReport } from '../types/guru';

interface MistakeTrendChartProps {
  reports: WeakSpotReport[];
  mistakesFixedThisWeek: number;
  strings: TutorLocaleStrings['trend'];
}

export function MistakeTrendChart({
  reports,
  mistakesFixedThisWeek,
  strings,
}: MistakeTrendChartProps) {
  const recentTen = useMemo(() => reports.slice(0, 10).reverse(), [reports]);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartGeometry = useMemo(() => {
    const width = 640;
    const height = 172;
    const padL = 38;
    const padR = 18;
    const padT = 16;
    const padB = 28;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const points = recentTen.map((r, idx) => {
      const x =
        recentTen.length === 1
          ? padL + plotW / 2
          : padL + (idx / (recentTen.length - 1)) * plotW;
      const acc = Math.max(0, Math.min(100, r.accuracyScore));
      const indep =
        typeof r.independenceScore === 'number'
          ? Math.max(0, Math.min(100, r.independenceScore))
          : null;
      return {
        idx,
        x,
        acc,
        accY: padT + plotH - (acc / 100) * plotH,
        indep,
        indepY: indep !== null ? padT + plotH - (indep / 100) * plotH : null,
        report: r,
      };
    });

    const accPath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.accY.toFixed(1)}`)
      .join(' ');

    const indepPoints = points.filter((p) => p.indepY !== null);
    const indepPath = indepPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${(pt.indepY as number).toFixed(1)}`)
      .join(' ');

    return { width, height, padL, padR, padT, padB, plotH, points, accPath, indepPath, indepPoints };
  }, [recentTen]);

  const focusedPoint =
    hoveredIdx !== null
      ? chartGeometry.points[hoveredIdx]
      : chartGeometry.points[chartGeometry.points.length - 1] || null;

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-amber-700" />
            <h3 className="text-base font-semibold text-slate-900">{strings.title}</h3>
          </div>
          <p className="text-xs text-slate-600">{strings.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-200 shrink-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-xs text-slate-600">{strings.mistakesFixedLabel}:</span>
          <span className="text-base font-bold text-emerald-700 font-mono-math tabular-nums">
            {mistakesFixedThisWeek}
          </span>
        </div>
      </div>

      {recentTen.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-5 text-xs text-slate-500 text-center">
          {strings.emptyState}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-slate-900 inline-block" aria-hidden="true" />
                {strings.accuracyLegend}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-0.5 border-t-2 border-dashed border-emerald-600 inline-block"
                  aria-hidden="true"
                />
                {strings.independenceLegend}
              </span>
            </div>
            <span className="font-mono-math tabular-nums text-slate-500">
              {strings.lastSessionsPrefix} {recentTen.length}{' '}
              {recentTen.length === 1 ? 'session' : 'sessions'}
            </span>
          </div>

          <svg
            viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
            className="w-full h-44 overflow-visible"
            role="img"
            aria-label={strings.title}
          >
            {[0, 50, 100].map((tick) => {
              const y =
                chartGeometry.padT +
                chartGeometry.plotH -
                (tick / 100) * chartGeometry.plotH;
              return (
                <g key={tick}>
                  <line
                    x1={chartGeometry.padL}
                    x2={chartGeometry.width - chartGeometry.padR}
                    y1={y}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeWidth={1}
                  />
                  <text
                    x={chartGeometry.padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748B"
                    className="font-mono-math"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {chartGeometry.points.length > 1 && (
              <path
                d={chartGeometry.accPath}
                fill="none"
                stroke="#0F172A"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {chartGeometry.indepPoints.length > 1 && (
              <path
                d={chartGeometry.indepPath}
                fill="none"
                stroke="#059669"
                strokeWidth={2.2}
                strokeDasharray="5 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {chartGeometry.points.map((pt) => {
              const isHovered = focusedPoint?.idx === pt.idx;
              return (
                <g
                  key={pt.report.id}
                  onMouseEnter={() => setHoveredIdx(pt.idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <circle cx={pt.x} cy={pt.accY} r={isHovered ? 5.5 : 4} fill="#0F172A" />
                  {pt.indepY !== null && (
                    <circle
                      cx={pt.x}
                      cy={pt.indepY}
                      r={isHovered ? 5.5 : 4}
                      fill="#059669"
                      stroke="#FFFFFF"
                      strokeWidth={1.5}
                    />
                  )}
                  <text
                    x={pt.x}
                    y={chartGeometry.height - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill={isHovered ? '#0F172A' : '#64748B'}
                    fontWeight={isHovered ? '700' : '400'}
                    className="font-mono-math"
                  >
                    S{pt.idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>

          {focusedPoint && (
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-medium text-slate-800 truncate">
                S{focusedPoint.idx + 1}: {focusedPoint.report.problemTitle} ({focusedPoint.report.topic})
              </span>
              <div className="flex items-center gap-3 font-mono-math tabular-nums shrink-0">
                <span className="text-slate-900 font-semibold">
                  Accuracy {focusedPoint.acc}%
                </span>
                {focusedPoint.indep !== null && (
                  <span className="text-emerald-700 font-semibold">
                    Independence {focusedPoint.indep}%
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
