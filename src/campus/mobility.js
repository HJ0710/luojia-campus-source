import * as T from 'three';
import { cyl, flatten, group, lcg, mesh, std } from '../core.js';

const axleY = 0.346;
const wheelRadius = 0.346;
const rearX = -0.556;
const frontX = 0.554;
const spacing = 0.84;
const commuterPaints = [0x33484a, 0x663839, 0x354662, 0x686a5e, 0xd1caba];
const yellowPaints = [0xe9b638, 0xf0bb30, 0xd9a73a, 0xf2c64b];
const bluePaints = [0x55b6cc, 0x479ac8, 0x68b8d0, 0x3ca2bb];

function materials() {
  return {
    paint: std(0xffffff, { vertexColors: true, roughness: 0.46, metalness: 0.22 }),
    tire: std(0x292b2a, { roughness: 0.95 }),
    alloy: std(0xb3b9b8, { metalness: 0.66, roughness: 0.46 }),
    steel: std(0x464c4a, { metalness: 0.59, roughness: 0.62 }),
    plastic: std(0x242928, { roughness: 0.87 }),
    basket: std(0x353b37, { roughness: 0.69, metalness: 0.24 }),
    reflector: std(0xffffff, { vertexColors: true, roughness: 0.39, metalness: 0.16 }),
  };
}

function paintGeometry(geometry, shade) {
  const color = new T.Color(shade);
  const count = geometry.attributes.position.count;
  const rgb = new Float32Array(3 * count);
  for (let i = 0; i < rgb.length; i += 3) {
    rgb[i] = color.r;
    rgb[i + 1] = color.g;
    rgb[i + 2] = color.b;
  }
  geometry.setAttribute('color', new T.BufferAttribute(rgb, 3));
  return geometry;
}

function piece(parent, material, geometry, position, shade) {
  if (shade !== undefined) paintGeometry(geometry, shade);
  return mesh(parent, geometry, material, ...position);
}

function block(parent, mat, position, width, height, depth, shade) {
  return piece(parent, mat, new T.BoxGeometry(width, height, depth), position, shade);
}

function line(parent, mat, start, finish, radius, sides, shade) {
  const a = new T.Vector3(...start);
  const b = new T.Vector3(...finish);
  const axis = b.clone().sub(a);
  const length = axis.length();
  const origin = a.lerp(b, 0.5).toArray();
  const cylinder = new T.CylinderGeometry(radius, radius, length, sides, 1, true);
  const part = piece(parent, mat, cylinder, origin, shade);
  part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
  return part;
}

function pathTube(parent, mat, points, radius, low, shade) {
  const curve = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)), false, 'catmullrom', 0.25);
  const geometry = new T.TubeGeometry(curve, low ? 7 : 15, radius, low ? 5 : 8, false);
  return piece(parent, mat, geometry, [0, 0, 0], shade);
}

function wheel(parent, m, x, y, low, { rear = false, city = false, shade }) {
  const wheel = group(parent, x, y, 0);
  const segments = low ? 20 : 42;
  const radius = wheelRadius - 0.020;
  mesh(wheel, new T.TorusGeometry(radius, city ? 0.020 : 0.018, low ? 5 : 8, segments), m.tire);
  mesh(wheel, new T.TorusGeometry(radius - 0.020, 0.0083, low ? 4 : 6, segments), m.alloy);
  const hub = cyl(wheel, m.alloy, 0, 0, 0, rear ? 0.025 : 0.018, rear ? 0.114 : 0.091, low ? 6 : 12);
  hub.rotation.x = Math.PI / 2;
  const spokeCount = low ? 8 : 24;
  for (let i = 0; i < spokeCount; i++) {
    const rimAngle = i / spokeCount * Math.PI * 2;
    const side = i % 2 === 0 ? -1 : 1;
    const hubAngle = rimAngle + side * (low ? 0 : 0.58);
    const r = radius - 0.022;
    line(wheel, m.alloy,
      [Math.cos(hubAngle) * 0.021, Math.sin(hubAngle) * 0.021, side * 0.039],
      [Math.cos(rimAngle) * r, Math.sin(rimAngle) * r, 0],
      low ? 0.0023 : 0.00143, 3);
  }
  for (const side of [-1, 1]) {
    const nut = cyl(wheel, m.steel, 0, 0, side * (rear ? 0.061 : 0.051), 0.014, 0.017, 6);
    nut.rotation.x = Math.PI / 2;
  }
  if (!low) {
    const reflector = block(wheel, m.reflector, [-0.202, -0.128, 0], 0.057, 0.018, 0.022, 0xdd951e);
    reflector.rotation.z = -0.57;
  }
  if (city) {
    const from = rear ? 0.065 : 0.06;
    const sector = rear ? Math.PI * 1.30 : Math.PI * 0.93;
    const fender = new T.TorusGeometry(wheelRadius + 0.017, low ? 0.016 : 0.014, low ? 4 : 7, low ? 12 : 24, sector);
    fender.scale(1, 1, 1.82);
    piece(wheel, m.paint, fender, [0, 0, 0], shade).rotation.z = from;
    const end = from + sector * 0.88;
    const x1 = Math.cos(end) * (wheelRadius + 0.014);
    const y1 = Math.sin(end) * (wheelRadius + 0.014);
    if (!low) for (const sign of [-1, 1]) line(wheel, m.alloy, [0, 0, sign * 0.045], [x1, y1, sign * 0.026], 0.0041, 5);
  }
  return wheel;
}

