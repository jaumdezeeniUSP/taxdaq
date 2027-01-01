"""What should this medicine cost? Builds a price range for each medicine from public purchases in Brazil.

    python3 scripts/medicine-reference.py    download and rebuild public/medicine-prices.json

Sources: Compras.gov.br open data (awarded prices), Banco de Precos em Saude (BPS)
and the CMED ceiling list. Downloads stay in work/medicines and are reused. Delete
that folder for a fresh start. The first run takes about an hour. Needs numpy.
Prints and saves figures for groups only. No buyer or supplier is named.
"""

import csv
import gzip
import io
import itertools
import json
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "work" / "medicines"
AGENT = "public-data research script"
API = "https://dadosabertos.compras.gov.br/"
BPS = "https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/BPS/csv/%d_csv.zip"
CMED_PAGE = "https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/cmed/precos"
CLASS = 6505  # drugs and medicines in the federal catalog
START = date(2025, 1, 1)
YEAR = 365
BUYERS = 5  # different buyers needed for a range
SOLID = {"COMPRIMIDO", "CAPSULA", "DRAGEA", "SUPOSITORIO", "PASTILHA", "OVULO", "ENVELOPE", "SACHE", "FRASCO-AMPOLA"}
FILLED = {"AMPOLA", "FRASCO", "FRASCO-AMPOLA", "BISNAGA", "SERINGA", "POTE", "BOLSA", "SACHE", "ENVELOPE", "FLACONETE", "TUBO", "TUBETE", "EMBALAGEM"}
REGION = {
    **dict.fromkeys(["AC", "AM", "AP", "PA", "RO", "RR", "TO"], "N"),
    **dict.fromkeys(["AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"], "NE"),
    **dict.fromkeys(["DF", "GO", "MS", "MT"], "CO"),
    **dict.fromkeys(["ES", "MG", "RJ", "SP"], "SE"),
    **dict.fromkeys(["PR", "RS", "SC"], "S"),
}
KEEP = [
    "idCompra", "dataCompra", "forma", "modalidade", "niFornecedor", "codigoItemCatalogo", "quantidade", "precoUnitario",
    "descricaoItem", "nomeUnidadeFornecimento", "capacidadeUnidadeFornecimento", "siglaUnidadeMedida", "percentualMaiorDesconto",
    "marca", "dataResultado", "codigoUasg", "estado", "municipio", "esfera", "idCompraItem", "descricaoDetalhadaItem",
]


# ---------- sources ----------

def plain(text):
    text = unicodedata.normalize("NFD", text or "")
    return " ".join("".join(c for c in text if unicodedata.category(c) != "Mn").upper().split())


def ask(path, tries=6):
    for attempt in range(tries):
        try:
            request = urllib.request.Request(API + path, headers={"User-Agent": AGENT, "Accept": "application/json"})
            with urllib.request.urlopen(request, timeout=120) as reply:
                return json.load(reply)
        except Exception as error:
            problem = error
            time.sleep(3 * (attempt + 1))
    raise RuntimeError("No answer from %s: %s" % (path, problem))


def fetch(url, name):
    path = WORK / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(url, headers={"User-Agent": AGENT})
        with urllib.request.urlopen(request, timeout=300) as reply:
            path.write_bytes(reply.read())
    return path


def download(today):
    """Every awarded item of each medicine family, five requests at a time."""
    folder = WORK / "compras"
    folder.mkdir(parents=True, exist_ok=True)
    names, page = [], 1
    while True:
        reply = ask("modulo-material/3_consultarPdmMaterial?pagina=%d&tamanhoPagina=500&codigoClasse=%d" % (page, CLASS))
        names += [str(r["codigoPdm"]) for r in reply["resultado"]]
        if page >= reply["totalPaginas"]:
            break
        page += 1

    def one(code):
        path = folder / (code + ".json.gz")
        if path.exists():
            return
        rows, page = [], 1
        while True:
            reply = ask(
                "modulo-pesquisa-preco/1_consultarMaterial?pagina=%d&tamanhoPagina=500&tipo=codigoPdm&codigo=%s"
                "&dataCompraInicio=%s&dataCompraFim=%s" % (page, code, START, today)
            )
            rows += [{k: r.get(k) for k in KEEP} for r in reply["resultado"]]
            if page >= reply["totalPaginas"]:
                break
            page += 1
        with gzip.open(path, "wt") as out:
            json.dump({"total": reply["totalRegistros"], "rows": rows}, out, ensure_ascii=False)

    with ThreadPoolExecutor(5) as pool:
        for done, _ in enumerate(pool.map(one, names), 1):
            if done % 200 == 0:
                print("Medicine families read: %d of %d" % (done, len(names)), flush=True)


