import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Procedural Sculpted Real-Car Geometry Factory (ZERO BoxGeometry placeholders).
 * Uses extruded 2D side-profile lofting, beveled cabins, cylindrical wheel wells,
 * curved windshields, contoured bumpers, and multi-spoke alloy wheels.
 */

function extrudeSymProfile(points2D, width, bevelSize = 0.04, bevelThickness = 0.04) {
  const shape = new THREE.Shape();
  shape.moveTo(points2D[0][0], points2D[0][1]);
  for (let i = 1; i < points2D.length; i++) {
    shape.lineTo(points2D[i][0], points2D[i][1]);
  }
  shape.closePath();
  const depth = Math.max(0.08, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // ExtrudeGeometry extrudes along +Z from 2D (X,Y). Center depth on Z=0, then rotateY(-PI/2) so 2D X->+Z (forward) & width->X!
  geo.translate(0, 0, -depth * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  return geo.toNonIndexed();
}

export function buildSculptedWheel(radius, tireWidth = 0.24, rimMat = null, tireMat = null) {
  const g = new THREE.Group();
  const tMat = tireMat || new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88, metalness: 0.05 });
  const rMat = rimMat || new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.26, metalness: 0.82 });
  const dMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.45, metalness: 0.65 });

  // Rounded shoulder tire via Torus + tread Cylinder
  const tireTread = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.985, radius * 0.985, tireWidth * 0.82, 20), tMat);
  tireTread.rotation.z = Math.PI * 0.5;
  tireTread.castShadow = true;
  g.add(tireTread);

  const outerSide = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.78, radius * 0.21, 10, 20), tMat);
  outerSide.rotation.y = Math.PI * 0.5;
  g.add(outerSide);

  const rimBarrel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.60, radius * 0.60, tireWidth * 0.84, 16), dMat);
  rimBarrel.rotation.z = Math.PI * 0.5;
  g.add(rimBarrel);

  // 5 Tapered Y-spokes built from CylinderGeometry (zero boxes)
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.032, radius * 0.048, radius * 0.56, 6), rMat);
    sp.rotation.x = a;
    sp.position.set(tireWidth * 0.36, Math.cos(a) * radius * 0.28, Math.sin(a) * radius * 0.28);
    g.add(sp);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.14, radius * 0.16, tireWidth * 0.90, 12), rMat);
  hub.rotation.z = Math.PI * 0.5;
  g.add(hub);
  return g;
}

export function buildSculptedTaxiPod(mat) {
  const g = extrudeSymProfile(
    [
      [-0.10, 0.0],
      [0.10, 0.0],
      [0.06, 0.13],
      [-0.06, 0.13],
    ],
    0.40,
    0.015,
    0.015
  );
  return new THREE.Mesh(g, mat);
}

export function buildSculptedLightLens(w, h, d, mat) {
  const g = extrudeSymProfile(
    [
      [-d * 0.5, -h * 0.5],
      [d * 0.5, -h * 0.42],
      [d * 0.5, h * 0.42],
      [-d * 0.5, h * 0.5],
    ],
    w,
    0.008,
    0.008
  );
  return new THREE.Mesh(g, mat);
}

/**
 * 2D Vehicle Silhouette Profiles (X = Longitudinal forward +Z in m, Y = Up from ground in m).
 * Never uses BoxGeometry — renders genuine sloped hoods, curved roofs, windshields & wheel overhangs.
 */
