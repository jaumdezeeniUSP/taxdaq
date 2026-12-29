"""Rebuild data/municipal.json from ten federal audit reports on Brazilian towns.

Usage: python3 scripts/municipal.py agreements.csv [directory with <id>.pdf]
The CSV is the open file of federal agreements, unzipped, from
https://portaldatransparencia.gov.br/download-de-dados/convenios
Needs pypdf. Live statuses are read by src/municipal-feed.js, not here.
"""

import csv
import io
import json
from pathlib import Path
import re
import sys
import urllib.request

from pypdf import PdfReader

REPORT = "https://eaud.cgu.gov.br/relatorios/download/"
# Drawn before any report was read. The 842 reports of lotteries 20 to 33 were
# ranked by the SHA-256 of "2026-12-29|<id>" and the ten lowest were taken.
# Fields: id, slug, name, name in the open file, state, lottery.
TOWNS = [
    (867942, "sud-mennucci", "Sud Mennucci", "SUD MENNUCCI", "SP", 27),
    (868075, "ribeira", "Ribeira", "RIBEIRA", "SP", 25),
    (868361, "ourem", "Ourém", "OUREM", "PA", 21),
    (868281, "chuvisca", "Chuvisca", "CHUVISCA", "RS", 22),
    (867931, "camocim", "Camocim", "CAMOCIM", "CE", 28),
    (868115, "alagoa", "Alagoa", "ALAGOA", "MG", 25),
    (867956, "francisco-dantas", "Francisco Dantas", "FRANCISCO DANTAS", "RN", 27),
    (868180, "divinesia", "Divinésia", "DIVINESIA", "MG", 24),
    (868450, "macapa", "Macapá", "MACAPA", "AP", 20),
    (868378, "formosa", "Formosa", "FORMOSA", "GO", 21),
]
NOISE = re.compile(
    r"^\s*(Controladoria-Geral da Uni|Missão da SFC|\d+º Sorteio de Unidades|ORDEM DE SERVIÇO)"
)
FINDING = re.compile(r"^\s*(\d+\.\d+\.\d+)\s+CONSTATAÇÃO")
MINISTRY = re.compile(r"^\s*\d+ ?-\s+(\d{5}) ")
ACTION = re.compile(r"^\s*AÇÃO\s*:")
STOP = re.compile(r"^\s*(FATO|OBJETIVO DA AÇÃO|OBJETO FISCALIZAÇÃO)\s*:|^\s*$")
# These point at one person or company. The page links to the report instead.
WITHHELD = {
    (868075, "3.2.7"),
    (868115, "4.1.1"),
    (868281, "1.1.3"),
    (868281, "3.1.6"),
    (867956, "3.1.3"),
    (868450, "4.4.12"),
}
AMOUNT = re.compile(r"R\$\s*([\d.]+,\d\d)")
digits = lambda text: re.sub(r"\D", "", text)
tidy = lambda text: re.sub(r"\s+", " ", text).strip()
money = lambda text: float(text.replace(".", "").replace(",", "."))


def block(lines, start):
    found = []
    for line in lines[start:]:
        if STOP.match(line) and found:
            break
        if line.strip():
            found.append(line.strip())
    return found


def contract(section, rows):
    """Many headings give no number. Take the first number in the text that is
    an agreement, or the start of a contract, of the same town."""
    for number in re.findall(
        r"(?:Repasse|Contrato|Conv[êe]nio|SIAFI|CR|dossi[êe])[^.;,]{0,40}?"
        r"((?:\d{4} (?=0\d{6}-))?\d[\d./-]{4,20}\d)",
        section,
        re.I,
    ):
        # Some start with the four digits of a bank branch.
        for part in (number, re.sub(r"^\d{4}[. ]", "", number)):
            wanted = digits(part).lstrip("0")
            if len(wanted) < 6:
                continue
            for row in rows:
                original = digits(row["NÚMERO ORIGINAL"]).lstrip("0")
                if row["NÚMERO CONVÊNIO"] == wanted or (
                    len(original) >= 6
                    and (original.startswith(wanted) or wanted.startswith(original))
                ):
                    return row["NÚMERO CONVÊNIO"]
    return None


