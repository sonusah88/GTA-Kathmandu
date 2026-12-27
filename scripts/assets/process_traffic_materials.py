#!/usr/bin/env python3
"""
Converts and optimizes ALL raw user-supplied 3D vehicle models in `materials/`
into lightweight, grounded (Y=0.0 tire bottom), +Z-forward, centered WebGL2-ready
binary glTF (.glb) files inside `web_twin/assets/models/`.

Outputs (used by KathmanduTrafficManager & scorpio.js):
  1. cycle_bike.glb         <- materials/cycle_bike_lowpoly.glb (1 draw call)
  2. commuter_bike.glb      <- materials/ducati_xdiavel_s.glb (5 draw calls, textured)
  3. scooter.glb            <- materials/generic_scooter.glb (5 draw calls, role-merged + COLOR_0)
  4. white_taxi.glb         <- materials/maruti_800_ac.glb (5 draw calls, floor stripped, +Z forward)
  5. skoda_combi.glb        <- materials/2025_skoda_octavia_combi.glb (5 draw calls, 100x scaled)
  6. scorpio_n.glb          <- materials/2022_mahindra_scorpio-n.glb (Chassis + 4 Wheel_* pivots)
  7. nagoya_bus.glb         <- materials/japanese_bus_nagoya_city_bus_aichi.glb (1 draw call, +Z forward)
  8. scania_touring_bus.glb <- materials/scania_touring_2026.glb (5 draw calls, shadow stripped)
"""
from __future__ import annotations

import io
import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import process_material_assets as pma

ROOT = Path("/mnt/F22E7F652E7F21B1/gta2")
MAT_DIR = ROOT / "materials"
OUT_DIR = ROOT / "web_twin/assets/models"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def rot_y_mat(rad: float, scale: float = 1.0) -> np.ndarray:
    c, s = math.cos(rad) * scale, math.sin(rad) * scale
    return np.array(
        [
            [c, 0.0, s, 0.0],
            [0.0, scale, 0.0, 0.0],
            [-s, 0.0, c, 0.0],
            [0.0, 0.0, 0.0, 1.0],
        ],
        dtype=np.float64,
    )


def decode_material_textures(gltf: dict, bin_data: bytes) -> dict[int, np.ndarray]:
    """Decodes each glTF texture index once into float32 linear [0..1] RGB image array."""
    cache: dict[int, np.ndarray] = {}
    textures = gltf.get("textures", [])
    images = gltf.get("images", [])
    bvs = gltf.get("bufferViews", [])
    for ti, tex in enumerate(textures):
        si = tex.get("source")
        if si is None or si >= len(images):
            continue
        im = images[si]
        if "bufferView" not in im:
            continue
        bv = bvs[im["bufferView"]]
        off = bv.get("byteOffset", 0)
        raw = bin_data[off : off + bv["byteLength"]]
        try:
            pil_im = Image.open(io.BytesIO(raw)).convert("RGB")
            if max(pil_im.size) > 512:
                pil_im.thumbnail((512, 512), Image.Resampling.BILINEAR)
            arr_srgb = np.asarray(pil_im, dtype=np.float32) / 255.0
            # Convert sRGB to linear RGB cleanly
            arr_lin = np.power(np.clip(arr_srgb, 0.0, 1.0), 2.2).astype(np.float32)
            cache[ti] = arr_lin
        except Exception:
            pass
    return cache


def sample_uv_linear(uv: np.ndarray, tex_arr: np.ndarray | None, base_col: np.ndarray) -> np.ndarray:
    """Samples exact linear RGB color per vertex from embedded texture * baseColorFactor."""
    n = len(uv)
    if tex_arr is None:
        return np.tile(base_col[:3], (n, 1)).astype(np.float32)
    h, w, _ = tex_arr.shape
    u = np.mod(uv[:, 0], 1.0)
    v = np.mod(uv[:, 1], 1.0)
    ix = np.clip((u * (w - 1)).astype(np.int32), 0, w - 1)
    iy = np.clip((v * (h - 1)).astype(np.int32), 0, h - 1)
    sampled = tex_arr[iy, ix] * base_col[:3]
    return np.clip(sampled, 0.0, 1.0).astype(np.float32)


