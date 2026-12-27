import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "./pbr_shaders.js";
import { createSpeciesFoliageTexture } from "./foliage_and_highway_textures.js";
import { createGTAVFoliageMaterial } from "./foliage_shaders.js";
import { buildTIAAirportComplex } from "../src/world/TIAAirportComplex.js";

/**
 * Verified CAAN AIP / EPSG:32645 Runway 02/20 axis anchored to New Baneshwor Origin (0 = 1308.0 m AMSL).
 * +X = East, +Z = South (-dN), +Y = Up (meters).
 */
export const TIA_CONFIG = {
  rwy02: { x: 1554.28, z: 827.62, y: 8.90 },   // 1316.9 m AMSL
  rwy20: { x: 2809.22, z: -2278.44, y: 31.50 }, // 1339.5 m AMSL
  length: 3350.0,
  width: 45.0,
  taxiwayPOffsetW: -172.5,
  sinamangalGate: { x: 1897.91, z: -518.63 },
  caanHq: { x: 1850.63, z: -818.47 },
  intlTerminal: { x: 2072.18, z: -864.27 },
  arp: { x: 2181.79, z: -725.40 },
  domParking: { x: 2175.56, z: -1368.21 },
};

const _dx = TIA_CONFIG.rwy20.x - TIA_CONFIG.rwy02.x;
const _dz = TIA_CONFIG.rwy20.z - TIA_CONFIG.rwy02.z;
const _len = Math.hypot(_dx, _dz);
export const RWY_UX = _dx / _len;
export const RWY_UZ = _dz / _len;
// Facing North along 022 deg true (RWY_UX, RWY_UZ), +Right (East-Southeast) is (-RWY_UZ, RWY_UX)
export const RWY_EX = -RWY_UZ;
export const RWY_EZ = RWY_UX;

export function toRunwaySW(x, z) {
  const px = x - TIA_CONFIG.rwy02.x;
  const pz = z - TIA_CONFIG.rwy02.z;
  return {
    s: px * RWY_UX + pz * RWY_UZ,
    w: px * RWY_EX + pz * RWY_EZ,
  };
}

export function fromRunwaySW(s, w) {
  return {
    x: TIA_CONFIG.rwy02.x + s * RWY_UX + w * RWY_EX,
    z: TIA_CONFIG.rwy02.z + s * RWY_UZ + w * RWY_EZ,
  };
}

/**
 * Unified 1:1 TIA Airfield + Landside Campus Exclusion Predicate
 * Keeps generic OSM city apartments completely off Runway 02/20, Parallel Taxiway P,
 * aprons, fuel depot, hangars, and TIA Golden Gate / Terminal campus.
 */
export function isInsideTIAExclusion(x, z) {
  const { s, w } = toRunwaySW(x, z);
  if (s >= -185 && s <= 3545 && w >= -218 && w <= 238) return true;
  if (s >= 1340 && s <= 2450 && w >= -320 && w <= -40) return true;
  if (Math.hypot(x - TIA_CONFIG.caanHq.x, z - TIA_CONFIG.caanHq.z) < 42) return true;
  return false;
}

export function runwayElevationAtS(s) {
  const u = THREE.MathUtils.clamp(s / TIA_CONFIG.length, 0, 1);
  return TIA_CONFIG.rwy02.y + (TIA_CONFIG.rwy20.y - TIA_CONFIG.rwy02.y) * u;
}

function roundedBoxDist(s, w, sMin, sMax, wMin, wMax, rad = 24) {
  const dxOut = Math.max(sMin - s, 0, s - sMax);
  const dzOut = Math.max(wMin - w, 0, w - wMax);
  if (dxOut === 0 && dzOut === 0) return -Math.min(s - sMin, sMax - s, w - wMin, wMax - w);
  const dOut = Math.hypot(dxOut, dzOut);
  return Math.max(0, dOut - rad * 0.15);
}

function hermite01(t) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function getTIARampInfo(rawDemSampler) {
  const gate = TIA_CONFIG.sinamangalGate;
  const ringStartY = rawDemSampler(gate.x, gate.z) + 0.14;
  // Central Roundabout (s=1675, w=-246) at +23.5m (1,331.5 m AMSL)
  const endSW = { s: 1650, w: -246 };
  const endXZ = fromRunwaySW(endSW.s, endSW.w);
  return {
    x0: gate.x,
    z0: gate.z,
    y0: ringStartY,
    x1: endXZ.x,
    z1: endXZ.z,
    y1: 23.50,
    hw: 8.5,
  };
}

/**
 * Generates exact drivable Landside Highway-to-TIA Blvd Loop Waypoints in (x, z, y, hw, kind):
 * - Golden Gate Entrance -> Divided Uphill Blvd -> Central Roundabout (Welcome to TIA)
 * - Central Roundabout -> Domestic Terminal & Parking Loop
 * - International Departure Canopy -> Concrete Descent Ramp -> Lower Parking & Arrivals -> Exit Arch -> Ring Road
 */
