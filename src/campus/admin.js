import * as T from 'three';
import {box, cyl, mesh, group, flatten, std, stoneUV, canvasTexture, lcg} from '../core.js';
import inscription from '../../research/admin/inscription.json' with {type: 'json'};

const PI = Math.PI;
const TAU = PI * 2;
const ROAD = -2.8;
const UPPER = -6.67;
const MIDDLE = -8.36;
const FIELD = -10.1;
const CENTER = -0.58;
const FRONT = 2.09;
const WIDTH = 29.23;
const DEPTH = 32.4;
const SEAT_RISE = 0.38;
const SEAT_COUNT = 5;
const SEAT_RUN = 0.69;
const clamp = T.MathUtils.clamp;
const mix = T.MathUtils.lerp;

const stairs = [
  {a: [-6.62, 2.08], b: [-6.62, 10.04], w: 3.36, hi: 0, lo: ROAD, n: 17},
  {a: [7.10, 2.08], b: [7.10, 10.04], w: 3.19, hi: 0, lo: ROAD, n: 17},
  {a: [-15.46, 22.02], b: [-4.96, 22.14], w: 2.81, hi: ROAD, lo: UPPER, n: 24},
  {a: [13.86, 22.34], b: [3.84, 22.23], w: 2.81, hi: ROAD, lo: UPPER, n: 24},
  {a: [-4.33, 26.20], b: [-6.48, 28.60], w: 2.81, hi: UPPER, lo: MIDDLE, n: 10},
  {a: [3.17, 26.20], b: [5.32, 28.60], w: 2.81, hi: UPPER, lo: MIDDLE, n: 10},
  {a: [-8.14, 28.83], b: [-11.57, 30.44], w: 2.65, hi: MIDDLE, lo: FIELD, n: 11},
  {a: [6.98, 28.83], b: [10.41, 30.44], w: 2.65, hi: MIDDLE, lo: FIELD, n: 11},
];

const wingData = [
  {x: -34.64, z: -2.735, w: 15.34, d: 22.95, y: ROAD + 0.17},
  {x: 34.47, z: -2.75, w: 14.13, d: 23.03, y: ROAD + 0.22},
  {x: -34.62, z: -34.73, w: 15.38, d: 23.75, y: -0.19},
  {x: 34.38, z: -34.75, w: 14.30, d: 23.72, y: -0.10},
];
const towers = [
  {x: -11.43, z: 6.13, w: 6.32},
  {x: 11.74, z: 6.13, w: 5.83},
];

const standSides = [
  [[-44.20, 46.04], [-41.48, 44.03], [-37.51, 41.14], [-31.96, 37.54],
    [-26.85, 35], [-23.57, 33.56], [-19.62, 32.62], [-15.25, 31.85], [-11.08, 31.22]],
  [[9.53, 31.06], [15.05, 32.04], [19.14, 32.87], [22.87, 33.92], [29.60, 36.28],
    [34.78, 38.34], [40.92, 41.84], [42.65, 43.22]],
];

const place = (id, target) => { target.name = id; return target; };

function segmentCoordinates(x, z, {a, b, w}) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const u = x - a[0], v = z - a[1];
  const length = Math.hypot(dx, dz);
  return {t: (u * dx + v * dz) / (length * length), inside: Math.abs(u * dz - v * dx) <= w * length / 2};
}

function arcAt(points, x) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    if (x >= a[0] && x <= b[0]) return mix(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
  }
  return null;
}

const decks = [
  {x0: -16.20, x1: 16.20, z0: 0, z1: FRONT, y: 0},
  {x0: -4.88, x1: 5.48, z0: 2.12, z1: 10.22, y: ROAD},
  {x0: -15.99, x1: -14.12, z0: 19.48, z1: 23.60, y: ROAD},
  {x0: 12.49, x1: 14.45, z0: 19.53, z1: 23.69, y: ROAD},
  {x0: -5.05, x1: 3.92, z0: 20.44, z1: 26.30, y: UPPER},
  {x0: -8.33, x1: -5.41, z0: 27.70, z1: 30.22, y: MIDDLE},
  {x0: 4.24, x1: 7.23, z0: 27.70, z1: 30.22, y: MIDDLE},
  {x0: -7.05, x1: 5.89, z0: 26.31, z1: 31.55, y: FIELD},
];

/** Pedestrian surface elevations in the array of local walkable stair and terrace footprints. */
export function adminHeightAt(x, z) {
  for (const stair of stairs) {
    const {t, inside} = segmentCoordinates(x, z, stair);
    if (inside && t >= 0 && t <= 1) return mix(stair.hi, stair.lo, t);
  }
  // Extend the base of the lower stair to its apron. In this overlap the
  // stair is in front of the curved seating, never on the second bench.
  if(z>=30.39 && z<=32.46 && (Math.abs(x-10.41)<1.22 || Math.abs(x+11.57)<1.22)) return FIELD;
  for (const d of decks) {
    if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1) return d.y;
  }
  for (const points of standSides) {
    const inner = arcAt(points, x);
    if (inner === null) continue;
    const setback = inner - z;
    if (setback >= 0 && setback <= SEAT_COUNT * SEAT_RUN + 0.75) {
      return FIELD + SEAT_RISE * Math.min(SEAT_COUNT, 1 + Math.floor(setback / SEAT_RUN));
    }
  }
  return null;
}

export const adminBlocks = [
  [-14.58, 14.58, -32.38, -0.05],
  ...wingData.map(({x, z, w, d}) => [x - w / 2, x + w / 2, z - d / 2, z + d / 2]),
  [-27.30, -14.50, -41.30, -33.20],
  [14.50, 27.62, -41.30, -33.20],
  ...towers.map(({x, z, w}) => [x - w / 2, x + w / 2, z - 2.61, z + 2.61]),
  [-4.60, 5.25, 1.95, 2.12],
  [-13.98, 12.44, 19.70, 19.96],
  [-3.96, 2.80, 26.00, 26.26],
];

export const standRoutes=[
  [[10.41,33.35],[10.41,30.44],[6.98,28.83],[5.32,28.60],[3.17,26.20],[3.42,22.55],[3.84,22.23],[13.86,22.34],[13.61,18.45]],
  [[-11.57,33.35],[-11.57,30.44],[-8.14,28.83],[-6.48,28.6],[-4.33,26.20],[-4.39,22.63],[-4.96,22.14],[-15.46,22.02],[-15.12,18.45]]
];
export const adminLevels = Object.freeze({terrace: 0, road: ROAD, upper: UPPER, middle: MIDDLE, field: FIELD});

function paintTexture(w, h, paint) {
  return !globalThis.document && !globalThis.OffscreenCanvas ? null : canvasTexture(w, h, paint);
}

function roofTiles(tone, seed) {
  return paintTexture(256, 256, (ctx, w, h) => {
    const rng = lcg(seed);
    const brightness = Array.from({length: 64}, () => rng() * 16 - 8);
    const pixel = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x % 32) / 32, row = (y % 32) / 32;
        const curve = Math.sin(PI * u);
        const l = brightness[(y >> 5) * 8 + (x >> 5)] + (curve - 0.61) * 38
          + Math.pow(Math.max(0, Math.sin(TAU * (u - 0.11))), 6) * 12
          + (rng() - 0.5) * 10 - Math.max(0, 1 - row * 16) * 16;
        const i = (x + y * w) * 4;
        for (let k = 0; k < 3; k++) pixel.data[i + k] = tone[k] + l;
        pixel.data[i + 3] = 255;
      }
    }
    ctx.putImageData(pixel, 0, 0);
  });
}

