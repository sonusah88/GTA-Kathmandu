#!/usr/bin/env python3
"""
Download verified CC0 1.0 Public Domain PBR textures and 1K glTF 3D props
from the official Poly Haven REST API (https://api.polyhaven.com).
"""

import json
import os
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parents[2]
PBR_DIR = ROOT / "web_twin" / "assets" / "pbr"
MOD_DIR = ROOT / "web_twin" / "assets" / "cc0_models"

TEX_ASSETS = [
    ("asphalt_02", "Kathmandu main arterial asphalt PBR grain/tar/roughness/AO"),
    ("brick_pavement_02", "Kathmandu interlocking sidewalk paver bricks"),
    ("brick_4", "Newari terracotta red brick for Pashupatinath, Battisputali & compound walls"),
    ("damaged_plaster", "Weathered Kathmandu commercial RCC wall stucco & plaster"),
]

MODEL_ASSETS = [
    ("concrete_road_barrier", "Kathmandu road/chowk concrete Jersey barriers"),
    ("metal_trash_can", "Sidewalk municipal metal rubbish bins"),
    ("plastic_crate_01", "Roadside shop/vendor vegetable & beverage crates"),
    ("painted_wooden_bench", "Park & waiting-shelter benches"),
    ("island_tree_01", "Organic 3D leafy Kathmandu avenue & park tree"),
]


def download_file(url: str, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        return
    r = requests.get(url, timeout=30)
    r.raise_for_status()
    dest.write_bytes(r.content)


def main():
    manifest = {"license": "CC0 1.0 Public Domain", "source": "Poly Haven (polyhaven.com)", "textures": {}, "models": {}}

    for tex_id, note in TEX_ASSETS:
        data = requests.get(f"https://api.polyhaven.com/files/{tex_id}", timeout=20).json()
        out_sub = PBR_DIR / tex_id
        saved = {}
        for channel in ["Diffuse", "nor_gl", "Rough", "AO"]:
            ch_data = data.get(channel, {}).get("1k", {})
            fmt = "jpg" if "jpg" in ch_data else ("png" if "png" in ch_data else None)
            if not fmt:
                continue
            url = ch_data[fmt]["url"]
            fname = f"{channel.lower()}_1k.{fmt}"
            download_file(url, out_sub / fname)
            saved[channel] = f"assets/pbr/{tex_id}/{fname}"
            print(f"[CC0 TEX] {tex_id}/{fname} <- {url}")
        manifest["textures"][tex_id] = {"note": note, "files": saved}

    for mod_id, note in MODEL_ASSETS:
        data = requests.get(f"https://api.polyhaven.com/files/{mod_id}", timeout=20).json()
        gltf_1k = data.get("gltf", {}).get("1k", {}).get("gltf")
        if not gltf_1k:
            res_key = list(data.get("gltf", {}).keys())[-1]
            gltf_1k = data["gltf"][res_key]["gltf"]
        out_sub = MOD_DIR / mod_id
        gltf_url = gltf_1k["url"]
        download_file(gltf_url, out_sub / f"{mod_id}.gltf")
        for rel_path, info in gltf_1k.get("include", {}).items():
            download_file(info["url"], out_sub / rel_path)
        print(f"[CC0 MOD] {mod_id} ({len(gltf_1k.get('include', {})) + 1} files) <- {gltf_url}")
        manifest["models"][mod_id] = {
            "note": note,
            "gltf": f"assets/cc0_models/{mod_id}/{mod_id}.gltf",
        }

    (ROOT / "web_twin" / "assets" / "cc0_manifest.json").write_text(json.dumps(manifest, indent=2))
    print("CC0_FETCH_COMPLETE")


if __name__ == "__main__":
    main()