export function getTIALandsideRoadLoop(rawDemSampler) {
  const ramp = getTIARampInfo(rawDemSampler);
  const exitRingPt = fromRunwaySW(1484, -226);
  const exitRingY = rawDemSampler(exitRingPt.x, exitRingPt.z) + 0.14;

  const mkChain = (ptsSWorXZ, hw, kind) => {
    const segs = [];
    for (let i = 0; i < ptsSWorXZ.length - 1; i++) {
      const a = ptsSWorXZ[i];
      const b = ptsSWorXZ[i + 1];
      const p0 = a.s !== undefined ? fromRunwaySW(a.s, a.w) : { x: a.x, z: a.z };
      const p1 = b.s !== undefined ? fromRunwaySW(b.s, b.w) : { x: b.x, z: b.z };
      segs.push({ x0: p0.x, z0: p0.z, y0: a.y, x1: p1.x, z1: p1.z, y1: b.y, hw, kind, friction: 1.0 });
    }
    return segs;
  };

  // Leg A: Golden Gate (Sinamangal) -> Central Roundabout (+23.5m)
  const blvdPts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    blvdPts.push({
      x: THREE.MathUtils.lerp(ramp.x0, ramp.x1, t),
      z: THREE.MathUtils.lerp(ramp.z0, ramp.z1, t),
      y: THREE.MathUtils.lerp(ramp.y0, ramp.y1, hermite01(t)) + 0.04,
    });
  }

  // Leg B: Central Roundabout Ring (radius ~21m around s=1675, w=-246 at +23.5m)
  const rbtPts = [];
  const R_RBT = 21.5;
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    rbtPts.push({
      s: 1675 + Math.cos(a) * R_RBT,
      w: -246 + Math.sin(a) * R_RBT,
      y: 23.54,
    });
  }

  // Leg C: Central Roundabout -> International Departure Canopy Forecourt (w=-210) -> Smooth Cubic-Hermite Concrete Descent Ramp -> Lower Parking (+17.0m) -> Exit Arch -> Sinamangal Ring Road
  const intlExitPts = [
    { s: 1675, w: -225, y: 23.54 },
    { s: 1705, w: -210, y: 23.54 },
    { s: 1765, w: -210, y: 23.54 },
    { s: 1835, w: -212, y: 23.54 },
    { s: 1845, w: -224, y: 23.54 },
    { s: 1715, w: -226, y: 23.54 },
  ];
  // 8 smooth Cubic-Hermite steps down from Departure (+23.54m @ s=1665,w=-222) to Lower Arrivals Plaza (+17.04m @ s=1560,w=-242)
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const h = t * t * (3 - 2 * t);
    intlExitPts.push({
      s: THREE.MathUtils.lerp(1665, 1560, t),
      w: THREE.MathUtils.lerp(-222, -242, h),
      y: THREE.MathUtils.lerp(23.54, 17.04, h),
    });
  }
  intlExitPts.push(
    { s: 1538, w: -240, y: THREE.MathUtils.lerp(17.04, exitRingY, 0.25) },
    { s: 1516, w: -234, y: THREE.MathUtils.lerp(17.04, exitRingY, 0.62) },
    { s: 1498, w: -228, y: THREE.MathUtils.lerp(17.04, exitRingY, 0.85) },
    { s: 1484, w: -226, y: exitRingY }
  );

  // Leg D: Central Roundabout -> North Avenue -> Domestic Terminal (+26.0m) & Parking Loop
  const domPts = [
    { s: 1696, w: -246, y: 23.54 },
    { s: 1840, w: -242, y: 24.40 },
    { s: 1975, w: -240, y: 25.30 },
    { s: 2110, w: -236, y: 26.04 },
    { s: 2265, w: -236, y: 26.04 },
    { s: 2275, w: -216, y: 26.04 },
    { s: 2115, w: -216, y: 26.04 },
    { s: 2085, w: -236, y: 26.04 },
  ];

  return {
    segments: [
      ...mkChain(blvdPts, 8.6, "tia_ramp"),
      ...mkChain(rbtPts, 7.6, "tia_roundabout"),
      ...mkChain(intlExitPts, 7.5, "tia_ramp"),
      ...mkChain(domPts, 7.2, "tia_ramp"),
    ],
    blvdPts,
    rbtPts,
    intlExitPts,
    domPts,
    // Paved Parking & Forecourt Plazas (smooth solid drivable concrete/asphalt pads)
    plazas: [
      { sMin: 1516, sMax: 1612, wMin: -260, wMax: -225, y: 17.04, kind: "tia_parking" }, // Lower Intl Arrivals / Underground Plaza
      { sMin: 2110, sMax: 2292, wMin: -272, wMax: -212, y: 26.04, kind: "tia_parking" }, // Domestic Surface Parking + Terminal Forecourt Apron
      { sMin: 1658, sMax: 1860, wMin: -252, wMax: -196, y: 23.52, kind: "tia_forecourt" }, // Roundabout & Departure Forecourt Plaza Deck
    ],
    roundaboutDisc: { s: 1675, w: -246, rIn: 14.0, rOut: 31.5, y: 23.54 },
  };
}

/**
 * Sculpts continuous Kathmandu Valley & 1:1 TIA river-terrace highland heightfield:
 * - Zero sheer cliffs; smooth 22-32° green/ochre terraced hillsides
 * - Exact linear Runway 02/20 slope (+8.90m -> +31.50m) + Parallel Taxiway P (w=-172.5m)
 * - Smooth Landside Terraces (+23.5m Central/Departure, +26.0m Domestic, +17.0m Lower Arrivals/Parking, Sinamangal Blvd)
 */
