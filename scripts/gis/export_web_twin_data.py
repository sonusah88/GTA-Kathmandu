#!/usr/bin/env python3
"""Export lightweight real-data WebGL JSON bundle for the playable Three.js Kathmandu Digital Twin.

Uses exact EPSG:32645 coordinates converted relative to New Baneshwor Origin:
  WebGL / Three.js (meters, right-handed Y-up):
    x = +dE (East)
    y = +dZ (Up, relative to 1308.0 m AMSL)
    z = -dN (South)
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
import rasterio

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "gis"))
from utm_to_ue5 import ORIGIN_ELEV_M  # noqa: E402

GIS_DIR = ROOT / "gis_data"
WEB_DATA_DIR = ROOT / "web_twin" / "data"


def export_terrain(dem_path: Path, step_m: int = 32) -> Dict[str, Any]:
    with rasterio.open(dem_path) as src:
        band = src.read(1)
        meta = json.loads((GIS_DIR / "ktm_phase1_heightmap_meta.json").read_text(encoding="utf-8"))
        sub = band[::step_m, ::step_m]
        rows, cols = sub.shape
        # Convert origin-relative elevations (1308.0 m = y=0)
        rel_y = np.round(sub - ORIGIN_ELEV_M, 2)
        west_m = meta["utm_bounds_m"]["west"] - 335902.95
        north_m = -(meta["utm_bounds_m"]["north"] - 3064008.09)
        return {
            "cols": int(cols),
            "rows": int(rows),
            "step_m": step_m,
            "west_x_m": round(west_m, 2),
            "north_z_m": round(north_m, 2),
            "width_m": round((cols - 1) * step_m, 2),
            "depth_m": round((rows - 1) * step_m, 2),
            "elev_rel_m": rel_y.flatten().tolist(),
        }


def simplify_line(pts_cm: List[List[float]], min_dist_m: float = 6.0) -> List[List[float]]:
    if len(pts_cm) <= 2:
        return [[round(p[0] / 100.0, 1), round(p[2] / 100.0, 1), round(p[1] / 100.0, 1)] for p in pts_cm]
    out = [[round(pts_cm[0][0] / 100.0, 1), round(pts_cm[0][2] / 100.0, 1), round(pts_cm[0][1] / 100.0, 1)]]
    for p in pts_cm[1:-1]:
        x, y, z = p[0] / 100.0, p[2] / 100.0, p[1] / 100.0
        if math.hypot(x - out[-1][0], z - out[-1][2]) >= min_dist_m:
            out.append([round(x, 1), round(y, 1), round(z, 1)])
    lp = pts_cm[-1]
    out.append([round(lp[0] / 100.0, 1), round(lp[2] / 100.0, 1), round(lp[1] / 100.0, 1)])
    return out


def export_roads() -> List[Dict[str, Any]]:
    roads = json.loads((GIS_DIR / "ktm_phase1_roads_ue5.json").read_text(encoding="utf-8"))["roads"]
    keep_classes = {"trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "residential", "unclassified"}
    out = []
    for r in roads:
        hw = str(r.get("highway") or "").lower()
        if hw not in keep_classes and not r.get("bridge"):
            continue
        pts = simplify_line(r["points_ue5_cm"], min_dist_m=8.0)
        if len(pts) >= 2:
            out.append({
                "hw": hw,
                "br": bool(r.get("bridge")),
                "nm": r.get("name") or "",
                "pts": pts,
            })
    return out


def export_rivers_parks() -> Dict[str, Any]:
    rp = json.loads((GIS_DIR / "ktm_phase1_rivers_parks_ue5.json").read_text(encoding="utf-8"))
    rivers = []
    water_polys = []
    for w in rp["waterways"]:
        for ln in w.get("lines_ue5_cm", []):
            pts = simplify_line(ln, 12.0)
            if len(pts) >= 2:
                rivers.append({"nm": w.get("name") or "", "type": w.get("waterway"), "pts": pts})
        for poly in w.get("polygons_ue5_cm", []):
            pts = simplify_line(poly, 8.0)
            if len(pts) >= 3:
                water_polys.append({"nm": w.get("name") or "", "pts": pts})

    parks = []
    runways = []
    for p in rp["parks_and_airfield"]:
        aero = p.get("aeroway")
        if aero == "runway":
            for ln in p.get("lines_ue5_cm", []):
                runways.append(simplify_line(ln, 20.0))
        elif aero in {"aerodrome", "apron", "taxiway"} or p.get("leisure") or p.get("landuse"):
            for poly in p.get("polygons_ue5_cm", []):
                pts = simplify_line(poly, 14.0)
                if len(pts) >= 3:
                    parks.append({"aero": aero or "", "nm": p.get("name") or "", "pts": pts})

    return {"rivers": rivers, "water_polys": water_polys, "parks": parks, "runways": runways}


def export_buildings() -> List[List[float]]:
    """Pack all OSM buildings into compact [x, y_base, z, w, h, d, rot_rad, palette_idx] tuples for InstancedMesh."""
    bldgs = json.loads((GIS_DIR / "ktm_phase1_buildings_ue5.json").read_text(encoding="utf-8"))["buildings"]
    packed: List[List[float]] = []
    for idx, b in enumerate(bldgs):
        poly = b["polygons_ue5_cm"][0]
        if len(poly) < 3:
            continue
        cx_cm, cz_cm, cy_cm = b["centroid_ue5_cm"]
        # Estimate OBB width/depth from ring extent + dominant edge angle
        xs = [p[0] / 100.0 for p in poly]
        zs = [p[1] / 100.0 for p in poly]
        w = max(3.5, min(95.0, max(xs) - min(xs)))
        d = max(3.5, min(95.0, max(zs) - min(zs)))
        dx = (poly[1][0] - poly[0][0])
        dz = (poly[1][1] - poly[0][1])
        rot = math.atan2(-dz, dx) if (dx * dx + dz * dz) > 1.0 else 0.0
        # Keep area proportional when axis-aligned bbox overestimates rotated box
        area_m2 = float(b.get("area_m2") or (w * d))
        scale_f = min(1.0, math.sqrt(max(9.0, area_m2) / max(9.0, w * d)))
        w = round(max(3.5, w * scale_f), 1)
        d = round(max(3.5, d * scale_f), 1)
        h = round(float(b.get("height_m") or 9.6), 1)
        packed.append([
            round(cx_cm / 100.0, 1),
            round(cy_cm / 100.0, 1),
            round(cz_cm / 100.0, 1),
            w,
            h,
            d,
            round(rot, 2),
            idx % 6,
        ])
    return packed


def main() -> int:
    WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)
    terrain = export_terrain(GIS_DIR / "ktm_phase1_dem_utm45n.tif", step_m=16)
    roads = export_roads()
    rp = export_rivers_parks()
    buildings = export_buildings()
    landmarks = json.loads((ROOT / "references" / "verified_landmarks.json").read_text(encoding="utf-8"))["landmarks"]
    m4_audit = json.loads((GIS_DIR / "m4_megastructures_audit.json").read_text(encoding="utf-8"))
    roundabouts = json.loads((GIS_DIR / "ktm_phase1_zonegraph_lht.json").read_text(encoding="utf-8"))["roundabouts"]

    bundle = {
        "terrain": terrain,
        "roads": roads,
        "rivers": rp["rivers"],
        "water_polys": rp["water_polys"],
        "parks": rp["parks"],
        "runways": rp["runways"],
        "roundabouts": roundabouts,
        "landmarks": landmarks,
        "m4_audit": m4_audit,
    }
    (WEB_DATA_DIR / "ktm_world.json").write_text(json.dumps(bundle), encoding="utf-8")
    (WEB_DATA_DIR / "ktm_buildings.json").write_text(json.dumps(buildings), encoding="utf-8")
    print(
        f"Exported WebGL bundle: terrain={terrain['cols']}x{terrain['rows']}, "
        f"roads={len(roads)}, rivers={len(rp['rivers'])}, parks={len(rp['parks'])}, buildings={len(buildings)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
