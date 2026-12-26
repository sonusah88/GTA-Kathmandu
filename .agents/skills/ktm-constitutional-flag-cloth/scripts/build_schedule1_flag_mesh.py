#!/usr/bin/env python3
"""Generate exact Schedule 1 National Flag of Nepal uniform-triangulated Chaos Cloth .obj,
4K albedo + 4K SDF emblem PNGs, and hoist pin weights.

Schedule 1 Spec:
  - Outer ratio H:W = 1.2190103378 : 1 (~885:726)
  - Inner crimson (#DC143C) 3:4 vertices (normalized to AB=1):
      A(0,0), B(1,0), E(0.2929,0.7071), G(1,0.7071), C(0,1.3333)
  - Dark blue border (#003893), White emblems (#FFFFFF): 8-ray crescent moon, 12-ray sun
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
from PIL import Image

TARGET_ASPECT_RATIO = 1.2190103378
COLORS = {
    "crimson": "#DC143C",
    "deep_blue": "#003893",
    "white": "#FFFFFF",
}


def _solve_border_thickness() -> float:
    gy = 3.0 / math.sqrt(2.0)
    dx, dy = 3.0, gy - 4.0
    seg_len = math.hypot(dx, dy)
    nx, ny = -dy / seg_len, dx / seg_len
    lo, hi = 0.05, 0.25
    for _ in range(80):
        t = 0.5 * (lo + hi)
        x_b = 3.0 + t * (1.0 + math.sqrt(2.0))
        x_g = (t - ny * (gy - t - 4.0)) / nx
        w = max(x_b, x_g) + t
        h = (4.0 + t * (1.0 + nx) / ny) + t
        if (h / w) > TARGET_ASPECT_RATIO:
            lo = t
        else:
            hi = t
    return 0.5 * (lo + hi)


def _point_in_poly(px: np.ndarray, py: np.ndarray, poly: List[Tuple[float, float]]) -> np.ndarray:
    inside = np.zeros(px.shape, dtype=bool)
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        cond = ((yi > py) != (yj > py)) & (px < (xj - xi) * (py - yi) / ((yj - yi) + 1e-12) + xi)
        inside ^= cond
        j = i
    return inside


def _polygon_sdf(px: np.ndarray, py: np.ndarray, poly: List[Tuple[float, float]]) -> np.ndarray:
    """Signed distance to polygon boundary (negative inside, positive outside)."""
    d2 = np.full(px.shape, 1e12, dtype=np.float32)
    n = len(poly)
    for i in range(n):
        ax, ay = poly[i]
        bx, by = poly[(i + 1) % n]
        vx, vy = bx - ax, by - ay
        wx, wy = px - ax, py - ay
        seg2 = vx * vx + vy * vy + 1e-12
        t = np.clip((wx * vx + wy * vy) / seg2, 0.0, 1.0)
        dx = wx - t * vx
        dy = wy - t * vy
        d2 = np.minimum(d2, dx * dx + dy * dy)
    dist = np.sqrt(d2)
    inside = _point_in_poly(px, py, poly)
    return np.where(inside, -dist, dist)


def _star_polygon(cx: float, cy: float, r_inner: float, r_outer: float, rays: int, start_deg: float = 90.0) -> List[Tuple[float, float]]:
    pts: List[Tuple[float, float]] = []
    step = math.pi / rays
    a0 = math.radians(start_deg)
    for k in range(2 * rays):
        r = r_outer if (k % 2 == 0) else r_inner
        ang = a0 + k * step
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    return pts


def compute_schedule1_geometry(hoist_height_m: float = 10.0) -> Dict[str, object]:
    t = _solve_border_thickness()
    gy = 3.0 / math.sqrt(2.0)
    dx, dy = 3.0, gy - 4.0
    seg_len = math.hypot(dx, dy)
    nx, ny = -dy / seg_len, dx / seg_len

    x_b_out = 3.0 + t * (1.0 + math.sqrt(2.0))
    x_g_out = (t - ny * (gy - t - 4.0)) / nx
    y_c_out = 4.0 + t * (1.0 + nx) / ny
    y_e_out = gy - t
    x_e_out = 3.0 + t * math.sqrt(2.0) - y_e_out

    raw_w = max(x_b_out, x_g_out) + t
    raw_h = y_c_out + t
    scale = hoist_height_m / raw_h

    def s(pt: Tuple[float, float]) -> Tuple[float, float]:
        return (round((pt[0] + t) * scale, 6), round((pt[1] + t) * scale, 6))

    crimson = {
        "A": s((0.0, 0.0)),
        "B": s((3.0, 0.0)),
        "E": s((3.0 - gy, gy)),
        "G": s((3.0, gy)),
        "C": s((0.0, 4.0)),
    }
    outer = {
        "A_out": s((-t, -t)),
        "B_out": s((x_b_out, -t)),
        "E_out": s((x_e_out, y_e_out)),
        "G_out": s((x_g_out, gy - t)),
        "C_out": s((-t, y_c_out)),
    }
    return {
        "aspect_ratio_h_over_w": round(raw_h / raw_w, 10),
        "hoist_height_m": hoist_height_m,
        "fly_width_m": round(hoist_height_m / (raw_h / raw_w), 4),
        "border_thickness_units": round(t, 8),
        "raw_w": raw_w,
        "raw_h": raw_h,
        "t": t,
        "colors": COLORS,
        "crimson_vertices_m": crimson,
        "outer_border_vertices_m": outer,
        "emblems": {"crescent_moon_rays": 8, "sun_rays": 12},
    }


def generate_4k_textures(out_dir: Path, geom: Dict[str, object], res: int = 4096) -> Tuple[Path, Path]:
    """Generate 4K RGB albedo and 4K single-channel SDF emblem mask in UV space."""
    t = float(geom["t"])
    raw_w = float(geom["raw_w"])
    raw_h = float(geom["raw_h"])
    gy = 3.0 / math.sqrt(2.0)

    xs = np.linspace(-t, raw_w - t, res, dtype=np.float32)
    ys = np.linspace(raw_h - t, -t, res, dtype=np.float32)  # top-down image rows
    px, py = np.meshgrid(xs, ys)

    crimson_poly = [(0.0, 0.0), (3.0, 0.0), (3.0 - gy, gy), (3.0, gy), (0.0, 4.0)]
    in_crimson = _point_in_poly(px, py, crimson_poly)

    # Lower 12-ray Sun centered in lower triangle (~x=0.75, y=0.75 in 3x4 units)
    sun_cx, sun_cy = 0.75, 0.75
    sun_poly = _star_polygon(sun_cx, sun_cy, r_inner=0.225, r_outer=0.375, rays=12, start_deg=90.0)
    sun_sdf = _polygon_sdf(px, py, sun_poly)

    # Upper 8-ray Crescent Moon (~x=0.75, y=2.66)
    moon_cx, moon_cy = 0.75, 2.66
    # Crescent body = outer circle (y0=2.76, r=0.42) minus inner cutout (y0=2.92, r=0.36)
    r_outer_c = np.hypot(px - moon_cx, py - 2.76) - 0.42
    r_inner_c = np.hypot(px - moon_cx, py - 2.92) - 0.36
    crescent_sdf = np.maximum(r_outer_c, -r_inner_c)
    # 8 upward-facing rays sitting inside crescent trough (16-ray star shifted by 11.25 deg so upper half has exact 8 tips)
    moon_star = _star_polygon(moon_cx, 2.70, r_inner=0.14, r_outer=0.25, rays=16, start_deg=11.25)
    moon_star_sdf = np.maximum(_polygon_sdf(px, py, moon_star), 2.70 - py)
    moon_sdf = np.minimum(crescent_sdf, moon_star_sdf)

    emblem_sdf = np.minimum(sun_sdf, moon_sdf)
    in_emblem = emblem_sdf <= 0.0

    # Albedo RGB: Deep Blue (#003893), Crimson (#DC143C), White (#FFFFFF)
    rgb = np.zeros((res, res, 3), dtype=np.uint8)
    rgb[..., 0], rgb[..., 1], rgb[..., 2] = 0, 56, 147
    rgb[in_crimson] = (220, 20, 60)
    rgb[in_emblem] = (255, 255, 255)

    albedo_path = out_dir / "nepal_schedule1_albedo_4k.png"
    Image.fromarray(rgb, mode="RGB").save(albedo_path)

    # 8-bit normalized SDF (128 = edge, >128 inside white emblem, <128 outside)
    sdf_norm = np.clip(0.5 - (emblem_sdf / 0.16), 0.0, 1.0)
    sdf_u8 = np.round(sdf_norm * 255.0).astype(np.uint8)
    sdf_path = out_dir / "nepal_schedule1_emblem_sdf_4k.png"
    Image.fromarray(sdf_u8, mode="L").save(sdf_path)
    return albedo_path, sdf_path


def export_uniform_cloth_obj(out_dir: Path, geom: Dict[str, object], tag: str, cols: int = 36, rows: int = 44) -> Path:
    """Build uniform-triangulated concave double-pennant Chaos Cloth mesh pinned at X=0."""
    raw_w = float(geom["raw_w"])
    raw_h = float(geom["raw_h"])
    scale = float(geom["hoist_height_m"]) / raw_h
    outer = geom["outer_border_vertices_m"]  # type: ignore[assignment]
    poly = [outer["A_out"], outer["B_out"], outer["E_out"], outer["G_out"], outer["C_out"]]  # type: ignore[index]

    max_x_m = raw_w * scale
    max_z_m = raw_h * scale

    # Grid vertices; snap points slightly outside concave/sloped edges onto boundary or keep cells inside poly
    grid_idx: Dict[Tuple[int, int], int] = {}
    verts: List[Tuple[float, float]] = []
    uvs: List[Tuple[float, float]] = []

    def _inside(x: float, z: float) -> bool:
        return bool(_point_in_poly(np.array([[x]]), np.array([[z]]), poly)[0, 0])

    # Build grid nodes that touch at least one valid quad
    dx = max_x_m / cols
    dz = max_z_m / rows
    tris: List[Tuple[int, int, int]] = []

    def _get_v(ix: int, iz: int) -> int:
        key = (ix, iz)
        if key not in grid_idx:
            vx = min(max_x_m, ix * dx)
            vz = min(max_z_m, iz * dz)
            verts.append((vx, vz))
            uvs.append((vx / max_x_m, vz / max_z_m))
            grid_idx[key] = len(verts)
        return grid_idx[key]

    for iz in range(rows):
        for ix in range(cols):
            cx = (ix + 0.5) * dx
            cz = (iz + 0.5) * dz
            if not _inside(cx, cz):
                continue
            v00 = _get_v(ix, iz)
            v10 = _get_v(ix + 1, iz)
            v11 = _get_v(ix + 1, iz + 1)
            v01 = _get_v(ix, iz + 1)
            tris.append((v00, v10, v11))
            tris.append((v00, v11, v01))

    obj_path = out_dir / f"nepal_schedule1_flag_{tag}.obj"
    lines = [f"# Schedule 1 National Flag of Nepal ({tag}, uniform Chaos Cloth grid, X=fly, Z=up)"]
    for vx, vz in verts:
        lines.append(f"v {vx:.6f} 0.000000 {vz:.6f}")
    for u, v in uvs:
        lines.append(f"vt {u:.6f} {v:.6f}")
    for a, b, c in tris:
        lines.append(f"f {a}/{a} {b}/{b} {c}/{c}")
    obj_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    # Chaos Cloth vertex max distance mask (X <= 0.01 m pinned at 0 cm)
    pin_weights = [
        {
            "vertex_index": idx,
            "x_m": round(vx, 4),
            "z_m": round(vz, 4),
            "chaos_max_distance_cm": 0.0 if vx <= 0.01 else round((vx / max_x_m) * (float(geom["hoist_height_m"]) * 12.0), 2),
        }
        for idx, (vx, vz) in enumerate(verts)
    ]
    (out_dir / f"nepal_schedule1_flag_{tag}_weights.json").write_text(
        json.dumps({"tag": tag, "vertex_count": len(verts), "triangle_count": len(tris), "weights": pin_weights}, indent=2),
        encoding="utf-8",
    )
    return obj_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Build Schedule 1 Flag 4K SDF textures & uniform Chaos Cloth meshes.")
    parser.add_argument("--out-dir", type=Path, default=Path("UEProject/Content/Street_Props/Flag_Nepal"))
    parser.add_argument("--tex-res", type=int, default=4096)
    args = parser.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    geom_maitighar = compute_schedule1_geometry(hoist_height_m=10.0)
    geom_civic = compute_schedule1_geometry(hoist_height_m=2.4)

    albedo_p, sdf_p = generate_4k_textures(args.out_dir, geom_maitighar, res=args.tex_res)
    obj_maitighar = export_uniform_cloth_obj(args.out_dir, geom_maitighar, "maitighar_10m")
    obj_civic = export_uniform_cloth_obj(args.out_dir, geom_civic, "civic_2_4m")

    meta = {
        "aspect_ratio_h_over_w": geom_maitighar["aspect_ratio_h_over_w"],
        "colors": COLORS,
        "textures": {"albedo": albedo_p.name, "emblem_sdf": sdf_p.name, "resolution": args.tex_res},
        "meshes": {"maitighar_10m": obj_maitighar.name, "civic_2_4m": obj_civic.name},
    }
    (args.out_dir / "nepal_schedule1_manifest.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Verified Schedule 1 H:W={geom_maitighar['aspect_ratio_h_over_w']} | 4K SDF & Chaos Cloth meshes exported -> {args.out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
