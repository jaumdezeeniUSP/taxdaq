"""Rebuild data/leniency.json from the official panel of leniency agreements.

Brazil's Comptroller General (CGU) and Attorney General (AGU) publish every
leniency agreement they signed, the amount agreed and each payment, in a
public panel. This reads the two tables behind the panel, checks them against
the panel's own totals and against the list on the CGU site, and writes the
file. It stops with an error when a check fails.

Pass a directory to also keep the raw responses there.
"""

from collections import Counter
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
from html import unescape
import io
import json
from pathlib import Path
import re
import sys
import urllib.request
import zipfile

PANEL = "https://app.powerbi.com/view?r=eyJrIjoiZTU2MWI0MjYtY2EzOS00NzYyLTg3MWQtYWE3MmFiMmY0ODM4IiwidCI6IjY2NzhkOWZlLTA5MjEtNDE3ZC04NDExLTVmMWMxOGRlZmJiYiJ9"
KEY = "e561b426-ca39-4762-871d-aa72ab2f4838"
LIST = "https://www.gov.br/cgu/pt-br/assuntos/integridade-privada/acordo-leniencia/acordos-celebrados"
OPEN = "https://portaldatransparencia.gov.br/download-de-dados/acordos-leniencia"
AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
AGREEMENTS = "Acordos Firmados"
PAYMENTS = "Valores por data pagamento"
# Where the panel says the money went. Every recipient not listed here is a
# public body or fund that the panel names as receiving its own money back.
KINDS = {
    "União multas": "penalty",
    "Conta Judicial": "court_account",
    "Ajuste Contábil (Atualização Monetária)": "adjustment",
}
STATUS = {"Quitado": "settled", "Em Andamento": "in_progress", None: None}
# The same matter already recorded by hand in data/cases.json.
CASES = {"82": "BR-PETROBRAS-FREEPOINT"}
# A one-owner firm that carries the name of a person. The source prints it. We
# keep the amounts and leave out the name, the tax number and the link.
WITHHELD = {"69"}

keep = Path(sys.argv[1]) if len(sys.argv) > 1 else None
fetched = {}


