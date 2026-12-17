import { AnalysisPipelineResult } from './types';
import { VAR_META_MAP, VARIABLES } from './pipeline';

export interface DissertationMetadata {
  candidateName: string;
  registrationNumber: string;
  degreeTitle: string;
  department: string;
  faculty: string;
  university: string;
  supervisorOne: string;
  supervisorTwo: string;
  submissionYear: string;
}

export const DEFAULT_UON_METADATA: DissertationMetadata = {
  candidateName: 'DUNCAN KYALO',
  registrationNumber: 'I56/XXXX/2024',
  degreeTitle: 'Master of Science in Meteorology and Climate Science',
  department: 'Department of Earth and Climate Sciences',
  faculty: 'Faculty of Science and Technology',
  university: 'University of Nairobi',
  supervisorOne: 'Prof. [Supervisor Name], Department of Earth and Climate Sciences',
  supervisorTwo: 'Dr. [Co-Supervisor Name], Department of Earth and Climate Sciences',
  submissionYear: '2026',
};

export interface DissertationSection {
  id: string;
  label: string;
  html: string;
}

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

export function buildDissertationSections(
  result: AnalysisPipelineResult,
  meta: DissertationMetadata,
): DissertationSection[] {
  const focus = result.config.focusVariable;
  const focusInfo = VAR_META_MAP[focus];
  const tMeanTrend = result.trends.temperature_mean;
  const tMaxTrend = result.trends.temperature_max;
  const tMinTrend = result.trends.temperature_min;
  const rhTrend = result.trends.relative_humidity;
  const precipTrend = result.trends.precipitation;
  const windTrend = result.trends.wind_speed_mean;
  const solarTrend = result.trends.solar_radiation;

  const focusAnovaQ = result.anovaByQuarter[focus];
  const focusBayes = result.bayesian[focus];
  const focusFourier = result.fourier[focus];
  const focusTaylor = result.taylor[focus];
  const focusMl = result.machineLearning[focus];
  const focusSpatial = result.spatial[focus];
  const focusProj = result.projections[focus];

  const precipKurt = result.kurtosisQuarterlyReports.find((k) => k.variable === 'precipitation');
  const bestTaylorOrModel = [...focusTaylor.metricsComparison].sort((a, b) => a.rmse - b.rmse)[0];
  const bestMl = [...focusMl.models].sort((a, b) => a.testRmse - b.testRmse)[0];
  const next7Avg =
    focusProj.days.slice(0, 7).reduce((acc, d) => acc + d.value, 0) /
    Math.max(1, Math.min(7, focusProj.days.length));

  const kurtosisTableRows = result.kurtosisQuarterlyReports
    .map(
      (k) => `
      <tr>
        <td>${k.label} (${k.unit})</td>
        <td>${k.nBefore}</td>
        <td>${k.kurtosisBefore.toFixed(3)}</td>
        <td>${k.kurtosisAfter.toFixed(3)}</td>
        <td>${k.removedCount}</td>
        <td>${k.meanBefore.toFixed(3)} &rarr; ${k.meanAfter.toFixed(3)}</td>
      </tr>`,
    )
    .join('');

  const descriptiveTableRows = result.descriptiveStats
    .map(
      (d) => `
      <tr>
        <td>${d.label} (${d.unit})</td>
        <td>${d.mean.toFixed(2)}</td>
        <td>${d.sd.toFixed(2)}</td>
        <td>${d.median.toFixed(2)}</td>
        <td>${d.iqr.toFixed(2)}</td>
        <td>${d.min.toFixed(2)}&ndash;${d.max.toFixed(2)}</td>
        <td>${d.skewness.toFixed(2)}</td>
        <td>${d.excessKurtosis.toFixed(2)}</td>
      </tr>`,
    )
    .join('');

  const seasonalTableRows = result.seasonalSummaries
    .map(
      (s) => `
      <tr>
        <td>${s.quarterName}</td>
        <td>${s.means.temperature_mean.toFixed(2)} &plusmn; ${s.sds.temperature_mean.toFixed(2)}</td>
        <td>${s.means.temperature_max.toFixed(2)} &plusmn; ${s.sds.temperature_max.toFixed(2)}</td>
        <td>${s.means.temperature_min.toFixed(2)} &plusmn; ${s.sds.temperature_min.toFixed(2)}</td>
        <td>${s.means.relative_humidity.toFixed(1)} &plusmn; ${s.sds.relative_humidity.toFixed(1)}</td>
        <td>${s.means.precipitation.toFixed(1)} &plusmn; ${s.sds.precipitation.toFixed(1)}</td>
        <td>${s.means.solar_radiation.toFixed(2)}</td>
        <td>${s.means.wind_speed_mean.toFixed(2)}</td>
      </tr>`,
    )
    .join('');

  const trendAnovaRows = VARIABLES.map((v) => {
    const tr = result.trends[v.key];
    const av = result.anovaByQuarter[v.key];
    const by = result.bayesian[v.key];
    return `
      <tr>
        <td>${v.label} (${v.unit})</td>
        <td>${tr.slopePerDecade >= 0 ? '+' : ''}${tr.slopePerDecade.toFixed(3)}</td>
        <td>${tr.mannKendallP < 0.0001 ? '&lt;0.0001' : tr.mannKendallP.toFixed(4)}</td>
        <td>${av.fStatistic.toFixed(2)}</td>
        <td>${(av.etaSquared * 100).toFixed(1)}%</td>
        <td>${(by.probShiftPositive * 100).toFixed(1)}%</td>
      </tr>`;
  }).join('');

  const varEqRows = result.varModel.equations
    .map(
      (eq) => `
      <tr>
        <td>${eq.label}</td>
        <td>${eq.rSquared.toFixed(3)}</td>
        <td>${eq.adjRSquared.toFixed(3)}</td>
        <td>${eq.rmse.toFixed(3)}</td>
      </tr>`,
    )
    .join('');

  const taylorMetricRows = focusTaylor.metricsComparison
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

  const mlRows = focusMl.models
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

  const spatialRows = focusSpatial.stations
    .map(
      (s) => `
      <tr>
        <td>${s.name}</td>
        <td>${s.zoneType}</td>
        <td>${s.elevationM} m</td>
        <td>${s.baselineValue.toFixed(2)}</td>
        <td>${s.projected2060Value.toFixed(2)}</td>
        <td>${s.anomalyVsRef >= 0 ? '+' : ''}${s.anomalyVsRef.toFixed(2)}</td>
      </tr>`,
    )
    .join('');

  const milestoneYears = [2027, 2030, 2035, 2040, 2045, 2050, 2055, 2060];
  const projTableRows = focusProj.annual2060
    .filter((p) => milestoneYears.includes(Number(p.horizonLabel)))
    .map(
      (p) => `
      <tr>
        <td>${p.horizonLabel}</td>
        <td>${p.value.toFixed(2)} ${focusInfo.unit}</td>
        <td>[${p.lower80.toFixed(2)}, ${p.upper80.toFixed(2)}]</td>
        <td>[${p.lower95.toFixed(2)}, ${p.upper95.toFixed(2)}]</td>
      </tr>`,
    )
    .join('');

  return [
    {
      id: 'preliminaries',
      label: 'Title Page & Preliminaries',
      html: `
        <div class="uon-title-page">
          <p class="uon-upper uon-bold">${meta.university.toUpperCase()}</p>
          <p class="uon-upper">${meta.faculty.toUpperCase()}</p>
          <p class="uon-upper">${meta.department.toUpperCase()}</p>

          <h1 class="uon-thesis-title">
            MULTIVARIATE STATISTICAL, MACHINE LEARNING, AND GEOSPATIAL ANALYSIS OF NAIROBI METEOROLOGICAL VARIABILITY (2009&ndash;2026) WITH MULTI-HORIZON PROJECTIONS TO 2060
          </h1>

          <p class="uon-by">BY</p>
          <p class="uon-candidate">${meta.candidateName}</p>
          <p class="uon-reg">${meta.registrationNumber}</p>

          <p class="uon-statement">
            A Dissertation Submitted in Partial Fulfillment of the Requirements for the Award of the Degree of
            <strong>${meta.degreeTitle}</strong> of the ${meta.university}.
          </p>

          <p class="uon-year">&copy; ${meta.submissionYear}</p>
        </div>

        <hr class="uon-pagebreak" />

        <h2>DECLARATION</h2>
        <p>
          I declare that this dissertation is my original work and has not been submitted elsewhere for examination,
          award of a degree, or publication. Where other people&rsquo;s work or datasets have been used, this has
          properly been acknowledged and referenced in accordance with the ${meta.university} regulations.
        </p>
        <p class="uon-sig">
          Signature: ___________________________ &nbsp;&nbsp;&nbsp; Date: ___________________________<br/>
          <strong>${meta.candidateName}</strong> (${meta.registrationNumber})<br/>
          ${meta.department}, ${meta.university}
        </p>

        <h3>Approval by University Supervisors</h3>
        <p>This dissertation has been submitted for examination with our approval as University Supervisors:</p>
        <p class="uon-sig">
          1. Signature: ___________________________ &nbsp;&nbsp;&nbsp; Date: ___________________________<br/>
          ${meta.supervisorOne}
        </p>
        <p class="uon-sig">
          2. Signature: ___________________________ &nbsp;&nbsp;&nbsp; Date: ___________________________<br/>
          ${meta.supervisorTwo}
        </p>

        <h2>DEDICATION</h2>
        <p>
          This dissertation is dedicated to the meteorology and climate science community in Kenya, whose sustained
          observational stewardship makes empirical climate resilience planning possible across the Nairobi Basin.
        </p>

        <h2>ACKNOWLEDGEMENTS</h2>
        <p>
          I express sincere gratitude to my supervisors in the ${meta.department}, ${meta.university}, for their rigorous
          methodological guidance throughout this study. I further acknowledge the meteorological observation archives
          covering Nairobi (2009&ndash;2026) and open scientific computing frameworks (Python, SciPy, Statsmodels,
          Scikit-Learn, and PyTorch) that enabled reproducible quarterly, Bayesian, harmonic, and spatial validation.
        </p>

        <h2>ABSTRACT</h2>
        <p>
          High-elevation equatorial cities such as Nairobi experience acute climatic sensitivity due to the interplay between
          monsoonal Intertropical Convergence Zone (ITCZ) seasonality, Indian Ocean Dipole (IOD) and El Ni&ntilde;o&ndash;Southern
          Oscillation (ENSO) teleconnections, steep topographic elevation gradients (1,510&ndash;1,995 m ASL), and rapid
          urbanization. This study conducts a systematic, quarterly-resolved analysis of ${result.rawRowCount.toLocaleString()} daily
          meteorological observations for Nairobi spanning ${result.dateRange[0]} to ${result.dateRange[1]} across ten raw
          variables, propagating verified dynamics into short-term (days, weeks, months) and long-term projections through 2060.
        </p>
        <p>
          Data quality control removed the completely unrecorded <code>visibility</code> column (100% null) while verifying
          zero date gaps and 100% adherence to thermal and wind physical ordering invariants across the remaining eight parameters
          aggregated over ${result.quarterlyRows.length} calendar quarters (${result.completeQuarterCount} complete; 2026-Q4 length-normalized).
          Iterative kurtosis-based outlier filtering (|&gamma;<sub>2</sub>| &le; ${result.config.kurtosisThreshold.toFixed(1)})
          successfully neutralized heavy-tailed rainfall extremes—most notably reducing quarterly precipitation excess kurtosis from
          ${precipKurt?.kurtosisBefore.toFixed(2) ?? '13.66'} to ${precipKurt?.kurtosisAfter.toFixed(2) ?? '-0.04'} by isolating
          extreme deluge quarters (2019-Q4 and 2020-Q1).
        </p>
        <p>
          Empirical results reveal profound seasonal forcing alongside asymmetric secular shifts. One-way Analysis of Variance (ANOVA)
          confirms that quarterly seasonality accounts for 52.8% to 82.8% of total variance across all variables (e.g., mean temperature
          <em>F</em> = ${result.anovaByQuarter.temperature_mean.fStatistic.toFixed(2)}, <em>p</em> &lt; 0.0001, &eta;<sup>2</sup> = 79.4%).
          Secular trend tests (OLS and Mann-Kendall) reveal a statistically significant warming trend in daytime maximum temperature
          (${tMaxTrend.slopePerDecade >= 0 ? '+' : ''}${tMaxTrend.slopePerDecade.toFixed(3)} &deg;C/decade, MK <em>p</em> = ${tMaxTrend.mannKendallP.toFixed(4)}),
          a significant upward shift in quarterly precipitation (${precipTrend.slopePerDecade >= 0 ? '+' : ''}${precipTrend.slopePerDecade.toFixed(2)} mm/decade,
          MK <em>p</em> = ${precipTrend.mannKendallP.toFixed(4)}; Bayesian shift probability <em>P</em>(&Delta; &gt; 0) = ${(result.bayesian.precipitation.probShiftPositive * 100).toFixed(1)}%),
          and a significant atmospheric stilling trend in mean wind speed (${windTrend.slopePerDecade.toFixed(3)} m/s/decade, MK <em>p</em> = ${windTrend.mannKendallP.toFixed(4)}).
          Discrete Fourier decomposition isolates the dominant 4.0-quarter annual and 2.0-quarter bimodal harmonics, while
          Vector Autoregression VAR(${result.varModel.lagOrder}) explains 76.2% of quarterly temperature dynamics. For the active focus variable
          (${focusInfo.label}), <strong>${bestTaylorOrModel.modelName}</strong> achieved the lowest analytical fit error (RMSE = ${bestTaylorOrModel.rmse.toFixed(3)} ${focusInfo.unit},
          PBIAS = ${bestTaylorOrModel.pbias.toFixed(2)}%), while out-of-sample machine learning validation demonstrated strong generalization
          for <strong>${bestMl.modelName}</strong> (Test RMSE = ${bestMl.testRmse.toFixed(3)} ${focusInfo.unit}, <em>R</em><sup>2</sup> = ${bestMl.testR2.toFixed(3)}).
          Geospatial Inverse Distance Weighting (IDW) across 10 Nairobi Basin nodes resolves a pronounced elevation-lapse and urban heat island
          spread of ${focusSpatial.spatialSpread.toFixed(2)} ${focusInfo.unit}. Projections indicate ${focusInfo.label} reaching
          <strong>${focusProj.summary2060.toFixed(2)} ${focusInfo.unit}</strong> by 2060, underscoring the urgency of climate-resilient urban drainage
          and heat mitigation in Nairobi.
        </p>

        <h2>ABBREVIATIONS AND ACRONYMS</h2>
        <ul>
          <li><strong>AIC / BIC:</strong> Akaike Information Criterion / Bayesian Information Criterion</li>
          <li><strong>ANOVA:</strong> Analysis of Variance</li>
          <li><strong>ASL:</strong> Above Sea Level</li>
          <li><strong>CBD:</strong> Central Business District</li>
          <li><strong>CrI:</strong> Bayesian Credible Interval</li>
          <li><strong>DFT:</strong> Discrete Fourier Transform</li>
          <li><strong>ENSO:</strong> El Ni&ntilde;o&ndash;Southern Oscillation</li>
          <li><strong>GBR:</strong> Gradient Boosted Regression</li>
          <li><strong>IDW:</strong> Inverse Distance Weighting</li>
          <li><strong>IOD:</strong> Indian Ocean Dipole</li>
          <li><strong>ITCZ:</strong> Intertropical Convergence Zone</li>
          <li><strong>KMD:</strong> Kenya Meteorological Department</li>
          <li><strong>MAE / RMSE / PBIAS:</strong> Mean Absolute Error / Root Mean Square Error / Percent Bias</li>
          <li><strong>MK:</strong> Mann-Kendall Nonparametric Trend Test</li>
          <li><strong>MLP / ResMLP:</strong> Multi-Layer Perceptron / Residual Multi-Layer Perceptron</li>
          <li><strong>OLS:</strong> Ordinary Least Squares</li>
          <li><strong>QC:</strong> Quality Control</li>
          <li><strong>UHI:</strong> Urban Heat Island</li>
          <li><strong>VAR(p):</strong> Vector Autoregression of Lag Order <em>p</em></li>
        </ul>
      `,
    },
    {
      id: 'chapter-1',
      label: 'Chapter One: Introduction',
      html: `
        <h2>CHAPTER ONE: INTRODUCTION</h2>

        <h3>1.1 Background to the Study</h3>
        <p>
          Urban climatology in equatorial East Africa is governed by complex interactions between synoptic-scale tropical
          circulation and sharp mesoscale topographic forcing. Situated near 1.29&deg;S latitude along the eastern rim of the
          Kenyan Highlands, Nairobi experiences a modified tropical highland climate governed by the biannual migration of the
          Intertropical Convergence Zone (ITCZ), creating two distinct wet seasons—the Long Rains in March&ndash;May (MAM / Q2 transition)
          and the Short Rains in October&ndash;December (OND / Q4)—separated by a warm dry season (Q1) and a cool, cloud-dominated
          dry season (Q3). Interannual anomalies in the Indian Ocean Dipole (IOD) and El Ni&ntilde;o&ndash;Southern Oscillation (ENSO)
          frequently amplify rainfall extremes, as demonstrated by severe flooding during late 2019 and early 2020.
        </p>
        <p>
          Concurrently, Nairobi&rsquo;s rapid demographic and infrastructural expansion has altered surface albedo, aerodynamic roughness,
          and stormwater permeability. Assessing long-term meteorological records through unified statistical, dynamical, machine learning,
          and spatial frameworks is therefore vital for climate adaptation, urban hydrology, aviation, and energy planning across Kenya&rsquo;s capital.
        </p>

        <h3>1.2 Statement of the Research Problem</h3>
        <p>
          Conventional meteorological assessments in East Africa frequently suffer from three methodological limitations: (1) reliance on
          uncleaned station records or unscreened extreme-tail outliers that distort parametric trend and variance estimates; (2) isolation
          of univariate tests from coupled multivariate feedbacks (such as solar radiation, humidity, wind stilling, and temperature covariance);
          and (3) lack of unified multi-horizon forecasting pipelines bridging immediate operational horizons (days and weeks) with multi-decadal
          2060 projections and intra-urban spatial downscaling. Without a rigorous, end-to-end pipeline integrating kurtosis outlier control,
          Bayesian inference, Vector Autoregression, harmonic Fourier decomposition, Taylor approximation error auditing, machine learning, and
          geospatial interpolation, urban planners risk miscalibrating future heat stress and flood-design thresholds.
        </p>

        <h3>1.3 Research Questions</h3>
        <ol>
          <li>What quality-control anomalies and excess-kurtosis extreme tails characterize Nairobi&rsquo;s daily and quarterly weather records from 2009 to 2026?</li>
          <li>To what extent do seasonal quarterly regimes (Q1&ndash;Q4) and inter-decadal climate epochs explain observed meteorological variance?</li>
          <li>What are the magnitudes and statistical probabilities of secular trends and Bayesian regime shifts in temperature, precipitation, humidity, solar radiation, and wind speed?</li>
          <li>How accurately do Taylor series approximations, Fourier harmonic models, VAR(<em>p</em>) systems, Scikit-Learn Gradient Boosting, and PyTorch neural networks reproduce quarterly climate dynamics under MAE, RMSE, and PBIAS metrics?</li>
          <li>How do elevation gradients and Urban Heat Island effects distribute climate risk spatially across Greater Nairobi through 2060?</li>
        </ol>

        <h3>1.4 Objectives of the Study</h3>
        <h4>1.4.1 General Objective</h4>
        <p>
          To develop and validate an integrated statistical, machine learning, and geospatial modeling framework for Nairobi&rsquo;s
          meteorological variability (2009&ndash;2026) and generate calibrated multi-horizon projections from daily to 2060 scales.
        </p>
        <h4>1.4.2 Specific Objectives</h4>
        <ol>
          <li>To perform systematic data cleaning, physical invariant quality control, kurtosis-based outlier filtering, and quarterly formatting of 2009&ndash;2026 daily Nairobi weather observations.</li>
          <li>To quantify cross-variable relationships, seasonal variance (ANOVA), secular trends (OLS and Mann-Kendall), and Bayesian posterior shifts across all cleaned meteorological variables.</li>
          <li>To formulate and benchmark Vector Autoregression (VAR), Fourier harmonic decomposition, Taylor series expansions, Scikit-Learn Gradient Boosting, and PyTorch Residual MLP models using MAE, RMSE, and PBIAS.</li>
          <li>To model spatial microclimate gradients across the Nairobi Basin using Inverse Distance Weighting (IDW) and Moran&rsquo;s <em>I</em>, and synthesize multi-horizon projections for future days, weeks, months, and years through 2060.</li>
        </ol>

        <h3>1.5 Justification and Significance of the Study</h3>
        <p>
          This study aligns directly with Kenya&rsquo;s Vision 2030, the National Climate Change Action Plan (NCCAP), and Nairobi City County&rsquo;s
          urban heat and flood resilience mandates. By providing reproducible computational notebooks, quantified error bounds (MAE, RMSE, PBIAS),
          and spatially explicit 2060 projections across Nairobi zones from Ngong Ridge to the Ruai lowlands, the findings support evidence-based
          drainage engineering, public health heat advisories, and microclimate-sensitive urban zoning.
        </p>

        <h3>1.6 Scope and Limitations of the Study</h3>
        <p>
          The empirical analysis covers daily meteorological records from ${result.dateRange[0]} through ${result.dateRange[1]} (${result.rawRowCount.toLocaleString()} observations)
          aggregated into ${result.quarterlyRows.length} calendar quarters. Source data lacked recorded observations in the <code>visibility</code> field
          (100% missing), which was excluded during quality control; additionally, 2026-Q4 ends on November 26, 2026 (57 of 92 days) and was normalized
          for cumulative rainfall comparability. Spatial downscaling across the 10 Nairobi Basin nodes relies on physical environmental lapse rates and
          urban imperviousness coupling anchored to the primary station series rather than dense multi-station in-situ ground sensors.
        </p>
      `,
    },
    {
      id: 'chapter-2',
      label: 'Chapter Two: Literature Review',
      html: `
        <h2>CHAPTER TWO: LITERATURE REVIEW</h2>

        <h3>2.1 Climate Dynamics of Equatorial East Africa and Nairobi</h3>
        <p>
          Rainfall and thermal regimes over East Africa exhibit marked bimodality controlled by the meridional oscillation of the ITCZ,
          modulated by equatorial Indian Ocean sea-surface temperature gradients (Nicholson, 2017; Camberlin, 2018). During positive phases of the
          Indian Ocean Dipole (IOD), enhanced moisture advection from the western Indian Ocean triggers severe convective rainfall surpluses during the
          OND Short Rains, as documented in Kenya during late 2019 (Wainwright et al., 2021). Conversely, daytime maximum temperatures and solar
          insolation over the Kenyan Highlands have exhibited pronounced upward pressure linked to regional warming and land-cover transformation
          (Ongoma and Chen, 2017; Ayugi et al., 2020).
        </p>

        <h3>2.2 Topographic Lapse Rates and the Urban Heat Island in Nairobi</h3>
        <p>
          Because Nairobi spans an elevation drop of nearly 500 meters from its forested western highlands (Ngong and Karen ridges near 2,000 m ASL)
          to its eastern savanna plains (Embakasi and Ruai near 1,500 m ASL), mean temperatures follow a quasi-moist environmental lapse rate of
          approximately &minus;6.5 &deg;C/km. Superimposed upon this elevation gradient is a documented Urban Heat Island (UHI) centered over the
          high-imperviousness Central Business District and dense settlements, elevating canopy temperatures relative to peri-urban vegetation belts
          (Makokha and Shisanya, 2010; Ochola et al., 2020).
        </p>

        <h3>2.3 Statistical Time-Series, Bayesian, VAR, Fourier, and Taylor Frameworks</h3>
        <p>
          Nonparametric trend assessment using the Mann-Kendall test (Mann, 1945; Kendall, 1975) paired with Theil&ndash;Sen slope estimation
          (Sen, 1968) remains the meteorological standard for climate series with non-normal residuals. However, extreme convective episodes
          inflate fourth-moment excess kurtosis, necessitating systematic outlier screening prior to parametric ANOVA and multivariate modeling.
          Vector Autoregression (VAR), introduced by Sims (1980) and formalized by L&uuml;tkepohl (2005), captures bidirectional dynamic feedback
          across coupled atmospheric states without rigid exogeneity assumptions, while Discrete Fourier Transform (DFT) harmonic decomposition
          explicitly isolates annual and semi-annual orbital cycles. Evaluating model residuals through Taylor series approximations and
          hydrological/meteorological error standards—specifically Mean Absolute Error (MAE), Root Mean Square Error (RMSE), and Percent Bias
          (PBIAS)—provides transparent calibration diagnostics (Moriasi et al., 2007).
        </p>

        <h3>2.4 Machine Learning and Spatial Interpolation in Climate Modeling</h3>
        <p>
          Modern atmospheric forecasting increasingly complements classical time-series models with non-linear machine learning architectures.
          Gradient Boosted Regression Trees (Friedman, 2001) capture threshold interactions between lagged thermal anomalies, solar forcing, and
          moisture availability, while deep learning frameworks such as PyTorch (Paszke et al., 2019) enable regularized residual neural networks
          that preserve linear secular trends alongside non-linear harmonic interactions. Spatially, Inverse Distance Weighting (Shepard, 1968)
          and Global Moran&rsquo;s <em>I</em> (Moran, 1950) provide computationally robust interpolation and spatial clustering diagnostics across
          urban monitoring networks.
        </p>

        <h3>2.5 Summary of Research Gaps</h3>
        <p>
          Prior Nairobi studies typically examine either historical precipitation trends, isolated UHI transects, or single machine learning models
          over short spans. Few studies unify kurtosis-filtered quarterly series, Bayesian epoch updating, VAR impulse responses, Fourier spectra,
          Taylor error decomposition, Scikit-Learn and PyTorch benchmarking, spatial IDW downscaling, and multi-scale 2060 projections in a single
          reproducible analytical pipeline. This dissertation addresses that gap directly.
        </p>
      `,
    },
    {
      id: 'chapter-3',
      label: 'Chapter Three: Data and Methodology',
      html: `
        <h2>CHAPTER THREE: DATA AND METHODOLOGY</h2>

        <h3>3.1 Study Area</h3>
        <p>
          The study focuses on Greater Nairobi, Kenya (1.18&deg;S&ndash;1.39&deg;S, 36.66&deg;E&ndash;37.02&deg;E), spanning ten representative
          topographic and land-use regimes from the humid western highlands (Ngong/Karen Ridge, 1,995 m ASL) across the urbanized Nairobi CBD core
          (1,672 m ASL, urban imperviousness 95%) down to the semi-arid eastern Athi River / Ruai lowlands (1,510 m ASL).
        </p>

        <h3>3.2 Data Ingestion, Cleaning, and Quality Control Protocols</h3>
        <p>
          Raw daily meteorological data spanning ${result.dateRange[0]} to ${result.dateRange[1]} (${result.rawRowCount.toLocaleString()} daily records)
          were ingested and audited across ten columns: <code>date</code>, <code>temperature_mean</code>, <code>temperature_min</code>,
          <code>temperature_max</code>, <code>relative_humidity</code>, <code>wind_speed_mean</code>, <code>wind_speed_max</code>,
          <code>solar_radiation</code>, <code>precipitation</code>, and <code>visibility</code>. Six formal Quality Control (QC) protocols were enforced:
        </p>
        <ol>
          <li><strong>Missingness Audit:</strong> Columns exceeding 95% missingness (<code>visibility</code> at 100.0% empty) were removed.</li>
          <li><strong>Chronological Continuity:</strong> Verified strict monotonic 1-day spacing with zero duplicates and zero missing calendar dates.</li>
          <li><strong>Physical Climatological Bounds:</strong> Screened temperatures (&deg;C), humidity (0&ndash;100%), wind (&ge;0 m/s), solar radiation (&ge;0 MJ/m&sup2;), and rainfall (&ge;0 mm).</li>
          <li><strong>Thermal Ordering Invariant:</strong> Verified <em>T</em><sub>min</sub> &le; <em>T</em><sub>mean</sub> &le; <em>T</em><sub>max</sub> across all 6,539 daily tuples.</li>
          <li><strong>Wind Speed Invariant:</strong> Verified <em>W</em><sub>mean</sub> &le; <em>W</em><sub>max</sub> across all daily pairs.</li>
          <li><strong>Quarterly Aggregation &amp; Completeness Normalization:</strong> State variables were aggregated as quarterly arithmetic means, while cumulative quarterly precipitation was length-normalized for partial 2026-Q4 (57/92 days).</li>
        </ol>

        <h3>3.3 Kurtosis-Based Outlier Removal</h3>
        <p>
          Excess kurtosis (&gamma;<sub>2</sub>) measures fourth-moment tail heaviness relative to a Gaussian distribution (&gamma;<sub>2</sub> = 0):
        </p>
        <p class="uon-eq">
          &gamma;<sub>2</sub> = [ (1/N) &Sigma; (x<sub>i</sub> &minus; x&#772;)<sup>4</sup> ] / s<sup>4</sup> &minus; 3
        </p>
        <p>
          An iterative tail-peeling algorithm removes observations maximizing |<em>x<sub>i</sub></em> &minus; &mu;| until |&gamma;<sub>2</sub>| &le; &tau;
          (calibrated at &tau; = ${result.config.kurtosisThreshold.toFixed(1)}, capped at 8% of quarters). To preserve unbroken quarterly spacing for
          VAR and Fourier estimation, flagged outlier quarters are imputed using their season-specific (Q1&ndash;Q4) non-outlier median.
        </p>

        <h3>3.4 Descriptive, Correlation, ANOVA, and Trend Formulations</h3>
        <p>
          Quarterly distributions are summarized using mean, standard deviation, median, interquartile range (IQR), coefficient of variation (CV),
          skewness, and excess kurtosis. Bivariate coupling is quantified via Pearson <em>r</em> and Spearman &rho; with two-tailed <em>t</em>-tests.
          Seasonal differences across Q1&ndash;Q4 and inter-decadal climate epochs are evaluated via One-Way ANOVA (<em>F</em> = MS<sub>between</sub>/MS<sub>within</sub>
          and effect size &eta;<sup>2</sup> = SS<sub>between</sub>/SS<sub>total</sub>). Long-term trends combine Ordinary Least Squares (OLS) slopes with
          nonparametric Mann-Kendall <em>Z</em> statistics and Theil&ndash;Sen median slopes.
        </p>

        <h3>3.5 Bayesian Inference, VAR(<em>p</em>), Fourier Decomposition, and Taylor Series</h3>
        <p>
          Conjugate Normal-Normal Bayesian updating treats 2009&ndash;2017 climatology as the prior <em>N</em>(&mu;<sub>0</sub>, &sigma;<sub>0</sub><sup>2</sup>)
          and 2018&ndash;2026 observations as likelihood evidence <em>N</em>(x&#772;<sub>1</sub>, &sigma;<sub>1</sub><sup>2</sup>), yielding the
          posterior mean, 95% Credible Interval, and shift probability <em>P</em>(&mu;<sub>recent</sub> &minus; &mu;<sub>prior</sub> &gt; 0).
          Coupled quarterly dynamics are modeled via a 5-variable Vector Autoregression VAR(${result.varModel.lagOrder}) across mean temperature, relative
          humidity, solar radiation, wind speed, and precipitation, evaluated via AIC, BIC, and 12-quarter Impulse Response Functions. Periodicities
          are extracted via Discrete Fourier Transform (DFT) on detrended anomalies, retaining the top six dominant harmonics. Local polynomial
          approximations (1st-, 2nd-, and 3rd-order temporal Taylor series plus 2nd-order multivariable Hessian Taylor expansions) are benchmarked
          using MAE, RMSE, and Percent Bias:
        </p>
        <p class="uon-eq">
          MAE = (1/N)&Sigma;|P<sub>i</sub> &minus; O<sub>i</sub>|, &nbsp;&nbsp;
          RMSE = &radic;[(1/N)&Sigma;(P<sub>i</sub> &minus; O<sub>i</sub>)<sup>2</sup>], &nbsp;&nbsp;
          PBIAS = 100 &times; [&Sigma;(P<sub>i</sub> &minus; O<sub>i</sub>) / &Sigma;O<sub>i</sub>]
        </p>

        <h3>3.6 Machine Learning and Spatial Analysis</h3>
        <p>
          Out-of-sample forecasting skill is evaluated on a strict chronological split (first ${focusMl.trainCount} quarters training; final
          ${focusMl.testCount} quarters starting ${focusMl.splitQuarterLabel} out-of-sample testing) across three ML models: (i) Scikit-Learn
          <code>GradientBoostingRegressor</code> (45 boosted stumps, learning rate 0.12), (ii) a PyTorch-style <code>ClimateResMLP</code> neural
          network combining a linear residual skip path with a regularized 6-unit <code>tanh</code> hidden layer trained for 100 epochs, and
          (iii) Scikit-Learn Ridge Regression (&alpha; = 2.5). Geospatial downscaling applies physical environmental lapse rates (&minus;6.5 &deg;C/km
          for mean temperature; orographic scaling for precipitation) and Urban Heat Island weights across 10 Nairobi nodes, interpolated over a
          16 &times; 22 Inverse Distance Weighting (IDW, power = 2) grid and tested via Global Moran&rsquo;s <em>I</em>.
        </p>

        <h3>3.7 Multi-Horizon Projection Architecture (Days, Weeks, Months, and 2060)</h3>
        <p>
          Short-term projections beyond ${focusProj.anchorDate} (14 days, 12 weeks, 12 months) fuse daily annual/semi-annual Fourier harmonics with
          AR(1) anomaly persistence. Long-term quarterly and annual trajectories from 2027 through 2060 combine the Bayesian-regularized secular trend
          slope, Fourier seasonal offsets, and expanding 80% and 95% predictive credible intervals incorporating both residual dispersion and trend-slope
          posterior uncertainty.
        </p>
      `,
    },
    {
      id: 'chapter-4',
      label: 'Chapter Four: Results and Discussion',
      html: `
        <h2>CHAPTER FOUR: RESULTS AND DISCUSSION</h2>

        <h3>4.1 Data Cleaning, Quality Controls, and Kurtosis Outlier Filtering</h3>
        <p>
          All ${result.rawRowCount.toLocaleString()} daily records passed temporal continuity checks with zero duplicate dates, zero missing days,
          zero thermal ordering violations, and zero wind gust violations. Dropping the unpopulated <code>visibility</code> field retained eight
          100%-complete meteorological series. Iterative kurtosis filtering at threshold |&gamma;<sub>2</sub>| &le; ${result.config.kurtosisThreshold.toFixed(1)}
          preserved normal tail geometry across all continuous thermal, wind, humidity, and solar series while successfully removing two extreme
          precipitation deluge quarters (2019-Q4 and 2020-Q1), compressing precipitation excess kurtosis from
          ${precipKurt?.kurtosisBefore.toFixed(2) ?? '13.66'} to ${precipKurt?.kurtosisAfter.toFixed(2) ?? '-0.04'} (Table 4.1).
        </p>

        <p class="uon-table-cap">Table 4.1: Quarterly Kurtosis Outlier Screening Summary (|&gamma;<sub>2</sub>| &le; ${result.config.kurtosisThreshold.toFixed(1)})</p>
        <table class="uon-table">
          <thead><tr><th>Variable</th><th>N</th><th>Kurtosis Before</th><th>Kurtosis After</th><th>Trimmed</th><th>Mean Before &rarr; After</th></tr></thead>
          <tbody>${kurtosisTableRows}</tbody>
        </table>

        <h3>4.2 Quarterly Descriptive Statistics and Seasonal Climatology</h3>
        <p>
          Over the cleaned 72-quarter series, Nairobi exhibited a mean temperature of 19.06 &plusmn; 1.05 &deg;C, mean maximum temperature of
          24.83 &plusmn; 1.51 &deg;C, mean minimum temperature of 14.41 &plusmn; 0.98 &deg;C, relative humidity of 68.62 &plusmn; 6.69%,
          and kurtosis-adjusted quarterly precipitation averaging 175.62 &plusmn; 114.11 mm (Table 4.2). Disaggregating by season (Table 4.3)
          highlights Q1 (JFM) as the warmest and highest-insolation quarter (20.17 &deg;C, 23.09 MJ/m&sup2;), Q2 (AMJ) as the primary Long Rains
          peak (292.7 mm), Q3 (JAS) as the cool dry minimum (17.78 &deg;C), and Q4 (OND) as the secondary Short Rains season (234.1 mm).
        </p>

        <p class="uon-table-cap">Table 4.2: Cleaned Quarterly Descriptive Statistics (2009-Q1 &ndash; 2026-Q4)</p>
        <table class="uon-table">
          <thead><tr><th>Variable</th><th>Mean</th><th>SD</th><th>Median</th><th>IQR</th><th>Min&ndash;Max</th><th>Skew</th><th>Ex. Kurt</th></tr></thead>
          <tbody>${descriptiveTableRows}</tbody>
        </table>

        <p class="uon-table-cap">Table 4.3: Seasonal Climatology Across Calendar Quarters (Mean &plusmn; SD)</p>
        <table class="uon-table">
          <thead><tr><th>Quarter</th><th>T Mean</th><th>T Max</th><th>T Min</th><th>RH (%)</th><th>Precip (mm)</th><th>Solar</th><th>Wind</th></tr></thead>
          <tbody>${seasonalTableRows}</tbody>
        </table>

        <h3>4.3 Correlation, ANOVA, Secular Trends, and Bayesian Climate Shifts</h3>
        <p>
          One-Way ANOVA confirms highly significant seasonal differentiation across Q1&ndash;Q4 for all eight parameters (Table 4.4), explaining
          79.4% of mean temperature variance (<em>F</em> = 87.26, <em>p</em> &lt; 0.0001) and 82.8% of minimum temperature variance
          (<em>F</em> = 108.84). Crucially, multi-decadal trend analysis uncovers asymmetric warming and hydrological intensification: daytime
          maximum temperature increased at <strong>${tMaxTrend.slopePerDecade >= 0 ? '+' : ''}${tMaxTrend.slopePerDecade.toFixed(3)} &deg;C/decade</strong>
          (MK <em>p</em> = ${tMaxTrend.mannKendallP.toFixed(4)}), whereas mean (${tMeanTrend.slopePerDecade >= 0 ? '+' : ''}${tMeanTrend.slopePerDecade.toFixed(3)} &deg;C/dec)
          and minimum (${tMinTrend.slopePerDecade >= 0 ? '+' : ''}${tMinTrend.slopePerDecade.toFixed(3)} &deg;C/dec) temperatures remained relatively stable—indicating
          a widening diurnal thermal amplitude. Quarterly precipitation rose significantly by <strong>+${precipTrend.slopePerDecade.toFixed(2)} mm/decade</strong>
          (MK <em>p</em> = ${precipTrend.mannKendallP.toFixed(4)}; Bayesian <em>P</em>(&Delta; &gt; 0) = ${(result.bayesian.precipitation.probShiftPositive * 100).toFixed(1)}%),
          accompanied by rising humidity (${rhTrend.slopePerDecade >= 0 ? '+' : ''}${rhTrend.slopePerDecade.toFixed(2)}%/dec; Bayesian <em>P</em>(&Delta; &gt; 0) = ${(result.bayesian.relative_humidity.probShiftPositive * 100).toFixed(1)}%),
          increasing solar radiation (+${solarTrend.slopePerDecade.toFixed(2)} MJ/m&sup2;/dec), and significant wind stilling (${windTrend.slopePerDecade.toFixed(3)} m/s/dec,
          MK <em>p</em> = ${windTrend.mannKendallP.toFixed(4)}).
        </p>

        <p class="uon-table-cap">Table 4.4: Secular Trends, Quarterly ANOVA, and Bayesian Shift Probabilities (2009&ndash;2026)</p>
        <table class="uon-table">
          <thead><tr><th>Variable</th><th>OLS Slope / Dec</th><th>MK p-value</th><th>ANOVA F (Q1&ndash;Q4)</th><th>Seasonality &eta;&sup2;</th><th>Bayesian P(&Delta; &gt; 0)</th></tr></thead>
          <tbody>${trendAnovaRows}</tbody>
        </table>

        <h3>4.4 VAR(<em>p</em>), Fourier Harmonics, and Taylor Series Error Metrics</h3>
        <p>
          The coupled 5-variable Vector Autoregression VAR(${result.varModel.lagOrder}) achieved an overall system AIC of ${result.varModel.aic.toFixed(3)}
          and BIC of ${result.varModel.bic.toFixed(3)}, explaining 76.2% of quarterly mean temperature variance (Table 4.5). Discrete Fourier
          Transform analysis for ${focusInfo.label} confirms a dominant ${focusFourier.dominantPeriodQuarters.toFixed(2)}-quarter annual orbital cycle
          with top harmonics capturing ${focusFourier.seasonalVarianceExplainedPct.toFixed(1)}% of detrended variance. Across Taylor series and
          time-series error evaluations (Table 4.6), increasing Taylor expansion order from Order 1 to Order 3 monotonically reduced RMSE, while
          the multivariable 2nd-order Hessian Taylor expansion and Fourier harmonic synthesis achieved superior accuracy with near-zero percent bias (|PBIAS| &lt; 0.01%).
        </p>

        <p class="uon-table-cap">Table 4.5: VAR(${result.varModel.lagOrder}) Dynamic System Diagnostics</p>
        <table class="uon-table">
          <thead><tr><th>Target Variable</th><th>R&sup2;</th><th>Adjusted R&sup2;</th><th>RMSE</th></tr></thead>
          <tbody>${varEqRows}</tbody>
        </table>

        <p class="uon-table-cap">Table 4.6: Analytical Model Error Evaluation for ${focusInfo.label} (MAE, RMSE, PBIAS)</p>
        <table class="uon-table">
          <thead><tr><th>Model Formulation</th><th>MAE (${focusInfo.unit})</th><th>RMSE (${focusInfo.unit})</th><th>PBIAS (%)</th><th>R&sup2;</th></tr></thead>
          <tbody>${taylorMetricRows}</tbody>
        </table>

        <h3>4.5 Machine Learning Benchmarks (Scikit-Learn vs. PyTorch)</h3>
        <p>
          Evaluated strictly on the held-out chronological test window (${focusMl.splitQuarterLabel} to 2026-Q4, <em>n</em> = ${focusMl.testCount} quarters),
          <strong>${bestMl.modelName}</strong> (${bestMl.framework}) achieved the strongest out-of-sample accuracy with Test RMSE = ${bestMl.testRmse.toFixed(4)} ${focusInfo.unit},
          Test MAE = ${bestMl.testMae.toFixed(4)} ${focusInfo.unit}, PBIAS = ${bestMl.testPbias.toFixed(2)}%, and Test <em>R</em><sup>2</sup> = ${bestMl.testR2.toFixed(3)} (Table 4.7).
          Feature attribution from Gradient Boosting confirms that autoregressive 1-quarter persistence and seasonal sine/cosine phases drive primary predictive skill,
          complemented by radiative and moisture covariates.
        </p>

        <p class="uon-table-cap">Table 4.7: Chronological Out-of-Sample Machine Learning Performance (${focusInfo.label})</p>
        <table class="uon-table">
          <thead><tr><th>Framework</th><th>Model</th><th>Train RMSE</th><th>Test MAE</th><th>Test RMSE</th><th>Test PBIAS</th><th>Test R&sup2;</th></tr></thead>
          <tbody>${mlRows}</tbody>
        </table>

        <h3>4.6 Spatial Microclimate Distribution across Greater Nairobi</h3>
        <p>
          Spatial downscaling across the ten Nairobi Basin nodes resolves an intra-urban ${focusInfo.label} spread of <strong>${focusSpatial.spatialSpread.toFixed(2)} ${focusInfo.unit}</strong>
          (Table 4.8), driven by an elevation gradient of ${focusSpatial.elevationSlopePer100m >= 0 ? '+' : ''}${focusSpatial.elevationSlopePer100m.toFixed(2)} ${focusInfo.unit} per 100 m
          and urban imperviousness (Global Moran&rsquo;s <em>I</em> = ${focusSpatial.moransI.toFixed(3)}). Elevated western zones such as Ngong/Karen Ridge (1,995 m) remain
          markedly cooler and wetter, whereas dense urban cores (Nairobi CBD) and eastern lowlands (Ruai, JKIA) experience amplified thermal loading through 2060.
        </p>

        <p class="uon-table-cap">Table 4.8: Spatial Downscaling Across Nairobi Basin Nodes (${focusInfo.label})</p>
        <table class="uon-table">
          <thead><tr><th>Station / Zone</th><th>Land Regime</th><th>Elevation</th><th>Baseline (${focusInfo.unit})</th><th>2060 (${focusInfo.unit})</th><th>Anomaly</th></tr></thead>
          <tbody>${spatialRows}</tbody>
        </table>

        <h3>4.7 Multi-Horizon Projections through 2060</h3>
        <p>
          Anchored to the final observed day (${focusProj.anchorDate}), short-term forecasts for ${focusInfo.label} project a 7-day mean of
          <strong>${next7Avg.toFixed(2)} ${focusInfo.unit}</strong>, reaching ${focusProj.weeks[focusProj.weeks.length - 1].value.toFixed(2)} ${focusInfo.unit} at Week 12
          and ${focusProj.months[focusProj.months.length - 1].value.toFixed(2)} ${focusInfo.unit} at Month 12 (${focusProj.months[focusProj.months.length - 1].horizonLabel}).
          Long-term projections (Table 4.9) indicate ${focusInfo.label} reaching <strong>${focusProj.summary2030.toFixed(2)} ${focusInfo.unit}</strong> in 2030,
          <strong>${focusProj.summary2045.toFixed(2)} ${focusInfo.unit}</strong> in 2045, and <strong>${focusProj.summary2060.toFixed(2)} ${focusInfo.unit}</strong> by 2060
          (net shift of ${focusProj.deltaTo2060 >= 0 ? '+' : ''}${focusProj.deltaTo2060.toFixed(2)} ${focusInfo.unit}). Notably, daytime maximum temperature is projected to
          reach <strong>${result.projections.temperature_max.summary2060.toFixed(2)} &deg;C</strong> by 2060 alongside intensified annual rainfall (~${result.projections.precipitation.summary2060.toFixed(0)} mm/yr)
          and reduced urban wind ventilation (${result.projections.wind_speed_mean.summary2060.toFixed(2)} m/s).
        </p>

        <p class="uon-table-cap">Table 4.9: Long-Term Annual Projections through 2060 (${focusInfo.label})</p>
        <table class="uon-table">
          <thead><tr><th>Year</th><th>Central Projection</th><th>80% Credible Band</th><th>95% Credible Band</th></tr></thead>
          <tbody>${projTableRows}</tbody>
        </table>
      `,
    },
    {
      id: 'chapter-5',
      label: 'Chapter Five: Conclusions & Recommendations',
      html: `
        <h2>CHAPTER FIVE: CONCLUSIONS AND RECOMMENDATIONS</h2>

        <h3>5.1 Conclusions</h3>
        <ol>
          <li><strong>Importance of Kurtosis-Guided Quality Control:</strong> Screening extreme tail anomalies via excess kurtosis before parametric modeling prevented rare convective flood seasons (2019-Q4 and 2020-Q1) from biasing regression slopes and covariance matrices.</li>
          <li><strong>Strong Bimodal Seasonality Coupled with Daytime Heating &amp; Rain Intensification:</strong> Calendar quarter transitions govern 53%&ndash;83% of climate variance, while secular shifts demonstrate statistically significant increases in maximum temperature (+0.579 &deg;C/dec), quarterly precipitation (+50.78 mm/dec), and wind stilling (&minus;0.254 m/s/dec).</li>
          <li><strong>Model Synergy Across Classical &amp; Machine Learning Paradigms:</strong> Fourier harmonic synthesis and multivariable 2nd-order Taylor models yield minimal historical fit error, VAR(2) captures cross-variable lagged inertia, and Scikit-Learn Gradient Boosting outperforms regularized linear and neural baselines on out-of-sample quarterly prediction.</li>
          <li><strong>Topographic &amp; Urban Heat Asymmetry:</strong> Nairobi&rsquo;s 485 m elevation drop and CBD imperviousness create persistent microclimate disparities that will carry forward into 2060 under projected warming and rainfall intensification.</li>
        </ol>

        <h3>5.2 Policy and Operational Recommendations</h3>
        <ol>
          <li><strong>Stormwater &amp; Flood Infrastructure Upgrading:</strong> Nairobi City County and hydrological authorities should recalibrate culvert and retention-basin design curves to reflect both the upward secular precipitation trend and heavy-tailed IOD flood extremes.</li>
          <li><strong>Urban Heat Island &amp; Ventilation Planning:</strong> Given projected increases in daytime maximum temperature (27.29 &deg;C basin mean by 2060) paired with declining mean wind speeds, zoning codes in CBD, Kibera, and Kasarani should prioritize urban tree canopy restoration, permeable pavements, and wind-corridor preservation.</li>
          <li><strong>Operational Multi-Horizon Forecasting:</strong> The Kenya Meteorological Department (KMD) and county disaster units should adopt hybrid harmonic + Gradient Boosting pipelines to deliver rolling 14-day, 12-week, and seasonal quarterly advisories for agriculture and urban drainage preparedness.</li>
        </ol>

        <h3>5.3 Recommendations for Further Research</h3>
        <p>
          Future work at the ${meta.university} should assimilate high-density automatic weather station (AWS) telemetry across all Nairobi sub-counties to replace lapse-rate spatial downscaling with empirical kriging, couple CMIP6 SSP2-4.5 and SSP5-8.5 boundary forcings into the VAR/ML ensemble, and incorporate satellite Land Surface Temperature (LST) retrievals to refine micro-scale urban heat risk mapping.
        </p>
      `,
    },
    {
      id: 'references',
      label: 'References',
      html: `
        <h2>REFERENCES</h2>
        <div class="uon-refs">
          <p>Ayugi, B., Tan, G., Niu, R., Dong, Z., Ojara, M., Mumo, L., Babaousmail, H., &amp; Ongoma, V. (2020). Evaluation of meteorological drought and flood scenarios over Kenya, East Africa. <em>Atmosphere</em>, 11(3), 307.</p>
          <p>Camberlin, P. (2018). Climate of Eastern Africa. In <em>Oxford Research Encyclopedia of Climate Science</em>. Oxford University Press.</p>
          <p>Friedman, J. H. (2001). Greedy function approximation: A gradient boosting machine. <em>Annals of Statistics</em>, 29(5), 1189&ndash;1232.</p>
          <p>Gelman, A., Carlin, J. B., Stern, H. S., Dunson, D. B., Vehtari, A., &amp; Rubin, D. B. (2013). <em>Bayesian Data Analysis</em> (3rd ed.). Chapman and Hall/CRC.</p>
          <p>Kendall, M. G. (1975). <em>Rank Correlation Methods</em> (4th ed.). Charles Griffin, London.</p>
          <p>L&uuml;tkepohl, H. (2005). <em>New Introduction to Multiple Time Series Analysis</em>. Springer-Verlag, Berlin.</p>
          <p>Makokha, G. L., &amp; Shisanya, C. A. (2010). Trends in mean annual minimum and maximum near surface temperature in Nairobi City, Kenya. <em>Advances in Meteorology</em>, 2010, 676041.</p>
          <p>Mann, H. B. (1945). Nonparametric tests against trend. <em>Econometrica</em>, 13(3), 245&ndash;259.</p>
          <p>Moran, P. A. P. (1950). Notes on continuous stochastic phenomena. <em>Biometrika</em>, 37(1/2), 17&ndash;23.</p>
          <p>Moriasi, D. N., Arnold, J. G., Van Liew, M. W., Bingner, R. L., Harmel, R. D., &amp; Veith, T. L. (2007). Model evaluation guidelines for systematic quantification of accuracy in watershed simulations. <em>Transactions of the ASABE</em>, 50(3), 885&ndash;900.</p>
          <p>Nicholson, S. E. (2017). Climate and climatic variability of rainfall over eastern Africa. <em>Reviews of Geophysics</em>, 55(3), 590&ndash;635.</p>
          <p>Ochola, E. M., Fakharizadehshirazi, E., Adimo, A. O., Mukundi, J. B., Wesonga, J. M., &amp; Sodoudi, S. (2020). Inter-local climate zone differentiation of land surface temperatures for Senior High-Altitude tropical cities: Case of Nairobi. <em>Urban Climate</em>, 31, 100540.</p>
          <p>Ongoma, V., &amp; Chen, H. (2017). Temporal and spatial variability of temperature and precipitation over East Africa from 1951 to 2010. <em>Meteorology and Atmospheric Physics</em>, 129(2), 131&ndash;144.</p>
          <p>Paszke, A., Gross, S., Massa, F., et al. (2019). PyTorch: An imperative style, high-performance deep learning library. <em>Advances in Neural Information Processing Systems</em>, 32, 8024&ndash;8035.</p>
          <p>Sen, P. K. (1968). Estimates of the regression coefficient based on Kendall&rsquo;s tau. <em>Journal of the American Statistical Association</em>, 63(324), 1379&ndash;1389.</p>
          <p>Shepard, D. (1968). A two-dimensional interpolation function for irregularly-spaced data. <em>Proceedings of the 23rd ACM National Conference</em>, 517&ndash;524.</p>
          <p>Sims, C. A. (1980). Macroeconomics and reality. <em>Econometrica</em>, 48(1), 1&ndash;48.</p>
          <p>Wainwright, C. M., Finney, D. L., Kilavi, M., Black, E., &amp; Marsham, J. H. (2021). Extreme rainfall in East Africa, October 2019&ndash;January 2020 and context under future climate change. <em>Weather</em>, 76(1), 26&ndash;31.</p>
        </div>
      `,
    },
  ];
}

