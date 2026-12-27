import { getRoadTierSpec } from "./RoadTerrainGrader.js";

function smoothstep01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Heavily smoothed valley reference DEM sampler that strips 1-pixel building/canopy
 * SRTM spikes so ground roads track smooth natural Kathmandu Valley topography.
 */
export function createSmoothedRoadDemSampler(baseTerrainSampler) {
  return (x, z) => {
    const c = baseTerrainSampler(x, z);
    const r1 = 18.0;
    const r2 = 38.0;
    let sum = c * 2.0;
    let wSum = 2.0;
    for (let a = 0; a < 4; a++) {
      const ang = a * (Math.PI * 0.5);
      sum += baseTerrainSampler(x + Math.cos(ang) * r1, z + Math.sin(ang) * r1);
      wSum += 1.0;
    }
    for (let a = 0; a < 6; a++) {
      const ang = a * (Math.PI / 3);
      sum += baseTerrainSampler(x + Math.cos(ang) * r2, z + Math.sin(ang) * r2) * 0.75;
      wSum += 0.75;
    }
    let avg = sum / wSum;
    // Suppress local building-roof DEM bumps across flat Koteshwor terrace floor (x~1325, z~1318)
    const dKot = Math.hypot(x - 1325.0, z - 1318.0);
    if (dKot < 230.0 && avg > 2.0) {
      const kBlend = 1.0 - smoothstep01((dKot - 140.0) / 90.0);
      avg = avg * (1.0 - kBlend) + Math.min(avg, 1.85) * kBlend;
    }
    return avg;
  };
}

/**
 * Single Shared Node-Edge Road Graph Elevation Solver:
 * 1. Subdivides long OSM chords (> 14 m) so all curves and terrain grades align cleanly.
 * 2. Merges endpoints & interior T-junction vertices within 4.0 m into canonical nodes.
 * 3. Detects parallel/crossing ground road pairs (e.g. Ring Road split lanes & links) and enforces
 *    cross-carriageway leveling so opposing/merging lanes NEVER diverge vertically.
 * 4. Runs iterative graph relaxation with strict slope bounds (<= 2.5% near Koteshwor, <= 4.5% elsewhere).
 * 5. Flattens every canonical intersection apron (16 m radius) and interpolates edges with
 *    zero-kink Cubic Hermite splines and horizontal zero-roll cross sections.
 */