def classify_role(mname: str, mat: dict, prim_node_name: str = "") -> str:
    """Maps any Sketchfab material into one of 5 crisp WebGL PBR buckets."""
    nm = (mname + " " + prim_node_name).lower()
    alpha_mode = mat.get("alphaMode", "OPAQUE")
    bc = mat.get("pbrMetallicRoughness", {}).get("baseColorFactor", [1, 1, 1, 1])

    # Lights first
    if any(k in nm for k in ("breaklight", "taillight", "rear_light", "lanterna", "glass_red", "red_light", "led_red")):
        return "Brake_Light"
    if any(k in nm for k in ("headlight", "farol", "foglight", "front_light", "e_light", "e_lens")):
        return "Headlight_Lens"

    # Windows / clear glazing
    if (
        alpha_mode == "BLEND"
        or (len(bc) >= 4 and bc[3] < 0.92)
        or any(k in nm for k in ("window", "windscreen", "vidro", "glass"))
    ):
        if "mirror" in nm and "reflection" not in nm:
            return "Detail_VCol"
        return "Windows_Glass"

    # Exterior painted bodywork
    if any(
        k in nm
        for k in (
            "primary",
            "carpaint",
            "m_carp",
            "moto_pintura",
            "main_body_colur",
            "bodyshell",
            "car_paint",
        )
    ) and not any(k in nm for k in ("_int_", "door_int", "int_body", "int_roof", "int_pillar", "seat", "dash", "door_card")):
        return "Car_Paint"

    return "Detail_VCol"


def decimate_with_colors(pos: np.ndarray, uv: np.ndarray, col: np.ndarray, idx: np.ndarray, voxel: float):
    """Spatial vertex clustering preserving UV + COLOR_0 + smooth area-weighted normals."""
    if len(idx) == 0:
        return pos, np.zeros_like(pos), uv, col, idx
    tris = idx.reshape(-1, 3)
    if voxel > 0:
        q = np.floor(pos / voxel).astype(np.int64)
        q_view = np.ascontiguousarray(q).view([("x", np.int64), ("y", np.int64), ("z", np.int64)]).ravel()
        _, uniq_first, inv = np.unique(q_view, return_index=True, return_inverse=True)
        n_clust = len(uniq_first)
        new_pos = np.zeros((n_clust, 3), dtype=np.float32)
        new_col = np.zeros((n_clust, 3), dtype=np.float32)
        np.add.at(new_pos, inv, pos)
        np.add.at(new_col, inv, col)
        counts = np.bincount(inv, minlength=n_clust).astype(np.float32)[:, None]
        new_pos /= np.maximum(counts, 1.0)
        new_col /= np.maximum(counts, 1.0)
        new_uv = uv[uniq_first]
        mapped_tris = inv[tris]
        keep = (
            (mapped_tris[:, 0] != mapped_tris[:, 1])
            & (mapped_tris[:, 1] != mapped_tris[:, 2])
            & (mapped_tris[:, 2] != mapped_tris[:, 0])
        )
        mapped_tris = mapped_tris[keep]
        if len(mapped_tris) == 0:
            z = np.zeros((0, 3), np.float32)
            return z, z, np.zeros((0, 2), np.float32), z, np.zeros((0,), np.uint32)
        used, remap_inv = np.unique(mapped_tris.ravel(), return_inverse=True)
        pos = new_pos[used]
        col = new_col[used]
        uv = new_uv[used]
        idx = remap_inv.astype(np.uint32)
    else:
        pos = pos.astype(np.float32)
        col = col.astype(np.float32)
        uv = uv.astype(np.float32)
        idx = idx.astype(np.uint32)

    tris_i = idx.reshape(-1, 3)
    t_v = pos[tris_i]
    fn = np.cross(t_v[:, 1] - t_v[:, 0], t_v[:, 2] - t_v[:, 0])
    normals = np.zeros_like(pos, dtype=np.float32)
    for k in range(3):
        np.add.at(normals, tris_i[:, k], fn)
    lens = np.linalg.norm(normals, axis=1, keepdims=True)
    normals = np.divide(normals, np.maximum(lens, 1e-8)).astype(np.float32)
    return pos, normals, uv, col, idx