export function sculptKathmanduHeightfield(t, rawDemSampler) {
  const hiCols = 420;
  const hiRows = 330;
  const stepX = t.width_m / (hiCols - 1);
  const stepZ = t.depth_m / (hiRows - 1);
  const hiElev = new Float32Array(hiCols * hiRows);
  const loop = getTIALandsideRoadLoop(rawDemSampler);
  const ramp = getTIARampInfo(rawDemSampler);
  const rDx = ramp.x1 - ramp.x0;
  const rDz = ramp.z1 - ramp.z0;
  const rLen2 = rDx * rDx + rDz * rDz;

  for (let row = 0; row < hiRows; row++) {
    const z = t.north_z_m + row * stepZ;
    for (let col = 0; col < hiCols; col++) {
      const x = t.west_x_m + col * stepX;
      let y = rawDemSampler(x, z);

      const { s, w } = toRunwaySW(x, z);
      // 1. Airfield Crest (Runway 02/20 + Parallel Taxiway P at w=-172.5m + East Hangars w=+205m)
      const dAirfield = roundedBoxDist(s, w, -180, 3530, -196, 212);
      // 2. Landside Terminal & Apron Crest
      const dTerminal = roundedBoxDist(s, w, 1510, 2540, -278, -60);
      const dCrest = Math.min(dAirfield, dTerminal);

      const flankW = w > 0 ? 105.0 : (s < 700 ? 92.0 : 82.0);
      if (dCrest < flankW) {
        let targetPlateauY = runwayElevationAtS(s);
        // Sculpt accurate landside terrace elevations west of inner airside boundary (w < -182)
        if (s >= 1490 && s <= 2360 && w < -184) {
          if (s >= 2060) targetPlateauY = 26.0; // Domestic Terrace (1,334 m)
          else if (s >= 1645) targetPlateauY = 23.5; // Central Roundabout / Departure Terrace (1,331.5 m)
          else targetPlateauY = 17.0; // Lower Parking & Arrivals Terrace (1,325 m)
        }
        if (dCrest <= 0) {
          y = targetPlateauY;
          // Slightly depress terrain (-0.20m) directly underneath paved Runway, Taxiway P, and Aprons so coarse terrain tris never poke through
          if ((s >= -40 && s <= 3390 && (Math.abs(w) <= 27 || (w >= -189 && w <= -156))) ||
              (s >= 1520 && s <= 2870 && w >= -178 && w <= -42)) {
            y = targetPlateauY - 0.20;
          }
        } else {
          const u = dCrest / flankW;
          const blend = 1.0 - hermite01(u);
          const flankMask = Math.sin(u * Math.PI);
          const terraceRipple =
            Math.sin(u * Math.PI * 3.0) * 0.36 +
            Math.sin(x * 0.036 + z * 0.028) * 0.64 +
            Math.cos(x * 0.072 - z * 0.064) * 0.30;
          y = THREE.MathUtils.lerp(y, targetPlateauY, blend) + terraceRipple * flankMask;
        }
      }

      // 2b. Depress terrain (-0.26m) cleanly under Roundabout & Paved Plazas so zero green triangles poke through asphalt!
      if (s >= 1500 && s <= 2320 && w >= -295 && w <= -180) {
        const dRbt = Math.hypot(s - 1675, w + 246);
        if (dRbt <= 34.0) {
          const b = dRbt <= 28.0 ? 1.0 : 1.0 - hermite01((dRbt - 28.0) / 6.0);
          y = THREE.MathUtils.lerp(y, 23.22, b);
        }
        for (let pi = 0; pi < loop.plazas.length; pi++) {
          const pl = loop.plazas[pi];
          const dpOut = Math.hypot(Math.max(pl.sMin - s, 0, s - pl.sMax), Math.max(pl.wMin - w, 0, w - pl.wMax));
          if (dpOut < 10.0) {
            const b = dpOut <= 1.0 ? 1.0 : 1.0 - hermite01((dpOut - 1.0) / 9.0);
            y = THREE.MathUtils.lerp(y, pl.y - 0.28, b);
          }
        }
      }

      // 3. Support ALL Landside Loop Roads cleanly underneath asphalt (-0.28m)
      for (let si = 0; si < loop.segments.length; si++) {
        const sg = loop.segments[si];
        const sdx = sg.x1 - sg.x0, sdz = sg.z1 - sg.z0;
        const sl2 = sdx * sdx + sdz * sdz || 1;
        const rx = x - sg.x0, rz = z - sg.z0;
        const p = THREE.MathUtils.clamp((rx * sdx + rz * sdz) / sl2, 0, 1);
        const dist = Math.hypot(rx - p * sdx, rz - p * sdz);
        if (dist < sg.hw + 14.0) {
          const targetR = THREE.MathUtils.lerp(sg.y0, sg.y1, p) - 0.28;
          const b = dist <= sg.hw + 1.8 ? 1.0 : 1.0 - hermite01((dist - (sg.hw + 1.8)) / 12.2);
          y = THREE.MathUtils.lerp(y, targetR, b);
        }
      }

      // Extra smooth ramp shoulder support
      const rx0 = x - ramp.x0, rz0 = z - ramp.z0;
      const proj = (rx0 * rDx + rz0 * rDz) / rLen2;
      if (proj >= -0.04 && proj <= 1.04) {
        const distRamp = Math.hypot(rx0 - THREE.MathUtils.clamp(proj, 0, 1) * rDx, rz0 - THREE.MathUtils.clamp(proj, 0, 1) * rDz);
        if (distRamp < 20.0) {
          const ry = THREE.MathUtils.lerp(ramp.y0, ramp.y1, hermite01(proj)) - 0.28;
          const sb = distRamp <= 9.0 ? 1.0 : 1.0 - hermite01((distRamp - 9.0) / 11.0);
          y = THREE.MathUtils.lerp(y, ry, sb);
        }
      }

      hiElev[row * hiCols + col] = y;
    }
  }

  const sampler = (x, z) => {
    const fx = THREE.MathUtils.clamp((x - t.west_x_m) / stepX, 0, hiCols - 1.001);
    const fz = THREE.MathUtils.clamp((z - t.north_z_m) / stepZ, 0, hiRows - 1.001);
    const c0 = Math.floor(fx), r0 = Math.floor(fz);
    const tx = fx - c0, tz = fz - r0;
    const i00 = r0 * hiCols + c0;
    const h00 = hiElev[i00];
    const h10 = hiElev[i00 + 1];
    const h01 = hiElev[i00 + hiCols];
    const h11 = hiElev[i00 + hiCols + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  };

  return { hiCols, hiRows, stepX, stepZ, hiElev, sampler, ramp };
}

/**
 * Complete Drivable Airside + Landside TIA Surface Network for RoadSurfaceSystem:
 * - Parallel Taxiway P (w=-172.5m), S/T/U/U1/H/F/B/C/D/E link taxiways, RWY 02 Turnpad
 * - International, Domestic (D1/D2/D3) & North-West Remote Aprons
 * - Golden Gate -> Divided Boulevard -> Roundabout -> Departure/Arrivals/Exit Arch -> Ring Road
 */
export function getTIADrivableSurfaces(terrainSampler, rawDemSampler) {
  const ramp = getTIARampInfo(rawDemSampler);
  const loop = getTIALandsideRoadLoop(rawDemSampler);
  const rampSegments = [...loop.segments];

  // Parallel Taxiway P along ENTIRE Western Flank at exact 172.5m offset (s = 40..3290)
  const p0 = fromRunwaySW(40, -172.5);
  const p1 = fromRunwaySW(3290, -172.5);
  rampSegments.push({
    x0: p0.x, z0: p0.z, y0: runwayElevationAtS(40) + 0.14,
    x1: p1.x, z1: p1.z, y1: runwayElevationAtS(3290) + 0.14,
    hw: 13.5, kind: "taxiway", friction: 1.02,
  });

  // Link Taxiways B, C, D, E, F, H, S, T, U, U1 connecting RWY 02/20 (w=0), Apron Taxilane (w=-110) & Parallel P (w=-172.5)
  const links = [
    [60, -172.5, 0],     // South P->RWY02 link (Taxiway B)
    [680, -172.5, 0],    // Taxiway C
    [1220, -172.5, 0],   // Taxiway D
    [1560, -172.5, 0],   // Taxiway E / H
    [1860, -172.5, 0],   // Taxiway F (Intl Apron link)
    [2240, -172.5, 0],   // Domestic link
    [2620, -172.5, 0],   // U / U1 NW Remote Apron link
    [3040, -172.5, 0],   // Taxiway S
    [3280, -172.5, 0],   // Taxiway T (North RWY20 threshold link)
    // East Hangar / ARFF Cross-Taxiway links
    [1320, 0, 165],
    [1720, 0, 185],
    [2060, 0, 185],
  ];
  for (const [sc, wA, wB] of links) {
    const a = fromRunwaySW(sc, wA);
    const b = fromRunwaySW(sc, wB);
    const yc = runwayElevationAtS(sc) + 0.135;
    rampSegments.push({ x0: a.x, z0: a.z, y0: yc, x1: b.x, z1: b.z, y1: yc, hw: 12.5, kind: "taxiway", friction: 1.02 });
  }

  // Southern RWY 02 Turnpad
  const tp0 = fromRunwaySW(45, 0), tp1 = fromRunwaySW(45, 48);
  rampSegments.push({ x0: tp0.x, z0: tp0.z, y0: runwayElevationAtS(45) + 0.16, x1: tp1.x, z1: tp1.z, y1: runwayElevationAtS(45) + 0.16, hw: 24.0, kind: "runway", friction: 1.04 });

  // Continuous Sloped Apron Rectangle covering International, Domestic D1-D3 & NW Remote Aprons
  const apronSW = { sMin: 1525, sMax: 2860, wMin: -175, wMax: -45 };

  return { ramp, rampSegments, apronSW, plazas: loop.plazas, roundaboutDisc: loop.roundaboutDisc };
}

function createGroovedRunwayTexture() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 1024;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#2b3038";
  ctx.fillRect(0, 0, 512, 1024);

  // Subtle bituminous grain & longitudinal paving lanes
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 512, y = (i * 197) % 1024;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(x, y, 2, 4);
  }
  // Lateral anti-skid grooving bands
  ctx.fillStyle = "rgba(12,14,18,0.18)";
  for (let y = 0; y < 1024; y += 6) ctx.fillRect(0, y, 512, 2);

  // Heavy black rubber tire touchdown skid marks along inner 45% width
  const grad = ctx.createLinearGradient(120, 0, 392, 0);
  grad.addColorStop(0, "rgba(10,11,14,0)");
  grad.addColorStop(0.25, "rgba(10,11,14,0.48)");
  grad.addColorStop(0.5, "rgba(10,11,14,0.20)");
  grad.addColorStop(0.75, "rgba(10,11,14,0.48)");
  grad.addColorStop(1, "rgba(10,11,14,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(110, 60, 292, 904);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 24);
  tex.anisotropy = 16;
  return tex;
}