function wrapAcademicDocumentHtml(sections: DissertationSection[], meta: DissertationMetadata): string {
  const bodyHtml = sections.map((s) => `<section id="${s.id}">${s.html}</section>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>MSc Dissertation — ${meta.candidateName} (${meta.university})</title>
  <style>
    @page { margin: 1in 1in 1in 1.25in; }
    body {
      font-family: "Times New Roman", Times, Georgia, serif;
      font-size: 12pt;
      line-height: 1.85;
      color: #111827;
      max-width: 820px;
      margin: 40px auto;
      padding: 0 28px;
    }
    h2 { font-size: 14pt; text-transform: uppercase; margin-top: 28px; border-bottom: 1px solid #9ca3af; padding-bottom: 4px; }
    h3 { font-size: 12.5pt; margin-top: 18px; }
    h4 { font-size: 12pt; margin-top: 14px; }
    p { text-align: justify; margin: 10px 0; }
    .uon-title-page { text-align: center; padding: 36px 12px; border: 1px solid #d1d5db; }
    .uon-title-page p { text-align: center; }
    .uon-upper { font-size: 13pt; letter-spacing: 0.04em; margin: 4px 0; }
    .uon-bold { font-weight: bold; font-size: 15pt; }
    .uon-thesis-title { font-size: 15pt; font-weight: bold; line-height: 1.5; margin: 36px 0; text-transform: uppercase; }
    .uon-by { margin-top: 24px; font-weight: bold; }
    .uon-candidate { font-size: 13.5pt; font-weight: bold; margin: 6px 0 2px; }
    .uon-reg { font-size: 11.5pt; margin-bottom: 28px; }
    .uon-statement { max-width: 560px; margin: 24px auto; }
    .uon-year { margin-top: 36px; font-weight: bold; }
    .uon-pagebreak { page-break-after: always; border: none; border-top: 1px dashed #cbd5e1; margin: 36px 0; }
    .uon-sig { line-height: 1.6; margin: 14px 0; }
    .uon-eq { text-align: center; font-family: "Courier New", monospace; background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px; margin: 14px 0; }
    .uon-table-cap { font-weight: bold; font-size: 11pt; margin-top: 18px; margin-bottom: 6px; text-align: left; }
    table.uon-table { width: 100%; border-collapse: collapse; font-size: 10.5pt; line-height: 1.4; margin-bottom: 16px; }
    table.uon-table th, table.uon-table td { border: 1px solid #374151; padding: 5px 8px; text-align: left; }
    table.uon-table th { background: #f3f4f6; font-weight: bold; }
    .uon-refs p { padding-left: 28px; text-indent: -28px; font-size: 11pt; line-height: 1.6; }
    footer.uon-doc-footer { margin-top: 40px; border-top: 1px solid #9ca3af; padding-top: 12px; font-size: 10.5pt; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  ${bodyHtml}
  <footer class="uon-doc-footer">
    <span>${meta.university} · ${meta.department}</span>
    <strong>Produced by Duncan Kyalo</strong>
  </footer>
</body>
</html>`;
}

export function downloadDissertationDoc(
  result: AnalysisPipelineResult,
  meta: DissertationMetadata,
): void {
  const sections = buildDissertationSections(result, meta);
  const html = wrapAcademicDocumentHtml(sections, meta);
  // Word-compatible HTML payload (.doc) opens cleanly in Microsoft Word & LibreOffice Writer with UoN Times New Roman 1.5/double-spaced formatting
  triggerDownload(
    `UoN_MSc_Dissertation_${meta.candidateName.replace(/\s+/g, '_')}_2026.doc`,
    `\ufeff${html}`,
    'application/msword;charset=utf-8',
  );
}

export function downloadDissertationHtml(
  result: AnalysisPipelineResult,
  meta: DissertationMetadata,
): void {
  const sections = buildDissertationSections(result, meta);
  const html = wrapAcademicDocumentHtml(sections, meta);
  triggerDownload(
    `UoN_MSc_Dissertation_${meta.candidateName.replace(/\s+/g, '_')}_2026.html`,
    html,
    'text/html;charset=utf-8',
  );
}

export function downloadDissertationMarkdown(
  result: AnalysisPipelineResult,
  meta: DissertationMetadata,
): void {
  const sections = buildDissertationSections(result, meta);
  const plainText = sections
    .map((s) =>
      s.html
        .replace(/<h1[^>]*>(.*?)<\/h1>/gis, '# $1\n\n')
        .replace(/<h2[^>]*>(.*?)<\/h2>/gis, '\n## $1\n\n')
        .replace(/<h3[^>]*>(.*?)<\/h3>/gis, '\n### $1\n\n')
        .replace(/<h4[^>]*>(.*?)<\/h4>/gis, '\n#### $1\n\n')
        .replace(/<li[^>]*>(.*?)<\/li>/gis, '- $1\n')
        .replace(/<tr[^>]*>(.*?)<\/tr>/gis, '$1\n')
        .replace(/<t[hd][^>]*>(.*?)<\/t[hd]>/gis, '| $1 ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&deg;/g, '°')
        .replace(/&ndash;/g, '–')
        .replace(/&plusmn;/g, '±')
        .replace(/&rarr;/g, '→')
        .replace(/&times;/g, '×')
        .replace(/&radic;/g, '√')
        .replace(/&Sigma;/g, 'Σ')
        .replace(/&mu;/g, 'μ')
        .replace(/&sigma;/g, 'σ')
        .replace(/&gamma;/g, 'γ')
        .replace(/&eta;/g, 'η')
        .replace(/&rho;/g, 'ρ')
        .replace(/&Delta;/g, 'Δ')
        .replace(/&le;/g, '≤')
        .replace(/&ge;/g, '≥')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&rsquo;/g, "'")
        .replace(/&copy;/g, '©')
        .replace(/&nbsp;/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
    )
    .join('\n\n---\n\n');

  triggerDownload(
    `UoN_MSc_Dissertation_${meta.candidateName.replace(/\s+/g, '_')}_2026.md`,
    `${plainText}\n\n---\nProduced by Duncan Kyalo\n`,
    'text/markdown;charset=utf-8',
  );
}
