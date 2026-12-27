#!/usr/bin/env python3
"""
Builds high-detail, UV-mapped PBR 3D glTF 2.0 binary (.glb) models for Kathmandu's
signature public transit vehicles, photo-matched to `materials/`:
  1. Safa Tempo 3-Wheeler EV       -> web_twin/assets/models/safa_tempo.glb
  2. Nepal Yatayat Valley Minibus  -> web_twin/assets/models/nepal_yatayat_bus.glb
  3. Sajha Yatayat 9m City EV Bus  -> web_twin/assets/models/sajha_ev_bus.glb

Conventions:
  - Right-handed glTF / Three.js: +Z forward, +Y up, +X left (LHT boarding), -X right (RHD driver)
  - Tire bottom sits strictly at Y = 0.000
  - Separate Chassis + Wheel_* nodes so both KathmanduTrafficManager (static clone)
    and scorpio.js (live Wheel_* spin & steer) work seamlessly with <= 6 draw calls per clone.
"""
from __future__ import annotations

import io
import json
import math
import os
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path("/mnt/F22E7F652E7F21B1/gta2")
OUT_MODELS = ROOT / "web_twin/assets/models"
QA_DIR = ROOT / "Documentation/Traffic_Crowd_Road_QA"
FONT_DEVA_BOLD = str(ROOT / "web_twin/assets/fonts/NotoSansDevanagari-Bold.ttf")
FONT_LATIN_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

OUT_MODELS.mkdir(parents=True, exist_ok=True)
QA_DIR.mkdir(parents=True, exist_ok=True)


def get_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def draw_mixed_text(draw: ImageDraw.ImageDraw, xy: tuple[float, float], text: str, size: int, fill):
    """Renders mixed Devanagari + Latin text cleanly using the appropriate bold font per run."""
    x, y = xy
    f_deva = get_font(FONT_DEVA_BOLD, size)
    f_lat = get_font(FONT_LATIN_BOLD, max(10, int(size * 0.88)))
    runs = []
    cur = ""
    cur_is_deva = None
    for ch in text:
        is_d = "\u0900" <= ch <= "\u097F"
        if cur_is_deva is None or is_d == cur_is_deva:
            cur += ch
            cur_is_deva = is_d
        else:
            runs.append((cur, cur_is_deva))
            cur = ch
            cur_is_deva = is_d
    if cur:
        runs.append((cur, cur_is_deva))
    for seg, is_d in runs:
        f = f_deva if is_d else f_lat
        dy = 0 if is_d else int(size * 0.10)
        draw.text((x, y + dy), seg, font=f, fill=fill)
        bbox = draw.textbbox((0, 0), seg, font=f)
        x += (bbox[2] - bbox[0]) + 4


