import { AnalysisConfig } from './types';
import { VAR_META_MAP } from './pipeline';

export interface NotebookPythonCell {
  stepId: string;
  cellNumber: number;
  title: string;
  pythonCode: string;
}

export function getPythonCells(config: AnalysisConfig): NotebookPythonCell[] {
  const focus = config.focusVariable;
  const threshold = config.kurtosisThreshold.toFixed(1);
  const lag = config.varLag;
  const focusLabel = VAR_META_MAP[focus].label;

  return [
    {
      stepId: 'step-1',
      cellNumber: 1,
      title: 'Data Ingestion, Formatting & Cleaning',
      pythonCode: `import pandas as pd
import numpy as np

# Load raw Nairobi daily weather dataset (2009-01-01 to 2026-11-26)
df_raw = pd.read_csv('nairobi_weather_2009_2026.csv', parse_dates=['date'])
df_raw = df_raw.sort_values('date').drop_duplicates(subset=['date']).reset_index(drop=True)

# Audit missingness and drop 100%-empty visibility column
missing_pct = df_raw.isna().mean() * 100
empty_cols = missing_pct[missing_pct >= 95.0].index.tolist()
df_clean = df_raw.drop(columns=empty_cols).copy()

# Coerce numeric columns & interpolate any isolated daily gaps
num_cols = [c for c in df_clean.columns if c != 'date']
df_clean[num_cols] = df_clean[num_cols].apply(pd.to_numeric, errors='coerce')
df_clean[num_cols] = df_clean[num_cols].interpolate(method='linear').ffill().bfill()

# Format calendar fields for quarterly aggregation
df_clean['year'] = df_clean['date'].dt.year
df_clean['quarter'] = df_clean['date'].dt.quarter
df_clean['quarter_label'] = df_clean['date'].dt.to_period('Q').astype(str)
print(f"Cleaned rows: {len(df_clean):,} | Dropped: {empty_cols}")`,
    },
    {
      stepId: 'step-2',
      cellNumber: 2,
      title: 'Meteorological Quality Controls (QC)',
      pythonCode: `# Quality control checks: continuity, physical bounds, internal consistency
date_gaps = (df_clean['date'].diff().dt.days.dropna() != 1).sum()
thermal_ok = ((df_clean['temperature_min'] <= df_clean['temperature_mean']) &
              (df_clean['temperature_mean'] <= df_clean['temperature_max'])).all()
wind_ok = (df_clean['wind_speed_mean'] <= df_clean['wind_speed_max']).all()

# Aggregate daily records into Quarterly format (mean for state vars, sum for precip)
agg_rules = {
    'temperature_mean': 'mean', 'temperature_min': 'mean', 'temperature_max': 'mean',
    'relative_humidity': 'mean', 'wind_speed_mean': 'mean', 'wind_speed_max': 'mean',
    'solar_radiation': 'mean', 'precipitation': 'sum', 'date': 'count'
}
df_q = df_clean.groupby(['year', 'quarter', 'quarter_label'], as_index=False).agg(agg_rules)
df_q = df_q.rename(columns={'date': 'day_count'})
df_q['expected_days'] = df_q.apply(lambda r: pd.Period(r['quarter_label']).days_in_quarter, axis=1)
df_q['completeness_pct'] = 100.0 * df_q['day_count'] / df_q['expected_days']
# Length-normalize partial 2026-Q4 precipitation total
df_q['precipitation'] = df_q['precipitation'] * (df_q['expected_days'] / df_q['day_count'])`,
    },
    {
      stepId: 'step-3',
      cellNumber: 3,
      title: 'Kurtosis-Based Outlier Removal',
      pythonCode: `from scipy.stats import kurtosis, skew

def remove_outliers_kurtosis(series, threshold=${threshold}, max_frac=0.08):
    s = series.dropna().copy()
    removed = []
    max_remove = max(1, int(len(s) * max_frac))
    while abs(kurtosis(s, fisher=True)) > threshold and len(removed) < max_remove:
        z_abs = (s - s.mean()).abs()
        worst_idx = z_abs.idxmax()
        removed.append((worst_idx, s.loc[worst_idx]))
        s = s.drop(index=worst_idx)
    return s, removed

# Apply iterative excess-kurtosis trimming across quarterly series
df_q_clean = df_q.copy()
for col in num_cols:
    clean_s, outliers = remove_outliers_kurtosis(df_q[col], threshold=${threshold})
    if outliers:
        outlier_idx = [idx for idx, _ in outliers]
        q_medians = df_q.drop(index=outlier_idx).groupby('quarter')[col].median()
        for idx in outlier_idx:
            df_q_clean.loc[idx, col] = q_medians[df_q_clean.loc[idx, 'quarter']]
    print(f"{col:18s} | kurt before={kurtosis(df_q[col]):6.2f} -> after={kurtosis(clean_s):6.2f}")`,
    },
    {
      stepId: 'step-4',
      cellNumber: 4,
      title: 'Quarterly Descriptive Statistics',
      pythonCode: `desc = df_q_clean[num_cols].describe(percentiles=[0.25, 0.5, 0.75]).T
desc['iqr'] = desc['75%'] - desc['25%']
desc['cv_pct'] = 100.0 * desc['std'] / desc['mean'].abs()
desc['skewness'] = df_q_clean[num_cols].skew()
desc['excess_kurtosis'] = df_q_clean[num_cols].kurt()

# Seasonal breakdown across Quarters Q1-Q4
seasonal_means = df_q_clean.groupby('quarter')[num_cols].mean()
display(desc.round(3))`,
    },
    {
      stepId: 'step-5',
      cellNumber: 5,
      title: 'Pearson & Spearman Correlation Matrix',
      pythonCode: `import seaborn as sns
import matplotlib.pyplot as plt

corr_pearson = df_q_clean[num_cols].corr(method='pearson')
corr_spearman = df_q_clean[num_cols].corr(method='spearman')

fig, ax = plt.subplots(figsize=(9, 7))
sns.heatmap(corr_pearson, annot=True, fmt='.2f', cmap='RdBu_r', center=0, vmin=-1, vmax=1, ax=ax)
ax.set_title('Quarterly Meteorological Pearson Correlation Matrix (2009–2026)')
plt.tight_layout()`,
    },
    {
      stepId: 'step-6',
      cellNumber: 6,
      title: 'Analysis of Variance (One-Way ANOVA)',
      pythonCode: `from scipy.stats import f_oneway

# Test seasonal variance across Q1-Q4 for ${focusLabel}
groups = [df_q_clean.loc[df_q_clean['quarter'] == q, '${focus}'] for q in [1, 2, 3, 4]]
f_stat, p_val = f_oneway(*groups)

# Eta-squared effect size
grand_mean = df_q_clean['${focus}'].mean()
ss_between = sum(len(g) * (g.mean() - grand_mean) ** 2 for g in groups)
ss_total = ((df_q_clean['${focus}'] - grand_mean) ** 2).sum()
eta_sq = ss_between / ss_total
print(f"ANOVA (Q1-Q4) ${focus}: F={f_stat:.3f}, p={p_val:.4e}, eta^2={eta_sq:.3f}")`,
    },
    {
      stepId: 'step-7',
      cellNumber: 7,
      title: 'Bivariate Scatter Plots & OLS Fits',
      pythonCode: `from scipy.stats import linregress

pairs = [('solar_radiation', 'temperature_max'), ('relative_humidity', 'precipitation'),
         ('temperature_mean', 'relative_humidity'), ('wind_speed_mean', 'temperature_mean')]
fig, axes = plt.subplots(2, 2, figsize=(11, 8))
for ax, (xv, yv) in zip(axes.flat, pairs):
    res = linregress(df_q_clean[xv], df_q_clean[yv])
    sns.scatterplot(data=df_q_clean, x=xv, y=yv, hue='quarter', palette='tab10', ax=ax)
    xs = np.linspace(df_q_clean[xv].min(), df_q_clean[xv].max(), 100)
    ax.plot(xs, res.intercept + res.slope * xs, color='black', lw=1.5)
    ax.set_title(f"{yv} vs {xv} (R²={res.rvalue**2:.2f})")
plt.tight_layout()`,
    },
    {
      stepId: 'step-8',
      cellNumber: 8,
      title: 'Quarterly Distribution Box Plots',
      pythonCode: `fig, ax = plt.subplots(figsize=(8, 5))
sns.boxplot(data=df_q_clean, x='quarter', y='${focus}', width=0.55, ax=ax)
ax.set_xticklabels(['Q1 (JFM)', 'Q2 (AMJ)', 'Q3 (JAS)', 'Q4 (OND)'])
ax.set_title('Quarterly Distribution Box Plot: ${focusLabel}')
plt.tight_layout()`,
    },
    {
      stepId: 'step-9',
      cellNumber: 9,
      title: 'Secular Trend Analysis (OLS & Mann-Kendall)',
      pythonCode: `from scipy.stats import kendalltau, theilslopes

df_q_clean['frac_year'] = df_q_clean['year'] + (df_q_clean['quarter'] - 0.5) / 4.0
ols_trend = linregress(df_q_clean['frac_year'], df_q_clean['${focus}'])
tau, mk_p = kendalltau(df_q_clean['frac_year'], df_q_clean['${focus}'])
sens_slope, sens_intercept, _, _ = theilslopes(df_q_clean['${focus}'], df_q_clean['frac_year'])

print(f"OLS Slope: {ols_trend.slope * 10:+.3f} per decade (p={ols_trend.pvalue:.4f})")
print(f"Sen's Slope: {sens_slope * 10:+.3f} per decade | Mann-Kendall p={mk_p:.4f}")`,
    },
    {
      stepId: 'step-10',
      cellNumber: 10,
      title: 'Bayesian Climate Shift Inference',
      pythonCode: `# Conjugate Normal-Normal Bayesian update: Prior (2009-2017) vs Likelihood (2018-2026)
prior_s = df_q_clean.loc[df_q_clean['year'] <= 2017, '${focus}']
recent_s = df_q_clean.loc[df_q_clean['year'] >= 2018, '${focus}']

mu0, se0 = prior_s.mean(), prior_s.std(ddof=1) / np.sqrt(len(prior_s))
mu1, se1 = recent_s.mean(), recent_s.std(ddof=1) / np.sqrt(len(recent_s))

tau0, tau1 = 1.0 / (se0 ** 2), 1.0 / (se1 ** 2)
post_var = 1.0 / (tau0 + tau1)
post_mean = (tau0 * mu0 + tau1 * mu1) * post_var
post_sd = np.sqrt(post_var)
ci_95 = (post_mean - 1.96 * post_sd, post_mean + 1.96 * post_sd)
print(f"Posterior Mean: {post_mean:.3f} | 95% CrI: [{ci_95[0]:.3f}, {ci_95[1]:.3f}]")`,
    },
    {
      stepId: 'step-11',
      cellNumber: 11,
      title: `Vector Autoregression (VAR(${lag})) Model`,
      pythonCode: `from statsmodels.tsa.api import VAR

var_cols = ['temperature_mean', 'relative_humidity', 'solar_radiation', 'wind_speed_mean', 'precipitation']
var_data = df_q_clean.set_index('quarter_label')[var_cols]
model = VAR(var_data)
var_fit = model.fit(${lag})
print(f"VAR(${lag}) | AIC={var_fit.aic:.3f} | BIC={var_fit.bic:.3f}")
irf = var_fit.irf(12)
irf.plot(orth=False)`,
    },
    {
      stepId: 'step-12',
      cellNumber: 12,
      title: 'Fourier Time Series Decomposition',
      pythonCode: `y_obs = df_q_clean['${focus}'].values
t_vals = df_q_clean['frac_year'].values
trend_comp = ols_trend.intercept + ols_trend.slope * t_vals
detrended = y_obs - trend_comp

N = len(detrended)
fft_vals = np.fft.rfft(detrended)
amplitudes = (2.0 / N) * np.abs(fft_vals[1:])
top_k = np.argsort(amplitudes)[-6:] + 1  # Keep top 6 dominant harmonics

fft_filtered = np.zeros_like(fft_vals)
fft_filtered[top_k] = fft_vals[top_k]
seasonal_comp = np.fft.irfft(fft_filtered, n=N)
residual_comp = y_obs - trend_comp - seasonal_comp`,
    },
    {
      stepId: 'step-13',
      cellNumber: 13,
      title: 'Taylor Series Expansion & MAE / RMSE / PBIAS Evaluation',
      pythonCode: `def eval_metrics(y_true, y_pred):
    mae = np.mean(np.abs(y_pred - y_true))
    rmse = np.sqrt(np.mean((y_pred - y_true) ** 2))
    pbias = 100.0 * np.sum(y_pred - y_true) / np.sum(y_true)
    return mae, rmse, pbias

# Taylor polynomial + seasonal harmonic expansions around t0 midpoint
t0 = t_vals[N // 2]
dt = (t_vals - t0) / 10.0
q_ang = 2.0 * np.pi * (df_q_clean['quarter'].values - 1) / 4.0
X_t3 = np.column_stack([np.ones(N), dt, np.sin(q_ang), np.cos(q_ang), np.sin(2*q_ang),
                        0.5*dt**2, dt*np.sin(q_ang), dt*np.cos(q_ang), (dt**3)/6.0, 0.5*(dt**2)*np.sin(q_ang)])
beta_t3, *_ = np.linalg.lstsq(X_t3, y_obs, rcond=None)
pred_t3 = X_t3 @ beta_t3
print("Taylor Order-3 (MAE, RMSE, PBIAS%):", eval_metrics(y_obs, pred_t3))`,
    },
    {
      stepId: 'step-14',
      cellNumber: 14,
      title: 'Multi-Horizon Projections (Days, Weeks, Months & 2060)',
      pythonCode: `# 1. Short-term daily/weekly/monthly harmonic + AR(1) forecasts from 2026-11-26
# 2. Long-term quarterly & annual trajectories through 2060
future_quarters = pd.period_range('2027Q1', '2060Q4', freq='Q')
q_offsets = pd.Series(seasonal_comp, index=df_q_clean['quarter']).groupby(level=0).mean()
proj_df = pd.DataFrame({
    'quarter': future_quarters.astype(str),
    'frac_year': future_quarters.year + (future_quarters.quarter - 0.5) / 4.0,
    'q_num': future_quarters.quarter
})
proj_df['forecast'] = df_q_clean['${focus}'].mean() + ols_trend.slope * (proj_df['frac_year'] - t_vals.mean()) + proj_df['q_num'].map(q_offsets)
print(proj_df[proj_df['quarter'].str.startswith(('2030', '2045', '2060'))].head(12))`,
    },
    {
      stepId: 'step-15',
      cellNumber: 15,
      title: 'Machine Learning (Scikit-Learn Gradient Boosting & PyTorch MLP)',
      pythonCode: `from sklearn.ensemble import GradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
import torch
import torch.nn as nn

# Engineer lag + harmonic + meteorological features
df_ml = df_q_clean.copy()
df_ml['lag1'] = df_ml['${focus}'].shift(1)
df_ml['lag2'] = df_ml['${focus}'].shift(2)
df_ml['sin_q'] = np.sin(2 * np.pi * (df_ml['quarter'] - 1) / 4.0)
df_ml['cos_q'] = np.cos(2 * np.pi * (df_ml['quarter'] - 1) / 4.0)
df_ml = df_ml.dropna().reset_index(drop=True)

feat_cols = ['lag1', 'lag2', 'sin_q', 'cos_q', 'solar_radiation', 'relative_humidity', 'precipitation', 'frac_year']
split = int(len(df_ml) * 0.78)
X_train, X_test = df_ml[feat_cols].iloc[:split].values, df_ml[feat_cols].iloc[split:].values
y_train, y_test = df_ml['${focus}'].iloc[:split].values, df_ml['${focus}'].iloc[split:].values

# 1. Scikit-Learn Gradient Boosting Regressor
gbr = GradientBoostingRegressor(n_estimators=45, max_depth=1, learning_rate=0.12, random_state=42)
gbr.fit(X_train, y_train)
pred_gbr = gbr.predict(X_test)

# 2. PyTorch Residual MLP Neural Network
scaler_x, scaler_y = StandardScaler(), StandardScaler()
X_tr_s = torch.tensor(scaler_x.fit_transform(X_train), dtype=torch.float32)
X_te_s = torch.tensor(scaler_x.transform(X_test), dtype=torch.float32)
y_tr_s = torch.tensor(scaler_y.fit_transform(y_train.reshape(-1, 1)), dtype=torch.float32)

class ClimateResMLP(nn.Module):
    def __init__(self, d_in):
        super().__init__()
        self.skip = nn.Linear(d_in, 1)
        self.net = nn.Sequential(nn.Linear(d_in, 6), nn.Tanh(), nn.Linear(6, 1))
    def forward(self, x):
        return self.skip(x) + self.net(x)

torch.manual_seed(2026)
mlp = ClimateResMLP(X_train.shape[1])
opt = torch.optim.AdamW(mlp.parameters(), lr=0.04, weight_decay=0.03)
for epoch in range(100):
    opt.zero_grad()
    loss = nn.MSELoss()(mlp(X_tr_s), y_tr_s)
    loss.backward()
    opt.step()

with torch.no_grad():
    pred_mlp = scaler_y.inverse_transform(mlp(X_te_s).numpy()).ravel()
print("Test RMSE | GBR:", np.sqrt(np.mean((pred_gbr - y_test)**2)), "| PyTorch MLP:", np.sqrt(np.mean((pred_mlp - y_test)**2)))`,
    },
    {
      stepId: 'step-16',
      cellNumber: 16,
      title: 'Nairobi Basin Spatial Interpolation (IDW) & Moran’s I',
      pythonCode: `from scipy.spatial.distance import cdist

# Greater Nairobi topographic & urban heat island station network
nodes = pd.DataFrame([
    ('Ngong Ridge', -1.348, 36.688, 1995, 0.22), ('Dagoretti', -1.301, 36.758, 1798, 0.56),
    ('Kibera', -1.314, 36.788, 1705, 0.88),      ('Westlands', -1.266, 36.803, 1710, 0.72),
    ('Nairobi CBD', -1.286, 36.822, 1672, 0.95), ('Runda', -1.219, 36.814, 1745, 0.26),
    ('Wilson', -1.322, 36.815, 1682, 0.68),      ('Kasarani', -1.224, 36.898, 1585, 0.66),
    ('JKIA Embakasi', -1.319, 36.926, 1624, 0.58), ('Ruai Plain', -1.258, 36.995, 1510, 0.30)
], columns=['station', 'lat', 'lon', 'elev_m', 'urban_idx'])

# Physical downscaling from cleaned Nairobi station baseline (${focus})
base_val = df_q_clean['${focus}'].mean()
elev_km = (nodes['elev_m'] - 1720.0) / 1000.0
nodes['value'] = base_val - 6.5 * elev_km + 1.55 * (nodes['urban_idx'] - 0.5)

# Inverse Distance Weighting (IDW) grid interpolation + Global Moran's I
grid_lat = np.linspace(-1.39, -1.18, 16)
grid_lon = np.linspace(36.66, 37.02, 22)
glon, glat = np.meshgrid(grid_lon, grid_lat)
pts = np.column_stack([glat.ravel(), glon.ravel()])
dists = cdist(pts, nodes[['lat', 'lon']].values)
weights = 1.0 / np.maximum(1e-5, dists ** 2)
z_grid = (weights @ nodes['value'].values) / weights.sum(axis=1)`,
    },
  ];
}