# ---------- one kind of row ----------

def content(value):
    return ("%.3f" % value).rstrip("0").rstrip(".").replace(".", ",")


def unit_of(name, amount, measure):
    """The unit as one text, such as 'COMPRIMIDO' or 'FRASCO 100 ML'. None when it is not safe to compare."""
    name, measure = plain(name), plain(measure).replace("(S)", "S")
    if measure == "L":
        amount, measure = amount * 1000, "ML"
    if amount and measure in ("ML", "G", "DOSES", "MCL", "MG", "UN"):
        return "%s %s %s" % (name, content(amount), measure) if name in FILLED else None
    return name if name in SOLID else None


LIQUID = r"/\s*ML|SOLUCAO|XAROPE|SUSPENSAO|INJET|GOTAS|COLIRIO"
SKIN = r"CREME|POMADA|\bGEL\b|LOCAO|ADESIVO|TRANSDERM"


def safe(name, unit):
    """False when name and unit contradict each other, or when a vial could hold any amount."""
    name = plain(name)
    if unit == "FRASCO-AMPOLA":
        return not re.search(r"/ML|%", strength(name) or "")
    if unit in ("COMPRIMIDO", "CAPSULA", "DRAGEA"):
        return bool(re.search(r"COMPRIMIDO|CAPSULA|DRAGEA", name)) or not re.search(LIQUID + "|" + SKIN, name)
    if unit.startswith("AMPOLA"):
        return not re.search(SKIN + r"|COMPRIMIDO|CAPSULA|XAROPE|SOLUCAO ORAL", name)
    return True


def compras():
    skipped, rows = Counter(), []
    for path in sorted((WORK / "compras").glob("*.json.gz")):
        for r in json.load(gzip.open(path))["rows"]:
            skipped["read"] += 1
            name = " ".join(r["descricaoItem"].split())
            unit = unit_of(r["nomeUnidadeFornecimento"], float(r["capacidadeUnidadeFornecimento"] or 0), r["siglaUnidadeMedida"])
            if not unit or not safe(name, unit):
                skipped["unit missing, unclear or in conflict with the name"] += 1
                continue
            if r["estado"] not in REGION:
                skipped["bought abroad"] += 1
                continue
            if float(r["percentualMaiorDesconto"] or 0) > 0 or r["precoUnitario"] <= 0 or r["quantidade"] <= 0:
                skipped["no unit price"] += 1
                continue
            city = r["esfera"] == "M"
            rows.append({
                "source": "C", "id": r["idCompraItem"], "purchase": str(r["idCompra"]).zfill(17), "thing": (int(r["codigoItemCatalogo"]), unit), "name": name,
                "day": date.fromisoformat(r["dataResultado"] or r["dataCompra"]).toordinal(), "price": float(r["precoUnitario"]),
                "amount": float(r["quantidade"]), "supplier": r["niFornecedor"], "state": r["estado"], "city": plain(r["municipio"]),
                "buyer": "M %s %s" % (r["estado"], plain(r["municipio"])) if city else r["codigoUasg"],
                "level": r["esfera"], "seen": date.fromisoformat(r["dataResultado"] or r["dataCompra"]).toordinal() + 1, "register": r["forma"] == "SISRP", "auction": r["modalidade"] == 5,
                "direct": r["modalidade"] == 6, "court": False, "text": r["descricaoDetalhadaItem"], "brand": r["marca"],
            })
    return rows, skipped