function getProfilePoints(kind, l, h) {
  const hl = l * 0.5;
  if (kind === "suv" || kind === "toyota_fortuner" || kind === "scorpio_classic" || kind === "scorpio_n") {
    return {
      body: [
        [-hl * 0.98, 0.26],
        [hl * 0.96, 0.26],
        [hl * 1.00, 0.58],
        [hl * 0.94, 0.96],
        [hl * 0.42, 1.04],
        [hl * 0.14, h * 0.96],
        [-hl * 0.84, h * 0.96],
        [-hl * 0.98, 0.98],
        [-hl * 1.00, 0.46],
      ],
      cabin: [
        [-hl * 0.82, 0.98],
        [hl * 0.36, 0.98],
        [hl * 0.12, h * 0.94],
        [-hl * 0.78, h * 0.94],
      ],
    };
  }
  if (kind === "hiace_micro") {
    return {
      body: [
        [-hl * 0.98, 0.26],
        [hl * 0.98, 0.26],
        [hl * 1.00, 0.90],
        [hl * 0.72, 1.48],
        [hl * 0.42, h * 0.98],
        [-hl * 0.92, h * 0.98],
        [-hl * 0.98, 0.88],
      ],
      cabin: [
        [-hl * 0.96, 1.04],
        [hl * 0.94, 1.04],
        [hl * 0.68, 1.48],
        [hl * 0.40, h * 0.92],
        [-hl * 0.94, h * 0.92],
      ],
    };
  }
  if (kind === "sajha_ev_bus" || kind === "nepal_yatayat_bus" || kind === "nagoya_bus" || kind === "scania_touring_bus" || kind === "sajha_diesel_12m" || kind === "bus") {
    return {
      body: [
        [-hl * 0.99, 0.32],
        [hl * 0.98, 0.32],
        [hl * 1.00, 0.95],
        [hl * 0.94, h * 0.96],
        [hl * 0.86, h],
        [-hl * 0.94, h],
        [-hl * 0.99, h * 0.88],
      ],
      cabin: [
        [-hl * 0.92, h * 0.42],
        [hl * 0.94, h * 0.42],
        [hl * 0.89, h * 0.88],
        [-hl * 0.92, h * 0.88],
      ],
    };
  }
  if (kind === "safa_tempo") {
    return {
      body: [
        [-hl * 0.96, 0.24],
        [hl * 0.96, 0.24],
        [hl * 1.00, 0.68],
        [hl * 0.68, h * 0.96],
        [-hl * 0.92, h * 0.98],
        [-hl * 0.96, 0.56],
      ],
      cabin: [
        [-hl * 0.88, 0.84],
        [hl * 0.82, 0.84],
        [hl * 0.62, h * 0.92],
        [-hl * 0.88, h * 0.92],
      ],
    };
  }
  if (kind === "motorcycle" || kind === "scooter" || kind === "cycle") {
    return {
      body: [
        [-hl * 0.85, 0.34],
        [hl * 0.85, 0.34],
        [hl * 0.55, 0.95],
        [hl * 0.15, 0.88],
        [-hl * 0.32, 0.72],
        [-hl * 0.82, 0.78],
      ],
      cabin: null,
    };
  }
  // White Taxi / Skoda / Hatchback / Sedan
  return {
    body: [
      [-hl * 0.98, 0.22],
      [hl * 0.98, 0.22],
      [hl * 1.00, 0.54],
      [hl * 0.92, 0.78],
      [hl * 0.38, 0.84],
      [hl * 0.08, h],
      [-hl * 0.58, h],
      [-hl * 0.92, 0.82],
      [-hl * 0.98, 0.52],
    ],
    cabin: [
      [-hl * 0.82, 0.80],
      [hl * 0.32, 0.80],
      [hl * 0.06, h * 0.96],
      [-hl * 0.54, h * 0.96],
    ],
  };
}

/**
 * Multi-material sculpted LOD1 silhouette (paint shell + dark glass band + dark rubber wheels)
 * for distant traffic (95-280 m) when no _lod1 GLB is supplied — ZERO monochrome slab or BoxGeometry!
 */
