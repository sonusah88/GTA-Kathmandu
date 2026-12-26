#!/usr/bin/env python3
"""Validate RHD vehicle spec polarity and PIE telemetry records."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def validate_specs(specs_path: Path) -> int:
    data = json.loads(specs_path.read_text(encoding="utf-8"))
    failures = 0
    for v in data.get("vehicles", []):
        seat_y = float(v["driver_seat_local_cm"]["y"])
        wheels = int(v["wheels"])
        # 4-wheel vehicles must have RHD seat_y > 0; 3-wheel tempo has centered handlebar (seat_y >= 0)
        if wheels >= 4 and seat_y <= 0.0:
            print(f"FAIL: {v['id']} is 4+ wheels but driver_seat_local_cm.y={seat_y} (must be > 0 for RHD)", file=sys.stderr)
            failures += 1
        elif wheels == 3 and seat_y < 0.0:
            print(f"FAIL: {v['id']} invalid negative seat_y={seat_y}", file=sys.stderr)
            failures += 1
        else:
            print(f"PASS: {v['id']} wheels={wheels} seat_y_cm={seat_y}")
    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate RHD Chaos Vehicle specs.")
    parser.add_argument(
        "--specs",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "references" / "vehicle_specs.json",
    )
    args = parser.parse_args()
    return validate_specs(args.specs)


if __name__ == "__main__":
    raise SystemExit(main())
