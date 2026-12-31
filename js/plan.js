/**
 * js/plan.js — Single Source of Truth for the Ground Floor Plan
 *
 * Units in this module: FEET (converted to meters via FT = 0.3048 for Three.js).
 * Coordinate system:
 *   Origin (0, 0) = Outer NW corner of the Plot boundary
 *   +X = East (Right on the 2D floor plan)
 *   +Z = South (Down on the 2D floor plan)
 *   +Y = Up (Floor = 0.0 exterior ground, house plinth = +0.50' = 6")
 *
 * Reference dimensions verified against the attached Ground Floor Plan PDF:
 *   Plot outer edges: West 53'-4.5", North 56'-8.5", South 52'-5.5", East ~43'
 *   Exterior wall: 9" (0.75'), Interior wall: 4.5" (0.375'), Wall height: 10'-0"
 */

export const FT = 0.3048; // 1 foot in meters

export const WALL_H = 10.0;        // 10'-0" interior/exterior wall height
export const BOUNDARY_H = 6.2;     // Plot perimeter boundary wall height
export const GATE_PILLAR_H = 7.4;  // Main gate pillar height
export const EXT = 0.75;           // 9" exterior wall
export const INT = 0.375;          // 4.5" interior wall
export const BW = 0.50;            // 6" plot perimeter wall
export const PLINTH_Y = 0.50;      // House interior finished floor elevation (+6")
export const LAWN_Y = 0.50;        // Front lawn +0'-6" (matches plan annotation!)
export const PAVED_Y = 0.08;       // Rear/Side paved & Car Porch/Driveway base

// Trapezoid plot slopes (matched to D.Kitchen, Drawing Room & plot lengths)
export const SLOPE_N = 0.420;      // ~22.78 deg (D.Kitchen 22.92 deg, Drawing Room 22.46 deg)
export const SLOPE_S = 0.215;      // ~12.13 deg (South plot boundary & Lower Bed/Bath/Porch)
export const H_WEST = 53.375;      // 53'-4.5" exact west side length

const COS_N = 1 / Math.sqrt(1 + SLOPE_N * SLOPE_N);
const SIN_N = SLOPE_N * COS_N;
const SEC_N = Math.sqrt(1 + SLOPE_N * SLOPE_N);
const SEC_S = Math.sqrt(1 + SLOPE_S * SLOPE_S);

export const zPlotN = (x) => x * SLOPE_N;
export const zPlotS = (x) => H_WEST + x * SLOPE_S;

// Key X Coordinates (West -> East)
export const X = {
  PLOT_W_OUT: 0.0,
  PLOT_W_IN: BW,                              // 0.50
  HOUSE_W_OUT: BW + 5.0,                      // 5.50  (Rear Paved 5'-0" clear)
  HOUSE_W_IN: BW + 5.0 + EXT,                 // 6.25

  UBATH_E_IN: BW + 5.0 + EXT + (4 + 11 / 12), // 11.167 (Upper Bath 4'-11")
  UBATH_E_OUT: BW + 5.0 + EXT + (4 + 11 / 12) + INT, // 11.542

  KIT_E_IN: BW + 5.0 + EXT + 9.125,           // 15.375 (Kitchen 9'-1.5", D.Kit ~9'-2")
  KIT_E_OUT: BW + 5.0 + EXT + 9.125 + INT,    // 15.750

  LBED_E_IN: BW + 5.0 + EXT + 12.75,          // 19.000 (Lower Bed 12'-9")
  LBED_E_OUT: BW + 5.0 + EXT + 12.75 + INT,   // 19.375

  UBED_E_IN: BW + 5.0 + EXT + 13.0,           // 19.250 (Upper Bed 13'-0")
  UBED_E_OUT: BW + 5.0 + EXT + 13.0 + EXT,    // 20.000 (9" wall)

  LBATH_E_IN: BW + 5.0 + EXT + 12.75 + INT + 5.0,       // 24.375 (Lower Bath 5'-0")
  LBATH_E_OUT: BW + 5.0 + EXT + 12.75 + INT + 5.0 + INT,// 24.750

  LNG_E_IN: BW + 5.0 + EXT + 9.125 + INT + 12.0,        // 27.750 (Lounge 12'-0", Corridor 7'-9" exact!)
  DR_W_IN: BW + 5.0 + EXT + 9.125 + INT + 12.0 + EXT,   // 28.500 (9" wall)
  DR_E_IN: BW + 5.0 + EXT + 9.125 + INT + 12.0 + EXT + 13.0,       // 41.500 (Drawing Room 13'-0")
  DR_E_OUT: BW + 5.0 + EXT + 9.125 + INT + 12.0 + EXT + 13.0 + EXT,// 42.250

  PLOT_E_IN: BW + 5.0 + EXT + 9.125 + INT + 12.0 + EXT + 13.0 + EXT + 10.0, // 52.250 (Front Lawn 10'-0")
  PLOT_E_OUT: BW + 5.0 + EXT + 9.125 + INT + 12.0 + EXT + 13.0 + EXT + 10.0 + BW, // 52.750
};