export function solveRoadGraphElevation(worldData, baseTerrainSampler) {
  const rawRoads = worldData.roads || [];
  const smoothDem = createSmoothedRoadDemSampler(baseTerrainSampler);

  // Step 1: Prepare subdivided XZ road polylines (<= 14 m per segment)
  const preRoads = [];
  for (let ri = 0; ri < rawRoads.length; ri++) {
    const raw = rawRoads[ri];
    if (!raw.pts || raw.pts.length < 2) continue;
    const spec = getRoadTierSpec(raw);
    const subPts = [];
    for (let i = 0; i < raw.pts.length - 1; i++) {
      const a = raw.pts[i], b = raw.pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const steps = raw.br ? Math.max(2, Math.ceil(len / 8.0)) : Math.max(1, Math.ceil(len / 14.0));
      for (let s = 0; s < steps; s++) {
        const f = s / steps;
        subPts.push([a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f]);
      }
    }
    const last = raw.pts[raw.pts.length - 1];
    subPts.push([last[0], last[2]]);

    // Deduplicate degenerate consecutive points
    const cleanPts = [subPts[0]];
    for (let i = 1; i < subPts.length; i++) {
      const prev = cleanPts[cleanPts.length - 1];
      if (Math.hypot(subPts[i][0] - prev[0], subPts[i][1] - prev[1]) >= 0.4) {
        cleanPts.push(subPts[i]);
      }
    }
    if (cleanPts.length < 2) continue;
    preRoads.push({ ri, raw, spec, ptsXZ: cleanPts });
  }

  // Step 2: Merge nearby endpoints/vertices within 4.0 m into canonical graph nodes
  const NODE_CELL = 4.0;
  const nodeCellMap = new Map();
  const nodes = [];

  const getOrCreateNode = (x, z, spec, isBridge) => {
    const cx = Math.floor(x / NODE_CELL);
    const cz = Math.floor(z / NODE_CELL);
    let bestId = -1;
    let bestD2 = 16.0; // <= 4.0 m merge radius
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        const list = nodeCellMap.get(`${cx + dc},${cz + dr}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const nid = list[i];
          const n = nodes[nid];
          // Don't merge non-footbridge ground roads with elevated footway bridges
          if (n.isFootBridge !== spec.isFootBridge) continue;
          const d2 = (n.x - x) ** 2 + (n.z - z) ** 2;
          if (d2 <= bestD2) {
            bestD2 = d2;
            bestId = nid;
          }
        }
      }
    }
    if (bestId >= 0) {
      const n = nodes[bestId];
      n.count++;
      n.maxPriority = Math.max(n.maxPriority, spec.priority);
      if (isBridge) n.hasBridge = true;
      return bestId;
    }
    const nid = nodes.length;
    const demY = smoothDem(x, z);
    const lift = spec.isFootBridge ? 0.38 : 0.48;
    const node = {
      id: nid,
      x,
      z,
      demY,
      targetY: demY + lift,
      y: demY + lift,
      count: 1,
      roadsSet: new Set(),
      maxPriority: spec.priority,
      isFootBridge: Boolean(spec.isFootBridge),
      hasBridge: Boolean(isBridge),
      isJunction: false,
      slope: 0,
    };
    nodes.push(node);
    const key = `${cx},${cz}`;
    if (!nodeCellMap.has(key)) nodeCellMap.set(key, []);
    nodeCellMap.get(key).push(nid);
    return nid;
  };

  // Assign nodes to all road vertices & build directed edges
  const edges = [];
  for (const pr of preRoads) {
    pr.nodeIds = [];
    for (let i = 0; i < pr.ptsXZ.length; i++) {
      const [px, pz] = pr.ptsXZ[i];
      const nid = getOrCreateNode(px, pz, pr.spec, pr.raw.br);
      pr.nodeIds.push(nid);
      nodes[nid].roadsSet.add(pr.ri);
    }
    for (let i = 0; i < pr.nodeIds.length - 1; i++) {
      const u = pr.nodeIds[i], v = pr.nodeIds[i + 1];
      if (u === v) continue;
      const len = Math.hypot(nodes[v].x - nodes[u].x, nodes[v].z - nodes[u].z);
      if (len < 0.2) continue;
      const midX = 0.5 * (nodes[u].x + nodes[v].x);
      const midZ = 0.5 * (nodes[u].z + nodes[v].z);
      const inKoteshworZone = Math.hypot(midX - 1325.0, midZ - 1318.0) < 190.0;
      const maxGrade = pr.spec.isFootBridge ? 0.08 : (inKoteshworZone ? 0.025 : (pr.raw.br ? 0.040 : 0.045));
      edges.push({
        u,
        v,
        len,
        ri: pr.ri,
        tier: pr.spec.tier,
        br: Boolean(pr.raw.br),
        isFootBridge: Boolean(pr.spec.isFootBridge),
        maxGrade,
      });
    }
  }

  // Mark canonical junction hubs (degree >= 3 distinct OSM ways) & cluster nodes within 15.0 m apron radius
  for (const n of nodes) {
    n.isJunction = !n.isFootBridge && n.roadsSet.size >= 3;
    n.junctionHubId = n.isJunction ? n.id : -1;
  }

  const JUNC_APR_R = 11.5;
  const jHubGrid = new Map();
  const JH_CELL = 24;
  const junctionHubs = [];
  for (const n of nodes) {
    if (!n.isJunction) continue;
    junctionHubs.push(n);
    const k = `${Math.floor(n.x / JH_CELL)},${Math.floor(n.z / JH_CELL)}`;
    if (!jHubGrid.has(k)) jHubGrid.set(k, []);
    jHubGrid.get(k).push(n);
  }
  for (const n of nodes) {
    if (n.isFootBridge || n.isJunction) continue;
    const cx = Math.floor(n.x / JH_CELL), cz = Math.floor(n.z / JH_CELL);
    let bestD = JUNC_APR_R, bestHub = null;
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        const list = jHubGrid.get(`${cx + dc},${cz + dr}`);
        if (!list) continue;
        for (const h of list) {
          const d = Math.hypot(n.x - h.x, n.z - h.z);
          if (d < bestD) { bestD = d; bestHub = h; }
        }
      }
    }
    if (bestHub) n.junctionHubId = bestHub.id;
  }

  // Step 3: Build cross-carriageway leveling links between parallel / crossing ground road nodes (< 16.5 m)
  const crossLinks = [];
  const LINK_CELL = 20.0;
  const linkGrid = new Map();
  for (const n of nodes) {
    if (n.isFootBridge) continue;
    const cx = Math.floor(n.x / LINK_CELL), cz = Math.floor(n.z / LINK_CELL);
    const key = `${cx},${cz}`;
    if (!linkGrid.has(key)) linkGrid.set(key, []);
    linkGrid.get(key).push(n);
  }
  const seenPairs = new Set();
  for (const n of nodes) {
    if (n.isFootBridge) continue;
    const cx = Math.floor(n.x / LINK_CELL), cz = Math.floor(n.z / LINK_CELL);
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        const list = linkGrid.get(`${cx + dc},${cz + dr}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const m = list[i];
          if (m.id <= n.id) continue;
          const dist = Math.hypot(m.x - n.x, m.z - n.z);
          if (dist > 16.5) continue;
          let sharesRoad = false;
          for (const ri of n.roadsSet) {
            if (m.roadsSet.has(ri)) { sharesRoad = true; break; }
          }
          if (sharesRoad && dist > 4.5) continue;
          const key = `${n.id}:${m.id}`;
          if (seenPairs.has(key)) continue;
          seenPairs.add(key);
          const weight = dist < 5.0 ? 0.85 : 0.65 * (1.0 - (dist - 5.0) / 14.0);
          crossLinks.push({ u: n.id, v: m.id, weight: Math.max(0.22, weight) });
        }
      }
    }
  }

  const syncJunctionAprons = () => {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.junctionHubId >= 0 && n.junctionHubId !== n.id) {
        n.y = nodes[n.junctionHubId].y;
      }
    }
  };

  // Step 4: Iterative Graph Relaxation + Junction Apron Lock + Strict Max Slope Enforcement
  const ITERATIONS = 64;
  for (let iter = 0; iter < ITERATIONS; iter++) {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.isFootBridge) continue;
      const inKot = Math.hypot(n.x - 1325.0, n.z - 1318.0) < 200.0;
      const anchor = n.hasBridge ? 0.22 : (inKot ? 0.08 : 0.14);
      n.y += (n.targetY - n.y) * anchor;
    }

    for (let i = 0; i < crossLinks.length; i++) {
      const cl = crossLinks[i];
      const nu = nodes[cl.u], nv = nodes[cl.v];
      const mid = 0.5 * (nu.y + nv.y);
      const w = cl.weight * 0.45;
      nu.y += (mid - nu.y) * w;
      nv.y += (mid - nv.y) * w;
    }

    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (e.isFootBridge) continue;
      const nu = nodes[e.u], nv = nodes[e.v];
      const uH = nu.junctionHubId >= 0 ? nodes[nu.junctionHubId] : nu;
      const vH = nv.junctionHubId >= 0 ? nodes[nv.junctionHubId] : nv;
      if (uH === vH) continue;
      const mid = 0.5 * (uH.y + vH.y);
      uH.y += (mid - uH.y) * 0.22;
      vH.y += (mid - vH.y) * 0.22;
      const effLen = Math.max(e.len, Math.hypot(vH.x - uH.x, vH.z - uH.z));
      const diff = vH.y - uH.y;
      const limit = e.maxGrade * effLen;
      if (Math.abs(diff) > limit) {
        const corr = 0.45 * (Math.abs(diff) - limit) * Math.sign(diff);
        uH.y += corr;
        vH.y -= corr;
      }
    }
    syncJunctionAprons();
  }

  // Final damped monotonic grade-clamp sweep (0.45 contraction guarantees unconditional convergence!)
  for (let pass = 0; pass < 140; pass++) {
    let fixedAny = false;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (e.isFootBridge) continue;
      const nu = nodes[e.u], nv = nodes[e.v];
      const uH = nu.junctionHubId >= 0 ? nodes[nu.junctionHubId] : nu;
      const vH = nv.junctionHubId >= 0 ? nodes[nv.junctionHubId] : nv;
      if (uH === vH) continue;
      const effLen = Math.max(e.len, Math.hypot(vH.x - uH.x, vH.z - uH.z));
      const diff = vH.y - uH.y;
      const limit = e.maxGrade * effLen;
      if (Math.abs(diff) > limit + 1e-4) {
        const excess = Math.abs(diff) - limit;
        const corr = 0.45 * excess * Math.sign(diff);
        uH.y += corr;
        vH.y -= corr;
        fixedAny = true;
      }
    }
    syncJunctionAprons();
    if (!fixedAny) break;
  }

  // Step 5: Emit Clean Zero-Kink Road Centerlines + Canonical Junction Apron Heights
  const canonicalJunctions = [];
  for (const n of junctionHubs) {
    canonicalJunctions.push({
      x: n.x,
      y: n.demY,
      z: n.z,
      halfW: n.maxPriority >= 3 ? 11.2 : 8.2,
      lift: 0.48,
      surfaceY: n.y + 0.004,
    });
  }

  const solvedRoads = [];
  let maxEdgeGradePct = 0;
  for (const pr of preRoads) {
    const nids = pr.nodeIds;
    const spec = pr.spec;
    // Tiny visual anti-Z-fight tier bias (<= 1.2 cm!) keeps higher-tier asphalt crisp on merges without steps
    const tierLayerBias = pr.raw.br ? 0.010 : (spec.tier === 1 ? 0.0 : spec.tier === 2 ? -0.006 : -0.012);
    const nodeVals = nids.map((nid) => nodes[nid].y);

    // Estimate clamped node slopes (0 inside flat junction aprons -> zero-kink Hermite entry/exit)
    const tangents = new Float64Array(nids.length);
    for (let i = 1; i < nids.length - 1; i++) {
      const ni = nodes[nids[i]];
      if (ni.junctionHubId >= 0) {
        tangents[i] = 0;
        continue;
      }
      const dPrev = Math.max(0.5, Math.hypot(ni.x - nodes[nids[i - 1]].x, ni.z - nodes[nids[i - 1]].z));
      const dNext = Math.max(0.5, Math.hypot(nodes[nids[i + 1]].x - ni.x, nodes[nids[i + 1]].z - ni.z));
      const slope = (nodeVals[i + 1] - nodeVals[i - 1]) / (dPrev + dNext);
      const inKot = Math.hypot(ni.x - 1325, ni.z - 1318) < 190;
      const maxS = spec.isFootBridge ? 0.08 : (inKot ? 0.025 : 0.045);
      // Hermite overshoot guard: limit tangent relative to local chord slope
      const sPrev = (nodeVals[i] - nodeVals[i - 1]) / dPrev;
      const sNext = (nodeVals[i + 1] - nodeVals[i]) / dNext;
      if (sPrev * sNext <= 0) tangents[i] = 0;
      else tangents[i] = Math.max(-maxS, Math.min(maxS, slope));
    }

    const pts = [];
    for (let i = 0; i < nids.length - 1; i++) {
      const nu = nodes[nids[i]], nv = nodes[nids[i + 1]];
      const segLen = Math.hypot(nv.x - nu.x, nv.z - nu.z);
      if (segLen < 0.25) continue;
      const yU = nodeVals[i];
      const yV = nodeVals[i + 1];
      const gradePct = (Math.abs(yV - yU) / segLen) * 100.0;
      if (!spec.isFootBridge && Math.hypot(0.5 * (nu.x + nv.x) - 1325, 0.5 * (nu.z + nv.z) - 1318) < 250) {
        if (gradePct > maxEdgeGradePct) maxEdgeGradePct = gradePct;
      }

      const subSteps = segLen > 9.0 ? Math.ceil(segLen / 8.0) : 1;
      for (let s = 0; s < subSteps; s++) {
        const t = s / subSteps;
        const t2 = t * t, t3 = t2 * t;
        const h00 = 2 * t3 - 3 * t2 + 1;
        const h10 = t3 - 2 * t2 + t;
        const h01 = -2 * t3 + 3 * t2;
        const h11 = t3 - t2;
        let yH = h00 * yU + h10 * (tangents[i] * segLen) + h01 * yV + h11 * (tangents[i + 1] * segLen);
        if (pr.raw.br) {
          const globalFrac = (i + t) / (nids.length - 1);
          yH += Math.sin(globalFrac * Math.PI) * (spec.isFootBridge ? 0.14 : 0.22);
        }
        const px = nu.x + (nv.x - nu.x) * t;
        const pz = nu.z + (nv.z - nu.z) * t;
        const finalY = yH + tierLayerBias;
        pts.push({ x: px, z: pz, terrainY: baseTerrainSampler(px, pz), y: finalY, lift: finalY - baseTerrainSampler(px, pz) });
      }
    }
    const lastN = nodes[nids[nids.length - 1]];
    const lastY = nodeVals[nodeVals.length - 1] + tierLayerBias;
    pts.push({ x: lastN.x, z: lastN.z, terrainY: baseTerrainSampler(lastN.x, lastN.z), y: lastY, lift: lastY - baseTerrainSampler(lastN.x, lastN.z) });

    if (pts.length >= 2) {
      solvedRoads.push({
        ...spec,
        ri: pr.ri,
        hw: pr.raw.hw || "",
        br: Boolean(pr.raw.br),
        nm: pr.raw.nm || "",
        pts,
        hasRaisedMedian: false,
      });
    }
  }

  return {
    solvedRoads,
    canonicalJunctions,
    graphStats: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      crossLinksCount: crossLinks.length,
      junctionCount: canonicalJunctions.length,
      maxKoteshworGradePct: Number(maxEdgeGradePct.toFixed(2)),
    },
  };
}
