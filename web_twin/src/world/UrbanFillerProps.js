import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";

/**
 * Instanced Kathmandu Urban Filler Props (< 10 draw calls):
 * Populates arterial setbacks & empty gaps across Koteshwor, Baneshwor, Tinkune, Sinamangal,
 * Gaushala & Ratnapark with exposed brick compound walls, corrugated tin awnings (jasta),
 * concrete entrance steps, and neat rows of sidewalk-parked commuter motorcycles.
 */
export function buildKathmanduUrbanFiller(scene, buildings, surfaceSys, urbanPadData, csm = null, assetLib = null) {
  const grp = new THREE.Group();
  grp.name = "Kathmandu_Urban_Filler";
  scene.add(grp);

  const brickPbr = assetLib?.pbr?.brick_wall_001 || assetLib?.pbr?.brick_4;
  const ironPbr = assetLib?.pbr?.corrugated_iron;
  const concPbr = assetLib?.pbr?.concrete_wall_008;
  const woodPbr = assetLib?.pbr?.dark_wood;

  const brickWallMat = new THREE.MeshStandardMaterial({
    color: brickPbr ? 0xffffff : 0xa24b37,
    map: brickPbr?.map || null,
    normalMap: brickPbr?.normalMap || null,
    roughnessMap: brickPbr?.roughnessMap || null,
    aoMap: brickPbr?.aoMap || null,
    roughness: 0.88,
  });
  const awningMat = new THREE.MeshStandardMaterial({
    color: ironPbr ? 0x9fb8cc : 0x3b6078,
    map: ironPbr?.map || null,
    normalMap: ironPbr?.normalMap || null,
    roughnessMap: ironPbr?.roughnessMap || null,
    roughness: 0.52,
    metalness: 0.45,
  });
  const stepMat = new THREE.MeshStandardMaterial({
    color: concPbr ? 0xd2d0ca : 0x8a8d91,
    map: concPbr?.map || null,
    normalMap: concPbr?.normalMap || null,
    roughnessMap: concPbr?.roughnessMap || null,
    roughness: 0.90,
  });
  const bikeBodyMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.5 });
  const stallWoodMat = new THREE.MeshStandardMaterial({
    color: woodPbr ? 0xffffff : 0x7a5638,
    map: woodPbr?.map || null,
    normalMap: woodPbr?.normalMap || null,
    roughnessMap: woodPbr?.roughnessMap || null,
    roughness: 0.86,
  });
  for (const m of [brickWallMat, awningMat, stepMat, stallWoodMat]) {
    registerMaterialWithCSMAndShader(m, csm, "ktm_urban_fill");
  }

  const wallTransforms = [];
  const awningTransforms = [];
  const stepTransforms = [];
  const bikeTransforms = [];
  const kioskTransforms = [];

  const { buildingPadElevs } = urbanPadData;
  const maxCheck = Math.min(buildings.length, 4800);

  for (let i = 0; i < maxCheck; i += 3) {
    const [x, , z, w, , d, rot] = buildings[i];
    // Focus dense street life across core phase 1 commercial corridors
    if (Math.hypot(x, z) > 2250) continue;
    const corridor = surfaceSys.queryNearestRoadCorridor(x, z);
    if (!corridor || corridor.seg.tier > 2 || corridor.dist > 26.0 || corridor.dist < corridor.halfW + 3.8) continue;

    const padY = buildingPadElevs[i] ?? surfaceSys.sampleSurface(x, z).y;
    const dirX = Math.sin(rot), dirZ = Math.cos(rot);
    const rx = dirZ, rz = -dirX;

    // Note: Building front steps & shopfront awnings are now crafted directly by KathmanduBuildingFactory.js.
    // Keep exposed red-brick compound walls, sidewalk motorbikes & infill stalls here.

    // 2. Exposed Red-Brick Compound Wall flanking side lots (every 4th building)
    if (i % 4 === 0 && wallTransforms.length < 360) {
      const wx = x + rx * (w * 0.5 + 1.8);
      const wz = z + rz * (w * 0.5 + 1.8);
      if (!surfaceSys.isPointInAsphaltOrJunction(wx, wz, -1, 1.9) && !surfaceSys.nearJunction(wx, wz, 18.0)) {
        const wy = surfaceSys.sampleSurface(wx, wz).y;
        wallTransforms.push({ x: wx, y: wy + 0.85, z: wz, rot: rot + Math.PI * 0.5 });
      }
    }

    // 3. Row of Sidewalk-Parked Commuter Motorbikes & Scooters outside shops (strictly off lanes)
    if (i % 5 === 0 && bikeTransforms.length < 240) {
      const bx = x + dirX * (d * 0.5 + 1.6);
      const bz = z + dirZ * (d * 0.5 + 1.6);
      if (!surfaceSys.isPointInAsphaltOrJunction(bx, bz, -1, 1.8) && !surfaceSys.nearJunction(bx, bz, 18.0)) {
        const by = surfaceSys.sampleSurface(bx, bz).y;
        bikeTransforms.push({ x: bx, y: by, z: bz, rot: rot + 0.3, hex: i % 3 === 0 ? 0xb91c1c : i % 3 === 1 ? 0x1d4ed8 : 0x1e293b });
      }
    }

    // 4. Roadside 1-story tea/fruit/hardware infill stalls in gaps
    if (i % 7 === 0 && kioskTransforms.length < 180) {
      const kx = x - rx * (w * 0.5 + 2.2);
      const kz = z - rz * (w * 0.5 + 2.2);
      if (!surfaceSys.isPointInAsphaltOrJunction(kx, kz, -1, 1.9) && !surfaceSys.nearJunction(kx, kz, 18.0)) {
        const ky = surfaceSys.sampleSurface(kx, kz).y;
        kioskTransforms.push({ x: kx, y: ky + 1.05, z: kz, rot });
      }
    }
  }

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  if (wallTransforms.length) {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 1.9, 5.2), brickWallMat, wallTransforms.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    wallTransforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grp.add(inst);
  }

  if (awningTransforms.length) {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 1.35), awningMat, awningTransforms.length);
    inst.castShadow = false;
    inst.receiveShadow = true;
    awningTransforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0.24, t.rot, 0);
      dummy.scale.set(t.w, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grp.add(inst);
  }

  if (stepTransforms.length) {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.28, 1.15), stepMat, stepTransforms.length);
    inst.receiveShadow = true;
    stepTransforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.w, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grp.add(inst);
  }

  if (kioskTransforms.length) {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 2.2, 2.1), stallWoodMat, kioskTransforms.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    kioskTransforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grp.add(inst);
  }

  if (bikeTransforms.length) {
    const bikeGlb = assetLib?.models?.commuter_bike_lod1 || assetLib?.models?.scooter_lod1 || assetLib?.models?.commuter_bike;
    if (bikeGlb) {
      bikeGlb.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(bikeGlb);
      const liftY = Number.isFinite(box.min.y) ? -box.min.y : 0;
      const tmpW = new THREE.Matrix4();
      const liftM = new THREE.Matrix4().makeTranslation(0, liftY, 0);
      const instM = new THREE.Matrix4();
      bikeGlb.traverse((ch) => {
        if (!ch.isMesh || !ch.geometry) return;
        const m = ch.material ? ch.material.clone() : bikeBodyMat;
        const inst = new THREE.InstancedMesh(ch.geometry, m, bikeTransforms.length);
        inst.castShadow = false;
        inst.receiveShadow = true;
        tmpW.copy(ch.matrixWorld).premultiply(liftM);
        bikeTransforms.forEach((t, idx) => {
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(0, t.rot, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          instM.multiplyMatrices(dummy.matrix, tmpW);
          inst.setMatrixAt(idx, instM);
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        grp.add(inst);
      });
    }
  }

  // Step 5 Kathmandu Clutter: Poly Haven Crates, Barrels, Cement Bags, Tea-Shop Stools, Ceramic Pots
  const placeOptimizedPropBatch = (modelKey, slots, scale = 1.0) => {
    const src = assetLib?.models?.[modelKey];
    if (!src || !slots.length) return;
    src.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(src);
    const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
    const scaleM = new THREE.Matrix4().makeScale(scale, scale, scale);
    const liftM = new THREE.Matrix4().makeTranslation(0, -minY * scale, 0);
    const tmpW = new THREE.Matrix4();
    const instM = new THREE.Matrix4();
    src.traverse((ch) => {
      if (!ch.isMesh || !ch.geometry) return;
      const inst = new THREE.InstancedMesh(ch.geometry, ch.material, slots.length);
      inst.castShadow = false;
      inst.receiveShadow = true;
      tmpW.copy(ch.matrixWorld).premultiply(scaleM).premultiply(liftM);
      slots.forEach((t, idx) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instM.multiplyMatrices(dummy.matrix, tmpW);
        inst.setMatrixAt(idx, instM);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      grp.add(inst);
    });
  };
  placeOptimizedPropBatch("wooden_crate_01", kioskTransforms.slice(0, 60).map((k) => ({ ...k, x: k.x + 1.4, y: surfaceSys.sampleSurface(k.x + 1.4, k.z).y })), 1.0);
  placeOptimizedPropBatch("barrel_03", kioskTransforms.slice(60, 110).map((k) => ({ ...k, x: k.x - 1.4, y: surfaceSys.sampleSurface(k.x - 1.4, k.z).y })), 1.0);
  placeOptimizedPropBatch("cement_bag", wallTransforms.slice(0, 75).map((w) => ({ ...w, y: surfaceSys.sampleSurface(w.x, w.z).y })), 1.15);
  placeOptimizedPropBatch("chinese_stool", kioskTransforms.slice(0, 70).map((k) => ({ ...k, z: k.z + 1.3, y: surfaceSys.sampleSurface(k.x, k.z + 1.3).y })), 1.0);
  placeOptimizedPropBatch("ceramic_pot", wallTransforms.slice(75, 130).map((w) => ({ ...w, y: surfaceSys.sampleSurface(w.x, w.z).y })), 1.1);

  // NEA Utility Poles & overhead cables now built cleanly by KathmanduUtilityPoles.js (with T-crossarms, insulators & fiber loops).
  // Retain Pashupatinath Tibetan/Nepali Prayer Flag Strings (Lungta) near Arya Ghat & Boudhanath corridor
  const flagCols = [0x2563eb, 0xf8fafc, 0xdc2626, 0x16a34a, 0xeab308];
  const lungtaGeos = [];
  for (const [lx, lz] of [[1230.55, -2215.0], [1230.55, -2262.0], [1254.0, -2240.0]]) {
    const ly = surfaceSys.sampleSurface(lx, lz).y + 4.8;
    for (let k = 0; k < 15; k++) {
      const g = new THREE.BoxGeometry(0.28, 0.34, 0.02).toNonIndexed();
      const sag = Math.sin((k / 14) * Math.PI) * 0.75;
      g.translate(lx - 3.5 + k * 0.5, ly - sag, lz);
      const pos = g.attributes.position;
      const arr = new Float32Array(pos.count * 3);
      col.setHex(flagCols[k % flagCols.length]);
      for (let v = 0; v < pos.count; v++) { arr[v * 3] = col.r; arr[v * 3 + 1] = col.g; arr[v * 3 + 2] = col.b; }
      g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
      lungtaGeos.push(g);
    }
  }
  if (lungtaGeos.length) {
    const ml = mergeGeometries(lungtaGeos, false);
    if (ml) grp.add(new THREE.Mesh(ml, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })));
    lungtaGeos.forEach((g) => g.dispose());
  }

  return { grp, stats: { walls: wallTransforms.length, awnings: awningTransforms.length, bikes: bikeTransforms.length, kiosks: kioskTransforms.length } };
}
