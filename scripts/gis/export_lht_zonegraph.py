#!/usr/bin/env python3
"""Generate LHT ZoneGraph lane & clockwise roundabout definitions from real OSM roads."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parents[2]
ROADS_JSON = ROOT / "gis_data" / "ktm_phase1_roads_ue5.json"
LANDMARKS_JSON = ROOT / "references" / "verified_landmarks.json"
OUT_JSON = ROOT / "gis_data" / "ktm_phase1_zonegraph_lht.json"

ROUNDABOUT_RADII_CM = {
    "maitighar_mandala": 2600.0,
    "tinkune_park": 3200.0,
    "new_baneshwor": 2200.0,
    "gaushala_chowk": 2100.0,
}


def build_clockwise_roundabout_ue5(cx: float, cy: float, radius_cm: float, segments: int = 16) -> List[List[float]]:
    """In UE5 (+X East, +Y South), clockwise top-down angles increase (0 -> +90 -> +180 -> +270 deg)."""
    pts: List[List[float]] = []
    for i in range(segments):
        ang = (2.0 * math.pi * i) / segments
        pts.append([round(cx + radius_cm * math.cos(ang), 2), round(cy + radius_cm * math.sin(ang), 2)])
    return pts


def main() -> int:
    roads_data = json.loads(ROADS_JSON.read_text(encoding="utf-8"))
    lm_by_id = {
        lm["id"]: lm
        for lm in json.loads(LANDMARKS_JSON.read_text(encoding="utf-8"))["landmarks"]
    }

    drivable_classes = {"trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "residential", "unclassified"}
    drivable_roads = [
        r for r in roads_data["roads"]
        if str(r.get("highway") or "").lower() in drivable_classes
    ]

    roundabouts: List[Dict[str, Any]] = []
    for rb_id, radius_cm in ROUNDABOUT_RADII_CM.items():
        lm = lm_by_id[rb_id]
        cx, cy = float(lm["ue5_cm"]["x"]), float(lm["ue5_cm"]["y"])
        roundabouts.append({
            "id": rb_id,
            "traffic_rule": "LHT_CLOCKWISE",
            "center_ue5_cm": [cx, cy, float(lm["ue5_cm"]["z"])],
            "radius_cm": radius_cm,
            "loop_ue5_xy": build_clockwise_roundabout_ue5(cx, cy, radius_cm),
        })

    payload = {
        "schema_version": "1.0.0",
        "traffic_rule": "LHT",
        "drivable_osm_splines": len(drivable_roads),
        "total_osm_splines": roads_data["road_count"],
        "sajha_corridor_stops": [
            "tribhuvan_intl_airport",
            "sinamangal_tia_gate",
            "gaushala_chowk",
            "koteshwor_chowk",
            "tinkune_park",
            "new_baneshwor",
            "maitighar_mandala",
            "ratna_park",
        ],
        "roundabouts": roundabouts,
    }
    OUT_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Exported LHT ZoneGraph summary ({len(drivable_roads)} drivable splines, {len(roundabouts)} roundabouts) -> {OUT_JSON}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
