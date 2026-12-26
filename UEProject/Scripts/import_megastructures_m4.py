#!/usr/bin/env python3
"""UE 5.8 Editor Python importer for Milestone 4 Megastructures (Part 7B)."""

from __future__ import annotations

import json
from pathlib import Path

import unreal

PROJECT_ROOT = Path(__file__).resolve().parents[2]
M4_AUDIT = PROJECT_ROOT / "gis_data" / "m4_megastructures_audit.json"


def place_m4_anchors_and_highresshots() -> None:
    data = json.loads(M4_AUDIT.read_text(encoding="utf-8"))
    subsys = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    arp = data["tribhuvan_intl_airport"]["arp_ue5_cm"]
    pashu = data["pashupatinath_complex"]["pagoda_23_7m_ue5_cm"]
    subsys.spawn_actor_from_class(unreal.TargetPoint, unreal.Vector(arp["x"], arp["y"], arp["z"]))
    subsys.spawn_actor_from_class(unreal.TargetPoint, unreal.Vector(pashu["x"], pashu["y"], pashu["z"]))
    unreal.log("[KTM_M4] Placed TIA & Pashupatinath megastructure anchors.")


if __name__ == "__main__":
    place_m4_anchors_and_highresshots()
