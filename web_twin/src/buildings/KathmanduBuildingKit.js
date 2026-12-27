import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 32 Curated Authentic Kathmandu Businesses (100% Unicode Noto Sans Devanagari + English).
 * Index 0..3 match the iconic streetfront showcase signs cleanly.
 */
export const KATHMANDU_BUSINESS_SIGNS = [
  ["किराना पसल", "GROCERY STORE", "#c2410c", "#ffffff", "#ffedd5", "bag"],
  ["मःमः तथा खाजा घर", "MOMO & SNACK SHOP", "#b45309", "#fef08a", "#ffffff", "star"],
  ["चिया तथा खाजा", "TEA & SNACKS", "#7c2d12", "#fef3c7", "#fde68a", "cup"],
  ["फार्मेसी", "PHARMACY", "#0e6b3c", "#ffffff", "#d1fae5", "cross"],
  ["स्टेशनरी तथा पुस्तक", "BOOKS & STATIONERY", "#115e59", "#fde047", "#ccfbf1", "book"],
  ["हिमालयन बेकरी एण्ड क्याफे", "HIMALAYAN BAKERY & CAFE", "#5c3317", "#fef3c7", "#f59e0b", "cup"],
  ["सगरमाथा हार्डवेयर", "SAGARMATHA HARDWARE", "#1e3a8a", "#fde047", "#ffffff", "gear"],
  ["काठमाडौँ मोबाइल हब", "KATHMANDU MOBILE HUB", "#0f172a", "#38bdf8", "#f8fafc", "phone"],
  ["नेपाल सहकारी बैंक", "NEPAL SAHAKARI BANK", "#7f1d1d", "#fcd34d", "#fef2f2", "bank"],
  ["कोटेश्वर इलेक्ट्रोनिक्स", "KOTESHWOR ELECTRONICS", "#1d4ed8", "#ffffff", "#dbeafe", "bolt"],
  ["पशुपति मिठाई भण्डार", "PASHUPATI MITHAI", "#9a3412", "#fef08a", "#fff7ed", "lotus"],
  ["लालीगुराँस फेसन हाउस", "LALIGURANS FASHION", "#831843", "#fdf2f8", "#fbcfe8", "hang"],
  ["बानेश्वर डेन्टल क्लिनिक", "BANESHWOR DENTAL", "#0369a1", "#ffffff", "#e0f2fe", "cross"],
  ["हिमाल ट्राभल्स एण्ड टुर्स", "HIMAL TRAVELS", "#0284c7", "#ffffff", "#fef9c3", "plane"],
  ["ताजा तरकारी तथा फलफूल", "FRESH PRODUCE MART", "#15803d", "#fef08a", "#dcfce7", "bag"],
  ["गोल्डेन हर्बल सैलुन", "UNISEX SALON", "#18181b", "#facc15", "#e4e4e7", "star"],
  ["न्यू बानेश्वर टेलर्स", "BANESHWOR TAILORS", "#4c1d95", "#fde68a", "#ede9fe", "hang"],
  ["माउन्ट एभरेस्ट मार्ट", "EVEREST MINI MART", "#b91c1c", "#ffffff", "#fee2e2", "bag"],
  ["तिनकुने फोटो स्टुडियो", "TINKUNE PHOTO STUDIO", "#1e293b", "#38bdf8", "#e2e8f0", "star"],
  ["शान्ति आयुर्वेद औषधालय", "SHANTI AYURVEDA", "#14532d", "#fde047", "#dcfce7", "cross"],
  ["काष्ठमण्डप कफी हाउस", "KASTHAMANDAP COFFEE", "#451a03", "#fed7aa", "#fef3c7", "cup"],
  ["सिनामंगल अटो पार्ट्स", "AUTO SPARES & TYRES", "#1e3a8a", "#facc15", "#dbeafe", "gear"],
  ["राजधानी मिनी सुपरमार्केट", "RAJDHANI SUPERMART", "#991b1b", "#ffffff", "#fee2e2", "bag"],
  ["गौशाला पुजा सामग्री", "GAUSHALA PUJA BHANDAR", "#9a3412", "#fde047", "#ffedd5", "lotus"],
  ["पाटन हस्तकला केन्द्र", "NEWARI HANDICRAFTS", "#7f1d1d", "#fef08a", "#fde68a", "lotus"],
  ["बबरमहल चस्मा घर", "OPTICAL HOUSE", "#0f766e", "#ffffff", "#ccfbf1", "star"],
  ["महानगर डेरी एण्ड मिल्क", "FRESH DAIRY & SWEETS", "#0369a1", "#fef08a", "#e0f2fe", "cup"],
  ["अन्नपूर्ण भोजनालय", "THAKALI BHOJANALAYA", "#7c2d12", "#fde047", "#fef3c7", "star"],
  ["युनिभर्सल साइबर एण्ड प्रिन्ट", "PRINT & CYBER HUB", "#312e81", "#38bdf8", "#e0e7ff", "phone"],
  ["साझा बुटिक एण्ड सारी", "ETHNIC BOUTIQUE", "#881337", "#fde68a", "#ffe4e6", "hang"],
  ["बुद्ध ट्राभल्स टिकटिङ", "BUDDHA AIR TICKETING", "#0c4a6e", "#facc15", "#e0f2fe", "plane"],
  ["आरोग्य ल्याब एण्ड क्लिनिक", "DIAGNOSTIC CLINIC", "#065f46", "#ffffff", "#d1fae5", "cross"],
];

function normalFromCanvas(srcCanvas, strength = 2.6, maxAniso = 8) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const d = srcCanvas.getContext("2d").getImageData(0, 0, w, h).data;
  const out = document.createElement("canvas");
  out.width = w; out.height = h;
  const octx = out.getContext("2d");
  const img = octx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xl = d[(y * w + ((x - 1 + w) % w)) * 4];
      const xr = d[(y * w + ((x + 1) % w)) * 4];
      const yu = d[(((y - 1 + h) % h) * w + x) * 4];
      const yd = d[(((y + 1) % h) * w + x) * 4];
      let nx = ((xl - xr) / 255) * strength;
      let ny = ((yu - yd) / 255) * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const i = (y * w + x) * 4;
      img.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  return t;
}