# ---------------------------------------------------------------------------
# Lightweight Multi-Material Mesh Builder (supports clean quads, boxes, prisms,
# lofted profiles, cylinders, toruses, and explicit UV boxes)
# ---------------------------------------------------------------------------
class MatMeshBuilder:
    def __init__(self):
        # bucket_name -> dict(pos=[], norm=[], uv=[], idx=[])
        self.buckets: dict[str, dict[str, list]] = {}

    def _b(self, name: str):
        if name not in self.buckets:
            self.buckets[name] = {"pos": [], "norm": [], "uv": [], "idx": []}
        return self.buckets[name]

    def add_quad(
        self,
        mat: str,
        p0: tuple[float, float, float],
        p1: tuple[float, float, float],
        p2: tuple[float, float, float],
        p3: tuple[float, float, float],
        uv0=(0.0, 0.0),
        uv1=(1.0, 0.0),
        uv2=(1.0, 1.0),
        uv3=(0.0, 1.0),
    ):
        """Adds CCW quad (p0->p1->p2->p3) with auto outward normal & Pillow top-left UV (v flipped)."""
        b = self._b(mat)
        a = np.array(p0, dtype=np.float32)
        bb = np.array(p1, dtype=np.float32)
        c = np.array(p2, dtype=np.float32)
        d = np.array(p3, dtype=np.float32)
        n = np.cross(bb - a, d - a)
        ln = float(np.linalg.norm(n))
        n = (n / ln) if ln > 1e-7 else np.array([0.0, 1.0, 0.0], dtype=np.float32)
        base = len(b["pos"])
        for pt, uv in ((a, uv0), (bb, uv1), (c, uv2), (d, uv3)):
            b["pos"].append((float(pt[0]), float(pt[1]), float(pt[2])))
            b["norm"].append((float(n[0]), float(n[1]), float(n[2])))
            # glTF UV origin is top-left when image is PIL standard row-top-down
            b["uv"].append((float(uv[0]), float(uv[1])))
        b["idx"].extend([base, base + 1, base + 2, base, base + 2, base + 3])

    def add_tri(self, mat: str, p0, p1, p2, uv0=(0.0, 0.0), uv1=(1.0, 0.0), uv2=(0.5, 1.0)):
        b = self._b(mat)
        a = np.array(p0, dtype=np.float32)
        bb = np.array(p1, dtype=np.float32)
        c = np.array(p2, dtype=np.float32)
        n = np.cross(bb - a, c - a)
        ln = float(np.linalg.norm(n))
        n = (n / ln) if ln > 1e-7 else np.array([0.0, 1.0, 0.0], dtype=np.float32)
        base = len(b["pos"])
        for pt, uv in ((a, uv0), (bb, uv1), (c, uv2)):
            b["pos"].append((float(pt[0]), float(pt[1]), float(pt[2])))
            b["norm"].append((float(n[0]), float(n[1]), float(n[2])))
            b["uv"].append((float(uv[0]), float(uv[1])))
        b["idx"].extend([base, base + 1, base + 2])

    def add_box(
        self,
        mat: str,
        cx: float,
        cy: float,
        cz: float,
        sx: float,
        sy: float,
        sz: float,
        uv_front=(0.0, 0.0, 1.0, 1.0),
        uv_back=None,
        uv_left=None,
        uv_right=None,
        uv_top=None,
        uv_bottom=None,
        rx: float = 0.0,
        ry: float = 0.0,
        rz: float = 0.0,
    ):
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        uv_back = uv_back or uv_front
        uv_left = uv_left or uv_front
        uv_right = uv_right or uv_front
        uv_top = uv_top or uv_front
        uv_bottom = uv_bottom or uv_front

        # Local corners
        def tx(x, y, z):
            if rx:
                ca, sa = math.cos(rx), math.sin(rx)
                y, z = y * ca - z * sa, y * sa + z * ca
            if ry:
                ca, sa = math.cos(ry), math.sin(ry)
                x, z = x * ca + z * sa, -x * sa + z * ca
            if rz:
                ca, sa = math.cos(rz), math.sin(rz)
                x, y = x * ca - y * sa, x * sa + y * ca
            return (cx + x, cy + y, cz + z)

        def ruv(r):
            u0, v0, u1, v1 = r
            return (u0, v1), (u1, v1), (u1, v0), (u0, v0)

        # +Z front
        u0, u1, u2, u3 = ruv(uv_front)
        self.add_quad(mat, tx(-hx, -hy, +hz), tx(+hx, -hy, +hz), tx(+hx, +hy, +hz), tx(-hx, +hy, +hz), u0, u1, u2, u3)
        # -Z back
        u0, u1, u2, u3 = ruv(uv_back)
        self.add_quad(mat, tx(+hx, -hy, -hz), tx(-hx, -hy, -hz), tx(-hx, +hy, -hz), tx(+hx, +hy, -hz), u0, u1, u2, u3)
        # +X left (boarding side in LHT; standing outside looking at +X sees -Z left -> +Z right)
        u0, u1, u2, u3 = ruv(uv_left)
        self.add_quad(mat, tx(+hx, -hy, +hz), tx(+hx, -hy, -hz), tx(+hx, +hy, -hz), tx(+hx, +hy, +hz), u0, u1, u2, u3)
        # -X right (driver side; standing outside looking at -X sees +Z left -> -Z right)
        u0, u1, u2, u3 = ruv(uv_right)
        self.add_quad(mat, tx(-hx, -hy, -hz), tx(-hx, -hy, +hz), tx(-hx, +hy, +hz), tx(-hx, +hy, -hz), u0, u1, u2, u3)
        # +Y top
        u0, u1, u2, u3 = ruv(uv_top)
        self.add_quad(mat, tx(-hx, +hy, +hz), tx(+hx, +hy, +hz), tx(+hx, +hy, -hz), tx(-hx, +hy, -hz), u0, u1, u2, u3)
        # -Y bottom
        u0, u1, u2, u3 = ruv(uv_bottom)
        self.add_quad(mat, tx(-hx, -hy, -hz), tx(+hx, -hy, -hz), tx(+hx, -hy, +hz), tx(-hx, -hy, +hz), u0, u1, u2, u3)

    def add_profile_extrude_x(self, mat: str, yz_poly: list[tuple[float, float]], x_min: float, x_max: float, uv_side=(0, 0, 1, 1), uv_edge=(0, 0, 1, 1)):
        """Extrudes a 2D closed (y, z) profile along X from x_min to x_max. Handles arbitrary sloped silhouettes!"""
        pts = yz_poly
        n = len(pts)
        ys = [p[0] for p in pts]
        zs = [p[1] for p in pts]
        y0, y1 = min(ys), max(ys)
        z0, z1 = min(zs), max(zs)
        dy = max(1e-5, y1 - y0)
        dz = max(1e-5, z1 - z0)
        u0, v0, u1, v1 = uv_side

        # Side caps by fan around centroid (profile should be convex/star-shaped around centroid)
        cy = sum(ys) / n
        cz = sum(zs) / n

        def map_uv_left(y, z):  # +X face: +Z is left (u0), -Z is right (u1)
            return (u0 + ((z1 - z) / dz) * (u1 - u0), v0 + ((y1 - y) / dy) * (v1 - v0))

        def map_uv_right(y, z):  # -X face: -Z is left (u0), +Z is right (u1)
            return (u0 + ((z - z0) / dz) * (u1 - u0), v0 + ((y1 - y) / dy) * (v1 - v0))

        # Check polygon winding in (z, y) for outward normals
        area = 0.0
        for i in range(n):
            y_a, z_a = pts[i]
            y_b, z_b = pts[(i + 1) % n]
            area += z_a * y_b - z_b * y_a
        if area < 0:
            pts = list(reversed(pts))

        for i in range(n):
            ya, za = pts[i]
            yb, zb = pts[(i + 1) % n]
            # +X side (+n = +X): in (z, y), (yb-ya)*(zb-za)... wait: cross((0, ya-cy, za-cz), (0, yb-cy, zb-cz))
            # = ( (ya-cy)*(zb-cz) - (za-cz)*(yb-cy), 0, 0 )
            # Wait: z_a*y_b - z_b*y_a > 0 => (yb-cy)*(za-cz) - (ya-cy)*(zb-cz) > 0, so reverse for +X!
            self.add_tri(
                mat,
                (x_max, cy, cz),
                (x_max, yb, zb),
                (x_max, ya, za),
                map_uv_left(cy, cz),
                map_uv_left(yb, zb),
                map_uv_left(ya, za),
            )
            # -X side
            self.add_tri(
                mat,
                (x_min, cy, cz),
                (x_min, ya, za),
                (x_min, yb, zb),
                map_uv_right(cy, cz),
                map_uv_right(ya, za),
                map_uv_right(yb, zb),
            )
            # Edge band between x_min and x_max
            eu0, ev0, eu1, ev1 = uv_edge
            self.add_quad(
                mat,
                (x_min, ya, za),
                (x_max, ya, za),
                (x_max, yb, zb),
                (x_min, yb, zb),
                (eu0, ev1), (eu1, ev1), (eu1, ev0), (eu0, ev0),
            )

    def add_cylinder_x(
        self,
        mat: str,
        cx: float,
        cy: float,
        cz: float,
        radius: float,
        width: float,
        segs: int = 24,
        uv_rect=(0.0, 0.0, 1.0, 1.0),
        uv_cap=None,
    ):
        hx = width * 0.5
        u0, v0, u1, v1 = uv_rect
        cu0, cv0, cu1, cv1 = uv_cap or uv_rect
        cuc, cvc = 0.5 * (cu0 + cu1), 0.5 * (cv0 + cv1)
        cr_u, cr_v = 0.5 * (cu1 - cu0), 0.5 * (cv1 - cv0)

        for i in range(segs):
            a0 = (i / segs) * math.tau
            a1 = ((i + 1) / segs) * math.tau
            y0, z0 = cy + radius * math.sin(a0), cz + radius * math.cos(a0)
            y1, z1 = cy + radius * math.sin(a1), cz + radius * math.cos(a1)
            tu0 = u0 + (i / segs) * (u1 - u0)
            tu1 = u0 + ((i + 1) / segs) * (u1 - u0)
            self.add_quad(
                mat,
                (cx - hx, y0, z0),
                (cx + hx, y0, z0),
                (cx + hx, y1, z1),
                (cx - hx, y1, z1),
                (tu0, v1), (tu0, v0), (tu1, v0), (tu1, v1),
            )
            # +X cap
            self.add_tri(
                mat,
                (cx + hx, cy, cz),
                (cx + hx, y1, z1),
                (cx + hx, y0, z0),
                (cuc, cvc),
                (cuc + cr_u * math.cos(a1), cvc + cr_v * math.sin(a1)),
                (cuc + cr_u * math.cos(a0), cvc + cr_v * math.sin(a0)),
            )
            # -X cap
            self.add_tri(
                mat,
                (cx - hx, cy, cz),
                (cx - hx, y0, z0),
                (cx - hx, y1, z1),
                (cuc, cvc),
                (cuc + cr_u * math.cos(a0), cvc + cr_v * math.sin(a0)),
                (cuc + cr_u * math.cos(a1), cvc + cr_v * math.sin(a1)),
            )

    def add_cylinder_z(self, mat: str, cx: float, cy: float, cz: float, radius: float, length: float, segs: int = 16, uv_rect=(0, 0, 1, 1)):
        hz = length * 0.5
        u0, v0, u1, v1 = uv_rect
        uc, vc = 0.5 * (u0 + u1), 0.5 * (v0 + v1)
        for i in range(segs):
            a0 = (i / segs) * math.tau
            a1 = ((i + 1) / segs) * math.tau
            x0, y0 = cx + radius * math.cos(a0), cy + radius * math.sin(a0)
            x1, y1 = cx + radius * math.cos(a1), cy + radius * math.sin(a1)
            self.add_quad(
                mat,
                (x0, y0, cz - hz),
                (x0, y0, cz + hz),
                (x1, y1, cz + hz),
                (x1, y1, cz - hz),
                (u0, v0), (u1, v0), (u1, v1), (u0, v1),
            )
            self.add_tri(mat, (cx, cy, cz + hz), (x0, y0, cz + hz), (x1, y1, cz + hz), (uc, vc), (u1, v0), (u1, v1))
            self.add_tri(mat, (cx, cy, cz - hz), (x1, y1, cz - hz), (x0, y0, cz - hz), (uc, vc), (u0, v1), (u0, v0))

    def add_cylinder_y(self, mat: str, cx: float, cy: float, cz: float, radius: float, height: float, segs: int = 12, uv_rect=(0, 0, 1, 1)):
        hy = height * 0.5
        u0, v0, u1, v1 = uv_rect
        for i in range(segs):
            a0 = (i / segs) * math.tau
            a1 = ((i + 1) / segs) * math.tau
            x0, z0 = cx + radius * math.cos(a0), cz + radius * math.sin(a0)
            x1, z1 = cx + radius * math.cos(a1), cz + radius * math.sin(a1)
            self.add_quad(
                mat,
                (x0, cy - hy, z0),
                (x1, cy - hy, z1),
                (x1, cy + hy, z1),
                (x0, cy + hy, z0),
                (u0, v1), (u1, v1), (u1, v0), (u0, v0),
            )


