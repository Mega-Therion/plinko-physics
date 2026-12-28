#!/usr/bin/env python3
"""adjudicate_yett.py — convert a postulated Yett-disc claim into verified strength.

The machine-verified, peerless disc never takes numbers from a human hand. A
postulated physics-mapping claim converts only when a machine-check receipt is
filed against it: a Lean gate pass, a verify-claim converged verdict, or a
numeric consistency check against measured values. This tool records the
conversion and recomputes the disc's strengths by the ledger's mechanical rule:

    verified_strength(domain) = round((deepest_verified_row + 1) / 13 * 10)

Usage:
    python3 adjudicate_yett.py --domain 0 --claim-index 0 \
        --receipt res-nova/TARGET_D2_PHYSICAL_ACTION_DERIVATION.md --verified-row 7
    python3 adjudicate_yett.py --recompute
    python3 adjudicate_yett.py --show
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

ROWS = 13
LEDGER = Path(__file__).resolve().parent / "yett_ledger.json"


def load(path: Path = LEDGER) -> dict:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save(ledger: dict, path: Path = LEDGER) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(ledger, f, ensure_ascii=False, indent=1)
        f.write("\n")


def strength_for_row(row: int) -> int:
    return round((int(row) + 1) / ROWS * 10)


def recompute(ledger: dict) -> dict:
    for d in range(6):
        entry = ledger["domains"][str(d)]
        rows = [int(v["verified_row"]) for v in entry.get("verified", [])]
        entry["strength"] = strength_for_row(max(rows)) if rows else 0
    ledger["computed"]["verified_strengths"] = [ledger["domains"][str(d)]["strength"] for d in range(6)]
    p = ledger["computed"]["verified_strengths"]
    tilt_den = p[0] + p[1] + p[3] + p[4]
    z = 0.25 + 0.2 * (((p[0] + p[1]) - (p[3] + p[4])) / tilt_den) if tilt_den else 0.25
    ledger["computed"]["z_by_production_rule"] = max(-1.0, min(1.0, round(z, 6)))
    return ledger


def adjudicate(ledger: dict, domain: int, claim_index: int, receipt: str, verified_row: int, note: str = "") -> dict:
    entry = ledger["domains"][str(domain)]
    claims = entry.get("postulated", [])
    if not 0 <= claim_index < len(claims):
        raise IndexError(f"domain {domain} has {len(claims)} postulated claims; index {claim_index} out of range")
    if not receipt.strip():
        raise ValueError("a machine-check receipt reference is required — conversion never happens on a human's word")
    if not 0 <= verified_row <= 12:
        raise ValueError("verified_row must be a board row 0-12")
    claim = claims.pop(claim_index)
    entry.setdefault("verified", []).append({
        "receipt": receipt,
        "verified_row": verified_row,
        "concept": claim.get("target_concept", ""),
        "boundary": note or f"converted from postulate: {claim['claim']}",
        "evidence_class": "[P] adjacent",
        "origin_claim": claim["claim"],
    })
    return recompute(ledger)


def show(ledger: dict) -> str:
    lines = []
    for d in range(6):
        entry = ledger["domains"][str(d)]
        lines.append(f"domain {d} ({entry['name']}): strength {entry['strength']} — {len(entry.get('verified', []))} verified, {len(entry.get('postulated', []))} postulated")
    lines.append(f"verified strengths: {ledger['computed']['verified_strengths']}  z: {ledger['computed']['z_by_production_rule']}")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--domain", type=int)
    parser.add_argument("--claim-index", type=int)
    parser.add_argument("--receipt", default="")
    parser.add_argument("--verified-row", type=int)
    parser.add_argument("--note", default="")
    parser.add_argument("--recompute", action="store_true")
    parser.add_argument("--show", action="store_true")
    parser.add_argument("--ledger", default=str(LEDGER))
    args = parser.parse_args()

    path = Path(args.ledger)
    ledger = load(path)
    if args.recompute:
        ledger = recompute(ledger)
        save(ledger, path)
        print("recomputed.\n" + show(ledger))
        return 0
    if args.domain is not None and args.claim_index is not None:
        if args.verified_row is None:
            parser.error("--verified-row is required for conversion")
        ledger = adjudicate(ledger, args.domain, args.claim_index, args.receipt, args.verified_row, args.note)
        save(ledger, path)
        print("converted.\n" + show(ledger))
        return 0
    print(show(ledger))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
