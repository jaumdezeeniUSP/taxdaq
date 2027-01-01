# Public spending, 9 to 5

Retrieved on 30 December 2026. If a country’s whole yearly GDP were made between 9:00 and 17:00, at what time would public spending equal everything made so far? The page answers for 63 countries and shows how long each function takes.

The working day has 480 minutes, so 1% of GDP is 4.8 minutes. In 2024 Brazil’s public spending was 45.65% of GDP, or 12:39 pm. Debt interest alone takes 40 minutes, the longest of the 63 countries. Iceland comes second with 26.

## Sources

All figures cover general government, in percent of GDP, for one reported year. No forecast is used.

| What | Table |
|---|---|
| Spending by function | IMF [GFS_COFOG](https://data.imf.org/en/Datasets/GFS_COFOG) |
| Total spending, interest, revenue, taxes and social contributions | IMF [GFS_SOO](https://data.imf.org/en/Datasets/GFS_SOO) |
| Total used by the rest of TAXDAQ, for comparison | IMF [World Economic Outlook](https://data.imf.org/en/Datasets/WEO) |

The exact queries are in `data/nine-to-five.json`. The year is 2024 for 43 countries, 2023 for 18 and 2022 for 2. Only 12 countries had a table by function for 2025, so the page does not use it. The clock shows the year and the wall marks every year other than 2024.

## Rules

- The total is expenditure from the government account. China does not publish it there, so its functional total stands in.
- Functions are scaled to that total, the method TAXDAQ already uses for its category shares.
- Interest comes from the account, is not scaled and is taken out of general public services.
- Pensions are shown apart only if they reach a tenth of social protection. Below that the country books them elsewhere. Eleven countries, including the United States and China, show one combined figure. They have no place in the pensions order and are never shown as zero.
- Whole minutes use largest remainder rounding. They always add up to the closing time and do not change with the order.
- The day runs longest first. The list shows the minutes beside each name, so a reader can see the reason. A function the reader picks goes first on every clock, which gives all countries the same 9:00 baseline.
- The wall orders countries by the minutes on screen and then by the exact share.

## Countries left out

The account must agree with the totals on the rest of the site. We leave a country out when its account and the World Economic Outlook differ by more than 20 minutes (4.2% of GDP) in the same year. The next largest difference among the countries we kept is 17 minutes. The median is 3.

| Country | Year | Account, % of GDP | Outlook, % of GDP | Difference |
|---|---:|---:|---:|---:|
| San Marino | 2024 | 40.8 | 20.9 | 96 min |
| Costa Rica | 2024 | 29.4 | 18.6 | 52 min |
| South Africa | 2024 | 40.5 | 33.0 | 36 min |
| Andorra | 2024 | 30.7 | 37.1 | 31 min |
| Namibia | 2022 | 41.3 | 36.6 | 23 min |

Nine more differ by 10 to 17 minutes: Romania, Belarus, Tajikistan, Japan, Guatemala, Türkiye, Georgia, the United Kingdom and China. They stay on the wall with a ≈ and the page gives both figures next to their clock.

Three countries fail an earlier test. Singapore’s functions add up to 25.2% of GDP against 14.9% in its account. Uzbekistan’s functions add up to 27.4% in a table whose total is 30.3%. Somalia’s interest and revenue do not fit its table. India, Mexico, Argentina and others have no complete table by function since 2022. The page says which reason applies when a visitor selects one of them.

The functional table covers 89% of the account in Canada and 91% in Kenya. We scaled their functions up, all but interest, say so next to the clock and give those functions no podium place.

## Checks

`python3 scripts/nine-to-five-check.py` compares the file with Eurostat and with every government in the IMF account. The Treasury and Eurostat tables did not feed the file, but they also start from what each government reports. A match tests our processing and not the accounts.

| Claim | Check | Result |
|---|---|---|
| Brazil ends at 12:39 pm | National Treasury total for 2024 in `data/BR.json`, R$5,377,975 million, over the GDP implied by its [tax bulletin](BR.md) | 45.66% of GDP, 12:39 pm |
| Interest, pensions, other social programs, health, education and safety in Brazil | The same Treasury table | All within one minute |
| Last 30 minutes are the deficit | Treasury net borrowing of R$741,754 million | 30 minutes |
| Brazil’s interest is the longest | Interest since 2022 for all 93 general governments at the IMF, with or without a table by function | Brazil first. South Africa, left out of the wall, would be second with 27 minutes |
| 30 European countries | Eurostat [gov_10a_exp](https://ec.europa.eu/eurostat/databrowser/view/gov_10a_exp/default/table) | Median difference of 3.6 minutes for the total and up to 0.5 for a function. The largest is 6.4, for pensions in Norway |

`npm test` repeats the Treasury and outlook checks offline. `node tests/nine-to-five.js` reads the drawing in a browser and compares it with the list.

## What the picture can get wrong

- It can read as “working for the government”, the usual criticism of [Tax Freedom Day](https://en.wikipedia.org/wiki/Tax_Freedom_Day). The sentence is conditional and compares two amounts. It says nothing about anyone’s salary, and a link leads to My Taxes for that.
- The order covers 63 countries, not the world. In the same outlook for 2024, net interest (`GGXONLB_NGDP` minus `GGXCNL_NGDP`) is 8.8% of GDP in Egypt, 7.8% in Pakistan and 7.6% in Sri Lanka, against 6.0% in Brazil. None of the three has a table by function since 2022.
- GDP is not income. In 2023 [gross national income](https://data.worldbank.org/indicator/NY.GNP.MKTP.CN?locations=IE-KI) was 75% of [GDP](https://data.worldbank.org/indicator/NY.GDP.MKTP.CN?locations=IE-KI) in Ireland and 165% in Kiribati, so Ireland closes early and Kiribati late.
- Spending is not a slice of GDP. Pensions and interest move income to people and lenders, who can spend it again.
- No tax is tied to the function drawn beside it. The outer line only shows how much of the total was covered by taxes, by other revenue and by the deficit.
- Interest is gross and nominal. Part of it makes up for inflation, so it looks longer in countries with high inflation. Interest that governments receive counts as other revenue.
- Taxes include all social contributions in the account. For Brazil this ends four minutes later than the narrower tax bulletin.
- The clock is a past year. The country pages project 2026, so their share of GDP differs.
- Two functions can be neighbors in any order. The eight colors keep an OKLab difference above 9 for every pair under simulated protanopia and deuteranopia. Icons, the list and the highlight repeat the information.

## Updating

Run `python3 scripts/nine-to-five.py` from the repository root. It downloads the three tables to `work/` and rebuilds `data/nine-to-five.json`. Pass `--cached` to reuse the downloads. Read the list of countries left out before committing, because IMF revisions can move a country across the limit.
