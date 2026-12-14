import * as T from 'three';
import { box, canvasTexture, cyl, flatten, group, lcg, mesh, std } from '../core.js';

// Campus AEQD, metres. +Z faces the principal pedestrian approach in every group.
export const infoPlacement = { x: 259.286, z: 395.029, yaw: -0.002416 };
export const infoGrandstandPlacement = { x: 312.357, z: 551.914, yaw: -1.571982 };
export const bambooGymPlacement = { x: 369.563, z: 551.164, yaw: -1.5717 };

const librarySteps = { left: -13.45, right: 13.45, front: 21.55, run: 0.46, rise: 0.145, count: 4 };
const libraryLanding = [librarySteps.left, librarySteps.right, 16.88, 19.71];
const libraryRamps = { inner: 14.1, outer: 32.6, back: 18.99, front: 20.79 };
const libraryApron = [-21.3, 21.3, 21.55, 27.25];
const libraryHeight = librarySteps.count * librarySteps.rise;
const standHeight = 1.24;
const gymSteps = { left: -3.1, right: 3.1, front: 15.21, run: 0.43, rise: 0.125, count: 3 };
const gymLanding = [-3.1, 3.1, 13.26, 13.92];

export const infoBlocks = [
  [-45.5, -13.45, -10.45, 18.35],
  [13.45, 45.5, -9.52, 18.35],
  [-13.45, 13.45, -10.45, 16.88],
  [-30.15, 30.8, -18.4, -9.52],
  [-0.6, 0.6, -18.85, -18.4],
  ...[-1, 1].flatMap(sign => [
    [sign * 16.45 - 0.24, sign * 16.45 + 0.24, 24.54, 25.05],
    [sign * 20.65 - 0.24, sign * 20.65 + 0.24, 30.17, 30.68],
  ]),
];

export const infoGrandstandBlocks = [
  [-11.45, 11.45, -3.98, -3.59],
  [-12.5, 12.5, 4.47, 4.56],
  [-12.45, -12.34, 1.88, 4.53],
  [12.34, 12.45, 1.88, 4.53],
];

export const bambooGymBlocks = [
  [-34.25, 34.25, -10.1, 13.42],
  [-5.45, 8.95, -13.42, -10.1],
];

function hasPoint(rect, x, z) {
  return x >= rect[0] && x <= rect[1] && z >= rect[2] && z <= rect[3];
}

function stairsHeightAt(x, z, { left, right, front, run, rise, count }) {
  if (!hasPoint([left, right, front - run * count, front], x, z)) return null;
  return Math.min(count, 1 + Math.floor((front - z) / run)) * rise;
}

export function infoHeightAt(x, z) {
  if (hasPoint(libraryLanding, x, z)) return libraryHeight;
  const rampX = Math.abs(x);
  const { inner, outer, back, front } = libraryRamps;
  if (hasPoint([inner, outer, back, front], rampX, z)) {
    return libraryHeight * (outer - rampX) / (outer - inner);
  }
  if (hasPoint(libraryApron, x, z)) return 0.024;
  return stairsHeightAt(x, z, librarySteps);
}

export function infoGrandstandHeightAt(x, z) {
  if (hasPoint([-12.45, 12.45, -4.7, 4.55], x, z)) return standHeight;
  const lateral = Math.abs(x);
  if (hasPoint([12.45, 19.75, -4.7, 1.88], lateral, z)) return standHeight;
  if (hasPoint([19.75, 20.85, -2.19, -1.03], lateral, z)) return standHeight;
  if (hasPoint([20.85, 24.25, -7.0, 6.45], lateral, z)) {
    return Math.max(0, Math.min(1.8, Math.floor((6.45 - z) / 0.96) * 0.15));
  }
  return null;
}

export function bambooGymHeightAt(x, z) {
  if (hasPoint(gymLanding, x, z)) return gymSteps.rise * gymSteps.count;
  return stairsHeightAt(x, z, gymSteps);
}

const mid = (a, b) => (a + b) * 0.5;
let stoneTiles;
let windowTint;

function claddingTexture() {
  if (!globalThis.document && !globalThis.OffscreenCanvas) return undefined;
  stoneTiles ??= canvasTexture(448, 320, (ctx, w, h) => {
    const random = lcg(568968);
    const cellWidth = w / 4, cellHeight = h / 4;
    const tile = ctx.createImageData(w, h);
    const shifts = Array.from({ length: 16 }, () => 5 * (random() - 0.5));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const seam = x % cellWidth < 1.4 || y % cellHeight < 1.25;
        const base = 237 + shifts[Math.floor(x / cellWidth) + 4 * Math.floor(y / cellHeight)];
        const grain = 5 * (random() - 0.5) - 7 * Math.pow(random(), 16);
        const shade = seam ? 187 + grain * 0.8 : base + grain;
        const i = 4 * (x + y * w);
        tile.data[i] = shade + 2;
        tile.data[i + 1] = shade + 1;
        tile.data[i + 2] = shade - 2;
        tile.data[i + 3] = 255;
      }
    }
    ctx.putImageData(tile, 0, 0);
  });
  return stoneTiles;
}

