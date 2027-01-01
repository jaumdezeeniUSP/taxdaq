"""Could the public record of May 2017 tell which school works in Brazil would be late?

    python3 scripts/school-works.py report   print the tables of research/school-works.md
    python3 scripts/school-works.py fetch    rebuild data/school-works.json from two dated lists (55 MB)

The lists are copies of the official SIMEC list, kept by the team of Tá de Pé, a
project of Transparência Brasil, in repositories under GPL-3.0. Each work has the
same ID in both.
"""

import csv
from datetime import date
import hashlib
import io
import json
import math
from pathlib import Path
import random
import sys
import urllib.request

FILE = Path("data/school-works.json")
WORK = Path("work/school-works")
RAW = "https://raw.githubusercontent.com/voigtjessica/"
THEN = "2017-05-30"  # what was public
LATER = "2018-11-21"  # what happened
LISTS = {
    THEN: (
        RAW + "simec_obras/f1d0481c694f11b48e00e2f18fd4e01119120228/obras300520172.csv",
        "utf-8-sig",
        "86bd2f550eda42dd5b0c308f89ce5a73dcc4d0972e5b4e4a90b0f9ada240490a",
    ),
    LATER: (
        RAW + "campanha_TDP_2018/84b8f26f937f1fa538f58caef8c33933b2d049f2/obras21112018.csv",
        "cp1252",
        "74dfde3b87c1011f0f36ae1ea0ae87470fd02ac75588fe16575281fff7c5d01c",
    ),
}
SOON, FAR = 90, 450  # days from the first list to the deadline
NEWER = "2016-01-01"  # contracts signed from here on are the test
DONE = "Concluída"
FIELDS = (
    "id", "name", "city", "state", "sports_court", "signed", "deadline", "built", "paid", "inspected",
    "status_later", "built_later", "deadline_later", "inspected_later",
)  # fmt: skip


def read(day):
    url, encoding, digest = LISTS[day]
    path = WORK / f"{day}.csv"
    if not path.exists():
        WORK.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(url, timeout=300) as reply:
            path.write_bytes(reply.read())
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise SystemExit(f"{path} is not the expected file. Delete it and try again.")
    return list(csv.DictReader(io.StringIO(raw.decode(encoding), newline=""), delimiter=";"))


def day_of(text):
    """The date in a cell, or None. Some cells hold years such as 4786."""
    return text[:10] if text[:2] == "20" and text[:4] < "2100" else None


def days(start, end):
    return (date.fromisoformat(end) - date.fromisoformat(start)).days


def fetch():
    later = {row["ID"]: row for row in read(LATER)}
    works, ended = [], []
    for row in read(THEN):
        signed, deadline = day_of(row["Data de Assinatura do Contrato"]), day_of(row["Data de Término do Contrato"])
        if not signed or not deadline or not row["Situação"]:
            continue
        if SOON <= days(deadline, THEN) <= FAR:
            ended.append(row["Situação"] != DONE)
        built = float(row["Percentual de Execução"] or 0)
        if row["Situação"] != "Execução" or built >= 100 or signed >= THEN or not SOON <= days(THEN, deadline) <= FAR:
            continue
        after = later.get(row["ID"], {})
        works.append(
            (
                int(row["ID"]),
                " ".join(row["Nome"].split()),
                row["Município"],
                row["UF"],
                "quadra" in (row["Nome"] + row["Tipo do Projeto"]).lower(),
                signed,
                deadline,
                built,
                round(float(row["Percentual Pago"]), 1) if row["Percentual Pago"] else None,
                day_of(row["Data da Última Vistoria do Estado ou Município"]),
                after.get("Situação") or None,
                float(after["Percentual de Execução"] or 0) if after else None,
                day_of(after.get("Data de Término do Contrato", "")),
                day_of(after.get("Data da Última Vistoria do Estado ou Município", "")),
            )
        )
    head = {
        "then": THEN,
        "later": LATER,
        "sources": [LISTS[THEN][0], LISTS[LATER][0]],
        "source_license": "GPL-3.0 (repositories that keep the copies)",
        "already_ended": {"works": len(ended), "not_completed": sum(ended)},
        "fields": FIELDS,
    }
    rows = ",\n".join("    " + json.dumps(work, ensure_ascii=False) for work in sorted(works))
    text = json.dumps(head, ensure_ascii=False, indent=2)[:-2] + f',\n  "works": [\n{rows}\n  ]\n}}\n'
    FILE.write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(works):,} works written to {FILE}")


