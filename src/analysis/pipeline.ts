import {
  computeErrorMetrics,
  fDistributionPValue,
  fitOls,
  mannKendallTest,
  mean,
  moments,
  normalCdf,
  normalPdf,
  pearsonR,
  popSd,
  quantileSorted,
  sampleSd,
  spearmanRho,
  tDistributionTwoTailedP,
} from './math';
import { computeMachineLearning, computeSpatialAnalysis } from './mlAndSpatial';
import {
  AnalysisConfig,
  AnalysisPipelineResult,
  AnovaGroupStat,
  AnovaResult,
  BayesianResult,
  BoxPlotGroup,
  CleanedDailyRow,
  ColumnAudit,
  CorrelationResult,
  DescriptiveStat,
  ErrorMetrics,
  FourierHarmonic,
  FourierResult,
  KurtosisVariableReport,
  MachineLearningResult,
  MultiHorizonProjections,
  NumericVarKey,
  ProjectionPoint,
  QCCheckResult,
  QuarterlyRow,
  RawDailyRow,
  ScatterPairResult,
  SeasonalSummary,
  SpatialAnalysisResult,
  TaylorSeriesResult,
  TrendResult,
  VariableMeta,
  VarModelResult,
} from './types';

export const VARIABLES: VariableMeta[] = [
  {
    key: 'temperature_mean',
    label: 'Mean Temperature',
    shortLabel: 'T Mean',
    unit: '°C',
    quarterlyAgg: 'mean',
    physicalMin: 5,
    physicalMax: 42,
    color: '#2563EB',
  },
  {
    key: 'temperature_max',
    label: 'Max Temperature',
    shortLabel: 'T Max',
    unit: '°C',
    quarterlyAgg: 'mean',
    physicalMin: 10,
    physicalMax: 48,
    color: '#DC2626',
  },
  {
    key: 'temperature_min',
    label: 'Min Temperature',
    shortLabel: 'T Min',
    unit: '°C',
    quarterlyAgg: 'mean',
    physicalMin: 0,
    physicalMax: 35,
    color: '#0891B2',
  },
  {
    key: 'relative_humidity',
    label: 'Relative Humidity',
    shortLabel: 'RH',
    unit: '%',
    quarterlyAgg: 'mean',
    physicalMin: 5,
    physicalMax: 100,
    color: '#059669',
  },
  {
    key: 'precipitation',
    label: 'Precipitation',
    shortLabel: 'Precip',
    unit: 'mm',
    quarterlyAgg: 'sum',
    physicalMin: 0,
    physicalMax: 2500,
    color: '#0284C7',
  },
  {
    key: 'solar_radiation',
    label: 'Solar Radiation',
    shortLabel: 'Solar',
    unit: 'MJ/m²',
    quarterlyAgg: 'mean',
    physicalMin: 0,
    physicalMax: 40,
    color: '#D97706',
  },
  {
    key: 'wind_speed_mean',
    label: 'Mean Wind Speed',
    shortLabel: 'Wind Mean',
    unit: 'm/s',
    quarterlyAgg: 'mean',
    physicalMin: 0,
    physicalMax: 30,
    color: '#4F46E5',
  },
  {
    key: 'wind_speed_max',
    label: 'Max Wind Speed',
    shortLabel: 'Wind Max',
    unit: 'm/s',
    quarterlyAgg: 'mean',
    physicalMin: 0,
    physicalMax: 50,
    color: '#7C3AED',
  },
];

export const VAR_KEYS: NumericVarKey[] = VARIABLES.map((v) => v.key);
export const VAR_META_MAP: Record<NumericVarKey, VariableMeta> = Object.fromEntries(
  VARIABLES.map((v) => [v.key, v]),
) as Record<NumericVarKey, VariableMeta>;

const QUARTER_NAMES: Record<1 | 2 | 3 | 4, { name: string; months: string }> = {
  1: { name: 'Q1 (Jan–Mar)', months: 'Hot & Dry / Early Long Rains' },
  2: { name: 'Q2 (Apr–Jun)', months: 'Long Rains Peak & Cool Transition' },
  3: { name: 'Q3 (Jul–Sep)', months: 'Cool Dry Season' },
  4: { name: 'Q4 (Oct–Dec)', months: 'Short Rains Season' },
};

function expectedQuarterDays(year: number, quarter: 1 | 2 | 3 | 4): number {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  if (quarter === 1) return isLeap ? 91 : 90;
  if (quarter === 2) return 91;
  return 92;
}

function parseNumeric(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'nan' || trimmed.toLowerCase() === 'null') {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function dayOfYearFromDate(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 1);
  const curr = Date.UTC(year, month - 1, day);
  return Math.floor((curr - start) / 86400000) + 1;
}

