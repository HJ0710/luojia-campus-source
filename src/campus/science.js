import * as T from 'three';
import { box, canvasTexture, cyl, flatten, group, lcg, mesh, std, v } from '../core.js';

export const SCIENCE_SITES = {
  science: {
    x: 725.23, z: -819.25, yaw: .1385, elevation: 53.4,
    ways: [1444076090, 1444076091, 1444076092, 1444076093, 1444076094, 1444076095, 1444076128, 1444076129],
    surfaceWays: [1444076112, 1444076113, 1444076114, 1444076116],
  },
  humanities: {
    x: 899.51, z: -704.08, yaw: -1.4567, elevation: 50.65,
    ways: [103940632], surfaceWays: [],
  },
};

const scienceBase = [
  [-63.23, -4.98], [-63.2, 14.63], [-16.97, 14.61], [-16.96, 21.15],
  [-10.47, 21.14], [-10.46, 25], [11.23, 24.98], [11.23, 21.04],
  [17.53, 21.04], [17.52, 14.44], [63.37, 14.43], [63.33, -4.89],
  [15.66, -4.87], [15.66, -6.84], [24.18, -6.84], [24.17, -10.26],
  [63.38, -10.3], [63.34, -30.44], [24.16, -30.41], [24.18, -20.19],
  [21.09, -20.19], [21.1, -13.25], [17.28, -13.25], [17.29, -10.23],
  [9.52, -10.22], [9.49, -20.25], [-9.4, -20.26], [-9.38, -10.35],
  [-16.67, -10.35], [-16.68, -13.37], [-20.16, -13.37], [-20.18, -20.27],
  [-23.25, -20.27], [-23.28, -30.59], [-63.25, -30.56], [-63.2, -10.29],
  [-23.33, -10.32], [-23.32, -6.77], [-15.56, -6.78], [-15.56, -5],
];
const scienceCourt = [
  [-20.95, 20.94], [-20.97, 28.42], [-4.42, 28.42], [3.33, 28.54],
  [21.55, 28.67], [21.58, 21.21], [17.53, 21.04], [17.66, 25.07],
  [11.23, 24.98], [-10.46, 25], [-16.8, 24.87], [-16.96, 21.15],
];
const scienceCenter = [
  [-9.4, -20.26], [-9.38, -12.44], [-6.01, -12.44], [-6.01, -6.97],
  [-10.53, -2.48], [-15.99, -2.49], [-16.01, 9.42], [-10.33, 9.44],
  [-5.98, 13.78], [-5.98, 19.43], [5.97, 19.43], [5.96, 14],
  [10.48, 9.52], [15.94, 9.54], [15.97, -2.38], [10.28, -2.4],
  [5.92, -6.74], [5.92, -12.4], [9.51, -12.39], [9.49, -20.25],
];
const humanitiesBase = [
  [-36.67, -6.57], [-36.64, 28.62], [31.74, 28.56], [31.77, -5.99],
  [25.18, -6], [25.16, -25.24], [34.52, -25.25], [34.53, -37.38],
  [10.62, -37.35], [10.62, -29], [-16.12, -28.96], [-16.3, -23.46],
  [-22.65, -23.52], [-22.65, -18.68], [-27.84, -18.67], [-27.85, -6.53],
  [-34.02, -6.56],
];

function contains(outline, x, z) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [x0, z0] = outline[i];
    const [x1, z1] = outline[j];
    if ((z0 > z) !== (z1 > z) && x < x0 + (x1 - x0) * (z - z0) / (z1 - z0)) {
      inside = !inside;
    }
  }
  return inside;
}

const stairFront = 31.19;
const stairDepth = .45;
const stairDrop = .75;
const stairCount = 6;
export function scienceHeightAt(x, z) {
  if (x >= -4.46 && x <= 3.33 && z >= 28.39 && z < stairFront) {
    return -stairDrop + Math.min(stairCount, Math.ceil((stairFront - z) / stairDepth)) * stairDrop / stairCount;
  }
  if (x >= -4.58 && x <= 3.24 && z >= stairFront && z <= 40.2) return -stairDrop;
  if (contains(scienceBase, x, z) || contains(scienceCourt, x, z)) return 0;
  return null;
}

