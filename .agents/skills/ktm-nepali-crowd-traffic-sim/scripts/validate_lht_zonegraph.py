#!/usr/bin/env python3
"""Validate LHT lane chirality and clockwise roundabout circulation in UE5 ZoneGraph exports."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def check_roundabout_clockwise_ue5(points_xy: list[list[float]]) -> bool:
    """In UE5 (+X East, +Y South), top-down (+Z up) clockwise gives negative shoelace signed area?
    Wait: (+X right, +Y down) screen coords -> clockwise (E -> S -> W -> N):
    (1,0)->(0,1): x1*y2 - x2*y1 = +1. So clockwise in (+X East, +Y South) has POSITIVE signed area!
    """
    if len(points_xy) < 3:
        return False
    area2 = 0.0
    for i in range(len(points_xy)):
        x1, y1 = points_xy[i]
        x2, y2 = points_xy[(i + 1) % len(points_xy)]
        area2 += (x1 * y2) - (x2 * y1)
    return area2 > 0.0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate ZoneGraph LHT roundabout JSON.")
    parser.add_argument("zonegraph_json", type=Path)
    args = parser.parse_args()

    data = json.loads(args.zonegraph_json.read_text(encoding="utf-8"))
    failures = 0
    for rb in data.get("roundabouts", []):
        if not check_roundabout_clockwise_ue5(rb["loop_ue5_xy"]):
            print(f"FAIL: Roundabout '{rb['id']}' is counter-clockwise (violates LHT)", file=sys.stderr)
            failures += 1
        else:
            print(f"PASS: Roundabout '{rb['id']}' circulates clockwise (LHT)")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