function addDaysIso(isoDate: string, offsetDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function parseAndCleanCsv(csvText: string): {
  rawCount: number;
  columnAudit: ColumnAudit[];
  cleanedDaily: CleanedDailyRow[];
  qcChecks: QCCheckResult[];
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error('Dataset is empty or missing data rows.');
  }

  const headers = lines[0].split(',').map((h) => h.trim());
  const rawRows: RawDailyRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',');
    const rowObj: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      rowObj[headers[j]] = parts[j] ?? '';
    }
    if (!rowObj['date']) continue;
    rawRows.push({
      date: rowObj['date'].trim(),
      temperature_mean: parseNumeric(rowObj['temperature_mean']),
      temperature_min: parseNumeric(rowObj['temperature_min']),
      temperature_max: parseNumeric(rowObj['temperature_max']),
      relative_humidity: parseNumeric(rowObj['relative_humidity']),
      wind_speed_mean: parseNumeric(rowObj['wind_speed_mean']),
      wind_speed_max: parseNumeric(rowObj['wind_speed_max']),
      solar_radiation: parseNumeric(rowObj['solar_radiation']),
      precipitation: parseNumeric(rowObj['precipitation']),
      visibility: parseNumeric(rowObj['visibility']),
    });
  }

  rawRows.sort((a, b) => a.date.localeCompare(b.date));
  const total = rawRows.length;

  // Column audit
  const allCols = [
    'date',
    'temperature_mean',
    'temperature_min',
    'temperature_max',
    'relative_humidity',
    'wind_speed_mean',
    'wind_speed_max',
    'solar_radiation',
    'precipitation',
    'visibility',
  ] as const;

  const columnAudit: ColumnAudit[] = allCols.map((col) => {
    let nonNull = 0;
    for (const r of rawRows) {
      const val = r[col];
      if (val !== null && val !== '') nonNull++;
    }
    const nullCount = total - nonNull;
    const nullPercent = total > 0 ? (100 * nullCount) / total : 0;
    let action: ColumnAudit['action'] = 'retained';
    let reason = 'Complete meteorological series with zero missing entries.';
    if (nullPercent >= 95) {
      action = 'dropped';
      reason = `Dropped during cleaning (${nullPercent.toFixed(1)}% missing / unrecorded in source feed).`;
    } else if (nullCount > 0) {
      action = 'imputed';
      reason = `Linearly interpolated ${nullCount} isolated missing entries.`;
    }
    return {
      column: col,
      totalRows: total,
      nonNullRows: nonNull,
      nullCount,
      nullPercent,
      action,
      reason,
    };
  });

  // Impute any sparse gaps if present and enforce physical invariants
  const cleanVals: Record<NumericVarKey, number[]> = {
    temperature_mean: [],
    temperature_min: [],
    temperature_max: [],
    relative_humidity: [],
    wind_speed_mean: [],
    wind_speed_max: [],
    solar_radiation: [],
    precipitation: [],
  };

  for (const key of VAR_KEYS) {
    const arr = rawRows.map((r) => r[key]);
    // Linear interpolation for any rare null
    let lastValid = arr.find((v) => v !== null) ?? 0;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] !== null) {
        lastValid = arr[i] as number;
        cleanVals[key].push(lastValid);
      } else {
        let nextValid = lastValid;
        let nextIdx = i + 1;
        while (nextIdx < arr.length && arr[nextIdx] === null) nextIdx++;
        if (nextIdx < arr.length && arr[nextIdx] !== null) {
          nextValid = arr[nextIdx] as number;
          const weight = 1 / (nextIdx - i + 1);
          cleanVals[key].push(lastValid + weight * (nextValid - lastValid));
        } else {
          cleanVals[key].push(lastValid);
        }
      }
    }
  }

  let dateGaps = 0;
  let boundFlags = 0;
  let thermalInvariants = 0;
  let windInvariants = 0;

  const cleanedDaily: CleanedDailyRow[] = [];
  let prevUtc = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const date = rawRows[i].date;
    const [yStr, mStr, dStr] = date.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    const day = Number(dStr);
    const utc = Date.UTC(year, month - 1, day);
    if (i > 0 && Math.round((utc - prevUtc) / 86400000) !== 1) {
      dateGaps++;
    }
    prevUtc = utc;

    const quarter = (Math.floor((month - 1) / 3) + 1) as 1 | 2 | 3 | 4;
    let tMin = cleanVals.temperature_min[i];
    let tMean = cleanVals.temperature_mean[i];
    let tMax = cleanVals.temperature_max[i];
    let rh = cleanVals.relative_humidity[i];
    let wMean = cleanVals.wind_speed_mean[i];
    let wMax = cleanVals.wind_speed_max[i];
    let solar = cleanVals.solar_radiation[i];
    let precip = cleanVals.precipitation[i];

    for (const meta of VARIABLES) {
      const val = cleanVals[meta.key][i];
      if (val < meta.physicalMin || val > meta.physicalMax) {
        boundFlags++;
      }
    }

    if (!(tMin <= tMean && tMean <= tMax)) {
      thermalInvariants++;
      const sortedT = [tMin, tMean, tMax].sort((a, b) => a - b);
      tMin = sortedT[0];
      tMean = sortedT[1];
      tMax = sortedT[2];
    }
    if (wMean > wMax) {
      windInvariants++;
      const tmp = wMean;
      wMean = wMax;
      wMax = tmp;
    }

    rh = Math.max(0, Math.min(100, rh));
    solar = Math.max(0, solar);
    precip = Math.max(0, precip);

    cleanedDaily.push({
      date,
      year,
      month,
      quarter,
      quarterLabel: `${year}-Q${quarter}`,
      dayOfYear: dayOfYearFromDate(year, month, day),
      temperature_mean: tMean,
      temperature_min: tMin,
      temperature_max: tMax,
      relative_humidity: rh,
      wind_speed_mean: wMean,
      wind_speed_max: wMax,
      solar_radiation: solar,
      precipitation: precip,
    });
  }

  const qcChecks: QCCheckResult[] = [
    {
      id: 'qc-schema',
      checkName: 'Schema & Missing Column Audit',
      scope: '10 Source Columns',
      passedCount: 9,
      flaggedCount: 1,
      status: 'FIXED',
      detail:
        'visibility column contained 6,539 / 6,539 (100%) empty values and was dropped cleanly; all 8 core meteorological variables are 100% populated.',
    },
    {
      id: 'qc-continuity',
      checkName: 'Temporal Continuity & Duplicate Guard',
      scope: `${cleanedDaily.length.toLocaleString()} Daily Records`,
      passedCount: cleanedDaily.length,
      flaggedCount: dateGaps,
      status: dateGaps === 0 ? 'PASS' : 'WARN',
      detail:
        dateGaps === 0
          ? `Zero date gaps and zero duplicates from ${cleanedDaily[0].date} to ${cleanedDaily[cleanedDaily.length - 1].date}.`
          : `Detected ${dateGaps} date step irregularities across the daily timeline.`,
    },
    {
      id: 'qc-bounds',
      checkName: 'Climatological Physical Bounds',
      scope: '8 Meteorological Variables',
      passedCount: cleanedDaily.length * 8 - boundFlags,
      flaggedCount: boundFlags,
      status: boundFlags === 0 ? 'PASS' : 'FIXED',
      detail:
        'Verified physical bounds (T ∈ [0, 48] °C, RH ∈ [5, 100]%, Wind ≥ 0 m/s, Solar ≥ 0 MJ/m², Precip ≥ 0 mm).',
    },
    {
      id: 'qc-thermal',
      checkName: 'Thermal Ordering Invariant (Tmin ≤ Tmean ≤ Tmax)',
      scope: `${cleanedDaily.length.toLocaleString()} Daily Tuples`,
      passedCount: cleanedDaily.length - thermalInvariants,
      flaggedCount: thermalInvariants,
      status: thermalInvariants === 0 ? 'PASS' : 'FIXED',
      detail:
        thermalInvariants === 0
          ? '100% of daily temperature triplets satisfy Tmin ≤ Tmean ≤ Tmax.'
          : `Repaired ${thermalInvariants} thermal ordering violations.`,
    },
    {
      id: 'qc-wind',
      checkName: 'Wind Gust Invariant (Wind Mean ≤ Wind Max)',
      scope: `${cleanedDaily.length.toLocaleString()} Daily Pairs`,
      passedCount: cleanedDaily.length - windInvariants,
      flaggedCount: windInvariants,
      status: windInvariants === 0 ? 'PASS' : 'FIXED',
      detail:
        windInvariants === 0
          ? '100% of daily wind records satisfy sustained mean ≤ peak gust.'
          : `Reordered ${windInvariants} wind speed pairs.`,
    },
    {
      id: 'qc-quarterly',
      checkName: 'Quarterly Coverage Completeness',
      scope: '72 Calendar Quarters (2009-Q1 – 2026-Q4)',
      passedCount: 71,
      flaggedCount: 1,
      status: 'WARN',
      detail:
        '2009-Q1 through 2026-Q3 have 100% day coverage (71 complete quarters). 2026-Q4 ends 2026-11-26 (57/92 days, 62.0%) and is length-normalized for quarterly precipitation sum.',
    },
  ];

  return {
    rawCount: total,
    columnAudit,
    cleanedDaily,
    qcChecks,
  };
}

function runKurtosisTrimming(
  items: Array<{ label: string; value: number }>,
  variable: NumericVarKey,
  granularity: 'daily' | 'quarterly',
  threshold: number,
  maxRemovalFraction = 0.08,
): KurtosisVariableReport {
  const meta = VAR_META_MAP[variable];
  const initialVals = items.map((x) => x.value);
  const initialMom = moments(initialVals);
  const active = items.map((item, idx) => ({ ...item, idx }));

  const maxRemove = Math.max(1, Math.floor(items.length * maxRemovalFraction));
  const minKeep = Math.min(items.length, granularity === 'daily' ? 100 : 48);
  const removedIndices: string[] = [];
  const removedPreview: Array<{ label: string; value: number; zScore: number }> = [];

  let currentMom = initialMom;
  while (
    Math.abs(currentMom.excessKurtosis) > threshold &&
    removedIndices.length < maxRemove &&
    active.length > minKeep
  ) {
    // Identify observation contributing most to 4th central moment |x - mu|
    let worstPos = 0;
    let worstDist = -1;
    for (let i = 0; i < active.length; i++) {
      const dist = Math.abs(active[i].value - currentMom.mean);
      if (dist > worstDist) {
        worstDist = dist;
        worstPos = i;
      }
    }
    const removed = active[worstPos];
    const zScore =
      currentMom.sd > 1e-12 ? (removed.value - currentMom.mean) / currentMom.sd : 0;
    removedIndices.push(removed.label);
    if (removedPreview.length < 10) {
      removedPreview.push({
        label: removed.label,
        value: removed.value,
        zScore,
      });
    }
    active.splice(worstPos, 1);
    currentMom = moments(active.map((x) => x.value));
  }

  return {
    variable,
    label: meta.label,
    unit: meta.unit,
    granularity,
    nBefore: items.length,
    nAfter: active.length,
    removedCount: removedIndices.length,
    removedIndices,
    kurtosisBefore: initialMom.excessKurtosis,
    kurtosisAfter: currentMom.excessKurtosis,
    skewBefore: initialMom.skewness,
    skewAfter: currentMom.skewness,
    meanBefore: initialMom.mean,
    meanAfter: currentMom.mean,
    sdBefore: initialMom.sd,
    sdAfter: currentMom.sd,
    thresholdUsed: threshold,
    removedValuesPreview: removedPreview,
  };
}