export function humanitiesHeightAt(x, z) {
  if (contains(humanitiesBase, x, z) || (x >= -7.4 && x <= 5.7 && z >= 28.55 && z <= 38.2)) return 0;
  return null;
}

export const scienceBlocks = [
  [-63.24, -23.28, -30.57, -10.31], [24.16, 63.36, -30.42, -10.28],
  [-59.94, -26.57, -.95, 9.82], [26.72, 60.07, -.91, 9.87],
  [-26.57, -18.8, 2.98, 4.37], [18.80, 26.75, 2.88, 4.29],
  [-9.4, 9.49, -20.25, -12.40], [-5.98, 5.92, -12.44, -2.5],
  [-18.36, 18.36, -.5, 7.4], [-16, 15.96, -2.39, 9.5],
  [-10.27, 10.31, 9.5, 12.8], [-5.98, 5.97, 12.8, 19.55],
];

export const humanitiesBlocks = [
  [-36.65, -23.8, -6.52, 28.6], [19.35, 31.75, -6, 28.56],
  [-23.8, 19.35, -17.55, 12.2], [-27.84, 25.18, -18.62, -6.57],
  [-16.12, 25.15, -28.98, -18.62], [10.62, 34.52, -37.37, -25.24],
  ...[-23.3, -12.53, -1.26, 9.46, 18.9].map(x => [x - .48, x + .48, 26.85, 28.18]),
];

function palette(grain) {
  const textured = grain ? { map: grain } : {};
  return {
    base: std(0x858477, textured), paving: std(0xa4a295, textured),
    softGray: std(0xb6b2a0, textured), sandstone: std(0xbdb8a5, textured),
    pale: std(0xd4cbb3, textured), cream: std(0xdad2bc, textured),
    joint: std(0x959285), interior: std(0x55534b), trim: std(0xa8a597, textured),
    glass: std(0x2e3940, { roughness: .45, metalness: .12 }),
    dim: std(0x464b47, { roughness: .55, metalness: .06 }),
    iron: std(0x45423a), wood: std(0x74463c), darkWood: std(0x4f352f),
    tile: std(0x316368, { roughness: .65 }), rib: std(0x50848a, { roughness: .66 }),
    tileMuted: std(0x4a4a48), tileMutedRib: std(0x5a5851),
    humanTile: std(0x344b49), humanRib: std(0x435c58), walk: std(0xb4b1a5),
  };
}

function polygon(parent, outline, top, bottom, material) {
  const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z)));
  const geo = new T.ExtrudeGeometry(shape, { depth: top - bottom, steps: 1, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bottom, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, .52 * uv.getX(i), .52 * uv.getY(i));
  return mesh(parent, geo, material);
}

function slab(parent, m, x, z, xSize, zSize, top, thickness) {
  return box(parent, m, x, top - thickness / 2, z, xSize, thickness, zSize);
}

function slopePatch(parent, pts, material) {
  const geom = new T.BufferGeometry();
  const [a, b, c, d] = pts;
  geom.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  geom.computeVertexNormals();
  mesh(parent, geom, material);
}

function rail(parent, a, b, width, depth, material) {
  const start = v(...a);
  const end = v(...b);
  const middle = start.clone().lerp(end, .5);
  const axis = end.sub(start);
  const rib = box(parent, material, ...middle.toArray(), width, axis.length(), depth);
  rib.quaternion.setFromUnitVectors(v(0, 1, 0), axis.normalize());
}

function hip(parent, x, z, y, w, d, rise, ridge, tile, ribs, coping, low) {
  const roof = group(parent, x, y, z);
  const a = [-w / 2, 0, d / 2], b = [w / 2, 0, d / 2];
  const c = [w / 2, 0, -d / 2], e = [-w / 2, 0, -d / 2];
  const left = [-ridge / 2, rise, 0], right = [ridge / 2, rise, 0];
  slopePatch(roof, [a, b, right, left], tile);
  slopePatch(roof, [b, c, right, right], tile);
  slopePatch(roof, [c, e, left, right], tile);
  slopePatch(roof, [e, a, left, left], tile);
  const interval = low ? 1.22 : .30;
  for (const face of [[a, b, left, right], [b, c, right, right], [c, e, right, left], [e, a, left, left]]) {
    const length = v(...face[0]).distanceTo(v(...face[1]));
    const count = Math.round(length / interval);
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const base = v(...face[0]).lerp(v(...face[1]), t);
      const top = v(...face[2]).lerp(v(...face[3]), t);
      base.y += .045;
      top.y += .045;
      rail(roof, base.toArray(), top.toArray(), .064, .085, ribs);
    }
  }
  for (const [start, end] of [[a, b], [b, c], [c, e], [e, a], [a, left], [e, left], [b, right], [c, right], [left, right]]) {
    rail(roof, start.map((value, i) => i === 1 ? value + .09 : value),
      end.map((value, i) => i === 1 ? value + .09 : value), .24, .26, coping);
  }
}

