import * as T from 'three';
import { box, canvasTexture, cyl, flatten, group, lcg, mesh, std } from '../core.js';

// AEQD model anchors. +Z faces the entrance, and model Y=0 is the approach grade.
export const luoyuGatePlacement = { x: 260.508, z: 878.157, yaw: -0.00960, y: 33.50 };
export const liesmarsPlacement = { x: 168.851, z: 618.772, yaw: Math.PI / 2, y: 33.50 };
export const xinghuPlacement = { x: -257.889, z: 591.491, yaw: Math.PI / 2, y: 31.20 };

export const luoyuGateBlocks = [
  [-12.16, -10.65, -4.99, 5.20],
  [-7.67, -4.79, -4.99, 5.20],
  [4.58, 7.82, -2.90, 5.90],
  [12.60, 16.14, -2.72, 7.09],
  [16.14, 18.38, -2.72, 0.21],
  [-0.76, 0.88, -3.48, -0.72],
  [-5.6, -4.16, -5.35, -3.32],
];

export const liesmarsBlocks = [
  [-29.74, -16.07, -21.93, 9.33],
  [-31.66, -19.71, 3.66, 9.33],
  [-16.07, 1.57, -16.35, 13.34],
  [1.57, 25.37, -10.84, 18.25],
  [25.37, 33.08, -8.55, 13.66],
];

export const xinghuBlocks = [
  [-22.1, -6.3, -21.37, 15.42],
  [-6.3, -2.91, -13.88, 15.42],
  [-2.91, 1.98, -21.75, 19.90],
  [1.98, 19.43, -21.98, 26.07],
];

const westGateWalk = [-10.62, -7.68, -5.14, 5.35];
const eastGateWalk = [8.28, 12.54, -3.38, 7.21];
const labApproach = [-12.23, -8.32, 13.34, 22.03];
const starApproach = [-11.5, -4.84, 15.43, 22.3];
const inRect = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
const middle = (a, b) => 0.5 * (a + b);

export function luoyuGateHeightAt(x, z) {
  if (inRect(westGateWalk, x, z)) return 0.033;
  if (inRect(eastGateWalk, x, z)) return 0.055;
  return null;
}

export function liesmarsHeightAt(x, z) {
  if (!inRect(labApproach, x, z)) return null;
  return 0.29 - (z - labApproach[2]) / (labApproach[3] - labApproach[2]) * 0.27;
}

export function xinghuHeightAt(x, z) {
  if (!inRect(starApproach, x, z)) return null;
  if (z > 21.84) return 0.08;
  if (z > 21.38) return 0.21;
  return 0.34;
}

const campusStone = (color, grain) => std(color, { roughness: 0.88, map: grain ?? null });
let panelMap;

function tileMap() {
  if (!globalThis.document && !globalThis.OffscreenCanvas) return null;
  panelMap ??= canvasTexture(256, 256, (ctx, w, h) => {
    const rand = lcg(9795);
    ctx.fillStyle = '#bbbdb7';
    ctx.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        const lum = 233 + Math.floor(rand() * 6);
        ctx.fillStyle = `rgb(${lum + 1},${lum + 1},${lum - 2})`;
        ctx.fillRect(i * w / 4 + 0.75, j * h / 4 + 0.75, w / 4 - 1.5, h / 4 - 1.5);
      }
    }
    ctx.fillStyle = 'rgba(125,115,102,0.19)';
    for (let i = 0; i < 3100; i++) ctx.fillRect(rand() * w, rand() * h, rand() + 0.2, rand() + 0.1);
  });
  return panelMap;
}

function stonePanel(parent, mat, x, y, z, width, height, depth, cell = 0.95) {
  const geometry = new T.BoxGeometry(width, height, depth);
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = Math.abs(normal.getX(i)) > 0.5 ? z + position.getZ(i) : x + position.getX(i);
    const v = Math.abs(normal.getY(i)) > 0.5 ? z + position.getZ(i) : y + position.getY(i);
    uv.setXY(i, u / (4 * cell), v / (4 * cell));
  }
  return mesh(parent, geometry, mat, x, y, z);
}

