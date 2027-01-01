# Brazil

Amounts are nominal Brazilian reais. The country file stores whole currency units for public accounts and fractions for tax rates. All fiscal years below are calendar years.

## Clock and comparisons

Brazil’s clock and ticker use the 2025 Treasury estimate and its revised 2024 comparator. TAXDAQ uses the [OECD global revenue series](https://www.oecd.org/en/data/datasets/global-revenue-statistics-database.html) for cross-country comparisons. For 2024, the general-government total is R$3,955,325,776,000 and the corresponding ratio is 33.67750895% of GDP. This implies GDP of about R$11.745 trillion, consistent with the [IBGE national accounts](https://ftp.ibge.gov.br/Contas_Nacionais/Contas_Nacionais_Trimestrais/Fasciculo_Indicadores_IBGE/2024/pib-vol-val_202404caderno.pdf#page=19). The [OECD regional report](https://www.oecd.org/en/publications/revenue-statistics-in-latin-america-and-the-caribbean-2026_2f21f131-en/full-report/tax-revenue-trends-1990-2024_c3c212d1.html) rounds the ratio to 33.7%. The clock applies the Treasury total to the current calendar year and divides the year-to-date estimate by the 2025 IBGE population for the per-capita view.

For an independent check, we selected Brasil on [Impostômetro](https://impostometro.com.br/) on 26 December 2026. Setting De and Até to 1 January and 31 December returned R$3,632,250,571,342.22 for 2024 and R$3,985,305,326,876.66 for 2025. These are historical counter readings. ACSP’s [methodology](https://www.impostometro.com.br/home/metodologiaimpostometro) includes fines, interest and monetary adjustments and extrapolates unpublished values using growth in previous years. The 2024 OECD value is 8.9% higher than the 2024 counter reading. The 2025 Treasury estimate is 3.6% higher than the corresponding counter reading. Coverage, revisions and estimation methods differ. These comparisons do not reconcile the full gaps.

The Worker checks the public [Impostômetro national counter](https://impostometro.com.br/) hourly using the current São Paulo date and January 1. Its public widget adds the elapsed seconds since local midnight times the daily increment to the midnight balance. TAXDAQ uses the same calculation, expires the comparison at midnight and shows the retrieval time in São Paulo. No data are added to the Treasury time series.

For the 2026 GDP denominator, [IBGE table 1846](https://sidra.ibge.gov.br/tabela/1846) gives current-price GDP of R$3,279,874 million, R$3,442,542 million and R$3,453,734 million in the first three quarters. At the December 26 check, the [IMF WEO](https://data.imf.org/en/datasets/IMF.RES:WEO) annual nominal forecast was R$13,681,731,174,000. We add the elapsed share of the remaining R$3,505,581,174,000 over Q4’s 92 days. This makes the live tax share a model with two estimated inputs. The published annual tax share remains separate.

The National Treasury’s [2025 gross tax burden bulletin](https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/54334_1699660/Boletim_CTB_2025.pdf) estimates **R$4,127,232 million**, or 32.40% of GDP, across the central, state and municipal governments. Its revised 2024 comparator is R$3,794,740 million, or 32.22%. The Treasury identifies Receita Federal as the authority for the official tax burden. These are Treasury annual estimates. A running clock derived from them cannot show daily collections, payment deadlines, refunds or actual changes over a week.

The [IBGE population estimate](https://ftp.ibge.gov.br/Estimativas_de_Populacao/Estimativas_2025/POP2025_20251031.pdf) counts 213,421,037 residents on July 1, 2025. A per-person value uses this population, including children and people without Brazilian citizenship.

| Treasury table 2, R$ million | 2024 | 2025 |
|---|---:|---:|
| Goods and services | 1,633,387 | 1,755,056 |
| Income, profits and capital gains | 1,065,031 | 1,166,558 |
| Social contributions | 781,326 | 856,292 |
| Property | 201,828 | 220,047 |
| International trade and transactions | 77,500 | 90,222 |
| Payroll and labor | 35,668 | 39,058 |
| Published total | 3,794,740 | 4,127,232 |

The 2025 categories add to R$1 million above the total through independent rounding. Table 1 gives R$2,750,941 million central, R$1,067,626 million state and R$308,665 million municipal, summing exactly. Both years exclude FGTS and Sistema S. The Treasury places the IOF tax on financial transactions in goods and services. Its withholding line mixes income types, so assigning it wholesale to households would overstate personal income tax. The [Receita Federal 2024 publication](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/estudos/carga-tributaria/carga-tributaria-no-brasil-2024/view) reports 32.20% of GDP under its own method. The paired Treasury years preserve comparability.

## Spending and financing

The default is calendar 2025. The [Treasury accounts](https://apiapex.tesouro.gov.br/aria/v1/leiloes/custom/publicacao?hash=1694623&id=54232) report R$5,978,821 million in expenditure and R$5,032,498 million in revenue. The tax bulletin accounts for R$4,127,232 million of that revenue, leaving R$905,266 million in other receipts. Net borrowing covers R$946,323 million. Table 7 lines 21–28 and 31 sum exactly to expenditure. The components of line 31 are excluded to avoid counting net investment twice.

The 2024 switch retains the separate public service classification. The [2024 functional report](https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/53401_1725040/Relatorio%20COFOG%20GG%202024.pdf) consolidates expenditure across governments. Table 1 reports R$5,377,521 million. Subfunctions separate three broad categories without double counting.

| COFOG code | Function | R$ million | Balance in parent function |
|---|---|---:|---:|
| 7102 | Old-age benefits | 1,041,075 | 900,529 in other social protection |
| 7017 | Public debt transactions | 971,991 | 329,589 in other general public services |
| 7045 | Transportation | 170,434 | 95,170 in other economic affairs |

Old age captures the retirement-related function. Survivor and disability benefits remain in other social protection. Debt transactions match the interest expense in the Treasury accounts. Transportation includes operations and investment. Other general public services include administration. The figures do not isolate every infrastructure project or every administrative cost.

Tables 2 and 5 of the [Treasury’s fourth-quarter 2025 accounts](https://apiapex.tesouro.gov.br/aria/v1/leiloes/custom/publicacao?hash=1694623&id=54232) show revised **2024** spending of R$5,377,975 million and revenue of R$4,636,221 million. Functional lines sum to R$5,377,519 million. A visible R$456 million adjustment combines R$454 million of revision with R$2 million of rounding. It is not a spending program.

Of total revenue, R$3,794,740 million is the 2024 gross tax measure in the 2025 bulletin. Other revenue of R$841,481 million includes interest, transfers and contributions outside the tax measure. The accounts’ full social contributions line runs R$96,966 million higher than the tax bulletin’s narrower line. The resulting financing gap equals reported net borrowing of R$741,754 million. This excludes refinancing of maturing debt. Functional shares allocate spending proportionally and do not trace specific tax receipts to programs.

## Federal loans in the 2026 category mix

The clock updates each category with [federal spending from January to August](../src/spending-signals.js). The budget functions in Siconfi RREO Annex 02 include federal loans. The annual base does not. The Treasury records loans as [transactions in financial assets](https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/38873_1226693/anexos/23453_748673/Nota%20metodol%C3%B3gica%202%20-%20Concilia%C3%A7%C3%A3o%20GCO.pdf#page=16), and the functional report must [equal expense plus net investment in nonfinancial assets](https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/38873_1226693/anexos/24704_769883/Nota%20Metodol%C3%B3gica%20n%C2%BA%204%20-%20Metodologia%20de%20elabora%C3%A7%C3%A3o%20da%20despesa%20por%20fun%C3%A7%C3%A3o%20do%20Governo%20Geral%20de%20acordo%20com%20a%20classifica%C3%A7%C3%A3o%20COFOG.pdf#page=19). We subtract loans from every category where they exceed 1% of the federal amount, except education.

| Category, R$ million | RREO 2025 | Loans 2025 | RREO 2026 | Loans 2026 | Main loans |
|---|---:|---:|---:|---:|---|
| Environment | 13,256 | 11,120 | 32,325 | 29,382 | National Climate Change Fund |
| Other economic affairs | 17,974 | 1,196 | 27,477 | 7,747 | Coffee, family farming, exports, tourism and land reform |
| Other social protection | 280,298 | 19,086 | 285,044 | 14,293 | Workers’ fund (FAT) lending to BNDES |
| Recreation & culture | 1,251 | 500 | 1,998 | 600 | Audiovisual fund loans and returnable investments |
| Education, not subtracted | 96,638 | 3,614 | 116,415 | 4,960 | FIES student loans |

Loans are expense element 66 in the [monthly files of Portal da Transparência](https://portaldatransparencia.gov.br/download-de-dados/despesas-execucao), excluding intra-budget entries. The audiovisual fund’s returnable investments use element 84. Totals in the four adjusted categories match the RREO within 0.11%. Loans are at most 0.2% of any other category. The Portal lacks most of the legislative and judicial branches, so loans there are unchecked.

Calendar 2024 tests the boundary against the central government column of the functional report. It separates the two readings in three budget functions.

| Federal function in 2024, R$ million | With loans | Without loans | Functional report |
|---|---:|---:|---:|
| Environment | 14,144 | 3,688 | 3,511 (table 29) |
| Labor | 108,933 | 80,654 | 81,734 (table 5, unemployment) |
| Communications | 2,266 | 1,055 | 928 (table 20) |

The unemployment row holds only benefits, so it does not rule out loans by itself. The R$28,279 million lent in 2024 does not fit elsewhere: other expenses total R$33,057 million in all of social protection, of which R$13,126 million is housing (table 6), and R$4,164 million in general economic, commercial and labor affairs (table 21).

The test is inconclusive for agriculture and culture, where the report exceeds both readings. Farm, export and audiovisual credit rely on the Treasury’s rule, which names Pronaf, Proex and the audiovisual fund.

FIES stays in education because the Treasury counted part of it as spending until 2020 and was still reviewing later years in its 2024 note. The Pé-de-Meia scholarship fund also stays. Federal contributions rose from R$1,000 million to R$9,500 million and are not loans. They use expense element 84, like the audiovisual investments. The same Treasury note [records contributions to the student-loan guarantee funds as spending](https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/38873_1226693/anexos/23453_748673/Nota%20metodol%C3%B3gica%202%20-%20Concilia%C3%A7%C3%A3o%20GCO.pdf#page=17), so we keep them.

Run `python3 scripts/brazil-loans-check.py` to rebuild the table and the 2024 test.

## Household scenario for 2026

A private-sector employee in São Paulo or Espírito Santo earns twelve equal gross payments, with no dependents, investment income or separate thirteenth salary. This is a scenario for regular wages, not an individualized return.

- Apply the [simplified deduction](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/preenchimento/regimes/regimes-de-tributacao/) of 20% of gross, capped at R$17,640, in place of itemized deductions. Do not separately deduct employee contributions in this regime.
- Apply the [annual IRPF schedule](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026) to the reduced base. Marginal rates are 0%, 7.5%, 15%, 22.5% and 27.5% with thresholds in the country file. The calculator uses Receita’s fixed offsets for each band.
- Apply [Law 15,270](https://planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15270.htm) on gross eligible annual earnings. Relief is capped at tax due. Through R$60,000 the maximum reduction is R$2,694.15. Above that and below R$88,200, subtract 9.5575% of gross from R$8,429.73. Relief ends at R$88,200. The generic credit field is zero because the relief is income-dependent.
- Apply the [INSS employee brackets](https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal/tabela-de-contribuicao-mensal) separately to gross wages. Multiplying the monthly bands by twelve assumes level pay. No employer contributions, contribution top-ups, separate vacation payments or tax-minimum calculations on nonwage income are included.
- For the selected expense share, the São Paulo scenario uses only ordinary ICMS. [State law 6,374](https://www.al.sp.gov.br/repositorio/legislacao/lei/1989/alteracao-lei-6374-01.03.1989.html), articles 33 and 34, and the [state’s tax-base ruling](https://legislacao.fazenda.sp.gov.br/Paginas/RC5141_2015.aspx) establish the inclusive convention. A rate of 18% on final price becomes 18/82 in a tax-exclusive calculator. The initial 60% share is adjustable and makes no claim about typical consumption.
- Espírito Santo can be selected instead. The state treasury’s [consolidated law 7,000](https://sefaz.es.gov.br/media/Legisla%C3%A7%C3%A3o/Destaques/document-send-php-7.pdf), read on 28 December 2026 with amendments through law 12,926 of 27 July 2026, sets 17% in article 20, I, a, and includes the tax in its own base in article 11, § 1, I. That is 17/83 in a tax-exclusive calculator. A rise to 19.5% in law 11,981 was [announced as revoked](https://sefaz.es.gov.br/Noticia/governo-do-estado-vai-revogar-aumento-da-aliquota-de-icms-que-entraria-em-vigor-em-2024) before its 2024 start, and [law 12,020](https://www3.al.es.gov.br/Arquivo/Documents/legislacao/html/LEI120202023.html) of 22 December 2023 revoked it. Only this rate changes with the state. The product examples and the salary comparison remain São Paulo scenarios.

The two ICMS columns use 62.5% of gross spent and 60% of it taxable.

| Annual gross | IRPF after reduction | INSS before monthly rounding | ICMS, São Paulo | ICMS, Espírito Santo |
|---|---:|---:|---:|---:|
| R$60,000 | R$0 | R$6,018.17 | R$4,050 | R$3,825 |
| R$72,000 | R$3,387.01 | R$7,698.17 | R$4,860 | R$4,590 |
| R$96,000 | R$10,644.34 | R$11,058.17 | R$6,480 | R$6,120 |

The [IBPT 2026 study](https://ibpt.org.br/brasileiro-trabalha-150-dias-por-ano-apenas-para-pagar-impostos-aponta-estudo-do-ibpt/) estimates 41.10% of annual income across income, property and consumption taxes, equivalent to 150 days out of 365. The personal calculator shows that study as an independent benchmark. The example uses IRPF, INSS and ICMS. It excludes IPTU and IPVA. Adding the entire IBPT burden to the personal estimate would double count overlapping taxes.

## Products

The examples isolate the specified taxes. Actual charges vary by date, seller, city, exemptions, supply chain and tax regime. All prices except gasoline are illustrative. Zero on a particular charge says nothing about taxes elsewhere in production.

| Purchase | Basis and exclusions |
|---|---|
| Gasoline | The [ANP weekly bulletin](https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/arq-sintese-semanal/2026/sintese-precos-19.pdf) for May 3–9, 2026 reports the national price of regular gasoline at R$6.65/litre, including R$1.57 of state tax and R$0.68 of federal taxes. Model their combined R$2.25 as fixed for that fuel blend and week. |
| Groceries | [Ruling 26,357/2022](https://legislacao.fazenda.sp.gov.br/Paginas/RC26357_2022.aspx) illustrates the 7% effective ICMS burden for qualifying basic staples, including refined table salt. Other grocery items can be exempt or standard-rated. |
| Electricity | [São Paulo’s rate notice](https://legislacao.fazenda.sp.gov.br/Paginas/Informativo-SPF.aspx) specifies 18% for residential use above 200 kWh monthly. Use only ICMS-taxable charges and exclude public lighting fees. |
| Smartphones | [Ruling 31,171/2025](https://legislacao.fazenda.sp.gov.br/Paginas/RC31171_2025.aspx) says the specified manufacturer reduction expired at the end of 2024. The example assumes an ordinary 18% ICMS base equal to retail. Substitution margins and federal levies can change the total. |
| Cars | [Ruling 27,078/2023](https://legislacao.fazenda.sp.gov.br/Paginas/RC27078_2023.aspx) confirms 12% for qualifying vehicles under article 54(X). It assumes the substitution base equals the price. It excludes federal levies and annual IPVA. |
| Airline tickets | [Law 14,592, article 2](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14592.htm) sets PIS and Cofins at zero for qualifying scheduled passenger revenue. The example uses calendar 2025 and omits airport charges and taxes on inputs. |
| Housing | [Federal NFS-e guidance](https://www.gov.br/nfse/pt-br/biblioteca/perguntas-frequentes) explains the rental thresholds. Assume one individual landlord with a single ordinary residential lease, well below the annual threshold. Property tax and landlord income tax are excluded. |

## Selected tax histories

**Federal income tax.** [Receita Federal’s history](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/institucional/memoria/imposto-de-renda/historia/1922-a-1924-a-instituicao-do-imposto-de-renda-no-brasil) gives the 1922 revenue law and first collection period. The temporary measure was a higher top rate. [Original law 9,532, article 21](https://legis.senado.leg.br/norma/551408/publicacao/15726777) specifies 1998 and 1999. A [Senate legislative report](https://legis.senado.leg.br/sdleg-getter/documento?dm=3533051&ts=1630427457979) documents extensions and the government’s reading of [Law 11,119](https://planalto.gov.br/ccivil_03/_ato2004-2006/2005/lei/l11119.htm) as keeping the 27.5% rate without the old end date. The [2026 tables](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026) separately verify the rate remains in use.

**São Paulo ICMS.** [Law 6,556, articles 3 and 4](https://www.al.sp.gov.br/repositorio/legislacao/lei/1989/original-lei-6556-30.11.1989.html) set an end date in 1990 and an associated funding plan. [Decree 31,357](https://www.al.sp.gov.br/repositorio/legislacao/decreto/1990/decreto-31357-02.04.1990.html) describes public housing uses. The [annotated law](https://www.al.sp.gov.br/repositorio/legislacao/lei/1989/alteracao-lei-6374-01.03.1989.html) records the sequence of extensions. [Law 12,786](https://al.sp.gov.br/repositorio/legislacao/lei/2007/lei-12786-27.12.2007.html) extended the extra percentage point through 2008. [Law 13,230](https://www.al.sp.gov.br/repositorio/legislacao/lei/2008/lei-13230-27.11.2008.html) then set 18% without an expiry date. An open-ended rate can later change. The [federal transition schedule](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria-do-consumo/entenda/entenda-a-reforma-tributaria-do-consumo/) now provides for a phased replacement by IBS from 2029 through 2033.

**CPMF.** [Law 9,311, articles 7, 18 and 20](https://www.planalto.gov.br/ccivil_03/leis/l9311.htm) set the 0.2% rate, health fund destination and 13-month term. The [Senate history](https://www12.senado.leg.br/noticias/entenda-o-assunto/cpmf) and [end-of-collection report](https://www12.senado.leg.br/noticias/materias/2008/01/02/cpmf-deixa-de-ser-cobrada) document extensions, the final 0.38% rate and the failed proposal for renewal. The measure expired and is excluded from the permanent category. The earlier IPMF was a separate instrument.

