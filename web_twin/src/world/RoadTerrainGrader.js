import * as THREE from "three";
import { solveRoadGraphElevation } from "./RoadGraphElevation.js";

/**
 * Deterministic Single-Source-of-Truth Road-First Elevation & Terrain Carving Pipeline.
 * 1. Smooths all road spline elevations (max grade <= 7%, shared junction elevations, smooth bridge ramps).
 * 2. Builds a fast spatial road-corridor distance grid.
 * 3. Carves terrain heightfield strictly BELOW every road & footpath (`roadY - 0.35 m`) with smooth
 *    outer shoulder blending (`smoothstep`) so green hills NEVER poke through any road or sidewalk.
 */

function smoothstep01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function getRoadTierSpec(r) {
  const hw = r.hw || "";
  if (r.br) {
    if (hw === "footway" || hw === "path" || hw === "pedestrian" || hw === "steps" || hw === "cycleway" || hw === "track") {
      return { width: 2.2, lift: 0.44, tier: 3, priority: 1, friction: 0.90, kind: "footbridge", footpathW: 0.0, isFootBridge: true };
    }
    if (hw.includes("trunk") || hw.includes("primary")) {
      return { width: 9.2, lift: 0.64, tier: 0, priority: 4, friction: 1.0, kind: "bridge", footpathW: 0.0, isFootBridge: false };
    }
    return { width: 7.4, lift: 0.56, tier: 0, priority: 3, friction: 0.98, kind: "bridge", footpathW: 0.0, isFootBridge: false };
  }
  if (hw.includes("trunk") || hw.includes("primary")) {
    return { width: 17.2, lift: 0.52, tier: 1, priority: 3, friction: 1.0, kind: "arterial", footpathW: 4.4, isFootBridge: false };
  }
  if (hw.includes("secondary") || hw.includes("tertiary")) {
    return { width: 11.5, lift: 0.44, tier: 2, priority: 2, friction: 0.96, kind: "street", footpathW: 2.4, isFootBridge: false };
  }
  return { width: 7.6, lift: 0.36, tier: 3, priority: 1, friction: 0.92, kind: "alley", footpathW: 0.0, isFootBridge: false };
}

/**
 * Computes smoothed 3D centerlines for all OSM roads, locks shared junction heights,
 * and prepares a fast O(1) spatial segment lookup grid.
 */
