# Town populations and the FPM transfer

Verified on 30 December 2026. Brazil's _Fundo de Participação dos Municípios_ (FPM) sends federal income tax and tax on manufactured goods to city halls. Outside state capitals it pays by population bracket. A town with 10,188 residents gets coefficient 0.6. A town with 10,189 gets 0.8. This note asks whether official populations gather just above those steps, and what the 2022 Census did to the pattern. No public page uses this file yet.

**Gathering above a threshold is not evidence of fraud.** Towns may lawfully contest a count, help census takers reach every home and go to court. These data cannot tell better counting from pressure on the count.

## What we found

1. **The 2022 Census rebuilt the pattern.** Within 3% of the eight thresholds up to 50,940, 606 towns were just above and 213 just below. At points where no money changes the two sides were about equal. The excess log ratio is **1.06 (95% interval 0.87 to 1.25)**. It was 0.26 (0.07 to 0.45) in the 2021 estimates.
2. **It is about as strong as in 2010.** The 2010 value is 1.21 (1.01 to 1.41). The difference is −0.15 (−0.38 to 0.09), so we cannot say it changed.
3. **About half of it appeared after IBGE published a preview.** The excess rose by 0.58 (0.37 to 0.80) between the two figures. IBGE released a preview in December 2022 while field work continued. Of the 297 towns just below a threshold in that preview, **47% ended above it** in the final census. At the placebo points, 15% did.

![Towns by distance from the nearest FPM threshold in four IBGE counts](../docs/experiments/fpm-thresholds/towns-near-thresholds.svg)

## Prior work