function window(parent, m, x, y, z, w, h, options = {}) {
  const { panes = 2, railHeight = 0, aged = true, sill = true, visibleFrame = true, low = false } = options;
  const frame = aged ? m.wood : m.iron;
  if (visibleFrame) box(parent, frame, x, y, z, w + .14, h + .14, .076);
  box(parent, options.dim ? m.dim : m.glass, x, y, z + .044, w, h, .045);
  for (let column = 1; column < panes; column++) {
    box(parent, frame, x - w / 2 + column * w / panes, y, z + .075, low ? .06 : .046, h, .04);
  }
  if (railHeight) box(parent, frame, x, y + h * railHeight, z + .075, w, .055, .04);
  if (sill) box(parent, m.trim, x, y - h / 2 - .10, z + .096, w + .20, .13, .16);
}

function windowsOnEdge(parent, m, from, to) {
  const [x1, z1] = from;
  const [x2, z2] = to;
  const wall = group(parent, (x1 + x2) / 2, 0, (z1 + z2) / 2);
  wall.rotation.y = Math.atan2(z1 - z2, x2 - x1);
  return wall;
}

function scienceWing(parent, m, x, z, rear, low) {
  const w = rear ? 40 : 33.35;
  const d = rear ? 20.20 : 10.78;
  const h = rear ? 13.05 : 10.56;
  const wing = group(parent, x, 0, z);
  box(wing, m.sandstone, 0, (h - .55) / 2, 0, w, h + .55, d);
  slab(wing, m.softGray, 0, 0, w + .30, d + .30, .95, .28);
  slab(wing, m.pale, 0, 0, w + .37, d + .34, h + .11, .60);
  slab(wing, m.trim, 0, 0, w + .52, d + .48, h + .32, .18);

  for (const isFront of [true, false]) {
    const face = group(wing, 0, 0, isFront ? d / 2 + .012 : -d / 2 - .012);
    if (!isFront) face.rotation.y = Math.PI;
    const rows = rear ? [2.66, 6.17, 10.88] : [4.1, 9.26];
    const bays = rear ? 14 : 12;
    const spacing = (w - 5.50) / bays;
    for (const [row, y] of rows.entries()) {
      const top = row === rows.length - 1;
      box(face, m.pale, 0, rear ? y - 1.44 : y - (top ? .83 : 2.52), .045, w, .24, .20);
      for (let i = 0; i < bays; i++) {
        const at = (i - (bays - 1) / 2) * spacing;
        const width = rear ? (top ? 1.66 : 1.35) : (top ? 1.69 : 1.13);
        const height = rear ? (top ? 1.80 : 1.50) : (top ? 1.13 : 3.68);
        window(face, m, at, y, 0, width, height, { panes: top ? 3 : 2, railHeight: -.06, dim: (i + row) % 6 === 0, low });
        if (!rear && !top) box(face, m.pale, at + spacing / 2, 4.35, .16, .46, 5.2, .31);
      }
    }
  }
  for (const sign of [-1, 1]) {
    const wall = group(wing, sign * w / 2, 0, 0);
    wall.rotation.y = sign * Math.PI / 2;
    const bays = rear ? 7 : 3;
    for (let i = 0; i < bays; i++) {
      const x0 = (i - (bays - 1) / 2) * (d - 3.2) / bays;
      window(wall, m, x0, h - 2.25, .03, .99, 1.53, { low });
      if (rear) window(wall, m, x0, 5.4, .03, .96, 1.35, { low });
    }
  }

  if (rear) {
    hip(wing, 0, 0, h + .32, w + 1.05, d + .8, 1.80, w - 15, m.tileMuted, m.tileMutedRib, m.tileMutedRib, low);
    for (const offset of [-.24, .24]) {
      slab(wing, m.softGray, offset * w, -1.2, 1.79, 1.5, h + 2.45, .83);
      slab(wing, m.tileMuted, offset * w, -1.2, 2.05, 1.79, h + 2.58, .14);
    }
  } else {
    hip(wing, 0, 0, h + .32, w + 2.10, d + 2.05, 3.46, w - 7.3, m.tile, m.rib, m.pale, low);
    for (const sign of [-1, 1]) {
      box(wing, m.pale, sign * (w / 2 - .27), 6.85, d / 2 + .17, .74, 7.25, .49);
      slab(wing, m.pale, sign * (w - 7.3) / 2, 0, .45, .43, h + 4.14, .45);
    }
  }
}