function basket(parent, m, low, style, origin) {
  const basket = group(parent, ...origin);
  const upperW = style === 1 ? 0.203 : 0.190;
  const lowerW = upperW - 0.040;
  const upperD = 0.162, lowerD = 0.129;
  const y0 = 0, y1 = 0.202;
  const n = low ? 5 : 7;
  for (const z of [-1, 1]) {
    line(basket, m.basket, [-upperD, y1, z * upperW], [upperD, y1, z * upperW], 0.0092, n);
    line(basket, m.basket, [-lowerD, y0, z * lowerW], [lowerD, y0, z * lowerW], 0.007, n);
    const divisions = low ? 3 : 8;
    for (let i = 0; i <= divisions; i++) {
      const f = 2 * i / divisions - 1;
      line(basket, m.basket, [f * lowerD, y0, z * lowerW], [f * upperD, y1, z * upperW], low ? 0.0048 : 0.0034, 4);
    }
    if (!low) {
      for (const t of [0.35, 0.69]) {
        const width = T.MathUtils.lerp(lowerW, upperW, t);
        const depth = T.MathUtils.lerp(lowerD, upperD, t);
        line(basket, m.basket, [-depth, y1 * t, z * width], [depth, y1 * t, z * width], 0.0037, 4);
      }
    }
  }
  for (const x of [-1, 1]) {
    line(basket, m.basket, [x * upperD, y1, -upperW], [x * upperD, y1, upperW], 0.0087, n);
    line(basket, m.basket, [x * lowerD, y0, -lowerW], [x * lowerD, y0, lowerW], 0.007, n);
    const divisions = low ? 3 : 8;
    for (let i = 1; i < divisions; i++) {
      const f = 2 * i / divisions - 1;
      line(basket, m.basket, [x * lowerD, y0, f * lowerW], [x * upperD, y1, f * upperW], low ? 0.0048 : 0.0034, 4);
    }
  }
  for (const z of [-0.11, -0.036, 0.036, 0.11]) {
    line(basket, m.basket, [-lowerD, y0, z], [lowerD, y0, z], 0.0047, 4);
    if (!low) line(basket, m.basket, [z, y0, -lowerW], [z, y0, lowerW], 0.0045, 4);
  }
}

