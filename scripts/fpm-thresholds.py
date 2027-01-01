#!/usr/bin/env python3
"""Do official populations gather just above Brazil's FPM thresholds?

  python3 scripts/fpm-thresholds.py              recompute research results offline
  python3 scripts/fpm-thresholds.py --check      same, and fail if they differ from data/fpm-thresholds.json
  python3 scripts/fpm-thresholds.py --fetch DIR  rebuild the population file from IBGE (cache in DIR)

Standard library only. --fetch also needs xlrd and openpyxl to read three IBGE spreadsheets.
Method, tests and limits: research/fpm-thresholds.md
"""

import argparse
import json
import math
import random
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POPULATIONS = ROOT / "data" / "fpm-populations.json"
RESULTS = ROOT / "data" / "fpm-thresholds.json"
FIGURE = ROOT / "docs" / "experiments" / "fpm-thresholds" / "towns-near-thresholds.svg"
API = "https://servicodados.ibge.gov.br/api"
PREVIEW = (
    "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Previa_da_Populacao/"
    "POP2022_Municipios_20230622.xls"
)
FIRST_RESULTS = (
    "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Populacao_e_domicilios_Primeiros_resultados/"
)
IMPUTED = (FIRST_RESULTS + "Resultados_da_2a_apuracao_20231027/"
           "CD2022_Populacao_Coletada_Imputada_e_Total_Municipio_e_UF_20231222.xlsx")
BOUNDARIES = (FIRST_RESULTS + "Anexos/"
              "CD2022_Municipios_com_limites_atualizados_na_malha_municipal_2022.xlsx")
ESTIMATES = [y for y in range(2001, 2027) if y not in (2007, 2010, 2022, 2023)]
CAPITALS = set(
    "1100205 1200401 1302603 1400100 1501402 1600303 1721000 2111300 2211001 2304400 "
    "2408102 2507507 2611606 2704302 2800308 2927408 3106200 3205309 3304557 3550308 "
    "4106902 4205407 4314902 5002704 5103403 5208707 5300108".split()
)

# Decree-Law 1,881 of 1981: 0.6 up to 10,188, then +0.2 for each step or fraction.
THRESHOLDS = (
    [10188, 13584, 16980]
    + [16980 + 6792 * i for i in range(1, 6)]
    + [50940 + 10188 * i for i in range(1, 6)]
    + [101880 + 13584 * i for i in range(1, 5)]
)
MAIN = THRESHOLDS[:8]
FIRST_PLACEBO_FLOOR = 6792
FRACTIONS = (0.42, 0.50, 0.58)
DRAWS = 2000
SEED = 1881


def coefficient(population):
    """FPM coefficient for a municipality outside the state capitals."""
    return round(0.6 + 0.2 * sum(population > t for t in THRESHOLDS), 1)


def placebo_points(thresholds, fraction):
    lower = [FIRST_PLACEBO_FLOOR] + THRESHOLDS
    before = {t: lower[i] for i, t in enumerate(THRESHOLDS)}
    return [before[t] ** (1 - fraction) * t**fraction for t in thresholds]


def side(population, points, width):
    """+1 just above a point, -1 at or just below it, 0 elsewhere."""
    for point in points:
        distance = math.log(population / point)
        if 0 < distance <= width:
            return 1
        if -width < distance <= 0:
            return -1
    return 0


def tally(populations, clusters, thresholds, width):
    """Per cluster: above and below at the real points, then at each placebo set."""
    sets = [thresholds] + [placebo_points(thresholds, f) for f in FRACTIONS]
    counts = {}
    for population, cluster in zip(populations, clusters):
        if not population:
            continue
        row = counts.setdefault(cluster, [0] * (2 * len(sets)))
        for i, points in enumerate(sets):
            s = side(population, points, width)
            if s:
                row[2 * i + (s < 0)] += 1
    return counts


def total(counts, weights=None):
    out = None
    for cluster, row in counts.items():
        w = 1 if weights is None else weights.get(cluster, 0)
        if w:
            out = [w * x for x in row] if out is None else [a + w * x for a, x in zip(out, row)]
    return out