def build_wheel_assembly(b: MatMeshBuilder, radius: float, width: float, dual: bool = False):
    """Builds a realistic 3D wheel centered at (0,0,0) with tread groove, rim barrel, and 6-lug hub."""
    # Outer rubber tire
    if dual:
        b.add_cylinder_x("Trim_Rubber", -width * 0.55, 0, 0, radius, width * 0.92, segs=24, uv_rect=(0.02, 0.02, 0.14, 0.14))
        b.add_cylinder_x("Trim_Rubber", +width * 0.55, 0, 0, radius, width * 0.92, segs=24, uv_rect=(0.02, 0.02, 0.14, 0.14))
        rim_w = width * 2.08
    else:
        b.add_cylinder_x("Trim_Rubber", 0, 0, 0, radius, width, segs=24, uv_rect=(0.02, 0.02, 0.14, 0.14))
        rim_w = width * 1.04

    rim_r = radius * 0.58
    b.add_cylinder_x("Chrome_Alloy", 0, 0, 0, rim_r, rim_w, segs=18, uv_rect=(0.18, 0.02, 0.30, 0.14))
    hub_r = radius * 0.24
    b.add_cylinder_x("Trim_Rubber", 0, 0, 0, hub_r, rim_w * 1.05, segs=12, uv_rect=(0.02, 0.02, 0.14, 0.14))
    # 6 lug bolts + spokes on outer sides
    for k in range(6):
        ang = (k / 6.0) * math.tau
        ly = radius * 0.40 * math.sin(ang)
        lz = radius * 0.40 * math.cos(ang)
        b.add_cylinder_x("Chrome_Alloy", 0, ly, lz, radius * 0.055, rim_w * 1.07, segs=6, uv_rect=(0.18, 0.02, 0.30, 0.14))


def pack_glb(
    out_path: Path,
    nodes_spec: list[tuple[str, tuple[float, float, float], MatMeshBuilder]],
    materials: dict[str, dict],
    atlas_img: Image.Image | None,
):
    """Packs multiple named child nodes (Chassis, Wheel_*) + optional embedded PNG/JPEG texture into binary .glb."""
    bin_buf = bytearray()

    def append_bytes(raw: bytes) -> tuple[int, int]:
        while len(bin_buf) % 4 != 0:
            bin_buf.append(0)
        off = len(bin_buf)
        bin_buf.extend(raw)
        while len(bin_buf) % 4 != 0:
            bin_buf.append(0)
        return off, len(raw)

    buffer_views = []
    accessors = []
    images = []
    textures = []
    samplers = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}]

    tex_idx = None
    if atlas_img is not None:
        bio = io.BytesIO()
        atlas_img.save(bio, format="PNG", optimize=True)
        img_bytes = bio.getvalue()
        off, ln = append_bytes(img_bytes)
        bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": off, "byteLength": ln})
        images.append({"bufferView": bv, "mimeType": "image/png"})
        textures.append({"sampler": 0, "source": 0})
        tex_idx = 0

    mat_names = list(materials.keys())
    mat_idx_map = {n: i for i, n in enumerate(mat_names)}
    gltf_mats = []
    for mname in mat_names:
        md = dict(materials[mname])
        if md.pop("useTexture", False) and tex_idx is not None:
            pbr = md.setdefault("pbrMetallicRoughness", {})
            pbr["baseColorTexture"] = {"index": tex_idx}
        gltf_mats.append(md)

    gltf_meshes = []
    gltf_nodes = []

    for node_name, trans, builder in nodes_spec:
        prims = []
        for mat_name, d in builder.buckets.items():
            if not d["idx"]:
                continue
            pos = np.array(d["pos"], dtype=np.float32)
            norm = np.array(d["norm"], dtype=np.float32)
            uv = np.array(d["uv"], dtype=np.float32)
            idx = np.array(d["idx"], dtype=np.uint32)

            p_off, p_len = append_bytes(pos.tobytes())
            bv_p = len(buffer_views)
            buffer_views.append({"buffer": 0, "byteOffset": p_off, "byteLength": p_len, "target": 34962})
            acc_p = len(accessors)
            accessors.append({
                "bufferView": bv_p,
                "componentType": 5126,
                "count": len(pos),
                "type": "VEC3",
                "min": [float(v) for v in pos.min(axis=0)],
                "max": [float(v) for v in pos.max(axis=0)],
            })

            n_off, n_len = append_bytes(norm.tobytes())
            bv_n = len(buffer_views)
            buffer_views.append({"buffer": 0, "byteOffset": n_off, "byteLength": n_len, "target": 34962})
            acc_n = len(accessors)
            accessors.append({"bufferView": bv_n, "componentType": 5126, "count": len(norm), "type": "VEC3"})

            u_off, u_len = append_bytes(uv.tobytes())
            bv_u = len(buffer_views)
            buffer_views.append({"buffer": 0, "byteOffset": u_off, "byteLength": u_len, "target": 34962})
            acc_u = len(accessors)
            accessors.append({"bufferView": bv_u, "componentType": 5126, "count": len(uv), "type": "VEC2"})

            i_off, i_len = append_bytes(idx.tobytes())
            bv_i = len(buffer_views)
            buffer_views.append({"buffer": 0, "byteOffset": i_off, "byteLength": i_len, "target": 34963})
            acc_i = len(accessors)
            accessors.append({"bufferView": bv_i, "componentType": 5125, "count": len(idx), "type": "SCALAR"})

            prims.append({
                "attributes": {"POSITION": acc_p, "NORMAL": acc_n, "TEXCOORD_0": acc_u},
                "indices": acc_i,
                "material": mat_idx_map[mat_name],
            })

        mesh_i = len(gltf_meshes)
        gltf_meshes.append({"name": f"{node_name}_Mesh", "primitives": prims})
        node_obj = {"name": node_name, "mesh": mesh_i}
        if any(abs(v) > 1e-6 for v in trans):
            node_obj["translation"] = [float(trans[0]), float(trans[1]), float(trans[2])]
        gltf_nodes.append(node_obj)

    root_idx = len(gltf_nodes)
    gltf_nodes.append({"name": out_path.stem, "children": list(range(len(gltf_nodes)))})

    gltf = {
        "asset": {"version": "2.0", "generator": "GTA_Kathmandu_Transit_Builder"},
        "scene": 0,
        "scenes": [{"nodes": [root_idx]}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": gltf_mats,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_buf)}],
    }
    if images:
        gltf["images"] = images
        gltf["textures"] = textures
        gltf["samplers"] = samplers

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_buf)
    header = struct.pack("<III", 0x46546C67, 2, total_len)
    c0 = struct.pack("<II", len(json_bytes), 0x4E4F534A)
    c1 = struct.pack("<II", len(bin_buf), 0x004E4942)
    out_path.write_bytes(header + c0 + json_bytes + c1 + bin_buf)
    print(f"Wrote {out_path.relative_to(ROOT)} ({out_path.stat().st_size // 1024} KB, {len(gltf_nodes)-1} nodes)")


# ===========================================================================
# 1. SAFA TEMPO (Photo-matched to materials/safatempo.jpeg)
# ===========================================================================
def make_safa_tempo_atlas() -> Image.Image:
    W, H = 2048, 1024
    img = Image.new("RGB", (W, H), (242, 245, 247))
    d = ImageDraw.Draw(img)

    green = (12, 128, 56)
    dark_green = (7, 88, 38)
    white = (244, 247, 249)
    shadow_white = (214, 222, 226)
    charcoal = (28, 32, 36)
    amber = (245, 162, 18)

    # Corner swatch tiles for trim/roof/interior
    d.rectangle([0, 0, 320, 200], fill=charcoal)          # Trim rubber base
    d.rectangle([340, 0, 660, 200], fill=(195, 202, 208)) # Chrome / silver alloy
    d.rectangle([680, 0, 1000, 200], fill=white)          # Clean roof white
    d.rectangle([1020, 0, 1340, 200], fill=(42, 68, 92))  # Blue vinyl interior bench seat

    # Left & Right body flank regions: (u: 0..1024, v: 260..620) and (u: 1024..2048, v: 260..620)
    for ox, is_left in [(0, True), (1024, False)]:
        d.rectangle([ox, 260, ox + 1024, 620], fill=white)
        # Signature mid-height forest green band across cabin & nose
        d.rectangle([ox, 445, ox + 1024, 520], fill=green)
        d.rectangle([ox, 441, ox + 1024, 445], fill=dark_green)
        # Lower sill shadow crease + subtle mud splash
        d.rectangle([ox, 595, ox + 1024, 620], fill=shadow_white)
        # Panel seam lines
        for px in [290, 560, 810]:
            d.line([(ox + px, 270), (ox + px, 610)], fill=(182, 190, 196), width=3)
        # Vertical window pillars & lettering "SAFA TEMPO EV" / "साफा टेम्पो"
        tx = ox + (395 if is_left else 340)
        draw_mixed_text(d, (tx, 462), "साफा टेम्पो  |  EV", 32, (255, 255, 255))
        draw_mixed_text(d, (tx + 10, 536), "ZERO EMISSION - KATHMANDU", 22, green)

    # Front nose fascia: (u: 0..680, v: 640..1024)
    d.rectangle([0, 640, 680, 1024], fill=white)
    d.rectangle([0, 805, 680, 895], fill=green)  # Front green belly band
    # Trapezoidal dark green headlight surround
    d.polygon([(70, 815), (610, 815), (565, 890), (115, 890)], fill=dark_green)
    # Amber upper indicator strips + crisp emblem plate
    d.rounded_rectangle([120, 822, 188, 845], radius=6, fill=amber)
    d.rounded_rectangle([492, 822, 560, 845], radius=6, fill=amber)
    d.rounded_rectangle([245, 835, 435, 875], radius=5, fill=(18, 22, 24))
    draw_mixed_text(d, (262, 842), "SAFA TEMPO", 22, (245, 245, 245))
    # Front triangular fender swatch (u: 690..1020, v: 640..1024)
    d.rectangle([690, 640, 1020, 1024], fill=green)
    d.rectangle([690, 960, 1020, 1024], fill=dark_green)

    # Rear tailboard region: (u: 1024..1700, v: 640..1024)
    d.rectangle([1024, 640, 1700, 1024], fill=white)
    d.rectangle([1024, 805, 1700, 885], fill=green)
    draw_mixed_text(d, (1190, 823), "साफा टेम्पो  -  काठमाडौँ", 30, (255, 255, 255))
    d.rectangle([1060, 915, 1664, 965], fill=shadow_white)

    img.save(QA_DIR / "tex_safa_tempo.png")
    return img