function signPlaque(parent, m) {
  if (!globalThis.document && !globalThis.OffscreenCanvas) return;
  const map = canvasTexture(1024, 240, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#ddd1b5');
    gradient.addColorStop(1, '#c7bca4');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ada28c';
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.fillStyle = '#783e37';
    ctx.font = 'bold 150px "Noto Serif CJK SC","SimSun","Microsoft YaHei",serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (const [i, text] of [...'理學院'].entries()) ctx.fillText(text, w / 2 + (i - 1) * 213, h * .54);
  });
  mesh(parent, new T.PlaneGeometry(4.25, 1.0), std(0xffffff, { map }), .07, 9.27, 19.57, false);
}

function scienceDome(parent, m, low) {
  const rings = low ? 40 : 80;
  const cap = [];
  const slats = low ? 14 : 25;
  const radius = 10;
  const z = 1.06;
  cyl(parent, m.base, 0, 12.23, z, 11.95, .35, rings);
  cyl(parent, m.pale, 0, 12.66, z, 11.83, .47, rings);
  cyl(parent, m.softGray, 0, 13.06, z, 10.42, .43, rings, 11.35);
  cyl(parent, m.dim, 0, 14.93, z, 9.52, 3.95, rings, 10.02);
  cyl(parent, m.softGray, 0, 13.57, z, 10.52, .48, rings);
  cyl(parent, m.pale, 0, 16.96, z, 10.17, .41, rings, 10.00);
  for (let i = 0; i < 26; i++) {
    const pivot = group(parent, 0, 0, z);
    pivot.rotation.y = i * Math.PI * 2 / 26;
    rail(pivot, [0, 12.51, 11.57], [0, 16.96, 9.73], .66, .80, m.pale);
    box(pivot, m.softGray, 0, 12.64, 11.24, .87, .25, 1.14);
    const liteCenter = group(pivot);
    liteCenter.rotation.y = Math.PI / 26;
    window(liteCenter, m, 0, 14.97, 9.74, 1.13, 1.75, { panes: 2, aged: false, sill: false, dim: i % 5 === 0, low });
  }
  for (let i = 0; i <= slats; i++) {
    const angle = (Math.acos(1.17 / radius) * i) / slats;
    cap.push(new T.Vector2(radius * Math.cos(angle), 17.09 + 5.76 * Math.sin(angle)));
  }
  mesh(parent, new T.LatheGeometry(cap, rings), m.cream, 0, 0, z);
  cyl(parent, m.softGray, 0, 22.82, z, 1.40, .13, rings, 1.53);
  cyl(parent, m.iron, 0, 22.889, z, 1.075, .03, rings);
  cyl(parent, m.glass, 0, 22.912, z, .95, .032, rings);
  box(parent, m.trim, 0, 22.944, z, 1.83, .056, .105);
  box(parent, m.trim, 0, 22.944, z, .105, .056, 1.83);
}

