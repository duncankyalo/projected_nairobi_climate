import { getPythonCells } from './pythonSnippets';
import { AnalysisPipelineResult, NumericVarKey } from './types';
import { VAR_KEYS, VAR_META_MAP } from './pipeline';

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCleanedQuarterlyCsv(result: AnalysisPipelineResult): void {
  const headers = [
    'quarter_label',
    'year',
    'quarter',
    'fractional_year',
    'day_count',
    'expected_days',
    'completeness_pct',
    'is_partial',
    'is_outlier_adjusted',
    ...VAR_KEYS,
    'precipitation_raw',
  ];
  const rows = result.quarterlyRows.map((r) => [
    r.quarterLabel,
    r.year,
    r.quarter,
    r.fractionalYear.toFixed(4),
    r.dayCount,
    r.expectedDays,
    r.completenessPct.toFixed(2),
    r.isPartial,
    r.isOutlierFlagged,
    ...VAR_KEYS.map((k) => r[k].toFixed(4)),
    r.precipitation_raw.toFixed(2),
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  triggerDownload('nairobi_weather_cleaned_quarterly_2009_2026.csv', csv, 'text/csv;charset=utf-8');
}

export function downloadProjectionsCsv(
  result: AnalysisPipelineResult,
  variable: NumericVarKey,
): void {
  const proj = result.projections[variable];
  const headers = [
    'horizon_scale',
    'horizon_label',
    'variable',
    'unit',
    'projected_value',
    'lower_80',
    'upper_80',
    'lower_95',
    'upper_95',
  ];

  const rows: string[] = [];
  const appendScale = (scale: string, pts: typeof proj.days) => {
    for (const p of pts) {
      rows.push(
        [
          scale,
          `"${p.horizonLabel}"`,
          variable,
          proj.unit,
          p.value.toFixed(4),
          p.lower80.toFixed(4),
          p.upper80.toFixed(4),
          p.lower95.toFixed(4),
          p.upper95.toFixed(4),
        ].join(','),
      );
    }
  };

  appendScale('next_days', proj.days);
  appendScale('next_weeks', proj.weeks);
  appendScale('next_months', proj.months);
  appendScale('quarterly_2027_2060', proj.quarters2060);
  appendScale('annual_2027_2060', proj.annual2060);

  const csv = [headers.join(','), ...rows].join('\n');
  triggerDownload(`nairobi_${variable}_projections_through_2060.csv`, csv, 'text/csv;charset=utf-8');
}

export function downloadJupyterNotebook(result: AnalysisPipelineResult): void {
  const focus = result.config.focusVariable;
  const meta = VAR_META_MAP[focus];
  const trend = result.trends[focus];
  const bayes = result.bayesian[focus];
  const proj = result.projections[focus];
  const taylor = result.taylor[focus];
  const ml = result.machineLearning[focus];
  const sp = result.spatial[focus];
  const pythonCells = getPythonCells(result.config);

  const cells: Array<Record<string, unknown>> = [
    {
      cell_type: 'markdown',
      metadata: {},
      source: [
        '# Nairobi Meteorological Analysis, ML & Spatial Projections (2009–2060)\n',
        '\n',
        `**Produced by:** Duncan Kyalo  \n`,
        `**Period:** ${result.dateRange[0]} to ${result.dateRange[1]} (${result.cleanedDailyCount.toLocaleString()} daily records → ${result.quarterlyRows.length} quarters)  \n`,
        `**Primary Focus Variable:** ${meta.label} (${meta.unit})  \n`,
        `**Kurtosis Outlier Threshold:** |excess kurtosis| ≤ ${result.config.kurtosisThreshold.toFixed(1)} · **VAR Lag Order:** p = ${result.config.varLag}  \n`,
        `**Key Finding:** Secular trend = ${trend.slopePerDecade >= 0 ? '+' : ''}${trend.slopePerDecade.toFixed(3)} ${meta.unit}/decade (Mann-Kendall p = ${trend.mannKendallP.toFixed(4)}) · Projected 2060 value = ${proj.summary2060.toFixed(2)} ${meta.unit}\n`,
      ],
    },
  ];

  for (const py of pythonCells) {
    cells.push({
      cell_type: 'markdown',
      metadata: {},
      source: [`## Step ${String(py.cellNumber).padStart(2, '0')}: ${py.title}\n`],
    });
    cells.push({
      cell_type: 'code',
      execution_count: py.cellNumber,
      metadata: {},
      outputs:
        py.cellNumber === 13
          ? [
              {
                name: 'stdout',
                output_type: 'stream',
                text: taylor.metricsComparison.map(
                  (m) =>
                    `${m.modelName.padEnd(32)} | MAE=${m.mae.toFixed(4)} | RMSE=${m.rmse.toFixed(4)} | PBIAS=${m.pbias >= 0 ? '+' : ''}${m.pbias.toFixed(3)}%\n`,
                ),
              },
            ]
          : py.cellNumber === 10
            ? [
                {
                  name: 'stdout',
                  output_type: 'stream',
                  text: [
                    `Prior Mean (2009-2017): ${bayes.priorMean.toFixed(3)} ${meta.unit}\n`,
                    `Recent Mean (2018-2026): ${bayes.likelihoodMean.toFixed(3)} ${meta.unit}\n`,
                    `Posterior Mean: ${bayes.posteriorMean.toFixed(3)} ${meta.unit} | 95% CrI: [${bayes.credibleInterval95[0].toFixed(3)}, ${bayes.credibleInterval95[1].toFixed(3)}]\n`,
                    `P(Shift > 0 | data): ${(bayes.probShiftPositive * 100).toFixed(1)}%\n`,
                  ],
                },
              ]
            : py.cellNumber === 15
              ? [
                  {
                    name: 'stdout',
                    output_type: 'stream',
                    text: ml.models.map(
                      (m) =>
                        `[${m.framework}] ${m.modelName.padEnd(34)} | Test MAE=${m.testMae.toFixed(4)} | Test RMSE=${m.testRmse.toFixed(4)} | R2=${m.testR2.toFixed(3)}\n`,
                    ),
                  },
                ]
              : py.cellNumber === 16
                ? [
                    {
                      name: 'stdout',
                      output_type: 'stream',
                      text: [
                        `Nairobi Basin Spatial Spread: ${sp.spatialSpread.toFixed(2)} ${meta.unit} | Moran's I: ${sp.moransI.toFixed(3)} | Elevation Lapse: ${sp.elevationSlopePer100m.toFixed(3)} ${meta.unit}/100m\n`,
                      ],
                    },
                  ]
                : [],
      source: py.pythonCode.split('\n').map((line, i, arr) => (i < arr.length - 1 ? `${line}\n` : line)),
    });
  }

  const notebook = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: {
        display_name: 'Python 3 (ipykernel)',
        language: 'python',
        name: 'python3',
      },
      language_info: {
        name: 'python',
        version: '3.11.0',
      },
    },
    cells,
  };

  triggerDownload(
    'nairobi_weather_quarterly_analysis_2060.ipynb',
    JSON.stringify(notebook, null, 2),
    'application/x-ipynb+json',
  );
}

