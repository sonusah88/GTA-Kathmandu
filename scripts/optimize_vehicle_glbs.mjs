import fs from "node:fs";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, weld, simplify, quantize, textureCompress, meshopt } from "@gltf-transform/functions";
import { MeshoptSimplifier, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const ROOT = "/mnt/F22E7F652E7F21B1/gta2";
const MODELS_DIR = path.join(ROOT, "web_twin/assets/models");
const BACKUP_DIR = path.join(ROOT, "assets_raw_backup/models");
fs.mkdirSync(BACKUP_DIR, { recursive: true });

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptSimplifier,
    "meshopt.encoder": MeshoptEncoder,
  });

function countDocumentTris(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      if (idx) tris += idx.getCount() / 3;
      else {
        const pos = prim.getAttribute("POSITION");
        if (pos) tris += pos.getCount() / 3;
      }
    }
  }
  return Math.round(tris);
}

const HERO_VEHICLES = {
  "toyota_fortuner.glb": { targetTris: 22000, maxTex: 1024, lod1: false },
  "mahindra_scorpio_real.glb": { targetTris: 20000, maxTex: 1024, lod1: false },
  "scorpio_n.glb": { targetTris: 22000, maxTex: 1024, lod1: false },
  "scorpio_classic.glb": { targetTris: 14000, maxTex: 1024, lod1: false },
};

const AI_VEHICLES = {
  "scania_touring_bus.glb": { targetTris: 8500, maxTex: 512, lod1: true, lod1Tris: 2100 },
  "white_taxi.glb": { targetTris: 8200, maxTex: 512, lod1: true, lod1Tris: 1900 },
  "skoda_combi.glb": { targetTris: 8200, maxTex: 512, lod1: true, lod1Tris: 1900 },
  "commuter_bike.glb": { targetTris: 6800, maxTex: 512, lod1: true, lod1Tris: 1500 },
  "scooter.glb": { targetTris: 6800, maxTex: 512, lod1: true, lod1Tris: 1500 },
  "sajha_ev_bus.glb": { targetTris: 4500, maxTex: 512, lod1: true, lod1Tris: 1400 },
  "nepal_yatayat_bus.glb": { targetTris: 4500, maxTex: 512, lod1: true, lod1Tris: 1400 },
  "nagoya_bus.glb": { targetTris: 4200, maxTex: 512, lod1: true, lod1Tris: 1400 },
  "safa_tempo.glb": { targetTris: 3500, maxTex: 512, lod1: true, lod1Tris: 1100 },
  "cycle_bike.glb": { targetTris: 2500, maxTex: 512, lod1: true, lod1Tris: 900 },
};

const VEG_ASSETS = {
  "ktm_maple_tree.glb": { targetTris: 1500, maxTex: 512 },
  "ktm_canopy_tree.glb": { targetTris: 1500, maxTex: 512 },
  "ktm_pine_tree.glb": { targetTris: 1500, maxTex: 512 },
  "ktm_pine_tree_b.glb": { targetTris: 1500, maxTex: 512 },
  "ktm_forest_shrub.glb": { targetTris: 180, maxTex: 512 },
};

const ALL_JOBS = [
  ...Object.entries(HERO_VEHICLES).map(([k, v]) => [k, "hero", v]),
  ...Object.entries(AI_VEHICLES).map(([k, v]) => [k, "ai", v]),
  ...Object.entries(VEG_ASSETS).map(([k, v]) => [k, "veg", v]),
];

const report = [];

