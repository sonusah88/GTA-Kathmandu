import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  createAsphaltTextures,
  createThermoplasticMarkingsTexture,
  createZebraMarkingTexture,
} from "./textures.js";
import { createRoadAsphaltMaterial, registerMaterialWithCSMAndShader } from "./pbr_shaders.js";
import { createTSLRoadsideVergeMaterial } from "../src/shaders/tslKathmanduWeathering.js";
import { createMedianSoilTexture, createHighwayGantryTexture } from "./foliage_and_highway_textures.js";
import { createKMCFootpathPBR, createKMCTactileStripPBR, createKMCCurbstonePBR } from "../src/textures/KMCFootpathTextures.js";

function makeWBeamProfileGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.04, -0.18);
  shape.lineTo(0.05, -0.14);
  shape.lineTo(0.01, -0.04);
  shape.lineTo(0.01, 0.04);
  shape.lineTo(0.05, 0.14);
  shape.lineTo(-0.04, 0.18);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.0, bevelEnabled: false });
  geo.translate(0, 0, -0.5);
  return geo;
}

function makeBeveledCurbGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.12, 0);
  shape.lineTo(0.12, 0);
  shape.lineTo(0.08, 0.14);
  shape.lineTo(-0.10, 0.14);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 2.70,
    bevelEnabled: false,
  });
  geo.center();
  // Map U cleanly along the 2.70 m Z axis so 6 alternating 45 cm Royal Blue / Yellow blocks tile sharply!
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      const zNorm = (pos.getZ(i) / 2.70) + 0.5;
      const yNorm = Math.max(0, Math.min(1, 1.0 - (pos.getY(i) + 0.07) / 0.14));
      uv.setXY(i, zNorm, yNorm);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

/**
 * Builds the zero-Z-fighting Kathmandu Road, Filleted Intersection Apron,
 * Weathered Thermoplastic Markings, 3D Beveled Curbs & Sidewalk Paver System
 * driven directly from RoadSurfaceSystem so visible surfaces and physics align 1:1.
 */
