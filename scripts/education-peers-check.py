"""Verify data/education-peers.json against live SICONFI and IBGE APIs.

Uses Python's standard library only (zero third-party packages). Checks:
- Municipal education spending (2019-2025 SICONFI DCA Anexo I-E)
- Municipal enrollments, primary schools, and teachers (IBGE survey 13)
- 2022 census household income per capita (IBGE survey 10105)
- Municipal primary IDEB scores (2017-2025, IBGE survey 40)

Pass an optional directory containing downloaded INEP spreadsheets to also
verify every committed municipal and school-level INEP field (SAEB Math and
Reading, pass rates, INSE 2021 and 2023, ATU 2024, HAD 2021 and 2024, IRD
2021, 2023, and 2024, AFD 2023, and all school rows):
    python3 scripts/education-peers-check.py [INEP_DIR]
"""

import glob
import json
from pathlib import Path
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

DATA_PATH = Path("data/education-peers.json")
HEADERS = {
    "User-Agent": "taxdaq-education-peers-check",
    "Accept": "application/json",
}

IDS_AI = [77941, 77945, 77949, 77953, 77957]
IDS_AF = [77961, 77965, 77969, 77973]
IDS_INF = [77883, 5904]
IDS_EM = [77977, 77981, 77985, 77989, 77993]

NS_MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
CELL_COL_RE = re.compile(r"^([A-Z]+)")


def fetch_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def col_to_idx(col_letters: str) -> int:
    idx = 0
    for ch in col_letters:
        idx = idx * 26 + (ord(ch) - ord("A") + 1)
    return idx - 1


def fnum(value):
    if value is None:
        return None
    text = str(value).strip()
    if not text or text in ("-", "--", "ND", "..."):
        return None
    try:
        return float(text)
    except ValueError:
        return None


def iter_xlsx_rows(path: Path, sheet_index: int = 1):
    """Stream rows from an .xlsx worksheet using stdlib zipfile and ElementTree."""
    with zipfile.ZipFile(path) as zf:
        shared_strings = []
        if "xl/sharedStrings.xml" in zf.namelist():
            with zf.open("xl/sharedStrings.xml") as ss_file:
                for _, elem in ET.iterparse(ss_file, events=("end",)):
                    if elem.tag == f"{NS_MAIN}si":
                        text = "".join(
                            t.text or "" for t in elem.iter(f"{NS_MAIN}t")
                        )
                        shared_strings.append(text)
                        elem.clear()

        sheet_name = f"xl/worksheets/sheet{sheet_index}.xml"
        with zf.open(sheet_name) as sf:
            for _, elem in ET.iterparse(sf, events=("end",)):
                if elem.tag == f"{NS_MAIN}row":
                    row_map = {}
                    max_idx = -1
                    for cell in elem:
                        if cell.tag != f"{NS_MAIN}c":
                            continue
                        ref = cell.attrib.get("r", "")
                        m = CELL_COL_RE.match(ref)
                        c_idx = col_to_idx(m.group(1)) if m else max_idx + 1
                        if c_idx > max_idx:
                            max_idx = c_idx
                        ctype = cell.attrib.get("t")
                        val = None
                        if ctype == "s":
                            v_el = cell.find(f"{NS_MAIN}v")
                            if v_el is not None and v_el.text is not None:
                                val = shared_strings[int(v_el.text)]
                        elif ctype == "inlineStr":
                            val = "".join(
                                t.text or "" for t in cell.iter(f"{NS_MAIN}t")
                            )
                        else:
                            v_el = cell.find(f"{NS_MAIN}v")
                            if v_el is not None and v_el.text is not None:
                                val = v_el.text
                        row_map[c_idx] = val
                    if max_idx >= 0:
                        yield [row_map.get(i) for i in range(max_idx + 1)]
                    elem.clear()


def cell(row: list, idx: int):
    return row[idx] if 0 <= idx < len(row) else None


def check_num(errors: list[str], label: str, got, expected, tol: float):
    if expected is None:
        if got is not None:
            errors.append(f"{label}: got {got!r}, expected None")
        return
    if got is None or abs(float(got) - float(expected)) > tol:
        errors.append(f"{label}: got {got!r}, expected {expected!r}")


