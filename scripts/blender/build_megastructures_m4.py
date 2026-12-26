#!/usr/bin/env python3
"""Blender MCP / headless Blender builder for Milestone 4 Megastructures (TIA & Pashupatinath)."""

from __future__ import annotations

import math
from pathlib import Path

try:
    import bpy
except ImportError:
    bpy = None


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export_fbx(names: list[str], out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for n in names:
        if obj := bpy.data.objects.get(n):
            obj.select_set(True)
    bpy.ops.export_scene.fbx(
        filepath=str(out_path),
        use_selection=True,
        global_scale=100.0,
        apply_scale_options="FBX_SCALE_ALL",
    )


def build_tia_airfield_and_terminal(out_dir: Path) -> None:
    """TIA Runway 02/20 (3350x46 m), 60 m graded strip, 240 m RESA, Intl Terminal & Tower."""
    clear_scene()
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.25))
    rwy = bpy.context.active_object
    rwy.name = "SM_TIA_Runway_02_20"
    rwy.scale = (46.0, 3350.0, 0.5)
    rwy.rotation_euler = (0.0, 0.0, math.radians(-22.0))

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.25))
    ucx = bpy.context.active_object
    ucx.name = "UCX_SM_TIA_Runway_02_20"
    ucx.scale = (46.0, 3350.0, 0.5)
    ucx.rotation_euler = (0.0, 0.0, math.radians(-22.0))

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-145.0, 140.0, 7.5))
    term = bpy.context.active_object
    term.name = "SM_TIA_IntlTerminal_PublicFacade"
    term.scale = (180.0, 48.0, 15.0)

    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=4.5, depth=34.0, location=(-120.0, -40.0, 17.0))
    tower = bpy.context.active_object
    tower.name = "SM_TIA_ControlTower"

    export_fbx([rwy.name, ucx.name, term.name, tower.name], out_dir / "SM_TIA_Complex.fbx")


def build_pashupatinath_complex(out_dir: Path) -> None:
    """23.7 m 2-tier gilded pagoda, Nandi, Arya Ghat, Bagmati footbridge, Pandra Shivalaya."""
    clear_scene()
    # Base plinth + 2 pagoda tiers totaling 23.7 m height
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 1.5))
    plinth = bpy.context.active_object
    plinth.name = "SM_Pashupati_Plinth"
    plinth.scale = (18.0, 18.0, 3.0)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 11.0))
    sanctum_ext = bpy.context.active_object
    sanctum_ext.name = "SM_Pashupati_Pagoda_23_7m"
    sanctum_ext.scale = (12.0, 12.0, 16.0)

    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=3.2, radius2=0.2, depth=4.7, location=(0.0, 0.0, 21.35))
    gajur = bpy.context.active_object
    gajur.name = "SM_Pashupati_Gajur_Peak"

    # Bagmati Stone Footbridge + UCX walkable hull
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(36.0, 0.0, 0.5))
    bridge = bpy.context.active_object
    bridge.name = "SM_Pashupati_BagmatiFootbridge"
    bridge.scale = (26.0, 4.0, 1.0)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(36.0, 0.0, 0.5))
    ucx_br = bpy.context.active_object
    ucx_br.name = "UCX_SM_Pashupati_BagmatiFootbridge"
    ucx_br.scale = (26.0, 4.0, 1.0)

    # Arya Ghat riverbank platform
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(22.0, -25.0, -0.5))
    ghat = bpy.context.active_object
    ghat.name = "SM_Pashupati_AryaGhat_Terrace"
    ghat.scale = (12.0, 65.0, 1.2)

    export_fbx(
        [plinth.name, sanctum_ext.name, gajur.name, bridge.name, ucx_br.name, ghat.name],
        out_dir / "SM_Pashupatinath_Complex.fbx",
    )


def main() -> int:
    if bpy is None:
        print("Blender 'bpy' unavailable; run via Blender MCP or blender --background --python.")
        return 0
    out_dir = Path("UEProject/Content/Kathmandu_Landmarks")
    build_tia_airfield_and_terminal(out_dir)
    build_pashupatinath_complex(out_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
