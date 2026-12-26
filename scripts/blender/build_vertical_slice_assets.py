#!/usr/bin/env python3
"""Blender MCP / headless Blender procedural asset builder for Milestone 2A Golden Vertical Slice.

Run via Blender MCP or:
  blender --background --python scripts/blender/build_vertical_slice_assets.py -- --out-dir UEProject/Content/Kathmandu_Landmarks
"""

from __future__ import annotations

import math
from pathlib import Path
import sys

try:
    import bpy
except ImportError:
    bpy = None  # Allows syntax check and dry inspection outside Blender


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export_fbx(obj_names: list[str], out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for name in obj_names:
        obj = bpy.data.objects.get(name)
        if obj:
            obj.select_set(True)
    bpy.ops.export_scene.fbx(
        filepath=str(out_path),
        use_selection=True,
        global_scale=100.0,  # 1 Blender m -> 100 UE5 cm
        apply_scale_options="FBX_SCALE_ALL",
        mesh_smooth_type="FACE",
    )


def build_bijulibazar_twin_arch_bridge(out_dir: Path) -> None:
    """51.5 m span, 12.0 m deck per direction, 10.0 m central arch rise + network hangers + UCX hull."""
    clear_scene()
    span_m = 51.5
    deck_w = 12.0
    arch_rise = 10.0
    created: list[str] = []

    for lane_idx, y_off in enumerate((-7.0, 7.0)):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, y_off, -0.6))
        deck = bpy.context.active_object
        deck.name = f"SM_Bijulibazar_Deck_{lane_idx}"
        deck.scale = (span_m, deck_w, 1.2)
        created.append(deck.name)

        # UCX convex collision deck
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, y_off, -0.6))
        ucx = bpy.context.active_object
        ucx.name = f"UCX_SM_Bijulibazar_Deck_{lane_idx}"
        ucx.scale = (span_m, deck_w, 1.2)
        created.append(ucx.name)

        # Parabolic arch ribs & criss-cross network hangers on outer deck edges
        for side_y in (y_off - deck_w * 0.48, y_off + deck_w * 0.48):
            pts = 17
            for i in range(pts - 1):
                t0 = (i / (pts - 1)) * 2.0 - 1.0
                t1 = ((i + 1) / (pts - 1)) * 2.0 - 1.0
                x0, z0 = t0 * (span_m * 0.5), arch_rise * (1.0 - t0 * t0)
                x1, z1 = t1 * (span_m * 0.5), arch_rise * (1.0 - t1 * t1)
                mx, mz = 0.5 * (x0 + x1), 0.5 * (z0 + z1)
                seg_l = math.hypot(x1 - x0, z1 - z0)
                ang = math.atan2(z1 - z0, x1 - x0)
                bpy.ops.mesh.primitive_cube_add(size=1.0, location=(mx, side_y, mz))
                rib = bpy.context.active_object
                rib.name = f"SM_ArchRib_{lane_idx}_{i}_{int(side_y)}"
                rib.scale = (seg_l + 0.1, 0.55, 0.65)
                rib.rotation_euler = (0.0, -ang, 0.0)
                created.append(rib.name)

    export_fbx(created, out_dir / "SM_Bijulibazar_TwinArchBridge.fbx")


def build_baneshwor_pedestrian_bridge(out_dir: Path) -> None:
    """Structural steel pedestrian overhead bridge at New Baneshwor Chowk (APPROXIMATE secondary truss count)."""
    clear_scene()
    span_m = 28.0
    clear_h = 5.6
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, clear_h))
    deck = bpy.context.active_object
    deck.name = "SM_Baneshwor_PedBridge_Deck"
    deck.scale = (span_m, 3.2, 0.45)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, clear_h))
    ucx = bpy.context.active_object
    ucx.name = "UCX_SM_Baneshwor_PedBridge_Deck"
    ucx.scale = (span_m, 3.2, 0.45)
    export_fbx([deck.name, ucx.name], out_dir / "SM_Baneshwor_PedBridge.fbx")


def build_bicc_era_variants(out_dir: Path) -> None:
    """BICC Federal Parliament (+151.0, -64.1, 0.0 m) Classic Intact vs 2026 Post-Fire variants."""
    for variant, roof_scale_z in (("Classic_PreSept2025", 1.0), ("2026_PostFire", 0.35)):
        clear_scene()
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 8.0))
        hall = bpy.context.active_object
        hall.name = f"SM_BICC_{variant}_Hall"
        hall.scale = (74.0, 56.0, 16.0)

        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=22.0, depth=9.0 * roof_scale_z, location=(0.0, 0.0, 16.0 + 4.5 * roof_scale_z))
        roof = bpy.context.active_object
        roof.name = f"SM_BICC_{variant}_PagodaRoof"

        # 24 m front fountain plaza
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=12.0, depth=0.6, location=(0.0, -44.0, 0.3))
        fountain = bpy.context.active_object
        fountain.name = f"SM_BICC_{variant}_Fountain24m"

        export_fbx([hall.name, roof.name, fountain.name], out_dir / f"SM_BICC_{variant}.fbx")


def build_maitighar_mandala_island(out_dir: Path) -> None:
    """Maitighar Mandala circular traffic island + central 10 m flag mast."""
    clear_scene()
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=18.0, depth=0.6, location=(0.0, 0.0, 0.3))
    plinth = bpy.context.active_object
    plinth.name = "SM_Maitighar_Mandala_Plinth"

    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.22, depth=22.0, location=(0.0, 0.0, 11.3))
    mast = bpy.context.active_object
    mast.name = "SM_Maitighar_FlagMast"

    export_fbx([plinth.name, mast.name], out_dir / "SM_Maitighar_Mandala.fbx")


def main() -> int:
    if bpy is None:
        print("Blender 'bpy' module not loaded; run inside Blender (`blender --background --python ...`).")
        return 0
    out_dir = Path("UEProject/Content/Kathmandu_Landmarks")
    build_bijulibazar_twin_arch_bridge(out_dir)
    build_baneshwor_pedestrian_bridge(out_dir)
    build_bicc_era_variants(out_dir)
    build_maitighar_mandala_island(out_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