function scienceMain(parent, m, low) {
  polygon(parent, scienceCenter, 10.82, -.25, m.sandstone);
  polygon(parent, scienceCenter, .88, .55, m.softGray);
  polygon(parent, scienceCenter, 10.99, 10.59, m.pale);
  const rooftop = [
    [-10.2, -8.56], [-14.1, -3.5], [-14.1, 7.8], [-8.86, 12.24],
    [9.22, 12.24], [14.0, 7.8], [14.0, -3.5], [9.1, -8.55],
  ];
  polygon(parent, rooftop, 12.28, 10.2, m.softGray);
  polygon(parent, rooftop, 12.36, 12.26, m.tileMuted);
  // The tall rear room has a low gray roof enclosed by a stone parapet.
  slab(parent, m.pale, .055, -16.36, 19.1, 8.01, 12.65, 2.0);
  slab(parent, m.tileMuted, .055, -16.38, 17.62, 6.56, 12.72, .09);
  for (const z of [-20.28, -12.38]) box(parent, m.pale, .055, 12.84, z, 19.16, .73, .43);
  for (const s of [-1, 1]) {
    box(parent, m.pale, s * 9.49, 12.84, -16.33, .43, .73, 8.08);
    const side = group(parent, s * 9.46, 0, -16.32);
    side.rotation.y = s * Math.PI / 2;
    for (let i = -1; i <= 1; i++) window(side, m, 2.18 * i, 7.2, .1, 1.2, 3.25, { railHeight: -.09, low });
  }

  // Entrance bay with the red framed door and twin glazed sidelights.
  slab(parent, m.softGray, 0, 20, 7.9, 2.08, .31, .31);
  slab(parent, m.pale, 0, 19.80, 5.75, 1.49, .55, .24);
  for (const s of [-1, 1]) {
    box(parent, m.pale, s * 4.69, 5.48, 19.51, 1.14, 10.94, .30);
    window(parent, m, s * 2.64, 3.04, 19.47, 1.34, 3.13, { panes: 2, railHeight: -.1, low });
    window(parent, m, s * 2.64, 5.63, 19.47, 1.46, 1.37, { panes: 2, low });
  }
  box(parent, m.pale, 0, 10.95, 19.48, 12.08, .8, .47);
  box(parent, m.softGray, 0, 10.47, 19.61, 11.77, .24, .37);
  box(parent, m.darkWood, 0, 2.60, 19.51, 3.40, 4.31, .19);
  window(parent, m, 0, 3.43, 19.62, 2.96, 2.23, { panes: 4, railHeight: .16, sill: false, low });
  for (const s of [-1, 1]) box(parent, m.wood, s * .75, 1.40, 19.64, 1.42, 1.46, .13);
  window(parent, m, 0, 5.52, 19.49, 3.09, 1.31, { panes: 3, low });
  box(parent, m.pale, 0, 7.04, 19.47, 8.62, .64, .29);
  signPlaque(parent, m);

  for (const s of [-1, 1]) {
    const from = s > 0 ? [5.96, 14.0] : [-10.33, 9.44];
    const to = s > 0 ? [10.48, 9.52] : [-5.98, 13.78];
    const face = windowsOnEdge(parent, m, from, to);
    for (const dx of [-1.85, 0, 1.85]) {
      window(face, m, dx, 6.02, .035, 1.39, 3.85, { panes: 2, railHeight: -.10, low });
    }
    hip(face, 0, .18, 8.42, 6.64, 2.52, 1.57, 5.18, m.tile, m.rib, m.pale, low);

    const wingFace = group(parent, s * 13.17, 0, 9.50);
    box(wingFace, m.pale, 0, 5.38, .02, 5.56, 10.76, .38);
    window(wingFace, m, 0, 5.86, .26, 1.55, 4.05, { panes: 2, railHeight: -.04, low });
    window(wingFace, m, 0, 8.61, .26, 1.44, .92, { panes: 2, low });

    const bay = group(parent, s * 15.9, 0, 3.5);
    cyl(bay, m.sandstone, 0, 4.09, 0, 3.27, 8.34, low ? 16 : 30);
    cyl(bay, m.pale, 0, 8.28, 0, 3.45, .48, low ? 16 : 30);
    const cap = [new T.Vector2(3.45, 8.50), new T.Vector2(3.20, 8.82),
      new T.Vector2(2.70, 9.11), new T.Vector2(1.85, 9.31), new T.Vector2(0, 9.39)];
    mesh(bay, new T.LatheGeometry(cap, low ? 16 : 30), m.softGray);
    for (const dx of [-.6, 0, .6]) {
      const pivot = group(bay);
      pivot.rotation.y = s * Math.PI / 2 + dx;
      window(pivot, m, 0, 4.40, 3.24, .79, 3.64, { panes: 1, railHeight: .1, low });
    }

    const connector = group(parent, s * 22.81, 0, 3.64);
    box(connector, m.softGray, 0, 2.45, 0, 7.62, 4.9, 1.40);
    hip(connector, 0, 0, 4.9, 7.82, 1.82, .45, 7.07, m.tile, m.rib, m.pale, low);
    slab(parent, m.pale, s * 20.43, -1.4, 6, 3.1, .12, .45);
    const sidePorch = group(parent, s * 22.18, 0, -8.16);
    box(sidePorch, m.softGray, 0, 2.3, 0, 4.38, 4.61, 5.6);
    hip(sidePorch, 0, 0, 4.62, 4.75, 5.95, .74, 2.40, m.tile, m.rib, m.pale, low);
  }
  scienceDome(parent, m, low);
}

