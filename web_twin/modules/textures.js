import * as THREE from "three";

let _maxAnisotropy = 16;

export function setTextureMaxAnisotropy(val) {
  _maxAnisotropy = Math.max(1, Math.min(16, val || 8));
}

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function toTex(canvas, repeatX = 1, repeatY = 1, srgb = true, aniso = _maxAnisotropy) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(_maxAnisotropy, aniso);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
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

/**
 * 2048x2048 Tileable Kathmandu Bituminous Asphalt PBR Set (Albedo, Normal, Roughness, AO).
 * Stripes/crosswalks are decoupled into separate non-Z-fighting decal meshes.
 */
export function createAsphaltTextures() {
  const w = 2048, h = 2048;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  const rgh = makeCanvas(w, h);
  const rctx = rgh.getContext("2d");
  const aoC = makeCanvas(w, h);
  const actx = aoC.getContext("2d");
  const hgt = makeCanvas(w, h);
  const hctx = hgt.getContext("2d");

  ctx.fillStyle = "#2b2f35";
  ctx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#d2d2d2"; // ~0.82 base roughness
  rctx.fillRect(0, 0, w, h);
  actx.fillStyle = "#f2f2f2";
  actx.fillRect(0, 0, w, h);
  hctx.fillStyle = "#808080";
  hctx.fillRect(0, 0, w, h);

  // Fine mineral aggregate micro-grain (rendered into pixels directly for crisp 2K detail)
  const cImg = ctx.getImageData(0, 0, w, h);
  const hImg = hctx.getImageData(0, 0, w, h);
  const rImg = rctx.getImageData(0, 0, w, h);
  const cd = cImg.data;
  const hd = hImg.data;
  const rd = rImg.data;
  let s = 4242;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const n1 = rnd();
    const n2 = rnd();
    const stone = n1 > 0.87 ? 24 : n1 < 0.14 ? -12 : Math.round((n2 - 0.5) * 14);
    cd[p] = Math.min(255, Math.max(0, 44 + stone));
    cd[p + 1] = Math.min(255, Math.max(0, 47 + stone));
    cd[p + 2] = Math.min(255, Math.max(0, 52 + stone));
    cd[p + 3] = 255;

    const hv = Math.min(255, Math.max(0, 128 + Math.round((n1 - 0.5) * 84)));
    hd[p] = hd[p + 1] = hd[p + 2] = hv;
    hd[p + 3] = 255;

    const rv = Math.min(255, Math.max(0, 212 + Math.round((n2 - 0.5) * 28)));
    rd[p] = rd[p + 1] = rd[p + 2] = rv;
    rd[p + 3] = 255;
  }
  ctx.putImageData(cImg, 0, 0);
  hctx.putImageData(hImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  // Dual wheel-path polish & compaction across LHT lanes
  for (const laneX of [310, 620, 1428, 1738]) {
    const gCol = ctx.createLinearGradient(laneX - 95, 0, laneX + 95, 0);
    gCol.addColorStop(0, "rgba(18,20,24,0)");
    gCol.addColorStop(0.5, "rgba(16,18,22,0.34)");
    gCol.addColorStop(1, "rgba(18,20,24,0)");
    ctx.fillStyle = gCol;
    ctx.fillRect(laneX - 95, 0, 190, h);

    const gRgh = rctx.createLinearGradient(laneX - 95, 0, laneX + 95, 0);
    gRgh.addColorStop(0, "rgba(120,120,120,0)");
    gRgh.addColorStop(0.5, "rgba(105,105,105,0.75)"); // Polished ~0.42 roughness
    gRgh.addColorStop(1, "rgba(120,120,120,0)");
    rctx.fillStyle = gRgh;
    rctx.fillRect(laneX - 95, 0, 190, h);
  }

  // Patched repair asphalt slabs + glossy bitumen tar sealant cracks
  for (let i = 0; i < 14; i++) {
    const px = 120 + rnd() * (w - 420);
    const py = rnd() * (h - 240);
    const pw = 110 + rnd() * 210;
    const ph = 90 + rnd() * 220;
    ctx.fillStyle = "rgba(22, 25, 30, 0.56)";
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = "#111316";
    ctx.lineWidth = 5;
    ctx.strokeRect(px, py, pw, ph);
    rctx.fillStyle = "rgba(95, 95, 95, 0.55)";
    rctx.fillRect(px, py, pw, ph);
    hctx.fillStyle = "rgba(148, 148, 148, 0.6)";
    hctx.fillRect(px, py, pw, ph);
  }

  // Hairline tar cracks
  ctx.strokeStyle = "#131518";
  rctx.strokeStyle = "#3c3c3c";
  hctx.strokeStyle = "#565656";
  for (let c = 0; c < 18; c++) {
    let cx = rnd() * w;
    let cy = rnd() * h;
    ctx.lineWidth = 2.5;
    rctx.lineWidth = 4;
    hctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    rctx.beginPath(); rctx.moveTo(cx, cy);
    hctx.beginPath(); hctx.moveTo(cx, cy);
    for (let st = 0; st < 8; st++) {
      cx += (rnd() - 0.5) * 90;
      cy += 30 + rnd() * 75;
      ctx.lineTo(cx, cy);
      rctx.lineTo(cx, cy);
      hctx.lineTo(cx, cy);
    }
    ctx.stroke(); rctx.stroke(); hctx.stroke();
  }

  // Road gutter AO darkening at left/right edge
  const aoL = actx.createLinearGradient(0, 0, 120, 0);
  aoL.addColorStop(0, "rgba(75, 75, 75, 0.85)");
  aoL.addColorStop(1, "rgba(255, 255, 255, 0)");
  actx.fillStyle = aoL;
  actx.fillRect(0, 0, 120, h);
  const aoR = actx.createLinearGradient(w - 120, 0, w, 0);
  aoR.addColorStop(0, "rgba(255, 255, 255, 0)");
  aoR.addColorStop(1, "rgba(75, 75, 75, 0.85)");
  actx.fillStyle = aoR;
  actx.fillRect(w - 120, 0, 120, h);

  return {
    map: toTex(col, 1, 1, true),
    roughnessMap: toTex(rgh, 1, 1, false),
    aoMap: toTex(aoC, 1, 1, false),
    normalMap: normalMapFromHeight(hgt, 2.8, 1, 1),
  };
}