def bps(years):
    skipped, rows = Counter(), []
    for year in years:
        try:
            pack = zipfile.ZipFile(fetch(BPS % year, "%d_csv.zip" % year))
        except urllib.error.HTTPError as error:
            if error.code in (403, 404) and year == max(years):  # the new year's file comes out weeks later
                print("BPS has no file for %d yet." % year)
                continue
            raise
        for r in csv.DictReader(io.TextIOWrapper(pack.open(pack.namelist()[0]), encoding="utf-8"), delimiter=";"):
            if r["co_classe"] != str(CLASS):
                continue
            skipped["read"] += 1
            unit = unit_of(r["un_fornecimento"], float(r["vl_capacidade"] or 0) / 100, r["sg_unidade_medida"])
            name = " ".join(r["ds_item"].split())
            price, amount = float(r["vl_preco_unitario"] or 0), float(r["qt_medicamento"] or 0)
            if not unit or not safe(name, unit):
                skipped["unit missing, unclear or in conflict with the name"] += 1
                continue
            if price <= 0 or amount <= 0:
                skipped["no unit price"] += 1
                continue
            d, m, y = map(int, r["dt_compra"].split("/"))
            city = r["ds_esfera"] == "MUNICIPAL"
            rows.append({
                "source": "B", "id": r["co_seq_bps"], "purchase": r["nu_processo_compra"], "thing": (int(r["co_catmat"]), unit), "name": name,
                "day": date(y, m, d).toordinal(), "price": price, "amount": amount, "supplier": r["cnpj_fornecedor"], "state": r["sg_uf"],
                "city": plain(r["no_municipio"]), "buyer": "M %s %s" % (r["sg_uf"], plain(r["no_municipio"])) if city else r["cnpj_instituicao"],
                "level": "M" if city else "E", "seen": date(*map(int, reversed(r["dt_insercao"].split("/")))).toordinal(), "register": plain(r["modalidade"]) == "REGISTRO DE PRECOS" or "REGISTRO" in plain(r["ds_observacao"]),
                "auction": plain(r["modalidade"]) in ("PREGAO", "REGISTRO DE PRECOS"),
                "direct": plain(r["modalidade"]).startswith("DISPENSA"), "court": r["tp_compra"] == "JUDICIAL", "text": r["ds_observacao"], "brand": r["no_fabricante"], "code": r["registro_anvisa"],
            })
    return rows, skipped


def together(first, second):
    """Lots of one win added up, then rows of the second source that are already in the first left out."""
    count, merged, seen = Counter(), {}, defaultdict(list)
    for r in first + second:
        key = (r["source"], r["buyer"], r["purchase"], r["thing"], r["price"], r["supplier"], r["day"])
        if key in merged:
            merged[key]["amount"] += r["amount"]
            count["lots added to another"] += 1
            continue
        same = (r["state"], r["city"], r["thing"][0], r["supplier"], round(r["price"], 4))
        if r["source"] == "B" and any(abs(day - r["day"]) <= 120 for day in seen[same]):
            count["in both sources"] += 1
            continue
        if r["source"] == "C":
            seen[same].append(r["day"])
        merged[key] = dict(r)
    return list(merged.values()), count


# ---------- the reference ----------

def quantiles(values, who, shares):
    """Quantiles in which every buyer weighs the same."""
    order = np.argsort(values, kind="stable")
    codes = np.unique(who, return_inverse=True)[1]
    weight = (1 / np.bincount(codes)[codes])[order]
    total = np.cumsum(weight) - weight / 2
    return np.interp(np.array(shares) * weight.sum(), total, values[order])


class Table:
    """The rows as arrays, grouped by medicine and unit."""

    def __init__(self, rows):
        self.rows = rows
        self.things = sorted({r["thing"] for r in rows})
        place = {t: i for i, t in enumerate(self.things)}
        self.thing = np.array([place[r["thing"]] for r in rows])
        self.day = np.array([r["day"] for r in rows])
        self.seen = np.array([r["seen"] for r in rows])  # when the public could first read it
        self.logp = np.log([r["price"] for r in rows])
        self.logq = np.log([r["amount"] for r in rows])
        self.buyer = np.unique([r["buyer"] for r in rows], return_inverse=True)[1]
        self.region = np.array(["N NE CO SE S".split().index(REGION[r["state"]]) for r in rows])
        self.source = np.array([r["source"] for r in rows])


def usable(t, rows):
    """False for prices ten times above or below the median of the medicine: most likely another unit."""
    good = np.zeros(len(rows), bool)
    for members in split(t.thing[rows]):
        index = rows[members]
        middle = quantiles(t.logp[index], t.buyer[index], [0.5])[0]
        good[members] = np.abs(t.logp[index] - middle) < np.log(10)
    return good


