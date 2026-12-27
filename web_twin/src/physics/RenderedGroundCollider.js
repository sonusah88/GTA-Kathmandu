/**
 * Single Authoritative Ground Collider built directly from the EXACT final world-space
 * triangle vertices of rendered Road Asphalt, Intersection Aprons, Sidewalks/Curbs, and Bridge Decks.
 * Uses a fast 16 m x 16 m spatial triangle hash grid with exact barycentric vertical ray intersection
 * so tire-to-asphalt contact matches the GPU pixels 1:1 with zero underground snapping.
 */

export class RenderedGroundCollider {
  constructor(terrainSampler = null, cellSize = 16.0) {
    this.cellSize = cellSize;
    this.terrainSampler = terrainSampler;
    this.grid = new Map();
    this.triangleCount = 0;
  }

  /**
   * Indexes a flat XYZ vertex array [x0,y0,z0, x1,y1,z1, x2,y2,z2, ...] (non-indexed triangles).
   */
  addTrianglesFromPositions(positions, kind = "arterial", friction = 1.0) {
    if (!positions || positions.length < 9) return;
    const cs = this.cellSize;
    for (let i = 0; i <= positions.length - 9; i += 9) {
      const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
      const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
      const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];

      // Degenerate or near-vertical wall faces (skirts/curb risers) are NOT drivable horizontal surfaces
      const v0x = bx - ax, v0y = by - ay, v0z = bz - az;
      const v1x = cx - ax, v1y = cy - ay, v1z = cz - az;
      const ny = v0z * v1x - v0x * v1z; // cross(v0, v1).y
      const areaXZ = Math.abs(ny);
      if (areaXZ < 1e-4) continue;
      // Check triangle isn't almost vertical
      const nx = v0y * v1z - v0z * v1y;
      const nz = v0x * v1y - v0y * v1x;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      if (areaXZ / nLen < 0.35) continue;

      const minX = Math.min(ax, bx, cx);
      const maxX = Math.max(ax, bx, cx);
      const minZ = Math.min(az, bz, cz);
      const maxZ = Math.max(az, bz, cz);

      const tri = {
        ax, ay, az,
        bx, by, bz,
        cx, cy, cz,
        minX, maxX, minZ, maxZ,
        kind,
        friction,
      };
      this.triangleCount++;

      const c0 = Math.floor(minX / cs), c1 = Math.floor(maxX / cs);
      const r0 = Math.floor(minZ / cs), r1 = Math.floor(maxZ / cs);
      for (let c = c0; c <= c1; c++) {
        for (let r = r0; r <= r1; r++) {
          const key = `${c},${r}`;
          let list = this.grid.get(key);
          if (!list) {
            list = [];
            this.grid.set(key, list);
          }
          list.push(tri);
        }
      }
    }
  }

  addBufferGeometry(geo, kind = "arterial", friction = 1.0) {
    if (!geo) return;
    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    const attr = nonIdx.attributes?.position;
    if (attr?.array) {
      this.addTrianglesFromPositions(attr.array, kind, friction);
    }
    if (nonIdx !== geo) nonIdx.dispose();
  }

  /**
   * Vertical downward raycast at (x, z) from ceilingY:
   * Returns highest rendered drivable surface (road, junction, bridge, sidewalk) at or below ceilingY.
   */
  queryHighestBelow(x, z, ceilingY = 1e6) {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const list = this.grid.get(`${cx},${cz}`);
    if (!list) return null;

    let bestY = -Infinity;
    let bestKind = null;
    let bestFriction = 1.0;

    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (x < t.minX - 0.02 || x > t.maxX + 0.02 || z < t.minZ - 0.02 || z > t.maxZ + 0.02) continue;

      // Barycentric coordinates in XZ plane
      const v0x = t.cx - t.ax, v0z = t.cz - t.az;
      const v1x = t.bx - t.ax, v1z = t.bz - t.az;
      const v2x = x - t.ax, v2z = z - t.az;

      const dot00 = v0x * v0x + v0z * v0z;
      const dot01 = v0x * v1x + v0z * v1z;
      const dot02 = v0x * v2x + v0z * v2z;
      const dot11 = v1x * v1x + v1z * v1z;
      const dot12 = v1x * v2x + v1z * v2z;

      const denom = dot00 * dot11 - dot01 * dot01;
      if (Math.abs(denom) < 1e-8) continue;
      const invDenom = 1.0 / denom;
      const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
      const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
      if (u < -0.015 || v < -0.015 || u + v > 1.015) continue;

      const uc = Math.max(0, Math.min(1, u));
      const vc = Math.max(0, Math.min(1 - uc, v));
      const hitY = t.ay + uc * (t.cy - t.ay) + vc * (t.by - t.ay);
      if (hitY <= ceilingY && hitY > bestY) {
        bestY = hitY;
        bestKind = t.kind;
        bestFriction = t.friction;
      }
    }

    if (bestKind === null) return null;
    return { y: bestY, kind: bestKind, friction: bestFriction };
  }
}
