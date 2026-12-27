#!/usr/bin/env python3
"""
Optimizes, normalizes, and compresses raw 3D glTF/GLB assets from `materials/`
into web-ready, 1:1 metric, +Z-forward, Y=0-grounded GLBs in `web_twin/assets/models/`.
Preserves skinned skeletons (`balen_shah.glb`) and separates rotating wheel pivots (`Chassis` + 4 wheels).
"""

import argparse
import io
import json
import math
import struct
from collections import defaultdict
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC_DIR = ROOT / "materials"
OUT_DIR = ROOT / "web_twin" / "assets" / "models"

NP_COMP = {
    5120: np.int8,
    5121: np.uint8,
    5122: np.int16,
    5123: np.uint16,
    5125: np.uint32,
    5126: np.float32,
}
TYPE_NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def load_glb(path: Path):
    raw = path.read_bytes()
    magic, ver, _ = struct.unpack("<III", raw[:12])
    assert magic == 0x46546C67 and ver == 2
    jlen, jtype = struct.unpack("<II", raw[12:20])
    assert jtype == 0x4E4F534A
    gltf = json.loads(raw[20:20 + jlen].decode("utf-8"))
    pos = 20 + jlen
    bin_data = b""
    if pos + 8 <= len(raw):
        blen, btype = struct.unpack("<II", raw[pos:pos + 8])
        if btype == 0x004E4942:
            bin_data = raw[pos + 8:pos + 8 + blen]
    return gltf, bin_data


def write_glb(path: Path, gltf: dict, bin_bytes: bytes):
    path.parent.mkdir(parents=True, exist_ok=True)
    jbytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(jbytes) % 4 != 0:
        jbytes += b" "
    while len(bin_bytes) % 4 != 0:
        bin_bytes += b"\x00"
    total = 12 + 8 + len(jbytes) + 8 + len(bin_bytes)
    hdr = struct.pack("<III", 0x46546C67, 2, total)
    jh = struct.pack("<II", len(jbytes), 0x4E4F534A)
    bh = struct.pack("<II", len(bin_bytes), 0x004E4942)
    path.write_bytes(hdr + jh + jbytes + bh + bin_bytes)
    return path.stat().st_size


def read_accessor(gltf, bin_data: bytes, acc_idx: int) -> np.ndarray:
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    dtype = NP_COMP[acc["componentType"]]
    ncomp = TYPE_NCOMP[acc["type"]]
    item_bytes = np.dtype(dtype).itemsize * ncomp
    stride = bv.get("byteStride", item_bytes)
    offset = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    count = acc["count"]
    if stride == item_bytes:
        arr = np.frombuffer(bin_data, dtype=dtype, count=count * ncomp, offset=offset).reshape(count, ncomp)
    else:
        arr = np.empty((count, ncomp), dtype=dtype)
        for c in range(ncomp):
            sub_off = offset + c * np.dtype(dtype).itemsize
            arr[:, c] = np.ndarray(shape=(count,), dtype=dtype, buffer=bin_data, offset=sub_off, strides=(stride,))
    arr = np.array(arr, copy=True)
    if acc.get("normalized", False):
        if dtype == np.uint8:
            arr = arr.astype(np.float32) / 255.0
        elif dtype == np.uint16:
            arr = arr.astype(np.float32) / 65535.0
        elif dtype == np.int8:
            arr = np.maximum(arr.astype(np.float32) / 127.0, -1.0)
        elif dtype == np.int16:
            arr = np.maximum(arr.astype(np.float32) / 32767.0, -1.0)
    return arr.ravel() if ncomp == 1 else arr


def compress_image_bytes(img_bytes: bytes, max_dim=1024, jpg_q=84) -> tuple[bytes, str]:
    try:
        im = Image.open(io.BytesIO(img_bytes))
        has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
        if has_alpha:
            im = im.convert("RGBA")
            alpha_ext = im.getchannel("A").getextrema()
            if alpha_ext[0] >= 252:
                has_alpha = False
                im = im.convert("RGB")
        else:
            im = im.convert("RGB")
        if max(im.size) > max_dim:
            im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        if has_alpha:
            im.save(buf, format="PNG", optimize=True)
            mime = "image/png"
        else:
            im.save(buf, format="JPEG", quality=jpg_q, optimize=True)
            mime = "image/jpeg"
        out = buf.getvalue()
        return (out, mime) if len(out) < len(img_bytes) else (img_bytes, None)
    except Exception:
        return img_bytes, None