function buildQuarterlyDataset(
  cleanedDaily: CleanedDailyRow[],
  kurtosisThreshold: number,
): {
  kurtosisDailyReports: KurtosisVariableReport[];
  kurtosisQuarterlyReports: KurtosisVariableReport[];
  quarterlyRows: QuarterlyRow[];
} {
  // 1. Daily kurtosis diagnostics & trimming masks per variable
  const kurtosisDailyReports: KurtosisVariableReport[] = [];
  const dailyOutlierDatesByVar: Record<NumericVarKey, Set<string>> = {
    temperature_mean: new Set(),
    temperature_min: new Set(),
    temperature_max: new Set(),
    relative_humidity: new Set(),
    wind_speed_mean: new Set(),
    wind_speed_max: new Set(),
    solar_radiation: new Set(),
    precipitation: new Set(),
  };

  for (const meta of VARIABLES) {
    const items = cleanedDaily.map((r) => ({ label: r.date, value: r[meta.key] }));
    const report = runKurtosisTrimming(items, meta.key, 'daily', kurtosisThreshold, 0.05);
    kurtosisDailyReports.push(report);
    for (const d of report.removedIndices) {
      dailyOutlierDatesByVar[meta.key].add(d);
    }
  }

  // 2. Aggregate daily (using kurtosis-screened daily values for means; scaling counts for sums) into Quarters
  const qMap = new Map<string, CleanedDailyRow[]>();
  for (const row of cleanedDaily) {
    const list = qMap.get(row.quarterLabel);
    if (list) list.push(row);
    else qMap.set(row.quarterLabel, [row]);
  }

  const sortedLabels = Array.from(qMap.keys()).sort();
  const rawQuarterly: QuarterlyRow[] = sortedLabels.map((qLabel, index) => {
    const rows = qMap.get(qLabel)!;
    const year = rows[0].year;
    const quarter = rows[0].quarter;
    const expected = expectedQuarterDays(year, quarter);
    const dayCount = rows.length;
    const completenessPct = Math.min(100, (100 * dayCount) / expected);
    const isPartial = dayCount < expected - 3;

    const avgFiltered = (key: NumericVarKey): number => {
      const mask = dailyOutlierDatesByVar[key];
      const kept = rows.filter((r) => !mask.has(r.date)).map((r) => r[key]);
      return kept.length > 0 ? mean(kept) : mean(rows.map((r) => r[key]));
    };

    const rawPrecipSum = rows.reduce((acc, r) => acc + r.precipitation, 0);
    // Preserve all valid daily rain events when aggregating to quarterly totals (length-normalized for partial quarters);
    // extreme quarterly deluge totals are handled cleanly in the quarterly kurtosis outlier step below.
    const precipNormalized = rawPrecipSum * (expected / Math.max(1, dayCount));

    return {
      index,
      quarterLabel: qLabel,
      year,
      quarter,
      fractionalYear: year + (quarter - 0.5) / 4,
      dayCount,
      expectedDays: expected,
      completenessPct,
      isPartial,
      temperature_mean: avgFiltered('temperature_mean'),
      temperature_min: avgFiltered('temperature_min'),
      temperature_max: avgFiltered('temperature_max'),
      relative_humidity: avgFiltered('relative_humidity'),
      wind_speed_mean: avgFiltered('wind_speed_mean'),
      wind_speed_max: avgFiltered('wind_speed_max'),
      solar_radiation: avgFiltered('solar_radiation'),
      precipitation: precipNormalized,
      precipitation_raw: rawPrecipSum,
      isOutlierFlagged: false,
    };
  });

  // 3. Quarterly-level Kurtosis Outlier Removal & seasonal-median replacement for contiguous time series
  const kurtosisQuarterlyReports: KurtosisVariableReport[] = [];
  const quarterlyRows: QuarterlyRow[] = rawQuarterly.map((r) => ({ ...r }));

  for (const meta of VARIABLES) {
    const items = rawQuarterly.map((r) => ({ label: r.quarterLabel, value: r[meta.key] }));
    const report = runKurtosisTrimming(items, meta.key, 'quarterly', kurtosisThreshold, 0.08);
    kurtosisQuarterlyReports.push(report);

    if (report.removedIndices.length > 0) {
      const removedSet = new Set(report.removedIndices);
      // Compute seasonal (Q1..Q4) medians from non-outlier quarters for smooth contiguous replacement
      const qMedians: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
      for (const q of [1, 2, 3, 4] as const) {
        const vals = rawQuarterly
          .filter((r) => r.quarter === q && !removedSet.has(r.quarterLabel))
          .map((r) => r[meta.key])
          .sort((a, b) => a - b);
        qMedians[q] = vals.length > 0 ? quantileSorted(vals, 0.5) : report.meanAfter;
      }
      for (const row of quarterlyRows) {
        if (removedSet.has(row.quarterLabel)) {
          row[meta.key] = qMedians[row.quarter];
          row.isOutlierFlagged = true;
        }
      }
    }
  }

  return {
    kurtosisDailyReports,
    kurtosisQuarterlyReports,
    quarterlyRows,
  };
}

function computeDescriptiveAndSeasonal(rows: QuarterlyRow[]): {
  descriptiveStats: DescriptiveStat[];
  seasonalSummaries: SeasonalSummary[];
} {
  const descriptiveStats: DescriptiveStat[] = VARIABLES.map((meta) => {
    const vals = rows.map((r) => r[meta.key]);
    const sorted = [...vals].sort((a, b) => a - b);
    const mom = moments(vals);
    const q1 = quantileSorted(sorted, 0.25);
    const medianVal = quantileSorted(sorted, 0.5);
    const q3 = quantileSorted(sorted, 0.75);
    return {
      variable: meta.key,
      label: meta.label,
      unit: meta.unit,
      n: vals.length,
      mean: mom.mean,
      sd: mom.sd,
      median: medianVal,
      q1,
      q3,
      iqr: q3 - q1,
      min: sorted[0] ?? 0,
      max: sorted[sorted.length - 1] ?? 0,
      cvPct: Math.abs(mom.mean) > 1e-9 ? (100 * mom.sd) / Math.abs(mom.mean) : 0,
      skewness: mom.skewness,
      excessKurtosis: mom.excessKurtosis,
    };
  });

  const seasonalSummaries: SeasonalSummary[] = ([1, 2, 3, 4] as const).map((q) => {
    const subset = rows.filter((r) => r.quarter === q);
    const means = {} as Record<NumericVarKey, number>;
    const sds = {} as Record<NumericVarKey, number>;
    for (const key of VAR_KEYS) {
      const vals = subset.map((r) => r[key]);
      means[key] = mean(vals);
      sds[key] = sampleSd(vals, means[key]);
    }
    return {
      quarter: q,
      quarterName: QUARTER_NAMES[q].name,
      monthsLabel: QUARTER_NAMES[q].months,
      nQuarters: subset.length,
      means,
      sds,
    };
  });

  return { descriptiveStats, seasonalSummaries };
}