def pack_consolidated_glb(
    src_path: Path,
    dst_path: Path,
    world_xf: np.ndarray,
    voxel: float,
    paint_rgba: list[float],
    skip_fn=None,
    node_bucket_fn=None,
    center_buckets=(),
):
    """
    Consolidates high-material Sketchfab GLB down to <= 5 crisp WebGL PBR primitives
    while faithfully preserving embedded texture colors via baked linear COLOR_0.
    Automatically centers X/Z and snaps tire bottom cleanly to Y = 0.000.
    """
    gltf, bin_data = pma.load_glb(src_path)
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    mats = gltf.get("materials", [])
    wms = pma.compute_world_matrices(gltf)
    tex_cache = decode_material_textures(gltf, bin_data)

    # Walk hierarchy to assign node buckets (default single 'Chassis')
    buckets: dict[int, str] = {}

    def walk(ni: int, cur_bk: str):
        nm = nodes[ni].get("name") or ""
        nb = node_bucket_fn(nm, cur_bk) if node_bucket_fn else "Chassis"
        buckets[ni] = nb
        for ch in nodes[ni].get("children", []):
            walk(ch, nb)

    for r in gltf.get("scenes", [{}])[0].get("nodes", []):
        walk(r, "Chassis")

    grouped: dict[tuple[str, str], list] = defaultdict(list)
    all_pts_for_bounds = []

    for ni, n in enumerate(nodes):
        if "mesh" not in n:
            continue
        bk = buckets.get(ni, "Chassis")
        if bk == "SKIP":
            continue
        nm = n.get("name") or ""
        wm = world_xf @ wms[ni]
        for pr in meshes[n["mesh"]].get("primitives", []):
            if pr.get("mode", 4) != 4:
                continue
            attrs = pr.get("attributes", {})
            if "POSITION" not in attrs:
                continue
            mat_idx = pr.get("material", 0)
            mat = mats[mat_idx] if mat_idx < len(mats) else {}
            mname = mat.get("name") or ""

            p = pma.read_accessor(gltf, bin_data, attrs["POSITION"]).astype(np.float64)
            p_w = (wm @ np.hstack([p, np.ones((len(p), 1))]).T).T[:, :3].astype(np.float32)

            if skip_fn and skip_fn(nm, mname, p_w):
                continue

            if "TEXCOORD_0" in attrs:
                uv = pma.read_accessor(gltf, bin_data, attrs["TEXCOORD_0"]).astype(np.float32)
            else:
                uv = np.zeros((len(p_w), 2), dtype=np.float32)

            if "indices" in pr:
                idx = pma.read_accessor(gltf, bin_data, pr["indices"]).astype(np.uint32)
            else:
                idx = np.arange(len(p_w), dtype=np.uint32)

            role = classify_role(mname, mat, nm)
            # Sample true baked vertex color from embedded texture * baseColorFactor
            pbr = mat.get("pbrMetallicRoughness", {})
            bc = np.array(pbr.get("baseColorFactor", [1.0, 1.0, 1.0, 1.0]), dtype=np.float32)
            tex_arr = None
            if "baseColorTexture" in pbr:
                t_i = pbr["baseColorTexture"].get("index")
                tex_arr = tex_cache.get(t_i)
            vcol = sample_uv_linear(uv, tex_arr, bc)

            grouped[(bk, role)].append((p_w, uv, vcol, idx))
            all_pts_for_bounds.append(p_w)

    if not all_pts_for_bounds:
        raise RuntimeError(f"No geometry kept for {src_path.name}")

    stacked = np.vstack(all_pts_for_bounds)
    mn_all = stacked.min(axis=0)
    mx_all = stacked.max(axis=0)
    shift = np.array([0.5 * (mn_all[0] + mx_all[0]), mn_all[1], 0.5 * (mn_all[2] + mx_all[2])], dtype=np.float32)

    role_defs = {
        "Detail_VCol": {"name": "Detail_VCol", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.22, "roughnessFactor": 0.62}},
        "Car_Paint": {"name": "Car_Paint", "pbrMetallicRoughness": {"baseColorFactor": paint_rgba, "metallicFactor": 0.22, "roughnessFactor": 0.24}},
        "Windows_Glass": {"name": "Windows_Glass", "alphaMode": "BLEND", "pbrMetallicRoughness": {"baseColorFactor": [0.06, 0.11, 0.15, 0.62], "metallicFactor": 0.16, "roughnessFactor": 0.05}},
        "Headlight_Lens": {"name": "Headlight_Lens", "emissiveFactor": [0.95, 0.92, 0.80], "pbrMetallicRoughness": {"baseColorFactor": [0.98, 0.98, 0.92, 1.0], "metallicFactor": 0.1, "roughnessFactor": 0.08}},
        "Brake_Light": {"name": "Brake_Light", "emissiveFactor": [0.45, 0.03, 0.02], "pbrMetallicRoughness": {"baseColorFactor": [0.78, 0.06, 0.05, 1.0], "metallicFactor": 0.08, "roughnessFactor": 0.18}},
    }
    role_order = list(role_defs.keys())
    role_to_idx = {r: i for i, r in enumerate(role_order)}

    by_bucket: dict[str, list] = defaultdict(list)
    bucket_bounds: dict[str, list] = {}
    for (bk, role), parts in grouped.items():
        all_p, all_uv, all_c, all_i = [], [], [], []
        voff = 0
        for p, uv, vcol, idx in parts:
            all_p.append(p - shift)
            all_uv.append(uv)
            all_c.append(vcol)
            all_i.append(idx + voff)
            voff += len(p)
        mp = np.vstack(all_p)
        muv = np.vstack(all_uv)
        mc = np.vstack(all_c)
        mi = np.concatenate(all_i)
        vx = voxel * (0.75 if bk.startswith("Wheel_") else 1.0)
        dp, dn, duv, dc, di = decimate_with_colors(mp, muv, mc, mi, vx)
        if len(di) == 0:
            continue
        by_bucket[bk].append((role, dp, dn, duv, dc, di))
        mn = dp.min(axis=0)
        mx = dp.max(axis=0)
        if bk not in bucket_bounds:
            bucket_bounds[bk] = [mn, mx]
        else:
            bucket_bounds[bk][0] = np.minimum(bucket_bounds[bk][0], mn)
            bucket_bounds[bk][1] = np.maximum(bucket_bounds[bk][1], mx)

    out_bin = bytearray()
    out_bvs, out_accs, out_meshes, out_nodes, out_root = [], [], [], [], []

    def append_bv(raw_bytes: bytes, target=None):
        off = len(out_bin)
        out_bin.extend(raw_bytes)
        while len(out_bin) % 4 != 0:
            out_bin.append(0)
        idx = len(out_bvs)
        bv = {"buffer": 0, "byteOffset": off, "byteLength": len(raw_bytes)}
        if target:
            bv["target"] = target
        out_bvs.append(bv)
        return idx

    tot_tris = 0
    tot_prims = 0
    for bk, prims_data in by_bucket.items():
        center = (0.0, 0.0, 0.0)
        if bk in center_buckets:
            mn, mx = bucket_bounds[bk]
            c = 0.5 * (mn + mx)
            center = (float(c[0]), float(c[1]), float(c[2]))

        gl_prims = []
        for role, dp, dn, duv, dc, di in prims_data:
            if bk in center_buckets:
                dp = dp - np.array(center, dtype=np.float32)
            p_bv = append_bv(dp.tobytes(), 34962)
            n_bv = append_bv(dn.tobytes(), 34962)
            u_bv = append_bv(duv.tobytes(), 34962)
            i_bv = append_bv(di.tobytes(), 34963)

            p_acc = len(out_accs)
            out_accs.append({"bufferView": p_bv, "componentType": 5126, "count": len(dp), "type": "VEC3", "min": dp.min(axis=0).tolist(), "max": dp.max(axis=0).tolist()})
            n_acc = len(out_accs)
            out_accs.append({"bufferView": n_bv, "componentType": 5126, "count": len(dn), "type": "VEC3"})
            u_acc = len(out_accs)
            out_accs.append({"bufferView": u_bv, "componentType": 5126, "count": len(duv), "type": "VEC2"})
            i_acc = len(out_accs)
            out_accs.append({"bufferView": i_bv, "componentType": 5125, "count": len(di), "type": "SCALAR"})

            attrs = {"POSITION": p_acc, "NORMAL": n_acc, "TEXCOORD_0": u_acc}
            if role == "Detail_VCol":
                c_bv = append_bv(dc.tobytes(), 34962)
                c_acc = len(out_accs)
                out_accs.append({"bufferView": c_bv, "componentType": 5126, "count": len(dc), "type": "VEC3"})
                attrs["COLOR_0"] = c_acc

            gl_prims.append({"attributes": attrs, "indices": i_acc, "material": role_to_idx[role]})
            tot_tris += len(di) // 3
            tot_prims += 1

        m_idx = len(out_meshes)
        out_meshes.append({"name": bk, "primitives": gl_prims})
        n_idx = len(out_nodes)
        node = {"name": bk, "mesh": m_idx}
        if any(abs(v) > 1e-6 for v in center):
            node["translation"] = list(center)
        out_nodes.append(node)
        out_root.append(n_idx)

    out_gltf = {
        "asset": {"version": "2.0", "generator": "GTA_Kathmandu_Traffic_Consolidator"},
        "scene": 0,
        "scenes": [{"nodes": out_root}],
        "nodes": out_nodes,
        "meshes": out_meshes,
        "materials": [role_defs[r] for r in role_order],
        "accessors": out_accs,
        "bufferViews": out_bvs,
        "buffers": [{"byteLength": len(out_bin)}],
    }
    sz = pma.write_glb(dst_path, out_gltf, bytes(out_bin))
    mn_fin = stacked.min(axis=0) - shift
    mx_fin = stacked.max(axis=0) - shift
    s_fin = mx_fin - mn_fin
    print(f"[CONSOLIDATED] {dst_path.name:24s} | {sz//1024:4d}KB | prims={tot_prims:2d} tris={tot_tris:6d} | size=({s_fin[0]:.2f}, {s_fin[1]:.2f}, {s_fin[2]:.2f}) minY={mn_fin[1]:.3f}")


