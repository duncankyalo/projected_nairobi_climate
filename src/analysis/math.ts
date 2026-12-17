export function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i];
  return sum / arr.length;
}

export function sampleSd(arr: number[], mu?: number): number {
  if (arr.length < 2) return 0;
  const m = mu ?? mean(arr);
  let ss = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - m;
    ss += d * d;
  }
  return Math.sqrt(ss / (arr.length - 1));
}

export function popSd(arr: number[], mu?: number): number {
  if (arr.length === 0) return 0;
  const m = mu ?? mean(arr);
  let ss = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - m;
    ss += d * d;
  }
  return Math.sqrt(ss / arr.length);
}

export function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function moments(arr: number[]): {
  mean: number;
  sd: number;
  skewness: number;
  excessKurtosis: number;
} {
  const n = arr.length;
  if (n < 3) {
    const m = mean(arr);
    return { mean: m, sd: sampleSd(arr, m), skewness: 0, excessKurtosis: 0 };
  }
  const m = mean(arr);
  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  for (let i = 0; i < n; i++) {
    const d = arr[i] - m;
    const d2 = d * d;
    m2 += d2;
    m3 += d2 * d;
    m4 += d2 * d2;
  }
  m2 /= n;
  m3 /= n;
  m4 /= n;
  const psd = Math.sqrt(m2);
  if (psd < 1e-12) {
    return { mean: m, sd: 0, skewness: 0, excessKurtosis: 0 };
  }
  const skewness = m3 / Math.pow(psd, 3);
  const excessKurtosis = m4 / Math.pow(psd, 4) - 3;
  return {
    mean: m,
    sd: sampleSd(arr, m),
    skewness,
    excessKurtosis,
  };
}

export function pearsonR(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 3) return 0;
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  return den < 1e-12 ? 0 : Math.max(-1, Math.min(1, num / den));
}

function rankArray(arr: number[]): number[] {
  const indexed = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(arr.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) {
      j++;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].i] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

export function spearmanRho(x: number[], y: number[]): number {
  if (x.length < 3) return 0;
  return pearsonR(rankArray(x), rankArray(y));
}

// Lanczos log-gamma for exact Beta / F / t p-values
function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  z -= 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (z + i);
  }
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

export function regularizedBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function fDistributionPValue(fStat: number, df1: number, df2: number): number {
  if (!Number.isFinite(fStat) || fStat <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * fStat);
  return Math.max(0, Math.min(1, regularizedBeta(x, df2 / 2, df1 / 2)));
}

export function tDistributionTwoTailedP(tStat: number, df: number): number {
  if (!Number.isFinite(tStat) || df <= 0) return 1;
  const x = df / (df + tStat * tStat);
  return Math.max(0, Math.min(1, regularizedBeta(x, df / 2, 0.5)));
}

export function normalPdf(x: number, mu = 0, sigma = 1): number {
  if (sigma <= 0) return 0;
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

export function erf(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

export function normalCdf(x: number, mu = 0, sigma = 1): number {
  if (sigma <= 0) return x >= mu ? 1 : 0;
  return 0.5 * (1 + erf((x - mu) / (sigma * Math.SQRT2)));
}

export function solveLinearSystem(A: number[][], b: number[], ridge = 1e-8): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row.map((v, j) => (i === j ? v + ridge : v)), b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = row;
      }
    }
    if (maxRow !== col) {
      const tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;
    }
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) continue;
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot;
      for (let k = col; k <= n; k++) {
        M[row][k] -= factor * M[col][k];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    x[i] = Math.abs(M[i][i]) > 1e-12 ? sum / M[i][i] : 0;
  }
  return x;
}

export function invertMatrix(A: number[][], ridge = 1e-8): number[][] {
  const n = A.length;
  const aug = A.map((row, i) => {
    const out = new Array<number>(2 * n).fill(0);
    for (let j = 0; j < n; j++) out[j] = i === j ? row[j] + ridge : row[j];
    out[n + i] = 1;
    return out;
  });

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(aug[row][col]) > Math.abs(aug[maxRow][col])) maxRow = row;
    }
    [aug[col], aug[maxRow]] = [aug[maxRow], aug[col]];
    const pivot = aug[col][col];
    if (Math.abs(pivot) < 1e-12) continue;
    for (let j = 0; j < 2 * n; j++) aug[col][j] /= pivot;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = aug[row][col];
      for (let j = 0; j < 2 * n; j++) aug[row][j] -= factor * aug[col][j];
    }
  }

  return aug.map((row) => row.slice(n));
}

