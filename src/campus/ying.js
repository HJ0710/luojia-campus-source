import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { lcg } from '../core.js';
import { localMaterials } from './ying-materials.js';
import bracketMesh from './ying-bracket.json' with { type: 'json' };

export const YING_SITE = Object.freeze({
  x: 514.70,
  y: 55.81,
  z: -750.50,
  yaw: 0.23121563595305708,
  avenueHeight: -2.31,
  dormitoryTerrace: 13.365,
  libraryCourt: 15.345,
});

const { avenueHeight, dormitoryTerrace, libraryCourt } = YING_SITE;

// The third component is the number of visible risers in the preceding section.
const portalProfiles = [
  {
    x: -53.79, z: -0.39, width: 5.00, towerWidth: 15.56, through: 9.27,
    stairs: [[15.21, avenueHeight, 0], [12.70, avenueHeight, 0], [-0.39, 0, 14],
      [-9.66, 3.30, 20], [-14.55, 4.785, 9], [-20.95, 6.93, 13],
      [-27.61, 9.075, 13], [-41.26, dormitoryTerrace, 26], [-44.82, dormitoryTerrace, 0],
      [-49.52, libraryCourt, 12], [-51.9, libraryCourt, 0]],
  },
  {
    x: -0.05, z: 0, width: 5.46, towerWidth: 15.64, through: 9.30,
    stairs: [[12.41, avenueHeight, 0], [9.69, avenueHeight, 0], [0, 0, 14],
      [-9.30, 3.30, 20], [-13.97, 4.785, 9], [-20.29, 6.93, 13],
      [-27.04, 9.075, 13], [-37.29, dormitoryTerrace, 26], [-43.90, dormitoryTerrace, 0],
      [-48.74, libraryCourt, 12], [-63.83, libraryCourt, 0], [-66.61, 16.83, 9]],
  },
  {
    x: 54.88, z: 0.36, width: 6.90, towerWidth: 15.03, through: 9.33,
    stairs: [[12.42, avenueHeight, 0], [9.68, avenueHeight, 0], [0.36, 0, 14],
      [-8.97, 3.30, 20], [-13.38, 4.785, 9], [-19.59, 6.93, 13],
      [-26.47, 9.075, 13], [-39.08, dormitoryTerrace, 26], [-43.04, dormitoryTerrace, 0],
      [-47.93, libraryCourt, 12], [-50.4, libraryCourt, 0]],
  },
];

const dormitories = [
  { from: -108.7, to: -56.3, nose: -4.2, yaw: -.158, depth: 35.9, joints: 10, edge: 'west' },
  { from: -51.36, to: -2.73, nose: -0.24, yaw: -.008, depth: 35.95, joints: 9 },
  { from: 2.73, to: 51.42, nose: 0.13, yaw: -.010, depth: 35.67, joints: 9 },
  { from: 58.39, to: 106.11, nose: 0.57, yaw: -.006, depth: 35.15, joints: 9, edge: 'east' },
];

// The two adjoining courtyards are the former law and literature colleges.
const collegeWings = [
  { x: -74.30, z: -65.42, width: 34.35, depth: 39.78, yaw: -.14, lower: dormitoryTerrace + .22, west: true },
  { x: 85.12, z: -62.53, width: 32.08, depth: 40.15, yaw: -.017, lower: dormitoryTerrace + .1, west: false },
];

const lowerPatio = [
  [-95.31, -40.18], [-60.24, -36.02], [-56.08, -35.52],
  [-56.06, -41.27], [-51.12, -41.27], [-51.10, -36.32],
  [-2.46, -35.86], [-2.59, -37.30], [3.13, -37.30], [3.01, -35.74],
  [51.63, -35.25], [51.42, -39.09], [58.48, -39.09], [58.47, -34.94],
  [106.26, -34.33], [108.69, -37.00], [108.72, -42.11],
  [58.31, -43.00], [51.2, -45.61], [3.12, -46.26], [3.12, -43.90],
  [-3.00, -43.90], [-3.00, -46.41], [-50.9, -47.03],
  [-56.3, -44.82], [-59.98, -44.98], [-94.19, -48.23],
];

const upperPatio = [
  [-54.3, -49.55], [-50.5, -49.49], [-50.09, -51.97],
  [-2.8, -51.2], [-2.8, -48.74], [3.1, -48.74], [3.1, -51.1],
  [51.35, -50.42], [51.35, -47.93], [58.39, -47.93], [60.31, -50.21],
  [60.51, -62.27], [66.66, -62.13], [66.69, -65.94], [60.6, -66.08],
  [61.01, -88.74], [26.65, -89.41], [26.6, -94.05],
  [-42.07, -94.65], [-46.91, -88.52], [-48.2, -66.89],
  [-52.23, -62.81],
];

const lowerWalk = [
  [-111.0, -6.86], [-65.73, .48], [-53.79, .56], [0, 1.13],
  [54.88, 1.61], [109.12, 2.0], [109.12, 3.58], [0, 2.74],
  [-65.73, 2.02], [-111.0, -5.24],
];

const libraryFootprint = [
  [-18.71, -66.69], [20.91, -66.69], [20.91, -80.51],
  [15.05, -80.51], [15.05, -90.00], [26.87, -90.00],
  [26.87, -104.47], [9.95, -104.47], [9.95, -101.12],
  [-8.91, -101.12], [-8.91, -104.47], [-26.02, -104.47],
  [-26.02, -90.00], [-12.02, -90.00], [-12.02, -80.51], [-18.71, -80.51],
];

export const yingBedTop = libraryCourt + .145;
export const yingGardenBeds = [
  [[-51.10, -47.13], [-3.20, -46.45], [-2.86, -51.04], [-50.08, -51.84]],
  [[3.05, -46.38], [51.10, -45.78], [53.80, -50.23], [3.25, -51.04]],
  [[-23.30, -64.17], [-9.30, -61.69], [-9.30, -63.02], [-17.98, -65.60],
    [-19.28, -80.32], [-24.22, -80.32]],
  [[10.50, -61.52], [23.23, -61.35], [25.91, -63.70], [25.88, -79.67],
    [21.44, -79.67], [21.26, -66.41], [12.38, -64.39]],
];

function insidePolygon(x, z, bounds) {
  let inside = false;
  let previous = bounds.at(-1);
  for (const current of bounds) {
    const [a, b] = previous;
    const [c, d] = current;
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) inside = !inside;
    previous = current;
  }
  return inside;
}

function usableStairWidth(portal, z) {
  if (portal === portalProfiles[1] && z <= -63.83) return 17.7;
  if (z < -43.00 && z > -51.50) return 4.25;
  return portal.width - .36;
}

function landingDepth(z) {
  return z < -13 && z > -29 ? .86 : 0;
}

/** Smooth walking height for the explicitly modelled circulation. Coordinates are local metres. */
export function yingHeightAt(x, z) {
  for (const portal of portalProfiles) {
    const centeredAt = portal === portalProfiles[1] && z < -43.9 ? .48 : portal.x;
    if (Math.abs(x - centeredAt) > usableStairWidth(portal, z) / 2) continue;
    const curve = portal.stairs;
    for (let i = 1; i < curve.length; i++) {
      const [fromZ, fromY] = curve[i - 1];
      const [toZ, toY] = curve[i];
      if (z <= fromZ && z >= toZ) {
        const span = fromZ - toZ - landingDepth(toZ);
        return T.MathUtils.lerp(fromY, toY, Math.min(1, (fromZ - z) / span));
      }
    }
  }
  if (insidePolygon(x, z, lowerWalk)) return -.20;
  if (insidePolygon(x, z, lowerPatio)) return dormitoryTerrace;
  if (insidePolygon(x, z, upperPatio)) return libraryCourt;
  return null;
}

// Leave the three traversable gaps between the four dormitory bodies and their plinths.
export const yingBlocks = Object.freeze([
  [-109.1, -56.3, -35.3, -1.25],
  [-51.32, -2.79, -35.80, -.02],
  [2.69, 51.38, -35.58, .12],
  [58.39, 106.29, -34.32, .65],
  [-18.69, 20.91, -80.5, -66.72],
  [-12.02, 15.05, -90, -80.5],
  [-26.02, 26.87, -104.48, -90],
  [-92.8, -59.1, -85.7, -46.1],
  [69.1, 101.16, -82.1, -42.55],
]);

const v = (x, y, z) => new T.Vector3(x, y, z);
const up = v(0, 1, 0);

function addUV(geometry, period) {
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    const u = nx > ny && nx > nz ? position.getZ(i) : position.getX(i);
    const w = ny >= nx && ny >= nz ? position.getZ(i) : position.getY(i);
    uv.setXY(i, u / period, w / period);
  }
}

class Stonework {
  constructor(group, materials) {
    this.group = group;
    this.mat = materials;
    this.frame = new T.Matrix4();
    this.batches = new Map();
    this.brackets = [];
  }

  at(x, y, z, yaw = 0) {
    this.frame.makeRotationY(yaw).setPosition(x, y, z);
    return this;
  }

  add(geometry, material, { shade = 1, cast = true, transform, customUV = false } = {}) {
    if (transform) geometry.applyMatrix4(transform);
    if (!customUV) {
      const size = material === this.mat.pave ? 3.3
        : material === this.mat.brick || material === this.mat.library ? 7.2 : 4.8;
      addUV(geometry, size);
    }
    geometry.clearGroups();
    const count = geometry.attributes.position.count;
    const values = new Float32Array(count * 3);
    if (typeof shade === 'number') values.fill(shade);
    else {
      for (let i = 0; i < count; i++) values.set(shade, i * 3);
    }
    if (this.inPortico) shadePortico(geometry.attributes.position, values);
    geometry.applyMatrix4(this.frame);
    geometry.setAttribute('color', new T.BufferAttribute(values, 3));
    const key = `${material.uuid}:${cast}`;
    if (!this.batches.has(key)) this.batches.set(key, { material, cast, geometries: [] });
    this.batches.get(key).geometries.push(geometry);
  }

  box(material, x, y, z, width, height, depth, settings) {
    if (width <= 0 || height <= 0 || depth <= 0) return;
    // Sample the falloff across large recessed surfaces, including the ceiling.
    const segments = length => this.inPortico ? Math.ceil(length / .86) : 1;
    this.add(new T.BoxGeometry(width, height, depth, segments(width), segments(height), segments(depth))
      .translate(x, y, z), material, settings);
  }

  rod(material, a, b, radius, settings = {}, segments = 6) {
    const axis = b.clone().sub(a);
    const transform = new T.Matrix4().compose(a.clone().addScaledVector(axis, .5),
      new T.Quaternion().setFromUnitVectors(up, axis.clone().normalize()), v(1, 1, 1));
    this.add(new T.CylinderGeometry(radius, radius, axis.length(), segments, 1, true), material,
      { ...settings, transform });
  }

  beam(material, a, b, width, depth, settings = {}) {
    const axis = b.clone().sub(a);
    const transform = new T.Matrix4().compose(a.clone().addScaledVector(axis, .5),
      new T.Quaternion().setFromUnitVectors(up, axis.clone().normalize()), v(width, axis.length(), depth));
    this.add(new T.BoxGeometry(1, 1, 1), material, { ...settings, transform });
  }

  path(material, points, radius, settings = {}, segments = 6) {
    for (let i = 1; i < points.length; i++) this.rod(material, points[i - 1], points[i], radius, settings, segments);
  }

  slab(material, polygon, top, depth, settings) {
    const shape = new T.Shape(polygon.map(([x, z]) => new T.Vector2(x, -z)));
    const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    const rotation = new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, top - depth, 0);
    this.add(geometry, material, { ...settings, transform: rotation });
  }

  finish() {
    for (const { material, cast, geometries } of this.batches.values()) {
      const indexed = geometries.map(g => g.index ? g : mergeVertices(g));
      const merged = indexed.length === 1 ? indexed[0] : mergeGeometries(indexed);
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const mesh = new T.Mesh(merged, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      for (const g of new Set([...geometries, ...indexed])) if (g !== merged) g.dispose();
    }
    this.batches.clear();
    if (this.brackets.length) {
      const supports = new T.InstancedMesh(bracketGeometry(), this.mat.joinery, this.brackets.length);
      supports.name = '老图书馆檐下斗拱';
      this.brackets.forEach((m, i) => supports.setMatrixAt(i, m));
      supports.computeBoundingSphere();
      supports.receiveShadow = true;
      this.group.add(supports);
    }
  }
}

