import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, FileCode2, FileSpreadsheet, FileText, SlidersHorizontal } from 'lucide-react';
import {
  buildDissertationSections,
  DEFAULT_UON_METADATA,
  downloadDissertationDoc,
  downloadDissertationHtml,
  downloadDissertationMarkdown,
} from './analysis/dissertation';
import {
  downloadCleanedQuarterlyCsv,
  downloadHtmlReport,
  downloadJupyterNotebook,
  downloadProjectionsCsv,
} from './analysis/exports';
import { runAnalysisPipeline, VAR_META_MAP, VARIABLES } from './analysis/pipeline';
import { getPythonCells } from './analysis/pythonSnippets';
import { AnalysisConfig, NumericVarKey } from './analysis/types';
import {
  AnovaIntervalChart,
  BayesianDensityChart,
  BoxPlotChart,
  CorrelationHeatmap,
  FourierDecompositionChart,
  KurtosisComparisonChart,
  MachineLearningChart,
  MissingnessBarChart,
  ProjectionFanChart,
  ScatterRegressionGrid,
  SpatialNairobiMapChart,
  TaylorComparisonChart,
  TrendAnalysisChart,
  VarModelChart,
} from './components/Charts';
import { DissertationModal } from './components/DissertationModal';
import { ExportModal } from './components/ExportModal';
import { Header } from './components/Header';
import { NotebookCell } from './components/NotebookCell';

const DATASET_URL = '/assets/aistudio/nairobi_weather_2009_2026_4e0f4f36.csv';

const STEP_INDEX = [
  { id: 'step-1', num: '01', label: 'Ingestion & Cleaning' },
  { id: 'step-2', num: '02', label: 'Quality Controls' },
  { id: 'step-3', num: '03', label: 'Kurtosis Outliers' },
  { id: 'step-4', num: '04', label: 'Descriptive Stats' },
  { id: 'step-5', num: '05', label: 'Correlation Matrix' },
  { id: 'step-6', num: '06', label: 'ANOVA Variance' },
  { id: 'step-7', num: '07', label: 'Scatter Plots' },
  { id: 'step-8', num: '08', label: 'Quarterly Box Plots' },
  { id: 'step-9', num: '09', label: 'Trend Analysis' },
  { id: 'step-10', num: '10', label: 'Bayesian Inference' },
  { id: 'step-11', num: '11', label: 'VAR Regression' },
  { id: 'step-12', num: '12', label: 'Fourier Decomposition' },
  { id: 'step-13', num: '13', label: 'Taylor & Error Metrics' },
  { id: 'step-14', num: '14', label: 'Projections to 2060' },
  { id: 'step-15', num: '15', label: 'ML (Sklearn & PyTorch)' },
  { id: 'step-16', num: '16', label: 'Spatial Microclimate' },
  { id: 'step-17', num: '17', label: 'MSc Dissertation (UoN)' },
];