function sign(parent, { x = 0, y, z, width, height, lines, back = null, border = null, vertical = false }) {
  if (!globalThis.document && !globalThis.OffscreenCanvas) return;
  const tw = vertical ? 256 : 1024;
  const th = vertical ? 512 : 192;
  const map = canvasTexture(tw, th, (ctx, w, h) => {
    const trace = inset => {
      const r = vertical ? 38 : 21;
      const l = inset, b = h - inset, t = inset, k = w - inset;
      ctx.beginPath();
      ctx.moveTo(l + r, t);
      ctx.lineTo(k - r, t);
      ctx.quadraticCurveTo(k - r, t + r, k, t + r);
      ctx.lineTo(k, b - r);
      ctx.quadraticCurveTo(k - r, b - r, k - r, b);
      ctx.lineTo(l + r, b);
      ctx.quadraticCurveTo(l + r, b - r, l, b - r);
      ctx.lineTo(l, t + r);
      ctx.quadraticCurveTo(l + r, t + r, l + r, t);
      ctx.closePath();
    };
    if (back) {
      trace(4);
      ctx.fillStyle = back;
      ctx.fill();
      if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 12;
        trace(11);
        ctx.stroke();
        ctx.lineWidth = 6;
        trace(32);
        ctx.stroke();
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { text, at = 0.52, color = '#f6f5ec', font, depth = false } of lines) {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.shadowColor = depth ? 'rgba(65,43,38,0.72)' : 'transparent';
      ctx.shadowOffsetX = depth ? 4 : 0;
      ctx.shadowOffsetY = depth ? 5 : 0;
      ctx.shadowBlur = depth ? 2.3 : 0;
      ctx.fillText(text, w * 0.5, h * at, w * 0.92);
    }
  });
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  const material = std(0xffffff, { map, alphaTest: 0.21, alphaToCoverage: true, roughness: 0.73 });
  mesh(parent, new T.PlaneGeometry(width, height), material, x, y, z, false);
}

function bar(parent, material, a, b, thickness) {
  const direction = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const shape = box(parent, material, middle(a[0], b[0]), middle(a[1], b[1]), middle(a[2], b[2]), thickness, direction.length(), thickness);
  shape.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
  return shape;
}

function ribbon(parent, material, x0, x1, y0, y1, z0, z1) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([x0, y0, z0, x0, y1, z1, x1, y1, z1, x1, y0, z0], 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 0, 3, 1, 3, 1, 0], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return mesh(parent, geometry, material);
}

function glazing(parent, frame, panes, x, y, z, width, height, divisions, low, seed = 12) {
  box(parent, frame, x, y, z - 0.048, width + 0.08, height + 0.10, 0.103);
  const columns = low ? 1 : divisions;
  const step = width / columns;
  for (let c = 0; c < columns; c++) {
    const glass = panes[(seed * 7 + c * 13) % panes.length];
    box(parent, glass, x - width / 2 + (c + 0.5) * step, y, z + 0.012, step - 0.043, height - 0.073, 0.064);
  }
  if (!low) box(parent, frame, x, y - height * 0.19, z + 0.064, width, 0.061, 0.091);
}

function groundRect(parent, mat, rect, top) {
  const [left, right, back, front] = rect;
  return stonePanel(parent, mat, middle(left, right), top - 0.065, middle(back, front), right - left, 0.13, front - back, 0.79);
}

function booth(parent, mat, x, z, w, d, low) {
  const roofY = 2.51;
  box(parent, mat.cabinet, x, 0.55, z, w, 1.1, d);
  box(parent, mat.glass[0], x, 1.77, z, w - 0.108, 1.36, d - 0.13);
  box(parent, mat.frame, x, roofY, z, w + 0.34, 0.21, d + 0.34);
  box(parent, mat.trim, x, roofY + 0.12, z, w + 0.22, 0.052, d + 0.27);
  if (low) return;
  for (const side of [-1, 1]) {
    const innerX = x + side * (w / 2 - 0.02);
    box(parent, mat.frame, innerX, 1.78, z, 0.069, 1.40, d - 0.047);
    for (const zEdge of [-1, 1]) box(parent, mat.trim, innerX, 1.70, z + zEdge * (d / 2 - 0.032), 0.069, 1.71, 0.059);
  }
  for (const offset of [-d / 2, d / 2]) {
    box(parent, mat.frame, x, 1.77, z + offset, 0.057, 1.31, 0.083);
    box(parent, mat.trim, x, 1.11, z + offset, w, 0.054, 0.072);
  }
}