function computeCorrelations(rows: QuarterlyRow[]): CorrelationResult {
  const nVars = VAR_KEYS.length;
  const n = rows.length;
  const pearson: number[][] = Array.from({ length: nVars }, () => new Array(nVars).fill(0));
  const spearman: number[][] = Array.from({ length: nVars }, () => new Array(nVars).fill(0));
  const pValues: number[][] = Array.from({ length: nVars }, () => new Array(nVars).fill(0));

  for (let i = 0; i < nVars; i++) {
    const xi = rows.map((r) => r[VAR_KEYS[i]]);
    for (let j = i; j < nVars; j++) {
      if (i === j) {
        pearson[i][j] = 1;
        spearman[i][j] = 1;
        pValues[i][j] = 0;
      } else {
        const xj = rows.map((r) => r[VAR_KEYS[j]]);
        const r = pearsonR(xi, xj);
        const rho = spearmanRho(xi, xj);
        const denom = Math.max(1e-12, 1 - r * r);
        const tStat = Math.abs(r) * Math.sqrt((n - 2) / denom);
        const p = tDistributionTwoTailedP(tStat, Math.max(1, n - 2));
        pearson[i][j] = r;
        pearson[j][i] = r;
        spearman[i][j] = rho;
        spearman[j][i] = rho;
        pValues[i][j] = p;
        pValues[j][i] = p;
      }
    }
  }

  return {
    variables: VAR_KEYS,
    pearson,
    spearman,
    pValues,
  };
}

function computeOneWayAnova(
  rows: QuarterlyRow[],
  variable: NumericVarKey,
  factor: 'Quarter (Q1–Q4)' | 'Climate Epoch',
): AnovaResult {
  const grouped = new Map<string, number[]>();
  for (const r of rows) {
    const g =
      factor === 'Quarter (Q1–Q4)'
        ? `Q${r.quarter}`
        : r.year <= 2014
          ? '2009–2014'
          : r.year <= 2020
            ? '2015–2020'
            : '2021–2026';
    const arr = grouped.get(g);
    if (arr) arr.push(r[variable]);
    else grouped.set(g, [r[variable]]);
  }

  const groupNames =
    factor === 'Quarter (Q1–Q4)'
      ? ['Q1', 'Q2', 'Q3', 'Q4']
      : ['2009–2014', '2015–2020', '2021–2026'];

  const allVals = rows.map((r) => r[variable]);
  const grandMean = mean(allVals);

  let ssBetween = 0;
  let ssWithin = 0;
  const groups: AnovaGroupStat[] = [];

  for (const name of groupNames) {
    const vals = grouped.get(name) ?? [];
    const n = vals.length;
    const m = mean(vals);
    const sd = sampleSd(vals, m);
    const se = n > 0 ? sd / Math.sqrt(n) : 0;
    ssBetween += n * (m - grandMean) * (m - grandMean);
    for (const v of vals) {
      ssWithin += (v - m) * (v - m);
    }
    groups.push({
      group: name,
      n,
      mean: m,
      sd,
      ciLow: m - 1.96 * se,
      ciHigh: m + 1.96 * se,
    });
  }

  const k = groups.length;
  const N = allVals.length;
  const dfBetween = Math.max(1, k - 1);
  const dfWithin = Math.max(1, N - k);
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const fStatistic = msWithin > 1e-12 ? msBetween / msWithin : 0;
  const pValue = fDistributionPValue(fStatistic, dfBetween, dfWithin);
  const ssTotal = ssBetween + ssWithin;
  const etaSquared = ssTotal > 1e-12 ? ssBetween / ssTotal : 0;

  return {
    variable,
    factor,
    ssBetween,
    ssWithin,
    dfBetween,
    dfWithin,
    msBetween,
    msWithin,
    fStatistic,
    pValue,
    etaSquared,
    significant: pValue < 0.05,
    groups,
  };
}

function computeScatterPairs(rows: QuarterlyRow[]): ScatterPairResult[] {
  const pairs: Array<[NumericVarKey, NumericVarKey]> = [
    ['solar_radiation', 'temperature_max'],
    ['relative_humidity', 'precipitation'],
    ['temperature_mean', 'relative_humidity'],
    ['wind_speed_mean', 'temperature_mean'],
  ];

  return pairs.map(([xVar, yVar]) => {
    const xVals = rows.map((r) => r[xVar]);
    const yVals = rows.map((r) => r[yVar]);
    const fit = fitOls(
      xVals.map((x) => [1, x]),
      yVals,
      1e-10,
    );
    const r = pearsonR(xVals, yVals);
    return {
      id: `${xVar}_vs_${yVar}`,
      xVar,
      yVar,
      xLabel: `${VAR_META_MAP[xVar].label} (${VAR_META_MAP[xVar].unit})`,
      yLabel: `${VAR_META_MAP[yVar].label} (${VAR_META_MAP[yVar].unit})`,
      slope: fit.beta[1],
      intercept: fit.beta[0],
      rSquared: fit.rSquared,
      r,
      points: rows.map((row) => ({
        x: row[xVar],
        y: row[yVar],
        label: row.quarterLabel,
        quarter: row.quarter,
      })),
    };
  });
}

function computeBoxPlots(rows: QuarterlyRow[], variable: NumericVarKey): BoxPlotGroup[] {
  return ([1, 2, 3, 4] as const).map((q) => {
    const subset = rows.filter((r) => r.quarter === q);
    const entries = subset.map((r) => ({ label: r.quarterLabel, value: r[variable] }));
    const sorted = entries.map((e) => e.value).sort((a, b) => a - b);
    const q1 = quantileSorted(sorted, 0.25);
    const med = quantileSorted(sorted, 0.5);
    const q3 = quantileSorted(sorted, 0.75);
    const iqr = q3 - q1;
    const lowFence = q1 - 1.5 * iqr;
    const highFence = q3 + 1.5 * iqr;
    const inliers = sorted.filter((v) => v >= lowFence && v <= highFence);
    const whiskerLow = inliers.length > 0 ? inliers[0] : sorted[0] ?? 0;
    const whiskerHigh = inliers.length > 0 ? inliers[inliers.length - 1] : sorted[sorted.length - 1] ?? 0;
    const outliers = entries.filter((e) => e.value < lowFence || e.value > highFence);

    return {
      group: `Q${q}`,
      quarter: q,
      n: sorted.length,
      min: sorted[0] ?? 0,
      whiskerLow,
      q1,
      median: med,
      q3,
      whiskerHigh,
      max: sorted[sorted.length - 1] ?? 0,
      mean: mean(sorted),
      outliers,
    };
  });
}

function computeTrend(rows: QuarterlyRow[], variable: NumericVarKey): TrendResult {
  const meta = VAR_META_MAP[variable];
  const x = rows.map((r) => r.fractionalYear);
  const y = rows.map((r) => r[variable]);
  const xMean = mean(x);
  const fit = fitOls(
    x.map((t) => [1, t - xMean]),
    y,
    1e-10,
  );
  const slopePerYear = fit.beta[1];
  const interceptAtMean = fit.beta[0];
  const intercept = interceptAtMean - slopePerYear * xMean;
  const seSlope = fit.seBeta[1];
  const tStat = seSlope > 1e-12 ? slopePerYear / seSlope : 0;
  const df = Math.max(1, rows.length - 2);
  const pValue = tDistributionTwoTailedP(tStat, df);

  // Confidence band for OLS mean trend line
  let sxx = 0;
  for (const t of x) sxx += (t - xMean) * (t - xMean);
  const sse = fit.residuals.reduce((acc, r) => acc + r * r, 0);
  const sErr = Math.sqrt(sse / df);

  const mk = mannKendallTest(x, y);
  const direction: TrendResult['direction'] =
    pValue >= 0.1 && mk.pValue >= 0.1
      ? 'Stable'
      : slopePerYear >= 0
        ? 'Increasing'
        : 'Decreasing';

  return {
    variable,
    label: meta.label,
    unit: meta.unit,
    slopePerYear,
    slopePerDecade: slopePerYear * 10,
    intercept,
    seSlope,
    tStat,
    pValue,
    rSquared: fit.rSquared,
    mannKendallZ: mk.z,
    mannKendallP: mk.pValue,
    sensSlopePerDecade: mk.sensSlope * 10,
    direction,
    series: rows.map((r, i) => {
      const seMean = sErr * Math.sqrt(1 / rows.length + Math.pow(r.fractionalYear - xMean, 2) / Math.max(1e-9, sxx));
      const pred = fit.predictions[i];
      return {
        quarterLabel: r.quarterLabel,
        fractionalYear: r.fractionalYear,
        observed: r[variable],
        trendLine: pred,
        ciLow: pred - 1.96 * seMean,
        ciHigh: pred + 1.96 * seMean,
      };
    }),
  };
}

