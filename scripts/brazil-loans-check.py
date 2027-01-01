"""Verify the federal loans that src/spending-signals.js subtracts for Brazil.

Adds up the monthly expense files of Portal da Transparência for January to
August of 2025 and 2026 and compares them with Siconfi RREO Annex 02. Then
compares calendar 2024 with the Treasury's functional report, which supplies
the annual base. Amounts are in R$ million, liquidated, excluding intra-budget
entries. Files are reused from work/brazil-loans when present (about 180 MB).
"""

import csv
import io
import json
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

CACHE = Path("work/brazil-loans")
PORTAL = "https://portaldatransparencia.gov.br/download-de-dados/despesas-execucao/"
SICONFI = (
    "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo?an_exercicio={}"
    "&nr_periodo=4&co_tipo_demonstrativo=RREO&no_anexo=RREO-Anexo%2002"
    "&co_esfera=U&id_ente=1"
)
# Budget functions in each category. The Portal lacks most of the legislative
# and judicial branches, so their category totals only come from Siconfi.
CATEGORIES = {
    "Old-age benefits": ["Previdência social"],
    "Other social protection": ["Assistência social", "Trabalho"],
    "Education": ["Educação"],
    "Healthcare": ["Saúde"],
    "Public safety & courts": [
        "Judiciária",
        "Essencial à justiça",
        "Segurança pública",
    ],
    "Other public services": ["Legislativa", "Administração", "Relações exteriores"],
    "Transportation": ["Transporte"],
    "Housing & community": ["Urbanismo", "Habitação", "Saneamento"],
    "Other economic affairs": [
        "Agricultura",
        "Organização agrária",
        "Indústria",
        "Comércio e serviços",
        "Comunicações",
        "Energia",
    ],
    "Environment": ["Gestão ambiental"],
    "Defense": ["Defesa nacional"],
    "Recreation & culture": ["Cultura", "Desporto e lazer"],
}
# The Treasury counted part of FIES student loans as spending until 2020 and
# was still reviewing later years in its 2024 note, so they stay in Education.
KEPT = {"Education"}
# Central government in the 2024 COFOG report, tables 29, 5 and 20 (codes
# 705, 7105 and 7046). For the other functions the report is inconclusive.
COFOG = {"Gestão ambiental": 3511, "Trabalho": 81734, "Comunicações": 928}


def fetch(name, url):
    path = CACHE / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(
            url, headers={"User-Agent": "taxdaq-brazil-loans-check"}
        )
        with urllib.request.urlopen(request, timeout=300) as response:
            path.write_bytes(response.read())
    return path


def portal(year, months):
    totals, loans = Counter(), Counter()
    for month in range(1, months + 1):
        stamp = f"{year}{month:02d}"
        with zipfile.ZipFile(fetch(stamp + ".zip", PORTAL + stamp)) as archive:
            raw = archive.read(archive.namelist()[0]).decode("latin-1")
        for row in csv.DictReader(io.StringIO(raw), delimiter=";"):
            assert row["Ano e mês do lançamento"] == f"{year}/{month:02d}"
            if row["Código Modalidade da Despesa"] == "91":
                continue
            name = row["Nome Função"]
            element = row["Código Elemento de Despesa"]
            value = row["Valor Liquidado (R$)"].replace(".", "").replace(",", ".")
            value = float(value) / 1e6
            totals[name] += value
            # 66 is loans granted. The audiovisual fund also records its
            # returnable investments under 84.
            if element == "66" or (element == "84" and name == "Cultura"):
                loans[name] += value
    return totals, loans


def siconfi(year):
    data = json.loads(fetch(f"rreo-{year}.json", SICONFI.format(year)).read_text())
    assert not data["hasMore"]
    totals = {}
    for item in data["items"]:
        if item["coluna"].startswith("DESPESAS LIQUIDADAS ATÉ") and item[
            "rotulo"
        ].startswith("Total das Despesas Exceto"):
            # The function comes before any subfunction with the same name.
            totals.setdefault(item["conta"].lower(), item["valor"] / 1e6)
    return totals


def main():
    source = Path("src/spending-signals.js").read_text()
    errors = []
    years = [(siconfi(y), *portal(y, 8)) for y in (2025, 2026)]
    print("January-August 2025 / 2026 | RREO | loans | loans % | Portal gap")
    for label, functions in CATEGORIES.items():
        reported, loans, gaps = [], [], []
        for rreo, totals, lent in years:
            reported.append(sum(rreo[f.lower()] for f in functions))
            loans.append(sum(lent[f] for f in functions))
            gaps.append(sum(totals[f] for f in functions) - reported[-1])
        shares = [100 * a / b for a, b in zip(loans, reported)]
        print(
            label,
            *(
                " / ".join(f"{v:,.{digits}f}" for v in pair)
                for pair, digits in ((reported, 0), (loans, 0), (shares, 1), (gaps, 1))
            ),
            sep=" | ",
        )
        a, b, c, d = (round(v) for v in reported + loans)
        expected = f"[{a}, {b}]"
        if max(shares) > 1 and label not in KEPT:
            expected = f"[{a} - {c}, {b} - {d}]"
            if any(abs(g) > 0.002 * r for g, r in zip(gaps, reported)):
                errors.append(f"{label}: Portal and RREO differ by more than 0.2%")
        key = f'"{label}"' if " " in label or "-" in label else label
        if f"{key}: {expected}" not in source:
            errors.append(f"{label}: expected {expected} in src/spending-signals.js")

    print("Calendar 2024 | with loans | without loans | COFOG central government")
    totals, loans = portal(2024, 12)
    for name, base in COFOG.items():
        rest = totals[name] - loans[name]
        print(name, *(f"{v:,.0f}" for v in (totals[name], rest, base)), sep=" | ")
        if not abs(rest - base) < 0.15 * base < abs(totals[name] - base):
            errors.append(
                f"{name}: the 2024 base does not match spending without loans"
            )
    print("\n".join(errors) or "OK")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