def split(labels):
    order = np.argsort(labels, kind="stable")
    return np.split(order, np.flatnonzero(np.diff(labels[order])) + 1) if len(order) else []


def slopes(t, rows, strength, by_region):
    """How the log price moves with the log quantity: one slope for all, pulled a little to each medicine, and a step for each region."""
    x, y = t.logq[rows].copy(), t.logp[rows].copy()
    areas = np.eye(5)[t.region[rows]]
    groups = split(t.thing[rows])
    for g in groups:
        x[g] -= x[g].mean()
        y[g] -= y[g].mean()
        areas[g] -= areas[g].mean(0)
    table = np.column_stack([x, areas[:, :4]]) if by_region else x[:, None]
    fit = np.linalg.lstsq(table, y, rcond=None)[0]
    steps = np.append(fit[1:], 0) if by_region else np.zeros(5)
    left = y - areas @ steps
    each = {}
    for g in groups:
        each[t.thing[rows[g[0]]]] = (x[g] @ left[g] + strength * fit[0]) / (x[g] @ x[g] + strength)
    # Steps are written as distance to the average buyer.
    return fit[0], each, steps - np.bincount(t.region[rows], minlength=5) @ steps / len(rows)


PLAIN, BY_QUANTITY, FULL = {"slope": False}, {"slope": True}, {"slope": True, "region": True}


def reference(t, rows, model, strength=50.0):
    """thing -> quartiles of the adjusted log price and what is needed to read them for another quantity."""
    rows = rows[usable(t, rows)]
    base, each, steps = slopes(t, rows, strength, model.get("region", False)) if model["slope"] else (0, {}, np.zeros(5))
    found = {}
    for members in split(t.thing[rows]):
        index = rows[members]
        thing = t.thing[index[0]]
        buyers = len(set(t.buyer[index]))
        if buyers < BUYERS:
            continue
        slope = each.get(thing, 0)
        level = t.logp[index] - slope * t.logq[index] - steps[t.region[index]]
        q = quantiles(level, t.buyer[index], [0.25, 0.5, 0.75])
        found[thing] = {"quartiles": q, "slope": slope, "low": np.quantile(t.logq[index], 0.05), "high": np.quantile(t.logq[index], 0.95),
                        "buyers": buyers, "rows": index}
    return found, base, steps


def read(entry, steps, logq, region):
    """Log quartiles for a quantity and a region. Quantities outside what was seen count as the nearest one seen."""
    return entry["quartiles"] + entry["slope"] * np.clip(logq, entry["low"], entry["high"]) + steps[region]


# ---------- legal ceiling ----------

def cmed_file():
    path = WORK / "pmvg.xlsx"
    if not path.exists():
        request = urllib.request.Request(CMED_PAGE, headers={"User-Agent": AGENT})
        page = urllib.request.urlopen(request, timeout=60).read().decode("utf-8")
        link = re.search(r'href="([^"]*lista_pmvg_[^"]*\.xlsx[^"]*)"', page).group(1)
        fetch("https://www.gov.br" + link if link.startswith("/") else link, "pmvg.xlsx")
    return path


def sheet(path):
    """Rows of the largest sheet of an xlsx file, as lists of text."""
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    pack = zipfile.ZipFile(path)
    shared = []
    for _, node in ET.iterparse(pack.open("xl/sharedStrings.xml")):
        if node.tag == ns + "si":
            shared.append("".join(t.text or "" for t in node.iter(ns + "t")))
            node.clear()
    largest = max((i for i in pack.infolist() if re.search(r"worksheets/sheet\d+\.xml$", i.filename)), key=lambda i: i.file_size)
    for _, node in ET.iterparse(pack.open(largest)):
        if node.tag != ns + "row":
            continue
        cells = {}
        for cell in node.findall(ns + "c"):
            value = cell.find(ns + "v")
            if value is not None:
                place = 0
                for letter in re.match(r"[A-Z]+", cell.get("r")).group():
                    place = place * 26 + ord(letter) - 64
                cells[place - 1] = shared[int(value.text)] if cell.get("t") == "s" else value.text
        node.clear()
        if cells:
            yield [cells.get(i, "") for i in range(max(cells) + 1)]


def real(text):
    text = (text or "").replace("*", "").strip()
    return float(text.replace(".", "").replace(",", ".")) if re.fullmatch(r"[\d.,]+", text) else None


