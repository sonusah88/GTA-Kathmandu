#!/usr/bin/env python3
"""Stage Batch 1 verified CC0 assets cleanly from immutable AssetLibrary/Raw/ into Staging and web_twin/assets/."""
import hashlib
import json
import shutil
import subprocess
from pathlib import Path
from PIL import Image

ROOT = Path("/mnt/F22E7F652E7F21B1/gta2")
RAW = ROOT / "AssetLibrary" / "Raw"
STAGING = ROOT / "AssetLibrary" / "Staging"
WEB_ASSETS = ROOT / "web_twin" / "assets"
NODE_BIN = "/home/ryam/.nvm/versions/node/v26.14.0/bin/node"
GLTF_TRANSFORM = str(ROOT / "web_twin" / "node_modules" / "@gltf-transform" / "cli" / "bin" / "cli.js")

PBR_PACKS = [
    ("corrugated_iron", "corrugated_iron"),
    ("concrete_wall_008", "concrete_wall_008"),
    ("concrete_floor_worn_001", "concrete_floor_worn_001"),
    ("wood_planks", "wood_planks"),
    ("river_small_rocks", "river_small_rocks"),
]
MAP_KINDS = [
    ("diff", "diffuse_1k.jpg"),
    ("nor_gl", "nor_gl_1k.jpg"),
    ("rough", "rough_1k.jpg"),
    ("ao", "ao_1k.jpg"),
]

HDRIS = [
    "kloofendal_48d_partly_cloudy_puresky",
    "kloppenheim_06_puresky",
    "overcast_soil_puresky",
    "qwantani_night_puresky",
]


def stage_pbr():
    for pack_id, prefix in PBR_PACKS:
        src_dir = RAW / "Textures" / pack_id
        stg_dir = STAGING / "Textures" / pack_id
        web_dir = WEB_ASSETS / "pbr" / pack_id
        stg_dir.mkdir(parents=True, exist_ok=True)
        web_dir.mkdir(parents=True, exist_ok=True)
        for src_kind, out_name in MAP_KINDS:
            src_file = src_dir / f"{prefix}_{src_kind}_2k.jpg"
            if not src_file.is_file():
                raise FileNotFoundError(src_file)
            stg_file = stg_dir / out_name
            web_file = web_dir / out_name
            with Image.open(src_file) as im:
                resized = im.resize((1024, 1024), Image.Resampling.LANCZOS)
                resized.save(stg_file, "JPEG", quality=88, optimize=True)
            shutil.copy2(stg_file, web_file)
            print(f"[PBR] {pack_id}/{out_name} -> {web_file.stat().st_size} B")


def stage_hdris():
    stg_dir = STAGING / "Skies"
    web_dir = WEB_ASSETS / "hdri"
    stg_dir.mkdir(parents=True, exist_ok=True)
    web_dir.mkdir(parents=True, exist_ok=True)
    for hid in HDRIS:
        fname = f"{hid}_2k.hdr"
        src = RAW / "Skies" / hid / fname
        if not src.is_file():
            raise FileNotFoundError(src)
        shutil.copy2(src, stg_dir / fname)
        shutil.copy2(src, web_dir / fname)
        print(f"[HDRI] {fname} -> {(web_dir / fname).stat().st_size} B")


def stage_models():
    stg_dir = STAGING / "Models"
    stg_dir.mkdir(parents=True, exist_ok=True)
    jobs = [
        ("boulder_01", "0.12", "0.005"),
        ("wooden_crate_01", "0.45", "0.004"),
    ]
    for mid, ratio, err in jobs:
        src = RAW / "Models" / mid / f"{mid}_2k.gltf"
        tmp_unopt = stg_dir / f"{mid}_raw_copy.glb"
        out_glb = stg_dir / f"{mid}.glb"
        web_dir = WEB_ASSETS / "cc0_models" / mid
        web_dir.mkdir(parents=True, exist_ok=True)
        web_glb = web_dir / f"{mid}.glb"

        # Optimize with flatten/join/simplify/resize/webp/meshopt inside staging
        cmds = [
            [NODE_BIN, GLTF_TRANSFORM, "copy", str(src), str(tmp_unopt)],
            [NODE_BIN, GLTF_TRANSFORM, "dedup", str(tmp_unopt), str(out_glb)],
            [NODE_BIN, GLTF_TRANSFORM, "flatten", str(out_glb), str(out_glb)],
            [NODE_BIN, GLTF_TRANSFORM, "join", str(out_glb), str(out_glb)],
            [NODE_BIN, GLTF_TRANSFORM, "weld", str(out_glb), str(out_glb)],
            [NODE_BIN, GLTF_TRANSFORM, "simplify", str(out_glb), str(out_glb), "--ratio", ratio, "--error", err],
            [NODE_BIN, GLTF_TRANSFORM, "resize", str(out_glb), str(out_glb), "--width", "1024", "--height", "1024"],
            [NODE_BIN, GLTF_TRANSFORM, "webp", str(out_glb), str(out_glb), "--quality", "86"],
            [NODE_BIN, GLTF_TRANSFORM, "meshopt", str(out_glb), str(out_glb)],
        ]
        for c in cmds:
            subprocess.run(c, check=True)
        tmp_unopt.unlink(missing_ok=True)
        shutil.copy2(out_glb, web_glb)
        print(f"[MODEL] {mid}.glb -> {web_glb.stat().st_size} B")


def stage_audio():
    web_audio = WEB_ASSETS / "audio"
    web_audio.mkdir(parents=True, exist_ok=True)

    # Rain loopable OGG (already extracted safely in Staging)
    rain_src = STAGING / "Audio" / "oga_rain_loopable" / "1.ogg"
    rain_dst = web_audio / "ktm_rain_loop.ogg"
    shutil.copy2(rain_src, rain_dst)

    # Point bell WAV -> copy cleanly to Staging + web_twin runtime
    bell_raw = RAW / "Audio" / "oga_point_bell" / "sd_0.wav"
    bell_stg = STAGING / "Audio" / "oga_point_bell"
    bell_stg.mkdir(parents=True, exist_ok=True)
    shutil.copy2(bell_raw, bell_stg / "sd_0.wav")
    bell_dst = web_audio / "temple_bell_chime.wav"
    shutil.copy2(bell_raw, bell_dst)

    print(f"[AUDIO] ktm_rain_loop.ogg={rain_dst.stat().st_size} B, temple_bell_chime.wav={bell_dst.stat().st_size} B")


if __name__ == "__main__":
    stage_pbr()
    stage_hdris()
    stage_models()
    stage_audio()
    print("BATCH 1 STAGING COMPLETE")