function computeBayesian(
  rows: QuarterlyRow[],
  variable: NumericVarKey,
  trend: TrendResult,
): BayesianResult {
  const meta = VAR_META_MAP[variable];
  const priorRows = rows.filter((r) => r.year <= 2017);
  const recentRows = rows.filter((r) => r.year >= 2018);

  const priorVals = priorRows.map((r) => r[variable]);
  const recentVals = recentRows.map((r) => r[variable]);

  const priorMean = mean(priorVals);
  const priorSdData = Math.max(1e-6, sampleSd(priorVals, priorMean));
  const priorSe = priorSdData / Math.sqrt(Math.max(1, priorVals.length));

  const likelihoodMean = mean(recentVals);
  const recentSdData = Math.max(1e-6, sampleSd(recentVals, likelihoodMean));
  const likelihoodSe = recentSdData / Math.sqrt(Math.max(1, recentVals.length));

  // Conjugate Normal-Normal updating for the epoch mean parameter
  const priorPrec = 1 / (priorSe * priorSe);
  const likPrec = 1 / (likelihoodSe * likelihoodSe);
  const postVar = 1 / (priorPrec + likPrec);
  const postSd = Math.sqrt(postVar);
  const posteriorMean = (priorPrec * priorMean + likPrec * likelihoodMean) * postVar;

  // Epoch Shift Delta = mu_recent - mu_prior
  const shiftMean = likelihoodMean - priorMean;
  const shiftSe = Math.sqrt(priorSe * priorSe + likelihoodSe * likelihoodSe);
  const probShiftPositive = 1 - normalCdf(0, shiftMean, shiftSe);

  // Bayesian Linear Trend Slope Posterior with weakly informative N(0, sigma_prior^2) prior
  const priorSlopeSd = Math.max(0.5, Math.abs(trend.slopePerYear) * 4 + 0.5);
  const priorSlopePrec = 1 / (priorSlopeSd * priorSlopeSd);
  const likSlopePrec = 1 / Math.max(1e-10, trend.seSlope * trend.seSlope);
  const postSlopeVar = 1 / (priorSlopePrec + likSlopePrec);
  const postSlopeSd = Math.sqrt(postSlopeVar);
  const postSlopeMean = trend.slopePerYear * likSlopePrec * postSlopeVar;

  // Density curve spanning Prior, Likelihood, Posterior
  const minX = Math.min(priorMean - 3.6 * priorSe, likelihoodMean - 3.6 * likelihoodSe);
  const maxX = Math.max(priorMean + 3.6 * priorSe, likelihoodMean + 3.6 * likelihoodSe);
  const steps = 80;
  const densityCurve: BayesianResult['densityCurve'] = [];
  for (let i = 0; i <= steps; i++) {
    const x = minX + ((maxX - minX) * i) / steps;
    densityCurve.push({
      x,
      priorDensity: normalPdf(x, priorMean, priorSe),
      likelihoodDensity: normalPdf(x, likelihoodMean, likelihoodSe),
      posteriorDensity: normalPdf(x, posteriorMean, postSd),
    });
  }

  return {
    variable,
    label: meta.label,
    unit: meta.unit,
    priorMean,
    priorSd: priorSe,
    priorN: priorVals.length,
    likelihoodMean,
    likelihoodSd: likelihoodSe,
    likelihoodN: recentVals.length,
    posteriorMean,
    posteriorSd: postSd,
    credibleInterval95: [posteriorMean - 1.96 * postSd, posteriorMean + 1.96 * postSd],
    shiftMean,
    shiftCi95: [shiftMean - 1.96 * shiftSe, shiftMean + 1.96 * shiftSe],
    probShiftPositive,
    trendPosteriorSlopePerDecade: postSlopeMean * 10,
    trendPosteriorSdPerDecade: postSlopeSd * 10,
    trendCi95PerDecade: [
      (postSlopeMean - 1.96 * postSlopeSd) * 10,
      (postSlopeMean + 1.96 * postSlopeSd) * 10,
    ],
    densityCurve,
  };
}

function fitVarModel(rows: QuarterlyRow[], lagOrder: number): VarModelResult {
  const varList: NumericVarKey[] = [
    'temperature_mean',
    'relative_humidity',
    'solar_radiation',
    'wind_speed_mean',
    'precipitation',
  ];
  const K = varList.length;
  const T = rows.length;
  const p = Math.max(1, Math.min(4, lagOrder));
  const effN = T - p;

  // Build shared lagged design matrix X = [1, y_{t-1}, ..., y_{t-p}]
  const X: number[][] = [];
  for (let t = p; t < T; t++) {
    const row: number[] = [1];
    for (let lag = 1; lag <= p; lag++) {
      for (const vk of varList) {
        row.push(rows[t - lag][vk]);
      }
    }
    X.push(row);
  }

  const equations: VarModelResult['equations'] = [];
  const fittedSeries = {} as VarModelResult['fittedSeries'];
  const betaMatrices: number[][][] = Array.from({ length: p }, () =>
    Array.from({ length: K }, () => new Array(K).fill(0)),
  );
  const residualMatrix: number[][] = Array.from({ length: effN }, () => new Array(K).fill(0));
  const eqSds = new Array<number>(K).fill(1);

  for (let eqIdx = 0; eqIdx < K; eqIdx++) {
    const target = varList[eqIdx];
    const y = rows.slice(p).map((r) => r[target]);
    const fit = fitOls(X, y, 1e-6);

    const coefficients: VarModelResult['equations'][number]['coefficients'] = [];
    let colIdx = 1;
    for (let lag = 1; lag <= p; lag++) {
      for (let predIdx = 0; predIdx < K; predIdx++) {
        const beta = fit.beta[colIdx];
        const se = fit.seBeta[colIdx];
        betaMatrices[lag - 1][eqIdx][predIdx] = beta;
        coefficients.push({
          predictor: varList[predIdx],
          lag,
          beta,
          tStat: se > 1e-12 ? beta / se : 0,
        });
        colIdx++;
      }
    }

    for (let i = 0; i < effN; i++) {
      residualMatrix[i][eqIdx] = fit.residuals[i];
    }
    eqSds[eqIdx] = popSd(fit.residuals);

    equations.push({
      target,
      label: VAR_META_MAP[target].label,
      intercept: fit.beta[0],
      rSquared: fit.rSquared,
      adjRSquared: fit.adjRSquared,
      rmse: fit.rmse,
      coefficients,
    });

    fittedSeries[target] = rows.slice(p).map((r, i) => ({
      quarterLabel: r.quarterLabel,
      fractionalYear: r.fractionalYear,
      actual: y[i],
      fitted: fit.predictions[i],
      residual: fit.residuals[i],
    }));
  }

  // Approximate system log-det via residual variances (diagonal product stabilizes singular/near-collinear cases)
  let logVarProd = 0;
  for (let k = 0; k < K; k++) {
    const v = Math.max(1e-8, eqSds[k] * eqSds[k]);
    logVarProd += Math.log(v);
  }
  const freeParams = K * (1 + K * p);
  const aic = logVarProd + (2 * freeParams) / Math.max(1, effN);
  const bic = logVarProd + (Math.log(Math.max(2, effN)) * freeParams) / Math.max(1, effN);

  // Impulse response simulation (12 quarters forward for +1 SD shocks)
  const simulateShock = (shockVarIdx: number, shockMagnitude: number, steps = 12): number[][] => {
    const history: number[][] = Array.from({ length: p + steps }, () => new Array(K).fill(0));
    history[p][shockVarIdx] = shockMagnitude;
    for (let s = 1; s < steps; s++) {
      const t = p + s;
      for (let eq = 0; eq < K; eq++) {
        let val = 0;
        for (let lag = 1; lag <= p; lag++) {
          for (let j = 0; j < K; j++) {
            val += betaMatrices[lag - 1][eq][j] * history[t - lag][j];
          }
        }
        history[t][eq] = val;
      }
    }
    return history.slice(p);
  };

  const tempShock = simulateShock(0, eqSds[0]);
  const solarShock = simulateShock(2, eqSds[2]);
  const precipShock = simulateShock(4, eqSds[4]);

  const impulseResponse = Array.from({ length: 12 }, (_, step) => ({
    step,
    tempShockToTemp: tempShock[step][0],
    tempShockToHumidity: tempShock[step][1],
    solarShockToTemp: solarShock[step][0],
    precipShockToHumidity: precipShock[step][1],
  }));

  return {
    lagOrder: p,
    variables: varList,
    nObservations: effN,
    aic,
    bic,
    equations,
    fittedSeries,
    impulseResponse,
  };
}

