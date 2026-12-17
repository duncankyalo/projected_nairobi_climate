export type NumericVarKey =
  | 'temperature_mean'
  | 'temperature_min'
  | 'temperature_max'
  | 'relative_humidity'
  | 'wind_speed_mean'
  | 'wind_speed_max'
  | 'solar_radiation'
  | 'precipitation';

export interface VariableMeta {
  key: NumericVarKey;
  label: string;
  shortLabel: string;
  unit: string;
  quarterlyAgg: 'mean' | 'sum';
  physicalMin: number;
  physicalMax: number;
  color: string;
}

export interface RawDailyRow {
  date: string;
  temperature_mean: number | null;
  temperature_min: number | null;
  temperature_max: number | null;
  relative_humidity: number | null;
  wind_speed_mean: number | null;
  wind_speed_max: number | null;
  solar_radiation: number | null;
  precipitation: number | null;
  visibility: number | null;
}

export interface CleanedDailyRow {
  date: string;
  year: number;
  month: number;
  quarter: 1 | 2 | 3 | 4;
  quarterLabel: string;
  dayOfYear: number;
  temperature_mean: number;
  temperature_min: number;
  temperature_max: number;
  relative_humidity: number;
  wind_speed_mean: number;
  wind_speed_max: number;
  solar_radiation: number;
  precipitation: number;
}

export interface ColumnAudit {
  column: string;
  totalRows: number;
  nonNullRows: number;
  nullCount: number;
  nullPercent: number;
  action: 'retained' | 'imputed' | 'dropped';
  reason: string;
}

export interface QCCheckResult {
  id: string;
  checkName: string;
  scope: string;
  passedCount: number;
  flaggedCount: number;
  status: 'PASS' | 'WARN' | 'FIXED';
  detail: string;
}

export interface KurtosisVariableReport {
  variable: NumericVarKey;
  label: string;
  unit: string;
  granularity: 'daily' | 'quarterly';
  nBefore: number;
  nAfter: number;
  removedCount: number;
  removedIndices: string[];
  kurtosisBefore: number;
  kurtosisAfter: number;
  skewBefore: number;
  skewAfter: number;
  meanBefore: number;
  meanAfter: number;
  sdBefore: number;
  sdAfter: number;
  thresholdUsed: number;
  removedValuesPreview: Array<{ label: string; value: number; zScore: number }>;
}

export interface QuarterlyRow {
  index: number;
  quarterLabel: string;
  year: number;
  quarter: 1 | 2 | 3 | 4;
  fractionalYear: number;
  dayCount: number;
  expectedDays: number;
  completenessPct: number;
  isPartial: boolean;
  temperature_mean: number;
  temperature_min: number;
  temperature_max: number;
  relative_humidity: number;
  wind_speed_mean: number;
  wind_speed_max: number;
  solar_radiation: number;
  precipitation: number;
  precipitation_raw: number;
  isOutlierFlagged: boolean;
}

export interface DescriptiveStat {
  variable: NumericVarKey;
  label: string;
  unit: string;
  n: number;
  mean: number;
  sd: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  min: number;
  max: number;
  cvPct: number;
  skewness: number;
  excessKurtosis: number;
}

export interface SeasonalSummary {
  quarter: 1 | 2 | 3 | 4;
  quarterName: string;
  monthsLabel: string;
  nQuarters: number;
  means: Record<NumericVarKey, number>;
  sds: Record<NumericVarKey, number>;
}

export interface CorrelationResult {
  variables: NumericVarKey[];
  pearson: number[][];
  spearman: number[][];
  pValues: number[][];
}

export interface AnovaGroupStat {
  group: string;
  n: number;
  mean: number;
  sd: number;
  ciLow: number;
  ciHigh: number;
}

export interface AnovaResult {
  variable: NumericVarKey;
  factor: 'Quarter (Q1–Q4)' | 'Climate Epoch';
  ssBetween: number;
  ssWithin: number;
  dfBetween: number;
  dfWithin: number;
  msBetween: number;
  msWithin: number;
  fStatistic: number;
  pValue: number;
  etaSquared: number;
  significant: boolean;
  groups: AnovaGroupStat[];
}

