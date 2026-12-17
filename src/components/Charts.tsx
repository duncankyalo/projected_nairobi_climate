import React, { useState } from 'react';
import {
  AnovaResult,
  BayesianResult,
  BoxPlotGroup,
  ColumnAudit,
  CorrelationResult,
  ErrorMetrics,
  FourierResult,
  KurtosisVariableReport,
  MachineLearningResult,
  NumericVarKey,
  ProjectionPoint,
  QuarterlyRow,
  ScatterPairResult,
  SpatialAnalysisResult,
  SpatialStationNode,
  TaylorSeriesResult,
  TrendResult,
  VarModelResult,
} from '../analysis/types';
import { VAR_META_MAP } from '../analysis/pipeline';

const QUARTER_COLORS: Record<1 | 2 | 3 | 4, string> = {
  1: '#D97706', // Warm dry JFM
  2: '#0284C7', // Long rains AMJ
  3: '#059669', // Cool dry JAS
  4: '#7C3AED', // Short rains OND
};

function niceTicks(minVal: number, maxVal: number, count = 5): number[] {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
  if (Math.abs(maxVal - minVal) < 1e-9) return [minVal - 1, minVal, minVal + 1];
  const range = maxVal - minVal;
  const roughStep = range / Math.max(1, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  const stepNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  const step = stepNorm * mag;
  const start = Math.floor(minVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= maxVal + step * 0.5; v += step) {
    ticks.push(Number(v.toFixed(6)));
    if (ticks.length > 12) break;
  }
  return ticks;
}

function fmtTick(v: number): string {
  if (Math.abs(v) >= 100) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

// 1. Missingness & Column Audit Chart
export const MissingnessBarChart: React.FC<{ audit: ColumnAudit[] }> = ({ audit }) => {
  return (
    <div className="space-y-2">
      {audit.map((col) => {
        const validPct = 100 - col.nullPercent;
        const isDropped = col.action === 'dropped';
        return (
          <div key={col.column} className="grid grid-cols-12 items-center gap-3 text-xs">
            <div className="col-span-4 sm:col-span-3 font-mono text-slate-700 truncate" title={col.column}>
              {col.column}
            </div>
            <div className="col-span-5 sm:col-span-6 h-4 bg-slate-100 border border-slate-200 relative overflow-hidden">
              <div
                className={`h-full transition-all ${
                  isDropped ? 'bg-rose-500/80' : 'bg-blue-600/85'
                }`}
                style={{ width: `${isDropped ? 100 : validPct}%` }}
              />
            </div>
            <div className="col-span-3 font-mono tabular-nums text-right">
              {isDropped ? (
                <span className="text-rose-700 font-medium">100.0% null · dropped</span>
              ) : (
                <span className="text-slate-600">{validPct.toFixed(1)}% valid</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// 2. Kurtosis Before vs After Chart
export const KurtosisComparisonChart: React.FC<{
  reports: KurtosisVariableReport[];
  threshold: number;
}> = ({ reports, threshold }) => {
  const [hovered, setHovered] = useState<number | null>(null);
  const width = 760;
  const height = 270;
  const pad = { top: 24, right: 24, bottom: 56, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxAbs = Math.max(
    threshold + 1,
    ...reports.map((r) => Math.max(Math.abs(r.kurtosisBefore), Math.abs(r.kurtosisAfter))),
  );
  const minK = Math.min(-2, ...reports.map((r) => Math.min(r.kurtosisBefore, r.kurtosisAfter))) - 0.5;
  const maxK = maxAbs + 0.8;
  const yScale = (v: number) => pad.top + ((maxK - v) / (maxK - minK)) * plotH;
  const zeroY = yScale(0);
  const ticks = niceTicks(minK, maxK, 6);
  const groupW = plotW / reports.length;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={yScale(t)}
              y2={yScale(t)}
              stroke="#E2E8F0"
              strokeWidth={1}
            />
            <text
              x={pad.left - 8}
              y={yScale(t) + 3}
              textAnchor="end"
              className="fill-slate-500 font-mono text-[10px]"
            >
              {fmtTick(t)}
            </text>
          </g>
        ))}

        {/* Threshold bands */}
        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={yScale(threshold)}
          y2={yScale(threshold)}
          stroke="#D97706"
          strokeDasharray="4 3"
          strokeWidth={1.2}
        />
        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={yScale(-threshold)}
          y2={yScale(-threshold)}
          stroke="#D97706"
          strokeDasharray="4 3"
          strokeWidth={1.2}
        />
        <line x1={pad.left} x2={width - pad.right} y1={zeroY} y2={zeroY} stroke="#64748B" strokeWidth={1} />

        <text x={width - pad.right - 4} y={yScale(threshold) - 5} textAnchor="end" className="fill-amber-700 font-mono text-[9.5px]">
          +τ ({threshold.toFixed(1)})
        </text>

        {reports.map((r, i) => {
          const cx = pad.left + (i + 0.5) * groupW;
          const barW = Math.min(18, groupW * 0.28);
          const y1 = Math.min(zeroY, yScale(r.kurtosisBefore));
          const h1 = Math.max(2, Math.abs(yScale(r.kurtosisBefore) - zeroY));
          const y2 = Math.min(zeroY, yScale(r.kurtosisAfter));
          const h2 = Math.max(2, Math.abs(yScale(r.kurtosisAfter) - zeroY));

          return (
            <g
              key={r.variable}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              className="cursor-pointer"
            >
              <rect
                x={cx - barW - 2}
                y={y1}
                width={barW}
                height={h1}
                fill={Math.abs(r.kurtosisBefore) > threshold ? '#DC2626' : '#94A3B8'}
                opacity={hovered === null || hovered === i ? 0.9 : 0.4}
              />
              <rect
                x={cx + 2}
                y={y2}
                width={barW}
                height={h2}
                fill="#0284C7"
                opacity={hovered === null || hovered === i ? 0.95 : 0.4}
              />
              <text
                x={cx}
                y={height - pad.bottom + 14}
                textAnchor="middle"
                className="fill-slate-700 font-mono text-[10px]"
              >
                {VAR_META_MAP[r.variable].shortLabel}
              </text>
              <text
                x={cx}
                y={height - pad.bottom + 27}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[9px]"
              >
                {r.removedCount > 0 ? `-${r.removedCount} out` : '0 out'}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 px-2">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-rose-600 inline-block" /> Excess Kurtosis Before (exceeds τ)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-slate-400 inline-block" /> Before (within τ)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-sky-600 inline-block" /> After Kurtosis Filtering
          </span>
        </div>
        {hovered !== null && reports[hovered] && (
          <div className="font-mono text-slate-800 tabular-nums">
            {reports[hovered].label}: {reports[hovered].kurtosisBefore.toFixed(2)} →{' '}
            {reports[hovered].kurtosisAfter.toFixed(2)} ({reports[hovered].removedCount} trimmed)
          </div>
        )}
      </div>
    </div>
  );
};

// 3. Correlation Heatmap
export const CorrelationHeatmap: React.FC<{
  corr: CorrelationResult;
  method: 'pearson' | 'spearman';
}> = ({ corr, method }) => {
  const [cellHover, setCellHover] = useState<{ i: number; j: number } | null>(null);
  const matrix = method === 'pearson' ? corr.pearson : corr.spearman;
  const vars = corr.variables;

  const cellColor = (val: number) => {
    const abs = Math.min(1, Math.abs(val));
    if (val >= 0) {
      return `rgba(220, 38, 38, ${0.1 + abs * 0.72})`;
    }
    return `rgba(37, 99, 235, ${0.1 + abs * 0.72})`;
  };

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs font-mono tabular-nums">
          <thead>
            <tr>
              <th className="p-2 text-left text-slate-500 font-medium border border-slate-200 bg-slate-50">
                {method === 'pearson' ? 'Pearson r' : 'Spearman ρ'}
              </th>
              {vars.map((v) => (
                <th
                  key={v}
                  className="p-2 text-center text-slate-700 font-medium border border-slate-200 bg-slate-50 whitespace-nowrap"
                >
                  {VAR_META_MAP[v].shortLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {vars.map((rowVar, i) => (
              <tr key={rowVar}>
                <td className="p-2 font-medium text-slate-700 border border-slate-200 bg-slate-50 whitespace-nowrap">
                  {VAR_META_MAP[rowVar].shortLabel}
                </td>
                {vars.map((colVar, j) => {
                  const val = matrix[i][j];
                  const isDark = Math.abs(val) > 0.58;
                  return (
                    <td
                      key={colVar}
                      onMouseEnter={() => setCellHover({ i, j })}
                      onMouseLeave={() => setCellHover(null)}
                      className={`p-2 text-center border border-white transition-opacity cursor-crosshair ${
                        isDark ? 'text-white font-semibold' : 'text-slate-900'
                      }`}
                      style={{ backgroundColor: i === j ? '#F1F5F9' : cellColor(val) }}
                    >
                      {val.toFixed(2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 font-mono">
        <span>Blue (−1.0 inverse) · Slate (0.0) · Red (+1.0 positive)</span>
        {cellHover && (
          <span className="text-slate-800">
            {VAR_META_MAP[vars[cellHover.i]].label} × {VAR_META_MAP[vars[cellHover.j]].label}:{' '}
            {method === 'pearson' ? 'r' : 'ρ'} = {matrix[cellHover.i][cellHover.j].toFixed(3)} (p ={' '}
            {corr.pValues[cellHover.i][cellHover.j] < 0.0001
              ? '<0.0001'
              : corr.pValues[cellHover.i][cellHover.j].toFixed(4)}
            )
          </span>
        )}
      </div>
    </div>
  );
};

// 4. ANOVA Group Mean & 95% CI Chart
export const AnovaIntervalChart: React.FC<{ anova: AnovaResult; unit: string }> = ({
  anova,
  unit,
}) => {
  const width = 520;
  const height = 220;
  const pad = { top: 20, right: 20, bottom: 38, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = anova.groups.flatMap((g) => [g.ciLow, g.ciHigh]);
  const minY = Math.min(...allVals);
  const maxY = Math.max(...allVals);
  const span = Math.max(1e-6, maxY - minY);
  const yMin = minY - span * 0.15;
  const yMax = maxY + span * 0.15;
  const yScale = (v: number) => pad.top + ((yMax - v) / (yMax - yMin)) * plotH;
  const ticks = niceTicks(yMin, yMax, 5);
  const stepX = plotW / anova.groups.length;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.left} x2={width - pad.right} y1={yScale(t)} y2={yScale(t)} stroke="#E2E8F0" />
          <text x={pad.left - 8} y={yScale(t) + 3} textAnchor="end" className="fill-slate-500 font-mono text-[10px]">
            {fmtTick(t)}
          </text>
        </g>
      ))}
      <text x={12} y={pad.top + 10} className="fill-slate-400 font-mono text-[10px]">
        {unit}
      </text>
      {anova.groups.map((g, idx) => {
        const cx = pad.left + (idx + 0.5) * stepX;
        const yMean = yScale(g.mean);
        const yLow = yScale(g.ciLow);
        const yHigh = yScale(g.ciHigh);
        return (
          <g key={g.group}>
            <line x1={cx} x2={cx} y1={yLow} y2={yHigh} stroke="#2563EB" strokeWidth={2} />
            <line x1={cx - 8} x2={cx + 8} y1={yLow} y2={yLow} stroke="#2563EB" strokeWidth={1.5} />
            <line x1={cx - 8} x2={cx + 8} y1={yHigh} y2={yHigh} stroke="#2563EB" strokeWidth={1.5} />
            <circle cx={cx} cy={yMean} r={5} fill="#0F172A" stroke="#FFFFFF" strokeWidth={1.5} />
            <text x={cx} y={yHigh - 6} textAnchor="middle" className="fill-slate-700 font-mono text-[9.5px]">
              {g.mean.toFixed(2)}
            </text>
            <text
              x={cx}
              y={height - pad.bottom + 16}
              textAnchor="middle"
              className="fill-slate-700 font-mono text-[10px]"
            >
              {g.group} (n={g.n})
            </text>
          </g>
        );
      })}
    </svg>
  );
};

// 5. Scatter Plot Grid
export const ScatterRegressionGrid: React.FC<{ pairs: ScatterPairResult[] }> = ({ pairs }) => {
  const [hoveredPt, setHoveredPt] = useState<{ pairId: string; label: string; x: number; y: number } | null>(
    null,
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {pairs.map((pair) => {
          const width = 400;
          const height = 240;
          const pad = { top: 24, right: 16, bottom: 38, left: 48 };
          const plotW = width - pad.left - pad.right;
          const plotH = height - pad.top - pad.bottom;

          const xs = pair.points.map((p) => p.x);
          const ys = pair.points.map((p) => p.y);
          const minX = Math.min(...xs);
          const maxX = Math.max(...xs);
          const minY = Math.min(...ys);
          const maxY = Math.max(...ys);
          const spanX = Math.max(1e-6, maxX - minX);
          const spanY = Math.max(1e-6, maxY - minY);
          const xLo = minX - spanX * 0.06;
          const xHi = maxX + spanX * 0.06;
          const yLo = minY - spanY * 0.08;
          const yHi = maxY + spanY * 0.08;

          const xScale = (v: number) => pad.left + ((v - xLo) / (xHi - xLo)) * plotW;
          const yScale = (v: number) => pad.top + ((yHi - v) / (yHi - yLo)) * plotH;

          const lineY1 = pair.intercept + pair.slope * xLo;
          const lineY2 = pair.intercept + pair.slope * xHi;
          const xTicks = niceTicks(xLo, xHi, 4);
          const yTicks = niceTicks(yLo, yHi, 4);

          return (
            <div key={pair.id} className="border border-slate-200 bg-white p-3">
              <div className="flex items-baseline justify-between gap-2 mb-1">
                <div className="text-xs font-semibold text-slate-800 truncate">
                  {VAR_META_MAP[pair.yVar].shortLabel} vs. {VAR_META_MAP[pair.xVar].shortLabel}
                </div>
                <div className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
                  r = {pair.r.toFixed(3)} · R² = {pair.rSquared.toFixed(3)}
                </div>
              </div>
              <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
                {yTicks.map((t) => (
                  <g key={`y-${t}`}>
                    <line x1={pad.left} x2={width - pad.right} y1={yScale(t)} y2={yScale(t)} stroke="#F1F5F9" />
                    <text x={pad.left - 6} y={yScale(t) + 3} textAnchor="end" className="fill-slate-400 font-mono text-[9px]">
                      {fmtTick(t)}
                    </text>
                  </g>
                ))}
                {xTicks.map((t) => (
                  <g key={`x-${t}`}>
                    <line x1={xScale(t)} x2={xScale(t)} y1={pad.top} y2={height - pad.bottom} stroke="#F1F5F9" />
                    <text
                      x={xScale(t)}
                      y={height - pad.bottom + 12}
                      textAnchor="middle"
                      className="fill-slate-400 font-mono text-[9px]"
                    >
                      {fmtTick(t)}
                    </text>
                  </g>
                ))}
                <line
                  x1={xScale(xLo)}
                  x2={xScale(xHi)}
                  y1={yScale(Math.max(yLo, Math.min(yHi, lineY1)))}
                  y2={yScale(Math.max(yLo, Math.min(yHi, lineY2)))}
                  stroke="#0F172A"
                  strokeWidth={1.6}
                />
                {pair.points.map((pt) => (
                  <circle
                    key={pt.label}
                    cx={xScale(pt.x)}
                    cy={yScale(pt.y)}
                    r={3.5}
                    fill={QUARTER_COLORS[pt.quarter]}
                    fillOpacity={0.82}
                    stroke="#FFFFFF"
                    strokeWidth={0.7}
                    className="cursor-pointer"
                    onMouseEnter={() =>
                      setHoveredPt({ pairId: pair.id, label: pt.label, x: pt.x, y: pt.y })
                    }
                    onMouseLeave={() => setHoveredPt(null)}
                  />
                ))}
                <text
                  x={pad.left + plotW / 2}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono text-[9.5px]"
                >
                  {pair.xLabel}
                </text>
              </svg>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-600">
        <div className="flex items-center gap-4">
          {([1, 2, 3, 4] as const).map((q) => (
            <span key={q} className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: QUARTER_COLORS[q] }} />
              Q{q}
            </span>
          ))}
        </div>
        {hoveredPt && (
          <span className="text-slate-900">
            {hoveredPt.label}: ({hoveredPt.x.toFixed(2)}, {hoveredPt.y.toFixed(2)})
          </span>
        )}
      </div>
    </div>
  );
};

// 6. Box Plot Chart
export const BoxPlotChart: React.FC<{ groups: BoxPlotGroup[]; unit: string }> = ({
  groups,
  unit,
}) => {
  const [hovered, setHovered] = useState<BoxPlotGroup | null>(null);
  const width = 680;
  const height = 250;
  const pad = { top: 20, right: 24, bottom: 38, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const minVal = Math.min(...groups.map((g) => g.min));
  const maxVal = Math.max(...groups.map((g) => g.max));
  const span = Math.max(1e-6, maxVal - minVal);
  const yLo = minVal - span * 0.1;
  const yHi = maxVal + span * 0.1;
  const yScale = (v: number) => pad.top + ((yHi - v) / (yHi - yLo)) * plotH;
  const ticks = niceTicks(yLo, yHi, 6);
  const colW = plotW / groups.length;

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={yScale(t)} y2={yScale(t)} stroke="#E2E8F0" />
            <text x={pad.left - 8} y={yScale(t) + 3} textAnchor="end" className="fill-slate-500 font-mono text-[10px]">
              {fmtTick(t)}
            </text>
          </g>
        ))}
        <text x={14} y={pad.top + 8} className="fill-slate-400 font-mono text-[10px]">
          {unit}
        </text>
        {groups.map((g, idx) => {
          const cx = pad.left + (idx + 0.5) * colW;
          const boxW = Math.min(54, colW * 0.42);
          const color = QUARTER_COLORS[g.quarter];
          return (
            <g
              key={g.group}
              onMouseEnter={() => setHovered(g)}
              onMouseLeave={() => setHovered(null)}
              className="cursor-pointer"
            >
              {/* Whiskers */}
              <line x1={cx} x2={cx} y1={yScale(g.whiskerHigh)} y2={yScale(g.q3)} stroke="#334155" strokeWidth={1.3} />
              <line x1={cx} x2={cx} y1={yScale(g.q1)} y2={yScale(g.whiskerLow)} stroke="#334155" strokeWidth={1.3} />
              <line x1={cx - 10} x2={cx + 10} y1={yScale(g.whiskerHigh)} y2={yScale(g.whiskerHigh)} stroke="#334155" strokeWidth={1.3} />
              <line x1={cx - 10} x2={cx + 10} y1={yScale(g.whiskerLow)} y2={yScale(g.whiskerLow)} stroke="#334155" strokeWidth={1.3} />

              {/* IQR Box */}
              <rect
                x={cx - boxW / 2}
                y={yScale(g.q3)}
                width={boxW}
                height={Math.max(2, yScale(g.q1) - yScale(g.q3))}
                fill={color}
                fillOpacity={0.22}
                stroke={color}
                strokeWidth={1.6}
              />

              {/* Median line */}
              <line
                x1={cx - boxW / 2}
                x2={cx + boxW / 2}
                y1={yScale(g.median)}
                y2={yScale(g.median)}
                stroke="#0F172A"
                strokeWidth={2}
              />

              {/* Mean diamond */}
              <polygon
                points={`${cx},${yScale(g.mean) - 4} ${cx + 4},${yScale(g.mean)} ${cx},${yScale(g.mean) + 4} ${cx - 4},${yScale(g.mean)}`}
                fill="#FFFFFF"
                stroke="#0F172A"
                strokeWidth={1.4}
              />

              {/* Outliers */}
              {g.outliers.map((o) => (
                <circle
                  key={o.label}
                  cx={cx}
                  cy={yScale(o.value)}
                  r={3}
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth={1.4}
                />
              ))}

              <text
                x={cx}
                y={height - pad.bottom + 18}
                textAnchor="middle"
                className="fill-slate-700 font-mono text-[10.5px]"
              >
                {g.group} (n={g.n})
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-500">
        <span>Box: Q1–Q3 · Bold line: Median · Diamond: Mean · Whiskers: 1.5×IQR</span>
        {hovered && (
          <span className="text-slate-900">
            {hovered.group}: Med={hovered.median.toFixed(2)} · Q1={hovered.q1.toFixed(2)} · Q3=
            {hovered.q3.toFixed(2)} · Mean={hovered.mean.toFixed(2)} {unit}
          </span>
        )}
      </div>
    </div>
  );
};

// 7. Secular Trend Analysis Chart
export const TrendAnalysisChart: React.FC<{ trend: TrendResult }> = ({ trend }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 760;
  const height = 260;
  const pad = { top: 20, right: 20, bottom: 38, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const pts = trend.series;
  const minX = pts[0].fractionalYear;
  const maxX = pts[pts.length - 1].fractionalYear;
  const allY = pts.flatMap((p) => [p.observed, p.ciLow, p.ciHigh]);
  const minY = Math.min(...allY);
  const maxY = Math.max(...allY);
  const spanY = Math.max(1e-6, maxY - minY);
  const yLo = minY - spanY * 0.1;
  const yHi = maxY + spanY * 0.1;

  const xScale = (x: number) => pad.left + ((x - minX) / Math.max(1e-6, maxX - minX)) * plotW;
  const yScale = (y: number) => pad.top + ((yHi - y) / (yHi - yLo)) * plotH;

  const obsPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.fractionalYear).toFixed(1)} ${yScale(p.observed).toFixed(1)}`)
    .join(' ');
  const trendPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.fractionalYear).toFixed(1)} ${yScale(p.trendLine).toFixed(1)}`)
    .join(' ');
  const ciPoly = [
    ...pts.map((p) => `${xScale(p.fractionalYear).toFixed(1)},${yScale(p.ciHigh).toFixed(1)}`),
    ...pts
      .slice()
      .reverse()
      .map((p) => `${xScale(p.fractionalYear).toFixed(1)},${yScale(p.ciLow).toFixed(1)}`),
  ].join(' ');

  const ticksY = niceTicks(yLo, yHi, 5);
  const years = [2009, 2012, 2015, 2018, 2021, 2024, 2026];

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto cursor-crosshair">
        {ticksY.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={yScale(t)} y2={yScale(t)} stroke="#E2E8F0" />
            <text x={pad.left - 8} y={yScale(t) + 3} textAnchor="end" className="fill-slate-500 font-mono text-[10px]">
              {fmtTick(t)}
            </text>
          </g>
        ))}
        {years.map((yr) => (
          <text
            key={yr}
            x={xScale(yr + 0.125)}
            y={height - pad.bottom + 16}
            textAnchor="middle"
            className="fill-slate-500 font-mono text-[10px]"
          >
            {yr}
          </text>
        ))}
        <polygon points={ciPoly} fill="#2563EB" fillOpacity={0.14} />
        <path d={obsPath} fill="none" stroke="#64748B" strokeWidth={1.4} />
        <path d={trendPath} fill="none" stroke="#DC2626" strokeWidth={2.2} />

        {pts.map((p, i) => (
          <circle
            key={p.quarterLabel}
            cx={xScale(p.fractionalYear)}
            cy={yScale(p.observed)}
            r={hoverIdx === i ? 4.5 : 2.2}
            fill={hoverIdx === i ? '#0F172A' : '#334155'}
            onMouseEnter={() => setHoverIdx(i)}
            onMouseLeave={() => setHoverIdx(null)}
          />
        ))}
      </svg>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-600">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-slate-500 inline-block" /> Quarterly Observed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-red-600 inline-block" /> OLS Secular Trend + 95% CI
          </span>
        </div>
        {hoverIdx !== null && pts[hoverIdx] && (
          <span className="text-slate-900">
            {pts[hoverIdx].quarterLabel}: Obs={pts[hoverIdx].observed.toFixed(2)} {trend.unit} · Trend=
            {pts[hoverIdx].trendLine.toFixed(2)}
          </span>
        )}
      </div>
    </div>
  );
};

// 8. Bayesian Density Curves
export const BayesianDensityChart: React.FC<{ bayes: BayesianResult }> = ({ bayes }) => {
  const width = 680;
  const height = 230;
  const pad = { top: 20, right: 20, bottom: 38, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const curve = bayes.densityCurve;
  const minX = curve[0].x;
  const maxX = curve[curve.length - 1].x;
  const maxD = Math.max(
    1e-6,
    ...curve.map((c) => Math.max(c.priorDensity, c.likelihoodDensity, c.posteriorDensity)),
  );

  const xScale = (x: number) => pad.left + ((x - minX) / Math.max(1e-9, maxX - minX)) * plotW;
  const yScale = (d: number) => pad.top + ((maxD * 1.12 - d) / (maxD * 1.12)) * plotH;

  const makePath = (fn: (c: (typeof curve)[number]) => number) =>
    curve
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${xScale(c.x).toFixed(1)} ${yScale(fn(c)).toFixed(1)}`)
      .join(' ');

  const [ciL, ciH] = bayes.credibleInterval95;
  const ticksX = niceTicks(minX, maxX, 6);

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        <rect
          x={xScale(ciL)}
          y={pad.top}
          width={Math.max(2, xScale(ciH) - xScale(ciL))}
          height={plotH}
          fill="#2563EB"
          fillOpacity={0.08}
        />
        {ticksX.map((t) => (
          <g key={t}>
            <line x1={xScale(t)} x2={xScale(t)} y1={pad.top} y2={height - pad.bottom} stroke="#F1F5F9" />
            <text
              x={xScale(t)}
              y={height - pad.bottom + 15}
              textAnchor="middle"
              className="fill-slate-500 font-mono text-[10px]"
            >
              {fmtTick(t)}
            </text>
          </g>
        ))}
        <line x1={pad.left} x2={width - pad.right} y1={height - pad.bottom} y2={height - pad.bottom} stroke="#CBD5E1" />

        <path d={makePath((c) => c.priorDensity)} fill="none" stroke="#94A3B8" strokeDasharray="4 3" strokeWidth={1.8} />
        <path d={makePath((c) => c.likelihoodDensity)} fill="none" stroke="#D97706" strokeWidth={1.8} />
        <path d={makePath((c) => c.posteriorDensity)} fill="none" stroke="#2563EB" strokeWidth={2.4} />

        <line
          x1={xScale(bayes.posteriorMean)}
          x2={xScale(bayes.posteriorMean)}
          y1={pad.top}
          y2={height - pad.bottom}
          stroke="#1E40AF"
          strokeDasharray="2 2"
          strokeWidth={1.2}
        />
        <text x={width - pad.right} y={height - 6} textAnchor="end" className="fill-slate-500 font-mono text-[9.5px]">
          {bayes.label} ({bayes.unit})
        </text>
      </svg>
      <div className="mt-1 flex flex-wrap items-center gap-5 text-xs font-mono text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-slate-400 inline-block" /> Prior (2009–2017)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-amber-600 inline-block" /> Likelihood (2018–2026)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-blue-600 inline-block" /> Posterior &amp; 95% CrI
        </span>
      </div>
    </div>
  );
};

// 9. VAR(p) Fitted vs Actual & IRF Chart
export const VarModelChart: React.FC<{
  varModel: VarModelResult;
  variable: NumericVarKey;
}> = ({ varModel, variable }) => {
  const activeKey: NumericVarKey = varModel.fittedSeries[variable] ? variable : 'temperature_mean';
  const series = varModel.fittedSeries[activeKey];
  const width = 540;
  const height = 220;
  const pad = { top: 20, right: 16, bottom: 34, left: 50 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const minX = series[0].fractionalYear;
  const maxX = series[series.length - 1].fractionalYear;
  const allY = series.flatMap((s) => [s.actual, s.fitted]);
  const minY = Math.min(...allY);
  const maxY = Math.max(...allY);
  const span = Math.max(1e-6, maxY - minY);
  const yLo = minY - span * 0.08;
  const yHi = maxY + span * 0.08;

  const xScale = (x: number) => pad.left + ((x - minX) / Math.max(1e-6, maxX - minX)) * plotW;
  const yScale = (y: number) => pad.top + ((yHi - y) / (yHi - yLo)) * plotH;

  const actPath = series
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xScale(s.fractionalYear).toFixed(1)} ${yScale(s.actual).toFixed(1)}`)
    .join(' ');
  const fitPath = series
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xScale(s.fractionalYear).toFixed(1)} ${yScale(s.fitted).toFixed(1)}`)
    .join(' ');
  const ticksY = niceTicks(yLo, yHi, 5);

  // IRF mini-chart
  const irfW = 360;
  const irfH = 220;
  const irfPad = { top: 20, right: 16, bottom: 34, left: 46 };
  const irfPlotW = irfW - irfPad.left - irfPad.right;
  const irfPlotH = irfH - irfPad.top - irfPad.bottom;
  const irf = varModel.impulseResponse;
  const irfVals = irf.flatMap((r) => [r.tempShockToTemp, r.solarShockToTemp]);
  const irfMin = Math.min(-0.1, ...irfVals);
  const irfMax = Math.max(0.1, ...irfVals);
  const irfX = (step: number) => irfPad.left + (step / (irf.length - 1)) * irfPlotW;
  const irfY = (v: number) => irfPad.top + ((irfMax - v) / Math.max(1e-6, irfMax - irfMin)) * irfPlotH;

  const irfPath1 = irf
    .map((r, i) => `${i === 0 ? 'M' : 'L'} ${irfX(r.step).toFixed(1)} ${irfY(r.tempShockToTemp).toFixed(1)}`)
    .join(' ');
  const irfPath2 = irf
    .map((r, i) => `${i === 0 ? 'M' : 'L'} ${irfX(r.step).toFixed(1)} ${irfY(r.solarShockToTemp).toFixed(1)}`)
    .join(' ');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-7 border border-slate-200 bg-white p-3">
        <div className="text-xs font-semibold text-slate-800 mb-1">
          VAR({varModel.lagOrder}) Fitted vs. Observed: {VAR_META_MAP[activeKey].label}
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
          {ticksY.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={yScale(t)} y2={yScale(t)} stroke="#F1F5F9" />
              <text x={pad.left - 6} y={yScale(t) + 3} textAnchor="end" className="fill-slate-400 font-mono text-[9.5px]">
                {fmtTick(t)}
              </text>
            </g>
          ))}
          <path d={actPath} fill="none" stroke="#94A3B8" strokeWidth={1.6} />
          <path d={fitPath} fill="none" stroke="#2563EB" strokeWidth={1.8} />
          {[2010, 2015, 2020, 2025].map((yr) => (
            <text
              key={yr}
              x={xScale(yr)}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-400 font-mono text-[9.5px]"
            >
              {yr}
            </text>
          ))}
        </svg>
        <div className="flex gap-4 text-[11px] font-mono text-slate-600 mt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-slate-400 inline-block" /> Actual
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-blue-600 inline-block" /> VAR({varModel.lagOrder}) Predicted
          </span>
        </div>
      </div>

      <div className="lg:col-span-5 border border-slate-200 bg-white p-3">
        <div className="text-xs font-semibold text-slate-800 mb-1">
          Impulse Response (+1 SD Shock → Temp °C)
        </div>
        <svg viewBox={`0 0 ${irfW} ${irfH}`} className="w-full h-auto">
          <line x1={irfPad.left} x2={irfW - irfPad.right} y1={irfY(0)} y2={irfY(0)} stroke="#CBD5E1" strokeDasharray="3 3" />
          <path d={irfPath1} fill="none" stroke="#0284C7" strokeWidth={2} />
          <path d={irfPath2} fill="none" stroke="#D97706" strokeWidth={1.8} />
          {[0, 3, 6, 9, 11].map((st) => (
            <text
              key={st}
              x={irfX(st)}
              y={irfH - 10}
              textAnchor="middle"
              className="fill-slate-400 font-mono text-[9.5px]"
            >
              +{st}Q
            </text>
          ))}
        </svg>
        <div className="flex gap-4 text-[11px] font-mono text-slate-600 mt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-sky-600 inline-block" /> Temp Shock
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-amber-600 inline-block" /> Solar Shock
          </span>
        </div>
      </div>
    </div>
  );
};

// 10. Fourier Periodogram & 4-Panel Decomposition
export const FourierDecompositionChart: React.FC<{ fourier: FourierResult }> = ({ fourier }) => {
  const width = 760;
  const specH = 140;
  const panelH = 105;
  const pad = { left: 56, right: 18 };
  const plotW = width - pad.left - pad.right;

  // Periodogram (top harmonics up to k=30)
  const specHarmonics = fourier.harmonics.slice(0, Math.min(28, fourier.harmonics.length));
  const maxAmp = Math.max(1e-6, ...specHarmonics.map((h) => h.amplitude));
  const barSlot = plotW / Math.max(1, specHarmonics.length);

  // Decomposition 4 panels
  const dec = fourier.decomposition;
  const minX = dec[0].fractionalYear;
  const maxX = dec[dec.length - 1].fractionalYear;
  const xScale = (x: number) => pad.left + ((x - minX) / Math.max(1e-6, maxX - minX)) * plotW;

  const panels: Array<{
    title: string;
    vals: number[];
    color: string;
  }> = [
    { title: 'Observed + Reconstructed', vals: dec.map((d) => d.observed), color: '#0F172A' },
    { title: 'Secular Trend Component', vals: dec.map((d) => d.trend), color: '#DC2626' },
    { title: 'Fourier Seasonal Harmonics', vals: dec.map((d) => d.seasonal), color: '#0284C7' },
    { title: 'Residual Noise', vals: dec.map((d) => d.residual), color: '#64748B' },
  ];

  return (
    <div className="space-y-4">
      <div className="border border-slate-200 bg-white p-3">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="font-semibold text-slate-800">Discrete Fourier Amplitude Spectrum</span>
          <span className="font-mono text-slate-500">
            Dominant Period = {fourier.dominantPeriodQuarters.toFixed(2)} Quarters (
            {(fourier.dominantPeriodQuarters / 4).toFixed(2)} yr)
          </span>
        </div>
        <svg viewBox={`0 0 ${width} ${specH}`} className="w-full h-auto">
          <line x1={pad.left} x2={width - pad.right} y1={specH - 28} y2={specH - 28} stroke="#CBD5E1" />
          {specHarmonics.map((h, idx) => {
            const bx = pad.left + idx * barSlot + barSlot * 0.2;
            const bw = Math.max(4, barSlot * 0.6);
            const bh = (h.amplitude / maxAmp) * (specH - 46);
            const isAnnualOrSemi =
              Math.abs(h.periodQuarters - 4) < 0.45 || Math.abs(h.periodQuarters - 2) < 0.25;
            return (
              <g key={h.k}>
                <rect
                  x={bx}
                  y={specH - 28 - bh}
                  width={bw}
                  height={bh}
                  fill={isAnnualOrSemi ? '#D97706' : '#2563EB'}
                  fillOpacity={0.85}
                />
                {(idx % 3 === 0 || isAnnualOrSemi) && (
                  <text
                    x={bx + bw / 2}
                    y={specH - 13}
                    textAnchor="middle"
                    className={`font-mono text-[8.5px] ${isAnnualOrSemi ? 'fill-amber-700 font-semibold' : 'fill-slate-400'}`}
                  >
                    {h.periodQuarters.toFixed(1)}Q
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="border border-slate-200 bg-white p-3 space-y-2">
        <div className="text-xs font-semibold text-slate-800">
          Four-Component Time Series Decomposition ({fourier.label})
        </div>
        {panels.map((p, idx) => {
          const minV = Math.min(...p.vals);
          const maxV = Math.max(...p.vals);
          const span = Math.max(1e-6, maxV - minV);
          const yScale = (v: number) => 16 + ((maxV + span * 0.1 - v) / (span * 1.2)) * (panelH - 28);
          const dPath = dec
            .map((row, i) => `${i === 0 ? 'M' : 'L'} ${xScale(row.fractionalYear).toFixed(1)} ${yScale(p.vals[i]).toFixed(1)}`)
            .join(' ');
          const reconPath =
            idx === 0
              ? dec
                  .map((row, i) => `${i === 0 ? 'M' : 'L'} ${xScale(row.fractionalYear).toFixed(1)} ${yScale(row.reconstructed).toFixed(1)}`)
                  .join(' ')
              : null;

          return (
            <div key={p.title} className="border-t border-slate-100 pt-1">
              <div className="flex justify-between text-[11px] font-mono text-slate-600 px-1">
                <span>{p.title}</span>
                <span>
                  [{minV.toFixed(2)}, {maxV.toFixed(2)}] {fourier.unit}
                </span>
              </div>
              <svg viewBox={`0 0 ${width} ${panelH}`} className="w-full h-auto">
                <line x1={pad.left} x2={width - pad.right} y1={panelH / 2} y2={panelH / 2} stroke="#F1F5F9" />
                <path d={dPath} fill="none" stroke={p.color} strokeWidth={1.5} />
                {reconPath && (
                  <path d={reconPath} fill="none" stroke="#0284C7" strokeDasharray="3 2" strokeWidth={1.4} />
                )}
              </svg>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// 11. Taylor Series Comparison & Error Metrics Chart
export const TaylorComparisonChart: React.FC<{
  taylor: TaylorSeriesResult;
  activeOrder: 1 | 2 | 3;
}> = ({ taylor, activeOrder }) => {
  const width = 760;
  const height = 230;
  const pad = { top: 18, right: 18, bottom: 32, left: 54 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const pts = taylor.series;
  const minX = pts[0].fractionalYear;
  const maxX = pts[pts.length - 1].fractionalYear;
  const getOrderVal = (p: (typeof pts)[number]) =>
    activeOrder === 1 ? p.order1 : activeOrder === 2 ? p.order2 : p.order3;

  const allY = pts.flatMap((p) => [p.observed, getOrderVal(p), p.multivariateTaylor]);
  const minY = Math.min(...allY);
  const maxY = Math.max(...allY);
  const span = Math.max(1e-6, maxY - minY);
  const yLo = minY - span * 0.08;
  const yHi = maxY + span * 0.08;

  const xScale = (x: number) => pad.left + ((x - minX) / Math.max(1e-6, maxX - minX)) * plotW;
  const yScale = (y: number) => pad.top + ((yHi - y) / (yHi - yLo)) * plotH;

  const obsPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.fractionalYear).toFixed(1)} ${yScale(p.observed).toFixed(1)}`)
    .join(' ');
  const taylorPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.fractionalYear).toFixed(1)} ${yScale(getOrderVal(p)).toFixed(1)}`)
    .join(' ');
  const multiPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.fractionalYear).toFixed(1)} ${yScale(p.multivariateTaylor).toFixed(1)}`)
    .join(' ');
  const ticksY = niceTicks(yLo, yHi, 5);

  const maxRmse = Math.max(1e-6, ...taylor.metricsComparison.map((m) => m.rmse));
  const maxMae = Math.max(1e-6, ...taylor.metricsComparison.map((m) => m.mae));

  return (
    <div className="space-y-4">
      <div className="border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1">
          <span className="font-semibold text-slate-800">
            Taylor Order-{activeOrder} Expansion Around {taylor.expansionCenterLabel} vs. Multivariate Taylor
          </span>
          <span className="font-mono text-slate-500 text-[11px]">{taylor.multivariateFormulaSummary}</span>
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
          {ticksY.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={yScale(t)} y2={yScale(t)} stroke="#F1F5F9" />
              <text x={pad.left - 6} y={yScale(t) + 3} textAnchor="end" className="fill-slate-400 font-mono text-[9.5px]">
                {fmtTick(t)}
              </text>
            </g>
          ))}
          <path d={obsPath} fill="none" stroke="#94A3B8" strokeWidth={1.6} />
          <path d={taylorPath} fill="none" stroke="#2563EB" strokeWidth={2} />
          <path d={multiPath} fill="none" stroke="#D97706" strokeDasharray="4 2" strokeWidth={1.6} />
        </svg>
        <div className="flex flex-wrap gap-4 text-[11px] font-mono text-slate-600 mt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-slate-400 inline-block" /> Observed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-blue-600 inline-block" /> Taylor Order {activeOrder}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-amber-600 inline-block" /> Multivariate Taylor (2nd Order)
          </span>
        </div>
      </div>

      {/* MAE & RMSE Comparative Bars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(['mae', 'rmse'] as const).map((metric) => (
          <div key={metric} className="border border-slate-200 bg-white p-3 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-600 font-mono">
              {metric.toUpperCase()} ({taylor.unit})
            </div>
            {taylor.metricsComparison.map((m: ErrorMetrics) => {
              const val = m[metric];
              const pct = ((val / (metric === 'mae' ? maxMae : maxRmse)) * 100).toFixed(1);
              return (
                <div key={m.modelName} className="space-y-0.5">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-slate-700 truncate pr-2">{m.modelName}</span>
                    <span className="text-slate-900 font-semibold tabular-nums">{val.toFixed(4)}</span>
                  </div>
                  <div className="h-2.5 bg-slate-100 border border-slate-200">
                    <div
                      className={`h-full ${metric === 'mae' ? 'bg-blue-600' : 'bg-sky-600'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

// 12. Multi-Horizon Projection Fan Chart
export const ProjectionFanChart: React.FC<{
  points: ProjectionPoint[];
  historicalTail?: Array<{ label: string; value: number }>;
  unit: string;
  title: string;
}> = ({ points, historicalTail = [], unit, title }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 760;
  const height = 270;
  const pad = { top: 22, right: 20, bottom: 44, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const totalCount = historicalTail.length + points.length;
  const xScale = (idx: number) => pad.left + (idx / Math.max(1, totalCount - 1)) * plotW;

  const allVals = [
    ...historicalTail.map((h) => h.value),
    ...points.flatMap((p) => [p.lower95, p.upper95, p.value]),
  ];
  const minY = Math.min(...allVals);
  const maxY = Math.max(...allVals);
  const span = Math.max(1e-6, maxY - minY);
  const yLo = minY - span * 0.1;
  const yHi = maxY + span * 0.1;
  const yScale = (y: number) => pad.top + ((yHi - y) / (yHi - yLo)) * plotH;
  const ticksY = niceTicks(yLo, yHi, 5);

  const histLen = historicalTail.length;
  const histPath = historicalTail
    .map((h, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(h.value).toFixed(1)}`)
    .join(' ');

  const projPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(histLen + i).toFixed(1)} ${yScale(p.value).toFixed(1)}`)
    .join(' ');

  const band95 = [
    ...points.map((p, i) => `${xScale(histLen + i).toFixed(1)},${yScale(p.upper95).toFixed(1)}`),
    ...points
      .slice()
      .reverse()
      .map((p, ri) => {
        const i = points.length - 1 - ri;
        return `${xScale(histLen + i).toFixed(1)},${yScale(p.lower95).toFixed(1)}`;
      }),
  ].join(' ');

  const band80 = [
    ...points.map((p, i) => `${xScale(histLen + i).toFixed(1)},${yScale(p.upper80).toFixed(1)}`),
    ...points
      .slice()
      .reverse()
      .map((p, ri) => {
        const i = points.length - 1 - ri;
        return `${xScale(histLen + i).toFixed(1)},${yScale(p.lower80).toFixed(1)}`;
      }),
  ].join(' ');

  const combinedLabels = [
    ...historicalTail.map((h) => h.label),
    ...points.map((p) => p.horizonLabel),
  ];
  const labelStride = Math.max(1, Math.ceil(totalCount / 8));

  return (
    <div>
      <div className="text-xs font-semibold text-slate-800 mb-1">{title}</div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto cursor-crosshair">
        {ticksY.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={yScale(t)} y2={yScale(t)} stroke="#E2E8F0" />
            <text x={pad.left - 8} y={yScale(t) + 3} textAnchor="end" className="fill-slate-500 font-mono text-[10px]">
              {fmtTick(t)}
            </text>
          </g>
        ))}
        <text x={12} y={pad.top + 8} className="fill-slate-400 font-mono text-[10px]">
          {unit}
        </text>

        {histLen > 0 && (
          <line
            x1={xScale(histLen - 0.5)}
            x2={xScale(histLen - 0.5)}
            y1={pad.top}
            y2={height - pad.bottom}
            stroke="#94A3B8"
            strokeDasharray="3 3"
          />
        )}

        <polygon points={band95} fill="#0284C7" fillOpacity={0.12} />
        <polygon points={band80} fill="#0284C7" fillOpacity={0.22} />

        {histLen > 0 && <path d={histPath} fill="none" stroke="#475569" strokeWidth={1.8} />}
        <path d={projPath} fill="none" stroke="#2563EB" strokeWidth={2.2} />

        {combinedLabels.map((lbl, idx) =>
          idx % labelStride === 0 || idx === totalCount - 1 ? (
            <text
              key={`${lbl}-${idx}`}
              x={xScale(idx)}
              y={height - pad.bottom + 16}
              textAnchor="middle"
              className="fill-slate-500 font-mono text-[9.5px]"
            >
              {lbl}
            </text>
          ) : null,
        )}

        {points.map((p, i) => (
          <circle
            key={p.horizonLabel}
            cx={xScale(histLen + i)}
            cy={yScale(p.value)}
            r={hoverIdx === i ? 4.5 : 2.3}
            fill={hoverIdx === i ? '#0F172A' : '#2563EB'}
            onMouseEnter={() => setHoverIdx(i)}
            onMouseLeave={() => setHoverIdx(null)}
          />
        ))}
      </svg>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          {histLen > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-slate-600 inline-block" /> Observed History
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-blue-600 inline-block" /> Central Projection
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-sky-600/25 inline-block" /> 80% / 95% Credible Band
          </span>
        </div>
        {hoverIdx !== null && points[hoverIdx] && (
          <span className="text-slate-900">
            {points[hoverIdx].horizonLabel}: {points[hoverIdx].value.toFixed(2)} {unit} (95% CrI [
            {points[hoverIdx].lower95.toFixed(2)}, {points[hoverIdx].upper95.toFixed(2)}])
          </span>
        )}
      </div>
    </div>
  );
};

// 13. Machine Learning Ensemble (Scikit-Learn GBR & PyTorch ResMLP) Chart
export const MachineLearningChart: React.FC<{ ml: MachineLearningResult }> = ({ ml }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 760;
  const height = 250;
  const pad = { top: 20, right: 18, bottom: 34, left: 54 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const pts = ml.series;
  const minX = pts[0].fractionalYear;
  const maxX = pts[pts.length - 1].fractionalYear;
  const allY = pts.flatMap((p) => [p.observed, p.gbrPred, p.mlpPred]);
  const minY = Math.min(...allY);
  const maxY = Math.max(...allY);
  const span = Math.max(1e-6, maxY - minY);
  const yLo = minY - span * 0.08;
  const yHi = maxY + span * 0.08;

  const xScale = (x: number) => pad.left + ((x - minX) / Math.max(1e-6, maxX - minX)) * plotW;
  const yScale = (y: number) => pad.top + ((yHi - y) / (yHi - yLo)) * plotH;
  const ticksY = niceTicks(yLo, yHi, 5);

  const testStartPt = pts.find((p) => p.split === 'test') ?? pts[pts.length - 1];
  const splitX = xScale(testStartPt.fractionalYear);

  const makePath = (fn: (p: (typeof pts)[number]) => number) =>
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.fractionalYear).toFixed(1)} ${yScale(fn(p)).toFixed(1)}`)
      .join(' ');

  // Loss curve dimensions
  const lossW = 360;
  const lossH = 190;
  const lossPad = { top: 18, right: 14, bottom: 30, left: 46 };
  const lPlotW = lossW - lossPad.left - lossPad.right;
  const lPlotH = lossH - lossPad.top - lossPad.bottom;
  const lc = ml.lossCurve;
  const maxEp = lc[lc.length - 1]?.epoch ?? 100;
  const maxLoss = Math.max(1e-6, ...lc.flatMap((l) => [l.trainRmse, l.testRmse]));
  const minLoss = Math.min(...lc.flatMap((l) => [l.trainRmse, l.testRmse])) * 0.85;
  const lxScale = (ep: number) => lossPad.left + (ep / Math.max(1, maxEp)) * lPlotW;
  const lyScale = (v: number) =>
    lossPad.top + ((maxLoss * 1.08 - v) / Math.max(1e-6, maxLoss * 1.08 - minLoss)) * lPlotH;

  const trainLossPath = lc
    .map((l, i) => `${i === 0 ? 'M' : 'L'} ${lxScale(l.epoch).toFixed(1)} ${lyScale(l.trainRmse).toFixed(1)}`)
    .join(' ');
  const testLossPath = lc
    .map((l, i) => `${i === 0 ? 'M' : 'L'} ${lxScale(l.epoch).toFixed(1)} ${lyScale(l.testRmse).toFixed(1)}`)
    .join(' ');

  const maxImp = Math.max(1, ...ml.featureImportances.map((f) => f.importancePct));

  return (
    <div className="space-y-4">
      <div className="border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1">
          <span className="font-semibold text-slate-800">
            Chronological Train ({ml.trainCount}Q) vs. Out-of-Sample Test ({ml.testCount}Q) — {ml.label}
          </span>
          <span className="font-mono text-slate-500 text-[11px]">
            Test Split Starts: {ml.splitQuarterLabel}
          </span>
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto cursor-crosshair">
          <rect
            x={splitX}
            y={pad.top}
            width={Math.max(2, width - pad.right - splitX)}
            height={plotH}
            fill="#0284C7"
            fillOpacity={0.06}
          />
          {ticksY.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={yScale(t)} y2={yScale(t)} stroke="#F1F5F9" />
              <text x={pad.left - 6} y={yScale(t) + 3} textAnchor="end" className="fill-slate-400 font-mono text-[9.5px]">
                {fmtTick(t)}
              </text>
            </g>
          ))}
          <line x1={splitX} x2={splitX} y1={pad.top} y2={height - pad.bottom} stroke="#0284C7" strokeDasharray="4 3" />
          <text x={splitX + 6} y={pad.top + 12} className="fill-sky-700 font-mono text-[9.5px] font-semibold">
            OUT-OF-SAMPLE TEST
          </text>

          <path d={makePath((p) => p.observed)} fill="none" stroke="#0F172A" strokeWidth={1.7} />
          <path d={makePath((p) => p.gbrPred)} fill="none" stroke="#059669" strokeWidth={1.9} />
          <path d={makePath((p) => p.mlpPred)} fill="none" stroke="#7C3AED" strokeDasharray="4 2" strokeWidth={1.8} />

          {[2010, 2014, 2018, 2022, 2026].map((yr) => (
            <text
              key={yr}
              x={xScale(yr)}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-400 font-mono text-[9.5px]"
            >
              {yr}
            </text>
          ))}

          {pts.map((p, i) => (
            <circle
              key={p.quarterLabel}
              cx={xScale(p.fractionalYear)}
              cy={yScale(p.observed)}
              r={hoverIdx === i ? 4.2 : 2}
              fill={hoverIdx === i ? '#0F172A' : '#475569'}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          ))}
        </svg>

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600">
          <div className="flex flex-wrap gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-slate-900 inline-block" /> Observed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-emerald-600 inline-block" /> scikit-learn GradientBoosting
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-violet-600 inline-block" /> PyTorch ClimateResMLP
            </span>
          </div>
          {hoverIdx !== null && pts[hoverIdx] && (
            <span className="text-slate-900">
              {pts[hoverIdx].quarterLabel} ({pts[hoverIdx].split}): Obs={pts[hoverIdx].observed.toFixed(2)} · GBR=
              {pts[hoverIdx].gbrPred.toFixed(2)} · MLP={pts[hoverIdx].mlpPred.toFixed(2)} {ml.unit}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="border border-slate-200 bg-white p-3">
          <div className="text-xs font-semibold text-slate-800 mb-1">
            PyTorch ClimateResMLP Training Convergence (Epochs 1–100)
          </div>
          <svg viewBox={`0 0 ${lossW} ${lossH}`} className="w-full h-auto">
            {niceTicks(minLoss, maxLoss * 1.08, 4).map((t) => (
              <g key={t}>
                <line x1={lossPad.left} x2={lossW - lossPad.right} y1={lyScale(t)} y2={lyScale(t)} stroke="#F1F5F9" />
                <text x={lossPad.left - 6} y={lyScale(t) + 3} textAnchor="end" className="fill-slate-400 font-mono text-[9px]">
                  {fmtTick(t)}
                </text>
              </g>
            ))}
            <path d={trainLossPath} fill="none" stroke="#7C3AED" strokeWidth={2} />
            <path d={testLossPath} fill="none" stroke="#D97706" strokeDasharray="3 2" strokeWidth={1.8} />
            {[1, 25, 50, 75, 100].map((ep) => (
              <text
                key={ep}
                x={lxScale(ep)}
                y={lossH - 10}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[9px]"
              >
                Ep {ep}
              </text>
            ))}
          </svg>
          <div className="flex gap-4 text-[11px] font-mono text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-violet-600 inline-block" /> Train RMSE
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-amber-600 inline-block" /> Test RMSE
            </span>
          </div>
        </div>

        <div className="border border-slate-200 bg-white p-3 space-y-2">
          <div className="text-xs font-semibold text-slate-800">
            Scikit-Learn Gradient Boosting Feature Importances
          </div>
          {ml.featureImportances.map((fi) => (
            <div key={fi.feature} className="space-y-0.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-slate-700">{fi.feature}</span>
                <span className="text-slate-900 font-semibold tabular-nums">
                  {fi.importancePct.toFixed(1)}%
                </span>
              </div>
              <div className="h-2 bg-slate-100 border border-slate-200">
                <div
                  className="h-full bg-emerald-600"
                  style={{ width: `${Math.min(100, (fi.importancePct / maxImp) * 100).toFixed(1)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// 14. Spatial Analysis & Nairobi Microclimate Map
export const SpatialNairobiMapChart: React.FC<{ spatial: SpatialAnalysisResult }> = ({ spatial }) => {
  const [layer, setLayer] = useState<'baseline' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | '2060'>('baseline');
  const [selectedStation, setSelectedStation] = useState<SpatialStationNode | null>(
    spatial.stations[4] ?? spatial.stations[0],
  );

  const getCellVal = (c: (typeof spatial.grid)[number]) => {
    if (layer === 'baseline') return c.baselineValue;
    if (layer === '2060') return c.projected2060Value;
    const q = Number(layer.slice(1)) as 1 | 2 | 3 | 4;
    return c.seasonalValues[q];
  };

  const getStationVal = (s: SpatialStationNode) => {
    if (layer === 'baseline') return s.baselineValue;
    if (layer === '2060') return s.projected2060Value;
    const q = Number(layer.slice(1)) as 1 | 2 | 3 | 4;
    return s.seasonalValues[q];
  };

  const vals = spatial.grid.map(getCellVal);
  const vMin = Math.min(...vals);
  const vMax = Math.max(...vals);
  const vSpan = Math.max(1e-6, vMax - vMin);

  const isRainOrHumidity =
    spatial.variable === 'precipitation' || spatial.variable === 'relative_humidity';

  const rampColor = (val: number): string => {
    const t = Math.max(0, Math.min(1, (val - vMin) / vSpan));
    if (isRainOrHumidity) {
      // Sand/Slate-Light -> Teal -> Deep Cobalt
      const r = Math.round(226 - t * 204);
      const g = Math.round(238 - t * 124);
      const b = Math.round(244 - t * 38);
      return `rgb(${r},${g},${b})`;
    }
    // Cool Cyan -> Warm Amber -> Crimson Heat
    if (t < 0.5) {
      const k = t * 2;
      const r = Math.round(14 + k * 231);
      const g = Math.round(165 + k * 40);
      const b = Math.round(233 - k * 195);
      return `rgb(${r},${g},${b})`;
    }
    const k = (t - 0.5) * 2;
    const r = Math.round(245 - k * 35);
    const g = Math.round(205 - k * 165);
    const b = Math.round(38 - k * 8);
    return `rgb(${r},${g},${b})`;
  };

  const mapW = 540;
  const mapH = 340;
  const pad = { top: 24, right: 20, bottom: 34, left: 50 };
  const plotW = mapW - pad.left - pad.right;
  const plotH = mapH - pad.top - pad.bottom;

  const { minLat, maxLat, minLon, maxLon } = spatial.bounds;
  const lonScale = (lon: number) => pad.left + ((lon - minLon) / (maxLon - minLon)) * plotW;
  const latScale = (lat: number) => pad.top + ((maxLat - lat) / (maxLat - minLat)) * plotH;
  const cellW = plotW / spatial.gridCols + 0.6;
  const cellH = plotH / spatial.gridRows + 0.6;

  // Elevation profile across stations sorted W -> E
  const orderedStations = [...spatial.stations].sort((a, b) => a.lon - b.lon);
  const profW = 760;
  const profH = 140;
  const profPad = { top: 18, right: 24, bottom: 34, left: 50 };
  const pPlotW = profW - profPad.left - profPad.right;
  const pPlotH = profH - profPad.top - profPad.bottom;
  const elevMin = 1460;
  const elevMax = 2050;
  const pxScale = (i: number) => profPad.left + (i / Math.max(1, orderedStations.length - 1)) * pPlotW;
  const peScale = (el: number) => profPad.top + ((elevMax - el) / (elevMax - elevMin)) * pPlotH;
  const elevLine = orderedStations
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${pxScale(i).toFixed(1)} ${peScale(s.elevationM).toFixed(1)}`)
    .join(' ');
  const elevArea = `${elevLine} L ${pxScale(orderedStations.length - 1).toFixed(1)} ${(profH - profPad.bottom).toFixed(1)} L ${pxScale(0).toFixed(1)} ${(profH - profPad.bottom).toFixed(1)} Z`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap border border-slate-300 bg-slate-50 text-xs font-mono">
          {[
            { id: 'baseline', label: 'Baseline (2009–2026)' },
            { id: 'Q1', label: 'Q1 (JFM)' },
            { id: 'Q2', label: 'Q2 (AMJ)' },
            { id: 'Q3', label: 'Q3 (JAS)' },
            { id: 'Q4', label: 'Q4 (OND)' },
            { id: '2060', label: '2060 Surface' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setLayer(btn.id as typeof layer)}
              className={`px-2.5 py-1 cursor-pointer ${
                layer === btn.id ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="text-xs font-mono text-slate-600 tabular-nums">
          Moran&apos;s I = {spatial.moransI.toFixed(3)} · Lapse Slope ={' '}
          {spatial.elevationSlopePer100m >= 0 ? '+' : ''}
          {spatial.elevationSlopePer100m.toFixed(2)} {spatial.unit}/100m
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-semibold text-slate-800">
              Greater Nairobi IDW Spatial Interpolation ({spatial.label} · {layer})
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {vMin.toFixed(2)} – {vMax.toFixed(2)} {spatial.unit}
            </span>
          </div>

          <svg viewBox={`0 0 ${mapW} ${mapH}`} className="w-full h-auto">
            {spatial.grid.map((cell) => (
              <rect
                key={`${cell.row}-${cell.col}`}
                x={lonScale(cell.lon) - cellW / 2}
                y={latScale(cell.lat) - cellH / 2}
                width={cellW}
                height={cellH}
                fill={rampColor(getCellVal(cell))}
                fillOpacity={0.85}
              />
            ))}

            {/* Nairobi River conceptual drainage spine */}
            <path
              d={`M ${lonScale(36.69)} ${latScale(-1.31)} Q ${lonScale(36.82)} ${latScale(-1.28)} ${lonScale(36.99)} ${latScale(-1.26)}`}
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity={0.55}
              strokeDasharray="4 3"
              strokeWidth={1.6}
            />

            {/* Coordinate grid hairlines */}
            {[36.7, 36.8, 36.9, 37.0].map((lon) => (
              <g key={lon}>
                <line x1={lonScale(lon)} x2={lonScale(lon)} y1={pad.top} y2={mapH - pad.bottom} stroke="#FFFFFF" strokeOpacity={0.25} />
                <text x={lonScale(lon)} y={mapH - 12} textAnchor="middle" className="fill-slate-500 font-mono text-[9.5px]">
                  {lon.toFixed(1)}°E
                </text>
              </g>
            ))}
            {[-1.35, -1.30, -1.25, -1.20].map((lat) => (
              <g key={lat}>
                <line x1={pad.left} x2={mapW - pad.right} y1={latScale(lat)} y2={latScale(lat)} stroke="#FFFFFF" strokeOpacity={0.25} />
                <text x={pad.left - 6} y={latScale(lat) + 3} textAnchor="end" className="fill-slate-500 font-mono text-[9.5px]">
                  {Math.abs(lat).toFixed(2)}°S
                </text>
              </g>
            ))}

            {/* Station Nodes */}
            {spatial.stations.map((st) => {
              const cx = lonScale(st.lon);
              const cy = latScale(st.lat);
              const val = getStationVal(st);
              const isSelected = selectedStation?.id === st.id;
              return (
                <g
                  key={st.id}
                  onMouseEnter={() => setSelectedStation(st)}
                  onClick={() => setSelectedStation(st)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 7.5 : 5.2}
                    fill="#0F172A"
                    stroke="#FFFFFF"
                    strokeWidth={isSelected ? 2.4 : 1.5}
                  />
                  <text
                    x={cx}
                    y={cy - 9}
                    textAnchor="middle"
                    className="fill-slate-900 font-mono text-[8.5px] font-semibold"
                    style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: 2.5 }}
                  >
                    {st.name.split('/')[0].trim()} ({val.toFixed(1)})
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Interactive Node Inspector */}
        <div className="lg:col-span-4 border border-slate-200 bg-white p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono border-b border-slate-200 pb-2">
            Spatial Node Inspector
          </div>
          {selectedStation && (
            <div className="space-y-2.5 text-xs">
              <div>
                <div className="text-sm font-semibold text-slate-900">{selectedStation.name}</div>
                <div className="text-[11px] font-mono text-slate-500">
                  {selectedStation.zoneType} · {selectedStation.elevationM} m ASL
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono tabular-nums pt-1">
                <div className="border border-slate-200 bg-slate-50 p-2">
                  <div className="text-[10px] text-slate-500 uppercase">Active Layer</div>
                  <div className="text-base font-semibold text-slate-900">
                    {getStationVal(selectedStation).toFixed(2)} {spatial.unit}
                  </div>
                </div>
                <div className="border border-slate-200 bg-slate-50 p-2">
                  <div className="text-[10px] text-slate-500 uppercase">2060 Value</div>
                  <div className="text-base font-semibold text-blue-700">
                    {selectedStation.projected2060Value.toFixed(2)} {spatial.unit}
                  </div>
                </div>
              </div>
              <div className="space-y-1 font-mono text-[11px] text-slate-600 pt-1 border-t border-slate-100 tabular-nums">
                <div className="flex justify-between">
                  <span>Coordinates:</span>
                  <span>
                    {Math.abs(selectedStation.lat).toFixed(3)}°S, {selectedStation.lon.toFixed(3)}°E
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Urban Imperviousness:</span>
                  <span>{(selectedStation.urbanIndex * 100).toFixed(0)}%</span>
                </div>
                <div className="flex justify-between">
                  <span>Anomaly vs Basin Mean:</span>
                  <span>
                    {selectedStation.anomalyVsRef >= 0 ? '+' : ''}
                    {selectedStation.anomalyVsRef.toFixed(2)} {spatial.unit}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
            West–East terrain transect spans {orderedStations[0]?.elevationM} m (Ngong Ridge) to{' '}
            {orderedStations[orderedStations.length - 1]?.elevationM} m (Ruai Plain), creating a{' '}
            <span className="font-mono text-slate-800 font-medium">
              {spatial.spatialSpread.toFixed(2)} {spatial.unit}
            </span>{' '}
            intra-basin climate gradient amplified by CBD urban heat retention.
          </div>
        </div>
      </div>

      {/* West-to-East Topographic Elevation Transect */}
      <div className="border border-slate-200 bg-white p-3">
        <div className="text-xs font-semibold text-slate-800 mb-1">
          West-to-East Nairobi Elevation Transect (m ASL) &amp; Microclimate Coupling
        </div>
        <svg viewBox={`0 0 ${profW} ${profH}`} className="w-full h-auto">
          <path d={elevArea} fill="#CBD5E1" fillOpacity={0.35} />
          <path d={elevLine} fill="none" stroke="#334155" strokeWidth={1.8} />
          {orderedStations.map((st, i) => (
            <g key={st.id}>
              <circle cx={pxScale(i)} cy={peScale(st.elevationM)} r={3.5} fill="#2563EB" />
              <text
                x={pxScale(i)}
                y={profH - 12}
                textAnchor="middle"
                className="fill-slate-600 font-mono text-[8.5px]"
              >
                {st.name.split('/')[0].trim()}
              </text>
              <text
                x={pxScale(i)}
                y={peScale(st.elevationM) - 7}
                textAnchor="middle"
                className="fill-slate-500 font-mono text-[8.5px]"
              >
                {st.elevationM}m
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
};