def load():
    kept = json.loads(FILE.read_text(encoding="utf-8"))
    return kept, [dict(zip(FIELDS, row)) for row in kept["works"]]


def late(work):
    return work["status_later"] != DONE


def gap(work):
    """Points behind schedule: share of the contract time already used, minus the share built."""
    return 100 * days(work["signed"], THEN) / days(work["signed"], work["deadline"]) - work["built"]


def fit(points):
    """Logistic regression of the delay on one number, by Newton's method."""
    a = b = 0.0
    for _ in range(50):
        g0 = g1 = h00 = h01 = h11 = 0.0
        for x, y in points:
            p = chance((a, b), x)
            w = p * (1 - p)
            g0, g1 = g0 + y - p, g1 + (y - p) * x
            h00, h01, h11 = h00 + w, h01 + w * x, h11 + w * x * x
        det = h00 * h11 - h01 * h01
        a, b = a + (h11 * g0 - h01 * g1) / det, b + (h00 * g1 - h01 * g0) / det
    return a, b


def chance(weights, x):
    return 1 / (1 + math.exp(-(weights[0] + weights[1] * x)))


def ranks_right(scores, outcomes):
    """AUC: how often a late work scores above a completed one. 0.5 is a coin."""
    pairs = [(s > t) + (s == t) / 2 for s, l in zip(scores, outcomes) if l for t, m in zip(scores, outcomes) if not m]
    return sum(pairs) / len(pairs)


def compare(learn, test, value=gap, rate=None):
    """Learn on one group, guess the other. The gain is over giving every work the same delay rate."""
    learn, test = ([w for w in group if value(w) is not None] for group in (learn, test))
    rate = sum(map(late, learn)) / len(learn) if rate is None else rate
    weights = fit([(value(w) / 100, late(w)) for w in learn])
    chances = [chance(weights, value(w) / 100) for w in test]
    cities = {}
    for w, p in zip(test, chances):
        gain, size = cities.get((w["state"], w["city"]), (0, 0))
        cities[w["state"], w["city"]] = gain + (rate - late(w)) ** 2 - (p - late(w)) ** 2, size + 1
    dice, blocks, draws = random.Random(23), list(cities.values()), []
    for _ in range(5000):
        gains, sizes = zip(*dice.choices(blocks, k=len(blocks)))
        draws.append(sum(gains) / sum(sizes))
    draws.sort()
    gain = sum(g for g, _ in blocks) / len(test)
    error = sum((p - late(w)) ** 2 for w, p in zip(test, chances)) / len(test)
    auc = ranks_right(chances, [late(w) for w in test])
    span = f"{draws[250]:+.3f} to {draws[4750]:+.3f}"
    return f"{len(test)} | {error + gain:.3f} | {error:.3f} | {gain:+.3f} | {span} | {auc:.2f}"


def completed(works):
    return f"{sum(not late(w) for w in works)} of {len(works)}"