def mat4_trs(t=None, r=None, s=None):
    M = np.eye(4, dtype=np.float64)
    if s is not None:
        M = M @ np.diag([s[0], s[1], s[2], 1.0])
    if r is not None:
        x, y, z, w = r
        R = np.array([
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0],
            [0, 0, 0, 1],
        ], dtype=np.float64)
        M = R @ M
    if t is not None:
        T = np.eye(4, dtype=np.float64)
        T[:3, 3] = t
        M = T @ M
    return M


def compute_world_matrices(gltf):
    nodes = gltf.get("nodes", [])
    wm = [np.eye(4, dtype=np.float64) for _ in nodes]

    def dfs(ni, pm):
        n = nodes[ni]
        if "matrix" in n:
            lm = np.array(n["matrix"], dtype=np.float64).reshape(4, 4).T
        else:
            lm = mat4_trs(n.get("translation"), n.get("rotation"), n.get("scale"))
        wm[ni] = pm @ lm
        for c in n.get("children", []):
            dfs(c, wm[ni])

    for root in gltf.get("scenes", [{}])[0].get("nodes", []):
        dfs(root, np.eye(4))
    return wm


def optimize_skinned_character(src_path: Path, dst_path: Path, max_dim=768):
    """Compresses embedded textures inside rigged/skinned glTF while keeping skeleton 100% intact."""
    gltf, bin_data = load_glb(src_path)
    bvs = gltf.get("bufferViews", [])
    imgs = gltf.get("images", [])
    img_bvs = {im["bufferView"]: im for im in imgs if "bufferView" in im}

    new_bin = bytearray()
    new_bvs = []
    for bv_idx, bv in enumerate(bvs):
        off = bv.get("byteOffset", 0)
        chunk = bin_data[off:off + bv["byteLength"]]
        if bv_idx in img_bvs:
            im = img_bvs[bv_idx]
            comp_bytes, new_mime = compress_image_bytes(chunk, max_dim=max_dim, jpg_q=84)
            if new_mime:
                im["mimeType"] = new_mime
            chunk = comp_bytes
        new_off = len(new_bin)
        new_bin.extend(chunk)
        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        nbv = dict(bv)
        nbv["byteOffset"] = new_off
        nbv["byteLength"] = len(chunk)
        new_bvs.append(nbv)

    gltf["bufferViews"] = new_bvs
    gltf["buffers"] = [{"byteLength": len(new_bin)}]
    out_sz = write_glb(dst_path, gltf, bytes(new_bin))
    print(f"[CHARACTER OK] {dst_path.name}: {src_path.stat().st_size/1048576:.2f}MB -> {out_sz/1048576:.2f}MB")


def voxel_decimate_and_normals(pos: np.ndarray, uv: np.ndarray, idx: np.ndarray, voxel: float):
    """Fast UV-preserving spatial vertex clustering + smooth area-weighted normals."""
    if len(idx) == 0:
        return pos, np.zeros_like(pos), uv, idx
    tris = idx.reshape(-1, 3)
    if voxel > 0:
        q = np.floor(pos / voxel).astype(np.int64)
        # Map 3D integer tuple to unique compact id via structured view
        q_view = np.ascontiguousarray(q).view([("x", np.int64), ("y", np.int64), ("z", np.int64)]).ravel()
        _, uniq_first, inv = np.unique(q_view, return_index=True, return_inverse=True)
        # Average positions in each cluster cell for smooth centroid preservation
        n_clust = len(uniq_first)
        new_pos = np.zeros((n_clust, 3), dtype=np.float32)
        np.add.at(new_pos, inv, pos)
        counts = np.bincount(inv, minlength=n_clust).astype(np.float32)[:, None]
        new_pos /= np.maximum(counts, 1.0)
        new_uv = uv[uniq_first]
        mapped_tris = inv[tris]
        keep = (mapped_tris[:, 0] != mapped_tris[:, 1]) & (mapped_tris[:, 1] != mapped_tris[:, 2]) & (mapped_tris[:, 2] != mapped_tris[:, 0])
        mapped_tris = mapped_tris[keep]
        # Remove unused vertices after degenerate cull
        if len(mapped_tris) == 0:
            return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.float32), np.zeros((0, 2), np.float32), np.zeros((0,), np.uint32)
        used, remap_inv = np.unique(mapped_tris.ravel(), return_inverse=True)
        pos = new_pos[used]
        uv = new_uv[used]
        idx = remap_inv.astype(np.uint32)
    else:
        pos = pos.astype(np.float32)
        uv = uv.astype(np.float32)
        idx = idx.astype(np.uint32)

    # Recompute smooth vertex normals weighted by face area
    tris_i = idx.reshape(-1, 3)
    t_v = pos[tris_i]
    fn = np.cross(t_v[:, 1] - t_v[:, 0], t_v[:, 2] - t_v[:, 0])
    normals = np.zeros_like(pos, dtype=np.float32)
    for k in range(3):
        np.add.at(normals, tris_i[:, k], fn)
    lens = np.linalg.norm(normals, axis=1, keepdims=True)
    normals = np.divide(normals, np.maximum(lens, 1e-8)).astype(np.float32)
    return pos, normals, uv, idx