function scienceGround(parent, m, low) {
  polygon(parent, scienceBase, -.08, -2.9, m.base);
  polygon(parent, scienceBase, 0, -.095, m.paving);
  polygon(parent, scienceCourt, 0, -2.9, m.paving);
  slab(parent, m.paving, -.565, 28.445, 7.79, .126, 0, .55);
  polygon(parent, [[-4.46, 31.19], [3.24, 31.19], [3.2, 40.2], [-4.58, 40.2]], -.75, -2.9, m.paving);
  for (let i = 1; i <= stairCount; i++) {
    const height = -stairDrop + i * stairDrop / stairCount;
    const z = stairFront - (i - .5) * stairDepth;
    slab(parent, m.softGray, -.565, z, 7.79, stairDepth + .008, height, 1.05 + height);
    box(parent, m.pale, -.565, height - .026, z + stairDepth / 2, 7.81, .052, .055);
  }
  for (const sign of [-1, 1]) {
    const x = sign * 37.90;
    box(parent, m.base, x, -1.26, 14.26, 49.2, 2.35, .60);
    box(parent, m.pale, x, -.06, 14.37, 49.2, .21, .52);
    if (!low) {
      for (let i = 0; i < 16; i++) {
        box(parent, m.softGray, x + (i - 7.5) * 2.95, -1.26, 14.60, .44, 2.32, .27);
      }
    }
  }
}

export function makeScience({ grain, low = false } = {}) {
  const root = new T.Group();
  const m = palette(grain);
  scienceGround(root, m, low);
  scienceWing(root, m, -43.27, -20.43, true, low);
  scienceWing(root, m, 43.77, -20.36, true, low);
  scienceWing(root, m, -43.26, 4.42, false, low);
  scienceWing(root, m, 43.39, 4.46, false, low);
  scienceMain(root, m, low);
  return flatten(root);
}

function panelFace(parent, m, w, h, cols, levels, low) {
  if (low) return;
  for (let i = 1; i < cols; i++) {
    box(parent, m.joint, (i / cols - .5) * w, h / 2, .011, .028, h, .012);
  }
  for (const y of levels) box(parent, m.joint, 0, y, .012, w, .031, .013);
}

function tileBand(parent, m, w, y, low) {
  const slope = group(parent, 0, y, 0);
  box(slope, m.humanTile, 0, 0, .33, w, .78, .77);
  for (let i = 1, bays = Math.floor(w / (low ? 1.42 : .22)); i < bays; i++) {
    box(slope, m.humanRib, (i / bays - .5) * w, -.017, .727, .047, .74, .040);
  }
  box(slope, m.trim, 0, -.414, .25, w + .18, .105, .87);
  box(slope, m.pale, 0, .423, .24, w + .17, .123, .90);
}

function clock(parent, m) {
  const face = group(parent, 0, 17.5, 26.78);
  box(face, m.trim, 0, 0, 0, 2.26, 2.27, .18);
  box(face, m.cream, 0, 0, .10, 2.04, 2.05, .07);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const tick = box(face, m.iron, .79 * Math.sin(a), .79 * Math.cos(a), .151, .072, i % 3 ? .129 : .20, .04);
    tick.rotation.z = -a;
  }
  rail(face, [0, 0, .157], [.52, .26, .157], .077, .04, m.iron);
  rail(face, [0, 0, .160], [-.28, .27, .160], .091, .05, m.iron);
  box(face, m.iron, 0, 0, .18, .13, .13, .065);
}