X.PWD_W_IN = X.DR_E_IN - 3.5;       // 38.000 (P.W.D. 3'-6")
X.PWD_W_OUT = X.PWD_W_IN - INT;     // 37.625
X.CP_E = X.PLOT_E_IN - 7.0;         // 45.250 (Driveway 7'-0")
X.CP_W = X.CP_E - 13.0;             // 32.250 (Car Porch 13'-0")
X.STAIR_E_IN = X.CP_W - EXT;        // 31.500 (9" stair east exterior wall)
X.ENT_W_IN = X.CP_W + EXT;          // 33.000 (Ent. Lobby clear west face -> 4.625' wide)

// North & South slanted house wall lines
export const TOP_GAP = 0.70;
export const BOT_GAP = 5.0 + BW;    // Side Paved 5'-0" clear + boundary wall

export const zHouseNOut = (x) => zPlotN(x) + TOP_GAP;
export const zHouseNIn = (x) => zHouseNOut(x) + EXT * SEC_N;
export const zHouseSOut = (x) => zPlotS(x) - BOT_GAP * SEC_S;
export const zHouseSIn = (x) => zHouseSOut(x) - EXT * SEC_S;

// Key Z Coordinates (North -> South)
const z_dk_nw_in = zHouseNIn(X.HOUSE_W_IN);
const Z_DK_S_IN = z_dk_nw_in + (7 + 8.5 / 12); // D.Kitchen 7'-8.5" west
const Z_DK_S_OUT = Z_DK_S_IN + INT;

const Z_KIT_S_IN = Z_DK_S_OUT + 8.0;           // Kitchen 8'-0"
const Z_KIT_S_OUT = Z_KIT_S_IN + INT;

const Z_UBATH_S_IN = Z_KIT_S_OUT + 6.75;       // Upper Bath 6'-9"
const Z_UBATH_S_OUT = Z_UBATH_S_IN + INT;

const Z_UBED_S_IN = Z_UBATH_S_OUT + 12.0;      // Upper Bed 12'-0"
const Z_UBED_S_OUT = Z_UBED_S_IN + INT;

const z_lbath_se_in = zHouseSIn(X.LBATH_E_IN);
const Z_LBATH_N_IN = z_lbath_se_in - (8 + 8.5 / 12); // Lower Bath 8'-8.5" east
const Z_LBATH_N_OUT = Z_LBATH_N_IN - INT;

const z_dr_ne_in = zHouseNIn(X.DR_E_IN);
const Z_DR_S_IN = z_dr_ne_in + (18 + 1 / 12);  // Drawing Room 18'-1" east (23'-6" west!)
const Z_DR_S_OUT = Z_DR_S_IN + INT;

const Z_PWD_S_IN = Z_DR_S_OUT + 5.0;           // P.W.D. & Ent. Lobby 5'-0"
const Z_PWD_S_OUT = Z_PWD_S_IN + EXT;

export const Z = {
  DK_S_IN: Z_DK_S_IN,
  DK_S_OUT: Z_DK_S_OUT,
  KIT_S_IN: Z_KIT_S_IN,
  KIT_S_OUT: Z_KIT_S_OUT,
  UBATH_S_IN: Z_UBATH_S_IN,
  UBATH_S_OUT: Z_UBATH_S_OUT,
  UBED_S_IN: Z_UBED_S_IN,
  UBED_S_OUT: Z_UBED_S_OUT,
  LBATH_N_OUT: Z_LBATH_N_OUT,
  LBATH_N_IN: Z_LBATH_N_IN,
  DR_S_IN: Z_DR_S_IN,
  DR_S_OUT: Z_DR_S_OUT,
  PWD_S_IN: Z_PWD_S_IN,
  PWD_S_OUT: Z_PWD_S_OUT,
};

// Main Gate opening along East outer boundary wall (18'-0" wide)
export const GATE = {
  zBot: zPlotS(X.PLOT_E_OUT) - 0.75,
  zTop: zPlotS(X.PLOT_E_OUT) - 0.75 - 18.0,
};

// Center point of the entire plot (for centering world around (0, 0) in Three.js)
export const PLOT_CENTER = {
  x: X.PLOT_E_OUT / 2,
  z: (zPlotN(0) + zPlotS(X.PLOT_E_OUT)) / 2,
};

// Helper: convert plan feet (x, y, z) to Three.js meters (centered at plot center)
export const ftToM = (x, z, y = 0) => ({
  x: (x - PLOT_CENTER.x) * FT,
  y: y * FT,
  z: (z - PLOT_CENTER.z) * FT,
});