function luoyuWest(parent, m, low) {
  // The stepped pair of piers frames the small open pedestrian passage at the west side.
  stonePanel(parent, m.tile, -11.42, 5.75, 0.22, 1.48, 11.70, 10.31);
  stonePanel(parent, m.tile, -6.23, 5.99, 0.20, 2.88, 12.18, 10.27);
  stonePanel(parent, m.tile, -9.16, 6.27, 0.26, 3.05, 2.18, 10.23);
  stonePanel(parent, m.reveal, -9.15, 9.14, -0.82, 2.95, 3.60, 6.02);
  stonePanel(parent, m.tile, -11.40, 11.66, 0.22, 1.55, 0.19, 10.38);
  stonePanel(parent, m.tile, -6.23, 12.14, 0.20, 2.96, 0.19, 10.36);
  cyl(parent, m.metal, -7.13, 14.12, -0.08, 0.034, 3.9, 10);
  stonePanel(parent, m.reveal, -4.73, 1.60, -0.22, 0.11, 2.72, 1.59);
  if (!low) {
    for (let i = 0; i < 11; i++) box(parent, m.frame, -4.659, 1.54, -0.94 + i * 0.146, 0.07, 2.60, 0.027);
    for (const z of [-2.4, 3.42]) box(parent, m.light, -9.15, 5.15, z, 0.38, 0.07, 0.29);
  }
  sign(parent, { x: -8.70, y: 6.21, z: 5.436, width: 4.57, height: 1.47,
    lines: [{ text: '武汉大学', font: 'bold 124px STXingkai, KaiTi, "Microsoft YaHei", sans-serif', color: '#b63227', depth: true }] });
}

function luoyuEast(parent, m, low) {
  stonePanel(parent, m.tile, 13.03, 3.26, 1.92, 11.07, 1.20, 10.16);
  stonePanel(parent, m.tile, 14.23, 1.55, 2.95, 3.26, 3.27, 8.31);
  stonePanel(parent, m.tile, 17.20, 1.55, -1.34, 2.47, 3.27, 2.95);
  stonePanel(parent, m.tile, 6.16, 1.38, 1.41, 3.08, 2.96, 8.98);
  stonePanel(parent, m.trim, 6.19, 0.18, 5.91, 3.12, 0.36, 0.22);
  box(parent, m.frame, 8.62, 2.81, 0.63, 8.36, 0.24, 8.25);
  box(parent, m.blue, 8.62, 3.06, 0.63, 8.57, 0.14, 8.46);
  box(parent, m.blue, 8.62, 3.24, 0.63, 8.74, 0.14, 8.58);
  for (const x of [8.03, 12.28]) {
    cyl(parent, m.tile, x, 1.41, 4.93, 0.145, 2.88, 12);
    cyl(parent, m.trim, x, 0.115, 4.93, 0.178, 0.22, 12);
  }
  glazing(parent, m.frame, m.glass, 14.16, 2.34, 7.151, 2.77, 1.76, 2, low, 12);
  sign(parent, { x: 6.21, y: 1.72, z: 5.918, width: 0.77, height: 1.38,
    back: '#2b5751', border: '#c6d2bd', vertical: true,
    lines: [...'珞瑜门'].map((text, i) => ({ text, at: 0.29 + 0.21 * i, font: 'bold 55px KaiTi, sans-serif' })) });
  if (low) return;
  for (const [x, text] of [[8.90, '入校'], [11.83, '出校']]) {
    sign(parent, { x, y: 2.67, z: 4.893, width: 0.97, height: 0.29,
      back: '#23323b', lines: [{ text, font: 'bold 94px "Microsoft YaHei", sans-serif' }] });
  }
  for (const x of [8.34, 10.36, 12.41]) {
    box(parent, m.metal, x, 0.56, 0.35, 0.21, 1.1, 0.43);
    box(parent, m.green, x, 1.118, 0.34, 0.11, 0.021, 0.26);
  }
}

