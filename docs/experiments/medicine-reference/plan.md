# Plan: a fair reference price for public medicine purchases

Written on 30 December 2026, before any price was compared. So far we have counted rows, read field names and looked at a few single records to learn the format. Later changes are listed in the results page.

## Question

What should this medicine cost? Can a small town get a fair range from public records, and is that range good enough to rely on for purchases it has not seen?

## Data

- **Compras.gov.br open data, "Pesquisa de Preço".** Every awarded medicine item (class 6505) from January 2025 to December 2026: federal, state and city buyers. It has the catalog code (CATMAT), unit, quantity, price, date and place.
- **Banco de Preços em Saúde (BPS), Ministry of Health.** Purchases that states and cities report themselves. The study in `medicine-prices` compares these prices nationwide. We use only its files here.
- **CMED list, December 2026.** The legal ceiling for sales to government, joined through the Anvisa registrations that buyers wrote in BPS.
- **Compras.gov.br open data, "Contratações".** For a random set of purchases, this gives the price the buyer expected and says whether each item found a seller.

The same purchase can be in both price sources. A row is a repeat if city, CATMAT, supplier and price are equal and the dates are within 120 days. We keep the first source.

## Same thing means

Same CATMAT code (substance, strength and form), same supply unit, same content (for example "bottle 100 ml"). A row with no unit is left out. A tablet is never compared with a box.

A price at least 10 times, or at most one tenth of, the median of the others is treated as a likely unit error and left out of the reference. We count these. Leaving them out makes the money estimate smaller, not larger.

A medicine needs 5 different buyers in 12 months to get a range. With 5 to 9 buyers the page says the evidence is thin. Each buyer weighs the same in the range, whatever its number of rows.

## Hand check

Draw 200 rows of the reference at random with a fixed seed. For each, read the text the buyer typed in the original record. One verdict: right, wrong (medicine, strength, form or unit), or cannot tell. Publish the list and the error rate with a 95% range. "Cannot tell" counts as right at the low end and as wrong at the high end.

## Fair comparison

Log price, less the average of its medicine, explained by quantity, region, month, level of government and purchase method. Intervals draw whole buyers again. We report how much of the spread is left. Delivery terms are not in the data as a field, so we cannot adjust for them.

## Tests that could prove the reference wrong

All tests use months the reference has not seen. For each month from July to December 2026, the reference is built only from the 12 months before it.

1. **Is the range honest?** Of new purchases, 25% should fall below the lower quarter, 50% inside and 25% above. If the inside share is outside 40% to 60%, the range is not honest and the page must say so.
2. **Is it better than what exists?** Typical error of our middle price against (a) the plain median without adjustment, (b) the median of BPS alone, (c) the price the buyer itself expected before the auction. If (c) is closer to the final price than ours, the tool adds nothing for that buyer and we say so.
3. **Is a low price real?** Among items with a buyer estimate, compare the share left without a seller when the estimate is far below, near and above our reference. If low estimates fail more often, the page must warn against using the range as a cap.
4. **Placebo.** Give each medicine the reference of another medicine of similar rank. The error must become much larger.

## Money

Among new purchases above their adjusted upper quarter, the difference to the adjusted middle price, times quantity, as a share of all value awarded. Low end: they come down only to the upper quarter. We also show the figure without the ten largest differences, and the part that repeats: a buyer that was above in one half of the test and is above in the other. If high prices do not repeat, much of the figure is luck that nobody can collect.

Most awards are price registrations. The quantity is a maximum, not what was bought. So the figure is a share of value awarded, not cash saved.

## What would change our mind

- The error rate of the hand check is above 5%: the matching is too loose. We tighten it and check a new sample.
- The adjusted reference is not better than the plain median: we ship the plain median.
- Fewer than 300 medicines reach 5 buyers: the page is too thin to publish as a tool.

A high price can have good reasons. We name no buyer or company, and rank none.