def rebuild_clean_glb(
    src_path: Path,
    dst_path: Path,
    node_bucket_fn,
    world_transform: np.ndarray,
    voxel_fn,
    fix_material_fn=None,
    max_img_dim=1024,
    center_buckets=(),
):
    """
    Flattens a high-poly multi-node glTF into clean named nodes (e.g. Chassis + 4 Wheels),
    merges primitives per (bucket, material), voxel-decimates cleanly, and compresses textures.
    """
    gltf, bin_data = load_glb(src_path)
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    mats = [dict(m) for m in gltf.get("materials", [])]
    wms = compute_world_matrices(gltf)

    # Assign each node to a named bucket by propagating parent wheel tags downward
    buckets = {}

    def walk(ni, cur_bucket):
        n = nodes[ni]
        nb = node_bucket_fn(n.get("name") or "", cur_bucket)
        buckets[ni] = nb
        for c in n.get("children", []):
            walk(c, nb)

    for r in gltf.get("scenes", [{}])[0].get("nodes", []):
        walk(r, "Chassis")

    grouped = defaultdict(list)  # (bucket, mat_idx) -> list of (pos, uv, idx)
    for ni, n in enumerate(nodes):
        if "mesh" not in n:
            continue
        bk = buckets.get(ni, "Chassis")
        if bk == "SKIP":
            continue
        wm = world_transform @ wms[ni]
        mesh = meshes[n["mesh"]]
        for pr in mesh.get("primitives", []):
            if pr.get("mode", 4) != 4:
                continue
            attrs = pr.get("attributes", {})
            if "POSITION" not in attrs:
                continue
            mat_idx = pr.get("material", 0)
            mname = (mats[mat_idx].get("name") or "") if mat_idx < len(mats) else ""
            if mname.lower() in ("stitch",) and "fortuner" in src_path.name.lower():
                continue  # Strip microscopic stitch polygons

            p = read_accessor(gltf, bin_data, attrs["POSITION"]).astype(np.float64)
            p_h = np.hstack([p, np.ones((len(p), 1), dtype=np.float64)])
            p_w = (wm @ p_h.T).T[:, :3].astype(np.float32)

            if "TEXCOORD_0" in attrs:
                uv = read_accessor(gltf, bin_data, attrs["TEXCOORD_0"]).astype(np.float32)
            else:
                uv = np.zeros((len(p_w), 2), dtype=np.float32)

            if "indices" in pr:
                idx = read_accessor(gltf, bin_data, pr["indices"]).astype(np.uint32)
            else:
                idx = np.arange(len(p_w), dtype=np.uint32)

            grouped[(bk, mat_idx)].append((p_w, uv, idx))

    if fix_material_fn:
        for i, m in enumerate(mats):
            fix_material_fn(m, i)

    out_bin = bytearray()
    out_bvs = []
    out_accs = []
    out_meshes = []
    out_nodes = []
    out_root = []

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

    # Copy & compress images
    out_imgs = []
    for im in gltf.get("images", []):
        nim = dict(im)
        if "bufferView" in im:
            sbv = gltf["bufferViews"][im["bufferView"]]
            off = sbv.get("byteOffset", 0)
            ib = bin_data[off:off + sbv["byteLength"]]
            comp, new_mime = compress_image_bytes(ib, max_dim=max_img_dim, jpg_q=84)
            if new_mime:
                nim["mimeType"] = new_mime
            nim["bufferView"] = append_bv(comp)
        out_imgs.append(nim)

    # Collect per-bucket arrays and center specified rotating wheel pivots
    by_bucket = defaultdict(list)
    bucket_bounds = {}
    for (bk, mat_idx), parts in grouped.items():
        all_p, all_uv, all_i = [], [], []
        voff = 0
        for p, uv, idx in parts:
            all_p.append(p)
            all_uv.append(uv)
            all_i.append(idx + voff)
            voff += len(p)
        mp = np.vstack(all_p)
        muv = np.vstack(all_uv)
        mi = np.concatenate(all_i)
        mname = (mats[mat_idx].get("name") or "") if mat_idx < len(mats) else ""
        vox = voxel_fn(bk, mname)
        dp, dn, duv, di = voxel_decimate_and_normals(mp, muv, mi, vox)
        if len(di) == 0:
            continue
        by_bucket[bk].append((mat_idx, dp, dn, duv, di))
        mn = dp.min(axis=0)
        mx = dp.max(axis=0)
        if bk not in bucket_bounds:
            bucket_bounds[bk] = [mn, mx]
        else:
            bucket_bounds[bk][0] = np.minimum(bucket_bounds[bk][0], mn)
            bucket_bounds[bk][1] = np.maximum(bucket_bounds[bk][1], mx)

    tot_tris = 0
    for bk, prims_data in by_bucket.items():
        center = (0.0, 0.0, 0.0)
        if bk in center_buckets:
            mn, mx = bucket_bounds[bk]
            c = 0.5 * (mn + mx)
            center = (float(c[0]), float(c[1]), float(c[2]))

        gl_prims = []
        for mat_idx, dp, dn, duv, di in prims_data:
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
            gl_prims.append({"attributes": {"POSITION": p_acc, "NORMAL": n_acc, "TEXCOORD_0": u_acc}, "indices": i_acc, "material": mat_idx})
            tot_tris += len(di) // 3

        m_idx = len(out_meshes)
        out_meshes.append({"name": bk, "primitives": gl_prims})
        n_idx = len(out_nodes)
        node = {"name": bk, "mesh": m_idx}
        if any(abs(v) > 1e-6 for v in center):
            node["translation"] = list(center)
        out_nodes.append(node)
        out_root.append(n_idx)

    out_gltf = {
        "asset": {"version": "2.0", "generator": "GTA Kathmandu Asset Optimizer"},
        "scene": 0,
        "scenes": [{"nodes": out_root}],
        "nodes": out_nodes,
        "meshes": out_meshes,
        "materials": mats,
        "textures": gltf.get("textures", []),
        "samplers": gltf.get("samplers", []),
        "images": out_imgs,
        "accessors": out_accs,
        "bufferViews": out_bvs,
        "buffers": [{"byteLength": len(out_bin)}],
    }
    sz = write_glb(dst_path, out_gltf, bytes(out_bin))
    print(f"[OPTIMIZED OK] {dst_path.name}: tris={tot_tris:,} | {src_path.stat().st_size/1048576:.2f}MB -> {sz/1048576:.2f}MB | nodes={[n['name'] for n in out_nodes]}")