function glazingTexture() {
  if (!globalThis.document && !globalThis.OffscreenCanvas) return undefined;
  windowTint ??= canvasTexture(96, 160, (ctx, width, height) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#c4d1dc');
    gradient.addColorStop(0.31, '#dfe7ed');
    gradient.addColorStop(0.58, '#eff3f5');
    gradient.addColorStop(0.82, '#e2e8ea');
    gradient.addColorStop(1, '#d0d9dc');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  });
  return windowTint;
}

function stoneBox(parent, mat, x, y, z, width, height, depth, tileWidth = 1.18, tileHeight = 0.68) {
  const geometry = new T.BoxGeometry(width, height, depth);
  const { position, normal, uv } = geometry.attributes;
  for (let index = 0; index < position.count; index++) {
    const axisX = Math.abs(normal.getX(index));
    const axisY = Math.abs(normal.getY(index));
    const u = axisX ? position.getZ(index) + z : position.getX(index) + x;
    const v = axisY ? position.getZ(index) + z : position.getY(index) + y;
    uv.setXY(index, u / (4 * tileWidth), v / (4 * tileHeight));
  }
  return mesh(parent, geometry, mat, x, y, z);
}

function beam(parent, material, from, to, radius = 0.04, sides = 8) {
  const a = new T.Vector3(...from);
  const b = new T.Vector3(...to);
  const direction = b.clone().sub(a);
  const post = cyl(parent, material, mid(a.x, b.x), mid(a.y, b.y), mid(a.z, b.z), radius, direction.length(), sides);
  post.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
}

function rails(parent, mat, from, to, height = 0.95, gap = 1.35, rows = 3, slender = false) {
  const a = new T.Vector3(...from);
  const b = new T.Vector3(...to);
  const div = Math.ceil(a.distanceTo(b) / gap);
  for (let i = 0; i <= div; i++) {
    const pos = a.clone().lerp(b, i / div);
    box(parent, mat, pos.x, pos.y + height * 0.5, pos.z, 0.073, height, 0.073);
  }
  for (let i = 0; i < rows; i++) {
    const h = height * (i + 1) / rows;
    beam(parent, mat, [a.x, a.y + h, a.z], [b.x, b.y + h, b.z], slender ? 0.021 : 0.039);
  }
}

function stairs(parent, mat, nose, config, floor = 0) {
  const { left, right, front, run, rise, count } = config;
  for (let index = 0; index < count; index++) {
    const y = (index + 1) * rise;
    const z = front - (index + 0.5) * run;
    stoneBox(parent, mat, mid(left, right), floor + y * 0.5 - 0.045, z, right - left, y + 0.09, run, 0.82, 0.82);
    box(parent, nose, mid(left, right), floor + y - 0.018, z + run * 0.5 - 0.055, right - left - 0.025, 0.012, 0.038);
  }
}

function facadeLabel(parent, { text, width, height, x = 0, y, z, ink, shadow, font, spread = 0, alpha = 0.24 }) {
  if (!globalThis.document && !globalThis.OffscreenCanvas) return;
  const map = canvasTexture(1024, 224, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const letters = [...text];
    ctx.shadowColor = shadow;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 4;
    ctx.shadowBlur = 2;
    ctx.fillStyle = ink;
    if (spread) {
      letters.forEach((letter, i) => ctx.fillText(letter, w * 0.5 + (i - (letters.length - 1) * 0.5) * spread, h * 0.52));
    } else {
      ctx.fillText(text, w * 0.5, h * 0.52, w * 0.98);
    }
  });
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  const material = std(0xffffff, { map, alphaTest: alpha, alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: -1 });
  const tint = mesh(parent, new T.PlaneGeometry(width, height), material, x, y, z, false);
  tint.name = text;
}

function returnPattern(parent, material, start, end, y, z, width = 1.35) {
  // The shallow angular scroll in the cladding follows both the cornice and the portico beam.
  const points = [[0, 0.41], [0.91, 0.41], [0.91, 0.04], [0.14, 0.04], [0.14, 0.28], [0.63, 0.28],
    [0.63, 0.22], [0.19, 0.22], [0.19, 0.095], [0.865, 0.095], [0.865, 0.35], [0, 0.35]];
  const motif = new T.Shape(points.map(([x, height]) => new T.Vector2(x * width, height)));
  const geometry = new T.ExtrudeGeometry(motif, { steps: 1, depth: 0.026, bevelEnabled: false });
  const count = Math.floor((end - start) / width);
  for (let i = 0; i < count; i++) {
    const x = start + i * width;
    mesh(parent, geometry, material, x, y, z, false);
  }
}