function rubbleTexture() {
  return paintTexture(512, 512, (ctx, w, h) => {
    const rand = lcg(871);
    ctx.fillStyle = '#827365';
    ctx.fillRect(0, 0, w, h);
    for (let row = -1; row < 18; row++) {
      let x = -(rand() * 25);
      while (x < w + 45) {
        const span = 17 + rand() * 36;
        const y = row * (h / 17) + rand() * 8;
        const stoneHeight = 14 + rand() * 16;
        const colors = ['#675147', '#81665a', '#9c7969', '#8d6b5a', '#997f72', '#725d53', '#a38d7b', '#89695c'];
        ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
        ctx.strokeStyle = rand() > 0.4 ? '#a19085' : '#6f6055';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 1, y + 4);
        ctx.lineTo(x + span * 0.20, y + rngJitter(rand, 4));
        ctx.lineTo(x + span * 0.72, y + rngJitter(rand, 5));
        ctx.lineTo(x + span - 2, y + stoneHeight * 0.31);
        ctx.lineTo(x + span * 0.84, y + stoneHeight);
        ctx.lineTo(x + span * 0.40, y + stoneHeight * 0.93);
        ctx.lineTo(x + 2, y + stoneHeight * 0.73);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        x += span;
      }
    }
    const grain = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < grain.data.length; i += 4) {
      const d = (rand() - 0.52) * 32;
      for (let k = 0; k < 3; k++) grain.data[i + k] += d;
    }
    ctx.putImageData(grain, 0, 0);
  });
}

function rngJitter(rand, n) { return (rand() - 0.5) * n * 2; }

function domeTexture() {
  return paintTexture(512, 256, (ctx, w, h) => {
    const rand = lcg(329);
    const image = ctx.createImageData(w, h);
    const variations = Array.from({length: 24 * 14}, () => 14 * (rand() - 0.5));
    for (let y = 0; y < h; y++) {
      const course = y / h * 14;
      const row = Math.floor(course);
      for (let x = 0; x < w; x++) {
        const tx = (x + (row % 2) * w / 48) % w / w * 24;
        const mortar = course % 1 < 0.050 || tx % 1 < 0.039;
        const b = 120 + y / h * 17 + variations[row * 24 + Math.floor(tx)]
          + (rand() - 0.5) * 19 + (mortar ? -16 : 0);
        const i = (y * w + x) * 4;
        image.data.set([b, b + 2, b + 4, 255], i);
      }
    }
    ctx.putImageData(image, 0, 0);
  });
}

function materials(grain) {
  const stone = (color, roughness = 0.85) => {
    const m = std(color, {map: grain ?? null, roughness, bumpMap: grain ?? null, bumpScale: 0.019});
    m.userData.metric = 0.88;
    return m;
  };
  const ceramic = (color, tone, seed, roughness) => {
    const map = roofTiles(tone, seed);
    return std(map ? 0xffffff : color, {map, bumpMap: map, bumpScale: 0.026, roughness});
  };
  const rubble = rubbleTexture();
  const rock = std(rubble ? 0xffffff : 0x8e7366, {map: rubble, bumpMap: rubble, bumpScale: 0.06, roughness: 0.94});
  rock.userData.metric = 1 / 3.2;
  const domeMap = domeTexture();
  const glass = [0x415761, 0x506777, 0x344554, 0x607c8b, 0x344854, 0x667777, 0x536870]
    .map(color => std(color, {roughness: 0.29, metalness: 0.22}));
  return {
    wall: stone(0xc6c1b2), foundation: stone(0xb8b1a6), trim: stone(0xd4cbbc),
    ivory: stone(0xdbd2bf), soffit: stone(0xa49b8b), slate: stone(0x9b9a97),
    ledge: stone(0xc1baaa), tread: stone(0xc6c0b3), warmTread: stone(0xc3b6a8),
    shadow: std(0x4c4640), gutter: std(0x414c53, {roughness: 0.51, metalness: 0.34}),
    eaves: std(0x5b5d55, {roughness: 0.87}),
    opening: std(0x20272a), grille: std(0x6b7274, {roughness: 0.62, metalness: 0.18}),
    sash: std(0xa09d8f, {roughness: 0.69}), wood: std(0x6a342f), woodDark: std(0x4c2925),
    name: std(0x9c201c, {roughness: 0.71}), glass, rock,
    dome: std(domeMap ? 0xffffff : 0x777777, {map: domeMap, bumpMap: domeMap, bumpScale: 0.03, roughness: 0.83}),
    lapis: ceramic(0x2b3b68, [49, 64, 109], 811, 0.36),
    aqua: ceramic(0x3a8790, [61, 129, 138], 964, 0.38),
    glassRoof: ceramic(0x78969e, [124, 151, 160], 421, 0.27),
    panels: std(0x758b91, {roughness: 0.30, metalness: 0.27}),
    metal: std(0x424449, {roughness: 0.47, metalness: 0.38}),
    opal: std(0xe9e1c9, {roughness: 0.44}),
  };
}

function solid(parent, mat, x, y, z, w, h, d, bevel = 0) {
  const part = box(parent, mat, x, y, z, w, h, d, bevel >= 0.022 ? bevel : 0);
  if (mat.userData.metric) stoneUV(part.geometry, mat.userData.metric);
  return part;
}

function line(parent, mat, from, to, radius, sides = 7) {
  const a = new T.Vector3(...from);
  const b = new T.Vector3(...to);
  const direction = b.clone().sub(a);
  const middle = a.lerp(b, 0.5);
  const part = cyl(parent, mat, middle.x, middle.y, middle.z, radius, direction.length(), sides);
  part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
  return part;
}

function turn(parent, mat, x, y, z, pairs, segments) {
  const geometry = new T.LatheGeometry(pairs.map(([radius, h]) => new T.Vector2(radius, h)), segments);
  geometry.clearGroups();
  return mesh(parent, geometry, mat, x, y, z);
}

function panel(parent, mat, w, h, x, y, z) {
  return mesh(parent, new T.PlaneGeometry(w, h), mat, x, y, z, false);
}

function polygon(parent, mat, positions) {
  const vertices = positions.flat();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(positions.flatMap(([x, y, z]) => [x + z, y + z]), 2));
  geometry.computeVertexNormals();
  if (mat.userData.metric) stoneUV(geometry, mat.userData.metric);
  return mesh(parent, geometry, mat);
}

function chamfered(level, zc) {
  const [y, w, d, c] = level;
  const x = w / 2, z = d / 2;
  return [[-x+c,y,zc+z], [x-c,y,zc+z], [x,y,zc+z-c], [x,y,zc-z+c],
    [x-c,y,zc-z], [-x+c,y,zc-z], [-x,y,zc-z+c], [-x,y,zc+z-c]];
}

function stoneLoft(parent, mat, zc, levels, {cutOnly = false, cap = true} = {}) {
  const rings = levels.map(level => chamfered(level, zc));
  const points = [];
  for (let j = 1; j < rings.length; j++) {
    const lower = rings[j - 1], upper = rings[j];
    for (let k = cutOnly ? 1 : 0; k < 8; k += cutOnly ? 2 : 1) {
      const n = (k + 1) % 8;
      points.push(lower[k], lower[n], upper[n], lower[k], upper[n], upper[k]);
    }
  }
  if (cap) {
    const ring = rings.at(-1);
    for (let j = 1; j < ring.length - 1; j++) points.push(ring[0], ring[j], ring[j + 1]);
  }
  return polygon(parent, mat, points);
}