def build_safa_tempo():
    atlas = make_safa_tempo_atlas()
    W, H = 2048.0, 1024.0
    uv = lambda x0, y0, x1, y1: (x0 / W, y0 / H, x1 / W, y1 / H)

    uv_white = uv(700, 20, 980, 180)
    uv_green = uv(720, 680, 980, 920)
    uv_trim = uv(20, 20, 280, 180)
    uv_seat = uv(1040, 20, 1300, 180)
    uv_side_l = uv(20, 260, 1004, 620)
    uv_side_r = uv(1044, 260, 2028, 620)
    uv_front = uv(10, 645, 670, 1015)
    uv_rear = uv(1034, 645, 1690, 1015)

    ch = MatMeshBuilder()
    # Rear floorboard + chassis frame (Y = 0.28..0.38)
    ch.add_box("Trim_Rubber", 0.0, 0.30, -0.05, 1.38, 0.08, 2.75, uv_trim)
    # Front tapered tapered nose cowl (profile side extrusion!)
    nose_poly = [
        (0.36, +1.50),
        (0.92, +1.46),
        (1.06, +1.18),
        (1.06, +0.72),
        (0.36, +0.72),
    ]
    ch.add_profile_extrude_x("Livery_Paint", nose_poly, -0.66, +0.66, uv_side=uv_side_l, uv_edge=uv_front)
    # Lower front bumper & signature green triangular front wheel mudguard (matches photo!)
    ch.add_box("Trim_Rubber", 0.0, 0.34, +1.52, 1.32, 0.14, 0.12, uv_trim)
    fender_poly = [
        (0.24, +1.45),
        (0.58, +1.28),
        (0.58, +0.96),
        (0.28, +0.84),
        (0.46, +1.12),
    ]
    ch.add_profile_extrude_x("Livery_Paint", fender_poly, -0.17, +0.17, uv_side=uv_green, uv_edge=uv_green)

    # Sloped windshield frame & raked panoramic windshield glass + single wiper
    ch.add_box("Livery_Paint", -0.64, 1.36, +0.93, 0.07, 0.72, 0.08, uv_white, rx=-0.38)
    ch.add_box("Livery_Paint", +0.64, 1.36, +0.93, 0.07, 0.72, 0.08, uv_white, rx=-0.38)
    ch.add_box("Bus_Glass", 0.0, 1.36, +0.93, 1.24, 0.68, 0.03, uv_white, rx=-0.38)
    ch.add_box("Trim_Rubber", 0.08, 1.18, +1.03, 0.025, 0.42, 0.02, uv_trim, rx=-0.38, rz=-0.35)

    # Twin round headlamps inside nose + amber turn indicators above (high emissive crispness)
    for sx in (-0.42, +0.42):
        ch.add_cylinder_z("Trim_Rubber", sx, 0.66, +1.48, 0.095, 0.05, segs=16, uv_rect=uv_trim)
        ch.add_cylinder_z("Headlight_Lens", sx, 0.66, +1.495, 0.075, 0.04, segs=16, uv_rect=uv_white)
        ch.add_box("Trim_Rubber", sx, 0.80, +1.46, 0.14, 0.055, 0.04, uv_trim)

    # Driver front cockpit dash, handlebar & side twin tubular mirrors
    ch.add_box("Trim_Rubber", 0.0, 0.92, +0.86, 1.05, 0.16, 0.28, uv_trim)
    ch.add_cylinder_x("Chrome_Alloy", 0.0, 1.04, +0.78, 0.022, 0.54, segs=10, uv_rect=uv_white)
    ch.add_box("Interior_Fabric", 0.0, 0.72, +0.45, 0.44, 0.16, 0.46, uv_seat)
    for sx in (-0.75, +0.75):
        ch.add_box("Trim_Rubber", sx, 1.28, +0.92, 0.20, 0.025, 0.025, uv_trim)
        ch.add_box("Trim_Rubber", sx + (0.09 if sx > 0 else -0.09), 1.32, +0.92, 0.04, 0.18, 0.11, uv_trim)

    # Driver side cutaway doors (left & right lower door body + upper angled window frames)
    for sx, suv in [(+0.68, uv_side_l), (-0.68, uv_side_r)]:
        door_poly = [
            (0.34, +0.74),
            (0.86, +0.74),
            (1.00, +0.34),
            (1.00, +0.18),
            (0.34, +0.18),
        ]
        ch.add_profile_extrude_x("Livery_Paint", door_poly, sx - 0.04, sx + 0.04, uv_side=suv, uv_edge=uv_green)
        ch.add_box("Bus_Glass", sx, 1.22, +0.46, 0.03, 0.42, 0.46, uv_white)

    # Rear passenger compartment (white + green horizontal band + recessed side windows + rear twin windows!)
    # Lower skirt flanks (left + right + rear bumper/step)
    ch.add_box("Livery_Paint", +0.69, 0.68, -0.68, 0.07, 0.70, 1.72, uv_left=uv_side_l, uv_right=uv_side_l)
    ch.add_box("Livery_Paint", -0.69, 0.68, -0.68, 0.07, 0.70, 1.72, uv_left=uv_side_r, uv_right=uv_side_r)
    # Recessed window bays (3 pillars each side + transparent glass inside)
    for gz in (+0.14, -0.68, -1.50):
        ch.add_box("Livery_Paint", +0.69, 1.35, gz, 0.07, 0.66, 0.12, uv_white)
        ch.add_box("Livery_Paint", -0.69, 1.35, gz, 0.07, 0.66, 0.12, uv_white)
    ch.add_box("Bus_Glass", +0.68, 1.34, -0.68, 0.025, 0.56, 1.54, uv_white)
    ch.add_box("Bus_Glass", -0.68, 1.34, -0.68, 0.025, 0.56, 1.54, uv_white)
    # Interior longitudinal facing bench seats + vinyl cushions + roof liner
    for sx in (-0.48, +0.48):
        ch.add_box("Interior_Fabric", sx, 0.64, -0.72, 0.34, 0.10, 1.48, uv_seat)
        ch.add_box("Interior_Fabric", sx + (0.14 if sx > 0 else -0.14), 0.88, -0.72, 0.08, 0.38, 1.48, uv_seat)
    # Rear twin multi-pane windows + lower tailboard + brake lights + boarding step
    ch.add_box("Livery_Paint", 0.0, 0.68, -1.52, 1.44, 0.70, 0.07, uv_back=uv_rear)
    ch.add_box("Livery_Paint", 0.0, 1.36, -1.52, 0.16, 0.66, 0.07, uv_white)
    ch.add_box("Bus_Glass", -0.36, 1.35, -1.52, 0.52, 0.52, 0.03, uv_white)
    ch.add_box("Bus_Glass", +0.36, 1.35, -1.52, 0.52, 0.52, 0.03, uv_white)
    ch.add_box("Trim_Rubber", 0.0, 0.27, -1.60, 0.72, 0.06, 0.18, uv_trim)
    for sx in (-0.54, +0.54):
        ch.add_box("Brake_Light", sx, 0.58, -1.56, 0.16, 0.09, 0.03, uv_trim)

    # Full Roof shell + black roof rack bar trim (matches white canopy + dark edge molding)
    ch.add_box("Livery_Paint", 0.0, 1.72, -0.32, 1.44, 0.10, 2.48, uv_white)
    ch.add_box("Livery_Paint", 0.0, 1.79, -0.45, 1.28, 0.08, 2.05, uv_white)
    ch.add_box("Trim_Rubber", +0.66, 1.85, -0.48, 0.04, 0.06, 1.85, uv_trim)
    ch.add_box("Trim_Rubber", -0.66, 1.85, -0.48, 0.04, 0.06, 1.85, uv_trim)

    # 3 Independent grounded wheels (radius = 0.28 m -> bottom strictly at y = 0.000)
    wr = 0.28
    w_f = MatMeshBuilder()
    build_wheel_assembly(w_f, wr, 0.16, dual=False)
    w_rl = MatMeshBuilder()
    build_wheel_assembly(w_rl, wr, 0.18, dual=False)
    w_rr = MatMeshBuilder()
    build_wheel_assembly(w_rr, wr, 0.18, dual=False)

    materials = {
        "Livery_Paint": {
            "name": "Livery_Paint",
            "useTexture": True,
            "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.12, "roughnessFactor": 0.34},
        },
        "Bus_Glass": {
            "name": "Bus_Glass",
            "alphaMode": "BLEND",
            "pbrMetallicRoughness": {"baseColorFactor": [0.10, 0.18, 0.22, 0.60], "metallicFactor": 0.15, "roughnessFactor": 0.06},
        },
        "Trim_Rubber": {
            "name": "Trim_Rubber",
            "pbrMetallicRoughness": {"baseColorFactor": [0.12, 0.13, 0.14, 1.0], "metallicFactor": 0.04, "roughnessFactor": 0.84},
        },
        "Chrome_Alloy": {
            "name": "Chrome_Alloy",
            "pbrMetallicRoughness": {"baseColorFactor": [0.80, 0.83, 0.86, 1.0], "metallicFactor": 0.88, "roughnessFactor": 0.22},
        },
        "Interior_Fabric": {
            "name": "Interior_Fabric",
            "pbrMetallicRoughness": {"baseColorFactor": [0.22, 0.32, 0.44, 1.0], "metallicFactor": 0.02, "roughnessFactor": 0.88},
        },
        "Headlight_Lens": {
            "name": "Headlight_Lens",
            "emissiveFactor": [0.95, 0.90, 0.72],
            "pbrMetallicRoughness": {"baseColorFactor": [0.98, 0.96, 0.88, 1.0], "metallicFactor": 0.10, "roughnessFactor": 0.08},
        },
        "Brake_Light": {
            "name": "Brake_Light",
            "emissiveFactor": [0.45, 0.03, 0.02],
            "pbrMetallicRoughness": {"baseColorFactor": [0.75, 0.08, 0.06, 1.0], "metallicFactor": 0.08, "roughnessFactor": 0.18},
        },
    }
    pack_glb(
        OUT_MODELS / "safa_tempo.glb",
        [
            ("Chassis", (0.0, 0.0, 0.0), ch),
            ("Wheel_F", (0.0, wr, +1.12), w_f),
            ("Wheel_RL", (+0.62, wr, -1.02), w_rl),
            ("Wheel_RR", (-0.62, wr, -1.02), w_rr),
        ],
        materials,
        atlas,
    )