/**
 * Weathered Thermoplastic Markings Atlas (Desaturated White #d8d5cc, Yellow #d9a938, Tire Scuffs).
 */
export function createThermoplasticMarkingsTexture() {
  const w = 1024, h = 1024;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  let s = 7711;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Weathered Kathmandu traffic-yellow shoulder lines
  ctx.fillStyle = "#d9a938";
  ctx.fillRect(36, 0, 22, h);
  ctx.fillRect(w - 58, 0, 22, h);

  // Desaturated dashed centerlines
  ctx.fillStyle = "#d8d5cc";
  for (let y = 30; y < h; y += 256) {
    ctx.fillRect(w / 2 - 11, y, 22, 136);
  }

  // Asphalt grit erosion & tire scuff cutouts
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.18 + rnd() * 0.55})`;
    ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 6);
  }
  ctx.globalCompositeOperation = "source-over";

  const tex = toTex(col, 1, 1, true);
  tex.premultiplyAlpha = false;
  return tex;
}

/**
 * Weathered Crosswalk Zebra Bars Texture.
 */
export function createZebraMarkingTexture() {
  const w = 512, h = 256;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  let s = 8822;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Stop bar + eroded zebra bars
  ctx.fillStyle = "#d8d5cc";
  ctx.fillRect(8, 222, w - 16, 18);
  for (let bx = 24; bx < w - 36; bx += 58) {
    ctx.fillRect(bx, 18, 30, 178);
  }

  // Tire-scuff wear & asphalt grit erosion
  ctx.globalCompositeOperation = "destination-out";
  for (const laneX of [130, 210, 315, 395]) {
    const g = ctx.createLinearGradient(laneX - 24, 0, laneX + 24, 0);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.5, "rgba(0,0,0,0.42)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(laneX - 24, 0, 48, h);
  }
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.25 + rnd() * 0.5})`;
    ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 2 + rnd() * 5);
  }
  ctx.globalCompositeOperation = "source-over";
  return toTex(col, 1, 1, true);
}

/**
 * Interlocking Concrete Sidewalk Pavers & Weathered Curb Texture.
 */