for (const [fname, kind, cfg] of ALL_JOBS) {
  const dstPath = path.join(MODELS_DIR, fname);
  if (!fs.existsSync(dstPath)) {
    console.warn(`[OPT SKIP] Missing ${fname}`);
    continue;
  }
  const bakPath = path.join(BACKUP_DIR, fname);
  if (!fs.existsSync(bakPath)) {
    fs.copyFileSync(dstPath, bakPath);
  }
  const rawBytes = fs.statSync(bakPath).size;
  const doc = await io.read(bakPath);
  const rawTris = countDocumentTris(doc);

  const transforms = [dedup(), prune()];
  // Consolidate untextured trim/interior material variants on heavily split hero SUVs (40-60 prims -> ~14 prims)
  if (fname === "toyota_fortuner.glb" || fname === "mahindra_scorpio_real.glb") {
    const blackTrimMat = doc.createMaterial("shared_trim_dark").setBaseColorFactor([0.07, 0.08, 0.09, 1]).setRoughnessFactor(0.75).setMetallicFactor(0.15);
    const chromeSharedMat = doc.createMaterial("shared_chrome").setBaseColorFactor([0.85, 0.88, 0.92, 1]).setRoughnessFactor(0.16).setMetallicFactor(0.92);
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const m = prim.getMaterial();
        if (!m) continue;
        const mn = (m.getName() || "").toLowerCase();
        const hasTex = Boolean(m.getBaseColorTexture() || m.getNormalTexture() || m.getEmissiveTexture());
        if (hasTex) continue;
        if (mn.includes("paint") || mn.includes("body_d") || mn.includes("glass") || mn.includes("mirror") || mn.includes("tail") || mn.includes("brake") || mn.includes("headlight") || mn.includes("light") || mn.includes("turn") || mn.includes("tire") || mn.includes("wheel") || mn.includes("rubber") || mn.includes("plate")) continue;
        if (mn.includes("chrome") || mn.includes("silver") || mn.includes("metal") || mn.includes("alloy")) {
          prim.setMaterial(chromeSharedMat);
        } else if (mn.includes("int") || mn.includes("leather") || mn.includes("plastic") || mn.includes("stitch") || mn.includes("seat") || mn.includes("black") || mn.startsWith("material_") || mn.startsWith("mat_landstal") || mn.startsWith("new_material")) {
          prim.setMaterial(blackTrimMat);
        }
      }
      // Merge same-material primitives inside each mesh cleanly while keeping Chassis & Wheel_* nodes intact
      const byMat = new Map();
      for (const prim of mesh.listPrimitives()) {
        const k = prim.getMaterial() || "none";
        if (!byMat.has(k)) byMat.set(k, []);
        byMat.get(k).push(prim);
      }
      for (const [, list] of byMat) {
        if (list.length <= 1) continue;
        // Skip merging indexed vs non-indexed cleanly using vertex join only when attributes match
        const base = list[0];
        const basePos = base.getAttribute("POSITION");
        const baseNrm = base.getAttribute("NORMAL");
        const baseUv = base.getAttribute("TEXCOORD_0");
        const baseIdx = base.getIndices();
        if (!basePos || !baseIdx) continue;
        let canJoin = true;
        for (let k = 1; k < list.length; k++) {
          const p = list[k];
          if (!p.getAttribute("POSITION") || !p.getIndices() || Boolean(p.getAttribute("NORMAL")) !== Boolean(baseNrm) || Boolean(p.getAttribute("TEXCOORD_0")) !== Boolean(baseUv)) {
            canJoin = false;
            break;
          }
        }
        if (!canJoin) continue;
        const posArrs = [], nrmArrs = [], uvArrs = [], idxArrs = [];
        let vOffset = 0;
        for (const p of list) {
          const pa = p.getAttribute("POSITION").getArray();
          posArrs.push(pa);
          if (baseNrm) nrmArrs.push(p.getAttribute("NORMAL").getArray());
          if (baseUv) uvArrs.push(p.getAttribute("TEXCOORD_0").getArray());
          const ia = p.getIndices().getArray();
          const shifted = new Uint32Array(ia.length);
          for (let j = 0; j < ia.length; j++) shifted[j] = ia[j] + vOffset;
          idxArrs.push(shifted);
          vOffset += pa.length / 3;
          if (p !== base) {
            mesh.removePrimitive(p);
            p.dispose();
          }
        }
        const concatF32 = (arrays) => {
          const total = arrays.reduce((s, a) => s + a.length, 0);
          const out = new Float32Array(total);
          let off = 0;
          for (const a of arrays) { out.set(a, off); off += a.length; }
          return out;
        };
        const totalIdx = idxArrs.reduce((s, a) => s + a.length, 0);
        const outIdx = new Uint32Array(totalIdx);
        let ioff = 0;
        for (const a of idxArrs) { outIdx.set(a, ioff); ioff += a.length; }
        base.getAttribute("POSITION").setArray(concatF32(posArrs));
        if (baseNrm) base.getAttribute("NORMAL").setArray(concatF32(nrmArrs));
        if (baseUv) base.getAttribute("TEXCOORD_0").setArray(concatF32(uvArrs));
        base.getIndices().setArray(outIdx);
      }
    }
  }
  if (rawTris > cfg.targetTris) {
    const ratio = Math.max(0.05, Math.min(0.95, cfg.targetTris / rawTris));
    transforms.push(weld({ tolerance: kind === "veg" ? 0.045 : 0.0008 }));
    transforms.push(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio,
        error: kind === "veg" ? 0.25 : (fname === "scania_touring_bus.glb" ? 0.04 : 0.008),
        lockBorder: false,
      })
    );
  }
  if (doc.getRoot().listTextures().length > 0) {
    transforms.push(
      textureCompress({
        encoder: sharp,
        targetFormat: "webp",
        resize: [cfg.maxTex, cfg.maxTex],
        quality: 82,
      })
    );
  }
  transforms.push(quantize());
  transforms.push(meshopt({ encoder: MeshoptEncoder, level: "medium" }));

  await doc.transform(...transforms);
  await io.write(dstPath, doc);

  const optBytes = fs.statSync(dstPath).size;
  const optTris = countDocumentTris(doc);

  // Also emit dedicated lightweight LOD1 silhouette GLB for AI vehicles (> 85m range, ZERO boxes!)
  let lod1Info = null;
  if (cfg.lod1) {
    const lodDoc = await io.read(bakPath);
    const lodTransforms = [dedup(), prune(), weld({ tolerance: 0.002 })];
    if (rawTris > cfg.lod1Tris) {
      lodTransforms.push(
        simplify({
          simplifier: MeshoptSimplifier,
          ratio: Math.max(0.025, Math.min(0.75, cfg.lod1Tris / rawTris)),
          error: 0.08,
          lockBorder: false,
        })
      );
    }
    if (lodDoc.getRoot().listTextures().length > 0) {
      lodTransforms.push(
        textureCompress({
          encoder: sharp,
          targetFormat: "webp",
          resize: [256, 256],
          quality: 74,
        })
      );
    }
    lodTransforms.push(quantize());
    lodTransforms.push(meshopt({ encoder: MeshoptEncoder, level: "high" }));
    await lodDoc.transform(...lodTransforms);
    const lodName = fname.replace(".glb", "_lod1.glb");
    await io.write(path.join(MODELS_DIR, lodName), lodDoc);
    lod1Info = {
      file: lodName,
      kb: Number((fs.statSync(path.join(MODELS_DIR, lodName)).size / 1024).toFixed(1)),
      tris: countDocumentTris(lodDoc),
    };
  }

  const nodeNames = doc.getRoot().listNodes().map((n) => n.getName()).filter(Boolean);
  report.push({
    file: fname,
    kind,
    beforeKB: Number((rawBytes / 1024).toFixed(1)),
    afterKB: Number((optBytes / 1024).toFixed(1)),
    reductionPct: Number(((1 - optBytes / rawBytes) * 100).toFixed(1)),
    beforeTris: rawTris,
    afterTris: optTris,
    lod1: lod1Info,
    wheelNodes: nodeNames.filter((n) => n.toLowerCase().includes("wheel") || n.toLowerCase() === "chassis"),
  });
}

console.table(
  report.map((r) => ({
    file: r.file,
    kind: r.kind,
    "before(KB)": r.beforeKB,
    "after(KB)": r.afterKB,
    "saved%": r.reductionPct,
    beforeTris: r.beforeTris,
    afterTris: r.afterTris,
    "lod1Tris": r.lod1 ? r.lod1.tris : "-",
    wheels: r.wheelNodes.join(","),
  }))
);
fs.writeFileSync(path.join(ROOT, "Documentation/vehicle_glb_optimization_report.json"), JSON.stringify(report, null, 2));