export function makeLuoyuGate({ grain, low = false } = {}) {
  const root = new T.Group();
  root.name = '珞瑜门';
  const m = {
    tile: std(0xf0efed, { map: low ? null : tileMap() }),
    trim: campusStone(0xe1ded4, grain), reveal: std(0xaaada9),
    frame: std(0x27393d), glass: [std(0x687f7f), std(0x809194)],
    blue: std(0x44565d), cabinet: std(0x697b7e), light: std(0xf1eddf),
    metal: std(0xaeb6b4, { metalness: 0.39, roughness: 0.46 }),
    paving: campusStone(0x9f9e93, grain), green: std(0x68ad91),
    yellow: std(0xe0ac43), stripe: std(0xe3ddd0), tip: std(0xb74638),
  };
  luoyuWest(root, m, low);
  luoyuEast(root, m, low);
  groundRect(root, m.paving, westGateWalk, 0.033);
  groundRect(root, m.paving, eastGateWalk, 0.055);
  booth(root, m, 0.06, -2.11, 1.65, 2.78, low);
  booth(root, m, -4.88, -4.34, 1.44, 2.01, low);

  for (const side of [-1, 1]) {
    const x = side * 1.55;
    box(root, m.yellow, x, 0.535, 0.01, 0.27, 1.07, 0.38);
    bar(root, m.stripe, [x, 0.91, 0.01], [x + side * 0.70, 3.53, 0.01], 0.08);
    bar(root, m.tip, [x + side * 0.57, 3.04, 0.01], [x + side * 0.70, 3.53, 0.01], 0.086);
    box(root, m.yellow, x, 0.66, -2.7, 0.26, 1.34, 0.31);
  }
  if (!low) {
    const round = new T.SphereGeometry(0.255, 12, 9);
    for (const [x, z] of [[-13.8, 7.1], [-11.1, 8.67], [-8.99, 7.88], [5.8, 7.69], [8.54, 9.34], [10.39, 10.32], [12.3, 11.15], [15.76, 8.91]]) {
      mesh(root, round, m.trim, x, 0.25, z);
      cyl(root, m.trim, x, 0.023, z, 0.208, 0.075, 12);
    }
    for (const x of [-1.19, 1.27, 4.38]) cyl(root, m.yellow, x, 0.42, -0.34, 0.065, 0.84, 10);
    const green = std(0x315a51);
    const ring = new T.RingGeometry(0.21, 0.264, 24);
    const disc = new T.CircleGeometry(0.265, 24);
    mesh(root, disc, green, -11.32, 6.24, 5.437, false);
    mesh(root, ring, m.trim, -11.32, 6.24, 5.445, false);
    box(root, m.trim, -11.32, 6.234, 5.451, 0.238, 0.037, 0.013);
    box(root, m.trim, -11.32, 6.201, 5.451, 0.168, 0.031, 0.013);
  }
  return flatten(root);
}

// The lab's visitor-facing atrium is on the east, by the signed bridge from Qiushi 2 Road.
const oldFootprint = [
  [-31.64, 3.66], [-29.73, 3.65], [-29.61, -21.93], [-15.95, -21.93], [-11.56, -16.46],
  [1.56, -16.45], [1.60, -10.84], [26.87, -10.88], [26.88, -8.55], [33.08, -8.52],
  [33.08, 13.65], [25.37, 13.67], [25.38, 18.33], [-4.90, 18.28], [-4.92, 13.34],
  [-19.73, 13.34], [-19.74, 9.32], [-31.64, 9.30],
];

function footprint(parent, mat, points, bottom, top, meterTile = 0) {
  const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)));
  const geometry = new T.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bottom, 0);
  if (meterTile) {
    const { position, normal, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const u = Math.abs(normal.getX(i)) > 0.5 ? position.getZ(i) : position.getX(i);
      const v = Math.abs(normal.getY(i)) > 0.5 ? position.getZ(i) : position.getY(i);
      uv.setXY(i, u / meterTile, v / meterTile);
    }
  }
  return mesh(parent, geometry, mat);
}

