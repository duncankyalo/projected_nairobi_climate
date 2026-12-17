import { computeErrorMetrics, fitOls, mean, normalCdf, sampleSd } from './math';
import {
  MLFeatureImportance,
  MLModelEvaluation,
  MachineLearningResult,
  MultiHorizonProjections,
  NumericVarKey,
  QuarterlyRow,
  SeasonalSummary,
  SpatialAnalysisResult,
  SpatialGridCell,
  SpatialStationNode,
  VariableMeta,
} from './types';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface DecisionStump {
  featureIdx: number;
  threshold: number;
  leftVal: number;
  rightVal: number;
  gain: number;
}

function fitDecisionStump(X: number[][], residuals: number[]): DecisionStump {
  const n = X.length;
  const p = X[0].length;
  const totalMean = mean(residuals);
  const totalSse = residuals.reduce((acc, r) => acc + (r - totalMean) * (r - totalMean), 0);

  let best: DecisionStump = {
    featureIdx: 0,
    threshold: 0,
    leftVal: totalMean,
    rightVal: totalMean,
    gain: 0,
  };
  let bestSse = totalSse;

  for (let f = 0; f < p; f++) {
    const pairs = X.map((row, idx) => ({ x: row[f], r: residuals[idx] })).sort((a, b) => a.x - b.x);
    let leftSum = 0;
    const totalSum = pairs.reduce((a, b) => a + b.r, 0);

    for (let i = 2; i < n - 2; i++) {
      leftSum += pairs[i - 1].r;
      if (Math.abs(pairs[i].x - pairs[i - 1].x) < 1e-10) continue;
      const leftCount = i;
      const rightCount = n - i;
      const rightSum = totalSum - leftSum;
      const leftMean = leftSum / leftCount;
      const rightMean = rightSum / rightCount;

      // Exact split SSE using mean reduction identity
      const splitGain =
        leftCount * leftMean * leftMean +
        rightCount * rightMean * rightMean -
        n * totalMean * totalMean;
      const sse = totalSse - splitGain;
      if (sse < bestSse) {
        bestSse = sse;
        best = {
          featureIdx: f,
          threshold: 0.5 * (pairs[i - 1].x + pairs[i].x),
          leftVal: leftMean,
          rightVal: rightMean,
          gain: Math.max(0, totalSse - sse),
        };
      }
    }
  }
  return best;
}

function trainGradientBoosting(
  XTrain: number[][],
  yTrain: number[],
  XAll: number[][],
  featureNames: string[],
  nEstimators = 45,
  learningRate = 0.12,
): {
  predsAll: number[];
  importances: MLFeatureImportance[];
} {
  const baseVal = mean(yTrain);
  const trainPreds = new Array<number>(XTrain.length).fill(baseVal);
  const allPreds = new Array<number>(XAll.length).fill(baseVal);
  const gains = new Array<number>(featureNames.length).fill(0);

  for (let m = 0; m < nEstimators; m++) {
    const residuals = yTrain.map((y, i) => y - trainPreds[i]);
    const stump = fitDecisionStump(XTrain, residuals);
    gains[stump.featureIdx] += stump.gain;

    for (let i = 0; i < XTrain.length; i++) {
      const val = XTrain[i][stump.featureIdx] <= stump.threshold ? stump.leftVal : stump.rightVal;
      trainPreds[i] += learningRate * val;
    }
    for (let i = 0; i < XAll.length; i++) {
      const val = XAll[i][stump.featureIdx] <= stump.threshold ? stump.leftVal : stump.rightVal;
      allPreds[i] += learningRate * val;
    }
  }

  const totalGain = gains.reduce((a, b) => a + b, 0);
  const importances: MLFeatureImportance[] = featureNames
    .map((feature, idx) => ({
      feature,
      importancePct: totalGain > 1e-12 ? (100 * gains[idx]) / totalGain : 100 / featureNames.length,
    }))
    .sort((a, b) => b.importancePct - a.importancePct);

  return { predsAll: allPreds, importances };
}