function createRunwayNumberTex(numStr) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = "#e8ebef";
  ctx.font = "900 175px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(numStr, 128, 134);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildTIAHighlandComplex(
  scene,
  worldData,
  terrainSampler,
  rawDemSampler,
  surfaceSys,
  sharedUniforms,
  csm = null,
  highwayRefs = null,
  obstacleColliders = [],
  assetLib = null,
  colliderGrid = null
) {
  const grp = new THREE.Group();
  grp.name = "TIA_Highland_Complex";
  scene.add(grp);

  const refAsph = highwayRefs?.roadMats?.[0];
  const rwyPbr = assetLib?.pbr?.asphalt_04;
  const apronPbr = assetLib?.pbr?.concrete_floor_worn_001;
  const gravelPbr = assetLib?.pbr?.gravel_road;
  const rwyTex = createGroovedRunwayTexture();
  const rwyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: rwyTex,
    normalMap: rwyPbr?.normalMap || refAsph?.normalMap || null,
    roughnessMap: rwyPbr?.roughnessMap || null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.78,
    metalness: 0.05,
  });
  const taxiMat = new THREE.MeshStandardMaterial({
    color: rwyPbr ? 0x626770 : 0x353941,
    map: rwyPbr?.map || refAsph?.map || null,
    normalMap: rwyPbr?.normalMap || refAsph?.normalMap || null,
    roughnessMap: rwyPbr?.roughnessMap || null,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.82,
    metalness: 0.04,
  });
  const apronMat = new THREE.MeshStandardMaterial({
    color: apronPbr ? 0xd2d4d8 : 0x6b7078,
    map: apronPbr?.map || refAsph?.map || null,
    normalMap: apronPbr?.normalMap || refAsph?.normalMap || null,
    roughnessMap: apronPbr?.roughnessMap || null,
    aoMap: apronPbr?.aoMap || null,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.86,
    metalness: 0.03,
  });
  const whitePaintMat = new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const yellowPaintMat = new THREE.MeshStandardMaterial({ color: 0xdfa628, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const redSafetyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const resaMat = new THREE.MeshStandardMaterial({
    color: gravelPbr ? 0x7b7872 : 0x3a3e44,
    map: gravelPbr?.map || null,
    normalMap: gravelPbr?.normalMap || null,
    roughness: 0.88,
  });
  registerMaterialWithCSMAndShader(rwyMat, csm, "tia_rwy_grooved");
  registerMaterialWithCSMAndShader(taxiMat, csm, "tia_taxi");
  registerMaterialWithCSMAndShader(apronMat, csm, "tia_apron");

  function makeSWStripGeo(s0, s1, wMin, wMax, yOffset = 0.14, segsS = 16) {
    const pos = [];
    const uvs = [];
    for (let i = 0; i < segsS; i++) {
      const sa = THREE.MathUtils.lerp(s0, s1, i / segsS);
      const sb = THREE.MathUtils.lerp(s0, s1, (i + 1) / segsS);
      const ya = runwayElevationAtS(sa) + yOffset;
      const yb = runwayElevationAtS(sb) + yOffset;
      const a0 = fromRunwaySW(sa, wMin), a1 = fromRunwaySW(sa, wMax);
      const b0 = fromRunwaySW(sb, wMin), b1 = fromRunwaySW(sb, wMax);
      pos.push(
        a0.x, ya, a0.z, a1.x, ya, a1.z, b1.x, yb, b1.z,
        a0.x, ya, a0.z, b1.x, yb, b1.z, b0.x, yb, b0.z
      );
      uvs.push(0, i / segsS, 1, i / segsS, 1, (i + 1) / segsS, 0, i / segsS, 1, (i + 1) / segsS, 0, (i + 1) / segsS);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return g;
  }

  // 1. Sloped Runway 02/20 (3350m x 45m, +8.90m -> +31.50m) + 240m RESAs + Southern Turnpad
  const RWY_Y_OFF = 0.18;
  const rwyMesh = new THREE.Mesh(makeSWStripGeo(0, 3350, -22.5, 22.5, RWY_Y_OFF, 48), rwyMat);
  rwyMesh.receiveShadow = true;
  grp.add(rwyMesh);

  const resaS = new THREE.Mesh(makeSWStripGeo(-165, 0, -24, 24, RWY_Y_OFF - 0.02, 4), resaMat);
  const resaN = new THREE.Mesh(makeSWStripGeo(3350, 3515, -24, 24, RWY_Y_OFF - 0.02, 4), resaMat);
  const turnpad02 = new THREE.Mesh(makeSWStripGeo(18, 96, 22.0, 56.0, RWY_Y_OFF - 0.01, 4), rwyMat);
  resaS.receiveShadow = resaN.receiveShadow = turnpad02.receiveShadow = true;
  grp.add(resaS, resaN, turnpad02);

  // Runway White Markings + 02 / 20 Designators
  const whiteMarks = [];
  whiteMarks.push(makeSWStripGeo(10, 3340, -22.0, -21.2, RWY_Y_OFF + 0.03, 24));
  whiteMarks.push(makeSWStripGeo(10, 3340, 21.2, 22.0, RWY_Y_OFF + 0.03, 24));
  for (let s = 140; s <= 3200; s += 70) whiteMarks.push(makeSWStripGeo(s, s + 34, -0.45, 0.45, RWY_Y_OFF + 0.04, 1));
  for (let k = -18; k <= 18; k += 3.6) {
    if (Math.abs(k) < 1.5) continue;
    whiteMarks.push(makeSWStripGeo(18, 48, k - 0.9, k + 0.9, RWY_Y_OFF + 0.04, 1));
    whiteMarks.push(makeSWStripGeo(3302, 3332, k - 0.9, k + 0.9, RWY_Y_OFF + 0.04, 1));
  }
  for (const sA of [300, 3000]) {
    whiteMarks.push(makeSWStripGeo(sA, sA + 45, -10.5, -5.5, RWY_Y_OFF + 0.04, 1));
    whiteMarks.push(makeSWStripGeo(sA, sA + 45, 5.5, 10.5, RWY_Y_OFF + 0.04, 1));
  }
  const whiteMarksMesh = new THREE.Mesh(mergeGeometries(whiteMarks, false), whitePaintMat);
  whiteMarksMesh.receiveShadow = true;
  grp.add(whiteMarksMesh);

  const rwyYaw = Math.atan2(RWY_UX, RWY_UZ);
  for (const [label, sPos, yawOff] of [["02", 82, 0], ["20", 3268, Math.PI]]) {
    const dp = fromRunwaySW(sPos, 0);
    const numMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 22),
      new THREE.MeshStandardMaterial({ map: createRunwayNumberTex(label), transparent: true, alphaTest: 0.25, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -3 })
    );
    numMesh.rotation.order = "YXZ";
    numMesh.rotation.set(-Math.PI * 0.5, rwyYaw + yawOff, 0);
    numMesh.position.set(dp.x, runwayElevationAtS(sPos) + RWY_Y_OFF + 0.05, dp.z);
    grp.add(numMesh);
  }

  // 2. 2026 Parallel Taxiway P (172.5m West Offset), S, T, U, U1, H, F, B, C, D, E + International/Domestic/Remote/Hangar Aprons
  const twGeos = [
    makeSWStripGeo(40, 3290, -186.0, -159.0, RWY_Y_OFF - 0.02, 36), // Parallel Taxiway P (w = -172.5m exact!)
    makeSWStripGeo(1320, 2120, 148, 198, RWY_Y_OFF - 0.02, 8),     // East-Side Hangar Apron
  ];
  for (const [sc, wA, wB] of [
    [60, -172.5, -22], [680, -172.5, -22], [1220, -172.5, -22], [1560, -172.5, -22],
    [1860, -172.5, -22], [2240, -172.5, -22], [2620, -172.5, -22], [3040, -172.5, -22], [3280, -172.5, -22],
    [1320, 22, 165], [1720, 22, 185], [2060, 22, 185],
  ]) {
    twGeos.push(makeSWStripGeo(sc - 12.5, sc + 12.5, Math.min(wA, wB), Math.max(wA, wB), RWY_Y_OFF - 0.025, 2));
  }
  const taxiMesh = new THREE.Mesh(mergeGeometries(twGeos, false), taxiMat);
  taxiMesh.receiveShadow = true;
  grp.add(taxiMesh);

  // Continuous Sloped International, Domestic (D1/D2/D3) & NW Remote Aprons
  const apronMesh = new THREE.Mesh(makeSWStripGeo(1525, 2860, -175, -45, RWY_Y_OFF - 0.03, 22), apronMat);
  apronMesh.receiveShadow = true;
  grp.add(apronMesh);

  // Golden-Yellow Taxiway P Centerline, Edge Stripes, Turnpad 11m Safety Edge, Apron Lead-Ins & Helipads
  const yMarks = [
    makeSWStripGeo(50, 3280, -172.85, -172.15, RWY_Y_OFF + 0.02, 28), // P Centerline (-172.5m)
    makeSWStripGeo(50, 3280, -184.5, -184.1, RWY_Y_OFF + 0.02, 24),
    makeSWStripGeo(50, 3280, -160.9, -160.5, RWY_Y_OFF + 0.02, 24),
    makeSWStripGeo(22, 92, 54.0, 54.6, RWY_Y_OFF + 0.02, 2), // Turnpad 11m edge safety mark
  ];
  for (const sc of [60, 680, 1220, 1560, 1860, 2240, 2620, 3040, 3280]) {
    yMarks.push(makeSWStripGeo(sc - 0.35, sc + 0.35, -172.5, -24, RWY_Y_OFF + 0.02, 1));
    // Runway Holding Position Bars at w = -42m
    yMarks.push(makeSWStripGeo(sc - 11, sc + 11, -43.0, -42.2, RWY_Y_OFF + 0.025, 1));
  }
  for (const standS of [1590, 1650, 1710, 1770, 1830, 1890, 1950, 2060, 2120, 2180, 2240, 2300, 2360, 2420, 2560, 2640, 2720]) {
    yMarks.push(makeSWStripGeo(standS - 0.3, standS + 0.3, -155, -75, RWY_Y_OFF + 0.02, 1));
  }
  grp.add(new THREE.Mesh(mergeGeometries(yMarks, false), yellowPaintMat));

  // 13 Helipad Circles (H) on Domestic/East Heli Apron (s=2480..2800, w=-95..-65 + w=+155)
  const heliCircles = [];
  for (let h = 0; h < 13; h++) {
    const hs = 2470 + (h % 7) * 48;
    const hw = h < 7 ? -72 : -118;
    const g = new THREE.RingGeometry(4.8, 5.4, 16).toNonIndexed();
    g.rotateX(-Math.PI * 0.5);
    const hp = fromRunwaySW(hs, hw);
    g.translate(hp.x, runwayElevationAtS(hs) + RWY_Y_OFF + 0.03, hp.z);
    heliCircles.push(g);
  }
  grp.add(new THREE.Mesh(mergeGeometries(heliCircles, false), yellowPaintMat));

  // 3. Complete Landside Drivable Boulevard, Central Roundabout, Parking Plazas & Exit Ramp Meshes (3 draws total!)
  const landsideLoop = getTIALandsideRoadLoop(rawDemSampler);
  const loopGeos = [];
  const greenWalkGeos = [];
  const pushRoadMesh = (pts, hw, isGreenWalk = false) => {
    const pos = [], uvs = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const p0 = a.s !== undefined ? fromRunwaySW(a.s, a.w) : { x: a.x, z: a.z };
      const p1 = b.s !== undefined ? fromRunwaySW(b.s, b.w) : { x: b.x, z: b.z };
      const dx = p1.x - p0.x, dz = p1.z - p0.z;
      const l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * hw, nz = (dx / l) * hw;
      pos.push(
        p0.x - nx, a.y, p0.z - nz, p0.x + nx, a.y, p0.z + nz, p1.x + nx, b.y, p1.z + nz,
        p0.x - nx, a.y, p0.z - nz, p1.x + nx, b.y, p1.z + nz, p1.x - nx, b.y, p1.z - nz
      );
      uvs.push(0, i, 1, i, 1, i + 1, 0, i, 1, i + 1, 0, i + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    if (isGreenWalk) greenWalkGeos.push(g);
    else loopGeos.push(g);
  };
  pushRoadMesh(landsideLoop.blvdPts, 8.8);
  pushRoadMesh(landsideLoop.rbtPts, 7.8);
  pushRoadMesh(landsideLoop.intlExitPts, 7.6);
  pushRoadMesh(landsideLoop.domPts, 7.4);
  // Solid Annular Roundabout Apron Disc around Welcome-to-TIA island (eliminates all inner/outer triangle gaps!)
  const rbtRing = new THREE.RingGeometry(13.8, 31.5, 36).toNonIndexed();
  rbtRing.rotateX(-Math.PI * 0.5);
  const rbtCtr = fromRunwaySW(1675, -246);
  rbtRing.translate(rbtCtr.x, 23.54, rbtCtr.z);
  loopGeos.push(rbtRing);
  // Green painted left-hand pedestrian path along concrete descent ramp!
  pushRoadMesh(landsideLoop.intlExitPts.slice(5, 14).map((p) => ({ ...p, w: p.w - 5.2, y: p.y + 0.03 })), 1.4, true);

  for (const pl of landsideLoop.plazas) {
    const a0 = fromRunwaySW(pl.sMin, pl.wMin), a1 = fromRunwaySW(pl.sMin, pl.wMax);
    const b0 = fromRunwaySW(pl.sMax, pl.wMin), b1 = fromRunwaySW(pl.sMax, pl.wMax);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.Float32BufferAttribute([
      a0.x, pl.y, a0.z, a1.x, pl.y, a1.z, b1.x, pl.y, b1.z,
      a0.x, pl.y, a0.z, b1.x, pl.y, b1.z, b0.x, pl.y, b0.z,
    ], 3));
    pg.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    pg.computeVertexNormals();
    loopGeos.push(pg);
  }
  const landRoadsMesh = new THREE.Mesh(mergeGeometries(loopGeos, false), taxiMat);
  landRoadsMesh.receiveShadow = true;
  grp.add(landRoadsMesh);
  if (greenWalkGeos.length) {
    const gwMesh = new THREE.Mesh(mergeGeometries(greenWalkGeos, false), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72, polygonOffset: true, polygonOffsetFactor: -1 }));
    grp.add(gwMesh);
  }

  // 4. Cat-I Approach Light Trestles South of RWY 02 (870m)
  const trestleRedMat = new THREE.MeshStandardMaterial({ color: 0xc9382e, roughness: 0.65, metalness: 0.25 });
  const trestleWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.65, metalness: 0.2 });
  const approachBulbMat = new THREE.MeshStandardMaterial({ color: 0xffe8b0, emissive: 0xffd27d, emissiveIntensity: 1.9 });
  const catIInstPosts = [], catICrossbars = [], catIBulbs = [];
  for (let s = -45; s >= -870; s -= 55) {
    const p = fromRunwaySW(s, 0);
    const groundY = terrainSampler(p.x, p.z);
    const targetLightY = Math.max(8.90 + s * 0.004, groundY + 7.4);
    const barW = Math.abs(s + 300) < 40 ? 22.0 : 12.5;
    catICrossbars.push({ x: p.x, y: targetLightY, z: p.z, w: barW });
    for (const side of [-barW * 0.42, barW * 0.42]) {
      const pierXZ = fromRunwaySW(s, side);
      const blockedByRoad = surfaceSys?.isPointInAsphaltOrJunction ? surfaceSys.isPointInAsphaltOrJunction(pierXZ.x, pierXZ.z, -1, 1.8, 3) : false;
      if (!blockedByRoad) {
        const py = terrainSampler(pierXZ.x, pierXZ.z);
        catIInstPosts.push({ x: pierXZ.x, y: py + (targetLightY - py) * 0.5, z: pierXZ.z, h: targetLightY - py, red: Math.round((-s) / 55) % 2 === 0 });
      }
    }
    for (let b = -2; b <= 2; b++) {
      const bp = fromRunwaySW(s, b * 1.9);
      catIBulbs.push([bp.x, targetLightY + 0.35, bp.z]);
    }
  }
  const dummy = new THREE.Object3D();
  const addPostBatch = (arr, mat) => {
    if (!arr.length) return;
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 1, 0.45), mat, arr.length);
    arr.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, rwyYaw, 0);
      dummy.scale.set(1, p.h, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grp.add(inst);
  };
  addPostBatch(catIInstPosts.filter((p) => p.red), trestleRedMat);
  addPostBatch(catIInstPosts.filter((p) => !p.red), trestleWhiteMat);

  const barInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.38, 0.45), trestleRedMat, catICrossbars.length);
  catICrossbars.forEach((b, idx) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, rwyYaw, 0);
    dummy.scale.set(b.w, 1, 1);
    dummy.updateMatrix();
    barInst.setMatrixAt(idx, dummy.matrix);
  });
  barInst.instanceMatrix.needsUpdate = true;
  grp.add(barInst);

  const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 6, 6), approachBulbMat, catIBulbs.length);
  catIBulbs.forEach((b, idx) => {
    dummy.position.set(b[0], b[1], b[2]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(idx, dummy.matrix);
  });
  bulbInst.instanceMatrix.needsUpdate = true;
  grp.add(bulbInst);

  // 5. Complete Architectural Complex, Gates, Terminals, Hangars, Fuel Depot, Perimeter Wall & Chainlink Fence
  const rampInfo = getTIARampInfo(rawDemSampler);
  const complex = buildTIAAirportComplex({
    scene,
    grp,
    fromRunwaySW,
    runwayElevationAtS,
    terrainSampler,
    rwyYaw,
    rampInfo,
    surfaceSys,
    csm,
    obstacleColliders,
    colliderGrid,
    assetLib,
  });

  // 6. Real 3D Airbus A319 & A330 Aircraft on International Aprons + Airborne Jets
  function createAirlinerMesh(kind = "a319", isParked = true, scaleMul = 1.0, fallbackTailHex = 0x1565c0) {
    const modelKey = kind === "widebody" ? "tia_widebody" : "tia_a319";
    const srcModel = assetLib?.models?.[modelKey];
    if (srcModel) {
      const grpPlane = new THREE.Group();
      const clone = srcModel.clone();
      clone.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      if (scaleMul !== 1.0) clone.scale.setScalar(scaleMul);
      if (kind === "widebody" && isParked) {
        const gearLift = 1.45 * scaleMul;
        clone.position.y += gearLift;
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.42, metalness: 0.65 });
        const tireMat = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.88 });
        const noseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scaleMul, 0.16 * scaleMul, 3.2 * scaleMul, 8), darkMat);
        noseStrut.position.set(0, 1.85 * scaleMul, 21.5 * scaleMul);
        grpPlane.add(noseStrut);
        for (const ns of [-0.36, 0.36]) {
          const nw = new THREE.Mesh(new THREE.CylinderGeometry(0.52 * scaleMul, 0.52 * scaleMul, 0.32 * scaleMul, 12), tireMat);
          nw.rotation.z = Math.PI / 2;
          nw.position.set(ns * scaleMul, 0.52 * scaleMul, 21.5 * scaleMul);
          grpPlane.add(nw);
        }
        for (const side of [-1, 1]) {
          const mStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * scaleMul, 0.24 * scaleMul, 3.6 * scaleMul, 8), darkMat);
          mStrut.position.set(side * 5.2 * scaleMul, 2.1 * scaleMul, -1.2 * scaleMul);
          grpPlane.add(mStrut);
          for (const dz of [-0.85, 0.85]) {
            for (const dx of [-0.42, 0.42]) {
              const mw = new THREE.Mesh(new THREE.CylinderGeometry(0.68 * scaleMul, 0.68 * scaleMul, 0.38 * scaleMul, 12), tireMat);
              mw.rotation.z = Math.PI / 2;
              mw.position.set((side * 5.2 + dx) * scaleMul, 0.68 * scaleMul, (-1.2 + dz) * scaleMul);
              grpPlane.add(mw);
            }
          }
        }
      }
      grpPlane.add(clone);
      return grpPlane;
    }
    const plane = new THREE.Group();
    const scale = scaleMul;
    const fuseMat = new THREE.MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.30, metalness: 0.14 });
    const tMat = new THREE.MeshStandardMaterial({ color: fallbackTailHex, roughness: 0.42 });
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.7 * scale, 1.75 * scale, 26 * scale, 12), fuseMat);
    fuse.rotation.x = Math.PI / 2; fuse.position.y = 3.25 * scale;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(28 * scale, 0.42 * scale, 4.4 * scale), fuseMat);
    wing.position.set(0, 2.75 * scale, 0.5 * scale);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45 * scale, 5.8 * scale, 3.8 * scale), tMat);
    tail.position.set(0, 6.4 * scale, -13.2 * scale);
    plane.add(fuse, wing, tail);
    return plane;
  }

  for (const st of [
    { s: 1645, w: -118, kind: "widebody", scale: 0.92, tail: 0x0d47a1 },
    { s: 1758, w: -115, kind: "widebody", scale: 1.00, tail: 0xc62828 },
    { s: 1868, w: -124, kind: "a319", scale: 1.00, tail: 0x2e7d32 },
  ]) {
    const pp = fromRunwaySW(st.s, st.w);
    const py = runwayElevationAtS(st.s) + RWY_Y_OFF;
    const pl = createAirlinerMesh(st.kind, true, st.scale, st.tail);
    pl.position.set(pp.x, py, pp.z);
    pl.rotation.y = rwyYaw - Math.PI * 0.5;
    grp.add(pl);

    // Solid fuselage + wings colliders for parked airliners (`parked_airliner`)
    const planeYaw = rwyYaw - Math.PI * 0.5;
    const span = st.kind === "widebody" ? 38 * st.scale : 32 * st.scale;
    const fuseLen = st.kind === "widebody" ? 42 * st.scale : 33 * st.scale;
    obstacleColliders.push({ x: pp.x, z: pp.z, w: 5.5, d: fuseLen, rot: planeYaw, kind: "parked_airliner" });
    obstacleColliders.push({ x: pp.x, z: pp.z, w: span, d: 6.2, rot: planeYaw, kind: "parked_airliner" });
    complex?.airportPhys?.registerParkedAirliner?.(pp.x, pp.z, span, fuseLen, planeYaw);
  }

  // Active Spooling Departure Jet facing East along s=1692, w=-102 (rear jet-blast projects West onto Apron w=-112..-147!)
  const spPt = fromRunwaySW(1692, -102);
  const spY = runwayElevationAtS(1692) + RWY_Y_OFF;
  const spYaw = rwyYaw - Math.PI * 0.5; // Nose +East (+W), Tail/Exhaust -West (-W onto Apron!)
  const spMesh = createAirlinerMesh("a319", true, 1.0, 0xdc2626);
  spMesh.position.set(spPt.x, spY, spPt.z);
  spMesh.rotation.y = spYaw;
  grp.add(spMesh);
  obstacleColliders.push({ x: spPt.x, z: spPt.z, w: 5.2, d: 33.0, rot: spYaw, kind: "parked_airliner" });
  obstacleColliders.push({ x: spPt.x, z: spPt.z, w: 32.0, d: 6.0, rot: spYaw, kind: "parked_airliner" });
  const spoolingJet = {
    x: spPt.x,
    y: spY,
    z: spPt.z,
    exhaustDirX: -Math.sin(spYaw),
    exhaustDirZ: -Math.cos(spYaw),
    n1Pct: 84,
    active: true,
    coneLenM: 45.0,
    coneWidthM: 14.0,
    maxAccelMs2: 14.5,
    mesh: spMesh,
  };

  // Night Lights (Runway Edges, Both-End 3° PAPI Wingbars, Blue Taxiway P LEDs & Canopy/Sign Emissives)
  const nightLightsGroup = new THREE.Group();
  const rwyP0 = new THREE.Vector3(TIA_CONFIG.rwy02.x, TIA_CONFIG.rwy02.y + RWY_Y_OFF, TIA_CONFIG.rwy02.z);
  const rwyP1 = new THREE.Vector3(TIA_CONFIG.rwy20.x, TIA_CONFIG.rwy20.y + RWY_Y_OFF, TIA_CONFIG.rwy20.z);
  const edgeBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe492, emissiveIntensity: 3.0 });
  const blueTaxiMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x60a5fa, emissiveIntensity: 2.8 });
  const papiRedMat = new THREE.MeshStandardMaterial({ color: 0xff4444, emissive: 0xff2222, emissiveIntensity: 3.4 });
  const papiWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 3.2 });

  const edgeInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.8, 6, 6), edgeBulbMat, 58);
  let ebIdx = 0;
  for (let i = 0; i <= 28; i++) {
    const s = (i / 28) * 3350;
    const y = runwayElevationAtS(s) + RWY_Y_OFF + 0.45;
    for (const side of [-23.2, 23.2]) {
      const lp = fromRunwaySW(s, side);
      dummy.position.set(lp.x, y, lp.z);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      edgeInst.setMatrixAt(ebIdx++, dummy.matrix);
    }
  }
  edgeInst.instanceMatrix.needsUpdate = true;
  nightLightsGroup.add(edgeInst);

  // Blue LED Taxiway Edge Lights along Parallel Taxiway P
  const taxiBulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 6, 6), blueTaxiMat, 56);
  let tbIdx = 0;
  for (let i = 0; i < 28; i++) {
    const s = 60 + (i / 27) * 3220;
    const y = runwayElevationAtS(s) + RWY_Y_OFF + 0.35;
    for (const twSide of [-185.0, -160.0]) {
      const lp = fromRunwaySW(s, twSide);
      dummy.position.set(lp.x, y, lp.z);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      taxiBulbs.setMatrixAt(tbIdx++, dummy.matrix);
    }
  }
  taxiBulbs.instanceMatrix.needsUpdate = true;
  nightLightsGroup.add(taxiBulbs);

  // 3° PAPI Wingbars on BOTH Runway 02 & Runway 20 ends
  for (const sPapi of [310, 3040]) {
    for (let k = 0; k < 4; k++) {
      const pp = fromRunwaySW(sPapi, -28 - k * 4.2);
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.2), k < 2 ? papiRedMat : papiWhiteMat);
      b.position.set(pp.x, runwayElevationAtS(sPapi) + RWY_Y_OFF + 0.45, pp.z);
      b.rotation.y = rwyYaw;
      nightLightsGroup.add(b);
    }
  }
  nightLightsGroup.visible = false;
  grp.add(nightLightsGroup);

  const aiAircraft = [];
  for (let i = 0; i < 2; i++) {
    const plane = createAirlinerMesh(i === 0 ? "widebody" : "a319", false, 1.0, i === 0 ? 0xc62828 : 0x1565c0);
    grp.add(plane);
    aiAircraft.push({ mesh: plane, phase: i * 0.5, p0: rwyP0, p1: rwyP1 });
  }

  // 8. Hillside & Bare Side-Land Mini-Forest (strictly clear of Taxiway P, Landside Roads, Aprons, Hangars & Fuel Depot!)
  const tiaObstacles = obstacleColliders.filter((c) => {
    const sw = toRunwaySW(c.x, c.z);
    return sw.s >= -220 && sw.s <= 3550 && sw.w >= -420 && sw.w <= 420;
  });
  const canPlaceForestAt = (tx, tz) => {
    if (surfaceSys) {
      if (surfaceSys.sampleSurface(tx, tz).kind !== "terrain") return false;
      if (surfaceSys.isPointInAsphaltOrJunction(tx, tz, -1, 3.2, 2)) return false;
    }
    const { s, w } = toRunwaySW(tx, tz);
    // Keep runway safety strip, Parallel Taxiway P (-172.5m), aprons, terminals, parking, hangars & NOC clear
    if (s >= -80 && s <= 3450 && w >= -212 && w <= 215) return false;
    if (s >= 1340 && s <= 2400 && w >= -300 && w <= -45) return false;
    for (let k = 0; k < tiaObstacles.length; k++) {
      const c = tiaObstacles[k];
      if (Math.hypot(tx - c.x, tz - c.z) < Math.max(c.w || 4, c.d || 4) * 0.65 + 4.5) return false;
    }
    return true;
  };

  const treeBuckets = { pineA: [], pineB: [], canopy: [], maple: [] };
  const shrubList = [];
  const hash01 = (a, b) => {
    const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const tryAddForestTree = (sBase, wBase, sIdx, rIdx) => {
    const jS = (hash01(sIdx, rIdx * 3 + 1) - 0.5) * 14.0;
    const jW = (hash01(sIdx * 5 + 2, rIdx) - 0.5) * 12.0;
    const tp = fromRunwaySW(sBase + jS, wBase + jW);
    if (!canPlaceForestAt(tp.x, tp.z)) return;
    const ty = terrainSampler(tp.x, tp.z);
    const rotY = hash01(sIdx + 17, rIdx + 9) * Math.PI * 2;
    const sc = 0.78 + hash01(sIdx + 31, rIdx + 23) * 0.48;
    const totalTrees = treeBuckets.pineA.length + treeBuckets.pineB.length + treeBuckets.canopy.length + treeBuckets.maple.length;
    if (totalTrees >= 300) return;

    const rPick = hash01(sIdx * 7 + rIdx, 19);
    const entry = { x: tp.x, y: ty - 0.12, z: tp.z, rotY, scale: sc };
    if (rPick < 0.30) treeBuckets.pineA.push(entry);
    else if (rPick < 0.58) treeBuckets.pineB.push(entry);
    else if (rPick < 0.82) treeBuckets.canopy.push(entry);
    else treeBuckets.maple.push(entry);

    if (shrubList.length < 360) {
      const shS = sBase + jS + (hash01(sIdx, rIdx + 41) - 0.5) * 7.5;
      const shW = wBase + jW + (hash01(sIdx + 41, rIdx) - 0.5) * 7.5;
      const sp = fromRunwaySW(shS, shW);
      if (canPlaceForestAt(sp.x, sp.z)) {
        shrubList.push({ x: sp.x, y: terrainSampler(sp.x, sp.z) - 0.05, z: sp.z, rotY: rotY * 1.7, scale: 0.95 + hash01(sIdx + 3, rIdx + 11) * 0.85 });
      }
    }
  };

  for (let s = -90; s <= 3380; s += 26) {
    for (let r = 0; r < 5; r++) tryAddForestTree(s, 226 + r * 26, s, r);
  }
  for (let s = -80; s <= 860; s += 26) {
    for (let r = 0; r < 4; r++) tryAddForestTree(s, -220 - r * 22, s + 9000, r);
  }

  const emitForestGltf = (modelRoot, list, baseScale, cachePrefix) => {
    if (!modelRoot || !list.length) return false;
    modelRoot.updateMatrixWorld(true);
    const tmpM = new THREE.Matrix4();
    let idxMesh = 0;
    modelRoot.traverse((ch) => {
      if (!ch.isMesh || !ch.geometry) return;
      const srcM = Array.isArray(ch.material) ? ch.material[0] : ch.material;
      const m = srcM ? srcM.clone() : new THREE.MeshStandardMaterial({ color: 0x3a6428, roughness: 0.90 });
      m.side = THREE.DoubleSide;
      m.metalness = 0.0;
      m.roughness = 0.90;
      m.envMapIntensity = 0.25;
      if (cachePrefix.includes("shrub")) m.color.setHex(0x5f8545);
      if (m.map) { m.alphaTest = Math.max(m.alphaTest || 0, 0.36); m.transparent = false; }
      registerMaterialWithCSMAndShader(m, csm, `${cachePrefix}_${idxMesh}`);
      const inst = new THREE.InstancedMesh(ch.geometry, m, list.length);
      inst.castShadow = false;
      inst.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        const tr = list[i];
        dummy.position.set(tr.x, tr.y, tr.z);
        dummy.rotation.set(0, tr.rotY, 0);
        dummy.scale.setScalar(tr.scale * baseScale);
        dummy.updateMatrix();
        tmpM.multiplyMatrices(dummy.matrix, ch.matrixWorld);
        inst.setMatrixAt(i, tmpM);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      grp.add(inst);
      idxMesh++;
    });
    return idxMesh > 0;
  };
  emitForestGltf(assetLib?.models?.ktm_pine_tree, treeBuckets.pineA, 1.0, "tia_forest_pineA");
  emitForestGltf(assetLib?.models?.ktm_pine_tree_b, treeBuckets.pineB, 1.0, "tia_forest_pineB");
  emitForestGltf(assetLib?.models?.ktm_canopy_tree, treeBuckets.canopy, 1.05, "tia_forest_canopy");
  emitForestGltf(assetLib?.models?.ktm_maple_tree, treeBuckets.maple, 1.05, "tia_forest_maple");
  emitForestGltf(assetLib?.models?.ktm_forest_shrub, shrubList, 1.0, "tia_forest_shrub");

  return {
    grp,
    nightLightsGroup,
    aiAircraft,
    spoolingJet,
    rampInfo,
    complex,
    groundMeshes: [rwyMesh, resaS, resaN, turnpad02, taxiMesh, apronMesh, landRoadsMesh],
    setNightMode(isNight) {
      nightLightsGroup.visible = Boolean(isNight);
      for (const em of complex.nightEmissiveMats) {
        em.mat.emissiveIntensity = isNight ? em.nightI : em.dayI;
      }
    },
    update(dt, playerX, playerZ) {
      complex.update(dt, playerX, playerZ);
      const nearTIA = Math.hypot(playerX - 2050, playerZ + 725) < 1150;
      if (complex?.airportPhys?.sleepingProps) {
        for (const pr of complex.airportPhys.sleepingProps) {
          pr.mesh.visible = nearTIA;
        }
      }
      if (spoolingJet?.mesh) spoolingJet.mesh.visible = nearTIA;
    },
    forestStats: {
      pineA: treeBuckets.pineA.length,
      pineB: treeBuckets.pineB.length,
      canopy: treeBuckets.canopy.length,
      maple: treeBuckets.maple.length,
      shrubs: shrubList.length,
    },
  };
}