function roofItems(parent, m, rows) {
  for (const [x, y, z, count] of rows) {
    for (let i = 0; i < count; i++) {
      const x1 = x + i * 1.53;
      box(parent, m.metal, x1, y + 0.35, z, 0.98, 0.72, 0.86);
      cyl(parent, m.frame, x1, y + 0.726, z, 0.30, 0.033, 10);
      box(parent, m.trim, x1, y + 0.15, z + 0.449, 0.67, 0.070, 0.03);
    }
  }
}

function labBridge(parent, m, low) {
  const [left, right, rear, front] = labApproach;
  ribbon(parent, m.paving, left, right, 0.29, 0.02, rear, front);
  for (const x of [left, right]) {
    bar(parent, m.trim, [x, 0.234, rear], [x, -0.035, front], 0.21);
    if (low) continue;
    for (let i = 0; i <= 8; i++) {
      const z = T.MathUtils.lerp(rear + 0.12, front - 0.12, i / 8);
      const y = liesmarsHeightAt(x, z);
      box(parent, m.metal, x, y + 0.485, z, 0.048, 0.97, 0.045);
    }
    for (const h of [0.49, 0.96]) bar(parent, m.metal, [x, 0.29 + h, rear], [x, 0.02 + h, front], 0.051);
  }
}

function labFront(parent, m, low) {
  const front = 13.35;
  const entrance = -12.01;
  const nearDoor = group(parent, entrance, 0, front);
  // Blue bilingual wordmark, white mullions, and the recessed glass door bays.
  for (const x of [-6.90, -2.33, 2.33, 6.90]) {
    stonePanel(nearDoor, m.tile, x, 2.07, 0.67, 0.34, 4.35, 0.47);
  }
  for (const x of [-4.57, 0, 4.57]) {
    glazing(nearDoor, m.frame, m.glass, x, 2.05, 0.063, 4.12, 3.46, 3, low, Math.abs(Math.round(6 * x)));
    glazing(nearDoor, m.metal, m.glass, x, 7.15, 0.12, 4.18, 3.81, 4, low);
  }
  stonePanel(nearDoor, m.label, 0, 4.76, 0.86, 13.93, 1.55, 1.84);
  sign(nearDoor, { y: 4.78, z: 1.85, width: 12.72, height: 1.28,
    lines: [
      { text: '测绘遥感国家重点实验室', at: 0.38, color: '#203b63', font: 'bold 91px "Microsoft YaHei", SimHei, sans-serif' },
      { text: 'State Key Laboratory of Information Engineering in Surveying, Mapping and Remote Sensing', at: 0.73,
        color: '#263c58', font: 'bold 23px Arial, sans-serif' },
    ] });
  for (const x of [-7.20, -2.34, 2.34, 7.20]) stonePanel(nearDoor, m.tile, x, 7.27, 0.35, 0.39, 4.56, 0.68);
  stonePanel(nearDoor, m.tile, 0, 9.53, 0.34, 15.0, 0.35, 0.63);
  stonePanel(nearDoor, m.tile, 0, 12.93, 0.38, 15.2, 0.40, 0.73);
  glazing(nearDoor, m.metal, m.glass, 0, 11.25, 0.13, 14.54, 2.08, 18, low, 16);
  if (!low) {
    for (const h of [10.30, 10.57, 10.86, 11.18, 11.47, 11.75]) box(nearDoor, m.metal, 0, h, 0.244, 14.62, 0.042, 0.076);
    for (const x of [-6.11, -2.96, 2.96, 6.11]) box(nearDoor, m.light, x, 4.03, 1.03, 0.31, 0.029, 0.27);
    for (const x of [-6.65, 6.65]) box(nearDoor, m.gutter, x, 6.7, 0.704, 0.11, 4.94, 0.10);
  }
  labBridge(parent, m, low);
}

