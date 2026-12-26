#!/usr/bin/env python3
"""Validate observational JSON style briefs for Google Maps ToS compliance."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

FORBIDDEN_RE = re.compile(
    r"(maps\.googleapis\.com|earth\.google\.com|streetviewpixels-pa\.googleapis\.com|"
    r"cbk\d*\.google\.com|data:image/)",
    re.IGNORECASE,
)
REQUIRED_KEYS = {"district", "landmark_id", "source_type", "facade_materials", "road_cross_section", "nea_utility_state"}


def validate_brief(path: Path) -> int:
    raw = path.read_text(encoding="utf-8")
    if FORBIDDEN_RE.search(raw):
        print(f"FAIL: Forbidden Google tile/image reference in {path}", file=sys.stderr)
        return 1
    data = json.loads(raw)
    missing = REQUIRED_KEYS - set(data.keys())
    if missing:
        print(f"FAIL: Missing required keys in {path}: {sorted(missing)}", file=sys.stderr)
        return 1
    print(f"PASS: Valid ToS-compliant observational brief: {path}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate a Kathmandu observational JSON style brief.")
    parser.add_argument("brief", type=Path)
    args = parser.parse_args()
    return validate_brief(args.brief)


if __name__ == "__main__":
    raise SystemExit(main())
