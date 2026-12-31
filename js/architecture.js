/**
 * js/architecture.js — Exact 3D Architectural Builder
 *
 * Builds:
 *   - Surrounding ground & street apron
 *   - Trapezoid plot paved base, raised Front Lawn (+0'-6"), Car Porch, Driveway
 *   - Room floors with world-space UV tiling (wood, matte tile, bath tile)
 *   - House walls with exact 9" exterior / 4.5" interior thickness, 10'-0" height,
 *     cleanly punched door/window openings, dark architectural top caps (cutaway style)
 *   - Real wood doors with frames, panels, brass/chrome handles, opened slightly at exact hinges & swings
 *   - Real glass windows with metal frames, mullions, and stone sills
 *   - Plot perimeter boundary walls, pillars, and modern slatted 18'-0" Main Gate
 *   - Exterior UP steps (Car Porch -> Ent. Lobby, Rear Paved -> D.Kitchen)
 *   - Full U-shaped staircase with risers, marble treads, landing, handrail, and glass balustrade
 */

import * as THREE from 'three';
import {
  FT, WALL_H, BOUNDARY_H, GATE_PILLAR_H, EXT, BW,
  PLINTH_Y, PAVED_Y, LAWN_Y,
  X, Z, GATE, WALLS, BOUNDARY_WALLS, ROOMS, EXTERIOR_ZONES,
  zPlotN, zPlotS, zHouseSIn, ftToM,
} from './plan.js';

// Helper: assign clean planar world-space UVs in meters to a horizontal polygon mesh
function applyHorizontalWorldUV(geom) {
  const pos = geom.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i);
    uv[i * 2 + 1] = pos.getZ(i);
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.setAttribute('uv2', new THREE.BufferAttribute(uv.slice(), 2));
}

// Helper: build extruded polygon slab in plan-feet coordinates
function createPlanSlab(pts, yBottomFt, thicknessFt, mat, castShadow = false, receiveShadow = true) {
  const shape = new THREE.Shape();
  pts.forEach((p, idx) => {
    const m = ftToM(p[0], p[1], 0);
    // Shape uses (x, -z) so rotating -90 deg around X maps +Y shape -> -Z world,
    // which keeps +X = East and +Z = South!
    if (idx === 0) shape.moveTo(m.x, -m.z);
    else shape.lineTo(m.x, -m.z);
  });
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessFt * FT,
    bevelEnabled: false,
  });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, yBottomFt * FT, 0);
  geom.computeVertexNormals();
  applyHorizontalWorldUV(geom);

  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

// Helper: assign clean local-meter UVs to extruded wall shape (XY plane -> X along wall, Y height)
function applyWallWorldUV(geom) {
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (ny > 0.7) {
      uv[i * 2] = x;
      uv[i * 2 + 1] = z;
    } else if (nx > 0.7) {
      uv[i * 2] = z;
      uv[i * 2 + 1] = y;
    } else {
      uv[i * 2] = x;
      uv[i * 2 + 1] = y;
    }
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.setAttribute('uv2', new THREE.BufferAttribute(uv.slice(), 2));
}