function labWindowRow(parent, m, { at, width, bay, floors, base, step, low, bands = false }) {
  const z = at;
  const count = Math.round(width / bay);
  for (let floor = 0; floor < floors; floor++) {
    const y = base + floor * step;
    if (bands) box(parent, m.spandrel, 0, y - 1.13, z + 0.012, width + 0.20, 0.72, 0.105);
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * bay;
      glazing(parent, m.metal, m.glass, x, y, z + 0.053, bay * (bands ? 0.59 : 0.67), step * 0.49, 2, low, i + floor * 9);
      if (bands && floor < 3 && i % 3 === 0 && !low) {
        box(parent, m.unit, x + bay * 0.34, y - 0.69, z + 0.41, 0.64, 0.63, 0.65);
        cyl(parent, m.frame, x + bay * 0.34, y - 0.69, z + 0.753, 0.211, 0.042, 12).rotation.x = Math.PI / 2;
      }
    }
  }
}

export function makeLiesmars({ grain, assets = {}, low = false } = {}) {
  const root = new T.Group();
  root.name = '测绘遥感国家重点实验室老楼';
  const m = {
    tile: std(0xe6e8e0, { map: low ? null : tileMap() }), trim: campusStone(0xdbdacf, grain),
    label: std(0xbac1c0), metal: std(0xa9b3b2, { roughness: 0.42, metalness: 0.31 }),
    frame: std(0x354349), glass: [0x647b7d, 0x788b87, 0x8eaaa7, 0x6d888c].map(c => std(c, { roughness: 0.34, metalness: 0.24 })),
    spandrel: std(0x96b4b1), unit: std(0xd0d1c6), gutter: std(0xb2b4a6),
    roof: campusStone(0x747c78, grain), roofBlue: std(0x5d75a0),
    paving: campusStone(0xa2a49c, assets['granite-color'] ?? grain), light: std(0xeee4cf),
  };
  footprint(root, m.tile, oldFootprint, -1.0, 12.85, 4.0);
  footprint(root, m.roof, oldFootprint, 12.86, 13.07);
  stonePanel(root, m.tile, 14.8, 13.76, 0.27, 31.24, 1.38, 18.3);
  stonePanel(root, m.tile, 14.8, 14.60, 0.27, 31.28, 0.36, 18.48);
  box(root, m.roof, 14.8, 14.82, 0.27, 31.03, 0.13, 18.24);
  box(root, m.roofBlue, 11.27, 13.105, -5.19, 15.68, 0.12, 3.8);
  box(root, m.roofBlue, 6.24, 13.105, 15.35, 13.22, 0.12, 4.61);
  box(root, m.trim, 15.55, 13.18, 18.21, 28.55, 0.26, 0.25);
  labFront(root, m, low);
  const east = group(root, 10.27, 0, 0);
  labWindowRow(east, m, { at: 18.31, width: 27.5, bay: 4.25, floors: 4, base: 2.05, step: 3.03, low, bands: true });
  const southEast = group(root, -24.61, 0, 0);
  labWindowRow(southEast, m, { at: 9.30, width: 9.5, bay: 3.51, floors: 4, base: 2.05, step: 3.03, low, bands: true });
  for (const [direction, cx, cz, length] of [[-1, -29.61, -9.35, 24.8], [1, 33.08, 2.55, 20.5]]) {
    const facade = group(root, cx, 0, cz);
    facade.rotation.y = direction * Math.PI / 2;
    labWindowRow(facade, m, { at: 0.057, width: length, bay: 3.95, floors: 4, base: 2.06, step: 3.03, low });
  }
  const westA = group(root, -22.85, 0, -21.94);
  westA.rotation.y = Math.PI;
  labWindowRow(westA, m, { at: 0.026, width: 11.8, bay: 3.55, floors: 4, base: 2.02, step: 3.03, low });
  const westB = group(root, -7.10, 0, -16.43);
  westB.rotation.y = Math.PI;
  labWindowRow(westB, m, { at: 0.069, width: 15.1, bay: 3.67, floors: 4, base: 2.02, step: 3.03, low });
  const westC = group(root, 14.23, 0, -10.87);
  westC.rotation.y = Math.PI;
  labWindowRow(westC, m, { at: 0.057, width: 23.9, bay: 3.99, floors: 4, base: 2.02, step: 3.03, low });
  if (!low) {
    roofItems(root, m, [[1.8, 14.93, -5.8, 5], [22.2, 14.93, 4.92, 4], [-22.2, 13.10, -5.2, 4]]);
    box(root, m.tile, -16.02, 13.97, -5.68, 3.33, 1.84, 3.39);
    box(root, m.roof, -16.02, 14.91, -5.68, 3.57, 0.16, 3.62);
    cyl(root, m.metal, -7.26, 15.44, 12.43, 0.04, 4.65, 9);
  }
  return flatten(root);
}