export function createSignboardAtlasTextures(maxAniso = 8) {
  const size = 2048;
  const col = document.createElement("canvas");
  col.width = size; col.height = size;
  const ctx = col.getContext("2d");

  const em = document.createElement("canvas");
  em.width = size; em.height = size;
  const ectx = em.getContext("2d");
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, size, size);

  // 4 cols x 8 rows = 32 distinct Kathmandu businesses!
  const cols = 4, rows = 8;
  const cellW = size / cols;
  const cellH = size / rows;
  const rnd = mulberry32(4407);

  for (let idx = 0; idx < 32; idx++) {
    const gx = idx % cols;
    const gy = Math.floor(idx / cols);
    const x0 = gx * cellW;
    const y0 = gy * cellH;
    const [nep, eng, bgHex, accentHex, subHex, badge] = KATHMANDU_BUSINESS_SIGNS[idx];

    ctx.fillStyle = "#f2efe9";
    ctx.fillRect(x0 + 4, y0 + 4, cellW - 8, cellH - 8);
    ctx.fillStyle = bgHex;
    ctx.fillRect(x0 + 10, y0 + 10, cellW - 20, cellH - 20);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(x0 + 14, y0 + 14, cellW - 28, cellH - 28);

    ectx.fillStyle = bgHex;
    ectx.globalAlpha = 0.62;
    ectx.fillRect(x0 + 12, y0 + 12, cellW - 24, cellH - 24);
    ectx.globalAlpha = 1.0;

    // Small badge circle
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(x0 + 54, y0 + cellH * 0.42, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bgHex;
    ctx.font = 'bold 26px "Noto Sans Devanagari", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const glyph = badge === "cross" ? "+" : badge === "plane" ? "✈" : badge === "phone" ? "☎" : badge === "bank" ? "रू" : "★";
    ctx.fillText(glyph, x0 + 54, y0 + cellH * 0.43);

    // Primary Unicode Devanagari line
    ctx.fillStyle = accentHex;
    ctx.font = '700 40px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(nep, x0 + cellW * 0.55, y0 + cellH * 0.36, cellW - 110);

    ectx.fillStyle = "#ffffff";
    ectx.textAlign = "center";
    ectx.textBaseline = "middle";
    ectx.font = '700 40px "Noto Sans Devanagari", sans-serif';
    ectx.fillText(nep, x0 + cellW * 0.55, y0 + cellH * 0.36, cellW - 110);

    // English subtitle
    ctx.fillStyle = subHex;
    ctx.font = '800 26px Inter, system-ui, sans-serif';
    ctx.fillText(eng, x0 + cellW * 0.55, y0 + cellH * 0.68, cellW - 105);

    ectx.fillStyle = subHex;
    ectx.font = '800 26px Inter, system-ui, sans-serif';
    ectx.fillText(eng, x0 + cellW * 0.55, y0 + cellH * 0.68, cellW - 105);

    // Sun-fade & edge dust weathering
    for (let g = 0; g < 16; g++) {
      ctx.fillStyle = `rgba(38,32,24,${0.05 + rnd() * 0.08})`;
      ctx.fillRect(x0 + rnd() * cellW, y0 + rnd() * 18, 22, 10);
    }
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAniso;
  return { map, emissiveMap };
}

export function createCorrugatedShutterAtlas(maxAniso = 8) {
  const w = 1024, h = 512;
  const col = document.createElement("canvas");
  col.width = w; col.height = h;
  const ctx = col.getContext("2d");

  const hgt = document.createElement("canvas");
  hgt.width = w; hgt.height = h;
  const hctx = hgt.getContext("2d");

  const rgh = document.createElement("canvas");
  rgh.width = w; rgh.height = h;
  const rctx = rgh.getContext("2d");

  const cols = ["#80868b", "#3f5d7a", "#3a5f4c", "#743b39", "#9a7d44"];
  const bayW = w / 5;
  const rnd = mulberry32(8831);

  for (let b = 0; b < 5; b++) {
    const x0 = b * bayW;
    ctx.fillStyle = cols[b];
    ctx.fillRect(x0, 0, bayW, h);
    hctx.fillStyle = "#808080";
    hctx.fillRect(x0, 0, bayW, h);
    rctx.fillStyle = "#626262";
    rctx.fillRect(x0, 0, bayW, h);

    ctx.fillStyle = "#2b3036";
    ctx.fillRect(x0, 0, 12, h);
    ctx.fillRect(x0 + bayW - 12, 0, 12, h);
    hctx.fillStyle = "#e0e0e0";
    hctx.fillRect(x0, 0, 12, h);
    hctx.fillRect(x0 + bayW - 12, 0, 12, h);

    for (let y = 14; y < h - 22; y += 14) {
      ctx.fillStyle = "rgba(255,255,255,0.20)";
      ctx.fillRect(x0 + 12, y, bayW - 24, 5);
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.fillRect(x0 + 12, y + 6, bayW - 24, 6);

      hctx.fillStyle = "#dcdcdc";
      hctx.fillRect(x0 + 12, y, bayW - 24, 5);
      hctx.fillStyle = "#3a3a3a";
      hctx.fillRect(x0 + 12, y + 6, bayW - 24, 6);
    }

    const dustG = ctx.createLinearGradient(0, h - 140, 0, h);
    dustG.addColorStop(0, "rgba(110,94,72,0)");
    dustG.addColorStop(1, "rgba(88,76,58,0.68)");
    ctx.fillStyle = dustG;
    ctx.fillRect(x0 + 12, h - 140, bayW - 24, 140);

    for (let sc = 0; sc < 20; sc++) {
      ctx.fillStyle = "rgba(180,120,76,0.22)";
      ctx.fillRect(x0 + 18 + rnd() * (bayW - 44), 35 + rnd() * (h - 85), 10 + rnd() * 26, 4);
    }

    ctx.fillStyle = "#1f2429";
    ctx.fillRect(x0 + 8, h - 24, bayW - 16, 22);
    ctx.fillStyle = "#d1d5db";
    ctx.fillRect(x0 + bayW * 0.5 - 10, h - 20, 20, 14);
    rctx.fillStyle = "#d4d4d4";
    rctx.fillRect(x0 + 12, h - 105, bayW - 24, 105);
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const roughnessMap = new THREE.CanvasTexture(rgh);
  roughnessMap.anisotropy = maxAniso;
  const normalMap = normalFromCanvas(hgt, 3.2, maxAniso);
  return { map, normalMap, roughnessMap };
}

export function createOpenShopInteriorAtlas(maxAniso = 8) {
  const w = 1024, h = 512;
  const col = document.createElement("canvas");
  col.width = w; col.height = h;
  const ctx = col.getContext("2d");

  const em = document.createElement("canvas");
  em.width = w; em.height = h;
  const ectx = em.getContext("2d");

  const bayW = w / 4;
  const rnd = mulberry32(9917);
  const themes = [
    { wall: "#4d311f", shelf: "#341e11", light: "#ffd89b", goods: ["#c2410c", "#ca8a04", "#15803d", "#b91c1c", "#d97706", "#0369a1"] }, // Kirana
    { wall: "#3c5361", shelf: "#243440", light: "#e0f2fe", goods: ["#e2e8f0", "#16a34a", "#0284c7", "#cbd5e1", "#38bdf8"] }, // Pharmacy
    { wall: "#4a2c18", shelf: "#2c190c", light: "#fcd34d", goods: ["#d97706", "#92400e", "#fef3c7", "#b45309", "#f59e0b"] }, // Tea/Khaja
    { wall: "#27313d", shelf: "#171e26", light: "#bae6fd", goods: ["#0284c7", "#7e22ce", "#be123c", "#0e7490", "#ca8a04"] }, // Stationery/Elec
  ];

  for (let i = 0; i < 4; i++) {
    const x0 = i * bayW;
    const th = themes[i];
    const wg = ctx.createLinearGradient(0, 0, 0, h);
    wg.addColorStop(0, th.light);
    wg.addColorStop(0.18, th.wall);
    wg.addColorStop(1, "#1e130c");
    ctx.fillStyle = wg;
    ctx.fillRect(x0, 0, bayW, h);

    // Subtle interior warm ambient bounce (focused at top ceiling bulb, never flat neon!)
    const eg = ectx.createLinearGradient(0, 0, 0, h * 0.72);
    eg.addColorStop(0, th.light);
    eg.addColorStop(0.24, "rgba(255,210,140,0.22)");
    eg.addColorStop(1, "rgba(0,0,0,0)");
    ectx.fillStyle = eg;
    ectx.fillRect(x0, 0, bayW, h * 0.72);

    // Glowing ceiling tube fixture
    ctx.fillStyle = "#fff8e7";
    ctx.fillRect(x0 + 26, 14, bayW - 52, 12);
    ectx.fillStyle = "#fff6db";
    ectx.fillRect(x0 + 24, 10, bayW - 48, 22);

    // Recessed wooden shelving bays with dense packed jars, oil bottles & snack boxes
    ctx.fillStyle = th.shelf;
    ctx.fillRect(x0 + 10, 48, 10, h - 180);
    ctx.fillRect(x0 + bayW - 20, 48, 10, h - 180);
    for (let sy = 76; sy < h - 150; sy += 52) {
      // Shelf shadow + dark plank
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(x0 + 14, sy + 44, bayW - 28, 10);
      ctx.fillStyle = "#5b3a22";
      ctx.fillRect(x0 + 14, sy + 38, bayW - 28, 8);
      for (let px = x0 + 22; px < x0 + bayW - 34; px += 12) {
        const gc = th.goods[Math.floor(rnd() * th.goods.length)];
        const ph = 18 + rnd() * 18;
        const pw = 7 + rnd() * 5;
        ctx.fillStyle = gc;
        ctx.fillRect(px, sy + 38 - ph, pw, ph);
        // Bottle neck / label highlight
        ctx.fillStyle = "rgba(255,248,225,0.45)";
        ctx.fillRect(px + 1, sy + 38 - ph * 0.65, Math.max(2, pw - 2), 4);
      }
    }

    // Hanging vertical Wai-Wai / snack packet garlands flanking entrance
    for (const hx of [x0 + 16, x0 + bayW - 32]) {
      for (let hy = 56; hy < h - 140; hy += 24) {
        ctx.fillStyle = th.goods[Math.floor(rnd() * th.goods.length)];
        ctx.fillRect(hx, hy, 14, 19);
        ctx.fillStyle = "rgba(255,255,255,0.3)";
        ctx.fillRect(hx + 2, hy + 5, 10, 4);
      }
    }

    // Jute grain sacks & stainless canisters along lower floor + wooden front counter
    for (let sx = x0 + 24; sx < x0 + bayW - 50; sx += 40) {
      ctx.fillStyle = "#9c7e56";
      ctx.fillRect(sx, h - 148, 32, 26);
      ctx.fillStyle = "#7a5e3a";
      ctx.fillRect(sx, h - 148, 32, 6);
    }
    ctx.fillStyle = "#482b18";
    ctx.fillRect(x0 + 14, h - 122, bayW - 28, 122);
    ctx.fillStyle = "rgba(185,220,235,0.48)";
    ctx.fillRect(x0 + 22, h - 114, bayW - 44, 42);
    ectx.fillStyle = th.light;
    ectx.globalAlpha = 0.18;
    ectx.fillRect(x0 + 22, h - 114, bayW - 44, 42);
    ectx.globalAlpha = 1.0;
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAniso;
  return { map, emissiveMap };
}

/**
 * Terracotta Jhingati Scalloped Clay Roof Tile PBR Texture + Normal Map.
 */
export function createJhingatiRoofTileTextures(maxAniso = 8) {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const ctx = c.getContext("2d");

  const hgt = document.createElement("canvas");
  hgt.width = size; hgt.height = size;
  const hctx = hgt.getContext("2d");

  ctx.fillStyle = "#9b5038";
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = "#7a7a7a";
  hctx.fillRect(0, 0, size, size);

  const rnd = mulberry32(5521);
  const rows = 16, cols = 20;
  const rh = size / rows, cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let colI = -1; colI <= cols; colI++) {
      const x = colI * cw + off;
      const y = r * rh;
      const shade = rnd();
      ctx.fillStyle = shade < 0.35 ? "#8b452f" : shade < 0.72 ? "#a4573d" : "#783f2d";
      ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(x, y + rh - 4, cw, 4);

      hctx.fillStyle = "#d0d0d0";
      hctx.fillRect(x + 2, y + 2, cw - 4, rh - 5);
      hctx.fillStyle = "#323232";
      hctx.fillRect(x, y + rh - 4, cw, 4);
    }
  }
  // Subtle monsoon moss & soot streaks
  for (let m = 0; m < 45; m++) {
    ctx.fillStyle = rnd() < 0.5 ? "rgba(42,58,34,0.22)" : "rgba(28,22,18,0.18)";
    ctx.fillRect(rnd() * size, rnd() * size, 12 + rnd() * 24, 24 + rnd() * 60);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAniso;

  const normalMap = normalFromCanvas(hgt, 2.8, maxAniso);
  normalMap.repeat.set(2, 2);
  return { map, normalMap };
}

/**
 * Carved Sal Wood Newari Atlas (0..0.33 = Ankhijhyal Lattice, 0.33..0.66 = Carved Panel Door, 0.66..1.0 = Timber Beam).
 */
export function createNewariWoodworkAtlas(maxAniso = 8) {
  const w = 1024, h = 512;
  const col = document.createElement("canvas");
  col.width = w; col.height = h;
  const ctx = col.getContext("2d");

  const hgt = document.createElement("canvas");
  hgt.width = w; hgt.height = h;
  const hctx = hgt.getContext("2d");

  ctx.fillStyle = "#482a1a";
  ctx.fillRect(0, 0, w, h);
  hctx.fillStyle = "#909090";
  hctx.fillRect(0, 0, w, h);

  const cellW = w / 3;
  // 1. Ankhijhyal Lattice Window Screen
  ctx.fillStyle = "#1c110b";
  ctx.fillRect(24, 24, cellW - 48, h - 48);
  ctx.strokeStyle = "#6b4228";
  ctx.lineWidth = 10;
  hctx.strokeStyle = "#e8e8e8";
  hctx.lineWidth = 10;
  for (let d = -h; d < cellW + h; d += 34) {
    ctx.beginPath(); ctx.moveTo(d, 24); ctx.lineTo(d + h, h - 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(d, h - 24); ctx.lineTo(d + h, 24); ctx.stroke();
    hctx.beginPath(); hctx.moveTo(d, 24); hctx.lineTo(d + h, h - 24); hctx.stroke();
    hctx.beginPath(); hctx.moveTo(d, h - 24); hctx.lineTo(d + h, 24); hctx.stroke();
  }
  ctx.strokeStyle = "#5b351f";
  ctx.lineWidth = 22;
  ctx.strokeRect(18, 18, cellW - 36, h - 36);

  // 2. Carved Traditional Paneled Wooden Doorway
  const d0 = cellW;
  ctx.fillStyle = "#3d2315";
  ctx.fillRect(d0 + 18, 18, cellW - 36, h - 36);
  for (let px = 0; px < 2; px++) {
    for (let py = 0; py < 3; py++) {
      const rx = d0 + 44 + px * ((cellW - 108) / 2);
      const ry = 48 + py * ((h - 116) / 3);
      const rw = (cellW - 128) / 2;
      const rh = (h - 146) / 3;
      ctx.fillStyle = "#5a3723";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = "#26150c";
      ctx.lineWidth = 6;
      ctx.strokeRect(rx, ry, rw, rh);
      hctx.fillStyle = "#d8d8d8";
      hctx.fillRect(rx, ry, rw, rh);
    }
  }

  // 3. Carved Sal Wood Beam & Molding
  const b0 = cellW * 2;
  for (let y = 0; y < h; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? "#52311e" : "#3a2114";
    ctx.fillRect(b0, y, cellW, 14);
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const normalMap = normalFromCanvas(hgt, 2.4, maxAniso);
  return { map, normalMap };
}

/**
 * Generates shared low-poly instanced prop geometries for Kathmandu architectural clutter.
 */
export function createKathmanduBuildingPropGeos() {
  // 1. Ribbed Black/Blue Hilltake Water Tank
  const tPlinth = new THREE.BoxGeometry(1.18, 0.18, 1.18).toNonIndexed(); tPlinth.translate(0, 0.09, 0);
  const tBody = new THREE.CylinderGeometry(0.56, 0.56, 1.34, 10).toNonIndexed(); tBody.translate(0, 0.84, 0);
  const tRib1 = new THREE.CylinderGeometry(0.60, 0.60, 0.12, 10).toNonIndexed(); tRib1.translate(0, 0.65, 0);
  const tRib2 = new THREE.CylinderGeometry(0.60, 0.60, 0.12, 10).toNonIndexed(); tRib2.translate(0, 1.05, 0);
  const tCap = new THREE.CylinderGeometry(0.24, 0.34, 0.18, 8).toNonIndexed(); tCap.translate(0, 1.56, 0);
  const tankGeo = mergeGeometries([tPlinth, tBody, tRib1, tRib2, tCap], false);
  [tPlinth, tBody, tRib1, tRib2, tCap].forEach((g) => g.dispose());

  // 2. Solar Thermal Water Heater
  const sPanel = new THREE.BoxGeometry(1.65, 0.08, 1.32).toNonIndexed();
  sPanel.rotateX(0.46); sPanel.translate(0, 0.44, 0.18);
  const sTank = new THREE.CylinderGeometry(0.22, 0.22, 1.70, 8).toNonIndexed();
  sTank.rotateZ(Math.PI * 0.5); sTank.translate(0, 0.90, -0.45);
  const sLegL = new THREE.BoxGeometry(0.06, 0.72, 0.06).toNonIndexed(); sLegL.translate(-0.65, 0.36, -0.42);
  const sLegR = new THREE.BoxGeometry(0.06, 0.72, 0.06).toNonIndexed(); sLegR.translate(0.65, 0.36, -0.42);
  const solarGeo = mergeGeometries([sPanel, sTank, sLegL, sLegR], false);
  [sPanel, sTank, sLegL, sLegR].forEach((g) => g.dispose());

  // 3. Exposed Roof Concrete Pillar Stub + 4 Vertical Sariya Rebar Rods
  const rStub = new THREE.BoxGeometry(0.32, 0.55, 0.32).toNonIndexed(); rStub.translate(0, 0.275, 0);
  const r1 = new THREE.CylinderGeometry(0.022, 0.022, 1.25, 5).toNonIndexed(); r1.translate(-0.09, 0.90, -0.09);
  const r2 = new THREE.CylinderGeometry(0.022, 0.022, 1.35, 5).toNonIndexed(); r2.translate(0.09, 0.95, -0.09);
  const r3 = new THREE.CylinderGeometry(0.022, 0.022, 1.18, 5).toNonIndexed(); r3.translate(-0.09, 0.86, 0.09);
  const r4 = new THREE.CylinderGeometry(0.022, 0.022, 1.30, 5).toNonIndexed(); r4.translate(0.09, 0.92, 0.09);
  const rebarGeo = mergeGeometries([rStub, r1, r2, r3, r4], false);
  [rStub, r1, r2, r3, r4].forEach((g) => g.dispose());

  // 4. DishHome Satellite Dish
  const dPole = new THREE.CylinderGeometry(0.035, 0.035, 0.88, 6).toNonIndexed(); dPole.translate(0, 0.44, 0);
  const dBowl = new THREE.CylinderGeometry(0.42, 0.08, 0.14, 10).toNonIndexed(); dBowl.rotateX(0.85); dBowl.translate(0, 0.86, 0.12);
  const dishGeo = mergeGeometries([dPole, dBowl], false);
  [dPole, dBowl].forEach((g) => g.dispose());

  // 5. Split AC Condenser Unit
  const acGeo = new THREE.BoxGeometry(0.76, 0.52, 0.30).toNonIndexed();

  // 6. Carved Wooden Tundal Roof Strut (angled 42 deg bracket)
  const tundalGeo = new THREE.BoxGeometry(0.14, 1.15, 0.18).toNonIndexed();
  tundalGeo.rotateX(0.68);
  tundalGeo.translate(0, 0.45, 0.36);

  // 7. Hanging Balcony / Rooftop Laundry Line (wire + 4 colorful garment rectangles)
  const lWire = new THREE.BoxGeometry(2.1, 0.02, 0.02).toNonIndexed(); lWire.translate(0, 0.32, 0);
  const c1 = new THREE.BoxGeometry(0.32, 0.42, 0.04).toNonIndexed(); c1.translate(-0.68, 0.10, 0);
  const c2 = new THREE.BoxGeometry(0.26, 0.48, 0.04).toNonIndexed(); c2.translate(-0.22, 0.07, 0);
  const c3 = new THREE.BoxGeometry(0.34, 0.38, 0.04).toNonIndexed(); c3.translate(0.25, 0.12, 0);
  const c4 = new THREE.BoxGeometry(0.28, 0.44, 0.04).toNonIndexed(); c4.translate(0.70, 0.09, 0);
  const laundryGeo = mergeGeometries([lWire, c1, c2, c3, c4], false);
  [lWire, c1, c2, c3, c4].forEach((g) => g.dispose());

  // 8. Potted Marigold Plant (Terracotta Pot + Green/Orange Crown)
  const pPot = new THREE.CylinderGeometry(0.18, 0.13, 0.28, 7).toNonIndexed(); pPot.translate(0, 0.14, 0);
  const pRaw = new THREE.IcosahedronGeometry(0.24, 0);
  const pFoliage = pRaw.index ? pRaw.toNonIndexed() : pRaw;
  pFoliage.translate(0, 0.38, 0);
  const plantGeo = mergeGeometries([pPot, pFoliage], false);
  [pPot, pRaw, pFoliage].forEach((g) => g.dispose());

  // 9. Arched Roadside Brick Shrine Niche (Mandir)
  const shBase = new THREE.BoxGeometry(1.35, 0.35, 0.95).toNonIndexed(); shBase.translate(0, 0.175, 0);
  const shWallL = new THREE.BoxGeometry(0.24, 1.35, 0.85).toNonIndexed(); shWallL.translate(-0.52, 0.85, 0);
  const shWallR = new THREE.BoxGeometry(0.24, 1.35, 0.85).toNonIndexed(); shWallR.translate(0.52, 0.85, 0);
  const shBack = new THREE.BoxGeometry(1.28, 1.35, 0.24).toNonIndexed(); shBack.translate(0, 0.85, -0.32);
  const shRoof = new THREE.ConeGeometry(0.95, 0.65, 4).toNonIndexed(); shRoof.rotateY(Math.PI * 0.25); shRoof.translate(0, 1.85, 0);
  const shrineGeo = mergeGeometries([shBase, shWallL, shWallR, shBack, shRoof], false);
  [shBase, shWallL, shWallR, shBack, shRoof].forEach((g) => g.dispose());

  // 10. Shrine Vermilion Deity & Diya Lamp Accent (merged inside shrine)
  const deityGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.56, 7).toNonIndexed();
  deityGeo.translate(0, 0.62, 0.02);

  // 11. Diagonal String of Colorful Prayer Flags (Lungta)
  const flagParts = [];
  const fLine = new THREE.BoxGeometry(4.6, 0.02, 0.02).toNonIndexed(); fLine.translate(0, 0.24, 0);
  flagParts.push(fLine);
  for (let fi = 0; fi < 10; fi++) {
    const fp = new THREE.BoxGeometry(0.32, 0.38, 0.02).toNonIndexed();
    fp.translate(-2.0 + fi * 0.44, 0.04, 0);
    flagParts.push(fp);
  }
  const prayerFlagGeo = mergeGeometries(flagParts, false);
  flagParts.forEach((g) => g.dispose());

  // 12. Draped Marigold Garland (Sayapatri Toran) + Brass Gagri Pots + Blue Plastic Drum
  const garL = new THREE.CylinderGeometry(0.06, 0.06, 1.9, 6).toNonIndexed(); garL.rotateZ(Math.PI * 0.5); garL.translate(0, 0, 0);
  const gagriGeo = new THREE.SphereGeometry(0.17, 7, 6).toNonIndexed(); gagriGeo.scale(1.0, 1.15, 1.0); gagriGeo.translate(0, 0.19, 0);
  const drumGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.88, 10).toNonIndexed(); drumGeo.translate(0, 0.44, 0);

  return {
    tankGeo,
    solarGeo,
    rebarGeo,
    dishGeo,
    acGeo,
    tundalGeo,
    laundryGeo,
    plantGeo,
    shrineGeo,
    deityGeo,
    prayerFlagGeo,
    garlandGeo: garL,
    gagriGeo,
    drumGeo,
  };
}

/**
 * Helper to push an oriented box or plane into a merged material bucket with optional vertex color & UV region.
 */
const _tmpM = new THREE.Matrix4();
const _tmpQ = new THREE.Quaternion();
const _tmpE = new THREE.Euler();
const _tmpP = new THREE.Vector3();
const _tmpS = new THREE.Vector3();
const _unitBox = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const _unitPlane = new THREE.PlaneGeometry(1, 1).toNonIndexed();

function pushPart(bucketArr, baseGeo, lx, ly, lz, sx, sy, sz, facePos, faceYaw, hexColor = 0xffffff, uvAtlas = null, lrx = 0, lrz = 0) {
  const g = baseGeo.clone();
  if (uvAtlas) {
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(k, uvAtlas.u0 + uv.getX(k) * (uvAtlas.u1 - uvAtlas.u0), uvAtlas.v0 + uv.getY(k) * (uvAtlas.v1 - uvAtlas.v0));
    }
  }
  // YXZ order guarantees pitch (lrx) & roll (lrz) tilt cleanly in building-local space AFTER yaw alignment!
  _tmpE.set(lrx, faceYaw, lrz, "YXZ");
  _tmpQ.setFromEuler(_tmpE);
  const fwdX = Math.sin(faceYaw), fwdZ = Math.cos(faceYaw);
  const sideX = Math.cos(faceYaw), sideZ = -Math.sin(faceYaw);
  _tmpP.set(facePos.x + sideX * lx + fwdX * lz, facePos.y + ly, facePos.z + sideZ * lx + fwdZ * lz);
  _tmpS.set(sx, sy, sz);
  _tmpM.compose(_tmpP, _tmpQ, _tmpS);
  g.applyMatrix4(_tmpM);

  const count = g.attributes.position.count;
  const col = new THREE.Color(hexColor);
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = col.r;
    arr[i * 3 + 1] = col.g;
    arr[i * 3 + 2] = col.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  bucketArr.push(g);
}

function toWorldPos(facePos, faceYaw, lx, ly, lz) {
  const fwdX = Math.sin(faceYaw), fwdZ = Math.cos(faceYaw);
  const sideX = Math.cos(faceYaw), sideZ = -Math.sin(faceYaw);
  return {
    x: facePos.x + sideX * lx + fwdX * lz,
    y: facePos.y + ly,
    z: facePos.z + sideZ * lx + fwdZ * lz,
  };
}

function toMat(x, y, z, yaw, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  _tmpE.set(rx, yaw, rz);
  _tmpQ.setFromEuler(_tmpE);
  _tmpP.set(x, y, z);
  _tmpS.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_tmpP, _tmpQ, _tmpS);
}