function wallSection(parent, mat, w, from, to, bays) {
  const sorted = [...new Set([from, to, ...bays.flatMap(bay => [bay.bottom, bay.top])])].sort((a, b) => a - b);
  const cutouts = [...bays].sort((a, b) => a.x - b.x);
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1], b = sorted[i];
    if (b - a < 0.003) continue;
    let left = -w / 2;
    const wall = (start, end) => {
      if (end > start) solid(parent, mat, (start + end) / 2, (a + b) / 2, -0.185, end - start, b - a, 0.37);
    };
    for (const bay of cutouts) {
      if (bay.bottom > a + 0.001 || bay.top < b - 0.001) continue;
      wall(left, bay.x - bay.width / 2);
      left = bay.x + bay.width / 2;
    }
    wall(left, w * 0.5);
  }
}

function windowOpening(parent, m, {x, width, bottom, top}, {across = 3, rows = 3, low = false} = {}) {
  const h = top - bottom;
  const center = (top + bottom) / 2;
  panel(parent, m.opening, width, h, x, center, -0.157);
  for (const sign of [-1, 1]) {
    solid(parent, m.trim, x + sign * (width / 2 - 0.08), center, 0.012, 0.17, h + 0.10, 0.24);
  }
  solid(parent, m.slate, x, top + 0.060, 0.095, width + 0.39, 0.158, 0.37, 0.024);
  solid(parent, m.ledge, x, bottom - 0.050, 0.055, width + 0.19, 0.135, 0.31, 0.020);
  const inset = width * 0.035 + 0.104;
  const hw = width - 2 * inset;
  const rh = (h - 0.33) / rows;
  const cw = hw / across;
  const subdivX = low ? 1 : 3;
  const subdivY = low ? 1 : across > 1 ? 4 : 3;
  for (let row = 0; row < rows; row++) {
    const yy = bottom + 0.16 + (row + 0.5) * rh;
    for (let col = 0; col < across; col++) {
      const xx = x - hw / 2 + (col + 0.5) * cw;
      const cellW = (cw - 0.09) / subdivX;
      const cellH = (rh - 0.086) / subdivY;
      for (let i = 0; i < subdivX; i++) {
        for (let j = 0; j < subdivY; j++) {
          const tone = ((row * 11 + col * 3 + j * 5 + i + Math.floor(x * x * 0.31)) % 23);
          const mat = m.glass[tone < 8 ? 0 : tone < 14 ? 2 : tone % m.glass.length];
          panel(parent, mat, cellW - 0.017, cellH - 0.021,
            xx + (i + 0.5 - subdivX / 2) * cellW,
            yy + (j + 0.5 - subdivY / 2) * cellH, -0.110);
        }
      }
      for (let i = 1; i < subdivX; i++) {
        solid(parent, m.grille, xx + (i - subdivX / 2) * cellW, yy, -0.10, 0.029, rh, 0.035);
      }
      for (let i = 1; i < subdivY; i++) {
        solid(parent, m.grille, xx, yy + (i - subdivY / 2) * cellH, -0.100, cw, 0.03, 0.035);
      }
      solid(parent, m.sash, xx + cw * 0.5 - 0.03, yy, -0.050, 0.075, rh, 0.089);
    }
    if (row < rows - 1) solid(parent, m.trim, x, yy + rh / 2, 0.065, hw + 0.12, 0.11, 0.21);
  }
  solid(parent, m.sash, x - hw / 2 + 0.009, center, -0.048, 0.067, h, 0.088);
  for (let col = 1; col < across; col++) {
    const xx = x - hw / 2 + col * cw;
    solid(parent, m.foundation, xx, center, 0.063, 0.194, h + 0.104, 0.25);
    solid(parent, m.trim, xx, center, 0.205, 0.058, h + 0.14, 0.043);
  }
}

function makeName(parent, m, y, z) {
  const geometryPaths = inscription.map(([contour, ...holes]) => {
    const trace = (target, path) => {
      target.moveTo(path[0] * 4.42, path[1] * 3.95);
      for (let i = 2; i < path.length; i += 2) target.lineTo(path[i] * 4.42, path[i + 1] * 3.95);
      target.closePath();
      return target;
    };
    const shape = trace(new T.Shape(), contour);
    for (const hole of holes) shape.holes.push(trace(new T.Path(), hole));
    return shape;
  });
  const geometry = new T.ExtrudeGeometry(geometryPaths, {depth: 0.043, bevelEnabled: false, curveSegments: 1});
  geometry.clearGroups();
  mesh(parent, geometry, m.name, 0, y, z);
}

function vestibule(parent, m, low) {
  const yDoor = 1.46;
  solid(parent, m.opening, 0, 3.25, -0.24, 4.66, 6.38, 0.20);
  for (const x of [-2.22, 2.22]) {
    solid(parent, m.trim, x, 3.92, 0.093, 0.42, 7.64, 0.54, 0.039);
    solid(parent, m.ivory, x, 0.32, 0.09, 0.65, 0.42, 0.60, 0.029);
    solid(parent, m.ledge, x, 7.35, 0.19, 0.53, 0.214, 0.44);
    solid(parent, m.woodDark, x * 0.655, yDoor, -0.103, 0.62, 2.31, 0.18);
    solid(parent, m.wood, x * 0.655, yDoor - 0.39, 0.004, 0.50, 1.27, 0.093);
    panel(parent, m.glass[0], 0.46, 0.56, x * 0.655, yDoor + 0.59, 0.066);
  }
  solid(parent, m.ledge, 0, 0.155, 0.32, 4.80, 0.31, 1.11, 0.024);
  solid(parent, m.slate, 0, 0.083, 0.79, 4.91, 0.165, 0.34, 0.022);
  solid(parent, m.trim, 0, 2.79, 0.153, 4.00, 0.156, 0.43);
  panel(parent, m.glass[2], 3.82, 3.28, 0, 4.56, -0.103);
  solid(parent, m.foundation, 0, 4.56, 0.004, 3.94, 0.115, 0.18);
  for (const yy of [3.00, 6.12]) solid(parent, m.trim, 0, yy, 0.082, 4.22, 0.13, 0.31);
  if (!low) {
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.60;
      for (const base of [3.75, 5.39]) {
        const corners = [[x,base-0.48], [x+0.255,base-0.21], [x+0.255,base+0.21],
          [x,base+0.48], [x-0.255,base+0.21], [x-0.255,base-0.21]];
        for (let j = 0; j < corners.length; j++) {
          line(parent, m.grille, [...corners[j], -0.039], [...corners[(j + 1) % corners.length], -0.039], 0.026, 4);
        }
      }
    }
  }
  solid(parent, m.foundation, 0, 7.17, 0.128, 6.18, 0.30, 0.55, 0.034);
  solid(parent, m.trim, 0, 8.22, 0.142, 5.95, 1.80, 0.34, 0.035);
  solid(parent, m.ivory, 0, 8.22, 0.327, 5.66, 1.53, 0.044, 0.014);
  solid(parent, m.ledge, 0, 9.19, 0.032, 6.25, 0.16, 0.57);
  makeName(parent, m, 8.20, 0.354);
}