function saddle(parent, m, x, y, low, city) {
  cyl(parent, m.alloy, x, y - 0.027, 0, 0.014, 0.14, low ? 5 : 9);
  const seat = new T.Shape();
  seat.moveTo(0.129, -0.022);
  seat.quadraticCurveTo(0.15, 0, 0.129, 0.022);
  seat.bezierCurveTo(0.075, 0.032, 0.010, 0.028, -0.039, city ? 0.066 : 0.053);
  seat.bezierCurveTo(-0.10, 0.093, -0.146, 0.079, -0.150, 0.012);
  seat.quadraticCurveTo(-0.152, -0.036, -0.120, -0.061);
  seat.bezierCurveTo(-0.067, -0.088, -0.028, -0.041, 0.029, -0.031);
  seat.quadraticCurveTo(0.096, -0.023, 0.129, -0.022);
  const shape = new T.ExtrudeGeometry(seat, { depth: city ? 0.026 : 0.018, curveSegments: low ? 2 : 5,
    bevelEnabled: !low, bevelSegments: 2, bevelSize: 0.010, bevelThickness: 0.008, steps: 1 });
  shape.rotateX(-Math.PI / 2);
  mesh(parent, shape, m.plastic, x + 0.026, y + 0.036, 0);
}

function drivetrain(parent, m, low, city, angle) {
  const crank = [-0.118, 0.339, 0];
  const sprocket = cyl(parent, m.steel, crank[0], crank[1], 0.047, city ? 0.091 : 0.085, 0.027, low ? 11 : 24);
  sprocket.rotation.x = Math.PI / 2;
  const spindle = cyl(parent, m.alloy, crank[0], crank[1], 0, 0.022, 0.146, low ? 6 : 11);
  spindle.rotation.x = Math.PI / 2;
  const rr = 0.044, br = 0.078;
  const chainM = city ? m.plastic : m.steel;
  for (const sign of [-1, 1]) {
    line(parent, chainM, [rearX, axleY + sign * rr, 0.051], [crank[0], crank[1] + sign * br, 0.051], city ? 0.012 : 0.0046, low ? 4 : 6);
  }
  for (const side of [-1, 1]) {
    const delta = 0.155 * side;
    const x = crank[0] + Math.cos(angle) * delta;
    const y = crank[1] + Math.sin(angle) * delta;
    line(parent, m.alloy, [crank[0], crank[1], side * 0.064], [x, y, side * 0.105], 0.0125, low ? 5 : 8);
    block(parent, m.plastic, [x, y, side * 0.146], 0.083, 0.025, 0.092);
    if (!low) {
      for (const mark of [-1, 1]) block(parent, m.reflector, [x + mark * 0.041, y, side * 0.146], 0.005, 0.011, 0.059, 0xc98022);
    }
  }
}

function mainFrame(parent, m, low, style, color) {
  const city = style !== 0;
  const sides = low ? 6 : 10;
  const bb = [-0.118, 0.339, 0];
  const seat = [-0.329, city ? 0.797 : 0.835, 0];
  const headTop = [0.386, city ? 0.821 : 0.856, 0];
  const headBottom = [0.418, city ? 0.68 : 0.741, 0];
  line(parent, m.paint, bb, seat, city ? 0.020 : 0.019, sides, color);
  line(parent, m.paint, headBottom, headTop, city ? 0.023 : 0.020, sides, color);
  line(parent, m.alloy, seat, [seat[0] - 0.038, seat[1] + 0.111, 0], 0.012, sides);
  if (city) {
    pathTube(parent, m.paint, [headBottom, [0.262, 0.60, 0], [0.076, 0.439, 0], [-0.026, 0.402, 0], bb], 0.024, low, color);
    const height = style === 1 ? 0.55 : 0.50;
    pathTube(parent, m.paint, [headTop, [0.218, 0.695, 0], [0.007, height, 0], [-0.132, height - 0.035, 0], [-0.211, height - 0.016, 0]], style === 1 ? 0.024 : 0.020, low, color);
  } else {
    line(parent, m.paint, bb, headBottom, 0.025, sides, color);
    line(parent, m.paint, seat, headTop, 0.019, sides, color);
  }
  for (const side of [-1, 1]) {
    line(parent, m.paint, [rearX, axleY, side * 0.055], [bb[0], bb[1], side * 0.034], city ? 0.0125 : 0.0104, sides, color);
    line(parent, m.paint, [rearX, axleY, side * 0.053], seat, city ? 0.0105 : 0.0096, sides, color);
  }
  if (!low) {
    line(parent, m.steel, [seat[0] + 0.006, seat[1] - 0.017, 0], [seat[0] - 0.003, seat[1] + 0.005, 0], 0.021, 9);
    line(parent, m.steel, [headBottom[0] + 0.005, headBottom[1] - 0.025, 0], headBottom, 0.022, 9);
    pathTube(parent, m.steel, [headTop, [0.219, headTop[1] - 0.060, 0.021], [-0.032, 0.716, 0.025], [rearX + 0.078, 0.545, 0.030]], 0.0027, low);
  }
  saddle(parent, m, seat[0] - 0.042, seat[1] + 0.110, low, city);
}

