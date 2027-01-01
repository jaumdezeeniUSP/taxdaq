# Protocol: do populations gather just above the FPM thresholds?

Written on 30 December 2026, before counting towns near any threshold. It was committed before the results. At this point we had downloaded the files and read earlier papers. We had not looked at how many towns fall near a threshold in any year.

## Question

Brazil's federal transfer to municipalities (FPM) pays outside state capitals by population bracket. One resident above a threshold adds 0.2 to a town's coefficient. Earlier work found more towns than expected just above the thresholds through the 2010 Census. Did the 2022 Census keep, remove or rebuild that pattern?

## Already known

- Litschig (2012), Monasterio (2013) and Araujo and Mattos (2021) report the pattern in 1991, 2000, 2007 and 2010 data. The 2010 result here is a positive control. It is not a finding.
- Araujo and Mattos report no bunching in the estimates between censuses.

## Data

Municipal populations from IBGE: censuses of 1980, 1991, 2000, 2010 and 2022, the 2007 count and every annual estimate in table 6579 (2001 to 2026). IBGE's December 2022 preview of the census is used for test C. State capitals and Brasília follow other rules and are left out.

## Measure

A bracket ends at T, so T + 1 residents is the first population that earns more. Take the eight thresholds up to 50,940. Count towns above (T < population ≤ T × e^0.03) and at or below (T × e^-0.03 < population ≤ T), pooled. The raw measure is ln(above / below).

Subtract the same measure at placebo points where no money changes. Each gap between two steps gets three points at 42%, 50% and 58% of the log distance. The first gap starts at 6,792, which follows the same spacing in the law but changes nothing. The three placebo log ratios are averaged. The result is the **excess log ratio**. Zero means no bunching.

Larger thresholds stay out of the main test because their gaps are too narrow for clean placebo windows of this width.

## Main tests

- **A.** Is the 2022 Census excess log ratio different from zero?
- **B.** Is it different from the 2010 value?
- **C.** IBGE published a preview on 28 December 2022 while field work continued, then the final census in June 2023. Among towns within 3% of a threshold in the preview, compute the share just below that ended above, minus the share just above that ended at or below. Subtract the same net rate at the placebo points. Zero means that being near a threshold made no difference to the final revision.

Uncertainty: 95% percentile intervals from 2,000 bootstrap draws of whole IBGE intermediate regions (about 133). The same draw is used for every year, so year differences respect repeated towns.

## Falsification

- The placebo log ratio should be near zero in every year.
- The current thresholds were set in August 1981. The 1980 Census should show no excess at them.

## Robustness, fixed in advance

Windows of 1%, 2%, 4% and 5% (wider windows can touch the placebo zone). Whole states as bootstrap clusters. Leave out one threshold at a time. All 17 thresholds with a 1.5% window. Leave out 10,188 and 50,940, which sit near the round legal limits of 10,000 and 50,000.

## Secondary and descriptive

The series for all annual estimates, the 2022 Census minus the 2021 estimate, the implied number of towns on the higher side, and the size of one step in reais. These are not corrected for multiple comparisons.

## What would change our mind

If the interval in A includes zero, we report that the 2022 Census does not show the pattern at this precision. If the 1980 test or the placebo points show an excess of similar size, we do not attribute the pattern to the transfer. Any deviation from this page is listed in the write-up. Even a clear excess is not evidence of fraud: towns may lawfully contest counts, help census takers reach every home and go to court.

## Addendum, 30 December 2026, after tests A to C

Tests A to C had been run when this was written. The two checks below were added before looking at their data.

- **D. Interviews or imputation?** IBGE published the counted and imputed parts of each town's 2022 total. Imputation fills occupied homes that gave no interview. For towns within 3% of a threshold in the final census, compare the mean imputed share just above with the mean just below. Subtract the same difference at the placebo points. A clear positive value would point to imputation as part of the excess. A value near zero would point away from it. Same intervals as before.
- **E. Boundary changes.** IBGE lists towns whose limits changed on the 2022 municipal map. Repeat test C without them.