export function buildRoadAndCurbSystem(scene, surfaceSys, sharedUniforms, csm, assetLib = null) {
  const procAsphalt = createAsphaltTextures();
  const cc0Asphalt = assetLib?.pbr?.asphalt_02;
  const roadTex = cc0Asphalt ? {
    map: cc0Asphalt.map,
    normalMap: cc0Asphalt.normalMap || procAsphalt.normalMap,
    roughnessMap: cc0Asphalt.roughnessMap || procAsphalt.roughnessMap,
    aoMap: cc0Asphalt.aoMap || procAsphalt.aoMap,
  } : procAsphalt;
  const markTex = createThermoplasticMarkingsTexture();
  const zebraTex = createZebraMarkingTexture();
  const walkTex = createKMCFootpathPBR(16, false);
  const tactileTex = createKMCTactileStripPBR(16, false);
  const blisterTex = createKMCTactileStripPBR(16, true);
  const kmcCurbTex = createKMCCurbstonePBR(16);

  const { roads, roadField, junctions, nearJunction, isPointInAsphaltOrJunction, terrainSampler } = surfaceSys;
  const barrierColliders = [];
  const medianColliders = [];

  // 2. Unified Asphalt Tier Meshes + Extruded Beveled Curbs & Solid Skirted Sidewalks
  const roadMats = [];
  const tierPos = [[], [], [], []];
  const tierUvs = [[], [], [], []];
  const tierUv2 = [[], [], [], []];

  const markPos = [];
  const markUvs = [];
  const zebraPos = [];
  const zebraUvs = [];

  const sidewalkPos = [];
  const sidewalkUvs = [];
  const tactilePos = [];
  const tactileUvs = [];
  const blisterPos = [];
  const blisterUvs = [];
  const skirtPos = [];
  const skirtUvs = [];
  const vergePos = [];
  const vergeUvs = [];
  const guardrailSamples = [];
  const curbSamples = [];
  const manholeSamples = [];
  const drainSamples = [];
  const medianSamples = [];
  const soilMedianSamples = [];
  const medianLightSamples = [];
  const studSamples = [];
  const bridgeRailSamples = [];
  const plantedMedianNodes = [];
  const greenbeltNodes = [];

  for (let si = 0; si < roadField.allSegs.length; si++) {
    const seg = roadField.allSegs[si];
    const { ri, x0, z0, y0: ay, x1, z1, y1: by, dx, dz, len, dirX, dirZ, hw, tier, br, hasRaisedMedian } = seg;
    const nx = -dirZ * hw, nz = dirX * hw;

    if (br && !seg.isFootBridge && !seg.isBridgeEnd && tier === 0 && len > 2.0) {
      const yaw = Math.atan2(dirX, dirZ);
      const midX = 0.5 * (x0 + x1), midZ = 0.5 * (z0 + z1);
      for (const side of [-1, 1]) {
        const rx = midX + (-dirZ * (hw + 0.18)) * side;
        const rz = midZ + (dirX * (hw + 0.18)) * side;
        // Place outer bridge barrier colliders STRICTLY on outer exposed river parapet edges (never across parallel/junction lanes!)
        if (!nearJunction(rx, rz, 9.5) && !isPointInAsphaltOrJunction(rx, rz, ri, 1.5, 3)) {
          barrierColliders.push({ x: rx, z: rz, w: 0.36, d: len, rot: yaw, kind: "bridge_railing" });
        }
      }
    }

    const v0 = (si % 8) * (len / 16.0);
    const v1 = v0 + len / 16.0;
    const midRoadX = 0.5 * (x0 + x1), midRoadZ = 0.5 * (z0 + z1);
    const splitSingleMedian = hasRaisedMedian && !br && tier === 1 && !nearJunction(midRoadX, midRoadZ, 13.8);
    // Strict non-coplanar vertical Y layering by road tier (bridge > arterial > street > alley)
    const tierLift = tier === 0 ? 0.014 : (tier === 1 ? 0.010 : (tier === 2 ? 0.005 : 0.0));
    const ly0 = ay + tierLift;
    const ly1 = by + tierLift;

    const emitCarriageRibbon = (inOff, outOff) => {
      const iX = -dirZ * inOff, iZ = dirX * inOff;
      const oX = -dirZ * outOff, oZ = dirX * outOff;
      tierPos[tier].push(
        x0 + iX, ly0, z0 + iZ, x0 + oX, ly0, z0 + oZ, x1 + oX, ly1, z1 + oZ,
        x0 + iX, ly0, z0 + iZ, x1 + oX, ly1, z1 + oZ, x1 + iX, ly1, z1 + iZ
      );
      tierUvs[tier].push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
      tierUv2[tier].push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
    };

    if (splitSingleMedian) {
      // Un-blended Left & Right LHT carriageways leaving central divider corridor clear
      emitCarriageRibbon(-hw, -0.94);
      emitCarriageRibbon(0.94, hw);
    } else {
      emitCarriageRibbon(-hw, hw);
    }

    const j0 = tier <= 2 && len > 4.0 ? nearJunction(x0, z0, 13.2) : null;
    const j1 = tier <= 2 && len > 4.0 ? nearJunction(x1, z1, 13.2) : null;

    // Thermoplastic lane lines + zebra crossings stopped cleanly behind junctions
    if (tier <= 2 && len > 4.0) {
      const trim0 = j0 ? Math.min(len * 0.38, 12.5) : 0;
      const trim1 = j1 ? Math.min(len * 0.38, 12.5) : 0;
      if (len - trim0 - trim1 > 2.5) {
        const mx0 = x0 + dirX * trim0, mz0 = z0 + dirZ * trim0;
        const mx1 = x1 - dirX * trim1, mz1 = z1 - dirZ * trim1;
        const my0 = ay + (by - ay) * (trim0 / len) + 0.028;
        const my1 = by - (by - ay) * (trim1 / len) + 0.028;
        const mv0 = trim0 / 16.0, mv1 = (len - trim1) / 16.0;
        const pushMarkRibbon = (inOff, outOff) => {
          const iX = -dirZ * inOff, iZ = dirX * inOff;
          const oX = -dirZ * outOff, oZ = dirX * outOff;
          markPos.push(
            mx0 + iX, my0, mz0 + iZ, mx0 + oX, my0, mz0 + oZ, mx1 + oX, my1, mz1 + oZ,
            mx0 + iX, my0, mz0 + iZ, mx1 + oX, my1, mz1 + oZ, mx1 + iX, my1, mz1 + iZ
          );
          markUvs.push(0, mv0, 1, mv0, 1, mv1, 0, mv0, 1, mv1, 0, mv1);
        };
        if (splitSingleMedian) {
          pushMarkRibbon(-hw * 0.94, -1.04);
          pushMarkRibbon(1.04, hw * 0.94);
        } else {
          pushMarkRibbon(-hw * 0.93, hw * 0.93);
        }

        if ((j0 || j1) && Math.hypot(x0, z0) < 2400 && len > 16.0) {
          const atStart = Boolean(j0);
          const tCenter = atStart ? trim0 + 1.9 : len - trim1 - 1.9;
          const zx0 = x0 + dirX * (tCenter - 1.8), zz0 = z0 + dirZ * (tCenter - 1.8);
          const zx1 = x0 + dirX * (tCenter + 1.8), zz1 = z0 + dirZ * (tCenter + 1.8);
          const zy = ay + (by - ay) * (tCenter / len) + 0.034;
          const znx = -dirZ * (hw * 0.88), znz = dirX * (hw * 0.88);
          zebraPos.push(
            zx0 - znx, zy, zz0 - znz, zx0 + znx, zy, zz0 + znz, zx1 + znx, zy, zz1 + znz,
            zx0 - znx, zy, zz0 - znz, zx1 + znx, zy, zz1 + znz, zx1 - znx, zy, zz1 - znz
          );
          zebraUvs.push(0, atStart ? 1 : 0, 1, atStart ? 1 : 0, 1, atStart ? 0 : 1, 0, atStart ? 1 : 0, 1, atStart ? 0 : 1, 0, atStart ? 0 : 1);
        }
      }
    }

    // Unified Extruded Beveled Blue/Yellow Curb + Top KMC Interlocking Brick Footpath Deck (+0.14m)
    // Expands seamlessly across any service-road gap (ZERO mud trench!) + switches to warning blisters near zebra crossings
    if (!br && (tier === 1 || tier === 2) && Math.hypot(x0, z0) < 2400 && (seg.footpathW || 0) > 0) {
      const fW = seg.footpathW || 4.4;
      const wCurbOut = hw + 0.24;
      const deckY0 = ay + 0.18;
      const deckY1 = by + 0.18;
      const vTile0 = 0;
      const vTile1 = len / 2.60; // Exact 2.60 m real-world course scaling (zero blur!)
      const isCrossApproach = Boolean(j0 || j1) && Math.hypot(x0, z0) < 2300;

      for (const side of [-1, 1]) {
        const curbTestX = 0.5 * (x0 + x1) + (-dirZ * (hw + 0.35)) * side;
        const curbTestZ = 0.5 * (z0 + z1) + (dirX * (hw + 0.35)) * side;
        if (
          nearJunction(curbTestX, curbTestZ, 5.0) ||
          isPointInAsphaltOrJunction(curbTestX, curbTestZ, ri, -0.35, 2)
        ) continue;

        const midX = 0.5 * (x0 + x1) + (-dirZ * (hw + 2.2)) * side;
        const midZ = 0.5 * (z0 + z1) + (dirX * (hw + 2.2)) * side;

        // Check outward up to 11.5 m for a parallel service road / adjacent street -> cover 100% of remaining gap!
        let actualOutW = hw + fW;
        let outY0 = deckY0;
        let outY1 = deckY1;
        if (surfaceSys.queryNearestRoadCorridor) {
          for (let probe = hw + 1.2; probe <= hw + fW + 10.5; probe += 1.2) {
            const px = 0.5 * (x0 + x1) + (-dirZ * probe) * side;
            const pz = 0.5 * (z0 + z1) + (dirX * probe) * side;
            const adj = surfaceSys.queryNearestRoadCorridor(px, pz);
            if (adj && adj.seg.ri !== ri && !adj.seg.br && adj.dist <= adj.halfW + 0.5) {
              const distToAdjEdge = Math.hypot(adj.roadX - 0.5 * (x0 + x1), adj.roadZ - 0.5 * (z0 + z1)) - (adj.halfW || 3.8);
              if (adj.seg.tier === 1 && seg.splitCarriageway && distToAdjEdge < hw + 2.5) {
                actualOutW = 0; // Narrow central divider strip between split Tier-1 carriageways -> handled by RoadDividerBuilder
              } else {
                actualOutW = Math.max(hw + 2.0, Math.min(hw + fW + 9.5, distToAdjEdge + 0.15));
                const adjDeck = adj.roadY + 0.18;
                outY0 = adjDeck;
                outY1 = adjDeck;
              }
              break;
            }
          }
        }
        if (actualOutW <= hw + 0.9) continue;

        const i0x = x0 + (-dirZ * (hw + 0.18)) * side, i0z = z0 + (dirX * (hw + 0.18)) * side;
        const o0x = x0 + (-dirZ * actualOutW) * side, o0z = z0 + (dirX * actualOutW) * side;

        const i1x = x1 + (-dirZ * (hw + 0.18)) * side, i1z = z1 + (dirX * (hw + 0.18)) * side;
        const o1x = x1 + (-dirZ * actualOutW) * side, o1z = z1 + (dirX * actualOutW) * side;

        if (
          isPointInAsphaltOrJunction(i0x, i0z, ri, -0.35, 2) ||
          isPointInAsphaltOrJunction(i1x, i1z, ri, -0.35, 2)
        ) continue;

        // Non-overlapping Split Ribbon Builder: Inner Brick -> Tactile/Blister Strip -> Outer Brick (ZERO coplanar Z-fighting!)
        const inW = hw + 0.18;
        const tInW = hw + 1.15;
        const tOutW = Math.min(actualOutW - 0.18, tInW + 0.38);
        const totalSpanW = Math.max(0.5, actualOutW - inW);
        const hasSplitTactile = (tOutW - tInW >= 0.28) && (actualOutW - tOutW >= 0.14);

        const emitDeckQuad = (posArr, uvArr, wA, wB, uA, uB, yBias = 0) => {
          const ax0 = x0 + (-dirZ * wA) * side, az0 = z0 + (dirX * wA) * side;
          const bx0 = x0 + (-dirZ * wB) * side, bz0 = z0 + (dirX * wB) * side;
          const ax1 = x1 + (-dirZ * wA) * side, az1 = z1 + (dirX * wA) * side;
          const bx1 = x1 + (-dirZ * wB) * side, bz1 = z1 + (dirX * wB) * side;
          const fA = (wA - inW) / totalSpanW;
          const fB = (wB - inW) / totalSpanW;
          const ya0 = THREE.MathUtils.lerp(deckY0, outY0, fA) + yBias;
          const yb0 = THREE.MathUtils.lerp(deckY0, outY0, fB) + yBias;
          const ya1 = THREE.MathUtils.lerp(deckY1, outY1, fA) + yBias;
          const yb1 = THREE.MathUtils.lerp(deckY1, outY1, fB) + yBias;
          if (side > 0) {
            posArr.push(
              ax0, ya0, az0, bx0, yb0, bz0, bx1, yb1, bz1,
              ax0, ya0, az0, bx1, yb1, bz1, ax1, ya1, az1
            );
            uvArr.push(uA, vTile0, uB, vTile0, uB, vTile1, uA, vTile0, uB, vTile1, uA, vTile1);
          } else {
            posArr.push(
              ax0, ya0, az0, bx1, yb1, bz1, bx0, yb0, bz0,
              ax0, ya0, az0, ax1, ya1, az1, bx1, yb1, bz1
            );
            uvArr.push(uA, vTile0, uB, vTile1, uB, vTile0, uA, vTile0, uA, vTile1, uB, vTile1);
          }
        };

        if (hasSplitTactile) {
          emitDeckQuad(sidewalkPos, sidewalkUvs, inW, tInW, 0.0, (tInW - inW) / 2.00, 0.0);
          const tPos = isCrossApproach ? blisterPos : tactilePos;
          const tUvs = isCrossApproach ? blisterUvs : tactileUvs;
          emitDeckQuad(tPos, tUvs, tInW, tOutW, 0.0, 1.0, 0.002);
          emitDeckQuad(sidewalkPos, sidewalkUvs, tOutW, actualOutW, (tOutW - inW) / 2.00, totalSpanW / 2.00, 0.0);
        } else {
          emitDeckQuad(sidewalkPos, sidewalkUvs, inW, actualOutW, 0.0, totalSpanW / 2.00, 0.0);
        }

        // Vertical -1.20 m concrete retaining wall ONLY on outer exposed edges (no exposed dirt trench slopes!)
        const oMidX = 0.5 * (o0x + o1x), oMidZ = 0.5 * (o0z + o1z);
        const tMid = terrainSampler(oMidX, oMidZ);
        const yaw = Math.atan2(dirX, dirZ);
        if (
          tMid < Math.min(outY0, outY1) - 0.16 &&
          !isPointInAsphaltOrJunction(oMidX, oMidZ, ri, 0.45, 3) &&
          !nearJunction(oMidX, oMidZ, 9.5)
        ) {
          const drop0 = outY0 - 1.20;
          const drop1 = outY1 - 1.20;
          skirtPos.push(
            o0x, outY0, o0z, o0x, drop0, o0z, o1x, drop1, o1z,
            o0x, outY0, o0z, o1x, drop1, o1z, o1x, outY1, o1z
          );
          skirtUvs.push(0, vTile0, 1, vTile0, 1, vTile1, 0, vTile0, 1, vTile1, 0, vTile1);

          // Galvanized double-rail steel highway guardrail along Tier-1 elevated/embanked shoulders
          if (tier === 1 && len >= 2.2 && !nearJunction(oMidX, oMidZ, 16.0) && guardrailSamples.length < 2200) {
            const gInX = oMidX - (-dirZ * 0.16) * side;
            const gInZ = oMidZ - (dirX * 0.16) * side;
            const gOutY = 0.5 * (outY0 + outY1);
            guardrailSamples.push([gInX, gOutY, gInZ, yaw, len + 0.08]);
          }
        } else if (
          tier === 1 &&
          !isPointInAsphaltOrJunction(oMidX, oMidZ, ri, 0.8, 3) &&
          !nearJunction(oMidX, oMidZ, 11.0)
        ) {
          // Earthy grassy verge strip (1.15 m) along outer KMC brick footpath edge
          const vW = actualOutW + 1.15;
          const vo0x = x0 + (-dirZ * vW) * side, vo0z = z0 + (dirX * vW) * side;
          const vo1x = x1 + (-dirZ * vW) * side, vo1z = z1 + (dirX * vW) * side;
          const vy0 = terrainSampler(vo0x, vo0z) + 0.02;
          const vy1 = terrainSampler(vo1x, vo1z) + 0.02;
          if (!isPointInAsphaltOrJunction(0.5 * (vo0x + vo1x), 0.5 * (vo0z + vo1z), ri, 0.4, 3)) {
            if (side > 0) {
              vergePos.push(
                o0x, outY0 - 0.02, o0z, vo0x, vy0, vo0z, vo1x, vy1, vo1z,
                o0x, outY0 - 0.02, o0z, vo1x, vy1, vo1z, o1x, outY1 - 0.02, o1z
              );
              vergeUvs.push(0, vTile0, 0.6, vTile0, 0.6, vTile1, 0, vTile0, 0.6, vTile1, 0, vTile1);
            } else {
              vergePos.push(
                o0x, outY0 - 0.02, o0z, vo1x, vy1, vo1z, vo0x, vy0, vo0z,
                o0x, outY0 - 0.02, o0z, o1x, outY1 - 0.02, o1z, vo1x, vy1, vo1z
              );
              vergeUvs.push(0, vTile0, 0.6, vTile1, 0.6, vTile0, 0, vTile0, 0, vTile1, 0.6, vTile1);
            }
          }
        }
      }
    } else if (!br && tier === 3 && Math.hypot(x0, z0) < 2300 && len > 2.5) {
      // Tier 3 Alley Concrete Shoulder (no deep trenches)
      const wShOut = hw + 0.42;
      const shY0 = ay + 0.02;
      const shY1 = by + 0.02;
      const e0Toe = shY0 - 1.20, e1Toe = shY1 - 1.20;

      for (const side of [-1, 1]) {
        const midX = 0.5 * (x0 + x1) + (-dirZ * (hw + 0.6)) * side;
        const midZ = 0.5 * (z0 + z1) + (dirX * (hw + 0.6)) * side;
        if (
          nearJunction(midX, midZ, 6.2) ||
          isPointInAsphaltOrJunction(midX, midZ, ri, 0.25, 3)
        ) continue;

        const c0x = x0 + (-dirZ * hw) * side, c0z = z0 + (dirX * hw) * side;
        const o0x = x0 + (-dirZ * wShOut) * side, o0z = z0 + (dirX * wShOut) * side;
        const c1x = x1 + (-dirZ * hw) * side, c1z = z1 + (dirX * hw) * side;
        const o1x = x1 + (-dirZ * wShOut) * side, o1z = z1 + (dirX * wShOut) * side;

        if (
          isPointInAsphaltOrJunction(o0x, o0z, ri, 0.40, 3) ||
          isPointInAsphaltOrJunction(o1x, o1z, ri, 0.40, 3)
        ) continue;

        if (side > 0) {
          sidewalkPos.push(
            c0x, ay - 0.01, c0z, o0x, shY0, o0z, o1x, shY1, o1z,
            c0x, ay - 0.01, c0z, o1x, shY1, o1z, c1x, by - 0.01, c1z
          );
          sidewalkUvs.push(0, v0 * 1.5, 0.25, v0 * 1.5, 0.25, v1 * 1.5, 0, v0 * 1.5, 0.25, v1 * 1.5, 0, v1 * 1.5);
        } else {
          sidewalkPos.push(
            c0x, ay - 0.01, c0z, o1x, shY1, o1z, o0x, shY0, o0z,
            c0x, ay - 0.01, c0z, c1x, by - 0.01, c1z, o1x, shY1, o1z
          );
          sidewalkUvs.push(0, v0 * 1.5, 0.25, v1 * 1.5, 0.25, v0 * 1.5, 0, v0 * 1.5, 0, v1 * 1.5, 0.25, v1 * 1.5);
        }
        skirtPos.push(
          o0x, shY0, o0z, o0x, e0Toe, o0z, o1x, e1Toe, o1z,
          o0x, shY0, o0z, o1x, e1Toe, o1z, o1x, shY1, o1z
        );
        skirtUvs.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
      }
    }

    if (!br && (tier === 1 || tier === 2) && Math.hypot(x0, z0) < 2400) {
      const yaw = Math.atan2(dirX, dirZ);
      const curbStepLen = 2.70;
      const steps = Math.max(1, Math.floor(len / curbStepLen));
      for (let s = 0; s < steps; s++) {
        const frac = (s + 0.5) / steps;
        const px = x0 + dx * frac;
        const pz = z0 + dz * frac;
        const py = ay + (by - ay) * frac;

        if (tier === 1 && s % 4 === 0 && studSamples.length < 1800) {
          studSamples.push([px + (-dirZ * 1.05), py + 0.025, pz + (dirX * 1.05), yaw, 0]);
          studSamples.push([px - (-dirZ * 1.05), py + 0.025, pz - (dirX * 1.05), yaw, 0]);
          studSamples.push([px + (-dirZ * (hw * 0.56)), py + 0.025, pz + (dirX * (hw * 0.56)), yaw, 1]);
          studSamples.push([px - (-dirZ * (hw * 0.56)), py + 0.025, pz - (dirX * (hw * 0.56)), yaw, 1]);
        }

        if (nearJunction(px, pz, 7.2)) continue;
        for (const side of [-1, 1]) {
          const cx = px + (-dirZ * (hw + 0.12)) * side;
          const cz = pz + (dirX * (hw + 0.12)) * side;
          if (curbSamples.length < 38000 && !isPointInAsphaltOrJunction(cx, cz, ri, 0.12, 2)) {
            curbSamples.push([cx, py + 0.07, cz, yaw, s % 2]);
          }
        }
        if (tier === 1 && s % 14 === 3 && manholeSamples.length < 220) {
          manholeSamples.push([px + (-dirZ * (hw * 0.45)), py + 0.015, pz + (dirX * (hw * 0.45))]);
        }
        if (tier === 1 && s % 10 === 1 && drainSamples.length < 320) {
          drainSamples.push([px + (-dirZ * (hw - 0.35)), py + 0.015, pz + (dirX * (hw - 0.35)), yaw]);
        }

        if (tier === 1 && hasRaisedMedian && Math.hypot(px, pz) < 2200 && medianSamples.length < 1800) {
          medianSamples.push([px, py + 0.16, pz, yaw, s % 4]);
          if (s % 2 === 0 && soilMedianSamples.length < 1000) {
            soilMedianSamples.push([px, py + 0.36, pz, yaw]);
            plantedMedianNodes.push([px, py + 0.35, pz, yaw, len]);
          }
          if (s % 10 === 4 && medianLightSamples.length < 260) {
            medianLightSamples.push([px, py + 0.35, pz, yaw]);
          }
        }

        if (tier === 1 && s % 5 === 2 && Math.hypot(px, pz) < 2400 && greenbeltNodes.length < 950) {
          const gSide = (ri + s) % 2 === 0 ? 1 : -1;
          greenbeltNodes.push([px + (-dirZ * (hw + 5.2)) * gSide, pz + (dirX * (hw + 5.2)) * gSide, yaw, ri, s]);
        }
      }
    }
  }

  for (let tier = 0; tier < 4; tier++) {
    if (!tierPos[tier].length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(tierPos[tier], 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(tierUvs[tier], 2));
    geo.setAttribute("uv2", new THREE.Float32BufferAttribute(tierUv2[tier], 2));
    geo.computeVertexNormals();
    const mat = createRoadAsphaltMaterial(roadTex, sharedUniforms, csm);
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = tier === 0 ? -1 : tier === 1 ? 0 : tier === 2 ? 1 : 2;
    mat.polygonOffsetUnits = tier === 0 ? -1 : tier === 1 ? 0 : tier === 2 ? 2 : 4;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
    roadMats.push(mat);
  }

  // 3. Filleted Intersection Aprons (same world-space asphalt shader -> seamless junctions!)
  const apronGeos = [];
  for (let j = 0; j < junctions.length; j++) {
    const junc = junctions[j];
    // Never drop a stray flat grey apron inside Tinkune Ground's central field
    if (Math.hypot(junc.x - 1245, junc.z - 586) < 68) continue;
    const rad = Math.min(16.5, Math.max(8.5, junc.halfW * 1.28));
    const disc = new THREE.CircleGeometry(rad, 18);
    disc.rotateX(-Math.PI / 2);
    // Planar world UV so noise, tire roughness, & puddles stay continuous across apron seams
    const pAttr = disc.attributes.position;
    const uvArr = disc.attributes.uv;
    for (let k = 0; k < pAttr.count; k++) {
      uvArr.setXY(k, 0.5 + pAttr.getX(k) * 0.03, (pAttr.getZ(k)) * 0.06);
    }
    disc.translate(junc.x, (junc.surfaceY ?? (terrainSampler(junc.x, junc.z) + junc.lift)) + 0.018, junc.z);
    apronGeos.push(disc.index ? disc.toNonIndexed() : disc);
  }
  let mergedApronsGeo = null;
  if (apronGeos.length) {
    const mergedAprons = mergeGeometries(apronGeos, false);
    if (mergedAprons) {
      mergedApronsGeo = mergedAprons;
      mergedAprons.setAttribute("uv2", mergedAprons.getAttribute("uv"));
      const apronMat = createRoadAsphaltMaterial(roadTex, sharedUniforms, csm);
      apronMat.polygonOffset = true;
      apronMat.polygonOffsetFactor = -2;
      apronMat.polygonOffsetUnits = -4;
      const apronMesh = new THREE.Mesh(mergedAprons, apronMat);
      apronMesh.receiveShadow = true;
      apronMesh.renderOrder = 1;
      scene.add(apronMesh);
      roadMats.push(apronMat);
    }
  }

  // 4. Weathered Thermoplastic Markings & Zebra Crosswalks (strictly offset above asphalt)
  if (markPos.length) {
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute("position", new THREE.Float32BufferAttribute(markPos, 3));
    mGeo.setAttribute("uv", new THREE.Float32BufferAttribute(markUvs, 2));
    mGeo.computeVertexNormals();
    const mMat = new THREE.MeshStandardMaterial({
      map: markTex,
      transparent: true,
      alphaTest: 0.18,
      depthWrite: false,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -4,
    });
    registerMaterialWithCSMAndShader(mMat, csm, "ktm_markings");
    const mMesh = new THREE.Mesh(mGeo, mMat);
    mMesh.receiveShadow = true;
    mMesh.renderOrder = 2;
    scene.add(mMesh);
  }

  if (zebraPos.length) {
    const zGeo = new THREE.BufferGeometry();
    zGeo.setAttribute("position", new THREE.Float32BufferAttribute(zebraPos, 3));
    zGeo.setAttribute("uv", new THREE.Float32BufferAttribute(zebraUvs, 2));
    zGeo.computeVertexNormals();
    const zMat = new THREE.MeshStandardMaterial({
      map: zebraTex,
      transparent: true,
      alphaTest: 0.16,
      depthWrite: false,
      roughness: 0.74,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -5,
    });
    registerMaterialWithCSMAndShader(zMat, csm, "ktm_zebra");
    const zMesh = new THREE.Mesh(zGeo, zMat);
    zMesh.receiveShadow = true;
    zMesh.renderOrder = 3;
    scene.add(zMesh);
  }

  // 5. KMC Interlocking Brick Footpaths (20x10 cm Terracotta/Charcoal + 0.38m Ochre Tactile Strip), Blister Crossings & Blue/Yellow Curbstones
  const brickPbr = assetLib?.pbr?.brick_pavement_02 || assetLib?.pbr?.brick_pavement;
  const chConcPbr = assetLib?.pbr?.chipped_concrete;
  if (sidewalkPos.length) {
    const swGeo = new THREE.BufferGeometry();
    swGeo.setAttribute("position", new THREE.Float32BufferAttribute(sidewalkPos, 3));
    swGeo.setAttribute("uv", new THREE.Float32BufferAttribute(sidewalkUvs, 2));
    swGeo.computeVertexNormals();
    const swMat = new THREE.MeshStandardMaterial({
      map: walkTex.map,
      normalMap: brickPbr?.normalMap || walkTex.normalMap,
      roughnessMap: brickPbr?.roughnessMap || walkTex.roughnessMap || null,
      aoMap: brickPbr?.aoMap || walkTex.aoMap || null,
      normalScale: new THREE.Vector2(1.18, 1.18),
      roughness: 0.78,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    registerMaterialWithCSMAndShader(swMat, csm, "ktm_sidewalk_kmc");
    const swMesh = new THREE.Mesh(swGeo, swMat);
    swMesh.receiveShadow = true;
    scene.add(swMesh);
  }
  if (tactilePos.length) {
    const tcGeo = new THREE.BufferGeometry();
    tcGeo.setAttribute("position", new THREE.Float32BufferAttribute(tactilePos, 3));
    tcGeo.setAttribute("uv", new THREE.Float32BufferAttribute(tactileUvs, 2));
    tcGeo.computeVertexNormals();
    const tcMat = new THREE.MeshStandardMaterial({
      map: tactileTex.map,
      normalMap: tactileTex.normalMap,
      aoMap: tactileTex.aoMap || null,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.85,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    registerMaterialWithCSMAndShader(tcMat, csm, "ktm_sidewalk_tactile");
    const tcMesh = new THREE.Mesh(tcGeo, tcMat);
    tcMesh.receiveShadow = true;
    scene.add(tcMesh);
  }
  if (blisterPos.length) {
    const blGeo = new THREE.BufferGeometry();
    blGeo.setAttribute("position", new THREE.Float32BufferAttribute(blisterPos, 3));
    blGeo.setAttribute("uv", new THREE.Float32BufferAttribute(blisterUvs, 2));
    blGeo.computeVertexNormals();
    const blMat = new THREE.MeshStandardMaterial({
      map: blisterTex.map,
      normalMap: blisterTex.normalMap,
      aoMap: blisterTex.aoMap || null,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.85,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    registerMaterialWithCSMAndShader(blMat, csm, "ktm_sidewalk_blister");
    const blMesh = new THREE.Mesh(blGeo, blMat);
    blMesh.receiveShadow = true;
    scene.add(blMesh);
  }
  if (skirtPos.length) {
    const skGeo = new THREE.BufferGeometry();
    skGeo.setAttribute("position", new THREE.Float32BufferAttribute(skirtPos, 3));
    skGeo.setAttribute("uv", new THREE.Float32BufferAttribute(skirtUvs, 2));
    skGeo.computeVertexNormals();
    const skMat = new THREE.MeshStandardMaterial({
      color: 0x9b958b,
      map: chConcPbr?.map || null,
      normalMap: chConcPbr?.normalMap || null,
      roughnessMap: chConcPbr?.roughnessMap || null,
      roughness: 0.90,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    registerMaterialWithCSMAndShader(skMat, csm, "ktm_sidewalk_skirt");
    const skMesh = new THREE.Mesh(skGeo, skMat);
    skMesh.receiveShadow = true;
    scene.add(skMesh);
  }
  if (vergePos.length) {
    const vgGeo = new THREE.BufferGeometry();
    vgGeo.setAttribute("position", new THREE.Float32BufferAttribute(vergePos, 3));
    vgGeo.setAttribute("uv", new THREE.Float32BufferAttribute(vergeUvs, 2));
    vgGeo.computeVertexNormals();
    const vgMat = createTSLRoadsideVergeMaterial({
      grassTex: assetLib?.pbr?.aerial_grass_rock,
      mudTex: assetLib?.pbr?.brown_mud_leaves_01,
      sharedUniforms,
    });
    const vgMesh = new THREE.Mesh(vgGeo, vgMat);
    vgMesh.receiveShadow = true;
    scene.add(vgMesh);
  }
  if (guardrailSamples.length) {
    const grMat = new THREE.MeshStandardMaterial({ color: 0xa2aab3, metalness: 0.78, roughness: 0.34 });
    const postGeo = new THREE.BoxGeometry(0.08, 0.78, 0.08);
    const beamGeo = new THREE.BoxGeometry(0.06, 0.09, 1.0);
    const postInst = new THREE.InstancedMesh(postGeo, grMat, guardrailSamples.length);
    const beamInst = new THREE.InstancedMesh(beamGeo, grMat, guardrailSamples.length * 2);
    postInst.castShadow = true;
    beamInst.castShadow = true;
    const grDummy = new THREE.Object3D();
    for (let i = 0; i < guardrailSamples.length; i++) {
      const [gx, gy, gz, yaw, spanL] = guardrailSamples[i];
      grDummy.position.set(gx, gy + 0.39, gz);
      grDummy.rotation.set(0, yaw, 0);
      grDummy.scale.set(1, 1, 1);
      grDummy.updateMatrix();
      postInst.setMatrixAt(i, grDummy.matrix);

      for (let r = 0; r < 2; r++) {
        grDummy.position.set(gx, gy + (r === 0 ? 0.72 : 0.44), gz);
        grDummy.scale.set(1, 1, spanL);
        grDummy.updateMatrix();
        beamInst.setMatrixAt(i * 2 + r, grDummy.matrix);
      }
    }
    postInst.instanceMatrix.needsUpdate = true;
    beamInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    beamInst.computeBoundingSphere();
    scene.add(postInst, beamInst);
  }

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  let curbInst = null;
  if (curbSamples.length) {
    const curbGeo = makeBeveledCurbGeometry();
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kmcCurbTex,
      roughness: 0.72,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    registerMaterialWithCSMAndShader(curbMat, csm, "ktm_curb_kmc");
    curbInst = new THREE.InstancedMesh(curbGeo, curbMat, curbSamples.length);
    curbInst.castShadow = false;
    curbInst.receiveShadow = true;
    for (let i = 0; i < curbSamples.length; i++) {
      const [cx, cy, cz, yaw] = curbSamples[i];
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      curbInst.setMatrixAt(i, dummy.matrix);
    }
    curbInst.instanceMatrix.needsUpdate = true;
    curbInst.computeBoundingSphere();
    scene.add(curbInst);
  }

  if (manholeSamples.length) {
    const mhMat = new THREE.MeshStandardMaterial({ color: 0x3b3d42, metalness: 0.78, roughness: 0.36 });
    const mhInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 12), mhMat, manholeSamples.length);
    for (let i = 0; i < manholeSamples.length; i++) {
      dummy.position.set(manholeSamples[i][0], manholeSamples[i][1], manholeSamples[i][2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mhInst.setMatrixAt(i, dummy.matrix);
    }
    mhInst.instanceMatrix.needsUpdate = true;
    mhInst.computeBoundingSphere();
    scene.add(mhInst);
  }

  if (drainSamples.length) {
    const drMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, metalness: 0.72, roughness: 0.44 });
    const drInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.03, 0.85), drMat, drainSamples.length);
    for (let i = 0; i < drainSamples.length; i++) {
      dummy.position.set(drainSamples[i][0], drainSamples[i][1], drainSamples[i][2]);
      dummy.rotation.set(0, drainSamples[i][3], 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      drInst.setMatrixAt(i, dummy.matrix);
    }
    drInst.instanceMatrix.needsUpdate = true;
    drInst.computeBoundingSphere();
    scene.add(drInst);
  }

  // Low 0.38m median boxes & old median streetlights replaced cleanly by RoadDividerBuilder (1.20m impenetrable planted divider + bollards)
  let medianLampMat = null;

  // Reflective Highway Cat's-Eye Road Studs
  let studMat = null;
  if (studSamples.length) {
    studMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd166, emissiveIntensity: 0.2, roughness: 0.18, metalness: 0.55 });
    const studInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.032, 0.18), studMat, studSamples.length);
    for (let i = 0; i < studSamples.length; i++) {
      const [sx, sy, sz, yaw, kind] = studSamples[i];
      dummy.position.set(sx, sy, sz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      studInst.setMatrixAt(i, dummy.matrix);
      col.setHex(kind === 0 ? 0xffb703 : 0xe2e8f0);
      studInst.setColorAt(i, col);
    }
    studInst.instanceMatrix.needsUpdate = true;
    if (studInst.instanceColor) studInst.instanceColor.needsUpdate = true;
    studInst.computeBoundingSphere();
    scene.add(studInst);
  }

  // Legacy floating white W-beam rails removed (replaced cleanly by KathmanduBridgeBuilder concrete box girders + Jersey barriers)

  // 6 Bilingual Devanagari + English Overhead Steel Highway Gantries on Arterial Approaches
  const gantrySpecs = [
    { ax: 1326, az: 1235, sign: [["तिनकुने", "TINKUNE", "↑"], ["त्रिभुवन विमानस्थल", "TIA AIRPORT", "↑"], ["नयाँ बानेश्वर", "NEW BANESHWOR", "←"]], bg: "#0b5e36" },
    { ax: 1220, az: 560, sign: [["नयाँ बानेश्वर", "NEW BANESHWOR", "↑"], ["माइतीघर", "MAITIGHAR", "↑"], ["सिनामंगल", "SINAMANGAL", "→"]], bg: "#0b5e36" },
    { ax: -70, az: 15, sign: [["बिजुलीबजार", "BIJULIBAZAR", "↑"], ["माइतीघर मण्डला", "MAITIGHAR", "↑"], ["रत्नपार्क", "RATNA PARK", "↑"]], bg: "#0b5e36" },
    { ax: -1515, az: -450, sign: [["सिंहदरबार", "SINGHA DURBAR", "↑"], ["रत्नपार्क", "RATNA PARK", "↑"], ["थापाथली", "THAPATHALI", "←"]], bg: "#134e8e" },
    { ax: 1850, az: -520, sign: [["त्रिभुवन विमानस्थल", "TIA AIRPORT", "→"], ["गौशाला", "GAUSHALA", "↑"], ["पशुपतिनाथ", "PASHUPATINATH", "↑"]], bg: "#134e8e" },
    { ax: 790, az: -1890, sign: [["पशुपतिनाथ", "PASHUPATINATH", "→"], ["चाबहिल", "CHABAHIL", "↑"], ["पुरानो बानेश्वर", "OLD BANESHWOR", "←"]], bg: "#0b5e36" },
  ];
  const gantryMats = [];
  const steelGantryMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.30 });
  for (const gs of gantrySpecs) {
    // Snap onto closest arterial road segment (and center over full divided highway if split dual carriageway!)
    let bestPt = null, bestD2 = 1e9, bestYaw = 0, bestHalfSpan = 9.2;
    for (const r of roads) {
      if (r.tier !== 1 || r.br) continue;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const mx = 0.5 * (r.pts[i].x + r.pts[i + 1].x), mz = 0.5 * (r.pts[i].z + r.pts[i + 1].z);
        if (nearJunction(mx, mz, 22.0)) continue;
        const d2 = (mx - gs.ax) ** 2 + (mz - gs.az) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestPt = { x: mx, y: 0.5 * (r.pts[i].y + r.pts[i + 1].y), z: mz };
          bestYaw = Math.atan2(r.pts[i + 1].x - r.pts[i].x, r.pts[i + 1].z - r.pts[i].z);
        }
      }
    }
    if (!bestPt || bestD2 > 140 * 140) continue;

    // Expand gantry pylons outward laterally until BOTH legs sit cleanly OUTSIDE all asphalt carriageways!
    const cosY = Math.cos(bestYaw), sinY = Math.sin(bestYaw);
    let leftOff = -bestHalfSpan, rightOff = bestHalfSpan;
    for (let step = 0; step < 26 && isPointInAsphaltOrJunction(bestPt.x + cosY * leftOff, bestPt.z - sinY * leftOff, -1, 1.4, 2); step++) {
      leftOff -= 1.0;
    }
    for (let step = 0; step < 26 && isPointInAsphaltOrJunction(bestPt.x + cosY * rightOff, bestPt.z - sinY * rightOff, -1, 1.4, 2); step++) {
      rightOff += 1.0;
    }
    const centerShift = 0.5 * (leftOff + rightOff);
    const gx = bestPt.x + cosY * centerShift;
    const gz = bestPt.z - sinY * centerShift;
    const spanW = Math.max(17.0, rightOff - leftOff);

    const gGrp = new THREE.Group();
    gGrp.position.set(gx, bestPt.y, gz);
    gGrp.rotation.y = bestYaw;
    for (const sx of [-spanW * 0.5, spanW * 0.5]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 7.8, 8), steelGantryMat);
      leg.position.set(sx, 3.9, 0);
      leg.castShadow = true;
      gGrp.add(leg);
      const px = gx + cosY * sx, pz = gz - sinY * sx;
      if (!isPointInAsphaltOrJunction(px, pz, -1, 0.9, 2)) {
        barrierColliders.push({ x: px, z: pz, r: 0.28, kind: "gantry_pylon" });
      }
    }
    const truss = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.6, 0.42, 0.36), steelGantryMat);
    truss.position.set(0, 7.65, 0);
    truss.castShadow = true;
    const signTex = createHighwayGantryTexture(gs.sign, gs.bg);
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.10, roughness: 0.35 });
    gantryMats.push(signMat);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(Math.min(spanW - 2.4, 13.5), 2.85, 0.22), signMat);
    signBoard.position.set(0, 6.25, 0);
    signBoard.castShadow = true;
    gGrp.add(truss, signBoard);
    scene.add(gGrp);
  }

  // Sajha Yatayat Bus Shelters at major chowk curbs (tucked safely behind sidewalk curb)
  const shelterRoofMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.35, metalness: 0.45 });
  const shelterGlassMat = new THREE.MeshPhysicalMaterial({ color: 0xa5d8ff, roughness: 0.08, transparent: true, opacity: 0.48 });
  for (const [bx, bz, yaw] of [[1309, 1300, 0.2], [-42, 12.2, 0], [-1496, -464, 0.3], [782, -1935, 0.1]]) {
    const sy = surfaceSys.sampleSurface(bx, bz).y;
    const sGrp = new THREE.Group();
    sGrp.position.set(bx, sy, bz);
    sGrp.rotation.y = yaw;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 1.8), shelterRoofMat);
    roof.position.set(0, 2.55, 0);
    roof.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 0.08), shelterGlassMat);
    back.position.set(0, 1.25, -0.78);
    for (const px of [-2.1, 2.1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.55, 6), steelGantryMat);
      p.position.set(px, 1.27, -0.75);
      sGrp.add(p);
    }
    sGrp.add(roof, back);
    scene.add(sGrp);
    barrierColliders.push({ x: bx, z: bz, w: 4.8, d: 1.8, rot: yaw, kind: "bus_shelter" });
  }

  // Knockable concrete road barriers at key corridor chowks
  const knockableProps = [];
  if (assetLib?.models?.ktm_barrier) {
    const barrierSrc = assetLib.models.ktm_barrier;
    for (const [bx, bz, yaw] of [[-18, 8.2, 0], [18, -8.2, 0], [1245, 594, 0.6], [1311, 1323, 0.2], [-1527, -490, 0]]) {
      const by = surfaceSys.sampleSurface(bx, bz).y;
      const bClone = barrierSrc.clone();
      bClone.position.set(bx, by, bz);
      bClone.rotation.y = yaw;
      scene.add(bClone);
      const id = `barrier_${knockableProps.length}`;
      knockableProps.push({ id, mesh: bClone, origX: bx, origY: by, origZ: bz, origYaw: yaw, x: bx, y: by, z: bz, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, knocked: false, timer: 0, kind: "barrier" });
      barrierColliders.push({ x: bx, z: bz, w: 2.2, d: 0.72, rot: yaw, kind: "barrier", knockableId: id });
    }
  }

  // Legacy medianColliders skipped cleanly (handled by RoadDividerBuilder's 1.50m impenetrable colliders)

  return {
    roadMats,
    curbInst,
    barrierColliders,
    medianColliders,
    knockableProps,
    plantedMedianNodes,
    greenbeltNodes,
    medianLampMat,
    medianLightSamples,
    studMat,
    gantryMats,
    renderedRoadBuffers: {
      tierPos,
      mergedApronsGeo,
      sidewalkPos,
      tactilePos,
      blisterPos,
    },
  };
}
