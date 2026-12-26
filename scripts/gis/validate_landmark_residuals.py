#!/usr/bin/env python3
"""Validate real projected GIS datasets against references/verified_landmarks.json
and render Documentation/milestone1_gis_overlay.png.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import rasterio
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "gis"))
from utm_to_ue5 import ORIGIN_ELEV_M, ORIGIN_UTM_E_M, ORIGIN_UTM_N_M, ue5_to_utm, utm_to_ue5  # noqa: E402


def sample_dem_utm(src: rasterio.DatasetReader, band: np.ndarray, e_m: float, n_m: float) -> float:
    row, col = src.index(e_m, n_m)
    row = max(0, min(band.shape[0] - 1, int(row)))
    col = max(0, min(band.shape[1] - 1, int(col)))
    return float(band[row, col])


def nearest_road_dist_m(roads: List[Dict[str, Any]], target_ue5: Tuple[float, float]) -> Tuple[float, Optional[str]]:
    tx, ty = target_ue5
    best_d2 = float("inf")
    best_name: Optional[str] = None
    for r in roads:
        pts = r.get("points_ue5_cm", [])
        for i in range(len(pts) - 1):
            x1, y1 = pts[i][0], pts[i][1]
            x2, y2 = pts[i + 1][0], pts[i + 1][1]
            dx, dy = x2 - x1, y2 - y1
            seg2 = dx * dx + dy * dy
            if seg2 <= 1e-6:
                d2 = (tx - x1) ** 2 + (ty - y1) ** 2
            else:
                t = max(0.0, min(1.0, ((tx - x1) * dx + (ty - y1) * dy) / seg2))
                px, py = x1 + t * dx, y1 + t * dy
                d2 = (tx - px) ** 2 + (ty - py) ** 2
            if d2 < best_d2:
                best_d2 = d2
                best_name = r.get("name") or r.get("highway")
    return round(math.sqrt(best_d2) / 100.0, 2), best_name


def render_overlay_png(
    out_png: Path,
    dem_src: rasterio.DatasetReader,
    dem: np.ndarray,
    roads: List[Dict[str, Any]],
    waterways: List[Dict[str, Any]],
    parks_air: List[Dict[str, Any]],
    landmarks: List[Dict[str, Any]],
    meta: Dict[str, Any],
) -> None:
    scale = 0.4  # 5888 * 0.4 = 2355 px wide, 4608 * 0.4 = 1843 px map + 340 px profile strip
    map_w = int(round(meta["width_px"] * scale))
    map_h = int(round(meta["height_px"] * scale))
    profile_h = 340
    total_h = map_h + profile_h

    west = float(meta["utm_bounds_m"]["west"])
    north = float(meta["utm_bounds_m"]["north"])

    def ue5_to_px(x_cm: float, y_cm: float) -> Tuple[int, int]:
        e_m, n_m, _ = ue5_to_utm(x_cm, y_cm, 0.0)
        return (int(round((e_m - west) * scale)), int(round((north - n_m) * scale)))

    # Hillshade + hypsometric tint background from real DEM
    ds_h, ds_w = map_h, map_w
    ys = np.linspace(0, dem.shape[0] - 1, ds_h).astype(int)
    xs = np.linspace(0, dem.shape[1] - 1, ds_w).astype(int)
    sub = dem[np.ix_(ys, xs)]
    gy, gx = np.gradient(sub)
    slope = np.pi / 2.0 - np.arctan(np.hypot(gx, gy) * 0.35)
    aspect = np.arctan2(-gx, gy)
    shade = np.clip(
        np.sin(0.8) * np.sin(slope) + np.cos(0.8) * np.cos(slope) * np.cos(3.9 - aspect),
        0.0,
        1.0,
    )
    elev_norm = np.clip((sub - meta["min_elev_m"]) / max(1.0, meta["max_elev_m"] - meta["min_elev_m"]), 0.0, 1.0)
    rgb = np.zeros((ds_h, ds_w, 3), dtype=np.uint8)
    rgb[..., 0] = np.clip((28 + 52 * elev_norm) * (0.65 + 0.55 * shade), 0, 255).astype(np.uint8)
    rgb[..., 1] = np.clip((34 + 48 * elev_norm) * (0.65 + 0.55 * shade), 0, 255).astype(np.uint8)
    rgb[..., 2] = np.clip((30 + 36 * (1.0 - elev_norm)) * (0.65 + 0.55 * shade), 0, 255).astype(np.uint8)

    canvas = Image.new("RGB", (map_w, total_h), (16, 18, 22))
    canvas.paste(Image.fromarray(rgb, mode="RGB"), (0, 0))
    draw = ImageDraw.Draw(canvas)

    # 23x18 World Partition cell grid (256 m)
    cell_px = 256.0 * scale
    for c in range(24):
        x = int(round(c * cell_px))
        draw.line([(x, 0), (x, map_h)], fill=(65, 72, 82), width=1)
    for r in range(19):
        y = int(round(r * cell_px))
        draw.line([(0, y), (map_w, y)], fill=(65, 72, 82), width=1)

    # Parks & Aeroway polygons
    for pa in parks_air:
        is_air = pa.get("aeroway") is not None
        fill_col = (72, 74, 88) if is_air else (38, 92, 52)
        out_col = (210, 210, 230) if is_air else (76, 158, 92)
        for ring in pa.get("polygons_ue5_cm", []):
            pts = [ue5_to_px(p[0], p[1]) for p in ring]
            if len(pts) >= 3:
                draw.polygon(pts, fill=fill_col, outline=out_col)
        for line in pa.get("lines_ue5_cm", []):
            pts = [ue5_to_px(p[0], p[1]) for p in line]
            if len(pts) >= 2:
                w = 10 if pa.get("aeroway") == "runway" else 4
                draw.line(pts, fill=(235, 235, 245), width=w)

    # Waterways (Bagmati, Dhobi Khola, Manohara, Bishnumati, Rani Pokhari)
    for ww in waterways:
        for ring in ww.get("polygons_ue5_cm", []):
            pts = [ue5_to_px(p[0], p[1]) for p in ring]
            if len(pts) >= 3:
                draw.polygon(pts, fill=(38, 118, 196), outline=(88, 175, 245))
        for line in ww.get("lines_ue5_cm", []):
            pts = [ue5_to_px(p[0], p[1]) for p in line]
            if len(pts) >= 2:
                w = 4 if str(ww.get("waterway")) == "river" else 2
                draw.line(pts, fill=(56, 156, 235), width=w)

    # Roads & bridges
    for rd in roads:
        pts = [ue5_to_px(p[0], p[1]) for p in rd.get("points_ue5_cm", [])]
        if len(pts) < 2:
            continue
        hw = str(rd.get("highway") or "")
        if rd.get("bridge"):
            col, w = (255, 165, 45), 3
        elif hw in {"trunk", "primary", "primary_link"}:
            col, w = (245, 212, 95), 3
        elif hw in {"secondary", "tertiary"}:
            col, w = (210, 210, 200), 2
        else:
            col, w = (128, 132, 140), 1
        draw.line(pts, fill=col, width=w)

    # 15 Verified Landmarks
    for lm in landmarks:
        px, py = ue5_to_px(lm["ue5_cm"]["x"], lm["ue5_cm"]["y"])
        col = (255, 64, 64) if lm["id"] == "new_baneshwor" else (64, 245, 210)
        draw.ellipse([(px - 7, py - 7), (px + 7, py + 7)], fill=col, outline=(15, 15, 15), width=2)
        draw.text((px + 10, py - 7), f"{lm['index']}. {lm['name'].split(' (')[0]}", fill=(255, 255, 255))

    # Elevation Cross-Section (W -> E through New Baneshwor N=3064008.09 / Maitighar / TIA)
    draw.rectangle([(0, map_h), (map_w, total_h)], fill=(18, 22, 28))
    prof_row, _ = dem_src.index(ORIGIN_UTM_E_M, ORIGIN_UTM_N_M)
    prof_row = max(0, min(dem.shape[0] - 1, int(prof_row)))
    transect = dem[prof_row, :]
    z_min_p, z_max_p = float(np.min(transect)), float(np.max(transect))
    z_span = max(10.0, z_max_p - z_min_p)
    pad_top, pad_bot = map_h + 45, total_h - 35
    prof_pts = []
    for x_px in range(map_w):
        col_i = min(dem.shape[1] - 1, int(round(x_px / scale)))
        z_val = float(transect[col_i])
        y_px = int(round(pad_bot - ((z_val - z_min_p) / z_span) * (pad_bot - pad_top)))
        prof_pts.append((x_px, y_px))
    draw.line(prof_pts, fill=(92, 220, 155), width=2)
    draw.text(
        (24, map_h + 12),
        (
            f"W->E Elevation Profile @ Baneshwor N={ORIGIN_UTM_N_M:.1f}m | "
            f"Transect {z_min_p:.1f}m..{z_max_p:.1f}m AMSL | "
            f"Grid: 23x18 (414 WP cells @ 256m) | CRS: EPSG:32645"
        ),
        fill=(235, 240, 245),
    )

    out_png.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_png)
    print(f"[PLOT] Saved orthometric verification plot -> {out_png}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate real projected GIS datasets and render overlay PNG.")
    parser.add_argument("--gis-dir", type=Path, default=ROOT / "gis_data")
    parser.add_argument("--landmarks", type=Path, default=ROOT / "references" / "verified_landmarks.json")
    parser.add_argument("--out-json", type=Path, default=ROOT / "gis_data" / "milestone1_validation_report.json")
    parser.add_argument("--out-png", type=Path, default=ROOT / "Documentation" / "milestone1_gis_overlay.png")
    args = parser.parse_args()

    lm_data = json.loads(args.landmarks.read_text(encoding="utf-8"))
    landmarks = lm_data["landmarks"]
    meta = json.loads((args.gis_dir / "ktm_phase1_heightmap_meta.json").read_text(encoding="utf-8"))
    roads_data = json.loads((args.gis_dir / "ktm_phase1_roads_ue5.json").read_text(encoding="utf-8"))
    rp_data = json.loads((args.gis_dir / "ktm_phase1_rivers_parks_ue5.json").read_text(encoding="utf-8"))
    roads = roads_data["roads"]

    with rasterio.open(args.gis_dir / "ktm_phase1_dem_utm45n.tif") as src:
        dem = src.read(1)
        results: List[Dict[str, Any]] = []
        max_rt_err = 0.0
        for lm in landmarks:
            e_m, n_m, z_m = lm["utm_easting_m"], lm["utm_northing_m"], lm["elev_amsl_m"]
            ue = utm_to_ue5(e_m, n_m, z_m)
            rt_e, rt_n, rt_z = ue5_to_utm(ue.x_cm, ue.y_cm, ue.z_cm)
            rt_err = math.sqrt((rt_e - e_m) ** 2 + (rt_n - n_m) ** 2 + (rt_z - z_m) ** 2)
            max_rt_err = max(max_rt_err, rt_err)
            dem_z = sample_dem_utm(src, dem, e_m, n_m)
            road_dist, nearest_name = nearest_road_dist_m(roads, (ue.x_cm, ue.y_cm))
            results.append({
                "id": lm["id"],
                "name": lm["name"],
                "utm_easting_m": e_m,
                "utm_northing_m": n_m,
                "reference_elev_m": z_m,
                "dem_glo30_elev_m": round(dem_z, 2),
                "dem_delta_m": round(dem_z - z_m, 2),
                "roundtrip_err_m": round(rt_err, 6),
                "nearest_osm_road_m": road_dist,
                "nearest_osm_road_name": nearest_name,
            })

        # Sample TIA Runway 02/20 thresholds from OSM runway geometry if present
        runway_profiles: List[Dict[str, Any]] = []
        for item in rp_data.get("parks_and_airfield", []):
            if item.get("aeroway") == "runway":
                for line in item.get("lines_ue5_cm", []):
                    if len(line) >= 2:
                        p_start, p_end = line[0], line[-1]
                        e1, n1, _ = ue5_to_utm(p_start[0], p_start[1], 0.0)
                        e2, n2, _ = ue5_to_utm(p_end[0], p_end[1], 0.0)
                        z1 = sample_dem_utm(src, dem, e1, n1)
                        z2 = sample_dem_utm(src, dem, e2, n2)
                        length_m = math.hypot(e2 - e1, n2 - n1)
                        slope_pct = abs(z2 - z1) / max(1.0, length_m) * 100.0
                        runway_profiles.append({
                            "osm_id": item["osm_id"],
                            "ref": item.get("ref"),
                            "length_m": round(length_m, 1),
                            "end1_elev_m": round(z1, 2),
                            "end2_elev_m": round(z2, 2),
                            "dem_slope_pct": round(slope_pct, 3),
                        })

        render_overlay_png(
            args.out_png, src, dem, roads, rp_data["waterways"], rp_data["parks_and_airfield"], landmarks, meta
        )

    report = {
        "crs": "EPSG:32645",
        "max_utm_ue5_roundtrip_err_m": round(max_rt_err, 6),
        "dem_summary": meta,
        "osm_counts": {
            "roads": roads_data["road_count"],
            "bridges": roads_data["bridge_count"],
            "waterways": rp_data["waterway_count"],
            "parks_and_airfield": rp_data["park_airfield_count"],
        },
        "tia_runway_dem_profiles": runway_profiles,
        "landmarks": results,
    }
    args.out_json.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"[AUDIT] Saved {args.out_json} (max_roundtrip_err_m={max_rt_err})")
    return 0 if max_rt_err == 0.0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
