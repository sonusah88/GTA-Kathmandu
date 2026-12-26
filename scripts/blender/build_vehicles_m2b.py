#!/usr/bin/env python3
"""Blender MCP / headless Blender Chaos Vehicle & wheel bone rig generator (Milestone 2B)."""

from __future__ import annotations

import json
from pathlib import Path

try:
    import bpy
except ImportError:
    bpy = None

ROOT = Path(__file__).resolve().parents[2]
SPECS_JSON = ROOT / ".agents" / "skills" / "ktm-vehicle-physics-engineer" / "references" / "vehicle_specs.json"


def build_vehicle_proxy_rig(spec: dict, out_dir: Path) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    dims = spec["dimensions_mm"]
    l_m, w_m, h_m = dims["length"] / 1000.0, dims["width"] / 1000.0, dims["height"] / 1000.0

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, h_m * 0.55))
    body = bpy.context.active_object
    body.name = f"SK_{spec['id']}_Body"
    body.scale = (l_m, w_m, h_m * 0.72)

    wb = float(spec["wheelbase_m"])
    half_wb = wb * 0.5
    half_track = w_m * 0.44
    wheels = int(spec["wheels"])

    wheel_coords = (
        [(half_wb, 0.0, 0.34), (-half_wb, -half_track, 0.36), (-half_wb, half_track, 0.36)]
        if wheels == 3
        else [
            (half_wb, -half_track, 0.38),
            (half_wb, half_track, 0.38),
            (-half_wb, -half_track, 0.38),
            (-half_wb, half_track, 0.38),
        ]
    )

    objs = [body]
    for idx, (wx, wy, wz) in enumerate(wheel_coords):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=wz, depth=0.24, location=(wx, wy, wz), rotation=(1.5708, 0.0, 0.0))
        w_obj = bpy.context.active_object
        w_obj.name = f"Wheel_{idx}"
        objs.append(w_obj)

    out_dir.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.fbx(
        filepath=str(out_dir / f"SK_{spec['id']}.fbx"),
        use_selection=True,
        global_scale=100.0,
        apply_scale_options="FBX_SCALE_ALL",
    )


def main() -> int:
    if bpy is None:
        print("Blender 'bpy' unavailable; run via Blender MCP or blender --background --python.")
        return 0
    specs = json.loads(SPECS_JSON.read_text(encoding="utf-8"))["vehicles"]
    out_dir = ROOT / "UEProject" / "Content" / "Vehicles"
    for sp in specs:
        if "dimensions_mm" in sp:
            build_vehicle_proxy_rig(sp, out_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