function signUvForIdx(idx) {
  const col = idx % 4, row = Math.floor(idx / 4);
  return { u0: col / 4, u1: (col + 1) / 4, v0: 1.0 - (row + 1) / 8, v1: 1.0 - row / 8 };
}

/**
 * ARCHETYPE A — Traditional Newari Brick & Carved Sal Wood House (KTM_Newari_Heritage)
 */
export function buildNewariHeritageHouse(ctx) {
  const { bucket, props, basePos, faceYaw, spanW, spanD, rnd, padY, extraColliders, serviceDropAnchors } = ctx;
  const floors = rnd() < 0.45 ? 2 : 3;
  const floorH = 2.85;
  const totalH = floors * floorH;
  const frontZ = spanD * 0.5;
  const brickHex = rnd() < 0.5 ? 0xf2ded6 : 0xffebe2;
  const woodHex = 0xffffff;

  // Flush stone plinth & 2 stone entry steps seated onto footpath (0.00 m gap!)
  pushPart(bucket.concrete, _unitBox, 0, -0.74, 0, spanW * 0.98, 1.50, spanD * 0.98, basePos, faceYaw, 0xd8d3ca);
  pushPart(bucket.concrete, _unitBox, 0, 0.11, frontZ + 0.34, spanW * 0.96, 0.22, 0.68, basePos, faceYaw, 0xe4dfd6);
  pushPart(bucket.concrete, _unitBox, 0, 0.05, frontZ + 0.72, spanW * 0.62, 0.11, 0.36, basePos, faceYaw, 0xede8df);
  extraColliders.push({ x: basePos.x, z: basePos.z, w: spanW, d: spanD + 0.6, rot: faceYaw, kind: "building" });

  // Main burnt-red brick structural core + carved Sal wood horizontal tie-beams
  pushPart(bucket.brick, _unitBox, 0, totalH * 0.5, -0.08, spanW - 0.10, totalH, spanD - 0.16, basePos, faceYaw, brickHex);
  for (let f = 1; f <= floors; f++) {
    pushPart(bucket.wood, _unitBox, 0, f * floorH, frontZ + 0.02, spanW + 0.08, 0.18, 0.16, basePos, faceYaw, 0xc9a890);
  }

  // Ground Floor: 3-bay carved dark wood paneled doorways + marigold garland + brass gagri pots
  const bayCount = Math.max(2, Math.min(3, Math.floor(spanW / 3.0)));
  const bayW = (spanW - 0.6) / bayCount;
  for (let b = 0; b < bayCount; b++) {
    const lx = -spanW * 0.5 + 0.3 + (b + 0.5) * bayW;
    const dw = Math.min(1.65, bayW * 0.78);
    pushPart(bucket.wood, _unitBox, lx, 1.32, frontZ - 0.02, dw + 0.24, 2.38, 0.20, basePos, faceYaw, 0xb89680);
    pushPart(bucket.wood, _unitPlane, lx, 1.28, frontZ + 0.10, dw, 2.15, 1, basePos, faceYaw, woodHex, { u0: 0.34, u1: 0.65, v0: 0.02, v1: 0.98 });
  }
  const garPos = toWorldPos(basePos, faceYaw, 0, 2.42, frontZ + 0.14);
  props.garlands.push(toMat(garPos.x, garPos.y, garPos.z, faceYaw, Math.min(1.2, spanW * 0.16), 1, 1));
  for (const gx of [-1.25, 1.25]) {
    const bp = toWorldPos(basePos, faceYaw, gx, 0.22, frontZ + 0.42);
    props.brassPots.push(toMat(bp.x, bp.y, bp.z, faceYaw, 1, 1, 1));
  }

  // Mid Floor: Carved Newari wood windows
  const winCount = Math.max(2, Math.min(3, Math.floor(spanW / 2.8)));
  for (let fl = 1; fl < floors - 1; fl++) {
    const fy = fl * floorH;
    for (let wi = 0; wi < winCount; wi++) {
      const wx = -spanW * 0.36 + (wi / Math.max(1, winCount - 1)) * (spanW * 0.72);
      pushPart(bucket.wood, _unitBox, wx, fy + 1.45, frontZ + 0.05, 1.52, 1.48, 0.24, basePos, faceYaw, 0xc29e86);
      pushPart(bucket.wood, _unitPlane, wx, fy + 1.45, frontZ + 0.19, 1.24, 1.18, 1, basePos, faceYaw, woodHex, { u0: 0.02, u1: 0.31, v0: 0.04, v1: 0.96 });
      pushPart(bucket.glass, _unitPlane, wx, fy + 1.45, frontZ + 0.17, 1.16, 1.10, 1, basePos, faceYaw);
    }
  }

  // Top Floor: Iconic Projecting 3-Bay Carved Sajhya Lattice Bay Window + Mini Jhingati Canopy
  const topY = (floors - 1) * floorH;
  const sajW = Math.min(spanW * 0.62, 5.4);
  pushPart(bucket.wood, _unitBox, 0, topY + 1.38, frontZ + 0.28, sajW, 1.56, 0.62, basePos, faceYaw, 0xc8a48c);
  for (let bi = -1; bi <= 1; bi++) {
    const sx = bi * (sajW * 0.30);
    pushPart(bucket.wood, _unitPlane, sx, topY + 1.40, frontZ + 0.61, sajW * 0.25, 1.12, 1, basePos, faceYaw, woodHex, { u0: 0.02, u1: 0.31, v0: 0.04, v1: 0.96 });
  }
  pushPart(bucket.tileRoof, _unitBox, 0, topY + 2.26, frontZ + 0.42, sajW + 0.48, 0.14, 0.85, basePos, faceYaw, 0xffffff, null, 0.38);

  // Prominent Pitched Gabled Terracotta Tile Roof (Jhingati) + Carved Tundal Roof Struts
  const eaveOver = 0.88;
  const ridgeH = 2.05;
  const halfSpan = spanD * 0.5 + eaveOver;
  const slopeLen = Math.hypot(halfSpan, ridgeH);
  const pitchAng = Math.atan2(ridgeH, halfSpan);
  pushPart(bucket.tileRoof, _unitBox, 0, totalH + ridgeH * 0.48, halfSpan * 0.5, spanW + 1.1, 0.18, slopeLen, basePos, faceYaw, 0xffffff, null, pitchAng);
  pushPart(bucket.tileRoof, _unitBox, 0, totalH + ridgeH * 0.48, -halfSpan * 0.5, spanW + 1.1, 0.18, slopeLen, basePos, faceYaw, 0xffffff, null, -pitchAng);
  pushPart(bucket.tileRoof, _unitBox, 0, totalH + ridgeH + 0.04, 0, spanW + 1.2, 0.24, 0.34, basePos, faceYaw, 0xe8d5cc);

  // Angled Carved Wooden Tundal Struts under Front Eave
  const nTundal = Math.max(3, Math.floor(spanW / 2.2));
  for (let ti = 0; ti < nTundal; ti++) {
    const tx = -spanW * 0.44 + (ti / Math.max(1, nTundal - 1)) * (spanW * 0.88);
    const tp = toWorldPos(basePos, faceYaw, tx, totalH - 0.55, frontZ + 0.05);
    props.tundals.push(toMat(tp.x, tp.y, tp.z, faceYaw, 1, 1, 1));
  }

  // Adjoining Low Weathered Red-Brick Boundary Wall (1.8 m) bridging narrow plot gaps
  if (rnd() < 0.65) {
    const wx = -spanW * 0.5 - 1.6;
    pushPart(bucket.brick, _unitBox, wx, 0.90, frontZ - 0.25, 3.2, 1.80, 0.34, basePos, faceYaw, brickHex);
    pushPart(bucket.concrete, _unitBox, wx, 1.84, frontZ - 0.25, 3.3, 0.10, 0.42, basePos, faceYaw, 0x918d84);
  }

  const dropPt = toWorldPos(basePos, faceYaw, spanW * 0.40, 4.9, frontZ + 0.18);
  serviceDropAnchors.push(dropPt);
}