function mainWalls(parent, m, low) {
  const z = -DEPTH / 2;
  const cut = 0.94;
  const wallTop = 11.57;
  const faceWidth = WIDTH - 2 * cut;
  solid(parent, m.foundation, 0, 5.31, z, WIDTH - 0.92, 11.61, DEPTH - 0.90);
  stoneLoft(parent, m.wall, z, [[-0.30, WIDTH, DEPTH, cut], [wallTop, WIDTH, DEPTH, cut]], {cutOnly: true, cap: false});
  const frontal = [
    {x: -6.40, width: 6.27, bottom: 0.81, top: 10.04},
    {x: 0, width: 4.70, bottom: 0.08, top: 6.39},
    {x: 6.40, width: 6.27, bottom: 0.81, top: 10.04},
  ];
  const front = group(parent);
  wallSection(front, m.wall, faceWidth, -0.29, wallTop, frontal);
  for (const bay of [frontal[0], frontal[2]]) windowOpening(front, m, bay, {low});
  vestibule(front, m, low);
  for (const x of [-6.40, 6.40]) {
    solid(front, m.foundation, x, 0.425, 0.17, 6.56, 0.78, 0.62, 0.030);
    solid(front, m.ledge, x, 0.83, 0.19, 6.48, 0.11, 0.52, 0.019);
  }
  const back = group(parent, 0, 0, -DEPTH);
  back.rotation.y = PI;
  const sides = [
    {side: back, w: faceWidth, windows: [-8.73, 0, 8.73]},
    {side: group(parent, -WIDTH / 2, 0, z), turn: -PI / 2, w: DEPTH - 2 * cut, windows: [-9.34, 0, 9.34]},
    {side: group(parent, WIDTH / 2, 0, z), turn: PI / 2, w: DEPTH - 2 * cut, windows: [-9.34, 0, 9.34]},
  ];
  for (const {side, turn: yaw, w, windows} of sides) {
    if (yaw !== undefined) side.rotation.y = yaw;
    const bays = windows.map(x => ({x, width: 5.01, bottom: 1.10, top: 9.93}));
    wallSection(side, m.wall, w, -0.29, wallTop, bays);
    for (const bay of bays) windowOpening(side, m, bay, {across: 3, rows: 3, low});
  }
  for (const side of [front, ...sides.map(s => s.side)]) {
    const w = side === front || side === back ? faceWidth : DEPTH - 2 * cut;
    // Lime-stone base, faint panel joints and the overhanging weather course.
    const blankRanges = side === front ? [[-w / 2, -9.55], [9.55, w / 2]]
      : [[-w / 2, -11.95], [11.95, w / 2]];
    for (const [a, b] of blankRanges) {
      solid(side, m.foundation, (a + b) / 2, 0.43, 0.061, b - a, 1.22, 0.13);
      solid(side, m.ledge, (a + b) / 2, 1.02, 0.073, b - a, 0.14, 0.17);
      if (!low) {
        for (const yy of [3.43, 7.65]) solid(side, m.foundation, (a + b) / 2, yy, 0.006, b - a, 0.024, 0.018);
      }
    }
    solid(side, m.foundation, 0, 11.41, 0.026, w, 0.36, 0.13);
  }
  stoneLoft(parent, m.foundation, z, [
    [11.53, 29.26, 32.43, 0.94], [11.64, 29.27, 32.43, 0.94],
    [12.46, 28.31, 31.40, 0.87], [13.25, 28.27, 31.35, 0.83],
  ]);
  stoneLoft(parent, m.trim, z, [
    [13.03, 28.35, 31.42, 0.82], [13.13, 28.67, 31.74, 0.84],
    [13.34, 28.75, 31.82, 0.85], [13.45, 28.42, 31.55, 0.85],
  ]);
}

function postsAlong(parent, m, a, b, h, pitch = 1.75, low = false, stone = true) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const span = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(span / pitch));
  const post = stone ? m.trim : m.grille;
  const rail = stone ? m.ledge : m.grille;
  const foot = stone ? 0.196 : 0.045;
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const xx = a[0] + f * dx, yy = a[1] + f * dy, zz = a[2] + f * dz;
    solid(parent, post, xx, yy + h / 2, zz, foot, h, foot, stone && !low ? 0.017 : 0);
    if (stone && !low) {
      solid(parent, m.ivory, xx, yy + h - 0.025, zz, foot + 0.057, 0.101, foot + 0.057, 0.017);
      solid(parent, m.foundation, xx, yy + 0.049, zz, foot + 0.068, 0.106, foot + 0.068, 0.014);
    }
  }
  const railLevels = low ? [h - 0.19] : [0.25, h - 0.19];
  for (const y of railLevels) {
    line(parent, rail, [a[0],a[1] + y,a[2]], [b[0],b[1] + y,b[2]], stone ? 0.073 : 0.025, stone ? 4 : 6);
  }
}

function roofGallery(parent, m, low) {
  const z = -DEPTH / 2;
  solid(parent, m.opening, 0, 14.24, z, 26.17, 1.67, 29.32);
  const perimeter = chamfered([13.44, 27.95, 31.06, 1.0], z);
  for (let k = 0; k < perimeter.length; k++) {
    const a = perimeter[k], b = perimeter[(k + 1) % perimeter.length];
    postsAlong(parent, m, a, b, 1.17, 2.24, low);
    if (k % 2) continue;
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2.27);
    for (let i = 1; i < n; i++) {
      const x = mix(a[0], b[0], i / n);
      const zz = mix(a[2], b[2], i / n);
      solid(parent, m.soffit, x, 14.56, zz, 0.21, 1.43, 0.29);
    }
  }
  stoneLoft(parent, m.soffit, z, [
    [15.19, 28.77, 31.8, 0.96], [15.32, 29.11, 32.14, 0.95], [15.43, 29.33, 32.36, 0.90],
  ]);
}

function roofPoint(config, side, u, t) {
  const {ox = 0, oz, y, outX, outZ, inX, inZ, rise, lift} = config;
  const x = mix(outX, inX, t);
  const z = mix(outZ, inZ, t);
  const h = y + rise * (t * 0.77 + 0.23 * t * t)
    + lift * Math.pow(Math.abs(u), 5) * (1 - t) * (1 - t);
  if (side === 0) return [ox + u * x, h, oz + z];
  if (side === 1) return [ox + x, h, oz - u * z];
  if (side === 2) return [ox - u * x, h, oz - z];
  return [ox - x, h, oz + u * z];
}

