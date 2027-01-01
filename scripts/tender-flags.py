"""Test whether warning signs in federal tenders add anything to a company's size
when the aim is to find the companies later punished under Brazil's Anti-Corruption Law.

Reads the monthly tender files of the Portal da Transparência for January 2017
to November 2018 and today's copies of two registers of sanctions, CNEP and
CEIS, from work/tenders. Missing files are downloaded one at a time. Prints
counts and rates only: no company is named and no identifier is written.
Needs numpy. Pass --explore for checks that were not in the plan; the last of
them needs scikit-learn. Pass --donations to cross the companies with the
donors of the 2014 elections, from the accounts published by the electoral
court. Pass --min-bid and --min-won to change who is included.
"""

from collections import Counter, defaultdict
import csv
from datetime import date
import io
import math
from pathlib import Path
import sys
import time
import urllib.request
import zipfile

import numpy as np

SITE = "https://portaldatransparencia.gov.br/download-de-dados/%s/%s"
AGENT = "taxdaq research script (https://github.com/Tokens4Humanity/taxdaq)"
ACCOUNTS = "https://cdn.tse.jus.br/estatistica/sead/odsele/prestacao_contas/prestacao_final_2014.zip"
MONTHS = ["%d%02d" % (y, m) for y in (2017, 2018) for m in range(1, 13)][:23]
CUT = date(2019, 1, 1)
COMPETITIVE = ("pregao", "concorrencia", "tomada de precos", "convite", "concurso")
SIZE = [0, 1, 2]
FLAGS = [3, 4, 5, 6, 7, 8, 9, 10]
NAMES = [
    "items bid (log)",
    "items won (log)",
    "value won (log)",
    "share of bids won",
    "only participant on record",
    "won without a tender",
    "wins from its top buyer",
    "beside a company that never wins",
    "beside one same company",
    "has a win in a tender",
    "has a contested win",
]
OUTCOMES = [
    "Anti-Corruption Law (CNEP)",
    "declared unfit (CEIS)",
    "any entry in CNEP or CEIS",
    "CNEP, sanction by a federal body",
    "CNEP, fraud in tenders (Article 5, IV)",
]