function windowGrid(parent, glass, frame, x, y, z, width, height, columns, rows, near, seed = 1) {
  const random = lcg(seed);
  const dx = width / columns, dy = height / rows;
  const left = x - width * 0.5;
  const bottom = y - height * 0.5;
  box(parent, frame, x, y, z - 0.09, width + 0.14, height + 0.12, 0.16);
  if (!near) {
    box(parent, glass[1], x, y, z, width, height, 0.04);
    return;
  }
  for (let col = 0; col < columns; col++) {
    const paneX = left + (col + 0.5) * dx;
    for (let row = 0; row < rows; row++) {
      const paneY = bottom + (row + 0.5) * dy;
      const mat = glass[Math.min(glass.length - 1, Math.floor(random() * glass.length))];
      box(parent, mat, paneX, paneY, z + 0.008, dx - 0.061, dy - 0.038, 0.063);
    }
    box(parent, frame, paneX - dx * 0.5, y, z + 0.09, 0.062, height, 0.125);
  }
  box(parent, frame, left + width, y, z + 0.09, 0.062, height, 0.125);
  for (let row = 0; row <= rows; row++) {
    box(parent, frame, x, bottom + row * dy, z + 0.071, width, 0.056, 0.103);
  }
}

function ramp(parent, material, side) {
  const { inner, outer, back, front } = libraryRamps;
  const x0 = inner * side, x1 = outer * side;
  const vertices = [x0, libraryHeight, back, x1, 0, back, x1, 0, front, x0, libraryHeight, front];
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 10, 0, 10, 1, 0, 1], 2));
  geometry.setIndex(side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  mesh(parent, geometry, material);
}

function libraryMaterials(assets, grain, low) {
  return {
    stone: std(0xf4f1e9, { map: low ? null : claddingTexture() ?? null, roughness: 0.87 }),
    returnStone: std(0xd8d4c9),
    base: std(0x999b99, { map: assets['granite-color'] ?? grain ?? null, roughness: 0.97 }),
    apron: std(0xb1b2ad, { map: assets['granite-color'] ?? grain ?? null, roughness: 0.88 }),
    concrete: std(0xbcbab1),
    soot: std(0x676761),
    frame: std(0x33393d, { metalness: 0.44, roughness: 0.45 }),
    reveal: std(0x626367),
    glass: [0x8194a5, 0x96aab9, 0x9eafbf, 0x849bab, 0xa5b7c8].map(color => std(color,
      { map: low ? null : glazingTexture() ?? null, metalness: 0.13, roughness: 0.27, envMapIntensity: 0.8 })),
    foyer: [0x31433f, 0x46544b, 0x5e6961, 0x536157].map(color => std(color,
      { roughness: 0.31, metalness: 0.12, envMapIntensity: 0.8 })),
    ceiling: std(0x56534b),
    bright: std(0xf8eed7, { emissive: 0xe3d7bf, emissiveIntensity: 0.22, roughness: 0.74 }),
    steel: std(0x929a9b, { metalness: 0.64, roughness: 0.34 }),
    roof: std(0x717674, { map: low ? null : grain ?? null }),
    paleMetal: std(0xb8c1bd, { metalness: 0.35 }),
  };
}

function libraryMass(parent, m, low) {
  stoneBox(parent, m.stone, 0, 9.18, 3.052, 90.98, 19.26, 25.21);
  stoneBox(parent, m.stone, -37.82, 9.18, -9.986, 15.34, 19.26, 0.898);
  stoneBox(parent, m.stone, 0.325, 10.02, -13.63, 60.95, 20.94, 9.56);
  stoneBox(parent, m.stone, 0, 20.77, 17.56, 91.04, 3.64, 1.62);
  for (const side of [-1, 1]) {
    stoneBox(parent, m.stone, side * 44.61, 10.13, 16.99, 1.81, 21.0, 2.84);
    stoneBox(parent, m.stone, side * 44.68, 19.93, 2.14, 1.66, 2.16, 27.62);
    stoneBox(parent, m.stone, side * 38.22, 19.36, -9.97, 14.3, 1.27, 0.47);
  }
  box(parent, m.roof, 0, 18.94, 2.65, 89.3, 0.31, 26.4);
  box(parent, m.roof, 0.35, 20.53, -12.1, 59.8, 0.3, 12.2);
  for (const z of [-18.4, -5.96]) stoneBox(parent, m.stone, 0.325, 20.95, z, 61.15, 0.93, 0.33);
  for (const x of [-30.1, 30.73]) stoneBox(parent, m.stone, x, 20.95, -12.15, 0.34, 0.93, 12.45);
  box(parent, m.soot, 0, 19.5, 12.83, 87.75, 0.22, 7.59);
  if (!low) {
    for (let i = 0; i <= 31; i++) {
      box(parent, m.paleMetal, -43.75 + i * (87.5 / 31), 20.25, 13.15, 0.13, 0.23, 8.13);
    }
    for (const z of [8.9, 17.38]) box(parent, m.stone, 0, 20.29, z, 89.1, 0.38, 0.32);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = side * (35.15 + 1.55 * i);
        box(parent, m.paleMetal, x, 19.38, -5.4, 0.95, 0.94, 1.15);
        cyl(parent, m.frame, x, 19.89, -5.4, 0.31, 0.075, 10);
      }
    }
    box(parent, m.concrete, -9.0, 21.17, -10.4, 4.5, 1.4, 4.0);
    box(parent, m.soot, -9.0, 21.89, -10.4, 4.7, 0.15, 4.2);
    for (const x of [-6.2, 5.85, 9.8, 22.1]) {
      box(parent, m.paleMetal, x, 20.93, -11.32, 1.7, 0.79, 1.25);
      box(parent, m.soot, x, 21.36, -11.32, 1.5, 0.071, 1.1);
    }
  }
}

