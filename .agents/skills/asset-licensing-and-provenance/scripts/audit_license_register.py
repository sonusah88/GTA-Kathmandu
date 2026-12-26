#!/usr/bin/env python3
"""Verify every dataset in gis_data/manifest.json is logged in Documentation/LICENSE_REGISTER.md."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]


def main() -> int:
    manifest_path = ROOT / "gis_data" / "manifest.json"
    register_path = ROOT / "Documentation" / "LICENSE_REGISTER.md"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    register_text = register_path.read_text(encoding="utf-8")

    missing = []
    for ds in manifest.get("datasets", []):
        ds_name = ds.get("name") or ds.get("id", "")
        if ds_name and ds_name not in register_text:
            missing.append(ds_name)

    if missing:
        print(f"FAIL: Datasets missing from LICENSE_REGISTER.md: {missing}", file=sys.stderr)
        return 1
    print(f"PASS: Checked {len(manifest.get('datasets', []))} dataset(s) against LICENSE_REGISTER.md")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