export interface ScatterPairResult {
  id: string;
  xVar: NumericVarKey;
  yVar: NumericVarKey;
  xLabel: string;
  yLabel: string;
  slope: number;
  intercept: number;
  rSquared: number;
  r: number;
  points: Array<{
    x: number;
    y: number;
    label: string;
    quarter: 1 | 2 | 3 | 4;
  }>;
}

export interface BoxPlotGroup {
  group: string;
  quarter: 1 | 2 | 3 | 4;
  n: number;
  min: number;
  whiskerLow: number;
  q1: number;
  median: number;
  q3: number;
  whiskerHigh: number;
  max: number;
  mean: number;
  outliers: Array<{ label: string; value: number }>;
}

export interface TrendResult {
  variable: NumericVarKey;
  label: string;
  unit: string;
  slopePerYear: number;
  slopePerDecade: number;
  intercept: number;
  seSlope: number;
  tStat: number;
  pValue: number;
  rSquared: number;
  mannKendallZ: number;
  mannKendallP: number;
  sensSlopePerDecade: number;
  direction: 'Increasing' | 'Decreasing' | 'Stable';
  series: Array<{
    quarterLabel: string;
    fractionalYear: number;
    observed: number;
    trendLine: number;
    ciLow: number;
    ciHigh: number;
  }>;
}

export interface BayesianResult {
  variable: NumericVarKey;
  label: string;
  unit: string;
  priorMean: number;
  priorSd: number;
  priorN: number;
  likelihoodMean: number;
  likelihoodSd: number;
  likelihoodN: number;
  posteriorMean: number;
  posteriorSd: number;
  credibleInterval95: [number, number];
  shiftMean: number;
  shiftCi95: [number, number];
  probShiftPositive: number;
  trendPosteriorSlopePerDecade: number;
  trendPosteriorSdPerDecade: number;
  trendCi95PerDecade: [number, number];
  densityCurve: Array<{
    x: number;
    priorDensity: number;
    likelihoodDensity: number;
    posteriorDensity: number;
  }>;
}

export interface VarEquationResult {
  target: NumericVarKey;
  label: string;
  intercept: number;
  rSquared: number;
  adjRSquared: number;
  rmse: number;
  coefficients: Array<{
    predictor: NumericVarKey;
    lag: number;
    beta: number;
    tStat: number;
  }>;
}

export interface VarModelResult {
  lagOrder: number;
  variables: NumericVarKey[];
  nObservations: number;
  aic: number;
  bic: number;
  equations: VarEquationResult[];
  fittedSeries: Record<
    NumericVarKey,
    Array<{
      quarterLabel: string;
      fractionalYear: number;
      actual: number;
      fitted: number;
      residual: number;
    }>
  >;
  impulseResponse: Array<{
    step: number;
    tempShockToTemp: number;
    tempShockToHumidity: number;
    solarShockToTemp: number;
    precipShockToHumidity: number;
  }>;
}

export interface FourierHarmonic {
  k: number;
  periodQuarters: number;
  periodYears: number;
  amplitude: number;
  power: number;
  phaseRad: number;
  varianceSharePct: number;
}

export interface FourierResult {
  variable: NumericVarKey;
  label: string;
  unit: string;
  harmonics: FourierHarmonic[];
  dominantPeriodQuarters: number;
  seasonalVarianceExplainedPct: number;
  decomposition: Array<{
    quarterLabel: string;
    fractionalYear: number;
    observed: number;
    trend: number;
    seasonal: number;
    residual: number;
    reconstructed: number;
  }>;
}

export interface ErrorMetrics {
  modelName: string;
  description: string;
  mae: number;
  rmse: number;
  pbias: number;
  rSquared: number;
}

export interface TaylorSeriesResult {
  variable: NumericVarKey;
  label: string;
  unit: string;
  expansionCenterYear: number;
  expansionCenterLabel: string;
  taylorCoefficients: number[];
  multivariateFormulaSummary: string;
  metricsComparison: ErrorMetrics[];
  series: Array<{
    quarterLabel: string;
    fractionalYear: number;
    observed: number;
    order1: number;
    order2: number;
    order3: number;
    multivariateTaylor: number;
    fourier: number;
    varFitted: number;
  }>;
}

