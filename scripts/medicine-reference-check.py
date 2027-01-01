"""Tries to prove the medicine price reference wrong. See research/medicine-reference.md.

    python3 scripts/medicine-reference-check.py          the tests on months the reference has not seen
    python3 scripts/medicine-reference-check.py --sample draws the 200 rows to read one by one

Run scripts/medicine-reference.py first: it downloads the data. Needs numpy.
Writes data/medicine-reference.json. Group figures only.
"""

import csv
import gzip
import hashlib
import importlib.util
import json
import random
import sys
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np

spec = importlib.util.spec_from_file_location("reference", Path(__file__).with_name("medicine-reference.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
OUT = m.ROOT / "data" / "medicine-reference.json"
CHOOSE = [date(2026, k, 1) for k in range(1, 7)]
TEST = [date(2026, k, 1) for k in range(7, 13)]


def following(month):
    return date(month.year + month.month // 12, month.month % 12 + 1, 1)


def replay(t, months, model, strength=50.0, only=None, shift=False):
    """Quartiles for each purchase of a month, read from the 12 months before it that were already public."""
    rows, answers, seen = [], [], []
    for month in months:
        start, end = month.toordinal(), following(month).toordinal()
        known = (t.day >= start - m.YEAR) & (t.day < start) & (t.seen <= start)
        if only:
            known &= t.source == only
        found, _, steps = m.reference(t, np.flatnonzero(known), model, strength)
        order = sorted(found, key=lambda k: found[k]["buyers"])  # the next medicine in number of buyers
        swap = dict(zip(order, order[1:] + order[:1])) if shift else None
        met = {(t.thing[i], t.buyer[i]) for i in np.flatnonzero(known)}
        for i in np.flatnonzero((t.day >= start) & (t.day < end)):
            entry = found.get(swap.get(t.thing[i], -1) if shift else t.thing[i])
            if entry:
                rows.append(i)
                answers.append(m.read(entry, steps, t.logq[i], t.region[i]))
                seen.append((t.thing[i], t.buyer[i]) in met)
    return np.array(rows), np.array(answers), np.array(seen)


def pinball(price, answers):
    """Average error of the three quartiles together. Lower is better."""
    gap = price[:, None] - answers
    share = np.array([0.25, 0.5, 0.75])
    return np.maximum(share * gap, (share - 1) * gap).mean(1)


def redraw(buyers, statistic, draws=1000, seed=1):
    """95% range from drawing whole buyers again."""
    codes = np.unique(buyers, return_inverse=True)[1]
    rng, n = np.random.default_rng(seed), codes.max() + 1
    values = [statistic(np.bincount(rng.integers(0, n, n), minlength=n)[codes].astype(float)) for _ in range(draws)]
    return [round(float(v), 4) for v in np.quantile(values, [0.025, 0.975])]


def weighted_median(values, weight):
    order = np.argsort(values)
    total = np.cumsum(weight[order])
    return values[order][np.searchsorted(total, total[-1] / 2)]


def score(t, rows, answers, draws=1000):
    price, buyers = t.logp[rows], t.buyer[rows]
    below, above = price < answers[:, 0], price > answers[:, 2]
    miss = np.abs(price - answers[:, 1])
    ones = np.ones(len(rows))
    each = 1 / np.bincount(buyers)[buyers]
    return {
        "purchases": len(rows), "buyers": len(set(buyers)), "medicines": len(set(t.thing[rows])),
        "below": round(float(below.mean()), 4), "inside": round(float(1 - below.mean() - above.mean()), 4), "above": round(float(above.mean()), 4),
        "inside range": redraw(buyers, lambda w: (w * ~(below | above)).sum() / w.sum(), draws),
        "inside, buyers equal": round(float((each * ~(below | above)).sum() / each.sum()), 4),
        "above, buyers equal": round(float((each * above).sum() / each.sum()), 4),
        "typical error": round(float(np.exp(np.median(miss)) - 1), 4),
        "typical error range": redraw(buyers, lambda w: np.exp(weighted_median(miss, w)) - 1, draws),
        "within a quarter": round(float((miss < np.log(1.25)).mean()), 4),
        "loss": round(float(pinball(price, answers).mean()), 5),
    }


def paired(t, rows, ours, simple, draws=1000):
    """How much worse the plain median is than our reference on the same purchases. Above zero, ours is better."""
    price, buyers = t.logp[rows], t.buyer[rows]
    miss, other = np.abs(price - ours[:, 1]), np.abs(price - simple[:, 1])
    each = 1 / np.bincount(buyers)[buyers]
    loss = pinball(price, simple) - pinball(price, ours)
    loss = loss.reshape(len(rows), -1).mean(1)
    typical = lambda w: np.exp(weighted_median(other, w)) - np.exp(weighted_median(miss, w))
    ones = np.ones(len(rows))
    return {
        "typical error": round(float(typical(ones)), 4), "typical error range": redraw(buyers, typical, draws),
        "loss": round(float(loss.mean()), 5), "loss range": redraw(buyers, lambda w: (w * loss).sum() / w.sum(), draws),
        "loss, buyers equal": round(float((each * loss).sum() / each.sum()), 5),
        "loss, buyers equal, range": redraw(buyers, lambda w: (w * each * loss).sum() / (w * each).sum(), draws),
    }


# ---------- what the buyer expected, and whether anybody sold ----------

def expected(rows, months, count=1200):
    """Every item of a random set of purchases, with the buyer's estimate and the outcome."""
    folder = m.WORK / "items"
    folder.mkdir(parents=True, exist_ok=True)
    start, end = months[0].toordinal(), following(months[-1]).toordinal()
    several = Counter(r["purchase"] for r in rows if r["source"] == "C" and start <= r["day"] < end)
    pool = sorted(k for k, n in several.items() if n >= 3)
    # An order by hash is random for our purpose, and stays the same when a rule adds or drops a purchase.
    chosen = sorted(pool, key=lambda k: hashlib.sha256(k.encode()).hexdigest())[:count]
    keep = ["idCompraItem", "codItemCatalogo", "unidadeMedida", "orcamentoSigiloso", "situacaoCompraItemNome", "quantidade", "valorUnitarioEstimado",
            "valorUnitarioResultado", "descricaoResumida", "dataInclusaoPncp", "tipoBeneficioNome", "numeroControlePNCPCompra"]

    def one(code):
        path = folder / (code + ".json.gz")
        if not path.exists():
            reply = m.ask("modulo-contratacoes/2.1_consultarItensContratacoes_PNCP_14133_Id?tipo=idCompra&codigo=" + code)
            with gzip.open(path, "wt") as out:
                json.dump([{k: r.get(k) for k in keep} for r in reply["resultado"]], out, ensure_ascii=False)
        return code, json.load(gzip.open(path))

    with ThreadPoolExecutor(4) as pool_:
        return dict(pool_.map(one, chosen)), len(pool)


# ---------- one by one ----------

def sample(t, count=200, seed=20261231):
    """Rows of the published reference to read one by one, with what the buyer typed."""
    rows = np.flatnonzero(t.day > t.day.max() - m.YEAR)
    found, _, steps = m.reference(t, rows, m.FULL)
    used = sorted(int(i) for entry in found.values() for i in entry["rows"])
    for n, i in enumerate(random.Random(seed).sample(used, count), 1):
        r = t.rows[i]
        q = np.exp(m.read(found[t.thing[i]], steps, t.logq[i], t.region[i]))
        yield {"n": n, "source": r["source"], "id": r["id"], "code": r["thing"][0], "unit": r["thing"][1], "name": r["name"], "text": " ".join((r["text"] or "").split()),
               "brand": " ".join((r["brand"] or "").split()), "registration": r.get("code", ""), "price": r["price"], "amount": r["amount"], "ratio": round(r["price"] / q[1], 2)}


def registrations(rows):
    """BPS buyers type the Anvisa registration. Does that product match the medicine and unit in the same row?"""
    listed = {m.re.sub(r"\D", "", r["REGISTRO"]): (m.plain(r["SUBSTÂNCIA"]), r["APRESENTAÇÃO"]) for r in m.products()}
    words = lambda text: {w[:6] for w in m.re.findall(r"[A-Z]{5,}", m.plain(text))}
    count = Counter()
    for r in rows:
        code = m.re.sub(r"\D", "", r.get("code") or "")
        product = listed.get(code)
        if r["source"] != "B" or len(code) != 13 or not product:
            continue
        kind = "tablets and capsules" if r["thing"][1] in ("COMPRIMIDO", "CAPSULA", "DRAGEA") else "other forms"
        ours, theirs = m.same_strength(r["name"], r["thing"][1]), m.strength(product[1])
        count[kind, "with a listed registration"] += 1
        count[kind, "substance differs"] += not words(r["name"]) & words(product[0])
        count[kind, "form or content differs"] += m.units_in_box(product[1], r["thing"][1]) is None
        if ours[0] and theirs:
            count[kind, "strength compared"] += 1
            count[kind, "strength differs"] += theirs not in ours
    return {k: {b: n for (a, b), n in count.items() if a == k} for k in ("tablets and capsules", "other forms")}


def wilson(k, n, z=1.96):
    middle, half = (k / n + z * z / 2 / n) / (1 + z * z / n), z * np.sqrt(k / n * (1 - k / n) / n + z * z / 4 / n / n) / (1 + z * z / n)
    return [round(float(middle - half), 4), round(float(middle + half), 4)]


# ---------- the tests ----------

def spread(t):
    """How much of the price differences goes with facts about the purchase. Last 12 months, inside each medicine."""
    rows = np.flatnonzero(t.day > t.day.max() - m.YEAR)
    rows = rows[m.usable(t, rows)]
    count = np.bincount(t.thing[rows], minlength=len(t.things))
    rows = rows[count[t.thing[rows]] >= 10]
    r = [t.rows[i] for i in rows]
    month = (t.day[rows] - t.day[rows].min()) // 30.5
    level = np.array(["MEF".index(x["level"]) if x["level"] in "MEF" else 1 for x in r])
    facts = {
        "quantity": t.logq[rows][:, None],
        "region": np.eye(5)[t.region[rows]][:, 1:],
        "month": np.eye(13)[month.astype(int)][:, 1:],
        "level of government": np.eye(3)[level][:, 1:],
        "purchase method": np.array([[x["register"], x["auction"]] for x in r], float),
    }
    groups = m.split(t.thing[rows])

    def centered(table):
        table = table.copy()
        for g in groups:
            table[g] -= table[g].mean(0)
        return table

    y = centered(t.logp[rows][:, None])[:, 0]
    parts = {k: centered(v) for k, v in facts.items()}
    codes = np.unique(t.buyer[rows], return_inverse=True)[1]
    fold = np.random.default_rng(1).permutation(codes.max() + 1)[codes] % 10

    def explained(names):
        """Share of the variance explained for buyers the model has not seen."""
        x = np.column_stack([parts[k] for k in names])
        guess = np.zeros(len(y))
        for f in range(10):
            out = fold == f
            guess[out] = x[out] @ np.linalg.lstsq(x[~out], y[~out], rcond=None)[0]
        return guess

    guesses = {k: explained([k]) for k in facts} | {"all together": explained(list(facts))}
    result = {}
    for k, g in guesses.items():
        result[k] = {
            "explained": round(float(1 - ((y - g) ** 2).sum() / (y**2).sum()), 4),
            "range": redraw(t.buyer[rows], lambda w, g=g: 1 - (w * (y - g) ** 2).sum() / (w * y**2).sum(), 300),
        }
    slope = np.linalg.lstsq(np.column_stack(list(parts.values())), y, rcond=None)[0][0]
    ratio = lambda v: float(np.median([np.exp(np.subtract(*np.quantile(v[g], [0.75, 0.25]))) for g in groups]))
    return {"purchases": len(rows), "medicines": len(groups), "explained": result, "price change for ten times the quantity": round(float(10**slope - 1), 4),
            "upper over lower quarter": round(ratio(y), 3), "upper over lower quarter, adjusted": round(ratio(y - guesses["all together"]), 3)}


def groups(t, rows, answers):
    """Where real prices fall, by size and kind of purchase. A range that works has 25% above and 50% inside in every row."""
    price, buyers, amount = t.logp[rows], t.buyer[rows], np.exp(t.logq[rows])
    r = [t.rows[i] for i in rows]
    direct, auction, court = (np.array([x[k] for x in r]) for k in ("direct", "auction", "court"))
    level = np.array([x["level"] for x in r])
    few = np.bincount(buyers)[buyers] <= 4
    above, inside = price > answers[:, 2], (price >= answers[:, 0]) & (price <= answers[:, 2])
    result = {}
    for name, k in {
        "all": amount > 0, "under 10 units": amount < 10, "10 to 99 units": (amount >= 10) & (amount < 100), "100 to 499 units": (amount >= 100) & (amount < 500),
        "under 500 units": amount < 500, "500 to 9,999 units": (amount >= 500) & (amount < 10000), "10,000 units or more": amount >= 10000,
        "auction": auction, "auction, under 500 units": auction & (amount < 500), "direct": direct, "direct, under 500 units": direct & (amount < 500),
        "direct, 500 units or more": direct & (amount >= 500), "court order (BPS)": court, "buyers with 4 purchases or fewer in the test": few,
        "cities, under 500 units": (level == "M") & (amount < 500),
    }.items():
        result[name] = {
            "purchases": int(k.sum()), "buyers": len(set(buyers[k])), "above": round(float(above[k].mean()), 4),
            "above range": redraw(buyers[k], lambda w, a=above[k]: (w * a).sum() / w.sum(), 500), "inside": round(float(inside[k].mean()), 4),
            "typical price over the middle": round(float(np.exp(np.median((price - answers[:, 1])[k]))), 3),
        }
    return result


def where_simple_wins(t, rows, ours, simple):
    """Our reference against the plain median in parts of the test. Price bands use the plain median, known beforehand."""
    level, band = np.array([t.rows[i]["level"] for i in rows]), np.exp(simple[:, 1])
    result = {}
    for name, k in {"cities": level == "M", "Compras.gov.br": t.source[rows] == "C", "BPS": t.source[rows] == "B", "under R$ 100": band < 100, "R$ 100 or more": band >= 100,
                    "R$ 300 or more": band >= 300, "R$ 1,000 or more": band >= 1000}.items():
        a, b = score(t, rows[k], ours[k], 1), score(t, rows[k], simple[k], 1)
        gap = paired(t, rows[k], ours[k], simple[k], 500)
        result[name] = {"purchases": a["purchases"], "reference": a["typical error"], "plain": b["typical error"], "plain less reference": gap["typical error range"],
                        "loss, reference": a["loss"], "loss, plain": b["loss"], "loss, plain less reference": gap["loss range"]}
    return result


def money(t, rows, answers, draws=1000):
    """The value above the middle of prices over the range, and the value below the middle of prices under it. Both exist by design."""
    price, amount = np.exp(t.logp[rows]), np.exp(t.logq[rows])
    low, middle, high = np.exp(answers).T
    sane = np.abs(t.logp[rows] - answers[:, 1]) < np.log(10)
    value = price * amount * sane
    over = np.where((price > high) & sane, (price - middle) * amount, 0)
    under = np.where((price < low) & sane, (middle - price) * amount, 0)
    buyers, level = t.buyer[rows], np.array([t.rows[i]["level"] for i in rows])
    share = lambda x: {"share": round(float(x.sum() / value.sum()), 4), "range": redraw(buyers, lambda w: (w * x).sum() / (w * value).sum(), draws),
                       "by level": {k: round(float(x[level == k].sum() / value[level == k].sum()), 4) for k in "MEF"},
                       "ten largest, share of it": round(float(np.sort(x)[-10:].sum() / x.sum()), 4)}
    return {"value awarded, R$": round(float(value.sum())), "left out as likely unit errors": int((~sane).sum()), "prices above the range": share(over), "prices below the range": share(under)}


def above_ceiling(t, rows, today):
    """Medicines whose middle price is above the highest ceiling we found, and what could explain it."""
    recent = np.flatnonzero(t.day > today.toordinal() - m.YEAR)
    found, _, _ = m.reference(t, recent, m.FULL)
    names = {t.things[k]: t.rows[entry["rows"][0]]["name"] for k, entry in found.items()}
    reported = [r for r in rows if r["source"] == "B"]
    ours, wide, factory = (m.ceilings(names, reported, **how) for how in ({}, {"unsold": True}, {"cap": False}))
    count, high = Counter(), []
    for k, entry in found.items():
        thing = t.things[k]
        if thing not in ours:
            continue
        count["medicines with a ceiling"] += 1
        prices = t.logp[entry["rows"]]
        count["purchases with a ceiling"] += len(prices)
        count["purchases above the highest ceiling"] += int((prices > np.log(ours[thing][1])).sum())
        middle = np.exp(entry["quartiles"][1] + entry["slope"] * np.median(t.logq[entry["rows"]]))
        if middle > ours[thing][1]:
            count["medicines with the middle price above it"] += 1
            kind = "explained by a product listed as not sold" if middle <= wide[thing][1] else "between the government price and the factory price" if middle <= factory[thing][1] else "above both"
            count[kind] += 1
            count["above both, by 10% or less"] += kind == "above both" and middle <= 1.1 * max(factory[thing][1], ours[thing][1])
    return {k: int(n) for k, n in count.items()}


def cases_of(t, items):
    """Items with an open estimate and an outcome. Many replies have no catalog code: there we go by the text of the item.
    A text stands for a code when at least 90% of the items with that text and a known code have it."""
    place = {k: i for i, k in enumerate(t.things)}
    award = {r["id"]: r["thing"][0] for r in t.rows if r["source"] == "C"}
    known = {r["purchase"]: i for i, r in enumerate(t.rows) if r["source"] == "C"}
    short = lambda text: m.re.sub(r"[^A-Z0-9%,/+]", "", m.plain(text))
    final, why = {}, Counter()
    for code, rows in items.items():
        coded = [r for r in rows if r["codItemCatalogo"]]
        why["no reply" if not rows else "no catalog code on any item" if not coded else "every estimate secret" if all(r["orcamentoSigiloso"] for r in coded) else "with codes and open estimates"] += 1
        for r in rows:
            old = final.get(r["idCompraItem"])
            if not old or old[1]["situacaoCompraItemNome"] == "Em andamento":
                final[r["idCompraItem"]] = (code, r)
    meaning = defaultdict(Counter)
    for _, r in final.values():
        code = award.get(r["idCompraItem"]) or r["codItemCatalogo"]
        if code:
            meaning[short(r["descricaoResumida"])][int(code)] += 1
    cases = []
    for code, r in final.values():
        state, item, way = r["situacaoCompraItemNome"], r["codItemCatalogo"], "code"
        if state not in ("Homologado", "Deserto", "Fracassado") or r["orcamentoSigiloso"] or not (r["valorUnitarioEstimado"] or 0) > 0 or not (r["quantidade"] or 0) > 0:
            continue
        if not item:
            way, said = "text", meaning[short(r["descricaoResumida"])]
            if not said or said.most_common(1)[0][1] < 0.9 * sum(said.values()):
                continue
            item = said.most_common(1)[0][0]
        text = m.plain(r["unidadeMedida"])
        size = m.re.fullmatch(r"(.+?) ([\d.,]+) (\S+)", text)
        unit = m.unit_of(size.group(1), float(size.group(2).replace(",", ".")), size.group(3)) if size else m.unit_of(text, 0, None)
        thing = place.get((int(item), unit))
        if thing is not None:
            cases.append({"thing": thing, "day": date.fromisoformat(r["dataInclusaoPncp"][:10]), "guess": np.log(r["valorUnitarioEstimado"]), "logq": np.log(r["quantidade"]), "state": state,
                          "paid": np.log(r["valorUnitarioResultado"]) if (r["valorUnitarioResultado"] or 0) > 0 else np.nan, "purchase": code, "way": way,
                          "buyer": t.buyer[known[code]], "region": t.region[known[code]], "place": known[code]})
    return cases, dict(why)


def no_seller(t, cases):
    """Whether the item found a seller, by the buyer's estimate over our reference."""
    lines = []
    for month in sorted({c["day"].replace(day=1) for c in cases if c["day"] >= date(2026, 1, 1)}):
        start = month.toordinal()
        known = np.flatnonzero((t.day >= start - m.YEAR) & (t.day < start) & (t.seen <= start))
        found, _, steps = m.reference(t, known, m.FULL)
        for c in cases:
            if c["day"].replace(day=1) == month and c["thing"] in found:
                middle = m.read(found[c["thing"]], steps, c["logq"], c["region"])[1]
                lines.append((c["guess"] - middle, c["state"], c["paid"] - middle, c["purchase"], c["buyer"], t.rows[c["place"]]["level"]))
    ratio, state, paid, code, buyer, level = (np.array(x) for x in zip(*lines))
    unsold = state != "Homologado"
    code = np.unique(code, return_inverse=True)[1]
    sane = np.abs(ratio) < np.log(10)
    between = lambda a, b: sane & (np.exp(ratio) >= a) & (np.exp(ratio) < b)
    edges = [0, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 10]
    table = []
    for a, b in zip(edges, edges[1:]):
        pick = between(a, b)
        sold = pick & ~unsold & np.isfinite(paid)
        table.append({"estimate over reference": [a, b], "items": int(pick.sum()), "unsold": round(float(unsold[pick].mean()), 4),
                      "unsold range": redraw(code[pick], lambda w, u=unsold[pick]: (w * u).sum() / w.sum(), 500), "paid over reference, median": round(float(np.exp(np.median(paid[sold]))), 3)})

    def inside(first, second):
        """Unsold share of the first group less the second, inside one purchase: the terms, the place and the buyer are equal."""
        gaps, weights = [], []
        for g in m.split(code):
            a, b = g[first[g]], g[second[g]]
            if len(a) and len(b):
                gaps.append(unsold[a].mean() - unsold[b].mean())
                weights.append(1 / (1 / len(a) + 1 / len(b)))
        gaps, weights = np.array(gaps), np.array(weights)
        return {"gap": round(float((gaps * weights).sum() / weights.sum()), 4), "range": redraw(np.arange(len(gaps)), lambda w: (w * gaps * weights).sum() / (w * weights).sum()), "purchases": len(gaps)}

    sold = sane & ~unsold & np.isfinite(paid) & (np.abs(paid) < np.log(10))
    typical = lambda x, k: round(float(np.exp(np.median(np.abs(x[k]))) - 1), 4)
    return {
        "purchases": len(set(code[sane])), "buyers": len(set(buyer[sane])), "items": int(sane.sum()), "unsold": round(float(unsold[sane].mean()), 4),
        "bids came but failed, share of the unsold": round(float((state[sane & unsold] == "Fracassado").mean()), 4), "by estimate": table,
        "same purchase, estimate under 0.75 against 0.75 to 1.5": inside(between(0, 0.75), between(0.75, 1.5)),
        "same purchase, estimate 0.75 to 1.25 against 1.25 to 2 (added after the first run)": inside(between(0.75, 1.25), between(1.25, 2)),
        "sold items, typical error": {name: {"items": int(k.sum()), "estimate": typical(paid - ratio, k), "reference": typical(paid, k)}
                                      for name, k in {"all": sold, "cities": sold & (level == "M"), "states": sold & (level == "E"), "federal": sold & (level == "F")}.items()},
    }


def estimate_of_sold(t, items, rows, answers, simple):
    """The buyer's estimate and our middle price against the price paid, on sold items joined by record number."""
    place = {t.rows[i]["id"]: n for n, i in enumerate(rows) if t.rows[i]["source"] == "C"}
    lines = {}
    for replies in items.values():
        for r in replies:
            if r["idCompraItem"] in place and not r["orcamentoSigiloso"] and (r["valorUnitarioEstimado"] or 0) > 0:
                lines.setdefault(place[r["idCompraItem"]], np.log(r["valorUnitarioEstimado"]))
    at, guess = np.array(list(lines)), np.array(list(lines.values()))
    paid, ours, plain = t.logp[rows[at]], answers[at, 1], simple[at, 1]
    keep = (np.abs(guess - ours) < np.log(10)) & (np.abs(paid - ours) < np.log(10))
    purchase = np.unique([t.rows[i]["purchase"] for i in rows[at]], return_inverse=True)[1]
    level = np.array([t.rows[i]["level"] for i in rows[at]])
    # One usual discount for all estimates, learned on the other purchases.
    fold = np.random.default_rng(0).permutation(purchase.max() + 1)[purchase] % 5
    lower = np.zeros(len(at))
    for f in range(5):
        lower[fold == f] = np.median((paid - guess)[keep & (fold != f)])
    typical = lambda x, w: np.exp(weighted_median(np.abs(x), w)) - 1
    result = {}
    for name, k in {"all": keep, "cities": keep & (level == "M"), "states": keep & (level == "E"), "federal": keep & (level == "F")}.items():
        entry = {"items": int(k.sum()), "purchases": len(set(purchase[k])), "buyers": len(set(t.buyer[rows[at]][k])), "paid at or below the estimate": round(float((paid[k] <= guess[k] + 1e-9).mean()), 4)}
        for who, miss in {"estimate": paid - guess, "estimate less a usual discount": paid - guess - lower, "reference": paid - ours, "plain median": paid - plain}.items():
            entry[who] = {"typical error": round(float(typical(miss[k], np.ones(k.sum()))), 4), "range": redraw(purchase[k], lambda w, x=miss[k]: typical(x, w), 500)}
        result[name] = entry
    return result


def main():
    rows, read = m.purchases()
    t = m.Table(rows)
    if "--sample" in sys.argv:
        for row in sample(t):
            print(json.dumps(row, ensure_ascii=False))
        return
    result = {"about": "Tests of the medicine price reference. See research/medicine-reference.md.", "checked": str(date.today())}

    def keep(name, value):
        result[name] = value
        print(name, json.dumps(value, ensure_ascii=False), flush=True)

    page = json.loads((m.ROOT / "public" / "medicine-prices.json").read_text())
    keep("published", {"medicines": len(page["medicines"]), "catalog codes": len({r[0] for r in page["medicines"]}), "under 10 buyers": sum(r[7] < 10 for r in page["medicines"])} | {k: page[k] for k in ("purchases", "buyers", "from", "to")})
    keep("rows", read)
    with open(m.ROOT / "data" / "medicine-reference-check.csv") as file:
        read_rows = list(csv.DictReader(file))
    verdicts = Counter(r["verdict"] for r in read_rows)
    total = sum(verdicts.values())
    keep("read one by one", dict(verdicts) | {"right, but the text only repeats the catalog or says nothing of the medicine": sum(r["verdict"] == "right" and r["buyer text adds"] == "no" for r in read_rows)} | {"wrong, range": wilson(verdicts["wrong"], total), "wrong or cannot tell, range": wilson(verdicts["wrong"] + verdicts["cannot tell"], total)})
    keep("registrations", registrations(rows))
    keep("spread", spread(t))
    keep("choice on January to June 2026, loss", {
        name: score(t, *replay(t, CHOOSE, model)[:2], draws=20)["loss"] for name, model in (("plain", m.PLAIN), ("quantity", m.BY_QUANTITY), ("quantity and region", m.FULL))})
    chosen, answers, met = replay(t, TEST, m.FULL)
    tests = {"reference": score(t, chosen, answers), "buyers new to the medicine": score(t, chosen[~met], answers[~met])}
    many = np.array([n >= 10 for n in np.bincount(t.thing[chosen], minlength=len(t.things))])[t.thing[chosen]]
    tests["medicines bought ten times or more"] = score(t, chosen[many], answers[many])
    level = np.array([t.rows[i]["level"] for i in chosen])
    tests["cities only"] = score(t, chosen[level == "M"], answers[level == "M"])
    same, simple, _ = replay(t, TEST, m.PLAIN)
    assert (same == chosen).all()
    tests["plain median"] = score(t, same, simple)
    tests["plain median less reference (added after the first run)"] = paired(t, chosen, answers, simple)
    tests["another medicine (placebo)"] = score(t, *replay(t, TEST, m.FULL, shift=True)[:2])
    old, other, _ = replay(t, TEST, m.PLAIN, only="B")
    same = np.isin(chosen, old)
    tests["BPS alone"], tests["reference, same purchases as BPS"] = score(t, old, other), score(t, chosen[same], answers[same])
    keep("test on July to December 2026", tests)
    keep("purchases are items", {"items in the test": len(chosen), "purchases they come from": len({(t.rows[i]["source"], t.rows[i]["buyer"], t.rows[i]["purchase"]) for i in chosen})})
    keep("by size and kind of purchase (added after a review)", groups(t, chosen, answers))
    keep("reference and plain median, by part (added after a review)", where_simple_wins(t, chosen, answers, simple))
    first, early, _ = replay(t, CHOOSE, m.FULL)
    keep("the same on January to June 2026", where_simple_wins(t, first, early, replay(t, CHOOSE, m.PLAIN)[1]))
    keep("value above and below", money(t, chosen, answers))
    keep("above the ceiling", above_ceiling(t, rows, date.fromisoformat(page["to"])))
    items, pool = expected(rows, TEST)
    cases, why = cases_of(t, items)
    keep("no seller", {
        "purchases to draw from": pool, "purchases drawn": len(items), "what the replies had": why,
        "first sample, items with a catalog code": no_seller(t, [c for c in cases if c["way"] == "code"]),
        "other items, matched by text (added after a review)": no_seller(t, [c for c in cases if c["way"] == "text"]),
    })
    keep("estimate against the price paid (larger sample, added after a review)", estimate_of_sold(t, items, chosen, answers, simple))
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main()