function sampleSurface(work, material, sample, metersWide, metersLong, low, options = {}) {
  const columns = low ? 8 : 18;
  const rows = low ? 4 : 9;
  const positions = [];
  const soffitPositions = [];
  const uv = [];
  const index = [];
  const soffitIndex = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const u = i / columns;
      const s = j / rows;
      const point = sample(u, s);
      positions.push(point.x, point.y, point.z);
      soffitPositions.push(point.x, point.y - .072, point.z);
      const tileX = options.straightTiles ? point.x - .60 : u * metersWide;
      uv.push(tileX / 3.05, s * metersLong / 2.9);
      if (i < columns && j < rows) {
        const row = columns + 1;
        const a = j * row + i;
        const b = a + row;
        if (options.flip) index.push(a, b, a + 1, a + 1, b, b + 1);
        else index.push(a, a + 1, b, a + 1, b + 1, b);
        // The top already accounts for mirrored hips. Reverse its winding
        // directly, without reading vertices from the next, unbuilt row.
        const k = index.length - 6;
        soffitIndex.push(index[k], index[k+2], index[k+1], index[k+3], index[k+5], index[k+4]);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  work.add(geo, material, { shade: options.shade ?? 1, customUV: true });
  const soffit = new T.BufferGeometry();
  soffit.setAttribute('position', new T.Float32BufferAttribute(soffitPositions, 3));
  soffit.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  soffit.setIndex(soffitIndex);
  soffit.computeVertexNormals();
  work.add(soffit, work.mat.roofUnder, { shade: .96, cast: false, customUV: true });
}

function eaveLine(work, sample, width, low, shade = 1) {
  const { roofEdge, bracket } = work.mat;
  const points = Array.from({ length: 15 }, (_, i) => sample(i / 14, 0));
  work.path(bracket, points.map(p => p.clone().add(v(0, -.08, 0))), .13, { shade });
  work.path(roofEdge, points, .102, { shade });
  // Closely spaced exposed rafter tails meet the eaves, matching the dark timber
  // visible beneath the photographed copper-tile roof.
  const spacing = low ? 1.22 : .355;
  const count = Math.max(2, Math.ceil(width / spacing));
  for (let i = 0; i <= count; i++) {
    const p = sample(i / count, 0).add(v(0, -.108, 0));
    const q = sample(i / count, .105).add(v(0, -.108, 0));
    if (low) work.rod(bracket, p, q, .052, { shade: .90, cast: false }, 4);
    else work.beam(bracket, p, q, .104, .119, { shade: 1.03 + (i % 3) * .093, cast: false });
  }
}

function fascia(work, sample, low) {
  const count = low ? 8 : 16;
  const points = Array.from({ length: count + 1 }, (_, i) => sample(i / count, 0));
  work.path(work.mat.bracket, points.map(p => p.add(v(0, -.16, 0))), .19);
}

function roofFinial(work, center, dir, low) {
  const { ridge } = work.mat;
  const points = [center, center.clone().add(v(dir * .18, .18, 0)),
    center.clone().add(v(dir * .30, .39, 0)), center.clone().add(v(dir * .19, .60, 0)),
    center.clone().add(v(dir * .01, .63, 0))];
  work.path(ridge, points, .14, { shade: .92 }, low ? 5 : 8);
  work.box(ridge, center.x, center.y + .077, center.z, .35, .16, .33);
}
function hipGable(work, { x = 0, z = 0, y, width, depth, rise, ridgeWidth, lift = .65, low, ridgeShift = 0 }) {
  const hw = width / 2;
  const hd = depth / 2;
  const hr = ridgeWidth / 2;
  const shoulder = .53;
  const yAt = s => y + rise * (.22 * s + .78 * s * s);
  const xAt = s => hw - (hw - hr) * Math.min(1, s / shoulder);
  const sweep = (u, s) => lift * Math.abs(2 * u - 1) ** 7 * (1 - s) ** 2;

  for (const side of [-1, 1]) {
    const sample = (u, s) => v(x + (u * 2 - 1) * xAt(s), yAt(s) + sweep(u, s),
      z + (side * hd - ridgeShift) * (1 - s));
    sampleSurface(work, work.mat.roof, sample, width, Math.hypot(hd, rise), low,
      { flip: side < 0, shade: side > 0 ? .99 : .91, straightTiles: ridgeShift > 0 && side > 0 });
    fascia(work, sample, low);
    eaveLine(work, sample, width, low);
  }

  for (const side of [-1, 1]) {
    const hip = (u, s) => {
      const t = s * shoulder;
      return v(x + side * xAt(t), yAt(t) + lift * Math.abs(2 * u - 1) ** 7 * (1 - t) ** 2,
        z - ((2 * u - 1) * hd + ridgeShift) * (1 - t));
    };
    sampleSurface(work, work.mat.roof, hip, depth, Math.hypot(hw - hr, rise * .55), low,
      { flip: side < 0, shade: side < 0 ? .93 : .97 });
    fascia(work, hip, low);
    eaveLine(work, hip, depth, low, .97);
    const gableBase = yAt(shoulder) + lift * (1 - shoulder) ** 2;
    const gableDepth = hd * (1 - shoulder) * 2;
    const gableShape = new T.Shape([
      new T.Vector2(-gableDepth / 2, 0), new T.Vector2(-side * ridgeShift * (1 - shoulder), rise + y - gableBase),
      new T.Vector2(gableDepth / 2, 0),
    ]);
    const gable = new T.ExtrudeGeometry(gableShape, { depth: .15, bevelEnabled: false });
    const gableFrame = new T.Matrix4().makeRotationY(side * Math.PI / 2)
      .setPosition(x + side * (hr - .20), gableBase, z - ridgeShift * (1 - shoulder));
    work.add(gable, work.mat.trim, { transform: gableFrame, shade: .96 });
    const shoulderToRidge = (front, s) => {
      const p = T.MathUtils.lerp(shoulder, 1, s);
      return v(x + side * hr, yAt(p) + sweep(side > 0 ? 1 : 0, p), z + (front * hd - ridgeShift) * (1 - p));
    };
    for (const front of [-1, 1]) {
      const edge = Array.from({ length: 8 }, (_, i) => shoulderToRidge(front, i / 7));
      work.path(work.mat.ridge, edge, .12);
      const hips = Array.from({ length: 8 }, (_, i) => hip(front > 0 ? 0 : 1, i / 7));
      work.path(work.mat.ridge, hips, .12);
      if (!low) {
        for (let i = 1; i < 4; i++) {
          const point = hips[i];
          work.rod(work.mat.ridge, point, point.clone().add(v(0, .17 + (4 - i) * .03, 0)), .095);
        }
      }
    }
  }

  const highest = y + rise;
  work.box(work.mat.ridge, x, highest + .075, z, ridgeWidth + .35, .17, .24, { shade: .88 });
  work.rod(work.mat.ridge, v(x - hr - .12, highest + .20, z),
    v(x + hr + .12, highest + .20, z), .072, { shade: 1.14 });
  roofFinial(work, v(x - hr, highest + .17, z), -1, low);
  roofFinial(work, v(x + hr, highest + .17, z), 1, low);
}

function chamfered(width, depth, corner) {
  const x = width / 2;
  const z = depth / 2;
  return [[-x + corner, z], [x - corner, z], [x, z - corner], [x, -z + corner],
    [x - corner, -z], [-x + corner, -z], [-x, -z + corner], [-x, z - corner]];
}

function octagonalCrown(work, x, z, y, width, depth, rise, low) {
  const outer = chamfered(width, depth, width * .17);
  const nearRidge = chamfered(width * .34, depth * .095, depth * .036);
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    const a = outer[i];
    const b = outer[j];
    const c = nearRidge[i];
    const d = nearRidge[j];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const sample = (u, s) => {
      const corner = .94 * Math.abs(2 * u - 1) ** 5 * (1 - s) ** 2;
      const ridge = rise * (.23 * s + .77 * s * s);
      return v(x + T.MathUtils.lerp(T.MathUtils.lerp(a[0], b[0], u),
        T.MathUtils.lerp(c[0], d[0], u), s), y + corner + ridge,
      z + T.MathUtils.lerp(T.MathUtils.lerp(a[1], b[1], u),
        T.MathUtils.lerp(c[1], d[1], u), s));
    };
    sampleSurface(work, work.mat.roof, sample, length, Math.hypot(depth / 2, rise), low,
      { shade: .93 + i % 3 * .028 });
    fascia(work, sample, low);
    eaveLine(work, sample, length, low);
    const hip = Array.from({ length: 9 }, (_, k) => sample(0, k / 8).add(v(0, .035, 0)));
    work.path(work.mat.ridge, hip, .125, { shade: 1.02 });
    if (!low) {
      for (let k = 1; k < 4; k++) {
        work.rod(work.mat.ridge, hip[k], hip[k].clone().add(v(0, .27 - k * .027, 0)), .10);
      }
    }
  }
  work.box(work.mat.roofEdge, x, y + rise + .035, z, width * .342, .14, depth * .095);
  work.box(work.mat.ridge, x, y + rise + .21, z, width * .37, .26, .34);
  roofFinial(work, v(x - width * .172, y + rise + .31, z), -1, low);
  roofFinial(work, v(x + width * .172, y + rise + .31, z), 1, low);
}

function openCourtRoof(work, { width, depth, insideW, insideD, y, rise, low }) {
  const a = width / 2;
  const b = depth / 2;
  const ai = insideW / 2;
  const bi = insideD / 2;
  const outside = [[-a, b], [a, b], [a, -b], [-a, -b]];
  const inside = [[-ai, bi], [ai, bi], [ai, -bi], [-ai, -bi]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const length = Math.hypot(outside[j][0] - outside[i][0], outside[j][1] - outside[i][1]);
    const sample = (u, s) => {
      const part = index => T.MathUtils.lerp(
        T.MathUtils.lerp(outside[i][index], outside[j][index], u),
        T.MathUtils.lerp(inside[i][index], inside[j][index], u), s);
      const high = rise * (.33 * s + .67 * s * s);
      const flare = .49 * Math.abs(u * 2 - 1) ** 7 * (1 - s) ** 3;
      return v(part(0), y + high + flare, part(1));
    };
    sampleSurface(work, work.mat.roof, sample, length, Math.hypot(a - ai, rise), low,
      { shade: .92 + i % 2 * .048 });
    fascia(work, sample, low);
    eaveLine(work, sample, length, low);
    work.path(work.mat.ridge, Array.from({ length: 9 }, (_, k) => sample(0, k / 8)), .12);
    work.rod(work.mat.ridge, sample(0, 1).add(v(0, .10, 0)), sample(1, 1).add(v(0, .10, 0)), .14);
  }
}

function longEave(work, x, y, z, width, low) {
  const sample = (u, s) => v(x + (u - .5) * width, y + .68 * s * (.66 + .34 * s), z - 1.44 * s);
  sampleSurface(work, work.mat.roof, sample, width, 1.48, low);
  eaveLine(work, sample, width, low);
  work.box(work.mat.ridge, x, y + .68, z - 1.43, width, .11, .13);
}

function rectangularWindow(work, x, y, z, width, height, { low, ornate = false, rotate = 0, tint = 1, frameMaterial } = {}) {
  const { shade, trim, red, glass, timber } = work.mat;
  const sash = frameMaterial ?? red;
  const outer = work.frame.clone();
  const turn = new T.Matrix4().makeRotationY(rotate).setPosition(x, y, z);
  work.frame.multiply(turn);
  if (!ornate) {
    work.add(new T.PlaneGeometry(width, height).translate(0, 0, .029), work.mat.academyWindow,
      { shade: Math.sqrt(tint), cast: false, customUV: true });
    work.box(trim, 0, -height / 2 - .08, .052, width + .25, .13, .32,
      { shade: .97, cast: false });
    if (!low) {
      work.box(shade, 0, height / 2 + .06, .019, width + .20, .11, .21,
        { shade: .89, cast: false });
    }
    work.frame.copy(outer);
    return;
  }
  work.box(shade, 0, 0, -.076, width + .15, height + .15, .19, { shade: .64 });
  work.box(glass, 0, 0, -.016, width - .10, height - .10, .12, { shade: tint, cast: false });
  const jamb = ornate ? .16 : .085;
  const inner = ornate ? .08 : .052;
  for (const side of [-1, 1]) {
    work.box(trim, side * (width / 2 + .085), .008, -.02, .125, height + .27, .28);
    work.box(sash, side * (width - jamb) / 2, 0, .075, jamb, height - .06, .055,
      { shade: tint, cast: false });
    work.box(sash, 0, side * (height - jamb) / 2, .074, width, jamb, .052,
      { shade: tint, cast: false });
  }
  work.box(trim, 0, -height / 2 - .103, .105, width + .40, .15, .45, { shade: .96 });
  work.box(trim, 0, height / 2 + .12, -.01, width + .36, .14, .29, { shade: 1.03 });
  if (!low || ornate) {
    work.box(timber, 0, 0, .083, inner, height - .13, .065, { shade: tint, cast: false });
    const cross = ornate ? .19 : .21;
    work.box(sash, 0, height * cross, .083, width - .10, inner, .065, { shade: tint, cast: false });
    if (ornate) {
      for (const t of [-.28, .28]) {
        work.box(sash, width * t, 0, .081, inner * .85, height - .12, .060, { shade: tint, cast: false });
      }
      work.box(sash, 0, -height * .18, .083, width - .10, inner, .065, { shade: tint, cast: false });
    }
  }
  work.frame.copy(outer);
}