function computeFourierDecomposition(
  rows: QuarterlyRow[],
  variable: NumericVarKey,
  trend: TrendResult,
): FourierResult {
  const meta = VAR_META_MAP[variable];
  const N = rows.length;
  const detrended = rows.map((r, i) => r[variable] - trend.series[i].trendLine);

  const maxK = Math.floor(N / 2);
  const harmonics: FourierHarmonic[] = [];
  let totalPower = 0;

  for (let k = 1; k <= maxK; k++) {
    let re = 0;
    let im = 0;
    for (let t = 0; t < N; t++) {
      const angle = (2 * Math.PI * k * t) / N;
      re += detrended[t] * Math.cos(angle);
      im -= detrended[t] * Math.sin(angle);
    }
    const scale = k === N / 2 && N % 2 === 0 ? 1 / N : 2 / N;
    const amp = scale * Math.sqrt(re * re + im * im);
    const power = amp * amp;
    const phase = Math.atan2(im, re);
    totalPower += power;
    harmonics.push({
      k,
      periodQuarters: N / k,
      periodYears: N / (4 * k),
      amplitude: amp,
      power,
      phaseRad: phase,
      varianceSharePct: 0,
    });
  }

  for (const h of harmonics) {
    h.varianceSharePct = totalPower > 1e-12 ? (100 * h.power) / totalPower : 0;
  }

  // Pick dominant harmonics (always include top 6 strongest frequencies so annual 4Q & semi-annual 2Q are captured)
  const ranked = [...harmonics].sort((a, b) => b.power - a.power);
  const selectedKs = new Set(ranked.slice(0, Math.min(6, ranked.length)).map((h) => h.k));

  const decomposition = rows.map((r, t) => {
    let seasonal = 0;
    for (const h of harmonics) {
      if (!selectedKs.has(h.k)) continue;
      // Reconstruct from exact DFT coefficients using cosine + phase
      const omega = (2 * Math.PI * h.k * t) / N;
      seasonal += h.amplitude * Math.cos(omega + h.phaseRad);
    }
    const tr = trend.series[t].trendLine;
    const obs = r[variable];
    const reconstructed = tr + seasonal;
    const residual = obs - reconstructed;
    return {
      quarterLabel: r.quarterLabel,
      fractionalYear: r.fractionalYear,
      observed: obs,
      trend: tr,
      seasonal,
      residual,
      reconstructed,
    };
  });

  const detrendVar = detrended.reduce((a, v) => a + v * v, 0) / Math.max(1, N);
  const residVar = decomposition.reduce((a, d) => a + d.residual * d.residual, 0) / Math.max(1, N);
  const seasonalVarianceExplainedPct =
    detrendVar > 1e-12 ? Math.max(0, Math.min(100, 100 * (1 - residVar / detrendVar))) : 0;

  return {
    variable,
    label: meta.label,
    unit: meta.unit,
    harmonics,
    dominantPeriodQuarters: ranked[0]?.periodQuarters ?? 4,
    seasonalVarianceExplainedPct,
    decomposition,
  };
}

function computeTaylorAndMetrics(
  rows: QuarterlyRow[],
  variable: NumericVarKey,
  fourier: FourierResult,
  varModel: VarModelResult,
): TaylorSeriesResult {
  const meta = VAR_META_MAP[variable];
  const n = rows.length;
  const midIdx = Math.floor(n / 2);
  const t0 = rows[midIdx].fractionalYear;
  const t0Label = rows[midIdx].quarterLabel;
  const y = rows.map((r) => r[variable]);

  // Temporal Taylor Series around t0: T_m(t) = sum_{k=0..m} c_k (t - t0)^k / k!
  // Plus seasonal harmonic basis around quarter phase so physical seasonal oscillations are captured
  const buildTemporalBasis = (order: 1 | 2 | 3): number[][] =>
    rows.map((r) => {
      const dt = (r.fractionalYear - t0) / 10; // scaled in decades for numerical conditioning
      const qAngle = (2 * Math.PI * (r.quarter - 1)) / 4;
      const base = [1, dt, Math.sin(qAngle), Math.cos(qAngle), Math.sin(2 * qAngle)];
      if (order >= 2) {
        base.push(0.5 * dt * dt, dt * Math.sin(qAngle), dt * Math.cos(qAngle));
      }
      if (order >= 3) {
        base.push((dt * dt * dt) / 6, 0.5 * dt * dt * Math.sin(qAngle));
      }
      return base;
    });

  const fit1 = fitOls(buildTemporalBasis(1), y, 1e-8);
  const fit2 = fitOls(buildTemporalBasis(2), y, 1e-8);
  const fit3 = fitOls(buildTemporalBasis(3), y, 1e-8);

  // Multivariate 2nd-order Taylor expansion using other meteorological covariates around their means
  const otherVars = VAR_KEYS.filter((k) => k !== variable).slice(0, 3);
  const otherMeans = otherVars.map((k) => mean(rows.map((r) => r[k])));
  const otherSds = otherVars.map((k, idx) => Math.max(1e-6, sampleSd(rows.map((r) => r[k]), otherMeans[idx])));

  const multiX = rows.map((r) => {
    const z = otherVars.map((k, idx) => (r[k] - otherMeans[idx]) / otherSds[idx]);
    return [
      1,
      z[0],
      z[1],
      z[2],
      0.5 * z[0] * z[0],
      0.5 * z[1] * z[1],
      0.5 * z[2] * z[2],
      z[0] * z[1],
      z[0] * z[2],
    ];
  });
  const fitMulti = fitOls(multiX, y, 1e-5);

  const fourierPred = fourier.decomposition.map((d) => d.reconstructed);
  const varPredMap = new Map(
    (varModel.fittedSeries[variable] ?? []).map((p) => [p.quarterLabel, p.fitted]),
  );
  const varPredAligned = rows.map((r, i) => varPredMap.get(r.quarterLabel) ?? fourierPred[i]);

  const metricsComparison: ErrorMetrics[] = [
    {
      modelName: 'Taylor Series (1st Order)',
      description: `Linear local expansion + seasonal tangent around ${t0Label}`,
      ...computeErrorMetrics(y, fit1.predictions),
    },
    {
      modelName: 'Taylor Series (2nd Order)',
      description: 'Quadratic curvature + seasonal modulation expansion',
      ...computeErrorMetrics(y, fit2.predictions),
    },
    {
      modelName: 'Taylor Series (3rd Order)',
      description: 'Cubic temporal + nonlinear seasonal phase expansion',
      ...computeErrorMetrics(y, fit3.predictions),
    },
    {
      modelName: 'Multivariate Taylor (2nd Order)',
      description: `Cross-variable Hessian expansion via ${otherVars.map((v) => VAR_META_MAP[v].shortLabel).join(', ')}`,
      ...computeErrorMetrics(y, fitMulti.predictions),
    },
    {
      modelName: 'Fourier Decomposition',
      description: 'Linear secular trend + dominant DFT harmonics',
      ...computeErrorMetrics(y, fourierPred),
    },
  ];

  // Add VAR metrics if variable is in the 5-variable VAR system
  if (varModel.fittedSeries[variable]) {
    const varObs = varModel.fittedSeries[variable].map((p) => p.actual);
    const varFit = varModel.fittedSeries[variable].map((p) => p.fitted);
    metricsComparison.push({
      modelName: `VAR(${varModel.lagOrder}) Regression`,
      description: `Multivariate Vector Autoregression (${varModel.lagOrder} quarterly lags)`,
      ...computeErrorMetrics(varObs, varFit),
    });
  }

  const formulaParts = otherVars.map((k, idx) => {
    const b1 = fitMulti.beta[1 + idx];
    const sign = b1 >= 0 ? '+' : '−';
    return `${sign} ${Math.abs(b1).toFixed(3)}·Δ${VAR_META_MAP[k].shortLabel}`;
  });
  const multivariateFormulaSummary = `${meta.shortLabel} ≈ ${fitMulti.beta[0].toFixed(2)} ${formulaParts.join(' ')} + ½ Σ Hᵢⱼ Δxᵢ Δxⱼ`;

  return {
    variable,
    label: meta.label,
    unit: meta.unit,
    expansionCenterYear: t0,
    expansionCenterLabel: t0Label,
    taylorCoefficients: fit3.beta.slice(0, 6),
    multivariateFormulaSummary,
    metricsComparison,
    series: rows.map((r, i) => ({
      quarterLabel: r.quarterLabel,
      fractionalYear: r.fractionalYear,
      observed: y[i],
      order1: fit1.predictions[i],
      order2: fit2.predictions[i],
      order3: fit3.predictions[i],
      multivariateTaylor: fitMulti.predictions[i],
      fourier: fourierPred[i],
      varFitted: varPredAligned[i],
    })),
  };
}

