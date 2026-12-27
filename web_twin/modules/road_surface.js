import * as THREE from "three";
import { getTIADrivableSurfaces, toRunwaySW, runwayElevationAtS } from "./tia_highland.js";
import { buildGradedRoadNetwork, getRoadTierSpec } from "../src/world/RoadTerrainGrader.js";

export function getRoadTierParams(r) {
  return getRoadTierSpec(r);
}

/**
 * Unified Parametric Road, Bridge Ramp, Beveled Curb, Footpath Deck, Runway & Terrain Surface System.
 * Driven from the exact smoothed RoadTerrainGrader network so visual roads, carved terrain,
 * footpaths, and wheel contact queries share 100% mathematical elevation parity.
 */
export function createRoadSurfaceSystem(worldData, terrainSampler, rawDemSampler = null) {
  const roadField = terrainSampler.roadField || buildGradedRoadNetwork(worldData, terrainSampler);
  const { roads, segGrid, CELL, canonicalJunctions, queryNearestRoadCorridor } = roadField;

  const junctions = [];
  for (const cj of canonicalJunctions || []) {
    junctions.push({ ...cj });
  }
  for (const lm of worldData.landmarks || []) {
    if (lm.index === 13) continue;
    const lx = lm.ue5_cm.x / 100;
    const lz = lm.ue5_cm.y / 100;
    const hasCanon = junctions.some((jc) => Math.hypot(jc.x - lx, jc.z - lz) < 28.0);
    if (hasCanon) continue;
    const nc = queryNearestRoadCorridor(lx, lz);
    const surfY = nc && nc.dist < 18.0 ? nc.roadY + 0.004 : terrainSampler(lx, lz) + 0.48;
    junctions.push({ x: lx, y: terrainSampler(lx, lz), z: lz, halfW: 9.5, lift: 0.48, surfaceY: surfY });
  }
  for (const j of junctions) {
    j.rad = Math.min(16.5, Math.max(8.5, j.halfW * 1.28));
  }

  const jGrid = new Map();
  for (const j of junctions) {
    const k = `${Math.floor(j.x / CELL)},${Math.floor(j.z / CELL)}`;
    if (!jGrid.has(k)) jGrid.set(k, []);
    jGrid.get(k).push(j);
  }

  // Hero flat/sloped drivable surfaces: TIA Runway 02/20, Taxiways, Aprons, Sinamangal Ramp & Maitighar Mandala
  const rwy = worldData.m4_audit?.tribhuvan_intl_airport?.runway_02_20;
  let runwaySeg = null;
  if (rwy) {
    const r02 = rwy.rwy02_thr_ue5_cm;
    const r20 = rwy.rwy20_thr_ue5_cm;
    const rx0 = (r02.x_cm ?? r02.x) / 100, rz0 = (r02.y_cm ?? r02.y) / 100, ry0 = (r02.z_cm ?? r02.z) / 100 + 0.18;
    const rx1 = (r20.x_cm ?? r20.x) / 100, rz1 = (r20.y_cm ?? r20.y) / 100, ry1 = (r20.z_cm ?? r20.z) / 100 + 0.18;
    runwaySeg = {
      x0: rx0, z0: rz0, y0: ry0,
      x1: rx1, z1: rz1, y1: ry1,
      dx: rx1 - rx0, dz: rz1 - rz0,
      len2: (rx1 - rx0) ** 2 + (rz1 - rz0) ** 2,
      hw: 24.0,
    };
  }

  const tiaSurfaces = getTIADrivableSurfaces(terrainSampler, rawDemSampler || terrainSampler);
  for (const ts of tiaSurfaces.rampSegments) {
    const sdx = ts.x1 - ts.x0, sdz = ts.z1 - ts.z0;
    const slen2 = sdx * sdx + sdz * sdz;
    if (slen2 < 1e-4) continue;
    const len = Math.sqrt(slen2) || 1;
    const segObj = {
      ri: -99,
      x0: ts.x0, z0: ts.z0, y0: ts.y0,
      x1: ts.x1, z1: ts.z1, y1: ts.y1,
      dx: sdx, dz: sdz, len, len2: slen2,
      dirX: sdx / len, dirZ: sdz / len,
      hw: ts.hw, outerHalfW: ts.hw,
      hasSidewalk: false,
      hasRaisedMedian: false,
      priority: 5,
      kind: ts.kind,
      friction: ts.friction,
    };
    const pad = ts.hw + 2;
    for (let cx = Math.floor((Math.min(ts.x0, ts.x1) - pad) / CELL); cx <= Math.floor((Math.max(ts.x0, ts.x1) + pad) / CELL); cx++) {
      for (let cz = Math.floor((Math.min(ts.z0, ts.z1) - pad) / CELL); cz <= Math.floor((Math.max(ts.z0, ts.z1) + pad) / CELL); cz++) {
        const key = `${cx},${cz}`;
        if (!segGrid.has(key)) segGrid.set(key, []);
        segGrid.get(key).push(segObj);
      }
    }
  }

  const mandalaPos = { x: -1527.35, z: -481.71, rad: 18.5, topY: terrainSampler(-1527.35, -481.71) + 0.80 };

  function nearJunction(x, z, radius) {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const r2 = radius * radius;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = jGrid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const j = list[i];
          const ddx = x - j.x, ddz = z - j.z;
          if (ddx * ddx + ddz * ddz < r2) return j;
        }
      }
    }
    return null;
  }

  /**
   * Returns true if (x, z) falls inside any road asphalt carriageway (excluding road `excludeRi`)
   * or inside a junction apron — used to trim intersecting sidewalks & reject streetlights on asphalt.
   */
  function isPointInAsphaltOrJunction(x, z, excludeRi = -1, margin = 0.35, maxTier = 3) {
    if (nearJunction(x, z, 13.8)) return true;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        const list = segGrid.get(`${cx + dc},${cz + dr}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (s.ri === excludeRi || (s.tier ?? 1) > maxTier) continue;
          const px = x - s.x0, pz = z - s.z0;
          const proj = Math.max(0, Math.min(1, (px * s.dx + pz * s.dz) / s.len2));
          const dist = Math.hypot(px - proj * s.dx, pz - proj * s.dz);
          if (dist <= s.hw + margin) return true;
        }
      }
    }
    return false;
  }

  let elevatedDecks = [];
  function setElevatedBridgeData(bridgeRefs) {
    elevatedDecks = bridgeRefs?.elevatedDecks || [];
  }

  let renderedGround = null;
  function setRenderedGroundCollider(rgc) {
    renderedGround = rgc;
  }

  function sampleSurface(x, z, referenceY = null) {
    const tY = terrainSampler(x, z);
    let bestAsphaltY = -Infinity;
    let bestAsphaltPrio = 0;
    let bestAsphaltKind = "terrain";
    let bestAsphaltFriction = 0.72;

    let bestWalkY = -Infinity;
    let bestWalkKind = "sidewalk";
    let bestWalkFriction = 0.92;

    if (renderedGround) {
      // Strict local-origin raycast ceiling (originY = chassisCenterY + 0.45 m, maxToi = 1.8 m)
      const ceilY = referenceY !== null ? referenceY + 0.45 : 1e6;
      const triHit = renderedGround.queryHighestBelow(x, z, ceilY);
      if (triHit) {
        if (triHit.kind === "sidewalk") {
          bestWalkY = triHit.y;
          bestWalkFriction = triHit.friction;
        } else {
          bestAsphaltY = triHit.y;
          bestAsphaltPrio = 4;
          bestAsphaltKind = triHit.kind;
          bestAsphaltFriction = triHit.friction;
        }
      }
    }

    // 1. TIA Runway 02/20 & Sloped Terminal Apron
    if (runwaySeg) {
      const px = x - runwaySeg.x0, pz = z - runwaySeg.z0;
      const proj = (px * runwaySeg.dx + pz * runwaySeg.dz) / runwaySeg.len2;
      if (proj >= -0.048 && proj <= 1.048) {
        const d2 = (px - proj * runwaySeg.dx) ** 2 + (pz - proj * runwaySeg.dz) ** 2;
        if (d2 <= runwaySeg.hw * runwaySeg.hw) {
          const ry = runwaySeg.y0 + (runwaySeg.y1 - runwaySeg.y0) * THREE.MathUtils.clamp(proj, 0, 1);
          if (ry > bestAsphaltY) {
            bestAsphaltY = ry;
            bestAsphaltPrio = 5;
            bestAsphaltKind = "runway";
            bestAsphaltFriction = 1.04;
          }
        }
      }
      const sw = toRunwaySW(x, z);
      const ap = tiaSurfaces.apronSW;
      if (sw.s >= ap.sMin && sw.s <= ap.sMax && sw.w >= ap.wMin && sw.w <= ap.wMax) {
        const ay = runwayElevationAtS(sw.s) + 0.15;
        if (ay > bestAsphaltY) {
          bestAsphaltY = ay;
          bestAsphaltPrio = 5;
          bestAsphaltKind = "apron";
          bestAsphaltFriction = 1.0;
        }
      }
      if (tiaSurfaces.roundaboutDisc) {
        const rd = tiaSurfaces.roundaboutDisc;
        const distR = Math.hypot(sw.s - rd.s, sw.w - rd.w);
        if (distR >= rd.rIn && distR <= rd.rOut) {
          if (5 > bestAsphaltPrio || (5 === bestAsphaltPrio && rd.y > bestAsphaltY)) {
            bestAsphaltY = rd.y;
            bestAsphaltPrio = 5;
            bestAsphaltKind = "tia_roundabout";
            bestAsphaltFriction = 1.0;
          }
        }
      }
      if (tiaSurfaces.plazas) {
        for (let pi = 0; pi < tiaSurfaces.plazas.length; pi++) {
          const pl = tiaSurfaces.plazas[pi];
          if (sw.s >= pl.sMin && sw.s <= pl.sMax && sw.w >= pl.wMin && sw.w <= pl.wMax) {
            if (5 > bestAsphaltPrio || (5 === bestAsphaltPrio && pl.y > bestAsphaltY)) {
              bestAsphaltY = pl.y;
              bestAsphaltPrio = 5;
              bestAsphaltKind = pl.kind;
              bestAsphaltFriction = 1.0;
            }
          }
        }
      }
    }

    // 2. Road Carriageways, 45°/30° Beveled Curb Ramps, Solid Footpaths & Raised Medians
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const inJunc = nearJunction(x, z, 14.5);

    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        const cellList = segGrid.get(`${cx + dc},${cz + dr}`);
        if (!cellList) continue;
        for (let i = 0; i < cellList.length; i++) {
          const s = cellList[i];
          if (renderedGround && s.ri !== -99) continue;
          const px = x - s.x0, pz = z - s.z0;
          const proj = Math.max(0, Math.min(1, (px * s.dx + pz * s.dz) / s.len2));
          const dist = Math.hypot(px - proj * s.dx, pz - proj * s.dz);
          const sy = s.y0 + (s.y1 - s.y0) * proj;

          if (dist <= s.hw) {
            // Keep road surface flat at sy (impenetrable 1.50m vertical RoadDividerBuilder colliders guard closed dividers)
            if (s.priority > bestAsphaltPrio || (s.priority === bestAsphaltPrio && sy > bestAsphaltY)) {
              bestAsphaltY = sy;
              bestAsphaltPrio = s.priority;
              bestAsphaltKind = s.kind;
              bestAsphaltFriction = s.friction;
            }
          } else if (s.hasSidewalk && !inJunc && dist <= s.hw + (s.footpathW || 4.4)) {
            // Beveled curb ramp (hw -> hw+0.24) transitioning smoothly onto top paver deck (+0.14m)
            const curbW = 0.24;
            const edgeOffset = dist - s.hw;
            const walkY = edgeOffset <= curbW ? sy + (edgeOffset / curbW) * 0.14 : sy + 0.14;
            if (walkY > bestWalkY) {
              bestWalkY = walkY;
              bestWalkKind = edgeOffset <= curbW ? "curb" : "sidewalk";
              bestWalkFriction = edgeOffset <= curbW ? 0.96 : 0.92;
            }
          }
        }
      }
    }

    // 3. Filleted Intersection Apron Discs
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = jGrid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const j = list[i];
          if ((x - j.x) ** 2 + (z - j.z) ** 2 <= j.rad * j.rad) {
            if (3 >= bestAsphaltPrio && j.surfaceY > bestAsphaltY) {
              bestAsphaltY = j.surfaceY;
              bestAsphaltPrio = 3;
              bestAsphaltKind = "junction";
              bestAsphaltFriction = 1.0;
            }
          }
        }
      }
    }

    // 4. Maitighar Mandala stepped podium
    if ((x - mandalaPos.x) ** 2 + (z - mandalaPos.z) ** 2 <= mandalaPos.rad * mandalaPos.rad && mandalaPos.topY > bestAsphaltY) {
      bestAsphaltY = mandalaPos.topY;
      bestAsphaltPrio = 5;
      bestAsphaltKind = "mandala";
      bestAsphaltFriction = 0.90;
    }

    // 5. Elevated Flyover / MSE Ramp / Viaduct Decks (local proximity to referenceY)
    if (referenceY !== null && elevatedDecks.length > 0) {
      let bestDeckY = -Infinity;
      let bestDeckKind = null;
      for (let i = 0; i < elevatedDecks.length; i++) {
        const ed = elevatedDecks[i];
        const dx = ed.x1 - ed.x0;
        const dz = ed.z1 - ed.z0;
        const len2 = dx * dx + dz * dz || 1;
        let t = ((x - ed.x0) * dx + (z - ed.z0) * dz) / len2;
        if (t < 0 || t > 1) continue;
        const cx = ed.x0 + dx * t;
        const cz = ed.z0 + dz * t;
        const dist2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (dist2 <= ed.hw * ed.hw) {
          const deckY = ed.y0 + (ed.y1 - ed.y0) * t;
          if (Math.abs(deckY - referenceY) <= 1.85 && deckY > bestDeckY) {
            bestDeckY = deckY;
            bestDeckKind = ed.kind || "flyover";
          }
        }
      }
      if (bestDeckKind !== null && bestDeckY > bestAsphaltY) {
        bestAsphaltY = bestDeckY;
        bestAsphaltPrio = 6;
        bestAsphaltKind = bestDeckKind;
        bestAsphaltFriction = 1.0;
      }
    }

    // Priority: Asphalt carriageway ALWAYS beats adjacent overlapping sidewalk; otherwise raised footpath beats depressed terrain!
    let bestY = tY;
    let bestKind = "terrain";
    let bestFriction = 0.72;
    if (bestAsphaltPrio > 0 && bestAsphaltY > -1e8) {
      bestY = bestAsphaltY;
      bestKind = bestAsphaltKind;
      bestFriction = bestAsphaltFriction;
    } else if (bestWalkY > -1e8) {
      bestY = bestWalkY;
      bestKind = bestWalkKind;
      bestFriction = bestWalkFriction;
    }

    return {
      y: bestY,
      terrainY: tY,
      liftAboveTerrain: bestY - tY,
      kind: bestKind,
      friction: bestFriction,
    };
  }

  return {
    roads,
    roadField,
    junctions,
    nearJunction,
    isPointInAsphaltOrJunction,
    queryNearestRoadCorridor,
    sampleSurface,
    setElevatedBridgeData,
    setRenderedGroundCollider,
    terrainSampler,
  };
}