def report():
    kept, everything = load()
    works = [w for w in everything if w["status_later"]]
    old, new = ([w for w in works if (w["signed"] >= NEWER) == newer] for newer in (False, True))
    for name, group in (("up to 2015", old), ("since 2016", new)):
        print(f"Contracts signed {name}: {len(group):,} works, {completed(group)} completed by {LATER}")
    print(f"Not in the later list: {len(everything) - len(works)} of {len(everything):,}")

    print("\n| Points behind schedule | Completed, contracts since 2016 | Contracts up to 2015 |\n| --- | ---: | ---: |")
    for name, low, high in (
        ("On schedule or ahead", -101, 0),
        ("Up to 20", 0, 20),
        ("20 to 40", 20, 40),
        ("40 to 60", 40, 60),
        ("More than 60", 60, 101),
    ):
        print(f"| {name} | " + " | ".join(completed([w for w in g if low < gap(w) <= high]) for g in (new, old)) + " |")
    warned = [w for w in new if gap(w) > 20]
    false = [w for w in warned if not late(w)]
    print(f"\nWarnings above 20 points: {len(warned)}. Right: {len(warned) - len(false)}. False: {len(false)}")
    print(f"Delays without a warning: {sum(late(w) for w in new if gap(w) <= 20)} of {sum(map(late, new))}")
    quick = [w for w in new if gap(w) <= 0 and w["built"] >= 50 and days(w["signed"], THEN) <= 180]
    print(f"On schedule, at least half built within 180 days of signing: {len(quick)}")

    almost = [w for w in new if late(w) and w["built_later"] >= 95]
    generous = [[dict(w, status_later=DONE) if late(w) and w["built_later"] >= 95 else w for w in g] for g in (old, new)]
    right = sum(late(w) for w in generous[1] if gap(w) > 20)
    print(f"\nLate works at least 95% built in the later list: {len(almost)}")
    print(f"If they count as completed: {right} of {len(warned)} warnings right. Test: {compare(*generous)}")

    ended = kept["already_ended"]
    known = ended["not_completed"] / ended["works"]
    print(f"\nDelay rate of the older contracts: {sum(map(late, old)) / len(old):.1%}")
    print(f"Delay rate known in May 2017: {known:.1%} of {ended['works']:,} works")
    head = "Works | Error of the rate | Error | Gain | 90% range | AUC |\n| --- | ---: | ---: | ---: | ---: | --- | ---: |"
    print(f"\n| Guess from | {head}")
    print(f"| Points behind schedule | {compare(old, new)} |")
    print(f"| The same, against the rate known in May 2017 | {compare(old, new, rate=known)} |")
    print(f"| Share built, alone | {compare(old, new, lambda w: w['built'])} |")
    print(f"| Share paid, alone | {compare(old, new, lambda w: w['paid'])} |")
    since = lambda w: w["inspected"] and days(w["inspected"], THEN)
    print(f"| Days since the last inspection | {compare(old, new, since)} |")

    print(f"\n| Points behind schedule | {head}")
    for name, keep in (
        ("Due in 90 to 180 days", lambda w: days(THEN, w["deadline"]) <= 180),
        ("Due in 181 to 450 days", lambda w: days(THEN, w["deadline"]) > 180),
        ("Schools and daycare centers only", lambda w: not w["sports_court"]),
        ("Sports courts only", lambda w: w["sports_court"]),
        ("Contract signed more than 180 days before", lambda w: days(w["signed"], THEN) > 180),
    ):
        print(f"| {name} | {compare(*([w for w in g if keep(w)] for g in (old, new)))} |")
    print(f"| Learning from the newer, guessing the older | {compare(new, old)} |")
    dice, gaps, outcomes = random.Random(23), [gap(w) for w in new], [late(w) for w in new]
    highest = max(ranks_right(gaps, dice.sample(outcomes, len(outcomes))) for _ in range(200))
    print(f"\nWith outcomes shuffled 200 times, the highest AUC is {highest:.2f}")

    both = [w for w in works if w["deadline_later"]]
    moved = sorted(days(w["deadline"], w["deadline_later"]) for w in both if w["deadline_later"] > w["deadline"])
    print(f"Deadline moved later: {len(moved):,} of {len(both):,}. Middle case: {moved[len(moved) // 2]} days")


if __name__ == "__main__":
    {"fetch": fetch, "report": report}[sys.argv[1] if len(sys.argv) > 1 else "report"]()