const xinghuFootprint = [
  [-22.67, -21.25], [-6.72, -21.57], [-6.44, -14.01], [-2.80, -14.10], [-2.92, -21.59],
  [12.30, -21.87], [18.96, -22.05], [19.59, 10.56], [19.69, 13.10], [19.91, 26.01],
  [2.10, 26.28], [2.00, 20.00], [-2.22, 20.08], [-2.31, 15.30], [-5.90, 15.37],
  [-8.19, 15.39], [-22.02, 15.58], [-22.50, -13.81],
];

function xinghuWindowPanel(parent, m, { xMin, xMax, width, first, count, pitch, columns, low, curtain = false }) {
  const step = (xMax - xMin) / columns;
  for (let floor = 0; floor < count; floor++) {
    const y = first + pitch * floor;
    for (let col = 0; col < columns; col++) {
      const x = xMin + (col + 0.5) * step;
      glazing(parent, m.frame, m.glass, x, y, 0.108, curtain ? step - 0.098 : width,
        curtain ? pitch - 0.35 : pitch * 0.66, curtain ? 3 : 2, low, col * 3 + floor * 2);
      if (!low && !curtain) box(parent, m.sill, x, y - pitch * 0.35, 0.14, width + 0.15, 0.079, 0.20);
    }
    if (curtain) box(parent, m.sill, middle(xMin, xMax), y - 0.5 * pitch, 0.16, xMax - xMin, 0.15, 0.30);
  }
}

function xinghuPlaza(parent, m, low) {
  const [left, right, back, front] = starApproach;
  groundRect(parent, m.base, [left, right, back, 21.38], 0.34);
  groundRect(parent, m.base, [left, right, 21.38, 21.84], 0.21);
  groundRect(parent, m.base, [left, right, 21.84, front], 0.08);
  box(parent, m.frame, -8.19, 2.39, 15.62, 6.56, 4.18, 0.30);
  glazing(parent, m.metal, m.glass, -8.19, 2.31, 15.83, 6.15, 3.78, 6, low, 27);
  box(parent, m.sill, -8.19, 4.81, 16.29, 6.72, 0.31, 1.85);
  for (const x of [-11.12, -5.29]) box(parent, m.trim, x, 2.43, 16.79, 0.35, 4.80, 0.37);
  sign(parent, { x: -8.19, y: 5.12, z: 15.716, width: 6.68, height: 0.63,
    lines: [{ text: '星湖综合实验大楼', color: '#4c5b5d', font: 'bold 132px "Microsoft YaHei", sans-serif' }] });
}