function dormFacade(work, { start, end, z, floor, top, stories, count, low, seed, avenue = false }) {
  const { trim, shade } = work.mat;
  const random = lcg(seed);
  const span = end - start;
  const pitch = span / count;
  const step = (top - floor) / stories;
  const pier = avenue ? .36 : .28;
  const width = Math.min(1.28, pitch * .34);
  const height = Math.min(1.86, step * .60);
  for (let i = 0; i <= count; i++) {
    const x = start + pitch * i;
    work.box(trim, x, (floor + top) / 2, z - .105, pier, top - floor, .32, { shade: .91 + random() * .08 });
    if (i === count) break;
    const windows = Array.from({ length: stories }, (_, j) => ({
      y: floor + (j + .53) * step, width, height,
      open: !low && random() < (avenue ? .26 : .08) ? .98 + random() * .87 : 0,
      tint: .75 + random() * .38,
    }));
    dormBay(work, x + pitch / 2, z, pitch - pier + .02, floor, top, windows, low, true);
  }
  for (let j = 0; j <= stories; j++) {
    work.box(trim, (start + end) / 2, floor + step * j, z - .062, span, j ? .28 : .35, .22,
      { shade: j === stories ? .84 : .98 });
  }
  work.box(shade, (start + end) / 2, top - .12, z + .035, span + .15, .10, .28, { shade: .76 });
}

// All casements sit behind the outer face. Cutting the masonry into strips leaves
// real reveals, including around the angle of the hinges and the top of each sill.
function dormBay(work, x, z, span, floor, top, windows, low, brickwork = false) {
  const { stone, trim, shade, brick } = work.mat;
  const material = brickwork ? (brick ?? stone) : stone;
  const positions = [];
  const quad = (a, b, c, d) => positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  const left = x - span / 2;
  const right = x + span / 2;
  const face = (l, b, r, t) => {
    if (t > b && r > l) quad([l, b, z], [r, b, z], [r, t, z], [l, t, z]);
  };
  let bottom = floor;
  for (const opening of windows) {
    const { y, width, height, open = 0, tint = 1 } = opening;
    const x0 = x - width / 2;
    const x1 = x + width / 2;
    const y0 = y - height / 2;
    const y1 = y + height / 2;
    const back = z - .205;
    face(left, bottom, right, y0);
    face(left, y0, x0, y1);
    face(x1, y0, right, y1);
    bottom = y1;
    quad([x0, y0, z], [x0, y0, back], [x0, y1, back], [x0, y1, z]);
    quad([x1, y0, back], [x1, y0, z], [x1, y1, z], [x1, y1, back]);
    quad([x0, y1, back], [x1, y1, back], [x1, y1, z], [x0, y1, z]);
    work.box(trim, x, y0 - .055, z - .027, width + .20, .115, .37, { shade: .92, cast: false });
    if (!low && brickwork) {
      work.box(trim, x, y1 + .101, z + .006, width + .24, .21, .047,
        { shade: [.85, .74, .64], cast: false });
      work.box(shade, x, y0 - .132, z + .025, width + .08, .046, .073, { shade: .67, cast: false });
    }
    dormSash(work, x, y, back, width, height, open, tint);
  }
  face(left, bottom, right, top);
  const surface = new T.BufferGeometry();
  surface.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  surface.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(positions.length * 2 / 3), 2));
  surface.computeVertexNormals();
  work.add(surface, material, { shade: brickwork && !brick ? [.60, .53, .49] : .965 });
}

function dormSash(work, x, y, z, width, height, open, tint) {
  const { window, red, glass, timber } = work.mat;
  if (!open) {
    work.add(new T.PlaneGeometry(width + .004, height + .004).translate(x, y, z + .009), window,
      { shade: tint, cast: false, customUV: true });
    return;
  }
  work.add(new T.PlaneGeometry(width + .004, height + .004).translate(x, y, z + .005), glass,
    { shade: [.22, .19, .175], cast: false });
  const outer = work.frame.clone();
  const w = width / 2;
  for (const side of [-1, 1]) {
    const hinge = x + side * (w - .038);
    work.box(red, hinge, y, z + .036, .078, height, .072);
    work.frame.multiply(new T.Matrix4().makeRotationY(side * open).setPosition(hinge, y, z + .054));
    for (const front of [1, -1]) {
      const leaf = new T.PlaneGeometry(w - .018, height - .028);
      const uv = leaf.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + (side > 0 ? 1 : 0)) * .5);
      if (front < 0) leaf.rotateY(Math.PI);
      work.add(leaf.translate(-side * (w - .018) / 2, 0, front * .017), window, { customUV: true, shade: tint });
    }
    work.box(red, -side * (w - .035), 0, 0, .049, height - .021, .058, { cast: false });
    for (const sign of [-1, 1]) {
      work.box(red, -side * w / 2, sign * (height / 2 - .046), 0, w - .045, .073, .055, { cast: false });
    }
    work.frame.copy(outer);
  }
  const sill = y - height / 2;
  work.box(timber, x, sill + .315, z + .019, width, .037, .036, { cast: false });
  for (let i = 1; i < 7; i++) {
    work.box(timber, x + (i - 3) * width / 7 - width / 14, sill + .16, z + .016, .025, .32, .024, { cast: false });
  }
}

function rail(work, x1, z1, x2, z2, y, height, style = 'solid') {
  const first = v(x1, 0, z1);
  const last = v(x2, 0, z2);
  const dx = x2 - x1;
  const dz = z2 - z1;
  const yaw = -Math.atan2(dz, dx);
  const length = first.distanceTo(last);
  const orig = work.frame.clone();
  work.frame.multiply(new T.Matrix4().makeRotationY(yaw).setPosition((x1 + x2) / 2, y, (z1 + z2) / 2));
  if (style === 'solid') {
    work.box(work.mat.library, 0, height / 2, 0, length, height, .23);
    work.box(work.mat.trim, 0, height + .025, 0, length + .10, .13, .34);
  } else {
    work.box(work.mat.trim, 0, .16, 0, length, .25, .24, { shade: .92 });
    work.box(work.mat.trim, 0, height - .12, 0, length, .16, .23);
    const posts = Math.max(2, Math.round(length / 1.9));
    for (let i = 0; i <= posts; i++) {
      const x = i * length / posts - length / 2;
      work.box(work.mat.library, x, height / 2 + .03, 0, .20, height + .10, .24);
      work.box(work.mat.trim, x, height + .08, 0, .30, .15, .30);
    }
  }
  work.frame.copy(orig);
}

function railRectangle(work, x1, z1, x2, z2, y, height, style) {
  rail(work, x1, z1, x2, z1, y, height, style);
  rail(work, x2, z1, x2, z2, y, height, style);
  rail(work, x2, z2, x1, z2, y, height, style);
  rail(work, x1, z2, x1, z1, y, height, style);
}

function dormitory(work, unit, low, seed) {
  const { stone, shade, trim, pave } = work.mat;
  const id = dormitories.indexOf(unit);
  const west = portalProfiles[id - 1];
  const east = portalProfiles[id];
  const startX = west ? west.x + west.width / 2 + .34 : unit.from;
  const endX = east ? east.x - east.width / 2 - .34 : unit.to;
  const width = (endX - startX) / Math.cos(unit.yaw);
  const end = width / 2;
  const roofY = dormitoryTerrace - .045;
  const cap = 5.10;
  const inner = end - cap;
  const rows = [
    { a: 1.62, b: 8.90, floor: .35, top: 10.36, stories: 3 },
    { a: 13.25, b: 19.67, floor: 3.50, top: roofY, stories: 3 },
    { a: 26.45, b: unit.depth, floor: 6.70, top: roofY, stories: 2 },
  ];
  // The façade follows the avenue. The end walls run parallel to the straight
  // stair flights, including the western dormitory where the façade turns.
  work.at((startX + endX) / 2, 0, unit.nose, unit.yaw);
  work.frame.elements[8] = 0;
  const frame = work.frame.clone();
  for (const [index, row] of rows.entries()) {
    const { a, b, floor, top, stories } = row;
    const base = index ? floor - 1.22 : -2.42;
    const span = inner * 2;
    const depth = b - a;
    const center = -(a + b) / 2;
    const count = index ? unit.joints + 1 : unit.joints;
    work.box(stone, 0, (base + top - .2) / 2, center, span + .04, top - base - .20, depth - .56);
    work.box(stone, 0, (floor + base) / 2, center, span + .04, floor - base, depth + .035, { shade: .89 });
    const facade = { start: -inner, end: inner, floor, stories, top: top - .22, count, low };
    dormFacade(work, { ...facade, z: -a, seed: seed + index * 104, avenue: !index });
    work.frame.multiply(new T.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -b));
    dormFacade(work, { ...facade, z: 0, seed: seed + index * 104 + 7 });
    work.frame.copy(frame);
    work.box(pave, 0, top - .11, center, span + .08, .22, depth + .10);
    work.box(trim, 0, top - .20, -a, span, .20, .39);
    if (index === 0) {
      work.box(shade, 0, -.61, -a + .02, span, .10, .28, { shade: .88 });
      work.box(trim, 0, floor - .15, -a + .05, span, .14, .30);
      // The front eave conceals a lower terrace running between the gate towers.
      const roof = (u, s) => v((u - .5) * (span + .23), top - .89 + 1.54 * s * (.76 + .24 * s), -a + 1.68 - 1.67 * s);
      sampleSurface(work, work.mat.roof, roof, span, 2.31, low);
      eaveLine(work, roof, span, low);
      work.box(shade, 0, top - .91, -a + .80, span, .18, 1.63, { shade: .68 });
      work.box(trim, 0, top - .24, -a + .25, span, 1.40, .54, { shade: .76 });
      if (!low) {
        for (let i = 0; i < count * 4; i++) {
          work.box(trim, (i + .5) * span / (count * 4) - inner, top - 1.055, -a + .83,
            .12, .15, 1.52, { shade: .78 });
        }
      }
    }
    for (const s of index === 2 ? [a + .08] : [a + .08, b - .07]) {
      rail(work, -inner, -s, inner, -s, top, .64);
      work.box(shade, 0, top + .49, -s, span, .063, .29, { shade: .85 });
    }
  }

  for (const side of [-1, 1]) {
    const wingEnd = side < 0 ? unit.edge === 'west' : unit.edge === 'east';
    const outer = side * end;
    const wingX = side * (end - cap / 2);
    const base = -2.45;
    // Adjacent towers supply the first nine metres of the stair-facing walls.
    // End walls stop short of the steps even where the western unit turns uphill.
    const setback = wingEnd ? .01 : .28;
    const depth = unit.depth - setback;
    const center = -(unit.depth + setback) / 2;
    const corner = wingEnd ? .28 : 0;
    work.box(stone, wingX - side * corner / 2, (base + roofY - .23) / 2, center,
      cap - corner, roofY - base - .23, depth, { shade: .94 });
    work.box(pave, wingX, roofY - .125, center, cap + .032, .25, depth + .04);
    if (wingEnd) {
      dormBay(work, wingX, .25, cap + .015, base, roofY,
        [1.76, 4.93, 8.10, 11.27].map(y => ({ y, width: 1.22, height: 1.66 })), low);
      work.box(trim, wingX, roofY - .15, .10, cap + .14, .27, .45);
      work.box(trim, wingX, .05, .23, cap, .19, .31);
      work.box(shade, wingX, -1.27, .12, cap, 2.46, .29, { shade: .91 });
      work.frame.multiply(new T.Matrix4().makeRotationY(side * Math.PI / 2).setPosition(outer, 0, 0));
      for (let j = 0; j < 9; j++) {
        const bay = unit.depth / 9;
        const heights = [1.76, 4.93, 8.10, 11.27].slice(Math.floor(j / 3));
        dormBay(work, side * (j + .5) * bay, .011, bay, base, roofY,
          heights.map(y => ({ y, width: 1.22, height: 1.66 })), low);
      }
      work.frame.copy(frame);
      rail(work, outer, -.04, outer, -unit.depth, roofY, .61);
      rail(work, wingX - cap / 2, .07, wingX + cap / 2, .07, roofY, .61);
    }
    for (const [a, b] of [[8.89, 13.24], [19.66, 26.44]]) {
      rail(work, side * inner, -a, side * inner, -b, roofY, .68);
      const sign = -side;
      work.frame.multiply(new T.Matrix4().makeRotationY(sign * Math.PI / 2).setPosition(side * inner, 0, 0));
      const count = Math.round((b - a) / 3.18);
      const span = (b - a) / count;
      const heights = a < 10 ? [4.93, 8.10, 11.27] : [8.10, 11.27];
      for (let i = 0; i < count; i++) {
        dormBay(work, sign * (a + span * (i + .5)), .225, span, heights[0] - 1.72, roofY,
          heights.map(y => ({ y, width: 1.32, height: 1.65 })), low, true);
      }
      work.frame.copy(frame);
    }
    if (!wingEnd && !low) {
      work.box(trim, side * (inner + .06), roofY - 1.45, -5.28, .20, 2.98, 7.32);
      work.box(shade, side * (inner - .066), 11.48, -4.92, .047, 2.24, .98, { shade: .20 });
    }
  }
}

function gatePattern(work, x, y, z, w, h, mat) {
  work.add(new T.PlaneGeometry(w, h).translate(x, y, z), mat, { cast: false, customUV: true });
}