SALTS = {"DE", "DA", "DO", "E"}
FORM = {
    "COMPRIMIDO": r"\bCOM\b", "CAPSULA": r"\bCAPS?\b", "DRAGEA": r"\bDRG|\bDRAG", "SUPOSITORIO": r"\bSUP\b", "FRASCO-AMPOLA": r"\bFA\b",
    "AMPOLA": r"\bAMP\b", "FRASCO": r"\bFR\b", "BISNAGA": r"\bBG\b", "SERINGA": r"\bSER\b", "BOLSA": r"\bBOLS|\bENVOL", "ENVELOPE": r"\bENV\b|\bSACH",
    "SACHE": r"\bENV\b|\bSACH",
}


def substance(text):
    return " ".join(sorted(w for w in re.split(r"[^A-Z0-9]+", plain(text)) if w and w not in SALTS))


ONE = r"(\d[\d.,]*)\s*(MCG|MG|G|UI|%)?\s*(/\s*ML)?"


def strength(text):
    """All strengths of the product, such as '20MG', '40MG/ML' or '10MG+250MG'."""
    text = plain(text).replace("Μ", "M")
    first = re.search(r"\d[\d.,]*\s*(?:MCG|MG|G|UI|%)", text)
    if not first:
        return None
    chain = re.match(ONE + r"(?:\s*\+\s*" + ONE.replace("(", "(?:") + ")*", text[first.start():]).group()
    parts = []
    for value, measure, per in re.findall(ONE, chain):
        value = value.rstrip(".,")
        value = value.replace(".", "").replace(",", ".") if "," in value or re.fullmatch(r"\d+(\.\d{3})+", value) else value
        value = float(value)
        if measure == "MCG":
            value, measure = value / 1000, "MG"
        if measure == "G":
            value, measure = value * 1000, "MG"
        parts.append("%g%s%s" % (value, measure, "/ML" if per else ""))
    return "+".join(parts)


def same_strength(name, unit):
    """A strength as the catalog writes it, and as the CMED list may write it: 2% is 20 mg/ml, or 20 mg per gram."""
    found = strength(name)
    percent = re.fullmatch(r"([\d.]+)%", found or "")
    if not percent:
        return [found]
    return [found, "%gMG%s" % (float(percent.group(1)) * 10, "" if unit.endswith(" G") else "/ML")]


def special(text):
    """Slow release, chewable or dispersible: these are other products."""
    text = plain(text)
    return bool(re.search(r"\bLIB|PROLONG|RETARD", text)), "MAST" in text, bool(re.search(r"DISPERS|\bDISP\b|\bORODISP", text))


def units_in_box(text, unit):
    """How many of our unit one CMED presentation holds. None when form or content differ."""
    text = re.sub(r"(\d)\.(\d{3})", r"\1\2", plain(text))
    kind = unit.split(" ")[0]
    if kind not in FORM or not re.search(FORM[kind], text):
        return None
    if kind == "FRASCO" and " " not in unit and re.search(r"\bFA\b", text):
        return None
    if kind in ("COMPRIMIDO", "CAPSULA", "DRAGEA", "SUPOSITORIO"):
        counts = re.findall(r"\bX\s*(\d+)(?!\s*(?:G|ML|MG|MCG|L)\b|[\d,])", text)
        if not counts or (len(counts) > 1 and "+" in text):  # kits of several products
            return None
        held = int(np.prod([int(c) for c in counts]))
        packs = re.search(r"\b(?:CX|CT)\s*(\d+)\s+([A-Z]+)", text)  # "CT 25 BL ... X 20" is 500
        if not packs or (packs.group(2) in ("BL", "STR", "ENV") and held > 60):  # no strip holds 350: that is the box
            return held
        return held * int(packs.group(1))
    if kind in ("SACHE", "ENVELOPE") and re.search(r"\bCOM\b", text):
        return None
    if " " in unit:
        amount, measure = unit.split(" ")[1:]
        measure = r"(?:DOS|ACION|JATO|ATOMIZ)\w*" if measure == "DOSES" else measure + r"\b"
        if not re.search(r"(?<![\d,])%s(?:,0+)?\s*%s" % (re.escape(amount), measure), text):
            return None
    # "CX 40 EST X AMP", "CT 2 BL X 5 AMP", "CT ENV AL X 15". The box begins at CX or CT and ends at the first extra.
    box = re.search(r"\b(?:CX|CT)\b.*", text)
    box = (box.group() if box else text).split("+")[0]
    outer = re.match(r"(?:CX|CT)\s+(?:C/\s*)?(\d+)\s+[A-Z]", box)
    inner = re.search(r"\b(\d+)\s*(?:AMP|FA|FR|BG|SER|BOLS\w*|ENV|SACH\w*|CARP|FLAC)\b", box)
    last = re.search(r"\bX\s*(\d+)\s*(?:$|\(|SACH|ENV)", box)
    return int(np.prod([int(text) for text in {k.span(1): k.group(1) for k in (outer, inner, last) if k}.values()]))