function libraryFront(parent, m, low) {
  const front = 18.38, breakY = 6.38;
  box(parent, m.reveal, 0, 18.49, 16.11, 88.3, 1.93, 0.76);
  for (const side of [-1, 1]) {
    const x = side * 29.69;
    stoneBox(parent, m.stone, x, 15.9, front - 0.34, 27.65, 1.33, 1.11);
    stoneBox(parent, m.stone, x, 5.48, front - 0.29, 27.65, 1.21, 1.13);
    stoneBox(parent, m.stone, x, 0.47, front - 0.24, 27.65, 0.96, 0.88);
    stoneBox(parent, m.stone, side * 14.86, 9.27, front - 0.32, 2.92, 18.54, 1.66);
    stoneBox(parent, m.stone, side * 43.54, 8.22, front - 0.36, 1.25, 16.44, 1.22);
    const bays = 8;
    const openWidth = 25.92;
    const step = openWidth / bays;
    for (let i = 0; i < bays; i++) {
      const bayX = x - openWidth * 0.5 + (i + 0.5) * step;
      windowGrid(parent, m.glass, m.frame, bayX, 10.73, front - 0.77, 1.47, 9.13, 1, 9, !low, (side + 6) * 16 + i);
      windowGrid(parent, m.foyer, m.frame, bayX, 2.91, front - 0.88, 2.14, 3.84, 2, 2, !low, i + 21);
      if (i === 0 && !low) {
        box(parent, m.stone, bayX - 1.48, 10.8, front - 0.25, 1.05, 9.34, 1.03);
      }
      if (i < bays - 1) {
        const mullionX = bayX + step * 0.5;
        stoneBox(parent, m.stone, mullionX, 10.72, front - 0.26, 1.61, 9.28, 1.30);
        stoneBox(parent, m.stone, mullionX, 2.91, front - 0.30, 1.07, 4.0, 1.09);
      }
      if (!low && (i % 3 !== 1)) {
        for (const y of [8.47, 12.59]) {
          const shade = box(parent, m.glass[(i + 2) % m.glass.length], bayX, y, front - 0.63, 1.30, 0.51, 0.07);
          shade.rotation.x = -0.28;
        }
      }
    }
    for (let i = 0; i < 11; i++) {
      box(parent, m.frame, side * (16.55 + i * 2.58), 17.74, front - 0.94, 0.119, 2.05, 0.29);
    }
  }

  windowGrid(parent, m.glass, m.frame, 0, 12.67, 16.61, 26.1, 11.38, 11, 11, !low, 551);
  for (let col = 0; col <= 11; col++) {
    const x = -13.05 + col * (26.1 / 11);
    box(parent, m.frame, x, 12.64, 16.97, col % 2 === 0 ? 0.25 : 0.13, 11.46, 0.35);
  }
  stoneBox(parent, m.stone, 0, breakY, 17.83, 29.16, 2.24, 2.07);
  stoneBox(parent, m.stone, 0, 5.34, 18.62, 27.55, 0.7, 0.58);
  box(parent, m.ceiling, 0, 5.07, 17.81, 26.72, 0.11, 1.9);
  if (!low) {
    returnPattern(parent, m.returnStone, -41.65, -8.75, 19.42, 18.395);
    returnPattern(parent, m.returnStone, 8.75, 41.66, 19.42, 18.395);
    returnPattern(parent, m.returnStone, -13.30, 13.30, 5.20, 18.925, 1.25);
    for (let i = 0; i < 9; i++) {
      box(parent, m.bright, -11.7 + i * 2.925, 4.99, 17.77, 0.54, 0.045, 0.47);
    }
  }
  const redLabel = { text: '图书馆', width: 16.8, height: 3.62, y: 21.08, z: 18.409, ink: '#ac3f3c', shadow: '#63322b',
    font: 'bold 126px STXingkai, KaiTi, SimKai, "Microsoft YaHei", sans-serif', spread: 235 };
  facadeLabel(parent, redLabel);

  windowGrid(parent, m.foyer, m.frame, 0, 2.83, 16.925, 26.65, 4.3, 15, 3, !low, 94);
  for (const x of [-7.9, 7.9]) stoneBox(parent, m.concrete, x, 2.84, 17.05, 0.28, 4.43, 0.27);
  box(parent, m.frame, 0, 1.94, 17.30, 7.82, 3.04, 0.43);
  windowGrid(parent, m.foyer, m.frame, 0, 1.77, 17.54, 7.27, 2.62, 4, 1, !low, 970);
  box(parent, m.frame, 0, 3.53, 17.54, 7.9, 0.37, 0.69);
  for (const x of [-2.7, -0.89, 0.89, 2.7]) {
    box(parent, m.steel, x, 1.66, 17.655, 0.46, 0.046, 0.052);
  }
  if (!low) {
    const notice = std(0xe1e4db);
    for (const x of [-5.8, 6.24]) {
      box(parent, m.steel, x, 1.03, 17.63, 0.65, 0.87, 0.13);
      box(parent, notice, x, 1.29, 17.72, 0.53, 0.63, 0.032);
    }
    box(parent, m.paleMetal, 15.38, 2.07, 18.901, 0.65, 0.42, 0.028);
    box(parent, m.frame, -15.55, 1.96, 18.901, 0.21, 0.38, 0.033);
  }
}