def pack_textured_grounded_glb(src_path: Path, dst_path: Path, world_xf: np.ndarray, voxel: float, max_img_dim: int = 768):
    """Centers X/Z, snaps tire bottom minY=0.000, decimates if voxel>0, compresses embedded textures cleanly."""
    gltf, bin_data = pma.load_glb(src_path)
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    wms = pma.compute_world_matrices(gltf)

    all_pts = []
    for ni, n in enumerate(nodes):
        if "mesh" not in n:
            continue
        wm = world_xf @ wms[ni]
        for pr in meshes[n["mesh"]].get("primitives", []):
            if "POSITION" not in pr.get("attributes", {}):
                continue
            p = pma.read_accessor(gltf, bin_data, pr["attributes"]["POSITION"]).astype(np.float64)
            pw = (wm @ np.hstack([p, np.ones((len(p), 1))]).T).T[:, :3]
            all_pts.append(pw)
    stacked = np.vstack(all_pts)
    mn, mx = stacked.min(axis=0), stacked.max(axis=0)
    shift = np.array([0.5 * (mn[0] + mx[0]), mn[1], 0.5 * (mn[2] + mx[2])], dtype=np.float32)

    center_xf = world_xf.copy()
    center_xf[:3, 3] -= shift

    def no_op(bk, mn_name):
        return voxel

    pma.rebuild_clean_glb(
        src_path,
        dst_path,
        node_bucket_fn=lambda nm, cur: "Chassis",
        world_transform=center_xf,
        voxel_fn=no_op,
        fix_material_fn=None,
        max_img_dim=max_img_dim,
        center_buckets=(),
    )


