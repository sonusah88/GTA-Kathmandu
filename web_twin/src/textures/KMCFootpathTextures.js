import * as THREE from "three";

/**
 * Procedural 2048x2048 PBR Texture Generator matching the authentic
 * Kathmandu Metropolitan City (KMC) Lainchaur–Sorahkhutte Footpath Standard:
 *  1. Alternating vertical bands of warm Terracotta-Brown & Dark Charcoal-Slate
 *     20x10 cm running-bond concrete interlocking pavers + sandy grout + bevel normals.
 *  2. Continuous centered 0.38 m ochre-yellow 5-rib directional tactile guidance strip
 *     (plus circular warning blister dot variant near zebra crossings / curb ramps).
 *  3. Alternating 45 cm Royal-Blue (#174a8c) & Traffic-Yellow (#e0b81c) beveled curbstones
 *     with mortar joints, dark rubber scuffs & asphalt gutter dust.
 */

function toTex(canvas, rx = 1, ry = 1, srgb = true, maxAniso = 16) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(16, maxAniso || 16);
  tex.needsUpdate = true;
  return tex;
}

function normalMapFromHeight(heightCanvas, strength = 2.8, maxAniso = 16) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext("2d").getImageData(0, 0, w, h).data;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const octx = out.getContext("2d");
  const dst = octx.createImageData(w, h);
  const dd = dst.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const len = Math.hypot(-dx, -dy, 1.0) || 1.0;
      const idx = (y * w + x) * 4;
      dd[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      dd[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      dd[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
      dd[idx + 3] = 255;
    }
  }
  octx.putImageData(dst, 0, 0);
  return toTex(out, 1, 1, false, maxAniso);
}