export function makeXinghu({ grain, assets = {}, low = false } = {}) {
  const root = new T.Group();
  root.name = '星湖综合实验大楼';
  const m = {
    stone: std(0xd5d3ca, { map: low ? null : tileMap() }), trim: campusStone(0xbec0b9, grain),
    base: campusStone(0x969c98, assets['granite-color'] ?? grain), roof: campusStone(0x777976, grain),
    sill: std(0xa3a6a0), frame: std(0x424a4e), metal: std(0x788183, { metalness: 0.40 }),
    glass: [0x809aa6, 0x70858f, 0x97aab1, 0x91a6b3, 0x667d88].map(color => std(color, { metalness: 0.19, roughness: 0.29 })),
  };
  footprint(root, m.stone, xinghuFootprint, -0.72, 12.50, 5.52);
  footprint(root, m.roof, xinghuFootprint, 12.51, 12.64);
  // The 17-storey tower stands over the northern end of the three-storey podium.
  const tower = { x0: 1.97, x1: 19.65, z0: -21.88, z1: 26.02, y: 63.9 };
  const width = tower.x1 - tower.x0, depth = tower.z1 - tower.z0;
  stonePanel(root, m.stone, middle(tower.x0, tower.x1), (tower.y + 12.33) / 2, middle(tower.z0, tower.z1), width, tower.y - 12.33, depth, 1.65);
  box(root, m.roof, middle(tower.x0, tower.x1), tower.y + 0.10, middle(tower.z0, tower.z1), width - 0.08, 0.18, depth - 0.06);
  for (const x of [tower.x0, tower.x1]) box(root, m.stone, x, tower.y + 0.54, middle(tower.z0, tower.z1), 0.22, 0.96, depth);
  for (const z of [tower.z0, tower.z1]) box(root, m.trim, middle(tower.x0, tower.x1), tower.y + 0.54, z, width, 0.96, 0.23);

  const southTower = group(root, tower.x0 - 0.006, 0, 0);
  southTower.rotation.y = -Math.PI / 2;
  xinghuWindowPanel(southTower, m, { xMin: -20.95, xMax: 19.72, width: 3.18,
    first: 15.18, count: 14, pitch: 3.43, columns: 9, low });
  xinghuWindowPanel(southTower, m, { xMin: 19.82, xMax: 25.97,
    first: 15.15, count: 14, pitch: 3.43, columns: 2, low, curtain: true });
  const northTower = group(root, tower.x1 + 0.006, 0, 0);
  northTower.rotation.y = Math.PI / 2;
  xinghuWindowPanel(northTower, m, { xMin: -19.72, xMax: 20.95, width: 3.18,
    first: 15.18, count: 14, pitch: 3.43, columns: 9, low });
  xinghuWindowPanel(northTower, m, { xMin: -25.97, xMax: -19.82,
    first: 15.15, count: 14, pitch: 3.43, columns: 2, low, curtain: true });
  const eastTower = group(root, 0, 0, tower.z1);
  xinghuWindowPanel(eastTower, m, { xMin: tower.x0, xMax: tower.x1,
    first: 12.64, count: 14, pitch: 3.69, columns: 5, low, curtain: true });
  const eastLobby = group(root, 0, 0, tower.z1 + 0.19);
  xinghuWindowPanel(eastLobby, m, { xMin: tower.x0, xMax: tower.x1,
    first: 1.57, count: 3, pitch: 3.69, columns: 5, low, curtain: true });
  const westTower = group(root, 0, 0, tower.z0 - 0.096);
  westTower.rotation.y = Math.PI;
  xinghuWindowPanel(westTower, m, { xMin: -18.99, xMax: -3.20, width: 3.0,
    first: 15.18, count: 14, pitch: 3.43, columns: 3, low });

  const podium = group(root, -22.54, 0, 0);
  podium.rotation.y = -Math.PI / 2;
  xinghuWindowPanel(podium, m, { xMin: -19.7, xMax: 14.88, width: 2.98,
    first: 2.22, count: 3, pitch: 3.49, columns: 8, low });
  const eastPodium = group(root, 0, 0, 15.52);
  xinghuWindowPanel(eastPodium, m, { xMin: -21.33, xMax: -1.36, width: 2.98,
    first: 6.49, count: 2, pitch: 3.49, columns: 4, low });
  for (const y of [4.58, 12.62]) box(root, m.sill, -11.66, y, 15.56, 21.64, 0.19, 0.24);
  for (const [x, z] of [[-16.0, 14.2], [-20.63, 6.5], [-20.63, -8.7]]) {
    box(root, m.trim, x, 1.87, z, 0.37, 3.74, 0.37);
  }
  if (!low) {
    box(root, m.stone, 12.05, 65.55, 6.63, 5.5, 3.32, 8.21);
    box(root, m.roof, 12.05, 67.26, 6.63, 5.74, 0.21, 8.45);
    for (const z of [-16.5, -12.3, 14.3, 17.2, 20.15]) {
      box(root, m.metal, 10.76, 64.31, z, 1.69, 0.52, 1.58);
      box(root, m.roof, 10.76, 64.6, z, 1.41, 0.088, 1.28);
    }
  }
  xinghuPlaza(root, m, low);
  return flatten(root);
}
