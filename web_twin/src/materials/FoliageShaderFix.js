import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createTSLFoliageWindMaterial } from "../shaders/tslKathmanduWeathering.js";

/**
 * Recomputes foliage crown vertex normals to radiate smoothly outward from crownCenter,
 * preventing dark planar back-face shadows on tree crowns & highway divider shrubs.
 */
export function normalizeFoliageNormalsToCrown(geo, crownCenter = new THREE.Vector3(0, 0.5, 0), blend = 0.78) {
  if (!geo?.attributes?.position) return geo;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const dir = new THREE.Vector3();
  const orig = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    dir.set(pos.getX(i) - crownCenter.x, pos.getY(i) - crownCenter.y + 0.16, pos.getZ(i) - crownCenter.z);
    if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
    dir.normalize();
    orig.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).normalize();
    orig.lerp(dir, blend).normalize();
    nrm.setXYZ(i, orig.x, orig.y, orig.z);
  }
  nrm.needsUpdate = true;
  return geo;
}

/**
 * Generates an alpha-dilated, crisp leaf cluster texture (512x512, zero black/white speckling or alpha fringe).
 */
export function createCleanLeafClusterTexture(species = "shade", maxAniso = 8) {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  // Paint solid base leaf tone everywhere first, then clear alpha -> eliminates white/black border fringe on mipmaps!
  const isJac = species === "jacaranda";
  const isBoug = species === "bougainvillea";
  const isPine = species === "pine";

  let s = species === "jacaranda" ? 217 : species === "ficus" ? 319 : isBoug ? 419 : isPine ? 519 : 619;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  ctx.clearRect(0, 0, size, size);

  // Inner supporting woody twigs
  ctx.strokeStyle = "#4f3a2a";
  ctx.lineCap = "round";
  for (let b = 0; b < 5; b++) {
    const ang = -Math.PI / 2 + (b - 2) * 0.42;
    ctx.lineWidth = 7 - Math.abs(b - 2);
    ctx.beginPath();
    ctx.moveTo(256, 465);
    ctx.quadraticCurveTo(256 + Math.cos(ang) * 120, 320, 256 + Math.cos(ang) * 190, 256 + Math.sin(ang) * 175);
    ctx.stroke();
  }

  const gPal = isPine
    ? ["#2c4f26", "#37602e", "#467538", "#548742"]
    : ["#325e28", "#417332", "#4e873b", "#619947", "#74a852"];
  const fPal = isJac
    ? ["#8b5cf6", "#9f7aea", "#a855f7", "#7c3aed"]
    : ["#d9387d", "#ec4899", "#f472b6", "#c0266a"];

  // Layer fuller opaque leaf clusters (larger overlapping silhouettes prevent pixelated dithering)
  const count = isPine ? 150 : 185;
  for (let i = 0; i < count; i++) {
    const rad = Math.sqrt(rnd()) * 196;
    const th = rnd() * Math.PI * 2;
    const x = 256 + Math.cos(th) * rad;
    const y = 252 + Math.sin(th) * rad * 0.90;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(th + (rnd() - 0.5) * 0.7);
    if ((isJac && rnd() < 0.44) || (isBoug && rnd() < 0.30)) {
      ctx.fillStyle = fPal[Math.floor(rnd() * fPal.length)];
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 + rnd() * 7, 13 + rnd() * 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = gPal[Math.floor(rnd() * gPal.length)];
      ctx.beginPath();
      ctx.ellipse(0, 0, 22 + rnd() * 9, isPine ? 8 + rnd() * 3 : 13 + rnd() * 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Color-bleed transparent pixels so bilinear & mipmap filtering never sample black/white edges
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const fallbackRgb = isJac ? [116, 128, 132] : [68, 114, 52];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 24) {
      d[i] = fallbackRgb[0];
      d[i + 1] = fallbackRgb[1];
      d[i + 2] = fallbackRgb[2];
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(4, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a clean low-poly 3D volumetric multi-branch tree geometry (~190 tris per tree total)
 * with outward spherical crown normals and crossed layered foliage cards (zero black/white speckling).
 */
export function buildCleanKathmanduTreeGeometries(trunkR = 0.24, height = 7.4, crownR = 2.8) {
  const trunkParts = [];
  const mainT = new THREE.CylinderGeometry(trunkR * 0.45, trunkR, height * 0.56, 6).toNonIndexed();
  mainT.translate(0, height * 0.28, 0);
  trunkParts.push(mainT);

  for (let b = 0; b < 3; b++) {
    const yaw = (b * Math.PI * 2) / 3 + 0.3;
    const br = new THREE.CylinderGeometry(trunkR * 0.18, trunkR * 0.36, height * 0.28, 5).toNonIndexed();
    br.translate(0, height * 0.14, 0);
    br.rotateZ(0.46);
    br.rotateY(yaw);
    br.translate(0, height * 0.46, 0);
    trunkParts.push(br);
  }
  const trunkGeo = mergeGeometries(trunkParts, false);
  trunkParts.forEach((g) => g.dispose());

  // Crossed angled multi-tier crown cards (18 tris total -> crisp volume from all angles!)
  const crownParts = [];
  const tierSpecs = [
    [0, height * 0.72, 0, crownR * 1.12, crownR * 0.92, 4],
    [crownR * 0.28, height * 0.62, crownR * 0.18, crownR * 0.78, crownR * 0.68, 3],
    [-crownR * 0.25, height * 0.80, -crownR * 0.18, crownR * 0.80, crownR * 0.72, 3],
  ];
  for (const [ox, oy, oz, w, h, planes] of tierSpecs) {
    for (let p = 0; p < planes; p++) {
      const g = new THREE.PlaneGeometry(w, h, 1, 1).toNonIndexed();
      g.rotateY((p * Math.PI) / planes);
      g.rotateX(0.14 * (p % 2 === 0 ? 1 : -1));
      g.translate(ox, oy, oz);
      crownParts.push(g);
    }
  }
  const crownGeo = mergeGeometries(crownParts, false);
  crownParts.forEach((g) => g.dispose());
  normalizeFoliageNormalsToCrown(crownGeo, new THREE.Vector3(0, height * 0.70, 0), 0.86);

  return { trunkGeo, crownGeo };
}

/**
 * Creates sunlit, rich olive/forest-green botanical foliage material compatible with WebGPU & WebGL2.
 */
export function applyBotanicalFoliageMaterial(options) {
  return createTSLFoliageWindMaterial({
    ambientFloorHex: 0x3f5e2c,
    translucencyHex: 0x7bc23a,
    alphaTest: 0.48,
    ...options,
  });
}