function surf(parent, mat, positionAt, nu, nv, uScale, vScale) {
  const vertices = [], uv = [], index = [];
  for (let i = 0; i <= nv; i++) {
    for (let j = 0; j <= nu; j++) {
      vertices.push(...positionAt(j / nu, i / nv));
      uv.push(j / nu * uScale, i / nv * vScale);
      if (i === nv || j === nu) continue;
      const a = i * (nu + 1) + j;
      const b = a + nu + 1;
      index.push(a, a+1, b+1, a, b+1, b);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return mesh(parent, geo, mat);
}

function roofCurve(parent, mat, points, r, low) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  const geo = new T.TubeGeometry(curve, low ? points.length + 2 : points.length * 3, r, low ? 4 : 6, false);
  return mesh(parent, geo, mat);
}

function roofUnderside(parent, m, at, detail) {
  surf(parent, m.eaves, (u, t) => {
    const [x,y,z] = at(1-u,t);
    return [x,y-0.106,z];
  }, detail, 4, 1, 1);
  const hem = [];
  for (let i = 1; i <= detail; i++) {
    const a = at((i - 1) / detail, 0), b = at(i / detail, 0);
    const c = [a[0],a[1]-0.106,a[2]], d = [b[0],b[1]-0.106,b[2]];
    hem.push(a,c,d, a,d,b);
  }
  polygon(parent, m.eaves, hem);
}

function hip(parent, m, material, config, low, ribs = 0, addTrim = true) {
  for (let side = 0; side < 4; side++) {
    const w = side % 2 ? config.outZ : config.outX;
    const at = (u,t) => roofPoint(config, side, 2 * u - 1, t);
    surf(parent, material, at,
      low ? 9 : 28, low ? 5 : 12, w * 2 / 2.10, Math.hypot(config.outX - config.inX, config.rise) / 3.02);
    roofUnderside(parent, m, at, low ? 8 : 14);
    if (addTrim) {
      const eave = Array.from({length: 9}, (_, i) => roofPoint(config, side, i / 4 - 1, 0));
      roofCurve(parent, m.gutter, eave, 0.086, low);
      const ridge = Array.from({length: 6}, (_, i) => {
        const [x, y, z] = roofPoint(config, side, 1, i / 5);
        return [x, y + 0.131, z];
      });
      roofCurve(parent, m.ivory, ridge, 0.143, low);
      if (!low) {
        for (const t of [0.11, 0.40]) {
          const [x, y, z] = roofPoint(config, side, 1, t);
          solid(parent, m.trim, x, y + 0.19, z, 0.36, 0.32, 0.31, 0.05);
        }
      }
    }
    for (let k = 1; k <= ribs; k++) {
      const u = k / (ribs + 1) * 2 - 1;
      const path = Array.from({length: 6}, (_, i) => {
        const [x, y, z] = roofPoint(config, side, u, i / 5);
        return [x, y + 0.071, z];
      });
      roofCurve(parent, m.ledge, path, low ? 0.057 : 0.071, low);
    }
  }
}

function highRoof(parent, m, low) {
  const z = -DEPTH / 2;
  const lower = {oz:z,y:15.45,outX:16.09,outZ:17.46,inX:8.59,inZ:9.50,rise:3.67,lift:0.73};
  hip(parent, m, m.lapis, lower, low, low ? 4 : 7);
  const upper = {oz:z,y:18.99,outX:9.10,outZ:10.35,inX:0.73,inZ:0.77,rise:4.21,lift:0.54};
  hip(parent, m, m.glassRoof, upper, low, low ? 3 : 5);
  if (!low) {
    for (let side = 0; side < 4; side++) {
      for (const t of [0.20, 0.39, 0.57, 0.72, 0.87]) {
        const points = Array.from({length: 7}, (_, i) => {
          const [x, y, cz] = roofPoint(upper, side, i / 3 - 1, t);
          return [x, y + 0.037, cz];
        });
        roofCurve(parent, m.panels, points, 0.037, low);
      }
      const [x,y,zp] = roofPoint(lower, side, 1, 0.027);
      const xx = x * 0.958;
      const zz = z + (zp - z) * 0.958;
      turn(parent, m.ledge, xx, y - 0.58, zz, [[0,0.22], [0.27,0.13], [0.43,0.20],
        [0.51,0.33], [0.45,0.37], [0.31,0.31]], 20);
      line(parent, m.ledge, [xx,y-0.47,zz], [x,y+0.05,zp], 0.072, 6);
    }
  }
  stoneLoft(parent, m.panels, z, [[23.13, 1.65, 1.72, 0.04], [23.33, 1.58, 1.62, 0.04], [23.48, 1.36, 1.40, 0.05]]);
  turn(parent, m.panels, 0, 23.42, z, [
    [0.75,0], [0.75,0.16], [0.63,0.24], [0.66,0.32], [0.66,0.39], [0.54,0.48],
    [0.57,0.56], [0.56,0.63], [0.45,0.71], [0.47,0.80], [0.42,0.90],
    [0.34,1.05], [0.24,1.12], [0,1.18],
  ], low ? 16 : 32);
}

function annexDoor(parent, m, low) {
  solid(parent, m.ledge, 0, 0.66, 0.18, 2.66, 1.29, 0.58, 0.022);
  panel(parent, m.opening, 2.01, 4.54, 0, 3.01, 0.026);
  solid(parent, m.foundation, 0, 5.20, 0.18, 2.59, 0.206, 0.36);
  for (const x of [-1.06, 1.06]) solid(parent, m.trim, x, 3.0, 0.075, 0.22, 4.31, 0.27);
  for (const x of [-0.45, 0.45]) {
    solid(parent, m.woodDark, x, 2.45, 0.053, 0.89, 3.34, 0.058);
    solid(parent, m.wood, x, 1.75, 0.089, 0.75, 1.72, 0.072);
    solid(parent, m.wood, x, 3.40, 0.087, 0.75, 1.42, 0.073);
    panel(parent, m.glass[0], 0.57, 1.07, x, 3.31, 0.131);
    if (!low) {
      for (const dy of [-0.24, 0.02, 0.29]) solid(parent, m.woodDark, x, 3.31 + dy, 0.143, 0.58, 0.049, 0.041);
      solid(parent, m.woodDark, x, 3.31, 0.141, 0.047, 1.09, 0.038);
    }
  }
  solid(parent, m.wood, 0, 4.23, 0.082, 1.89, 0.14, 0.149);
  panel(parent, m.glass[2], 1.77, 0.76, 0, 4.63, 0.089);
  solid(parent, m.wood, 0, 4.63, 0.102, 1.84, 0.078, 0.083);
  solid(parent, m.wood, 0, 4.63, 0.101, 0.074, 0.89, 0.082);
  for (let i = 0; i < 5; i++) {
    const h = (5 - i) * 0.152;
    solid(parent, m.tread, 0, h / 2, 0.46 + i * 0.29, 2.65, h, 0.301);
  }
}

function gabledRoof(parent, m, w, d, y, low) {
  const x0 = w / 2 + 0.93, z0 = d / 2 + 1.0;
  const x1 = x0 * 0.58, z1 = z0 - 3.12;
  hip(parent, m, m.aqua, {oz:0,y,outX:x0,outZ:z0,inX:x1,inZ:z1,rise:1.66,lift:0.46}, low);
  const shoulder = y + 1.66;
  const peak = shoulder + 2.19;
  for (const side of [-1, 1]) {
    const position = (u, t) => [
      side * (1 - t) * x1,
      mix(shoulder, peak, t) + 0.25 * Math.pow(Math.abs(2 * u - 1), 8) * t,
      side * (1 - 2 * u) * z1,
    ];
    surf(parent, m.aqua, position, low ? 7 : 16, low ? 4 : 9, z1 * 2 / 2.1, 2.65);
    roofUnderside(parent, m, position, low ? 6 : 10);
  }
  roofCurve(parent, m.ivory, [[0,peak+0.30,-z1],[0,peak+0.07,-z1*0.82],[0,peak+0.02,0],
    [0,peak+0.07,z1*0.82],[0,peak+0.30,z1]], 0.146, low);
  for (const sign of [-1, 1]) {
    const end = group(parent);
    if (sign < 0) end.rotation.y = PI;
    const zz = z1 + 0.012;
    polygon(end, m.soffit, [[-x1,shoulder,zz], [x1,shoulder,zz], [0,peak+0.15,zz]]);
    solid(end, m.ledge, 0, shoulder + 0.11, zz + 0.034, 2 * x1, 0.14, 0.17);
    if (!low) {
      for (let i = -6; i <= 6; i++) {
        const x = i * (x1 / 7);
        const h = (peak - shoulder - 0.24) * (1 - Math.abs(x / x1));
        solid(end, m.gutter, x, shoulder + 0.20 + h / 2, zz + 0.042, 0.096, h, 0.108);
      }
      for (const delta of [0.42, 0.86, 1.27]) {
        const ww = 2 * x1 * (1 - delta / (peak - shoulder));
        solid(end, m.gutter, 0, shoulder + delta, zz + 0.045, ww - 0.16, 0.058, 0.105);
      }
    }
    for (const s of [-1, 1]) {
      roofCurve(end, m.ivory,
        [[s*x1,shoulder+0.32,zz+0.030], [s*x1*0.82,shoulder+0.43,zz],
          [s*x1*0.45,peak-0.68,zz], [0,peak+0.30,zz]], 0.122, low);
      if (!low) solid(end, m.trim, s * (x1 + 0.026), shoulder + 0.23, zz, 0.31, 0.29, 0.38, 0.047);
    }
  }
}

function annex(parent, m, def, low) {
  const {x, y, z, w, d} = def;
  const hall = group(parent, x, y, z);
  solid(hall, m.foundation, 0, 3.14, 0, w - 0.62, 6.82, d - 0.62);
  const faceTop = 6.54;
  const windows = [
    {x: -4.28, width: 1.13, bottom: 1.29, top: 4.47},
    {x: 4.28, width: 1.13, bottom: 1.29, top: 4.47},
  ];
  const front = group(hall, 0, 0, d / 2);
  wallSection(front, m.wall, w, 0.0, faceTop, windows);
  for (const bay of windows) windowOpening(front, m, bay, {across:1, rows:1, low});
  annexDoor(front, m, low);
  const back = group(hall, 0, 0, -d / 2);
  back.rotation.y = PI;
  wallSection(back, m.wall, w, 0.0, faceTop, windows);
  for (const bay of windows) windowOpening(back, m, bay, {across:1, rows:1, low});
  annexDoor(back, m, low);
  for (const sign of [-1, 1]) {
    const side = group(hall, sign * w / 2, 0, 0);
    side.rotation.y = sign * PI / 2;
    const sideWindows = [-7.79, -3.90, 0, 3.90, 7.79].map(cx => ({x:cx,width:1.27,bottom:1.60,top:4.92}));
    wallSection(side, m.wall, d, 0, faceTop, sideWindows);
    for (const bay of sideWindows) windowOpening(side, m, bay, {across:1, rows:2, low});
    for (const xx of [-d * 0.455, -d * 0.273, -d * 0.092, d * 0.092, d * 0.273, d * 0.455]) {
      solid(side, m.trim, xx, 3.24, 0.049, 0.18, 5.6, 0.13);
    }
  }
  stoneLoft(hall, m.foundation, 0, [[-0.39,w+0.17,d+0.17,0.16],[0.68,w+0.18,d+0.18,0.16],
    [0.82,w+0.24,d+0.24,0.18],[0.95,w+0.035,d+0.035,0.13]], {cap:false});
  stoneLoft(hall, m.trim, 0, [[6.12,w+0.02,d+0.02,0.10],[6.31,w+0.19,d+0.18,0.12],
    [6.54,w+0.38,d+0.35,0.15],[6.62,w+0.47,d+0.42,0.14]]);
  gabledRoof(hall, m, w, d, 6.61, low);
}

function coveredLink(parent, m, sign, low) {
  const cx = sign * 21.08;
  const z = -37.25;
  const w = 13.34, d = 8.1;
  solid(parent, m.foundation, cx, 1.13, z, w, 3.56, d);
  solid(parent, m.trim, cx, 3.0, z, w + 0.18, 0.19, d + 0.13);
  solid(parent, m.opening, cx, 3.63, z, w - 0.40, 1.08, d - 0.16);
  solid(parent, m.ledge, cx, 4.22, z, w + 0.19, 0.18, d + 0.22);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const x = cx + (j - 3.5) * 1.71;
      solid(parent, m.trim, x, 3.69, z + side * (d / 2 - 0.041), 0.21, 1.28, 0.34);
    }
  }
  hip(parent, m, m.aqua, {ox:cx,oz:z,y:4.32,outX:w/2+0.52,outZ:d/2+0.52,
    inX:w/2-1.72,inZ:0.16,rise:2.30,lift:0.30}, low);
  roofCurve(parent, m.ivory, [[cx-w/2+1.55,6.78,z],[cx-w/2+2.35,6.67,z],
    [cx+w/2-2.35,6.67,z],[cx+w/2-1.55,6.78,z]], 0.105, low);
}