# ===========================================================================
# 2. NEPAL YATAYAT BUS (Photo-matched to materials/nepal_yatayat.jpeg)
# ===========================================================================
def make_nepal_yatayat_atlas() -> Image.Image:
    W, H = 2048, 1024
    ochre = (212, 152, 50)
    cream = (236, 229, 210)
    brow_green = (11, 92, 50)
    red_stripe = (176, 36, 32)
    charcoal = (26, 30, 34)
    seat_blue = (36, 62, 102)

    img = Image.new("RGB", (W, H), ochre)
    d = ImageDraw.Draw(img)

    # Utility swatches top bar (0..220)
    d.rectangle([0, 0, 320, 200], fill=charcoal)          # Rubber/Bumper
    d.rectangle([340, 0, 660, 200], fill=(190, 198, 206)) # Chrome alloy
    d.rectangle([680, 0, 1000, 200], fill=cream)          # Roof cream
    d.rectangle([1020, 0, 1340, 200], fill=ochre)         # Golden ochre solid
    d.rectangle([1360, 0, 1680, 200], fill=seat_blue)     # Seat vinyl

    # Side Flanks (left + right): cream lower skirt + golden-ochre belt + thin crimson/green pinstripe + text
    for ox, is_left in [(0, True), (1024, False)]:
        d.rectangle([ox, 230, ox + 1024, 620], fill=ochre)
        # Cream lower skirt & rub rail
        d.rectangle([ox, 515, ox + 1024, 620], fill=cream)
        d.rectangle([ox, 503, ox + 1024, 516], fill=brow_green)
        d.rectangle([ox, 495, ox + 1024, 503], fill=red_stripe)
        # Upper roof cream frieze
        d.rectangle([ox, 230, ox + 1024, 285], fill=cream)
        # Panel body vertical ribs
        for px in range(110, 960, 160):
            d.line([(ox + px, 290), (ox + px, 615)], fill=(176, 122, 34), width=3)
        # Crisp Devanagari + English route lettering
        draw_mixed_text(d, (ox + 260, 315), "नेपाल यातायात", 56, (255, 255, 255))
        draw_mixed_text(d, (ox + 265, 386), "NEPAL YATAYAT  |  बा २ ख ४०८२", 26, brow_green)
        draw_mixed_text(d, (ox + 265, 430), "बल्खु - कालिमाटी - त्रिपुरेश्वर - बानेश्वर - कोटेश्वर", 22, (35, 35, 38))

    # Front Fascia (u: 0..860, v: 640..1024) matched to photo
    d.rectangle([0, 640, 860, 1024], fill=cream)
    d.rectangle([0, 640, 860, 725], fill=brow_green)  # Emerald header brow
    draw_mixed_text(d, (225, 650), "नेपाल यातायात", 52, (255, 255, 255))
    # Grille background
    d.rounded_rectangle([190, 800, 670, 945], radius=14, fill=(28, 32, 36))
    for gy in range(822, 935, 24):
        d.line([(208, gy), (652, gy)], fill=(65, 72, 78), width=6)
    draw_mixed_text(d, (355, 755), "EICHER", 30, (175, 40, 34))
    # Corner ochre curves matching Eicher Skyline cab mask
    d.polygon([(0, 730), (140, 730), (95, 930), (0, 930)], fill=ochre)
    d.polygon([(860, 730), (720, 730), (765, 930), (860, 930)], fill=ochre)
    # Front black license plate with white Devanagari text
    d.rectangle([335, 955, 525, 1005], fill=(15, 15, 15))
    draw_mixed_text(d, (358, 962), "बा २ ख ८९७", 28, (255, 255, 255))

    # Rear Fascia (u: 920..1780, v: 640..1024)
    d.rectangle([920, 640, 1780, 1024], fill=ochre)
    d.rectangle([920, 640, 1780, 715], fill=brow_green)
    draw_mixed_text(d, (1165, 650), "नेपाल यातायात", 48, (255, 255, 255))
    d.rectangle([920, 910, 1780, 1024], fill=cream)
    draw_mixed_text(d, (1150, 825), "SAFE DRIVE  -  LHT NEPAL", 24, (35, 35, 38))

    img.save(QA_DIR / "tex_nepal_yatayat.png")
    return img