function gateDoor(work, x, y, span, low) {
  const { trim, timber, stone, shade, red, bronze } = work.mat;
  const profile = (w, h, offset, bevel = .39) => [new T.Vector2(x - w, y + offset), new T.Vector2(x + w, y + offset),
    new T.Vector2(x + w, y + h - bevel), new T.Vector2(x + w - bevel, y + h),
    new T.Vector2(x - w + bevel, y + h), new T.Vector2(x - w, y + h - bevel)];
  const leaf = profile(.89, 2.52, -.13);
  const panel = (points, back, front, material, tint, cut) => {
    const face = new T.Shape(points);
    if (cut) face.holes.push(new T.Path(leaf));
    const mesh = new T.ExtrudeGeometry(face, { depth: front - back, bevelEnabled: false });
    work.add(mesh.translate(0, 0, back), material, { shade: tint });
  };
  // The masonry return lines the opening all the way back to the timber doors.
  panel(profile(span / 2, 2.96, -1.21, 0), -.265, .008, stone, .97, true);
  panel(profile(1.14, 2.90, -.24), .009, .052, trim, .96, true);
  panel(profile(1.045, 2.715, -.21), .053, .063, shade, .82, true);
  panel(profile(.985, 2.63, -.18), .064, .086, trim, .93, true);
  panel(leaf, -.268, -.236, timber, .36, false);
  for (const side of [-1, 1]) {
    work.box(red, x + side * .423, y + .245, -.214, .79, .50, .058, { shade: .61 });
    if (!low) {
      work.box(bronze, x + side * .11, y + 1.13, -.164, .078, .215, .068);
      for (let i = 0; i < 5; i++) {
        work.box(timber, x + side * (.032 + .19 * i), y + 1.34, -.212, i ? .042 : .066, 1.84, .057);
      }
    }
  }
  work.box(timber, x, y + 2.11, -.202, 1.73, .105, .077);
  work.box(trim, x, y + 2.782, .085, .72, .18, .067);
}

// The stair is lined by three brick bays, with a stone entry on each landing.
function gateStairWall(work, portal, side, low) {
  const frame = work.frame.clone();
  const { trim, stone, shade } = work.mat;
  const sign = -side;
  const r = portal.width / 2;
  const top = dormitoryTerrace;
  const doors = portal.stairs.slice(3, 7).map(([z, y], i) => [portal.z - z + (i ? .27 : 1.27), y]);
  const end = portal.z - portal.stairs[7][0];
  const rand = lcg(713 + Math.round(portal.x * 31) + side * 921);
  work.frame.multiply(new T.Matrix4().makeRotationY(sign * Math.PI / 2).setPosition(side * r, 0, 0));
  const group = (distance, span, floor, heights, count, bricks) => {
    const width = span / count;
    for (let i = 0; i < count; i++) {
      const center = distance + (i + .5) * width;
      const sashWidth = Math.min(1.25, width * .61);
      const highStep = yingHeightAt(portal.x, portal.z - center - sashWidth / 2);
      const windows = heights.map(y => ({ y, width: sashWidth, height: 1.68,
        open: !low && highStep !== null && y - .84 - highStep > 2.15 && rand() < .52 ? .85 + rand() * .63 : 0,
        tint: .75 + rand() * .23 }));
      dormBay(work, sign * center, .008, width, floor, top, windows, low, bricks);
    }
  };
  // The interior passage has glazed bays on both sides.
  group(.24, portal.through - .52, .0, [4.92, 7.84], 3, true);
  for (let i = 0; i < doors.length; i++) {
    const [d, bottom] = doors[i];
    const previous = doors[i - 1]?.[0];
    const start = i === 0 ? portal.through : d - 1.22;
    const finish = d + 1.22;
    const center = (start + finish) / 2;
    const above = [8.05, 11.34].filter(y => y > bottom + 3.67);
    group(start, finish - start, bottom + 2.96, above, 1, false);
    if (i > 0) {
      const first = previous + 1.22;
      const span = start - first;
      const heights = [5.08, 8.20, 11.34].filter(y => y > bottom + .77);
      group(first, span, bottom - .45, heights, Math.max(1, Math.round(span / 2.22)), true);
      work.box(stone, sign * (first + span / 2), bottom - 1.71, -.13, span, 2.52, .27);
      work.box(trim, sign * (first + span / 2), bottom - .40, .041, span, .12, .17);
      longEave(work, sign * (first + span / 2), top - .91, .87, span + .22, low);
      work.box(shade, sign * (first + span / 2), top - 1.01, .40, span, .16, .85, { shade: .75 });
    }
    gateDoor(work, sign * center, bottom, finish - start, low);
    if (i === doors.length - 1) {
      work.box(stone, sign * (finish + end) / 2, (bottom + top - .95) / 2, -.157,
        end - finish, top - bottom + .95, .33);
    }
  }
  work.box(trim, sign * (portal.through + end) / 2, top + .13, -.23, end - portal.through, .36, .58);
  work.frame.copy(frame);
}

// Shallow, raised scrolls follow the limestone archivolt in local tangential axes.
function gateScrolls(work, r, spring, z, low) {
  const { trim, shade } = work.mat;
  const relief = (pairs, radius) => {
    const curve = new T.CatmullRomCurve3(pairs.map(([x, y]) => v(x, y, z)));
    const tube = new T.TubeGeometry(curve, low ? pairs.length : pairs.length * 2, radius, low ? 3 : 5, false);
    work.add(tube, trim, { shade: 1.02, cast: false });
  };
  const scroll = [[.02, .085], [.15, .175], [.33, .145], [.42, .035], [.35, -.092],
    [.24, -.066], [.26, .005], [.61, -.085], [.82, .027], [.80, .135], [.69, .133],
    [.665, .05], [.78, -.015], [1.00, -.085], [1.17, .014]];
  for (const s of [-1, 1]) {
    const points = scroll.map(([x, dy]) => [s * x, spring + Math.sqrt((r + .325) ** 2 - x * x) + dy]);
    relief(points, .049);
    if (!low) relief([[0, spring + r + .55], [s * .12, spring + r + .42],
      [s * .065, spring + r + .31], [0, spring + r + .30]], .036);
    const curl = [[-.08, .015], [-.015, -.056], [.09, .026], [.018, .136], [-.145, .126],
      [-.19, -.07], [-.024, -.19], [.145, -.13], [.21, .075], [.14, .25], [-.12, .49],
      [-.17, .69], [-.08, .77], [.025, .677], [-.035, .59]];
    relief(curl.map(([dx, dy]) => [s * (r + .305 + dx - .29 * dy), spring + .29 + dy]), .049);
    work.add(new T.CylinderGeometry(.295, .29, .12, low ? 12 : 20).rotateX(Math.PI / 2)
      .translate(s * (r + .288), spring + .25, z - .077), shade, { shade: 1.02 });
  }
}

function carvePortal(work, r, spring, halfW, depth, yFloor, yRoof, low) {
  const { stone, trim, shade } = work.mat;
  const segments = low ? 16 : 33;
  const pt = (a, radius) => new T.Vector2(Math.cos(a) * radius, spring + Math.sin(a) * radius);
  const arc = (radius, a, b) => Array.from({ length: segments + 1 }, (_, i) => pt(a + (b - a) * i / segments, radius));
  const border = r + .69;
  const start = spring + r + .74;
  const front = [new T.Vector2(-border, yFloor), new T.Vector2(-r, yFloor), ...arc(r, Math.PI, 0),
    new T.Vector2(r, yFloor), new T.Vector2(border, yFloor), new T.Vector2(border, start), new T.Vector2(-border, start)];
  // Two arched screens and a ribbed ceiling leave the full central flight clear.
  const screenDepth = .28;
  const opening = new T.Shape(front);
  const frame = work.frame.clone();
  for (const rear of [false, true]) {
    if (rear) work.frame.multiply(new T.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -depth));
    work.add(new T.ExtrudeGeometry(opening, { depth: screenDepth, bevelEnabled: false }).translate(0, 0, -screenDepth), stone);
    const ring = (inside, outside, z, mat, tint) => {
      const outline = new T.Shape([...arc(inside, Math.PI, 0), ...arc(outside, 0, Math.PI)]);
      work.add(new T.ExtrudeGeometry(outline, { depth: z, bevelEnabled: false }).translate(0, 0, -.006), mat, { shade: tint });
    };
    ring(r - .025, r + .585, .135, trim, .955);
    ring(r + .574, r + .627, .164, shade, .93);
    ring(r - .035, r + .043, .225, trim, .94);
    if (!low) ring(r + .06, r + .097, .185, trim, 1.035);
    gateScrolls(work, r, spring, .191, low);
    // The narrow lights on the avenue side widen into paired casements at the rear.
    work.box(stone, 0, (yRoof + start) / 2, -.12, .34, yRoof - start, .24);
    for (const side of [-1, 1]) {
      const x = side * (border + .17) / 2;
      dormBay(work, x, 0, border - .17, start, yRoof, [{ y: 11.71, width: rear ? 1.06 : .64,
        height: rear ? 1.55 : 1.47, tint: .87,
        open: low ? 0 : (rear ? .96 : .82) }], low);
      work.box(trim, side * (r + .316), (spring + yFloor) / 2, .034, .62, spring - yFloor, .105, { shade: .98 });
      if (!rear) {
        const span = halfW - border;
        const center = side * (halfW + border) / 2;
        work.box(stone, center, (yRoof + yFloor) / 2, .19, span, yRoof - yFloor, .39);
        dormBay(work, center, .64, span, yFloor, yRoof,
          [1.79, 5.07, 8.35, 11.63].map(y => ({ y, width: 1.18, height: 1.66 })), low);
        for (const s of [-1, 1]) {
          const margin = (span - 1.57) / 2;
          const post = center + s * (span - margin) / 2;
          work.box(stone, post, (yRoof + yFloor) / 2, .56, margin, yRoof - yFloor, .44);
          const n = Math.max(2, Math.round(margin / .47));
          const unit = margin / n;
          for (let k = 0; k < n; k++) {
            const x0 = post - margin / 2 + (k + .5) * unit;
            gatePattern(work, x0, yRoof - .495, .785, unit, .48, work.mat.rosette ?? trim);
          }
        }
        work.box(shade, center, -.89, .62, span, 2.33, .43, { shade: .94 });
        work.box(trim, center, .265, .73, span, .19, .33);
        work.box(trim, center, yRoof + .08, .44, span + .07, .66, .85);
        work.box(shade, center, yRoof - .258, .765, span + .06, .064, .22, { shade: .82 });
      }
    }
    work.frame.copy(frame);
  }
  for (const side of [-1, 1]) {
    const span = halfW - r - .32;
    work.box(stone, side * (halfW - span / 2), (yRoof + yFloor) / 2, -depth / 2,
      span, yRoof - yFloor, depth - .025, { shade: .92 });
  }
  work.box(trim, 0, (spring + r + yRoof + .35) / 2, -depth / 2, (r + .49) * 2,
    yRoof - spring - r - .35, depth - .61, { shade: .84 });
  for (let i = 0; i <= 4; i++) {
    const z = -.38 - i * (depth - .76) / 4;
    work.box(shade, 0, spring + r + .22, z, 2 * (r + .36), .28, .24, { shade: .92 });
  }
  work.rod(work.mat.bronze, v(0, spring + r + .15, -depth / 2), v(0, spring + r - .80, -depth / 2), .019);
  work.add(new T.CylinderGeometry(.09, .203, .22, 12).translate(0, spring + r - .88, -depth / 2), work.mat.bronze);
  work.box(trim, 0, spring + r - 1.0, -depth / 2, .245, .056, .245);
}

