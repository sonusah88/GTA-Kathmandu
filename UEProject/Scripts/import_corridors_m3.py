#!/usr/bin/env python3
"""UE 5.8 Editor Python script for Milestone 3 Corridor Tracks A/B/C & Koteshwor Player Spawn (Part 6B)."""

from __future__ import annotations

import json
from pathlib import Path

import unreal

PROJECT_ROOT = Path(__file__).resolve().parents[2]
PARTITION_REPORT = PROJECT_ROOT / "gis_data" / "m3_corridor_partition_report.json"


def place_koteshwor_player_start() -> None:
    report = json.loads(PARTITION_REPORT.read_text(encoding="utf-8"))
    spawn = report["default_first_playable_spawn"]["ue5_cm"]
    subsys = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    loc = unreal.Vector(float(spawn["x"]), float(spawn["y"]), float(spawn["z"]) + 100.0)
    ps = subsys.spawn_actor_from_class(unreal.PlayerStart, loc, unreal.Rotator(0.0, 135.0, 0.0))
    ps.set_actor_label("KTM_PlayerStart_Koteshwor_FirstPlayable")
    unreal.log(f"[KTM_M3] Placed First Playable PlayerStart at Koteshwor {loc}")


if __name__ == "__main__":
    place_koteshwor_player_start()