function librarySide(parent, m, low) {
  // The upper plan recedes on the north side. Fin patterns continue across the returns.
  for (const side of [-1, 1]) {
    const end = group(parent, side * 45.483, 0, 0);
    end.rotation.y = side * Math.PI * 0.5;
    for (const y of [3.1, 7.8, 12.45, 16.75]) {
      for (let i = 0; i < 7; i++) {
        const x = side * (8.1 - i * 3.51);
        windowGrid(end, m.glass, m.frame, x, y, 0.05, 2.03, y > 16 ? 2.8 : 3.2, 2, 3, !low, 744 + i);
      }
    }
    for (const y of [5.28, 10.0, 14.73, 18.54]) stoneBox(end, m.stone, -2.85 * side, y, 0.09, 24.55, 0.21, 0.25);
    const egress = group(end, -8.65 * side, 0, 0.09);
    box(egress, m.frame, 0, 1.565, 0, 2.4, 2.66, 0.13);
    windowGrid(egress, m.foyer, m.frame, 0, 1.565, 0.11, 2.16, 2.48, 2, 1, !low);
    box(egress, m.concrete, 0, 0.21, 0.38, 2.8, 0.42, 0.95);
  }
  const north = group(parent, 0, 0, -18.42);
  north.rotation.y = Math.PI;
  for (const y of [3.1, 7.44, 11.88, 16.15, 19.39]) {
    for (let col = 0; col < 13; col++) {
      const x = -27.15 + col * 4.525;
      windowGrid(north, m.glass, m.frame, x, y, 0.04, 2.67, y > 18 ? 1.58 : 2.7, 2, 3, !low, 78 + col);
    }
  }
  for (const side of [-1, 1]) {
    const returnWall = group(parent, side * 37.55, 0, side < 0 ? -10.44 : -9.57);
    returnWall.rotation.y = Math.PI;
    for (const y of [3.1, 7.78, 12.46, 16.76]) {
      for (const x of [-5.05, 0, 5.05]) windowGrid(returnWall, m.glass, m.frame, x, y, 0.09, 2.7, 2.96, 2, 3, !low);
    }
  }
}

function libraryApproach(parent, m, low) {
  stairs(parent, m.base, m.soot, librarySteps);
  const [left, right, rear, front] = libraryLanding;
  stoneBox(parent, m.base, mid(left, right), libraryHeight * 0.5 - 0.05, mid(rear, front),
    right - left, libraryHeight + 0.1, front - rear, 0.82, 0.82);
  const [west, east, north, south] = libraryApron;
  stoneBox(parent, m.apron, mid(west, east), -0.116, mid(north, south), east - west, 0.28, south - north, 0.94, 0.94);
  for (const side of [-1, 1]) {
    ramp(parent, m.apron, side);
    if (low) continue;
    const { inner, outer, front: edge } = libraryRamps;
    rails(parent, m.steel, [side * inner, libraryHeight, edge], [side * outer, 0, edge], 0.94, 0.95, 2, true);
    for (const [x, z, h] of [[16.45, 24.795, 3.26], [20.65, 30.425, 4.19]]) {
      const hx = side * x;
      box(parent, m.frame, hx, h * 0.5 - 0.12, z, 0.42, h, 0.42);
      cyl(parent, m.bright, hx, h - 0.62, z + 0.215, 0.121, 0.017, 16).rotation.x = Math.PI * 0.5;
      for (let k = 0; k < 5; k++) {
        box(parent, m.bright, hx, h - 1.15 - k * 0.29, z + 0.214, 0.261, 0.164, 0.014);
        if (k < 4) cyl(parent, m.bright, hx + side * 0.215, h - 1.08 - k * 0.32, z, 0.077, 0.017, 12).rotation.z = Math.PI * 0.5;
      }
    }
  }
}

