#!/usr/bin/env node
/**
 * Step 1 Downloader & @gltf-transform (Meshopt + WebP) Optimizer:
 * 1) Downloads verified CC0 2K Poly Haven HDRIs -> web_twin/public/hdri/
 * 2) Downloads verified CC0 Poly Haven .gltf models -> AssetLibrary/Raw/Models/ -> optimizes with Meshopt + WebP into web_twin/public/models/optimized/
 * 3) Optimizes workspace tree/character/vehicle/prop GLBs into web_twin/public/models/optimized/ as needed
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = "/mnt/F22E7F652E7F21B1/gta2";
const RAW_SKIES = path.join(ROOT, "AssetLibrary/Raw/Skies");
const RAW_MODELS = path.join(ROOT, "AssetLibrary/Raw/Models");
const OUT_HDRI = path.join(ROOT, "web_twin/public/hdri");
const OUT_MODELS = path.join(ROOT, "web_twin/public/models/optimized");
const NODE_BIN = process.execPath;
const GLTF_CLI = path.join(ROOT, "web_twin/node_modules/@gltf-transform/cli/bin/cli.js");
const UA = "GTAKathmandu/1.0 (Three.js WebGPU Kathmandu Simulation)";

const HDRIS = [
  { id: "kloofendal_48d_partly_cloudy_puresky", role: "Clear Himalayan Morning & Clear Afternoon" },
  { id: "sunflowers_puresky", role: "Golden Hour Sunset & Kathmandu Dust Haze" },
  { id: "overcast_soil_puresky", role: "Overcast Cloud & Monsoon Rainstorm / Wet Post-Rain" },
  { id: "kloppenheim_02_puresky", role: "Dusk Transition & Cool Twilight Reflections" },
  { id: "moonless_golf", role: "Kathmandu Clear Night Sky" },
];

const POLYHAVEN_MODELS = [
  { id: "island_tree_01", simpRatio: "0.35", texSize: 512, role: "Multi-branch deciduous Kathmandu avenue tree" },
  { id: "calathea_orbifolia_01", simpRatio: "0.30", texSize: 512, role: "Lush urban greenbelt / divider tropical shrub" },
  { id: "anthurium_botany_01", simpRatio: "0.30", texSize: 512, role: "Ornamental park & potted facade foliage" },
  { id: "boulder_01", simpRatio: "0.10", texSize: 512, role: "Bagmati & Pashupatinath river gorge boulder" },
  { id: "coast_rocks_01", simpRatio: "0.12", texSize: 512, role: "Layered riverbank embankment rock outcrop" },
  { id: "wooden_crate_01", simpRatio: "0.45", texSize: 512, role: "Bazaar shopfront produce crate" },
  { id: "barrel_03", simpRatio: "0.45", texSize: 512, role: "Roadside / garage workshop steel drum" },
  { id: "cement_bag", simpRatio: "0.45", texSize: 512, role: "Kathmandu construction site cement stack" },
  { id: "chinese_stool", simpRatio: "0.50", texSize: 512, role: "Street chiya stall wooden stool" },
  { id: "brass_diya_lantern", simpRatio: "0.40", texSize: 512, role: "Pashupatinath courtyard traditional brass lamp" },
  { id: "ceramic_pot", simpRatio: "0.50", texSize: 512, role: "Balcony / storefront ornamental planter pot" },
];

async function fetchJson(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

async function downloadFile(url, dstPath) {
  if (fs.existsSync(dstPath) && fs.statSync(dstPath).size > 512) return false;
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  fs.writeFileSync(dstPath, Buffer.from(await r.arrayBuffer()));
  return true;
}

function optimizeGltfToGlb(srcPath, outGlb, simpRatio, texSize) {
  const tmpCopy = outGlb + ".tmp_copy.glb";
  const steps = [
    ["copy", srcPath, tmpCopy],
    ["dedup", tmpCopy, outGlb],
    ["flatten", outGlb, outGlb],
    ["join", outGlb, outGlb],
    ["weld", outGlb, outGlb],
    ["simplify", outGlb, outGlb, "--ratio", simpRatio, "--error", "0.006"],
    ["resize", outGlb, outGlb, "--width", String(texSize), "--height", String(texSize)],
    ["webp", outGlb, outGlb, "--quality", "84"],
    ["meshopt", outGlb, outGlb, "--level", "high"],
  ];
  for (const args of steps) {
    execFileSync(NODE_BIN, [GLTF_CLI, ...args], { stdio: "pipe" });
  }
  if (fs.existsSync(tmpCopy)) fs.unlinkSync(tmpCopy);
}

async function run() {
  fs.mkdirSync(OUT_HDRI, { recursive: true });
  fs.mkdirSync(OUT_MODELS, { recursive: true });

  // 1. HDRIs (2K .hdr)
  for (const h of HDRIS) {
    const fname = `${h.id}_2k.hdr`;
    const rawPath = path.join(RAW_SKIES, h.id, fname);
    const outPath = path.join(OUT_HDRI, `${h.id}.hdr`);
    if (!fs.existsSync(rawPath)) {
      const filesJson = await fetchJson(`https://api.polyhaven.com/files/${h.id}`);
      const url = filesJson.hdri?.["2k"]?.hdr?.url || filesJson.hdri?.["1k"]?.hdr?.url;
      if (!url) throw new Error(`Missing HDRI URL for ${h.id}`);
      await downloadFile(url, rawPath);
    }
    fs.copyFileSync(rawPath, outPath);
    console.log(`[HDRI] ${h.id}.hdr -> ${(fs.statSync(outPath).size / 1e6).toFixed(2)} MB`);
  }

  // 2. Poly Haven CC0 Models (.gltf + external deps -> Meshopt + WebP .glb)
  const modelCatalog = [];
  for (const m of POLYHAVEN_MODELS) {
    const rawDir = path.join(RAW_MODELS, m.id);
    const outGlb = path.join(OUT_MODELS, `${m.id}.glb`);
    let gltfEntryPath = path.join(rawDir, `${m.id}_1k.gltf`);
    if (!fs.existsSync(gltfEntryPath)) {
      const alt2k = path.join(rawDir, `${m.id}_2k.gltf`);
      if (fs.existsSync(alt2k)) gltfEntryPath = alt2k;
    }

    if (!fs.existsSync(gltfEntryPath)) {
      const filesJson = await fetchJson(`https://api.polyhaven.com/files/${m.id}`);
      const pack = filesJson.gltf?.["1k"]?.gltf || filesJson.gltf?.["2k"]?.gltf;
      if (!pack?.url) throw new Error(`No glTF entry for ${m.id}`);
      gltfEntryPath = path.join(rawDir, `${m.id}_1k.gltf`);
      await downloadFile(pack.url, gltfEntryPath);
      const includes = pack.include || {};
      for (const [relPath, info] of Object.entries(includes)) {
        if (info?.url) {
          await downloadFile(info.url, path.join(rawDir, relPath));
        }
      }
    }

    if (!fs.existsSync(outGlb) || fs.statSync(outGlb).size < 1024) {
      optimizeGltfToGlb(gltfEntryPath, outGlb, m.simpRatio, m.texSize);
    }
    const kb = Math.round(fs.statSync(outGlb).size / 1024);
    modelCatalog.push({ id: m.id, sizeKb: kb, license: "CC0 1.0", publisher: "Poly Haven", role: m.role });
    console.log(`[MODEL] ${m.id}.glb -> ${kb} KB (Meshopt + WebP)`);
  }

  fs.writeFileSync(path.join(OUT_MODELS, "models_catalog.json"), JSON.stringify({ license: "CC0 1.0", models: modelCatalog }, null, 2));
  console.log(`Done: ${HDRIS.length} HDRIs & ${modelCatalog.length} optimized Meshopt+WebP GLBs ready.`);
}

run().catch((err) => { console.error(err); process.exit(1); });