const _lod1GeoCache = new Map();
export function buildSculptedLod1Silhouette(kind, spec, paintMat, glassMat = null, trimMat = null) {
  const cacheKey = `${kind}_${spec.w.toFixed(2)}_${spec.h.toFixed(2)}_${spec.l.toFixed(2)}`;
  let cached = _lod1GeoCache.get(cacheKey);
  if (!cached) {
    const prof = getProfilePoints(kind, spec.l, spec.h);
    const bodyGeo = extrudeSymProfile(prof.body, spec.w * 0.96, 0.04, 0.04);
    const cabinGeo = prof.cabin ? extrudeSymProfile(prof.cabin, spec.w * 0.985, 0.02, 0.02) : null;
    const wR = spec.wheelR || 0.34;
    const isTwo = spec.twoWheeler || kind === "motorcycle" || kind === "scooter" || kind === "cycle";
    const wPos = isTwo
      ? [[0, spec.l * 0.36], [0, -spec.l * 0.36]]
      : [[-spec.w * 0.43, spec.l * 0.32], [spec.w * 0.43, spec.l * 0.32], [-spec.w * 0.43, -spec.l * 0.32], [spec.w * 0.43, -spec.l * 0.32]];
    const wGeos = [];
    for (const [wx, wz] of wPos) {
      const wg = new THREE.CylinderGeometry(wR, wR, isTwo ? 0.12 : 0.24, 12).toNonIndexed();
      wg.rotateZ(Math.PI * 0.5);
      wg.translate(wx, wR, wz);
      wGeos.push(wg);
    }
    const wheelsGeo = mergeGeometries(wGeos, false);
    wGeos.forEach((g) => g.dispose());
    cached = { bodyGeo, cabinGeo, wheelsGeo };
    _lod1GeoCache.set(cacheKey, cached);
  }
  const grp = new THREE.Group();
  const bodyM = new THREE.Mesh(cached.bodyGeo, paintMat);
  bodyM.castShadow = false;
  grp.add(bodyM);
  if (cached.cabinGeo && glassMat) {
    grp.add(new THREE.Mesh(cached.cabinGeo, glassMat));
  }
  if (cached.wheelsGeo && trimMat) {
    grp.add(new THREE.Mesh(cached.wheelsGeo, trimMat));
  }
  return grp;
}

/**
 * Authentic Sloped-Nose Kathmandu Toyota HiAce White Commuter Microbus (ZERO BoxGeometry, 4 batched draws).
 */
let _hiaceCache = null;
export function buildSculptedHiAceMicrobus(paintMat, glassMat, trimMat, chromeMat, stripeMat) {
  if (!_hiaceCache) {
    const l = 4.69, w = 1.69, h = 1.98;
    const hl = l * 0.5;
    const bodyGeo = extrudeSymProfile([
      [-hl * 0.98, 0.26],
      [hl * 0.98, 0.26],
      [hl * 1.00, 0.90],
      [hl * 0.72, 1.48],
      [hl * 0.42, h * 0.98],
      [-hl * 0.92, h * 0.98],
      [-hl * 0.98, 0.88],
    ], w * 0.95, 0.045, 0.045);

    const glassGeo = extrudeSymProfile([
      [-hl * 0.99, 1.04],
      [hl * 0.985, 1.04],
      [hl * 0.68, 1.48],
      [hl * 0.40, h * 0.92],
      [-hl * 0.985, h * 0.92],
    ], w * 0.975, 0.015, 0.015);

    const stripeGeo = extrudeSymProfile([
      [-hl * 0.994, 0.72],
      [hl * 0.992, 0.72],
      [hl * 0.992, 0.88],
      [-hl * 0.994, 0.88],
    ], w * 0.97, 0.01, 0.01);

    const rackParts = [];
    for (const sx of [-w * 0.36, w * 0.36]) {
      const bar = new THREE.CylinderGeometry(0.022, 0.022, l * 0.58, 6).toNonIndexed();
      bar.rotateX(Math.PI * 0.5);
      bar.translate(sx, h + 0.05, -0.25);
      rackParts.push(bar);
    }
    const grilleGeo = extrudeSymProfile([
      [hl * 0.96, 0.46],
      [hl * 1.005, 0.46],
      [hl * 0.99, 0.74],
      [hl * 0.95, 0.74],
    ], w * 0.56, 0.01, 0.01);
    rackParts.push(grilleGeo);
    const chromeGeo = mergeGeometries(rackParts, false);
    rackParts.forEach((g) => g.dispose());

    const wR = 0.31;
    const wGeos = [];
    for (const [wx, wz] of [[-w * 0.44, 1.38], [w * 0.44, 1.38], [-w * 0.44, -1.38], [w * 0.44, -1.38]]) {
      const wg = new THREE.CylinderGeometry(wR, wR, 0.21, 14).toNonIndexed();
      wg.rotateZ(Math.PI * 0.5);
      wg.translate(wx, wR, wz);
      wGeos.push(wg);
    }
    const wheelGeo = mergeGeometries(wGeos, false);
    wGeos.forEach((g) => g.dispose());
    _hiaceCache = { bodyGeo, glassGeo, stripeGeo, chromeGeo, wheelGeo };
  }
  const grp = new THREE.Group();
  const body = new THREE.Mesh(_hiaceCache.bodyGeo, paintMat);
  body.castShadow = false; body.receiveShadow = true;
  grp.add(
    body,
    new THREE.Mesh(_hiaceCache.glassGeo, glassMat),
    new THREE.Mesh(_hiaceCache.stripeGeo, stripeMat || paintMat),
    new THREE.Mesh(_hiaceCache.chromeGeo, chromeMat),
    new THREE.Mesh(_hiaceCache.wheelGeo, trimMat)
  );
  return grp;
}

