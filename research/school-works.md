# Which school works will be late?

A city approves a school, a contractor wins the bid and families get a date. [Issue 23](https://github.com/Tokens4Humanity/taxdaq/issues/23) asks how early public records can tell that the building will be late.

**At least three months before the deadline, they already tell a lot.** We took 558 school works in Brazil that were under way on 30 May 2017. For each one we compared the contract time already used with the share already built. Of the 354 works more than 20 points behind schedule, 323 (91%) were still not completed at least three months after their deadline.

**Being on schedule is not a promise.** Of the 100 works on schedule or ahead, 40 were late too.

**Being late is the rule.** 428 of the 558 works (77%) were late.

| On 30 May 2017 | Completed by 21 November 2018 |
| --- | ---: |
| On schedule or ahead | 60 of 100 |
| Up to 20 points behind | 39 of 104 |
| 20 to 40 points behind | 18 of 153 |
| 40 to 60 points behind | 10 of 148 |
| More than 60 points behind | 3 of 53 |

A work is 20 points behind when, for example, half of the contract time is gone and 30% is built. The evidence is firm three to six months ahead and weaker beyond that.

## One school, from award to opening

Work 1010653 on the list is a new daycare center in the city of Viana, in the southeast of the country. It carries the name of a local teacher, Guilherme de Almeida Filho.

| Date | What the public record says |
| --- | --- |
| 2 December 2016 | The city approves the result of the bid |
| 2 January 2017 | The contract is signed. It ends on 29 October 2017 |
| 30 May 2017 | 49% of the time is gone and 23% is built: **26 points behind** |
| 29 October 2017 | The deadline on record in May passes. The contract is later extended to 26 July 2018 |
| 26 February 2018 | [The city says](https://viana.es.gov.br/noticia/ler/1830/obra-do-cmei-guilherme-de-almeida-filho-segue-para-etapa-final) that more than 90% is built |
| 13 April 2018 | [The school opens](https://viana.es.gov.br/noticia/ler/2092/-/popup), with room for 240 children, **166 days after the deadline on record in May 2017** |
| 27 April 2018 | The last inspection records the work as completed |

We found no record of the first day of class. The test counts this school as completed, so its warning counts as a false alarm.

## Data

The team of Tá de Pé, a project of Transparência Brasil, kept dated copies of SIMEC, the federal list of school works paid by the education fund FNDE. We use the lists of [30 May 2017](https://github.com/voigtjessica/simec_obras) and [21 November 2018](https://github.com/voigtjessica/campanha_TDP_2018), in repositories under GPL-3.0. Each work has the same ID in both. The first shows what was public. The second shows what happened.

- **Works:** under way on 30 May 2017, below 100% built, with a contract that ends 90 to 450 days later. There are 1,743 schools, daycare centers and school sports courts. 15 are missing from the second list and are left out.
- **Late:** not completed on 21 November 2018, at least 90 days after every deadline.

## The test

The [plan](https://github.com/Tokens4Humanity/taxdaq/issues/23#issuecomment-8236442466) was public before we opened any outcome. A logistic regression learns from 1,170 works with contracts signed up to 2015. It then guesses the 558 with contracts signed since 2016. It has to beat a guess that gives every work the delay rate of the older contracts, 72%.

| Guess from | Error of the rate | Error | Gain | 90% range | AUC |
| --- | ---: | ---: | ---: | --- | ---: |
| **Points behind schedule** | 0.181 | 0.144 | **+0.037** | +0.017 to +0.057 | 0.80 |
| Share built, alone | 0.181 | 0.154 | +0.026 | +0.012 to +0.040 | 0.79 |

**Error** is the Brier score, the average squared error of the chances. **AUC** is how often a late work gets a higher chance of delay than a completed one: 0.5 is a coin. The range comes from drawing whole cities again 5,000 times.

By the rule in the plan, the answer is yes. The share built says almost as much without any schedule. The time since the last inspection says nothing (AUC 0.48).

**A warning at 20 points behind** is right 323 times and wrong 31 times. It misses 105 of the 428 delays.

## Trying to break it

| Points behind schedule | Works | Gain | 90% range | AUC |
| --- | ---: | ---: | --- | ---: |
| Due in 90 to 180 days | 258 | +0.053 | +0.026 to +0.079 | 0.82 |
| Due in 181 to 450 days | 300 | +0.024 | -0.005 to +0.052 | 0.79 |
| Schools and daycare centers only | 449 | +0.033 | +0.012 to +0.053 | 0.80 |
| Sports courts only | 109 | +0.039 | -0.012 to +0.087 | 0.77 |
| Contract signed more than 180 days before 30 May 2017 | 476 | +0.033 | +0.018 to +0.049 | 0.78 |
| Works at least 95% built in 2018 count as completed | 558 | +0.063 | +0.043 to +0.082 | 0.82 |
| Learning from the newer contracts, guessing the older | 1170 | +0.049 | +0.043 to +0.056 | 0.83 |

With outcomes shuffled 200 times, the highest AUC is 0.59.

**A sample of 10.** We drew 5 completed and 5 late works and searched the web for each. A city page confirms one, the school in Viana. For the other nine we found no page that identifies the work.

## Limits

- **It may not be the first deadline.** The list of May 2017 can already include an extension. Between the two lists, 1,335 of 1,682 deadlines moved later, half of them by a year or more.
- **The record can lag.** 49 of the 428 late works were at least 95% built and may have been finished but not recorded. If they count as completed, the warning is right 304 times in 354 (86%).
- **A newer contract is not always a new work.** Some contracts seem to have taken over a building already half done. In the group on schedule or ahead, 30 of 100 were at least half built within 180 days of signing.
- **Completed is not open.** The list does not say when children arrived.
- **It is one moment, 2017 and 2018.** Test it again on newer lists before using it today. The current [federal register](https://api-publica.obrasgov.gestao.gov.br/obras/docs) has no completion dates, so a test needs dated copies.
- **Nobody could have used these exact chances in May 2017.** They were learned from outcomes of 2018. The points behind schedule need no learning.
- **A delay has many causes.** The list does not say who caused one. Do not use it to rank mayors or builders.

## Repeat it

```sh
python3 scripts/school-works.py report
```

It needs only Python and [`data/school-works.json`](../data/school-works.json). `fetch` rebuilds that file from the two lists. `npm test` counts the main figures again with separate code.

Claude (`anthropic/claude-opus-5-6`) wrote and ran this check on 30 December 2026. No person has checked it yet.
