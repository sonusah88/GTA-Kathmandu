#!/usr/bin/env python3
"""Check whether proposed coordinates fall inside Nepal CAAN / MoHA Drone No-Fly Zones."""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "scripts" / "gis"))
from utm_to_ue5 import wgs84_to_utm45n  # noqa: E402

NFZ_ZONES = [
    ("Tribhuvan International Airport (TIA)", 338084.7, 3064733.5, 5000.0),
    ("Singha Durbar", 334817.5, 3064780.8, 1000.0),
    ("Maitighar Mandala", 334375.6, 3064489.8, 1000.0),
    ("Pashupatinath Temple Complex", 337133.5, 3066247.8, 1000.0),
]


def check_point(lat: float, lon: float, mode: str) -> int:
    e_m, n_m = wgs84_to_utm45n(lat, lon)
    hits = []
    for name, ze, zn, radius in NFZ_ZONES:
        dist = math.hypot(e_m - ze, n_m - zn)
        if dist <= radius:
            hits.append((name, dist, radius))

    if mode == "drone" and hits:
        for name, dist, radius in hits:
            print(f"DENIED (Drone NFZ): {dist:.1f} m from {name} (limit {radius:.0f} m)", file=sys.stderr)
        return 1

    print(f"ALLOWED ({mode}): lat={lat}, lon={lon} -> UTM ({e_m}, {n_m}); NFZ overlaps={len(hits)}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate capture coordinates against CAAN NFZs.")
    parser.add_argument("--lat", type=float, required=True)
    parser.add_argument("--lon", type=float, required=True)
    parser.add_argument("--mode", choices=["ground_walk", "drone"], default="ground_walk")
    args = parser.parse_args()
    return check_point(args.lat, args.lon, args.mode)


if __name__ == "__main__":
    raise SystemExit(main())