def option(name, default):
    return int(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


MIN_BID, MIN_WON = option("--min-bid", 10), option("--min-won", 3)
work = Path("work/tenders")
work.mkdir(parents=True, exist_ok=True)
csv.field_size_limit(10**9)


def archive(kind, stamp):
    """Opens one file of the portal, downloading it first if it is not in work/tenders."""
    path = work / ("%s-%s.zip" % (kind, stamp))
    if not path.exists():
        request = urllib.request.Request(SITE % (kind, stamp), headers={"User-Agent": AGENT})
        with urllib.request.urlopen(request, timeout=300) as reply:
            body = reply.read()
        if body[:2] != b"PK":
            sys.exit(
                "The portal did not return %s %s. It may be asking for a human check. "
                "Download the file in a browser and save it as %s." % (kind, stamp, path)
            )
        path.write_bytes(body)
        time.sleep(2)
    return zipfile.ZipFile(path)


def table(pack, part):
    name = [n for n in pack.namelist() if part in n][0]
    return csv.DictReader(io.TextIOWrapper(pack.open(name), encoding="latin-1", newline=""), delimiter=";")


def company(code):
    """The first eight digits of a CNPJ, shared by a company and its branches."""
    code = code.strip()
    return code[:8] if len(code) == 14 and code.isdigit() else None


def procedure(name):
    name = name.lower().translate(str.maketrans("ãçêí", "acei"))
    if "dispensa" in name or "inexig" in name:
        return "direct"
    return "tender" if any(word in name for word in COMPETITIVE) else "other"


def items(month):
    """Yields (procedure, buying unit, participants, winners, value) for each item of one month."""
    pack = archive("licitacoes", month)
    participants, winners, names = defaultdict(set), defaultdict(set), {}
    key = lambda row, item: (row["Número Licitação"], row["Código UG"], row["Código Modalidade Compra"], row[item])
    for row in table(pack, "Participantes"):
        item = key(row, "Código Item Compra")
        names[item] = row["Modalidade Compra"]
        who = company(row["Código Participante"])
        if who is None:
            # A person or a foreign bidder still counts as a participant.
            participants[item].add("?" + row["Código Participante"])
            continue
        participants[item].add(who)
        if row["Flag Vencedor"].strip().upper() == "SIM":
            winners[item].add(who)
    values = {}
    for row in table(pack, "ItemLicita"):
        values[key(row, "Código Item Compra")] = float(row["Valor Item"].replace(".", "").replace(",", "."))
    for item, group in participants.items():
        yield procedure(names[item]), item[1], group, winners.get(item, ()), values.get(item, 0.0)


def features():
    """One row for each eligible company, and whether each outcome came later."""
    bid, won, seen, no_tender, no_tender_single = Counter(), Counter(), 0, 0, 0
    for month in MONTHS:
        for kind, _, group, winners, _ in items(month):
            seen += 1
            no_tender += kind == "direct"
            no_tender_single += kind == "direct" and len(group) == 1
            for who in group:
                if who[0] != "?":
                    bid[who] += 1
            for who in winners:
                won[who] += 1
    never = {who for who, count in bid.items() if count >= 5 and not won[who]}
    eligible = {who for who, count in bid.items() if count >= MIN_BID and won[who] >= MIN_WON}

    value, alone, tender, direct, contested, beside_never = (Counter() for _ in range(6))
    buyers, partners = defaultdict(Counter), defaultdict(Counter)
    for month in MONTHS:
        for kind, buyer, group, winners, amount in items(month):
            for who in winners:
                if who not in eligible:
                    continue
                value[who] += amount
                buyers[who][buyer] += 1
                if kind == "direct":
                    direct[who] += 1
                elif kind == "tender":
                    tender[who] += 1
                    alone[who] += len(group) == 1
                if len(group) > 1:
                    contested[who] += 1
                    others = [other for other in group if other != who and other[0] != "?"]
                    beside_never[who] += any(other in never for other in others)
                    if len(others) <= 30:
                        partners[who].update(others)

    early, later, registers = set(), [set() for _ in OUTCOMES], Counter()
    for register in ("cnep", "ceis"):
        pack = archive(register, date.today().strftime("%Y%m%d"))
        for row in table(pack, register.upper()):
            who = company(row["CPF OU CNPJ DO SANCIONADO"])
            day = row["DATA INÍCIO SANÇÃO"].strip()
            if row["TIPO DE PESSOA"] == "J":
                registers[register] += 1
                registers[register + " from 2025"] += day[6:] >= "2025"
                registers[register + " open"] += not row["DATA FINAL SANÇÃO"].strip()
            if who is None or len(day) != 10:
                continue
            if date(int(day[6:]), int(day[3:5]), int(day[:2])) < CUT:
                early.add(who)
                continue
            later[2].add(who)
            if register == "cnep":
                later[0].add(who)
                if row["ESFERA ÓRGÃO SANCIONADOR"].strip().upper() == "FEDERAL":
                    later[3].add(who)
                if "ART. 5º, IV" in row["FUNDAMENTAÇÃO LEGAL"].upper():
                    later[4].add(who)
            elif row["CATEGORIA DA SANÇÃO"].startswith("Declaração de Inidoneidade"):
                later[1].add(who)

    kept = sorted(eligible - early)
    rows = [
        [
            math.log(bid[who]),
            math.log(won[who]),
            math.log1p(value[who]),
            won[who] / bid[who],
            alone[who] / tender[who] if tender[who] else 0.0,
            direct[who] / won[who],
            max(buyers[who].values()) / won[who],
            beside_never[who] / contested[who] if contested[who] else 0.0,
            max(partners[who].values()) / contested[who] if partners[who] else 0.0,
            float(tender[who] > 0),
            float(contested[who] > 0),
        ]
        for who in kept
    ]
    print("Items with a participant on record: %d. Companies: %d." % (seen, len(bid)))
    print(
        "Items bought without a tender: %d. With one participant on record: %.1f%%."
        % (no_tender, 100 * no_tender_single / no_tender)
    )
    print(
        "Company rows in CEIS: %d, of which %.1f%% start in 2025 or later. Company rows in CNEP: %d, of which %d have no end date."
        % (registers["ceis"], 100 * registers["ceis from 2025"] / registers["ceis"], registers["cnep"], registers["cnep open"])
    )
    print(
        "Eligible, with %d or more items bid and %d or more won: %d. Removed for an entry before 2019: %d."
        % (MIN_BID, MIN_WON, len(eligible), len(eligible & early))
    )
    return np.array(rows), np.array([[who in group for group in later] for who in kept], dtype=int), kept


def fit(inputs, outcome):
    """Logistic regression with a small penalty, by Newton steps."""
    inputs = np.c_[np.ones(len(inputs)), inputs]
    weights = np.zeros(inputs.shape[1])
    penalty = np.eye(inputs.shape[1])
    penalty[0, 0] = 0
    for _ in range(60):
        guess = 1 / (1 + np.exp(-np.clip(inputs @ weights, -30, 30)))
        slope = inputs.T @ (guess - outcome) + penalty @ weights
        curve = (inputs * (guess * (1 - guess))[:, None]).T @ inputs + penalty
        step = np.linalg.solve(curve, slope)
        weights -= step
        if np.abs(step).max() < 1e-8:
            break
    return weights


def out_of_fold(inputs, outcome, seed):
    """A score for each company from a model that never saw it. Five folds, each with its share of outcomes."""
    order = np.random.default_rng(seed)
    fold = np.empty(len(inputs), int)
    for value in (0, 1):
        index = order.permutation(np.flatnonzero(outcome == value))
        fold[index] = np.arange(len(index)) % 5
    scores = np.empty(len(inputs))
    for held in range(5):
        train = fold != held
        mean, spread = inputs[train].mean(0), inputs[train].std(0)
        spread[spread == 0] = 1
        weights = fit((inputs[train] - mean) / spread, outcome[train])
        scores[~train] = weights[0] + ((inputs[~train] - mean) / spread) @ weights[1:]
    return scores


def auc(scores, outcome):
    """The chance that a later-sanctioned company scores above another company. Ties count half."""
    values, place, count = np.unique(scores, return_inverse=True, return_counts=True)
    rank = (np.cumsum(count) - count + (count + 1) / 2)[place]
    hits = outcome.sum()
    return (rank[outcome == 1].sum() - hits * (hits + 1) / 2) / (hits * (len(outcome) - hits))


def held(scores, outcome, share):
    """The share of later-sanctioned companies inside the highest scores."""
    first = np.argsort(-scores, kind="stable")[: int(round(len(scores) * share))]
    return outcome[first].sum() / outcome.sum()


def compare(table_, outcome, repeats=20, added=FLAGS, label="size and flags"):
    result = {}
    for name, columns in (("size only", SIZE), (label, SIZE + added)):
        runs = []
        for seed in range(repeats):
            scores = out_of_fold(table_[:, columns], outcome, seed)
            runs.append((auc(scores, outcome), held(scores, outcome, 0.01), held(scores, outcome, 0.05)))
            if seed == 0:
                result[name + " scores"] = scores
        result[name] = np.array(runs)
    return result


def planned(table_, outcomes):
    for column in range(3):
        outcome = outcomes[:, column]
        print(
            "\n%s: %d of %d companies, %.2f%%."
            % (OUTCOMES[column], outcome.sum(), len(outcome), 100 * outcome.mean())
        )
        result = compare(table_, outcome)
        for name in ("size only", "size and flags"):
            runs = result[name]
            print(
                "  %-15s AUC %.3f (20 repeats: %.3f to %.3f). The top 1%% holds %.1f%% of them, the top 5%% holds %.1f%%."
                % (name, runs[:, 0].mean(), runs[:, 0].min(), runs[:, 0].max(), 100 * runs[:, 1].mean(), 100 * runs[:, 2].mean())
            )
        gain = result["size and flags"][:, 0] - result["size only"][:, 0]
        print("  Gain in AUC from the flags: %.3f (%.3f to %.3f)." % (gain.mean(), gain.min(), gain.max()))
        if column:
            continue
        draw = np.random.default_rng(1)
        gains = []
        for _ in range(2000):
            index = draw.integers(0, len(outcome), len(outcome))
            if outcome[index].sum():
                gains.append(
                    auc(result["size and flags scores"][index], outcome[index])
                    - auc(result["size only scores"][index], outcome[index])
                )
        print("  The same gain when companies are drawn again 2,000 times: %.3f to %.3f." % tuple(np.quantile(gains, [0.025, 0.975])))
        shuffled = []
        for _ in range(200):
            mixed = draw.permutation(outcome)
            shuffled.append(auc(out_of_fold(table_[:, SIZE + FLAGS], mixed, 0), mixed))
        print("  With outcomes shuffled 200 times, AUC is %.3f on average and at most %.3f." % (np.mean(shuffled), np.max(shuffled)))
        for column_, name in enumerate(NAMES[:9]):
            values = table_[:, column_]
            high = values >= np.quantile(values, 0.8)
            print(
                "    %-33s top fifth %.2f%% of %d, the rest %.2f%%. Alone, AUC %.3f."
                % (name, 100 * outcome[high].mean(), high.sum(), 100 * outcome[~high].mean(), auc(values, outcome))
            )


def explore(table_, outcomes):
    print("\nChecks that were not in the plan")
    for column in (3, 4):
        outcome = outcomes[:, column]
        result = compare(table_, outcome, 10)
        print(
            "%s: %d companies. AUC %.3f with size only, %.3f with size and flags."
            % (OUTCOMES[column], outcome.sum(), result["size only"][:, 0].mean(), result["size and flags"][:, 0].mean())
        )
    outcome = outcomes[:, 0]
    only, all_won = table_[:, 5] == 1, table_[:, 3] == 1
    print(
        "Sold only without a tender: %d companies, median of %d items bid, %d later sanctioned. Won every bid: %d, of which %d are in that group."
        % (only.sum(), round(math.exp(np.median(table_[only, 0]))), outcome[only].sum(), all_won.sum(), (only & all_won).sum())
    )
    entry, few = outcomes[:, 2], table_[:, 3] < 0.1
    print(
        "Any entry: %d of %d that won under a tenth of their bids (%.1f%%), %d of %d that won every bid (%.1f%%)."
        % (entry[few].sum(), few.sum(), 100 * entry[few].mean(), entry[all_won].sum(), all_won.sum(), 100 * entry[all_won].mean())
    )
    contested = table_[:, 10] == 1
    print(
        "No contested win: %d companies, %.2f%% later sanctioned. Top 5%% of scores: %d companies."
        % ((~contested).sum(), 100 * outcome[~contested].mean(), round(len(outcome) * 0.05))
    )
    part, part_outcome = table_[contested], outcome[contested]
    part_edges = np.quantile(part[:, 2], np.linspace(0, 1, 11))
    part_tenth = np.clip(np.searchsorted(part_edges, part[:, 2], side="right") - 1, 0, 9)
    high = np.zeros(len(part), bool)
    for k in range(10):
        inside = part_tenth == k
        high |= inside & (part[:, 7] > np.median(part[inside, 7]))
    print(
        "Beside a company that never wins, among companies with a contested win: above the median of its tenth %d of %d (%.2f%%). At or below: %d of %d (%.2f%%)."
        % (part_outcome[high].sum(), high.sum(), 100 * part_outcome[high].mean(), part_outcome[~high].sum(), (~high).sum(), 100 * part_outcome[~high].mean())
    )
    edges = np.quantile(table_[:, 2], np.linspace(0, 1, 11))
    tenth = np.clip(np.searchsorted(edges, table_[:, 2], side="right") - 1, 0, 9)
    print("Later sanctioned in each tenth of value won, lowest first:", [int(outcome[tenth == k].sum()) for k in range(10)])
    for column in range(3, 9):
        above = np.zeros(len(outcome), bool)
        for k in range(10):
            inside = tenth == k
            above |= inside & (table_[:, column] > np.median(table_[inside, column]))
        print(
            "  %-33s above the median of its tenth: %d of %d (%.2f%%). At or below: %d of %d (%.2f%%)."
            % (
                NAMES[column],
                outcome[above].sum(), above.sum(), 100 * outcome[above].mean(),
                outcome[~above].sum(), (~above).sum(), 100 * outcome[~above].mean(),
            )
        )
    from sklearn.ensemble import HistGradientBoostingClassifier
    from sklearn.model_selection import StratifiedKFold

    for name, columns in (("size only", SIZE), ("size and flags", SIZE + FLAGS)):
        runs = []
        for seed in range(5):
            scores = np.empty(len(outcome))
            for train, test in StratifiedKFold(5, shuffle=True, random_state=seed).split(table_, outcome):
                trees = HistGradientBoostingClassifier(max_depth=3, max_iter=100, learning_rate=0.05, random_state=seed)
                scores[test] = trees.fit(table_[train][:, columns], outcome[train]).predict_proba(table_[test][:, columns])[:, 1]
            runs.append((auc(scores, outcome), held(scores, outcome, 0.05)))
        runs = np.array(runs)
        print(
            "Boosted trees, %s: AUC %.3f (5 repeats: %.3f to %.3f). The top 5%% holds %.1f%%."
            % (name, runs[:, 0].mean(), runs[:, 0].min(), runs[:, 0].max(), 100 * runs[:, 1].mean())
        )


def donations(table_, outcomes, kept):
    """A second plan: does a company's record as a donor in the 2014 elections add to its size?"""
    path = work / "tse-2014.zip"
    if not path.exists():
        urllib.request.urlretrieve(ACCOUNTS, path)
    pack = zipfile.ZipFile(path)
    given = Counter()
    for part in ("candidatos", "comites", "partidos"):
        # The donor column only: money that a party passes on is not counted again.
        for row in table(pack, "receitas_%s_2014_brasil" % part):
            who = company(row["CPF/CNPJ do doador"])
            if who:
                given[who] += float(row["Valor receita"].replace(",", "."))
    amount = np.array([given[who] for who in kept])
    donor = amount > 0
    wide = np.c_[table_, donor, np.log1p(amount)]
    edges = np.quantile(table_[:, 2], np.linspace(0, 1, 11))
    tenth = np.clip(np.searchsorted(edges, table_[:, 2], side="right") - 1, 0, 9)
    print(
        "\nDonors in the 2014 elections: %d of %d companies, %.1f%%. They gave %.0f million reais."
        % (donor.sum(), len(donor), 100 * donor.mean(), amount.sum() / 1e6)
    )
    for column in range(3):
        outcome = outcomes[:, column]
        expected = sum(
            (donor & (tenth == k)).sum() * outcome[~donor & (tenth == k)].mean() for k in range(10)
        )
        print(
            "%s: %d of %d donors (%.2f%%), %d of %d others (%.2f%%). Expected among donors from others of the same tenth of value won: %.1f."
            % (
                OUTCOMES[column],
                outcome[donor].sum(), donor.sum(), 100 * outcome[donor].mean(),
                outcome[~donor].sum(), (~donor).sum(), 100 * outcome[~donor].mean(),
                expected,
            )
        )
        result = compare(wide, outcome, added=[11, 12], label="size and donations")
        for name in ("size only", "size and donations"):
            runs = result[name]
            print(
                "  %-18s AUC %.3f (20 repeats: %.3f to %.3f). The top 1%% holds %.1f%% of them."
                % (name, runs[:, 0].mean(), runs[:, 0].min(), runs[:, 0].max(), 100 * runs[:, 1].mean())
            )
        draw = np.random.default_rng(1)
        gains = []
        for _ in range(2000):
            index = draw.integers(0, len(outcome), len(outcome))
            if outcome[index].sum():
                gains.append(
                    auc(result["size and donations scores"][index], outcome[index])
                    - auc(result["size only scores"][index], outcome[index])
                )
        print("  Gain in AUC when companies are drawn again 2,000 times: %.3f to %.3f." % tuple(np.quantile(gains, [0.025, 0.975])))


table_, outcomes, kept = features()
planned(table_, outcomes)
if "--explore" in sys.argv:
    explore(table_, outcomes)
if "--donations" in sys.argv:
    donations(table_, outcomes, kept)
