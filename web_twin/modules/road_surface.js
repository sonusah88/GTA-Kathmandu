import * as THREE from "three";

/**
 * Unified Parametric Road, Bridge Ramp, Sidewalk, Runway & Terrain Surface System.
 * Guarantees 1:1 elevation parity between visible road geometry (roads_and_curbs.js)
 * and physical wheel/pedestrian ground contact queries (physics.js).
 */

export function getRoadTierParams(r) {
  const hw = r.hw || "";
  if (r.br) return { width: 15.0, lift: 1.15, tier: 0, priority: 4, friction: 1.0, kind: "bridge" };
  if (hw.includes("trunk") || hw.includes("primary")) {
    return { width: 15.0, lift: 0.52, tier: 1, priority: 3, friction: 1.0, kind: "arterial" };
  }
  if (hw.includes("secondary") || hw.includes("tertiary")) {
    return { width: 9.5, lift: 0.44, tier: 2, priority: 2, friction: 0.96, kind: "street" };
  }
  return { width: 5.8, lift: 0.36, tier: 3, priority: 1, friction: 0.92, kind: "alley" };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Subdivides bridge polylines so their ends meet adjacent approach road lifts (0.52 m)
 * via smooth ramps up to full deck height (1.15 m), eliminating the 0.63 m step defect.
 */
function buildProcessedRoadEntry(r, ri, terrainSampler) {
  const base = getRoadTierParams(r);
  const microBias = (ri % 5) * 0.0022;

  if (!r.br || r.pts.length < 2) {
    const pts = r.pts.map((p) => ({
      x: p[0],
      z: p[2],
      terrainY: p[1],
      y: p[1] + base.lift + microBias,
      lift: base.lift + microBias,
    }));
    return { ...base, ri, hw: r.hw || "", br: Boolean(r.br), nm: r.nm || "", pts };
  }

  // Compute cumulative arc length of the bridge polyline and ensure >= 8 stations
  const cum = [0];
  for (let i = 0; i < r.pts.length - 1; i++) {
    cum.push(cum[i] + Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][2] - r.pts[i][2]));
  }
  const totalLen = Math.max(1.0, cum[cum.length - 1]);
  const approachLift = 0.52;
  const deckLift = base.lift; // 1.15 m
  const rampFrac = Math.min(0.28, 12.0 / totalLen);

  // Sample densely along bridge for smooth ramp slope matching mesh & physics identically
  const sampleCount = Math.max(8, Math.ceil(totalLen / 8.0));
  const densePts = [];
  for (let s = 0; s <= sampleCount; s++) {
    const frac = s / sampleCount;
    const targetDist = frac * totalLen;
    let segIdx = 0;
    while (segIdx < cum.length - 2 && cum[segIdx + 1] < targetDist) segIdx++;
    const segStart = cum[segIdx];
    const segEnd = cum[segIdx + 1];
    const segFrac = segEnd > segStart ? (targetDist - segStart) / (segEnd - segStart) : 0;
    const p0 = r.pts[segIdx], p1 = r.pts[segIdx + 1];
    const x = p0[0] + (p1[0] - p0[0]) * segFrac;
    const z = p0[2] + (p1[2] - p0[2]) * segFrac;
    const tY = terrainSampler(x, z);
    const rampAlpha = Math.min(smoothstep(0.0, rampFrac, frac), smoothstep(0.0, rampFrac, 1.0 - frac));
    const lift = approachLift + (deckLift - approachLift) * rampAlpha + microBias;
    densePts.push({ x, z, terrainY: tY, y: tY + lift, lift });
  }
  return { ...base, ri, hw: r.hw || "", br: true, nm: r.nm || "", pts: densePts };
}

