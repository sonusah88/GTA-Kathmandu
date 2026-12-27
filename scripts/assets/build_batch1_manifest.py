#!/usr/bin/env python3
"""Generate AssetLibrary/Manifests/asset_manifest.json for Batch 1 acquired CC0 assets with SHA-256 verification."""
import hashlib
import json
from pathlib import Path

ROOT = Path("/mnt/F22E7F652E7F21B1/gta2")
MANIFEST_OUT = ROOT / "AssetLibrary" / "Manifests" / "asset_manifest.json"


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def file_records(rel_paths):
    out = []
    for rel in rel_paths:
        p = ROOT / rel
        if not p.is_file():
            raise FileNotFoundError(f"Missing manifest file: {rel}")
        out.append({"path": rel, "sha256": sha256(p)})
    return out


ASSETS_SPEC = [
    # Category A: Skies (Poly Haven CC0 1.0)
    {
        "asset_id": "ph_hdri_kloofendal_48d",
        "name": "Kloofendal 48d Partly Cloudy (Pure Sky)",
        "category": "sky_hdri",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:30+05:45",
        "version": "2k_hdr",
        "local_files": [
            "AssetLibrary/Raw/Skies/kloofendal_48d_partly_cloudy_puresky/kloofendal_48d_partly_cloudy_puresky_2k.hdr",
            "web_twin/assets/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr",
        ],
        "quality_notes": "Equirectangular 2048x1024 Radiance HDRI for Clear Winter Morning & Clear Afternoon PMREM IBL.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "ph_hdri_overcast_soil",
        "name": "Overcast Soil (Pure Sky)",
        "category": "sky_hdri",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/overcast_soil_puresky",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:30+05:45",
        "version": "2k_hdr",
        "local_files": [
            "AssetLibrary/Raw/Skies/overcast_soil_puresky/overcast_soil_puresky_2k.hdr",
            "web_twin/assets/hdri/overcast_soil_puresky_2k.hdr",
        ],
        "quality_notes": "Equirectangular 2048x1024 Radiance HDRI for Overcast, Monsoon Rainstorm & Wet Post-Rain IBL without specular blowout.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "ph_hdri_kloppenheim_06",
        "name": "Kloppenheim 06 (Pure Sky)",
        "category": "sky_hdri",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/kloppenheim_06_puresky",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:30+05:45",
        "version": "2k_hdr",
        "local_files": [
            "AssetLibrary/Raw/Skies/kloppenheim_06_puresky/kloppenheim_06_puresky_2k.hdr",
            "web_twin/assets/hdri/kloppenheim_06_puresky_2k.hdr",
        ],
        "quality_notes": "Equirectangular 2048x1024 Radiance HDRI for Valley Haze & Golden-Hour Sunset atmospheric IBL.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "ph_hdri_qwantani_night",
        "name": "Qwantani Night (Pure Sky)",
        "category": "sky_hdri",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/qwantani_night_puresky",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:30+05:45",
        "version": "2k_hdr",
        "local_files": [
            "AssetLibrary/Raw/Skies/qwantani_night_puresky/qwantani_night_puresky_2k.hdr",
            "web_twin/assets/hdri/qwantani_night_puresky_2k.hdr",
        ],
        "quality_notes": "Equirectangular 2048x1024 Radiance HDRI for Kathmandu Nighttime Urban & TIA specular reflections.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    # Category C: PBR Textures (Poly Haven CC0 1.0)
    {
        "asset_id": "ph_tex_corrugated_iron",
        "name": "Corrugated Iron",
        "category": "pbr_texture",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/corrugated_iron",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:35+05:45",
        "version": "2k_raw_1k_web",
        "local_files": [
            "AssetLibrary/Raw/Textures/corrugated_iron/corrugated_iron_diff_2k.jpg",
            "AssetLibrary/Raw/Textures/corrugated_iron/corrugated_iron_nor_gl_2k.jpg",
            "AssetLibrary/Raw/Textures/corrugated_iron/corrugated_iron_rough_2k.jpg",
            "AssetLibrary/Raw/Textures/corrugated_iron/corrugated_iron_ao_2k.jpg",
            "web_twin/assets/pbr/corrugated_iron/diffuse_1k.jpg",
            "web_twin/assets/pbr/corrugated_iron/nor_gl_1k.jpg",
            "web_twin/assets/pbr/corrugated_iron/rough_1k.jpg",
            "web_twin/assets/pbr/corrugated_iron/ao_1k.jpg",
        ],
        "quality_notes": "Full Diffuse(sRGB)+nor_gl+Rough+AO PBR set for rolling shop shutters, rooftop tin sheds & TIA hangars.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "ph_tex_concrete_wall_008",
        "name": "Concrete Wall 008",
        "category": "pbr_texture",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/concrete_wall_008",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:35+05:45",
        "version": "2k_raw_1k_web",
        "local_files": [
            "AssetLibrary/Raw/Textures/concrete_wall_008/concrete_wall_008_diff_2k.jpg",
            "AssetLibrary/Raw/Textures/concrete_wall_008/concrete_wall_008_nor_gl_2k.jpg",
            "AssetLibrary/Raw/Textures/concrete_wall_008/concrete_wall_008_rough_2k.jpg",
            "AssetLibrary/Raw/Textures/concrete_wall_008/concrete_wall_008_ao_2k.jpg",
            "web_twin/assets/pbr/concrete_wall_008/diffuse_1k.jpg",
            "web_twin/assets/pbr/concrete_wall_008/nor_gl_1k.jpg",
            "web_twin/assets/pbr/concrete_wall_008/rough_1k.jpg",
            "web_twin/assets/pbr/concrete_wall_008/ao_1k.jpg",
        ],
        "quality_notes": "Poured concrete wall PBR set for retaining walls, dividers, flyover piers & TIA lower parking walls.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "ph_tex_concrete_floor_worn",
        "name": "Concrete Floor Worn 001",
        "category": "pbr_texture",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/concrete_floor_worn_001",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:35+05:45",
        "version": "2k_raw_1k_web",
        "local_files": [
            "AssetLibrary/Raw/Textures/concrete_floor_worn_001/concrete_floor_worn_001_diff_2k.jpg",
            "AssetLibrary/Raw/Textures/concrete_floor_worn_001/concrete_floor_worn_001_nor_gl_2k.jpg",
            "AssetLibrary/Raw/Textures/concrete_floor_worn_001/concrete_floor_worn_001_rough_2k.jpg",
            "AssetLibrary/Raw/Textures/concrete_floor_worn_001/concrete_floor_worn_001_ao_2k.jpg",
            "web_twin/assets/pbr/concrete_floor_worn_001/diffuse_1k.jpg",
            "web_twin/assets/pbr/concrete_floor_worn_001/nor_gl_1k.jpg",
            "web_twin/assets/pbr/concrete_floor_worn_001/rough_1k.jpg",
            "web_twin/assets/pbr/concrete_floor_worn_001/ao_1k.jpg",
        ],
        "quality_notes": "Worn concrete slab PBR set for TIA concrete aprons, hangar floors & urban forecourts.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "ph_tex_wood_planks",
        "name": "Wood Planks",
        "category": "pbr_texture",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/wood_planks",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:35+05:45",
        "version": "2k_raw_1k_web",
        "local_files": [
            "AssetLibrary/Raw/Textures/wood_planks/wood_planks_diff_2k.jpg",
            "AssetLibrary/Raw/Textures/wood_planks/wood_planks_nor_gl_2k.jpg",
            "AssetLibrary/Raw/Textures/wood_planks/wood_planks_rough_2k.jpg",
            "AssetLibrary/Raw/Textures/wood_planks/wood_planks_ao_2k.jpg",
            "web_twin/assets/pbr/wood_planks/diffuse_1k.jpg",
            "web_twin/assets/pbr/wood_planks/nor_gl_1k.jpg",
            "web_twin/assets/pbr/wood_planks/rough_1k.jpg",
            "web_twin/assets/pbr/wood_planks/ao_1k.jpg",
        ],
        "quality_notes": "Weathered timber planks PBR set for Newari timber brackets, heritage gates & roadside bazaar stalls.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "ph_tex_river_small_rocks",
        "name": "River Small Rocks",
        "category": "pbr_texture",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/river_small_rocks",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:35+05:45",
        "version": "2k_raw_1k_web",
        "local_files": [
            "AssetLibrary/Raw/Textures/river_small_rocks/river_small_rocks_diff_2k.jpg",
            "AssetLibrary/Raw/Textures/river_small_rocks/river_small_rocks_nor_gl_2k.jpg",
            "AssetLibrary/Raw/Textures/river_small_rocks/river_small_rocks_rough_2k.jpg",
            "AssetLibrary/Raw/Textures/river_small_rocks/river_small_rocks_ao_2k.jpg",
            "web_twin/assets/pbr/river_small_rocks/diffuse_1k.jpg",
            "web_twin/assets/pbr/river_small_rocks/nor_gl_1k.jpg",
            "web_twin/assets/pbr/river_small_rocks/rough_1k.jpg",
            "web_twin/assets/pbr/river_small_rocks/ao_1k.jpg",
        ],
        "quality_notes": "Natural cobble/river stone PBR set for Bagmati, Dhobi Khola & Manohara riverbanks & ghat embankments.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    # Category B: 3D Props (Poly Haven CC0 1.0)
    {
        "asset_id": "ph_model_boulder_01",
        "name": "Boulder 01",
        "category": "3d_prop",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/boulder_01",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:45+05:45",
        "version": "2k_raw_meshopt_1k_glb",
        "local_files": [
            "AssetLibrary/Raw/Models/boulder_01/boulder_01_2k.gltf",
            "AssetLibrary/Raw/Models/boulder_01/boulder_01.bin",
            "AssetLibrary/Raw/Models/boulder_01/textures/boulder_01_diff_2k.jpg",
            "AssetLibrary/Raw/Models/boulder_01/textures/boulder_01_nor_gl_2k.jpg",
            "AssetLibrary/Raw/Models/boulder_01/textures/boulder_01_arm_2k.jpg",
            "web_twin/assets/cc0_models/boulder_01/boulder_01.glb",
        ],
        "quality_notes": "Raw 66k tri retained for UE5; decimated/Meshopt/WebP 1K GLB staged for Bagmati/Pashupatinath InstancedMesh.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "ph_model_wooden_crate_01",
        "name": "Wooden Crate 01",
        "category": "3d_prop",
        "publisher": "Poly Haven",
        "source_url": "https://polyhaven.com/a/wooden_crate_01",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://polyhaven.com/license",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:11:45+05:45",
        "version": "2k_raw_meshopt_1k_glb",
        "local_files": [
            "AssetLibrary/Raw/Models/wooden_crate_01/wooden_crate_01_2k.gltf",
            "AssetLibrary/Raw/Models/wooden_crate_01/wooden_crate_01.bin",
            "AssetLibrary/Raw/Models/wooden_crate_01/textures/wooden_crate_01_diff_2k.jpg",
            "AssetLibrary/Raw/Models/wooden_crate_01/textures/wooden_crate_01_nor_gl_2k.jpg",
            "AssetLibrary/Raw/Models/wooden_crate_01/textures/wooden_crate_01_arm_2k.jpg",
            "web_twin/assets/cc0_models/wooden_crate_01/wooden_crate_01.glb",
        ],
        "quality_notes": "Joined/simplified/Meshopt/WebP 1K GLB (1 primitive) for InstancedMesh Kathmandu sidewalk market crates.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    # Category D: Audio (OpenGameArt CC0 1.0)
    {
        "asset_id": "oga_rain_loopable",
        "name": "Rain (Loopable)",
        "category": "audio",
        "publisher": "OpenGameArt.org",
        "source_url": "https://opengameart.org/content/rain-loopable",
        "license_name": "CC0 1.0 Public Domain",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:12:30+05:45",
        "version": "Rain_OGG.zip",
        "local_files": [
            "AssetLibrary/Raw/Audio/oga_rain_loopable/Rain_OGG.zip",
            "AssetLibrary/Staging/Audio/oga_rain_loopable/1.ogg",
            "web_twin/assets/audio/ktm_rain_loop.ogg",
        ],
        "quality_notes": "44.1 kHz stereo Vorbis 27.0s seamless monsoon rain ambience loop.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "oga_point_bell",
        "name": "Point Bell Chime",
        "category": "audio",
        "publisher": "OpenGameArt.org",
        "source_url": "https://opengameart.org/content/point-bell",
        "license_name": "CC0 1.0 Public Domain",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:12:30+05:45",
        "version": "1.0",
        "local_files": [
            "AssetLibrary/Raw/Audio/oga_point_bell/sd_0.wav",
            "web_twin/assets/audio/temple_bell_chime.wav",
        ],
        "quality_notes": "44.1 kHz 16-bit mono 1.164s WAV chime spatialized softly around Pashupatinath courtyard.",
        "status": "STAGED_FOR_INTEGRATION",
    },
    {
        "asset_id": "oga_fantozzi_footsteps",
        "name": "Fantozzi's Footsteps (Grass/Sand/Stone)",
        "category": "audio",
        "publisher": "OpenGameArt.org (Fantozzi)",
        "source_url": "https://opengameart.org/content/fantozzis-footsteps-grasssand-stone",
        "license_name": "CC0 1.0 Public Domain",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "license_status": "CLEARED",
        "attribution_required": False,
        "commercial_game_use": True,
        "redistribution_embedded": True,
        "no_ai_tag": False,
        "downloaded_at": "2026-12-27T10:12:30+05:45",
        "version": "1.0",
        "local_files": [
            "AssetLibrary/Raw/Audio/oga_fantozzi_footsteps/Fantozzi-footsteps.7z",
        ],
        "quality_notes": "Archived 7z retained in AssetLibrary/Raw/ for Batch 2 UE5 footstep WAV extraction (7z CLI not present on host).",
        "status": "ARCHIVED_RAW_ONLY",
    },
]


def main():
    assets = []
    for spec in ASSETS_SPEC:
        rec = dict(spec)
        rec["files"] = file_records(spec["local_files"])
        assets.append(rec)

    manifest = {
        "schema_version": "1.0",
        "project": "GTA Kathmandu",
        "assets": assets,
    }
    MANIFEST_OUT.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_OUT.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {MANIFEST_OUT} ({len(assets)} assets)")


if __name__ == "__main__":
    main()