function steerAndFork(parent, m, low, style, color, yaw) {
  const city = style !== 0;
  const anchorX = 0.382, anchorY = city ? 0.820 : 0.855;
  const front = group(parent, anchorX, anchorY, 0);
  front.rotation.y = yaw;
  const wheelX = frontX - anchorX, wheelY = axleY - anchorY;
  const barY = city ? 0.203 : 0.161;
  const barX = city ? 0.052 : 0.108;
  const sides = low ? 5 : 9;
  for (const side of [-1, 1]) {
    pathTube(front, m.paint, [[0.047, -0.140, side * 0.040], [0.060, wheelY + 0.218, side * 0.052],
      [wheelX - 0.033, wheelY + 0.082, side * 0.056], [wheelX, wheelY, side * 0.059]], 0.0148, low, color);
  }
  line(front, m.alloy, [0.035, -0.135, 0], [0.017, -0.009, 0], 0.021, sides);
  pathTube(front, m.alloy, [[0.003, -0.005, 0], [-0.019, barY * 0.63, 0], [barX - 0.034, barY - 0.018, 0], [barX, barY, 0]], 0.0141, low);
  const gripX = barX - (city ? 0.095 : 0.018);
  for (const side of [-1, 1]) {
    const width = city ? 0.278 : 0.293;
    pathTube(front, m.alloy, [[barX, barY, 0], [barX + 0.031, barY + 0.007, side * 0.108],
      [gripX + 0.027, barY + 0.029, side * 0.201], [gripX - 0.015, barY + 0.045, side * width]], 0.0106, low);
    line(front, m.plastic, [gripX + 0.034, barY + 0.030, side * 0.194], [gripX - 0.017, barY + 0.049, side * (width + 0.005)], 0.0153, sides);
    if (!low) {
      pathTube(front, m.steel, [[gripX + 0.034, barY + 0.031, side * 0.196], [gripX + 0.075, barY + 0.021, side * 0.213],
        [gripX + 0.073, barY + 0.023, side * 0.253]], 0.0048, low);
    }
  }
  if (!low) {
    cyl(front, m.alloy, barX, barY + 0.02, -0.088, 0.022, 0.023, 10);
    pathTube(front, m.steel, [[barX, barY + 0.009, 0.19], [barX + 0.12, 0.123, 0.17],
      [0.158, 0.016, 0.078], [0.079, wheelY + 0.241, 0.041]], 0.0029, low);
    block(front, m.steel, [0.089, wheelY + 0.238, 0], 0.027, 0.024, 0.113);
  }
  wheel(front, m, wheelX, wheelY, low, { city, shade: color });

  if (city) {
    const frontBasket = [0.276, -0.043, 0];
    basket(front, m, low, style, frontBasket);
    for (const side of [-1, 1]) {
      line(front, m.steel, [0.057, -0.220, side * 0.044], [frontBasket[0] + 0.098, frontBasket[1], side * 0.110], 0.0092, sides);
      line(front, m.steel, [barX, barY - 0.022, side * 0.055], [frontBasket[0] - 0.162, 0.145, side * 0.098], 0.0096, sides);
    }
    block(front, m.reflector, [frontBasket[0] + 0.169, 0.063, 0], 0.012, 0.041, 0.072, 0xdedfd3);
  } else {
    block(front, m.plastic, [barX + 0.045, barY + 0.038, 0], 0.064, 0.028, 0.038);
    block(front, m.reflector, [barX + 0.078, barY + 0.038, 0], 0.006, 0.019, 0.026, 0xdde3d7);
  }
}

