import * as THREE from "three";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function toTex(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function normalMapFromHeight(heightCanvas, strength = 2.4, repeatX = 1, repeatY = 1) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext("2d").getImageData(0, 0, w, h).data;
  const outC = makeCanvas(w, h);
  const outCtx = outC.getContext("2d");
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => src[((y + h) % h) * w * 4 + ((x + w) % w) * 4] / 255.0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return toTex(outC, repeatX, repeatY, false);
}

export function createAsphaltTextures() {
  const w = 1024, h = 1024;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  const rgh = makeCanvas(w, h);
  const rctx = rgh.getContext("2d");
  const hgt = makeCanvas(w, h);
  const hctx = hgt.getContext("2d");

  // Sidewalk tile strips (0..96 & 928..1024)
  ctx.fillStyle = "#8a857c";
  ctx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#d8d8d8";
  rctx.fillRect(0, 0, w, h);
  hctx.fillStyle = "#c8c8c8";
  hctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(40,38,34,0.28)";
  ctx.lineWidth = 2;
  hctx.strokeStyle = "#777777";
  hctx.lineWidth = 2;
  for (let y = 0; y < h; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(92, y); ctx.moveTo(w - 92, y); ctx.lineTo(w, y); ctx.stroke();
    hctx.beginPath(); hctx.moveTo(0, y); hctx.lineTo(92, y); hctx.moveTo(w - 92, y); hctx.lineTo(w, y); hctx.stroke();
  }

  // Painted black-white Kathmandu curbstone blocks
  for (let y = 0; y < h; y += 128) {
    ctx.fillStyle = (y / 128) % 2 === 0 ? "#dde1e6" : "#22252a";
    ctx.fillRect(92, y, 22, 128);
    ctx.fillRect(w - 114, y, 22, 128);
    hctx.fillStyle = "#f0f0f0";
    hctx.fillRect(92, y, 22, 124);
    hctx.fillRect(w - 114, y, 22, 124);
  }

  // Bituminous asphalt carriageway
  ctx.fillStyle = "#2b2f36";
  ctx.fillRect(114, 0, w - 228, h);
  rctx.fillStyle = "#bebebe";
  rctx.fillRect(114, 0, w - 228, h);
  hctx.fillStyle = "#808080";
  hctx.fillRect(114, 0, w - 228, h);

  // Fine mineral aggregate + tire polish tracks + road patches
  let seed = 1337;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 24000; i++) {
    const x = 114 + rnd() * (w - 228);
    const y = rnd() * h;
    const v = 32 + Math.floor(rnd() * 38);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
    const hv = 100 + Math.floor(rnd() * 58);
    hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hctx.fillRect(x, y, 2, 2);
  }

  // Subtle smoother tire-wear wheel paths in LHT left & right lanes
  for (const laneX of [250, 380, 644, 774]) {
    const g = rctx.createLinearGradient(laneX - 36, 0, laneX + 36, 0);
    g.addColorStop(0, "rgba(180,180,180,0)");
    g.addColorStop(0.5, "rgba(115,115,115,0.65)");
    g.addColorStop(1, "rgba(180,180,180,0)");
    rctx.fillStyle = g;
    rctx.fillRect(laneX - 36, 0, 72, h);
  }

  // Patched repair slabs
  for (let i = 0; i < 8; i++) {
    const px = 150 + rnd() * 640;
    const py = rnd() * 900;
    const pw = 55 + rnd() * 90;
    const ph = 48 + rnd() * 95;
    ctx.fillStyle = "rgba(21, 24, 29, 0.55)";
    ctx.fillRect(px, py, pw, ph);
    rctx.fillStyle = "#8a8a8a";
    rctx.fillRect(px, py, pw, ph);
    hctx.fillStyle = "#8f8f8f";
    hctx.fillRect(px, py, pw, ph);
  }

  // Valley dust drift along both gutters
  const gL = ctx.createLinearGradient(114, 0, 185, 0);
  gL.addColorStop(0, "rgba(154, 138, 114, 0.58)");
  gL.addColorStop(1, "rgba(154, 138, 114, 0)");
  ctx.fillStyle = gL;
  ctx.fillRect(114, 0, 71, h);
  const gR = ctx.createLinearGradient(w - 185, 0, w - 114, 0);
  gR.addColorStop(0, "rgba(154, 138, 114, 0)");
  gR.addColorStop(1, "rgba(154, 138, 114, 0.58)");
  ctx.fillStyle = gR;
  ctx.fillRect(w - 185, 0, 71, h);

  // Yellow shoulder lines & dashed white centerline
  ctx.fillStyle = "#eab308";
  ctx.fillRect(132, 0, 10, h);
  ctx.fillRect(w - 142, 0, 10, h);
  ctx.fillStyle = "#e5e7eb";
  for (let y = 24; y < h; y += 170) {
    ctx.fillRect(w / 2 - 7, y, 14, 96);
  }

  return {
    map: toTex(col, 1, 1, true),
    roughnessMap: toTex(rgh, 1, 1, false),
    normalMap: normalMapFromHeight(hgt, 2.2, 1, 1),
  };
}