export function fitOls(
  X: number[][],
  y: number[],
  ridge = 1e-8,
): {
  beta: number[];
  predictions: number[];
  residuals: number[];
  rSquared: number;
  adjRSquared: number;
  rmse: number;
  mae: number;
  pbias: number;
  seBeta: number[];
} {
  const n = y.length;
  const p = X[0]?.length ?? 0;
  const XtX: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const Xty = new Array<number>(p).fill(0);

  for (let i = 0; i < n; i++) {
    const row = X[i];
    for (let j = 0; j < p; j++) {
      Xty[j] += row[j] * y[i];
      for (let k = j; k < p; k++) {
        XtX[j][k] += row[j] * row[k];
      }
    }
  }
  for (let j = 0; j < p; j++) {
    for (let k = 0; k < j; k++) {
      XtX[j][k] = XtX[k][j];
    }
  }

  const beta = solveLinearSystem(XtX, Xty, ridge);
  const invXtX = invertMatrix(XtX, ridge);
  const predictions = new Array<number>(n);
  const residuals = new Array<number>(n);
  const yMean = mean(y);
  let sse = 0;
  let sst = 0;
  let absErr = 0;
  let sumDiff = 0;
  let sumObs = 0;

  for (let i = 0; i < n; i++) {
    let pred = 0;
    for (let j = 0; j < p; j++) pred += X[i][j] * beta[j];
    predictions[i] = pred;
    const err = pred - y[i];
    residuals[i] = -err;
    sse += err * err;
    sst += (y[i] - yMean) * (y[i] - yMean);
    absErr += Math.abs(err);
    sumDiff += pred - y[i];
    sumObs += y[i];
  }

  const df = Math.max(1, n - p);
  const sigma2 = sse / df;
  const seBeta = invXtX.map((row, j) => Math.sqrt(Math.max(0, sigma2 * row[j])));
  const rSquared = sst > 1e-12 ? Math.max(0, 1 - sse / sst) : 0;
  const adjRSquared = n > p + 1 ? 1 - ((1 - rSquared) * (n - 1)) / (n - p - 1) : rSquared;
  const rmse = Math.sqrt(sse / Math.max(1, n));
  const mae = absErr / Math.max(1, n);
  const pbias = Math.abs(sumObs) > 1e-12 ? (100 * sumDiff) / sumObs : 0;

  return {
    beta,
    predictions,
    residuals,
    rSquared,
    adjRSquared,
    rmse,
    mae,
    pbias,
    seBeta,
  };
}

export function computeErrorMetrics(
  observed: number[],
  predicted: number[],
): { mae: number; rmse: number; pbias: number; rSquared: number } {
  const n = Math.min(observed.length, predicted.length);
  if (n === 0) return { mae: 0, rmse: 0, pbias: 0, rSquared: 0 };
  const obsMean = mean(observed.slice(0, n));
  let absSum = 0;
  let sqSum = 0;
  let diffSum = 0;
  let obsSum = 0;
  let sst = 0;

  for (let i = 0; i < n; i++) {
    const o = observed[i];
    const p = predicted[i];
    const d = p - o;
    absSum += Math.abs(d);
    sqSum += d * d;
    diffSum += d;
    obsSum += o;
    sst += (o - obsMean) * (o - obsMean);
  }
  const mae = absSum / n;
  const rmse = Math.sqrt(sqSum / n);
  const pbias = Math.abs(obsSum) > 1e-12 ? (100 * diffSum) / obsSum : 0;
  const rSquared = sst > 1e-12 ? Math.max(0, 1 - sqSum / sst) : 0;
  return { mae, rmse, pbias, rSquared };
}

export function mannKendallTest(
  x: number[],
  y: number[],
): { z: number; pValue: number; sensSlope: number } {
  const n = y.length;
  if (n < 4) return { z: 0, pValue: 1, sensSlope: 0 };

  let s = 0;
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 1; j < n; j++) {
      const dy = y[j] - y[i];
      if (dy > 0) s += 1;
      else if (dy < 0) s -= 1;
      const dx = x[j] - x[i];
      if (Math.abs(dx) > 1e-9) {
        slopes.push(dy / dx);
      }
    }
  }
  slopes.sort((a, b) => a - b);
  const sensSlope = quantileSorted(slopes, 0.5);

  const varS = (n * (n - 1) * (2 * n + 5)) / 18;
  let z = 0;
  if (s > 0) z = (s - 1) / Math.sqrt(varS);
  else if (s < 0) z = (s + 1) / Math.sqrt(varS);

  const pValue = 2 * (1 - normalCdf(Math.abs(z), 0, 1));
  return { z, pValue: Math.max(0, Math.min(1, pValue)), sensSlope };
}