function towerLights(work, top, loft, depth, low) {
  const { trim, stone, shade, bracket, red, glass } = work.mat;
  const face = work.frame.clone();
  const wall = work.mat.lintel ?? trim;
  const y = top + 1.35;
  const width = 12.20;
  const half = width / 2;
  const dz = depth / 2 - .54;
  work.box(stone, 0, top + loft / 2, -depth / 2, width - .39, loft, 2 * dz - .46);
  for (const rear of [false, true]) {
    work.frame.copy(face).multiply(new T.Matrix4().makeRotationY(rear ? Math.PI : 0)
      .setPosition(0, 0, rear ? -depth + .54 : -.54));
    work.box(wall, 0, top + .18, -.13, width, .36, .37);
    work.box(trim, 0, top + .354, .045, width + .23, .106, .25);
    work.box(wall, 0, top + 2.66, -.108, width, .67, .33);
    let left = -half;
    for (const panes of [3, 3, 4, 3, 3]) {
      const span = (width - 6 * .45) / 16 * panes;
      const center = left + .45 + span / 2;
      work.box(wall, left + .225, y, -.092, .47, 2.1, .36);
      work.box(glass, center, y, -.13, span, 1.96, .068, { shade: [.67, .74, .77] });
      for (const dy of [-.929, .929, -.56, .56]) {
        work.box(red, center, y + dy, -.018, span, Math.abs(dy) > .8 ? .11 : .045, .12);
      }
      for (let i = 0; i <= panes; i++) {
        const x = center + span * (i / panes - .5);
        work.box(red, x, y, -.008, .073, 1.94, .136);
        if (!low && i < panes) {
          work.box(red, x + span / (2 * panes), y, -.04, .024, 1.88, .05, { cast: false });
        }
      }
      gatePattern(work, center, top + 2.625, .066, span + .14, .48, work.mat.frieze ?? trim);
      left += span + .45;
    }
    work.box(wall, half - .225, y, -.092, .47, 2.1, .36);
    for (const side of [-1, 1]) {
      for (const xx of [1.4125, 3.64375, 5.875]) {
        const x = side * xx;
        work.rod(wall, v(x, top + .343, .115), v(x, top + 2.97, .115), .147, {}, low ? 6 : 12);
        work.box(trim, x, top + 2.91, .105, .38, .15, .35);
      }
    }
    work.box(bracket, 0, top + 2.98, .02, width + .29, .15, .64, { shade: .84 });
    for (let i = -6; i <= 6; i++) {
      const x = i * .956;
      work.box(shade, x, top + 3.105, .29, .22, .24, .548, { shade: .76 });
      work.box(bracket, x, top + 3.246, .386, .44, .093, .68);
      if (!low) {
        for (const side of [-1, 1]) {
          work.box(shade, x + side * .19, top + 3.355, .47, .139, .159, .89, { shade: .84 });
        }
      }
    }
    work.box(wall, 0, top + 2.96, .48, .69, .97, .35, { shade: .89 });
    gatePattern(work, 0, top + 2.973, .66, .53, .72, work.mat.rosette ?? trim);
  }
  for (const side of [-1, 1]) {
    work.frame.copy(face).multiply(new T.Matrix4().makeRotationY(side * Math.PI / 2)
      .setPosition(side * half, 0, -depth / 2));
    work.box(stone, 0, top + loft / 2, -.126, 2 * dz, loft, .28);
    for (const sign of [-1, 1]) {
      const x = sign * (dz - .99);
      work.box(red, x, top + .91, .039, .96, 1.82, .1, { shade: .69 });
      work.box(shade, x, top + 1.88, .08, 1.04, .097, .12);
      for (const xx of [dz - .22, dz - 1.71]) {
        const x = sign * xx;
        work.box(trim, x, top + 1.5, .112, .253, 3, .25);
        work.box(trim, x, top + 2.87, .156, .41, .22, .36);
      }
    }
    work.box(wall, 0, top + 2.45, .053, 2 * dz, .33, .11);
    work.box(bracket, 0, top + 3.11, .07, 2 * dz + .45, .41, .41);
    const ventHeight = top + 5.49;
    for (const sign of [-1, 1]) {
      const x = sign * .678;
      work.add(new T.CylinderGeometry(.186, .186, .033, 16).rotateX(Math.PI / 2)
        .translate(x, ventHeight, -1.035), bracket, { shade: .35 });
      work.add(new T.TorusGeometry(.205, .047, 5, 16).translate(x, ventHeight, -1.028), trim);
      if (!low) {
        for (let i = -1; i <= 1; i++) {
          work.box(shade, x, ventHeight + i * .065, -1.009, .325, .016, .023, { shade: .69 });
        }
      }
    }
  }
  work.frame.copy(face);
}

function portalTower(work, portal, low) {
  const { trim, pave, bracket } = work.mat;
  const halfW = portal.towerWidth / 2;
  const radius = portal.width / 2 + .06;
  const top = dormitoryTerrace;
  const depth = portal.through;
  const loft = 3.43;
  work.at(portal.x, 0, portal.z);
  carvePortal(work, radius, 9.82 - radius, halfW, depth, -2.4, top, low);
  work.box(pave, 0, top - .088, -depth / 2, 2 * halfW, .18, depth + .20);
  work.box(trim, 0, top - .038, .26, halfW * 2 + .09, .18, .31);
  for (const side of [-1, 1]) {
    gateStairWall(work, portal, side, low);
    rail(work, side * (halfW - .105), .11, side * (halfW - .105), -depth, top, .419);
  }
  towerLights(work, top, loft, depth, low);
  work.box(bracket, 0, top + loft - .09, -depth / 2, 13.54, .26, depth + .67);
  hipGable(work, { z: -depth / 2, y: top + loft + .28, width: 16.8, depth: depth + 2.45,
    rise: 3.71, ridgeWidth: 10.16, lift: 1.11, low });
}

function stairSection(work, x, width, fromZ, fromY, toZ, toY, count, low, sideWall) {
  const depth = fromZ - toZ;
  const { pave, curb, trim, shade } = work.mat;
  if (!count) {
    work.box(pave, x, toY - .23, (fromZ + toZ) / 2, width, .46, depth, { cast: false });
    return;
  }

  const tread = depth / count;
  const rise = (toY - fromY) / count;
  const o = new T.Vector2(0, -1.23);
  const section = new T.Shape([o, new T.Vector2(depth, -1.23 + toY - fromY),
    new T.Vector2(depth, toY - fromY - .09)]);
  for (let i = count; i >= 0; i--) {
    section.lineTo(tread * i, i * rise - .09);
  }
  section.closePath();
  const mesh = new T.ExtrudeGeometry(section, { depth: width, bevelEnabled: false });
  const local = new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(x - width / 2, fromY, fromZ);
  work.add(mesh, shade, { shade: .95, transform: local });
  for (let i = 0; i < count; i++) {
    const y = fromY + rise * (i + 1);
    const z = fromZ - tread * (i + .5);
    work.box(pave, x, y - .13, z, width, .26, tread + .028, { shade: .95 + (i % 4) * .017, cast: false });
    work.box(trim, x, y - .034, z + tread / 2 + .02, width + .045, .063, .067,
      { shade: 1.045, cast: false });
  }
  if (!sideWall) return;
  for (const side of [-1, 1]) {
    const wallX = x + side * (width / 2 + .055);
    const ramp = new T.Shape([
      new T.Vector2(0, -.54), new T.Vector2(depth, toY - fromY - .54),
      new T.Vector2(depth, toY - fromY + .43), new T.Vector2(0, .43),
    ]);
    const extrude = new T.ExtrudeGeometry(ramp, { depth: .27, bevelEnabled: false });
    const at = new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(wallX - .135, fromY, fromZ);
    work.add(extrude, curb, { transform: at, shade: .94 });
    work.rod(trim, v(wallX, fromY + .46, fromZ), v(wallX, toY + .46, toZ), .104, { shade: 1.02 });
  }
}

function avenueToLibrary(work, low) {
  work.at(0, 0, 0);
  const { library, shade, trim, pave, earth } = work.mat;

  // Two landings are built as thick slabs so the elevated path does not expose underside gaps.
  work.slab(pave, lowerPatio, dormitoryTerrace, .87);
  work.slab(pave, upperPatio, libraryCourt, 1.89);
  for (const border of yingGardenBeds) {
    work.slab(shade, border, libraryCourt - .035, 1.95);
    work.slab(earth, border, yingBedTop, .17, { shade: 1.08, cast: false });
    for (let i = 0; i < border.length; i++) {
      const [x, z] = border[i];
      const [nx, nz] = border[(i + 1) % border.length];
      rail(work, x, z, nx, nz, libraryCourt - .11, .28);
    }
  }

  for (const portal of portalProfiles) {
    const levels = portal.stairs;
    for (let i = 1; i < levels.length; i++) {
      const [fromZ, fromY] = levels[i - 1];
      const [toZ, toY, steps] = levels[i];
      const x = portal === portalProfiles[1] && toZ < -43.9 ? .49 : portal.x;
      const width = usableStairWidth(portal, (fromZ + toZ) / 2) + .24;
      const side = i > 1 && steps > 0 && !(portal === portalProfiles[1] && toZ <= -63.83);
      const gapInPaving = steps === 0 && fromZ <= -43.9 && toZ > -66.62;
      if (!gapInPaving || i === levels.length - 1) {
        const landing = steps ? landingDepth(toZ) : 0;
        stairSection(work, x, width, fromZ, fromY, toZ + landing, toY, steps, low, side);
        if (landing) {
          stairSection(work, x, width, toZ + landing, toY, toZ, toY, 0, low, false);
        }
      }
    }

    for (const s of [-1, 1]) {
      const x = portal.x + s * (portal.width / 2 + .35);
      const y = dormitoryTerrace + .27;
      const endZ = portal.stairs[7][0] + .65;
      // The upper stair is open to the sky. Thin stone coping follows the courtyard edges.
      rail(work, x, -13.15, x, endZ, y, .53);
      for (const z of [-14.1, -20.9, -27.2]) {
        work.box(trim, x, y + .26, z, .50, .75, .48);
      }
    }
  }

  for (const [start, end, z] of [[-50.8, -3.1, -46.55], [3.0, 51.5, -45.90]]) {
    work.box(library, (start + end) / 2, (libraryCourt + dormitoryTerrace) / 2 - .16, z,
      end - start, libraryCourt - dormitoryTerrace + .33, .87, { shade: .89 });
    work.box(trim, (start + end) / 2, libraryCourt - .04, z + .11, end - start, .16, .97);
  }

  // Keep the three gate stair runs exposed through the threshold paving.
  const clipWalkX = (polygon, boundary, keepGreater) => {
    const clipped = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length];
      const insideA = keepGreater ? a[0] >= boundary : a[0] <= boundary;
      const insideB = keepGreater ? b[0] >= boundary : b[0] <= boundary;
      if (insideA) clipped.push(a);
      if (insideA !== insideB) {
        const t = (boundary - a[0]) / (b[0] - a[0]);
        clipped.push([boundary, a[1] + (b[1] - a[1]) * t]);
      }
    }
    const unique = clipped.filter((point, index) => index === 0 ||
      Math.abs(point[0] - clipped[index - 1][0]) > 1e-8 ||
      Math.abs(point[1] - clipped[index - 1][1]) > 1e-8);
    if (unique.length > 1 && Math.abs(unique[0][0] - unique.at(-1)[0]) < 1e-8 &&
        Math.abs(unique[0][1] - unique.at(-1)[1]) < 1e-8) unique.pop();
    return unique;
  };
  const clipWalkBand = (polygon, left, right) =>
    clipWalkX(clipWalkX(polygon, left, true), right, false);
  const channels = portalProfiles.map(portal => {
    const width = usableStairWidth(portal, 2.2) + .24 + .04;
    return [portal.x - width / 2, portal.x + width / 2];
  }).sort((a, b) => a[0] - b[0]);
  const walkMinX = Math.min(...lowerWalk.map(([x]) => x));
  const walkMaxX = Math.max(...lowerWalk.map(([x]) => x));
  let walkStartX = walkMinX;
  for (const [left, right] of channels) {
    const paving = clipWalkBand(lowerWalk, walkStartX, left);
    if (paving.length >= 3) work.slab(pave, paving, -.20, .56, { shade: .91, cast: false });
    walkStartX = right;
  }
  const lastPaving = clipWalkBand(lowerWalk, walkStartX, walkMaxX);
  if (lastPaving.length >= 3) work.slab(pave, lastPaving, -.20, .56, { shade: .91, cast: false });
}
function carvedBeam(work, x, y, z, width, height, low, tint = 1) {
  const { trim, shade, frieze, rosette, lintel = trim } = work.mat;
  const sidePanel = Math.min(height * 1.23, width * .22);
  const middle = width - 2 * sidePanel;
  work.box(lintel, x, y, z - .23, width, height, .46, { shade: tint });
  for (const sign of [-1, 1]) {
    work.box(trim, x, y + sign * (height / 2 - .032), z + .012, width, .064, .09,
      { shade: tint * (sign > 0 ? 1.06 : .88), cast: false });
    engravedPanel(work, rosette, x + sign * (width - sidePanel) / 2, y, z + .012,
      sidePanel - .045, height - .105, tint);
    if (!low) {
      work.box(shade, x + sign * middle / 2, y, z + .034, .056, height - .11, .083,
        { shade: tint, cast: false });
    }
  }
  engravedPanel(work, frieze, x, y, z + .012, middle - .046, height - .105, tint);
}

function engravedPanel(work, material, x, y, z, width, height, shade = 1) {
  if (!material) return;
  work.add(new T.PlaneGeometry(width, height).translate(x, y, z), material,
    { customUV: true, cast: false, shade });
}

function libraryRelief(work, material, outline, z, depth, shade = 1) {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  work.add(geometry.translate(0, 0, z), material, { shade });
}

// Mortised shoulders are silhouetted against the dark, recessed entrance.
function porchSpandrel(work, x, y, z, sign, low) {
  const { trim, shade, rosette } = work.mat;
  const outline = [[-.06, .06], [1.28, .06], [1.28, -.07], [1.15, -.09], [.98, -.23],
    [.85, -.22], [.81, -.14], [.73, -.17], [.62, -.36], [.53, -.40], [.45, -.38],
    [.40, -.32], [.33, -.35], [.25, -.53], [.17, -.57], [.07, -.55], [-.06, -.64]];
  const edge = outline.map(([u, h]) => [x + sign * u, y + h]);
  libraryRelief(work, trim, edge, z - .47, .44, .96);
  if (low) return;
  const molding = edge.slice(2).map(([a, b]) => v(a, b + .069, z - .019));
  work.path(shade, molding, .027, { shade: .73, cast: false }, 4);
  engravedPanel(work, rosette, x + sign * .159, y - .202, z - .012, .315, .337, .92);
  engravedPanel(work, rosette, x + sign * .526, y - .121, z - .012, .213, .211, .94);
}