def products():
    """Rows of the CMED list."""
    header = None
    for row in sheet(cmed_file()):
        if header:
            yield dict(itertools.zip_longest(header, row[:len(header)], fillvalue=""))
        elif row[0].startswith("SUBST"):
            header = [name.strip() for name in row]


def ceilings(names, reported, cap=True, unsold=False):
    """thing -> (lowest, highest) legal ceiling of one unit among the registered products, and how many products.

    names: thing -> catalog text. reported: rows of BPS, where buyers write the Anvisa registration. They teach us
    which CMED substance a catalog name stands for ('CLOPIDOGREL' is 'BISSULFATO DE CLOPIDOGREL' in the list).
    Products then match on substance, strength, release, form and content. A product under the CAP discount uses the
    government price (PMVG), the others the factory price (PF), as the CMED list says. The low end is the
    rate without state tax and the high end the highest state tax. Products with free prices have no ceiling.
    cap=False takes the factory price for all, and unsold=True keeps products the list says were not sold. Only the check uses these.
    """
    listed, registered = defaultdict(list), {}
    for row in products():
        what, text = substance(row["SUBSTÂNCIA"]), row["APRESENTAÇÃO"]
        registered[re.sub(r"\D", "", row["REGISTRO"])] = (what, strength(text))
        sold = next(value for name, value in row.items() if name.startswith("COMERCIALIZAÇÃO"))
        if row["REGIME DE PREÇO"] != "Regulado" or not (sold == "Sim" or unsold):
            continue
        kind = "PMVG" if cap and row["CAP"] == "Sim" else "PF"
        prices = [real(value) for name, value in row.items() if re.fullmatch(kind + r" [\d,]+ ?%", name)]
        prices = [p for p in prices if p]
        if prices:
            listed[what, strength(text), special(text)].append((min(prices), max(prices), text))

    def base(name):
        return re.sub(r"\(.*?\)", "", plain(name).split(",")[0]).strip()

    votes = defaultdict(lambda: defaultdict(set))
    for r in reported:
        found = registered.get(re.sub(r"\D", "", r.get("code") or ""))
        # The registration counts only if it agrees on the strength and shares a word with the name.
        if found and found[1] == strength(r["name"]) and set(substance(base(r["name"])).split()) & set(found[0].split()):
            votes[base(r["name"]), "ASSOCIAD" in plain(r["name"])][found[0]].add(r["code"])
    result = {}
    for thing, name in names.items():
        mixed = "ASSOCIAD" in plain(name)
        known = votes.get((base(name), mixed), {})
        allowed = {w for w, codes in known.items() if len(codes) >= max(2, 0.2 * max(map(len, known.values())))}
        if not mixed:
            allowed.add(substance(base(name)))
        # An antibody joined to a drug is another medicine: trastuzumabe deruxtecana is not trastuzumabe.
        joined = re.search(r"DERUXTECAN|ENTANSIN|GOVITECAN|VEDOTIN|OZOGAMICIN", plain(name))
        if joined:
            allowed = {w for w in {k[0] for k in listed} if joined.group() in w and base(name).split()[0] in w}
        found = []
        for what, amount in itertools.product(allowed, same_strength(name, thing[1])):
            for low, high, text in listed.get((what, amount, special(name)), []):
                units = units_in_box(text, thing[1])
                if units:
                    found.append((low / units, high / units))
        if found:
            result[thing] = (min(f[0] for f in found), max(f[1] for f in found), len(found))
    return result


# ---------- the file the page reads ----------

