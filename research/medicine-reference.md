# What should this medicine cost?

Checked on 30 December 2026. [The page](https://taxdaq.org/medicine-prices) · [The plan, written first](../docs/experiments/medicine-reference/plan.md) · [All test figures](../data/medicine-reference.json)

## The answer

Public records can give a price range for 2,681 pairs of medicine and package in Brazil. On 54,835 items bought later, which the range had not seen, its middle price was typically 16% away from the price paid. A plain median of the same records was 17% away. The range works less well for small and direct purchases.

**Who can use it.** A buyer in a small town with one afternoon. A citizen reading a contract. An auditor choosing where to look.

**What they would do differently.** The buyer pastes a range into the purchase file, with its evidence and its warnings, and looks at the no-seller table before setting the estimate. The citizen asks for the price research instead of guessing. The auditor starts with the prices furthest above the range, and checks the unit, the size and the kind of purchase first.

This is not legal or procurement advice. A high price is a question, not proof. The range is not a line between fair and unfair. Our files name no buyer and no company. The official records we link to do.

**Words.** A purchase here is one item won, not a whole auction. The 54,835 items come from 4,530 auctions or direct purchases. The 2,681 pairs cover 2,139 catalog codes. 899 of them have fewer than 10 buyers, and the page says so.

## How the range is made

- **Records.** 274,063 medicine awards on Compras.gov.br and 61,441 reports in the Banco de Preços em Saúde (BPS), from January 2025 to December 2026. We dropped 25,138 rows with a missing or contradictory unit, 966 with no unit price and 1 bought abroad. We joined 5,018 lots of the same win and removed 7,017 repeats across the two sources. 297,364 purchases remain.
- **Same thing.** Same catalog code (CATMAT), unit and content. A tablet is never compared with a box.
- **Range.** Lower quarter, middle and upper quarter of the last 12 months. Each buyer weighs the same. A medicine needs 5 buyers. Under 10, the page says the evidence is thin.
- **Fair comparison.** Each medicine has its own slope for quantity, pulled toward the slope of all medicines. Each region has one step. We chose this on January to June 2026.
- **Ceiling.** The CMED list of December 2026. We match on substance, strength, release, form and content, and found a ceiling for 1,365 pairs. The page shows the lowest and highest ceiling among the products that fit. Each product has its own.

## Why do prices differ?

For a typical medicine, the upper quarter of prices starts 34% above the lower quarter. After adjusting, 31%.

| Fact about the purchase                 | Share of the differences it explains (95% range) |
| --------------------------------------- | -----------------------------------------------: |
| Quantity                                |                                 17% (14% to 19%) |
| Purchase method (registration, auction) |                                    6% (4% to 7%) |
| Level of government                     |                                    3% (1% to 4%) |
| Region                                  |                                    2% (1% to 4%) |
| Month                                   |                                         about 0% |
| All together                            |                                 21% (19% to 24%) |

Shares are measured on buyers the model had not seen. Ten times the quantity goes with a price 14% lower. Four fifths of the differences stay unexplained. The records do not say the delivery distance or how fast the buyer pays. They do say the purchase method and, in BPS, whether a court ordered it. That is a sign of urgency, but the range does not adjust for it. The next section shows what this costs.

## Tests

For each month from July to December 2026 we built the range only from the 12 months before it, using only records that were already public. Ranges draw whole buyers again.

| Guess                                   | Purchases |          Typical error |
| --------------------------------------- | --------: | ---------------------: |
| **This range**                          |    54,835 | **15.6%** (14.9–16.4%) |
| Plain median of the same records        |    54,835 |     16.6% (15.6–17.5%) |
| BPS alone                               |    38,436 |     18.0% (16.9–19.1%) |
| This range, same purchases as BPS       |    38,436 |     15.3% (14.6–16.1%) |
| This range, buyers new to that medicine |    36,838 |     16.4% (15.6–17.3%) |
| This range, cities only                 |    23,390 |     15.7% (14.7–17.0%) |
| The price of another medicine (placebo) |    54,835 |                   573% |

- **The gain over a plain median is small, and not for everyone.** Over all items our typical error is 1.0 point lower (0.3 to 1.5), and the average error of the three quarters together is 10% lower. The plain range holds 49% of new prices, against our 46%.
- **Is the range honest?** Half of new prices should fall inside. 46.2% did (44.8% to 47.6%), with 26.5% below and 27.2% above. The plan allowed 40% to 60%. If each buyer counts the same, 39.0% fall inside and 38.7% above, just outside that limit. So the range is too narrow, and it leans against those who buy little.

### Who the range serves badly

We added this table after an outside review. In a range that works, every row has 50% inside and 25% above.

| Items                                    |  Count | Inside | Above (95% range) | Typical price over the middle |
| ---------------------------------------- | -----: | -----: | ----------------: | ----------------------------: |
| All                                      | 54,835 |    46% |  27% (26% to 29%) |                          1.00 |
| Under 10 units                           |    821 |    25% |  60% (53% to 65%) |                          1.47 |
| 10 to 99 units                           |  4,266 |    32% |  43% (39% to 46%) |                          1.07 |
| 100 to 499 units                         | 11,028 |    39% |  30% (28% to 32%) |                          1.00 |
| 500 to 9,999 units                       | 23,126 |    47% |  24% (22% to 25%) |                          0.98 |
| 10,000 units or more                     | 15,594 |    56% |  25% (22% to 27%) |                          1.02 |
| Auction                                  | 51,007 |    48% |  25% (23% to 27%) |                          0.99 |
| Auction, under 500 units                 | 13,248 |    39% |  29% (27% to 32%) |                          0.99 |
| Direct purchase, no auction (dispensa)   |  3,686 |    28% |  56% (51% to 60%) |                          1.28 |
| Direct purchase, under 500 units         |  2,775 |    25% |  60% (55% to 65%) |                          1.38 |
| Direct purchase, 500 units or more       |    911 |    38% |  42% (34% to 50%) |                          1.09 |
| Court order, BPS only                    |    115 |    47% |  31% (25% to 42%) |                          1.01 |
| Buyers with 4 items or fewer in the test |    570 |    36% |  45% (40% to 50%) |                          1.12 |

A price above the range means little when the purchase is direct or under 100 units. The page says this beside the result.

### Where the plain median does better

| Items               |  Count | This range | Plain median | Plain less ours, 95% range, points |
| ------------------- | -----: | ---------: | -----------: | ---------------------------------: |
| Compras.gov.br      | 49,500 |      15.2% |        16.5% |                         0.7 to 1.8 |
| BPS                 |  5,335 |      19.7% |    **16.7%** |                       -5.7 to -0.4 |
| Cities              | 23,390 |      15.7% |        16.1% |                        -0.6 to 1.3 |
| Under R$ 100 a unit | 50,746 |      15.7% |        16.7% |                         0.5 to 1.7 |
| R$ 100 or more      |  4,089 |      13.1% |    **11.0%** |                       -3.3 to -1.1 |
| R$ 300 or more      |  2,156 |      11.2% |     **6.8%** |                       -5.2 to -3.4 |
| R$ 1,000 or more    |  1,136 |      10.6% |     **6.0%** |                       -5.5 to -3.8 |

The price bands use the plain median, which is known before the purchase. On the error of the three quarters together, ours is better or equal up to R$ 300. Above that, the plain median wins on this measure too. For the expensive medicines the same held in January to June. In BPS it did not. We kept the method of the plan, because we saw this only after the test. A plain median for medicines above R$ 300 is a good next step, to be tested on new months.

### A low estimate and no seller

We drew 1,200 purchases at random and asked for all their items, sold or not. Most replies could not be used at first: 935 had no catalog code on any item, 89 had only secret estimates and 7 were empty. The first result came from only 138 purchases by 102 buyers. Then we matched the other items by their text. A text stands for a catalog code when at least 90% of the known items with that text have it. This gave 9,158 other items, from 497 purchases by 267 buyers. 11 of these purchases are also in the first sample, with different items. The page uses this larger sample.

| Estimate ÷ our middle price | Items | No seller, 497 purchases (95% range) | Paid ÷ our middle price | No seller, first 138 purchases |
| --------------------------- | ----: | -----------------------------------: | ----------------------: | -----------------------------: |
| under 0.5                   |    57 |                         37% (20–56%) |                    0.28 |                   48% (25–71%) |
| 0.5 to 0.75                 |   280 |                         50% (36–63%) |                    0.65 |                   59% (43–72%) |
| 0.75 to 1                   | 1,683 |                         38% (29–46%) |                    0.85 |                   40% (34–47%) |
| 1 to 1.25                   | 2,643 |                         19% (15–25%) |                    0.98 |                   28% (23–32%) |
| 1.25 to 1.5                 | 1,566 |                          10% (7–12%) |                    1.05 |                    12% (8–19%) |
| 1.5 to 2                    | 1,352 |                           9% (7–11%) |                    1.09 |                    10% (6–15%) |
| 2 to 3                      |   891 |                           7% (5–10%) |                    1.18 |                     9% (5–18%) |
| 3 to 10                     |   686 |                           7% (4–10%) |                    1.25 |                     5% (2–12%) |

"No seller" means the item ended as deserto (nobody bid) or fracassado (bids came but failed). About half were fracassado.

The same holds inside one purchase, where buyer, place and terms are equal. In the larger sample, items under 0.75 went without a seller 17 points more often than items from 0.75 to 1.5 (11 to 24 points, 110 purchases). Items from 0.75 to 1.25 did so 13 points more often than items from 1.25 to 2 (10 to 16 points, 306 purchases).

This is not proof of cause. A low estimate also caps the price that can be paid. We drew purchases with at least three medicines sold, so the true share without a seller is higher. An unsold item is found by its text only if the same text was sold somewhere, which can also lower the share.

**The rule comes first.** The federal rule [IN SEGES/ME 65/2021](https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-seges-me-no-65-de-7-de-julho-de-2021) limits this. If the estimate comes only from official price systems, it cannot be above their median (art. 6, § 6). Otherwise the buyer can add or subtract a percentage, to attract the market and reduce the risk of overpricing (art. 6, § 2). The rule also binds states and cities when they spend voluntary federal transfers (art. 1, § 2).

### The buyer's estimate and the price paid

Buyers usually set the estimate as a maximum. In 99.8% of the items the price paid was at or below it. So its distance to the price paid does not measure the buyer's skill, and we do not claim to do better than the buyer.

We joined 14,678 sold items in 671 purchases by record number. The table shows the typical distance to the price paid.

| Items   |  Count |          Estimate |  Our middle price |
| ------- | -----: | ----------------: | ----------------: |
| All     | 14,678 | 30.4% (25.4–36.4) | 15.8% (14.9–17.1) |
| Cities  |  7,571 | 38.1% (29.2–50.0) | 15.0% (13.6–16.4) |
| States  |  1,811 | 21.1% (14.2–26.1) | 16.5% (15.0–18.4) |
| Federal |  5,296 | 23.9% (17.6–30.4) | 17.3% (15.4–19.4) |

If we take one usual discount off every estimate, the distance is 27.4% (26.3 to 29.8). In the first, small sample it was 42.5%, against 15.3% for ours. There the split was 67% for cities, 31% for federal buyers and 8% for states. The states were closer than ours (15%), but on only 303 items, and the larger sample does not repeat it.

## Are the matches right?

- **One by one.** We drew 200 rows and read what the buyer typed. No person has checked this reading yet. 180 were right, 3 wrong and 17 unclear. The error rate is between 1.5% (0.5% to 4.3%) and 10% (6.6% to 14.9%), if every unclear row is wrong. The plan asked for less than 5%, and this does not show that we met it. In at least 151 of the 180, the text only repeats the catalog or does not name the medicine. There the check shows that nothing contradicts the match. It cannot show that the buyer chose the right catalog entry. [The list](../data/medicine-reference-check.csv) has the record numbers and verdicts, so anyone can look a row up.
- **By registration.** In BPS, buyers also type the Anvisa registration. For 19,180 purchases of tablets and capsules, the registered product disagreed on the substance in 0.6%, on the strength in 1.6% and on the form in 1.2%. For other forms the strength differed in 12% and the form or content in 11%. Many of these are two ways to write one thing, such as bottle and ampoule, and we did not sort them all.

## Prices above and below

The plan asked how much money would be freed if prices above the range came down to the middle. We no longer use that figure, because it follows from the method. By design about a quarter of prices sit above any such range, even if every price is good.

The tested items add up to R$ 8.8 billion awarded. Both sides, as a share of that value:

| Distance to the middle price  |                 All | Cities | States | Federal |
| ----------------------------- | ------------------: | -----: | -----: | ------: |
| Of the prices above the range | 5.3% (2.8% to 8.9%) |   8.6% |   7.3% |    3.1% |
| Of the prices below the range |   41% (4.6% to 71%) |   4.1% |    13% |     68% |

Ten very large purchases make up 81% of the second line, so it is very uncertain. If every price moved to the middle, the total would go up, not down. So this table does not measure waste or savings. Most awards are also price registrations, where the quantity is a maximum. We left out 1,130 items more than ten times away from the middle as likely unit errors.

## Prices above the legal ceiling

For 46 of the 1,365 pairs with a ceiling, the middle price itself is above the highest ceiling we found.

- **23** are between the ceiling for sales to government (PMVG) and the factory price (PF). Many have one known brand, so the match looks right. We do not know the reason. A CMED specialist should look.
- **2** are explained by products that the list marks as not sold in 2025. We leave those products out.
- **21** are above both prices, 14 of them by 10% or less. Sulfadiazine 500 mg is a likely mismatch: its ceiling comes from one product, at R$ 0.36, and buyers paid about R$ 1.85.

For these 46 the page gives no ceiling verdict and says that we may have missed a product. For the others it says that a price above the ceiling can be a missed product and is not proof. Of all items with a ceiling, 2.7% (2,163 of 79,903) are above it, after leaving out likely unit errors.

## Changes from the plan

- After the tests, we corrected how the script counts units in CMED boxes. It changed ceilings and the registration check, not the ranges or the tests on later purchases.
- The first sample of 200 rows showed units that contradict the name, such as a tablet of an injection, and vials of unknown size. We added a rule and read a new sample. The counts above are for the new one. We did not keep the verdicts of the first, so we cannot give its error rate.
- The placebo swaps each medicine with the next one in number of buyers. The plan said "similar rank" without saying of what.
- The purchase sample is drawn by hash, 1,200 of 2,323, because an early draw lost purchase codes that start with zero. We fixed that before looking at any result.
- The plan joined ceilings through the Anvisa registrations in BPS. Those cover few medicines, so we also match by name, strength and form. The registrations teach us which name on the list is which.
- "Buyers equal", "cities only" and the paired comparison with the plain median are extra checks. We added the last one after the first run.
- After an outside review we added the tables by size and kind of purchase, the places where the plain median wins, the larger samples for estimates, and the lower side of the money table. We took the money figure off the page.
- We reworded one sentence of the plan, on the open data for estimates, because the project's language check misread it. The meaning is the same.

## Prior work

- [Medicamentos Transparentes](https://medicamentos.transparencia.org.br/), by Transparência Brasil, is a free price basket built from the national portal. It lets buyers find, filter and save single purchases. Ours gives one price range adjusted for quantity and region, joins BPS and the ceiling, and publishes tests on unseen purchases. The two work well together.
- [Oliveira da Silva and others (2025)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12696822/) compared prices paid by up to 3,815 cities. Cities in the North and Northeast paid more, and those that bought together paid less.
- [The first benchmark here](procurement-prices.md) followed simvastatin 20 mg in seven cities and froze the comparison before each bid closed. We keep that rule and extend it to the whole country. It also suggested BPS as the next source.
- Compras.gov.br has its own price research tool for registered buyers, and the Ministry of Health publishes a BPS price panel.

A brief search found no public tool that tests its medicine price range on later purchases. We may have missed one.

## Limits

- Cities that use other purchasing systems and do not report to BPS are missing.
- Two catalog codes can describe the same medicine. We keep them apart, so some ranges have fewer buyers than they could.
- The ceiling match can miss products or mix versions that share a name, such as coated and plain tablets or liposomal and plain amphotericin B. Check the exact product on the CMED list.
- The file download on the page comes from Compras.gov.br. It has the newest 500 items of the catalog code, in all packages, and no BPS item.
- The links to single purchases open a government site that asks for a human check. We confirmed that the addresses load, not the content behind the check.

## Sources and terms

- [Compras.gov.br open data](https://dadosabertos.compras.gov.br/swagger-ui/index.html): prices paid, catalog and purchase items.
- [BPS, Ministry of Health](https://dadosabertos.saude.gov.br/dataset/bps): yearly files. The dataset page did not open for us, so we could not read its own license.
- [CMED price lists, Anvisa](https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/cmed/precos), published on 24 December 2026.

**Can we reuse them?** Two official texts matter, and they do not say the same.

- [Decree 8.777/2016](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2016/decreto/d8777.htm), art. 4, is quoted below. In short, data released by the federal executive are free to use. [Law 14.129/2021](https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14129.htm), art. 29, is similar.
- The [Compras.gov.br](https://www.gov.br/compras/pt-br), [Ministry of Health](https://www.gov.br/saude/pt-br/acesso-a-informacao/banco-de-precos) and [Anvisa](https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/cmed/precos) pages say in the footer that all content of the site is under [Creative Commons BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR), which does not allow adapted versions. We do not know if this reaches the data.

Decree 8.777/2016, art. 4:

> Os dados disponibilizados pelo Poder Executivo federal e as informações de transparência ativa são de livre utilização pelos Poderes Públicos e pela sociedade.

We credit the three sources and publish only figures derived from them, plus record numbers. Please confirm the terms before publishing.

## Repeat it

```sh
python3 scripts/medicine-reference.py          # downloads and rebuilds public/medicine-prices.json, about an hour
python3 scripts/medicine-reference-check.py    # every figure on this page, about five minutes plus 1,200 downloads
python3 -m unittest tests/medicine_reference_test.py
npm test
```

Both scripts need Python 3.11 or newer and numpy. To refresh, delete `work/medicines` and run the first one. Government records change, so a new run can differ a little.
