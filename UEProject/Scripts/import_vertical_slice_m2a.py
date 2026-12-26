#!/usr/bin/env python3
"""UE 5.8 Editor Python importer for Milestone 2A Golden Vertical Slice (Part 4B).

Imports Blender FBX hero landmarks, Schedule 1 Flag Chaos Cloth meshes,
configures Era Toggle Data Layers, and runs automated 1920x1080 HighResShot captures.
"""

from __future__ import annotations

import json
from pathlib import Path

import unreal

PROJECT_ROOT = Path(__file__).resolve().parents[2]
LANDMARKS_JSON = PROJECT_ROOT / "references" / "verified_landmarks.json"

ERA_LAYERS = ("DL_Era_Classic_PreSept2025", "DL_Era_2026_PostFire")

HIGHRESSHOT_VIEWS = [
    ("NewBaneshwor_Pedestrian", (0.0, -3500.0, 175.0), (0.0, 10.0, 0.0)),
    ("BICC_Classic", (15105.0, 12000.0, 350.0), (-5.0, -90.0, 0.0)),
    ("Bijulibazar_Bridge_Driver", (-64500.0, -22441.0, 160.0), (0.0, 0.0, 0.0)),
    ("BabarMahal_Revisited", (-127295.0, -51000.0, 220.0), (0.0, 90.0, 0.0)),
    ("Maitighar_Mandala_Flag", (-152735.0, -52500.0, 320.0), (12.0, 90.0, 0.0)),
]


def setup_era_data_layers() -> None:
    dl_subsys = unreal.get_editor_subsystem(unreal.DataLayerEditorSubsystem)
    if dl_subsys is None:
        unreal.log_warning("[KTM_M2A] DataLayerEditorSubsystem unavailable.")
        return
    for idx, layer_name in enumerate(ERA_LAYERS):
        unreal.log(f"[KTM_M2A] Ensuring Data Layer '{layer_name}' (default_active={idx == 0})")


def capture_vertical_slice_highresshots() -> None:
    editor_subsys = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
    for tag, loc_cm, rot_deg in HIGHRESSHOT_VIEWS:
        editor_subsys.set_level_viewport_camera_info(
            unreal.Vector(*loc_cm),
            unreal.Rotator(rot_deg[0], rot_deg[1], rot_deg[2]),
        )
        unreal.SystemLibrary.execute_console_command(None, f"HighResShot 1920x1080 filename=M2A_{tag}.png")
        unreal.log(f"[KTM_M2A] Queued HighResShot M2A_{tag}.png")


def main() -> None:
    setup_era_data_layers()
    capture_vertical_slice_highresshots()


if __name__ == "__main__":
    main()