def get(url, name, body=None, headers={}):
    request = urllib.request.Request(url, data=body, headers={"User-Agent": AGENT, **headers})
    raw = urllib.request.urlopen(request, timeout=120).read()
    fetched[name] = {"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
    if keep:
        keep.mkdir(parents=True, exist_ok=True)
        (keep / name).write_bytes(raw)
    return raw


def cents(value):
    """A number from the panel, as whole cents. Long values come as text."""
    return int((Decimal(str(value)) * 100).to_integral_value())


def day(milliseconds):
    return datetime.fromtimestamp(milliseconds / 1000, timezone.utc).date().isoformat()


def brazilian(text):
    return cents(text.replace(".", "").replace(",", "."))


def column(name):
    return {"Column": {"Expression": {"SourceRef": {"Source": "t"}}, "Property": name}}


def panel(api, model, table, columns, sums=()):
    """Rows of one table behind the panel. Sums and counts are the panel's own."""
    select = [dict(column(name), Name=name) for name in columns]
    for name, function, label in sums:
        select.append({"Aggregation": {"Expression": column(name), "Function": function}, "Name": label})
    command = {
        "Query": {"Version": 2, "From": [{"Name": "t", "Entity": table, "Type": 0}], "Select": select},
        "Binding": {
            "Primary": {"Groupings": [{"Projections": list(range(len(select)))}]},
            "DataReduction": {"DataVolume": 6, "Primary": {"Window": {"Count": 30000}}},
            "Version": 1,
        },
    }
    body = {
        "version": "1.0.0",
        "queries": [{"Query": {"Commands": [{"SemanticQueryDataShapeCommand": command}]}}],
        "cancelQueries": [],
        "modelId": model,
    }
    raw = get(
        api + "public/reports/querydata?synchronous=true",
        f"panel-{table.split()[0].lower()}-{len(select)}.json",
        json.dumps(body).encode(),
        {"X-PowerBI-ResourceKey": KEY, "Content-Type": "application/json"},
    )
    data = json.loads(raw)["results"][0]["result"]["data"]
    names = [item["Name"] for item in data["descriptor"]["Select"]]
    result = data["dsr"]["DS"][0]
    if result.get("IC") is False or result.get("RT"):
        sys.exit(f"{table}: the panel cut the answer short")
    rows, schema, last = [], None, None
    for item in result["PH"][0]["DM0"]:
        schema = item.get("S", schema)
        values = iter(item.get("C", []))
        row = []
        for index, field in enumerate(schema):
            if item.get("R", 0) >> index & 1:  # same as the row above
                value = last[index]
            elif item.get("Ø", 0) >> index & 1:  # empty
                value = None
            else:
                value = next(values)
                if "DN" in field and isinstance(value, int):
                    value = result["ValueDicts"][field["DN"]][value]
            row.append(value)
        last = row
        rows.append(dict(zip(names, row)))
    return rows


def plain(text):
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", text))).strip()


failed = []


def check(name, good, detail=""):
    print(f"{'ok  ' if good else 'FAIL'} {name}{': ' + detail if detail else ''}")
    if not good:
        failed.append(name)


def money(value):
    return f"R$ {value / 100:,.2f}"


view = get(PANEL, "panel-view.html").decode("utf-8")
api = re.search(r"resolvedClusterUri = '([^']+)'", view).group(1).replace("-redirect.", "-api.")
models = json.loads(
    get(
        f"{api}public/reports/{KEY}/modelsAndExploration?preferReadOnlySession=true",
        "panel-model.json",
        headers={"X-PowerBI-ResourceKey": KEY},
    )
)
model = models["models"][0]
refreshed = model["LastRefreshTime"][:10]

signed = panel(
    api,
    model["id"],
    AGREEMENTS,
    [
        "Caso",
        "Nome da empresa",
        "CNPJ",
        "Data de Celebração do Acordo",
        "Data Fim do Acordo",
        "Valor Acordado",
        "Valor Pago",
        "Status Financeiro",
        "Observacao",
        "Link Acordo",
    ],
)
# The panel groups equal rows, so each payment row carries its own count.
paid = panel(
    api,
    model["id"],
    PAYMENTS,
    ["Caso", "Data do Pagamento", "Destinatario", "Valor Pago"],
    [("Valor Pago", 5, "rows")],
)
(own,) = panel(
    api,
    model["id"],
    AGREEMENTS,
    [],
    [("Valor Acordado", 0, "agreed"), ("Valor Pago", 0, "principal"), ("Valor Acordado", 5, "rows")],
)
(own_paid,) = panel(api, model["id"], PAYMENTS, [], [("Valor Pago", 0, "paid"), ("Valor Pago", 5, "rows")])

# A row with a value of zero is a placeholder, not a payment.
blank = [row for row in paid if not row["Valor Pago"]]
check("every row with money has a date and a recipient", all(
    row["Data do Pagamento"] and row["Destinatario"] for row in paid if row["Valor Pago"]
), f"{len(blank)} rows of zero dropped")
payments = {}
doubles = []
for row in paid:
    if not row["Valor Pago"]:
        continue
    entry = {"date": day(row["Data do Pagamento"]), "to": row["Destinatario"], "value": cents(row["Valor Pago"])}
    if row["rows"] > 1:
        doubles.append((row["Caso"], entry["date"], entry["to"], money(entry["value"]), row["rows"]))
    payments.setdefault(row["Caso"], []).extend(dict(entry) for _ in range(row["rows"]))

agreements = []
for row in sorted(signed, key=lambda row: int(row["Caso"])):
    foreign = row["CNPJ"] == "ESTRANGEIRA"
    month, date, year = row["Data Fim do Acordo"].split("/")
    record = {
        "id": f"BR-LENIENCY-{row['Caso']}",
        "number": int(row["Caso"]),
        "company": row["Nome da empresa"],
        "cnpj": None if foreign else row["CNPJ"],
        "signed": day(row["Data de Celebração do Acordo"]),
        "ends": f"{year}-{int(month):02}-{int(date):02}",
        "agreed": cents(row["Valor Acordado"]),
        "principal_paid": cents(row["Valor Pago"] or 0),
        "status": STATUS[row["Status Financeiro"]],
        "note": row["Observacao"],
        "document": row["Link Acordo"],
        "payments": sorted(payments.pop(row["Caso"], []), key=lambda p: (p["date"], p["to"], p["value"])),
    }
    if row["Caso"] in WITHHELD:
        record.update(company=None, cnpj=None, document=None, withheld="The company carries the name of a person.")
    if row["Caso"] in CASES:
        record["case"] = CASES[row["Caso"]]
    agreements.append(record)

every = [payment for record in agreements for payment in record["payments"]]
recipients = {name: KINDS.get(name, "returned") for name in sorted({payment["to"] for payment in every})}
agreed = sum(record["agreed"] for record in agreements)
principal = sum(record["principal_paid"] for record in agreements)

print(f"panel refreshed on {refreshed}: {len(agreements)} agreements, {len(every)} payments")
check("each agreement number appears once", len({record["number"] for record in agreements}) == len(agreements))
check("each company name appears once", len({row["Nome da empresa"] for row in signed}) == len(signed))
check("every payment belongs to a listed agreement", not payments)
check("agreements match the panel's own count", len(agreements) == own["rows"], str(own["rows"]))
check("agreed amounts add up to the panel's own sum", agreed == cents(own["agreed"]), money(agreed))
check(
    "principal paid adds up to the panel's own sum, within one real",
    abs(principal - cents(own["principal"])) < 100,
    money(principal),
)
check("payments match the panel's own count", len(every) + len(blank) == own_paid["rows"], str(own_paid["rows"]))
check(
    "payments add up to the panel's own sum",
    sum(p["value"] for p in every) == cents(own_paid["paid"]),
    money(cents(own_paid["paid"])),
)
check("no payment is dated after the refresh", all(payment["date"] <= refreshed for payment in every))
check("no amount is missing or negative", all(
    record["agreed"] > 0 and record["principal_paid"] >= 0 and all(p["value"] > 0 for p in record["payments"])
    for record in agreements
))
for double in doubles:
    print("     identical rows kept as the panel has them:", *double)
early = [(r["id"], p["date"]) for r in agreements for p in r["payments"] if p["date"] < r["signed"]]
if early:
    print(f"     {len(early)} payments are dated before the agreement was signed:", early)

# The list on the CGU site: one row per agreement and a printed total.
page = get(LIST, "cgu-list.html").decode("utf-8")
table = [
    [plain(cell) for cell in re.findall(r"(?s)<t[dh][^>]*>(.*?)</t[dh]>", row)]
    for row in re.findall(r"(?s)<tr.*?</tr>", page)
]
listed = [brazilian(row[2]) for row in table if re.fullmatch(r"\d{4}", row[0])]
printed = brazilian(next(row[2] for row in table if row[1] == "TOTAL").replace("R$", "").strip())
check("the CGU list has as many agreements as the panel", len(listed) == len(agreements), str(len(listed)))
check("the total printed on the CGU list equals the panel's sum", printed == agreed, money(printed))
ours = Counter(record["agreed"] for record in agreements)
theirs = Counter(listed)
check(
    "at most one listed amount differs from the panel",
    sum((theirs - ours).values()) <= 1,
    f"list only {[money(v) for v in theirs - ours]}, panel only {[money(v) for v in ours - theirs]}",
)
print(f"     rows of the CGU list add up to {money(sum(listed))}, printed total {money(printed)}")

# The open data file of the Portal da Transparência, for comparison only.
index = get(OPEN, "open-data-index.html").decode("utf-8")
stamp = "".join(re.findall(r'"ano" : "(\d+)", "mes" : "(\d+)", "dia" : "(\d+)"', index)[-1])
archive = zipfile.ZipFile(io.BytesIO(get(f"{OPEN}/{stamp}", f"open-data-{stamp}.zip")))
text = archive.read(next(name for name in archive.namelist() if "Acordos" in name)).decode("latin-1")
lines = [line.split('";"') for line in text.splitlines()[1:]]
totals = {}
for line in lines:
    found = re.search(r"valor total de R\$\s*([\d.]+,\d\d)", line[9])
    totals.setdefault(line[0].strip('"'), set()).update([brazilian(found.group(1))] if found else [])
print(
    f"     open data file of {stamp}: {len(lines)} rows, {len(totals)} agreement IDs,"
    f" {sum(bool(v) for v in totals.values())} with a total in reais in the text,"
    f" {sum(bool(v & set(ours)) for v in totals.values())} equal to a panel amount to the cent"
)

if failed:
    sys.exit(f"{len(failed)} checks failed, file not written")

canonical = json.dumps([signed, paid], ensure_ascii=False, sort_keys=True).encode("utf-8")
data = {
    "about": "Leniency agreements signed by Brazil's Comptroller General (CGU) and Attorney General (AGU), with the amount agreed and every payment, as the State publishes them. Built by scripts/leniency.py..",
    "checked": datetime.now(timezone.utc).date().isoformat(),
    "refreshed": refreshed,
    "currency": "BRL",
    "unit": "Brazilian reais, two decimal places. Agreed amounts and principal paid are in the prices of the signing date. Payments are the cash paid on their date.",
    "kinds": {
        "returned": "Paid to a public body or fund that the panel names as the recipient.",
        "penalty": "Fine paid to the federal Treasury. It is not money coming back.",
        "court_account": "Deposited in a court account. The panel does not say who received it.",
        "adjustment": "Accounting entry for inflation. Not a payment.",
    },
    "sources": {
        "panel": {
            "publisher": "Controladoria-Geral da União",
            "title": "Painel Acordos de Leniência",
            "url": PANEL,
            "tables": [AGREEMENTS, PAYMENTS],
            "rows_sha256": hashlib.sha256(canonical).hexdigest(),
        },
        "list": {
            "publisher": "Controladoria-Geral da União",
            "title": "Acordos celebrados",
            "url": LIST,
            "printed_total": printed / 100,
            **fetched["cgu-list.html"],
        },
        "open_data": {
            "publisher": "Portal da Transparência, Controladoria-Geral da União",
            "title": f"Acordos de leniência, daily file {stamp}",
            "url": f"{OPEN}/{stamp}",
            **fetched[f"open-data-{stamp}.zip"],
        },
    },
    "recipients": recipients,
    "agreements": agreements,
}
for record in agreements:
    for name in ("agreed", "principal_paid"):
        record[name] /= 100
    for payment in record["payments"]:
        payment["value"] /= 100

# One line per payment keeps the file short enough to read.
out = json.dumps(data, ensure_ascii=False, indent=1)
out = re.sub(
    r'\{\s+"date": ("[^"]+"),\s+"to": ("[^"]+"),\s+"value": ([\d.e+]+)\s+\}',
    r'{ "date": \1, "to": \2, "value": \3 }',
    out,
)
Path("data/leniency.json").write_text(out + "\n", encoding="utf-8", newline="\n")
print(f"wrote data/leniency.json, {len(out) + 1} characters")
