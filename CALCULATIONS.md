# CO₂ stages, grade limits and predictions

`co2-engine.js` is the unchanged engine from [BAMCO CO₂ & Energy Calculator](https://nazanin-ghaemizadeh.github.io/BAMCO-CO2-ENERGY-CALCULATOR/), commit `3a4d5c1f0409111ae5409a5b4e3b268819233a98`.

Product Stage 1 and Stage 2 are regulatory benchmark stages. Both grade the **Combined CO₂** result; they are independent of Urban / Extra Urban / Combined test-cycle results. The integration preserves the reference calculator’s choices: full precision, M₀ = 1278 kg for M1 and 1431 kg for M2/N1/N2 in both stages, additive qualifying allowances, and an explicit choice of commercial-family allowance rule. Explicit qualifying-feature answers take precedence. When unanswered, unambiguous transmission labels (such as CVT, AT or Manual) and drive labels (FWD/RWD or explicit permanent AWD) are reused. Generic AWD/4WD never implies permanent AWD; ambiguous specifications remain questions.

Section 15 reuses the recorded category and mass, providing synchronized entry fields there only when a value is missing. Combined CO₂ is entered in each test’s measurement section and cannot be configured or copied as a vehicle default. All three qualifying features remain Yes/No selects, including prefilled values from known specifications. Empty grade-summary panels are hidden and no grade summary is displayed in vehicle defaults. Completing the required category, mass and qualifying-feature inputs automatically calculates both stages. Changing an input recalculates both stages; clearing a required input clears calculated limits rather than retaining stale values. Stage limits are read-only calculated outputs in the form and vehicle-default editor. The explanatory calculator panel, external link and calculation button are removed.

Upper limits are inclusive; other than the first band, lower limits are exclusive. Above the G+ upper limit is outside the grade range. Opening a legacy record with incomplete inputs retains its saved limits without guessing missing specifications; editing its calculation inputs invalidates stale limits. No stored record is changed until saved. Defaults derive their limits from checked input fields and remain distinct from measured results. XLSX imports recalculate limits from the supplied inputs, so manual edits to derived outputs cannot override the calculator.

Grade charts map each measured Combined CO₂ to its exact recorded grade interval (0–1 A, 1–2 B, …, 7–8 G+). This allows stage comparison when mass or recorded limits differ across tests. Clicking a point shows its CO₂ and exact g/km boundaries. Unassessable tests are omitted with assessed/total counts. Predictions fit all available Combined CO₂ measurements for the vehicle, then map the forecast to the latest assessable test’s limits, disclosed in the tooltip.

Prediction selectors have three independent modes:

- Linear regression: ordinary least squares using all valid selected tests for that vehicle.
- Nonlinear regression: quadratic least squares, at least three distinct x values.
- Last 3 points: linear regression on the latest three valid selected tests for that vehicle.

Tests are sorted by recorded date, then test ID. Time/grade forecasts predict the next test index, not a calendar date. Mileage/temperature curves stay within their training x range. Fits never pool different vehicles. Missing data, too few points and rank-deficient fits produce an explanation instead of a fabricated prediction. Negative next-test forecasts are omitted. Displayed R² is an in-sample fit statistic, not forecast confidence. A quadratic through three points can fit perfectly without reliable predictive performance.

The form and XLSX exporter, importer and downloadable template use the same schema. Type, Variant and Version are independent fields. Legacy combined Variant / Version is preserved as a read-only legacy value, without guessing a split. The old workbook in `tests/fixtures/legacy-template.json` verifies backwards compatibility.

Run checks with Node.js, `jsdom` and `exceljs` installed:

```
node --test tests/*.cjs
```