export function makeInfo({ grain, assets = {}, low = false } = {}) {
  const root = new T.Group();
  root.name = '信息科学分馆';
  const m = libraryMaterials(assets, grain, low);
  libraryMass(root, m, low);
  libraryFront(root, m, low);
  librarySide(root, m, low);
  libraryApproach(root, m, low);
  return flatten(root);
}

const canopyWidth = 24.2;
const canopyBay = canopyWidth / 4;
const canopyBack = -4.68;
const canopyFront = 4.5;

function canopyPoint(bay, u, v) {
  const edge = Math.pow(Math.abs(2 * v - 1), 1.65);
  const radial = Math.min(1, Math.hypot((u - 0.5) * 1.86, (v - 0.5) * 1.79));
  const peak = 2.56 * Math.pow(1 - radial, 2.95);
  const seam = Math.sin(Math.PI * u);
  return [canopyBay * (bay + u) - canopyWidth * 0.5,
    4.76 + edge * 0.39 + peak + seam * (0.15 + edge * 0.16),
    canopyBack + v * (canopyFront - canopyBack)];
}

function membrane(parent, material, bay, low) {
  const uCount = low ? 8 : 26, vCount = low ? 8 : 24;
  const positions = [], uvs = [], indices = [];
  for (let v = 0; v <= vCount; v++) {
    for (let u = 0; u <= uCount; u++) {
      positions.push(...canopyPoint(bay, u / uCount, v / vCount));
      uvs.push(u / uCount, v / vCount);
      if (u < uCount && v < vCount) {
        const i = v * (uCount + 1) + u;
        indices.push(i, i + uCount + 1, i + 1, i + 1, i + uCount + 1, i + uCount + 2);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  mesh(parent, geometry, material);
}

function canopyStructure(parent, m, low) {
  for (let bay = 0; bay < 4; bay++) {
    membrane(parent, m.fabric, bay, low);
    const center = canopyPoint(bay, 0.5, 0.5);
    cyl(parent, m.steel, center[0], center[1] + 0.23, center[2], 0.032, 0.63, 8);
    if (low) continue;
    for (const v of [0, 1]) {
      for (let i = 0; i < 11; i++) beam(parent, m.steel, canopyPoint(bay, i / 11, v), canopyPoint(bay, (i + 1) / 11, v), 0.053);
      const a = canopyPoint(bay, 0, v);
      const b = canopyPoint(bay, 1, v);
      const c = canopyPoint(bay, 0.5, 0.5);
      const lower = [mid(a[0], b[0]), 4.23, a[2]];
      beam(parent, m.steel, a, lower, 0.061);
      beam(parent, m.steel, lower, b, 0.061);
      beam(parent, m.steel, lower, canopyPoint(bay, 0.5, v), 0.043);
      beam(parent, m.steel, [c[0], 4.33, c[2]], [c[0], c[1], c[2]], 0.063);
      beam(parent, m.steel, a, [c[0], 4.33, c[2]], 0.068);
      beam(parent, m.steel, b, [c[0], 4.33, c[2]], 0.068);
      beam(parent, m.steel, lower, [c[0], 4.33, c[2]], 0.054);
    }
    for (const u of [0.09, 0.29, 0.69, 0.91]) {
      for (let j = 0; j < 8; j++) {
        const a = canopyPoint(bay, u, j / 8);
        const b = canopyPoint(bay, u, (j + 1) / 8);
        a[1] -= 0.031;
        b[1] -= 0.031;
        beam(parent, m.seams, a, b, 0.011, 6);
      }
    }
  }
  const xEdge = [-(canopyWidth * 0.5 - 1.06), canopyWidth * 0.5 - 1.06];
  for (const x of xEdge) {
    for (const z of [-4.0, 3.91]) {
      cyl(parent, m.steel, x, mid(1.13, 4.37), z, 0.127, 3.24, 14);
      box(parent, m.cap, x, 1.23, z, 0.39, 0.16, 0.39);
      if (!low) {
        const fx = Math.sign(x), fz = Math.sign(z);
        beam(parent, m.steel, [x, 3.81, z], [x - fx * 1.68, 4.54, z + fz * 0.4], 0.058);
        beam(parent, m.steel, [x, 3.81, z], [x + fx * 0.83, 4.97, z + fz * 0.49], 0.055);
      }
    }
    if (!low) {
      beam(parent, m.steel, [x, 4.39, -4.02], [x, 4.39, 3.93], 0.075);
      const bay = x < 0 ? 0 : 3, u = x < 0 ? 0 : 1;
      for (let j = 0; j < 9; j++) beam(parent, m.steel, canopyPoint(bay, u, j / 9), canopyPoint(bay, u, (j + 1) / 9), 0.041);
    }
  }
}

export function makeInfoGrandstand({ grain, assets = {}, low = false } = {}) {
  const root = new T.Group();
  root.name = '信操主席台';
  const m = {
    stone: std(0xb9c1c0, { map: low ? null : claddingTexture() ?? grain ?? null }),
    base: std(0xa3aaa5, { map: assets['granite-color'] ?? grain ?? null, roughness: 0.91 }),
    cap: std(0x777f79),
    fascia: std(0xd2c9b8, { map: assets['wall-color'] ?? null }),
    wall: std(0xb7ad98, { roughness: 0.95 }),
    fabric: std(0xf4f3ed, { side: T.DoubleSide, roughness: 0.94 }),
    steel: std(0xf1f1eb, { metalness: 0.16, roughness: 0.57 }),
    seams: std(0xc9c6bc, { roughness: 0.72 }),
    rail: std(0xa4aaa8, { metalness: 0.56, roughness: 0.38 }),
    trackEdge: std(0x3f6e68),
  };

  stoneBox(root, m.stone, 0, standHeight * 0.5 - 0.11, -0.075, 24.9, standHeight + 0.22, 9.25, 0.73, 0.38);
  stoneBox(root, m.base, 0, standHeight - 0.069, -0.075, 24.91, 0.138, 9.26, 0.77, 0.77);
  stoneBox(root, m.stone, 0, 0.079, 4.572, 24.89, 0.16, 0.1, 0.73, 0.38);
  box(root, m.wall, 0, 2.8, -3.784, 22.91, 3.12, 0.39);
  box(root, m.fascia, 0, 4.12, -3.543, 22.91, 0.46, 0.16);
  box(root, m.fascia, 0, 1.44, -3.54, 22.91, 0.38, 0.17);
  for (const side of [-1, 1]) {
    box(root, m.fascia, side * 11.25, 2.81, -3.543, 0.41, 3.11, 0.17);
    stoneBox(root, m.stone, side * 16.1, standHeight * 0.5 - 0.09, -1.41, 7.31, standHeight + 0.18, 6.58, 0.69, 0.35);
    stoneBox(root, m.base, side * 16.1, standHeight - 0.073, -1.41, 7.31, 0.145, 6.58, 0.77, 0.77);
    stoneBox(root, m.base, side * 20.3, standHeight - 0.09, -1.61, 1.1, 0.18, 1.16, 0.77, 0.77);
    stairs(root, m.base, m.cap, { left: side * 22.55 - 1.70, right: side * 22.55 + 1.70,
      front: 5.49, run: 0.96, rise: 0.15, count: 12 });
    stoneBox(root, m.base, side * 22.55, 1.7, -6.515, 3.4, 0.2, 0.97, 0.77, 0.77);
    box(root, m.trackEdge, side * 22.55, -0.03, 5.97, 3.4, 0.06, 0.96);
    if (!low) {
      rails(root, m.rail, [side * 12.4, standHeight, 1.88], [side * 12.4, standHeight, 4.53], 0.87, 1.4, 4);
      rails(root, m.rail, [side * 23.95, 0.08, 6.03], [side * 23.95, 1.83, -6.76], 0.90, 1.68, 2, true);
      rails(root, m.rail, [side * 19.62, standHeight, 1.77], [side * 12.49, standHeight, 1.77], 0.86, 1.5, 3, true);
    }
  }
  rails(root, m.rail, [-12.45, standHeight, 4.515], [12.45, standHeight, 4.515], 0.88, low ? 4.9 : 1.33, low ? 2 : 5);
  canopyStructure(root, m, low);
  if (!low) {
    for (const x of [-9.25, 9.25]) {
      const spot = box(root, m.cap, x, 4.45, -3.53, 0.27, 0.23, 0.14);
      spot.rotation.x = 0.45;
    }
  }
  facadeLabel(root, {
    text: '享受乐趣   增强体质   健全人格   锤炼意志', width: 21.6, height: 1.61,
    y: 3.35, z: -3.574, ink: '#71644a', shadow: '#413b2a',
    font: 'bold 110px "Microsoft YaHei", "SimHei", sans-serif',
  });
  return flatten(root);
}

function gymRoof(parent, m, low) {
  const roofLength = 69.08, west = 13.77, ridge = 1.61, east = -10.44;
  const high = 9.81, eave = 7.14;
  for (const side of [-1, 1]) {
    const edge = side > 0 ? west : east;
    const run = Math.abs(edge - ridge);
    const slope = Math.atan2(high - eave, run);
    const plane = box(parent, m.roof, -0.02, mid(high, eave), mid(ridge, edge), roofLength, 0.125, Math.hypot(run, high - eave));
    plane.rotation.x = side * slope;
    box(parent, m.trim, 0, eave - 0.12, edge, roofLength + 0.12, 0.19, 0.2);
    if (!low) {
      for (let i = 0; i < 92; i++) {
        const x = -34.39 + i * 0.75;
        beam(parent, m.seam, [x, high + 0.085, ridge], [x, eave + 0.085, edge], 0.017, 6);
      }
    }
  }
  beam(parent, m.seam, [-34.54, high + 0.10, ridge], [34.54, high + 0.10, ridge], 0.07);
  for (const x of [-34.26, 34.26]) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute([x, eave, east, x, eave, west, x, high, ridge], 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
    geometry.computeVertexNormals();
    mesh(parent, geometry, m.gable);
    for (const edge of [west, east]) {
      beam(parent, m.trim, [x * 1.006, high, ridge], [x * 1.006, eave, edge], 0.108, 7);
    }
  }
}

export function makeBambooGym({ grain, assets = {}, low = false } = {}) {
  const root = new T.Group();
  root.name = '竹园体育馆';
  const m = {
    body: std(0xc4b1a4, { map: assets['wall-color'] ?? grain ?? null, roughness: 0.92 }),
    gable: std(0xc4b1a4, { side: T.DoubleSide }),
    foundation: std(0x88827a, { map: grain ?? null }),
    frame: std(0x505555, { metalness: 0.27 }),
    roof: std(0x9d544a, { roughness: 0.86 }),
    seam: std(0x813f38, { roughness: 0.78 }),
    trim: std(0xcbc4b6),
    glass: [0x556966, 0x697f7e, 0x65797a, 0x7f8d8b].map(color => std(color, { metalness: 0.25, roughness: 0.33 })),
  };
  stoneBox(root, m.body, -0.02, 3.51, 1.66, 68.5, 7.26, 23.52);
  stoneBox(root, m.body, 1.75, 2.78, -11.706, 14.4, 5.8, 3.43);
  stoneBox(root, m.foundation, 0, 0.37, 1.68, 68.52, 0.86, 23.54);
  box(root, m.trim, 1.75, 5.52, -11.71, 14.69, 0.23, 3.9);
  for (const sign of [-1, 1]) {
    const side = group(root, 0, 0, sign > 0 ? 13.42 : -10.11);
    side.rotation.y = sign > 0 ? 0 : Math.PI;
    for (let i = 0; i <= 14; i++) {
      const x = -31.4 + i * 4.49;
      windowGrid(side, m.glass, m.frame, x, 5.07, 0.114, 2.52, 2.03, 3, 2, !low, i + 900);
      if (!low) {
        box(side, m.trim, x, 3.98, 0.13, 2.84, 0.13, 0.29);
        if (i < 14) box(side, m.body, x + 2.245, 3.56, 0.12, 0.37, 7.1, 0.22);
      }
    }
    box(side, m.trim, 0, 6.57, 0.09, 68.42, 0.25, 0.22);
  }
  box(root, m.frame, 0, 1.85, 13.465, 5.78, 2.96, 0.21);
  windowGrid(root, m.glass, m.frame, 0, 1.86, 13.59, 5.58, 2.73, 4, 2, !low, 219);
  box(root, m.trim, 0, 3.35, 13.895, 6.85, 0.235, 1.51);
  stoneBox(root, m.foundation, 0, 0.145, 13.59, 6.2, 0.46, 0.66, 0.89, 0.89);
  stairs(root, m.foundation, m.trim, gymSteps);
  facadeLabel(root, { text: '竹园体育馆', width: 5.74, height: 0.58, y: 3.65, z: 13.451,
    ink: '#745348', shadow: '#574338', font: 'bold 139px "Microsoft YaHei", SimHei, sans-serif' });
  for (const x of [-34.27, 34.27]) {
    const end = group(root, x, 0, 1.64);
    end.rotation.y = Math.sign(x) * Math.PI * 0.5;
    for (const offset of [-8.25, -4.1, 0, 4.1, 8.25]) {
      windowGrid(end, m.glass, m.frame, offset, 4.67, 0.068, 2.09, 2.26, 3, 2, !low, 45);
    }
    box(end, m.trim, 0, 6.7, 0.07, 23.5, 0.20, 0.25);
  }
  gymRoof(root, m, low);
  return flatten(root);
}
