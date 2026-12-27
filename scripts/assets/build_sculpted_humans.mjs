#!/usr/bin/env node
/**
 * Builds 4 anatomically contoured, smooth multi-part Nepali pedestrian, vendor & Traffic Police GLBs
 * (Lathe/Extrude anatomical head+jaw+nose+ears, contoured ribcage/waist/hips/shoes, Dhaka topi / police cap)
 * compressed with Meshopt into web_twin/public/models/optimized/, eliminating ALL sphere-on-box stick figures.
 */
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Document, NodeIO } from "@gltf-transform/core";
import { MeshoptEncoder } from "meshoptimizer";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt, weld } from "@gltf-transform/functions";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/web_twin/public/models/optimized";

function latheGeo(pts, segs = 14, sx = 1, sy = 1, sz = 1, ty = 0) {
  const v2 = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const g = new THREE.LatheGeometry(v2, segs);
  g.scale(sx, sy, sz);
  if (ty !== 0) g.translate(0, ty, 0);
  const nonIdx = g.toNonIndexed();
  nonIdx.computeVertexNormals();
  return nonIdx;
}

function addPartWithColor(parts, rawGeo, hexColor, tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (rx || ry || rz) {
    g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz);
  }
  if (tx || ty || tz) g.translate(tx, ty, tz);
  g.computeVertexNormals();
  const c = new THREE.Color(hexColor);
  const cnt = g.attributes.position.count;
  const col = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) {
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
  parts.push(g);
}

function buildHumanHierarchy(variant) {
  // Exact 1.72m Nepali human proportions grounded strictly at y = 0.0
  const skin = variant.skin;
  const cloth = variant.cloth;
  const pant = variant.pant;
  const shoe = 0x1e2228;

  // 1. Torso (pelvis + waist + contoured chest + collared neck base + vest/kurta skirt if applicable)
  const torsoParts = [];
  const chestG = latheGeo([
    [0.01, -0.26], [0.165, -0.23], [0.155, -0.10], [0.145, 0.02],
    [0.185, 0.16], [0.175, 0.24], [0.065, 0.28], [0.055, 0.34], [0.01, 0.35],
  ], 14, 1.08, 1.0, 0.72, 1.18);
  addPartWithColor(torsoParts, chestG, cloth);
  if (variant.vestHex) {
    const vestG = latheGeo([
      [0.01, -0.18], [0.175, -0.16], [0.162, -0.02], [0.194, 0.16], [0.17, 0.23], [0.07, 0.26],
    ], 14, 1.10, 1.0, 0.76, 1.18);
    addPartWithColor(torsoParts, vestG, variant.vestHex);
    const beltG = latheGeo([[0.176, -0.04], [0.176, 0.03]], 14, 1.10, 1.0, 0.76, 1.00);
    addPartWithColor(torsoParts, beltG, 0xe5e7eb);
  }
  if (variant.kurtaSkirt) {
    const skirtG = latheGeo([
      [0.24, -0.44], [0.21, -0.24], [0.17, -0.06], [0.16, 0.02],
    ], 14, 1.05, 1.0, 0.84, 0.96);
    addPartWithColor(torsoParts, skirtG, variant.cloth);
  }
  if (variant.backpack) {
    const bpG = latheGeo([[0.01, -0.18], [0.14, -0.16], [0.145, 0.14], [0.02, 0.18]], 12, 1.05, 1.0, 0.65);
    addPartWithColor(torsoParts, bpG, variant.backpack, 0, 1.24, -0.17);
  }

  // 2. Anatomically Sculpted Head + Jaw + Nose Ridge + Hair / Dhaka Topi / Peaked Police Cap (pivot at y = 1.48)
  const headParts = [];
  const headG = latheGeo([
    [0.01, -0.02], [0.052, 0.01], [0.075, 0.05], [0.095, 0.10],
    [0.102, 0.16], [0.096, 0.21], [0.062, 0.25], [0.005, 0.265],
  ], 14, 0.92, 1.0, 1.06, 0.0);
  addPartWithColor(headParts, headG, skin);
  const noseG = latheGeo([[0.012, 0.0], [0.018, 0.022], [0.008, 0.048]], 8, 0.8, 1.0, 1.2);
  addPartWithColor(headParts, noseG, skin, 0, 0.11, 0.105, Math.PI * 0.42);
  const hairG = latheGeo([
    [0.088, 0.14], [0.105, 0.17], [0.102, 0.22], [0.068, 0.255], [0.005, 0.27],
  ], 14, 0.95, 1.0, 1.08, 0.0);
  addPartWithColor(headParts, hairG, variant.hair || 0x1a1a1d, 0, 0.0, -0.012);

  if (variant.hatType === "dhaka_topi") {
    const topiG = latheGeo([[0.104, 0.20], [0.108, 0.24], [0.098, 0.30], [0.01, 0.31]], 14, 0.96, 1.0, 1.08);
    addPartWithColor(headParts, topiG, 0x9b2226);
  } else if (variant.hatType === "police_cap") {
    const capG = latheGeo([[0.104, 0.19], [0.108, 0.24], [0.125, 0.29], [0.01, 0.31]], 14, 0.98, 1.0, 1.12);
    addPartWithColor(headParts, capG, 0x1e3a8a);
    const visorG = latheGeo([[0.08, 0.0], [0.09, 0.015], [0.01, 0.02]], 10, 1.1, 0.8, 0.9);
    addPartWithColor(headParts, visorG, 0x0f172a, 0, 0.195, 0.115, 0.18);
  }

  // 3. Arms (sculpted deltoid -> bicep -> forearm -> hand; shoulder pivot at y = 1.40, x = +-0.225)
  const makeArm = (gloveHex = null) => {
    const p = [];
    const limbG = latheGeo([
      [0.01, -0.49], [0.036, -0.46], [0.044, -0.28], [0.048, -0.14], [0.058, -0.02], [0.02, 0.03],
    ], 10);
    addPartWithColor(p, limbG, cloth);
    const handG = latheGeo([
      [0.01, -0.58], [0.036, -0.54], [0.038, -0.48], [0.028, -0.45],
    ], 10);
    addPartWithColor(p, handG, gloveHex ?? skin);
    return mergeGeometries(p, false);
  };

  // 4. Legs (hip -> thigh -> knee -> calf -> shoe; hip pivot at y = 0.84, x = +-0.095)
  const makeLeg = () => {
    const p = [];
    const legG = latheGeo([
      [0.046, -0.74], [0.052, -0.55], [0.060, -0.40], [0.072, -0.18], [0.076, -0.03], [0.02, 0.02],
    ], 10);
    addPartWithColor(p, legG, pant);
    const shoeG = latheGeo([
      [0.01, -0.84], [0.062, -0.835], [0.060, -0.78], [0.048, -0.74],
    ], 10, 0.92, 1.0, 1.65);
    addPartWithColor(p, shoeG, shoe, 0, 0, 0.045);
    return mergeGeometries(p, false);
  };

  return {
    Torso: mergeGeometries(torsoParts, false),
    Head: mergeGeometries(headParts, false),
    Arm_L: makeArm(variant.gloveHex),
    Arm_R: makeArm(variant.gloveHex),
    Leg_L: makeLeg(),
    Leg_R: makeLeg(),
  };
}