function mixHex(hex, factor) {
  const r = Math.max(0, Math.min(255, Math.round(((hex >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((hex >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((hex & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Generates pure seamless 2048x2048 Kathmandu Terracotta-Rose & Warm-Taupe Zigzag/Wave
 * Interlocking Unipaver Brick PBR Maps with recessed sandy grout & beveled normal relief.
 * Real-world patch size: 2.00 m width (U: 0..1) x 2.60 m length (V: 0..1).
 */
export function createKMCFootpathPBR(maxAniso = 16, blisterMode = false) {
  const W = 2048;
  const H = 2048;

  const col = document.createElement("canvas");
  const rgh = document.createElement("canvas");
  const ao = document.createElement("canvas");
  const hgt = document.createElement("canvas");
  col.width = rgh.width = ao.width = hgt.width = W;
  col.height = rgh.height = ao.height = hgt.height = H;

  const cCtx = col.getContext("2d");
  const rCtx = rgh.getContext("2d");
  const aCtx = ao.getContext("2d");
  const hCtx = hgt.getContext("2d");

  // Sandy-grey weathered mortar grout background
  cCtx.fillStyle = "#5c534c";
  cCtx.fillRect(0, 0, W, H);
  rCtx.fillStyle = "rgb(236,236,236)";
  rCtx.fillRect(0, 0, W, H);
  aCtx.fillStyle = "rgb(108,108,108)";
  aCtx.fillRect(0, 0, W, H);
  hCtx.fillStyle = "rgb(72,72,72)";
  hCtx.fillRect(0, 0, W, H);

  let seed = 42019;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Interlocking Zigzag / Uni-Paver bricks across 10 columns x 20 courses
  const cols = 10;
  const brickW = W / cols;
  const courses = 20;
  const brickH = H / courses;
  const zigAmp = brickW * 0.21;
  const joint = 5.5;

  const terracotta = [0xb87362, 0xa66353, 0xc48270, 0xb06b59];
  const taupe = [0x827871, 0x766e68, 0x8d837b];

  const traceZigBrick = (ctx, x, y, w, h, amp, pad) => {
    const xL = x + pad, xR = x + w - pad;
    const yT = y + pad, yB = y + h - pad;
    const yM = y + h * 0.5;
    ctx.beginPath();
    ctx.moveTo(xL, yT);
    ctx.lineTo(xR, yT);
    ctx.lineTo(xR + amp, yM);
    ctx.lineTo(xR, yB);
    ctx.lineTo(xL, yB);
    ctx.lineTo(xL + amp, yM);
    ctx.closePath();
  };

  const drawZigBrick = (x, y, w, h, dirSign, colIdx, row) => {
    const amp = zigAmp * dirSign;
    const isTaupe = (colIdx + row * 3) % 6 === 0 || rnd() < 0.16;
    const palette = isTaupe ? taupe : terracotta;
    const baseHex = palette[Math.floor(rnd() * palette.length)];
    const jitter = 0.93 + rnd() * 0.14;

    hCtx.fillStyle = "rgb(186,186,186)";
    traceZigBrick(hCtx, x, y, w, h, amp, joint * 0.45);
    hCtx.fill();
    hCtx.fillStyle = "rgb(224,224,224)";
    traceZigBrick(hCtx, x, y, w, h, amp, joint * 0.95);
    hCtx.fill();

    aCtx.fillStyle = "rgb(212,212,212)";
    traceZigBrick(aCtx, x, y, w, h, amp, joint * 0.45);
    aCtx.fill();
    aCtx.fillStyle = "rgb(246,246,246)";
    traceZigBrick(aCtx, x, y, w, h, amp, joint * 0.85);
    aCtx.fill();

    cCtx.fillStyle = mixHex(baseHex, jitter);
    traceZigBrick(cCtx, x, y, w, h, amp, joint * 0.5);
    cCtx.fill();

    const rv = Math.round(202 + rnd() * 32);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    traceZigBrick(rCtx, x, y, w, h, amp, joint * 0.5);
    rCtx.fill();

    // Fine paver stone speckle & sandy wear
    for (let s = 0; s < 5; s++) {
      const sx = x + 16 + rnd() * Math.max(8, w - 32);
      const sy = y + 10 + rnd() * Math.max(6, h - 20);
      cCtx.fillStyle = rnd() < 0.5 ? "rgba(38,28,24,0.10)" : "rgba(218,200,182,0.12)";
      cCtx.fillRect(sx, sy, 3 + rnd() * 5, 2 + rnd() * 4);
    }
  };

  for (let row = 0; row < courses; row++) {
    const y = row * brickH;
    const dirSign = row % 2 === 0 ? 1 : -1;
    const xShift = row % 2 === 0 ? 0 : zigAmp;
    for (let c = -2; c <= cols + 1; c++) {
      const rx = c * brickW + xShift;
      drawZigBrick(rx, y, brickW, brickH, dirSign, c, row);
    }
  }

  for (let i = 0; i < 4200; i++) {
    const dx = rnd() * W, dy = rnd() * H;
    cCtx.fillStyle = rnd() < 0.5 ? "rgba(155,140,122,0.06)" : "rgba(32,26,22,0.05)";
    cCtx.fillRect(dx, dy, 3 + rnd() * 6, 3 + rnd() * 6);
  }

  return {
    map: toTex(col, 1, 1, true, maxAniso),
    normalMap: normalMapFromHeight(hgt, 3.2, maxAniso),
    roughnessMap: toTex(rgh, 1, 1, false, maxAniso),
    aoMap: toTex(ao, 1, 1, false, maxAniso),
  };
}

/**
 * Generates dedicated 0.38 m centered ochre-yellow 5-ribbed directional (or crosswalk warning blister) tactile strip PBR maps.
 */
export function createKMCTactileStripPBR(maxAniso = 16, blisterMode = false) {
  const W = 512;
  const H = 2048;
  const col = document.createElement("canvas");
  const ao = document.createElement("canvas");
  const hgt = document.createElement("canvas");
  col.width = ao.width = hgt.width = W;
  col.height = ao.height = hgt.height = H;

  const cCtx = col.getContext("2d");
  const aCtx = ao.getContext("2d");
  const hCtx = hgt.getContext("2d");

  cCtx.fillStyle = "#5f5b55";
  cCtx.fillRect(0, 0, W, H);
  aCtx.fillStyle = "rgb(140,140,140)";
  aCtx.fillRect(0, 0, W, H);
  hCtx.fillStyle = "rgb(90,90,90)";
  hCtx.fillRect(0, 0, W, H);

  let seed = blisterMode ? 77321 : 55193;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const tileCount = 7;
  const tileH = H / tileCount;
  const ochreBase = [0xcbb36b, 0xd4bc74, 0xc1a862];

  for (let ti = 0; ti < tileCount; ti++) {
    const ty = ti * tileH + 5;
    const th = tileH - 10;
    cCtx.fillStyle = mixHex(ochreBase[ti % ochreBase.length], 0.96 + rnd() * 0.08);
    cCtx.fillRect(8, ty, W - 16, th);
    aCtx.fillStyle = "rgb(200,200,200)";
    aCtx.fillRect(8, ty, W - 16, th);
    hCtx.fillStyle = "rgb(155,155,155)";
    hCtx.fillRect(8, ty, W - 16, th);

    if (blisterMode) {
      for (let gx = 0; gx < 5; gx++) {
        for (let gy = 0; gy < 5; gy++) {
          const cx = 56 + gx * ((W - 112) / 4);
          const cy = ty + 32 + gy * ((th - 64) / 4);
          cCtx.fillStyle = "#9e8229";
          cCtx.beginPath(); cCtx.arc(cx, cy, 22, 0, Math.PI * 2); cCtx.fill();
          cCtx.fillStyle = "#ebd062";
          cCtx.beginPath(); cCtx.arc(cx, cy, 18, 0, Math.PI * 2); cCtx.fill();
          aCtx.fillStyle = "rgb(252,252,252)";
          aCtx.beginPath(); aCtx.arc(cx, cy, 18, 0, Math.PI * 2); aCtx.fill();
          hCtx.fillStyle = "rgb(245,245,245)";
          aCtx.beginPath(); hCtx.arc(cx, cy, 18, 0, Math.PI * 2); hCtx.fill();
        }
      }
    } else {
      const ribPitch = (W - 56) / 5;
      for (let rb = 0; rb < 5; rb++) {
        const rx = 34 + rb * ribPitch;
        const rw = ribPitch * 0.58;
        cCtx.fillStyle = "#968145";
        cCtx.fillRect(rx - 4, ty + 12, rw + 8, th - 24);
        cCtx.fillStyle = "#d9c278";
        cCtx.fillRect(rx, ty + 14, rw, th - 28);
        aCtx.fillStyle = "rgb(250,250,250)";
        aCtx.fillRect(rx, ty + 14, rw, th - 28);
        hCtx.fillStyle = "rgb(248,248,248)";
        hCtx.fillRect(rx + 2, ty + 15, rw - 4, th - 30);
      }
    }
  }

  return {
    map: toTex(col, 1, 1, true, maxAniso),
    normalMap: normalMapFromHeight(hgt, 3.2, maxAniso),
    aoMap: toTex(ao, 1, 1, false, maxAniso),
  };
}

/**
 * Generates weathered alternating Traffic-Yellow (#d4a624) & Charcoal-Black (#25272a)
 * 45 cm beveled curbstone texture matching Kathmandu divided highway medians & footpaths.
 */
export function createKMCCurbstonePBR(maxAniso = 16) {
  const W = 1024;
  const H = 256;
  const col = document.createElement("canvas");
  col.width = W;
  col.height = H;
  const ctx = col.getContext("2d");

  let seed = 91827;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  const blocks = 6; // 6 x 45 cm blocks per 2.70 m segment
  const bw = W / blocks;
  for (let i = 0; i < blocks; i++) {
    const x0 = i * bw;
    const isYellow = i % 2 === 0;
    ctx.fillStyle = isYellow ? "#d4a624" : "#25272a";
    ctx.fillRect(x0, 0, bw, H);

    // Mortar gap between every 45 cm curbstone block
    ctx.fillStyle = "#56585c";
    ctx.fillRect(x0, 0, 5, H);

    // Faint asphalt gutter dust gradient along bottom contact seam
    const gDust = ctx.createLinearGradient(0, H * 0.62, 0, H);
    gDust.addColorStop(0, "rgba(45,42,38,0)");
    gDust.addColorStop(1, "rgba(45,42,38,0.42)");
    ctx.fillStyle = gDust;
    ctx.fillRect(x0 + 5, H * 0.62, bw - 5, H * 0.38);

    // Subtle dark rubber tire scuffs along outer chamfer
    if (rnd() < 0.72) {
      ctx.fillStyle = "rgba(18,20,24,0.22)";
      ctx.fillRect(x0 + 20 + rnd() * (bw - 55), H * 0.25 + rnd() * 65, 22 + rnd() * 28, 12 + rnd() * 16);
    }
  }

  return toTex(col, 1, 1, true, maxAniso);
}
