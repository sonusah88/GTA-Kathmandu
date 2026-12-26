#!/usr/bin/env python3
"""Validate UTF-8 Devanagari signage JSON entries and NEA corridor utility tags."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

VALID_NEA_MODES = {"underground_converted", "overhead_poles_present"}


def has_devanagari(text: str) -> bool:
    return any("\u0900" <= ch <= "\u097F" for ch in text)


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Kathmandu signage & utility metadata JSON.")
    parser.add_argument("signage_json", type=Path)
    args = parser.parse_args()

    data = json.loads(args.signage_json.read_text(encoding="utf-8"))
    errors = []
    for idx, entry in enumerate(data.get("signs", [])):
        text_ne = entry.get("text_ne", "")
        if not has_devanagari(text_ne):
            errors.append(f"sign[{idx}] '{entry.get('id')}' missing Devanagari Unicode characters")
        nea = entry.get("nea_utility_state")
        if nea and nea not in VALID_NEA_MODES:
            errors.append(f"sign[{idx}] invalid nea_utility_state '{nea}'")

    if errors:
        for err in errors:
            print(f"FAIL: {err}", file=sys.stderr)
        return 1
    print(f"PASS: Verified {len(data.get('signs', []))} signage entries in {args.signage_json}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