export function buildGradedRoadNetwork(worldData, baseTerrainSampler) {
  const { solvedRoads: roads, canonicalJunctions, graphStats } = solveRoadGraphElevation(worldData, baseTerrainSampler);

  // Pass 3: Detect split dual carriageways vs single-centerline divided Tier 1 arterials, expand outer lanes cleanly while leaving a ~1.9m divider gap!
  const CELL = 28;
  const tier1SegGrid = new Map();
  const allSegs = [];
  const segGrid = new Map();

  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    const hw = r.width * 0.5;
    const footpathW = !r.br ? (r.tier === 1 ? 4.4 : (r.tier === 2 ? 2.4 : 0.0)) : 0.0;
    const corridorHalfW = Math.max(hw + footpathW + 2.4, 11.2);
    for (let j = 0; j < r.pts.length - 1; j++) {
      const a = r.pts[j], b = r.pts[j + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1e-4) continue;
      const len = Math.sqrt(len2);
      const seg = {
        ri: r.ri,
        x0: a.x, z0: a.z, y0: a.y,
        x1: b.x, z1: b.z, y1: b.y,
        dx, dz, len, len2,
        dirX: dx / len, dirZ: dz / len,
        hw, footpathW, corridorHalfW,
        outerHalfW: hw + footpathW,
        hasSidewalk: footpathW > 0,
        tier: r.tier, priority: r.priority, friction: r.friction, kind: r.kind, br: r.br,
        isFootBridge: Boolean(r.isFootBridge),
        isBridgeEnd: r.br && (j < 2 || j >= r.pts.length - 2),
        hasRaisedMedian: false,
        splitCarriageway: false,
        dualDividerMid: null,
      };
      allSegs.push(seg);

      const pad = corridorHalfW + 9.0;
      const cMin = Math.floor((Math.min(seg.x0, seg.x1) - pad) / CELL);
      const cMax = Math.floor((Math.max(seg.x0, seg.x1) + pad) / CELL);
      const rMin = Math.floor((Math.min(seg.z0, seg.z1) - pad) / CELL);
      const rMax = Math.floor((Math.max(seg.z0, seg.z1) + pad) / CELL);
      for (let c = cMin; c <= cMax; c++) {
        for (let row = rMin; row <= rMax; row++) {
          const key = `${c},${row}`;
          if (!segGrid.has(key)) segGrid.set(key, []);
          segGrid.get(key).push(seg);
          if (seg.tier === 1 && !seg.br) {
            if (!tier1SegGrid.has(key)) tier1SegGrid.set(key, []);
            tier1SegGrid.get(key).push(seg);
          }
        }
      }
    }
  }

  for (const seg of allSegs) {
    if (seg.tier !== 1 || seg.br) continue;
    const mx = 0.5 * (seg.x0 + seg.x1), mz = 0.5 * (seg.z0 + seg.z1);
    const c = Math.floor(mx / CELL), row = Math.floor(mz / CELL);
    let bestSib = null, bestLat = Infinity;
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        const list = tier1SegGrid.get(`${c + dc},${row + dr}`);
        if (!list) continue;
        for (const other of list) {
          if (other.ri === seg.ri) continue;
          const parDot = Math.abs(other.dirX * seg.dirX + other.dirZ * seg.dirZ);
          if (parDot < 0.72) continue;
          const px = mx - other.x0, pz = mz - other.z0;
          const t = Math.max(0, Math.min(1, (px * other.dx + pz * other.dz) / other.len2));
          const cxO = other.x0 + t * other.dx, czO = other.z0 + t * other.dz;
          const latDist = Math.hypot(mx - cxO, mz - czO);
          if (latDist >= 4.0 && latDist <= 22.0 && latDist < bestLat) {
            bestLat = latDist;
            bestSib = { other, t, cxO, czO };
          }
        }
      }
    }
    if (bestSib) {
      seg.splitCarriageway = true;
      seg.hasRaisedMedian = false;
      // Expand outer carriageway shoulder cleanly while preserving central divider gap (~1.9m)
      seg.hw = Math.min(7.5, Math.max(5.5, bestLat * 0.5 - 0.98));
      seg.outerHalfW = seg.hw + seg.footpathW;
      seg.corridorHalfW = Math.max(seg.outerHalfW + 2.4, 10.8);
      // Canonical midpoint divider centerline owned cleanly by lower-ri sibling ONLY when aligned & coherent
      if (seg.ri < bestSib.other.ri && bestLat >= 8.0) {
        const projectSib = (px, pz) => {
          const ux = px - bestSib.other.x0, uz = pz - bestSib.other.z0;
          const ts = Math.max(0, Math.min(1, (ux * bestSib.other.dx + uz * bestSib.other.dz) / bestSib.other.len2));
          return {
            x: 0.5 * (px + bestSib.other.x0 + ts * bestSib.other.dx),
            z: 0.5 * (pz + bestSib.other.z0 + ts * bestSib.other.dz),
            y: 0.5 * (seg.y0 + bestSib.other.y0 + ts * (bestSib.other.y1 - bestSib.other.y0)),
          };
        };
        const m0 = projectSib(seg.x0, seg.z0);
        const m1 = { ...projectSib(seg.x1, seg.z1), y: 0.5 * (seg.y1 + bestSib.other.y0 + bestSib.t * (bestSib.other.y1 - bestSib.other.y0)) };
        const mdx = m1.x - m0.x, mdz = m1.z - m0.z;
        const mLen = Math.hypot(mdx, mdz);
        const mDot = mLen > 0.5 ? Math.abs((mdx / mLen) * seg.dirX + (mdz / mLen) * seg.dirZ) : 0;
        if (mDot > 0.98 && mLen >= 1.5) {
          seg.dualDividerMid = {
            x0: m0.x, y0: m0.y, z0: m0.z,
            x1: m1.x, y1: m1.y, z1: m1.z,
            sibRi: bestSib.other.ri,
            divW: Math.min(2.2, Math.max(1.8, bestLat - seg.hw * 2.0)),
          };
        }
      }
    } else {
      seg.hasRaisedMedian = true;
    }
  }

  function queryNearestRoadCorridor(x, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let bestD2 = Infinity;
    let bestSeg = null;
    let bestT = 0;

    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        const list = segGrid.get(`${cx + dc},${cz + dr}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          const px = x - s.x0, pz = z - s.z0;
          const t = Math.max(0, Math.min(1, (px * s.dx + pz * s.dz) / s.len2));
          const ddx = px - t * s.dx, ddz = pz - t * s.dz;
          const d2 = ddx * ddx + ddz * ddz;
          // Prefer closer edge distance into corridor so wide trunk beats distant alley
          const edgeScore = Math.sqrt(d2) - s.hw;
          const curBestScore = bestSeg ? (Math.sqrt(bestD2) - bestSeg.hw) : Infinity;
          if (edgeScore < curBestScore || (Math.abs(edgeScore - curBestScore) < 0.25 && d2 < bestD2)) {
            bestD2 = d2;
            bestSeg = s;
            bestT = t;
          }
        }
      }
    }
    if (!bestSeg) return null;
    const d = Math.sqrt(bestD2);
    const roadX = bestSeg.x0 + bestSeg.dx * bestT;
    const roadZ = bestSeg.z0 + bestSeg.dz * bestT;
    const roadY = bestSeg.y0 + (bestSeg.y1 - bestSeg.y0) * bestT;
    return {
      dist: d,
      edgeDist: d - bestSeg.hw,
      roadX,
      roadY,
      roadZ,
      halfW: bestSeg.hw,
      outerHalfW: bestSeg.outerHalfW,
      corridorHalfW: bestSeg.corridorHalfW,
      seg: bestSeg,
    };
  }

  return {
    roads,
    allSegs,
    segGrid,
    CELL,
    canonicalJunctions,
    graphStats,
    queryNearestRoadCorridor,
  };
}

/**
 * Carves & grades terrain heightfield vertices strictly BELOW every road and footpath corridor
 * (terrainY = minRoadY - 0.35 m inside Zone A; smoothstep outer embankment shoulder in Zone B).
 */
export function carveTerrainHeightfieldToRoads(hiElev, hiColors, hiCols, hiRows, westX, northZ, stepX, stepZ, roadField) {
  const BLEND_SHOULDER_W = 14.5;
  const UNDER_SKIRT_W = 2.2;
  const { segGrid, CELL } = roadField;
  for (let row = 0; row < hiRows; row++) {
    const z = northZ + row * stepZ;
    const cz = Math.floor(z / CELL);
    for (let col = 0; col < hiCols; col++) {
      const idx = row * hiCols + col;
      const x = westX + col * stepX;
      const cx = Math.floor(x / CELL);

      let minInnerRoadY = Infinity;
      let anyAsphalt = false;
      let nearFootY = -Infinity;
      let anyFootpath = false;
      let nearDist = Infinity;
      let nearSeg = null;
      let nearRoadY = 0;

      for (let dc = -1; dc <= 1; dc++) {
        for (let dr = -1; dr <= 1; dr++) {
          const list = segGrid.get(`${cx + dc},${cz + dr}`);
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            if (s.br) continue;
            const px = x - s.x0, pz = z - s.z0;
            const t = Math.max(0, Math.min(1, (px * s.dx + pz * s.dz) / s.len2));
            const d = Math.hypot(px - t * s.dx, pz - t * s.dz);
            const rY = s.y0 + (s.y1 - s.y0) * t;
            const asphaltEdge = s.hw + 0.45;
            const footEdge = Math.max(s.outerHalfW + 2.6, s.hw + 2.2);
            if (d <= asphaltEdge) {
              anyAsphalt = true;
              if (rY < minInnerRoadY) minInnerRoadY = rY;
            } else if (d <= footEdge) {
              anyFootpath = true;
              if (rY > nearFootY) nearFootY = rY;
            } else if (d <= footEdge + BLEND_SHOULDER_W && d - footEdge < nearDist) {
              nearDist = d - footEdge;
              nearSeg = s;
              nearRoadY = rY;
            }
          }
        }
      }

      if (anyAsphalt) {
        // Strictly depressed underneath 100% of asphalt carriageway + curb/median edge (zero terrain poke-through!)
        hiElev[idx] = Math.min(hiElev[idx], minInnerRoadY - 0.48);
        hiColors[idx * 3] = 0.24;
        hiColors[idx * 3 + 1] = 0.25;
        hiColors[idx * 3 + 2] = 0.27;
      } else if (anyFootpath) {
        // Keep terrain cleanly beneath the +0.18m KMC brick footpath deck so sloped grid triangles never clip bricks!
        hiElev[idx] = Math.max(nearFootY - 0.16, Math.min(hiElev[idx], nearFootY - 0.08));
        hiColors[idx * 3] = 0.42;
        hiColors[idx * 3 + 1] = 0.36;
        hiColors[idx * 3 + 2] = 0.33;
      } else if (nearSeg) {
        // Flush verge transition outward beyond KMC footpath
        const skirtBaseY = nearRoadY + 0.04;
        if (nearDist <= UNDER_SKIRT_W) {
          hiElev[idx] = skirtBaseY;
        } else {
          const u = (nearDist - UNDER_SKIRT_W) / (BLEND_SHOULDER_W - UNDER_SKIRT_W);
          const t = smoothstep01(u);
          hiElev[idx] = skirtBaseY * (1 - t) + hiElev[idx] * t;
        }
      }
    }
  }
}