// ============================================================
// ROOMS (Floor Polygons + Material Types + Labels)
// ============================================================
export const ROOMS = [
  {
    id: 'd_kitchen',
    name: 'D. Kitchen',
    dim: `9'-2" × 7'-8½"`,
    floorType: 'tile_matte',
    y: PLINTH_Y,
    pts: [
      [X.HOUSE_W_IN, zHouseNIn(X.HOUSE_W_IN)],
      [X.KIT_E_IN, zHouseNIn(X.KIT_E_IN)],
      [X.KIT_E_IN, Z.DK_S_IN],
      [X.HOUSE_W_IN, Z.DK_S_IN],
    ],
    labelPos: [(X.HOUSE_W_IN + X.KIT_E_IN) / 2, (zHouseNIn((X.HOUSE_W_IN + X.KIT_E_IN) / 2) + Z.DK_S_IN) / 2],
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    dim: `9'-1½" × 8'-0"`,
    floorType: 'tile_matte',
    y: PLINTH_Y,
    pts: [
      [X.HOUSE_W_IN, Z.DK_S_OUT],
      [X.KIT_E_IN, Z.DK_S_OUT],
      [X.KIT_E_IN, Z.KIT_S_IN],
      [X.HOUSE_W_IN, Z.KIT_S_IN],
    ],
    labelPos: [(X.HOUSE_W_IN + X.KIT_E_IN) / 2, (Z.DK_S_OUT + Z.KIT_S_IN) / 2],
  },
  {
    id: 'upper_bath',
    name: 'Bath',
    dim: `4'-11" × 6'-9"`,
    floorType: 'tile_bath',
    y: PLINTH_Y - 0.04,
    pts: [
      [X.HOUSE_W_IN, Z.KIT_S_OUT],
      [X.UBATH_E_IN, Z.KIT_S_OUT],
      [X.UBATH_E_IN, Z.UBATH_S_IN],
      [X.HOUSE_W_IN, Z.UBATH_S_IN],
    ],
    labelPos: [(X.HOUSE_W_IN + X.UBATH_E_IN) / 2, (Z.KIT_S_OUT + Z.UBATH_S_IN) / 2],
  },
  {
    id: 'lounge',
    name: 'Lounge',
    dim: `12'-0" × 18'-7½"`,
    floorType: 'wood',
    y: PLINTH_Y,
    // Includes open passage right of Upper Bath + upper Lounge + lower 7'-9" corridor
    // + vestibule north of Lower Bath & Staircase
    pts: [
      [X.KIT_E_OUT, zHouseNIn(X.KIT_E_OUT)],
      [X.LNG_E_IN, zHouseNIn(X.LNG_E_IN)],
      [X.LNG_E_IN, Z.DR_S_OUT],
      [X.STAIR_E_IN, Z.DR_S_OUT],
      [X.STAIR_E_IN, Z.LBATH_N_OUT],
      [X.LBED_E_OUT, Z.LBATH_N_OUT],
      [X.LBED_E_OUT, Z.UBED_S_OUT],
      [X.UBED_E_OUT, Z.UBED_S_OUT],
      [X.UBED_E_OUT, Z.UBATH_S_OUT],
      [X.UBATH_E_OUT, Z.UBATH_S_OUT],
      [X.UBATH_E_OUT, Z.KIT_S_OUT],
      [X.KIT_E_OUT, Z.KIT_S_OUT],
    ],
    labelPos: [X.KIT_E_OUT + 6.0, 22.8],
  },
  {
    id: 'upper_bed',
    name: 'Bed Room',
    dim: `13'-0" × 12'-0"`,
    floorType: 'wood',
    y: PLINTH_Y,
    pts: [
      [X.HOUSE_W_IN, Z.UBATH_S_OUT],
      [X.UBED_E_IN, Z.UBATH_S_OUT],
      [X.UBED_E_IN, Z.UBED_S_IN],
      [X.HOUSE_W_IN, Z.UBED_S_IN],
    ],
    labelPos: [(X.HOUSE_W_IN + X.UBED_E_IN) / 2, (Z.UBATH_S_OUT + Z.UBED_S_IN) / 2],
  },
  {
    id: 'lower_bed',
    name: 'Bed Room',
    dim: `12'-9" × 12'-3½"`,
    floorType: 'wood',
    y: PLINTH_Y,
    pts: [
      [X.HOUSE_W_IN, Z.UBED_S_OUT],
      [X.LBED_E_IN, Z.UBED_S_OUT],
      [X.LBED_E_IN, zHouseSIn(X.LBED_E_IN)],
      [X.HOUSE_W_IN, zHouseSIn(X.HOUSE_W_IN)],
    ],
    labelPos: [(X.HOUSE_W_IN + X.LBED_E_IN) / 2, (Z.UBED_S_OUT + zHouseSIn((X.HOUSE_W_IN + X.LBED_E_IN) / 2)) / 2],
  },
  {
    id: 'lower_bath',
    name: 'Bath',
    dim: `5'-0" × 8'-8½"`,
    floorType: 'tile_bath',
    y: PLINTH_Y - 0.04,
    pts: [
      [X.LBED_E_OUT, Z.LBATH_N_IN],
      [X.LBATH_E_IN, Z.LBATH_N_IN],
      [X.LBATH_E_IN, zHouseSIn(X.LBATH_E_IN)],
      [X.LBED_E_OUT, zHouseSIn(X.LBED_E_OUT)],
    ],
    labelPos: [(X.LBED_E_OUT + X.LBATH_E_IN) / 2, (Z.LBATH_N_IN + zHouseSIn((X.LBED_E_OUT + X.LBATH_E_IN) / 2)) / 2],
  },
  {
    id: 'staircase',
    name: 'Stairs (UP)',
    dim: `6'-9" wide`,
    floorType: 'tile_matte',
    y: PLINTH_Y,
    pts: [
      [X.LBATH_E_OUT, Z.LBATH_N_OUT],
      [X.STAIR_E_IN, Z.LBATH_N_OUT],
      [X.STAIR_E_IN, zHouseSIn(X.STAIR_E_IN)],
      [X.LBATH_E_OUT, zHouseSIn(X.LBATH_E_OUT)],
    ],
    labelPos: [(X.LBATH_E_OUT + X.STAIR_E_IN) / 2, Z.LBATH_N_OUT + 4.4],
  },
  {
    id: 'drawing_room',
    name: 'Drawing Room',
    dim: `13'-0" × 18'-1"/23'-5½"`,
    floorType: 'wood',
    y: PLINTH_Y,
    pts: [
      [X.DR_W_IN, zHouseNIn(X.DR_W_IN)],
      [X.DR_E_IN, zHouseNIn(X.DR_E_IN)],
      [X.DR_E_IN, Z.DR_S_IN],
      [X.DR_W_IN, Z.DR_S_IN],
    ],
    labelPos: [(X.DR_W_IN + X.DR_E_IN) / 2, (zHouseNIn((X.DR_W_IN + X.DR_E_IN) / 2) + Z.DR_S_IN) / 2],
  },
  {
    id: 'ent_lobby',
    name: 'Ent. Lobby',
    dim: `4'-8" × 5'-0" · Open to Above`,
    floorType: 'tile_matte',
    y: PLINTH_Y,
    pts: [
      [X.ENT_W_IN, Z.DR_S_OUT],
      [X.PWD_W_OUT, Z.DR_S_OUT],
      [X.PWD_W_OUT, Z.PWD_S_IN],
      [X.ENT_W_IN, Z.PWD_S_IN],
    ],
    labelPos: [X.ENT_W_IN + 1.4, Z.PWD_S_IN - 0.1],
  },
  {
    id: 'pwd',
    name: 'P.W.D.',
    dim: `3'-6" × 5'-0"`,
    floorType: 'tile_bath',
    y: PLINTH_Y - 0.04,
    pts: [
      [X.PWD_W_IN, Z.DR_S_OUT],
      [X.DR_E_IN, Z.DR_S_OUT],
      [X.DR_E_IN, Z.PWD_S_IN],
      [X.PWD_W_IN, Z.PWD_S_IN],
    ],
    labelPos: [X.DR_E_IN - 1.3, Z.DR_S_OUT + 1.25],
  },
];