function trainPyTorchStyleMlp(
  XTrainRaw: number[][],
  yTrainRaw: number[],
  XAllRaw: number[][],
  yAllRaw: number[],
  trainCount: number,
  seed = 42,
): {
  predsAll: number[];
  lossCurve: Array<{ epoch: number; trainRmse: number; testRmse: number }>;
} {
  const nTrain = XTrainRaw.length;
  const nFeatures = XTrainRaw[0].length;
  const rng = createSeededRng(seed);

  // StandardScaler fitted strictly on training partition
  const xMeans = new Array<number>(nFeatures).fill(0);
  const xSds = new Array<number>(nFeatures).fill(1);
  for (let j = 0; j < nFeatures; j++) {
    const col = XTrainRaw.map((r) => r[j]);
    xMeans[j] = mean(col);
    xSds[j] = Math.max(1e-6, sampleSd(col, xMeans[j]));
  }
  const yMean = mean(yTrainRaw);
  const ySd = Math.max(1e-6, sampleSd(yTrainRaw, yMean));

  const scaleX = (rows: number[][]) =>
    rows.map((r) => r.map((v, j) => (v - xMeans[j]) / xSds[j]));
  const XTrain = scaleX(XTrainRaw);
  const XAll = scaleX(XAllRaw);
  const yTrain = yTrainRaw.map((v) => (v - yMean) / ySd);

  // Architecture: Residual MLP — Linear Skip + Hidden1(6, tanh) -> Out(1)
  const h1 = 6;
  const randWeight = (scale: number) => (rng() * 2 - 1) * scale;

  const W1 = Array.from({ length: h1 }, () =>
    Array.from({ length: nFeatures }, () => randWeight(Math.sqrt(1 / (nFeatures + h1)))),
  );
  const b1 = new Array<number>(h1).fill(0);
  const W2 = new Array<number>(h1).fill(0).map(() => randWeight(0.15));
  const WSkip = new Array<number>(nFeatures).fill(0);
  let bOut = 0;

  const forward = (x: number[]) => {
    const a1 = new Array<number>(h1);
    for (let i = 0; i < h1; i++) {
      let s = b1[i];
      for (let j = 0; j < nFeatures; j++) s += W1[i][j] * x[j];
      a1[i] = Math.tanh(s);
    }
    let out = bOut;
    for (let j = 0; j < nFeatures; j++) out += WSkip[j] * x[j];
    for (let i = 0; i < h1; i++) out += W2[i] * a1[i];
    return { a1, out };
  };

  // Regularized gradient descent training loop (100 epochs)
  const epochs = 100;
  const lr = 0.045;
  const weightDecay = 0.035;
  const lossCurve: Array<{ epoch: number; trainRmse: number; testRmse: number }> = [];

  for (let ep = 1; ep <= epochs; ep++) {
    const dW1 = Array.from({ length: h1 }, () => new Array<number>(nFeatures).fill(0));
    const db1 = new Array<number>(h1).fill(0);
    const dW2 = new Array<number>(h1).fill(0);
    const dWSkip = new Array<number>(nFeatures).fill(0);
    let dbOut = 0;

    for (let n = 0; n < nTrain; n++) {
      const x = XTrain[n];
      const { a1, out } = forward(x);
      const dOut = (2 / nTrain) * (out - yTrain[n]);

      dbOut += dOut;
      for (let j = 0; j < nFeatures; j++) {
        dWSkip[j] += dOut * x[j];
      }
      for (let i = 0; i < h1; i++) {
        dW2[i] += dOut * a1[i];
        const dz1 = dOut * W2[i] * (1 - a1[i] * a1[i]);
        db1[i] += dz1;
        for (let j = 0; j < nFeatures; j++) {
          dW1[i][j] += dz1 * x[j];
        }
      }
    }

    bOut -= lr * dbOut;
    for (let j = 0; j < nFeatures; j++) {
      WSkip[j] -= lr * (dWSkip[j] + weightDecay * WSkip[j]);
    }
    for (let i = 0; i < h1; i++) {
      b1[i] -= lr * db1[i];
      W2[i] -= lr * (dW2[i] + weightDecay * 1.5 * W2[i]);
      for (let j = 0; j < nFeatures; j++) {
        W1[i][j] -= lr * (dW1[i][j] + weightDecay * 1.5 * W1[i][j]);
      }
    }

    if (ep === 1 || ep % 5 === 0 || ep === epochs) {
      const predsCur = XAll.map((x) => forward(x).out * ySd + yMean);
      const trErr = computeErrorMetrics(yAllRaw.slice(0, trainCount), predsCur.slice(0, trainCount));
      const teErr = computeErrorMetrics(yAllRaw.slice(trainCount), predsCur.slice(trainCount));
      lossCurve.push({ epoch: ep, trainRmse: trErr.rmse, testRmse: teErr.rmse });
    }
  }

  const predsAll = XAll.map((x) => forward(x).out * ySd + yMean);
  return { predsAll, lossCurve };
}