def build_nepal_yatayat():
    atlas = make_nepal_yatayat_atlas()
    W, H = 2048.0, 1024.0
    uv = lambda x0, y0, x1, y1: (x0 / W, y0 / H, x1 / W, y1 / H)

    uv_trim = uv(20, 20, 280, 180)
    uv_chrome = uv(360, 20, 620, 180)
    uv_cream = uv(700, 20, 960, 180)
    uv_ochre = uv(1040, 20, 1300, 180)
    uv_seat = uv(1380, 20, 1640, 180)
    uv_side_l = uv(20, 230, 1004, 620)
    uv_side_r = uv(1044, 230, 2028, 620)
    uv_front = uv(10, 735, 850, 1015)
    uv_rear = uv(930, 645, 1770, 1015)

    ch = MatMeshBuilder()
    # Solid steel ladder chassis & wheel well liners (floor at y = 0.72, clearance 0.36)
    ch.add_box("Trim_Rubber", 0.0, 0.56, 0.0, 1.98, 0.18, 8.20, uv_trim)
    # Heavy front & rear matte black steel bumpers
    ch.add_box("Trim_Rubber", 0.0, 0.44, +4.26, 2.18, 0.24, 0.18, uv_trim)
    ch.add_box("Trim_Rubber", 0.0, 0.46, -4.26, 2.18, 0.24, 0.18, uv_trim)

    # Lower body lower skirt + wheel arches (below window sill y = 1.48)
    # Sculpted profile for front nose slightly raked back above waist!
    ch.add_box("Livery_Paint", 0.0, 1.00, 0.0, 2.16, 0.96, 8.48, uv_front=uv_front, uv_back=uv_rear, uv_left=uv_side_l, uv_right=uv_side_r, uv_top=uv_cream, uv_bottom=uv_trim)

    # 4 black flared wheel arches
    for sx in (-1.07, +1.07):
        for wz in (+2.45, -2.15):
            ch.add_box("Trim_Rubber", sx, 0.78, wz, 0.08, 0.38, 1.12, uv_trim)

    # Window band pillars (5 bays along L/R sides, raked A-pillars at front)
    # A-pillars (raked gently back)
    for sx in (-1.03, +1.03):
        ch.add_box("Livery_Paint", sx, 1.96, +4.10, 0.10, 0.96, 0.14, uv_cream, rx=-0.16)
    # B/C/D/E window pillars along both flanks
    for pz in (+3.10, +1.70, +0.30, -1.10, -2.50, -3.95):
        w_thick = 0.22 if pz in (+3.10, -3.95) else 0.12
        ch.add_box("Livery_Paint", -1.04, 1.96, pz, 0.08, 0.94, w_thick, uv_ochre)
        # Skip front passenger boarding bay on +X (+3.10..+1.70 has door frame)
        ch.add_box("Livery_Paint", +1.04, 1.96, pz, 0.08, 0.94, w_thick, uv_ochre)

    # Recessed tinted glass panels (front raked windshield, rear glass, side bays, +X left bi-fold door)
    ch.add_box("Bus_Glass", 0.0, 1.95, +4.12, 1.96, 0.88, 0.04, uv_cream, rx=-0.16)
    ch.add_box("Bus_Glass", 0.0, 1.96, -4.22, 1.88, 0.78, 0.04, uv_ochre)
    ch.add_box("Bus_Glass", -1.02, 1.95, -0.45, 0.03, 0.82, 6.80, uv_ochre)
    ch.add_box("Bus_Glass", +1.02, 1.95, -0.95, 0.03, 0.82, 5.75, uv_ochre)
    # Front-left (+X) passenger doorway recessed well & step + bi-fold door panels
    ch.add_box("Bus_Glass", +1.00, 1.48, +2.40, 0.04, 1.62, 0.92, uv_cream)
    ch.add_box("Trim_Rubber", +0.92, 0.56, +2.40, 0.24, 0.10, 0.96, uv_trim)

    # Visible interior floor, RHD dashboard, steering wheel, and 6 rows of 2+2 blue bus seats!
    ch.add_box("Trim_Rubber", 0.0, 0.74, 0.0, 1.94, 0.06, 7.90, uv_trim)
    ch.add_box("Trim_Rubber", -0.58, 1.32, +3.72, 0.88, 0.34, 0.48, uv_trim)
    ch.add_box("Interior_Fabric", -0.62, 1.12, +3.18, 0.50, 0.54, 0.50, uv_seat)
    for row_z in (+1.25, +0.25, -0.75, -1.75, -2.75, -3.55):
        for sx in (-0.64, +0.64):
            ch.add_box("Interior_Fabric", sx, 1.06, row_z, 0.68, 0.12, 0.46, uv_seat)
            ch.add_box("Interior_Fabric", sx, 1.38, row_z - 0.18, 0.68, 0.56, 0.10, uv_seat)

    # Emerald green "नेपाल यातायात" front windshield brow & crowned roof + 2 roof vent hatches
    ch.add_box("Livery_Paint", 0.0, 2.52, -0.04, 2.14, 0.22, 8.38, uv_front=uv(10, 642, 850, 725), uv_back=uv(930, 642, 1770, 715), uv_left=uv_cream, uv_right=uv_cream, uv_top=uv_cream)
    ch.add_box("Livery_Paint", 0.0, 2.66, -0.10, 1.90, 0.10, 7.90, uv_cream)
    for rz in (+1.40, -1.70):
        ch.add_box("Trim_Rubber", 0.0, 2.73, rz, 0.72, 0.08, 0.68, uv_trim)

    # Front grille bar, 4 round headlamps (photo-accurate!), EICHER chrome strip, wipers & mirrors
    ch.add_box("Trim_Rubber", 0.0, 0.90, +4.26, 1.06, 0.42, 0.04, uv_trim)
    ch.add_box("Chrome_Alloy", 0.0, 1.18, +4.26, 0.62, 0.06, 0.04, uv_chrome)
    for sx in (-0.82, -0.64, +0.64, +0.82):
        ch.add_cylinder_z("Trim_Rubber", sx, 0.86, +4.25, 0.08, 0.05, segs=14, uv_rect=uv_trim)
        ch.add_cylinder_z("Headlight_Lens", sx, 0.86, +4.27, 0.062, 0.03, segs=14, uv_rect=uv_cream)
    # Twin windshield wipers & dual gooseneck side mirrors
    for sx in (-0.42, +0.42):
        ch.add_box("Trim_Rubber", sx, 1.66, +4.18, 0.03, 0.56, 0.02, uv_trim, rx=-0.16, rz=0.22)
    for sx in (-1.18, +1.18):
        ch.add_box("Trim_Rubber", sx, 2.18, +4.04, 0.28, 0.035, 0.035, uv_trim)
        ch.add_box("Trim_Rubber", sx + (-0.09 if sx < 0 else +0.09), 2.02, +4.06, 0.06, 0.34, 0.16, uv_trim)

    # Rear tail lamps
    for sx in (-0.84, +0.84):
        ch.add_box("Brake_Light", sx, 0.78, -4.26, 0.24, 0.14, 0.04, uv_trim)

    # 4 axle wheels (rear duals + front single steers, wheelR = 0.43 m)
    wr = 0.43
    wheels = {}
    for wname, is_rear in [("Wheel_FL", False), ("Wheel_FR", False), ("Wheel_RL", True), ("Wheel_RR", True)]:
        wb = MatMeshBuilder()
        build_wheel_assembly(wb, wr, 0.24, dual=is_rear)
        wheels[wname] = wb

    materials = {
        "Livery_Paint": {
            "name": "Livery_Paint",
            "useTexture": True,
            "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.15, "roughnessFactor": 0.36},
        },
        "Bus_Glass": {
            "name": "Bus_Glass",
            "alphaMode": "BLEND",
            "pbrMetallicRoughness": {"baseColorFactor": [0.09, 0.15, 0.20, 0.62], "metallicFactor": 0.16, "roughnessFactor": 0.06},
        },
        "Trim_Rubber": {
            "name": "Trim_Rubber",
            "pbrMetallicRoughness": {"baseColorFactor": [0.11, 0.12, 0.13, 1.0], "metallicFactor": 0.05, "roughnessFactor": 0.85},
        },
        "Chrome_Alloy": {
            "name": "Chrome_Alloy",
            "pbrMetallicRoughness": {"baseColorFactor": [0.82, 0.84, 0.88, 1.0], "metallicFactor": 0.90, "roughnessFactor": 0.20},
        },
        "Interior_Fabric": {
            "name": "Interior_Fabric",
            "pbrMetallicRoughness": {"baseColorFactor": [0.16, 0.26, 0.44, 1.0], "metallicFactor": 0.02, "roughnessFactor": 0.88},
        },
        "Headlight_Lens": {
            "name": "Headlight_Lens",
            "emissiveFactor": [0.95, 0.90, 0.72],
            "pbrMetallicRoughness": {"baseColorFactor": [0.98, 0.96, 0.88, 1.0], "metallicFactor": 0.10, "roughnessFactor": 0.08},
        },
        "Brake_Light": {
            "name": "Brake_Light",
            "emissiveFactor": [0.45, 0.03, 0.02],
            "pbrMetallicRoughness": {"baseColorFactor": [0.78, 0.08, 0.06, 1.0], "metallicFactor": 0.08, "roughnessFactor": 0.18},
        },
    }
    pack_glb(
        OUT_MODELS / "nepal_yatayat_bus.glb",
        [
            ("Chassis", (0.0, 0.0, 0.0), ch),
            ("Wheel_FL", (+0.96, wr, +2.45), wheels["Wheel_FL"]),
            ("Wheel_FR", (-0.96, wr, +2.45), wheels["Wheel_FR"]),
            ("Wheel_RL", (+0.96, wr, -2.15), wheels["Wheel_RL"]),
            ("Wheel_RR", (-0.96, wr, -2.15), wheels["Wheel_RR"]),
        ],
        materials,
        atlas,
    )