/**
 * ARCHETYPE B — 3-to-5 Story Exposed RCC Pillar Commercial-Residential House (KTM_RCC_Commercial)
 */
export function buildRCCCommercialHouse(ctx) {
  const { bucket, props, basePos, faceYaw, spanW, spanD, h, rnd, padY, extraColliders, serviceDropAnchors, preferredSignIndices } = ctx;
  const upperFloors = Math.max(2, Math.min(4, Math.round((h - 3.4) / 2.9)));
  const floorH = 2.95;
  const totalH = 3.45 + upperFloors * floorH;
  const frontZ = spanD * 0.5;

  const rccPlasters = [0xecc3ad, 0xf2ead9, 0xead6ba, 0xf0e9da, 0xe5b29c];
  const wallHex = rccPlasters[Math.floor(rnd() * rccPlasters.length)];
  const rccGrey = 0xd8dce0;
  const brickFlankHex = 0xf4ded4;

  // Flush Concrete Step Plinth & Underground Foundation (-1.5 m)
  pushPart(bucket.concrete, _unitBox, 0, -0.74, 0, spanW * 0.98, 1.50, spanD * 0.98, basePos, faceYaw, 0xc9cdd2);
  pushPart(bucket.concrete, _unitBox, 0, 0.10, frontZ + 0.36, spanW * 0.96, 0.20, 0.72, basePos, faceYaw, 0xd8dce0);
  extraColliders.push({ x: basePos.x, z: basePos.z, w: spanW, d: spanD + 0.5, rot: faceYaw, kind: "building" });

  // Structural Core: Exposed Red-Brick Side Flanks + Weathered Plaster Front Infill
  pushPart(bucket.brick, _unitBox, 0, 3.45 + upperFloors * floorH * 0.5, -0.14, spanW - 0.18, upperFloors * floorH, spanD - 0.28, basePos, faceYaw, brickFlankHex);
  pushPart(bucket.wall, _unitBox, 0, 3.45 + upperFloors * floorH * 0.5, frontZ - 0.22, spanW - 0.24, upperFloors * floorH, 0.24, basePos, faceYaw, wallHex);
  // Ground-floor recessed rear shell
  pushPart(bucket.brick, _unitBox, 0, 1.72, -1.15, spanW - 0.18, 3.45, Math.max(1.2, spanD - 2.3), basePos, faceYaw, brickFlankHex);

  // Exposed Raw Concrete Vertical RCC Pillars (0.32 x 0.32 m) + Protruding Horizontal Floor Slabs
  const nCols = Math.max(2, Math.min(4, Math.floor(spanW / 3.4) + 1));
  for (let ci = 0; ci < nCols; ci++) {
    const px = -spanW * 0.48 + (ci / Math.max(1, nCols - 1)) * (spanW * 0.96);
    pushPart(bucket.concrete, _unitBox, px, totalH * 0.5, frontZ - 0.08, 0.34, totalH, 0.36, basePos, faceYaw, rccGrey);
  }
  for (let fl = 0; fl <= upperFloors; fl++) {
    const sy = 3.45 + fl * floorH;
    pushPart(bucket.concrete, _unitBox, 0, sy, frontZ + 0.02, spanW + 0.18, 0.20, 0.38, basePos, faceYaw, rccGrey);
  }

  // Ground Floor Alternating Open Lit Shops & Corrugated Shutters
  const bayCount = Math.max(1, Math.min(3, nCols - 1));
  const bayW = (spanW * 0.96) / bayCount;
  for (let bi = 0; bi < bayCount; bi++) {
    const lx = -spanW * 0.48 + (bi + 0.5) * bayW;
    const bwInner = Math.max(2.1, bayW - 0.38);
    const isOpen = bi === 0 ? true : rnd() < 0.42;

    if (isOpen) {
      const shopSceneIdx = bi === 0 ? 0 : Math.floor(rnd() * 4);
      const u0 = shopSceneIdx / 4, u1 = (shopSceneIdx + 1) / 4;
      pushPart(bucket.openShop, _unitPlane, lx, 1.56, frontZ - 1.92, bwInner, 2.86, 1, basePos, faceYaw, 0xffffff, { u0, u1, v0: 0, v1: 1 });
      pushPart(bucket.wall, _unitBox, lx - bwInner * 0.48, 1.56, frontZ - 1.0, 0.08, 2.86, 1.9, basePos, faceYaw, 0x45403b);
      pushPart(bucket.wall, _unitBox, lx + bwInner * 0.48, 1.56, frontZ - 1.0, 0.08, 2.86, 1.9, basePos, faceYaw, 0x45403b);
      // 3D wooden display counter inside shopfront + rolled shutter drum box
      pushPart(bucket.wood, _unitBox, lx, 0.62, frontZ - 0.72, bwInner * 0.72, 0.95, 0.55, basePos, faceYaw, 0x6b442a);
      pushPart(bucket.concrete, _unitBox, lx, 2.98, frontZ - 0.14, bwInner, 0.28, 0.32, basePos, faceYaw, 0x64748b);

      // Potted plants on shop steps + hanging awning
      const pl = toWorldPos(basePos, faceYaw, lx - bwInner * 0.38, 0.20, frontZ + 0.45);
      props.pottedPlants.push(toMat(pl.x, pl.y, pl.z, faceYaw, 1, 1, 1));
      if (props.awnings.length < 1800) {
        const aw = toWorldPos(basePos, faceYaw, lx, 2.98, frontZ + 0.54);
        props.awnings.push(toMat(aw.x, aw.y, aw.z, faceYaw, bwInner * 0.96, 0.06, 0.95, 0.28));
      }
    } else {
      const shutCol = Math.floor(rnd() * 5);
      pushPart(bucket.shutter, _unitPlane, lx, 1.56, frontZ - 0.08, bwInner, 2.86, 1, basePos, faceYaw, 0xffffff, { u0: shutCol / 5, u1: (shutCol + 1) / 5, v0: 0.02, v1: 0.98 });
    }

    // Bilingual Shop Signboard per Bay
    const sIdx = (preferredSignIndices && preferredSignIndices[bi] !== undefined)
      ? preferredSignIndices[bi]
      : (isOpen ? (bi === 0 ? 0 : Math.floor(rnd() * 32)) : (bi === 1 ? 1 : Math.floor(rnd() * 32)));
    pushPart(bucket.concrete, _unitBox, lx, 3.68, frontZ + 0.12, bwInner + 0.06, 0.92, 0.08, basePos, faceYaw, 0x262b33);
    pushPart(bucket.sign, _unitPlane, lx, 3.68, frontZ + 0.22, bwInner - 0.04, 0.84, 1, basePos, faceYaw, 0xffffff, signUvForIdx(sIdx));
  }

  // Upper Floors: Deeply Recessed 0.22 m Windows, Mini Chhajja Rain Shades, Cantilevered Balconies, Laundry & AC Units
  for (let fl = 0; fl < upperFloors; fl++) {
    const fy = 3.45 + fl * floorH;
    const isBalconyFloor = fl >= 1 && (fl === upperFloors - 1 || rnd() < 0.65);

    for (let bi = 0; bi < bayCount; bi++) {
      const wx = -spanW * 0.48 + (bi + 0.5) * bayW;
      const winW = Math.min(1.65, bayW * 0.62);
      const winH = 1.48;
      // Deeply recessed window surround + outer sill + visible interior glass (never hidden behind backing!)
      pushPart(bucket.concrete, _unitBox, wx, fy + 1.54, frontZ - 0.12, winW + 0.22, winH + 0.20, 0.12, basePos, faceYaw, 0x3b3530);
      pushPart(bucket.concrete, _unitBox, wx, fy + 0.78, frontZ - 0.01, winW + 0.28, 0.10, 0.22, basePos, faceYaw, rccGrey);
      pushPart(bucket.glass, _unitPlane, wx, fy + 1.54, frontZ - 0.04, winW, winH, 1, basePos, faceYaw);
      pushPart(bucket.wood, _unitBox, wx, fy + 1.54, frontZ - 0.025, 0.06, winH, 0.04, basePos, faceYaw, 0x5c4230);
      pushPart(bucket.rustMetal, _unitBox, wx, fy + 2.38, frontZ + 0.18, winW + 0.34, 0.06, 0.44, basePos, faceYaw, 0x7a695c, null, 0.26);

      if (fl === 0 && bi === 0 && props.acUnits.length < 1800) {
        const acp = toWorldPos(basePos, faceYaw, wx + winW * 0.65, fy + 0.85, frontZ + 0.18);
        props.acUnits.push(toMat(acp.x, acp.y, acp.z, faceYaw, 1, 1, 1));
      }
    }

    if (isBalconyFloor) {
      const balW = fl === upperFloors - 1 ? spanW * 0.92 : spanW * 0.54;
      const balX = fl === upperFloors - 1 ? 0 : -spanW * 0.20;
      const bFront = frontZ + 0.92;
      pushPart(bucket.concrete, _unitBox, balX, fy + 0.10, frontZ + 0.48, balW, 0.18, 0.94, basePos, faceYaw, rccGrey);
      // Dark brown/rust vertical iron railing bars
      pushPart(bucket.rustMetal, _unitBox, balX, fy + 1.02, bFront - 0.06, balW, 0.06, 0.06, basePos, faceYaw, 0x453128);
      pushPart(bucket.rustMetal, _unitBox, balX, fy + 0.58, bFront - 0.06, balW, 0.04, 0.04, basePos, faceYaw, 0x453128);
      const nBars = Math.max(4, Math.floor(balW / 0.36));
      for (let rbi = 0; rbi <= nBars; rbi++) {
        const rx = balX - balW * 0.48 + (rbi / nBars) * (balW * 0.96);
        pushPart(bucket.rustMetal, _unitBox, rx, fy + 0.58, bFront - 0.06, 0.04, 0.86, 0.04, basePos, faceYaw, 0x3b2a22);
      }
      // Potted marigold plants & hanging laundry on balcony
      const bp = toWorldPos(basePos, faceYaw, balX - balW * 0.28, fy + 0.20, bFront - 0.24);
      props.pottedPlants.push(toMat(bp.x, bp.y, bp.z, faceYaw, 1.1, 1.1, 1.1));
      if (props.laundries.length < 1400 && rnd() < 0.75) {
        const lp = toWorldPos(basePos, faceYaw, balX + balW * 0.12, fy + 1.38, bFront - 0.22);
        props.laundries.push(toMat(lp.x, lp.y, lp.z, faceYaw, 1, 1, 1));
      }
    }
  }

  // Rooftop Assembly: Stair Bulkhead, Brick Parapet, Exposed Concrete Column Rebar Stubs (Sariya), Twin Black Hilltake Tanks, Solar & Dish
  pushPart(bucket.brick, _unitBox, 0, totalH + 0.48, frontZ - 0.12, spanW, 0.96, 0.22, basePos, faceYaw, brickFlankHex);
  pushPart(bucket.brick, _unitBox, -spanW * 0.24, totalH + 1.25, -spanD * 0.12, Math.min(spanW * 0.38, 3.2), 2.5, Math.min(spanD * 0.40, 3.2), basePos, faceYaw, brickFlankHex);
  pushPart(bucket.concrete, _unitBox, -spanW * 0.24, totalH + 2.56, -spanD * 0.12, Math.min(spanW * 0.42, 3.5), 0.16, Math.min(spanD * 0.44, 3.5), basePos, faceYaw, rccGrey);

  // Exposed Sariya Rebar Column Stubs
  for (let ci = 0; ci < nCols; ci++) {
    const rx = -spanW * 0.48 + (ci / Math.max(1, nCols - 1)) * (spanW * 0.96);
    const rp = toWorldPos(basePos, faceYaw, rx, totalH + 0.45, frontZ - 0.10);
    props.rebars.push(toMat(rp.x, rp.y, rp.z, faceYaw, 1, 1, 1));
  }
  // Twin Black Hilltake Water Tanks + Solar Thermal Heater + Satellite Dish
  for (const tx of [-0.72, 0.72]) {
    const tp = toWorldPos(basePos, faceYaw, tx, totalH + 2.64, -spanD * 0.08);
    props.tanksBlack.push(toMat(tp.x, tp.y, tp.z, faceYaw, 1, 1, 1));
  }
  const sp = toWorldPos(basePos, faceYaw, spanW * 0.24, totalH + 0.12, 0.2);
  props.solars.push(toMat(sp.x, sp.y, sp.z, faceYaw, 1, 1, 1));
  const dp = toWorldPos(basePos, faceYaw, spanW * 0.42, totalH + 0.96, frontZ - 0.35);
  props.dishes.push(toMat(dp.x, dp.y, dp.z, faceYaw + 0.5, 1, 1, 1));

  const dropPt = toWorldPos(basePos, faceYaw, -spanW * 0.45, 4.4, frontZ + 0.18);
  serviceDropAnchors.push(dropPt);
}