export default function App() {
  const [csvText, setCsvText] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [config, setConfig] = useState<AnalysisConfig>({
    kurtosisThreshold: 1.5,
    varLag: 2,
    taylorOrder: 3,
    focusVariable: 'temperature_mean',
  });

  const [kurtosisView, setKurtosisView] = useState<'quarterly' | 'daily'>('quarterly');
  const [corrMethod, setCorrMethod] = useState<'pearson' | 'spearman'>('pearson');
  const [anovaFactor, setAnovaFactor] = useState<'quarter' | 'epoch'>('quarter');
  const [projHorizon, setProjHorizon] = useState<'days' | 'weeks' | 'months' | 'annual2060' | 'quarters2060'>('annual2060');
  const [exportOpen, setExportOpen] = useState(false);
  const [dissertationOpen, setDissertationOpen] = useState(false);
  const [inlineDissTab, setInlineDissTab] = useState<string>('preliminaries');

  useEffect(() => {
    let active = true;
    fetch(DATASET_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} while loading dataset`);
        return res.text();
      })
      .then((txt) => {
        if (active) setCsvText(txt);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  const result = useMemo(() => {
    if (!csvText) return null;
    return runAnalysisPipeline(csvText, config);
  }, [csvText, config]);

  const pythonCells = useMemo(() => getPythonCells(config), [config]);
  const pyById = useMemo(
    () => Object.fromEntries(pythonCells.map((c) => [c.stepId, c.pythonCode])),
    [pythonCells],
  );
  const inlineDissertationSections = useMemo(
    () => (result ? buildDissertationSections(result, DEFAULT_UON_METADATA) : []),
    [result],
  );
  const activeInlineDissSection =
    inlineDissertationSections.find((s) => s.id === inlineDissTab) ??
    inlineDissertationSections[0];

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md border border-rose-300 bg-white p-6">
          <h1 className="text-base font-semibold text-rose-800">Dataset Load Error</h1>
          <p className="text-sm text-slate-600 mt-2">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="border border-slate-200 bg-white px-6 py-5 text-sm font-mono text-slate-600">
          Loading Nairobi weather records (2009–2026) and executing quarterly pipeline...
        </div>
      </div>
    );
  }

  const focus = config.focusVariable;
  const focusMeta = VAR_META_MAP[focus];
  const activeTrend = result.trends[focus];
  const activeBayes = result.bayesian[focus];
  const activeAnova =
    anovaFactor === 'quarter' ? result.anovaByQuarter[focus] : result.anovaByEpoch[focus];
  const activeBox = result.boxPlots[focus];
  const activeFourier = result.fourier[focus];
  const activeTaylor = result.taylor[focus];
  const activeProj = result.projections[focus];
  const activeMl = result.machineLearning[focus];
  const activeSpatial = result.spatial[focus];

  const bestModelMetric = [...activeTaylor.metricsComparison].sort((a, b) => a.rmse - b.rmse)[0];

  const historicalAnnualTail = (() => {
    const byYear = new Map<number, number[]>();
    for (const r of result.quarterlyRows) {
      if (r.isPartial) continue;
      const arr = byYear.get(r.year);
      if (arr) arr.push(r[focus]);
      else byYear.set(r.year, [r[focus]]);
    }
    return Array.from(byYear.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([yr, vals]) => ({
        label: String(yr),
        value:
          focus === 'precipitation'
            ? vals.reduce((a, b) => a + b, 0)
            : vals.reduce((a, b) => a + b, 0) / vals.length,
      }));
  })();

  const historicalQuarterlyTail = result.quarterlyRows.slice(-24).map((r) => ({
    label: r.quarterLabel,
    value: r[focus],
  }));

  const projPoints =
    projHorizon === 'days'
      ? activeProj.days
      : projHorizon === 'weeks'
        ? activeProj.weeks
        : projHorizon === 'months'
          ? activeProj.months
          : projHorizon === 'quarters2060'
            ? activeProj.quarters2060
            : activeProj.annual2060;

  const projHistoryBridge =
    projHorizon === 'annual2060'
      ? historicalAnnualTail
      : projHorizon === 'quarters2060'
        ? historicalQuarterlyTail
        : [];

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900">
      <Header onOpenExport={() => setExportOpen(true)} />

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* Left Calibration & Notebook Index Rail */}
        <aside className="no-print lg:w-[290px] shrink-0 space-y-4">
          <div className="lg:sticky lg:top-20 space-y-4">
            {/* Parameter Controls */}
            <div className="border border-slate-200 bg-white p-4 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5">
                <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 font-mono">
                  Notebook Parameters
                </span>
              </div>

              <div>
                <label
                  htmlFor="focus-var"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Focus Variable
                </label>
                <select
                  id="focus-var"
                  value={config.focusVariable}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, focusVariable: e.target.value as NumericVarKey }))
                  }
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {VARIABLES.map((v) => (
                    <option key={v.key} value={v.key}>
                      {v.label} ({v.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="kurtosis-slider" className="font-medium text-slate-700">
                    Kurtosis Threshold |γ₂|
                  </label>
                  <span className="font-mono font-semibold text-blue-700 tabular-nums">
                    ≤ {config.kurtosisThreshold.toFixed(1)}
                  </span>
                </div>
                <input
                  id="kurtosis-slider"
                  type="range"
                  min={0.5}
                  max={4.0}
                  step={0.5}
                  value={config.kurtosisThreshold}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, kurtosisThreshold: Number(e.target.value) }))
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400">
                  <span>Strict (0.5)</span>
                  <span>Nominal (1.5)</span>
                  <span>Loose (4.0)</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="var-lag" className="block text-xs font-medium text-slate-700 mb-1">
                    VAR Lag (p)
                  </label>
                  <select
                    id="var-lag"
                    value={config.varLag}
                    onChange={(e) => setConfig((c) => ({ ...c, varLag: Number(e.target.value) }))}
                    className="w-full border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-900"
                  >
                    {[1, 2, 3, 4].map((lag) => (
                      <option key={lag} value={lag}>
                        p = {lag} Qtr
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="taylor-order" className="block text-xs font-medium text-slate-700 mb-1">
                    Taylor Order
                  </label>
                  <select
                    id="taylor-order"
                    value={config.taylorOrder}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        taylorOrder: Number(e.target.value) as 1 | 2 | 3,
                      }))
                    }
                    className="w-full border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-900"
                  >
                    <option value={1}>Order 1</option>
                    <option value={2}>Order 2</option>
                    <option value={3}>Order 3</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Notebook Cell Index */}
            <div className="border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-700 font-mono border-b border-slate-200 pb-2 mb-2.5">
                Notebook Outline
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-1">
                {STEP_INDEX.map((s) => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="flex items-center gap-2 px-2 py-1 text-xs text-slate-600 hover:text-blue-700 hover:bg-slate-50 transition-colors"
                  >
                    <span className="font-mono text-[11px] text-slate-400">{s.num}</span>
                    <span className="truncate">{s.label}</span>
                  </a>
                ))}
              </div>
            </div>

            {/* Quick Exports */}
            <div className="border border-slate-200 bg-white p-4 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-700 font-mono border-b border-slate-200 pb-2 mb-2">
                Direct Exports
              </div>
              <button
                type="button"
                onClick={() => setDissertationOpen(true)}
                className="w-full flex items-center justify-between border border-blue-200 bg-blue-50/70 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-800 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="w-3.5 h-3.5 text-blue-700" />
                  MSc Dissertation (UoN)
                </span>
                <Download className="w-3 h-3 text-blue-600" />
              </button>
              <button
                type="button"
                onClick={() => downloadJupyterNotebook(result)}
                className="w-full flex items-center justify-between border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <FileCode2 className="w-3.5 h-3.5 text-blue-600" />
                  Jupyter Notebook (.ipynb)
                </span>
                <Download className="w-3 h-3 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => downloadHtmlReport(result)}
                className="w-full flex items-center justify-between border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  Analytical Report (.html)
                </span>
                <Download className="w-3 h-3 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => downloadCleanedQuarterlyCsv(result)}
                className="w-full flex items-center justify-between border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                  Cleaned Quarterly (.csv)
                </span>
                <Download className="w-3 h-3 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => downloadProjectionsCsv(result, focus)}
                className="w-full flex items-center justify-between border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                  2060 Projections (.csv)
                </span>
                <Download className="w-3 h-3 text-slate-400" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Computational Notebook Stream */}
        <main className="flex-1 min-w-0 space-y-6">
          {/* Masthead & Executive Telemetry */}
          <div className="border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  Nairobi Meteorological Analysis &amp; 2060 Climate Projections
                </h1>
                <p className="text-xs font-mono text-slate-500 mt-1">
                  {result.dateRange[0]} to {result.dateRange[1]} · {result.cleanedDailyCount.toLocaleString()} daily records ·{' '}
                  {result.quarterlyRows.length} calendar quarters ({result.completeQuarterCount} complete) · Active variable:{' '}
                  {focusMeta.label} ({focusMeta.unit})
                </p>
              </div>
              <div className="no-print flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDissertationOpen(true)}
                  className="inline-flex items-center gap-1.5 border border-blue-600 bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  MSc Dissertation (UoN)
                </button>
                <button
                  type="button"
                  onClick={() => setExportOpen(true)}
                  className="border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
                >
                  Export .ipynb &amp; Reports
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 pt-4">
              <div className="border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                  Secular Rate ({focusMeta.shortLabel})
                </div>
                <div className="mt-1 flex items-baseline">
                  <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                    {activeTrend.slopePerDecade >= 0 ? '+' : ''}
                    {activeTrend.slopePerDecade.toFixed(3)}
                  </span>
                  <span className="text-xs font-mono text-slate-500 ml-1.5">
                    {focusMeta.unit}/dec
                  </span>
                </div>
                <div className="text-xs font-mono text-slate-500 mt-1">
                  MK p = {activeTrend.mannKendallP < 0.0001 ? '<0.0001' : activeTrend.mannKendallP.toFixed(4)} ·{' '}
                  {activeTrend.direction}
                </div>
              </div>

              <div className="border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                  Quarterly ANOVA (Q1–Q4)
                </div>
                <div className="mt-1 flex items-baseline">
                  <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                    F = {result.anovaByQuarter[focus].fStatistic.toFixed(2)}
                  </span>
                  <span className="text-xs font-mono text-slate-500 ml-1.5">
                    η² = {(result.anovaByQuarter[focus].etaSquared * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="text-xs font-mono text-slate-500 mt-1">
                  p ={' '}
                  {result.anovaByQuarter[focus].pValue < 0.0001
                    ? '<0.0001'
                    : result.anovaByQuarter[focus].pValue.toFixed(4)}{' '}
                  · {result.anovaByQuarter[focus].significant ? 'Significant Seasonality' : 'Non-Significant'}
                </div>
              </div>

              <div className="border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                  Lowest RMSE Model
                </div>
                <div className="mt-1 flex items-baseline">
                  <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                    {bestModelMetric.rmse.toFixed(3)}
                  </span>
                  <span className="text-xs font-mono text-slate-500 ml-1.5">{focusMeta.unit}</span>
                </div>
                <div className="text-xs font-mono text-slate-500 mt-1 truncate">
                  {bestModelMetric.modelName} · R² = {bestModelMetric.rSquared.toFixed(3)}
                </div>
              </div>

              <div className="border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                  2060 Projection ({focusMeta.shortLabel})
                </div>
                <div className="mt-1 flex items-baseline">
                  <span className="text-2xl font-semibold font-mono tabular-nums text-blue-700">
                    {activeProj.summary2060.toFixed(2)}
                  </span>
                  <span className="text-xs font-mono text-slate-500 ml-1.5">{focusMeta.unit}</span>
                </div>
                <div className="text-xs font-mono text-slate-500 mt-1">
                  2030: {activeProj.summary2030.toFixed(2)} · Δ2060:{' '}
                  {activeProj.deltaTo2060 >= 0 ? '+' : ''}
                  {activeProj.deltaTo2060.toFixed(2)} {focusMeta.unit}
                </div>
              </div>
            </div>
          </div>

          {/* STEP 01: Data Ingestion, Formatting & Cleaning */}
          <NotebookCell
            id="step-1"
            cellNumber={1}
            title="Data Ingestion, Formatting & Cleaning"
            subtitle="Parse raw daily CSV (2009–2026), audit column completeness, remove 100%-empty visibility column, and format calendar quarters."
            pythonCode={pyById['step-1']}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono">
                  Column Completeness Profile ({result.rawRowCount.toLocaleString()} rows)
                </h3>
                <MissingnessBarChart audit={result.columnAudit} />
              </div>

              <div className="lg:col-span-6 overflow-x-auto">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono mb-2">
                  Cleaning Actions Summary
                </h3>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 font-mono">
                      <th className="py-2 px-2.5 text-left">Column</th>
                      <th className="py-2 px-2.5 text-right">Nulls</th>
                      <th className="py-2 px-2.5 text-left">Action</th>
                      <th className="py-2 px-2.5 text-left">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {result.columnAudit.map((c) => (
                      <tr key={c.column}>
                        <td className="py-1.5 px-2.5 font-mono text-slate-800">{c.column}</td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-right">
                          {c.nullCount.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono uppercase text-[11px]">
                          <span
                            className={
                              c.action === 'dropped'
                                ? 'text-rose-700 font-semibold'
                                : 'text-emerald-700'
                            }
                          >
                            {c.action}
                          </span>
                        </td>
                        <td className="py-1.5 px-2.5 text-slate-500">{c.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </NotebookCell>

          {/* STEP 02: Quality Controls & Quarterly Formatting */}
          <NotebookCell
            id="step-2"
            cellNumber={2}
            title="Meteorological Quality Controls & Quarterly Formatting"
            subtitle="Verify continuity, physical bounds, thermal/wind invariants, and aggregate daily measurements into 72 calendar quarters."
            pythonCode={pyById['step-2']}
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 font-mono">
                    <th className="py-2 px-3 text-left">QC Check</th>
                    <th className="py-2 px-3 text-left">Scope</th>
                    <th className="py-2 px-3 text-right">Passed</th>
                    <th className="py-2 px-3 text-right">Flagged</th>
                    <th className="py-2 px-3 text-left">Status</th>
                    <th className="py-2 px-3 text-left">Diagnostic Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {result.qcChecks.map((qc) => (
                    <tr key={qc.id}>
                      <td className="py-2 px-3 font-medium text-slate-900">{qc.checkName}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">{qc.scope}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right">
                        {qc.passedCount.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right">
                        {qc.flaggedCount.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] font-semibold">
                        {qc.status === 'PASS' && <span className="text-emerald-700">● PASS</span>}
                        {qc.status === 'FIXED' && <span className="text-blue-700">● FIXED</span>}
                        {qc.status === 'WARN' && <span className="text-amber-700">▲ PARTIAL</span>}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{qc.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono mb-2">
                Formatted Quarterly Series Sample (First 4 &amp; Last 4 Quarters)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                      <th className="py-1.5 px-2.5 text-left">Quarter</th>
                      <th className="py-1.5 px-2.5 text-right">Days</th>
                      <th className="py-1.5 px-2.5 text-right">T Mean (°C)</th>
                      <th className="py-1.5 px-2.5 text-right">T Max (°C)</th>
                      <th className="py-1.5 px-2.5 text-right">RH (%)</th>
                      <th className="py-1.5 px-2.5 text-right">Solar (MJ/m²)</th>
                      <th className="py-1.5 px-2.5 text-right">Wind (m/s)</th>
                      <th className="py-1.5 px-2.5 text-right">Precip (mm)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {[...result.quarterlyRows.slice(0, 4), ...result.quarterlyRows.slice(-4)].map((r) => (
                      <tr key={r.quarterLabel} className={r.isPartial ? 'bg-amber-50/50' : ''}>
                        <td className="py-1.5 px-2.5 text-left font-medium text-slate-900">
                          {r.quarterLabel}
                          {r.isPartial ? ' (partial)' : ''}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-slate-600">
                          {r.dayCount}/{r.expectedDays}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">{r.temperature_mean.toFixed(2)}</td>
                        <td className="py-1.5 px-2.5 text-right">{r.temperature_max.toFixed(2)}</td>
                        <td className="py-1.5 px-2.5 text-right">{r.relative_humidity.toFixed(2)}</td>
                        <td className="py-1.5 px-2.5 text-right">{r.solar_radiation.toFixed(2)}</td>
                        <td className="py-1.5 px-2.5 text-right">{r.wind_speed_mean.toFixed(2)}</td>
                        <td className="py-1.5 px-2.5 text-right">{r.precipitation.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </NotebookCell>

          {/* STEP 03: Kurtosis-Based Outlier Removal */}
          <NotebookCell
            id="step-3"
            cellNumber={3}
            title="Kurtosis-Based Outlier Detection & Removal"
            subtitle={`Iteratively trim extreme-tail observations driving excess kurtosis beyond |γ₂| ≤ ${config.kurtosisThreshold.toFixed(1)}.`}
            pythonCode={pyById['step-3']}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex border border-slate-300 bg-slate-50 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setKurtosisView('quarterly')}
                  className={`px-3 py-1 cursor-pointer ${
                    kurtosisView === 'quarterly'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Quarterly Excess Kurtosis
                </button>
                <button
                  type="button"
                  onClick={() => setKurtosisView('daily')}
                  className={`px-3 py-1 cursor-pointer ${
                    kurtosisView === 'daily'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Daily Excess Kurtosis
                </button>
              </div>
              <span className="text-xs font-mono text-slate-500">
                Adjust threshold τ in left rail to inspect sensitivity
              </span>
            </div>

            <KurtosisComparisonChart
              reports={
                kurtosisView === 'quarterly'
                  ? result.kurtosisQuarterlyReports
                  : result.kurtosisDailyReports
              }
              threshold={config.kurtosisThreshold}
            />

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left">Variable</th>
                    <th className="py-2 px-2.5 text-right">Kurtosis Before</th>
                    <th className="py-2 px-2.5 text-right">Kurtosis After</th>
                    <th className="py-2 px-2.5 text-right">Skew Before → After</th>
                    <th className="py-2 px-2.5 text-right">Trimmed</th>
                    <th className="py-2 px-2.5 text-left">Top Flagged Observations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(kurtosisView === 'quarterly'
                    ? result.kurtosisQuarterlyReports
                    : result.kurtosisDailyReports
                  ).map((k) => (
                    <tr key={k.variable}>
                      <td className="py-1.5 px-2.5 font-sans font-medium text-slate-900">
                        {k.label}
                      </td>
                      <td
                        className={`py-1.5 px-2.5 text-right ${
                          Math.abs(k.kurtosisBefore) > config.kurtosisThreshold
                            ? 'text-rose-700 font-semibold'
                            : 'text-slate-700'
                        }`}
                      >
                        {k.kurtosisBefore.toFixed(3)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-sky-700 font-semibold">
                        {k.kurtosisAfter.toFixed(3)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-slate-600">
                        {k.skewBefore.toFixed(2)} → {k.skewAfter.toFixed(2)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right">{k.removedCount}</td>
                      <td className="py-1.5 px-2.5 text-left text-slate-500">
                        {k.removedValuesPreview.length === 0
                          ? 'None required (within |γ₂| ≤ τ)'
                          : k.removedValuesPreview
                              .slice(0, 3)
                              .map((p) => `${p.label} (${p.value.toFixed(1)}, z=${p.zScore.toFixed(1)})`)
                              .join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </NotebookCell>

          {/* STEP 04: Quarterly Descriptive Analysis */}
          <NotebookCell
            id="step-4"
            cellNumber={4}
            title="Quarterly Descriptive & Seasonal Climatology"
            subtitle="Central tendency, dispersion, interquartile range, and moment statistics across cleaned quarterly records."
            pythonCode={pyById['step-4']}
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left">Variable</th>
                    <th className="py-2 px-2.5 text-right">N</th>
                    <th className="py-2 px-2.5 text-right">Mean</th>
                    <th className="py-2 px-2.5 text-right">SD</th>
                    <th className="py-2 px-2.5 text-right">Median</th>
                    <th className="py-2 px-2.5 text-right">IQR</th>
                    <th className="py-2 px-2.5 text-right">Min – Max</th>
                    <th className="py-2 px-2.5 text-right">CV (%)</th>
                    <th className="py-2 px-2.5 text-right">Skew</th>
                    <th className="py-2 px-2.5 text-right">Ex. Kurt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {result.descriptiveStats.map((d) => (
                    <tr
                      key={d.variable}
                      className={d.variable === focus ? 'bg-blue-50/50 font-medium' : ''}
                    >
                      <td className="py-1.5 px-2.5 font-sans text-slate-900">
                        {d.label} <span className="font-mono text-slate-400">({d.unit})</span>
                      </td>
                      <td className="py-1.5 px-2.5 text-right">{d.n}</td>
                      <td className="py-1.5 px-2.5 text-right">{d.mean.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right">{d.sd.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right">{d.median.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right">{d.iqr.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right">
                        {d.min.toFixed(2)} – {d.max.toFixed(2)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right">{d.cvPct.toFixed(1)}%</td>
                      <td className="py-1.5 px-2.5 text-right">{d.skewness.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right">{d.excessKurtosis.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono mb-2">
                Seasonal Profile by Quarter (Mean ± SD)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {result.seasonalSummaries.map((s) => (
                  <div key={s.quarter} className="border border-slate-200 bg-slate-50/50 p-3 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-900">{s.quarterName}</div>
                    <div className="text-[11px] text-slate-500">{s.monthsLabel}</div>
                    <div className="pt-1 border-t border-slate-200 text-xs font-mono tabular-nums space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Temp Mean:</span>
                        <span>{s.means.temperature_mean.toFixed(2)} °C</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Humidity:</span>
                        <span>{s.means.relative_humidity.toFixed(1)} %</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Precip:</span>
                        <span>{s.means.precipitation.toFixed(1)} mm</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Solar:</span>
                        <span>{s.means.solar_radiation.toFixed(2)} MJ/m²</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </NotebookCell>

          {/* STEP 05: Correlation Analysis */}
          <NotebookCell
            id="step-5"
            cellNumber={5}
            title="Quarterly Correlation Analysis"
            subtitle="Cross-variable linear (Pearson r) and rank-order (Spearman ρ) correlation matrix across all 8 cleaned meteorological parameters."
            pythonCode={pyById['step-5']}
          >
            <div className="flex items-center justify-between">
              <div className="flex border border-slate-300 bg-slate-50 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setCorrMethod('pearson')}
                  className={`px-3 py-1 cursor-pointer ${
                    corrMethod === 'pearson' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Pearson r
                </button>
                <button
                  type="button"
                  onClick={() => setCorrMethod('spearman')}
                  className={`px-3 py-1 cursor-pointer ${
                    corrMethod === 'spearman' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Spearman ρ
                </button>
              </div>
              <span className="text-xs font-mono text-slate-500">Hover cells for exact r and p-value</span>
            </div>

            <CorrelationHeatmap corr={result.correlations} method={corrMethod} />
          </NotebookCell>

          {/* STEP 06: Analysis of Variance (ANOVA) */}
          <NotebookCell
            id="step-6"
            cellNumber={6}
            title={`Analysis of Variance (ANOVA) — ${focusMeta.label}`}
            subtitle="One-way F-test partitioning between-group and within-group variance across calendar quarters (Q1–Q4) and multi-year epochs."
            pythonCode={pyById['step-6']}
          >
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex border border-slate-300 bg-slate-50 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setAnovaFactor('quarter')}
                  className={`px-3 py-1 cursor-pointer ${
                    anovaFactor === 'quarter' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Factor: Quarter (Q1–Q4)
                </button>
                <button
                  type="button"
                  onClick={() => setAnovaFactor('epoch')}
                  className={`px-3 py-1 cursor-pointer ${
                    anovaFactor === 'epoch' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Factor: Climate Epoch
                </button>
              </div>
              <div className="font-mono text-xs text-slate-700 tabular-nums">
                F({activeAnova.dfBetween}, {activeAnova.dfWithin}) = {activeAnova.fStatistic.toFixed(3)} · p ={' '}
                {activeAnova.pValue < 0.0001 ? '<0.0001' : activeAnova.pValue.toFixed(4)} · η² ={' '}
                {(activeAnova.etaSquared * 100).toFixed(1)}%
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-6 border border-slate-200 p-3 bg-white">
                <AnovaIntervalChart anova={activeAnova} unit={focusMeta.unit} />
              </div>

              <div className="lg:col-span-6 overflow-x-auto">
                <table className="w-full border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                      <th className="py-2 px-2.5 text-left">Source of Variation</th>
                      <th className="py-2 px-2.5 text-right">SS</th>
                      <th className="py-2 px-2.5 text-right">df</th>
                      <th className="py-2 px-2.5 text-right">MS</th>
                      <th className="py-2 px-2.5 text-right">F / η²</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-2 px-2.5 font-sans font-medium">Between Groups</td>
                      <td className="py-2 px-2.5 text-right">{activeAnova.ssBetween.toFixed(2)}</td>
                      <td className="py-2 px-2.5 text-right">{activeAnova.dfBetween}</td>
                      <td className="py-2 px-2.5 text-right">{activeAnova.msBetween.toFixed(2)}</td>
                      <td className="py-2 px-2.5 text-right font-semibold text-blue-700">
                        {activeAnova.fStatistic.toFixed(3)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2.5 font-sans font-medium">Within Groups (Error)</td>
                      <td className="py-2 px-2.5 text-right">{activeAnova.ssWithin.toFixed(2)}</td>
                      <td className="py-2 px-2.5 text-right">{activeAnova.dfWithin}</td>
                      <td className="py-2 px-2.5 text-right">{activeAnova.msWithin.toFixed(2)}</td>
                      <td className="py-2 px-2.5 text-right text-slate-500">
                        η² = {activeAnova.etaSquared.toFixed(3)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </NotebookCell>

          {/* STEP 07: Scatter Plots */}
          <NotebookCell
            id="step-7"
            cellNumber={7}
            title="Quarterly Bivariate Scatter Plots & OLS Fits"
            subtitle="Joint physical couplings across quarterly observations colored by season (Q1–Q4) with linear fit lines."
            pythonCode={pyById['step-7']}
          >
            <ScatterRegressionGrid pairs={result.scatterPairs} />
          </NotebookCell>

          {/* STEP 08: Box Plots */}
          <NotebookCell
            id="step-8"
            cellNumber={8}
            title={`Quarterly Distribution Box Plots — ${focusMeta.label}`}
            subtitle="Median, interquartile box (Q1–Q3), 1.5×IQR whiskers, mean markers, and residual extreme values by season."
            pythonCode={pyById['step-8']}
          >
            <BoxPlotChart groups={activeBox} unit={focusMeta.unit} />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-1.5 px-2.5 text-left">Quarter</th>
                    <th className="py-1.5 px-2.5 text-right">N</th>
                    <th className="py-1.5 px-2.5 text-right">Min</th>
                    <th className="py-1.5 px-2.5 text-right">Q1</th>
                    <th className="py-1.5 px-2.5 text-right">Median</th>
                    <th className="py-1.5 px-2.5 text-right">Q3</th>
                    <th className="py-1.5 px-2.5 text-right">Max</th>
                    <th className="py-1.5 px-2.5 text-right">Mean</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeBox.map((b) => (
                    <tr key={b.group}>
                      <td className="py-1.5 px-2.5 font-semibold text-slate-900">{b.group}</td>
                      <td className="py-1.5 px-2.5 text-right">{b.n}</td>
                      <td className="py-1.5 px-2.5 text-right">{b.min.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right">{b.q1.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right font-semibold">{b.median.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right">{b.q3.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right">{b.max.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right">{b.mean.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </NotebookCell>

          {/* STEP 09: Trend Analysis */}
          <NotebookCell
            id="step-9"
            cellNumber={9}
            title={`Secular Trend Analysis — ${focusMeta.label}`}
            subtitle="Parametric OLS linear regression with 95% confidence band alongside nonparametric Mann-Kendall Z-test and Sen's median slope."
            pythonCode={pyById['step-9']}
          >
            <TrendAnalysisChart trend={activeTrend} />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left">Variable</th>
                    <th className="py-2 px-2.5 text-right">OLS Slope / Decade</th>
                    <th className="py-2 px-2.5 text-right">OLS p-value</th>
                    <th className="py-2 px-2.5 text-right">Sen&apos;s Slope / Decade</th>
                    <th className="py-2 px-2.5 text-right">Mann-Kendall Z</th>
                    <th className="py-2 px-2.5 text-right">MK p-value</th>
                    <th className="py-2 px-2.5 text-left">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {VARIABLES.map((v) => {
                    const tr = result.trends[v.key];
                    return (
                      <tr key={v.key} className={v.key === focus ? 'bg-blue-50/50 font-medium' : ''}>
                        <td className="py-1.5 px-2.5 font-sans text-slate-900">
                          {v.label} ({v.unit})
                        </td>
                        <td className="py-1.5 px-2.5 text-right">
                          {tr.slopePerDecade >= 0 ? '+' : ''}
                          {tr.slopePerDecade.toFixed(3)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">
                          {tr.pValue < 0.0001 ? '<0.0001' : tr.pValue.toFixed(4)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">
                          {tr.sensSlopePerDecade >= 0 ? '+' : ''}
                          {tr.sensSlopePerDecade.toFixed(3)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">{tr.mannKendallZ.toFixed(2)}</td>
                        <td className="py-1.5 px-2.5 text-right">
                          {tr.mannKendallP < 0.0001 ? '<0.0001' : tr.mannKendallP.toFixed(4)}
                        </td>
                        <td className="py-1.5 px-2.5 text-left">{tr.direction}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </NotebookCell>

          {/* STEP 10: Bayesian Analysis */}
          <NotebookCell
            id="step-10"
            cellNumber={10}
            title={`Bayesian Climate Shift Inference — ${focusMeta.label}`}
            subtitle="Conjugate Normal-Normal updating combining Prior climatology (2009–2017) with Recent observations (2018–2026) and Bayesian trend posterior."
            pythonCode={pyById['step-10']}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 border border-slate-200 p-3 bg-white">
                <BayesianDensityChart bayes={activeBayes} />
              </div>

              <div className="lg:col-span-5 space-y-2.5 text-xs font-mono tabular-nums">
                <div className="border border-slate-200 bg-slate-50 p-3 flex justify-between">
                  <span className="text-slate-600">Prior Mean (2009–2017, n={activeBayes.priorN})</span>
                  <span className="font-semibold text-slate-900">
                    {activeBayes.priorMean.toFixed(3)} ± {activeBayes.priorSd.toFixed(3)} {focusMeta.unit}
                  </span>
                </div>
                <div className="border border-slate-200 bg-slate-50 p-3 flex justify-between">
                  <span className="text-slate-600">Likelihood Mean (2018–2026, n={activeBayes.likelihoodN})</span>
                  <span className="font-semibold text-amber-700">
                    {activeBayes.likelihoodMean.toFixed(3)} ± {activeBayes.likelihoodSd.toFixed(3)} {focusMeta.unit}
                  </span>
                </div>
                <div className="border border-blue-200 bg-blue-50/50 p-3 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-700">Posterior Mean</span>
                    <span className="font-bold text-blue-800">
                      {activeBayes.posteriorMean.toFixed(3)} {focusMeta.unit}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>95% Credible Interval</span>
                    <span>
                      [{activeBayes.credibleInterval95[0].toFixed(3)}, {activeBayes.credibleInterval95[1].toFixed(3)}]
                    </span>
                  </div>
                </div>
                <div className="border border-slate-200 bg-white p-3 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Epoch Shift Δ (Recent − Prior)</span>
                    <span className="font-semibold text-slate-900">
                      {activeBayes.shiftMean >= 0 ? '+' : ''}
                      {activeBayes.shiftMean.toFixed(3)} {focusMeta.unit}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Posterior P(Δ &gt; 0 | Data)</span>
                    <span className="font-semibold text-slate-900">
                      {(activeBayes.probShiftPositive * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Bayesian Trend Slope (95% CrI)</span>
                    <span>
                      {activeBayes.trendPosteriorSlopePerDecade >= 0 ? '+' : ''}
                      {activeBayes.trendPosteriorSlopePerDecade.toFixed(3)} [{activeBayes.trendCi95PerDecade[0].toFixed(2)},{' '}
                      {activeBayes.trendCi95PerDecade[1].toFixed(2)}]
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </NotebookCell>

          {/* STEP 11: Regression Analysis using VAR Model */}
          <NotebookCell
            id="step-11"
            cellNumber={11}
            title={`Multivariate Vector Autoregression — VAR(${result.varModel.lagOrder})`}
            subtitle="Joint dynamic system across mean temperature, relative humidity, solar radiation, mean wind speed, and precipitation."
            pythonCode={pyById['step-11']}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono bg-slate-50 border border-slate-200 px-3.5 py-2">
              <span>
                Effective Quarterly Obs: N = {result.varModel.nObservations} · Lag Order: p ={' '}
                {result.varModel.lagOrder}
              </span>
              <span>
                System AIC = {result.varModel.aic.toFixed(3)} · BIC = {result.varModel.bic.toFixed(3)}
              </span>
            </div>

            <VarModelChart varModel={result.varModel} variable={focus} />

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left">VAR Equation Target</th>
                    <th className="py-2 px-2.5 text-right">R²</th>
                    <th className="py-2 px-2.5 text-right">Adj. R²</th>
                    <th className="py-2 px-2.5 text-right">RMSE</th>
                    <th className="py-2 px-2.5 text-left">Strongest Lag Predictors (|t-stat|)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {result.varModel.equations.map((eq) => {
                    const topPreds = [...eq.coefficients]
                      .sort((a, b) => Math.abs(b.tStat) - Math.abs(a.tStat))
                      .slice(0, 3);
                    return (
                      <tr key={eq.target}>
                        <td className="py-1.5 px-2.5 font-sans font-medium text-slate-900">
                          {eq.label}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-semibold text-blue-700">
                          {eq.rSquared.toFixed(3)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">{eq.adjRSquared.toFixed(3)}</td>
                        <td className="py-1.5 px-2.5 text-right">{eq.rmse.toFixed(3)}</td>
                        <td className="py-1.5 px-2.5 text-left text-slate-600">
                          {topPreds
                            .map(
                              (p) =>
                                `${VAR_META_MAP[p.predictor].shortLabel}(t-${p.lag}): β=${p.beta.toFixed(2)} (t=${p.tStat.toFixed(1)})`,
                            )
                            .join(' · ')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </NotebookCell>

          {/* STEP 12: Time Series Decomposition using Fourier */}
          <NotebookCell
            id="step-12"
            cellNumber={12}
            title={`Fourier Time Series Decomposition — ${focusMeta.label}`}
            subtitle="Discrete Fourier Transform spectral harmonics isolating Nairobi's annual (4Q) and bimodal semi-annual (2Q) cycles from secular trend and noise."
            pythonCode={pyById['step-12']}
          >
            <FourierDecompositionChart fourier={activeFourier} />

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-1.5 px-2.5 text-left">Harmonic k</th>
                    <th className="py-1.5 px-2.5 text-right">Period (Quarters)</th>
                    <th className="py-1.5 px-2.5 text-right">Period (Years)</th>
                    <th className="py-1.5 px-2.5 text-right">Amplitude ({focusMeta.unit})</th>
                    <th className="py-1.5 px-2.5 text-right">Variance Share (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {[...activeFourier.harmonics]
                    .sort((a, b) => b.power - a.power)
                    .slice(0, 6)
                    .map((h) => (
                      <tr key={h.k}>
                        <td className="py-1.5 px-2.5 font-medium text-slate-900">k = {h.k}</td>
                        <td className="py-1.5 px-2.5 text-right">{h.periodQuarters.toFixed(2)} Q</td>
                        <td className="py-1.5 px-2.5 text-right">{h.periodYears.toFixed(2)} yr</td>
                        <td className="py-1.5 px-2.5 text-right">{h.amplitude.toFixed(3)}</td>
                        <td className="py-1.5 px-2.5 text-right font-semibold text-blue-700">
                          {h.varianceSharePct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </NotebookCell>

          {/* STEP 13: Taylor Series Expansion & Error Metrics (MAE, RMSE, PBIAS) */}
          <NotebookCell
            id="step-13"
            cellNumber={13}
            title={`Taylor Series Approximations & Error Metrics (MAE, RMSE, PBIAS) — ${focusMeta.label}`}
            subtitle="Compare 1st/2nd/3rd-order local Taylor expansions and multivariable Hessian Taylor fit against Fourier and VAR models."
            pythonCode={pyById['step-13']}
          >
            <TaylorComparisonChart taylor={activeTaylor} activeOrder={config.taylorOrder} />

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left">Model</th>
                    <th className="py-2 px-2.5 text-right">MAE ({focusMeta.unit})</th>
                    <th className="py-2 px-2.5 text-right">RMSE ({focusMeta.unit})</th>
                    <th className="py-2 px-2.5 text-right">PBIAS (%)</th>
                    <th className="py-2 px-2.5 text-right">R²</th>
                    <th className="py-2 px-2.5 text-left">Formulation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeTaylor.metricsComparison.map((m) => (
                    <tr
                      key={m.modelName}
                      className={m.modelName === bestModelMetric.modelName ? 'bg-blue-50/50 font-semibold' : ''}
                    >
                      <td className="py-2 px-2.5 font-sans text-slate-900">{m.modelName}</td>
                      <td className="py-2 px-2.5 text-right">{m.mae.toFixed(4)}</td>
                      <td className="py-2 px-2.5 text-right">{m.rmse.toFixed(4)}</td>
                      <td className="py-2 px-2.5 text-right">
                        {m.pbias >= 0 ? '+' : ''}
                        {m.pbias.toFixed(3)}%
                      </td>
                      <td className="py-2 px-2.5 text-right">{m.rSquared.toFixed(4)}</td>
                      <td className="py-2 px-2.5 font-sans text-slate-500 font-normal">
                        {m.description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </NotebookCell>

          {/* STEP 14: Multi-Horizon Projections (Days, Weeks, Months, and Years through 2060) */}
          <NotebookCell
            id="step-14"
            cellNumber={14}
            title={`Multi-Horizon Projections (Days, Weeks, Months & 2060) — ${focusMeta.label}`}
            subtitle={`Anchored to final observed day ${activeProj.anchorDate}; combining daily harmonic AR(1) persistence with Bayesian secular trend + Fourier seasonality through 2060.`}
            pythonCode={pyById['step-14']}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap border border-slate-300 bg-slate-50 text-xs font-mono">
                {[
                  { id: 'days', label: 'Next 14 Days' },
                  { id: 'weeks', label: 'Next 12 Weeks' },
                  { id: 'months', label: 'Next 12 Months' },
                  { id: 'quarters2060', label: 'Quarterly (2027–2060)' },
                  { id: 'annual2060', label: 'Annual (2027–2060)' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setProjHorizon(tab.id as typeof projHorizon)}
                    className={`px-3 py-1.5 cursor-pointer ${
                      projHorizon === tab.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => downloadProjectionsCsv(result, focus)}
                className="no-print border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-mono text-slate-700 cursor-pointer"
              >
                Download All Horizons CSV
              </button>
            </div>

            <ProjectionFanChart
              points={projPoints}
              historicalTail={projHistoryBridge}
              unit={focusMeta.unit}
              title={`Projected ${focusMeta.label} — ${
                projHorizon === 'days'
                  ? 'Next 14 Days (Daily Harmonic + AR Persistence)'
                  : projHorizon === 'weeks'
                    ? 'Next 12 Weeks'
                    : projHorizon === 'months'
                      ? 'Next 12 Months (Dec 2026 – Nov 2027)'
                      : projHorizon === 'quarters2060'
                        ? 'Quarterly Trajectory (2027-Q1 – 2060-Q4)'
                        : 'Long-Term Annual Trajectory (2027 – 2060)'
              }`}
            />

            {/* Summary cards across all 4 temporal scales */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-1">
              <div className="border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] font-mono uppercase text-slate-500">Next 7 Days Avg</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {(activeProj.days.slice(0, 7).reduce((a, b) => a + b.value, 0) / 7).toFixed(2)}{' '}
                  <span className="text-xs text-slate-500">{focusMeta.unit}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  Day 14: {activeProj.days[13].value.toFixed(2)} {focusMeta.unit}
                </div>
              </div>

              <div className="border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] font-mono uppercase text-slate-500">Next 12 Weeks</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {activeProj.weeks[activeProj.weeks.length - 1].value.toFixed(2)}{' '}
                  <span className="text-xs text-slate-500">{focusMeta.unit}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  {activeProj.weeks[activeProj.weeks.length - 1].horizonLabel}
                </div>
              </div>

              <div className="border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] font-mono uppercase text-slate-500">Next 12 Months</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {activeProj.months[activeProj.months.length - 1].value.toFixed(2)}{' '}
                  <span className="text-xs text-slate-500">{focusMeta.unit}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  {activeProj.months[activeProj.months.length - 1].horizonLabel}
                </div>
              </div>

              <div className="border border-blue-200 bg-blue-50/60 p-3">
                <div className="text-[11px] font-mono uppercase text-blue-700">Year 2060 Target</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-blue-900 mt-0.5">
                  {activeProj.summary2060.toFixed(2)}{' '}
                  <span className="text-xs text-blue-600">{focusMeta.unit}</span>
                </div>
                <div className="text-[11px] font-mono text-blue-700 mt-0.5">
                  2045: {activeProj.summary2045.toFixed(2)} {focusMeta.unit}
                </div>
              </div>
            </div>

            {/* Active Horizon Data Table */}
            <div className="overflow-x-auto max-h-72 border border-slate-200">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 text-left">Horizon</th>
                    <th className="py-2 px-3 text-right">Projected ({focusMeta.unit})</th>
                    <th className="py-2 px-3 text-right">80% Credible Band</th>
                    <th className="py-2 px-3 text-right">95% Credible Band</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {projPoints.map((pt) => (
                    <tr key={pt.horizonLabel}>
                      <td className="py-1.5 px-3 font-medium text-slate-900">{pt.horizonLabel}</td>
                      <td className="py-1.5 px-3 text-right font-semibold text-blue-700">
                        {pt.value.toFixed(3)}
                      </td>
                      <td className="py-1.5 px-3 text-right text-slate-600">
                        [{pt.lower80.toFixed(2)}, {pt.upper80.toFixed(2)}]
                      </td>
                      <td className="py-1.5 px-3 text-right text-slate-500">
                        [{pt.lower95.toFixed(2)}, {pt.upper95.toFixed(2)}]
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </NotebookCell>

          {/* STEP 15: Machine Learning (Scikit-Learn GradientBoosting & PyTorch ResMLP) */}
          <NotebookCell
            id="step-15"
            cellNumber={15}
            title={`Machine Learning Ensemble (scikit-learn & PyTorch) — ${focusMeta.label}`}
            subtitle="Out-of-sample chronological validation comparing Gradient Boosted Decision Trees, a Residual Neural Network MLP, and Ridge regression."
            pythonCode={pyById['step-15']}
          >
            <MachineLearningChart ml={activeMl} />

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left">Framework</th>
                    <th className="py-2 px-2.5 text-left">Architecture</th>
                    <th className="py-2 px-2.5 text-right">Train RMSE</th>
                    <th className="py-2 px-2.5 text-right">Test MAE</th>
                    <th className="py-2 px-2.5 text-right">Test RMSE</th>
                    <th className="py-2 px-2.5 text-right">Test PBIAS</th>
                    <th className="py-2 px-2.5 text-right">Test R²</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeMl.models.map((m) => (
                    <tr key={m.modelKey}>
                      <td className="py-2 px-2.5 font-semibold text-slate-800">{m.framework}</td>
                      <td className="py-2 px-2.5 font-sans text-slate-900">{m.modelName}</td>
                      <td className="py-2 px-2.5 text-right text-slate-600">{m.trainRmse.toFixed(4)}</td>
                      <td className="py-2 px-2.5 text-right">{m.testMae.toFixed(4)}</td>
                      <td className="py-2 px-2.5 text-right font-semibold text-blue-700">
                        {m.testRmse.toFixed(4)}
                      </td>
                      <td className="py-2 px-2.5 text-right">
                        {m.testPbias >= 0 ? '+' : ''}
                        {m.testPbias.toFixed(2)}%
                      </td>
                      <td className="py-2 px-2.5 text-right font-semibold text-emerald-700">
                        {m.testR2.toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </NotebookCell>

          {/* STEP 16: Greater Nairobi Basin Spatial Analysis */}
          <NotebookCell
            id="step-16"
            cellNumber={16}
            title={`Nairobi Basin Spatial Microclimate & IDW Surface — ${focusMeta.label}`}
            subtitle="Inverse Distance Weighting interpolation across 10 topographic and Urban Heat Island zones spanning Ngong Ridge (1,995 m) to Ruai Plain (1,510 m)."
            pythonCode={pyById['step-16']}
          >
            <SpatialNairobiMapChart spatial={activeSpatial} />

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left">Monitoring Zone</th>
                    <th className="py-2 px-2.5 text-left">Land Regime</th>
                    <th className="py-2 px-2.5 text-right">Elevation</th>
                    <th className="py-2 px-2.5 text-right">Urban Index</th>
                    <th className="py-2 px-2.5 text-right">Baseline ({focusMeta.unit})</th>
                    <th className="py-2 px-2.5 text-right">2060 ({focusMeta.unit})</th>
                    <th className="py-2 px-2.5 text-right">Anomaly</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeSpatial.stations.map((s) => (
                    <tr key={s.id}>
                      <td className="py-1.5 px-2.5 font-sans font-medium text-slate-900">{s.name}</td>
                      <td className="py-1.5 px-2.5 font-sans text-slate-500">{s.zoneType}</td>
                      <td className="py-1.5 px-2.5 text-right">{s.elevationM} m</td>
                      <td className="py-1.5 px-2.5 text-right">{(s.urbanIndex * 100).toFixed(0)}%</td>
                      <td className="py-1.5 px-2.5 text-right">{s.baselineValue.toFixed(2)}</td>
                      <td className="py-1.5 px-2.5 text-right font-semibold text-blue-700">
                        {s.projected2060Value.toFixed(2)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right">
                        {s.anomalyVsRef >= 0 ? '+' : ''}
                        {s.anomalyVsRef.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </NotebookCell>

          {/* STEP 17: Inline University of Nairobi MSc Dissertation Manuscript */}
          {activeInlineDissSection && (
            <section
              id="step-17"
              className="scroll-mt-20 border border-slate-200 bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/80 px-5 py-4">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-xs font-semibold text-blue-700 shrink-0">
                    MSc [17]
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 tracking-tight">
                      17. University of Nairobi MSc Dissertation (Complete Manuscript)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Formatted per UoN Board of Postgraduate Studies guidelines (Title Page, Declaration, Abstract, Chapters 1–5 &amp; References).
                    </p>
                  </div>
                </div>

                <div className="no-print flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadDissertationDoc(result, DEFAULT_UON_METADATA)}
                    className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Word (.doc)
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadDissertationHtml(result, DEFAULT_UON_METADATA)}
                    className="border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    HTML
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadDissertationMarkdown(result, DEFAULT_UON_METADATA)}
                    className="border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => setDissertationOpen(true)}
                    className="border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    Customize &amp; Fullscreen View
                  </button>
                </div>
              </div>

              <div className="no-print flex flex-wrap border-b border-slate-200 bg-slate-50 px-5 pt-2 gap-1">
                {inlineDissertationSections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setInlineDissTab(sec.id)}
                    className={`px-3 py-2 text-xs font-medium border-b-2 cursor-pointer transition-colors ${
                      activeInlineDissSection.id === sec.id
                        ? 'border-blue-600 text-blue-700 bg-white'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>

              <div className="p-5 sm:p-8 bg-slate-100/50">
                <article
                  className="mx-auto max-w-3xl bg-white border border-slate-200 p-6 sm:p-10 text-slate-900 leading-relaxed [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-center [&_h1]:my-6 [&_h2]:text-base [&_h2]:font-bold [&_h2]:uppercase [&_h2]:border-b [&_h2]:border-slate-300 [&_h2]:pb-1.5 [&_h2]:mt-7 [&_h2]:mb-3 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_h4]:text-xs [&_h4]:font-bold [&_h4]:mt-4 [&_h4]:mb-1.5 [&_p]:text-sm [&_p]:my-2.5 [&_p]:text-justify [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:text-sm [&_ol]:space-y-1.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-sm [&_ul]:space-y-1 [&_.uon-title-page]:text-center [&_.uon-title-page]:py-8 [&_.uon-title-page_p]:text-center [&_.uon-upper]:font-semibold [&_.uon-upper]:tracking-wide [&_.uon-bold]:text-base [&_.uon-candidate]:text-base [&_.uon-candidate]:font-bold [&_.uon-eq]:font-mono [&_.uon-eq]:text-xs [&_.uon-eq]:bg-slate-50 [&_.uon-eq]:border [&_.uon-eq]:border-slate-200 [&_.uon-eq]:p-2.5 [&_.uon-eq]:text-center [&_.uon-table-cap]:text-xs [&_.uon-table-cap]:font-bold [&_.uon-table-cap]:mt-5 [&_.uon-table-cap]:mb-1.5 [&_table]:w-full [&_table]:border-collapse [&_table]:text-xs [&_table]:font-mono [&_table]:tabular-nums [&_table]:mb-5 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1 [&_.uon-refs_p]:pl-6 [&_.uon-refs_p]:-indent-6 [&_.uon-refs_p]:text-xs"
                  dangerouslySetInnerHTML={{ __html: activeInlineDissSection.html }}
                />
              </div>
            </section>
          )}
        </main>
      </div>

      <footer className="border-t border-slate-200 bg-white mt-8">
        <div className="max-w-[1440px] mx-auto px-5 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
          <div className="font-mono">
            Nairobi Climate Notebook · 2009–2026 Observed Climatology · ML &amp; Spatial Projections to 2060
          </div>
          <div className="font-semibold text-slate-900 tracking-tight">
            Produced by Duncan Kyalo
          </div>
        </div>
      </footer>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        onOpenDissertation={() => setDissertationOpen(true)}
        result={result}
      />
      <DissertationModal
        open={dissertationOpen}
        onClose={() => setDissertationOpen(false)}
        result={result}
      />
    </div>
  );
}
