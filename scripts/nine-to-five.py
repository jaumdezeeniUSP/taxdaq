"""Rebuild public spending by function for the 9-to-5 clock from three IMF tables.

All values are percent of GDP for one reported year. No forecast is used.
Run from the repository root. Pass --cached to reuse the files in work/.
"""

import json
from pathlib import Path
import sys
import urllib.request

IMF = "https://api.imf.org/external/sdmx/3.0/data/dataflow/"
# The service ignores startPeriod, so ask for the last four years of each series.
SHARE = ".POGDP_PT.A?lastNObservations=4"
FUNCTIONS = [f"GF{i:02}_T" for i in range(1, 11)]
TABLES = {
    # General government outlays by function (S13, consolidated).
    "functions": IMF
    + "IMF.STA/GFS_COFOG/+/*.S13.G2MF."
    + "+".join(["TOTOUT_T", "GF0170_T", "GF1020_T", *FUNCTIONS])
    + SHARE,
    # Statement of operations: revenue, taxes, contributions, expenditure, interest.
    "account": IMF
    + "IMF.STA/GFS_SOO/+/*.S13.*.G1_T+G11_T+G12_T+G2M_T+G24_T"
    + SHARE,
    # The expenditure share that the rest of TAXDAQ applies to GDP.
    "outlook": IMF + "IMF.RES/WEO/+/*.GGX_NGDP.A",
}
# Most countries end in 2024. Few have a table by function for 2025.
YEARS = (2024, 2023, 2022)
# A day has 480 minutes, so 20 minutes are 4.17% of GDP.
OUTLOOK_LIMIT = 100 * 20 / 480
# The functional table can miss or repeat a few items of the account.
ACCOUNT_LIMIT = 0.15


def table(name):
    path = Path("work/nine-to-five") / (name + ".json")
    if "--cached" not in sys.argv or not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(
            TABLES[name], headers={"Accept": "application/json"}
        )
        with urllib.request.urlopen(request, timeout=120) as response:
            path.write_bytes(response.read())
    data = json.loads(path.read_text())["data"]
    dimensions = data["structures"][0]["dimensions"]
    years = [int(v["value"]) for v in dimensions["observation"][0]["values"]]
    out = {}
    for key, series in data["dataSets"][0]["series"].items():
        ids = {
            d["id"]: d["values"][int(i)]["id"]
            for d, i in zip(dimensions["series"], key.split(":"))
        }
        for i, value in series.get("observations", {}).items():
            if value[0] is not None:
                year = out.setdefault(ids["COUNTRY"], {}).setdefault(years[int(i)], {})
                year[ids["INDICATOR"]] = float(value[0])
    return out


def build(functions, account, outlook):
    """Return a country record, or the reason why its accounts cannot be shown."""
    parts = sum(functions[k] for k in FUNCTIONS)
    by_function = functions.get("TOTOUT_T", parts)
    # China reports no total in its account, so its functional total stands in.
    total = account.get("G2M_T", by_function)
    figures = {"total": total, "byFunction": by_function, "outlook": outlook}
    if abs(parts - by_function) > 0.5:
        return figures | {"reason": "sum", "parts": parts}
    if abs(by_function / total - 1) > ACCOUNT_LIMIT:
        return figures | {"reason": "account"}
    interest = account.get("G24_T", functions.get("GF0170_T"))
    revenue = account.get("G1_T")
    scale = total / parts
    share = {k: functions[k] * scale for k in FUNCTIONS}
    if interest is None or revenue is None or interest > share["GF01_T"]:
        return figures | {"reason": "interest"}
    if outlook is None or abs(total - outlook) > OUTLOOK_LIMIT:
        return figures | {"reason": "outlook"}
    old_age = functions.get("GF1020_T")
    # Below a tenth of social protection, the country books pensions elsewhere.
    apart = old_age is not None and old_age >= 0.1 * functions["GF10_T"]
    pensions = old_age * scale if apart else None
    shares = {
        "interest": interest,
        "pensions": pensions,
        "social": share["GF10_T"] - (pensions or 0),
        "health": share["GF07_T"],
        "education": share["GF09_T"],
        "safety": share["GF02_T"] + share["GF03_T"],
        "economy": share["GF04_T"],
        "other": share["GF01_T"]
        - interest
        + share["GF05_T"]
        + share["GF06_T"]
        + share["GF08_T"],
    }
    values = [v for v in shares.values() if v is not None]
    assert min(values) >= 0 and abs(sum(values) - total) < 1e-9
    tax = account["G11_T"] + account.get("G12_T", 0)
    assert 0 < tax <= revenue + 0.01
    return figures | {"revenue": revenue, "tax": tax, "shares": shares}


def rounded(value):
    if isinstance(value, dict):
        return {k: rounded(v) for k, v in value.items()}
    return round(value, 3) if isinstance(value, float) else value


catalog = json.loads(Path("data/catalog.json").read_text())
clocks = json.loads(Path("data/clocks.json").read_text())
functions, account, outlook = map(table, TABLES)
countries, omitted = {}, {}
for code in sorted(clocks):
    iso = {"XK": "KOS", "PS": "WBG"}.get(code, catalog[code]["iso3"])
    year = next(
        (y for y in YEARS if set(FUNCTIONS) <= functions.get(iso, {}).get(y, {}).keys()),
        None,
    )
    if year is None:
        continue
    record = build(
        functions[iso][year],
        account.get(iso, {}).get(year, {}),
        outlook.get(iso, {}).get(year, {}).get("GGX_NGDP"),
    )
    target = omitted if "reason" in record else countries
    target[code] = {"year": year} | rounded(record)
assert len(countries) >= 60 and all(k in countries for k in ("BR", "US", "CN", "FR"))
Path("data/nine-to-five.json").write_text(
    json.dumps(
        {"sources": TABLES, "countries": countries, "omitted": omitted},
        indent=1,
        ensure_ascii=False,
    )
    + "\n"
)
print(len(countries), "countries,", len(omitted), "left out:")
for code, row in omitted.items():
    print(" ", catalog[code]["name"], rounded(row))