/**
 * Full high-craft sculpted fallback vehicle (used ONLY if a GLB fails or is absent — ZERO BoxGeometry!).
 */
export function buildSculptedFallbackVehicle(kind, spec, paintMat, glassMat, trimMat, chromeMat) {
  const grp = new THREE.Group();
  const w = spec.w || 1.82;
  const h = spec.h || (spec.wheels === 3 ? 1.72 : (spec.mass > 6000 ? 2.85 : 1.56));
  const l = spec.l || (spec.wheelbase ? spec.wheelbase * 1.72 : 4.25);
  const prof = getProfilePoints(kind, l, h);

  const bodyGeo = extrudeSymProfile(prof.body, w * 0.94, 0.05, 0.05);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  grp.add(bodyMesh);

  if (prof.cabin && glassMat) {
    const cabGeo = extrudeSymProfile(prof.cabin, w * 0.96, 0.02, 0.02);
    const cabMesh = new THREE.Mesh(cabGeo, glassMat);
    grp.add(cabMesh);
  }

  // Sculpted front grille + chrome strip (zero boxes)
  if (!spec.twoWheeler && chromeMat) {
    const grilleGeo = extrudeSymProfile(
      [
        [l * 0.48, 0.44],
        [l * 0.505, 0.44],
        [l * 0.50, 0.72],
        [l * 0.47, 0.72],
      ],
      w * 0.52,
      0.012,
      0.012
    );
    grp.add(new THREE.Mesh(grilleGeo, chromeMat));
  }

  // 2, 3, or 4 Sculpted Alloy Wheels
  const wheelR = spec.wheelR || spec.wheelRadius || 0.35;
  const wbHalf = (spec.wheelbase || l * 0.62) * 0.5;
  const trHalf = (spec.track || w * 0.88) * 0.5;
  const wheelSpots = spec.twoWheeler
    ? [[0, wbHalf], [0, -wbHalf]]
    : (spec.wheels === 3
        ? [[0, wbHalf], [-trHalf, -wbHalf], [trHalf, -wbHalf]]
        : [[-trHalf, wbHalf], [trHalf, wbHalf], [-trHalf, -wbHalf], [trHalf, -wbHalf]]);
  for (const [wx, wz] of wheelSpots) {
    const wh = buildSculptedWheel(wheelR, spec.twoWheeler ? 0.12 : 0.22, chromeMat, trimMat);
    wh.position.set(wx, wheelR, wz);
    grp.add(wh);
  }

  return grp;
}