// Exterior zones
export const EXTERIOR_ZONES = [
  {
    id: 'front_lawn',
    name: 'Front Lawn',
    dim: `10'-0" wide (+0'-6")`,
    surface: 'grass',
    y: LAWN_Y,
    pts: [
      [X.DR_E_OUT, zPlotN(X.DR_E_OUT)],
      [X.PLOT_E_IN, zPlotN(X.PLOT_E_IN)],
      [X.PLOT_E_IN, Z.PWD_S_OUT],
      [X.DR_E_OUT, Z.PWD_S_OUT],
    ],
    labelPos: [(X.DR_E_OUT + X.PLOT_E_IN) / 2, (zPlotN(X.DR_E_OUT + 5) + Z.PWD_S_OUT) / 2],
  },
  {
    id: 'car_porch',
    name: 'Car Porch',
    dim: `13'-0" × 18'-11"`,
    surface: 'paver',
    y: PAVED_Y + 0.08,
    pts: [
      [X.CP_W, Z.PWD_S_OUT],
      [X.CP_E, Z.PWD_S_OUT],
      [X.CP_E, zPlotS(X.CP_E) - BW],
      [X.CP_W, zPlotS(X.CP_W) - BW],
    ],
    labelPos: [(X.CP_W + X.CP_E) / 2, Z.PWD_S_OUT + 9.6],
  },
  {
    id: 'driveway',
    name: 'Driveway',
    dim: `7'-0" wide`,
    surface: 'paver_dark',
    y: PAVED_Y,
    pts: [
      [X.CP_E, Z.PWD_S_OUT],
      [X.PLOT_E_IN, Z.PWD_S_OUT],
      [X.PLOT_E_IN, zPlotS(X.PLOT_E_IN) - BW],
      [X.CP_E, zPlotS(X.CP_E) - BW],
    ],
    labelPos: [(X.CP_E + X.PLOT_E_IN) / 2, Z.PWD_S_OUT + 10.5],
  },
];