function humanSideWing(parent, m, x, z, w, d, height, sign, low) {
  const right = group(parent, x, 0, z);
  box(right, m.cream, 0, (height - .25) / 2, 0, w, height + .25, d);
  slab(right, m.tileMuted, 0, 0, w - .46, d - .48, height + .18, .198);
  slab(right, m.pale, 0, 0, w + .12, d + .10, height + .25, .21);
  const west = group(right, 0, 0, d / 2);
  panelFace(west, m, w, height, 3, [3.92, 7.31, 10.86, 14.58, 18.2, 21.67].filter(y => y < height), low);
  for (let i = 0; i < 5; i++) {
    const x0 = sign * (.94 + (i % 2 === 0 ? .92 : 0));
    window(west, m, x0, 2.35 + i * 3.62, .042, 1.08, 1.36, { panes: 1, aged: false, low });
    if (sign === 1 && i < 3) window(west, m, x0 - 4.6, 2.35 + i * 3.62, .042, 1.01, 1.26, { panes: 1, aged: false, low });
  }
  tileBand(west, m, w - 2.35, height - 1.08, low);
  for (const at of [-w / 2 + .38, w / 2 - .39]) {
    box(west, m.cream, at, height - .61, .19, .68, 2.04, .37);
  }
  const side = group(right, sign * w / 2, 0, 0);
  side.rotation.y = sign * Math.PI / 2;
  panelFace(side, m, d, height, 9, [4.2, 7.8, 11.4, 15.1, 18.7, 22.2].filter(y => y < height), low);
  for (let v = 0; v < 5; v++) {
    for (let i = 0; i < 8; i++) {
      const x0 = (i - 3.5) * (d - 4) / 8;
      window(side, m, x0, 2.44 + v * 3.65, .042, 1.34, 1.48, { panes: 2, aged: false, low });
    }
  }
}

function humanAnnex(parent, m, x, z, w, d, h, low) {
  const annex = group(parent, x, 0, z);
  box(annex, m.cream, 0, (h - .15) / 2, 0, w, h + .15, d);
  slab(annex, m.tileMuted, 0, 0, w + .18, d + .18, h + .17, .16);
  for (const side of [0, 1, 2, 3]) {
    const width = side % 2 ? d : w;
    const depth = side % 2 ? w : d;
    const face = group(annex, side === 1 ? depth / 2 : side === 3 ? -depth / 2 : 0, 0,
      side === 0 ? depth / 2 : side === 2 ? -depth / 2 : 0);
    face.rotation.y = side * Math.PI / 2;
    if (h > 10) tileBand(face, m, width, h - .56, low);
    panelFace(face, m, width, h, Math.max(2, Math.floor(width / 4)), [3.92, 7.31, 10.86, 14.58].filter(y => y < h), low);
    const bays = Math.max(2, Math.floor(width / 3.65));
    for (let row = 0; row * 3.6 + 3.5 < h; row++) {
      for (let i = 0; i < bays; i++) {
        window(face, m, ((i + .5) / bays - .5) * (width - 1.65), 2.54 + row * 3.60, .038, 1.59, 1.40, { aged: false, low });
      }
    }
  }
}