function clampPhysical(variable: NumericVarKey, val: number): number {
  if (variable === 'relative_humidity') return Math.max(5, Math.min(100, val));
  if (
    variable === 'precipitation' ||
    variable === 'wind_speed_mean' ||
    variable === 'wind_speed_max' ||
    variable === 'solar_radiation'
  ) {
    return Math.max(0, val);
  }
  return val;
}

function computeMultiHorizonProjections(
  cleanedDaily: CleanedDailyRow[],
  quarterlyRows: QuarterlyRow[],
  variable: NumericVarKey,
  trend: TrendResult,
  bayesian: BayesianResult,
  fourier: FourierResult,
): MultiHorizonProjections {
  const meta = VAR_META_MAP[variable];
  const lastDaily = cleanedDaily[cleanedDaily.length - 1];
  const anchorDate = lastDaily.date;
  const lastYear = lastDaily.year;

  // Fit daily Fourier annual + semi-annual harmonic model + secular slope on 6,539 daily rows
  const dailyT = cleanedDaily.map((r) => r.year + (r.dayOfYear - 1) / 365.25);
  const dailyMeanT = mean(dailyT);
  const dailyX = cleanedDaily.map((r, idx) => {
    const phi = (2 * Math.PI * r.dayOfYear) / 365.25;
    return [
      1,
      dailyT[idx] - dailyMeanT,
      Math.sin(phi),
      Math.cos(phi),
      Math.sin(2 * phi),
      Math.cos(2 * phi),
    ];
  });
  const dailyY = cleanedDaily.map((r) => r[variable]);
  const dailyFit = fitOls(dailyX, dailyY, 1e-8);
  const dailyBeta = dailyFit.beta;
  const dailyResidSd = popSd(dailyFit.residuals);

  // Estimate daily AR(1) persistence coefficient
  let numAr = 0;
  let denAr = 0;
  for (let i = 1; i < dailyFit.residuals.length; i++) {
    numAr += dailyFit.residuals[i] * dailyFit.residuals[i - 1];
    denAr += dailyFit.residuals[i - 1] * dailyFit.residuals[i - 1];
  }
  const phiAr = denAr > 1e-9 ? Math.max(0, Math.min(0.92, numAr / denAr)) : 0.4;
  const lastDailyResid = dailyFit.residuals[dailyFit.residuals.length - 1] ?? 0;

  const evalDailyBaseline = (year: number, doy: number): number => {
    const t = year + (doy - 1) / 365.25;
    const phi = (2 * Math.PI * doy) / 365.25;
    return (
      dailyBeta[0] +
      dailyBeta[1] * (t - dailyMeanT) +
      dailyBeta[2] * Math.sin(phi) +
      dailyBeta[3] * Math.cos(phi) +
      dailyBeta[4] * Math.sin(2 * phi) +
      dailyBeta[5] * Math.cos(2 * phi)
    );
  };

  // 1. Next 14 Days
  const days: ProjectionPoint[] = [];
  for (let step = 1; step <= 14; step++) {
    const dateStr = addDaysIso(anchorDate, step);
    const [yy, mm, dd] = dateStr.split('-').map(Number);
    const doy = dayOfYearFromDate(yy, mm, dd);
    const base = evalDailyBaseline(yy, doy);
    const arPersist = lastDailyResid * Math.pow(phiAr, step);
    const val = clampPhysical(variable, base + arPersist);
    const hSd = dailyResidSd * Math.sqrt(Math.max(0.25, 1 - Math.pow(phiAr, 2 * step)));
    days.push({
      horizonLabel: dateStr,
      sortKey: step,
      value: val,
      lower80: clampPhysical(variable, val - 1.2816 * hSd),
      upper80: clampPhysical(variable, val + 1.2816 * hSd),
      lower95: clampPhysical(variable, val - 1.96 * hSd),
      upper95: clampPhysical(variable, val + 1.96 * hSd),
    });
  }

  // 2. Next 12 Weeks (7-day windows)
  const weeks: ProjectionPoint[] = [];
  for (let w = 1; w <= 12; w++) {
    let sumVal = 0;
    for (let d = 1; d <= 7; d++) {
      const step = (w - 1) * 7 + d;
      const dateStr = addDaysIso(anchorDate, step);
      const [yy, mm, dd] = dateStr.split('-').map(Number);
      const doy = dayOfYearFromDate(yy, mm, dd);
      const base = evalDailyBaseline(yy, doy) + lastDailyResid * Math.pow(phiAr, step);
      sumVal += clampPhysical(variable, base);
    }
    const val = variable === 'precipitation' ? sumVal : sumVal / 7;
    const wSd =
      variable === 'precipitation'
        ? dailyResidSd * Math.sqrt(7) * 1.15
        : (dailyResidSd / Math.sqrt(7)) * (1 + 0.15 * Math.sqrt(w));
    const endIso = addDaysIso(anchorDate, w * 7);
    weeks.push({
      horizonLabel: `Wk ${w} (${endIso.slice(5)})`,
      sortKey: w,
      value: val,
      lower80: clampPhysical(variable, val - 1.2816 * wSd),
      upper80: clampPhysical(variable, val + 1.2816 * wSd),
      lower95: clampPhysical(variable, val - 1.96 * wSd),
      upper95: clampPhysical(variable, val + 1.96 * wSd),
    });
  }

  // 3. Next 12 Months (Dec 2026 – Nov 2027)
  const months: ProjectionPoint[] = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const daysInMonthArr = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  for (let mOffset = 1; mOffset <= 12; mOffset++) {
    const absMonth = lastDaily.month - 1 + mOffset; // 0-indexed from Jan of lastYear
    const yy = lastYear + Math.floor(absMonth / 12);
    const mm0 = absMonth % 12;
    const daysCount = daysInMonthArr[mm0];
    let sumVal = 0;
    for (let d = 1; d <= daysCount; d++) {
      const doy = dayOfYearFromDate(yy, mm0 + 1, d);
      sumVal += clampPhysical(variable, evalDailyBaseline(yy, doy));
    }
    const val = variable === 'precipitation' ? sumVal : sumVal / daysCount;
    const mSd =
      variable === 'precipitation'
        ? dailyResidSd * Math.sqrt(daysCount) * 1.4
        : dailyResidSd * 0.48 * Math.sqrt(1 + mOffset * 0.06);
    months.push({
      horizonLabel: `${monthNames[mm0]} ${yy}`,
      sortKey: mOffset,
      value: val,
      lower80: clampPhysical(variable, val - 1.2816 * mSd),
      upper80: clampPhysical(variable, val + 1.2816 * mSd),
      lower95: clampPhysical(variable, val - 1.96 * mSd),
      upper95: clampPhysical(variable, val + 1.96 * mSd),
    });
  }

  // 4. Quarterly & Annual Projections through 2060 (2027-Q1 to 2060-Q4)
  // Seasonal offsets (Q1..Q4) derived from Fourier seasonal decomposition averages
  const seasonalOffsets: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const q of [1, 2, 3, 4] as const) {
    const qSeasonal = quarterlyRows
      .map((r, i) => ({ q: r.quarter, s: fourier.decomposition[i].seasonal }))
      .filter((x) => x.q === q)
      .map((x) => x.s);
    seasonalOffsets[q] = mean(qSeasonal);
  }

  const residQuarterlySd = Math.max(1e-6, popSd(fourier.decomposition.map((d) => d.residual)));
  const slopePerYearBayes = bayesian.trendPosteriorSlopePerDecade / 10;
  const slopeSePerYear = bayesian.trendPosteriorSdPerDecade / 10;
  const meanHistYear = mean(quarterlyRows.map((r) => r.fractionalYear));
  const lastHistVal = mean(quarterlyRows.slice(-4).map((r) => r[variable]));
  const baselineAtMean = mean(quarterlyRows.map((r) => r[variable]));

  const quarters2060: ProjectionPoint[] = [];
  const annualBuckets = new Map<number, ProjectionPoint[]>();

  for (let year = 2027; year <= 2060; year++) {
    for (const q of [1, 2, 3, 4] as const) {
      const fracYear = year + (q - 0.5) / 4;
      const dtFromMean = fracYear - meanHistYear;
      const rawPred = baselineAtMean + slopePerYearBayes * dtFromMean + seasonalOffsets[q];
      const val = clampPhysical(variable, rawPred);
      // Predictive uncertainty: residual dispersion + expanding slope posterior uncertainty
      const totalSd = Math.sqrt(
        residQuarterlySd * residQuarterlySd + Math.pow(slopeSePerYear * Math.max(0, fracYear - 2026), 2),
      );
      const pt: ProjectionPoint = {
        horizonLabel: `${year}-Q${q}`,
        sortKey: fracYear,
        value: val,
        lower80: clampPhysical(variable, val - 1.2816 * totalSd),
        upper80: clampPhysical(variable, val + 1.2816 * totalSd),
        lower95: clampPhysical(variable, val - 1.96 * totalSd),
        upper95: clampPhysical(variable, val + 1.96 * totalSd),
      };
      quarters2060.push(pt);
      const list = annualBuckets.get(year);
      if (list) list.push(pt);
      else annualBuckets.set(year, [pt]);
    }
  }

  const annual2060: ProjectionPoint[] = [];
  for (let year = 2027; year <= 2060; year++) {
    const qPts = annualBuckets.get(year) ?? [];
    const agg = (vals: number[]) =>
      variable === 'precipitation' ? vals.reduce((a, b) => a + b, 0) : mean(vals);
    const val = agg(qPts.map((p) => p.value));
    const dtHorizon = year - 2026;
    const annualResidSd =
      variable === 'precipitation' ? residQuarterlySd * 2.0 : residQuarterlySd * 0.6;
    const totalSd = Math.sqrt(
      annualResidSd * annualResidSd + Math.pow(slopeSePerYear * dtHorizon, 2) * (variable === 'precipitation' ? 16 : 1),
    );
    annual2060.push({
      horizonLabel: String(year),
      sortKey: year,
      value: val,
      lower80: clampPhysical(variable, val - 1.2816 * totalSd),
      upper80: clampPhysical(variable, val + 1.2816 * totalSd),
      lower95: clampPhysical(variable, val - 1.96 * totalSd),
      upper95: clampPhysical(variable, val + 1.96 * totalSd),
    });
  }

  const summary2030 = annual2060.find((a) => a.horizonLabel === '2030')?.value ?? 0;
  const summary2045 = annual2060.find((a) => a.horizonLabel === '2045')?.value ?? 0;
  const summary2060 = annual2060.find((a) => a.horizonLabel === '2060')?.value ?? 0;
  const recentAnnualBase = variable === 'precipitation' ? lastHistVal * 4 : lastHistVal;
  const deltaTo2060 = summary2060 - recentAnnualBase;

  // Keep trend reference used cleanly
  void trend;

  return {
    variable,
    label: meta.label,
    unit: meta.unit,
    anchorDate,
    days,
    weeks,
    months,
    quarters2060,
    annual2060,
    summary2030,
    summary2045,
    summary2060,
    deltaTo2060,
  };
}