export interface ProjectionPoint {
  horizonLabel: string;
  sortKey: number;
  value: number;
  lower80: number;
  upper80: number;
  lower95: number;
  upper95: number;
  historicalRef?: number;
}

export interface MultiHorizonProjections {
  variable: NumericVarKey;
  label: string;
  unit: string;
  anchorDate: string;
  days: ProjectionPoint[];
  weeks: ProjectionPoint[];
  months: ProjectionPoint[];
  quarters2060: ProjectionPoint[];
  annual2060: ProjectionPoint[];
  summary2030: number;
  summary2045: number;
  summary2060: number;
  deltaTo2060: number;
}

export interface MLModelEvaluation {
  modelKey: 'gbr' | 'pytorch_mlp' | 'ridge';
  framework: 'scikit-learn' | 'PyTorch';
  modelName: string;
  trainMae: number;
  trainRmse: number;
  trainR2: number;
  testMae: number;
  testRmse: number;
  testPbias: number;
  testR2: number;
}

export interface MLFeatureImportance {
  feature: string;
  importancePct: number;
}

export interface MachineLearningResult {
  variable: NumericVarKey;
  label: string;
  unit: string;
  trainCount: number;
  testCount: number;
  splitQuarterLabel: string;
  models: MLModelEvaluation[];
  featureImportances: MLFeatureImportance[];
  lossCurve: Array<{ epoch: number; trainRmse: number; testRmse: number }>;
  series: Array<{
    quarterLabel: string;
    fractionalYear: number;
    split: 'train' | 'test';
    observed: number;
    gbrPred: number;
    mlpPred: number;
    ridgePred: number;
  }>;
}

export interface SpatialStationNode {
  id: string;
  name: string;
  zoneType: string;
  lat: number;
  lon: number;
  elevationM: number;
  urbanIndex: number;
  baselineValue: number;
  projected2060Value: number;
  anomalyVsRef: number;
  seasonalValues: Record<1 | 2 | 3 | 4, number>;
}

export interface SpatialGridCell {
  row: number;
  col: number;
  lat: number;
  lon: number;
  elevationM: number;
  baselineValue: number;
  projected2060Value: number;
  seasonalValues: Record<1 | 2 | 3 | 4, number>;
}

export interface SpatialAnalysisResult {
  variable: NumericVarKey;
  label: string;
  unit: string;
  bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number };
  gridRows: number;
  gridCols: number;
  stations: SpatialStationNode[];
  grid: SpatialGridCell[];
  moransI: number;
  moransZ: number;
  moransP: number;
  elevationSlopePer100m: number;
  spatialMin: number;
  spatialMax: number;
  spatialSpread: number;
}

export interface AnalysisConfig {
  kurtosisThreshold: number;
  varLag: number;
  taylorOrder: 1 | 2 | 3;
  focusVariable: NumericVarKey;
}

export interface AnalysisPipelineResult {
  config: AnalysisConfig;
  rawRowCount: number;
  cleanedDailyCount: number;
  dateRange: [string, string];
  columnAudit: ColumnAudit[];
  qcChecks: QCCheckResult[];
  kurtosisDailyReports: KurtosisVariableReport[];
  kurtosisQuarterlyReports: KurtosisVariableReport[];
  quarterlyRows: QuarterlyRow[];
  completeQuarterCount: number;
  descriptiveStats: DescriptiveStat[];
  seasonalSummaries: SeasonalSummary[];
  correlations: CorrelationResult;
  anovaByQuarter: Record<NumericVarKey, AnovaResult>;
  anovaByEpoch: Record<NumericVarKey, AnovaResult>;
  scatterPairs: ScatterPairResult[];
  boxPlots: Record<NumericVarKey, BoxPlotGroup[]>;
  trends: Record<NumericVarKey, TrendResult>;
  bayesian: Record<NumericVarKey, BayesianResult>;
  varModel: VarModelResult;
  fourier: Record<NumericVarKey, FourierResult>;
  taylor: Record<NumericVarKey, TaylorSeriesResult>;
  projections: Record<NumericVarKey, MultiHorizonProjections>;
  machineLearning: Record<NumericVarKey, MachineLearningResult>;
  spatial: Record<NumericVarKey, SpatialAnalysisResult>;
}