function humanFront(parent, m, low) {
  const z = 23.52;
  const frontWidth = 43.20;
  const midpoint = -2.14;
  box(parent, m.cream, midpoint, 7.99, z, frontWidth, 6.56, 10.17);
  const wall = group(parent, midpoint, 0, 28.605);
  for (let i = 0; i < 11; i++) {
    window(wall, m, -18.55 + i * 3.62, 7.94, .06, .54, 2.42, { panes: 1, aged: false, low, sill: false });
    if (!low) box(wall, m.joint, -20.35 + i * 3.69, 8.1, .028, .031, 6.32, .026);
  }
  box(parent, m.pale, midpoint, 11.28, 28.55, frontWidth, .22, .36);
  box(parent, m.trim, midpoint, 4.8, 27.88, frontWidth, .32, 1.22);
  const passagePillars = [-23.3, -12.53, -1.26, 9.46, 18.9];
  for (const x of passagePillars) {
    box(parent, m.trim, x, 2.28, 27.52, .96, 4.73, 1.33);
    box(parent, m.softGray, x, .19, 27.52, 1.1, .38, 1.46);
    box(parent, m.interior, x, 2.33, 17.65, 1.00, 4.66, 1.05);
  }
  box(parent, m.interior, midpoint, .14, 19.6, frontWidth, .12, 17.9);
  box(parent, m.interior, midpoint, 4.58, 21.13, frontWidth, .25, 14.76);
  box(parent, m.interior, midpoint, 2.35, 12.22, frontWidth, 4.69, 1.15);
  window(parent, m, -1.0, 2.02, 12.83, 11.2, 3.36, { panes: 8, aged: false, low, sill: false });
  for (let i = 0; i < 4; i++) {
    const a = passagePillars[i];
    const b = passagePillars[i + 1];
    box(parent, m.iron, (a + b) / 2, 3.91, 27.67, b - a - .94, 1.09, .19);
    if (low) continue;
    for (let x = a + .68; x < b - .6; x += .25) {
      box(parent, m.trim, x, 3.89, 27.79, .066, 1.02, .077);
    }
  }

  // The center clock tower stands forward of the upper continuous wings.
  const core = group(parent, -.80, 0, 19.08);
  box(core, m.cream, 0, 18.82, 0, 14.48, 15.12, 15.31);
  slab(core, m.pale, 0, 0, 14.86, 15.63, 26.48, .19);
  slab(core, m.tileMuted, 0, 0, 14.16, 14.95, 26.53, .09);
  const face = group(core, 0, 0, 7.655);
  window(face, m, 0, 13.12, .085, 11.43, 1.98, { panes: 11, aged: false, low });
  window(face, m, 0, 23.32, .085, 11.61, 1.55, { panes: 12, aged: false, low });
  tileBand(face, m, 11.96, 21.89, low);
  tileBand(face, m, 12.14, 25.59, low);
  for (const s of [-1, 1]) {
    box(face, m.pale, s * 6.73, 19.21, .17, .71, 15.9, .34);
    box(face, m.pale, s * 6.78, 26.38, .15, .94, .90, .72);
  }
  clock(parent, m);

  for (const s of [-1, 1]) {
    const upper = group(parent, s * 14.22 - .81, 0, 20.46);
    const w = s > 0 ? 13.54 : 16.65;
    box(upper, m.cream, -s * .9, 15.18, -2.0, w + 2.5, 7.86, 17.35);
    const band = group(upper, -s * .9, 0, 6.69);
    tileBand(band, m, w + 2.54, 18.88, low);
    for (const y of [13.05, 16.24]) {
      for (let i = 0; i < 3; i++) {
        window(band, m, (i - 1) * w / 3.06, y, .055, w / 3.8, 1.23, { panes: 4, aged: false, low });
      }
    }
  }
}

export function makeHumanities({ grain, low = false } = {}) {
  const root = new T.Group();
  const m = palette(grain);
  polygon(root, humanitiesBase, -.095, -1.6, m.base);
  polygon(root, humanitiesBase, 0, -.10, m.walk);
  slab(root, m.walk, -.85, 33.37, 13.10, 9.66, 0, .46);
  slab(root, m.pale, -2.02, 28.91, 43.42, .68, .09, .24);
  humanAnnex(root, m, -1.4, -3.10, 45.34, 30.63, 16.17, low);
  humanAnnex(root, m, 4.53, -23.30, 41.23, 11.40, 12.91, low);
  humanAnnex(root, m, 22.57, -31.30, 23.90, 12.09, 10.61, low);
  humanAnnex(root, m, -24.84, -12.57, 5.98, 12.17, 10.98, low);
  humanSideWing(root, m, -30.23, 11.05, 12.85, 35.13, 21.3, -1, low);
  humanSideWing(root, m, 25.56, 11.18, 12.38, 34.76, 22.84, 1, low);
  humanFront(root, m, low);
  return flatten(root);
}
