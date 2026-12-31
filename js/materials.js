/**
 * js/materials.js — PolyHaven CC0 HDRI + PBR Materials Library
 *
 * Loads authentic color, roughness, normal, and AO maps from PolyHaven assets
 * downloaded into ./assets/textures/ and ./assets/hdri/.
 */

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export async function loadEnvironment(renderer, onProgress) {
  const rgbeLoader = new RGBELoader();
  const hdrTex = await new Promise((resolve, reject) => {
    rgbeLoader.load(
      'assets/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
      (tex) => resolve(tex),
      undefined,
      (err) => reject(err)
    );
  });
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envMap = pmrem.fromEquirectangular(hdrTex).texture;
  hdrTex.dispose();
  pmrem.dispose();
  if (onProgress) onProgress(0.2, 'Loaded PolyHaven daylight HDRI…');
  return envMap;
}

function makeTextureLoader(maxAniso) {
  const loader = new THREE.TextureLoader();
  const cache = new Map();

  function loadMap(url, isColor = false, repeatX = 1, repeatY = 1) {
    const key = `${url}|${isColor}|${repeatX}|${repeatY}`;
    if (cache.has(key)) return cache.get(key);
    const tex = loader.load(url, undefined, undefined, () => {
      console.warn('Missing texture:', url);
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    cache.set(key, tex);
    return tex;
  }

  return loadMap;
}

export function createMaterials(renderer) {
  // Architectural surfaces read well from their color maps at browser scale.
  // Limiting anisotropy and skipping three extra detail samplers per material
  // saves texture bandwidth and shader work across the many wall/floor meshes.
  const maxAniso = Math.min(2, renderer.capabilities.getMaxAnisotropy());
  const loadMap = makeTextureLoader(maxAniso);

  function pbr(id, opts = {}) {
    const {
      repeat = [1, 1],
      color = 0xffffff,
      roughness = 1.0,
      metalness = 0.0,
      normalScale = 0.8,
      aoMapIntensity = 0.55,
      sheen = 0,
      sheenRoughness = 0.65,
      sheenColor = 0xffffff,
      clearcoat = 0,
      clearcoatRoughness = 0.15,
      envMapIntensity = 0.9,
      side = THREE.FrontSide,
    } = opts;

    const base = `assets/textures/${id}/${id}`;
    const matClass = (sheen > 0 || clearcoat > 0) ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const params = {
      color,
      map: loadMap(`${base}_diff.jpg`, true, repeat[0], repeat[1]),
      roughness,
      metalness,
      envMapIntensity,
      side,
    };
    if (sheen > 0) {
      params.sheen = sheen;
      params.sheenRoughness = sheenRoughness;
      params.sheenColor = new THREE.Color(sheenColor);
    }
    if (clearcoat > 0) {
      params.clearcoat = clearcoat;
      params.clearcoatRoughness = clearcoatRoughness;
    }
    return new matClass(params);
  }

  // Note: world-space UVs in architecture.js are emitted in METERS,
  // so repeat = [1 / tileMeters, 1 / tileMeters]!
  const mats = {
    // Floors (world-space UVs in meters)
    floorWood: pbr('laminate_floor_02', {
      repeat: [1 / 1.85, 1 / 1.85],
      color: 0xf4eadb,
      roughness: 0.72,
      normalScale: 0.55,
      envMapIntensity: 0.75,
      aoMapIntensity: 0.45,
    }),
    floorTileMatte: pbr('floor_tiles_06', {
      repeat: [1 / 1.65, 1 / 1.65],
      color: 0xf5f2ec,
      roughness: 0.88,
      normalScale: 0.45,
      envMapIntensity: 0.6,
      aoMapIntensity: 0.45,
    }),
    floorTileBath: pbr('large_grey_tiles', {
      repeat: [1 / 1.9, 1 / 1.9],
      color: 0xdce2e7,
      roughness: 0.78,
      normalScale: 0.5,
      envMapIntensity: 0.75,
      aoMapIntensity: 0.45,
    }),
    ceiling: new THREE.MeshStandardMaterial({
      color: 0xf2efe9,
      roughness: 0.96,
      side: THREE.DoubleSide,
    }),
    paverLight: pbr('square_concrete_pavers', {
      repeat: [1 / 2.0, 1 / 2.0],
      color: 0xe6e1d8,
      roughness: 0.96,
      normalScale: 0.75,
      envMapIntensity: 0.5,
    }),
    paverDark: pbr('square_concrete_pavers', {
      repeat: [1 / 1.8, 1 / 1.8],
      color: 0xc2c0ba,
      roughness: 0.95,
      normalScale: 0.8,
      envMapIntensity: 0.5,
    }),
    grass: pbr('leafy_grass', {
      repeat: [1 / 2.8, 1 / 2.8],
      color: 0xaad48d,
      roughness: 1.0,
      normalScale: 0.85,
      envMapIntensity: 0.35,
    }),
    groundSurrounding: new THREE.MeshStandardMaterial({
      color: 0xd8d3c8,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.35,
    }),

    // Walls (world-space UVs in meters)
    wallInterior: pbr('painted_plaster_wall', {
      repeat: [1 / 2.6, 1 / 2.6],
      color: 0xf4f0e8,
      roughness: 0.92,
      normalScale: 0.25,
      envMapIntensity: 0.55,
      aoMapIntensity: 0.3,
    }),
    wallExterior: pbr('painted_plaster_wall', {
      repeat: [1 / 2.8, 1 / 2.8],
      color: 0xece6da,
      roughness: 0.95,
      normalScale: 0.38,
      envMapIntensity: 0.5,
      aoMapIntensity: 0.35,
    }),
    wallBoundary: pbr('painted_plaster_wall', {
      repeat: [1 / 2.8, 1 / 2.8],
      color: 0xddd7cb,
      roughness: 0.96,
      normalScale: 0.45,
      envMapIntensity: 0.45,
    }),
    wallTopCap: new THREE.MeshStandardMaterial({
      color: 0x3f4650,
      roughness: 0.82,
      metalness: 0.05,
      envMapIntensity: 0.4,
    }),
    plinthConcrete: new THREE.MeshStandardMaterial({
      color: 0xc9c3b8,
      roughness: 0.9,
      metalness: 0.0,
    }),

    // Woods (doors, stair treads, cabinets, trims)
    woodDoor: pbr('oak_wood_planks', {
      repeat: [1 / 1.4, 1 / 1.4],
      color: 0xc99c6e,
      roughness: 0.62,
      normalScale: 0.55,
      envMapIntensity: 0.85,
    }),
    woodDark: pbr('dark_wooden_planks', {
      repeat: [1 / 1.4, 1 / 1.4],
      color: 0x8b674b,
      roughness: 0.56,
      normalScale: 0.5,
      envMapIntensity: 0.9,
    }),
    woodBathDoor: pbr('painted_plaster_wall', {
      repeat: [1 / 2.0, 1 / 2.0],
      color: 0xdfd8cd,
      roughness: 0.55,
      normalScale: 0.15,
      envMapIntensity: 0.7,
    }),
    cabinetWhite: new THREE.MeshPhysicalMaterial({
      color: 0xf4f1eb,
      roughness: 0.36,
      metalness: 0.0,
      clearcoat: 0.25,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.85,
    }),
    cabinetWood: pbr('oak_wood_planks', {
      repeat: [1 / 1.2, 1 / 1.2],
      color: 0xd9b38c,
      roughness: 0.55,
      normalScale: 0.4,
      envMapIntensity: 0.75,
    }),

    // Glossy Marble Kitchen Countertop
    marbleCounter: pbr('marble_01', {
      repeat: [1 / 1.5, 1 / 1.5],
      color: 0xf8f6f2,
      roughness: 0.22,
      normalScale: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.09,
      envMapIntensity: 1.25,
    }),

    // Real Glass (windows & shower partition)
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xcfe6f5,
      roughness: 0.04,
      metalness: 0.05,
      ior: 1.5,
      reflectivity: 0.95,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      envMapIntensity: 1.85,
      side: THREE.DoubleSide,
    }),
    glassShower: new THREE.MeshPhysicalMaterial({
      color: 0xdaf0f8,
      roughness: 0.08,
      metalness: 0.02,
      ior: 1.5,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      envMapIntensity: 1.5,
      side: THREE.DoubleSide,
    }),

    // Fabrics with physical sheen (beds, pillows, rugs, cushions)
    fabricCream: pbr('rough_linen', {
      repeat: [1.5, 1.5],
      color: 0xeee6d8,
      roughness: 0.96,
      normalScale: 0.6,
      sheen: 0.85,
      sheenRoughness: 0.65,
      sheenColor: 0xffffff,
      envMapIntensity: 0.45,
    }),
    fabricSlate: pbr('fabric_pattern_07', {
      repeat: [2.2, 2.2],
      color: 0x6b7f91,
      roughness: 0.94,
      normalScale: 0.65,
      sheen: 0.95,
      sheenRoughness: 0.55,
      sheenColor: 0xdce8f4,
      envMapIntensity: 0.5,
    }),
    fabricSage: pbr('rough_linen', {
      repeat: [2.0, 2.0],
      color: 0x8ea08d,
      roughness: 0.95,
      normalScale: 0.6,
      sheen: 0.85,
      sheenRoughness: 0.62,
      sheenColor: 0xe3eee2,
      envMapIntensity: 0.45,
    }),
    fabricTerracotta: pbr('fabric_pattern_07', {
      repeat: [2.5, 2.5],
      color: 0xc28a6f,
      roughness: 0.94,
      normalScale: 0.55,
      sheen: 0.8,
      sheenRoughness: 0.65,
      sheenColor: 0xf7e3d8,
      envMapIntensity: 0.45,
    }),
    rugLight: pbr('rough_linen', {
      repeat: [3.2, 2.4],
      color: 0xdfd7ca,
      roughness: 0.98,
      normalScale: 0.8,
      sheen: 0.7,
      sheenRoughness: 0.75,
      sheenColor: 0xfaf7f2,
      envMapIntensity: 0.3,
    }),
    rugPattern: pbr('fabric_pattern_07', {
      repeat: [3.0, 2.2],
      color: 0xc9bfb1,
      roughness: 0.98,
      normalScale: 0.85,
      sheen: 0.65,
      sheenRoughness: 0.78,
      sheenColor: 0xf5efe6,
      envMapIntensity: 0.3,
    }),

    // Metals & Sanitaryware
    windowFrame: new THREE.MeshStandardMaterial({
      color: 0x2f353d,
      roughness: 0.34,
      metalness: 0.72,
      envMapIntensity: 1.1,
    }),
    gateMetal: new THREE.MeshStandardMaterial({
      color: 0x262b33,
      roughness: 0.38,
      metalness: 0.82,
      envMapIntensity: 1.15,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xe8edf2,
      roughness: 0.12,
      metalness: 0.96,
      envMapIntensity: 1.5,
    }),
    stainlessSteel: new THREE.MeshStandardMaterial({
      color: 0xcdd3d8,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 1.25,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xcba661,
      roughness: 0.26,
      metalness: 0.9,
      envMapIntensity: 1.35,
    }),
    ceramicWhite: new THREE.MeshPhysicalMaterial({
      color: 0xfafafa,
      roughness: 0.12,
      metalness: 0.0,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.2,
    }),
    mirror: new THREE.MeshStandardMaterial({
      color: 0xe8f0f6,
      roughness: 0.03,
      metalness: 0.98,
      envMapIntensity: 1.8,
    }),
    tvScreen: new THREE.MeshPhysicalMaterial({
      color: 0x101318,
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
    }),
    blackAppliance: new THREE.MeshStandardMaterial({
      color: 0x1e2228,
      roughness: 0.35,
      metalness: 0.5,
      envMapIntensity: 1.0,
    }),
    stepStone: pbr('large_grey_tiles', {
      repeat: [1 / 1.5, 1 / 1.5],
      color: 0xd9d4cb,
      roughness: 0.8,
      normalScale: 0.35,
      envMapIntensity: 0.55,
    }),
    stairTread: pbr('marble_01', {
      repeat: [1 / 1.6, 1 / 1.6],
      color: 0xe8e0d3,
      roughness: 0.42,
      normalScale: 0.25,
      clearcoat: 0.4,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.85,
    }),
    roadAsphalt: new THREE.MeshStandardMaterial({
      color: 0x4b4f56,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.3,
    }),
  };

  // Walkthrough preset: keep base color and opacity, remove costly shiny and
  // secondary surface effects so navigation stays responsive on integrated GPUs.
  for (const material of Object.values(mats)) {
    material.roughness = 1;
    material.metalness = 0;
    material.envMapIntensity = 0;
    material.roughnessMap = null;
    material.normalMap = null;
    material.aoMap = null;
    if ('clearcoat' in material) material.clearcoat = 0;
    if ('sheen' in material) material.sheen = 0;
  }
  return mats;
}
