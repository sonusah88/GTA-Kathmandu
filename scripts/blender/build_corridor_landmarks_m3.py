#!/usr/bin/env python3
"""Blender MCP / headless Blender procedural hero monuments for Milestone 3 Tracks A, B & C."""

from __future__ import annotations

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


def build_tinkune_bagmati_bridge_85m(out_dir: Path) -> None:
    """85.0 m span Bagmati Network Arch Bridge west of Tinkune Park."""
    clear_scene()
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.7))
    deck = bpy.context.active_object
    deck.name = "SM_Tinkune_BagmatiBridge_85m"
    deck.scale = (85.0, 24.0, 1.4)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.7))
    ucx = bpy.context.active_object
    ucx.name = "UCX_SM_Tinkune_BagmatiBridge_85m"
    ucx.scale = (85.0, 24.0, 1.4)
    export_fbx([deck.name, ucx.name], out_dir / "SM_Tinkune_BagmatiBridge_85m.fbx")


def build_rani_pokhari_and_ghantaghar(out_dir: Path) -> None:
    """Rani Pokhari (180x140 m basin, Matrikeshwor temple, causeway, elephant) & 15 m Ghantaghar."""
    clear_scene()
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -1.0))
    basin = bpy.context.active_object
    basin.name = "SM_RaniPokhari_Basin_180x140"
    basin.scale = (140.0, 180.0, 2.0)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 1.8))
    temple = bpy.context.active_object
    temple.name = "SM_RaniPokhari_Matrikeshwor"
    temple.scale = (14.0, 14.0, 7.0)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 45.0, 0.4))
    causeway = bpy.context.active_object
    causeway.name = "SM_RaniPokhari_Causeway"
    causeway.scale = (4.5, 90.0, 0.8)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 88.0, 1.6))
    elephant = bpy.context.active_object
    elephant.name = "SM_RaniPokhari_PratapMallaElephant"
    elephant.scale = (3.2, 4.5, 3.2)

    export_fbx([basin.name, temple.name, causeway.name, elephant.name], out_dir / "SM_RaniPokhari.fbx")

    clear_scene()
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 7.5))
    tower = bpy.context.active_object
    tower.name = "SM_Ghantaghar_15m"
    tower.scale = (6.0, 6.0, 15.0)
    export_fbx([tower.name], out_dir / "SM_Ghantaghar.fbx")


def main() -> int:
    if bpy is None:
        print("Blender 'bpy' unavailable; run via Blender MCP or blender --background --python.")
        return 0
    out_dir = Path("UEProject/Content/Kathmandu_Landmarks")
    build_tinkune_bagmati_bridge_85m(out_dir)
    build_rani_pokhari_and_ghantaghar(out_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