/**
 * ARCHETYPE C — Weathered Two-Tone Yellow/Blue Plaster House with Exterior Staircase & Roadside Shrine (KTM_ExternalStair_Mixed)
 */
export function buildExternalStairMixedHouse(ctx) {
  const { bucket, props, basePos, faceYaw, spanW, spanD, h, rnd, padY, extraColliders, serviceDropAnchors, preferredSignIndices } = ctx;
  const upperFloors = Math.max(2, Math.min(3, Math.round((h - 3.3) / 2.9)));
  const floorH = 2.90;
  const totalH = 3.35 + upperFloors * floorH;
  const frontZ = spanD * 0.5;

  const yellowPlaster = 0xf2d394;
  const bluePlaster = 0xb8d0d9;
  const rccGrey = 0xd6dade;

  // Flush Concrete Step Plinth & -1.5 m Foundation
  pushPart(bucket.concrete, _unitBox, 0, -0.74, 0, spanW * 0.98, 1.50, spanD * 0.98, basePos, faceYaw, 0xc9cdd2);
  pushPart(bucket.concrete, _unitBox, 0, 0.10, frontZ + 0.34, spanW * 0.96, 0.20, 0.68, basePos, faceYaw, 0xdad6cd);
  extraColliders.push({ x: basePos.x, z: basePos.z, w: spanW, d: spanD + 0.5, rot: faceYaw, kind: "building" });

  // Asymmetric Two-Tone Plaster Split with Exposed Front-Left Stairwell Bay Cutout
  const stairW = Math.min(1.55, spanW * 0.22);
  const bodyShiftX = stairW * 0.46;
  const bodyW = spanW - stairW * 0.92;
  const leftW = bodyW * 0.52;
  const rightW = bodyW * 0.48;
  pushPart(bucket.wall, _unitBox, bodyShiftX - bodyW * 0.24, totalH * 0.5, -0.08, leftW, totalH, spanD - 0.18, basePos, faceYaw, yellowPlaster);
  pushPart(bucket.wall, _unitBox, bodyShiftX + bodyW * 0.26, totalH * 0.5, -0.08, rightW, totalH, spanD - 0.18, basePos, faceYaw, bluePlaster);
  for (let fl = 0; fl <= upperFloors; fl++) {
    pushPart(bucket.concrete, _unitBox, bodyShiftX, 3.35 + fl * floorH, frontZ + 0.02, bodyW + 0.16, 0.18, 0.34, basePos, faceYaw, rccGrey);
  }

  // Signature Exposed Exterior Cantilevered Concrete Staircase clearly visible in Left Open Stairwell Bay!
  const stairX = -spanW * 0.5 + stairW * 0.44;
  for (let fl = 0; fl < upperFloors; fl++) {
    const sy = 3.35 + fl * floorH - floorH;
    const isEven = fl % 2 === 0;
    const pitch = isEven ? 0.52 : -0.52;
    const flightLen = Math.hypot(floorH, spanD * 0.54);
    pushPart(bucket.concrete, _unitBox, stairX, sy + floorH * 0.5, 0.18, stairW * 0.92, 0.24, flightLen, basePos, faceYaw, 0xb8bcc2, null, pitch);
    pushPart(bucket.concrete, _unitBox, stairX - stairW * 0.42, sy + floorH * 0.5 + 0.48, 0.18, 0.14, 0.94, flightLen, basePos, faceYaw, 0xc9cdd2, null, pitch);
    pushPart(bucket.concrete, _unitBox, stairX, sy + floorH, isEven ? frontZ * 0.72 : -frontZ * 0.58, stairW + 0.08, 0.22, 1.38, basePos, faceYaw, rccGrey);
  }
  // Low Brick Wing Wall + Exposed Corner Column framing stairwell bay
  pushPart(bucket.brick, _unitBox, -spanW * 0.5 + 0.14, 1.15, frontZ - 0.15, 0.28, 2.30, spanD * 0.65, basePos, faceYaw, 0xf2ded6);

  // Upper Floors: Recessed Windows + Rusty Corrugated Window Shades + Right-Bay Decorative Baluster Balcony
  for (let fl = 0; fl < upperFloors; fl++) {
    const fy = 3.35 + fl * floorH;
    for (const wx of [bodyShiftX - bodyW * 0.16, bodyShiftX + bodyW * 0.26]) {
      pushPart(bucket.concrete, _unitBox, wx, fy + 1.48, frontZ - 0.12, 1.42, 1.36, 0.12, basePos, faceYaw, 0x453e38);
      pushPart(bucket.concrete, _unitBox, wx, fy + 0.76, frontZ - 0.01, 1.48, 0.10, 0.20, basePos, faceYaw, rccGrey);
      pushPart(bucket.glass, _unitPlane, wx, fy + 1.48, frontZ - 0.04, 1.24, 1.18, 1, basePos, faceYaw);
      pushPart(bucket.wood, _unitBox, wx, fy + 1.48, frontZ - 0.025, 0.06, 1.18, 0.04, basePos, faceYaw, 0x5c4230);
      pushPart(bucket.rustMetal, _unitBox, wx, fy + 2.24, frontZ + 0.18, 1.56, 0.06, 0.42, basePos, faceYaw, 0x7c5844, null, 0.28);
    }
    if (fl === upperFloors - 1) {
      const bw = rightW * 0.94;
      const bx = bodyShiftX + bodyW * 0.26;
      const bF = frontZ + 0.88;
      pushPart(bucket.concrete, _unitBox, bx, fy + 0.10, frontZ + 0.46, bw, 0.18, 0.90, basePos, faceYaw, rccGrey);
      pushPart(bucket.concrete, _unitBox, bx, fy + 0.92, bF - 0.08, bw, 0.12, 0.14, basePos, faceYaw, rccGrey);
      const nb = Math.max(4, Math.floor(bw / 0.42));
      for (let k = 0; k <= nb; k++) {
        pushPart(bucket.concrete, _unitBox, bx - bw * 0.46 + (k / nb) * (bw * 0.92), fy + 0.52, bF - 0.08, 0.10, 0.72, 0.10, basePos, faceYaw, 0xb8b2a8);
      }
    }
  }

  // Ground Floor: Sloped Rusty Corrugated-Iron Shop Awning (>= 2.68 m clear!) over Warm Open Tea/Grocery Shop + Blue Plastic Drum
  const shopX = bodyShiftX + bodyW * 0.08;
  const shopW = bodyW * 0.72;
  pushPart(bucket.openShop, _unitPlane, shopX, 1.52, frontZ - 1.75, shopW, 2.75, 1, basePos, faceYaw, 0xffffff, { u0: 0.50, u1: 0.75, v0: 0, v1: 1 });
  pushPart(bucket.wood, _unitBox, shopX, 0.60, frontZ - 0.65, shopW * 0.78, 0.92, 0.52, basePos, faceYaw, 0x6b442a);
  // Sloped Jasta Corrugated Awning >= 2.68 m above footpath + slim steel support brackets
  pushPart(bucket.rustMetal, _unitBox, shopX, 2.92, frontZ + 0.62, shopW + 0.6, 0.08, 1.45, basePos, faceYaw, 0x8a5d47, null, 0.30);
  const sIdx = (preferredSignIndices && preferredSignIndices[0] !== undefined) ? preferredSignIndices[0] : 2;
  pushPart(bucket.sign, _unitPlane, shopX, 3.45, frontZ + 0.20, Math.min(shopW, 4.2), 0.78, 1, basePos, faceYaw, 0xffffff, signUvForIdx(sIdx));

  const drumPt = toWorldPos(basePos, faceYaw, spanW * 0.44, 0.16, frontZ + 0.46);
  props.waterDrums.push(toMat(drumPt.x, drumPt.y, drumPt.z, faceYaw, 1, 1, 1));

  // Embedded Roadside Brick Shrine Niche (Mandir) along Left Compound Wall
  if (rnd() < 0.78) {
    const shPt = toWorldPos(basePos, faceYaw, -spanW * 0.42, 0.18, frontZ + 0.42);
    props.shrines.push(toMat(shPt.x, shPt.y, shPt.z, faceYaw, 1, 1, 1));
  }

  // Rooftop Stair Tower, Brick Parapet, Twin Black Water Tanks + Diagonal Swaying Prayer Flags (Lungta)
  pushPart(bucket.brick, _unitBox, 0, totalH + 0.45, frontZ - 0.12, spanW, 0.90, 0.22, basePos, faceYaw, 0xf2ded6);
  pushPart(bucket.wall, _unitBox, -spanW * 0.22, totalH + 1.25, -spanD * 0.1, Math.min(spanW * 0.38, 3.0), 2.5, Math.min(spanD * 0.38, 3.0), basePos, faceYaw, yellowPlaster);
  for (const tx of [-0.68, 0.68]) {
    const tp = toWorldPos(basePos, faceYaw, -spanW * 0.22 + tx, totalH + 2.55, -spanD * 0.1);
    props.tanksBlack.push(toMat(tp.x, tp.y, tp.z, faceYaw, 1, 1, 1));
  }
  const pfPt = toWorldPos(basePos, faceYaw, spanW * 0.15, totalH + 1.65, 0);
  props.prayerFlags.push(toMat(pfPt.x, pfPt.y, pfPt.z, faceYaw + 0.25, 1, 1, 1));

  const dropPt = toWorldPos(basePos, faceYaw, spanW * 0.44, 4.3, frontZ + 0.18);
  serviceDropAnchors.push(dropPt);
}
