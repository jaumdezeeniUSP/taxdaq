"""Rebuild data/town-names.json, the accented name of each town by its code in
the federal accounting system.

Usage: python3 scripts/town-names.py agreements.csv
The CSV prints names in capitals without accents. IBGE gives the proper names.
A town that does not match by name and state keeps the name in the CSV.
"""

import csv
import json
from pathlib import Path
import re
import sys
import unicodedata
import urllib.request

IBGE = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado"


def plain(name):
    text = unicodedata.normalize("NFD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Z]", "", text.upper())


request = urllib.request.Request(IBGE, headers={"User-Agent": "TAXDAQ/1.0"})
answer = json.load(urllib.request.urlopen(request, timeout=60))
official = {
    (plain(row["municipio-nome"]), row["UF-sigla"]): row["municipio-nome"]
    for row in answer
}
names, missing = {}, []
with open(sys.argv[1], encoding="latin-1") as file:
    for row in csv.DictReader(file, delimiter=";"):
        code = row["CÓDIGO SIAFI MUNICÍPIO"]
        if code in names or not re.fullmatch("[A-Z]{2}", row["UF"]):
            continue
        name = official.get((plain(row["NOME MUNICÍPIO"]), row["UF"]))
        if not name:
            missing.append((row["NOME MUNICÍPIO"], row["UF"]))
            small = {"Da", "Das", "De", "Do", "Dos", "E"}
            words = row["NOME MUNICÍPIO"].title().split()
            name = " ".join(w.lower() if w in small else w for w in words)
        names[code] = name
Path("data/town-names.json").write_text(
    json.dumps(dict(sorted(names.items())), ensure_ascii=False, indent=0) + "\n"
)
print(len(names), "towns,", len(missing), "without an exact match:", missing)
