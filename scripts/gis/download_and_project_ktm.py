#!/usr/bin/env python3
"""Download real OSM vectors + Copernicus GLO-30 DEM and project to EPSG:32645 & UE5 cm.

Usage:
  ./.venv/bin/python scripts/gis/download_and_project_ktm.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple

import geopandas as gpd
import numpy as np
import osmnx as ox
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject
from rasterio.windows import from_bounds
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Polygon, box

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "gis"))
from utm_to_ue5 import ORIGIN_ELEV_M, ORIGIN_UTM_E_M, ORIGIN_UTM_N_M, UTM_EPSG, utm_to_ue5  # noqa: E402

# Phase 1 bounding box: [south, west, north, east]
BBOX_SWNE = (27.674, 85.310, 27.716, 85.370)
# osmnx 2.2 expects (left, bottom, right, top) = (west, south, east, north)
BBOX_WSEN = (85.310, 27.674, 85.370, 27.716)

# 23 x 18 World Partition grid at 256 m/cell = 5888 m x 4608 m (1.0 m/px)
GRID_COLS = 23
GRID_ROWS = 18
CELL_SIZE_M = 256
DEM_WIDTH_PX = GRID_COLS * CELL_SIZE_M   # 5888
DEM_HEIGHT_PX = GRID_ROWS * CELL_SIZE_M  # 4608
DEM_WEST_UTM = 333300.0
DEM_SOUTH_UTM = 3062200.0
DEM_EAST_UTM = DEM_WEST_UTM + DEM_WIDTH_PX    # 339188.0
DEM_NORTH_UTM = DEM_SOUTH_UTM + DEM_HEIGHT_PX # 3066808.0

COPERNICUS_GLO30_URL = (
    "https://copernicus-dem-30m.s3.amazonaws.com/"
    "Copernicus_DSM_COG_10_N27_00_E085_00_DEM/"
    "Copernicus_DSM_COG_10_N27_00_E085_00_DEM.tif"
)


def _sample_dem(dem: np.ndarray, easting_m: float, northing_m: float) -> float:
    col = int(round(easting_m - DEM_WEST_UTM))
    row = int(round(DEM_NORTH_UTM - northing_m))
    col = max(0, min(DEM_WIDTH_PX - 1, col))
    row = max(0, min(DEM_HEIGHT_PX - 1, row))
    val = float(dem[row, col])
    return val if np.isfinite(val) else ORIGIN_ELEV_M


def _coords_to_ue5(coords: Iterable[Tuple[float, ...]], dem: np.ndarray) -> List[List[float]]:
    out: List[List[float]] = []
    for c in coords:
        e_m, n_m = float(c[0]), float(c[1])
        z_m = _sample_dem(dem, e_m, n_m)
        ue = utm_to_ue5(e_m, n_m, z_m)
        out.append([ue.x_cm, ue.y_cm, ue.z_cm])
    return out


def _clean_prop(val: Any) -> Any:
    if val is None:
        return None
    if isinstance(val, float) and np.isnan(val):
        return None
    if isinstance(val, (list, tuple)):
        return [str(v) for v in val]
    if isinstance(val, (int, float, bool, str)):
        return val
    return str(val)


def fetch_and_project_dem(out_dir: Path) -> Tuple[np.ndarray, Dict[str, Any]]:
    """Fetch Copernicus GLO-30 COG window, reproject to EPSG:32645 (1 m/px), and export TIF + PNG/R16."""
    from PIL import Image

    dem_tif = out_dir / "ktm_phase1_dem_utm45n.tif"
    hm_png = out_dir / "ktm_phase1_heightmap.png"
    hm_r16 = out_dir / "ktm_phase1_heightmap.r16"
    hm_meta = out_dir / "ktm_phase1_heightmap_meta.json"

    dst_transform = from_origin(DEM_WEST_UTM, DEM_NORTH_UTM, 1.0, 1.0)
    dst_arr = np.empty((DEM_HEIGHT_PX, DEM_WIDTH_PX), dtype=np.float32)

    print(f"[DEM] Reading Copernicus GLO-30 window from {COPERNICUS_GLO30_URL} ...")
    with rasterio.open(COPERNICUS_GLO30_URL) as src:
        # Buffer slightly in WGS84 so bilinear edges have full coverage
        win = from_bounds(85.300, 27.665, 85.380, 27.725, src.transform)
        src_data = src.read(1, window=win)
        src_transform = src.window_transform(win)
        reproject(
            source=src_data,
            destination=dst_arr,
            src_transform=src_transform,
            src_crs=src.crs,
            dst_transform=dst_transform,
            dst_crs=UTM_EPSG,
            resampling=Resampling.bilinear,
        )

    profile = {
        "driver": "GTiff",
        "height": DEM_HEIGHT_PX,
        "width": DEM_WIDTH_PX,
        "count": 1,
        "dtype": "float32",
        "crs": UTM_EPSG,
        "transform": dst_transform,
        "compress": "deflate",
        "nodata": -9999.0,
    }
    with rasterio.open(dem_tif, "w", **profile) as dst:
        dst.write(dst_arr, 1)

    min_elev = float(np.nanmin(dst_arr))
    max_elev = float(np.nanmax(dst_arr))
    elev_range = max(1.0, max_elev - min_elev)

    # Normalize to uint16 [0..65535] for UE5 Landscape heightmap
    norm = np.clip((dst_arr - min_elev) / elev_range, 0.0, 1.0)
    u16 = np.round(norm * 65535.0).astype(np.uint16)
    u16_le = u16.astype("<u2")
    Image.frombytes("I;16", (DEM_WIDTH_PX, DEM_HEIGHT_PX), u16_le.tobytes()).save(hm_png)
    u16_le.tofile(hm_r16)

    # UE5 Landscape Z scale: default 100.0 spans 512 m (-256 m .. +256 m).
    # Desired span in cm = elev_range * 100.0 -> z_scale = (elev_range * 100.0) / 51200.0 * 100.0
    z_scale_ue5 = round((elev_range / 512.0) * 100.0, 6)
    center_utm_e = DEM_WEST_UTM + DEM_WIDTH_PX * 0.5
    center_utm_n = DEM_SOUTH_UTM + DEM_HEIGHT_PX * 0.5
    center_elev = 0.5 * (min_elev + max_elev)
    center_ue5 = utm_to_ue5(center_utm_e, center_utm_n, center_elev)

    meta = {
        "crs": UTM_EPSG,
        "source_url": COPERNICUS_GLO30_URL,
        "width_px": DEM_WIDTH_PX,
        "height_px": DEM_HEIGHT_PX,
        "pixel_size_m": 1.0,
        "grid_cols": GRID_COLS,
        "grid_rows": GRID_ROWS,
        "cell_size_m": CELL_SIZE_M,
        "utm_bounds_m": {
            "west": DEM_WEST_UTM,
            "south": DEM_SOUTH_UTM,
            "east": DEM_EAST_UTM,
            "north": DEM_NORTH_UTM,
        },
        "min_elev_m": round(min_elev, 3),
        "max_elev_m": round(max_elev, 3),
        "mean_elev_m": round(float(np.nanmean(dst_arr)), 3),
        "ue5_z_scale_pct": z_scale_ue5,
        "ue5_center_cm": {"x": center_ue5.x_cm, "y": center_ue5.y_cm, "z": center_ue5.z_cm},
    }
    hm_meta.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[DEM] Exported {dem_tif.name} ({DEM_WIDTH_PX}x{DEM_HEIGHT_PX}), elev {min_elev:.2f}..{max_elev:.2f} m")
    return dst_arr, meta


def _fetch_osm_layer(tags: Dict[str, Any], label: str) -> gpd.GeoDataFrame:
    print(f"[OSM] Fetching {label} over bbox {BBOX_WSEN} ...")
    gdf = ox.features_from_bbox(BBOX_WSEN, tags=tags)
    if gdf.empty:
        return gdf
    gdf = gdf.to_crs(UTM_EPSG)
    clip_poly = box(DEM_WEST_UTM, DEM_SOUTH_UTM, DEM_EAST_UTM, DEM_NORTH_UTM)
    gdf = gdf[gdf.geometry.notnull()].copy()
    gdf["geometry"] = gdf.geometry.intersection(clip_poly)
    gdf = gdf[~gdf.geometry.is_empty].copy()
    return gdf


def export_roads(out_dir: Path, dem: np.ndarray) -> Dict[str, Any]:
    gdf = _fetch_osm_layer({"highway": True}, "roads & bridges")
    roads: List[Dict[str, Any]] = []
    bridge_count = 0

    for idx, row in gdf.iterrows():
        geom = row.geometry
        lines: List[LineString] = []
        if isinstance(geom, LineString):
            lines = [geom]
        elif isinstance(geom, MultiLineString):
            lines = list(geom.geoms)
        else:
            continue

        is_bridge = str(_clean_prop(row.get("bridge")) or "").lower() in {"yes", "viaduct", "arch", "1", "true"}
        if is_bridge:
            bridge_count += 1

        osm_id = str(idx[1]) if isinstance(idx, tuple) and len(idx) > 1 else str(idx)
        for part_i, line in enumerate(lines):
            if len(line.coords) < 2:
                continue
            roads.append({
                "id": f"road_{osm_id}_{part_i}",
                "osm_id": osm_id,
                "name": _clean_prop(row.get("name")),
                "name_ne": _clean_prop(row.get("name:ne")),
                "highway": _clean_prop(row.get("highway")),
                "bridge": is_bridge,
                "lanes": _clean_prop(row.get("lanes")),
                "oneway": _clean_prop(row.get("oneway")),
                "layer": _clean_prop(row.get("layer")),
                "surface": _clean_prop(row.get("surface")),
                "length_m": round(float(line.length), 2),
                "points_ue5_cm": _coords_to_ue5(line.coords, dem),
            })

    payload = {
        "schema_version": "1.0.0",
        "crs": UTM_EPSG,
        "origin_utm": {"e": ORIGIN_UTM_E_M, "n": ORIGIN_UTM_N_M, "elev_m": ORIGIN_ELEV_M},
        "traffic_rule": "LHT",
        "road_count": len(roads),
        "bridge_count": bridge_count,
        "roads": roads,
    }
    out_path = out_dir / "ktm_phase1_roads_ue5.json"
    out_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"[OSM] Exported {len(roads)} road splines ({bridge_count} bridge features) -> {out_path.name}")
    return {"road_count": len(roads), "bridge_count": bridge_count}


def _poly_rings_ue5(geom: Any, dem: np.ndarray) -> List[List[List[float]]]:
    polys: List[Polygon] = []
    if isinstance(geom, Polygon):
        polys = [geom]
    elif isinstance(geom, MultiPolygon):
        polys = list(geom.geoms)
    return [_coords_to_ue5(p.exterior.coords, dem) for p in polys if len(p.exterior.coords) >= 3]


def export_rivers_parks_aeroway(out_dir: Path, dem: np.ndarray) -> Dict[str, Any]:
    water_gdf = _fetch_osm_layer({"waterway": True, "natural": ["water"]}, "rivers & waterbodies")
    parks_gdf = _fetch_osm_layer(
        {
            "leisure": ["park", "stadium", "pitch", "garden"],
            "landuse": ["grass", "forest", "recreation_ground", "meadow"],
            "aeroway": ["aerodrome", "runway", "taxiway", "apron"],
        },
        "parks, stadium & TIA aeroway",
    )

    waterways: List[Dict[str, Any]] = []
    for idx, row in water_gdf.iterrows():
        osm_id = str(idx[1]) if isinstance(idx, tuple) and len(idx) > 1 else str(idx)
        geom = row.geometry
        entry: Dict[str, Any] = {
            "osm_id": osm_id,
            "name": _clean_prop(row.get("name")),
            "waterway": _clean_prop(row.get("waterway")),
            "natural": _clean_prop(row.get("natural")),
        }
        if isinstance(geom, (LineString, MultiLineString)):
            lines = [geom] if isinstance(geom, LineString) else list(geom.geoms)
            entry["geom_type"] = "line"
            entry["lines_ue5_cm"] = [_coords_to_ue5(l.coords, dem) for l in lines if len(l.coords) >= 2]
            if entry["lines_ue5_cm"]:
                waterways.append(entry)
        elif isinstance(geom, (Polygon, MultiPolygon)):
            entry["geom_type"] = "polygon"
            entry["polygons_ue5_cm"] = _poly_rings_ue5(geom, dem)
            if entry["polygons_ue5_cm"]:
                waterways.append(entry)

    parks_and_airfield: List[Dict[str, Any]] = []
    for idx, row in parks_gdf.iterrows():
        osm_id = str(idx[1]) if isinstance(idx, tuple) and len(idx) > 1 else str(idx)
        geom = row.geometry
        if isinstance(geom, (Polygon, MultiPolygon)):
            rings = _poly_rings_ue5(geom, dem)
            if not rings:
                continue
            parks_and_airfield.append({
                "osm_id": osm_id,
                "name": _clean_prop(row.get("name")),
                "leisure": _clean_prop(row.get("leisure")),
                "landuse": _clean_prop(row.get("landuse")),
                "aeroway": _clean_prop(row.get("aeroway")),
                "ref": _clean_prop(row.get("ref")),
                "area_m2": round(float(geom.area), 1),
                "polygons_ue5_cm": rings,
            })
        elif isinstance(geom, (LineString, MultiLineString)) and row.get("aeroway") is not None:
            lines = [geom] if isinstance(geom, LineString) else list(geom.geoms)
            parks_and_airfield.append({
                "osm_id": osm_id,
                "name": _clean_prop(row.get("name")),
                "aeroway": _clean_prop(row.get("aeroway")),
                "ref": _clean_prop(row.get("ref")),
                "width": _clean_prop(row.get("width")),
                "lines_ue5_cm": [_coords_to_ue5(l.coords, dem) for l in lines if len(l.coords) >= 2],
            })

    payload = {
        "schema_version": "1.0.0",
        "crs": UTM_EPSG,
        "waterway_count": len(waterways),
        "park_airfield_count": len(parks_and_airfield),
        "waterways": waterways,
        "parks_and_airfield": parks_and_airfield,
    }
    out_path = out_dir / "ktm_phase1_rivers_parks_ue5.json"
    out_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"[OSM] Exported {len(waterways)} waterways & {len(parks_and_airfield)} parks/airfield -> {out_path.name}")
    return {"waterway_count": len(waterways), "park_airfield_count": len(parks_and_airfield)}


def export_buildings(out_dir: Path, dem: np.ndarray) -> Dict[str, Any]:
    gdf = _fetch_osm_layer({"building": True}, "building footprints")
    buildings: List[Dict[str, Any]] = []

    for idx, row in gdf.iterrows():
        osm_id = str(idx[1]) if isinstance(idx, tuple) and len(idx) > 1 else str(idx)
        geom = row.geometry
        rings = _poly_rings_ue5(geom, dem)
        if not rings:
            continue

        raw_h = _clean_prop(row.get("height"))
        raw_lvl = _clean_prop(row.get("building:levels"))
        height_m: Optional[float] = None
        precision = "APPROXIMATE"
        if raw_h:
            try:
                height_m = float(str(raw_h).lower().replace("m", "").strip().split()[0])
                precision = "OSM_TAG"
            except ValueError:
                height_m = None
        if height_m is None and raw_lvl:
            try:
                height_m = float(str(raw_lvl).split(";")[0]) * 3.2
            except ValueError:
                height_m = None
        if height_m is None:
            height_m = 9.6

        centroid = geom.centroid
        base_z_m = _sample_dem(dem, centroid.x, centroid.y)
        c_ue5 = utm_to_ue5(centroid.x, centroid.y, base_z_m)
        buildings.append({
            "osm_id": osm_id,
            "name": _clean_prop(row.get("name")),
            "building": _clean_prop(row.get("building")),
            "levels": raw_lvl,
            "height_m": round(height_m, 2),
            "height_precision": precision,
            "area_m2": round(float(geom.area), 1),
            "centroid_ue5_cm": [c_ue5.x_cm, c_ue5.y_cm, c_ue5.z_cm],
            "polygons_ue5_cm": rings,
        })

    payload = {
        "schema_version": "1.0.0",
        "crs": UTM_EPSG,
        "building_count": len(buildings),
        "buildings": buildings,
    }
    out_path = out_dir / "ktm_phase1_buildings_ue5.json"
    out_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"[OSM] Exported {len(buildings)} buildings -> {out_path.name}")
    return {"building_count": len(buildings)}


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def update_manifest(out_dir: Path, dem_meta: Dict[str, Any], stats: Dict[str, Any]) -> None:
    manifest_path = out_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    artifacts = [
        "ktm_phase1_dem_utm45n.tif",
        "ktm_phase1_heightmap.png",
        "ktm_phase1_heightmap.r16",
        "ktm_phase1_heightmap_meta.json",
        "ktm_phase1_roads_ue5.json",
        "ktm_phase1_rivers_parks_ue5.json",
        "ktm_phase1_buildings_ue5.json",
    ]
    manifest["generated_utc"] = now
    manifest["datasets"] = [
        {
            "id": "copernicus_glo30_ktm_phase1",
            "name": "Copernicus DEM GLO-30 (N27 E085)",
            "source_url": COPERNICUS_GLO30_URL,
            "license": "Copernicus DEM License (Free & Open)",
            "download_utc": now,
            "crs": UTM_EPSG,
            "summary": dem_meta,
        },
        {
            "id": "osm_kll_ktm_phase1",
            "name": "OpenStreetMap / Kathmandu Living Labs Vector Extract",
            "source_url": "https://overpass-api.de/api/interpreter",
            "bbox_swne": list(BBOX_SWNE),
            "license": "ODbL 1.0",
            "download_utc": now,
            "crs": UTM_EPSG,
            "summary": stats,
        },
    ]
    manifest["files"] = {
        name: {
            "bytes": (out_dir / name).stat().st_size,
            "sha256": _sha256(out_dir / name),
        }
        for name in artifacts
        if (out_dir / name).exists()
    }
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Download & project Kathmandu Phase 1 OSM + Copernicus DEM.")
    parser.add_argument("--out-dir", type=Path, default=ROOT / "gis_data")
    args = parser.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    ox.settings.use_cache = True
    ox.settings.cache_folder = str(args.out_dir / "cache")
    ox.settings.timeout = 180

    dem, dem_meta = fetch_and_project_dem(args.out_dir)
    stats: Dict[str, Any] = {}
    stats.update(export_roads(args.out_dir, dem))
    stats.update(export_rivers_parks_aeroway(args.out_dir, dem))
    stats.update(export_buildings(args.out_dir, dem))
    update_manifest(args.out_dir, dem_meta, stats)
    print("DONE: Part 3A GIS ingestion & EPSG:32645 projection complete.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
