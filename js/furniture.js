/**
 * js/furniture.js — Photorealistic PolyHaven CC0 Models + Custom Architectural Fixtures
 *
 * - Loads real CC0 GLTF models from ./assets/models/ (auto-grounded so min.y === floorY!)
 * - Adds bespoke fixtures matching our PBR textures (upholstered modern beds with sheen,
 *   glossy marble L-counters, stainless sinks/faucets/appliances, toilets, vanities,
 *   glass shower enclosures, wardrobes, rugs, TV console, garden trees/shrubs).
 * - Exposes bounding-box & placement registry for automated collision verification.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  FT, PLINTH_Y, LAWN_Y, X, Z,
  zHouseNIn, zHouseSIn, zPlotN, ftToM,
} from './plan.js';

const MODEL_PATHS = {
  sofa_03: 'assets/models/sofa_03/sofa_03_1k.gltf',
  modern_arm_chair_01: 'assets/models/modern_arm_chair_01/modern_arm_chair_01_1k.gltf',
  mid_century_lounge_chair: 'assets/models/mid_century_lounge_chair/mid_century_lounge_chair_1k.gltf',
  modern_coffee_table_01: 'assets/models/modern_coffee_table_01/modern_coffee_table_01_1k.gltf',
  coffee_table_round_01: 'assets/models/coffee_table_round_01/coffee_table_round_01_1k.gltf',
  dining_table: 'assets/models/dining_table/dining_table_1k.gltf',
  dining_chair_02: 'assets/models/dining_chair_02/dining_chair_02_1k.gltf',
  modern_wooden_cabinet: 'assets/models/modern_wooden_cabinet/modern_wooden_cabinet_1k.gltf',
  drawer_cabinet: 'assets/models/drawer_cabinet/drawer_cabinet_1k.gltf',
  painted_wooden_nightstand: 'assets/models/painted_wooden_nightstand/painted_wooden_nightstand_1k.gltf',
  Ottoman_01: 'assets/models/Ottoman_01/Ottoman_01_1k.gltf',
  potted_plant_04: 'assets/models/potted_plant_04/potted_plant_04_1k.gltf',
  ceramic_vase_01: 'assets/models/ceramic_vase_01/ceramic_vase_01_1k.gltf',
  side_table_01: 'assets/models/side_table_01/side_table_01_1k.gltf',
  shrub_02: 'assets/models/shrub_02/shrub_02_1k.gltf',
  fern_02: 'assets/models/fern_02/fern_02_1k.gltf',
  planter_box_02: 'assets/models/planter_box_02/planter_box_02_1k.gltf',
};

function enhanceMaterials(obj, castShadow = true) {
  obj.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = castShadow;
    // Small imported furniture/decor does not need a shadow lookup on every
    // fragment; the room lighting and AO already ground these objects visually.
    child.receiveShadow = false;
    const ms = Array.isArray(child.material) ? child.material : [child.material];
    ms.forEach((m) => {
      if (!m) return;
      m.envMapIntensity = 0;
      m.roughness = 1;
      m.metalness = 0;
      m.roughnessMap = null;
      m.normalMap = null;
      m.aoMap = null;
      m.metalnessMap = null;
      if ('clearcoat' in m) m.clearcoat = 0;
      if ('sheen' in m) m.sheen = 0;
      if (m.name && /fabric|cushion|sofa|seat|pillow|cloth|upholster/i.test(m.name)) {
        m.roughness = Math.max(0.82, m.roughness ?? 0.9);
      }
    });
  });
}

// Instantiate & ground a cached GLTF template at plan-feet coordinates (xFt, zFt, floorYFt)
function placeModel(templates, key, {
  name, x, z, floorY = PLINTH_Y, rotY = 0, scale = 1, targetMaxSizeM = null, castShadow = true, registry,
}) {
  const tmpl = templates.get(key);
  if (!tmpl) return null;
  const clone = tmpl.clone(true);
  clone.name = name || key;
  enhanceMaterials(clone, castShadow);

  // Measure template bbox in local unrotated space before scaling
  const rawBox = new THREE.Box3().setFromObject(clone);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  let s = scale;
  if (targetMaxSizeM && Math.max(rawSize.x, rawSize.z) > 0.001) {
    s = targetMaxSizeM / Math.max(rawSize.x, rawSize.z);
  }
  clone.scale.setScalar(s);
  clone.rotation.y = rotY;
  clone.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clone);
  const center = new THREE.Vector3();
  box.getCenter(center);

  const pm = ftToM(x, z, floorY);
  // Shift so bounding-box center sits at (pm.x, pm.z) and bottom sits EXACTLY at pm.y
  clone.position.set(
    clone.position.x + (pm.x - center.x),
    clone.position.y + (pm.y - box.min.y),
    clone.position.z + (pm.z - center.z)
  );
  clone.updateMatrixWorld(true);

  if (registry) {
    const finalBox = new THREE.Box3().setFromObject(clone);
    registry.push({ name: clone.name, source: key, box: finalBox });
  }
  return clone;
}

// ---- Bespoke Realistic Architectural Fixtures ----

function makeRug(x, z, wFt, dFt, floorY, mat) {
  const pm = ftToM(x, z, floorY);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(wFt * FT, 0.014, dFt * FT),
    mat
  );
  mesh.position.set(pm.x, pm.y + 0.007, pm.z);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

function makeModernBed(x, z, widthFt, lenFt, rotY, throwMat, mats, floorY = PLINTH_Y) {
  const g = new THREE.Group();
  const wM = widthFt * FT;
  const lM = lenFt * FT;

  // Oak platform base with recessed plinth legs
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(wM * 0.9, 0.14, lM * 0.92), mats.woodDark);
  plinth.position.y = 0.07;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(wM + 0.12, 0.16, lM + 0.1), mats.woodDoor);
  frame.position.y = 0.22;
  [plinth, frame].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });

  // Upholstered headboard (north end = -Z in local coords)
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(wM + 0.18, 1.08, 0.12), throwMat);
  headboard.position.set(0, 0.62, -lM / 2 - 0.02);
  headboard.castShadow = true;
  headboard.receiveShadow = true;
  g.add(headboard);

  // Mattress
  const matt = new THREE.Mesh(new THREE.BoxGeometry(wM - 0.02, 0.24, lM - 0.04), mats.fabricCream);
  matt.position.set(0, 0.41, 0.01);
  matt.castShadow = true;
  matt.receiveShadow = true;
  g.add(matt);

  // Duvet / folded throw blanket on lower half
  const duvet = new THREE.Mesh(new THREE.BoxGeometry(wM + 0.04, 0.12, lM * 0.56), throwMat);
  duvet.position.set(0, 0.51, lM * 0.21);
  duvet.castShadow = true;
  duvet.receiveShadow = true;
  g.add(duvet);

  // 4 plush layered pillows
  const pw = wM * 0.36;
  for (const side of [-1, 1]) {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.14, 0.42), mats.fabricCream);
    p1.position.set(side * (wM * 0.24), 0.59, -lM / 2 + 0.30);
    p1.rotation.x = -0.18;
    p1.castShadow = true;
    g.add(p1);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.72, 0.12, 0.30), throwMat);
    p2.position.set(side * (wM * 0.24), 0.62, -lM / 2 + 0.52);
    p2.rotation.x = -0.32;
    p2.castShadow = true;
    g.add(p2);
  }

  g.rotation.y = rotY;
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeWardrobe(x, z, lenFt, depthFt, heightFt, rotY, mats, floorY = PLINTH_Y) {
  const g = new THREE.Group();
  const lM = lenFt * FT;
  const dM = depthFt * FT;
  const hM = heightFt * FT;

  const body = new THREE.Mesh(new THREE.BoxGeometry(dM, hM, lM), mats.cabinetWood);
  body.position.y = hM / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Sliding door panels on +X face
  const doors = 3;
  const panelL = (lM - 0.08) / doors;
  for (let i = 0; i < doors; i++) {
    const pz = -lM / 2 + 0.04 + panelL * (i + 0.5);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, hM - 0.12, panelL - 0.02),
      mats.cabinetWhite
    );
    panel.position.set(dM / 2 + (i % 2 === 0 ? 0.015 : 0.005), hM / 2, pz);
    panel.castShadow = true;
    g.add(panel);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 0.016), mats.brass);
    handle.position.set(dM / 2 + 0.032, hM * 0.48, pz + (i % 2 === 0 ? -panelL * 0.36 : panelL * 0.36));
    g.add(handle);
  }

  g.rotation.y = rotY;
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeCounterSegment(x1, z1, x2, z2, depthFt, sideDir, mats, floorY = PLINTH_Y) {
  const g = new THREE.Group();
  const p1 = ftToM(x1, z1, floorY);
  const p2 = ftToM(x2, z2, floorY);
  const dx = p2.x - p1.x;
  const dz = p2.z - p1.z;
  const lenM = Math.hypot(dx, dz);
  const dM = depthFt * FT;
  const hM = 0.88; // Standard 34.6" kitchen counter height
  const ang = Math.atan2(dz, dx);

  g.position.set(p1.x, p1.y, p1.z);
  g.rotation.y = -ang;

  // Toe-kick base
  const toe = new THREE.Mesh(new THREE.BoxGeometry(lenM, 0.10, dM * 0.86), mats.windowFrame);
  toe.position.set(lenM / 2, 0.05, sideDir * dM * 0.43);
  g.add(toe);

  // Lower cabinet carcass
  const cab = new THREE.Mesh(new THREE.BoxGeometry(lenM, hM - 0.14, dM * 0.96), mats.cabinetWood);
  cab.position.set(lenM / 2, 0.10 + (hM - 0.14) / 2, sideDir * dM * 0.48);
  cab.castShadow = true;
  cab.receiveShadow = true;
  g.add(cab);

  // Glossy marble countertop overhang
  const top = new THREE.Mesh(new THREE.BoxGeometry(lenM + 0.02, 0.045, dM + 0.02), mats.marbleCounter);
  top.position.set(lenM / 2, hM - 0.02, sideDir * dM * 0.5);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  return g;
}

function makeSink(x, z, rotY, mats, floorY = PLINTH_Y) {
  const g = new THREE.Group();
  const hM = 0.88;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.015, 0.44), mats.stainlessSteel);
  rim.position.y = hM + 0.008;
  const basin = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.016, 0.34), mats.windowFrame);
  basin.position.y = hM + 0.011;
  g.add(rim, basin);

  // Chrome gooseneck faucet
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.28, 12), mats.chrome);
  stem.position.set(0, hM + 0.14, -0.18);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 12), mats.chrome);
  spout.rotation.x = Math.PI / 2;
  spout.position.set(0, hM + 0.27, -0.09);
  g.add(stem, spout);

  g.rotation.y = rotY;
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeCooktop(x, z, rotY, mats, floorY = PLINTH_Y) {
  const g = new THREE.Group();
  const hM = 0.88;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.02, 0.50), mats.blackAppliance);
  plate.position.y = hM + 0.012;
  g.add(plate);
  for (const bx of [-0.19, 0.19]) {
    for (const bz of [-0.11, 0.11]) {
      const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.022, 16), mats.stainlessSteel);
      burner.position.set(bx, hM + 0.026, bz);
      g.add(burner);
    }
  }
  g.rotation.y = rotY;
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeFridge(x, z, rotY, mats, floorY = PLINTH_Y) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.82, 0.72), mats.stainlessSteel);
  body.position.y = 0.91;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  // Door seam + handles
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.765, 0.016, 0.02), mats.windowFrame);
  seam.position.set(0, 1.18, 0.36);
  const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 10), mats.chrome);
  h1.position.set(-0.28, 1.44, 0.38);
  const h2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 10), mats.chrome);
  h2.position.set(-0.28, 0.86, 0.38);
  g.add(seam, h1, h2);
  g.rotation.y = rotY;
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeToilet(x, z, rotY, mats, floorY) {
  const g = new THREE.Group();
  // Pedestal base
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.48), mats.ceramicWhite);
  base.position.set(0, 0.19, 0.06);
  // Rounded bowl
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.15, 0.39, 18), mats.ceramicWhite);
  bowl.scale.set(0.95, 1, 1.25);
  bowl.position.set(0, 0.21, 0.16);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.035, 18), mats.ceramicWhite);
  seat.scale.set(0.95, 1, 1.24);
  seat.position.set(0, 0.42, 0.16);
  // Cistern tank against back (-Z)
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.18), mats.ceramicWhite);
  tank.position.set(0, 0.56, -0.22);
  const flush = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.016, 12), mats.chrome);
  flush.position.set(0, 0.775, -0.22);
  [base, bowl, seat, tank].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });
  g.add(flush);
  g.rotation.y = rotY;
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeVanity(x, z, wFt, rotY, mats, floorY) {
  const g = new THREE.Group();
  const wM = wFt * FT;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(wM, 0.48, 0.44), mats.cabinetWood);
  cab.position.set(0, 0.58, 0);
  cab.castShadow = true;
  cab.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.BoxGeometry(wM + 0.02, 0.04, 0.46), mats.marbleCounter);
  top.position.set(0, 0.84, 0);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.10, 18), mats.ceramicWhite);
  basin.position.set(0, 0.90, 0.02);
  const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 10), mats.chrome);
  faucet.position.set(0, 0.92, -0.14);
  const mirror = new THREE.Mesh(new THREE.BoxGeometry(wM * 0.88, 0.72, 0.025), mats.mirror);
  mirror.position.set(0, 1.44, -0.21);
  g.add(cab, top, basin, faucet, mirror);
  g.rotation.y = rotY;
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeShower(x, z, wFt, dFt, glassOnEast, glassOnSouth, mats, floorY) {
  const g = new THREE.Group();
  const wM = wFt * FT;
  const dM = dFt * FT;
  const hM = 2.05;

  // Slightly raised shower tray border
  const tray = new THREE.Mesh(new THREE.BoxGeometry(wM, 0.045, dM), mats.stepStone);
  tray.position.y = 0.022;
  tray.receiveShadow = true;
  g.add(tray);

  // Frameless glass partitions
  if (glassOnEast) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.018, hM, dM), mats.glassShower);
    pane.position.set(wM / 2, hM / 2, 0);
    g.add(pane);
  }
  if (glassOnSouth) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(wM, hM, 0.018), mats.glassShower);
    pane.position.set(0, hM / 2, dM / 2);
    g.add(pane);
  }
  // Chrome rain shower head
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.85, 10), mats.chrome);
  pipe.position.set(-wM * 0.35, 0.95, -dM * 0.35);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 18), mats.chrome);
  head.position.set(-wM * 0.2, 1.9, -dM * 0.2);
  g.add(pipe, head);

  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeTVConsole(x, z, lenFt, rotY, mats, floorY = PLINTH_Y) {
  const g = new THREE.Group();
  const lM = lenFt * FT;
  const consoleM = new THREE.Mesh(new THREE.BoxGeometry(lM, 0.46, 0.40), mats.woodDark);
  consoleM.position.y = 0.23;
  consoleM.castShadow = true;
  consoleM.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.BoxGeometry(lM + 0.02, 0.03, 0.42), mats.marbleCounter);
  top.position.y = 0.475;
  const tv = new THREE.Mesh(new THREE.BoxGeometry(lM * 0.82, 0.82, 0.04), mats.tvScreen);
  tv.position.set(0, 1.18, -0.14);
  tv.castShadow = true;
  g.add(consoleM, top, tv);
  g.rotation.y = rotY;
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeGardenShrub(x, z, radiusFt, floorY, seed = 1) {
  const g = new THREE.Group();
  const leafDark = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0x3f6e34 : 0x38612f,
    roughness: 0.9,
    metalness: 0.0,
  });
  const leafLight = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0x558c44 : 0x4b7f3d,
    roughness: 0.88,
    metalness: 0.0,
  });
  const rM = radiusFt * FT;
  const puffs = [
    [0, rM * 0.62, 0, rM * 0.95, 0.78, leafDark],
    [rM * 0.52, rM * 0.45, rM * 0.24, rM * 0.62, 0.75, leafLight],
    [-rM * 0.46, rM * 0.48, -rM * 0.22, rM * 0.58, 0.82, leafLight],
    [rM * 0.12, rM * 0.88, -rM * 0.15, rM * 0.52, 0.72, leafLight],
  ];
  for (const [px, py, pz, r, sy, mat] of puffs) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
    puff.scale.set(1, sy, 1);
    puff.position.set(px, py, pz);
    puff.castShadow = true;
    puff.receiveShadow = true;
    g.add(puff);
  }
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

function makeGardenTree(x, z, heightFt, floorY, seed = 0) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x624632, roughness: 0.94 });
  const foliageA = new THREE.MeshStandardMaterial({ color: 0x3e6b32, roughness: 0.9 });
  const foliageB = new THREE.MeshStandardMaterial({ color: 0x4e823d, roughness: 0.87 });
  const foliageC = new THREE.MeshStandardMaterial({ color: 0x61984b, roughness: 0.85 });
  const hM = heightFt * FT;

  // Tapered main trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.115, hM * 0.56, 8), trunkMat);
  trunk.position.y = hM * 0.28;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // Secondary diverging branches for natural silhouette
  const branches = [
    [0.14, hM * 0.44, 0.08, -0.45, 0.28],
    [-0.12, hM * 0.46, -0.10, 0.42, -0.32],
    [0.06, hM * 0.49, -0.12, 0.35, 0.36],
  ];
  for (const [bx, by, bz, rx, rz] of branches) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, hM * 0.24, 6), trunkMat);
    b.position.set(bx * hM * 0.16, by, bz * hM * 0.16);
    b.rotation.set(rx, 0, rz);
    b.castShadow = true;
    g.add(b);
  }

  // Layered low-poly organic canopy clusters (~400 tris total instead of 2,062,487!)
  const puffs = [
    [0, hM * 0.72, 0, hM * 0.26, 0.86, foliageA],
    [hM * 0.18, hM * 0.62, hM * 0.12, hM * 0.19, 0.82, foliageB],
    [-hM * 0.17, hM * 0.64, -hM * 0.10, hM * 0.20, 0.84, foliageB],
    [hM * 0.09, hM * 0.66, -hM * 0.17, hM * 0.18, 0.78, foliageB],
    [-hM * 0.08, hM * 0.61, hM * 0.16, hM * 0.17, 0.80, foliageA],
    [0.03, hM * 0.83, 0.02, hM * 0.18, 0.76, foliageC],
    [-hM * 0.11, hM * 0.78, hM * 0.08, hM * 0.14, 0.75, foliageC],
  ];
  for (const [px, py, pz, r, sy, m] of puffs) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m);
    puff.scale.set(1.04, sy, 0.96);
    puff.position.set(px, py, pz);
    puff.castShadow = true;
    puff.receiveShadow = true;
    g.add(puff);
  }

  g.rotation.y = seed * 1.1;
  const pm = ftToM(x, z, floorY);
  g.position.set(pm.x, pm.y, pm.z);
  return g;
}

export async function buildFurniture(mats, onProgress) {
  const root = new THREE.Group();
  root.name = 'furniture';
  const registry = [];

  // Load all PolyHaven CC0 GLTF models in parallel
  const loader = new GLTFLoader();
  const entries = Object.entries(MODEL_PATHS);
  const templates = new Map();
  let loadedCount = 0;

  await Promise.all(entries.map(async ([key, path]) => {
    try {
      const gltf = await loader.loadAsync(path);
      templates.set(key, gltf.scene);
    } catch (err) {
      console.warn(`Failed to load model ${key} (${path}):`, err);
    }
    loadedCount++;
    if (onProgress) {
      onProgress(0.25 + (loadedCount / entries.length) * 0.65, `Loading PolyHaven 3D models (${loadedCount}/${entries.length})…`);
    }
  }));

  const add = (m) => { if (m) root.add(m); };

  // ==========================================================
  // 1. DRAWING ROOM (Formal Living, 13'-0" × 18'-1" / 23'-6")
  // ==========================================================
  add(makeRug(35.0, 28.6, 8.2, 9.6, PLINTH_Y, mats.rugPattern));
  // Real fabric sofa (PolyHaven sofa_03) along west wall facing east window (clear of cabinet & door!)
  add(placeModel(templates, 'sofa_03', {
    name: 'dr_sofa', x: 30.8, z: 28.8, rotY: Math.PI / 2, targetMaxSizeM: 2.25, registry,
  }));
  // Coffee table in center of rug
  add(placeModel(templates, 'modern_coffee_table_01', {
    name: 'dr_coffee_table', x: 34.8, z: 28.8, rotY: Math.PI / 2, targetMaxSizeM: 1.25, registry,
  }));
  // Ceramic vase on coffee table (elevated cleanly on table top)
  const drVase = placeModel(templates, 'ceramic_vase_01', {
    name: 'dr_vase', x: 34.8, z: 28.8, floorY: PLINTH_Y + 1.48, targetMaxSizeM: 0.24, castShadow: false,
  });
  add(drVase);
  // Two modern armchairs arranged with ample clearance from window & main door swing
  add(placeModel(templates, 'modern_arm_chair_01', {
    name: 'dr_armchair_1', x: 34.9, z: 24.4, rotY: 0, targetMaxSizeM: 0.86, registry,
  }));
  add(placeModel(templates, 'modern_arm_chair_01', {
    name: 'dr_armchair_2', x: 38.6, z: 30.0, rotY: -Math.PI * 0.62, targetMaxSizeM: 0.86, registry,
  }));
  // Ottoman
  add(placeModel(templates, 'Ottoman_01', {
    name: 'dr_ottoman', x: 38.3, z: 25.8, rotY: -Math.PI / 4, targetMaxSizeM: 0.7, registry,
  }));
  // Console cabinet along west wall north (generous ~4 ft gap from sofa!)
  add(placeModel(templates, 'modern_wooden_cabinet', {
    name: 'dr_cabinet', x: 29.7, z: 20.1, rotY: Math.PI / 2, targetMaxSizeM: 1.55, registry,
  }));
  // Side table beside sofa south end (clears main door swing at z=34.4..37.9!)
  add(placeModel(templates, 'side_table_01', {
    name: 'dr_side_table', x: 30.6, z: 33.4, targetMaxSizeM: 0.54, registry,
  }));
  // Plants (lightweight potted_plant_04, away from doors & windows)
  add(placeModel(templates, 'potted_plant_04', {
    name: 'dr_plant_ne', x: 39.8, z: 21.6, targetMaxSizeM: 0.72, castShadow: false, registry,
  }));
  add(placeModel(templates, 'potted_plant_04', {
    name: 'dr_plant_sw', x: 30.0, z: 36.1, rotY: 1.2, targetMaxSizeM: 0.68, castShadow: false, registry,
  }));

  // ==========================================================
  // 2. LOUNGE (Family Living + Compact Dining Zone)
  // ==========================================================
  add(makeRug(22.6, 20.6, 7.2, 8.2, PLINTH_Y, mats.rugLight));
  // Real fabric sofa along east wall facing west TV wall
  add(placeModel(templates, 'sofa_03', {
    name: 'lng_sofa', x: 25.5, z: 20.2, rotY: -Math.PI / 2, targetMaxSizeM: 2.25, registry,
  }));
  // Round coffee table
  add(placeModel(templates, 'coffee_table_round_01', {
    name: 'lng_coffee_table', x: 22.3, z: 20.2, targetMaxSizeM: 0.95, registry,
  }));
  // Mid-century lounge chair angled smoothly
  add(placeModel(templates, 'mid_century_lounge_chair', {
    name: 'lng_chair', x: 22.0, z: 24.4, rotY: Math.PI * 0.85, targetMaxSizeM: 0.84, registry,
  }));
  // TV Console against Kitchen east wall (facing Lounge sofa)
  add(makeTVConsole(16.6, 17.8, 5.2, Math.PI / 2, mats));
  // Indoor plants in Lounge north corners (clear of slant)
  add(placeModel(templates, 'potted_plant_04', {
    name: 'lng_plant_nw', x: 17.6, z: zHouseNIn(17.6) + 2.4, targetMaxSizeM: 0.65, castShadow: false, registry,
  }));
  add(placeModel(templates, 'potted_plant_04', {
    name: 'lng_plant_ne', x: 25.9, z: zHouseNIn(25.9) + 2.2, rotY: 2.1, targetMaxSizeM: 0.68, castShadow: false, registry,
  }));
  // Compact 4-seat dining set in lower 7'-9" corridor (x = 20.00..27.75, balanced clearance both sides!)
  add(placeModel(templates, 'dining_table', {
    name: 'lng_dining_table', x: 23.8, z: 32.2, rotY: Math.PI / 2, targetMaxSizeM: 1.38, registry,
  }));
  add(placeModel(templates, 'dining_chair_02', {
    name: 'lng_chair_e1', x: 25.45, z: 31.35, rotY: -Math.PI / 2, targetMaxSizeM: 0.52, registry,
  }));
  add(placeModel(templates, 'dining_chair_02', {
    name: 'lng_chair_e2', x: 25.45, z: 33.05, rotY: -Math.PI / 2, targetMaxSizeM: 0.52, registry,
  }));
  add(placeModel(templates, 'dining_chair_02', {
    name: 'lng_chair_w1', x: 22.15, z: 31.35, rotY: Math.PI / 2, targetMaxSizeM: 0.52, registry,
  }));
  add(placeModel(templates, 'dining_chair_02', {
    name: 'lng_chair_w2', x: 22.15, z: 33.05, rotY: Math.PI / 2, targetMaxSizeM: 0.52, registry,
  }));

  // ==========================================================
  // 3. UPPER BED ROOM (13'-0" × 12'-0")
  // ==========================================================
  add(makeRug(11.6, 35.0, 7.6, 5.4, PLINTH_Y, mats.rugLight));
  // Modern upholstered bed against south wall facing north
  add(makeModernBed(11.6, 36.2, 5.8, 6.7, Math.PI, mats.fabricSage, mats));
  // Nightstands flanking bed
  add(placeModel(templates, 'painted_wooden_nightstand', {
    name: 'ubed_ns_w', x: 7.7, z: 38.7, rotY: Math.PI, targetMaxSizeM: 0.58, registry,
  }));
  add(placeModel(templates, 'painted_wooden_nightstand', {
    name: 'ubed_ns_e', x: 15.5, z: 38.7, rotY: Math.PI, targetMaxSizeM: 0.58, registry,
  }));
  // Built-in Wardrobe along east wall (south of door swing!)
  // Wardrobe relocated to the marked east wall, clear of the bath doorway.
  add(makeWardrobe(18.3, (Z.UBATH_S_OUT + Z.UBED_S_IN) / 2, 5.4, 1.85, 7.6, Math.PI, mats));
  // Plant at NW corner (clean breathing gap from dresser!)
  add(placeModel(templates, 'potted_plant_04', {
    name: 'ubed_plant', x: 7.4, z: 29.5, rotY: 0.8, targetMaxSizeM: 0.6, castShadow: false, registry,
  }));

  // ==========================================================
  // 4. LOWER BED ROOM (12'-9" × ~8.2'-10.9")
  // ==========================================================
  add(makeRug(12.2, 44.5, 6.8, 4.6, PLINTH_Y, mats.rugPattern));
  // Double bed against north wall facing south (keeps west window & east opening clear!)
  add(makeModernBed(12.2, 43.8, 5.2, 6.2, 0, mats.fabricTerracotta, mats));
  add(placeModel(templates, 'painted_wooden_nightstand', {
    name: 'lbed_ns_w', x: 8.95, z: 41.6, rotY: 0, targetMaxSizeM: 0.52, registry,
  }));
  add(placeModel(templates, 'painted_wooden_nightstand', {
    name: 'lbed_ns_e', x: 15.5, z: 41.6, rotY: 0, targetMaxSizeM: 0.52, registry,
  }));
  // Put the wardrobe against the opposite (west) wall, away from the
  // lower-bath doorway and its toilet-side circulation.
  add(makeWardrobe(X.HOUSE_W_IN + 1.0, 47.2, 3.9, 1.75, 7.4, 0, mats));
  // Plant at NW corner (generous clearance from nightstand!)
  add(placeModel(templates, 'potted_plant_04', {
    name: 'lbed_plant', x: 7.1, z: 41.8, targetMaxSizeM: 0.48, castShadow: false, registry,
  }));

  // ==========================================================
  // 5. KITCHEN (9'-1.5" × 8'-0") — Glossy Marble L-Counter
  // ==========================================================
  // West counter under window
  add(makeCounterSegment(X.HOUSE_W_IN + 0.05, Z.DK_S_OUT + 0.05, X.HOUSE_W_IN + 0.05, Z.KIT_S_IN - 0.05, 2.0, -1, mats));
  // North counter (stops before D.Kitchen door at x=12.5)
  add(makeCounterSegment(X.HOUSE_W_IN + 2.05, Z.DK_S_OUT + 0.05, 12.15, Z.DK_S_OUT + 0.05, 2.0, 1, mats));
  // Sink under west window
  add(makeSink(X.HOUSE_W_IN + 1.05, (Z.DK_S_OUT + Z.KIT_S_IN) / 2, Math.PI / 2, mats));
  // Stainless refrigerator tucked on south-west wall (clears kitchen south door!)
  add(makeFridge(X.HOUSE_W_IN + 3.4, Z.KIT_S_IN - 1.35, Math.PI, mats));

  // ==========================================================
  // 6. D.KITCHEN (Dirty Kitchen)
  // ==========================================================
  // Keep the south shelf only on the west side of the Kitchen passage.
  add(makeCounterSegment(X.HOUSE_W_IN + 2.7, Z.DK_S_IN - 0.05, 11.25, Z.DK_S_IN - 0.05, 1.8, -1, mats));
  add(makeSink(10.1, Z.DK_S_IN - 0.95, Math.PI, mats));
  // Right/east-side shelf; its lower end stays clear of the Kitchen passage.
  const dkStoveWallX = X.KIT_E_IN - 0.05;
  const dkStoveZ0 = zHouseNIn(X.KIT_E_IN) + 0.02;
  // Keep the lower end clear for the D. Kitchen/Kitchen doorway approach.
  const dkStoveZ1 = Z.DK_S_IN - 1.4;
  add(makeCounterSegment(dkStoveWallX, dkStoveZ0, dkStoveWallX, dkStoveZ1, 2.0, 1, mats));
  add(makeCooktop(dkStoveWallX - 1.0, (dkStoveZ0 + dkStoveZ1) / 2, Math.PI / 2, mats));

  // ==========================================================
  // 7. UPPER BATH (4'-11" × 6'-9")
  // ==========================================================
  // Shower in NW corner
  add(makeShower(X.HOUSE_W_IN + 1.35, Z.KIT_S_OUT + 1.5, 2.6, 2.9, true, true, mats, PLINTH_Y - 0.04));
  // Toilet on south-west wall (clear of east door swing!)
  add(makeToilet(X.HOUSE_W_IN + 1.25, Z.UBATH_S_IN - 1.15, Math.PI / 2, mats, PLINTH_Y - 0.04));
  // Vanity on north wall east side
  add(makeVanity(X.UBATH_E_IN - 1.15, Z.KIT_S_OUT + 0.85, 2.0, 0, mats, PLINTH_Y - 0.04));

  // ==========================================================
  // 8. LOWER BATH (5'-0" × 8'-8.5")
  // ==========================================================
  // Shower in SE corner (clears door & south wall!)
  add(makeShower(X.LBATH_E_IN - 1.45, zHouseSIn(X.LBATH_E_IN) - 2.1, 2.75, 2.9, false, false, mats, PLINTH_Y - 0.04));
  // Toilet on west wall lower
  add(makeToilet(X.LBED_E_OUT + 1.05, Z.LBATH_N_IN + 5.6, Math.PI / 2, mats, PLINTH_Y - 0.04));
  // Vanity on east wall upper (clears north door swing!)
  add(makeVanity(X.LBATH_E_IN - 0.82, Z.LBATH_N_IN + 2.3, 2.2, -Math.PI / 2, mats, PLINTH_Y - 0.04));

  // ==========================================================
  // 9. P.W.D. (Powder Room, 3'-6" × 5'-0")
  // ==========================================================
  // Keep the toilet in the southeast corner so both the lobby and Drawing
  // Room door approaches remain open; it faces west with its tank at the east wall.
  add(makeToilet(X.DR_E_IN - 0.85, Z.PWD_S_IN - 0.9, -Math.PI / 2, mats, PLINTH_Y - 0.04));
  add(makeVanity(X.PWD_W_IN + 1.0, Z.DR_S_OUT + 0.82, 1.5, 0, mats, PLINTH_Y - 0.04));

  // ==========================================================
  // 10. FRONT LAWN LANDSCAPING (+0'-6") — Optimized Trees & Shrubs
  // (Replaces the 90.7 MB / 2M-triangle tree_small_02 & 156k-tri shrub_01)
  // ==========================================================
  add(makeGardenTree(X.DR_E_OUT + 6.3, zPlotN(X.DR_E_OUT + 6.3) + 5.6, 11.2, LAWN_Y, 0));
  add(makeGardenTree(X.DR_E_OUT + 6.6, Z.PWD_S_OUT - 4.0, 9.6, LAWN_Y, 2));
  add(makeGardenShrub(X.DR_E_OUT + 2.2, zPlotN(X.DR_E_OUT + 2.2) + 3.2, 1.55, LAWN_Y, 1));
  add(placeModel(templates, 'shrub_02', {
    name: 'lawn_shrub_2', x: X.DR_E_OUT + 2.8, z: Z.PWD_S_OUT - 2.2, floorY: LAWN_Y, rotY: 0.9, targetMaxSizeM: 1.0, castShadow: false,
  }));
  add(placeModel(templates, 'fern_02', {
    name: 'lawn_fern_1', x: X.DR_E_OUT + 7.6, z: Z.PWD_S_OUT - 9.2, floorY: LAWN_Y, targetMaxSizeM: 0.95, castShadow: false,
  }));
  add(placeModel(templates, 'planter_box_02', {
    name: 'lawn_planter', x: X.DR_E_OUT + 2.1, z: Z.DR_S_OUT - 1.5, floorY: LAWN_Y, rotY: Math.PI / 2, targetMaxSizeM: 1.1,
  }));
  // Subtle potted accents beside Entry Lobby steps
  add(placeModel(templates, 'potted_plant_04', {
    name: 'porch_plant_l', x: X.ENT_W_IN + 0.1, z: Z.PWD_S_OUT + 1.0, floorY: 0.16, targetMaxSizeM: 0.62, castShadow: false,
  }));

  if (onProgress) onProgress(0.95, 'Finalizing lighting & ambient occlusion…');
  return { root, registry, loadedModels: Array.from(templates.keys()) };
}
