import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { registerMaterialWithCSMAndShader } from "./pbr_shaders.js";

function loadTex(loader, url, repeatX, repeatY, srgb, maxAniso) {
  if (typeof window !== "undefined" && window.__isHeadlessNodeTest) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 4000);
    loader.load(
      url,
      (tex) => {
        clearTimeout(timer);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => { clearTimeout(timer); resolve(null); }
    );
  });
}

function loadGltfScene(loader, url, csm, tag) {
  if (typeof window !== "undefined" && window.__isHeadlessNodeTest) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 5000);
    loader.load(
      url,
      (gltf) => {
        clearTimeout(timer);
        const root = gltf.scene;
        root.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = true;
          o.receiveShadow = true;
          const m = o.material;
          if (!m) return;
          const name = (m.name || "").toLowerCase();
          if (name.includes("glass")) {
            o.material = new THREE.MeshPhysicalMaterial({
              color: 0x101d28,
              roughness: 0.05,
              metalness: 0.12,
              clearcoat: 1.0,
              clearcoatRoughness: 0.04,
              envMapIntensity: 1.65,
              transparent: true,
              opacity: 0.56,
            });
          } else if (name.includes("paint") || name.includes("white") || name.includes("green")) {
            o.material = new THREE.MeshPhysicalMaterial({
              color: m.color ? m.color.clone() : new THREE.Color(0xdcdede),
              roughness: m.roughness ?? 0.25,
              metalness: m.metalness ?? 0.22,
              clearcoat: 0.95,
              clearcoatRoughness: 0.08,
              envMapIntensity: 1.0,
            });
          }
          if (o.material.isMeshStandardMaterial) {
            registerMaterialWithCSMAndShader(o.material, csm, `${tag}_${o.material.name || o.name}`);
          }
        });
        resolve(root);
      },
      undefined,
      () => resolve(null)
    );
  });
}

/**
 * Asynchronously loads verified Poly Haven CC0 1K PBR texture maps,
 * Poly Haven CC0 street prop GLTFs, and our original lofted Kathmandu GLB fleet/landmarks.
 */
export async function loadKathmanduAssetLibrary(csm = null, maxAniso = 16) {
  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();

  const pbrIds = [
    ["asphalt_02", 1, 2],
    ["brick_pavement_02", 1, 1],
    ["brick_4", 2, 2],
    ["damaged_plaster", 2, 2],
  ];
  const origModels = [
    "scorpio_classic",
    "sajha_ev_bus",
    "nepal_yatayat_bus",
    "safa_tempo",
    "white_taxi",
    "commuter_bike",
    "bijulibazar_arch",
    "pashupatinath_pagoda",
    "ktm_roadside_stall",
  ];
  const cc0Models = [
    "concrete_road_barrier",
    "metal_trash_can",
    "plastic_crate_01",
    "painted_wooden_bench",
    "island_tree_01",
  ];

  const pbr = {};
  const models = {};

  const tasks = [];
  for (const [id, rx, ry] of pbrIds) {
    tasks.push((async () => {
      const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
        loadTex(texLoader, `./assets/pbr/${id}/diffuse_1k.jpg`, rx, ry, true, maxAniso),
        loadTex(texLoader, `./assets/pbr/${id}/nor_gl_1k.jpg`, rx, ry, false, maxAniso),
        loadTex(texLoader, `./assets/pbr/${id}/rough_1k.jpg`, rx, ry, false, maxAniso),
        loadTex(texLoader, `./assets/pbr/${id}/ao_1k.jpg`, rx, ry, false, maxAniso),
      ]);
      if (map) pbr[id] = { map, normalMap, roughnessMap, aoMap };
    })());
  }

  for (const id of origModels) {
    tasks.push((async () => {
      const scene = await loadGltfScene(gltfLoader, `./assets/models/${id}.glb`, csm, `orig_${id}`);
      if (scene) models[id] = scene;
    })());
  }

  for (const id of cc0Models) {
    tasks.push((async () => {
      const scene = await loadGltfScene(gltfLoader, `./assets/cc0_models/${id}/${id}.gltf`, csm, `cc0_${id}`);
      if (scene) models[id] = scene;
    })());
  }

  await Promise.allSettled(tasks);
  return { pbr, models };
}