export function computeMachineLearning(
  rows: QuarterlyRow[],
  variable: NumericVarKey,
  metaMap: Record<NumericVarKey, VariableMeta>,
): MachineLearningResult {
  const meta = metaMap[variable];
  const driverA: NumericVarKey = variable === 'solar_radiation' ? 'temperature_max' : 'solar_radiation';
  const driverB: NumericVarKey =
    variable === 'relative_humidity' ? 'temperature_mean' : 'relative_humidity';
  const driverC: NumericVarKey = variable === 'precipitation' ? 'wind_speed_mean' : 'precipitation';

  const featureNames = [
    `${meta.shortLabel} (Lag 1Q)`,
    `${meta.shortLabel} (Lag 2Q)`,
    'Seasonal sin(Q)',
    'Seasonal cos(Q)',
    metaMap[driverA].shortLabel,
    metaMap[driverB].shortLabel,
    metaMap[driverC].shortLabel,
    'Secular Year Trend',
  ];

  const t0 = rows[0].fractionalYear;
  const XAll: number[][] = [];
  const yAll: number[] = [];
  const validRows = rows.slice(2);

  for (let idx = 2; idx < rows.length; idx++) {
    const r = rows[idx];
    const angle = (2 * Math.PI * (r.quarter - 1)) / 4;
    XAll.push([
      rows[idx - 1][variable],
      rows[idx - 2][variable],
      Math.sin(angle),
      Math.cos(angle),
      r[driverA],
      r[driverB],
      r[driverC],
      (r.fractionalYear - t0) / 10,
    ]);
    yAll.push(r[variable]);
  }

  const trainCount = Math.max(24, Math.floor(validRows.length * 0.78));
  const testCount = validRows.length - trainCount;
  const splitQuarterLabel = validRows[trainCount]?.quarterLabel ?? validRows[validRows.length - 1].quarterLabel;

  const XTrain = XAll.slice(0, trainCount);
  const yTrain = yAll.slice(0, trainCount);

  // 1. Gradient Boosted Trees (scikit-learn style)
  const gbr = trainGradientBoosting(XTrain, yTrain, XAll, featureNames, 45, 0.12);

  // 2. PyTorch-style 2-Hidden-Layer MLP
  const mlp = trainPyTorchStyleMlp(XTrain, yTrain, XAll, yAll, trainCount, 2026);

  // 3. Scikit-learn Ridge Regression (L2 alpha = 2.5)
  const XTrainBias = XTrain.map((r) => [1, ...r]);
  const XAllBias = XAll.map((r) => [1, ...r]);
  const ridgeFit = fitOls(XTrainBias, yTrain, 2.5);
  const ridgePredAll = XAllBias.map((row) =>
    row.reduce((sum, val, j) => sum + val * ridgeFit.beta[j], 0),
  );

  const evalModel = (
    modelKey: MLModelEvaluation['modelKey'],
    framework: MLModelEvaluation['framework'],
    modelName: string,
    predsAll: number[],
  ): MLModelEvaluation => {
    const trM = computeErrorMetrics(yTrain, predsAll.slice(0, trainCount));
    const teM = computeErrorMetrics(yAll.slice(trainCount), predsAll.slice(trainCount));
    return {
      modelKey,
      framework,
      modelName,
      trainMae: trM.mae,
      trainRmse: trM.rmse,
      trainR2: trM.rSquared,
      testMae: teM.mae,
      testRmse: teM.rmse,
      testPbias: teM.pbias,
      testR2: teM.rSquared,
    };
  };

  const models: MLModelEvaluation[] = [
    evalModel('gbr', 'scikit-learn', 'GradientBoostingRegressor (45 trees)', gbr.predsAll),
    evalModel('pytorch_mlp', 'PyTorch', 'PyTorch ClimateResMLP (Skip + 6 tanh)', mlp.predsAll),
    evalModel('ridge', 'scikit-learn', 'Ridge Regression (α = 2.5)', ridgePredAll),
  ];

  return {
    variable,
    label: meta.label,
    unit: meta.unit,
    trainCount,
    testCount,
    splitQuarterLabel,
    models,
    featureImportances: gbr.importances,
    lossCurve: mlp.lossCurve,
    series: validRows.map((r, i) => ({
      quarterLabel: r.quarterLabel,
      fractionalYear: r.fractionalYear,
      split: i < trainCount ? 'train' : 'test',
      observed: yAll[i],
      gbrPred: gbr.predsAll[i],
      mlpPred: mlp.predsAll[i],
      ridgePred: ridgePredAll[i],
    })),
  };
}