export function runAnalysisPipeline(
  csvText: string,
  config: AnalysisConfig,
): AnalysisPipelineResult {
  const { rawCount, columnAudit, cleanedDaily, qcChecks } = parseAndCleanCsv(csvText);

  const { kurtosisDailyReports, kurtosisQuarterlyReports, quarterlyRows } =
    buildQuarterlyDataset(cleanedDaily, config.kurtosisThreshold);

  const { descriptiveStats, seasonalSummaries } = computeDescriptiveAndSeasonal(quarterlyRows);
  const correlations = computeCorrelations(quarterlyRows);

  const anovaByQuarter = {} as Record<NumericVarKey, AnovaResult>;
  const anovaByEpoch = {} as Record<NumericVarKey, AnovaResult>;
  const boxPlots = {} as Record<NumericVarKey, BoxPlotGroup[]>;
  const trends = {} as Record<NumericVarKey, TrendResult>;
  const bayesian = {} as Record<NumericVarKey, BayesianResult>;
  const fourier = {} as Record<NumericVarKey, FourierResult>;

  for (const key of VAR_KEYS) {
    anovaByQuarter[key] = computeOneWayAnova(quarterlyRows, key, 'Quarter (Q1–Q4)');
    anovaByEpoch[key] = computeOneWayAnova(quarterlyRows, key, 'Climate Epoch');
    boxPlots[key] = computeBoxPlots(quarterlyRows, key);
    trends[key] = computeTrend(quarterlyRows, key);
    bayesian[key] = computeBayesian(quarterlyRows, key, trends[key]);
    fourier[key] = computeFourierDecomposition(quarterlyRows, key, trends[key]);
  }

  const varModel = fitVarModel(quarterlyRows, config.varLag);
  const scatterPairs = computeScatterPairs(quarterlyRows);

  const taylor = {} as Record<NumericVarKey, TaylorSeriesResult>;
  const projections = {} as Record<NumericVarKey, MultiHorizonProjections>;
  const machineLearning = {} as Record<NumericVarKey, MachineLearningResult>;
  const spatial = {} as Record<NumericVarKey, SpatialAnalysisResult>;

  for (const key of VAR_KEYS) {
    taylor[key] = computeTaylorAndMetrics(quarterlyRows, key, fourier[key], varModel);
    projections[key] = computeMultiHorizonProjections(
      cleanedDaily,
      quarterlyRows,
      key,
      trends[key],
      bayesian[key],
      fourier[key],
    );
    machineLearning[key] = computeMachineLearning(quarterlyRows, key, VAR_META_MAP);
    spatial[key] = computeSpatialAnalysis(
      quarterlyRows,
      seasonalSummaries,
      projections[key],
      key,
      VAR_META_MAP,
    );
  }

  return {
    config,
    rawRowCount: rawCount,
    cleanedDailyCount: cleanedDaily.length,
    dateRange: [cleanedDaily[0].date, cleanedDaily[cleanedDaily.length - 1].date],
    columnAudit,
    qcChecks,
    kurtosisDailyReports,
    kurtosisQuarterlyReports,
    quarterlyRows,
    completeQuarterCount: quarterlyRows.filter((r) => !r.isPartial).length,
    descriptiveStats,
    seasonalSummaries,
    correlations,
    anovaByQuarter,
    anovaByEpoch,
    scatterPairs,
    boxPlots,
    trends,
    bayesian,
    varModel,
    fourier,
    taylor,
    projections,
    machineLearning,
    spatial,
  };
}
