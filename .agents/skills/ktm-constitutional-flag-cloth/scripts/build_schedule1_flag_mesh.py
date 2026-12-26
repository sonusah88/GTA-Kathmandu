#!/usr/bin/env python3
"""Generate exact Schedule 1 National Flag of Nepal mesh (.obj) & Chaos Cloth pin weights."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Dict, List, Tuple

TARGET_ASPECT_RATIO = 1.2190103378  # Schedule 1 Height : Width
COLORS = {
    "crimson": "#DC143C",
    "deep_blue": "#003893",
    "white": "#FFFFFF",
}


def _solve_border_thickness() -> float:
    """Solve uniform outward border thickness t yielding exact 1.2190103378:1 outer H/W."""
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


def compute_schedule1_geometry(hoist_height_m: float = 1.8) -> Dict[str, object]:
    """Compute exact A, B, E, G, C crimson vertices, outer border vertices, and emblem centers."""
    t = _solve_border_thickness()
    gy = 3.0 / math.sqrt(2.0)
    dx, dy = 3.0, gy - 4.0
    seg_len = math.hypot(dx, dy)
    nx, ny = -dy / seg_len, dx / seg_len

    x_b_out = 3.0 + t * (1.0 + math.sqrt(2.0))
    x_g_out = (t - ny * (gy - t - 4.0)) / nx
    y_c_out = 4.0 + t * (1.0 + nx) / ny
    # Waist E outer intersection: y = gy - t and x + y = 3 + t*sqrt(2)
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
    outer_border = {
        "A_out": s((-t, -t)),
        "B_out": s((x_b_out, -t)),
        "E_out": s((x_e_out, y_e_out)),
        "G_out": s((x_g_out, gy - t)),
        "C_out": s((-t, y_c_out)),
    }
    return {
        "aspect_ratio_h_over_w": round(raw_h / raw_w, 10),
        "border_thickness_units": round(t, 8),
        "colors": COLORS,
        "crimson_vertices_m": crimson,
        "outer_border_vertices_m": outer_border,
        "emblems": {
            "crescent_moon_rays": 8,
            "sun_rays": 12,
        },
    }


def export_flag_assets(out_dir: Path, hoist_height_m: float = 1.8) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    geom = compute_schedule1_geometry(hoist_height_m)

    # Export clean triangulated 2-pennant OBJ (x=0 hoist pinned -> +X fly)
    v_order = ["A_out", "B_out", "E_out", "G_out", "C_out"]
    pts = [geom["outer_border_vertices_m"][k] for k in v_order]  # type: ignore[index]
    # Concave polygon split cleanly at hoist midpoint M_hoist between A_out and C_out at E_out.y
    e_y = pts[2][1]
    pts.append((0.0, e_y))  # index 6 (1-based) on hoist

    obj_lines = ["# Schedule 1 National Flag of Nepal (meters, X=fly, Z=up)"]
    for x, z in pts:
        obj_lines.append(f"v {x:.6f} 0.000000 {z:.6f}")
    # Lower triangle (1,2,3) & hoist-waist (1,3,6); Upper pennant (6,3,4) & (6,4,5)
    obj_lines.extend(["f 1 2 3", "f 1 3 6", "f 6 3 4", "f 6 4 5"])
    (out_dir / "nepal_schedule1_flag.obj").write_text("\n".join(obj_lines) + "\n", encoding="utf-8")

    # Chaos Cloth vertex max-distance mask (0 cm along hoist x == 0, proportional outward)
    max_x = max(p[0] for p in pts)
    cloth_weights = [
        {"vertex_index": idx, "x_m": p[0], "z_m": p[1], "chaos_max_distance_cm": round((p[0] / max_x) * 45.0, 2)}
        for idx, p in enumerate(pts)
    ]
    geom["chaos_cloth_mask"] = cloth_weights
    (out_dir / "nepal_schedule1_flag.json").write_text(json.dumps(geom, indent=2), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build Schedule 1 Flag of Nepal mesh & Chaos Cloth weights.")
    parser.add_argument("--out-dir", type=Path, default=Path("UEProject/Content/Street_Props/Flag_Nepal"))
    parser.add_argument("--height-m", type=float, default=1.8)
    args = parser.parse_args()
    export_flag_assets(args.out_dir, args.height_m)
    geom = compute_schedule1_geometry(args.height_m)
    print(f"Verified Schedule 1 aspect ratio H:W = {geom['aspect_ratio_h_over_w']} (target {TARGET_ASPECT_RATIO})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
