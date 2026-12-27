import fs from "node:fs";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  flatten,
  join,
  meshopt,
  prune,
  quantize,
  simplify,
  sparse,
  textureCompress,
  weld,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const ROOT = "/mnt/F22E7F652E7F21B1/gta2";
const RAW_DIR = path.join(ROOT, "assets_raw/vehicles");
const SOURCES_PATH = path.join(RAW_DIR, "sources.json");
const OUT_DIR = path.join(ROOT, "web_twin/public/models/vehicles");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Ensure root ./public symlink points cleanly to web_twin/public
const rootPublicLink = path.join(ROOT, "public");
if (!fs.existsSync(rootPublicLink)) {
  fs.symlinkSync(path.join(ROOT, "web_twin/public"), rootPublicLink);
}

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptSimplifier,
    "meshopt.encoder": MeshoptEncoder,
  });

const WHEEL_REGEX = /wheel|tire|tyre|rim|fl|fr|rl|rr|front_l|front_r|rear_l|rear_r|steering_wheel|door/i;

const CATEGORY_DEFAULTS = {
  suv_hero: { targetLengthM: 4.72, targetWidthM: 1.85, targetHeightM: 1.85 },
  bus_transit: { targetLengthM: 9.0, targetWidthM: 2.40, targetHeightM: 2.95 },
  tempo_3w: { targetLengthM: 3.10, targetWidthM: 1.44, targetHeightM: 1.72 },
  taxi_hatchback: { targetLengthM: 3.75, targetWidthM: 1.62, targetHeightM: 1.48 },
  sedan_private: { targetLengthM: 4.35, targetWidthM: 1.76, targetHeightM: 1.46 },
  motorcycle_scooter: { targetLengthM: 1.98, targetWidthM: 0.76, targetHeightM: 1.10 },
};

function countTris(doc) {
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

function collectGlbFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...collectGlbFiles(full));
    else if (ent.isFile() && ent.name.toLowerCase().endsWith(".glb")) out.push(full);
  }
  return out.sort();
}

const sourcesMap = new Map();
if (fs.existsSync(SOURCES_PATH)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(SOURCES_PATH, "utf8"));
    for (const v of parsed.vehicles || []) {
      if (v.path) sourcesMap.set(path.resolve(ROOT, v.path), v);
    }
  } catch {}
}

const glbFiles = collectGlbFiles(RAW_DIR);
const manifest = {
  generatedAt: new Date().toISOString(),
  decoder: "EXT_meshopt_compression",
  vehicles: [],
};

for (const rawFile of glbFiles) {
  const rel = path.relative(RAW_DIR, rawFile);
  const category = rel.includes(path.sep) ? rel.split(path.sep)[0] : "sedan_private";
  const meta = sourcesMap.get(path.resolve(rawFile)) || {};
  const id = meta.id || path.basename(rawFile, ".glb").replace(/[^a-zA-Z0-9_-]+/g, "_").toLowerCase();
  const defaults = CATEGORY_DEFAULTS[category] || CATEGORY_DEFAULTS.sedan_private;
  const isHero = category === "suv_hero";

  const rawSizeKB = Number((fs.statSync(rawFile).size / 1024).toFixed(1));
  const doc0 = await io.read(rawFile);
  const rawTris = countTris(doc0);

  // Detect wheels & interactive nodes so they remain separately rotatable/steerable in Three.js
  const detectedWheelNodes = [];
  for (const node of doc0.getRoot().listNodes()) {
    const nm = node.getName() || "";
    if (nm && WHEEL_REGEX.test(nm)) {
      detectedWheelNodes.push(nm);
    }
  }

  // Build LOD0: Preserve named wheel nodes, join static chassis submeshes, simplify, WebP compress, quantize + Meshopt
  const maxLod0Tris = isHero ? 26000 : 9000;
  const lod0Transforms = [
    dedup(),
    join({ keepNamed: true }),
    weld({ tolerance: 0.0006 }),
  ];
  if (rawTris > maxLod0Tris) {
    lod0Transforms.push(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: Math.max(0.05, Math.min(0.95, maxLod0Tris / rawTris)),
        error: 0.001,
        lockBorder: false,
      })
    );
  }
  if (doc0.getRoot().listTextures().length > 0) {
    const texDim = isHero ? 1024 : 512;
    lod0Transforms.push(
      textureCompress({
        encoder: sharp,
        targetFormat: "webp",
        resize: [texDim, texDim],
        quality: 84,
      })
    );
  }
  lod0Transforms.push(
    prune(),
    sparse(),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level: "high" })
  );

  await doc0.transform(...lod0Transforms);
  const lod0Name = `${id}_lod0.glb`;
  const lod0Out = path.join(OUT_DIR, lod0Name);
  await io.write(lod0Out, doc0);
  const lod0SizeKB = Number((fs.statSync(lod0Out).size / 1024).toFixed(1));
  const lod0Tris = countTris(doc0);

  // Build LOD1: Single merged draw call (<= 2,200 tris), flatten + full join, 256px WebP, high Meshopt
  const doc1 = await io.read(rawFile);
  const lod1Transforms = [
    dedup(),
    flatten(),
    join({ keepNamed: false }),
    weld({ tolerance: 0.002 }),
  ];
  if (rawTris > 2100) {
    lod1Transforms.push(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: Math.max(0.02, Math.min(0.85, 2000 / rawTris)),
        error: 0.06,
        lockBorder: false,
      })
    );
  }
  if (doc1.getRoot().listTextures().length > 0) {
    lod1Transforms.push(
      textureCompress({
        encoder: sharp,
        targetFormat: "webp",
        resize: [256, 256],
        quality: 74,
      })
    );
  }
  lod1Transforms.push(
    prune(),
    sparse(),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level: "high" })
  );
  await doc1.transform(...lod1Transforms);
  const lod1Name = `${id}_lod1.glb`;
  const lod1Out = path.join(OUT_DIR, lod1Name);
  await io.write(lod1Out, doc1);
  const lod1SizeKB = Number((fs.statSync(lod1Out).size / 1024).toFixed(1));
  const lod1Tris = countTris(doc1);

  manifest.vehicles.push({
    id,
    category,
    lod0Url: `./public/models/vehicles/${lod0Name}`,
    lod1Url: `./public/models/vehicles/${lod1Name}`,
    targetLengthM: meta.targetLengthM ?? defaults.targetLengthM,
    targetWidthM: meta.targetWidthM ?? defaults.targetWidthM,
    targetHeightM: meta.targetHeightM ?? defaults.targetHeightM,
    yawOffsetDeg: meta.yawOffsetDeg ?? 0,
    detectedWheelNodes,
    rawSizeKB,
    lod0SizeKB,
    lod1SizeKB,
    lod0Tris,
    lod1Tris,
    license: meta.license || "Verify in LICENSE_REGISTER.md",
    author: meta.author || "Unknown",
    sourceUrl: meta.sourceUrl || "",
  });
}

fs.writeFileSync(path.join(OUT_DIR, "vehicle_manifest.json"), JSON.stringify(manifest, null, 2));

console.table(
  manifest.vehicles.map((v) => ({
    id: v.id,
    license: v.license,
    "raw(KB)": v.rawSizeKB,
    "lod0(KB)": v.lod0SizeKB,
    "lod1(KB)": v.lod1SizeKB,
    "saved%": Number(((1 - v.lod0SizeKB / Math.max(0.1, v.rawSizeKB)) * 100).toFixed(1)),
    lod0Tris: v.lod0Tris,
    lod1Tris: v.lod1Tris,
    wheels: v.detectedWheelNodes.join(", "),
  }))
);