LABEL = r"\b(DOSAGEM( FERRO| COMPRIMIDO| SOLUCAO ORAL| SOLUÇÃO ORAL)?|CONCENTRAÇ[AÃ]O|COMPOSIÇÃO( BÁSICA)?|FORMA FARMAC[EÊ]UTICA|APRESENTAÇÃO( FARMACÊUTICA)?|PRINCÍPIO ATIVO|INDICAÇÃO|TIPO( DE)?( USO| MEDICAMENTO)?|USO|APLICAÇÃO|CARACTERÍSTICAS? ADICIONA(L|IS)( \d)?|ADICIONA(L|IS)|OUTROS COMPONENTES|TEOR ALCOÓLICO)\s*:\s*"


def readable(name):
    """'SINVASTATINA, DOSAGEM: 20 MG' becomes 'Sinvastatina, 20 mg'."""
    text = re.sub(LABEL, "", " ".join(name.split()))
    text = re.sub(r"\s+([,)])", r"\1", re.sub(r"(\d)\s*(MG|MCG|ML|G|UI|MEQ)\b", r"\1 \2", text)).strip(" ,").lower()
    text = re.sub(r"\bui\b", "UI", text)
    text = re.sub(r"\b(vitamina|vitaminas) ([a-k]\d*)\b", lambda k: k.group(1) + " " + k.group(2).upper(), text)
    return text[:1].upper() + text[1:]


def purchases():
    """All rows from January 2025, repeats left out, and how many rows were read and dropped."""
    first, a = compras()
    second, b = bps(range(START.year, date.today().year + 1))
    rows, c = together(first, second)
    return rows, {"Compras.gov.br": dict(a), "BPS": dict(b), "both": dict(c), "purchases": len(rows)}


def publish(today):
    rows, read_ = purchases()
    t = Table(rows)
    recent = np.flatnonzero(t.day > today.toordinal() - YEAR)
    found, base, steps = reference(t, recent, FULL)
    names = {t.things[k]: rows[entry["rows"][0]]["name"] for k, entry in found.items()}
    ceiling = ceilings(names, [r for r in rows if r["source"] == "B"])
    out = []
    for k, entry in found.items():
        thing, index = t.things[k], entry["rows"]
        middle = np.array([read(entry, steps, t.logq[i], t.region[i])[1] for i in index])
        # Public records to open: the newest ones that paid close to the middle price. Never the far ones.
        near = [i for i, x in zip(index, np.abs(t.logp[index] - middle)) if x < np.log(1.15) and rows[i]["source"] == "C"]
        links = list(dict.fromkeys(rows[i]["purchase"] for i in sorted(near, key=lambda i: -t.day[i])))[:3]
        top = ceiling.get(thing)
        out.append([
            thing[0], thing[1].capitalize() if " " not in thing[1] else re.sub(r" (ML|G|MCL|MG)$", lambda z: z.group().lower(), thing[1].capitalize()),
            readable(names[thing]), [round(float(v), 4) for v in entry["quartiles"]], round(float(entry["slope"]), 4),
            [int(round(float(np.exp(entry[side])))) for side in ("low", "high")], int(round(float(np.exp(np.median(t.logq[index]))))),
            entry["buyers"], len(index), str(date.fromordinal(int(t.day[index].max()))),
            [float("%.4g" % top[0]), float("%.4g" % top[1]), top[2]] if top else 0, links,
        ])
    out.sort(key=lambda r: (r[2], r[1]))
    data = {
        "from": str(today - timedelta(YEAR - 1)), "to": str(today), "purchases": sum(r[8] for r in out),
        "buyers": len(set(t.buyer[np.concatenate([e["rows"] for e in found.values()])])),
        "regions": dict(zip("N NE CO SE S".split(), [round(float(s), 4) for s in steps])),
        "fields": ["catmat", "unit", "name", "log quartiles", "slope", "quantities seen", "usual quantity", "buyers", "purchases", "latest", "ceiling", "records"],
        "medicines": out,
    }
    (ROOT / "public" / "medicine-prices.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("],[", "],\n[") + "\n")
    print("%d medicines, %d purchases, %d buyers. Ceiling for %d. Quantity slope %.3f." % (len(out), data["purchases"], data["buyers"], sum(bool(r[10]) for r in out), base))
    print(json.dumps(read_))


if __name__ == "__main__":
    day = date.today()
    download(day)
    publish(day)
