#!/usr/bin/env python3
"""
Converts user-supplied `materials/` tree & vegetation 3D GLBs into lightweight,
InstancedMesh-ready WebGL2 GLBs (`Y=0` trunk base grounded cleanly, minimal draw calls):
  1. ktm_maple_tree.glb    <- materials/maple_tree.glb (2 mats: bark + leaf, ~5k tris, H~6.8m)
  2. ktm_canopy_tree.glb   <- materials/tree.glb (2 mats: trunk + canopy, decimated 2M->~8k tris, H~7.0m)
  3. ktm_pine_tree.glb     <- materials/pine_forest_at_sunset.glb (FlorasynthTree.001, 2 mats, H~11.5m)
  4. ktm_pine_tree_b.glb   <- materials/pine_forest_at_sunset.glb (FlorasynthTree.002, 2 mats, H~11.5m)
  5. ktm_forest_shrub.glb  <- materials/pine_forest_at_sunset.glb (1.8m cropped tuft cluster of grass_lush, 1 mat)
"""
from __future__ import annotations

import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import process_material_assets as pma

ROOT = Path("/mnt/F22E7F652E7F21B1/gta2")
MAT_DIR = ROOT / "materials"
OUT_DIR = ROOT / "web_twin/assets/models"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def build_veg_subset_glb(
    src_path: Path,
    dst_path: Path,
    scale: float,
    voxel: float,
    keep_node_substr: str | None = None,
    skip_mat_substrs: tuple[str, ...] = (),
    crop_xz_radius: float | None = None,
    max_img_dim: int = 512,
):
    gltf, bin_data = pma.load_glb(src_path)
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    mats = [dict(m) for m in gltf.get("materials", [])]
    wms = pma.compute_world_matrices(gltf)

    # Mark matching subtrees if keep_node_substr is provided
    allowed_nodes = set()
    if keep_node_substr:
        def mark_sub(ni, inside):
            nm = nodes[ni].get("name") or ""
            now_in = inside or (keep_node_substr in nm)
            if now_in:
                allowed_nodes.add(ni)
            for c in nodes[ni].get("children", []):
                mark_sub(c, now_in)
        for r in gltf.get("scenes", [{}])[0].get("nodes", []):
            mark_sub(r, False)

    grouped = defaultdict(list)
    all_pts = []

    for ni, n in enumerate(nodes):
        if "mesh" not in n:
            continue
        if keep_node_substr and ni not in allowed_nodes:
            continue
        wm = wms[ni]
        for pr in meshes[n["mesh"]].get("primitives", []):
            if pr.get("mode", 4) != 4:
                continue
            attrs = pr.get("attributes", {})
            if "POSITION" not in attrs:
                continue
            mat_idx = pr.get("material", 0)
            mname = (mats[mat_idx].get("name") or "").lower() if mat_idx < len(mats) else ""
            if any(sk in mname for sk in skip_mat_substrs):
                continue

            p = pma.read_accessor(gltf, bin_data, attrs["POSITION"]).astype(np.float64)
            p_w = ((wm @ np.hstack([p, np.ones((len(p), 1))]).T).T[:, :3] * scale).astype(np.float32)

            if "TEXCOORD_0" in attrs:
                uv = pma.read_accessor(gltf, bin_data, attrs["TEXCOORD_0"]).astype(np.float32)
            else:
                uv = np.zeros((len(p_w), 2), dtype=np.float32)

            if "indices" in pr:
                idx = pma.read_accessor(gltf, bin_data, pr["indices"]).astype(np.uint32)
            else:
                idx = np.arange(len(p_w), dtype=np.uint32)

            if crop_xz_radius is not None:
                # Pick first dense patch center near origin and crop triangles inside radius
                tris = idx.reshape(-1, 3)
                cx = p_w[tris].mean(axis=1)
                mask = (np.hypot(cx[:, 0], cx[:, 2]) <= crop_xz_radius)
                kept_tris = tris[mask]
                if len(kept_tris) == 0:
                    continue
                used, inv = np.unique(kept_tris.ravel(), return_inverse=True)
                p_w = p_w[used]
                uv = uv[used]
                idx = inv.astype(np.uint32)

            grouped[mat_idx].append((p_w, uv, idx))
            all_pts.append(p_w)

    if not all_pts:
        raise RuntimeError(f"Empty vegetation subset for {dst_path.name}")

    stacked = np.vstack(all_pts)
    mn_all, mx_all = stacked.min(axis=0), stacked.max(axis=0)
    shift = np.array([0.5 * (mn_all[0] + mx_all[0]), mn_all[1], 0.5 * (mn_all[2] + mx_all[2])], dtype=np.float32)

    out_bin = bytearray()
    out_bvs, out_accs = [], []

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

    # Remap used materials & copy only referenced textures
    used_mat_ids = sorted(grouped.keys())
    mat_remap = {old_i: new_i for new_i, old_i in enumerate(used_mat_ids)}
    out_mats = []
    out_texs = []
    out_imgs = []
    tex_remap = {}
    img_remap = {}
    src_texs = gltf.get("textures", [])
    src_imgs = gltf.get("images", [])

    def copy_tex(old_ti):
        if old_ti in tex_remap:
            return tex_remap[old_ti]
        st = dict(src_texs[old_ti])
        old_si = st.get("source")
        if old_si is not None and old_si < len(src_imgs):
            if old_si not in img_remap:
                sim = dict(src_imgs[old_si])
                if "bufferView" in sim:
                    sbv = gltf["bufferViews"][sim["bufferView"]]
                    off = sbv.get("byteOffset", 0)
                    ib = bin_data[off : off + sbv["byteLength"]]
                    comp, mime = pma.compress_image_bytes(ib, max_dim=max_img_dim, jpg_q=82)
                    if mime:
                        sim["mimeType"] = mime
                    sim["bufferView"] = append_bv(comp)
                img_remap[old_si] = len(out_imgs)
                out_imgs.append(sim)
            st["source"] = img_remap[old_si]
        nt_idx = len(out_texs)
        out_texs.append(st)
        tex_remap[old_ti] = nt_idx
        return nt_idx

    for old_i in used_mat_ids:
        m = dict(mats[old_i])
        pbr = dict(m.get("pbrMetallicRoughness", {}))
        for tk in ("baseColorTexture", "metallicRoughnessTexture"):
            if tk in pbr and "index" in pbr[tk]:
                pbr[tk] = dict(pbr[tk])
                pbr[tk]["index"] = copy_tex(pbr[tk]["index"])
        for tk in ("normalTexture", "occlusionTexture", "emissiveTexture"):
            if tk in m and "index" in m[tk]:
                m[tk] = dict(m[tk])
                m[tk]["index"] = copy_tex(m[tk]["index"])
        m["pbrMetallicRoughness"] = pbr
        m["doubleSided"] = True
        if m.get("alphaMode") == "BLEND":
            m["alphaMode"] = "MASK"
            m["alphaCutoff"] = 0.40
        out_mats.append(m)

    gl_prims = []
    tot_tris = 0
    for old_i in used_mat_ids:
        all_p, all_uv, all_i = [], [], []
        voff = 0
        for p, uv, idx in grouped[old_i]:
            all_p.append(p - shift)
            all_uv.append(uv)
            all_i.append(idx + voff)
            voff += len(p)
        mp = np.vstack(all_p)
        muv = np.vstack(all_uv)
        mi = np.concatenate(all_i)
        dp, dn, duv, di = pma.voxel_decimate_and_normals(mp, muv, mi, voxel)
        if len(di) == 0:
            continue
        p_bv = append_bv(dp.tobytes(), 34962)
        n_bv = append_bv(dn.tobytes(), 34962)
        u_bv = append_bv(duv.tobytes(), 34962)
        i_bv = append_bv(di.tobytes(), 34963)
        p_acc = len(out_accs); out_accs.append({"bufferView": p_bv, "componentType": 5126, "count": len(dp), "type": "VEC3", "min": dp.min(axis=0).tolist(), "max": dp.max(axis=0).tolist()})
        n_acc = len(out_accs); out_accs.append({"bufferView": n_bv, "componentType": 5126, "count": len(dn), "type": "VEC3"})
        u_acc = len(out_accs); out_accs.append({"bufferView": u_bv, "componentType": 5126, "count": len(duv), "type": "VEC2"})
        i_acc = len(out_accs); out_accs.append({"bufferView": i_bv, "componentType": 5125, "count": len(di), "type": "SCALAR"})
        gl_prims.append({"attributes": {"POSITION": p_acc, "NORMAL": n_acc, "TEXCOORD_0": u_acc}, "indices": i_acc, "material": mat_remap[old_i]})
        tot_tris += len(di) // 3

    out_gltf = {
        "asset": {"version": "2.0", "generator": "GTA_Kathmandu_Vegetation_Builder"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": dst_path.stem, "mesh": 0}],
        "meshes": [{"name": dst_path.stem, "primitives": gl_prims}],
        "materials": out_mats,
        "textures": out_texs,
        "samplers": gltf.get("samplers", []),
        "images": out_imgs,
        "accessors": out_accs,
        "bufferViews": out_bvs,
        "buffers": [{"byteLength": len(out_bin)}],
    }
    sz = pma.write_glb(dst_path, out_gltf, bytes(out_bin))
    s_fin = mx_all - mn_all
    print(f"[VEG OK] {dst_path.name:24s} | {sz//1024:4d}KB | prims={len(gl_prims)} tris={tot_tris:6d} | size=({s_fin[0]:.2f}, {s_fin[1]:.2f}, {s_fin[2]:.2f})")


def main():
    # 1. Maple Tree (divider ornamental & airport forest): scale 0.022 -> ~7.1m tall shade tree
    build_veg_subset_glb(
        MAT_DIR / "maple_tree.glb",
        OUT_DIR / "ktm_maple_tree.glb",
        scale=0.022,
        voxel=0.06,
        skip_mat_substrs=("groundcover", "grass"),
        max_img_dim=512,
    )

    # 2. Broadleaf Canopy Tree (from tree.glb): scale 32.0 -> ~7.0m tall, ~6-8k tris!
    build_veg_subset_glb(
        MAT_DIR / "tree.glb",
        OUT_DIR / "ktm_canopy_tree.glb",
        scale=32.0,
        voxel=0.22,
        max_img_dim=512,
    )

    # 3. Pine Tree A & B (extracted cleanly from pine_forest_at_sunset.glb)
    build_veg_subset_glb(
        MAT_DIR / "pine_forest_at_sunset.glb",
        OUT_DIR / "ktm_pine_tree.glb",
        scale=0.92,
        voxel=0.18,
        keep_node_substr="FlorasynthTree.001",
        max_img_dim=512,
    )
    build_veg_subset_glb(
        MAT_DIR / "pine_forest_at_sunset.glb",
        OUT_DIR / "ktm_pine_tree_b.glb",
        scale=0.90,
        voxel=0.18,
        keep_node_substr="FlorasynthTree.002",
        max_img_dim=512,
    )

    # 4. Lush Forest Undergrowth / Divider Shrub Tuft (cropped cleanly from grass_lush)
    build_veg_subset_glb(
        MAT_DIR / "pine_forest_at_sunset.glb",
        OUT_DIR / "ktm_forest_shrub.glb",
        scale=1.0,
        voxel=0.03,
        keep_node_substr="grass_lush",
        crop_xz_radius=1.10,
        max_img_dim=512,
    )


if __name__ == "__main__":
    main()