def measure(row):
    """Raw, placebo and excess log ratios, plus the implied number of displaced towns."""
    if row is None or min(row) == 0:
        return None
    logs = [math.log(row[i] / row[i + 1]) for i in range(0, len(row), 2)]
    placebo = sum(logs[1:]) / len(FRACTIONS)
    ratio = math.exp(placebo)
    displaced = (row[0] - ratio * row[1]) / (1 + ratio)
    return logs[0], placebo, logs[0] - placebo, displaced


def crossing(start, end, clusters, thresholds, width):
    """Per cluster and point set: below, below that ended above, above, above that ended below."""
    sets = [thresholds] + [placebo_points(thresholds, f) for f in FRACTIONS]
    counts = {}
    for a, b, cluster in zip(start, end, clusters):
        if not a or not b:
            continue
        row = counts.setdefault(cluster, [0] * (4 * len(sets)))
        for i, points in enumerate(sets):
            s = side(a, points, width)
            if not s:
                continue
            point = next(p for p in points if abs(math.log(a / p)) <= width)
            if s < 0:
                row[4 * i] += 1
                row[4 * i + 1] += b > point
            else:
                row[4 * i + 2] += 1
                row[4 * i + 3] += b <= point
    return counts


def net_crossing(row):
    if row is None or any(row[i] == 0 for i in range(0, len(row), 2)):
        return None
    rates = [(row[i + 1] / row[i], row[i + 3] / row[i + 2]) for i in range(0, len(row), 4)]
    up = sum(r[0] for r in rates[1:]) / len(FRACTIONS)
    down = sum(r[1] for r in rates[1:]) / len(FRACTIONS)
    return rates[0][0], rates[0][1], up, down, (rates[0][0] - rates[0][1]) - (up - down)


def resamples(clusters, draws=DRAWS, seed=SEED):
    names = sorted(set(clusters))
    rng = random.Random(seed)
    for _ in range(draws):
        weights = {}
        for name in rng.choices(names, k=len(names)):
            weights[name] = weights.get(name, 0) + 1
        yield weights


def interval(values):
    values = sorted(v for v in values if v is not None)
    return [round(values[int(q * (len(values) - 1) + 0.5)], 3) for q in (0.025, 0.975)]


def density(series, clusters, thresholds, width, pairs=(), draws=DRAWS):
    """Point estimates and intervals for every series; paired differences for `pairs`."""
    counts = {k: tally(v, clusters, thresholds, width) for k, v in series.items()}
    points = {k: total(c) for k, c in counts.items()}
    samples = {k: [] for k in series}
    for weights in resamples(clusters, draws):
        for k, c in counts.items():
            samples[k].append(measure(total(c, weights)))
    out = {}
    for k, row in points.items():
        raw, placebo, excess, displaced = measure(row)
        good = [s for s in samples[k] if s]
        out[k] = {
            "above": row[0],
            "below": row[1],
            "placebo_above": row[2::2],
            "placebo_below": row[3::2],
            "raw_log_ratio": round(raw, 3),
            "placebo_log_ratio": round(placebo, 3),
            "placebo_ci": interval(s[1] for s in good),
            "excess_log_ratio": round(excess, 3),
            "excess_ci": interval(s[2] for s in good),
            "displaced_towns": round(displaced, 1),
            "displaced_ci": interval(s[3] for s in good),
        }
    differences = {}
    for a, b in pairs:
        diff = [x[2] - y[2] for x, y in zip(samples[a], samples[b]) if x and y]
        differences[f"{a} minus {b}"] = {
            "difference": round(measure(points[a])[2] - measure(points[b])[2], 3),
            "ci": interval(diff),
        }
    return out, differences


