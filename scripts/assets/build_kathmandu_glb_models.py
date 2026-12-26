#!/usr/bin/env python3
"""
Procedural High-Detail Original glTF 2.0 Binary (.glb) Generator for GTA Kathmandu.
Builds multi-station lofted vehicles, curved arches, steel truss bridges,
2-tiered Newari pagodas, and roadside Nepali shop stalls with zero third-party IP.
"""

import json
import math
import struct
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "web_twin" / "assets" / "models"


class GlbBuilder:
    def __init__(self):
        self.materials = []
        self.meshes = []
        self.nodes = []
        self.root_nodes = []
        self.buffer_views = []
        self.accessors = []
        self.bin_chunks = bytearray()

    def add_material(self, name, rgba, metallic=0.1, roughness=0.6, emissive=(0.0, 0.0, 0.0), double_sided=False):
        idx = len(self.materials)
        mat = {
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": [float(c) for c in rgba],
                "metallicFactor": float(metallic),
                "roughnessFactor": float(roughness),
            },
            "doubleSided": bool(double_sided),
        }
        if any(e > 0 for e in emissive):
            mat["emissiveFactor"] = [float(e) for e in emissive]
        self.materials.append(mat)
        return idx

    def _append_bytes(self, raw: bytes, target: int) -> int:
        offset = len(self.bin_chunks)
        self.bin_chunks.extend(raw)
        while len(self.bin_chunks) % 4 != 0:
            self.bin_chunks.append(0)
        bv_idx = len(self.buffer_views)
        self.buffer_views.append({
            "buffer": 0,
            "byteOffset": offset,
            "byteLength": len(raw),
            "target": target,
        })
        return bv_idx

    def _compute_normals(self, pos: np.ndarray, idx: np.ndarray, smooth: bool) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        if not smooth:
            # Flat-shaded split vertices so sharp mechanical & architectural bevels stay crisp
            tris = pos[idx.reshape(-1, 3)]
            e1 = tris[:, 1] - tris[:, 0]
            e2 = tris[:, 2] - tris[:, 0]
            fn = np.cross(e1, e2)
            lens = np.linalg.norm(fn, axis=1, keepdims=True)
            fn = np.divide(fn, np.maximum(lens, 1e-8))
            new_pos = tris.reshape(-1, 3).astype(np.float32)
            new_norm = np.repeat(fn, 3, axis=0).astype(np.float32)
            new_idx = np.arange(len(new_pos), dtype=np.uint32)
            return new_pos, new_norm, new_idx

        normals = np.zeros_like(pos, dtype=np.float32)
        tris_i = idx.reshape(-1, 3)
        tris = pos[tris_i]
        fn = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
        for k in range(3):
            np.add.at(normals, tris_i[:, k], fn)
        lens = np.linalg.norm(normals, axis=1, keepdims=True)
        normals = np.divide(normals, np.maximum(lens, 1e-8)).astype(np.float32)
        return pos.astype(np.float32), normals, idx.astype(np.uint32)

    def add_node_primitives(self, name: str, primitives: list[tuple[np.ndarray, np.ndarray, np.ndarray | None, int, bool]],
                            translation=(0.0, 0.0, 0.0), rotation=(0.0, 0.0, 0.0, 1.0), parent=None):
        gl_prims = []
        for pos, idx, uvs, mat_idx, smooth in primitives:
            if len(pos) == 0 or len(idx) == 0:
                continue
            p_arr, n_arr, i_arr = self._compute_normals(np.asarray(pos, dtype=np.float32), np.asarray(idx, dtype=np.uint32), smooth)
            if uvs is not None and not smooth:
                uv_arr = np.asarray(uvs, dtype=np.float32)[np.asarray(idx, dtype=np.uint32).reshape(-1)]
            elif uvs is not None:
                uv_arr = np.asarray(uvs, dtype=np.float32)
            else:
                uv_arr = np.zeros((len(p_arr), 2), dtype=np.float32)

            p_bv = self._append_bytes(p_arr.tobytes(), 34962)
            n_bv = self._append_bytes(n_arr.tobytes(), 34962)
            u_bv = self._append_bytes(uv_arr.tobytes(), 34962)
            i_bv = self._append_bytes(i_arr.tobytes(), 34963)

            p_acc = len(self.accessors)
            self.accessors.append({
                "bufferView": p_bv, "componentType": 5126, "count": len(p_arr), "type": "VEC3",
                "min": p_arr.min(axis=0).tolist(), "max": p_arr.max(axis=0).tolist(),
            })
            n_acc = len(self.accessors)
            self.accessors.append({"bufferView": n_bv, "componentType": 5126, "count": len(n_arr), "type": "VEC3"})
            u_acc = len(self.accessors)
            self.accessors.append({"bufferView": u_bv, "componentType": 5126, "count": len(uv_arr), "type": "VEC2"})
            i_acc = len(self.accessors)
            self.accessors.append({"bufferView": i_bv, "componentType": 5125, "count": len(i_arr), "type": "SCALAR"})

            gl_prims.append({
                "attributes": {"POSITION": p_acc, "NORMAL": n_acc, "TEXCOORD_0": u_acc},
                "indices": i_acc,
                "material": mat_idx,
            })

        node_idx = len(self.nodes)
        node = {"name": name}
        if any(abs(v) > 1e-6 for v in translation):
            node["translation"] = [float(v) for v in translation]
        if tuple(rotation) != (0.0, 0.0, 0.0, 1.0):
            node["rotation"] = [float(v) for v in rotation]
        if gl_prims:
            mesh_idx = len(self.meshes)
            self.meshes.append({"name": name, "primitives": gl_prims})
            node["mesh"] = mesh_idx
        self.nodes.append(node)
        if parent is None:
            self.root_nodes.append(node_idx)
        else:
            self.nodes[parent].setdefault("children", []).append(node_idx)
        return node_idx

    def export(self, out_path: Path):
        out_path.parent.mkdir(parents=True, exist_ok=True)
        gltf = {
            "asset": {"version": "2.0", "generator": "GTA Kathmandu Original GLB Pipeline"},
            "scene": 0,
            "scenes": [{"nodes": self.root_nodes}],
            "nodes": self.nodes,
            "meshes": self.meshes,
            "materials": self.materials,
            "accessors": self.accessors,
            "bufferViews": self.buffer_views,
            "buffers": [{"byteLength": len(self.bin_chunks)}],
        }
        json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4 != 0:
            json_bytes += b" "
        bin_bytes = bytes(self.bin_chunks)
        total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
        header = struct.pack("<III", 0x46546C67, 2, total_len)
        j_hdr = struct.pack("<II", len(json_bytes), 0x4E4F534A)
        b_hdr = struct.pack("<II", len(bin_bytes), 0x004E4942)
        out_path.write_bytes(header + j_hdr + json_bytes + b_hdr + bin_bytes)
        return out_path.stat().st_size