// Build a wall segment with cleanly punched openings, top cutaway cap, doors, and windows
function buildWallSegment(wall, mats, addCap = true, doorRegistry = []) {
  const group = new THREE.Group();
  group.name = wall.id || 'wall';

  const p1m = ftToM(wall.p1[0], wall.p1[1], 0);
  const p2m = ftToM(wall.p2[0], wall.p2[1], 0);
  const dx = p2m.x - p1m.x;
  const dz = p2m.z - p1m.z;
  const lengthM = Math.hypot(dx, dz);
  const thickM = wall.thickness * FT;
  const heightM = wall.height * FT;
  const baseYM = (wall.baseY || 0) * FT;
  const angle = Math.atan2(dz, dx);

  // Position group at p1, rotated so +X points along p1 -> p2, +Z points to the right normal
  group.position.set(p1m.x, baseYM, p1m.z);
  group.rotation.y = -angle;

  const openings = wall.openings || [];

  // Build wall body shape in local (x: 0..lengthM, y: 0..heightM)
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(lengthM, 0);
  shape.lineTo(lengthM, heightM);
  shape.lineTo(0, heightM);
  shape.closePath();

  for (const op of openings) {
    const x0 = Math.max(0.02, op.dist * FT);
    const x1 = Math.min(lengthM - 0.02, (op.dist + op.width) * FT);
    const y0 = op.sill * FT;
    const y1 = Math.min(heightM - 0.05, (op.sill + op.height) * FT);
    if (x1 <= x0 || y1 <= y0) continue;
    const hole = new THREE.Path();
    hole.moveTo(x0, y0);
    hole.lineTo(x1, y0);
    hole.lineTo(x1, y1);
    hole.lineTo(x0, y1);
    hole.closePath();
    shape.holes.push(hole);
  }

  const wallGeom = new THREE.ExtrudeGeometry(shape, {
    depth: thickM,
    bevelEnabled: false,
  });
  wallGeom.translate(0, 0, -thickM / 2);
  wallGeom.computeVertexNormals();
  applyWallWorldUV(wallGeom);

  const wallMat = wall.exterior ? mats.wallExterior : (wall.isBoundary ? mats.wallBoundary : mats.wallInterior);
  const wallMesh = new THREE.Mesh(wallGeom, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  // Subtle dark cutaway cap on top of walls so floor plan reads razor-sharp from above!
  if (addCap) {
    const capH = 0.025;
    const capGeom = new THREE.BoxGeometry(lengthM + 0.004, capH, thickM + 0.004);
    const capMesh = new THREE.Mesh(capGeom, mats.wallTopCap);
    capMesh.position.set(lengthM / 2, heightM + capH / 2, 0);
    capMesh.castShadow = false;
    capMesh.receiveShadow = true;
    group.add(capMesh);
  }

  // Add door / window / opening hardware & glazing
  for (const op of openings) {
    const x0 = op.dist * FT;
    const wM = op.width * FT;
    const y0 = op.sill * FT;
    const hM = op.height * FT;

    if (op.type === 'window') {
      group.add(buildWindow(x0, y0, wM, hM, thickM, op.style, mats));
    } else if (op.type === 'door') {
      group.add(buildDoor(x0, y0, wM, hM, thickM, op, mats, doorRegistry, group));
    } else if (op.type === 'opening') {
      group.add(buildCasedOpening(x0, y0, wM, hM, thickM, mats));
    }
  }

  return group;
}

function buildCasedOpening(x0, y0, wM, hM, thickM, mats) {
  const g = new THREE.Group();
  const fw = 0.065;
  const fd = thickM + 0.04;
  // Side jambs + header
  const left = new THREE.Mesh(new THREE.BoxGeometry(fw, hM, fd), mats.woodDark);
  left.position.set(x0 + fw / 2, y0 + hM / 2, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(fw, hM, fd), mats.woodDark);
  right.position.set(x0 + wM - fw / 2, y0 + hM / 2, 0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(wM, fw, fd), mats.woodDark);
  top.position.set(x0 + wM / 2, y0 + hM - fw / 2, 0);
  [left, right, top].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });
  return g;
}

function buildWindow(x0, y0, wM, hM, thickM, style, mats) {
  const g = new THREE.Group();
  const frameT = 0.055;
  const frameD = Math.min(thickM * 0.72, 0.14);

  // Outer perimeter frame
  const top = new THREE.Mesh(new THREE.BoxGeometry(wM, frameT, frameD), mats.windowFrame);
  top.position.set(x0 + wM / 2, y0 + hM - frameT / 2, 0);
  const bot = new THREE.Mesh(new THREE.BoxGeometry(wM, frameT, frameD), mats.windowFrame);
  bot.position.set(x0 + wM / 2, y0 + frameT / 2, 0);
  const left = new THREE.Mesh(new THREE.BoxGeometry(frameT, hM, frameD), mats.windowFrame);
  left.position.set(x0 + frameT / 2, y0 + hM / 2, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(frameT, hM, frameD), mats.windowFrame);
  right.position.set(x0 + wM - frameT / 2, y0 + hM / 2, 0);
  [top, bot, left, right].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });

  // Vertical mullions for wider windows
  const panes = style === 'ventilator' ? 1 : Math.max(2, Math.round(wM / 0.65));
  for (let i = 1; i < panes; i++) {
    const mx = x0 + (wM * i) / panes;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.032, hM - frameT * 2, frameD * 0.8), mats.windowFrame);
    mullion.position.set(mx, y0 + hM / 2, 0);
    mullion.castShadow = true;
    g.add(mullion);
  }
  // Subtle transom bar for tall windows
  if (hM > 1.25) {
    const transom = new THREE.Mesh(new THREE.BoxGeometry(wM - frameT * 2, 0.028, frameD * 0.72), mats.windowFrame);
    transom.position.set(x0 + wM / 2, y0 + hM * 0.76, 0);
    g.add(transom);
  }

  // Real reflective glass pane (casts no opaque shadow so physical sunlight streams right through!)
  const glassPane = new THREE.Mesh(
    new THREE.BoxGeometry(wM - frameT * 1.8, hM - frameT * 1.8, 0.016),
    mats.glass
  );
  glassPane.position.set(x0 + wM / 2, y0 + hM / 2, 0);
  glassPane.castShadow = false;
  glassPane.receiveShadow = false;
  g.add(glassPane);

  // Projecting stone sill
  const sill = new THREE.Mesh(
    new THREE.BoxGeometry(wM + 0.09, 0.045, thickM + 0.09),
    mats.stepStone
  );
  sill.position.set(x0 + wM / 2, y0 - 0.02, 0);
  sill.castShadow = true;
  sill.receiveShadow = true;
  g.add(sill);

  return g;
}

