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

export function createAsphaltTextures() {
  // 512x512 Kathmandu LHT 2-lane road texture (shoulders/curbs + yellow edge + dashed white centerline + patched asphalt)
  const w = 512, h = 512;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  const rgh = makeCanvas(w, h);
  const rctx = rgh.getContext("2d");

  // Sidewalk outer strips (0..48 & 464..512)
  ctx.fillStyle = "#7a7770";
  ctx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#dcdcdc";
  rctx.fillRect(0, 0, w, h);

  // Painted black-white Kathmandu curbstone strips
  for (let y = 0; y < h; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? "#d9dde2" : "#22262b";
    ctx.fillRect(46, y, 12, 64);
    ctx.fillRect(w - 58, y, 12, 64);
  }

  // Asphalt carriageway
  ctx.fillStyle = "#2b2f36";
  ctx.fillRect(58, 0, w - 116, h);
  rctx.fillStyle = "#b8b8b8";
  rctx.fillRect(58, 0, w - 116, h);

  // Fine aggregate grain + patched bituminous repairs + curb dust
  let seed = 1337;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 6500; i++) {
    const x = 58 + rnd() * (w - 116);
    const y = rnd() * h;
    const v = 34 + Math.floor(rnd() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
    const rv = 155 + Math.floor(rnd() * 75);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Darker fresh asphalt repair patches
  for (let i = 0; i < 7; i++) {
    const px = 80 + rnd() * 300;
    const py = rnd() * 440;
    const pw = 35 + rnd() * 65;
    const ph = 28 + rnd() * 55;
    ctx.fillStyle = "rgba(22, 25, 30, 0.55)";
    ctx.fillRect(px, py, pw, ph);
    rctx.fillStyle = "#888888";
    rctx.fillRect(px, py, pw, ph);
  }

  // Valley dust along curbs
  const gL = ctx.createLinearGradient(58, 0, 96, 0);
  gL.addColorStop(0, "rgba(148, 134, 112, 0.52)");
  gL.addColorStop(1, "rgba(148, 134, 112, 0.0)");
  ctx.fillStyle = gL;
  ctx.fillRect(58, 0, 38, h);
  const gR = ctx.createLinearGradient(w - 96, 0, w - 58, 0);
  gR.addColorStop(0, "rgba(148, 134, 112, 0.0)");
  gR.addColorStop(1, "rgba(148, 134, 112, 0.52)");
  ctx.fillStyle = gR;
  ctx.fillRect(w - 96, 0, 38, h);

  // Yellow shoulder lines + dashed white centerline
  ctx.fillStyle = "#eab308";
  ctx.fillRect(68, 0, 6, h);
  ctx.fillRect(w - 74, 0, 6, h);
  ctx.fillStyle = "#e5e7eb";
  for (let y = 16; y < h; y += 96) {
    ctx.fillRect(w / 2 - 4, y, 8, 52);
  }

  return {
    map: toTex(col, 1, 1, true),
    roughnessMap: toTex(rgh, 1, 1, false),
  };
}

export function createKathmanduFacadeTextures() {
  // 512x512 Nepali commercial & residential facade atlas (2x2 districts: RCC cream/terracotta, pastel blue, Newari brick, Rana plaster)
  // Plus matching emissive nighttime window atlas
  const w = 512, h = 512;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  const em = makeCanvas(w, h);
  const ectx = em.getContext("2d");
  const rgh = makeCanvas(w, h);
  const rctx = rgh.getContext("2d");

  ctx.fillStyle = "#d2be9e";
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#cfcfcf";
  rctx.fillRect(0, 0, w, h);

  // Draw 4 floors + ground-floor corrugated rolling shutters
  const floorH = h / 5;
  // Ground floor shutters (bottom strip)
  for (let bx = 0; bx < 4; bx++) {
    const x0 = bx * 128 + 10;
    const y0 = h - floorH + 12;
    ctx.fillStyle = bx % 2 === 0 ? "#4a5568" : "#2f5d80";
    ctx.fillRect(x0, y0, 108, floorH - 12);
    // Horizontal rolling shutter slats
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    for (let sy = y0 + 6; sy < h; sy += 7) {
      ctx.fillRect(x0, sy, 108, 2);
    }
    rctx.fillStyle = "#7a7a7a";
    rctx.fillRect(x0, y0, 108, floorH - 12);

    // Colorful Nepali bilingual shop flex signboard above shutter
    const signCols = ["#b91c1c", "#1d4ed8", "#15803d", "#b45309"];
    ctx.fillStyle = signCols[bx];
    ctx.fillRect(x0 - 2, y0 - 18, 112, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0 + 8, y0 - 13, 66, 6);
    ectx.fillStyle = bx % 2 === 0 ? "#ffd89b" : "#bce3ff";
    ectx.fillRect(x0 - 2, y0 - 18, 112, 16);
  }

  // Upper 4 stories: recessed windows, mullions, concrete chajja sunshades & balconies
  const warmLights = ["#ffd480", "#ffbe55", "#d8ecff", "#000000", "#000000"];
  let s = 42;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  for (let fl = 0; fl < 4; fl++) {
    const fy = fl * floorH;
    // Floor slab / concrete band
    ctx.fillStyle = "rgba(70, 62, 54, 0.25)";
    ctx.fillRect(0, fy + floorH - 8, w, 8);

    for (let bx = 0; bx < 4; bx++) {
      const wx = bx * 128 + 20;
      const wy = fy + 16;
      const ww = 88;
      const wh = floorH - 34;

      // Chajja ledge shadow
      ctx.fillStyle = "rgba(35, 30, 26, 0.45)";
      ctx.fillRect(wx - 6, wy - 6, ww + 12, 6);

      // Glass + frame
      ctx.fillStyle = "#223447";
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = "#f1ece1";
      ctx.lineWidth = 4;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.fillStyle = "#e6dfd3";
      ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh);

      // Specular glass roughness
      rctx.fillStyle = "#242424";
      rctx.fillRect(wx, wy, ww, wh);

      // Varied nighttime window illumination
      const emCol = warmLights[Math.floor(rnd() * warmLights.length)];
      if (emCol !== "#000000") {
        ectx.fillStyle = emCol;
        ectx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
      }
    }
  }

  return {
    map: toTex(col, 1, 1, true),
    roughnessMap: toTex(rgh, 1, 1, false),
    emissiveMap: toTex(em, 1, 1, true),
  };
}

export function createTerrainDetailTexture() {
  const w = 256, h = 256;
  const col = makeCanvas(w, h);
  const ctx = col.getContext("2d");
  ctx.fillStyle = "#b5b2a8";
  ctx.fillRect(0, 0, w, h);

  let s = 9001;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 9000; i++) {
    const v = 148 + Math.floor(rnd() * 68);
    ctx.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
    ctx.fillRect(rnd() * w, rnd() * h, 2, 2);
  }
  return toTex(col, 120, 120, true);
}
