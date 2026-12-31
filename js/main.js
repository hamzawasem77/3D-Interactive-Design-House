/**
 * js/main.js — Optimized Photorealistic Three.js Application Entry Point
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import {
  FT, PLINTH_Y, LAWN_Y, PAVED_Y,
  ROOMS, EXTERIOR_ZONES, WALLS, BOUNDARY_WALLS,
  X, Z, PLOT_CENTER, zPlotS, ftToM, getDoorSwingZones,
} from './plan.js';
import { createMaterials } from './materials.js';
import { buildArchitecture } from './architecture.js';
import { buildFurniture } from './furniture.js';

const container = document.getElementById('canvas-container');
const labelsLayer = document.getElementById('labels-layer');
const loadingOverlay = document.getElementById('loading-overlay');
const progressFill = document.getElementById('progress-fill');
const loaderStatus = document.getElementById('loader-status');
const walkHint = document.getElementById('walk-hint');
const walkRoomsBar = document.getElementById('walk-rooms');

function setProgress(fraction, text) {
  progressFill.style.width = `${Math.round(fraction * 100)}%`;
  if (text) loaderStatus.textContent = text;
}

// Track any runtime/texture errors for verification
const consoleErrors = [];
const origErr = console.error.bind(console);
console.error = (...args) => {
  consoleErrors.push(args.map(String).join(' '));
  origErr(...args);
};

// 1. Renderer — ACES Filmic, sRGB output, static-baked soft shadows
const renderer = new THREE.WebGLRenderer({
  // Post processing already softens edges. MSAA here adds GPU cost and is
  // discarded by the EffectComposer render target anyway.
  antialias: false,
  powerPreference: 'high-performance',
});
// High-DPI output is a major fill-rate cost for this large, detailed scene.
// Render at native CSS resolution at rest and temporarily lower it while moving.
const MAX_PIXEL_RATIO = 0.85;
const MOTION_PIXEL_RATIO = 0.58;
let renderPixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
renderer.setPixelRatio(renderPixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = false;
container.appendChild(renderer.domElement);

// 2. Scene & soft architectural sky backdrop
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdbe4ee);
scene.fog = new THREE.Fog(0xdbe4ee, 55, 140);

// 3. Camera — crisp bird's-eye isometric perspective (low distortion fov=34)
const ORBIT_FOV = 34;
const WALK_FOV = 60;
const camera = new THREE.PerspectiveCamera(ORBIT_FOV, window.innerWidth / window.innerHeight, 0.2, 250);
const DEFAULT_CAM = {
  pos: new THREE.Vector3(5.6, 28.0, 24.8),
  target: new THREE.Vector3(0.4, 0.6, 0.9),
};
camera.position.copy(DEFAULT_CAM.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.16;
controls.target.copy(DEFAULT_CAM.target);
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 4.5;
controls.maxDistance = 68;
controls.panSpeed = 0.9;
controls.update();

// 4. Physical Lighting Setup (Sun + Hemisphere Ambient Fill)
const hemiLight = new THREE.HemisphereLight(0xcfe4ff, 0xa89a85, 0.72);
hemiLight.position.set(0, 30, 0);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1dc, 2.55);
sunLight.castShadow = false;
scene.add(sunLight);

const MORNING_LIGHT = { pos: [18, 17, 11], color: 0xfff0d6, intensity: 2.6, hemi: 0.72, exposure: 1.06 };

// Track dirty state so idle frames burn ~0% GPU/CPU
let needsRender = true;
function markDirty() { needsRender = true; }
controls.addEventListener('change', markDirty);

// Reduce pixel work and skip post processing during motion. Restore the full
// render path only after the camera has stopped, keeping interaction responsive.
let aoRestoreTimer = 0;
let motionActive = false;
let lastMotionTimerUpdate = 0;
function setRenderPixelRatio(nextRatio) {
  if (renderPixelRatio === nextRatio) return;
  renderPixelRatio = nextRatio;
  renderer.setPixelRatio(nextRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
}
function beginCameraMotion(now = performance.now()) {
  if (!motionActive) {
    motionActive = true;
    setRenderPixelRatio(Math.min(window.devicePixelRatio || 1, MOTION_PIXEL_RATIO));
    labelsLayer.classList.add('motion-hidden');
  }
  // Extend the settle timer at most 10 times per second while the user moves.
  if (lastMotionTimerUpdate && now - lastMotionTimerUpdate < 100) return;
  lastMotionTimerUpdate = now;
  window.clearTimeout(aoRestoreTimer);
  aoRestoreTimer = window.setTimeout(() => {
    motionActive = false;
    lastMotionTimerUpdate = 0;
    const settledRatio = walkthrough ? MOTION_PIXEL_RATIO : MAX_PIXEL_RATIO;
    setRenderPixelRatio(Math.min(window.devicePixelRatio || 1, settledRatio));
    labelsLayer.classList.remove('motion-hidden');
    updateLabels();
    markDirty();
  }, 220);
}
controls.addEventListener('change', () => {
  beginCameraMotion();
});

function applySunPreset(idx) {
  const p = MORNING_LIGHT;
  sunLight.position.set(p.pos[0], p.pos[1], p.pos[2]);
  sunLight.color.setHex(p.color);
  sunLight.intensity = p.intensity;
  hemiLight.intensity = p.hemi;
  renderer.toneMappingExposure = p.exposure;
  const btn = document.getElementById('btn-sun');
  if (btn) btn.textContent = 'Sun: Morning';
  markDirty();
}
applySunPreset(0);

// 5. Camera tweening
let camAnim = null;
function animateCamera(toPos, toTarget, durationMs = 700) {
  camAnim = {
    startPos: camera.position.clone(),
    startTarget: controls.target.clone(),
    endPos: toPos.clone(),
    endTarget: toTarget.clone(),
    startTime: performance.now(),
    duration: durationMs,
  };
  markDirty();
}

// 7. Projected 3D Room Labels
const labelNodes = [];
function buildRoomLabels() {
  labelsLayer.innerHTML = '';
  const all = [
    ...ROOMS.map((r) => ({ name: r.name, dim: r.dim, pos: r.labelPos, y: r.y + 0.6, ext: false })),
    ...EXTERIOR_ZONES.map((z) => ({ name: z.name, dim: z.dim, pos: z.labelPos, y: z.y + 0.5, ext: true })),
    { name: 'Rear Paved', dim: `5'-0" wide`, pos: [3.0, 29.0], y: PAVED_Y + 0.5, ext: true },
    { name: 'Side Paved', dim: `5'-0" wide`, pos: [17.5, zPlotS(17.5) - 2.6], y: PAVED_Y + 0.5, ext: true },
    { name: 'Main Gate', dim: `18'-0" wide`, pos: [X.PLOT_E_OUT + 1.4, zPlotS(X.PLOT_E_OUT) - 9.8], y: 1.2, ext: true },
  ];

  for (const item of all) {
    const el = document.createElement('div');
    el.className = item.ext ? 'room-label exterior' : 'room-label';
    el.innerHTML = `${item.name}<span class="dim">${item.dim}</span>`;
    labelsLayer.appendChild(el);
    const m = ftToM(item.pos[0], item.pos[1], item.y);
    labelNodes.push({ el, worldPos: new THREE.Vector3(m.x, m.y, m.z) });
  }
}

const tmpVec = new THREE.Vector3();
function updateLabels() {
  if (walkthrough || labelsLayer.classList.contains('hidden')) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (const node of labelNodes) {
    tmpVec.copy(node.worldPos).project(camera);
    if (tmpVec.z > 1 || tmpVec.x < -1.1 || tmpVec.x > 1.1 || tmpVec.y < -1.1 || tmpVec.y > 1.1) {
      node.el.style.display = 'none';
      continue;
    }
    node.el.style.display = 'block';
    node.el.style.left = `${(tmpVec.x * 0.5 + 0.5) * w}px`;
    node.el.style.top = `${(-tmpVec.y * 0.5 + 0.5) * h}px`;
  }
}

// 8. Walkthrough Collision Segments (built directly from WALLS & BOUNDARY_WALLS, open at doors!)
function buildCollisionSegments() {
  const segs = [];
  const addSegment = (ax, az, bx, bz, halfT) => {
    const dx = bx - ax;
    const dz = bz - az;
    segs.push({
      ax, az, bx, bz, halfT,
      dx, dz,
      lenSq: dx * dx + dz * dz,
      minX: Math.min(ax, bx), maxX: Math.max(ax, bx),
      minZ: Math.min(az, bz), maxZ: Math.max(az, bz),
    });
  };

  function pushWall(w) {
    const p1 = ftToM(w.p1[0], w.p1[1], 0);
    const p2 = ftToM(w.p2[0], w.p2[1], 0);
    const dx = p2.x - p1.x;
    const dz = p2.z - p1.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    const ux = dx / len;
    const uz = dz / len;
    const halfT = (w.thickness * FT) / 2;

    // Carve out passable gaps for doors & openings (windows stay solid!)
    const gaps = (w.openings || [])
      .filter((op) => op.type === 'door' || op.type === 'opening')
      .map((op) => [op.dist * FT, (op.dist + op.width) * FT])
      .sort((a, b) => a[0] - b[0]);

    let cursor = 0;
    for (const [g0, g1] of gaps) {
      if (g0 > cursor + 0.05) {
        addSegment(p1.x + ux * cursor, p1.z + uz * cursor, p1.x + ux * g0, p1.z + uz * g0, halfT);
      }
      cursor = Math.max(cursor, g1);
    }
    if (len > cursor + 0.05) {
      addSegment(p1.x + ux * cursor, p1.z + uz * cursor, p2.x, p2.z, halfT);
    }
  }

  for (const w of WALLS) pushWall(w);
  for (const bw of BOUNDARY_WALLS) pushWall({ ...bw, openings: [] });
  return segs;
}

const collisionSegments = buildCollisionSegments();
const WALK_RADIUS = 0.24; // ~9.5" body radius so doorways feel spacious

function resolveWalkCollision(x, z) {
  let rx = x;
  let rz = z;
  for (let pass = 0; pass < 2; pass++) {
    for (const s of collisionSegments) {
      const minDist = WALK_RADIUS + s.halfT;
      if (rx < s.minX - minDist || rx > s.maxX + minDist || rz < s.minZ - minDist || rz > s.maxZ + minDist) continue;
      if (s.lenSq < 1e-6) continue;
      let t = ((rx - s.ax) * s.dx + (rz - s.az) * s.dz) / s.lenSq;
      t = Math.max(0, Math.min(1, t));
      const cx = s.ax + s.dx * t;
      const cz = s.az + s.dz * t;
      const dx = rx - cx;
      const dz = rz - cz;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist) {
        if (dist > 1e-5) {
          const push = minDist - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Exactly on segment center: push along normal
          const inv = 1 / Math.sqrt(s.lenSq);
          rx += -s.dz * inv * minDist;
          rz += s.dx * inv * minDist;
        }
      }
    }
  }
  return [rx, rz];
}

// 9. Walkthrough Mode & Quick Room Jump Spots
// Smooth helper: detect current floor elevation (house plinth vs lawn vs porch)
function getFloorYAtWorld(wx, wz) {
  const px = wx / FT + PLOT_CENTER.x;
  const pz = wz / FT + PLOT_CENTER.z;
  // Front lawn (+0'-6")
  if (px >= X.DR_E_OUT && pz <= Z.PWD_S_OUT) return LAWN_Y * FT;
  // Car porch & driveway (lower paved)
  if (px >= X.CP_W && pz >= Z.PWD_S_OUT) return (PAVED_Y + 0.08) * FT;
  // Inside main house plinth footprint
  if (px >= X.HOUSE_W_OUT && px <= X.DR_E_OUT && pz <= Z.PWD_S_OUT + 0.4) {
    return PLINTH_Y * FT;
  }
  if (px >= X.HOUSE_W_OUT && px <= X.CP_W && pz <= zPlotS(px) - 5.5) {
    return PLINTH_Y * FT;
  }
  return (PAVED_Y + 0.08) * FT;
}

// Compute current room label for live walkthrough HUD indicator
function detectCurrentRoomName(wx, wz) {
  const px = wx / FT + PLOT_CENTER.x;
  const pz = wz / FT + PLOT_CENTER.z;
  function pointInPoly(x, z, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], zi = pts[i][1];
      const xj = pts[j][0], zj = pts[j][1];
      const intersect = ((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }
  for (const r of ROOMS) {
    if (pointInPoly(px, pz, r.pts)) return r.name;
  }
  for (const ez of EXTERIOR_ZONES) {
    if (pointInPoly(px, pz, ez.pts)) return ez.name;
  }
  return 'Exterior';
}

const WALK_SPOTS = {
  entry:   { label: 'Entry',        x: 35.2, z: 45.2, floorY: PAVED_Y + 0.08, yaw: 0.0,   pitch: 0.04 },
  drawing: { label: 'Drawing Room', x: 35.2, z: 33.4, floorY: PLINTH_Y,       yaw: 0.12,  pitch: -0.02 },
  lounge:  { label: 'Lounge',       x: 20.6, z: 27.6, floorY: PLINTH_Y,       yaw: -0.25, pitch: -0.02 },
  kitchen: { label: 'Kitchen',      x: 13.0, z: 16.5, floorY: PLINTH_Y,       yaw: 1.45,  pitch: -0.04 },
  bed1:    { label: 'Bed 1',        x: 11.8, z: 31.4, floorY: PLINTH_Y,       yaw: Math.PI, pitch: -0.04 },
  bed2:    { label: 'Bed 2',        x: 12.2, z: 48.2, floorY: PLINTH_Y,       yaw: 0.05,  pitch: -0.04 },
  lawn:    { label: 'Front Lawn',   x: 47.0, z: 34.0, floorY: LAWN_Y,         yaw: 0.72,  pitch: 0.03 },
};

let walkthrough = false;
let walkYaw = 0;
let walkPitch = 0;
let walkFloorY = PLINTH_Y * FT;
const walkKeys = new Set();
const doors = [];
let walkthroughCeilings = null;
const WALK_SPEED = 3.2;     // m/s (~normal walking pace)
const WALK_FAST_MULT = 1.9; // Shift to walk faster
const TURN_SPEED = 1.85;    // rad/s for ArrowLeft/ArrowRight & Q/E
const WALK_EYE_HEIGHT = 1.62;
let labelsVisibleBeforeWalk = true;
let lastRoomHudText = '';
let lastRoomHudUpdate = 0;

function updateWalkRoomHud() {
  if (!walkHint || !walkthrough) return;
  const now = performance.now();
  if (now - lastRoomHudUpdate < 140) return;
  lastRoomHudUpdate = now;
  const rName = detectCurrentRoomName(camera.position.x, camera.position.z);
  if (rName !== lastRoomHudText) {
    lastRoomHudText = rName;
    walkHint.textContent = `${rName} · W/S walk · A/D strafe · ←→ turn · F door · Drag look · Esc exit`;
  }
}

const doorPoint = new THREE.Vector3();
const doorCollisionA = new THREE.Vector3();
const doorCollisionB = new THREE.Vector3();
function setDoorCollision(door, closed) {
  if (door.collisionSegment) {
    const index = collisionSegments.indexOf(door.collisionSegment);
    if (index >= 0) collisionSegments.splice(index, 1);
    door.collisionSegment = null;
  }
  if (!closed) return;
  doorCollisionA.set(door.collisionX0, 0, 0);
  doorCollisionB.set(door.collisionX1, 0, 0);
  door.wallGroup.localToWorld(doorCollisionA);
  door.wallGroup.localToWorld(doorCollisionB);
  const dx = doorCollisionB.x - doorCollisionA.x;
  const dz = doorCollisionB.z - doorCollisionA.z;
  door.collisionSegment = {
    ax: doorCollisionA.x, az: doorCollisionA.z,
    bx: doorCollisionB.x, bz: doorCollisionB.z,
    halfT: door.collisionHalfT,
    dx, dz,
    lenSq: dx * dx + dz * dz,
    minX: Math.min(doorCollisionA.x, doorCollisionB.x),
    maxX: Math.max(doorCollisionA.x, doorCollisionB.x),
    minZ: Math.min(doorCollisionA.z, doorCollisionB.z),
    maxZ: Math.max(doorCollisionA.z, doorCollisionB.z),
  };
  collisionSegments.push(door.collisionSegment);
}

function toggleNearestDoor() {
  let nearest = null;
  let nearestDistanceSq = 2.7 * 2.7;
  for (const door of doors) {
    doorPoint.set(door.centerX, door.centerY, 0);
    door.frameGroup.localToWorld(doorPoint);
    const dx = camera.position.x - doorPoint.x;
    const dz = camera.position.z - doorPoint.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < nearestDistanceSq) {
      nearestDistanceSq = d2;
      nearest = door;
    }
  }
  if (!nearest) {
    lastRoomHudText = '';
    updateWalkRoomHud();
    return;
  }

  nearest.targetOpen = !nearest.targetOpen;
  nearest.startRotation = nearest.pivot.rotation.y;
  nearest.endRotation = nearest.targetOpen ? nearest.openRotation : 0;
  nearest.startTime = performance.now();
  nearest.duration = 300;
  nearest.animating = true;
  setDoorCollision(nearest, !nearest.targetOpen);
  markDirty();
}

// Click-drag look state (works without requiring pointer lock!)
let isDraggingLook = false;
let lastMouseX = 0;
let lastMouseY = 0;

function jumpToWalkSpot(spotKey) {
  const spot = WALK_SPOTS[spotKey] || WALK_SPOTS.lounge;
  const m = ftToM(spot.x, spot.z, spot.floorY);
  walkFloorY = m.y;
  camera.position.set(m.x, m.y + WALK_EYE_HEIGHT, m.z);
  walkYaw = spot.yaw;
  walkPitch = spot.pitch;
  camera.rotation.order = 'YXZ';
  camera.rotation.set(walkPitch, walkYaw, 0);
  lastRoomHudText = '';
  updateWalkRoomHud();

  if (walkRoomsBar) {
    walkRoomsBar.querySelectorAll('.walk-room-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.spot === spotKey);
    });
  }
  markDirty();
}

function enterWalkthrough(spotKey = 'drawing') {
  if (!walkthrough) {
    labelsVisibleBeforeWalk = !labelsLayer.classList.contains('hidden');
  }
  walkthrough = true;
  if (walkthroughCeilings) walkthroughCeilings.visible = true;
  window.clearTimeout(aoRestoreTimer);
  motionActive = false;
  lastMotionTimerUpdate = 0;
  setRenderPixelRatio(Math.min(window.devicePixelRatio || 1, MOTION_PIXEL_RATIO));
  camAnim = null;
  controls.enabled = false;
  camera.fov = WALK_FOV;
  camera.updateProjectionMatrix();

  document.body.classList.add('walkthrough-mode');
  labelsLayer.classList.add('hidden');
  document.getElementById('btn-walk').classList.add('active');
  if (walkHint) walkHint.classList.add('visible');
  if (walkRoomsBar) walkRoomsBar.classList.add('visible');
  renderer.domElement.style.cursor = 'grab';
  jumpToWalkSpot(spotKey);
}

function exitWalkthrough() {
  walkthrough = false;
  if (walkthroughCeilings) walkthroughCeilings.visible = false;
  window.clearTimeout(aoRestoreTimer);
  motionActive = false;
  lastMotionTimerUpdate = 0;
  setRenderPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  walkKeys.clear();
  isDraggingLook = false;
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock?.();
  }
  controls.enabled = true;
  camera.fov = ORBIT_FOV;
  camera.updateProjectionMatrix();
  camera.rotation.order = 'XYZ';

  document.body.classList.remove('walkthrough-mode');
  if (labelsVisibleBeforeWalk) {
    labelsLayer.classList.remove('hidden');
  }
  document.getElementById('btn-walk').classList.remove('active');
  if (walkHint) walkHint.classList.remove('visible');
  if (walkRoomsBar) walkRoomsBar.classList.remove('visible');
  renderer.domElement.style.cursor = '';
  animateCamera(DEFAULT_CAM.pos, DEFAULT_CAM.target);
}

// 10. Wire UI Controls
document.getElementById('btn-reset').addEventListener('click', () => {
  if (walkthrough) exitWalkthrough();
  else animateCamera(DEFAULT_CAM.pos, DEFAULT_CAM.target);
});

document.getElementById('btn-walk').addEventListener('click', () => {
  if (walkthrough) exitWalkthrough();
  else enterWalkthrough('drawing');
});

if (walkRoomsBar) {
  walkRoomsBar.querySelectorAll('.walk-room-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!walkthrough) enterWalkthrough(btn.dataset.spot);
      else jumpToWalkSpot(btn.dataset.spot);
    });
  });
}

const NAV_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'q', 'e', 'Q', 'E', 'Shift',
]);

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
  }
  if (e.key === 'Escape' && walkthrough) {
    exitWalkthrough();
    return;
  }
  if ((e.key === 'v' || e.key === 'V') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (walkthrough) exitWalkthrough();
    else enterWalkthrough('drawing');
    return;
  }
  if (walkthrough && e.key.toLowerCase() === 'f') {
    if (!e.repeat) toggleNearestDoor();
    return;
  }
  if (NAV_KEYS.has(e.key)) {
    walkKeys.add(e.key.toLowerCase());
    markDirty();
  }
});

window.addEventListener('keyup', (e) => {
  walkKeys.delete(e.key.toLowerCase());
});

window.addEventListener('blur', () => {
  walkKeys.clear();
  isDraggingLook = false;
});

// Click-and-drag to look around in walkthrough (works everywhere, no pointer lock popup needed)
renderer.domElement.addEventListener('mousedown', (e) => {
  if (!walkthrough || document.pointerLockElement === renderer.domElement) return;
  if (e.button !== 0) return;
  isDraggingLook = true;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  renderer.domElement.style.cursor = 'grabbing';
});

window.addEventListener('mouseup', () => {
  if (!isDraggingLook) return;
  isDraggingLook = false;
  if (walkthrough) renderer.domElement.style.cursor = 'grab';
});

// Double-click canvas in walkthrough for optional full FPS pointer-lock mouse look
renderer.domElement.addEventListener('dblclick', () => {
  if (walkthrough && document.pointerLockElement !== renderer.domElement) {
    renderer.domElement.requestPointerLock?.();
  }
});

document.addEventListener('mousemove', (e) => {
  if (!walkthrough) return;
  if (document.pointerLockElement === renderer.domElement) {
    walkYaw -= e.movementX * 0.0022;
    walkPitch = Math.max(-1.25, Math.min(1.25, walkPitch - e.movementY * 0.0018));
    camera.rotation.set(walkPitch, walkYaw, 0);
    markDirty();
  } else if (isDraggingLook) {
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    walkYaw += dx * 0.0036;
    walkPitch = Math.max(-1.25, Math.min(1.25, walkPitch + dy * 0.0028));
    camera.rotation.set(walkPitch, walkYaw, 0);
    markDirty();
  }
});

document.getElementById('btn-top').addEventListener('click', () => {
  if (walkthrough) exitWalkthrough();
  animateCamera(new THREE.Vector3(0, 31.5, 0.4), new THREE.Vector3(0, 0, 0.2));
});

document.getElementById('btn-angle').addEventListener('click', () => {
  if (walkthrough) exitWalkthrough();
  animateCamera(new THREE.Vector3(15.5, 14.5, 15.5), new THREE.Vector3(-0.3, 1.0, 0.8));
});

document.getElementById('btn-labels').addEventListener('click', (e) => {
  if (walkthrough) return;
  const hidden = labelsLayer.classList.toggle('hidden');
  e.currentTarget.classList.toggle('active', !hidden);
});

// Resize handler
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  markDirty();
});

// A background tab does not need to retain stale interaction state.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) markDirty();
});

// 11. Main Initialization
async function init() {
  try {
    setProgress(0.08, 'Building lightweight walkthrough scene…');
    const mats = createMaterials(renderer);
    const archGroup = buildArchitecture(mats, doors);
    walkthroughCeilings = archGroup.getObjectByName('walkthrough_ceilings');
    scene.add(archGroup);
    for (const door of doors) {
      if (!door.targetOpen) setDoorCollision(door, true);
    }

    const { root: furnGroup, registry, loadedModels } = await buildFurniture(mats, setProgress);
    scene.add(furnGroup);

    buildRoomLabels();

    // Bake static shadow map once all architecture & furniture are in place
    markDirty();

    // Expose verification API
    window.__DEBUG__ = {
      ready: true,
      loadedModels,
      consoleErrors,
      roomCount: ROOMS.length,
      doorSwingZones: getDoorSwingZones(),
      furnitureCount: registry.length,
      get triangles() { return renderer.info.render.triangles; },
      get calls() { return renderer.info.render.calls; },
      get cameraPos() { return [camera.position.x, camera.position.y, camera.position.z]; },
      enterWalkthrough,
      exitWalkthrough,
      jumpToWalkSpot,
      setCamera: (px, py, pz, tx, ty, tz) => {
        camAnim = null;
        camera.position.set(px, py, pz);
        controls.target.set(tx, ty, tz);
        controls.update();
        updateLabels();
        markDirty();
      },
      setLabels: (visible) => {
        labelsLayer.classList.toggle('hidden', !visible);
        document.getElementById('btn-labels').classList.toggle('active', visible);
      },
    };

    setProgress(1.0, 'Ready!');
    setTimeout(() => loadingOverlay.classList.add('hidden'), 200);
  } catch (err) {
    console.error('Initialization failed:', err);
    loaderStatus.textContent = `Error: ${err.message}`;
  }
}

// Reusable vectors for orbit arrow-key panning
const orbitForward = new THREE.Vector3();
const orbitRight = new THREE.Vector3();
const worldUp = new THREE.Vector3(0, 1, 0);
let lastNow = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;

  let active = false;

  for (const door of doors) {
    if (!door.animating) continue;
    const t = Math.min(1, (now - door.startTime) / door.duration);
    const eased = t * t * (3 - 2 * t);
    door.pivot.rotation.y = door.startRotation + (door.endRotation - door.startRotation) * eased;
    if (t >= 1) door.animating = false;
    active = true;
  }

  if (camAnim) {
    const t = Math.min(1, (now - camAnim.startTime) / camAnim.duration);
    const ease = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (t >= 1) camAnim = null;
    active = true;
  }

  if (walkthrough) {
    // ArrowLeft/ArrowRight AND Q/E turn smoothly so pure arrow-key navigation works effortlessly!
    const turn = (walkKeys.has('arrowleft') || walkKeys.has('q') ? 1 : 0) - (walkKeys.has('arrowright') || walkKeys.has('e') ? 1 : 0);
    if (turn) {
      walkYaw += turn * TURN_SPEED * dt;
      camera.rotation.set(walkPitch, walkYaw, 0);
      active = true;
    }

    const forward = (walkKeys.has('arrowup') || walkKeys.has('w') ? 1 : 0) - (walkKeys.has('arrowdown') || walkKeys.has('s') ? 1 : 0);
    const strafe = (walkKeys.has('d') ? 1 : 0) - (walkKeys.has('a') ? 1 : 0);

    if (forward || strafe) {
      const len = Math.hypot(forward, strafe);
      const speed = WALK_SPEED * (walkKeys.has('shift') ? WALK_FAST_MULT : 1.0);
      const step = speed * dt;
      // Camera forward vector (local -Z rotated by walkYaw around +Y)
      const fwdX = -Math.sin(walkYaw);
      const fwdZ = -Math.cos(walkYaw);
      const rightX = Math.cos(walkYaw);
      const rightZ = -Math.sin(walkYaw);

      const moveX = ((fwdX * forward + rightX * strafe) / len) * step;
      const moveZ = ((fwdZ * forward + rightZ * strafe) / len) * step;
      const [nx, nz] = resolveWalkCollision(camera.position.x + moveX, camera.position.z + moveZ);
      camera.position.x = nx;
      camera.position.z = nz;
      updateWalkRoomHud();
      active = true;
    }

    // Smoothly step up/down between Car Porch, House Plinth, and Front Lawn
    const targetFloorY = getFloorYAtWorld(camera.position.x, camera.position.z);
    if (Math.abs(targetFloorY - walkFloorY) > 0.002) {
      walkFloorY += (targetFloorY - walkFloorY) * Math.min(1, dt * 10);
      active = true;
    }
    camera.position.y = walkFloorY + WALK_EYE_HEIGHT;
  } else {
    // Allow Arrow keys / WASD to smoothly pan in Bird's-Eye / Orbit view too!
    const panFwd = (walkKeys.has('arrowup') || walkKeys.has('w') ? 1 : 0) - (walkKeys.has('arrowdown') || walkKeys.has('s') ? 1 : 0);
    const panSide = (walkKeys.has('arrowright') || walkKeys.has('d') ? 1 : 0) - (walkKeys.has('arrowleft') || walkKeys.has('a') ? 1 : 0);
    if (panFwd || panSide) {
      camAnim = null;
      camera.getWorldDirection(orbitForward);
      orbitForward.y = 0;
      if (orbitForward.lengthSq() > 1e-6) orbitForward.normalize();
      orbitRight.crossVectors(orbitForward, worldUp).normalize();
      const len = Math.hypot(panFwd, panSide);
      const panSpeed = (walkKeys.has('shift') ? 14 : 8) * dt;
      const dx = ((orbitForward.x * panFwd + orbitRight.x * panSide) / len) * panSpeed;
      const dz = ((orbitForward.z * panFwd + orbitRight.z * panSide) / len) * panSpeed;
      camera.position.x += dx;
      camera.position.z += dz;
      controls.target.x += dx;
      controls.target.z += dz;
      active = true;
    }
    controls.update();
  }

  if (active) beginCameraMotion(now);

  if (active || needsRender) {
    if (!motionActive) updateLabels();
  // Keep walkthrough frames on the direct renderer path, with no post passes.
    renderer.render(scene, camera);
    needsRender = false;
  }
}

init();
animate(performance.now());