function tower(parent, m, {x, z, w}, low) {
  const base = ROAD;
  const a = group(parent, x, base, z);
  const d = 5.22;
  const wTop = w - 0.13;
  stoneLoft(a, m.foundation, 0, [[-0.27,w+0.07,d+0.04,0.47],[0.19,w+0.09,d+0.07,0.49],
    [0.43,w,d,0.47],[0.86,w-0.17,d-0.18,0.39],[2.31,w-0.17,d-0.18,0.39],
    [2.56,w-0.05,d-0.05,0.44]], {cap:false});
  stoneLoft(a, m.wall, 0, [[2.29,w-0.10,d-0.11,0.40], [2.61,w+0.03,d+0.12,0.45],
    [2.94,w-0.18,d-0.13,0.42], [3.25,w-0.22,d-0.19,0.39],
    [5.58,w-0.22,d-0.19,0.39], [5.85,w+0.09,d+0.08,0.47]]);
  stoneLoft(a, m.trim, 0, [[5.77,w+0.05,d+0.07,0.43], [5.93,w+0.24,d+0.19,0.48],
    [6.11,w+0.24,d+0.19,0.48], [6.23,wTop,d-0.04,0.46]]);
  const face = group(a, 0, 0, 2.63);
  for (const xx of [-0.32,0.32]) {
    panel(face, m.opening, 0.19, 0.82, xx, 1.05, 0.008);
    solid(face, m.trim, xx, 1.51, 0.042, 0.27, 0.099, 0.121);
  }
  windowOpening(face, m, {x:0,width:1.49,bottom:3.28,top:5.01}, {across:1,rows:1,low});
  panel(face, m.glass[2], 1.16, 1.62, 0, 4.15, 0.011);
  if (!low) {
    for (const xx of [-0.34, 0.0, 0.34]) solid(face, m.grille, xx, 4.12, 0.030, 0.043, 1.6, 0.037);
    for (const yy of [3.87, 4.39]) solid(face, m.grille, 0, yy, 0.033, 1.17, 0.037, 0.036);
    solid(face, m.ivory, 0, 3.13, 0.19, 1.82, 0.18, 0.59, 0.022);
    for (const xx of [-0.79,0.79]) {
      solid(face, m.trim, xx, 3.27, 0.23, 0.12, 0.58, 0.32, 0.022);
      line(face, m.grille, [xx,3.56,0.09], [xx,3.55,0.37], 0.035, 6);
    }
    line(face, m.grille, [-0.79,3.52,0.37], [0.79,3.52,0.37], 0.035, 6);
  }
  const radius = Math.min(2.40, w * 0.405);
  turn(a, m.slate, 0, 6.195, 0, [[0.95,0], [radius+0.13,0], [radius+0.19,0.071],
    [radius+0.16,0.16], [radius+0.03,0.199], [radius,0.255], [radius-0.05,0.28]], low ? 20 : 40);
  const dome = new T.SphereGeometry(radius, low ? 22 : 46, low ? 10 : 22, 0, TAU, 0, PI / 2);
  dome.scale(1, 0.79, 1);
  mesh(a, dome, m.dome, 0, 6.45, 0);
  if (!low) {
    for (const xx of [-w * 0.41, w * 0.41]) {
      for (const zz of [-1.99, 1.99]) {
        const baseDetail = new T.SphereGeometry(0.22, 8, 6);
        baseDetail.scale(1.2, 0.60, 0.86);
        mesh(a, baseDetail, m.trim, xx, 6.25, zz);
      }
    }
  }
}

function stairVector(stair) {
  const {a, b} = stair;
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  return {dx, dz, len, px: dz / len, pz: -dx / len};
}