function buildDoor(x0, y0, wM, hM, thickM, op, mats, doorRegistry, wallGroup) {
  const g = new THREE.Group();
  const fw = 0.055;
  const fd = thickM + 0.035;
  const leafT = 0.045;
  const isGlass = op.style === 'glass';
  const leafMat = isGlass ? mats.glass : (op.style === 'entry' ? mats.woodDark : (op.style === 'bath' ? mats.woodBathDoor : mats.woodDoor));
  const frameMat = isGlass ? mats.windowFrame : mats.woodDark;
  const handleMat = op.style === 'entry' ? mats.brass : mats.chrome;

  // Frame
  const left = new THREE.Mesh(new THREE.BoxGeometry(fw, hM, fd), frameMat);
  left.position.set(x0 + fw / 2, y0 + hM / 2, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(fw, hM, fd), frameMat);
  right.position.set(x0 + wM - fw / 2, y0 + hM / 2, 0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(wM, fw, fd), frameMat);
  top.position.set(x0 + wM / 2, y0 + hM - fw / 2, 0);
  [left, right, top].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });

  // Clean dark stone threshold strip under every door so floor junctions look razor-sharp
  const threshold = new THREE.Mesh(
    new THREE.BoxGeometry(wM - 0.02, 0.022, thickM + 0.03),
    mats.stepStone
  );
  threshold.position.set(x0 + wM / 2, y0 + 0.011, 0);
  threshold.receiveShadow = true;
  g.add(threshold);

  // Pivot at hinge edge
  const innerW = wM - fw * 2;
  const innerH = hM - fw - 0.01;
  const isStart = op.hinge === 'start';
  const hingeX = isStart ? x0 + fw : x0 + wM - fw;
  const pivot = new THREE.Group();
  pivot.position.set(hingeX, y0 + 0.01, 0);

  // Leaf centered on hinge-to-latch span
  const dir = isStart ? 1 : -1;
  if (isGlass) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH, 0.018), mats.glass);
    pane.position.set(dir * innerW / 2, innerH / 2, 0);
    pane.castShadow = false;
    pane.receiveShadow = false;
    pivot.add(pane);

    // Slim metal rails and center stile make the wide glazed door read as a
    // two-panel slider while keeping it operable in the walkthrough.
    for (const edgeX of [0, dir * innerW]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.035, innerH, 0.045), mats.windowFrame);
      stile.position.set(edgeX, innerH / 2, 0);
      pivot.add(stile);
    }
    const centerStile = new THREE.Mesh(new THREE.BoxGeometry(0.035, innerH, 0.045), mats.windowFrame);
    centerStile.position.set(dir * innerW / 2, innerH / 2, 0);
    pivot.add(centerStile);
    const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.045, 0.045), mats.windowFrame);
    bottomRail.position.set(dir * innerW / 2, 0.035, 0);
    pivot.add(bottomRail);
  } else {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH, leafT), leafMat);
    leaf.position.set(dir * innerW / 2, innerH / 2, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    // Decorative recessed panel trim molding on both sides
    const panelW = innerW * 0.72;
    const panelH = innerH * 0.36;
    for (const py of [innerH * 0.28, innerH * 0.71]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(panelW, panelH, leafT + 0.012), frameMat);
      trim.position.set(dir * innerW / 2, py, 0);
      pivot.add(trim);
      const inset = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.06, panelH - 0.06, leafT + 0.018), leafMat);
      inset.position.set(dir * innerW / 2, py, 0);
      pivot.add(inset);
    }
  }

  // Handles (both sides)
  const hPosX = dir * (innerW - 0.085);
  for (const hz of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.012), handleMat);
    plate.position.set(hPosX, 0.98, hz * (leafT / 2 + 0.006));
    pivot.add(plate);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.024), handleMat);
    lever.position.set(hPosX - dir * 0.045, 0.98, hz * (leafT / 2 + 0.038));
    pivot.add(lever);
  }

  // Rotate slightly open in the exact swing direction from the plan!
  // In local coords: +Z is right normal of (p1->p2), -Z is left normal.
  // For start-hinge (dir=+1), +rotation.y swings tip toward -Z (left of wall).
  // For end-hinge (dir=-1), -rotation.y swings tip toward -Z (left of wall).
  const openRad = ((op.openAngle ?? 28) * Math.PI) / 180;
  // swingDir = -1 means swing into -Z (local), +1 means swing into +Z (local)
  const rotSign = (isStart ? 1 : -1) * (-(op.swingDir || 1));
  pivot.rotation.y = rotSign * openRad;
  g.add(pivot);

  doorRegistry.push({
    id: op.id,
    wallGroup,
    frameGroup: g,
    pivot,
    centerX: x0 + wM / 2,
    centerY: y0 + hM / 2,
    collisionX0: x0 + fw,
    collisionX1: x0 + wM - fw,
    collisionHalfT: thickM / 2 + 0.03,
    openRotation: rotSign * (Math.PI / 2),
    targetOpen: openRad > 0,
    animating: false,
  });

  return g;
}

