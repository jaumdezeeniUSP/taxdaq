# What we tried

## Question

Can the public record of tenders point to the companies that will later be punished under the Anti-Corruption Law? [Issue 6](https://github.com/Tokens4Humanity/taxdaq/issues/6) tracks corruption cases after they are known. A tool that points at contracts before a case exists would rest on warning signs: a single bidder, purchases without a tender, one buyer, rivals that never win. This test checks whether those signs say more than the size of a company already says.

Claude (`anthropic/claude-fable-5-2`) wrote and ran the test on 29 December 2026, with Python 3.11, numpy 2.4.6 and, for one extra check, scikit-learn 1.9.1. A second AI agent recomputed the main figures with its own code. No human has verified it yet.

## Data

- **Tenders.** The [monthly tender files](https://portaldatransparencia.gov.br/download-de-dados/licitacoes) of the Portal da Transparência for January 2017 to November 2018, 23 files. They cover federal buyers only. Each file lists the participants on record for every item and marks the winner. They hold 2,518,712 items with a participant on record and 92,818 companies. A company is the first eight digits of its CNPJ, so branches count with the head office.
- **Who is included.** 26,404 companies bid for at least 10 items and won at least 3. 26 of them already had a sanction that starts before 2019 and were removed. That leaves 26,378. The removal is incomplete: a ban that ended before today has left CEIS.
- **Purchases without a tender.** 694,985 of the items were bought without a tender, and 89 in 100 of these list one participant. A company that sells only this way wins almost every item it is listed in.
- **Outcome.** The company appears in [CNEP](https://portaldatransparencia.gov.br/download-de-dados/cnep), the register of companies punished under the [Anti-Corruption Law](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12846.htm), with a sanction that starts in 2019 or later. The copy is of 29 December 2026. 102 of the 26,378 companies are there, 0.39%.
- **Two other outcomes.** Declared unfit to contract in [CEIS](https://portaldatransparencia.gov.br/download-de-dados/ceis), 120 companies. Any entry in either register, 924 companies. Most of these are bans for not delivering or not signing a contract.
- **The order in time.** Every input is from 2017 and 2018. Every outcome starts in 2019 or later. The acts that were punished may be older than the tenders.
- **Campaign donors, for the cross below.** The [accounts of the 2014 elections](https://dadosabertos.tse.jus.br/dataset/prestacao-de-contas-eleitorais-2014) published by the electoral court, the last general election in which companies could donate. A donor is a company named as the donor in a receipt of a candidate, a committee or a party.

## Experiments

The plan was written before any sanction was joined to the tenders. It fixed the companies, the outcome, the inputs, the model and the rule: the flags add information only if the gain in AUC stays above zero when companies are drawn again, and the top 1% of scores holds more of the later-sanctioned companies.

The model is a logistic regression. Each company is scored by a model fitted on the other four fifths of the companies, and the split is repeated 20 times. AUC is the chance that a later-sanctioned company scores above another company: 0.5 is a coin, 1 is perfect.

- **Size:** items bid, items won and value won, in logarithms.
- **Flags:** the share of bids won; the share of wins in tenders where the company is the only participant on record; the share of wins without a tender; the share of wins that come from its top buyer; the share of contested wins beside a company that bid 5 or more items and never won; the largest share of contested wins beside one same company. Two yes or no columns say whether the company has a win in a tender and a contested win.

| Outcome             | Approach                 | How to repeat it                  |   AUC | Top 1% holds | Top 5% holds | Decision                  |
| ------------------- | ------------------------ | --------------------------------- | ----: | -----------: | -----------: | ------------------------- |
| Anti-Corruption Law | Size only                | `python3 scripts/tender-flags.py` | 0.763 |         8.7% |        27.7% | Keep as the floor         |
| Anti-Corruption Law | Size and flags           | Same command                      | 0.751 |         7.1% |        28.0% | No gain shown             |
| Anti-Corruption Law | Outcomes shuffled        | Same command                      | 0.495 |              |              | The control behaves       |
| Declared unfit      | Size only                | Same command                      | 0.730 |         2.8% |        16.4% |                           |
| Declared unfit      | Size and flags           | Same command                      | 0.727 |         2.2% |        17.9% | No gain shown             |
| Any entry           | Size only                | Same command                      | 0.743 |         3.6% |        15.4% |                           |
| Any entry           | Size and flags           | Same command                      | 0.759 |         5.3% |        18.7% | A small gain              |
| Anti-Corruption Law | Boosted trees, size only | Add `--explore`                   | 0.729 |              |        19.6% | Worse than the regression |
| Anti-Corruption Law | Boosted trees, all       | Add `--explore`                   | 0.755 |              |        22.4% | Below the floor of 0.763  |

For the main outcome the flags change AUC by −0.012. Over the 20 splits the change is between −0.016 and −0.005. When companies are drawn again 2,000 times it is between −0.034 and 0.001. By the rule written first, the flags add nothing. With shuffled outcomes the highest AUC in 200 runs is 0.598.

**Some signs point the other way.** Later sanction under the Anti-Corruption Law, for the fifth of companies highest on each input against the rest:

| Input                                         | Top fifth | The rest |
| --------------------------------------------- | --------: | -------: |
| Value won                                     |     0.87% |    0.27% |
| Share of contested wins beside a never-winner |     0.91% |    0.25% |
| Share of wins as the only participant         |     0.40% |    0.38% |
| Share of wins without a tender                |     0.07% |    0.53% |
| Share of bids won                             |     0.03% |    0.51% |

The top fifth is larger than a fifth where many companies tie at the highest value: 8,093 companies for wins without a tender and 6,874 for bids won.

**The last two rows are mostly one group.** 8,093 companies sold only without a tender, with a median of 21 items. 6 of them were later sanctioned. 6,359 of the 6,874 companies that won every item they bid for are in this group. So these two signs mostly mark small sellers that never entered a tender. They do not show that buying without a tender is safer.

**Boosted trees use the flags, and still do not pass the floor.** With trees, the flags raise AUC from 0.729 to 0.755. Both stay below the regression with size only, 0.763. This check was not in the plan and the trees were not tuned.

Checks that were not in the plan:

- **Narrower outcomes.** Sanctions by a federal body, 54 companies: AUC 0.829 with size only and 0.820 with the flags. Sanctions that cite fraud in tenders, 30 companies: 0.777 and 0.757.
- **More companies.** With at least 5 items bid and 1 won there are 37,633 companies and 138 later sanctioned: 0.794 and 0.785. Add `--min-bid 5 --min-won 1`.
- **Inside each tenth of value won.** Companies above the median of their tenth for wins beside a never-winner were later sanctioned in 61 of 9,305 cases, 0.66%, against 41 of 17,073, 0.24%. Much of this gap is not the flag. The lower group holds the 7,872 companies with no contested win, and 0.09% of those were later sanctioned. Among the 18,506 companies with a contested win the gap is 59 of 8,725, 0.68%, against 36 of 9,781, 0.37%. The second agent also held the number of rivals fixed and found 50 of 8,169, 0.61%, against 45 of 10,337, 0.44%. It is a weak lead, not a result.

## A cross with campaign donors

A second plan was written before donations were joined to anything. It keeps the companies, the outcome, the model and the rule, and adds two inputs: whether the company donated in 2014, and how much.

- **629 of the 26,378 companies donated in 2014,** 2.4%. Together they gave 501 million reais.
- **5 of the 629 donors were later sanctioned under the Anti-Corruption Law,** 0.79%, against 97 of the 25,749 others, 0.38%.
- **Size explains about a third of that gap, and the rest is within chance.** At the rate of the other companies, 2.4 donors would be expected. Donors are larger, and at the rate of the other companies in the same tenth of value won, 3.2 would be expected. 5 were seen. When 3.2 are expected, 5 or more turn up about 22 times in 100.
- **The two inputs add nothing to the model.** AUC is 0.763 with size only and 0.760 with donations added. When companies are drawn again 2,000 times the change is between −0.002 and 0.001. Add `--donations` to repeat it.
- **The test is weak.** With 5 cases, a rate from about half to about three and a half times the expected one fits the count. It could only have seen a large effect.
- **The other outcomes.** Declared unfit: 4 donors seen, 3.7 expected. Any entry: 24 seen, 28.4 expected.

## Recommendation

- **Do not build a tool that points at companies from these flags.** On this test they do not find the later-sanctioned companies better than size does. Two of the best-known signs, purchases without a tender and a high share of wins, mark a group of small sellers that was sanctioned less often.
- **Size alone finds some.** The top 5% of companies by the size model is 1,319 companies. It holds about 28 of the 102 later sanctioned. About 98 in 100 of the companies on such a list were not later sanctioned.
- **The same pipeline does find something when it is there.** For any entry in the registers, mostly bans for not delivering, the flags raise AUC by 0.016 in every one of the 20 splits. Companies that won under a tenth of their bids got an entry more often: 327 of 5,508, 5.9%, against 17 of 6,874, 0.2%, of those that won every bid.
- **One weak lead may be worth a new test:** wins beside companies that never win, with the number of rivals held fixed and a plan written first.
- **This test cannot tell whether donating in 2014 marks the companies later sanctioned:** 5 seen against 3.2 expected.

What this test cannot say:

- **A sanction is not corruption, and no sanction is not innocence.** The outcome is what the state found and punished. If the state mostly finds large companies, size will predict the outcome whatever the truth is. The flags may mark corruption that is never punished. This test cannot see that.
- **The sanction may be about something else.** CNEP holds sanctions by federal, state and city bodies, and for acts that are not tenders, such as a bribe to an inspector. The tenders here are federal only.
- **CEIS mostly lists sanctions still in force.** 74 in 100 of its company rows start in 2025 or 2026. Shorter sanctions of 2019 to 2024 have left the file, so the two CEIS outcomes undercount. In CNEP 1,827 of the 1,868 company rows have no end date.
- **23 months and 102 companies.** We planned for more years. The portal began to ask for a human check after automated downloads, and we stopped there.
- **"The only participant on record" is what the file shows.** We did not confirm how the portal records bidders that are excluded.
- **Two columns were not in the written plan:** whether the company has a win in a tender and a contested win. They were added with the flags before any outcome was seen. One flag was redefined at the same stage, from contested bids to contested wins, to fit in memory.
- **Only companies were scored.** Buyers, items and prices were not. A price check against earlier bids, as in [discussion 10](https://github.com/orgs/Tokens4Humanity/discussions/10), is a different test.

The flags would be worth another look if, on other years, they raised AUC over size by more than 0.02 with an interval above zero.

The donations cross counts only a donation made in the company's own name in 2014. A donation by an owner, by another company of the same group, or in another year is not seen. 15 of the companies appear only as the original donor of money that a party or a committee passed on, and are not counted as donors. None of them was later sanctioned.

The registers are published again every day, and the portal offers only the current copy. A later run reads a later copy, so its counts will differ a little. The script writes no company name or number.

## Reproduction on 29 December 2026

A second run using the register downloads below reproduced the main result. Among 26,378 companies, 102 were later sanctioned under the Anti-Corruption Law. AUC was 0.763 for size alone and 0.751 with the tender flags. The donation check also found 629 donors, five of whom were later sanctioned.

The broader count of companies with any entry in either register was 925 in this run and 924 in the original analysis. For that secondary outcome, AUC was 0.742 for size alone and 0.759 with the flags. Keep the download date and file hashes with each run so that changes in the source files can be identified.

| Register archive    | SHA-256                                                            |
| ------------------- | ------------------------------------------------------------------ |
| `ceis-20261229.zip` | `3787b204e2cba2bb6fba857be2a56bd001c34f3ce7e1756f7ffcbed86fdd65ba` |
| `cnep-20261229.zip` | `3cd4a0c4b7c57ad26248b1b1abb69d615f195e39158db2c171114c9a1f86346d` |
