#!/usr/bin/env python3
"""Idempotent UE 5.8 Editor Python importer for GTA Kathmandu Milestone 1.

Run inside Unreal Engine 5.8 Python console / UnrealEditor-Cmd:
  UnrealEditor-Cmd.exe UEProject/GTAKathmandu.uproject -run=pythonscript -script=UEProject/Scripts/import_milestone1_world.py
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List

import unreal

PROJECT_ROOT = Path(__file__).resolve().parents[2]
GIS_DIR = PROJECT_ROOT / "gis_data"
REF_LANDMARKS = PROJECT_ROOT / "references" / "verified_landmarks.json"
MAP_PACKAGE_PATH = "/Game/Maps/Kathmandu_Phase1"


def _log(msg: str) -> None:
    unreal.log(f"[KTM_M1_Import] {msg}")


def _remove_existing_by_prefix(prefixes: tuple[str, ...]) -> None:
    subsys = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for actor in subsys.get_all_level_actors():
        label = actor.get_actor_label()
        if label.startswith(prefixes):
            subsys.destroy_actor(actor)


def setup_world_partition_and_cesium() -> None:
    level_tools = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if not unreal.EditorAssetLibrary.does_asset_exist(MAP_PACKAGE_PATH):
        level_tools.new_level(MAP_PACKAGE_PATH)
    else:
        level_tools.load_level(MAP_PACKAGE_PATH)

    # Anchor CesiumGeoreference if CesiumForUnreal plugin is active
    subsys = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    cesium_cls = getattr(unreal, "CesiumGeoreference", None)
    if cesium_cls is not None:
        existing = [a for a in subsys.get_all_level_actors() if a.get_class() == cesium_cls.static_class()]
        geo = existing[0] if existing else subsys.spawn_actor_from_class(cesium_cls, unreal.Vector(0, 0, 0))
        geo.set_actor_label("KTM_CesiumGeoreference_Baneshwor")
        geo.set_editor_property("origin_latitude", 27.69034)
        geo.set_editor_property("origin_longitude", 85.33590)
        geo.set_editor_property("origin_height", 1308.0)
        _log("Anchored CesiumGeoreference to New Baneshwor (27.69034, 85.33590, 1308.0 m).")
    else:
        _log("CesiumGeoreference class unavailable; ensure CesiumForUnreal plugin is enabled.")


def import_landscape_metadata() -> Dict[str, Any]:
    meta_path = GIS_DIR / "ktm_phase1_heightmap_meta.json"
    if not meta_path.exists():
        raise FileNotFoundError(f"Missing heightmap metadata: {meta_path}")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    _log(
        f"Prepared Landscape import spec: {meta['width_px']}x{meta['height_px']} "
        f"(23x18 WP cells @ {meta['cell_size_m']} m), elev {meta['min_elev_m']}..{meta['max_elev_m']} m, "
        f"UE5 Z-scale={meta['ue5_z_scale_pct']}"
    )
    return meta


def spawn_landmark_markers() -> int:
    data = json.loads(REF_LANDMARKS.read_text(encoding="utf-8"))
    subsys = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    count = 0
    for lm in data["landmarks"]:
        ue = lm["ue5_cm"]
        loc = unreal.Vector(float(ue["x"]), float(ue["y"]), float(ue["z"]))
        actor = subsys.spawn_actor_from_class(unreal.TargetPoint, loc, unreal.Rotator(0, 0, 0))
        actor.set_actor_label(f"KTM_Landmark_{lm['id']}")
        actor.tags = ["KTM_VerifiedLandmark", lm["id"]]
        count += 1
    _log(f"Spawned {count} GPS landmark markers.")
    return count


def spawn_road_splines(max_splines: int = 0) -> int:
    roads_path = GIS_DIR / "ktm_phase1_roads_ue5.json"
    roads = json.loads(roads_path.read_text(encoding="utf-8")).get("roads", [])
    subsys = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    spawned = 0
    for road in roads:
        if max_splines and spawned >= max_splines:
            break
        pts = road.get("points_ue5_cm", [])
        if len(pts) < 2:
            continue
        first = pts[0]
        actor = subsys.spawn_actor_from_class(
            unreal.Actor, unreal.Vector(first[0], first[1], first[2]), unreal.Rotator(0, 0, 0)
        )
        prefix = "KTM_Bridge_" if road.get("bridge") else "KTM_Road_"
        actor.set_actor_label(f"{prefix}{road['id']}")
        spline = unreal.SplineComponent(actor)
        actor.add_instance_component(spline)
        spline.register_component()
        spline.clear_spline_points()
        for idx, pt in enumerate(pts):
            spline.add_spline_point(
                unreal.Vector(float(pt[0]), float(pt[1]), float(pt[2])),
                unreal.SplineCoordinateSpace.WORLD,
                False,
            )
        spline.update_spline()
        actor.tags = ["KTM_RoadLHT", str(road.get("highway", "road"))]
        if road.get("bridge"):
            actor.tags.append("KTM_BridgeSpan")
        spawned += 1
    _log(f"Spawned {spawned} LHT road/bridge splines.")
    return spawned


def main() -> None:
    setup_world_partition_and_cesium()
    _remove_existing_by_prefix(("KTM_Landmark_", "KTM_Road_", "KTM_Bridge_"))
    import_landscape_metadata()
    spawn_landmark_markers()
    spawn_road_splines()
    unreal.EditorLevelLibrary.save_current_level()
    _log("Milestone 1 World Partition base scene saved.")


if __name__ == "__main__":
    main()
