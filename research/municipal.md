# Municipal audits

Verified on 29 December 2026. The page follows the findings of federal audits in ten Brazilian towns and shows the last step that public records reveal for the agreements behind them. `data/municipal.json` holds the findings and `data/agreements.json` holds the first copy of the statuses, from the government file of 11 December 2026.

## The towns

The Comptroller General (CGU) drew towns in public lotteries and audited the federal money they received. Its [report portal](https://eaud.cgu.gov.br) holds 842 reports titled “Sorteio de Municípios” from lotteries 20 to 33. We ranked them by the SHA-256 of `2026-12-29|<report id>` and took the ten lowest, before reading any report. Anyone can repeat the draw.

| Town             | State | Lottery | Report                                                       |
| ---------------- | ----- | ------- | ------------------------------------------------------------ |
| Sud Mennucci     | SP    | 27      | [867942](https://eaud.cgu.gov.br/relatorios/download/867942) |
| Ribeira          | SP    | 25      | [868075](https://eaud.cgu.gov.br/relatorios/download/868075) |
| Ourém            | PA    | 21      | [868361](https://eaud.cgu.gov.br/relatorios/download/868361) |
| Chuvisca         | RS    | 22      | [868281](https://eaud.cgu.gov.br/relatorios/download/868281) |
| Camocim          | CE    | 28      | [867931](https://eaud.cgu.gov.br/relatorios/download/867931) |
| Alagoa           | MG    | 25      | [868115](https://eaud.cgu.gov.br/relatorios/download/868115) |
| Francisco Dantas | RN    | 27      | [867956](https://eaud.cgu.gov.br/relatorios/download/867956) |
| Divinésia        | MG    | 24      | [868180](https://eaud.cgu.gov.br/relatorios/download/868180) |
| Macapá           | AP    | 20      | [868450](https://eaud.cgu.gov.br/relatorios/download/868450) |
| Formosa          | GO    | 21      | [868378](https://eaud.cgu.gov.br/relatorios/download/868378) |

## Rules

- **Findings.** `scripts/municipal.py` reads the PDF of each report. It keeps the number and title of every finding, the ministry, the amount audited and the total the report prints. The build stops if the numbers in the body differ from the list in the report’s own summary. The ten reports hold 540 findings.
- **Matching.** A block of findings is linked to an agreement only by a number printed in that block. Most headings print the agreement number of SIAFI, the federal accounting system. Otherwise the first number in the text that belongs to an agreement or contract of the same town is used. A similar object or amount is never enough. A block without such a number has no record to follow. The block of finding 1.1.2 in Formosa names agreement 484847 in its heading and also covers 484340 and 484846 in its text. It is linked to the first.
- **Withheld titles.** Six titles point at one person or company: 3.2.7 in Ribeira, 4.1.1 in Alagoa, 1.1.3 and 3.1.6 in Chuvisca, 3.1.3 in Francisco Dantas and 4.4.12 in Macapá. The page shows the number and links to the report instead. A finding is not a conviction, and those named may have answered it since. Finding 2.1.1 in Ribeira has no title because the report prints only “X”.

## What a status means

Statuses come from the [open file of federal agreements](https://portaldatransparencia.gov.br/download-de-dados/convenios), described in its [data dictionary](https://portaldatransparencia.gov.br/dicionario-de-dados/convenios). The meanings below follow a [glossary](https://tce.pb.gov.br/wp-content/uploads/2024/12/glossario.pdf) that adapts the SIAFI manual. The grouping is ours.

| Step on the page        | Official status                                                                   | Meaning                                                                                |
| ----------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Completed               | `CONCLUÍDO`, accounts approved, with or without reservations                      | The agreement ended with the due process of rendering accounts                         |
| Default suspended       | `INADIMPLÊNCIA SUSPENSA`                                                          | The holder asked a court or agency to suspend the default. The decision is provisional |
| In default              | `INADIMPLENTE`, accounts rejected                                                 | Documents or accounts are late, or the accounts were rejected                          |
| Closed, no reason given | `ARQUIVADO`, `BAIXADO`, `CANCELADO`, `CONVÊNIO ANULADO`, `EXCLUÍDO`, `RESCINDIDO` | The record was closed in another way. The file does not say why                        |
| In progress             | Any other status, including one added later                                       | No final step is on record                                                             |

The glossary says `ARQUIVADO` is for agreements that ended by 25 July 2002. The three archived agreements here ended in 2007 and 2008, so that definition does not explain them.

## The live check

Once a day `src/municipal-feed.js` reads the date of the newest file on the open data page. A date already seen downloads nothing. A newer file, a ZIP of about 70 MB, is read as a stream and only the agreements we follow are kept. Each change of status is stored with the date of the file that showed it. An older date, a missing agreement or column, or an incomplete file stops the update and the last good copy stays.

## Limits

- A status covers a whole agreement, not a finding. `CONCLUÍDO` does not say that a finding was corrected.
- An audit finding is not a conviction.
- Court cases, decisions of the Federal Court of Accounts (TCU) and repayments are not connected. No record here does not mean that nothing was done.
- Amounts are nominal reais. The amount audited is not a loss, and it can differ from the agreement’s value.
- Five linked agreements were signed by a state, not by the town: 453368 in Francisco Dantas, and 395622, 395623, 395624 and 487014 in Macapá. Their amounts can cover other places. The first is worth R$ 12.5 million, of which the report assigns R$ 85,435.08 to Francisco Dantas.
- Ten towns cannot represent Brazil.

## Updating

Run `python3 scripts/municipal.py agreements.csv` with the unzipped open file. A directory with saved reports is accepted as a second argument. `tests/municipal.test.js` checks the data, the grouping and the live check without a network.

## National alerts

The page `/municipal-alerts` applies fixed rules to every agreement signed by a town hall. The rules are in `src/alerts.js`.

- **Who is included.** Only rows whose `TIPO CONVENENTE` is `Administração Pública Municipal`. The column `TIPO ENTE CONVENENTE` also calls charities, companies and people “Municipal”, so it is not used. Rows with no state, or with `EX` for abroad, are left out.
- **Rules.** Money was released and the status is `INADIMPLENTE`, `INADIMPLÊNCIA SUSPENSA` or `PRESTAÇÃO DE CONTAS REJEITADA`. Or the agreement ended over five years before the date of the file and its accounts are still pending or under review.
- **Not included.** Many agreements that ended long ago still have the status `NORMAL` or `ADIMPLENTE`. They get no alert, because the file does not say whether the accounts were settled.
- **Result for the file of 2026-12-11.** 432,660 agreements in 5,568 towns, R$ 152.4 billion released. 18,121 have an alert, worth R$ 7.1 billion released. That is the full amount of those agreements, not a loss.
- **Check.** A separate Python count from the raw CSV gave the same number of agreements and alerts in every town, and the same total. Fifty alerts drawn by hash matched the CSV on status, amount, date and agency. This shows the file was read correctly. It does not show that each pending issue is real. On 2026-12-29 a person opened the first ten of those fifty on the Transparency Portal, and all ten matched. The other forty were not opened.
- **Storage.** The totals and one list for each state are in the D1 table `alerts`, apart from `feeds`, because `feeds` is read whole for every page. Apply `schema.sql` before the first release. The page says so while the table is empty, and the daily run fills it. There is no bundled copy.
- **Changes.** When a newer file arrives, new alerts, changes of status and agreements that left the file are stored for each state, up to 500.
- **Names and map.** `scripts/town-names.py` and `scripts/brazil-map.js` rebuild them from IBGE. Thirty-one towns whose names differ between the two sources keep the name in the file, without accents.

### Money that came back

The page also shows the payments of leniency agreements to town health funds, from `data/leniency.json`. See [the method](leniency.md).

- **Matching.** The panel names a fund as `FMS - Town/UF`. `src/returned.js` matches the town by name and state, ignoring accents and small words such as “de”. All 41 funds match one town. A fund that does not match is still listed, without a link.
- **Not linked to a finding or an alert.** The panel does not say which contract or town loss a payment answers. So it is never added to or subtracted from the alerts.
- **None of the ten audited towns** received such a payment, so their pages do not show this section.
- **Company names stay out of the page.** They are in the official list it links to.
- **Not live.** The file is a snapshot. `scripts/leniency.py` rebuilds it.