function rackHardware(parent, m, bikeSlots, low) {
  if (!bikeSlots.length) return;
  const min = bikeSlots[0] - 0.33;
  const max = bikeSlots.at(-1) + 0.33;
  for (const z of [-0.38, 0.27]) {
    block(parent, m.steel, [(min + max) * 0.5, 0.023, z], max - min, 0.046, 0.067);
  }
  for (const x of bikeSlots) {
    for (const side of [-1, 1]) {
      const xx = x + side * 0.098;
      pathTube(parent, m.alloy, [[xx, 0.043, 0.264], [xx, 0.204, 0.157], [xx, 0.393, -0.142],
        [xx, 0.359, -0.255], [xx, 0.053, -0.377]], 0.016, low);
    }
    if (!low) {
      block(parent, m.steel, [x, 0.407, -0.155], 0.214, 0.027, 0.026);
      for (const dx of [-0.16, 0.16]) cyl(parent, m.alloy, x + dx, 0.044, 0.27, 0.012, 0.012, 7);
    }
  }
}

function buildBike(parent, m, low, seed, style) {
  const random = lcg(seed);
  const kind = style ?? Math.floor(random() * 3);
  const city = kind !== 0;
  const available = [commuterPaints, yellowPaints, bluePaints][kind];
  const color = available[Math.floor(random() * available.length)];
  const bank = (random() - 0.49) * (city ? 0.085 : 0.12);
  const bike = group(parent);
  bike.rotation.x = bank;
  wheel(bike, m, rearX, axleY, low, { rear: true, city, shade: color });
  mainFrame(bike, m, low, kind, color);
  steerAndFork(bike, m, low, kind, color, (random() - 0.5) * 0.25);
  drivetrain(bike, m, low, city, Math.PI * 2 * random());

  for (const side of [-1, 1]) {
    if (city) {
      line(bike, m.steel, [rearX + 0.017, axleY + 0.021, side * 0.052], [-0.532, 0.710, side * 0.080], 0.0073, low ? 4 : 6);
    }
  }
  if (city) {
    const rearDeck = block(bike, m.plastic, [-0.550, 0.722, 0], 0.227, 0.029, 0.161);
    rearDeck.rotation.z = 0.033;
    block(bike, m.reflector, [-0.674, 0.719, 0], 0.012, 0.026, 0.075, 0xb92426);
  } else {
    block(bike, m.reflector, [-0.370, 0.850, 0], 0.031, 0.033, 0.029, 0xb6272a);
  }
  const standX = city ? -0.168 : -0.204;
  line(bike, m.steel, [standX, 0.294, 0.035], [standX - 0.116, 0.018, 0.171], 0.0073, low ? 5 : 8);
  block(bike, m.plastic, [standX - 0.116, 0.014, 0.171], 0.028, 0.016, 0.020);
  // Level the sprung tires and the deployed stand as a whole after applying the natural lean.
  bike.updateWorldMatrix(true, true);
  const bounds = new T.Box3().setFromObject(bike, true);
  bike.position.y -= bounds.min.y;
  return bike;
}

// Y up, front wheel toward +X, principal side facing +Z, contact patch at Y=0.
export function makeBike({ low = false, seed = 123 } = {}) {
  const root = new T.Group();
  root.name = '校园自行车';
  buildBike(root, materials(), low, seed);
  return flatten(root);
}

// Each slot is 0.84 m wide. The front tires face about −Z into the rail.
export function makeCycleRack({ low = false, count = 6, seed = 123 } = {}) {
  const root = new T.Group();
  root.name = '校园自行车停放架';
  const m = materials();
  const slots = [];
  const random = lcg(seed + 8452);
  const bikeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 6;
  for (let i = 0; i < bikeCount; i++) {
    const x = (i - (bikeCount - 1) / 2) * spacing;
    const offset = (random() - 0.5) * 0.15;
    const yaw = Math.PI / 2 + offset;
    const bike = buildBike(root, m, low, seed + 173 * i, (i + ((seed >>> 0) % 3)) % 3);
    bike.position.x = x - frontX * Math.cos(yaw);
    bike.position.z = frontX * Math.sin(yaw) - 0.08 + (random() - 0.5) * 0.16;
    bike.rotateOnWorldAxis(new T.Vector3(0, 1, 0), yaw);
    slots.push(x);
  }
  rackHardware(root, m, slots, low);
  return flatten(root);
}