// ============================================================
// WALLS DEFINITION (centerline endpoints p1->p2, thickness, height, openings)
// Each opening:
//   type: 'door' | 'window' | 'opening'
//   dist: distance in feet along p1->p2 from p1 to the START of the opening
//   width: opening width in feet
//   sill: bottom elevation above base (0 for doors, >0 for windows)
//   height: opening height in feet
//   hinge: 'start' | 'end' (for doors)
//   swingDir: +1 (left of p1->p2 vector) | -1 (right of p1->p2 vector)
//   openAngle: degrees open in 3D view (subtle inviting angle ~25-35 deg)
//   style: optional 'wood' | 'entry' | 'bath' | 'ventilator'
// ============================================================
const yBase = PLINTH_Y;
const xHouseMid = (X.HOUSE_W_IN + X.HOUSE_W_OUT) / 2; // 5.875
const xKitEMid = (X.KIT_E_IN + X.KIT_E_OUT) / 2;      // 15.5625
const xUBathEMid = (X.UBATH_E_IN + X.UBATH_E_OUT) / 2;// 11.354
const xUBedEMid = (X.UBED_E_IN + X.UBED_E_OUT) / 2;   // 19.625
const xLBedEMid = (X.LBED_E_IN + X.LBED_E_OUT) / 2;   // 19.1875
const xLBathEMid = (X.LBATH_E_IN + X.LBATH_E_OUT) / 2;// 24.5625
const xDrWMid = (X.LNG_E_IN + X.DR_W_IN) / 2;         // 28.125
const xDrEMid = (X.DR_E_IN + X.DR_E_OUT) / 2;         // 41.875
const xPwdWMid = (X.PWD_W_IN + X.PWD_W_OUT) / 2;      // 37.8125
const xStairEMid = (X.STAIR_E_IN + X.CP_W) / 2;       // 31.875
const xEntWMid = (X.CP_W + X.ENT_W_IN) / 2;           // 32.625

const zNorthMid = (x) => (zHouseNOut(x) + zHouseNIn(x)) / 2;
const zSouthMid = (x) => (zHouseSOut(x) + zHouseSIn(x)) / 2;
const zDkSMid = (Z.DK_S_IN + Z.DK_S_OUT) / 2;
const zKitSMid = (Z.KIT_S_IN + Z.KIT_S_OUT) / 2;
const zUBathSMid = (Z.UBATH_S_IN + Z.UBATH_S_OUT) / 2;
const zUBedSMid = (Z.UBED_S_IN + Z.UBED_S_OUT) / 2;
const zLBathNMid = (Z.LBATH_N_IN + Z.LBATH_N_OUT) / 2;
const zDrSMid = (Z.DR_S_IN + Z.DR_S_OUT) / 2;
const zPwdSMid = (Z.PWD_S_IN + Z.PWD_S_OUT) / 2;

const len2 = (p1, p2) => Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);

// Helper to compute exact distance along south slanted wall from x=HOUSE_W_OUT to a given x
const sDist = (x) => len2([X.HOUSE_W_OUT, zSouthMid(X.HOUSE_W_OUT)], [x, zSouthMid(x)]);

