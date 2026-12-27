#!/usr/bin/env node
/**
 * Decimates oversized Poly Haven GLBs down to real-time GTA-grade budgets
 * (target <= 2,600 tris for hero trees, <= 850 tris for shrubs/rocks/props)
 * so 1,000+ instanced vegetation & street props run at 60-144 FPS.
 */
import fs from "node:fs";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, simplify, weld, meshopt } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const DIR = "/mnt/F22E7F652E7F21B1/gta2/web_twin/public/models/optimized";

const BUDGETS = {
  "island_tree_01.glb": { dir: DIR, maxTris: 2400 },
  "anthurium_botany_01.glb": { dir: DIR, maxTris: 850 },
  "calathea_orbifolia_01.glb": { dir: DIR, maxTris: 700 },
  "boulder_01.glb": { dir: DIR, maxTris: 600 },
  "coast_rocks_01.glb": { dir: DIR, maxTris: 600 },
  "brass_diya_lantern.glb": { dir: DIR, maxTris: 800 },
  "wooden_crate_01.glb": { dir: DIR, maxTris: 500 },
};

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });

function countTris(doc) {
  let tris = 0;
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      const idx = p.getIndices();
      const pos = p.getAttribute("POSITION");
      tris += idx ? idx.getCount() / 3 : (pos ? pos.getCount() / 3 : 0);
    }
  }
  return Math.round(tris);
}

for (const [fname, cfg] of Object.entries(BUDGETS)) {
  const maxTris = cfg.maxTris;
  const fpath = path.join(cfg.dir, fname);
  if (!fs.existsSync(fpath)) continue;
  const doc = await io.read(fpath);
  const before = countTris(doc);
  if (before > maxTris) {
    const ratio = Math.max(0.004, (maxTris * 0.92) / before);
    await doc.transform(
      dedup(),
      weld({ tolerance: 0.002 }),
      simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.55, lockBorder: false }),
      prune(),
      meshopt({ encoder: MeshoptEncoder, level: "high" })
    );
    // Normalize coast_rocks_01 scale if overly scaled
    if (fname === "coast_rocks_01.glb") {
      for (const n of doc.getRoot().listNodes()) {
        const s = n.getScale();
        if (s[0] > 4.0) n.setScale([1.4, 1.4, 1.4]);
      }
    }
    const bin = await io.writeBinary(doc);
    fs.writeFileSync(fpath, bin);
  }
  const doc2 = await io.read(fpath);
  const after = countTris(doc2);
  console.log(`[DECIMATE] ${fname.padEnd(28)} ${before} -> ${after} tris (${Math.round(fs.statSync(fpath).size / 1024)} KB)`);
}