export function createRoadSurfaceSystem(worldData, terrainSampler) {
  const roads = [];
  const nodeCounts = new Map();
  const nodeMeta = new Map();

  const addNode = (x, y, z, halfW, lift) => {
    const kx = Math.round(x * 0.35);
    const kz = Math.round(z * 0.35);
    const key = `${kx},${kz}`;
    nodeCounts.set(key, (nodeCounts.get(key) || 0) + 1);
    const prev = nodeMeta.get(key);
    if (!prev) {
      nodeMeta.set(key, { x, y, z, halfW, lift });
    } else {
      prev.halfW = Math.max(prev.halfW, halfW);
      prev.lift = Math.max(prev.lift, lift);
    }
  };

  for (let ri = 0; ri < worldData.roads.length; ri++) {
    const raw = worldData.roads[ri];
    if (!raw.pts || raw.pts.length < 2) continue;
    const proc = buildProcessedRoadEntry(raw, ri, terrainSampler);
    roads.push(proc);
    if (!proc.br) {
      const hw = proc.width * 0.5;
      const p0 = proc.pts[0];
      const p1 = proc.pts[proc.pts.length - 1];
      addNode(p0.x, p0.terrainY, p0.z, hw, proc.lift);
      addNode(p1.x, p1.terrainY, p1.z, hw, proc.lift);
    }
  }

  const junctions = [];
  for (const [key, cnt] of nodeCounts.entries()) {
    if (cnt >= 3) junctions.push(nodeMeta.get(key));
  }
  for (const lm of worldData.landmarks || []) {
    if (lm.index === 13) continue;
    const lx = lm.ue5_cm.x / 100;
    const lz = lm.ue5_cm.y / 100;
    junctions.push({ x: lx, y: terrainSampler(lx, lz), z: lz, halfW: 9.5, lift: 0.53 });
  }
  for (const j of junctions) {
    j.rad = Math.min(16.5, Math.max(8.5, j.halfW * 1.28));
    j.surfaceY = terrainSampler(j.x, j.z) + j.lift + 0.015;
  }

  // Spatial grid for fast O(1) junction lookups and exact O(1) road/sidewalk collision queries
  const CELL = 36;
  const jGrid = new Map();
  for (const j of junctions) {
    const k = `${Math.floor(j.x / CELL)},${Math.floor(j.z / CELL)}`;
    if (!jGrid.has(k)) jGrid.set(k, []);
    jGrid.get(k).push(j);
  }

  const segGrid = new Map();
  const insertSegToGrid = (seg) => {
    const pad = seg.outerHalfW + 1.0;
    const minC = Math.floor((Math.min(seg.x0, seg.x1) - pad) / CELL);
    const maxC = Math.floor((Math.max(seg.x0, seg.x1) + pad) / CELL);
    const minR = Math.floor((Math.min(seg.z0, seg.z1) - pad) / CELL);
    const maxR = Math.floor((Math.max(seg.z0, seg.z1) + pad) / CELL);
    for (let c = minC; c <= maxC; c++) {
      for (let r = minR; r <= maxR; r++) {
        const key = `${c},${r}`;
        if (!segGrid.has(key)) segGrid.set(key, []);
        segGrid.get(key).push(seg);
      }
    }
  };

  for (const road of roads) {
    const hw = road.width * 0.5;
    const hasSidewalk = !road.br && road.tier === 1;
    const outerHalfW = hasSidewalk ? hw + 2.6 : hw;
    for (let i = 0; i < road.pts.length - 1; i++) {
      const a = road.pts[i], b = road.pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1e-4) continue;
      insertSegToGrid({
        x0: a.x, z0: a.z, y0: a.y,
        x1: b.x, z1: b.z, y1: b.y,
        dx, dz, len2,
        hw, outerHalfW,
        hasSidewalk,
        tier: road.tier,
        priority: road.priority,
        friction: road.friction,
        kind: road.kind,
        br: road.br,
      });
    }
  }

  // Hero flat/sloped drivable surfaces: TIA Runway 02/20 + Maitighar Mandala roundabout island step
  const rwy = worldData.m4_audit?.tribhuvan_intl_airport?.runway_02_20;
  let runwaySeg = null;
  if (rwy) {
    const r02 = rwy.rwy02_thr_ue5_cm;
    const r20 = rwy.rwy20_thr_ue5_cm;
    const rx0 = (r02.x_cm ?? r02.x) / 100, rz0 = (r02.y_cm ?? r02.y) / 100, ry0 = (r02.z_cm ?? r02.z) / 100 + 1.0;
    const rx1 = (r20.x_cm ?? r20.x) / 100, rz1 = (r20.y_cm ?? r20.y) / 100, ry1 = (r20.z_cm ?? r20.z) / 100 + 1.0;
    runwaySeg = {
      x0: rx0, z0: rz0, y0: ry0,
      x1: rx1, z1: rz1, y1: ry1,
      dx: rx1 - rx0, dz: rz1 - rz0,
      len2: (rx1 - rx0) ** 2 + (rz1 - rz0) ** 2,
      hw: 23.0,
    };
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

  function sampleSurface(x, z) {
    const tY = terrainSampler(x, z);
    let bestY = tY;
    let bestPrio = 0;
    let bestKind = "terrain";
    let bestFriction = 0.72;

    // 1. Check TIA Runway 02/20
    if (runwaySeg) {
      const px = x - runwaySeg.x0, pz = z - runwaySeg.z0;
      const proj = (px * runwaySeg.dx + pz * runwaySeg.dz) / runwaySeg.len2;
      if (proj >= 0 && proj <= 1) {
        const d2 = (px - proj * runwaySeg.dx) ** 2 + (pz - proj * runwaySeg.dz) ** 2;
        if (d2 <= runwaySeg.hw * runwaySeg.hw) {
          const ry = runwaySeg.y0 + (runwaySeg.y1 - runwaySeg.y0) * proj;
          if (ry >= bestY) {
            bestY = ry;
            bestPrio = 5;
            bestKind = "runway";
            bestFriction = 1.04;
          }
        }
      }
    }

    // 2. Check Road Segments & Sidewalk Pavers in local spatial cell
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const cellList = segGrid.get(`${cx},${cz}`);
    if (cellList) {
      for (let i = 0; i < cellList.length; i++) {
        const s = cellList[i];
        const px = x - s.x0, pz = z - s.z0;
        const proj = Math.max(0, Math.min(1, (px * s.dx + pz * s.dz) / s.len2));
        const dist = Math.hypot(px - proj * s.dx, pz - proj * s.dz);
        if (dist <= s.hw) {
          const sy = s.y0 + (s.y1 - s.y0) * proj;
          if (s.priority > bestPrio || (s.priority === bestPrio && sy > bestY)) {
            bestY = sy;
            bestPrio = s.priority;
            bestKind = s.kind;
            bestFriction = s.friction;
          }
        } else if (s.hasSidewalk && dist <= s.outerHalfW && bestPrio < 2) {
          const swY = s.y0 + (s.y1 - s.y0) * proj + 0.08;
          if (swY > bestY) {
            bestY = swY;
            bestPrio = 2;
            bestKind = "sidewalk";
            bestFriction = 0.90;
          }
        }
      }
    }

    // 3. Check Filleted Intersection Apron Discs
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = jGrid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const j = list[i];
          const d2 = (x - j.x) ** 2 + (z - j.z) ** 2;
          if (d2 <= j.rad * j.rad) {
            if (bestPrio <= 3 && j.surfaceY >= bestY) {
              bestY = j.surfaceY;
              bestPrio = 3;
              bestKind = "junction";
              bestFriction = 1.0;
            }
          }
        }
      }
    }

    // 4. Maitighar Mandala circular raised podium edge check (outer ring stepped walk, inner blocked)
    const mDist2 = (x - mandalaPos.x) ** 2 + (z - mandalaPos.z) ** 2;
    if (mDist2 <= mandalaPos.rad * mandalaPos.rad && mandalaPos.topY > bestY) {
      bestY = mandalaPos.topY;
      bestPrio = 5;
      bestKind = "mandala";
      bestFriction = 0.90;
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
    junctions,
    nearJunction,
    sampleSurface,
    terrainSampler,
  };
}