def revision(series, clusters, thresholds=MAIN, width=0.03):
    counts = crossing(series["preview2022"], series["census2022"], clusters, thresholds, width)
    row = total(counts)
    values = net_crossing(row)
    draws = [net_crossing(total(counts, w)) for w in resamples(clusters)]
    return {
        "below": row[0],
        "below_ended_above": row[1],
        "above": row[2],
        "above_ended_below": row[3],
        "up_rate": round(values[0], 3),
        "down_rate": round(values[1], 3),
        "placebo_up_rate": round(values[2], 3),
        "placebo_down_rate": round(values[3], 3),
        "net_excess": round(values[4], 3),
        "net_excess_ci": interval(d[4] for d in draws if d),
    }


def imputation(populations, imputed, clusters, thresholds=MAIN, width=0.03):
    """Mean imputed share just above minus just below, real points minus placebo points."""
    sets = [thresholds] + [placebo_points(thresholds, f) for f in FRACTIONS]
    counts = {}
    for population, extra, cluster in zip(populations, imputed, clusters):
        if not population or extra is None:
            continue
        row = counts.setdefault(cluster, [0] * (4 * len(sets)))
        for i, points in enumerate(sets):
            s = side(population, points, width)
            if s:
                at = 4 * i + (0 if s > 0 else 2)
                row[at] += 1
                row[at + 1] += extra / population

    def compare(row):
        if row is None or any(row[i] == 0 for i in range(0, len(row), 2)):
            return None
        means = [(row[i + 1] / row[i], row[i + 3] / row[i + 2]) for i in range(0, len(row), 4)]
        placebo = sum(a - b for a, b in means[1:]) / len(FRACTIONS)
        return means[0][0], means[0][1], placebo, means[0][0] - means[0][1] - placebo

    values = compare(total(counts))
    draws = [compare(total(counts, w)) for w in resamples(clusters)]
    return {
        "above_percent": round(100 * values[0], 2),
        "below_percent": round(100 * values[1], 2),
        "placebo_difference_points": round(100 * values[2], 2),
        "excess_points": round(100 * values[3], 2),
        "excess_ci": interval(100 * d[3] for d in draws if d),
    }


def revision_mix(start, end, points, width):
    """Towns just below in the preview: share revised down, unchanged (within 0.5%) and up."""
    changes = [math.log(b / a) for a, b in zip(start, end) if a and b and side(a, points, width) < 0]
    n = len(changes)
    return [
        round(sum(c < -0.005 for c in changes) / n, 3),
        round(sum(abs(c) <= 0.005 for c in changes) / n, 3),
        round(sum(c > 0.005 for c in changes) / n, 3),
    ]