def enhance_a319_livery_texture(img_bytes: bytes, max_dim=2048) -> tuple[bytes, str]:
    """Refines A319 fuselage atlas: lowers clipped white to pearl #E6E9EE and crispens panel/window contrast."""
    im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    if max(im.size) > max_dim:
        im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    arr = np.asarray(im, dtype=np.float32)
    # Softly pull clipped studio white [245..255] down to realistic sun-safe pearl [222..234] while keeping dark windows/turbines rich
    lum = arr.mean(axis=2, keepdims=True)
    pearl_mask = np.clip((lum - 210.0) / 45.0, 0.0, 1.0)
    arr = arr * (1.0 - 0.09 * pearl_mask)
    out_im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGB")
    buf = io.BytesIO()
    out_im.save(buf, format="JPEG", quality=88, optimize=True)
    return buf.getvalue(), "image/jpeg"


def process_plane_assets():
    # 6A. Airbus A319 (a319_plane.glb): scale length 498.008 -> 33.84m, +Z forward, built-in landing gear at Y=0
    a319_scale = 33.84 / 498.008
    T_a319 = mat4_trs(t=[0.0, 0.0, 0.0], s=[a319_scale, a319_scale, a319_scale])

    def a319_fix_mat(m, _):
        pbr = m.setdefault("pbrMetallicRoughness", {})
        pbr["metallicFactor"] = 0.14
        pbr["roughnessFactor"] = 0.30

    rebuild_clean_glb(
        SRC_DIR / "a319_plane.glb",
        OUT_DIR / "tia_a319.glb",
        lambda nm, cur: "Airframe",
        T_a319,
        lambda bk, mn: 0.0,  # Keep crisp 11k tri geometry intact
        fix_material_fn=a319_fix_mat,
        max_img_dim=2048,
    )
    # Apply pearl-tone & contrast refinement to embedded A319 atlas inside tia_a319.glb
    gltf, bdata = load_glb(OUT_DIR / "tia_a319.glb")
    bvs = gltf["bufferViews"]
    img_bvs = {im["bufferView"]: im for im in gltf.get("images", []) if "bufferView" in im}
    new_bin = bytearray()
    new_bvs = []
    for bv_i, bv in enumerate(bvs):
        off = bv.get("byteOffset", 0)
        chunk = bdata[off:off + bv["byteLength"]]
        if bv_i in img_bvs:
            chunk, mime = enhance_a319_livery_texture(chunk, max_dim=2048)
            img_bvs[bv_i]["mimeType"] = mime
        nb = dict(bv)
        nb["byteOffset"] = len(new_bin)
        nb["byteLength"] = len(chunk)
        new_bin.extend(chunk)
        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        new_bvs.append(nb)
    gltf["bufferViews"] = new_bvs
    gltf["buffers"] = [{"byteLength": len(new_bin)}]
    sz_a319 = write_glb(OUT_DIR / "tia_a319.glb", gltf, bytes(new_bin))
    print(f"[PLANE TEXTURE ENHANCED] tia_a319.glb -> {sz_a319/1048576:.2f}MB")

    # 6B. Airbus A330 Widebody (raf_voyager_aeroplane_private_plane.glb): scale span 129.419 -> 60.3m, Y_min=0, +Z forward
    wb_scale = 60.3 / 129.419
    T_wb = mat4_trs(t=[0.0, 18.9707 * wb_scale, 0.0], s=[wb_scale, wb_scale, wb_scale])

    def wb_fix_mat(m, _):
        nm = (m.get("name") or "").lower()
        pbr = m.setdefault("pbrMetallicRoughness", {})
        if "fusel" in nm or "wing" in nm or "tail" in nm:
            pbr["metallicFactor"] = 0.14
            pbr["roughnessFactor"] = 0.28
        elif "window" in nm and "frame" not in nm:
            pbr["metallicFactor"] = 0.65
            pbr["roughnessFactor"] = 0.08
        elif "engine" in nm or "exhaust" in nm:
            pbr["metallicFactor"] = 0.72
            pbr["roughnessFactor"] = 0.34

    rebuild_clean_glb(
        SRC_DIR / "raf_voyager_aeroplane_private_plane.glb",
        OUT_DIR / "tia_widebody.glb",
        lambda nm, cur: "Widebody",
        T_wb,
        lambda bk, mn: 0.045,  # ~97.6k -> ~32k tris with smooth area-weighted normals
        fix_material_fn=wb_fix_mat,
        max_img_dim=768,
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--planes-only", action="store_true")
    args = parser.parse_args()
    if args.planes_only:
        process_plane_assets()
        return
    # 1. Balen Shah Rigged Character (preserve skinning/bones, compress textures)
    optimize_skinned_character(SRC_DIR / "balen_shah.glb", OUT_DIR / "balen_shah.glb", max_dim=768)

    # 2. Toyota Fortuner 2021 (1.83M -> ~80k tris, 137MB -> ~4MB, Y=0 grounded, wheelbase centered on Z=0)
    T_fort = np.eye(4, dtype=np.float64)
    T_fort[:3, 3] = [0.0, 0.0046, 0.229]

    def fort_bucket(nm, cur):
        for w in ("WHEEL_LF", "WHEEL_RF", "WHEEL_LR", "WHEEL_RR"):
            if nm == w:
                return w
        return cur

    def fort_voxel(bk, mname):
        ml = mname.lower()
        if bk.startswith("WHEEL_"):
            return 0.015
        if "carpaint" in ml or "chrome" in ml or "glass" in ml or "tailight" in ml or "material_4" in ml:
            return 0.014
        if "_int" in ml or "seat" in ml or "leather" in ml or "plastic" in ml or "egg" in ml:
            return 0.036
        return 0.022

    rebuild_clean_glb(
        SRC_DIR / "toyota_fortuner_2021.glb",
        OUT_DIR / "toyota_fortuner.glb",
        fort_bucket,
        T_fort,
        fort_voxel,
        max_img_dim=1024,
        center_buckets=("WHEEL_LF", "WHEEL_RF", "WHEEL_LR", "WHEEL_RR"),
    )

    # 3. Mahindra Scorpio Real: compute exact yaw alignment + scale from its 4 tyre centroids
    # Front vector (Back -> Front): from LB(2.6528, 2.3785) to LF(-5.0406, 2.0384) -> (-7.6934, -0.3401)
    vx, vz = -7.6934, -0.3401
    ang_cur = math.atan2(vx, vz)  # heading relative to +Z
    yaw_corr = -ang_cur  # rotate around +Y by -ang_cur so front aligns strictly to +Z!
    sc_scale = 4.456 / 12.8345
    R_y = mat4_trs(r=[0, math.sin(yaw_corr * 0.5), 0, math.cos(yaw_corr * 0.5)])
    S_sc = mat4_trs(s=[sc_scale, sc_scale, sc_scale])
    M_rot = R_y @ S_sc
    # Find midpoint of 4 tyre centroids after M_rot so XZ=(0,0) and Y_min=0
    tyre_raw = np.array([
        [-5.0406, -1.2586, 2.0384, 1.0],
        [-4.8452, -1.2528, -2.4761, 1.0],
        [2.6528, -1.2530, 2.3785, 1.0],
        [2.8420, -1.2530, -2.1339, 1.0],
    ])
    tyre_rot = (M_rot @ tyre_raw.T).T[:, :3]
    mid_xz = tyre_rot.mean(axis=0)
    T_sc = M_rot.copy()
    T_sc[0, 3] = -mid_xz[0]
    T_sc[1, 3] = 2.2764 * sc_scale
    T_sc[2, 3] = -mid_xz[2]

    def scorp_bucket(nm, cur):
        nl = nm.lower()
        if nl.startswith("lf_"):
            return "Wheel_FL"
        if nl.startswith("rf_"):
            return "Wheel_FR"
        if nl.startswith("lb_"):
            return "Wheel_RL"
        if nl.startswith("rb_"):
            return "Wheel_RR"
        return cur

    def scorp_fix_mat(m, _):
        pbr = m.setdefault("pbrMetallicRoughness", {})
        bc = pbr.get("baseColorFactor")
        if m.get("alphaMode") == "BLEND" and bc and bc[3] < 0.05:
            bc[3] = 1.0
            m.pop("alphaMode", None)

    rebuild_clean_glb(
        SRC_DIR / "mahindra_scorpio.glb",
        OUT_DIR / "mahindra_scorpio_real.glb",
        scorp_bucket,
        T_sc,
        lambda bk, mn: 0.008 if bk.startswith("Wheel_") else 0.011,
        fix_material_fn=scorp_fix_mat,
        max_img_dim=1024,
        center_buckets=("Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"),
    )

    # 4. Dharahara Sundhara Hero Landmark (scale height 25.63m -> 72.0m, ground base Y=0.0)
    dh_scale = 72.0 / 25.6329
    T_dh = mat4_trs(t=[0.0, -0.1453 * dh_scale, 0.0], s=[dh_scale, dh_scale, dh_scale])
    rebuild_clean_glb(
        SRC_DIR / "dharahara.glb",
        OUT_DIR / "dharahara.glb",
        lambda nm, cur: "Dharahara",
        T_dh,
        lambda bk, mn: 0.075,
        max_img_dim=768,
    )

    # 5. Post-Fire Ruins & Rubble Props from apocalyptic_city.glb (for BICC/Singha Durbar 2026 Post-Fire Era Toggle)
    def ruin_bucket(nm, cur):
        if nm in ("Object_8", "Object_15", "Object_19"):
            return "RubblePile"
        if nm in ("Object_25", "Object_27"):
            return "DamagedFacade"
        return "SKIP"

    T_ruin = mat4_trs(s=[0.014, 0.014, 0.014])
    rebuild_clean_glb(
        SRC_DIR / "apocalyptic_city.glb",
        OUT_DIR / "postfire_ruins.glb",
        ruin_bucket,
        T_ruin,
        lambda bk, mn: 0.03,
        max_img_dim=512,
        center_buckets=("RubblePile", "DamagedFacade"),
    )
    process_plane_assets()


if __name__ == "__main__":
    main()