def check_live_apis(record: dict) -> list[str]:
    errors = []
    cities = record["cities"]
    loc6_map = {c["ibge_id"][:6]: code for code, c in cities.items()}
    loc6_str = "|".join(loc6_map.keys())

    # 1. Household income per capita from the 2022 census (IBGE survey 10105, indicator 293433)
    inc = fetch_json(
        f"https://servicodados.ibge.gov.br/api/v1/pesquisas/10105/indicadores/293433/resultados/{loc6_str}"
    )
    for row in inc[0]["res"]:
        code = loc6_map[row["localidade"]]
        check_num(
            errors,
            f"{code} household_income_2022",
            fnum(row["res"]["2022"]),
            cities[code]["household_income_per_capita_2022_brl"],
            0.01,
        )
    print("OK 2022 census household income per capita (IBGE survey 10105)")

    # 2. Municipal primary IDEB scores across 2017-2025 (IBGE survey 40)
    ideb = fetch_json(
        f"https://servicodados.ibge.gov.br/api/v1/pesquisas/40/indicadores/78188/resultados/{loc6_str}"
    )
    for row in ideb[0]["res"]:
        code = loc6_map[row["localidade"]]
        for yr, exam in cities[code]["exams_primary_early"].items():
            check_num(errors, f"{code} IDEB {yr}", fnum(row["res"][yr]), exam["ideb"], 0.01)
    print("OK municipal primary IDEB 2017-2025 (IBGE survey 40)")

    # 3. Municipal enrollments, primary schools, and teachers from the school census (IBGE survey 13)
    all_ids = "|".join(str(i) for i in IDS_AI + IDS_AF + IDS_INF + IDS_EM + [78053, 77997])
    censo = fetch_json(
        f"https://servicodados.ibge.gov.br/api/v1/pesquisas/13/indicadores/{all_ids}/resultados/{loc6_str}"
    )
    by_ind = {d["id"]: {r["localidade"]: r["res"] for r in d["res"]} for d in censo}

    def v13(ind: int, c6: str, yr: str) -> int:
        val = by_ind.get(ind, {}).get(c6, {}).get(yr, "-")
        return int(val) if val not in ("-", None, "", "...") else 0

    for c6, code in loc6_map.items():
        for yr, ann in cities[code]["annual"].items():
            checks = [
                ("enrollments_primary_early", sum(v13(i, c6, yr) for i in IDS_AI)),
                ("enrollments_primary_late", sum(v13(i, c6, yr) for i in IDS_AF)),
                ("enrollments_early_childhood", sum(v13(i, c6, yr) for i in IDS_INF)),
                ("enrollments_high_school", sum(v13(i, c6, yr) for i in IDS_EM)),
                ("primary_early_schools", v13(78053, c6, yr)),
                ("primary_early_teachers", v13(77997, c6, yr)),
            ]
            for field, got in checks:
                if got != ann[field]:
                    errors.append(f"{code} {yr} {field}: got {got}, expected {ann[field]}")
    print("OK school census enrollments, schools, and teachers 2019-2025 (IBGE survey 13)")

    # 4. Municipal education spending from National Treasury accounts (SICONFI DCA Anexo I-E)
    for code, city in cities.items():
        for yr, ann in city["annual"].items():
            url = (
                f"https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca"
                f"?an_exercicio={yr}&id_ente={city['ibge_id']}&no_anexo=DCA-Anexo%20I-E"
            )
            d = fetch_json(url)
            got_map = {}
            for item in d.get("items", []):
                if item.get("coluna") == "Despesas Liquidadas":
                    acct = str(item.get("conta", ""))
                    for pref, key in [
                        ("12 -", "total_education_brl"),
                        ("12.361", "primary_12361_brl"),
                        ("12.365", "early_childhood_12365_brl"),
                        ("12.366", "eja_12366_brl"),
                        ("12.367", "special_ed_12367_brl"),
                        ("12.364", "higher_ed_12364_brl"),
                    ]:
                        if acct.startswith(pref):
                            got_map[key] = round(float(item["valor"]), 2)
            for key in [
                "total_education_brl",
                "primary_12361_brl",
                "early_childhood_12365_brl",
                "eja_12366_brl",
                "special_ed_12367_brl",
                "higher_ed_12364_brl",
            ]:
                check_num(errors, f"{code} {yr} SICONFI {key}", got_map.get(key, 0.0), ann[key], 0.01)
        print(f"OK National Treasury spending 2019-2025 for {code}")

    return errors


def find_single_xlsx(inep_dir: Path, pattern: str, errors: list[str], label: str):
    matches = sorted(glob.glob(str(inep_dir / pattern), recursive=True))
    if not matches:
        errors.append(f"Missing expected INEP file for {label}: {pattern}")
        return None
    return Path(matches[0])


