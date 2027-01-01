"""Check data/nine-to-five.json against Eurostat and the whole IMF account.

Eurostat publishes its own table by function (gov_10a_exp) for 30 European
countries. The IMF account also lists interest for governments that have no
table by function, so it can test the claim about Brazil. Run from the
repository root after scripts/nine-to-five.py.
"""

import json
from pathlib import Path
from statistics import median
import urllib.request

EUROSTAT = (
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10a_exp"
    "?format=JSON&unit=PC_GDP&sector=S13&na_item=TE&time=2022&time=2023&time=2024"
    + "".join(
        "&cofog99=" + code
        for code in ("TOTAL", "GF0107", "GF1002", "GF07", "GF09", "GF04")
    )
)
record = json.loads(Path("data/nine-to-five.json").read_text())["countries"]
with urllib.request.urlopen(EUROSTAT, timeout=120) as response:
    table = json.load(response)


def eurostat(country, function, year):
    wanted = {
        "geo": {"GR": "EL"}.get(country, country),
        "cofog99": function,
        "time": str(year),
    }
    position = 0
    for name, size in zip(table["id"], table["size"]):
        index = table["dimension"][name]["category"]["index"]
        if name in wanted and wanted[name] not in index:
            return None
        position = position * size + (index[wanted[name]] if name in wanted else 0)
    return table["value"].get(str(position))


print("Difference from Eurostat, in minutes of the day (1% of GDP = 4.8)")
for label, function in {
    "total": "TOTAL",
    "interest": "GF0107",
    "pensions": "GF1002",
    "health": "GF07",
    "education": "GF09",
    "economy": "GF04",
}.items():
    gaps = {}
    for country, row in record.items():
        other = eurostat(country, function, row["year"])
        own = row["total"] if label == "total" else row["shares"][label]
        if other is not None and own is not None:
            gaps[country] = (own - other) * 4.8
    worst = sorted(gaps, key=lambda k: -abs(gaps[k]))[:3]
    print(
        f"  {label:9} {len(gaps)} countries, median {median(map(abs, gaps.values())):.1f},",
        "largest " + ", ".join(f"{k} {gaps[k]:+.1f}" for k in worst),
    )

data = json.loads(Path("work/nine-to-five/account.json").read_text())["data"]
dimensions = data["structures"][0]["dimensions"]
years = [v["value"] for v in dimensions["observation"][0]["values"]]
interest = {}
for key, series in data["dataSets"][0]["series"].items():
    ids = [d["values"][int(i)]["id"] for d, i in zip(dimensions["series"], key.split(":"))]
    if "G24_T" in ids:
        known = {
            years[int(i)]: float(v[0])
            for i, v in series.get("observations", {}).items()
            if v[0] is not None and int(years[int(i)]) >= 2022
        }
        if known:
            year = max(known)
            interest[ids[0]] = (known[year], year)
top = sorted(interest.items(), key=lambda item: -item[1][0])[:4]
print(f"Interest, latest year since 2022, {len(interest)} general governments at the IMF")
for country, (share, year) in top:
    print(f"  {country} {year} {share:.2f}% of GDP, {share * 4.8:.0f} min")