export const WALLS = [
  // ---- EXTERIOR HOUSE WALLS (9" = 0.75') ----
  // 1. Slanted North exterior wall (D.Kitchen -> Lounge -> Drawing Room)
  {
    id: 'ext_north',
    p1: [X.HOUSE_W_OUT, zNorthMid(X.HOUSE_W_OUT)],
    p2: [X.DR_E_OUT, zNorthMid(X.DR_E_OUT)],
    thickness: EXT,
    height: WALL_H,
    baseY: yBase,
    exterior: true,
    openings: [],
  },
  // 2. West exterior wall (full vertical west side)
  {
    id: 'ext_west',
    p1: [xHouseMid, zNorthMid(xHouseMid)],
    p2: [xHouseMid, zSouthMid(xHouseMid)],
    thickness: EXT,
    height: WALL_H,
    baseY: yBase,
    exterior: true,
    openings: (() => {
      const z0 = zNorthMid(xHouseMid);
      return [
        // D.Kitchen west window (high small window north of door)
        { id: 'win_dk_w', type: 'window', dist: 1.2, width: 2.3, sill: 4.5, height: 2.6 },
        // D.Kitchen west exterior door (hinge south, swings inward into D.Kitchen)
        { id: 'door_dk_w', type: 'door', dist: (Z.DK_S_IN - z0) - 3.05, width: 2.75, sill: 0, height: 7.0, hinge: 'end', swingDir: -1, openAngle: 35, style: 'wood' },
        // Kitchen west window (above counter)
        { id: 'win_kit_w', type: 'window', dist: (Z.DK_S_OUT - z0) + 1.8, width: 4.4, sill: 3.4, height: 3.8 },
        // Upper Bath west ventilator
        { id: 'win_ubath_w', type: 'window', dist: (Z.KIT_S_OUT - z0) + 2.35, width: 2.0, sill: 5.5, height: 2.0, style: 'ventilator' },
        // Upper Bed west window
        { id: 'win_ubed_w', type: 'window', dist: (Z.UBATH_S_OUT - z0) + 3.2, width: 5.6, sill: 2.5, height: 5.0 },
        // Lower Bed west window
        { id: 'win_lbed_w', type: 'window', dist: (Z.UBED_S_OUT - z0) + 1.65, width: 4.8, sill: 2.5, height: 5.0 },
      ];
    })(),
  },
  // 3. Slanted South exterior wall (Lower Bed -> Lower Bath -> Staircase)
  {
    id: 'ext_south',
    p1: [X.HOUSE_W_OUT, zSouthMid(X.HOUSE_W_OUT)],
    p2: [X.CP_W, zSouthMid(X.CP_W)],
    thickness: EXT,
    height: WALL_H,
    baseY: yBase,
    exterior: true,
    openings: [
      // Lower Bath south ventilator
      { id: 'win_lbath_s', type: 'window', dist: sDist(X.LBED_E_OUT + 1.3), width: 2.4, sill: 5.5, height: 2.0, style: 'ventilator' },
      // Staircase south window #1
      { id: 'win_stair_s1', type: 'window', dist: sDist(X.LBATH_E_OUT + 0.8), width: 2.4, sill: 3.0, height: 4.5 },
      // Staircase south window #2
      { id: 'win_stair_s2', type: 'window', dist: sDist(X.LBATH_E_OUT + 4.1), width: 2.4, sill: 3.0, height: 4.5 },
    ],
  },
  // Staircase outer-side privacy wall. It starts at the south edge of the
  // lobby facade and shields the stair run from the car porch and gate while
  // keeping the lobby-to-lounge approach clear at the north end.
  {
    id: 'ext_stair_e',
    p1: [xStairEMid, zPwdSMid],
    p2: [xStairEMid, zHouseSIn(xStairEMid)],
    thickness: EXT,
    height: WALL_H,
    baseY: yBase,
    exterior: true,
    openings: [],
  },
  // 5. Drawing Room east exterior wall (facing Front Lawn)
  {
    id: 'ext_dr_e',
    p1: [xDrEMid, zNorthMid(xDrEMid)],
    p2: [xDrEMid, zPwdSMid],
    thickness: EXT,
    height: WALL_H,
    baseY: yBase,
    exterior: true,
    openings: (() => {
      const z0 = zNorthMid(xDrEMid);
      return [
        // Original Drawing Room window overlooking the Front Lawn.
        { id: 'win_dr_e', type: 'window', dist: (zHouseNIn(X.DR_E_IN) - z0) + 5.2, width: 7.6, sill: 1.9, height: 5.9 },
        // P.W.D. east ventilator
        { id: 'win_pwd_e', type: 'window', dist: (Z.DR_S_OUT - z0) + 1.5, width: 2.0, sill: 5.5, height: 2.0, style: 'ventilator' },
      ];
    })(),
  },
  // 6. Ent. Lobby & P.W.D. south exterior wall (facing Car Porch)
  {
    id: 'ext_pwd_ent_s',
    p1: [X.STAIR_E_IN, zPwdSMid],
    p2: [X.DR_E_OUT, zPwdSMid],
    thickness: EXT,
    height: WALL_H,
    baseY: yBase,
    exterior: true,
    openings: [
      // Keep the full clear lobby width open from the Car Porch.
      { id: 'open_ent_s', type: 'opening', dist: X.ENT_W_IN - X.STAIR_E_IN, width: X.PWD_W_OUT - X.ENT_W_IN, sill: 0, height: 8.0 },
      // P.W.D. south ventilator
      { id: 'win_pwd_s', type: 'window', dist: (X.PWD_W_IN + 0.75) - X.STAIR_E_IN, width: 2.0, sill: 5.5, height: 2.0, style: 'ventilator' },
    ],
  },
  // 9. Upper Bed east wall (9" thick on plan, with stub at corridor)
  {
    id: 'wall_ubed_e',
    p1: [xUBedEMid, zUBathSMid],
    p2: [xUBedEMid, zUBedSMid],
    thickness: EXT,
    height: WALL_H,
    baseY: yBase,
    exterior: false,
    openings: [],
  },

  // ---- INTERIOR WALLS (4.5" = 0.375') ----
  // 10. D.Kitchen / Kitchen dividing wall
  {
    id: 'int_dk_kit',
    p1: [X.HOUSE_W_IN, zDkSMid],
    p2: [X.KIT_E_OUT, zDkSMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [
      // The source plan shows a pass-through/open gap here, with no door swing.
      // Keep it as an opening so the model does not invent a door leaf.
      { id: 'open_dk_kit', type: 'opening', dist: 5.25, width: 3.0, sill: 0, height: 7.0 },
    ],
  },
  // 11. D.Kitchen & Kitchen east wall (ends at Kitchen south door!)
  {
    id: 'int_kit_e',
    p1: [xKitEMid, zHouseNIn(xKitEMid)],
    p2: [xKitEMid, zKitSMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [],
  },
  // 12. Kitchen south wall (Upper Bath north wall + Kitchen Door into passage/lounge)
  {
    id: 'int_kit_s',
    p1: [X.HOUSE_W_IN, zKitSMid],
    p2: [X.KIT_E_OUT, zKitSMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [
      // Kitchen door: hinge west, swings NORTH (inward) into Kitchen
      { id: 'door_kit_s', type: 'door', dist: (X.UBATH_E_OUT + 0.45) - X.HOUSE_W_IN, width: 3.0, sill: 0, height: 7.0, hinge: 'start', swingDir: -1, openAngle: 35, style: 'wood' },
    ],
  },
  // 13. Upper Bath east wall. The bath door is from the bedroom, not lounge.
  {
    id: 'int_ubath_e',
    p1: [xUBathEMid, zKitSMid],
    p2: [xUBathEMid, zUBathSMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [],
  },
  // 14. Upper Bath & Passage / Upper Bed north wall
  {
    id: 'int_ubed_n',
    p1: [X.HOUSE_W_IN, zUBathSMid],
    p2: [X.UBED_E_OUT, zUBathSMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [
      // Upper bath access from the kitchen-side bedroom, swinging into the bath.
      { id: 'door_ubed_bath', type: 'door', dist: 2.15, width: 2.5, sill: 0, height: 7.0, hinge: 'end', swingDir: -1, openAngle: 28, style: 'bath' },
      // Upper Bed door: hinge east, swings SOUTH (inward) into Upper Bed Room
      { id: 'door_ubed', type: 'door', dist: (X.UBED_E_IN - 3.35) - X.HOUSE_W_IN, width: 3.0, sill: 0, height: 7.0, hinge: 'end', swingDir: 1, openAngle: 32, style: 'wood' },
    ],
  },
  // 15. Upper Bed / Lower Bed dividing wall + Lounge-to-suite door
  {
    id: 'int_ubed_s',
    p1: [X.HOUSE_W_IN, zUBedSMid],
    p2: [X.LBED_E_OUT + 3.6, zUBedSMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [
      // Suite door separating Lounge from Lower Bed/Bath vestibule: hinge east, swings NORTH into Lounge
      { id: 'door_lbed_suite', type: 'door', dist: (X.LBED_E_OUT + 0.35) - X.HOUSE_W_IN, width: 2.9, sill: 0, height: 7.0, hinge: 'end', swingDir: -1, openAngle: 30, style: 'wood' },
    ],
  },
  // 16. Stub wall at east edge of suite door descending to Lower Bath north wall
  {
    id: 'int_vest_stub',
    p1: [X.LBED_E_OUT + 3.6 - INT / 2, zUBedSMid],
    p2: [X.LBED_E_OUT + 3.6 - INT / 2, zLBathNMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [],
  },
  // 17. Lower Bed / Lower Bath dividing wall (ends north of Lower Bath door opening to vestibule)
  {
    id: 'int_lbed_e',
    p1: [xLBedEMid, zLBathNMid],
    p2: [xLBedEMid, zHouseSIn(xLBedEMid)],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [
      // Lower bath door connects directly to the stair-side bedroom.
      { id: 'door_lbath', type: 'door', dist: 0.45, width: 2.5, sill: 0, height: 7.0, hinge: 'start', swingDir: -1, openAngle: 28, style: 'bath' },
    ],
  },
  // 18. Lower Bath north wall (with door swinging inward into Lower Bath)
  {
    id: 'int_lbath_n',
    p1: [xLBedEMid, zLBathNMid],
    p2: [X.LBATH_E_OUT, zLBathNMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [],
  },
  // 19. Lower Bath / Staircase dividing wall
  {
    id: 'int_lbath_e',
    p1: [xLBathEMid, zLBathNMid],
    p2: [xLBathEMid, zHouseSIn(xLBathEMid)],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [],
  },
  // 20. Drawing Room south wall (separates Drawing Room from Ent. Lobby & P.W.D.)
  {
    id: 'int_dr_s',
    p1: [xDrWMid, zDrSMid],
    p2: [X.DR_E_OUT, zDrSMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [
      // Main entrance door from Ent. Lobby into Drawing Room: hinge east, swings NORTH into Drawing Room
      { id: 'door_main', type: 'door', dist: (X.ENT_W_IN + 0.52) - xDrWMid, width: 3.55, sill: 0, height: 7.5, hinge: 'end', swingDir: -1, openAngle: 38, style: 'entry' },
      // Second P.W.D. access from the Drawing Room, swinging into the P.W.D.
      { id: 'door_pwd_dr', type: 'door', dist: (X.PWD_W_IN + 0.25) - xDrWMid, width: 2.5, sill: 0, height: 7.0, hinge: 'start', swingDir: 1, openAngle: 28, style: 'bath' },
    ],
  },
  // Full-height side sections at the north and south edges of the
  // Lounge/Drawing Room boundary. Keep the long center span empty.
  {
    id: 'wall_lounge_drawing_side_north',
    p1: [xDrWMid, zNorthMid(xDrWMid)],
    p2: [xDrWMid, zNorthMid(xDrWMid) + 8.5],
    thickness: EXT,
    height: WALL_H,
    baseY: yBase,
    exterior: false,
    openings: [],
  },
  {
    id: 'wall_lounge_drawing_side_south',
    p1: [xDrWMid, zDrSMid - 3.0],
    p2: [xDrWMid, zDrSMid],
    thickness: EXT,
    height: WALL_H,
    baseY: yBase,
    exterior: false,
    openings: [],
  },
  // 21. P.W.D. / Ent. Lobby dividing wall
  {
    id: 'int_pwd_w',
    p1: [xPwdWMid, zDrSMid],
    p2: [xPwdWMid, zPwdSMid],
    thickness: INT,
    height: WALL_H,
    baseY: yBase,
    openings: [
      // P.W.D. door from the right side of the Entry Lobby.
      { id: 'door_pwd_lobby', type: 'door', dist: 1.5, width: 2.35, sill: 0, height: 7.0, hinge: 'start', swingDir: -1, openAngle: 28, style: 'bath' },
    ],
  },
];

// Plot Perimeter Boundary Walls
export const BOUNDARY_WALLS = [
  // West boundary wall
  { p1: [BW / 2, zPlotN(BW / 2)], p2: [BW / 2, zPlotS(BW / 2)], thickness: BW, height: BOUNDARY_H },
  // North slanted boundary wall
  { p1: [0, zPlotN(0) + BW / 2], p2: [X.PLOT_E_OUT, zPlotN(X.PLOT_E_OUT) + BW / 2], thickness: BW, height: BOUNDARY_H },
  // South slanted boundary wall
  { p1: [0, zPlotS(0) - BW / 2], p2: [X.PLOT_E_OUT, zPlotS(X.PLOT_E_OUT) - BW / 2], thickness: BW, height: BOUNDARY_H },
  // East boundary wall (upper segment north of Main Gate)
  { p1: [X.PLOT_E_OUT - BW / 2, zPlotN(X.PLOT_E_OUT - BW / 2)], p2: [X.PLOT_E_OUT - BW / 2, GATE.zTop], thickness: BW, height: BOUNDARY_H },
  // East boundary wall (short stub south of Main Gate)
  { p1: [X.PLOT_E_OUT - BW / 2, GATE.zBot], p2: [X.PLOT_E_OUT - BW / 2, zPlotS(X.PLOT_E_OUT - BW / 2)], thickness: BW, height: BOUNDARY_H },
];

// Return flat world-space door swing rects for collision checks
export function getDoorSwingZones() {
  const zones = [];
  for (const w of WALLS) {
    const dx = w.p2[0] - w.p1[0];
    const dz = w.p2[1] - w.p1[1];
    const L = Math.hypot(dx, dz);
    const ux = dx / L, uz = dz / L;
    // Left normal (-uz, ux), right normal (uz, -ux)
    for (const op of w.openings) {
      if (op.type !== 'door') continue;
      const sx = w.p1[0] + ux * op.dist;
      const sz = w.p1[1] + uz * op.dist;
      const ex = sx + ux * op.width;
      const ez = sz + uz * op.width;
      const hx = op.hinge === 'start' ? sx : ex;
      const hz = op.hinge === 'start' ? sz : ez;
      zones.push({ id: op.id, hx, hz, radius: op.width });
    }
  }
  return zones;
}