def read(report, source, rows, by_number):
    pages = [page.extract_text() or "" for page in PdfReader(source).pages]
    lines = [l.rstrip() for l in "\n".join(pages).split("\n") if not NOISE.match(l)]
    text = "\n".join(lines)
    total = AMOUNT.search(re.search(r"VALOR TOTAL:.*", text).group(0))
    summary = next(i for i, l in enumerate(lines) if "SUMÁRIO DAS CONSTATA" in l)
    first = next(i for i, l in enumerate(lines) if i > summary and MINISTRY.match(l))
    listed = {FINDING.match(l).group(1) for l in lines[summary:first] if FINDING.match(l)}

    items, item, ministry = [], None, None
    for i in range(first, len(lines)):
        line = lines[i]
        if MINISTRY.match(line):
            ministry = MINISTRY.match(line).group(1)
        elif ACTION.match(line):
            item = {
                "ministry": ministry,
                "instrument": None,
                "amount": None,
                "agreement": None,
                "findings": [],
                "start": i,
            }
            items.append(item)
        elif item and "QUALIF. DO INSTRUMENTO" in line:
            # A long agent name can wrap onto the line before the instrument.
            name = lines[i + 1].strip()
            item["instrument"] = lines[i + 2].strip() if name == "UNICIPAL" else name
        elif item and "MONTANTE DE RECURSOS" in line and item["amount"] is None:
            amount = AMOUNT.search(line)
            # One report prints R$ 0,01 where no amount applies.
            value = money(amount.group(1)) if amount else 0
            item["amount"] = value if value >= 1 else None
        elif FINDING.match(line):
            number = FINDING.match(line).group(1)
            title = tidy(" ".join(block(lines, i + 1)))
            title = re.sub(r"(raba)-? (lh)", r"\1\2", title)
            if (report, number) in WITHHELD or len(title) < 5:
                title = None
            item["findings"].append([number, title])
    found = [number for item in items for number, _ in item["findings"]]
    assert len(found) == len(set(found)) and set(found) == listed, (
        report,
        set(found) ^ listed,
    )

    for i, item in enumerate(items):
        end = items[i + 1]["start"] if i + 1 < len(items) else len(lines)
        name = item["instrument"] or ""
        if "SIAFI" in name:
            item["agreement"] = digits(name)
            assert item["agreement"] in by_number, name
        elif "FUNDO A FUNDO" not in name.upper():
            text = tidy(" ".join(lines[item["start"] : end]))
            item["agreement"] = contract(text, rows)
    for item in items:
        del item["start"]
    return money(total.group(1)), [item for item in items if item["findings"]]


def main():
    with open(sys.argv[1], encoding="latin-1") as file:
        rows = list(csv.DictReader(file, delimiter=";"))
    saved = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    by_number = {row["NÚMERO CONVÊNIO"]: row for row in rows}
    towns, agreements = [], {}
    for report, slug, name, official, state, lottery in TOWNS:
        source = (
            saved / f"{report}.pdf"
            if saved
            else io.BytesIO(urllib.request.urlopen(REPORT + str(report)).read())
        )
        mine = [
            row
            for row in rows
            if row["NOME MUNICÍPIO"] == official and row["UF"] == state
        ]
        audited, items = read(report, source, mine, by_number)
        for item in items:
            row = by_number.get(item["agreement"])
            if not row:
                continue
            agreements[item["agreement"]] = {
                "town": row["NOME MUNICÍPIO"] + "/" + row["UF"],
                "state": row["TIPO ENTE CONVENENTE"] == "Estadual",
                "process": row["NÚMERO PROCESSO DO CONVÊNIO"],
            }
        towns.append(
            {
                "slug": slug,
                "name": name,
                "state": state,
                "report": report,
                "lottery": lottery,
                "audited": audited,
                "items": items,
            }
        )
        print(name, sum(len(i["findings"]) for i in items), "findings", audited)
    data = {"checked": "2026-12-29", "towns": towns, "agreements": agreements}
    Path("data/municipal.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    )


main()
