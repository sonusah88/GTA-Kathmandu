#!/usr/bin/env python3
"""Validate UE5 placed actor coordinates against references/verified_landmarks.json."""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "scripts" / "gis"))
from utm_to_ue5 import ue5_to_utm  # noqa: E402


def validate_placements(placements_path: Path, landmarks_path: Path) -> int:
    landmarks = {
        lm["id"]: lm
        for lm in json.loads(landmarks_path.read_text(encoding="utf-8"))["landmarks"]
    }
    placed = json.loads(placements_path.read_text(encoding="utf-8"))
    failures = 0

    for item in placed.get("actors", []):
        lm_id = item["id"]
        if lm_id not in landmarks:
            print(f"WARN: Unknown landmark id '{lm_id}'", file=sys.stderr)
            continue
        ref = landmarks[lm_id]
        e_m, n_m, z_m = ue5_to_utm(item["ue5_x_cm"], item["ue5_y_cm"], item["ue5_z_cm"])
        xy_err = math.hypot(e_m - ref["utm_easting_m"], n_m - ref["utm_northing_m"])
        z_err = abs(z_m - ref["elev_amsl_m"])
        tol = float(ref.get("tolerance_m", 1.0))
        ok = xy_err <= tol and z_err <= tol
        status = "PASS" if ok else "FAIL"
        print(f"{status} {lm_id}: xy_err={xy_err:.3f}m z_err={z_err:.3f}m (limit <= {tol:.2f}m)")
        if not ok:
            failures += 1

    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate UE5 landmark placement residuals.")
    parser.add_argument("placements", type=Path, help="JSON file with {'actors': [{'id', 'ue5_x_cm', 'ue5_y_cm', 'ue5_z_cm'}]}")
    parser.add_argument("--landmarks", type=Path, default=ROOT / "references" / "verified_landmarks.json")
    args = parser.parse_args()
    return validate_placements(args.placements, args.landmarks)


if __name__ == "__main__":
    raise SystemExit(main())