function libraryPier(work, x, z, low) {
  const { trim, shade, lintel = trim, rosette, frieze } = work.mat;
  // A single continuous shaft with a narrow bevel on the four arrises.
  const foot = 1.485;
  const face = z + .36;
  if (low) work.box(lintel, x, 5.69, z, .65, 8.41, .72);
  else {
    const section = chamfered(.65, .72, .042).map(([a, b]) => [x + a, z + b]);
    work.slab(lintel, section, 9.90, 8.28, { shade: 1.04 });
    work.box(shade, x, foot + .176, z, .764, .22, .819, { shade: .94 });
    for (const offset of [-.25, 0, .25]) {
      work.box(lintel, x + offset, foot + .092, z, .226, .171, .854, { shade: .92 });
    }
    work.box(trim, x, foot + .345, z, .79, .10, .87, { shade: .95 });
    work.box(shade, x, foot + .465, z, .729, .158, .78, { shade: .94 });
    work.box(trim, x, foot + .539, z, .766, .065, .827);
    work.box(trim, x, 8.392, face + .054, .20, .20, .164, { cast: false });
    engravedPanel(work, rosette, x, 8.392, face + .144, .171, .171);
    const cap = new T.PlaneGeometry(.924, .391).rotateZ(Math.PI / 2);
    if (frieze) work.add(cap.translate(x, 9.306, face + .027), frieze, { customUV: true, cast: false });
  }
  work.box(lintel, x, foot + .30, z, .723, .263, .795);
  work.box(lintel, x, 9.806, z + .057, .766, .168, .87, { shade: .89 });
  work.box(trim, x, 9.846, z + .045, .851, .102, .881, { shade: .84 });
}

// One Blender profile is reused on each bay and each face of the octagon.
// Keep the polygon corners split at hard edges and at changes of baked AO.
function bracketGeometry() {
  const { mm, tri, palette, tone, ao } = bracketMesh;
  const paint = palette.map(([r,g,b]) => new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace));
  const position = [], colors = [];
  for (let k = 0; k < tri.length; k++) {
    const i = tri[k] * 3, color = paint[tone[Math.floor(k / 3)]];
    position.push(mm[i] / 1000, mm[i+1] / 1000, mm[i+2] / 1000);
    const visibility = ao[k] / 255;
    colors.push(color.r * visibility, color.g * visibility, color.b * visibility);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(tri.length*2),2));
  g.computeVertexNormals();
  addUV(g,1.66);
  return mergeVertices(g);
}

function libraryBrackets(work, center, width, y, z, count, low, plaque = false) {
  const { bracket, shade } = work.mat;
  const pitch = width / count;
  work.box(bracket, center, y + .785, z + .46, width, .17, .267, { shade: .89 });
  if (plaque) {
    const half = (width - 1.062) / 2;
    for (const sign of [-1, 1]) {
      work.box(bracket, center + sign * (width - half) / 2, y + .995, z + 1.04,
        half, .171, .208, { shade: .78 });
    }
    work.box(bracket, center, y + .995, z + .343, 1.064, .174, .229, { shade: .83 });
  } else {
    work.box(bracket, center, y + .995, z + 1.04, width, .171, .208, { shade: .78 });
  }
  for (let i = 0; i < count; i++) {
    const offset = i - (count - 1) / 2;
    // A carved arm extends 470 mm on either side before scaling. The two
    // inner supports must clear both the writing and the entire stone frame.
    const x = center + offset * pitch + (plaque && Math.abs(offset) < 1 ? Math.sign(offset) * .30 : 0);
    if (!low) {
      const placement = new T.Matrix4().makeScale(Math.min(1.13,pitch*.89),.90,1);
      work.brackets.push(placement.setPosition(x,y,z).premultiply(work.frame));
      continue;
    }
    const half = Math.min(.40, pitch * .28);
    work.box(bracket, x, y + .10, z, .33, .217, .49, { shade: .86 });
    work.box(shade, x, y + .255, z + .166, .219, .158, .89, { shade: .73 });
    work.box(bracket, x, y + .414, z + .35, half * 2, .18, .378, { shade: 1.14 });
    work.box(shade, x, y + .615, z + .431, .16, .228, .843, { shade: .74 });
    work.box(bracket, x, y + .809, z + .794, .20, .209, .63, { shade: 1.09 });
  }
}

function door(work, x, y, z, width, height, low, rotate = 0) {
  const mat = work.mat;
  const outer = work.frame.clone();
  work.frame.multiply(new T.Matrix4().makeRotationY(rotate).setPosition(x, y, z));
  work.box(mat.shade, 0, height / 2, -.12, width + .24, height + .19, .25, { shade: .75 });
  work.box(mat.timber, 0, height / 2, 0, width, height, .17, { shade: .88 });
  for (const side of [-1, 1]) {
    work.box(mat.trim, side * (width / 2 + .12), height / 2, .12, .20, height + .28, .23, { shade: .92 });
    work.box(mat.red, side * width / 4, height * .36, .13, width / 2 - .08, height * .66, .105);
    work.box(mat.glass, side * width / 4, height * .806, .115, width / 2 - .17, height * .27, .097, { shade: .84 });
    work.box(mat.timber, side * width / 4, height * .803, .191, .070, height * .27, .035, { cast: false });
    if (!low) {
      for (let i = 0; i < 5; i++) {
        const localX = side * width / 4 + (i - 2) * width / 11;
        work.box(mat.timber, localX, height * .35, .181, .045, height * .59, .028, { shade: .91, cast: false });
      }
      for (const j of [-1, 1]) {
        work.box(mat.red, side * width / 4, height * (.806 + .048 * j), .193,
          width / 2 - .18, .050, .032, { cast: false });
      }
    }
    work.add(new T.SphereGeometry(.051, 7, 5).translate(side * width * .082, height * .43, .206), mat.metal);
  }
  work.box(mat.trim, 0, height + .092, .11, width + .50, .18, .34);
  work.frame.copy(outer);
}

// Side-wing windows sit inside a shallow, dark reveal. The wall remains a
// single batched solid for performance, while the layered sill, jamb and
// lintel give the exterior face the depth visible in the old-library photos.
function libraryWingWindow(work, x, y, z, width, height, low, narrow, tint) {
  const { shade, trim, glass, timber } = work.mat;
  const paneWidth = Math.max(.18, width - .12);
  const paneHeight = Math.max(.18, height - .12);
  const tone = Math.max(.50, Math.min(1, tint * .76));
  // The reveal sits almost flush with the wall face. The glass is only
  // slightly forward of it, leaving the surrounding stone visibly proud.
  work.box(shade, x, y, z + .094, width + .03, height + .03, .032,
    { shade: .56, cast: false });
  work.box(glass, x, y, z + .112, paneWidth, paneHeight, .022,
    { shade: tone, cast: false });
  work.box(trim, x - width / 2 - .068, y, z + .145, .13, height + .21, .16,
    { shade: .90 });
  work.box(trim, x + width / 2 + .068, y, z + .145, .13, height + .21, .16,
    { shade: .90 });
  work.box(trim, x, y + height / 2 + .068, z + .148, width + .27, .14, .18,
    { shade: .94 });
  work.box(trim, x, y - height / 2 - .073, z + .17, width + .34, .17, .24,
    { shade: .96 });
  if (low) return;
  const bar = narrow ? .045 : .058;
  work.box(timber, x, y, z + .145, bar, paneHeight, .042,
    { shade: .72, cast: false });
  if (!narrow) {
    work.box(timber, x, y, z + .145, paneWidth, bar, .042,
      { shade: .72, cast: false });
    for (const side of [-1, 1]) {
      work.box(timber, x + side * paneWidth * .29, y, z + .145,
        .035, paneHeight, .038, { shade: .68, cast: false });
    }
  }
}
function libraryWingWall(work, x, z, span, height, stories, count, yaw, low, narrow = false) {
  const base = work.frame.clone();
  work.frame.multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
  const mat = work.mat;
  const bay = span / count;
  work.box(mat.library, 0, height / 2 - .04, -.04, span, height + .09, .25);
  work.box(mat.shade, 0, .69, .04, span, 1.38, .38, { shade: .95 });
  for (let j = 0; j <= stories; j++) {
    const floor = 1.6 + j * (height - 2.4) / stories;
    work.box(mat.trim, 0, floor - .10, .082, span, .12, .27, { shade: 1.01 });
  }
  for (let i = 0; i < count; i++) {
    const x = ((i + .5) / count - .5) * span;
    work.box(mat.trim, x - bay / 2 + .08, height * .50, .077, .12, height - 1.3, .19, { shade: .99 });
    for (let j = 0; j < stories; j++) {
      const y = 1.5 + (j + .56) * (height - 2.23) / stories;
      libraryWingWindow(work, x, y, .115, Math.min(bay * .71, narrow ? .92 : 1.6),
        (height - 2.3) / stories * .63, low, narrow, .80 + (i % 3) * .055);
    }
  }
  work.box(mat.trim, 0, height + .03, .20, span, .24, .47, { shade: 1.015 });
  work.frame.copy(base);
}

// The paired leaves, narrow sidelights and two openwork medallions sit well
// behind the columns. The simpler college doors remain a separate design.
function libraryDoor(work, x, z, low) {
  const { glass, timber, bronze, metal, trim, red, lintel = trim } = work.mat;
  const y = 1.485;
  const height = 3.55;
  work.box(lintel, x, y + 1.93, z - .098, 3.61, 3.86, .27, { shade: .70 });
  work.box(timber, x, y + height / 2, z + .04, 2.743, height, .16, { shade: .63 });
  work.box(lintel, x, y + 3.845, z + .003, 3.36, .188, .22, { shade: .78 });
  for (const side of [-1, 1]) {
    const leaf = x + side * .439;
    work.box(timber, leaf, y + 1.09, z + .141, .838, 2.145, .13, { shade: 1.07 });
    work.box(glass, leaf, y + 1.152, z + .208, .708, 1.86, .028,
      { shade: side > 0 ? [.78, .84, .88] : [.50, .57, .60], cast: false });
    const strip = x + side * 1.117;
    work.box(glass, strip, y + 1.187, z + .144, .332, 1.974, .073, { shade: .67, cast: false });
    const emblem = x + side * .743;
    work.box(glass, emblem, y + 2.942, z + .185, 1.035, .939, .06,
      { shade: side > 0 ? [.72, .79, .82] : .64, cast: false });
    for (const h of [.391, .943, 1.081, 1.981]) {
      work.box(red, leaf, y + h, z + .235, .728, .036, .052, { cast: false });
    }
    for (const sign of [-1, 1]) {
      work.box(timber, leaf + sign * .251, y + 1.138, z + .244, .037, 1.862, .058, { cast: false });
      work.box(bronze, x + side * .089, y + 1.323 + sign * .169, z + .294, .042, .038, .162);
    }
    work.rod(metal, v(x + side * .089, y + 1.103, z + .356),
      v(x + side * .089, y + 1.544, z + .356), .026);
    const ring = low ? 1 : 3;
    for (let k = 0; k < ring; k++) {
      work.add(new T.RingGeometry(.219 + k * .101, .264 + k * .101, 8, 1, Math.PI / 8)
        .translate(emblem, y + 2.948, z + .241), k === 1 ? bronze : metal, { cast: false, shade: .91 });
    }
    if (!low) {
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        work.add(new T.RingGeometry(.073, .096, 8).translate(emblem + Math.cos(angle) * .337,
          y + 2.948 + Math.sin(angle) * .337, z + .262), metal, { cast: false });
      }
      for (let k = 0; k < 4; k++) {
        const h = y + .228 + k * .484;
        work.path(bronze, [[0, 0], [.161, .242], [0, .484], [-.161, .242], [0, 0]]
          .map(([a, b]) => v(strip + a, h + b, z + .21)), .015, { cast: false }, 4);
      }
    }
  }
  work.box(timber, x, y + 2.296, z + .189, 2.667, .201, .102, { shade: .91 });
  work.box(bronze, x, y + 2.945, z + .142, .213, .963, .095, { shade: .82 });
  work.box(trim, x, y + .016, z + .159, 2.795, .065, .68, { shade: .82 });
}

function libraryTransom(work, x, z, span, low, center, wing) {
  const { shade, trim, glass, lintel = trim, bronze, libraryWindowFrame } = work.mat;
  carvedBeam(work, x, 6.875, z, span, .635, low, .96);
  carvedBeam(work, x, 8.335, z, span, .762, low, .91);
  work.box(shade, x, 7.581, z - .351, span, .798, .23, { shade: .76 });
  const middle = span * (center ? .485 : 1 / 3);
  const side = (span - middle) / 2;
  for (const sign of [-1, 0, 1]) {
    const mid = x + sign * (middle + side) / 2;
    const width = sign ? side : middle;
    work.box(glass, mid, 7.566, z - .183, width - .095, .707, .077,
      { shade: [.70 + sign * .025, .78 + sign * .03, .81 + sign * .035], cast: false });
    if (sign) {
      work.box(lintel, x + sign * middle / 2, 7.569, z - .19, .168, .791, .401);
    }
    if (!low) {
      for (const edge of [-1, 1]) {
        work.box(libraryWindowFrame, mid + edge * (width / 2 - .267), 7.557, z - .115,
          .028, .682, .056, { cast: false });
        work.box(libraryWindowFrame, mid, 7.563 + edge * .214, z - .101,
          width - .132, .03, .075, { cast: false });
      }
    }
  }
  if (!wing) {
    for (const side of [-1, 1]) porchSpandrel(work, x + side * span / 2, 6.562, z, -side, low);
  }
  libraryBrackets(work, x, span, 8.688, z - .164, center ? 4 : 3, low, center);
}