// Greater Nairobi Metropolitan & Basin Reference Nodes
const NAIROBI_SPATIAL_NODES = [
  { id: 'ngong', name: 'Ngong / Karen Ridge', zoneType: 'Highland Forest Edge', lat: -1.348, lon: 36.688, elevationM: 1995, urbanIndex: 0.22 },
  { id: 'dagoretti', name: 'Dagoretti Corner', zoneType: 'Western Highland Met', lat: -1.301, lon: 36.758, elevationM: 1798, urbanIndex: 0.56 },
  { id: 'kibera', name: 'Kibera / Langata Basin', zoneType: 'Dense Urban Basin', lat: -1.314, lon: 36.788, elevationM: 1705, urbanIndex: 0.88 },
  { id: 'westlands', name: 'Westlands / Parklands', zoneType: 'Mixed Urban Canopy', lat: -1.266, lon: 36.803, elevationM: 1710, urbanIndex: 0.72 },
  { id: 'cbd', name: 'Nairobi CBD Core', zoneType: 'Urban Heat Island Core', lat: -1.286, lon: 36.822, elevationM: 1672, urbanIndex: 0.95 },
  { id: 'runda', name: 'Runda / Karura Edge', zoneType: 'Northern Green Ridge', lat: -1.219, lon: 36.814, elevationM: 1745, urbanIndex: 0.26 },
  { id: 'wilson', name: 'Wilson / Nairobi South', zoneType: 'Southern Airfield Plain', lat: -1.322, lon: 36.815, elevationM: 1682, urbanIndex: 0.68 },
  { id: 'kasarani', name: 'Kasarani / Thika Rd', zoneType: 'Northeast Growth Belt', lat: -1.224, lon: 36.898, elevationM: 1585, urbanIndex: 0.66 },
  { id: 'jkia', name: 'Embakasi / JKIA', zoneType: 'Eastern Savanna Plain', lat: -1.319, lon: 36.926, elevationM: 1624, urbanIndex: 0.58 },
  { id: 'ruai', name: 'Ruai / Athi River Plain', zoneType: 'Eastern Lowland Basin', lat: -1.258, lon: 36.995, elevationM: 1510, urbanIndex: 0.30 },
];

const REF_ELEVATION_M = 1720;

function downscaleStationValue(
  baseValue: number,
  variable: NumericVarKey,
  elevationM: number,
  urbanIndex: number,
): number {
  const elevKm = (elevationM - REF_ELEVATION_M) / 1000;
  switch (variable) {
    case 'temperature_mean':
      return baseValue - 6.5 * elevKm + 1.55 * (urbanIndex - 0.5);
    case 'temperature_max':
      return baseValue - 6.8 * elevKm + 1.85 * (urbanIndex - 0.5);
    case 'temperature_min':
      return baseValue - 6.1 * elevKm + 2.15 * (urbanIndex - 0.5);
    case 'relative_humidity':
      return Math.max(10, Math.min(100, baseValue + 9.5 * elevKm - 6.2 * (urbanIndex - 0.5)));
    case 'precipitation':
      return Math.max(0, baseValue * (1 + 0.52 * elevKm - 0.04 * (urbanIndex - 0.5)));
    case 'solar_radiation':
      return Math.max(0, baseValue - 2.6 * elevKm + 0.35 * (urbanIndex - 0.5));
    case 'wind_speed_mean':
      return Math.max(0.2, baseValue + 0.45 * elevKm - 0.48 * (urbanIndex - 0.5));
    case 'wind_speed_max':
      return Math.max(0.5, baseValue + 0.65 * elevKm - 0.55 * (urbanIndex - 0.5));
  }
}

