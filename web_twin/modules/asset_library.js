import * as THREE from "three";
import { vehicleAssetRegistry } from "../src/assets/VehicleAssetRegistry.js";
import { vehicleGLBAutoImporter } from "../src/assets/VehicleGLBAutoImporter.js";

function loadTex(loader, url, repeatX, repeatY, srgb, maxAniso) {
  if (typeof window !== "undefined" && window.__isHeadlessNodeTest) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 5000);
    loader.load(
      url,
      (tex) => {
        clearTimeout(timer);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = Math.min(16, maxAniso || 16);
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => { clearTimeout(timer); resolve(null); }
    );
  });
}

/**
 * Loads ALL photo-scanned Poly Haven WebP PBR sets (16x anisotropy, sRGB albedo / linear data),
 * 11 optimized Meshopt+WebP Poly Haven CC0 3D models, 4 sculpted Nepali humanoid GLBs,
 * and existing hero/AI vehicle/vegetation/landmark GLBs via the singleton VehicleAssetRegistry.
 */
export async function loadKathmanduAssetLibrary(csm = null, maxAniso = 16, renderer = null, onProgress = null) {
  const texLoader = new THREE.TextureLoader();

  const pbrIds = [
    ["asphalt_02", 1, 2],
    ["asphalt_04", 1, 2],
    ["gravel_road", 2, 2],
    ["concrete_floor_worn_001", 2, 2],
    ["concrete_wall_008", 2, 2],
    ["chipped_concrete", 2, 2],
    ["brick_pavement_02", 1, 1],
    ["brick_pavement", 2, 2],
    ["brick_4", 2, 2],
    ["brick_wall_001", 2, 2],
    ["damaged_plaster", 2, 2],
    ["beige_wall_001", 2, 2],
    ["blue_plaster_weathered", 2, 2],
    ["corrugated_iron", 2, 2],
    ["dark_wood", 2, 2],
    ["byzantine_stone_wall", 2, 2],
    ["river_small_rocks", 2, 2],
    ["aerial_grass_rock", 4, 4],
    ["brown_mud_leaves_01", 3, 3],
  ];

  const origModels = [
    "toyota_fortuner",
    "mahindra_scorpio_real",
    "scorpio_classic",
    "scorpio_n",
    "sajha_ev_bus",
    "nepal_yatayat_bus",
    "safa_tempo",
    "nagoya_bus",
    "scania_touring_bus",
    "white_taxi",
    "skoda_combi",
    "commuter_bike",
    "scooter",
    "cycle_bike",
    // Lightweight AI traffic LOD1 GLBs
    "scania_touring_bus_lod1",
    "white_taxi_lod1",
    "skoda_combi_lod1",
    "commuter_bike_lod1",
    "scooter_lod1",
    "sajha_ev_bus_lod1",
    "nepal_yatayat_bus_lod1",
    "nagoya_bus_lod1",
    "safa_tempo_lod1",
    "cycle_bike_lod1",
    // Vegetation & Hero Landmarks
    "ktm_maple_tree",
    "ktm_canopy_tree",
    "ktm_pine_tree",
    "ktm_pine_tree_b",
    "ktm_forest_shrub",
    "balen_shah",
    "dharahara",
    "tia_a319",
    "tia_widebody",
    "tia_chainlink_fence",
    "bijulibazar_arch",
    "pashupatinath_pagoda",
    "ktm_roadside_stall",
    "ktm_barrier",
    "ktm_trash_bin",
    "ktm_market_crate",
  ];

  const optimizedPublicModels = [
    "island_tree_01",
    "calathea_orbifolia_01",
    "anthurium_botany_01",
    "boulder_01",
    "coast_rocks_01",
    "wooden_crate_01",
    "barrel_03",
    "cement_bag",
    "chinese_stool",
    "brass_diya_lantern",
    "ceramic_pot",
    "ktm_pedestrian_casual",
    "ktm_pedestrian_kurta",
    "ktm_bazaar_vendor",
    "ktm_traffic_police",
  ];

  const legacyCc0Models = ["painted_wooden_bench"];

  const pbr = {};
  const pbrPromise = Promise.allSettled(
    pbrIds.map(async ([id, rx, ry]) => {
      const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
        loadTex(texLoader, `./public/textures/pbr/${id}/diffuse.webp`, rx, ry, true, maxAniso),
        loadTex(texLoader, `./public/textures/pbr/${id}/nor_gl.webp`, rx, ry, false, maxAniso),
        loadTex(texLoader, `./public/textures/pbr/${id}/rough.webp`, rx, ry, false, maxAniso),
        loadTex(texLoader, `./public/textures/pbr/${id}/ao.webp`, rx, ry, false, maxAniso),
      ]);
      if (map) pbr[id] = { map, normalMap, roughnessMap, aoMap };
    })
  );

  const glbItems = [
    ...origModels.map((id) => ({ id, url: `./assets/models/${id}.glb` })),
    ...optimizedPublicModels.map((id) => ({ id, url: `./public/models/optimized/${id}.glb` })),
    ...legacyCc0Models.map((id) => ({ id, url: `./assets/cc0_models/${id}/${id}.gltf` })),
  ];

  const [_, registryStats, manifestStats] = await Promise.all([
    pbrPromise,
    vehicleAssetRegistry.preloadBatch(glbItems, { renderer, csm, maxAniso, onProgress }),
    vehicleGLBAutoImporter.preloadFromManifest(renderer, csm),
  ]);

  const models = {};
  for (const { id } of glbItems) {
    const proto = vehicleAssetRegistry.prototypes.get(id);
    if (proto) models[id] = proto;
  }

  return {
    pbr,
    models,
    registry: vehicleAssetRegistry,
    autoImporter: vehicleGLBAutoImporter,
    registryStats,
    manifestStats,
    loadedPbrIds: Object.keys(pbr),
    loadedOptimizedModels: optimizedPublicModels.filter((id) => Boolean(models[id])),
  };
}
