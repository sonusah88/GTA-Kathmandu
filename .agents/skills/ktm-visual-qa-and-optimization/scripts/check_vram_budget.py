#!/usr/bin/env python3
"""Check captured VRAM/FPS telemetry against RTX 4050 6 GB Dev Tier budgets."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

DEFAULT_LIMITS = {
    "Low": {"max_vram_mib": 4600, "min_avg_fps": 45.0},
    "Medium": {"max_vram_mib": 5600, "min_avg_fps": 30.0},
    "High": {"max_vram_mib": 6050, "min_avg_fps": 24.0},
    "Ultra": {"max_vram_mib": 10240, "min_avg_fps": 30.0},
}


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate UE5 VRAM & FPS telemetry JSON.")
    parser.add_argument("telemetry_json", type=Path)
    args = parser.parse_args()

    data = json.loads(args.telemetry_json.read_text(encoding="utf-8"))
    tier = data.get("scalability_tier", "Medium")
    limits = DEFAULT_LIMITS.get(tier, DEFAULT_LIMITS["Medium"])
    vram = float(data["peak_vram_mib"])
    fps = float(data["avg_fps"])

    ok = vram <= limits["max_vram_mib"] and fps >= limits["min_avg_fps"]
    status = "PASS" if ok else "FAIL"
    print(f"{status} [{tier}]: peak_vram={vram:.0f} MiB (<= {limits['max_vram_mib']}), avg_fps={fps:.1f} (>= {limits['min_avg_fps']})")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