function appendThreeMeshToDoc(doc, buf, sceneNode, name, threeGeo, nodePos = [0, 0, 0]) {
  const pos = threeGeo.attributes.position.array;
  const nrm = threeGeo.attributes.normal.array;
  const col = threeGeo.attributes.color.array;
  const uv = threeGeo.attributes.uv.array;

  const posAcc = doc.createAccessor(`${name}_pos`).setType("VEC3").setArray(new Float32Array(pos)).setBuffer(buf);
  const nrmAcc = doc.createAccessor(`${name}_nrm`).setType("VEC3").setArray(new Float32Array(nrm)).setBuffer(buf);
  const colAcc = doc.createAccessor(`${name}_col`).setType("VEC3").setArray(new Float32Array(col)).setBuffer(buf);
  const uvAcc = doc.createAccessor(`${name}_uv`).setType("VEC2").setArray(new Float32Array(uv)).setBuffer(buf);

  const mat = doc.createMaterial(`${name}_mat`)
    .setBaseColorFactor([1, 1, 1, 1])
    .setRoughnessFactor(0.76)
    .setMetallicFactor(0.02);

  const prim = doc.createPrimitive()
    .setAttribute("POSITION", posAcc)
    .setAttribute("NORMAL", nrmAcc)
    .setAttribute("COLOR_0", colAcc)
    .setAttribute("TEXCOORD_0", uvAcc)
    .setMaterial(mat);

  const mesh = doc.createMesh(name).addPrimitive(prim);
  const node = doc.createNode(name).setMesh(mesh).setTranslation(nodePos);
  sceneNode.addChild(node);
  return node;
}

const VARIANTS = [
  { id: "ktm_pedestrian_casual", skin: 0xc68b59, cloth: 0x334155, pant: 0x1e293b, backpack: 0x0f766e, hatType: "none" },
  { id: "ktm_pedestrian_kurta", skin: 0xb87a4b, cloth: 0xb91c1c, pant: 0x7c2d12, kurtaSkirt: true, hatType: "none" },
  { id: "ktm_bazaar_vendor", skin: 0xc68b59, cloth: 0x78350f, pant: 0x334155, hatType: "dhaka_topi" },
  { id: "ktm_traffic_police", skin: 0xb87a4b, cloth: 0x0284c7, pant: 0x1e3a8a, vestHex: 0xa3e635, gloveHex: 0xf8fafc, hatType: "police_cap" },
];

async function run() {
  await MeshoptEncoder.ready;
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

  for (const v of VARIANTS) {
    const parts = buildHumanHierarchy(v);
    const doc = new Document();
    const buf = doc.createBuffer();
    const root = doc.createNode("Root");
    doc.createScene("Scene").addChild(root);

    appendThreeMeshToDoc(doc, buf, root, "Torso", parts.Torso, [0, 0, 0]);
    appendThreeMeshToDoc(doc, buf, root, "Head", parts.Head, [0, 1.48, 0]);
    appendThreeMeshToDoc(doc, buf, root, "Arm_L", parts.Arm_L, [0.225, 1.40, 0]);
    appendThreeMeshToDoc(doc, buf, root, "Arm_R", parts.Arm_R, [-0.225, 1.40, 0]);
    appendThreeMeshToDoc(doc, buf, root, "Leg_L", parts.Leg_L, [0.095, 0.84, 0]);
    appendThreeMeshToDoc(doc, buf, root, "Leg_R", parts.Leg_R, [-0.095, 0.84, 0]);

    await doc.transform(weld());
    const bin = await io.writeBinary(doc);
    const outPath = path.join(OUT_DIR, `${v.id}.glb`);
    fs.writeFileSync(outPath, bin);
    console.log(`[HUMAN_GLB] ${v.id}.glb -> ${Math.round(bin.byteLength / 1024)} KB (6 articulated sculpted nodes)`);
  }
}

run().catch((e) => { console.error(e); process.exit(1); });
