"""Verify every tender and excluded record in data/procurement-prices.json against live PNCP.

Fetches each tender header, item, and award result from pncp.gov.br and checks
that publication timestamps, bid open/close dates, modality, lot scope,
quantities, unit estimates, winning unit prices, totals, supplier CNPJs and
names, SRP flags, active result status, quotes, and excluded records match the
committed ledger.
"""

import http.client
import json
from pathlib import Path
import sys
import time
import urllib.error
import urllib.request

DATA_PATH = Path("data/procurement-prices.json")
HEADERS = {
    "User-Agent": "taxdaq-procurement-prices-check",
    "Accept": "application/json",
}
RETRYABLE_HTTP_CODES = {429, 500, 502, 503, 504}
BENEFIT_TO_LOT_SCOPE = {
    "Não se aplica": "open",
    "Participação exclusiva para ME/EPP": "me_epp_exclusive",
    "Cota reservada para ME/EPP": "me_epp_reserved",
}


def fetch_json(url: str, allow_empty: bool = False, attempts: int = 4):
    req = urllib.request.Request(url, headers=HEADERS)
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                body = resp.read().decode("utf-8").strip()
                if not body and allow_empty:
                    return []
                return json.loads(body)
        except urllib.error.HTTPError as exc:
            if exc.code not in RETRYABLE_HTTP_CODES or attempt == attempts:
                raise
            time.sleep(1.5 * attempt)
        except (
            urllib.error.URLError,
            http.client.HTTPException,
            TimeoutError,
            ConnectionError,
        ):
            if attempt == attempts:
                raise
            time.sleep(1.5 * attempt)


def norm(text: str) -> str:
    return " ".join((text or "").split()).lower()