def check_inep_dir(record: dict, inep_dir: Path) -> list[str]:
    errors = []
    cities = record["cities"]
    code_by_ibge = {int(c["ibge_id"]): code for code, c in cities.items()}
    school_map = {s["id"]: s for s in record["schools"]}

    # 1. Municipal INSE 2021 and 2023
    for yr, fname in [("2021", "INSE_2021_municipios.xlsx"), ("2023", "INSE_2023_municipios.xlsx")]:
        p = find_single_xlsx(inep_dir, fname, errors, f"municipal INSE {yr}")
        if not p:
            continue
        hdr = None
        seen = 0
        for r in iter_xlsx_rows(p):
            if hdr is None:
                if any("CO_MUNICIPIO" in str(c) for c in r if c):
                    hdr = [str(c) for c in r]
                continue
            mun = fnum(cell(r, hdr.index("CO_MUNICIPIO")))
            if mun is None or int(mun) not in code_by_ibge:
                continue
            rede = fnum(cell(r, hdr.index("TP_TIPO_REDE")))
            loc = fnum(cell(r, hdr.index("TP_LOCALIZACAO")))
            if rede == 3 and loc == 0:
                code = code_by_ibge[int(mun)]
                exp = cities[code]["municipal_inse"][yr]
                check_num(errors, f"{code} INSE {yr} students", fnum(cell(r, hdr.index("QTD_ALUNOS_INSE"))), exp["tested_students"], 0.1)
                got_mean = fnum(cell(r, hdr.index("MEDIA_INSE")))
                check_num(errors, f"{code} INSE {yr} mean", round(got_mean, 2) if got_mean is not None else None, exp["mean_inse"], 1e-4)
                seen += 1
        if seen != len(cities):
            errors.append(f"Municipal INSE {yr}: verified {seen}/{len(cities)} cities")
        print(f"OK municipal INSE {yr}")

    # 2. Municipal IDEB, Math, Reading, and pass rates (2017-2025)
    p_mun_ideb = find_single_xlsx(
        inep_dir, "divulgacao_anos_iniciais_municipios_2025/*.xlsx", errors, "municipal IDEB 2025"
    )
    if p_mun_ideb:
        hdr = None
        seen = 0
        for r in iter_xlsx_rows(p_mun_ideb):
            if hdr is None:
                if any("CO_MUNICIPIO" in str(c) for c in r if c):
                    hdr = [str(c) for c in r]
                continue
            mun = fnum(cell(r, hdr.index("CO_MUNICIPIO")))
            if mun is None or int(mun) not in code_by_ibge:
                continue
            if str(cell(r, hdr.index("REDE")) or "").strip().lower() != "municipal":
                continue
            code = code_by_ibge[int(mun)]
            for yr, exam in cities[code]["exams_primary_early"].items():
                check_num(errors, f"{code} {yr} ideb", fnum(cell(r, hdr.index(f"VL_OBSERVADO_{yr}"))), exam["ideb"], 0.01)
                check_num(errors, f"{code} {yr} math", fnum(cell(r, hdr.index(f"VL_NOTA_MATEMATICA_{yr}"))), exam["math_saeb"], 0.01)
                check_num(errors, f"{code} {yr} reading", fnum(cell(r, hdr.index(f"VL_NOTA_PORTUGUES_{yr}"))), exam["reading_saeb"], 0.01)
                check_num(errors, f"{code} {yr} pass_rate", fnum(cell(r, hdr.index(f"VL_INDICADOR_REND_{yr}"))), exam["pass_rate"], 1e-5)
            seen += 1
        if seen != len(cities):
            errors.append(f"Municipal IDEB 2025: verified {seen}/{len(cities)} cities")
        print("OK municipal IDEB, Math, Reading, and pass rates (2017-2025)")

    # 3. Municipal educational indicators (ATU, HAD, IRD, AFD)
    ind_specs = [
        ("ATU 2024", "ATU_2024_MUNICIPIOS/*.xlsx", lambda c: c["school_context"]["class_size_atu_2024"], {
            "early_childhood_total": "ED_INF_CAT_0", "preschool": "PRE_CAT_0", "primary_early": "FUN_AI_CAT_0"
        }),
        ("HAD 2021", "HAD_2021_MUNICIPIOS/*.xlsx", lambda c: c["school_context"]["daily_hours_had"]["2021"], {
            "early_childhood_total": "ED_INF_CAT_0", "preschool": "PRE_CAT_0", "primary_early": "FUN_AI_CAT_0"
        }),
        ("HAD 2024", "HAD_2024_MUNICIPIOS/*.xlsx", lambda c: c["school_context"]["daily_hours_had"]["2024"], {
            "early_childhood_total": "ED_INF_CAT_0", "preschool": "PRE_CAT_0", "primary_early": "FUN_AI_CAT_0"
        }),
        ("IRD 2021", "IRD_2021_MUNICIPIOS/*.xlsx", lambda c: c["school_context"]["teacher_stability_ird_pct"]["2021"], {
            "low_pct": "EDU_BAS_CAT_1", "med_low_pct": "EDU_BAS_CAT_2", "med_high_pct": "EDU_BAS_CAT_3", "high_pct": "EDU_BAS_CAT_4"
        }),
        ("IRD 2023", "IRD_2023_MUNICIPIOS/*.xlsx", lambda c: c["school_context"]["teacher_stability_ird_pct"]["2023"], {
            "low_pct": "EDU_BAS_CAT_1", "med_low_pct": "EDU_BAS_CAT_2", "med_high_pct": "EDU_BAS_CAT_3", "high_pct": "EDU_BAS_CAT_4"
        }),
        ("IRD 2024", "IRD_2024_MUNICIPIOS/*.xlsx", lambda c: c["school_context"]["teacher_stability_ird_pct"]["2024"], {
            "low_pct": "EDU_BAS_CAT_1", "med_low_pct": "EDU_BAS_CAT_2", "med_high_pct": "EDU_BAS_CAT_3", "high_pct": "EDU_BAS_CAT_4"
        }),
        ("AFD 2023", "AFD_2023_MUNICIPIOS/*.xlsx", lambda c: c["school_context"]["teacher_degree_fit_afd_2023"], {
            "primary_early_group1_pct": "FUN_AI_CAT_1"
        }),
    ]
    for label, pattern, getter, col_map in ind_specs:
        p = find_single_xlsx(inep_dir, pattern, errors, label)
        if not p:
            continue
        hdr = None
        seen = 0
        for r in iter_xlsx_rows(p):
            if hdr is None:
                if any("CO_MUNICIPIO" in str(c) for c in r if c):
                    hdr = [str(c) for c in r]
                continue
            mun = fnum(cell(r, hdr.index("CO_MUNICIPIO")))
            if mun is None or int(mun) not in code_by_ibge:
                continue
            if str(cell(r, hdr.index("NO_CATEGORIA")) or "").strip() != "Total" or str(cell(r, hdr.index("NO_DEPENDENCIA")) or "").strip() != "Municipal":
                continue
            code = code_by_ibge[int(mun)]
            exp = getter(cities[code])
            for key, col in col_map.items():
                check_num(errors, f"{code} {label} {key}", fnum(cell(r, hdr.index(col))), exp[key], 0.01)
            seen += 1
        if seen != len(cities):
            errors.append(f"{label}: verified {seen}/{len(cities)} cities")
        print(f"OK municipal {label}")

    # 4. School-level INSE 2023
    p_inse_esc = find_single_xlsx(inep_dir, "INSE_2023_escolas.xlsx", errors, "school INSE 2023")
    if p_inse_esc:
        hdr = None
        matched = 0
        for r in iter_xlsx_rows(p_inse_esc):
            if hdr is None:
                if any("ID_ESCOLA" in str(c) for c in r if c):
                    hdr = [str(c) for c in r]
                continue
            sid = fnum(cell(r, hdr.index("ID_ESCOLA")))
            if sid is None or int(sid) not in school_map:
                continue
            s = school_map[int(sid)]
            check_num(errors, f"School {int(sid)} respondents", fnum(cell(r, hdr.index("QTD_ALUNOS_INSE"))), s["inse_respondents_2023"], 0.1)
            check_num(errors, f"School {int(sid)} INSE", fnum(cell(r, hdr.index("MEDIA_INSE"))), s["inse_2023"], 1e-4)
            matched += 1
        if matched != len(school_map):
            errors.append(f"School INSE 2023: verified {matched}/{len(school_map)} schools")
        print(f"OK school INSE 2023 ({matched} schools)")

    # 5. School-level IDEB, Math, Reading, pass rates, and names (2019-2025)
    p_ideb_esc = find_single_xlsx(
        inep_dir, "divulgacao_anos_iniciais_escolas_2025/*.xlsx", errors, "school IDEB 2025"
    )
    if p_ideb_esc:
        hdr = None
        matched = 0
        for r in iter_xlsx_rows(p_ideb_esc):
            if hdr is None:
                if any("ID_ESCOLA" in str(c) for c in r if c):
                    hdr = [str(c) for c in r]
                continue
            sid = fnum(cell(r, hdr.index("ID_ESCOLA")))
            if sid is None or int(sid) not in school_map:
                continue
            s = school_map[int(sid)]
            if str(cell(r, hdr.index("NO_ESCOLA")) or "").strip() != s["name"]:
                errors.append(f"School {int(sid)} name mismatch")
            for col, key, tol in [
                ("VL_OBSERVADO_2019", "ideb_2019", 0.01),
                ("VL_OBSERVADO_2021", "ideb_2021", 0.01),
                ("VL_OBSERVADO_2023", "ideb_2023", 0.01),
                ("VL_OBSERVADO_2025", "ideb_2025", 0.01),
                ("VL_NOTA_MATEMATICA_2023", "math_2023", 0.01),
                ("VL_NOTA_PORTUGUES_2023", "reading_2023", 0.01),
                ("VL_INDICADOR_REND_2023", "pass_rate_2023", 1e-5),
                ("VL_NOTA_MATEMATICA_2025", "math_2025", 0.01),
                ("VL_NOTA_PORTUGUES_2025", "reading_2025", 0.01),
                ("VL_INDICADOR_REND_2025", "pass_rate_2025", 1e-5),
            ]:
                check_num(errors, f"School {int(sid)} {key}", fnum(cell(r, hdr.index(col))), s[key], tol)
            matched += 1
        if matched != len(school_map):
            errors.append(f"School IDEB 2025: verified {matched}/{len(school_map)} schools")
        print(f"OK school IDEB, Math, Reading, pass rates, and names ({matched} schools)")

    # 6. School-level IRD 2024 and HAD 2024
    p_ird_esc = find_single_xlsx(inep_dir, "IRD_2024_ESCOLAS/*.xlsx", errors, "school IRD 2024")
    if p_ird_esc:
        hdr = None
        seen_ids = set()
        for r in iter_xlsx_rows(p_ird_esc):
            if hdr is None:
                if any("CO_ENTIDADE" in str(c) for c in r if c):
                    hdr = [str(c) for c in r]
                continue
            sid = fnum(cell(r, hdr.index("CO_ENTIDADE")))
            if sid is None or int(sid) not in school_map:
                continue
            s = school_map[int(sid)]
            check_num(errors, f"School {int(sid)} ird_2024", fnum(cell(r, hdr.index("EDU_BAS_CAT_0"))), s["ird_2024"], 0.01)
            seen_ids.add(int(sid))
        for sid, s in school_map.items():
            if sid not in seen_ids and s["ird_2024"] is not None:
                errors.append(f"School {sid} ird_2024 expected {s['ird_2024']} but missing in workbook")
        print(f"OK school IRD 2024 ({len(seen_ids)} reported schools)")

    p_had_esc = find_single_xlsx(inep_dir, "HAD_2024_ESCOLAS/*.xlsx", errors, "school HAD 2024")
    if p_had_esc:
        hdr = None
        seen_ids = set()
        for r in iter_xlsx_rows(p_had_esc):
            if hdr is None:
                if any("CO_ENTIDADE" in str(c) for c in r if c):
                    hdr = [str(c) for c in r]
                continue
            sid = fnum(cell(r, hdr.index("CO_ENTIDADE")))
            if sid is None or int(sid) not in school_map:
                continue
            s = school_map[int(sid)]
            check_num(errors, f"School {int(sid)} had_primary_2024", fnum(cell(r, hdr.index("FUN_AI_CAT_0"))), s["had_primary_2024"], 0.01)
            seen_ids.add(int(sid))
        if len(seen_ids) != len(school_map):
            errors.append(f"School HAD 2024: verified {len(seen_ids)}/{len(school_map)} schools")
        print(f"OK school HAD 2024 ({len(seen_ids)} schools)")

    return errors


def main() -> int:
    record = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    errors = check_live_apis(record)
    if len(sys.argv) > 1:
        errors.extend(check_inep_dir(record, Path(sys.argv[1])))

    if errors:
        print("\nFAILURES:", file=sys.stderr)
        for err in errors:
            print(" -", err, file=sys.stderr)
        return 1

    print("\nAll checked education peer records match official sources.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