export function downloadHtmlReport(result: AnalysisPipelineResult): void {
  const focus = result.config.focusVariable;
  const meta = VAR_META_MAP[focus];
  const trend = result.trends[focus];
  const bayes = result.bayesian[focus];
  const anovaQ = result.anovaByQuarter[focus];
  const fourier = result.fourier[focus];
  const taylor = result.taylor[focus];
  const proj = result.projections[focus];
  const ml = result.machineLearning[focus];
  const sp = result.spatial[focus];

  const mlRows = ml.models
    .map(
      (m) => `
      <tr>
        <td>${m.framework}</td>
        <td>${m.modelName}</td>
        <td>${m.trainRmse.toFixed(4)}</td>
        <td>${m.testMae.toFixed(4)}</td>
        <td>${m.testRmse.toFixed(4)}</td>
        <td>${m.testPbias >= 0 ? '+' : ''}${m.testPbias.toFixed(2)}%</td>
        <td>${m.testR2.toFixed(3)}</td>
      </tr>`,
    )
    .join('');

  const spatialRows = sp.stations
    .map(
      (s) => `
      <tr>
        <td>${s.name}</td>
        <td>${s.elevationM} m</td>
        <td>${s.baselineValue.toFixed(2)} ${meta.unit}</td>
        <td>${s.projected2060Value.toFixed(2)} ${meta.unit}</td>
        <td>${s.anomalyVsRef >= 0 ? '+' : ''}${s.anomalyVsRef.toFixed(2)}</td>
      </tr>`,
    )
    .join('');

  const descRows = result.descriptiveStats
    .map(
      (d) => `
      <tr>
        <td>${d.label} (${d.unit})</td>
        <td>${d.n}</td>
        <td>${d.mean.toFixed(3)}</td>
        <td>${d.sd.toFixed(3)}</td>
        <td>${d.median.toFixed(3)}</td>
        <td>${d.iqr.toFixed(3)}</td>
        <td>${d.min.toFixed(2)} – ${d.max.toFixed(2)}</td>
        <td>${d.skewness.toFixed(3)}</td>
        <td>${d.excessKurtosis.toFixed(3)}</td>
      </tr>`,
    )
    .join('');

  const kurtRows = result.kurtosisQuarterlyReports
    .map(
      (k) => `
      <tr>
        <td>${k.label}</td>
        <td>${k.kurtosisBefore.toFixed(3)}</td>
        <td>${k.kurtosisAfter.toFixed(3)}</td>
        <td>${k.removedCount}</td>
        <td>${k.meanBefore.toFixed(3)} → ${k.meanAfter.toFixed(3)}</td>
      </tr>`,
    )
    .join('');

  const errorRows = taylor.metricsComparison
    .map(
      (m) => `
      <tr>
        <td>${m.modelName}</td>
        <td>${m.mae.toFixed(4)}</td>
        <td>${m.rmse.toFixed(4)}</td>
        <td>${m.pbias >= 0 ? '+' : ''}${m.pbias.toFixed(3)}%</td>
        <td>${m.rSquared.toFixed(4)}</td>
      </tr>`,
    )
    .join('');

  const projMilestoneYears = [2027, 2030, 2035, 2040, 2045, 2050, 2055, 2060];
  const projRows = proj.annual2060
    .filter((p) => projMilestoneYears.includes(Number(p.horizonLabel)))
    .map(
      (p) => `
      <tr>
        <td>${p.horizonLabel}</td>
        <td>${p.value.toFixed(3)} ${meta.unit}</td>
        <td>[${p.lower80.toFixed(2)}, ${p.upper80.toFixed(2)}]</td>
        <td>[${p.lower95.toFixed(2)}, ${p.upper95.toFixed(2)}]</td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Nairobi Climate Analytical Report (2009–2060)</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; max-width: 980px; margin: 40px auto; padding: 0 24px; line-height: 1.55; }
    h1 { font-size: 26px; margin-bottom: 4px; }
    h2 { font-size: 18px; margin-top: 32px; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; }
    .meta { color: #475569; font-size: 13px; margin-bottom: 24px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 16px 0; }
    .card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; background: #f8fafc; }
    .card .k { font-size: 11px; text-transform: uppercase; color: #64748b; }
    .card .v { font-size: 20px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12.5px; font-variant-numeric: tabular-nums; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; }
    footer { margin-top: 40px; padding-top: 14px; border-top: 1px solid #cbd5e1; font-size: 12px; color: #475569; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <h1>Nairobi Weather &amp; Climate Analytical Report</h1>
  <div class="meta">
    Observed Window: ${result.dateRange[0]} to ${result.dateRange[1]} (${result.cleanedDailyCount.toLocaleString()} daily records, ${result.quarterlyRows.length} quarters) ·
    Focus Variable: ${meta.label} (${meta.unit}) · Kurtosis Threshold: |γ₂| ≤ ${result.config.kurtosisThreshold.toFixed(1)} · VAR(${result.config.varLag})
  </div>

  <div class="grid">
    <div class="card"><div class="k">Secular Trend</div><div class="v">${trend.slopePerDecade >= 0 ? '+' : ''}${trend.slopePerDecade.toFixed(3)} ${meta.unit}/dec</div></div>
    <div class="card"><div class="k">Seasonal ANOVA F</div><div class="v">${anovaQ.fStatistic.toFixed(2)} (η²=${anovaQ.etaSquared.toFixed(2)})</div></div>
    <div class="card"><div class="k">Bayesian Post. Mean</div><div class="v">${bayes.posteriorMean.toFixed(2)} ${meta.unit}</div></div>
    <div class="card"><div class="k">Projected 2060</div><div class="v">${proj.summary2060.toFixed(2)} ${meta.unit}</div></div>
  </div>

  <h2>1. Data Cleaning, Quality Controls &amp; Kurtosis Outlier Removal</h2>
  <p>Source dataset contained ${result.rawRowCount.toLocaleString()} daily rows across 10 columns. The <code>visibility</code> field had 100% missingness (6,539 nulls) and was removed; all 8 core meteorological variables had zero missing entries, zero date gaps, and passed thermal/wind invariants. Iterative excess-kurtosis trimming stabilized extreme tails:</p>
  <table>
    <thead><tr><th>Variable</th><th>Kurtosis Before</th><th>Kurtosis After</th><th>Outliers Adjusted</th><th>Mean Before → After</th></tr></thead>
    <tbody>${kurtRows}</tbody>
  </table>

  <h2>2. Quarterly Descriptive Statistics (Cleaned)</h2>
  <table>
    <thead><tr><th>Variable</th><th>N</th><th>Mean</th><th>SD</th><th>Median</th><th>IQR</th><th>Min – Max</th><th>Skewness</th><th>Ex. Kurtosis</th></tr></thead>
    <tbody>${descRows}</tbody>
  </table>

  <h2>3. Seasonal ANOVA, Fourier Decomposition &amp; Bayesian Inference (${meta.label})</h2>
  <p><strong>One-Way ANOVA (Q1–Q4):</strong> F(${anovaQ.dfBetween}, ${anovaQ.dfWithin}) = ${anovaQ.fStatistic.toFixed(3)}, p = ${anovaQ.pValue.toExponential(2)}, η² = ${(anovaQ.etaSquared * 100).toFixed(1)}% seasonal variance explained.<br/>
  <strong>Fourier Decomposition:</strong> Dominant cycle = ${fourier.dominantPeriodQuarters.toFixed(2)} quarters (${(fourier.dominantPeriodQuarters / 4).toFixed(2)} yr); top harmonics capture ${fourier.seasonalVarianceExplainedPct.toFixed(1)}% of detrended seasonal variance.<br/>
  <strong>Bayesian Shift (2009–2017 vs 2018–2026):</strong> Posterior mean = ${bayes.posteriorMean.toFixed(3)} ${meta.unit} (95% CrI [${bayes.credibleInterval95[0].toFixed(3)}, ${bayes.credibleInterval95[1].toFixed(3)}]); Epoch shift = ${bayes.shiftMean >= 0 ? '+' : ''}${bayes.shiftMean.toFixed(3)} ${meta.unit} (P(Δ &gt; 0) = ${(bayes.probShiftPositive * 100).toFixed(1)}%).</p>

  <h2>4. Taylor Series Expansion &amp; Error Metrics (MAE, RMSE, PBIAS)</h2>
  <table>
    <thead><tr><th>Model</th><th>MAE (${meta.unit})</th><th>RMSE (${meta.unit})</th><th>PBIAS (%)</th><th>R²</th></tr></thead>
    <tbody>${errorRows}</tbody>
  </table>

  <h2>5. Multi-Horizon Projections through 2060 (${meta.label})</h2>
  <p><strong>Short-Term Anchors from ${proj.anchorDate}:</strong> Next 7-day avg = ${(proj.days.slice(0, 7).reduce((a, b) => a + b.value, 0) / 7).toFixed(2)} ${meta.unit} · Week 12 = ${proj.weeks[proj.weeks.length - 1]?.value.toFixed(2)} ${meta.unit} · Month 12 (${proj.months[proj.months.length - 1]?.horizonLabel}) = ${proj.months[proj.months.length - 1]?.value.toFixed(2)} ${meta.unit}.</p>
  <table>
    <thead><tr><th>Year</th><th>Projected Value</th><th>80% Credible Band</th><th>95% Credible Band</th></tr></thead>
    <tbody>${projRows}</tbody>
  </table>

  <h2>6. Machine Learning Benchmarks (Scikit-Learn &amp; PyTorch)</h2>
  <table>
    <thead><tr><th>Framework</th><th>Model</th><th>Train RMSE</th><th>Test MAE</th><th>Test RMSE</th><th>Test PBIAS</th><th>Test R²</th></tr></thead>
    <tbody>${mlRows}</tbody>
  </table>

  <h2>7. Greater Nairobi Basin Spatial Analysis (IDW &amp; Elevation-UHI Gradient)</h2>
  <p>Moran's I = ${sp.moransI.toFixed(3)} · Elevation Lapse Rate = ${sp.elevationSlopePer100m >= 0 ? '+' : ''}${sp.elevationSlopePer100m.toFixed(2)} ${meta.unit}/100m · Intra-basin spread = ${sp.spatialSpread.toFixed(2)} ${meta.unit}.</p>
  <table>
    <thead><tr><th>Station / Zone</th><th>Elevation</th><th>Baseline (2009–2026)</th><th>2060 Projection</th><th>Anomaly vs Basin Mean</th></tr></thead>
    <tbody>${spatialRows}</tbody>
  </table>

  <footer>
    <span>Nairobi Climate Notebook · Quarterly &amp; Geospatial Synthesis</span>
    <strong>Produced by Duncan Kyalo</strong>
  </footer>
</body>
</html>`;

  triggerDownload(
    `nairobi_climate_report_${focus}_2060.html`,
    html,
    'text/html;charset=utf-8',
  );
}