def landing(start, end, thresholds, width):
    """Towns that moved from just below to above: how far past the threshold did they end?"""
    past = []
    for a, b in zip(start, end):
        if a and b and side(a, thresholds, width) < 0:
            point = next(t for t in thresholds if a <= t and math.log(t / a) < width)
            if b > point:
                past.append(math.log(b / point))
    past.sort()
    return {
        "towns": len(past),
        "median_past_threshold": round(past[len(past) // 2], 3),
        "within_1_percent": sum(x <= 0.01 for x in past),
        "within_3_percent": sum(x <= 0.03 for x in past),
    }


def step_value(inputs, data, displaced):
    """Reais in 2024 for one 0.2 step, by state, and for the implied displaced towns."""
    pool = inputs["fpm_paid_2024_brl"] * inputs["interior_share"]
    steps = {
        uf: pool * row["share_percent"] / 100 * 0.2 / row["coefficient_sum"]
        for uf, row in inputs["states"].items()
    }
    near, protected = [], 0
    series = data["population"]
    for code, population, old, last in zip(
        data["code"], series["census2022"], series["estimate2017"], series["estimate2021"]
    ):
        if population and side(population, MAIN, 0.03) > 0:
            near.append(steps[str(code // 100000)])
            # The coefficient before the census: the 2018 one if later estimates were lower.
            earlier = max(coefficient(x) for x in (old, last) if x)
            protected += earlier >= coefficient(population)
    mean = sum(near) / len(near)
    share = protected / len(near)
    # Complementary Law 198/2023: a protected town would have lost only 10% of the step in 2024.
    at_stake = mean * displaced[0] * (1 - share + 0.1 * share)
    return {
        "interior_pool_2024_brl": round(pool),
        "step_lowest_state_brl": round(min(steps.values())),
        "step_highest_state_brl": round(max(steps.values())),
        "mean_step_just_above_brl": round(mean),
        "displaced_towns_times_step_brl": round(mean * displaced[0]),
        "displaced_towns_times_step_ci_brl": [round(mean * x) for x in displaced[1]],
        "just_above_protected_share": round(share, 3),
        "at_stake_after_protection_2024_brl": round(at_stake),
    }


def analyze(data, inputs):
    region = data["region"]
    state = [c // 100000 for c in data["code"]]
    series = data["population"]
    core = {k: v for k, v in series.items() if not k.startswith("estimate")}
    trio = {k: series[k] for k in ("census1980", "census2010", "census2022")}
    pair = [("census2022", "census2010")]
    main, gaps = density(
        series, region, MAIN, 0.03,
        pair + [("census2022", "estimate2021"), ("estimate2026", "census2022"),
                ("census2022", "preview2022")],
    )
    checks = {}

    def add(name, clusters, thresholds, width):
        found, difference = density(trio, clusters, thresholds, width, pair)
        checks[name] = {
            **{k: [v["excess_log_ratio"], *v["excess_ci"]] for k, v in found.items()},
            "2022 minus 2010": [difference["census2022 minus census2010"]["difference"],
                                *difference["census2022 minus census2010"]["ci"]],
        }

    for width in (0.01, 0.02, 0.04, 0.05):
        add(f"window {width:.0%}", region, MAIN, width)
    add("clusters are states", state, MAIN, 0.03)
    add("all 17 thresholds, window 1.5%", region, THRESHOLDS, 0.015)
    add("without 10,188 and 50,940", region, MAIN[1:-1], 0.03)
    for left_out in MAIN:
        add(f"without {left_out:,}", region, [t for t in MAIN if t != left_out], 0.03)
    moved = {
        "window 1%": revision(core, region, width=0.01),
        "window 2%": revision(core, region, width=0.02),
        "window 4%": revision(core, region, width=0.04),
        "window 5%": revision(core, region, width=0.05),
        "clusters are states": revision(core, state),
        "all 17 thresholds, window 1.5%": revision(core, region, THRESHOLDS, 0.015),
        "without 10,188 and 50,940": revision(core, region, MAIN[1:-1]),
    }
    for left_out in MAIN:
        moved[f"without {left_out:,}"] = revision(core, region, [t for t in MAIN if t != left_out])
    census = main["census2022"]
    before, after = series["preview2022"], series["census2022"]
    fixed = [None if c in set(data["boundary_changed_2022"]) else p
             for c, p in zip(data["code"], before)]
    moved["without 2022 boundary changes"] = revision({**core, "preview2022": fixed}, region)
    return {
        "thresholds": THRESHOLDS,
        "main_thresholds": MAIN,
        "window": 0.03,
        "bootstrap": {"draws": DRAWS, "seed": SEED, "clusters": len(set(region))},
        "series": main,
        "differences": gaps,
        "revision_2022": revision(core, region),
        "robustness": checks,
        "revision_robustness": {
            k: [v["up_rate"], v["placebo_up_rate"], v["net_excess"], *v["net_excess_ci"]]
            for k, v in moved.items()
        },
        "revision_mix_2022": {
            "order": ["down", "within 0.5%", "up"],
            "just below a threshold": revision_mix(before, after, MAIN, 0.03),
            **{f"placebo {f:.0%}": revision_mix(before, after, placebo_points(MAIN, f), 0.03)
               for f in FRACTIONS},
        },
        "landing_2022": landing(before, after, MAIN, 0.03),
        "imputation_2022": imputation(after, data["imputed_2022"], region),
        "money_2024": step_value(
            inputs, data, (census["displaced_towns"], census["displaced_ci"])
        ),
    }


def figure(data):
    """SVG: towns by distance from the nearest main threshold, 0.5% bins."""
    panels = [
        ("census1980", "1980 Census, before these thresholds"),
        ("census2010", "2010 Census"),
        ("preview2022", "2022 Census preview, December 2022"),
        ("census2022", "2022 Census, final"),
    ]
    half, wide, tall, top = 12, 360, 210, 58
    out = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 540" '
        'font-family="Arial, sans-serif" role="img" aria-label="Number of towns by distance '
        'from an FPM threshold in four IBGE counts">',
        '<rect width="760" height="540" fill="#fff"/>',
        '<text x="20" y="26" font-size="17" font-weight="bold" fill="#111">'
        "Towns by distance from the nearest FPM threshold</text>",
        '<text x="20" y="45" font-size="12" fill="#444">Eight thresholds up to 50,940. '
        "Bars are 0.5% wide. Orange earns the next step.</text>",
    ]
    for index, (name, title) in enumerate(panels):
        bins = [0] * (2 * half)
        for population in data["population"][name]:
            if not population:
                continue
            for t in MAIN:
                position = math.log(population / t) / 0.005
                if -half < position <= half:
                    # ceil keeps a town exactly on a threshold in the lower bracket
                    bins[math.ceil(position) - 1 + half] += 1
        x0, y0 = 20 + 375 * (index % 2), top + 238 * (index // 2)
        base, bar = y0 + tall - 20, (wide - 40) / (2 * half)
        out.append(f'<text x="{x0}" y="{y0 + 16}" font-size="13" font-weight="bold" '
                   f'fill="#111">{title}</text>')
        for level in (0, 50, 100, 150):
            y = base - level
            out.append(f'<line x1="{x0 + 30}" x2="{x0 + wide - 10}" y1="{y}" y2="{y}" '
                       f'stroke="#ddd"/><text x="{x0 + 25}" y="{y + 4}" font-size="11" '
                       f'text-anchor="end" fill="#555">{level}</text>')
        for i, count in enumerate(bins):
            color = "#c2560c" if i >= half else "#5b7083"
            out.append(f'<rect x="{x0 + 30 + i * bar:.1f}" y="{base - count}" '
                       f'width="{bar - 1.5:.1f}" height="{count}" fill="{color}"/>')
        for offset, label in ((0, "-6%"), (half, "threshold"), (2 * half, "+6%")):
            out.append(f'<text x="{x0 + 30 + offset * bar:.1f}" y="{base + 15}" font-size="11" '
                       f'text-anchor="middle" fill="#555">{label}</text>')
    out.append('<text x="20" y="532" font-size="11" fill="#555">Source: IBGE. State capitals '
               "excluded. Calculation: scripts/fpm-thresholds.py</text></svg>")
    return "\n".join(out) + "\n"


def download(url, path):
    if not path.exists():
        request = urllib.request.Request(url, headers={"User-Agent": "taxdaq-research"})
        with urllib.request.urlopen(request, timeout=180) as response:
            body = response.read()
        if body[:2] == b"\x1f\x8b":
            import gzip

            body = gzip.decompress(body)
        path.write_bytes(body)
    return path


def fetch(folder):
    import openpyxl
    import xlrd

    folder.mkdir(parents=True, exist_ok=True)

    def table(name, number, variable, period, extra=""):
        url = (f"{API}/v3/agregados/{number}/periodos/{period}/variaveis/{variable}"
               f"?localidades=N6[all]{extra}")
        rows = json.loads(download(url, folder / name).read_text())[0]["resultados"][0]["series"]
        return {int(r["localidade"]["id"]): r["serie"] for r in rows}

    def number(text):
        return int(text) if str(text).isdigit() else None

    places = json.loads(
        download(f"{API}/v1/localidades/municipios?view=nivelado", folder / "mun.json").read_text()
    )
    places = {p["municipio-id"]: p for p in places if str(p["municipio-id"]) not in CAPITALS}
    codes = sorted(places)
    columns = {}
    old = table("census202.json", 202, 93, "1980|1991|2000|2010", "&classificacao=1[0]|2[0]")
    for year in (1980, 1991, 2000, 2010):
        columns[f"census{year}"] = {c: number(v.get(str(year))) for c, v in old.items()}
    columns["count2007"] = {
        c: number(v["2007"]) for c, v in table("count2007.json", 793, 93, 2007).items()
    }
    sheet = xlrd.open_workbook(str(download(PREVIEW, folder / "POP2022_Municipios_20230622.xls")))
    sheet = sheet.sheet_by_index(0)
    preview = {}
    for i in range(sheet.nrows):
        _, uf, code, _, value = sheet.row_values(i)[:5]
        if isinstance(uf, float):
            # Cells with a court-order footnote are text such as "41.487(23)".
            if isinstance(value, str):
                value = re.sub(r"\D", "", value.split("(")[0])
            preview[int(uf) * 100000 + int(code)] = int(value)
    columns["preview2022"] = preview
    columns["census2022"] = {
        c: number(v["2022"]) for c, v in table("census2022.json", 4709, 93, 2022).items()
    }
    book = openpyxl.load_workbook(download(IMPUTED, folder / IMPUTED.split("/")[-1]))
    imputed = {
        int(r[2]) * 100000 + int(r[3]): (r[6], r[7])
        for r in book.worksheets[0].iter_rows(values_only=True)
        if isinstance(r[2], int)
    }
    if any(columns["census2022"].get(c) != v[1] for c, v in imputed.items()):
        print("Note: some totals differ between the imputation file and table 4709")
    book = openpyxl.load_workbook(download(BOUNDARIES, folder / BOUNDARIES.split("/")[-1]))
    changed = {int(r[3]) for r in book.worksheets[0].iter_rows(values_only=True)
               if isinstance(r[1], int)}
    for year in ESTIMATES:
        columns[f"estimate{year}"] = {
            c: number(v[str(year)]) for c, v in table(f"est{year}.json", 6579, 9324, year).items()
        }
    return {
        "source": "IBGE: SIDRA tables 202, 793, 4709 and 6579, the December 2022 census preview "
        "(file of 22 June 2023), counted and imputed population (22 December 2023), changed "
        "boundaries (28 June 2023) and the locality list. State capitals and Brasília left out.",
        "retrieved": "2026-12-30",
        "code": codes,
        "region": [places[c]["regiao-intermediaria-id"] for c in codes],
        "boundary_changed_2022": sorted(changed & set(codes)),
        "imputed_2022": [imputed.get(c, (None,))[0] for c in codes],
        "population": {k: [v.get(c) for c in codes] for k, v in columns.items()},
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--fetch", type=Path)
    args = parser.parse_args()
    if args.fetch:
        text = json.dumps(fetch(args.fetch), ensure_ascii=False, separators=(",", ":"))
        POPULATIONS.write_text(text.replace('],"', '],\n"') + "\n")
    data = json.loads(POPULATIONS.read_text())
    saved = json.loads(RESULTS.read_text())
    results = analyze(data, saved["money_inputs"])
    if args.check:
        if saved["results"] != json.loads(json.dumps(results)):
            sys.exit("Results differ from data/fpm-thresholds.json")
        print("Results match data/fpm-thresholds.json")
        return
    saved["results"] = results
    RESULTS.write_text(json.dumps(saved, ensure_ascii=False, indent=1) + "\n")
    FIGURE.write_text(figure(data))
    for name, row in results["series"].items():
        print(f"{name:14} above {row['above']:4} below {row['below']:4} placebo "
              f"{row['placebo_log_ratio']:+.3f} excess {row['excess_log_ratio']:+.3f} {row['excess_ci']}")
    print(json.dumps({k: results[k] for k in ("differences", "revision_2022", "revision_mix_2022", "landing_2022",
                                             "imputation_2022", "money_2024", "robustness",
                                             "revision_robustness")}, indent=1))


if __name__ == "__main__":
    main()