def main():
    # 1. Cycle Bike (1 draw call, textured)
    pack_textured_grounded_glb(
        MAT_DIR / "cycle_bike_lowpoly.glb",
        OUT_DIR / "cycle_bike.glb",
        rot_y_mat(0.0, 1.0),
        voxel=0.0,
        max_img_dim=512,
    )

    # 2. Motorbike - Ducati XDiavel S (5 draw calls, textured, scaled 0.80 -> L~2.16m)
    pack_textured_grounded_glb(
        MAT_DIR / "ducati_xdiavel_s.glb",
        OUT_DIR / "commuter_bike.glb",
        rot_y_mat(0.0, 0.80),
        voxel=0.012,
        max_img_dim=512,
    )

    # 3. Scooter - Generic Scooter (consolidated <= 5 draw calls)
    pack_consolidated_glb(
        MAT_DIR / "generic_scooter.glb",
        OUT_DIR / "scooter.glb",
        rot_y_mat(0.0, 1.0),
        voxel=0.022,
        paint_rgba=[0.78, 0.14, 0.16, 1.0],
    )

    # 4. White Taxi - Maruti 800 AC (strip huge studio floor plane, flip -Z -> +Z, scale 0.82 -> L~3.60m)
    def maruti_skip(nm: str, mname: str, p_w: np.ndarray) -> bool:
        if "plane" in nm.lower():
            return True
        sz = p_w.max(axis=0) - p_w.min(axis=0)
        return float(max(sz)) > 5.0

    pack_consolidated_glb(
        MAT_DIR / "maruti_800_ac.glb",
        OUT_DIR / "white_taxi.glb",
        rot_y_mat(math.pi, 0.82),
        voxel=0.044,
        paint_rgba=[0.90, 0.92, 0.94, 1.0],
        skip_fn=maruti_skip,
    )

    # 5. Private Car - 2025 Skoda Octavia Combi (100x scale -> L~4.69m)
    pack_consolidated_glb(
        MAT_DIR / "2025_skoda_octavia_combi.glb",
        OUT_DIR / "skoda_combi.glb",
        rot_y_mat(0.0, 100.0),
        voxel=0.042,
        paint_rgba=[0.55, 0.58, 0.62, 1.0],
    )

    # 6. SUV - 2022 Mahindra Scorpio-N (flip -Z -> +Z, separate Chassis + 4 Wheel_* pivots cleanly)
    def scorpio_n_bucket(nm: str, cur: str) -> str:
        low = nm.lower()
        if "wheel_rf.001" in low:
            return "Wheel_RR"
        if "wheel_rf.002" in low:
            return "Wheel_RL"
        if "wheel_rf.003" in low:
            return "Wheel_FL"
        if low == "wheel_rf" or low.startswith("wheel_rf_wheel_rf"):
            return "Wheel_FR"
        return cur if cur != "Chassis" else "Chassis"

    pack_consolidated_glb(
        MAT_DIR / "2022_mahindra_scorpio-n.glb",
        OUT_DIR / "scorpio_n.glb",
        rot_y_mat(math.pi, 1.0),
        voxel=0.042,
        paint_rgba=[0.11, 0.21, 0.31, 1.0],
        node_bucket_fn=scorpio_n_bucket,
        center_buckets=("Wheel_FR", "Wheel_FL", "Wheel_RR", "Wheel_RL"),
    )

    # 7. City Bus - Nagoya City Bus (1 draw call, textured, rotate -X -> +Z via +pi/2)
    pack_textured_grounded_glb(
        MAT_DIR / "japanese_bus_nagoya_city_bus_aichi.glb",
        OUT_DIR / "nagoya_bus.glb",
        rot_y_mat(math.pi * 0.5, 1.0),
        voxel=0.0,
        max_img_dim=768,
    )

    # 8. Touring / Express Bus - Scania Touring 2026 (strip ground shader planes, scale 0.84 -> L~12.1m)
    def scania_skip(nm: str, mname: str, p_w: np.ndarray) -> bool:
        ml = mname.lower()
        if ml.startswith("shader"):
            return True
        return False

    pack_consolidated_glb(
        MAT_DIR / "scania_touring_2026.glb",
        OUT_DIR / "scania_touring_bus.glb",
        rot_y_mat(0.0, 0.84),
        voxel=0.068,
        paint_rgba=[0.84, 0.86, 0.88, 1.0],
        skip_fn=scania_skip,
    )


if __name__ == "__main__":
    main()