The pattern before 2022 is well known. [Litschig (2012)](https://doi.org/10.1016/j.jpubeco.2012.08.010) studied the populations used for the 1991 allocation. [Monasterio (2013)](https://ideas.repec.org/p/ipe/ipetds/1818.html) found it in several censuses and counts, and estimated that 192 of 3,565 towns were misclassified in 2010. [Martins (2019)](https://www.repositorio.unb.br/bitstream/10482/38062/1/2019_BrunadeAbreuMartins.pdf) and [Araujo and Mattos (2021)](https://www.scielo.br/j/rbe/a/Js8zBWXCLTtxcYH5z7CPQkn/?lang=en) tested explanations. Both saw it in census years and little of it in the estimates between them. Araujo and Mattos put the number of overcounted towns in 2010 at 241. They also cite a Belgian study by De Witte and Geys, where towns near a similar threshold built more housing. So real policy can produce the same shape.

A brief search found no earlier test of the 2022 Census or of the changes between its preview and final count. Such work may exist.

## Method

The [protocol](../docs/experiments/fpm-thresholds/protocol.md) was committed before we counted any town near a threshold. We count towns within 3% above and below each threshold and take the log of the ratio. We subtract the same log ratio at three placebo points inside each bracket, where no money changes. Zero means no gathering. Intervals come from 2,000 bootstrap draws of whole IBGE intermediate regions (132 groups), with the same draw used for every year.

The thresholds come from [Decree-Law 1,881 of 1981](https://www2.camara.leg.br/legin/fed/declei/1980-1987/decreto-lei-1881-27-agosto-1981-367463-publicacaooriginal-1-pe.html). They match the table that the federal audit court (TCU) published for [2024](https://portal.tcu.gov.br/data/files/B9/80/52/AE/7211C8108DD885A8F18818A8/FPM-2024%20DNT%202023_207.pdf).

## Results by year

| IBGE figure           | Just above | Just below | Placebo log ratio | Excess log ratio (95% interval) | Implied extra towns above |
| --------------------- | ---------: | ---------: | ----------------: | ------------------------------: | ------------------------: |
| 1980 Census           |        265 |        269 |             −0.03 |            0.01 (−0.18 to 0.21) |                         — |
| 1991 Census           |        391 |        269 |             −0.04 |             0.42 (0.18 to 0.63) |                        68 |
| 2000 Census           |        424 |        237 |             −0.10 |             0.68 (0.51 to 0.87) |                       110 |
| 2007 count            |        511 |        191 |             −0.10 |             1.08 (0.88 to 1.29) |                       177 |
| 2010 Census           |        541 |        168 |             −0.04 |             1.21 (1.01 to 1.41) |                       193 |
| 2021 estimate         |        338 |        242 |              0.08 |             0.26 (0.07 to 0.45) |                         — |
| December 2022 preview |        463 |        297 |             −0.03 |             0.48 (0.31 to 0.65) |                        89 |
| **2022 Census**       |    **606** |    **213** |         **−0.02** |         **1.06 (0.87 to 1.25)** |                   **200** |
| 2026 estimate         |        319 |        255 |             −0.16 |             0.39 (0.22 to 0.56) |                        55 |

- **The 1980 Census is a falsification test.** The current steps were set in August 1981. The 1980 count shows nothing at them.
- **Estimates blur the pattern.** The excess was still 0.83 in 2011 and 0.55 in 2012. It stayed between 0.10 and 0.26 from 2013 to 2021, and was 0.33 to 0.39 from 2024 to 2026. Growth moves towns away from the edge. All years are in `data/fpm-thresholds.json`.
- **"Implied extra towns"** assumes that the excess came from just below the same threshold. It is an estimate for the whole group. It cannot say which towns are involved.

## Between the preview and the final count

IBGE's [preview](https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Previa_da_Populacao/Nota_Metodologica_Previa_Populacao_Municipios_CD2022.pdf) used data collected up to 25 December 2022. It treated 4,410 towns as counted and estimated the missing parts of 1,160. TCU used it to set the 2023 coefficients, so every city hall could see which side of a step it was on. IBGE [says](https://censo2022.ibge.gov.br/np_download/censo2022/documentacao/Duvidas_e_Contestacoes_Primeiros_Resultados_de_Populacao_e_Domicilios_do_Censo_Demografico_2022.pdf) later differences reflect more field work, then review and correction that ended on 28 May 2023.

| Position in the preview      |   FPM thresholds | Placebo points |
| ---------------------------- | ---------------: | -------------: |
| Just below, then ended above | 140 of 297 (47%) |            15% |
| Just above, then ended below |  77 of 463 (17%) |            21% |

Net upward crossing exceeds the placebo by **36 percentage points (28 to 44)**. The revisions run one way. Among towns just below a threshold, 58% were revised up by more than 0.5%, against about 26% at the placebo points. The share revised down was smaller (19% against 27%). If these towns had simply been less finished, we would expect more large changes in both directions. Of the 140 that crossed, 65 ended less than 1% past the threshold.

Two follow-up checks were written down before we opened their data:

- **Imputation does not explain it.** IBGE fills in occupied homes that gave no interview. The imputed share is 1.58% just above a threshold and 1.85% just below. Net of placebo the difference is −0.20 points (−0.49 to 0.09).
- **Boundary changes do not explain it.** Dropping the 173 towns with new limits on the 2022 map leaves the net crossing at 36 points (27 to 44).

The remaining explanations include extra counting effort where a step was close, more careful review of those towns, successful complaints and pressure on the count. The data do not separate them.

## How much money is at the edge

For 2024, one 0.2 step was worth between R$ 1.8 million and R$ 5.3 million a year, depending on the state. The average for the towns just above a threshold was R$ 4.8 million. We take the Treasury's [published FPM payments](https://www.tesourotransparente.gov.br/ckan/dataset/transferencias-obrigatorias-da-uniao-por-municipio) (R$ 177.0 billion), the 86.4% share for towns outside capitals (90%, less the 4% reserve in the 1981 decree-law), each state's fixed share and TCU's coefficient totals. The Treasury's notes mention a 20% deduction for basic education. We did not adjust for it.

Two hundred extra towns times that step is about **R$ 950 million (R$ 770 million to R$ 1.14 billion)**. This is not extra federal spending. Each state's share is fixed, so it moves from other towns in the same state.

The amount really at stake in 2024 was smaller. [Complementary Law 198 of 2023](https://www2.camara.leg.br/legin/fed/leicom/1997/leicomplementar-91-22-dezembro-1997-363615-normaatualizada-pl.pdf) phases in losses over ten years. We estimate that 84% of the towns just above would have been protected, losing only 10% of the step that year. That leaves about R$ 230 million. The law was signed on 28 June 2023, after the count closed.

## Robustness

Set in advance for the density test, then applied to the preview test as well.

| Variant                        | 2022 excess         | 2022 minus 2010        | Net crossing after preview |
| ------------------------------ | ------------------- | ---------------------- | -------------------------- |
| Main: 3% window                | 1.06 (0.87 to 1.25) | −0.15 (−0.38 to 0.09)  | 0.36 (0.28 to 0.44)        |
| 1% window                      | 1.05 (0.81 to 1.34) | −0.68 (−1.10 to −0.32) | 0.48 (0.36 to 0.61)        |
| 2% window                      | 1.13 (0.94 to 1.35) | −0.24 (−0.50 to 0.01)  | 0.42 (0.33 to 0.51)        |
| 5% window                      | 0.93 (0.77 to 1.10) | −0.03 (−0.23 to 0.16)  | 0.29 (0.23 to 0.36)        |
| Whole states as clusters       | 1.06 (0.81 to 1.31) | −0.15 (−0.49 to 0.17)  | 0.36 (0.27 to 0.44)        |
| All 17 thresholds, 1.5% window | 1.13 (0.94 to 1.35) | −0.16 (−0.44 to 0.13)  | 0.40 (0.31 to 0.50)        |
| Without 10,188 and 50,940      | 1.01 (0.79 to 1.24) | 0.00 (−0.28 to 0.27)   | 0.33 (0.23 to 0.42)        |

Leaving out any single threshold keeps the 2022 excess between 0.98 and 1.10. The 1% window is the one variant where 2022 differs from 2010: towns sat closer to the edge in 2010.

## Limits

- **No cause is identified.** The placebo points rule out ordinary features of town sizes. They do not say who did what.
- **Other rules use population too.** The [Constitution](https://www2.camara.leg.br/legin/fed/consti/1988/constituicao-1988-5-outubro-1988-322142-normaatualizada-pl.html) caps councillors' pay by steps at 10,000 and 50,000 residents, and council size by steps that include 15,000, 30,000 and 50,000. Those limits fall just below FPM thresholds, so they would add towns to the lower side. Dropping 10,188 and 50,940 does not change the result.
- **The placebo zones are narrow** for windows of 4% and 5%, where they can touch the real ones.
- **The final census figures are the revised ones** in [table 4709](https://sidra.ibge.gov.br/tabela/4709) (203,080,756 people). They include small corrections made after June 2023.
- **Towns were created and split** between censuses, mostly before 2000. We use the figure IBGE published for each town that existed.
- **Many estimates were tested.** The 22 annual estimates are descriptive and are not corrected for multiple comparisons.
- **The money figures are approximate.** Protection is inferred from the 2017 and 2021 estimates. For towns just below a threshold it agrees with TCU's table in 211 of 213 cases. Court orders and the reserve fund are ignored.

The two follow-up checks, the breakdown of revisions, the landing distance and the protection adjustment were added after the main tests.

## What to check next

The strongest next step is IBGE's record of reopened census tracts, or the public minutes of its [local census meetings](https://censo2022.ibge.gov.br/sobre/repac.html). If towns just below a step had more tracts reopened or more visits, extra counting effort would gain support. Someone could request those records under the access to information law.

## Updating

- `npm test` runs an independent count in `tests/fpm-thresholds.test.js`.
- `python3 scripts/fpm-thresholds.py --check` recomputes every result offline in about 20 seconds.
- `python3 scripts/fpm-thresholds.py --fetch DIR` rebuilds `data/fpm-populations.json` from IBGE. It needs `xlrd` and `openpyxl`.
