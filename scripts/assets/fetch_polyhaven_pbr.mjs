#!/usr/bin/env node
/**
 * Downloads verified photo-scanned CC0 PBR texture sets from Poly Haven API
 * (compliant User-Agent header), retains immutable originals in AssetLibrary/Raw/Textures/,
 * and converts runtime textures to fast mip-ready WebP in web_twin/public/textures/pbr/.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = "/mnt/F22E7F652E7F21B1/gta2";
const RAW_TEX_DIR = path.join(ROOT, "AssetLibrary/Raw/Textures");
const OUT_TEX_DIR = path.join(ROOT, "web_twin/public/textures/pbr");
const UA = "GTAKathmandu/1.0 (Three.js WebGPU Kathmandu Simulation)";

const TEXTURE_JOBS = [
  // Roads, Runway & Gravel (2K crisp WebP)
  { id: "asphalt_02", res: "2k", sizePx: 2048, role: "Primary Kathmandu arterial asphalt" },
  { id: "asphalt_04", res: "2k", sizePx: 2048, role: "Worn patched Ring Road & TIA asphalt" },
  { id: "gravel_road", res: "1k", sizePx: 1024, role: "Road shoulder & unpaved valley track gravel" },
  // Concrete, Curbs & Flyovers
  { id: "concrete_floor_worn_001", res: "1k", sizePx: 1024, role: "TIA worn concrete aircraft apron slabs" },
  { id: "concrete_wall_008", res: "1k", sizePx: 1024, role: "Flyover box-girders, retaining walls & piers" },
  { id: "chipped_concrete", res: "1k", sizePx: 1024, role: "Weathered Kathmandu parapet & divider concrete" },
  // Bricks & KMC Interlocking Pavers
  { id: "brick_pavement_02", res: "2k", sizePx: 2048, role: "KMC Lainchaur-Sorahkhutte sidewalk pavers" },
  { id: "brick_pavement", res: "1k", sizePx: 1024, role: "Temple courtyard & plaza brick paving" },
  { id: "brick_4", res: "1k", sizePx: 1024, role: "Newari terracotta red brick & Pashupatinath masonry" },
  { id: "brick_wall_001", res: "1k", sizePx: 1024, role: "Aged Kathmandu compound & arterial brick infill" },
  // Kathmandu Stucco & Plaster Facades
  { id: "damaged_plaster", res: "1k", sizePx: 1024, role: "Weathered ochre/cream RCC stucco walls" },
  { id: "beige_wall_001", res: "1k", sizePx: 1024, role: "Rana stucco & commercial pastel wall base" },
  { id: "blue_plaster_weathered", res: "1k", sizePx: 1024, role: "Muted blue weathered Kathmandu commercial infill" },
  // Shutters, Wood, River Stone & Valley Soil
  { id: "corrugated_iron", res: "1k", sizePx: 1024, role: "Rolling shop shutters, rooftop jasta & hangars" },
  { id: "dark_wood", res: "1k", sizePx: 1024, role: "Newari carved Sal timber struts, awnings & bazaar wood" },
  { id: "byzantine_stone_wall", res: "1k", sizePx: 1024, role: "Ghat masonry & hill retaining gabion wall" },
  { id: "river_small_rocks", res: "1k", sizePx: 1024, role: "Bagmati, Dhobi Khola & Manohara riverbanks" },
  { id: "aerial_grass_rock", res: "1k", sizePx: 1024, role: "Valley pasture, TIA grass safety strip & hillside turf" },
  { id: "brown_mud_leaves_01", res: "1k", sizePx: 1024, role: "Mrigasthali forest floor & planted median loam" },
];

const MAPS = [
  ["Diffuse", "diffuse"],
  ["nor_gl", "nor_gl"],
  ["Rough", "rough"],
  ["AO", "ao"],
];

async function fetchJson(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

async function downloadFile(url, dstPath) {
  if (fs.existsSync(dstPath) && fs.statSync(dstPath).size > 2048) return false;
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(dstPath, buf);
  return true;
}

async function run() {
  fs.mkdirSync(OUT_TEX_DIR, { recursive: true });
  const report = [];

  for (const job of TEXTURE_JOBS) {
    const filesJson = await fetchJson(`https://api.polyhaven.com/files/${job.id}`);
    const outDir = path.join(OUT_TEX_DIR, job.id);
    const rawDir = path.join(RAW_TEX_DIR, job.id);
    fs.mkdirSync(outDir, { recursive: true });
    fs.mkdirSync(rawDir, { recursive: true });

    const convertedMaps = [];
    for (const [apiKey, shortName] of MAPS) {
      const entry = filesJson[apiKey]?.[job.res]?.jpg || filesJson[apiKey]?.["1k"]?.jpg || filesJson[apiKey]?.["2k"]?.jpg;
      if (!entry?.url) continue;

      const extName = `${job.id}_${shortName}_${job.res}.jpg`;
      const rawFile = path.join(rawDir, extName);
      // Reuse existing 2K file if already downloaded in Batch 1 Raw
      const existing2k = path.join(rawDir, `${job.id}_${shortName === "diffuse" ? "diff" : shortName}_2k.jpg`);
      let srcFile = rawFile;
      if (fs.existsSync(existing2k) && fs.statSync(existing2k).size > 2048) {
        srcFile = existing2k;
      } else {
        await downloadFile(entry.url, rawFile);
      }

      const webpOut = path.join(outDir, `${shortName}.webp`);
      if (!fs.existsSync(webpOut) || fs.statSync(webpOut).size < 1024) {
        await sharp(srcFile)
          .resize(job.sizePx, job.sizePx, { fit: "fill", kernel: sharp.kernel.lanczos3 })
          .webp({ quality: shortName === "nor_gl" ? 90 : 84 })
          .toFile(webpOut);
      }
      convertedMaps.push(shortName);
    }
    report.push({ id: job.id, sizePx: job.sizePx, maps: convertedMaps, role: job.role });
    console.log(`[PBR] ${job.id} (${job.sizePx}px WebP): [${convertedMaps.join(", ")}]`);
  }

  fs.writeFileSync(path.join(OUT_TEX_DIR, "pbr_catalog.json"), JSON.stringify({ license: "CC0 1.0", publisher: "Poly Haven", textures: report }, null, 2));
  console.log(`Done: ${report.length} Poly Haven CC0 PBR texture sets in ${OUT_TEX_DIR}`);
}

run().catch((err) => { console.error(err); process.exit(1); });