function buildMainGate(mats) {
  const g = new THREE.Group();
  g.name = 'main_gate';

  const gx = X.PLOT_E_OUT - BW / 2;
  const zTop = GATE.zTop;
  const zBot = GATE.zBot;
  const pillarW = 1.2;

  // Gate pillars
  for (const zp of [zTop - pillarW / 2, zBot + pillarW / 2]) {
    const pm = ftToM(gx, zp, 0);
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(pillarW * FT, GATE_PILLAR_H * FT, pillarW * FT),
      mats.wallBoundary
    );
    pillar.position.set(pm.x, (GATE_PILLAR_H * FT) / 2, pm.z);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    g.add(pillar);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry((pillarW + 0.2) * FT, 0.07, (pillarW + 0.2) * FT),
      mats.wallTopCap
    );
    cap.position.set(pm.x, GATE_PILLAR_H * FT + 0.035, pm.z);
    g.add(cap);
  }

  // Sliding modern dark metal + wood slatted gate (partially open for welcoming view!)
  const gateH = 6.0 * FT;
  const panelLen = 8.4 * FT;
  const gateMidZ = (zTop + zBot) / 2;
  const leaves = [
    { zCenter: zTop + 4.4, openOffset: -1.4 },
    { zCenter: zBot - 4.4, openOffset: 0.4 },
  ];

  for (const lf of leaves) {
    const lm = ftToM(gx, lf.zCenter + lf.openOffset, 0);
    const panel = new THREE.Group();
    panel.position.set(lm.x, 0.08, lm.z);

    // Steel outer frame
    const frameThick = 0.06;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, 0.09, panelLen), mats.gateMetal);
    topBar.position.y = gateH - 0.045;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, 0.09, panelLen), mats.gateMetal);
    botBar.position.y = 0.045;
    const endA = new THREE.Mesh(new THREE.BoxGeometry(frameThick, gateH, 0.09), mats.gateMetal);
    endA.position.set(0, gateH / 2, -panelLen / 2 + 0.045);
    const endB = new THREE.Mesh(new THREE.BoxGeometry(frameThick, gateH, 0.09), mats.gateMetal);
    endB.position.set(0, gateH / 2, panelLen / 2 - 0.045);
    [topBar, botBar, endA, endB].forEach((m) => { m.castShadow = true; m.receiveShadow = true; panel.add(m); });

    // Horizontal wood + steel slats
    const numSlats = 11;
    for (let i = 1; i < numSlats; i++) {
      const sy = (gateH * i) / numSlats;
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.085, panelLen - 0.14),
        i % 3 === 0 ? mats.gateMetal : mats.woodDark
      );
      slat.position.y = sy;
      slat.castShadow = true;
      panel.add(slat);
    }
    g.add(panel);
  }

  return g;
}

