import * as THREE from "three";

let _maxAniso = 8;
export function setFoliageAnisotropy(aniso) {
  _maxAniso = Math.min(16, Math.max(1, aniso || 8));
}

function finalizeTex(canvas, srgb = true, repeat = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = _maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates crisp 512x512 alpha-tested botanical foliage atlases for the 6 Kathmandu species:
 * 'jacaranda', 'shade', 'ficus', 'bougainvillea', 'hedge', 'grass'
 */
export function createSpeciesFoliageTexture(species) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 512, 512);

  if (species === "grass") {
    const rnd = seededRand(101);
    // Rich basal shadow + dense curved individual turf blades
    for (let i = 0; i < 68; i++) {
      const bx = 36 + (i / 67) * 440 + (rnd() - 0.5) * 14;
      const h = 230 + rnd() * 245;
      const lean = (rnd() - 0.5) * 78;
      const w = 10 + rnd() * 10;
      const gCol = rnd() > 0.25 ? ["#2c5a27", "#488435", "#6aa844"] : ["#446628", "#658636", "#8ea84f"];
      const grad = ctx.createLinearGradient(bx, 510, bx + lean, 510 - h);
      grad.addColorStop(0.0, gCol[0]);
      grad.addColorStop(0.55, gCol[1]);
      grad.addColorStop(1.0, gCol[2]);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx - w * 0.5, 512);
      ctx.quadraticCurveTo(bx + lean * 0.35 - w * 0.2, 512 - h * 0.55, bx + lean, 512 - h);
      ctx.quadraticCurveTo(bx + lean * 0.35 + w * 0.25, 512 - h * 0.55, bx + w * 0.5, 512);
      ctx.closePath();
      ctx.fill();
    }
    return finalizeTex(c, true);
  }

  const rnd = seededRand(
    species === "jacaranda" ? 202 : species === "ficus" ? 303 : species === "bougainvillea" ? 404 : species === "hedge" ? 505 : 606
  );

  // Subtle branching twig veins inside cluster
  ctx.strokeStyle = "#4d3828";
  ctx.lineCap = "round";
  for (let b = 0; b < 7; b++) {
    const ang = -Math.PI / 2 + (b - 3) * 0.42;
    ctx.lineWidth = 6 - Math.abs(b - 3) * 0.8;
    ctx.beginPath();
    ctx.moveTo(256, 480);
    ctx.quadraticCurveTo(256 + Math.cos(ang) * 140, 320, 256 + Math.cos(ang) * 210, 256 + Math.sin(ang) * 190);
    ctx.stroke();
  }

  const leafCount = species === "hedge" ? 290 : species === "ficus" ? 190 : 240;
  for (let i = 0; i < leafCount; i++) {
    const rad = Math.sqrt(rnd()) * (species === "hedge" ? 225 : 212);
    const theta = rnd() * Math.PI * 2;
    const x = 256 + Math.cos(theta) * rad * 0.96;
    const y = 262 + Math.sin(theta) * rad * 0.88 - (rad < 80 ? 18 : 0);
    const rot = theta + (rnd() - 0.5) * 0.8;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    if (species === "jacaranda") {
      // Feathery fern-like green leaflets + vibrant violet-purple flower clusters
      const isBlossom = rnd() < 0.56;
      if (isBlossom) {
        const pal = ["#7c3aed", "#8b5cf6", "#a855f7", "#c084fc", "#6d28d9"];
        ctx.fillStyle = pal[Math.floor(rnd() * pal.length)];
        for (let p = 0; p < 3; p++) {
          ctx.beginPath();
          ctx.ellipse((p - 1) * 7, (p % 2) * 5, 11 + rnd() * 5, 7 + rnd() * 4, p * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = rnd() > 0.5 ? "#3f7a38" : "#559446";
        ctx.beginPath();
        ctx.ellipse(0, 0, 15, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species === "ficus") {
      // Dense gnarled Banyan / Peepal broad glossy leaves
      const pal = ["#275329", "#346934", "#427d3c", "#518d44"];
      ctx.fillStyle = pal[Math.floor(rnd() * pal.length)];
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.quadraticCurveTo(18, -6, 12, 16);
      ctx.quadraticCurveTo(0, 22, -12, 16);
      ctx.quadraticCurveTo(-18, -6, 0, -18);
      ctx.fill();
    } else if (species === "bougainvillea") {
      // Lush bush foliage dotted with bright magenta Bougainvillea & pink/white Oleander
      const r = rnd();
      if (r < 0.36) {
        const fPal = ["#db2777", "#ec4899", "#f472b6", "#be185d", "#fce7f3"];
        ctx.fillStyle = fPal[Math.floor(rnd() * fPal.length)];
        for (let p = 0; p < 3; p++) {
          ctx.beginPath();
          ctx.ellipse((p - 1) * 6, (p === 1 ? -5 : 3), 10, 7, p * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const gPal = ["#2c612e", "#387836", "#468f40", "#58a14c"];
        ctx.fillStyle = gPal[Math.floor(rnd() * gPal.length)];
        ctx.beginPath();
        ctx.ellipse(0, 0, 16 + rnd() * 6, 9 + rnd() * 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species === "hedge") {
      // Compact manicured greenbelt boxwood/Duranta hedge + subtle marigold flecks
      if (rnd() < 0.14) {
        ctx.fillStyle = rnd() > 0.4 ? "#f59e0b" : "#fbbf24";
        ctx.beginPath();
        ctx.arc(0, 0, 8 + rnd() * 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const pal = ["#295c2b", "#3a7837", "#4f9243", "#64a74e"];
        ctx.fillStyle = pal[Math.floor(rnd() * pal.length)];
        ctx.beginPath();
        ctx.ellipse(0, 0, 14 + rnd() * 5, 8 + rnd() * 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Poplar / Eucalyptus / Silver Oak elongated avenue foliage sprays
      const pal = ["#2f6132", "#3f7a3c", "#509148", "#65a458", "#3a6c39"];
      ctx.fillStyle = pal[Math.floor(rnd() * pal.length)];
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 + rnd() * 7, 7 + rnd() * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  return finalizeTex(c, true);
}

/**
 * Generates dark loamy median soil/mulch texture + ambient occlusion border for planted highway medians.
 */
export function createMedianSoilTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const rnd = seededRand(888);
  ctx.fillStyle = "#2b2118";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * 256, y = rnd() * 256;
    const shade = 24 + Math.floor(rnd() * 34);
    ctx.fillStyle = `rgb(${shade + 12}, ${shade + 4}, ${shade - 4})`;
    ctx.fillRect(x, y, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  // AO darkening near left/right curb edges (U near 0 or 1)
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0.0, "rgba(0,0,0,0.68)");
  g.addColorStop(0.14, "rgba(0,0,0,0.0)");
  g.addColorStop(0.86, "rgba(0,0,0,0.0)");
  g.addColorStop(1.0, "rgba(0,0,0,0.68)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return finalizeTex(c, true, true);
}

/**
 * Generates subtle fallen Jacaranda purple petal decal texture for Ratna Park / Maitighar sidewalks.
 */
export function createFallenPetalTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);
  const rnd = seededRand(909);
  for (let i = 0; i < 160; i++) {
    const dx = rnd() * 220 + 18, dy = rnd() * 220 + 18;
    if (Math.hypot(dx - 128, dy - 128) > 116) continue;
    ctx.fillStyle = rnd() > 0.35 ? "rgba(147, 51, 234, 0.78)" : "rgba(192, 132, 252, 0.72)";
    ctx.beginPath();
    ctx.ellipse(dx, dy, 4 + rnd() * 3, 2.5 + rnd() * 2, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, true);
}

/**
 * Generates crisp 1024x256 reflective bilingual Devanagari + English Kathmandu highway gantry sign texture.
 */
export function createHighwayGantryTexture(lines, bgHex = "#0b5e36") {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext("2d");

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 256);

  // Inner reflective white highway sign border
  ctx.strokeStyle = "#f1f5f9";
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 228);

  const cols = lines.length;
  const colW = 980 / Math.max(1, cols);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";

  for (let i = 0; i < cols; i++) {
    const [neText, enText, arrow] = lines[i];
    const cx = 22 + colW * (i + 0.5);
    if (i > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillRect(22 + colW * i - 2, 28, 4, 200);
    }
    ctx.fillStyle = "#facc15";
    ctx.font = "bold 40px 'Noto Sans Devanagari', sans-serif";
    ctx.fillText(neText, cx, 82);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px Inter, system-ui, sans-serif";
    ctx.fillText(enText, cx, 140);

    ctx.fillStyle = "#4ade80";
    ctx.font = "bold 54px system-ui, sans-serif";
    ctx.fillText(arrow, cx, 210);
  }
  return finalizeTex(c, true);
}