function libraryBayWindow(work, x, z, low) {
  const { glass, trim, shade, lintel = trim, bronze, libraryWindowFrame } = work.mat;
  const width = 4.58;
  work.box(shade, x, 4.337, z - .372, width + .51, 4.576, .273, { shade: .68 });
  work.box(trim, x, 2.237, z - .098, width + .33, .218, .663, { shade: .90 });
  work.box(lintel, x, 4.968, z - .053, width + .24, .203, .373, { shade: .94 });
  for (let j = -1; j <= 1; j++) {
    const xx = x + j * width / 3;
    for (const [y, height] of [[3.59, 2.557], [5.799, 1.45]]) {
      const high = y > 5;
      work.box(glass, xx, y, z - .182, width / 3 - .083, height, .115,
        { shade: high ? [.76, .83, .87] : [.66 + .035 * j, .74 + .035 * j, .80 + .035 * j], cast: false });
      for (const side of [-1, 1]) {
        work.box(libraryWindowFrame, xx + side * .473, y, z - .095, .043, height, .097, { cast: false });
        work.box(libraryWindowFrame, xx, y + side * (height / 2 - .21), z - .102,
          width / 3 - .091, .047, .108, { cast: false });
        if (!low) {
          const xEdge = xx + side * .59;
          for (const dy of [-.18, .18]) {
            work.box(libraryWindowFrame, xEdge, y + dy * height, z - .093, .216, .041, .077, { cast: false });
          }
          if (high) work.box(libraryWindowFrame, xx + side * .284, y, z - .088, .032, height, .085, { cast: false });
        }
      }
    }
    engravedPanel(work, work.mat.frieze, xx, 4.969, z + .142, width / 3 - .035, .167, .91);
  }
  for (let i = 0; i <= 3; i++) {
    work.box(lintel, x + (i / 3 - .5) * width, 4.381, z - .064, .154, 4.211, .356);
  }
}

// Approximate skylight visibility in the three deep entrance bays. Vertex
// colours stay in local metres, so day and dusk still use the scene lights.
function shadePortico(position, colors) {
  const smooth = T.MathUtils.smoothstep;
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(position.getX(i) - .60), y = position.getY(i), z = position.getZ(i);
    if (z >= -.18 || x > 11.04 || y > 8.15) continue;
    const depth = smooth(-z, .18, 3.82);
    const recess = (1 - smooth(y, 6.60, 8.15)) * (1 - smooth(x, 10.42, 11.04));
    const contact = .28 * (1 - smooth(y, 1.48, 2.25)) + .23 * smooth(y, 5.67, 6.55)
      + .21 * smooth(x, 9.07, 10.43);
    const ambient = 1 - recess * (.63 * depth + (.084 + .25 * contact) * smooth(-z, .18, 1.4));
    const bounce = depth * recess * smooth(y, 2.3, 6.38);
    colors[i*3] *= ambient * (1 + bounce * .33);
    colors[i*3+1] *= ambient * (1 + bounce * .033);
    colors[i*3+2] *= ambient * (1 - bounce * .16);
  }
}

function libraryPorch(work, low) {
  work.inPortico = true;
  const { trim, shade, library, pave, bronze, glass, bracket, lintel = trim } = work.mat;
  const x = .60;
  const landing = 1.485;
  work.box(pave, x, landing - .064, -1.78, 21.25, .128, 3.78, { shade: .92 });
  work.box(library, x, 4.029, -3.881, 21.94, 5.23, .503, { shade: .67 });
  work.box(trim, x, 7.502, -1.998, 22.04, 1.93, 3.37, { shade: .74 });
  work.box(shade, x, 9.139, -.774, 21.91, 1.486, .855, { shade: .57 });
  work.box(bracket, x, 9.726, -.185, 22.07, .442, 1.247, { shade: .84 });
  work.box(bracket, x, 9.907, .514, 22.14, .156, .339, { shade: 1.09 });
  libraryDoor(work, x, -3.619, low);
  for (const side of [-1, 1]) {
    const mid = x + side * 7.61;
    work.box(library, x + side * 10.651, 4.104, -1.921, .589, 5.297, 3.756, { shade: .71 });
    work.box(lintel, x + side * 3.969, 4.13, -3.586, 1.29, 5.24, .34, { shade: .74 });
    work.box(lintel, x + side * 3.969, 6.432, -1.957, 1.576, .368, 3.466, { shade: .78 });
    work.box(bronze, mid, 1.945, -3.373, 4.672, .099, .444, { shade: .88 });
    work.box(shade, mid, 1.729, -3.49, 4.612, .367, .265, { shade: .74 });
    for (const off of [3.40, 4.53, 10.69]) libraryPier(work, x + side * off, -.19, low);
    libraryTransom(work, mid, .058, 5.55, low, false, false);
    for (const off of [3.965, 11.241]) {
      const xx = x + side * off;
      work.box(glass, xx, 7.535, -.207, .607, 1.04, .114, { shade: [.72, .78, .82] });
      for (const [h, size] of [[6.872, .634], [8.33, .756]]) {
        work.box(trim, xx, h, -.19, .667, size, .42, { shade: .84 });
        engravedPanel(work, work.mat.rosette, xx, h, .032, .466, size - .089, .87);
      }
    }
    // Each side pavilion projects in front of the inner colonnade.
    const wing = x + side * 15.56;
    work.box(library, wing, 5.712, -1.749, 8.297, 8.438, 4.732, { shade: .93 });
    work.box(lintel, wing, 1.805, .702, 8.401, .817, .532);
    work.box(lintel, wing, 8.85, .531, 8.08, 1.817, .544, { shade: .66 });
    work.box(bracket, wing, 9.692, .691, 8.499, .46, 1.33, { shade: .81 });
    for (const off of [11.79, 12.94, 18.18, 19.33]) libraryPier(work, x + side * off, .81, low);
    for (const gap of [-3.195, 3.195]) {
      work.box(shade, wing + gap, 5.56, .657, .77, 7.67, .416, { shade: .84 });
      work.box(glass, wing + gap, 7.547, .948, .49, .746, .059, { shade: [.72, .78, .82] });
      for (const h of [6.874, 8.338]) engravedPanel(work, work.mat.rosette, wing + gap, h, .935, .546, .593);
    }
    libraryBayWindow(work, wing, .997, low);
    libraryTransom(work, wing, 1.06, 4.63, low, false, true);
  }
  if (!low) {
    for (let row = 0; row < 6; row++) {
      work.box(shade, x, 6.526, -.485 - .56 * row, 20.99, .028, .026, { shade: .62, cast: false });
    }
    for (let column = -18; column <= 18; column++) {
      work.box(shade, x + column * .56, 6.526, -1.975, .026, .026, 3.19, { shade: .62, cast: false });
    }
  }
  libraryTransom(work, x, .058, 6.191, low, true, false);
  work.box(shade, x, 9, .565, .942, 1.576, .399, { shade: .94 });
  engravedPanel(work, work.mat.plaque, x, 9, .78, .93, 1.57, 1.14);
  work.inPortico = false;
}

// Bring the front ridge clear of the tower and retain both original eave
// lines. The parapet scrolls follow the same ridge in plan and elevation.
const ridgeForward = 1.315, ridgeUp = .59;
function libraryRoofs(work, low) {
  const { trim, glass, ridge, shade, bronze, lintel = trim } = work.mat;
  const frame = work.frame.clone();
  // The back stacks have their own long east-west ridge. At the entrance the
  // transverse roofs of the two lower pavilions present gables to the court.
  hipGable(work, { x: .44, z: -30.56, y: 11.49, width: 55.65, depth: 17.16,
    rise: 3.92, ridgeWidth: 44.92, lift: .86, low });
  hipGable(work, { x: .60, z: -6.66 + ridgeForward, y: 9.876, width: 42.47, depth: 17.26,
    rise: 4.63 + ridgeUp, ridgeWidth: 34.17, lift: .76, ridgeShift: ridgeForward, low });
  const parapet = frame.clone().multiply(new T.Matrix4().makeTranslation(0, ridgeUp, ridgeForward));
  work.frame.copy(parapet);
  work.box(lintel, .60, 14.714, -6.626, 32.42, .673, .647, { shade: .84 });
  work.box(trim, .60, 15.026, -6.624, 32.61, .11, .703, { shade: .91 });
  work.box(trim, .60, 14.736, -6.243, 3.14, .691, .159, { shade: .94 });
  for (const side of [-1, 1]) {
    work.frame.copy(parapet);
    for (const dx of [1.986, 14.669, 15.475]) {
      const xx = .60 + side * dx;
      work.box(shade, xx, 14.735, -6.287, .817, .763, .303);
      if (!low) {
        const spiral = [[-.425, -.295], [.28, -.295], [.28, .291], [-.249, .291],
          [-.249, -.139], [.105, -.139], [.105, .109], [-.077, .109]];
        work.path(trim, spiral.map(([u, h]) => v(xx + side * u, 14.748 + h, -6.118)),
          .063, { cast: false }, 4);
      }
    }
    const x = .60 + side * 15.56;
    work.frame.copy(frame).multiply(new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, 0, -3.317));
    hipGable(work, { y: 9.942, width: 12.74, depth: 12.585, rise: 4.73,
      ridgeWidth: 8.17, lift: .96, low });
    work.frame.copy(frame);
    // Glazed triangular attic with two principal lights and sloping outer bars.
    const z = .822;
    const bottom = 11.716;
    const peak = 14.461;
    libraryRelief(work, lintel, [[x - 3.135, bottom - .21], [x + 3.135, bottom - .21], [x, peak + .137]],
      z - .38, .378, .96);
    libraryRelief(work, glass, [[x - 2.075, bottom + .183], [x + 2.075, bottom + .183], [x, peak - .342]],
      z, .056, [.76, .81, .84]);
    work.box(trim, x, bottom + .122, z + .085, 4.69, .197, .249);
    work.box(lintel, x, bottom + 1.14, z + .087, .143, 2.322, .184);
    work.box(lintel, x, bottom + 1.04, z + .094, 2.96, .142, .152);
    for (const slope of [-1, 1]) {
      work.box(lintel, x + slope * .837, bottom + .893, z + .087, .142, 1.426, .18);
      work.rod(trim, v(x + slope * 2.339, bottom + .092, z + .166),
        v(x, peak - .155, z + .166), .117, { shade: .95 }, 4);
      if (!low) {
        work.box(bronze, x + slope * .423, bottom + 1.03, z + .078, .041, 1.731, .062, { cast: false });
        work.box(bronze, x + slope * 1.32, bottom + .514, z + .078, .035, .741, .061, { cast: false });
      }
    }
    work.box(ridge, x, peak + .117, z - .063, .405, .896, .535);
  }
}

function libraryCrown(work, low) {
  const { roof, ridge, trim, shade, lintel = trim } = work.mat;
  const y = 21.557;
  const rise = 6.031;
  const outer = chamfered(25.62, 23.95, 5.014);
  const top = chamfered(8.049, .91, .222);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const a = outer[i], b = outer[j], c = top[i], d = top[j];
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const slope = Math.hypot((a[0] + b[0] - c[0] - d[0]) / 2, (a[1] + b[1] - c[1] - d[1]) / 2, rise);
    const sample = (u, s) => {
      const mix = T.MathUtils.lerp;
      const lift = 1.217 * Math.abs(2 * u - 1) ** 6 * (1 - s) ** 2;
      return v(mix(mix(a[0], b[0], u), mix(c[0], d[0], u), s),
        y + rise * (.147 * s + .853 * s ** 2.21) + lift,
        mix(mix(a[1], b[1], u), mix(c[1], d[1], u), s));
    };
    sampleSurface(work, roof, sample, span, slope, low, { shade: 1.02 - .031 * (i % 3) });
    fascia(work, sample, low);
    eaveLine(work, sample, span, low);
    const hip = Array.from({ length: 10 }, (_, k) => sample(0, k / 9).add(v(0, .128, 0)));
    work.path(ridge, hip, .168);
    if (!low) {
      for (const t of [.021, .056, .091]) {
        const p = sample(0, t);
        work.add(new T.CylinderGeometry(.066, .144, .281, 6).translate(p.x, p.y + .339, p.z), trim);
      }
    }
  }
  const crest = y + rise;
  work.box(lintel, 0, crest + .259, 0, 8.161, .769, .961, { shade: .94 });
  work.box(trim, 0, crest + .581, 0, 8.29, .138, 1.049);
  for (const side of [-1, 1]) {
    const x = side * 3.858;
    work.box(lintel, x, crest + .314, 0, .945, 1.197, 1.14, { shade: .91 });
    work.box(trim, x, crest + .906, 0, .967, .129, 1.196);
    engravedPanel(work, work.mat.rosette, x, crest + .397, .584, .837, .868, .94);
  }
  // Glazed, ribbed ventilator visible above the straight ridge on modern photos.
  const profile = [[.565, .53], [.565, .781], [.288, .786], [.284, .995]];
  for (let i = 0; i < (low ? 4 : 8); i++) {
    const h = .99 + i * (low ? .40 : .20);
    const r = .269 + .203 * Math.sin((h - .88) * 1.323);
    profile.push([r, h + .038], [r, h + (low ? .217 : .119)], [r * .814, h + (low ? .379 : .185)]);
  }
  profile.push([.387, 2.593], [.381, 2.811], [.317, 2.903], [.017, 2.94]);
  const finial = new T.LatheGeometry(profile.map(([r, h]) => new T.Vector2(r, h)), low ? 8 : 16);
  work.add(finial.translate(0, crest, 0), shade, { shade: .92 });
}