function stairMesh(parent, m, stair, low, terraced) {
  const {a, b, w, hi, lo, n} = stair;
  const {dx, dz, len, px, pz} = stairVector(stair);
  const tread = terraced ? m.warmTread : m.tread;
  const sideMat = terraced ? m.rock : m.foundation;
  const steps = len / n;
  for (let i = 0; i < n; i++) {
    const y = mix(hi, lo, (i + 1) / n);
    const t = (i + 0.5) / n;
    const x = a[0] + dx * t, z = a[1] + dz * t;
    const footing = terraced ? FIELD - 0.36 : lo - 0.36;
    const tall = y - footing;
    const yaw = Math.atan2(dx, dz);
    solid(parent, sideMat, x, y - tall / 2 - 0.075, z, w - 0.195, tall, steps + 0.006).rotation.y = yaw;
    solid(parent, tread, x, y - 0.049, z, w + 0.052, 0.098, steps + 0.017).rotation.y = yaw;
    if (!low) solid(parent, m.ledge, x + dx / len * steps * 0.46, y - 0.005, z + dz / len * steps * 0.46,
      w - 0.10, 0.027, 0.043).rotation.y = yaw;
  }
  for (const sign of [-1, 1]) {
    const offset = sign * (w / 2 + 0.081);
    const from = [a[0] + px * offset, hi, a[1] + pz * offset];
    const to = [b[0] + px * offset, lo, b[1] + pz * offset];
    line(parent, m.trim, from, to, 0.13, 4);
    postsAlong(parent, m, from, to, terraced ? 0.86 : 0.78, terraced ? 1.65 : 1.67, low);
  }
}

function roomArch(parent, m, {x, z, y, w, h, d, clear, spring, rise, finish, trim}, low) {
  const half = clear / 2;
  const shape = new T.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(-w / 2, h);
  shape.lineTo(w / 2, h);
  shape.lineTo(w / 2, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, spring);
  const count = low ? 10 : 24;
  for (let i = 1; i <= count; i++) {
    const a = i / count * PI;
    shape.lineTo(half * Math.cos(a), spring + rise * Math.sin(a));
  }
  shape.lineTo(-half, 0);
  shape.closePath();
  const geometry = new T.ExtrudeGeometry(shape, {depth:d,bevelEnabled:false,curveSegments:1});
  geometry.clearGroups();
  if (finish.userData.metric) stoneUV(geometry, finish.userData.metric);
  mesh(parent, geometry, finish, x, y, z - d);
  const thickness = trim ? 0.24 : 0.123;
  const ring = [];
  for (let j = 0; j < count; j++) {
    const outer = []
    const inner = []
    for (const i of [j, j + 1]) {
      const a = i / count * PI, c = Math.cos(a), s = Math.sin(a);
      outer.push([x+(half+thickness)*c,y+spring+(rise+thickness)*s,z+0.021]);
      inner.push([x+half*c,y+spring+rise*s,z+0.021]);
    }
    ring.push(inner[0], outer[0], outer[1], inner[0], outer[1], inner[1]);
  }
  polygon(parent, m.ivory, ring);
  for (const sign of [-1, 1]) {
    solid(parent, m.trim, x + sign * (half + thickness * 0.5), y + spring * 0.5, z + 0.004,
      thickness, spring, 0.09);
  }
}

function archedDoor(parent, m, x, y, z, width, spring, rise) {
  const half = width / 2;
  const shape = new T.Shape();
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, spring);
  for (let i = 1; i <= 24; i++) {
    const a = i * PI / 24;
    shape.lineTo(half * Math.cos(a), spring + rise * Math.sin(a));
  }
  shape.closePath();
  mesh(parent, new T.ShapeGeometry(shape), m.wood, x, y, z);
  for (const s of [-1, 0, 1]) {
    const h = spring + rise * Math.sqrt(1 - Math.pow(s * 0.57, 2));
    solid(parent, m.woodDark, x + s * width * 0.285, y + h / 2, z + 0.016, 0.082, h, 0.043);
  }
}

function stoneDeck(parent, finish, d, thickness = 0.36) {
  return solid(parent, finish, (d.x0+d.x1)*0.5, d.y-thickness*0.5, (d.z0+d.z1)*0.5,
    d.x1-d.x0, thickness, d.z1-d.z0);
}

function sphere(parent, mat, x, y, z, scale, low) {
  const geo = new T.SphereGeometry(1, low ? 8 : 12, low ? 6 : 8);
  geo.scale(...scale);
  return mesh(parent, geo, mat, x, y, z);
}

function courtLight(parent, m, x, z, low) {
  turn(parent, m.metal, x, ROAD, z, [[0.15,0],[0.17,0.055],[0.11,0.17],[0.10,0.42],[0.059,0.60]], 10);
  cyl(parent, m.metal, x, ROAD + 1.51, z, 0.052, 2.61, 10, 0.069);
  sphere(parent, m.opal, x, ROAD + 3.06, z, [0.18,0.18,0.18], low);
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    const xx = x + Math.cos(a) * 0.28;
    const zz = z + Math.sin(a) * 0.28;
    line(parent, m.metal, [x,ROAD+2.70,z], [xx,ROAD+2.65,zz], 0.036, 6);
    sphere(parent, m.opal, xx, ROAD+2.81, zz, [0.138,0.138,0.138], low);
  }
}

function entryTerrace(parent, m, low) {
  const terra = place('入口露台与双阶', group(parent));
  stoneDeck(terra, m.tread, decks[0], 0.29);
  stoneDeck(terra, m.tread, decks[1], 0.23);
  solid(terra,m.tread,0.12,ROAD-0.12,0.04,6.47,0.24,4.17);
  // The entrance tunnel is visible between the two flights under the upper terrace.
  roomArch(terra, m, {x:0.16,z:FRONT+0.021,y:ROAD,w:10.90,h:2.8,d:0.48,
    clear:5.86,spring:1.63,rise:0.71,finish:m.foundation}, low);
  solid(terra, m.opening, 0.19, ROAD + 1.07, -1.82, 6.03, 2.08, 0.099);
  solid(terra, m.soffit, 0.12, -0.32, 0.24, 6.77, 0.31, 3.64);
  for (const s of [-1, 1]) {
    solid(terra, m.foundation, s * 3.33 + 0.16, ROAD + 1.19, 0.31, 0.36, 2.38, 3.45);
    solid(terra, m.tread, s * 15.34, -0.19, -8.17, 1.73, 0.38, 17.74);
    postsAlong(terra,m,[s*8.74,0,2.02],[s*14.59,0,2.02],0.87,1.60,low);
    courtLight(terra, m, s * 4.89, 9.30, low);
  }
  postsAlong(terra, m, [-4.92,0,2.03], [5.49,0,2.03], 0.94, 1.86, low);
  for (const stair of stairs.slice(0, 2)) stairMesh(terra, m, stair, low, false);
  if (!low) {
    for (let i = 1; i < 16; i++) {
      const x = (i - 8) * 1.94;
      solid(terra, m.ledge, x, 0.003, 1.06, 0.017, 0.006, 2.03);
    }
  }
}

function arcBand(parent, m, points, near, far, top, bottom) {
  const verts = [];
  for (let i = 1; i < points.length; i++) {
    const [x0,z0] = points[i-1], [x1,z1] = points[i];
    const a = [x0,top,z0-near], b = [x1,top,z1-near];
    const c = [x1,top,z1-far], d = [x0,top,z0-far];
    const q = [x0,bottom,z0-near], r = [x1,bottom,z1-near];
    const s = [x1,bottom,z1-far], t = [x0,bottom,z0-far];
    verts.push(d,a,b, d,b,c, q,r,b, q,b,a, s,t,d, s,d,c);
    if (i === 1) verts.push(t,q,a, t,a,d);
    if (i === points.length - 1) verts.push(r,s,c, r,c,b);
  }
  return polygon(parent, m, verts);
}