export function createKathmanduFacadeTextures() {
  const w = 1024, h = 1024;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  const em = makeCanvas(w, h);
  const ectx = em.getContext("2d");
  const rgh = makeCanvas(w, h);
  const rctx = rgh.getContext("2d");
  const hgt = makeCanvas(w, h);
  const hctx = hgt.getContext("2d");

  ctx.fillStyle = "#d5c2a4";
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#d2d2d2";
  rctx.fillRect(0, 0, w, h);
  hctx.fillStyle = "#989898";
  hctx.fillRect(0, 0, w, h);

  // Subtle brick/plaster micro-grain
  let s = 42;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 16000; i++) {
    const gx = rnd() * w, gy = rnd() * h;
    const v = 138 + Math.floor(rnd() * 34);
    hctx.fillStyle = `rgb(${v},${v},${v})`;
    hctx.fillRect(gx, gy, 3, 2);
  }

  const floorH = h / 5;
  // Ground floor shutters + shop signs
  for (let bx = 0; bx < 4; bx++) {
    const x0 = bx * 256 + 18;
    const y0 = h - floorH + 24;
    ctx.fillStyle = bx % 2 === 0 ? "#4a5568" : "#2f5d80";
    ctx.fillRect(x0, y0, 220, floorH - 24);
    hctx.fillStyle = "#5a5a5a";
    hctx.fillRect(x0, y0, 220, floorH - 24);
    for (let sy = y0 + 10; sy < h; sy += 12) {
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.fillRect(x0, sy, 220, 4);
      hctx.fillStyle = "#7a7a7a";
      hctx.fillRect(x0, sy, 220, 4);
    }
    rctx.fillStyle = "#6e6e6e";
    rctx.fillRect(x0, y0, 220, floorH - 24);

    const signCols = ["#b91c1c", "#1d4ed8", "#15803d", "#b45309"];
    ctx.fillStyle = signCols[bx];
    ctx.fillRect(x0 - 4, y0 - 34, 228, 30);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0 + 14, y0 - 24, 130, 10);
    ectx.fillStyle = bx % 2 === 0 ? "#ffd89b" : "#bce3ff";
    ectx.fillRect(x0 - 4, y0 - 34, 228, 30);
  }

  const warmLights = ["#ffd480", "#ffbe55", "#d8ecff", "#000000", "#000000"];
  for (let fl = 0; fl < 4; fl++) {
    const fy = fl * floorH;
    ctx.fillStyle = "rgba(65, 58, 50, 0.28)";
    ctx.fillRect(0, fy + floorH - 14, w, 14);
    hctx.fillStyle = "#d0d0d0";
    hctx.fillRect(0, fy + floorH - 14, w, 14);

    for (let bx = 0; bx < 4; bx++) {
      const wx = bx * 256 + 38;
      const wy = fy + 30;
      const ww = 180;
      const wh = floorH - 66;

      hctx.fillStyle = "#e6e6e6"; // Projecting chajja sunshade
      hctx.fillRect(wx - 10, wy - 12, ww + 20, 12);
      ctx.fillStyle = "rgba(35, 30, 26, 0.45)";
      ctx.fillRect(wx - 10, wy - 12, ww + 20, 12);

      hctx.fillStyle = "#353535"; // Recessed window depth
      hctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = "#223447";
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = "#f1ece1";
      ctx.lineWidth = 7;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.fillStyle = "#e6dfd3";
      ctx.fillRect(wx + ww / 2 - 4, wy, 8, wh);

      rctx.fillStyle = "#222222";
      rctx.fillRect(wx, wy, ww, wh);

      const emCol = warmLights[Math.floor(rnd() * warmLights.length)];
      if (emCol !== "#000000") {
        ectx.fillStyle = emCol;
        ectx.fillRect(wx + 6, wy + 6, ww - 12, wh - 12);
      }
    }
  }

  return {
    map: toTex(col, 1, 1, true),
    roughnessMap: toTex(rgh, 1, 1, false),
    emissiveMap: toTex(em, 1, 1, true),
    normalMap: normalMapFromHeight(hgt, 2.0, 1, 1),
  };
}

export function createTerrainDetailTexture() {
  const w = 512, h = 512;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  const hgt = makeCanvas(w, h);
  const hctx = hgt.getContext("2d");
  ctx.fillStyle = "#a9a699";
  ctx.fillRect(0, 0, w, h);
  hctx.fillStyle = "#808080";
  hctx.fillRect(0, 0, w, h);

  let s = 9001;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 24000; i++) {
    const x = rnd() * w, y = rnd() * h;
    const v = 138 + Math.floor(rnd() * 76);
    ctx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
    ctx.fillRect(x, y, 3, 3);
    const hv = 95 + Math.floor(rnd() * 75);
    hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hctx.fillRect(x, y, 3, 3);
  }
  return {
    map: toTex(col, 140, 140, true),
    normalMap: normalMapFromHeight(hgt, 1.8, 140, 140),
  };
}

export function createRiverNormalTexture() {
  const w = 256, h = 256;
  const hgt = makeCanvas(w, h);
  const hctx = hgt.getContext("2d");
  const img = hctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const wave =
        Math.sin((x / w) * Math.PI * 8 + (y / h) * Math.PI * 4) * 0.4 +
        Math.cos((y / h) * Math.PI * 12 - (x / w) * Math.PI * 6) * 0.35 +
        Math.sin((x / w + y / h) * Math.PI * 16) * 0.25;
      const v = Math.round((wave * 0.5 + 0.5) * 255);
      const idx = (y * w + x) * 4;
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v;
      img.data[idx + 3] = 255;
    }
  }
  hctx.putImageData(img, 0, 0);
  return normalMapFromHeight(hgt, 1.6, 18, 18);
}

export function createSignboardTexture(textNe, textEn, bgHex, fgHex = "#ffffff") {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext("2d");
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = fgHex;
  ctx.textAlign = "center";
  ctx.font = "bold 32px 'Noto Sans Devanagari', sans-serif";
  ctx.fillText(textNe, 256, 56);
  ctx.font = "bold 20px sans-serif";
  ctx.fillText(textEn, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
