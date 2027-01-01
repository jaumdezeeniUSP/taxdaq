# Leniency agreements: agreed and paid

Verified on 30 December 2026. This is a second slice for [issue 6](https://github.com/Tokens4Humanity/taxdaq/issues/6), which asks how much money has actually come back. The [first check](cases.md) traced two cases by hand. This one takes a whole official list: every leniency agreement signed by Brazil’s Comptroller General (CGU) and Attorney General (AGU), with the amount agreed and each payment. `data/leniency.json` holds 38 agreements and 532 payments. The page `/municipal-alerts` shows its payments to town health funds.

A leniency agreement is a signed settlement under Brazil’s anti-corruption law. A company admits the acts, cooperates and agrees to pay. The State publishes the company, the amount, the payments and their recipients, so no name or figure in the file is a claim of ours. One thing is ours: the classing of each recipient as returned, penalty or court account, described under Rules.

## What the data supports

All amounts are in Brazilian reais. The panel was refreshed on 30 December 2026. Its latest payment is dated 2 December 2026.

|                                                          |               Amount | Share |
| -------------------------------------------------------- | -------------------: | ----: |
| Agreed in 38 agreements, 10 July 2017 to 19 October 2026 | R$ 20,193,392,359.76 |       |
| Principal recorded as paid                               | R$ 11,090,809,997.32 | 54.9% |
| Principal not yet paid                                   |  R$ 9,102,582,412.18 | 45.1% |

- **Unpaid principal.** It is R$ 49.74 more than agreed minus paid, because four agreements show principal slightly above the amount agreed and their balance is held at zero.
- **Status.** 25 agreements are marked settled and 12 in progress. One has no status in the source, so it is counted as unknown.
- **The 12 in progress** agreed R$ 14,481,788,194.66 and have R$ 5,379,205,782.55 of principal recorded as paid, which is 37.1%.
- **Five agreements hold 76.7% of the unpaid principal**, R$ 6,977,332,948.07. One of the five, signed on 28 December 2022, has no payment on record.
- **Seven of the 12 carry a note** from the Comptroller General that the company asked to change the schedule, the amounts or the means of payment, and that the request is pending. One of the seven notes also says the agreement was rescinded in 2022 and that an appeal suspended the rescission.

The panel also lists each payment with its date and recipient. These are cash amounts on the day of payment, R$ 11,427,440,873.75 in all.

| Where the cash went                              |              Amount | Share |
| ------------------------------------------------ | ------------------: | ----: |
| Public bodies and funds named as recipients (72) | R$ 8,962,645,632.82 | 78.4% |
| Fines paid to the federal Treasury               | R$ 2,194,503,371.48 | 19.2% |
| Court accounts                                   |   R$ 270,291,869.45 |  2.4% |

- Petrobras received R$ 6,353,889,857.37, the largest share. The Union received R$ 1,851,131,578.91 as reimbursement, apart from the fines.
- 41 municipal and 6 state health funds received R$ 80,604,368.42 from two agreements. The 41 municipal funds received R$ 34,049,423.48 of it.
- The cash paid is R$ 336,630,876.43 above the principal paid. The panel says the cash includes inflation adjustment and late fees. We did not check that this explains the whole difference.

## What it does not say

- **No contract value, no suspected exposure, no frozen assets.** The panel starts at the signed agreement.
- **No split of the amount agreed** into damage, the company’s gain and the fine. That split is in Annex III of each agreement, a PDF. The [first check](cases.md) read one of them. So the amount agreed is not a loss found.
- **No balance in today’s money.** Principal is counted in the prices of the signing date. The panel says the figures are subject to review and are not proof of payment or of the balance owed.
- **No later rulings.** The notes mention pending requests. The panel has no field for a court decision that changes an agreement.
- **Only federal agreements with CGU and AGU.** Agreements with prosecutors, with states or with towns are not in it. Neither are fines and debts set by the Federal Court of Accounts.

## Rules

- **One agreement, one ID.** `BR-LENIENCY-` and the case number the Comptroller General gives the agreement, such as `BR-LENIENCY-82`.
- **Agreed is not paid.** The amount agreed is an order. Only a dated payment row counts as cash.
- **Each payment counts once, under the kind of its recipient.** The file lists every recipient with its kind. A fine paid to the Treasury is a penalty. A deposit in a court account is not shown as received by anyone. Everything else went to a public body or fund that the panel names, and is entered as returned. That classing is ours.
- **Two measures of paid are never added or subtracted.** Principal paid is the panel’s running figure in signing-date prices. The payment rows are cash on their date. The share paid uses principal over agreed, both in the same prices.
- **The same money in two files counts once.** Agreement 82 is the case `BR-PETROBRAS-FREEPOINT` in `data/cases.json`. The record says so, and a test checks that both files show the same payments to the cent. A total over both files must skip one of them.
- **Unknown stays unknown.** A missing status is not read as settled. An agreement with no payment row has nothing paid.
- **Companies as the State names them.** One agreement is with a one-owner firm that carries the name of a person. The file keeps its amounts and leaves out the name, the tax number and the link.

## Checks

`scripts/leniency.py` rebuilds the file and stops if a check fails. On 30 December 2026:

| Check                                                    | Result                                                                |
| -------------------------------------------------------- | --------------------------------------------------------------------- |
| Agreements against the panel’s own count                 | 38 and 38                                                             |
| Agreed amounts against the panel’s own sum               | Equal, R$ 20,193,392,359.76                                           |
| Agreed amounts against the total printed on the CGU list | Equal, R$ 20,193,392,359.76                                           |
| Principal paid against the panel’s own sum               | Equal after rounding three values to the cent, R$ 11,090,809,997.32   |
| Payment rows against the panel’s own count               | 534: 532 payments and 2 rows of zero, which are dropped               |
| Payments against the panel’s own sum                     | Equal, R$ 11,442,818,590.80, with the inflation entry described below |
| Duplicate agreement numbers or company names             | None                                                                  |
| Missing values                                           | One status, and one agreement with no payment                         |
| Payments for an agreement that is not listed             | None                                                                  |

What the checks turned up:

- **One row of the CGU list differs from the panel by R$ 10.** The list shows R$ 110,882,122.19 for one agreement and the panel R$ 110,882,112.19. The rows of the list add up to R$ 20,193,392,369.76, which is R$ 10 more than the total printed under them. The file follows the panel.
- **Two identical payment rows.** One agreement has two rows of R$ 9,152,273.58 to a court account on 18 December 2018. The panel counts both, and so does the file. We cannot tell whether one is a double entry.
- **One row is not cash.** A row of R$ 15,377,717.05 is labelled as an accounting adjustment for inflation. It is kept with its own kind and left out of the cash total.
- **Five payments are dated before their agreement was signed**, four on one agreement and one on another, R$ 88,738,731.74 in all. The file keeps the dates as published.
- **Settled does not always mean equal to the cent.** In six settled agreements the principal paid differs from the amount agreed, by R$ 0.01 to R$ 0.04 in five and by R$ 49.69 in one.
- **One recipient is spelled two ways.** The same bank appears with and without its short name. The file keeps both spellings.

## Other sources looked at

Each row was reached by a real request on 30 December 2026.

| Source                                                                                                                                                                                          | Format                                             | What it gives                                                                                                                                                        | Why it was not used                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| [CGU panel of leniency agreements](https://app.powerbi.com/view?r=eyJrIjoiZTU2MWI0MjYtY2EzOS00NzYyLTg3MWQtYWE3MmFiMmY0ODM4IiwidCI6IjY2NzhkOWZlLTA5MjEtNDE3ZC04NDExLTVmMWMxOGRlZmJiYiJ9), chosen | Power BI report, tables readable by a public query | Company, tax number, signing date, end date, amount agreed, principal paid, status, note; each payment with date and recipient. The panel says it is updated monthly | Used                                                                                                                                           |
| [CGU list of agreements](https://www.gov.br/cgu/pt-br/assuntos/integridade-privada/acordo-leniencia/acordos-celebrados)                                                                         | HTML table                                         | Year, company, amount agreed, links to the agreement and its annexes, a printed total                                                                                | No payments. Used as a check                                                                                                                   |
| [Portal da Transparência open data](https://portaldatransparencia.gov.br/download-de-dados/acordos-leniencia)                                                                                   | Daily ZIP with two CSV files, semicolons, Latin-1  | 153 rows for 58 agreement IDs: company, tax number, start and end dates, status, process number, terms as free text                                                  | No column for an amount. 21 of the 58 IDs give a total in reais inside the text, and 17 of those equal a panel amount to the cent. No payments |
| [Federal Court of Accounts, judgments](https://sites.tcu.gov.br/dados-abertos/webservices-tcu/)                                                                                                 | JSON web service                                   | Number, date, chamber, rapporteur, status and links to the text of each judgment                                                                                     | No field for the debt or fine, and none for what was collected. Amounts are in the text                                                        |
| [Federal Court of Accounts, lists of sanctioned people](https://sites.tcu.gov.br/dados-abertos/inidoneos-irregulares/)                                                                          | Downloads and web services                         | Names and tax numbers of people with accounts judged irregular                                                                                                       | Lists private individuals, which this project does not publish                                                                                 |
| [Attorney General, open data](https://www.gov.br/agu/pt-br/acesso-a-informacao/copy_of_dados-abertos)                                                                                           | A page with the open data plan as PDF files        | No table of recoveries by case found on the page                                                                                                                     | Not assessed further                                                                                                                           |

We did not find, by request, the yearly figures of the Federal Court of Accounts on amounts condemned against amounts collected, or the recovered-assets figures of the Federal Prosecution. The addresses we tried returned errors. They are not assessed here.

**Reuse terms.** The CGU site states a Creative Commons Attribution-NoDerivs 3.0 licence for its content. The panel and the open data download page state no licence. The file holds facts and figures from them, with the source named.

## Limits

- The panel is a dashboard, not a download. The script reads the two tables behind it with the same public query the panel’s own page sends. That address can change without notice. The script then fails and writes nothing.
- The panel shows the current state only. An earlier state cannot be rebuilt from it. Payments carry dates, so cash can be read as of any day. Principal paid and status cannot.
- The file hash of the panel covers the rows read, not the raw answer, because the raw answer carries a time stamp.
- Agreements in a foreign currency are shown by the source in reais. The file stores no exchange rate.
- Returned means paid to a body the panel names. The 72 recipients include state companies, public banks, health funds and four pension funds. We did not check that each one was the body that lost the money, or that the money was used.
- The amount agreed mixes damage, forfeited gain and fine. Without the annexes, this file cannot say how much of it is a loss.
- Money credited between countries is not visible here. The first check found one agreement where another country said it would credit part of its own penalty.

## Updating

- Run `python3 scripts/leniency.py` from the repository root. It rebuilds `data/leniency.json` and prints each check.
- Run `python3 scripts/leniency.py DIRECTORY` to also keep the raw answers in that directory.
- Then run `npm test`. The tests hold the totals of 30 December 2026, so a new payment changes them. Update the figures in the tests and in this note together.