# ===========================================================================
# 3. SAJHA YATAYAT CITY EV BUS (Photo-matched to materials/sajha-new-bus-11-1.jpg)
# ===========================================================================
def make_sajha_ev_atlas() -> Image.Image:
    W, H = 2048, 1024
    sajha_green = (13, 138, 50)
    dark_green = (8, 96, 35)
    cream_gold = (232, 214, 158)
    white = (246, 249, 247)
    charcoal = (24, 28, 32)
    seat_teal = (22, 108, 72)

    img = Image.new("RGB", (W, H), sajha_green)
    d = ImageDraw.Draw(img)

    # Utility swatches top bar
    d.rectangle([0, 0, 320, 200], fill=charcoal)          # Dark trim / tires
    d.rectangle([340, 0, 660, 200], fill=(202, 208, 214)) # Chrome / grab rails
    d.rectangle([680, 0, 1000, 200], fill=white)          # White roof AC pod
    d.rectangle([1020, 0, 1340, 200], fill=sajha_green)   # Solid Sajha green
    d.rectangle([1360, 0, 1680, 200], fill=seat_teal)     # Interior green/teal seats

    # Left & Right flanks matched to sajha-new-bus-11-1.jpg (white+gold curved wave swoosh & 3 stripes)
    for ox, is_left in [(0, True), (1024, False)]:
        d.rectangle([ox, 230, ox + 1024, 620], fill=sajha_green)
        # Curved sweeping cream-gold & white wave rising toward rear (mirror direction for -X right flank!)
        pts_gold = []
        pts_white = []
        for s in range(32):
            t = s / 31.0
            u = ox + (t * 1024.0 if is_left else (1.0 - t) * 1024.0)
            y_curve = 505 - 190 * (t ** 1.35)
            pts_gold.append((u, y_curve))
            pts_white.append((u, y_curve + 24))
        for k in range(len(pts_gold) - 1):
            d.polygon([pts_gold[k], pts_gold[k + 1], pts_white[k + 1], pts_white[k]], fill=cream_gold)
            p_w2 = [(pts_white[k][0], pts_white[k][1] + 22), (pts_white[k + 1][0], pts_white[k + 1][1] + 22)]
            d.polygon([pts_white[k], pts_white[k + 1], p_w2[1], p_w2[0]], fill=white)

        # 3 crisp white lower speed stripes along skirt
        for sy in (534, 554, 574):
            d.rectangle([ox + 15, sy, ox + 1009, sy + 10], fill=white)

        # Circular Sajha globe crest emblem
        cx_logo = ox + (155 if is_left else 869)
        cy_logo = 355
        d.ellipse([cx_logo - 42, cy_logo - 42, cx_logo + 42, cy_logo + 42], fill=white)
        d.ellipse([cx_logo - 34, cy_logo - 34, cx_logo + 34, cy_logo + 34], fill=sajha_green)
        d.arc([cx_logo - 24, cy_logo - 34, cx_logo + 24, cy_logo + 34], 0, 360, fill=white, width=3)
        d.line([(cx_logo - 34, cy_logo), (cx_logo + 34, cy_logo)], fill=white, width=3)

        # Bold SAJHA YATAYAT + साझा यातायात typography
        tx = ox + (215 if is_left else 225)
        draw_mixed_text(d, (tx, 266), "साझा यातायात  |  SAJHA YATAYAT", 32, white)
        draw_mixed_text(d, (tx + 10, 318), "लगनखेल - रत्नपार्क - बानेश्वर - कोटेश्वर", 22, cream_gold)

    # Front Fascia (u: 0..860, v: 640..1024) matched to Sajha Ashok Leyland photo
    d.rectangle([0, 640, 860, 1024], fill=sajha_green)
    # Upper green visor + illuminated LED route strip + "साझा यातायात"
    d.rectangle([0, 640, 860, 735], fill=dark_green)
    d.rounded_rectangle([110, 648, 750, 690], radius=6, fill=(14, 18, 16))
    draw_mixed_text(d, (185, 652), "रत्नपार्क - बानेश्वर - कोटेश्वर EV", 26, (255, 206, 62))
    draw_mixed_text(d, (310, 693), "साझा यातायात", 32, white)

    # Cream/gold corner V accent & center black Ashok Leyland grille
    d.polygon([(0, 775), (860, 775), (790, 808), (70, 808)], fill=cream_gold)
    d.rounded_rectangle([240, 825, 620, 912], radius=8, fill=(22, 24, 26))
    draw_mixed_text(d, (290, 850), "ASHOK LEYLAND", 28, white)
    # Corner black headlight pods
    d.rounded_rectangle([35, 820, 205, 922], radius=14, fill=(20, 22, 24))
    d.rounded_rectangle([655, 820, 825, 922], radius=14, fill=(20, 22, 24))
    # Plate
    d.rectangle([340, 945, 520, 995], fill=(246, 202, 42))
    draw_mixed_text(d, (356, 954), "बा १ ख ५१२२", 26, (15, 15, 15))

    # Rear Fascia (u: 920..1780, v: 640..1024)
    d.rectangle([920, 640, 1780, 1024], fill=sajha_green)
    d.rectangle([920, 640, 1780, 715], fill=dark_green)
    draw_mixed_text(d, (1175, 650), "साझा यातायात", 44, white)
    d.rectangle([940, 760, 1760, 782], fill=cream_gold)
    d.rectangle([940, 785, 1760, 802], fill=white)
    # Engine cooling louver bars
    d.rounded_rectangle([1070, 840, 1630, 965], radius=10, fill=dark_green)
    for ly in range(858, 955, 16):
        d.line([(1090, ly), (1610, ly)], fill=(6, 60, 22), width=5)

    img.save(QA_DIR / "tex_sajha_ev.png")
    return img