def main() -> int:
    record = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    errors = []

    for t in record["tenders"]:
        base = (
            f"https://pncp.gov.br/api/pncp/v1/orgaos/{t['city_cnpj']}"
            f"/compras/{t['year']}/{t['seq']}"
        )
        consulta = (
            f"https://pncp.gov.br/api/consulta/v1/orgaos/{t['city_cnpj']}"
            f"/compras/{t['year']}/{t['seq']}"
        )
        hdr = fetch_json(consulta)
        item = fetch_json(f"{base}/itens/{t['item_number']}")
        results = fetch_json(
            f"{base}/itens/{t['item_number']}/resultados", allow_empty=True
        )
        if len(results) != 1:
            errors.append(
                f"{t['id']}: expected 1 live PNCP result, got {len(results)}"
            )
            continue
        res = results[0]
        if res.get("dataCancelamento") is not None:
            errors.append(
                f"{t['id']}: live result is canceled ({res.get('dataCancelamento')!r})"
            )

        mapped_scope = BENEFIT_TO_LOT_SCOPE.get(item.get("tipoBeneficioNome"))
        checks = [
            ("modality", hdr.get("modalidadeNome"), t["modality"]),
            ("lot_scope", mapped_scope, t["lot_scope"]),
            ("published_at", hdr.get("dataPublicacaoPncp"), t["published_at"]),
            ("bid_open_at", hdr.get("dataAberturaProposta"), t["bid_open_at"]),
            (
                "bid_close_at",
                hdr.get("dataEncerramentoProposta"),
                t["bid_close_at"],
            ),
            ("pncp_srp_flag", bool(hdr.get("srp")), t["pncp_srp_flag"]),
            ("result_date", res.get("dataResultado"), t["result_date"]),
            (
                "result_published_at",
                res.get("dataInclusao"),
                t["result_published_at"],
            ),
            (
                "result_updated_at",
                res.get("dataAtualizacao"),
                t["result_updated_at"],
            ),
            ("supplier_cnpj", res.get("niFornecedor"), t["supplier_cnpj"]),
            (
                "supplier_name",
                res.get("nomeRazaoSocialFornecedor"),
                t["supplier_name"],
            ),
        ]
        for field, got, expected in checks:
            if got != expected:
                errors.append(f"{t['id']} {field}: got {got!r}, expected {expected!r}")

        num_checks = [
            ("quantity", res.get("quantidadeHomologada"), t["quantity"], 1e-6),
            (
                "estimated_unit_brl",
                item.get("valorUnitarioEstimado"),
                t["estimated_unit_brl"],
                1e-4,
            ),
            (
                "winning_unit_brl",
                res.get("valorUnitarioHomologado"),
                t["winning_unit_brl"],
                1e-4,
            ),
            (
                "ceiling_total_brl",
                res.get("valorTotalHomologado"),
                t["ceiling_total_brl"],
                0.01,
            ),
        ]
        for field, got, expected, tol in num_checks:
            if got is None or abs(float(got) - float(expected)) > tol:
                errors.append(f"{t['id']} {field}: got {got!r}, expected {expected!r}")

        if norm(t["object_quote"]) not in norm(hdr.get("objetoCompra", "")):
            errors.append(
                f"{t['id']} object_quote not found in {hdr.get('objetoCompra')!r}"
            )
        if norm(t["item_quote"]) not in norm(item.get("descricao", "")):
            errors.append(
                f"{t['id']} item_quote not found in {item.get('descricao')!r}"
            )
        print(
            f"OK {t['id']}: pub={t['published_at'][:10]} "
            f"res_pub={t['result_published_at'][:10]} "
            f"unit=R${t['winning_unit_brl']:.4f} qty={t['quantity']:,}"
        )

    for ex in record.get("excluded", []):
        base = (
            f"https://pncp.gov.br/api/pncp/v1/orgaos/{ex['city_cnpj']}"
            f"/compras/{ex['year']}/{ex['seq']}"
        )
        consulta = (
            f"https://pncp.gov.br/api/consulta/v1/orgaos/{ex['city_cnpj']}"
            f"/compras/{ex['year']}/{ex['seq']}"
        )
        hdr = fetch_json(consulta)
        item = fetch_json(f"{base}/itens/{ex['item_number']}")
        results = fetch_json(
            f"{base}/itens/{ex['item_number']}/resultados", allow_empty=True
        )
        if len(results) != ex["expected_results"]:
            errors.append(
                f"EXCLUDED {ex['id']} results: got {len(results)}, "
                f"expected {ex['expected_results']}"
            )
        if "process_quote" in ex and norm(ex["process_quote"]) not in norm(
            hdr.get("processo", "")
        ):
            errors.append(
                f"EXCLUDED {ex['id']} process_quote not found in {hdr.get('processo')!r}"
            )
        if "object_quote" in ex and norm(ex["object_quote"]) not in norm(
            hdr.get("objetoCompra", "")
        ):
            errors.append(
                f"EXCLUDED {ex['id']} object_quote not found in {hdr.get('objetoCompra')!r}"
            )
        if "quantity" in ex:
            got_qty = (
                results[0].get("quantidadeHomologada")
                if results
                else item.get("quantidade")
            )
            if got_qty is None or abs(float(got_qty) - float(ex["quantity"])) > 1e-6:
                errors.append(
                    f"EXCLUDED {ex['id']} quantity: got {got_qty!r}, expected {ex['quantity']!r}"
                )
        if "estimated_unit_brl" in ex:
            got_est = item.get("valorUnitarioEstimado")
            if (
                got_est is None
                or abs(float(got_est) - float(ex["estimated_unit_brl"])) > 1e-4
            ):
                errors.append(
                    f"EXCLUDED {ex['id']} estimated_unit_brl: got {got_est!r}, "
                    f"expected {ex['estimated_unit_brl']!r}"
                )
        if "winning_unit_brl" in ex and results:
            got_win = results[0].get("valorUnitarioHomologado")
            if (
                got_win is None
                or abs(float(got_win) - float(ex["winning_unit_brl"])) > 1e-4
            ):
                errors.append(
                    f"EXCLUDED {ex['id']} winning_unit_brl: got {got_win!r}, "
                    f"expected {ex['winning_unit_brl']!r}"
                )
        if "ceiling_total_brl" in ex and results:
            got_tot = results[0].get("valorTotalHomologado")
            if (
                got_tot is None
                or abs(float(got_tot) - float(ex["ceiling_total_brl"])) > 0.01
            ):
                errors.append(
                    f"EXCLUDED {ex['id']} ceiling_total_brl: got {got_tot!r}, "
                    f"expected {ex['ceiling_total_brl']!r}"
                )
        print(f"OK EXCLUDED {ex['id']}: results={len(results)}")

    if errors:
        print("\nFAILURES:", file=sys.stderr)
        for err in errors:
            print(" -", err, file=sys.stderr)
        return 1

    print(
        f"\nVerified all {len(record['tenders'])} tenders and "
        f"{len(record.get('excluded', []))} excluded records against live PNCP."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