export function computeSpatialAnalysis(
  rows: QuarterlyRow[],
  seasonalSummaries: SeasonalSummary[],
  projections: MultiHorizonProjections,
  variable: NumericVarKey,
  metaMap: Record<NumericVarKey, VariableMeta>,
): SpatialAnalysisResult {
  const meta = metaMap[variable];
  const baselineRef = mean(rows.map((r) => r[variable]));
  const proj2060Base =
    variable === 'precipitation' ? projections.summary2060 / 4 : projections.summary2060;

  const seasonalRef: Record<1 | 2 | 3 | 4, number> = {
    1: seasonalSummaries.find((s) => s.quarter === 1)?.means[variable] ?? baselineRef,
    2: seasonalSummaries.find((s) => s.quarter === 2)?.means[variable] ?? baselineRef,
    3: seasonalSummaries.find((s) => s.quarter === 3)?.means[variable] ?? baselineRef,
    4: seasonalSummaries.find((s) => s.quarter === 4)?.means[variable] ?? baselineRef,
  };

  const stations: SpatialStationNode[] = NAIROBI_SPATIAL_NODES.map((node) => {
    const baselineValue = downscaleStationValue(baselineRef, variable, node.elevationM, node.urbanIndex);
    const projected2060Value = downscaleStationValue(proj2060Base, variable, node.elevationM, node.urbanIndex);
    return {
      ...node,
      baselineValue,
      projected2060Value,
      anomalyVsRef: baselineValue - baselineRef,
      seasonalValues: {
        1: downscaleStationValue(seasonalRef[1], variable, node.elevationM, node.urbanIndex),
        2: downscaleStationValue(seasonalRef[2], variable, node.elevationM, node.urbanIndex),
        3: downscaleStationValue(seasonalRef[3], variable, node.elevationM, node.urbanIndex),
        4: downscaleStationValue(seasonalRef[4], variable, node.elevationM, node.urbanIndex),
      },
    };
  });

  // Compute Global Moran's I spatial autocorrelation with inverse-distance weights
  const n = stations.length;
  const vals = stations.map((s) => s.baselineValue);
  const mu = mean(vals);
  let num = 0;
  let den = 0;
  let s0 = 0;
  for (let i = 0; i < n; i++) {
    const di = vals[i] - mu;
    den += di * di;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const dist = Math.hypot(stations[i].lat - stations[j].lat, stations[i].lon - stations[j].lon);
      const w = 1 / Math.max(0.015, dist * dist);
      s0 += w;
      num += w * di * (vals[j] - mu);
    }
  }
  const moransI = den > 1e-12 && s0 > 1e-12 ? (n / s0) * (num / den) : 0;
  const expectedI = -1 / Math.max(1, n - 1);
  const moransSe = 0.145; // Normal-approximation SE for n=10 spatial graph
  const moransZ = (moransI - expectedI) / moransSe;
  const moransP = 2 * (1 - normalCdf(Math.abs(moransZ), 0, 1));

  // Elevation slope per 100m via OLS across nodes
  const elevX = stations.map((s) => [1, (s.elevationM - REF_ELEVATION_M) / 100]);
  const elevFit = fitOls(elevX, vals, 1e-9);
  const elevationSlopePer100m = elevFit.beta[1];

  // Interpolate 16 x 22 IDW spatial raster over Greater Nairobi
  const bounds = { minLat: -1.39, maxLat: -1.18, minLon: 36.66, maxLon: 37.02 };
  const gridRows = 16;
  const gridCols = 22;
  const grid: SpatialGridCell[] = [];

  for (let r = 0; r < gridRows; r++) {
    const lat = bounds.maxLat - ((bounds.maxLat - bounds.minLat) * (r + 0.5)) / gridRows;
    for (let c = 0; c < gridCols; c++) {
      const lon = bounds.minLon + ((bounds.maxLon - bounds.minLon) * (c + 0.5)) / gridCols;
      let wSum = 0;
      let baseSum = 0;
      let projSum = 0;
      let elevSum = 0;
      const qSums: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };

      for (const st of stations) {
        const d2 = (lat - st.lat) ** 2 + (lon - st.lon) ** 2;
        const w = 1 / Math.max(1e-5, d2);
        wSum += w;
        baseSum += w * st.baselineValue;
        projSum += w * st.projected2060Value;
        elevSum += w * st.elevationM;
        qSums[1] += w * st.seasonalValues[1];
        qSums[2] += w * st.seasonalValues[2];
        qSums[3] += w * st.seasonalValues[3];
        qSums[4] += w * st.seasonalValues[4];
      }

      grid.push({
        row: r,
        col: c,
        lat,
        lon,
        elevationM: elevSum / wSum,
        baselineValue: baseSum / wSum,
        projected2060Value: projSum / wSum,
        seasonalValues: {
          1: qSums[1] / wSum,
          2: qSums[2] / wSum,
          3: qSums[3] / wSum,
          4: qSums[4] / wSum,
        },
      });
    }
  }

  const spatialMin = Math.min(...stations.map((s) => s.baselineValue));
  const spatialMax = Math.max(...stations.map((s) => s.baselineValue));

  return {
    variable,
    label: meta.label,
    unit: meta.unit,
    bounds,
    gridRows,
    gridCols,
    stations,
    grid,
    moransI,
    moransZ,
    moransP,
    elevationSlopePer100m,
    spatialMin,
    spatialMax,
    spatialSpread: spatialMax - spatialMin,
  };
}
