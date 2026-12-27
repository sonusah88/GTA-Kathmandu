/**
 * Urban Building-Pad Terrain Flattener & Urban Surface Splat Mask Builder.
 * 1. Locks every building ground pad (footprint + 4.0 m setback apron) to fronting road elevation + 0.14 m
 *    so terrain mounds can NEVER bury ground-floor shutters or swell between curbs and shops.
 * 2. Computes per-vertex `aUrbanMix` (0 = Parks/Rivers/TIA Terraces/Mrigasthali, 1 = Dense Urban Concrete/Paver/Earth).
 */

function smoothstep01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function buildUrbanPadGrid(buildings, roadField, baseTerrainSampler) {
  const CELL = 28;
  const padGrid = new Map();
  const buildingPadElevs = new Float32Array(buildings.length);

  for (let i = 0; i < buildings.length; i++) {
    const [x, , z, w, , d, rot] = buildings[i];
    const corridor = roadField.queryNearestRoadCorridor(x, z);
    const padY = corridor && corridor.dist < 65.0
      ? corridor.roadY + 0.14
      : baseTerrainSampler(x, z);
    buildingPadElevs[i] = padY;

    const hw = w * 0.5 + 4.0;
    const hd = d * 0.5 + 4.0;
    const boundR = Math.hypot(hw, hd) + 9.5;
    const pad = { x, z, hw, hd, cos: Math.cos(-rot), sin: Math.sin(-rot), padY };

    const cMin = Math.floor((x - boundR) / CELL);
    const cMax = Math.floor((x + boundR) / CELL);
    const rMin = Math.floor((z - boundR) / CELL);
    const rMax = Math.floor((z + boundR) / CELL);
    for (let c = cMin; c <= cMax; c++) {
      for (let r = rMin; r <= rMax; r++) {
        const key = `${c},${r}`;
        if (!padGrid.has(key)) padGrid.set(key, []);
        padGrid.get(key).push(pad);
      }
    }
  }

  return { padGrid, buildingPadElevs, CELL };
}

function buildParkAndRiverBoxes(worldData) {
  const boxes = [];
  for (const p of worldData.parks || []) {
    if (p.aero || !p.pts || p.pts.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const pt of p.pts) {
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[2] < minZ) minZ = pt[2];
      if (pt[2] > maxZ) maxZ = pt[2];
    }
    boxes.push({ minX, maxX, minZ, maxZ });
  }
  return boxes;
}

export function flattenUrbanBuildingPadsAndMask(
  hiElev,
  urbanMixAttr,
  hiCols,
  hiRows,
  westX,
  northZ,
  stepX,
  stepZ,
  roadField,
  urbanPadData,
  worldData
) {
  const { padGrid, CELL } = urbanPadData;
  const parkBoxes = buildParkAndRiverBoxes(worldData);

  const isPark = (x, z) => {
    for (let i = 0; i < parkBoxes.length; i++) {
      const b = parkBoxes[i];
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return true;
    }
    return false;
  };

  for (let row = 0; row < hiRows; row++) {
    const z = northZ + row * stepZ;
    const cz = Math.floor(z / CELL);
    for (let col = 0; col < hiCols; col++) {
      const idx = row * hiCols + col;
      const x = westX + col * stepX;
      const cx = Math.floor(x / CELL);

      // Keep TIA highland slopes, riverbanks & parks lush green
      const inTIAEast = x > 1420 && z < 980 && z > -2400;
      const inMrigasthali = x > 950 && x < 1550 && z < -1900;
      const parkFlag = isPark(x, z);

      let nearestPadDist = Infinity;
      let nearestPadY = hiElev[idx];
      let nearbyBuildings = 0;

      for (let dc = -1; dc <= 1; dc++) {
        for (let dr = -1; dr <= 1; dr++) {
          const list = padGrid.get(`${cx + dc},${cz + dr}`);
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const p = list[i];
            const dx = x - p.x;
            const dz = z - p.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < 784) nearbyBuildings++;
            // Oriented box distance into building + 4.0m front/side setback apron
            const lx = dx * p.cos - dz * p.sin;
            const lz = dx * p.sin + dz * p.cos;
            const ox = Math.max(0, Math.abs(lx) - p.hw);
            const oz = Math.max(0, Math.abs(lz) - p.hd);
            const dBox = Math.hypot(ox, oz);
            if (dBox < nearestPadDist - 0.05 || (Math.abs(dBox - nearestPadDist) <= 0.05 && p.padY < nearestPadY)) {
              nearestPadDist = dBox;
              nearestPadY = p.padY;
            }
          }
        }
      }

      const roadInfo = roadField.queryNearestRoadCorridor(x, z);
      const inAsphaltCut = roadInfo && !roadInfo.seg.br && roadInfo.dist <= roadInfo.halfW + 0.45;
      const inFootCorridor = !inAsphaltCut && roadInfo && !roadInfo.seg.br && roadInfo.dist <= roadInfo.outerHalfW + 3.2;

      // Never raise terrain into asphalt cut or above the +0.18m brick footpath deck (eliminates Z-clipping on slopes!)
      if (inAsphaltCut) {
        hiElev[idx] = Math.min(hiElev[idx], roadInfo.roadY - 0.48);
      } else if (inFootCorridor) {
        hiElev[idx] = Math.max(roadInfo.roadY - 0.16, Math.min(hiElev[idx], roadInfo.roadY - 0.08));
      } else if (nearestPadDist < 10.5) {
        if (nearestPadDist <= 3.4) {
          hiElev[idx] = Math.max(nearestPadY - 0.04, roadInfo && !roadInfo.seg.br && roadInfo.dist < 22 ? roadInfo.roadY + 0.04 : nearestPadY - 0.04);
        } else {
          const t = smoothstep01((nearestPadDist - 3.4) / 7.1);
          const targetY = (nearestPadY - 0.04) * (1 - t) + hiElev[idx] * t;
          // Prevent any green hill mound from rising sharply right in front of shop shutters
          hiElev[idx] = Math.min(targetY, nearestPadY + 0.04 + t * 2.2);
        }
      }

      // Compute urban ground splat mask (1.0 = Concrete/Paver/Compacted Alley, 0.0 = Grass/Terrace)
      let uMix = 0.0;
      if (!parkFlag && !inTIAEast && !inMrigasthali) {
        if (nearestPadDist <= 6.0 || nearbyBuildings >= 2 || (roadInfo && roadInfo.dist <= 16.5 && roadInfo.seg.tier <= 2)) {
          uMix = 1.0;
        } else if (nearestPadDist <= 14.0 || nearbyBuildings === 1) {
          uMix = 0.65;
        }
      }
      urbanMixAttr[idx] = uMix;
    }
  }
}