function buildSteps(x1, z1, x2, z2, numSteps, topYFt, botYFt, mats) {
  const g = new THREE.Group();
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minZ = Math.min(z1, z2);
  const maxZ = Math.max(z1, z2);
  const wM = (maxX - minX) * FT;
  const dM = (maxZ - minZ) * FT;

  // Determine step progression direction (default toward smaller z or larger x)
  for (let i = 0; i < numSteps; i++) {
    const t = (i + 1) / numSteps;
    const hFt = botYFt + (topYFt - botYFt) * t;
    const stepD = dM * (1 - i / numSteps);
    const cm = ftToM((minX + maxX) / 2, minZ + (stepD / FT) / 2, 0);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(wM, hFt * FT, stepD),
      mats.stepStone
    );
    mesh.position.set(cm.x, (hFt * FT) / 2, cm.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

function buildStaircase(mats) {
  const g = new THREE.Group();
  g.name = 'staircase';

  const xW = X.LBATH_E_OUT + 0.05;
  const xE = X.STAIR_E_IN - 0.05;
  const totalW = xE - xW;              // ~6.65'
  const flightW = totalW / 2 - 0.08;   // ~3.24' per flight
  const zTop = Z.LBATH_N_OUT;          // Top start (west flight starts UP here, going South!)
  const zBotW = zHouseSIn(xW);
  const zBotE = zHouseSIn(xE);
  const landingD = 3.0;                // Bottom landing depth

  const westFlightEndZ = zBotW - landingD;
  const riserCount = 16;               // 8 west flight + landing + 7 east flight (cut at ~7.5' so cutaway reads cleanly)
  const stepRise = 0.52;               // ~6.2" per riser -> climbs smoothly up inside the stairwell
  const numWest = 8;
  const treadD = (westFlightEndZ - zTop) / numWest;

  // West flight (going SOUTH = +Z, climbing UP from PLINTH_Y)
  for (let i = 0; i < numWest; i++) {
    const hFt = (i + 1) * stepRise;
    const zStart = zTop + i * treadD;
    const cm = ftToM(xW + flightW / 2, zStart + treadD / 2, PLINTH_Y + hFt / 2);
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(flightW * FT, hFt * FT, treadD * FT),
      mats.wallInterior
    );
    block.position.set(cm.x, cm.y, cm.z);
    block.castShadow = true;
    block.receiveShadow = true;
    g.add(block);

    const tread = new THREE.Mesh(
      new THREE.BoxGeometry((flightW + 0.04) * FT, 0.045, (treadD + 0.05) * FT),
      mats.stairTread
    );
    tread.position.set(cm.x, (PLINTH_Y + hFt) * FT + 0.01, cm.z);
    tread.castShadow = true;
    tread.receiveShadow = true;
    g.add(tread);
  }

  // Slanted bottom landing spanning full width of stairwell
  const landY = PLINTH_Y + numWest * stepRise;
  const landPts = [
    [xW, westFlightEndZ],
    [xE, westFlightEndZ],
    [xE, zBotE],
    [xW, zBotW],
  ];
  const landSlab = createPlanSlab(landPts, landY - 0.55, 0.55, mats.wallInterior, true, true);
  g.add(landSlab);
  const landTop = createPlanSlab(landPts, landY, 0.09, mats.stairTread, false, true);
  g.add(landTop);

  // East flight (going NORTH = -Z, continuing UP from landing)
  const numEast = 7;
  const eastStartZ = westFlightEndZ;
  const eastTreadD = (eastStartZ - zTop) / numEast;
  for (let i = 0; i < numEast; i++) {
    const hFt = landY - PLINTH_Y + (i + 1) * stepRise;
    const zCenter = eastStartZ - (i + 0.5) * eastTreadD;
    const cm = ftToM(xE - flightW / 2, zCenter, PLINTH_Y + hFt / 2);
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(flightW * FT, Math.min(hFt, 9.2) * FT, eastTreadD * FT),
      mats.wallInterior
    );
    block.position.set(cm.x, (PLINTH_Y + Math.min(hFt, 9.2) / 2) * FT, cm.z);
    block.castShadow = true;
    block.receiveShadow = true;
    g.add(block);

    const tread = new THREE.Mesh(
      new THREE.BoxGeometry((flightW + 0.04) * FT, 0.045, (eastTreadD + 0.05) * FT),
      mats.stairTread
    );
    tread.position.set(cm.x, (PLINTH_Y + Math.min(hFt, 9.2)) * FT + 0.01, cm.z);
    tread.castShadow = true;
    tread.receiveShadow = true;
    g.add(tread);
  }

  // Sleek central glass + dark metal handrail dividing the two flights
  const railX = (xW + xE) / 2;
  const railStart = ftToM(railX, zTop + 0.3, PLINTH_Y + 2.9);
  const railEnd = ftToM(railX, westFlightEndZ - 0.1, landY + 2.9);
  const rLen = Math.hypot(railEnd.x - railStart.x, railEnd.y - railStart.y, railEnd.z - railStart.z);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, rLen), mats.windowFrame);
  rail.position.set((railStart.x + railEnd.x) / 2, (railStart.y + railEnd.y) / 2, (railStart.z + railEnd.z) / 2);
  rail.lookAt(railEnd.x, railEnd.y, railEnd.z);
  rail.castShadow = true;
  g.add(rail);

  // Handrail posts
  for (let p = 0; p <= 2; p++) {
    const t = p / 2;
    const px = railStart.x + (railEnd.x - railStart.x) * t;
    const py = railStart.y + (railEnd.y - railStart.y) * t;
    const pz = railStart.z + (railEnd.z - railStart.z) * t;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.8 * FT, 0.04), mats.windowFrame);
    post.position.set(px, py - 1.4 * FT, pz);
    post.castShadow = true;
    g.add(post);
  }

  return g;
}