function libraryTurret(work, low) {
  const { library, trim, shade, bronze, glass, bracket, lintel = trim, frieze, rosette } = work.mat;
  const frame = work.frame.clone();
  work.frame.multiply(new T.Matrix4().makeTranslation(.60, 0, -16.3));
  const origin = work.frame.clone();
  const wall = chamfered(21, 21.4, 4.1);
  work.slab(library, wall, 17.85, 6.26, { shade: .94 });
  work.slab(lintel, chamfered(21.42, 21.82, 4.22), 17.693, .192);
  work.slab(trim, chamfered(21.69, 22.09, 4.29), 17.897, .218);
  work.slab(lintel, wall, 20.58, 2.696, { shade: .81 });
  work.slab(trim, chamfered(21.67, 22.07, 4.28), 18.703, .158);
  work.slab(bracket, chamfered(21.39, 21.79, 4.21), 21.51, 1.04, { shade: .71 });
  for (let i = 0; i < wall.length; i++) {
    const [a, b] = wall[i];
    const [c, d] = wall[(i + 1) % wall.length];
    const span = Math.hypot(c - a, d - b);
    const yaw = -Math.atan2(d - b, c - a);
    work.frame.copy(origin).multiply(new T.Matrix4().makeRotationY(yaw)
      .setPosition((a + c) / 2, 0, (b + d) / 2));
    // Five lights on the front and two on each bevel. The other faces follow
    // the same spacing where the photographs do not resolve the mullions.
    const count = i % 2 ? 2 : 5;
    const pitch = span / count;
    work.box(lintel, 0, 18.253, .085, span, .743, .367, { shade: 1.03 });
    for (let j = 0; j <= count; j++) {
      const edge = (j / count - .5) * span;
      work.box(library, edge, 19.22, -.045, .27, 1.153, .25, { shade: .93 });
    }
    work.box(lintel, 0, 20.159, .143, span, .712, .482);
    work.box(library, 0, 20.98, -.045, span, .99, .25, { shade: .97 });
    for (const y of [19.854, 20.469]) work.box(trim, 0, y, .37, span, .096, .173);
    for (let j = 0; j < count; j++) {
      const x = (j + .5) * pitch - span / 2;
      const width = pitch - .48;
      work.box(glass, x, 19.255, .036, width, 1.09, .063,
        { shade: [.76 + .035 * (j % 3), .82 + .035 * (j % 3), .85 + .035 * (j % 3)], cast: false });
      engravedPanel(work, frieze, x, 18.265, .279, width - .058, .514, .96);
      engravedPanel(work, frieze, x, 20.167, .401, width - .077, .498, .97);
      const post = x - pitch / 2;
      if (j) {
        work.rod(trim, v(post, 18.686, .216), v(post, 19.847, .216), .139, { shade: 1.075 }, low ? 6 : 12);
      } else {
        work.box(trim, post + .09, 19.252, .148, .507, 1.217, .653);
      }
      if (!low) {
        work.box(bronze, x, 19.467, .081, width, .043, .071, { cast: false });
        for (const sign of [-1, 1]) {
          work.box(bronze, x + sign * width * .291, 19.259, .079, .04, 1.076, .056, { cast: false });
        }
        work.box(trim, post, 20.091, .416, .235, .186, .18, { cast: false });
        engravedPanel(work, rosette, post, 18.28, .285, .359, .434, .96);
      }
    }
    libraryBrackets(work, 0, span, 20.505, .316, count + 1, low);
    if (i === 4) {
      for (const x of [-3.97, 0, 3.97]) {
        work.box(shade, x, 15.56, .06, .936, .636, .142, { shade: .63 });
        for (const j of [-1, 0, 1]) work.box(lintel, x, 15.57 + j * .168, .134, .972, .074, .12);
      }
    }
  }
  work.frame.copy(origin);
  libraryCrown(work, low);
  work.frame.copy(frame).multiply(new T.Matrix4().makeTranslation(0, ridgeUp, ridgeForward));
  for (const side of [-1, 1]) {
    const x = .60 + side * 9.552;
    const z = -6.551;
    rail(work, x, z, x + side * 3.354, z, 15.035, .741, 'open');
    work.box(lintel, x + side * 3.324, 15.602, z, .542, 1.502, 1.145);
    work.box(trim, x + side * 3.324, 16.355, z, .609, .134, 1.179);
    const scroll = [[-.04, 0], [2.203, 0], [2.203, 2.026], [1.938, 2.12], [1.716, 2.026],
      [1.63, 1.722], [1.389, 1.409], [.837, 1.179], [.284, 1.142], [-.04, .86]];
    libraryRelief(work, lintel, scroll.map(([u, h]) => [x - side * u, 15 + h]), z - .429, .79, .97);
    if (low) continue;
    for (const [u, h, radius] of [[.393, .513, .381], [1.875, 1.819, .285], [1.14, .907, .21]]) {
      const points = Array.from({ length: 19 }, (_, k) => {
        const t = k / 18;
        const r = radius * (1 - t * .895);
        return v(x - side * (u + r * Math.cos(t * 10)), 15 + h + r * Math.sin(t * 10), z + .383);
      });
      work.path(trim, points, .059, { cast: false }, 4);
    }
    work.path(trim, scroll.slice(4, 10).map(([u, h]) => v(x - side * u, 14.932 + h, z + .383)), .067);
  }
}

function oldLibrary(work, low) {
  const { library, trim, shade, pave, lintel = trim } = work.mat;
  // The measured-looking footprint follows the mapped plan. The continuous
  // forecourt stair is built by avenueToLibrary and is intentionally shared.
  work.at(0, libraryCourt, 0);
  work.slab(library, libraryFootprint, 1.45, 2.95);
  work.slab(trim, libraryFootprint, 1.474, .20, { shade: .98 });

  work.at(0, libraryCourt, -66.69);
  work.box(library, 1.10, 5.82, -8.88, 39.55, 8.80, 9.69);
  work.box(library, 1.51, 6.61, -18.25, 27.06, 10.96, 11.11);
  // Leave the rear window wall on the outside of the main mass.
  work.box(library, .44, 6.25, -30.98, 52.87, 10.35, 13.82);
  work.box(trim, .44, 1.64, -30.98, 53.08, .34, 14.05);
  work.box(trim, .44, 11.39, -30.98, 52.95, .25, 14.05, { shade: .87 });

  // Align the solid cores with the outer colonnades. An oversized mass
  // would protrude through the shaded return walls of the central portico.
  for (const x of [-14.96, 16.16]) {
    work.box(library, x, 5.69, -2.13, 8.76, 8.36, 5.49);
    work.box(trim, x, 1.63, .54, 8.86, .37, .45);
    for (const dx of [-3.71, 3.71]) {
      work.box(trim, x + dx, 5.87, .73, .51, 8.18, .46, { shade: .96 });
      work.box(shade, x + dx, 2.11, .93, .74, .86, .49, { shade: .94 });
    }
  }

  libraryPorch(work, low);
  libraryRoofs(work, low);
  libraryTurret(work, low);

  for (const side of [-1, 1]) {
    const frontX = side < 0 ? -18.71 : 20.91;
    const neckX = side < 0 ? -12.06 : 15.00;
    const rearX = side < 0 ? -26.01 : 26.87;
    libraryWingWall(work, frontX, -7.00, 13.96, 9.98, 2, 6, side * Math.PI / 2, low);
    libraryWingWall(work, neckX, -18.53, 9.36, 11.54, 3, 5, side * Math.PI / 2, low, true);
    libraryWingWall(work, rearX, -31.04, 14.49, 11.50, 3, 7, side * Math.PI / 2, low, true);
    const center = side < 0 ? -19.10 : 20.95;
    libraryWingWall(work, center, -23.34, side < 0 ? 13.9 : 11.85, 11.50, 3, 5, 0, low, true);
  }
  libraryWingWall(work, .43, -37.73, 51.8, 11.48, 3, 18, Math.PI, low, true);

  // Keep the broad stair path clear and retain the modest stone handrails.
  work.at(0, libraryCourt, 0);
  const rampPosts = [-8.73, 9.92];
  for (const x of rampPosts) {
    work.box(trim, x, .64, -63.46, .42, 1.27, .48);
    work.box(trim, x, 1.93, -66.48, .49, 1.32, .48);
    work.rod(trim, v(x, .57, -63.54), v(x, 1.97, -66.48), .117);
    work.rod(shade, v(x, .32, -63.54), v(x, 1.72, -66.48), .074);
  }
  work.at(0, libraryCourt, -66.69);
  for (const side of [-1, 1]) {
    const x = side < 0 ? -18.15 : 19.17;
    work.box(lintel, x, 1.672, -1.47, 1.0, .30, 4.38, { shade: .82 });
    work.box(trim, x, 1.846, -1.48, 1.08, .10, 4.42);
  }
}

function academyWing(work, design, low) {
  const { library, trim, shade, pave, earth } = work.mat;
  const { x, z, lower, width, depth, yaw, west } = design;
  const hw = width / 2;
  const hd = depth / 2;
  const courtW = 11.73;
  const courtD = 16.27;
  const buildingH = west ? 10.66 : 10.97;
  const sideWidth = (width - courtW) / 2;
  const sideDepth = (depth - courtD) / 2;
  work.at(x, lower, z, yaw);
  work.box(shade, 0, -.40, 0, width, 2.15, depth, { shade: .89 });
  work.box(earth, 0, .72, 0, courtW, .14, courtD, { shade: west ? .73 : .89 });
  for (const sign of [-1, 1]) {
    const xOfWing = sign * (courtW / 2 + sideWidth / 2);
    const zOfWing = sign * (courtD / 2 + sideDepth / 2);
    work.box(library, xOfWing, buildingH / 2, 0, sideWidth, buildingH, depth);
    work.box(library, 0, buildingH / 2, zOfWing, courtW, buildingH, sideDepth);
    libraryWingWall(work, sign * hw, .0, depth, buildingH, 3, 11, sign * Math.PI / 2, low, true);
    libraryWingWall(work, .0, sign * hd, width, buildingH, 3, 11, sign > 0 ? 0 : Math.PI, low, true);
    libraryWingWall(work, sign * courtW / 2, .0, courtD, buildingH, 3, 6, -sign * Math.PI / 2, low, true);
    libraryWingWall(work, .0, sign * courtD / 2, courtW, buildingH, 3, 5, sign > 0 ? Math.PI : 0, low, true);
    work.box(trim, sign * (hw - .59), buildingH / 2, hd + .12, .53, buildingH, .43, { shade: .96 });
  }
  openCourtRoof(work, { width: width + 2.1, depth: depth + 2.08, insideW: courtW + 2.12,
    insideD: courtD + 2.08, y: buildingH + .29, rise: west ? 4.71 : 5.02, low });
  railRectangle(work, -courtW / 2 - .75, -courtD / 2 - .66, courtW / 2 + .75, courtD / 2 + .66,
    buildingH + 4.38, .40);

  if (west) {
    work.box(library, 0, 3.68, -hd - 4.16, 12.6, 7.73, 9.22);
    hipGable(work, { z: -hd - 4.04, y: 7.79, width: 13.87, depth: 10.61,
      rise: 2.61, ridgeWidth: 8.72, lift: .40, low });
    door(work, hw + .13, .36, -.40, 2.6, 4.55, low, Math.PI / 2);
  } else {
    work.box(library, .05, 1.70, -.19, 7.27, 2.86, 10.69, { shade: .83 });
    work.box(pave, .05, 3.21, -.19, 7.37, .19, 10.74, { shade: .89 });
    door(work, -hw - .13, .48, -.72, 2.7, 4.65, low, -Math.PI / 2);
  }
}

export function makeYing({ grain, low = false } = {}) {
  const root = new T.Group();
  root.name = '樱顶 · 老斋舍与老图书馆';
  const materials = localMaterials(grain);
  const section = (name, build) => {
    const group = new T.Group();
    group.name = name;
    root.add(group);
    const stone = new Stonework(group, materials);
    build(stone);
    stone.finish();
  };

  const names = ['樱园四舍', '樱园三舍', '樱园二舍', '樱园一舍'];
  for (const [i, design] of dormitories.entries()) {
    section(names[i], work => dormitory(work, design, low, 621 + 941 * i));
  }

  const doors = ['鸣岗门', '志德门', '如丰门'];
  for (const [i, design] of portalProfiles.entries()) {
    section(doors[i], work => portalTower(work, design, low));
  }
  section('百步梯与樱顶平台', work => avenueToLibrary(work, low));
  section('老图书馆', work => oldLibrary(work, low));
  section('老法学院', work => academyWing(work, collegeWings[0], low));
  section('老文学院', work => academyWing(work, collegeWings[1], low));
  return root;
}