# ---------------- GEOMETRY PRIMITIVES ----------------

def make_box(cx, cy, cz, sx, sy, sz):
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    v = np.array([
        [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
        [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
        [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
        [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz],
    ], dtype=np.float32)
    f = np.array([
        0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7,
        0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6,
        0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
    ], dtype=np.uint32)
    uv = np.tile([[0, 0], [1, 0], [1, 1], [0, 1]], (2, 1)).astype(np.float32)
    return v, f, uv


def make_cylinder(cx, cy, cz, r_top, r_bot, height, segs=16, axis="y"):
    verts = []
    uvs = []
    indices = []
    hh = height * 0.5
    for i in range(segs + 1):
        a = (i / segs) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        for yv, rv in [(-hh, r_bot), (hh, r_top)]:
            if axis == "y":
                verts.append([cx + ca * rv, cy + yv, cz + sa * rv])
            elif axis == "x":
                verts.append([cx + yv, cy + ca * rv, cz + sa * rv])
            else:
                verts.append([cx + ca * rv, cy + sa * rv, cz + yv])
            uvs.append([i / segs, 0.0 if yv < 0 else 1.0])
    for i in range(segs):
        b0, t0 = i * 2, i * 2 + 1
        b1, t1 = (i + 1) * 2, (i + 1) * 2 + 1
        indices.extend([b0, t0, t1, b0, t1, b1])
    c_bot = len(verts)
    verts.append([cx - (hh if axis == "x" else 0), cy - (hh if axis == "y" else 0), cz - (hh if axis == "z" else 0)])
    uvs.append([0.5, 0.5])
    c_top = len(verts)
    verts.append([cx + (hh if axis == "x" else 0), cy + (hh if axis == "y" else 0), cz + (hh if axis == "z" else 0)])
    uvs.append([0.5, 0.5])
    for i in range(segs):
        indices.extend([c_bot, (i + 1) * 2, i * 2])
        indices.extend([c_top, i * 2 + 1, (i + 1) * 2 + 1])
    return np.array(verts, dtype=np.float32), np.array(indices, dtype=np.uint32), np.array(uvs, dtype=np.float32)


def make_tube(p0, p1, radius, segs=8):
    a = np.array(p0, dtype=np.float32)
    b = np.array(p1, dtype=np.float32)
    d = b - a
    length = float(np.linalg.norm(d))
    if length < 1e-6:
        return np.zeros((0, 3), np.float32), np.zeros((0,), np.uint32), np.zeros((0, 2), np.float32)
    ez = d / length
    up = np.array([0, 1, 0], dtype=np.float32) if abs(ez[1]) < 0.92 else np.array([1, 0, 0], dtype=np.float32)
    ex = np.cross(up, ez); ex /= np.linalg.norm(ex)
    ey = np.cross(ez, ex)
    verts = []
    uvs = []
    for t_end, pt in [(0.0, a), (1.0, b)]:
        for i in range(segs + 1):
            ang = (i / segs) * math.pi * 2.0
            p = pt + (math.cos(ang) * ex + math.sin(ang) * ey) * radius
            verts.append(p)
            uvs.append([i / segs, t_end])
    indices = []
    stride = segs + 1
    for i in range(segs):
        v0, v1 = i, i + 1
        v2, v3 = stride + i, stride + i + 1
        indices.extend([v0, v2, v3, v0, v3, v1])
    return np.array(verts, dtype=np.float32), np.array(indices, dtype=np.uint32), np.array(uvs, dtype=np.float32)


def loft_closed_profile(rings: list[np.ndarray]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Lofts a closed 2D cross-section across sequential Z stations into a watertight smooth body."""
    m = len(rings[0])
    n_rings = len(rings)
    verts = []
    uvs = []
    indices = []
    for r_i, ring in enumerate(rings):
        for p_i in range(m):
            verts.append(ring[p_i])
            uvs.append([p_i / m, r_i / max(1, n_rings - 1)])
    for r_i in range(n_rings - 1):
        base0 = r_i * m
        base1 = (r_i + 1) * m
        for p_i in range(m):
            p_next = (p_i + 1) % m
            a, b = base0 + p_i, base0 + p_next
            c, d = base1 + p_next, base1 + p_i
            indices.extend([a, b, c, a, c, d])
    # End caps (front & rear centroids)
    c_start = len(verts)
    verts.append(rings[0].mean(axis=0))
    uvs.append([0.5, 0.0])
    c_end = len(verts)
    verts.append(rings[-1].mean(axis=0))
    uvs.append([0.5, 1.0])
    for p_i in range(m):
        p_next = (p_i + 1) % m
        indices.extend([c_start, p_next, p_i])
        base_last = (n_rings - 1) * m
        indices.extend([c_end, base_last + p_i, base_last + p_next])
    return np.array(verts, dtype=np.float32), np.array(indices, dtype=np.uint32), np.array(uvs, dtype=np.float32)


def combine_parts(parts):
    all_v, all_i, all_uv = [], [], []
    off = 0
    for v, i, uv in parts:
        if len(v) == 0:
            continue
        all_v.append(v)
        all_i.append(i + off)
        all_uv.append(uv)
        off += len(v)
    if not all_v:
        return np.zeros((0, 3), np.float32), np.zeros((0,), np.uint32), np.zeros((0, 2), np.float32)
    return np.vstack(all_v), np.concatenate(all_i), np.vstack(all_uv)


def rect_ring(z, half_w_bot, y_bot, half_w_waist, y_waist, half_w_top, y_top):
    return np.array([
        [-half_w_bot, y_bot, z],
        [half_w_bot, y_bot, z],
        [half_w_waist, y_waist, z],
        [half_w_top, y_top, z],
        [-half_w_top, y_top, z],
        [-half_w_waist, y_waist, z],
    ], dtype=np.float32)


# ---------------- VEHICLE BUILDERS ----------------

def build_scorpio_classic_glb():
    b = GlbBuilder()
    m_paint = b.add_material("Scorpio_PearlWhite", (0.86, 0.87, 0.87, 1.0), metallic=0.22, roughness=0.24)
    m_trim = b.add_material("Scorpio_Cladding", (0.10, 0.11, 0.13, 1.0), metallic=0.12, roughness=0.78)
    m_chrome = b.add_material("Scorpio_Chrome", (0.91, 0.93, 0.95, 1.0), metallic=0.94, roughness=0.12)
    m_glass = b.add_material("Scorpio_Glass", (0.07, 0.12, 0.17, 0.56), metallic=0.15, roughness=0.05)
    m_brake = b.add_material("Scorpio_BrakeLight", (0.75, 0.08, 0.08, 1.0), metallic=0.1, roughness=0.2, emissive=(0.95, 0.10, 0.10))
    m_head = b.add_material("Scorpio_HeadLight", (0.98, 0.95, 0.86, 1.0), metallic=0.1, roughness=0.15, emissive=(0.95, 0.88, 0.65))
    m_tire = b.add_material("Scorpio_RubberTire", (0.08, 0.09, 0.10, 1.0), metallic=0.05, roughness=0.86)
    m_alloy = b.add_material("Scorpio_AlloyRim", (0.78, 0.81, 0.84, 1.0), metallic=0.88, roughness=0.22)

    # Smooth 9-station lofted Scorpio Classic W110 fuselage (4.456m L x 1.820m W x 1.995m H)
    # Facing +Z forward
    rings = [
        rect_ring(-2.18, 0.80, 0.44, 0.84, 1.12, 0.72, 1.80),  # Rear tailgate taper
        rect_ring(-1.95, 0.86, 0.40, 0.90, 1.16, 0.76, 1.88),  # D-pillar crown
        rect_ring(-0.80, 0.88, 0.39, 0.91, 1.16, 0.78, 1.89),  # Rear passenger cabin
        rect_ring(0.35, 0.88, 0.39, 0.91, 1.17, 0.77, 1.88),   # B-pillar / A-pillar top
        rect_ring(0.84, 0.88, 0.39, 0.90, 1.24, 0.82, 1.27),   # Windshield cowl base
        rect_ring(1.52, 0.87, 0.40, 0.89, 1.16, 0.79, 1.20),   # Sloped muscular hood
        rect_ring(2.04, 0.82, 0.44, 0.86, 1.02, 0.74, 1.07),   # Rounded nose cone
        rect_ring(2.19, 0.72, 0.48, 0.77, 0.86, 0.68, 0.98),   # Grille prow
    ]
    hull_v, hull_i, hull_uv = loft_closed_profile(rings)

    # Sculpted hood power bulge / scoop, wheel arch fender flares, side mirrors, spoiler
    scoop_v, scoop_i, scoop_uv = loft_closed_profile([
        rect_ring(1.08, 0.28, 1.22, 0.28, 1.25, 0.24, 1.31),
        rect_ring(1.68, 0.26, 1.18, 0.26, 1.21, 0.22, 1.25),
    ])
    paint_parts = [(hull_v, hull_i, hull_uv), (scoop_v, scoop_i, scoop_uv)]
    for sx in [-0.90, 0.90]:
        paint_parts.append(make_box(sx * 1.03, 1.29, 0.64, 0.20, 0.12, 0.12))  # Mirrors
    paint_parts.append(make_box(0, 1.89, -2.08, 1.48, 0.08, 0.26))  # Roof tailgate spoiler

    trim_parts = [
        make_box(0, 0.46, 2.18, 1.84, 0.30, 0.24),   # Front bumper
        make_box(0, 0.46, -2.18, 1.84, 0.28, 0.22),  # Rear bumper
        make_box(0, 0.38, 0.0, 1.82, 0.10, 2.10),    # Rocker steps
        make_box(0, 0.91, 2.17, 1.06, 0.32, 0.08),   # Grille surround
        make_box(0, 1.48, -2.185, 1.32, 0.56, 0.03), # Rear tailgate window bezel
        make_box(0.08, 1.24, -2.20, 0.36, 0.03, 0.03), # Rear wiper blade
    ]
    # Wheel arch flares + black wheel wells
    for sx in [-0.84, 0.84]:
        for wz in [1.34, -1.34]:
            trim_parts.append(make_cylinder(sx * 0.90, 0.45, wz, 0.44, 0.44, 0.30, 14, "x"))
            trim_parts.append(make_box(sx * 1.04, 0.80, wz, 0.10, 0.14, 0.82))

    chrome_parts = [make_box(0, 0.36, 2.27, 0.96, 0.16, 0.10), make_box(0, 1.03, -2.20, 1.08, 0.08, 0.06)]
    for s in range(-3, 4):
        chrome_parts.append(make_box(s * 0.135, 0.91, 2.20, 0.045, 0.26, 0.08))
    for sx in [-0.74, 0.74]:
        chrome_parts.append(make_box(sx, 1.94, -0.55, 0.05, 0.07, 2.30))  # Roof rails

    # Flush angled windshields, recessed side windows, and rear tailgate window
    glass_parts = []
    f_w = np.array([[-0.72, 1.24, 0.85], [0.72, 1.24, 0.85], [0.69, 1.84, 0.37], [-0.69, 1.84, 0.37]], np.float32)
    f_i = np.array([0, 1, 2, 0, 2, 3], np.uint32)
    f_uv = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float32)
    glass_parts.append((f_w, f_i, f_uv))
    # Rear tailgate glass facing -Z (double-sided order + crisp black frame)
    r_w = np.array([[0.61, 1.24, -2.195], [-0.61, 1.24, -2.195], [-0.58, 1.72, -2.195], [0.58, 1.72, -2.195]], np.float32)
    glass_parts.append((r_w, f_i, f_uv))
    for sx, flip in [(-0.84, False), (0.84, True)]:
        sg = np.array([[sx, 1.22, -1.85], [sx, 1.22, 0.72], [sx * 0.90, 1.82, 0.32], [sx * 0.89, 1.78, -1.92]], np.float32)
        si = np.array([0, 1, 2, 0, 2, 3] if flip else [0, 2, 1, 0, 3, 2], np.uint32)
        glass_parts.append((sg, si, f_uv))

    head_parts = [make_box(-0.68, 0.91, 2.18, 0.30, 0.17, 0.08), make_box(0.68, 0.91, 2.18, 0.30, 0.17, 0.08)]
    brake_parts = [make_box(-0.78, 1.18, -2.18, 0.15, 0.52, 0.08), make_box(0.78, 1.18, -2.18, 0.15, 0.52, 0.08)]

    b.add_node_primitives("Chassis", [
        (*combine_parts(paint_parts), m_paint, True),
        (*combine_parts(trim_parts), m_trim, False),
        (*combine_parts(chrome_parts), m_chrome, False),
        (*combine_parts(glass_parts), m_glass, False),
        (*combine_parts(head_parts), m_head, False),
        (*combine_parts(brake_parts), m_brake, False),
    ])

    # 4 independent wheel nodes at Scorpio wheelbase 2.68m / outer stance track 1.66m
    for wname, wx, wz in [("Wheel_FL", 0.83, 1.34), ("Wheel_FR", -0.83, 1.34), ("Wheel_RL", 0.83, -1.34), ("Wheel_RR", -0.83, -1.34)]:
        tire = make_cylinder(0, 0, 0, 0.38, 0.38, 0.25, 24, "x")
        rim = make_cylinder(0, 0, 0, 0.23, 0.23, 0.26, 16, "x")
        spokes = [make_box(0, 0, 0, 0.27, 0.42, 0.055)]
        b.add_node_primitives(wname, [(*tire, m_tire, True), (*rim, m_alloy, True), (*combine_parts(spokes), m_trim, False)],
                              translation=(wx, 0.38, wz))

    b.export(OUT_DIR / "scorpio_classic.glb")


def build_bus_glb(filename: str, body_rgba, length=8.8, width=2.44, height=2.92, roof_rack=False):
    b = GlbBuilder()
    m_paint = b.add_material("Bus_Paint", body_rgba, metallic=0.2, roughness=0.26)
    m_cream = b.add_material("Bus_Stripe", (0.92, 0.91, 0.87, 1.0), metallic=0.1, roughness=0.45)
    m_glass = b.add_material("Bus_Glass", (0.06, 0.11, 0.15, 0.62), metallic=0.15, roughness=0.05)
    m_trim = b.add_material("Bus_Trim", (0.11, 0.12, 0.14, 1.0), metallic=0.2, roughness=0.75)
    m_brake = b.add_material("Bus_Brake", (0.85, 0.09, 0.09, 1.0), metallic=0.1, roughness=0.2, emissive=(0.9, 0.1, 0.1))
    m_head = b.add_material("Bus_Head", (0.98, 0.94, 0.82, 1.0), metallic=0.1, roughness=0.15, emissive=(0.95, 0.88, 0.62))
    m_tire = b.add_material("Bus_Tire", (0.08, 0.08, 0.09, 1.0), metallic=0.05, roughness=0.88)

    hw, hl = width * 0.5, length * 0.5
    rings = [
        rect_ring(-hl, hw * 0.94, 0.48, hw * 0.98, 1.65, hw * 0.90, height),
        rect_ring(-hl + 0.5, hw, 0.45, hw, 1.65, hw * 0.93, height + 0.05),
        rect_ring(hl - 0.8, hw, 0.45, hw, 1.65, hw * 0.93, height + 0.05),
        rect_ring(hl - 0.15, hw * 0.95, 0.46, hw * 0.96, 1.38, hw * 0.84, height - 0.15),
        rect_ring(hl, hw * 0.86, 0.52, hw * 0.88, 1.15, hw * 0.78, 1.55),
    ]
    body_v, body_i, body_uv = loft_closed_profile(rings)
    stripe = make_box(0, 1.25, 0, width + 0.03, 0.24, length * 0.92)
    glass = make_box(0, height * 0.68, 0.1, width + 0.02, height * 0.28, length * 0.86)
    trim_parts = [make_box(0, height + 0.15, -0.4, width * 0.62, 0.24, 2.1), make_box(0, 0.46, hl + 0.03, width * 0.98, 0.26, 0.16)]
    if roof_rack:
        trim_parts.append(make_box(0, height + 0.20, -0.2, width * 0.84, 0.14, length * 0.74))
    heads = combine_parts([make_box(-hw * 0.68, 0.82, hl + 0.02, 0.26, 0.16, 0.08), make_box(hw * 0.68, 0.82, hl + 0.02, 0.26, 0.16, 0.08)])
    brakes = combine_parts([make_box(-hw * 0.72, 0.96, -hl - 0.02, 0.24, 0.34, 0.08), make_box(hw * 0.72, 0.96, -hl - 0.02, 0.24, 0.34, 0.08)])

    wheels = []
    for wx in [-hw * 0.88, hw * 0.88]:
        for wz in [-hl * 0.56, hl * 0.56]:
            wheels.append(make_cylinder(wx, 0.48, wz, 0.48, 0.48, 0.28, 18, "x"))

    b.add_node_primitives("BusBody", [
        (body_v, body_i, body_uv, m_paint, True),
        (*stripe, m_cream, False),
        (*glass, m_glass, False),
        (*combine_parts(trim_parts), m_trim, False),
        (*heads, m_head, False),
        (*brakes, m_brake, False),
        (*combine_parts(wheels), m_tire, True),
    ])
    b.export(OUT_DIR / filename)


def build_safa_tempo_glb():
    b = GlbBuilder()
    m_green = b.add_material("Tempo_Green", (0.16, 0.55, 0.34, 1.0), metallic=0.18, roughness=0.30)
    m_white = b.add_material("Tempo_WhiteRoof", (0.90, 0.91, 0.92, 1.0), metallic=0.1, roughness=0.45)
    m_glass = b.add_material("Tempo_Glass", (0.08, 0.14, 0.18, 0.58), metallic=0.1, roughness=0.06)
    m_trim = b.add_material("Tempo_Frame", (0.12, 0.13, 0.15, 1.0), metallic=0.3, roughness=0.75)
    m_tire = b.add_material("Tempo_Tire", (0.09, 0.09, 0.10, 1.0), metallic=0.05, roughness=0.88)

    rings = [
        rect_ring(-1.48, 0.70, 0.35, 0.72, 1.05, 0.66, 1.84),
        rect_ring(0.45, 0.70, 0.35, 0.72, 1.05, 0.66, 1.86),
        rect_ring(1.25, 0.58, 0.38, 0.62, 1.02, 0.52, 1.72),
        rect_ring(1.52, 0.32, 0.44, 0.38, 0.92, 0.28, 1.18),
    ]
    body_v, body_i, body_uv = loft_closed_profile(rings)
    roof = make_box(0, 1.84, -0.35, 1.38, 0.16, 2.20)
    glass = make_box(0, 1.44, 1.12, 1.08, 0.44, 0.18)
    trim = combine_parts([make_box(0, 0.42, 1.48, 0.85, 0.22, 0.16), make_box(0, 0.42, -1.50, 1.42, 0.22, 0.16)])
    wheels = combine_parts([
        make_cylinder(0, 0.30, 1.08, 0.30, 0.30, 0.18, 16, "x"),
        make_cylinder(-0.62, 0.30, -1.08, 0.30, 0.30, 0.18, 16, "x"),
        make_cylinder(0.62, 0.30, -1.08, 0.30, 0.30, 0.18, 16, "x"),
    ])
    b.add_node_primitives("SafaTempo", [
        (body_v, body_i, body_uv, m_green, True),
        (*roof, m_white, False),
        (*glass, m_glass, False),
        (*trim, m_trim, False),
        (*wheels, m_tire, True),
    ])
    b.export(OUT_DIR / "safa_tempo.glb")


def build_white_taxi_glb():
    b = GlbBuilder()
    m_paint = b.add_material("Taxi_White", (0.86, 0.87, 0.87, 1.0), metallic=0.22, roughness=0.26)
    m_glass = b.add_material("Taxi_Glass", (0.08, 0.13, 0.18, 0.6), metallic=0.15, roughness=0.05)
    m_trim = b.add_material("Taxi_Trim", (0.12, 0.13, 0.14, 1.0), metallic=0.15, roughness=0.78)
    m_sign = b.add_material("Taxi_RoofSign", (0.95, 0.72, 0.12, 1.0), metallic=0.1, roughness=0.3, emissive=(0.8, 0.55, 0.05))
    m_brake = b.add_material("Taxi_Brake", (0.85, 0.1, 0.1, 1.0), metallic=0.1, roughness=0.2, emissive=(0.9, 0.1, 0.1))
    m_tire = b.add_material("Taxi_Tire", (0.08, 0.09, 0.10, 1.0), metallic=0.05, roughness=0.86)

    rings = [
        rect_ring(-1.76, 0.72, 0.30, 0.76, 0.88, 0.60, 1.40),
        rect_ring(-0.85, 0.76, 0.28, 0.78, 0.90, 0.62, 1.45),
        rect_ring(0.28, 0.76, 0.28, 0.78, 0.90, 0.61, 1.44),
        rect_ring(0.75, 0.75, 0.28, 0.77, 0.94, 0.69, 0.97),
        rect_ring(1.62, 0.70, 0.30, 0.74, 0.78, 0.64, 0.84),
        rect_ring(1.78, 0.62, 0.34, 0.66, 0.66, 0.56, 0.74),
    ]
    hull_v, hull_i, hull_uv = loft_closed_profile(rings)
    glass = make_box(0, 1.16, -0.30, 1.28, 0.42, 1.85)
    trim = combine_parts([make_box(0, 0.36, 1.79, 1.50, 0.20, 0.14), make_box(0, 0.36, -1.78, 1.50, 0.20, 0.14)])
    taxi_sign = make_box(0, 1.52, 0.05, 0.44, 0.14, 0.22)
    brakes = combine_parts([make_box(-0.62, 0.74, -1.77, 0.16, 0.20, 0.06), make_box(0.62, 0.74, -1.77, 0.16, 0.20, 0.06)])
    wheels = combine_parts([
        make_cylinder(0.68, 0.28, 1.16, 0.28, 0.28, 0.18, 16, "x"),
        make_cylinder(-0.68, 0.28, 1.16, 0.28, 0.28, 0.18, 16, "x"),
        make_cylinder(0.68, 0.28, -1.16, 0.28, 0.28, 0.18, 16, "x"),
        make_cylinder(-0.68, 0.28, -1.16, 0.28, 0.28, 0.18, 16, "x"),
    ])
    b.add_node_primitives("WhiteTaxi", [
        (hull_v, hull_i, hull_uv, m_paint, True),
        (*glass, m_glass, False),
        (*trim, m_trim, False),
        (*taxi_sign, m_sign, False),
        (*brakes, m_brake, False),
        (*wheels, m_tire, True),
    ])
    b.export(OUT_DIR / "white_taxi.glb")


def build_commuter_bike_glb():
    b = GlbBuilder()
    m_tank = b.add_material("Bike_Paint", (0.72, 0.12, 0.12, 1.0), metallic=0.35, roughness=0.25)
    m_metal = b.add_material("Bike_Metal", (0.14, 0.15, 0.17, 1.0), metallic=0.72, roughness=0.35)
    m_seat = b.add_material("Bike_Seat", (0.09, 0.09, 0.10, 1.0), metallic=0.05, roughness=0.82)
    m_head = b.add_material("Bike_Head", (0.98, 0.94, 0.80, 1.0), metallic=0.1, roughness=0.2, emissive=(0.9, 0.82, 0.55))
    m_tire = b.add_material("Bike_Tire", (0.08, 0.08, 0.09, 1.0), metallic=0.05, roughness=0.88)

    tank_v, tank_i, tank_uv = loft_closed_profile([
        rect_ring(0.05, 0.12, 0.72, 0.15, 0.84, 0.10, 0.95),
        rect_ring(0.32, 0.16, 0.74, 0.19, 0.86, 0.14, 0.98),
        rect_ring(0.54, 0.10, 0.76, 0.13, 0.85, 0.09, 0.94),
    ])
    seat = make_box(0, 0.78, -0.30, 0.24, 0.12, 0.62)
    frame_parts = [
        make_tube((0, 0.45, -0.25), (0, 0.88, 0.48), 0.04, 8),
        make_tube((0, 0.45, 0.0), (0, 0.30, -0.64), 0.035, 8),
        make_tube((-0.11, 0.30, 0.64), (-0.11, 0.95, 0.46), 0.025, 8),
        make_tube((0.11, 0.30, 0.64), (0.11, 0.95, 0.46), 0.025, 8),
        make_tube((-0.34, 0.97, 0.44), (0.34, 0.97, 0.44), 0.02, 8),
        make_box(0, 0.48, 0.08, 0.24, 0.30, 0.34),  # Engine block
    ]
    head = make_cylinder(0, 0.86, 0.58, 0.09, 0.09, 0.12, 12, "z")
    wheels = combine_parts([
        make_cylinder(0, 0.30, 0.64, 0.30, 0.30, 0.11, 18, "x"),
        make_cylinder(0, 0.30, -0.64, 0.30, 0.30, 0.12, 18, "x"),
    ])
    b.add_node_primitives("CommuterBike", [
        (tank_v, tank_i, tank_uv, m_tank, True),
        (*seat, m_seat, False),
        (*combine_parts(frame_parts), m_metal, True),
        (*head, m_head, True),
        (*wheels, m_tire, True),
    ])
    b.export(OUT_DIR / "commuter_bike.glb")


# ---------------- ARCHITECTURE & LANDMARK BUILDERS ----------------

def build_bijulibazar_arch_glb():
    b = GlbBuilder()
    m_arch = b.add_material("Bridge_ArchSteel", (0.91, 0.93, 0.96, 1.0), metallic=0.62, roughness=0.28)
    m_cable = b.add_material("Bridge_Hangers", (0.32, 0.36, 0.42, 1.0), metallic=0.80, roughness=0.35)
    m_conc = b.add_material("Bridge_Concrete", (0.68, 0.66, 0.62, 1.0), metallic=0.05, roughness=0.88)

    arch_parts = []
    cable_parts = []
    conc_parts = []
    span = 51.5
    half = span * 0.5
    rise = 10.0

    # Twin parabolic steel box-girder arches + overhead bracing struts
    for az in [-6.8, 6.8]:
        n_segs = 24
        pts = []
        for i in range(n_segs + 1):
            t = -1.0 + 2.0 * (i / n_segs)
            x = t * half
            y = rise * (1.0 - t * t) + 1.2
            pts.append((x, y, az))
        for i in range(n_segs):
            arch_parts.append(make_tube(pts[i], pts[i + 1], 0.44, 8))
        # Network criss-crossing steel hanger cables
        for i in range(2, n_segs - 1, 2):
            p_top = pts[i]
            x_deck_a = max(-half + 1.5, min(half - 1.5, p_top[0] + 6.5))
            x_deck_b = max(-half + 1.5, min(half - 1.5, p_top[0] - 6.5))
            cable_parts.append(make_tube(p_top, (x_deck_a, 1.0, az), 0.045, 6))
            cable_parts.append(make_tube(p_top, (x_deck_b, 1.0, az), 0.045, 6))
        conc_parts.append(make_box(-half, 0.4, az, 3.2, 2.4, 2.6))
        conc_parts.append(make_box(half, 0.4, az, 3.2, 2.4, 2.6))

    # Overhead K-bracing cross ties connecting both arches
    for i in range(6, 19, 3):
        t = -1.0 + 2.0 * (i / 24)
        x = t * half
        y = rise * (1.0 - t * t) + 1.2
        arch_parts.append(make_tube((x, y, -6.8), (x, y, 6.8), 0.24, 6))

    b.add_node_primitives("BijulibazarArch", [
        (*combine_parts(arch_parts), m_arch, True),
        (*combine_parts(cable_parts), m_cable, True),
        (*combine_parts(conc_parts), m_conc, False),
    ])
    b.export(OUT_DIR / "bijulibazar_arch.glb")


def build_pashupatinath_pagoda_glb():
    b = GlbBuilder()
    m_brick = b.add_material("Pashupati_RedBrick", (0.62, 0.26, 0.18, 1.0), metallic=0.05, roughness=0.84)
    m_timber = b.add_material("Pashupati_SalTimber", (0.24, 0.14, 0.08, 1.0), metallic=0.04, roughness=0.78)
    m_gilt = b.add_material("Pashupati_GildedCopper", (0.86, 0.66, 0.18, 1.0), metallic=0.88, roughness=0.22)
    m_stone = b.add_material("Pashupati_PlinthStone", (0.76, 0.72, 0.66, 1.0), metallic=0.04, roughness=0.90)

    stone_parts = [make_box(0, 1.0, 0, 18.0, 2.0, 18.0), make_box(0, 2.4, 0, 15.2, 0.8, 15.2)]
    brick_parts = [make_box(0, 6.4, 0, 11.4, 7.2, 11.4), make_box(0, 13.0, 0, 8.6, 5.2, 8.6)]
    timber_parts = []
    # Ornate doorways & diagonal carved tudal struts supporting both roofs
    for d in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        timber_parts.append(make_box(d[0] * 5.8, 4.8, d[1] * 5.8, 2.6 if d[1] else 0.4, 4.0, 2.6 if d[0] else 0.4))
        for off in [-3.4, 0.0, 3.4]:
            px = d[0] * 5.5 + (d[1] * off)
            pz = d[1] * 5.5 + (d[0] * off)
            timber_parts.append(make_tube((px, 7.2, pz), (d[0] * 8.0 + d[1] * off, 9.8, d[1] * 8.0 + d[0] * off), 0.14, 6))

    # 2 flared curved gilded-copper pagoda roofs (lofted hipped profiles) + Gajur spire
    roof1_v, roof1_i, roof1_uv = loft_closed_profile([
        np.array([[-8.6, 9.6, -8.6], [8.6, 9.6, -8.6], [8.6, 9.6, 8.6], [-8.6, 9.6, 8.6]], np.float32),
        np.array([[-6.2, 11.4, -6.2], [6.2, 11.4, -6.2], [6.2, 11.4, 6.2], [-6.2, 11.4, 6.2]], np.float32),
        np.array([[-4.2, 13.2, -4.2], [4.2, 13.2, -4.2], [4.2, 13.2, 4.2], [-4.2, 13.2, 4.2]], np.float32),
    ])
    # Notice loft_closed_profile lofts along index — rotate horizontal roof profiles via manual tapered hip pyramids
    def hip_roof(y_bot, y_top, w_bot, w_top):
        v = np.array([
            [-w_bot, y_bot, -w_bot], [w_bot, y_bot, -w_bot], [w_bot, y_bot, w_bot], [-w_bot, y_bot, w_bot],
            [-w_top, y_top, -w_top], [w_top, y_top, -w_top], [w_top, y_top, w_top], [-w_top, y_top, w_top],
        ], np.float32)
        idx = np.array([
            0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
            4, 5, 6, 4, 6, 7, 3, 2, 1, 3, 1, 0,
        ], np.uint32)
        uv = np.tile([[0, 0], [1, 0], [1, 1], [0, 1]], (2, 1)).astype(np.float32)
        return v, idx, uv

    gilt_parts = [
        hip_roof(9.7, 13.4, 8.8, 4.2),
        hip_roof(15.2, 19.2, 6.6, 1.4),
        make_cylinder(0, 21.4, 0, 0.12, 0.72, 4.4, 14, "y"),  # Golden Gajur spire
    ]
    b.add_node_primitives("PashupatinathPagoda", [
        (*combine_parts(stone_parts), m_stone, False),
        (*combine_parts(brick_parts), m_brick, False),
        (*combine_parts(timber_parts), m_timber, True),
        (*combine_parts(gilt_parts), m_gilt, False),
    ])
    b.export(OUT_DIR / "pashupatinath_pagoda.glb")


def build_roadside_stall_glb():
    """Authentic Nepali corrugated-tin & timber roadside tea/kirana kiosk."""
    b = GlbBuilder()
    m_tin = b.add_material("Stall_CorrugatedTin", (0.20, 0.38, 0.56, 1.0), metallic=0.65, roughness=0.42)
    m_wood = b.add_material("Stall_Wood", (0.38, 0.24, 0.14, 1.0), metallic=0.04, roughness=0.82)
    m_brick = b.add_material("Stall_Plinth", (0.64, 0.30, 0.22, 1.0), metallic=0.04, roughness=0.88)
    m_prop = b.add_material("Stall_Props", (0.76, 0.14, 0.14, 1.0), metallic=0.3, roughness=0.45)

    # Slanted awning roof
    v_roof = np.array([
        [-2.2, 2.55, -1.2], [2.2, 2.55, -1.2], [2.2, 2.15, 1.4], [-2.2, 2.15, 1.4],
        [-2.2, 2.63, -1.2], [2.2, 2.63, -1.2], [2.2, 2.23, 1.4], [-2.2, 2.23, 1.4],
    ], np.float32)
    i_roof = np.array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6], np.uint32)
    uv_roof = np.tile([[0, 0], [1, 0], [1, 1], [0, 1]], (2, 1)).astype(np.float32)

    brick = combine_parts([make_box(0, 0.48, -0.3, 3.8, 0.96, 1.6)])
    wood = combine_parts([
        make_box(-1.85, 1.25, 1.15, 0.12, 2.5, 0.12), make_box(1.85, 1.25, 1.15, 0.12, 2.5, 0.12),
        make_box(-1.85, 1.25, -1.0, 0.12, 2.5, 0.12), make_box(1.85, 1.25, -1.0, 0.12, 2.5, 0.12),
        make_box(0, 0.96, 0.52, 3.9, 0.08, 0.68),  # Wooden serving counter
    ])
    props = combine_parts([
        make_cylinder(-1.1, 0.32, 0.72, 0.18, 0.18, 0.64, 12, "y"),  # Red LPG cylinder
        make_cylinder(0.8, 1.18, 0.52, 0.16, 0.20, 0.38, 12, "y"),   # Brass/tea kettle
    ])
    b.add_node_primitives("KtmRoadsideStall", [
        (v_roof, i_roof, uv_roof, m_tin, False),
        (*brick, m_brick, False),
        (*wood, m_wood, False),
        (*props, m_prop, True),
    ])
    b.export(OUT_DIR / "ktm_roadside_stall.glb")


def build_street_props_glb():
    # Lightweight Kathmandu Jersey Barrier (2m)
    b1 = GlbBuilder()
    m_conc = b1.add_material("Barrier_Concrete", (0.72, 0.71, 0.67, 1.0), metallic=0.05, roughness=0.88)
    m_stripe = b1.add_material("Barrier_Yellow", (0.85, 0.66, 0.22, 1.0), metallic=0.05, roughness=0.72)
    b1.add_node_primitives("KtmConcreteBarrier", [
        (*combine_parts([make_box(0, 0.22, 0, 2.0, 0.44, 0.56), make_box(0, 0.62, 0, 1.96, 0.36, 0.28)]), m_conc, False),
        (*make_box(0, 0.84, 0, 1.98, 0.08, 0.30), m_stripe, False),
    ])
    b1.export(OUT_DIR / "ktm_barrier.glb")

    # Roadside Municipal Trash Bin
    b2 = GlbBuilder()
    m_bin = b2.add_material("Bin_GreenMetal", (0.14, 0.46, 0.26, 1.0), metallic=0.65, roughness=0.42)
    b2.add_node_primitives("KtmTrashBin", [
        (*combine_parts([make_cylinder(0, 0.45, 0, 0.24, 0.20, 0.90, 10, "y"), make_box(0, 0.95, 0, 0.48, 0.08, 0.48)]), m_bin, True),
    ])
    b2.export(OUT_DIR / "ktm_trash_bin.glb")

    # Market Crate
    b3 = GlbBuilder()
    m_cr = b3.add_material("Crate_Blue", (0.16, 0.38, 0.72, 1.0), metallic=0.08, roughness=0.58)
    b3.add_node_primitives("KtmMarketCrate", [(*make_box(0, 0.18, 0, 0.56, 0.36, 0.38), m_cr, False)])
    b3.export(OUT_DIR / "ktm_market_crate.glb")


def main():
    builders = [
        ("scorpio_classic.glb", build_scorpio_classic_glb),
        ("sajha_ev_bus.glb", lambda: build_bus_glb("sajha_ev_bus.glb", (0.11, 0.48, 0.26, 1.0), 8.9, 2.48, 2.95, False)),
        ("nepal_yatayat_bus.glb", lambda: build_bus_glb("nepal_yatayat_bus.glb", (0.12, 0.26, 0.68, 1.0), 7.6, 2.22, 2.68, True)),
        ("safa_tempo.glb", build_safa_tempo_glb),
        ("white_taxi.glb", build_white_taxi_glb),
        ("commuter_bike.glb", build_commuter_bike_glb),
        ("bijulibazar_arch.glb", build_bijulibazar_arch_glb),
        ("pashupatinath_pagoda.glb", build_pashupatinath_pagoda_glb),
        ("ktm_roadside_stall.glb", build_roadside_stall_glb),
    ]
    for name, fn in builders:
        fn()
        sz = (OUT_DIR / name).stat().st_size
        print(f"[GLB OK] {name} ({sz / 1024:.1f} KiB)")
    build_street_props_glb()
    for name in ["ktm_barrier.glb", "ktm_trash_bin.glb", "ktm_market_crate.glb"]:
        print(f"[GLB OK] {name} ({(OUT_DIR / name).stat().st_size / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()