export function createSidewalkCurbTexture() {
  const w = 512, h = 512;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  const hgt = makeCanvas(w, h);
  const hctx = hgt.getContext("2d");

  ctx.fillStyle = "#918c83";
  ctx.fillRect(0, 0, w, h);
  hctx.fillStyle = "#c0c0c0";
  hctx.fillRect(0, 0, w, h);

  let s = 3399;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Interlocking paver bricks
  const pw = 64, ph = 32;
  for (let y = 0; y < h; y += ph) {
    const off = ((y / ph) % 2) * (pw / 2);
    for (let x = -pw; x < w + pw; x += pw) {
      const shade = 132 + Math.floor(rnd() * 34);
      ctx.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
      ctx.fillRect(x + off + 2, y + 2, pw - 4, ph - 4);
      const hv = 175 + Math.floor(rnd() * 45);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x + off + 2, y + 2, pw - 4, ph - 4);
    }
  }
  // Dust patina & fine grain
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = "rgba(120,108,92,0.18)";
    ctx.fillRect(rnd() * w, rnd() * h, 2, 2);
  }
  return {
    map: toTex(col, 1, 1, true),
    normalMap: normalMapFromHeight(hgt, 2.0, 1, 1),
  };
}

export function createKathmanduFacadeTextures() {
  const w = 2048, h = 2048;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  const em = makeCanvas(w, h);
  const ectx = em.getContext("2d");
  const rgh = makeCanvas(w, h);
  const rctx = rgh.getContext("2d");
  const hgt = makeCanvas(w, h);
  const hctx = hgt.getContext("2d");

  ctx.fillStyle = "#e3ddd3";
  ctx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#dadada";
  rctx.fillRect(0, 0, w, h);
  hctx.fillStyle = "#888888";
  hctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);

  let s = 9911;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Subtle plaster & rainwater weathering streaks
  for (let i = 0; i < 7000; i++) {
    const shade = 205 + Math.floor(rnd() * 34);
    ctx.fillStyle = `rgb(${shade},${shade - 3},${shade - 8})`;
    ctx.fillRect(rnd() * w, rnd() * h, 4, 4);
  }
  for (let st = 0; st < 36; st++) {
    const sx = rnd() * w;
    const g = ctx.createLinearGradient(sx, 0, sx, 460);
    g.addColorStop(0, "rgba(65,58,48,0.28)");
    g.addColorStop(1, "rgba(65,58,48,0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx, 0, 12 + rnd() * 26, 460);
  }

  // Ground-floor rolling shutter bays & plinth grime
  const groundY = h - 380;
  ctx.fillStyle = "rgba(55,50,44,0.32)";
  ctx.fillRect(0, h - 60, w, 60);
  for (let bx = 0; bx < 4; bx++) {
    const x = bx * 512 + 32;
    const bw = 448;
    const bh = 310;
    ctx.fillStyle = "#3a414a";
    ctx.fillRect(x, groundY + 36, bw, bh);
    hctx.fillStyle = "#484848";
    hctx.fillRect(x, groundY + 36, bw, bh);

    if (bx % 3 !== 1) {
      ctx.fillStyle = "#626d7a";
      ctx.fillRect(x + 12, groundY + 86, bw - 24, bh - 54);
      for (let ry = groundY + 96; ry < groundY + bh + 20; ry += 16) {
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        ctx.fillRect(x + 12, ry, bw - 24, 5);
        ctx.fillStyle = "rgba(0,0,0,0.26)";
        ctx.fillRect(x + 12, ry + 8, bw - 24, 6);
        hctx.fillStyle = "#9c9c9c";
        hctx.fillRect(x + 12, ry, bw - 24, 6);
      }
      rctx.fillStyle = "#7a7a7a";
      rctx.fillRect(x + 12, groundY + 86, bw - 24, bh - 54);
    } else {
      ctx.fillStyle = "#3b2c1d";
      ctx.fillRect(x + 14, groundY + 86, bw - 28, bh - 54);
      ectx.fillStyle = "#ffd99a";
      ectx.fillRect(x + 28, groundY + 100, bw - 56, bh - 82);
    }

    const signPalette = ["#7c4a3a", "#5b5146", "#7a6142", "#48535c"];
    ctx.fillStyle = signPalette[bx % signPalette.length];
    ctx.fillRect(x + 8, groundY + 12, bw - 16, 62);
    ectx.fillStyle = signPalette[bx % signPalette.length];
    ectx.fillRect(x + 14, groundY + 18, bw - 28, 50);
    rctx.fillStyle = "#4c4c4c";
    rctx.fillRect(x + 8, groundY + 12, bw - 16, 62);
  }

  // 4 upper floors: chajjas, window frames, reflective glass & warm evening interiors
  const floorH = groundY / 4;
  const warmLights = ["#000000", "#000000", "#ffd58a", "#ffe6b3", "#a8d5ff"];
  for (let fl = 0; fl < 4; fl++) {
    const fy = fl * floorH;
    ctx.fillStyle = "rgba(58,52,44,0.3)";
    ctx.fillRect(0, fy + floorH - 28, w, 28);
    hctx.fillStyle = "#d8d8d8";
    hctx.fillRect(0, fy + floorH - 28, w, 28);

    for (let bx = 0; bx < 4; bx++) {
      const wx = bx * 512 + 76;
      const wy = fy + 60;
      const ww = 360;
      const wh = floorH - 130;

      hctx.fillStyle = "#ececec";
      hctx.fillRect(wx - 20, wy - 24, ww + 40, 24);
      ctx.fillStyle = "rgba(42,38,32,0.36)";
      ctx.fillRect(wx - 20, wy - 24, ww + 40, 24);

      // Soft sky-tinted architectural glass gradient (reduces harsh distant moire flicker)
      const gWin = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      gWin.addColorStop(0, "#3d556e");
      gWin.addColorStop(0.5, "#28394a");
      gWin.addColorStop(1, "#1c2836");
      hctx.fillStyle = "#383838";
      hctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = gWin;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = "#ded8cc";
      ctx.lineWidth = 22;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.fillStyle = "#d6cfc2";
      ctx.fillRect(wx + ww / 2 - 11, wy, 22, wh);

      rctx.fillStyle = "#383838";
      rctx.fillRect(wx, wy, ww, wh);

      const emCol = warmLights[Math.floor(rnd() * warmLights.length)];
      if (emCol !== "#000000") {
        ectx.fillStyle = emCol;
        ectx.fillRect(wx + 18, wy + 18, ww - 36, wh - 36);
      }
    }
  }

  return {
    map: toTex(col, 1, 1, true),
    roughnessMap: toTex(rgh, 1, 1, false),
    emissiveMap: toTex(em, 1, 1, true),
    normalMap: normalMapFromHeight(hgt, 2.2, 1, 1),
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

/**
 * Botanical alpha-tested tree foliage cluster texture for lush urban Kathmandu trees.
 */
export function createLeafClusterTexture() {
  const w = 256, h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  let s = 5151;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  for (let i = 0; i < 160; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = Math.pow(rnd(), 0.6) * 96;
    const lx = w * 0.5 + Math.cos(a) * rad;
    const ly = h * 0.5 + Math.sin(a) * rad;
    const rx = 10 + rnd() * 14;
    const ry = 6 + rnd() * 9;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rnd() * Math.PI);
    const g = 148 + Math.floor(rnd() * 68);
    ctx.fillStyle = `rgb(${Math.round(g * 0.65)}, ${g}, ${Math.round(g * 0.58)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return toTex(c, 1, 1, true, 4);
}

/**
 * Soft radial under-chassis vehicle contact shadow texture.
 */
export function createCarContactShadowTexture() {
  const w = 256, h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 22, w * 0.5, h * 0.5, 118);
  g.addColorStop(0, "rgba(0,0,0,0.92)");
  g.addColorStop(0.55, "rgba(0,0,0,0.72)");
  g.addColorStop(0.84, "rgba(0,0,0,0.28)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return toTex(c, 1, 1, true, 2);
}

export function createSignboardTexture(textNe, textEn, bgHex, fgHex = "#ffffff") {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext("2d");
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = fgHex;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 36px sans-serif";
  ctx.fillText(textNe, 256, 46);
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(textEn, 256, 94);
  return toTex(c, 1, 1, true);
}