def build_sajha_ev():
    atlas = make_sajha_ev_atlas()
    W, H = 2048.0, 1024.0
    uv = lambda x0, y0, x1, y1: (x0 / W, y0 / H, x1 / W, y1 / H)

    uv_trim = uv(20, 20, 280, 180)
    uv_chrome = uv(360, 20, 620, 180)
    uv_white = uv(700, 20, 960, 180)
    uv_green = uv(1040, 20, 1300, 180)
    uv_seat = uv(1380, 20, 1640, 180)
    uv_side_l = uv(20, 230, 1004, 620)
    uv_side_r = uv(1044, 230, 2028, 620)
    uv_front = uv(10, 735, 850, 1015)
    uv_rear = uv(930, 645, 1770, 1015)

    ch = MatMeshBuilder()
    # Heavy chassis frame + dark lower bumpers
    ch.add_box("Trim_Rubber", 0.0, 0.48, 0.0, 2.24, 0.16, 8.70, uv_trim)
    ch.add_box("Trim_Rubber", 0.0, 0.40, +4.46, 2.38, 0.24, 0.16, uv_trim)
    ch.add_box("Trim_Rubber", 0.0, 0.42, -4.46, 2.38, 0.24, 0.16, uv_trim)

    # Main lower body belt (green + swoosh + 3 white stripes + wheel wells)
    ch.add_box("Livery_Paint", 0.0, 0.96, 0.0, 2.38, 0.96, 8.94, uv_front=uv_front, uv_back=uv_rear, uv_left=uv_side_l, uv_right=uv_side_r, uv_top=uv_green, uv_bottom=uv_trim)

    # Wheel arches
    for sx in (-1.18, +1.18):
        for wz in (+2.65, -2.35):
            ch.add_box("Trim_Rubber", sx, 0.78, wz, 0.08, 0.42, 1.24, uv_trim)

    # Slim modern blackened window pillars + wrap-around green A-pillars
    for sx in (-1.14, +1.14):
        ch.add_box("Livery_Paint", sx, 2.02, +4.34, 0.12, 1.18, 0.16, uv_green, rx=-0.08)
    for pz in (+3.40, +1.85, +0.25, -1.35, -2.95, -4.25):
        thick = 0.24 if pz in (-4.25,) else 0.11
        ch.add_box("Trim_Rubber", -1.16, 2.04, pz, 0.06, 1.12, thick, uv_trim)
        ch.add_box("Trim_Rubber", +1.16, 2.04, pz, 0.06, 1.12, thick, uv_trim)

    # Huge panoramic flush tinted city-bus glazing (+ dual folding curb doors on +X!)
    ch.add_box("Bus_Glass", 0.0, 2.02, +4.36, 2.18, 1.12, 0.04, uv_green, rx=-0.08)
    ch.add_box("Bus_Glass", 0.0, 2.08, -4.44, 2.12, 0.86, 0.04, uv_green)
    ch.add_box("Bus_Glass", -1.14, 2.04, -0.42, 0.03, 1.04, 7.60, uv_green)
    ch.add_box("Bus_Glass", +1.14, 2.04, -0.42, 0.03, 1.04, 7.60, uv_green)
    # Front & rear curbside (+X) folding door frames + boarding step recesses
    for dz in (+3.55, -0.95):
        ch.add_box("Bus_Glass", +1.12, 1.46, dz, 0.04, 1.92, 0.96, uv_green)
        ch.add_box("Trim_Rubber", +1.05, 0.48, dz, 0.26, 0.10, 1.02, uv_trim)

    # Visible interior low-floor cabin, teal seats, RHD cockpit & yellow grab stanchions!
    ch.add_box("Trim_Rubber", 0.0, 0.56, 0.0, 2.18, 0.06, 8.40, uv_trim)
    ch.add_box("Trim_Rubber", -0.68, 1.24, +4.02, 0.96, 0.36, 0.50, uv_trim)
    ch.add_box("Interior_Fabric", -0.72, 1.05, +3.45, 0.52, 0.56, 0.52, uv_seat)
    for row_z in (+1.85, +0.90, -0.05, -2.05, -3.00, -3.85):
        for sx in (-0.72, +0.72):
            ch.add_box("Interior_Fabric", sx, 0.96, row_z, 0.72, 0.12, 0.48, uv_seat)
            ch.add_box("Interior_Fabric", sx, 1.32, row_z - 0.18, 0.72, 0.62, 0.10, uv_seat)
    for gz in (+2.60, +0.85, -0.45, -2.20):
        ch.add_cylinder_y("Chrome_Alloy", -0.30, 1.56, gz, 0.024, 1.90, segs=8, uv_rect=uv_chrome)
        ch.add_cylinder_y("Chrome_Alloy", +0.30, 1.56, gz, 0.024, 1.90, segs=8, uv_rect=uv_chrome)

    # Green roof crown + front LED display brow + white rooftop HVAC / EV battery fairing!
    ch.add_box("Livery_Paint", 0.0, 2.74, -0.02, 2.36, 0.34, 8.86, uv_front=uv(10, 642, 850, 735), uv_back=uv(930, 642, 1770, 715), uv_left=uv_green, uv_right=uv_green, uv_top=uv_white)
    ch.add_box("Livery_Paint", 0.0, 2.98, -0.65, 1.62, 0.22, 4.10, uv_white)

    # Front black corner headlamp pods with twin round lamps + lower fog lamps + twin wipers + mirrors
    for sx in (-0.88, -0.68, +0.68, +0.88):
        ch.add_cylinder_z("Headlight_Lens", sx, 0.80, +4.46, 0.068, 0.03, segs=14, uv_rect=uv_white)
    for sx in (-0.82, +0.82):
        ch.add_cylinder_z("Headlight_Lens", sx, 0.56, +4.46, 0.052, 0.03, segs=12, uv_rect=uv_white)
        ch.add_box("Trim_Rubber", sx * 0.5, 1.72, +4.41, 0.03, 0.72, 0.02, uv_trim, rx=-0.08, rz=0.18)
    for sx in (-1.30, +1.30):
        ch.add_box("Trim_Rubber", sx, 2.36, +4.32, 0.32, 0.035, 0.035, uv_trim)
        ch.add_box("Trim_Rubber", sx + (-0.11 if sx < 0 else +0.11), 2.18, +4.34, 0.06, 0.42, 0.18, uv_trim)

    # Rear vertical LED brake/tail lights
    for sx in (-1.02, +1.02):
        ch.add_box("Brake_Light", sx, 0.94, -4.46, 0.16, 0.42, 0.04, uv_trim)

    # 4 axle wheels (rear duals, wheelR = 0.46 m)
    wr = 0.46
    wheels = {}
    for wname, is_rear in [("Wheel_FL", False), ("Wheel_FR", False), ("Wheel_RL", True), ("Wheel_RR", True)]:
        wb = MatMeshBuilder()
        build_wheel_assembly(wb, wr, 0.26, dual=is_rear)
        wheels[wname] = wb

    materials = {
        "Livery_Paint": {
            "name": "Livery_Paint",
            "useTexture": True,
            "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.16, "roughnessFactor": 0.30},
        },
        "Bus_Glass": {
            "name": "Bus_Glass",
            "alphaMode": "BLEND",
            "pbrMetallicRoughness": {"baseColorFactor": [0.06, 0.13, 0.16, 0.58], "metallicFactor": 0.18, "roughnessFactor": 0.05},
        },
        "Trim_Rubber": {
            "name": "Trim_Rubber",
            "pbrMetallicRoughness": {"baseColorFactor": [0.10, 0.11, 0.12, 1.0], "metallicFactor": 0.05, "roughnessFactor": 0.84},
        },
        "Chrome_Alloy": {
            "name": "Chrome_Alloy",
            "pbrMetallicRoughness": {"baseColorFactor": [0.85, 0.86, 0.88, 1.0], "metallicFactor": 0.90, "roughnessFactor": 0.20},
        },
        "Interior_Fabric": {
            "name": "Interior_Fabric",
            "pbrMetallicRoughness": {"baseColorFactor": [0.09, 0.42, 0.28, 1.0], "metallicFactor": 0.02, "roughnessFactor": 0.86},
        },
        "Headlight_Lens": {
            "name": "Headlight_Lens",
            "emissiveFactor": [0.96, 0.94, 0.80],
            "pbrMetallicRoughness": {"baseColorFactor": [0.99, 0.98, 0.92, 1.0], "metallicFactor": 0.10, "roughnessFactor": 0.08},
        },
        "Brake_Light": {
            "name": "Brake_Light",
            "emissiveFactor": [0.48, 0.03, 0.02],
            "pbrMetallicRoughness": {"baseColorFactor": [0.82, 0.08, 0.06, 1.0], "metallicFactor": 0.08, "roughnessFactor": 0.18},
        },
    }
    pack_glb(
        OUT_MODELS / "sajha_ev_bus.glb",
        [
            ("Chassis", (0.0, 0.0, 0.0), ch),
            ("Wheel_FL", (+0.98, wr, +2.65), wheels["Wheel_FL"]),
            ("Wheel_FR", (-0.98, wr, +2.65), wheels["Wheel_FR"]),
            ("Wheel_RL", (+0.98, wr, -2.35), wheels["Wheel_RL"]),
            ("Wheel_RR", (-0.98, wr, -2.35), wheels["Wheel_RR"]),
        ],
        materials,
        atlas,
    )


if __name__ == "__main__":
    build_safa_tempo()
    build_nepal_yatayat()
    build_sajha_ev()
    print("All 3 Kathmandu transit GLBs generated cleanly.")