export function buildArchitecture(mats, doorRegistry = []) {
  const root = new THREE.Group();
  root.name = 'architecture';

  // 1. Subtle large surrounding ground plane + street road along East side
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), mats.groundSurrounding);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  root.add(ground);

  // Street road along the East side outside Main Gate (extends smoothly into horizon fog)
  const zEastN = zPlotN(X.PLOT_E_OUT);
  const zEastS = zPlotS(X.PLOT_E_OUT);
  const zEastMid = (zEastN + zEastS) / 2;
  const roadM = ftToM(X.PLOT_E_OUT + 12.5, zEastMid, 0);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(23 * FT, 260 * FT), mats.roadAsphalt);
  road.rotation.x = -Math.PI / 2;
  road.position.set(roadM.x, -0.018, roadM.z);
  road.receiveShadow = true;
  root.add(road);

  // Sidewalk curb along East boundary (strictly aligned to plot frontage, zero overhang)
  const eastLenFt = zEastS - zEastN;
  const curbM = ftToM(X.PLOT_E_OUT + 0.9, zEastMid, 0);
  const curb = new THREE.Mesh(new THREE.BoxGeometry(1.8 * FT, 0.055, eastLenFt * FT), mats.paverLight);
  curb.position.set(curbM.x, 0.008, curbM.z);
  curb.receiveShadow = true;
  root.add(curb);

  // 2. Full Plot Paved Base (Rear Paved + Side Paved base)
  const plotPts = [
    [X.PLOT_W_OUT, zPlotN(X.PLOT_W_OUT)],
    [X.PLOT_E_OUT, zPlotN(X.PLOT_E_OUT)],
    [X.PLOT_E_OUT, zPlotS(X.PLOT_E_OUT)],
    [X.PLOT_W_OUT, zPlotS(X.PLOT_W_OUT)],
  ];
  root.add(createPlanSlab(plotPts, -0.25, 0.25 + PAVED_Y, mats.paverLight, false, true));

  // 3. House Concrete Plinth Base (inset slightly inside exterior walls for zero z-fighting)
  const housePlinthPts = [
    [X.HOUSE_W_OUT + 0.12, zPlotN(X.HOUSE_W_OUT + 0.12) + 0.82],
    [X.DR_E_OUT - 0.12, zPlotN(X.DR_E_OUT - 0.12) + 0.82],
    [X.DR_E_OUT - 0.12, Z.PWD_S_OUT - 0.12],
    [X.CP_W + 0.12, Z.PWD_S_OUT - 0.12],
    [X.CP_W + 0.12, zPlotS(X.CP_W + 0.12) - (5.0 + BW) * Math.sqrt(1 + 0.215 * 0.215) - 0.12],
    [X.HOUSE_W_OUT + 0.12, zPlotS(X.HOUSE_W_OUT + 0.12) - (5.0 + BW) * Math.sqrt(1 + 0.215 * 0.215) - 0.12],
  ];
  root.add(createPlanSlab(housePlinthPts, 0.0, PLINTH_Y - 0.09, mats.plinthConcrete, true, true));

  // 4. Exterior Zones (Front Lawn +0'-6", Car Porch, Driveway)
  for (const ez of EXTERIOR_ZONES) {
    const mat = ez.surface === 'grass' ? mats.grass : (ez.surface === 'paver_dark' ? mats.paverDark : mats.paverLight);
    const slab = createPlanSlab(ez.pts, PAVED_Y, ez.y - PAVED_Y + 0.02, mat, false, true);
    slab.name = `ext_${ez.id}`;
    root.add(slab);
  }
  // Neat low stone border edging the raised Front Lawn
  const lawnEdgeM = ftToM(X.PLOT_E_IN - 5.0, Z.PWD_S_OUT, LAWN_Y / 2);
  const lawnEdge = new THREE.Mesh(new THREE.BoxGeometry(10.0 * FT, (LAWN_Y + 0.08) * FT, 0.14), mats.stepStone);
  lawnEdge.position.set(lawnEdgeM.x, lawnEdgeM.y, lawnEdgeM.z);
  lawnEdge.castShadow = true;
  lawnEdge.receiveShadow = true;
  root.add(lawnEdge);

  // 5. Room Floors (wood, matte tiles, bathroom tiles)
  for (const room of ROOMS) {
    let mat = mats.floorWood;
    if (room.floorType === 'tile_matte') mat = mats.floorTileMatte;
    else if (room.floorType === 'tile_bath') mat = mats.floorTileBath;

    const slab = createPlanSlab(room.pts, room.y - 0.10, 0.10, mat, false, true);
    slab.name = `floor_${room.id}`;
    root.add(slab);
  }

  // The architectural model stays open from above; show room ceilings only
  // during first-person walkthroughs so the plan view remains readable.
  const walkthroughCeilings = new THREE.Group();
  walkthroughCeilings.name = 'walkthrough_ceilings';
  walkthroughCeilings.visible = false;
  for (const room of ROOMS) {
    const ceiling = createPlanSlab(
      room.pts,
      PLINTH_Y + WALL_H - 0.05,
      0.08,
      mats.ceiling,
      false,
      false
    );
    ceiling.name = `ceiling_${room.id}`;
    walkthroughCeilings.add(ceiling);
  }
  root.add(walkthroughCeilings);

  // 6. Plot Perimeter Boundary Walls
  for (const bw of BOUNDARY_WALLS) {
    root.add(buildWallSegment({ ...bw, baseY: 0, isBoundary: true, exterior: false, openings: [] }, mats, true));
  }

  // 7. Main Gate (18'-0" wide on East boundary)
  root.add(buildMainGate(mats));

  // 8. All House Exterior (9") and Interior (4.5") Walls with doors & windows
  for (const w of WALLS) {
    root.add(buildWallSegment(w, mats, true, doorRegistry));
  }

  // 9. Exterior Entry Steps (UP into Ent. Lobby from Car Porch)
  root.add(buildSteps(X.ENT_W_IN + 0.1, Z.PWD_S_OUT, X.PWD_W_OUT - 0.1, Z.PWD_S_OUT + 2.2, 2, PLINTH_Y, PAVED_Y + 0.08, mats));

  // 10. Rear Paved Steps (UP into D.Kitchen west exterior door)
  const dkStepCenterZ = Z.DK_S_IN - 1.65;
  const dkStepG = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const wFt = 1.6 - i * 0.7;
    const hFt = 0.25 + i * 0.22;
    const sm = ftToM(X.HOUSE_W_OUT - wFt / 2, dkStepCenterZ, hFt / 2);
    const step = new THREE.Mesh(new THREE.BoxGeometry(wFt * FT, hFt * FT, 2.8 * FT), mats.stepStone);
    step.position.set(sm.x, sm.y, sm.z);
    step.castShadow = true;
    step.receiveShadow = true;
    dkStepG.add(step);
  }
  root.add(dkStepG);

  // 11. Full Staircase inside Stair Bay
  root.add(buildStaircase(mats));

  return root;
}