function curvedSeats(parent, m, low) {
  const seats = place('两翼弧形石看台', group(parent));
  for (const side of standSides) {
    for (let i = 0; i < SEAT_COUNT; i++) {
      const setback = i * SEAT_RUN;
      const y = FIELD + (i + 1) * SEAT_RISE;
      arcBand(seats, m.foundation, side, setback, setback + SEAT_RUN, y, y - SEAT_RISE - 0.05);
      arcBand(seats, i % 2 ? m.tread : m.ledge, side, setback - 0.036, setback + SEAT_RUN, y + 0.021, y - 0.071);
    }
    const setback = SEAT_COUNT * SEAT_RUN;
    arcBand(seats, m.warmTread, side, setback, setback + 0.75, FIELD + SEAT_COUNT * SEAT_RISE, FIELD + SEAT_COUNT * SEAT_RISE - 0.11);
    const nextY = UPPER - 0.22;
    arcBand(seats, m.rock, side, setback + 0.76, setback + 0.98, nextY, FIELD + SEAT_COUNT * SEAT_RISE - 0.12);
    arcBand(seats, m.tread, side, setback + 0.72, setback + 1.03, nextY + 0.075, nextY - 0.019);
    const fenceY = FIELD + 0.11;
    if (!low) {
      for (let i = 1; i < side.length; i++) {
        const [x0,z0] = side[i-1], [x1,z1] = side[i];
        postsAlong(seats, m, [x0,fenceY,z0+0.22], [x1,fenceY,z1+0.22], 0.84, 2.01, true, false);
      }
    }
  }
}

function flag(parent, m, low) {
  const x = CENTER, z = 19.15, base = ROAD + 0.028;
  turn(parent, m.ledge, x, base, z, [[0,0],[0.18,0],[0.18,0.057],[0.125,0.09],[0.10,0.185]], 12);
  cyl(parent, m.grille, x, base + 4.65, z, 0.035, 9.30, 12, 0.060);
  sphere(parent, m.grille, x, base + 9.33, z, [0.071,0.071,0.071], true);
  const flagMap = canvasTexture(384,256,(ctx,w,h)=>{
    ctx.scale(w/30,h/20);ctx.fillStyle='#e21f22';ctx.fillRect(0,0,30,20);
    const star=(x,y,r,a)=>{
      ctx.beginPath();
      for(let i=0;i<10;i++){
        const angle=a+Math.PI*i/5,radius=i%2===0?r:r*.382;
        ctx.lineTo(x+radius*Math.cos(angle),y+radius*Math.sin(angle))
      }
      ctx.closePath();ctx.fillStyle='#ffdc21';ctx.fill()
    };
    star(5,5,3,-PI*.5);
    for(const [a,b] of [[10,2],[12,4],[12,7],[10,9]])star(a,b,1,Math.atan2(5-b,5-a))
  });
  const cloth = new T.MeshStandardMaterial({map:flagMap,color:0xffffff,roughness:0.89,side:T.DoubleSide,emissive:0xffffff,emissiveMap:flagMap,emissiveIntensity:.19});
  const drape = (u, v) => [x + 0.04 + u * 1.96, base + 9.01 - (1-v) * 1.31 - 0.132*u*u,
    z + 0.12 * Math.sin(u * PI * 1.65) * Math.sin(v * PI * 0.70 + 0.45)];
  surf(parent, cloth, drape, 15, 6, 1, 1);
}

function southStand(parent, m, low) {
  const core = place('九一二操场南看台主阶', group(parent));
  const upperWall = {x0:-16.5,x1:15.2,z0:19.78,z1:20.36,y:ROAD};
  stoneDeck(core, m.rock, upperWall, ROAD - FIELD + 0.29);
  solid(core, m.trim, CENTER - 0.08, ROAD - 0.048, 20.06, 31.70, 0.115, 0.71);
  postsAlong(core, m, [-13.96,ROAD,19.83],[12.43,ROAD,19.91],0.91,2.02,low);
  for (const d of decks.slice(2, 7)) {
    stoneDeck(core, m.warmTread, d, 0.215);
    if (d.y > FIELD) {
      const x = (d.x0+d.x1)*0.5;
      const thickness = d.y - FIELD + 0.15;
      // The centre of the upper landing is an open bridge over the former undercroft.
      if (d.y === UPPER) {
        solid(core,m.rock,d.x0+0.42,d.y-thickness/2,d.z1-0.26,0.86,thickness,0.50);
        solid(core,m.rock,d.x1-0.42,d.y-thickness/2,d.z1-0.26,0.86,thickness,0.50);
      } else {
        solid(core,m.rock,x,d.y-thickness/2,(d.z0+d.z1)*0.5,d.x1-d.x0-0.05,thickness,d.z1-d.z0-0.08);
      }
    }
  }
  stoneDeck(core, m.tread, decks.at(-1), 0.20);
  roomArch(core, m, {x:CENTER,z:26.25,y:FIELD,w:7.02,h:UPPER-FIELD-0.12,d:0.69,
    clear:5.46,spring:1.54,rise:1.04,finish:m.rock,trim:true}, low);
  solid(core,m.soffit,CENTER,FIELD+1.32,25.43,5.59,2.68,0.22);
  archedDoor(core,m,CENTER,FIELD,25.56,5.22,1.53,1.01);
  if (!low) {
    for (const y of [FIELD+0.55,FIELD+1.51]) solid(core,m.woodDark,CENTER,y,25.605,4.66,0.07,0.056);
  }
  postsAlong(core,m,[-3.96,UPPER,26.13],[2.80,UPPER,26.13],0.91,1.51,low);
  for (const stair of stairs.slice(2)) stairMesh(core, m, stair, low, true);
  for (const side of [-1, 1]) {
    const p0 = [CENTER+side*5.82, MIDDLE, 29.98];
    const p1 = [CENTER+side*7.28, MIDDLE, 30.19];
    postsAlong(core,m,p0,p1,0.79,1.2,low);
    const x = CENTER + side * 9.50;
    solid(core,m.tread,x,FIELD-0.097,31.24,2.57,0.197,1.23);
  }
  curvedSeats(parent, m, low);
  flag(parent, m, low);
}

/** Wuhan University's 1936 engineering complex and the south stand of the 9·12 Ground. */
export function makeAdmin({grain, low = false} = {}) {
  const root = new T.Group();
  root.name = '武汉大学行政楼与九一二操场南看台';
  const m = materials(grain);
  const main = place('行政楼主楼', group(root));
  const annexes = place('四座歇山顶附楼', group(root));
  const front = place('双塔与前庭入口', group(root));
  const stand = place('九一二操场南看台', group(root));
  mainWalls(main,m,low);
  roofGallery(main,m,low);
  highRoof(main,m,low);
  for (const wing of wingData) annex(annexes,m,wing,low);
  for (const sign of [-1,1]) coveredLink(annexes,m,sign,low);
  for (const def of towers) tower(front,m,def,low);
  entryTerrace(front,m,low);
  southStand(stand,m,low);
  for (const unit of [main,annexes,front,stand]) flatten(unit);
  root.userData.levels = {...adminLevels};
  root.userData.frontage = {center: CENTER, x0: -44.2, x1: 42.65, edgeZ: 31.55};
  return root;
}
