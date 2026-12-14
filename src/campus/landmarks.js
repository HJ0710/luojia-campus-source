import * as T from 'three';
import { songqingHall } from './songqing.js';
import { canvasTexture, flatten, group, lcg, mesh, std, stoneUV, v } from '../core.js';

export const LANDMARKS = Object.freeze({
  songqing: {
    x: 306.80, z: -618.40, yaw: -1.444, elevation: 36.3,
    ways: [103753734], surfaceWays: [1443573669], nodes: [],
  },
  kunpeng: {
    x: 326.8832, z: -663.1344, yaw: 0, elevation: 38.0,
    ways: [], surfaceWays: [], nodes: [13246670884], square: 1495639562,
  },
  wanlin: {
    x: 440.60, z: -430.00, yaw: 0, elevation: 34.4,
    ways: [103752732], surfaceWays: [], nodes: [],
  },
});

const gymApproach = [
  [-19.45, 37.94], [20.22, 37.52], [20.17, 18.08], [14.1, 18.05], [14.13, 14.1],
  [-14.64, 13.94], [-14.68, 18.24], [-19.47, 18.21],
];

export const songqingBlocks = [
  [-21.7, 21.7, -14.02, 13.88],
  [-25.32, -14.68, 6.27, 18.20],
  [14.10, 25.03, 6.36, 18.12],
  [-25.18, -14.37, -18.10, -6.54],
  [14.28, 25.02, -18.29, -6.40],
];

export const kunpengBlocks = [
  [-.84, .84, -.80, .89],
  [-12.5, -7.0, 5.95, 6.42],
  [-7.10, -3.08, 2.85, 4.90],
  [3.08, 7.1, 2.85, 4.90],
];

// The visitor can walk beneath the cantilever. Only the glazing, core and rock base are solid at grade.
export const wanlinBlocks = [
  [-15.5, 6.7, -14.2, 3.8],
  [4.3, 19.9, -8.1, 14.4],
  [-18.8, 22.7, 15.8, 30.7],
  [-19.8, 10.5, 30.7, 42.7],
];

function within(x, z, outline) {
  let inside = false;
  let [u, w] = outline.at(-1);
  for (const [a, b] of outline) {
    if ((b > z) !== (w > z) && x < (u - a) * (z - b) / (w - b) + a) inside = !inside;
    [u, w] = [a, b];
  }
  return inside;
}

export function songqingHeightAt(x, z) {
  if (!within(x, z, gymApproach)) return null;
  if (Math.abs(x) < 8.9 && z < 18.40) return T.MathUtils.clamp((18.4 - z) * .246, 0, 1.07);
  return 0;
}

export function kunpengHeightAt(x, z) {
  if (Math.abs(x) < 3.05 && z >= 1.58 && z < 7.0) {
    return T.MathUtils.clamp((5.93 - z) * .22, 0, .88);
  }
  if (Math.abs(x) < 7.0 && z >= -2.95 && z < 3.45) return .88;
  return null;
}

const museumApproach = [
  [-34.86, -42.72], [-26.90, -44.10], [-19.63, -39.10], [-18.90, -14.55],
  [-22.25, 6.69], [-24.83, 17.14], [-24.69, 31.0], [-7.8, 35.1],
  [-12.8, 41.7], [-36.9, 34.6], [-43.19, 23.48], [-39.02, 4.99], [-36.71, -16.22],
];

export function wanlinHeightAt(x, z) {
  return within(x, z, museumApproach) ? 0 : null;
}

function texture(kind, seed) {
  const rate = 256;
  const data = new Uint8Array(rate * rate * 4);
  const random = lcg(seed);
  for (let y = 0; y < rate; y++) {
    for (let x = 0; x < rate; x++) {
      const u = x / rate;
      const v = y / rate;
      let f = 224 + (random() - .5) * 15 +
        Math.sin(x / 19 + Math.sin(y / 38) * 1.2) * 6 + Math.sin(y / 31 + Math.cos(x / 38)) * 4;
      if (kind === 'roof') {
        const s = (12 * u) % 1;
        const overlap = (6 * v) % 1;
        f = 147 + 91 * Math.sin(Math.PI * s) ** .63 + (overlap < .08 ? -20 : 0) + random() * 10;
      }
      if (kind === 'tile' || kind === 'metal') {
        const count = kind === 'metal' ? 6 : 5;
        const width = kind === 'metal' ? 5 : 4;
        const row = Math.floor(v * count);
        const col = u * width + (kind === 'tile' ? row % 2 * .5 : 0);
        const seam = (v * count) % 1 < .017 || col % 1 < .018;
        f += Math.sin((row * 6.7 + Math.floor(col)) * 39) * (kind === 'metal' ? 6.6 : 7);
        if (kind === 'metal') {
          f += 9 * Math.sin(x * .37 + Math.sin(y * .123) * 3) * Math.cos(y * .46) - random() ** 8 * 23;
        }
        if (seam) f -= kind === 'metal' ? 25 : 22;
      }
      const brightness = T.MathUtils.clamp(f, 0, 255);
      const i = (y * rate + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = brightness;
      data[i + 3] = 255;
    }
  }
  const result = new T.DataTexture(data, rate, rate);
  result.colorSpace = T.SRGBColorSpace;
  result.wrapS = result.wrapT = T.RepeatWrapping;
  result.minFilter = T.LinearMipmapLinearFilter;
  result.magFilter = T.LinearFilter;
  result.generateMipmaps = true;
  result.anisotropy = 8;
  result.needsUpdate = true;
  return result;
}

let maps;
function materials(grain) {
  maps ??= {
    roof: texture('roof', 210),
    mineral: texture('mineral', 468),
    tiles: texture('tile', 145),
    metal: texture('metal', 568),
  };
  return {
    wall: std(0xb9ac89, { map: maps.mineral }),
    trim: std(0xd1cbb5, { map: grain ?? maps.mineral }),
    stone: std(0xa3a199, { map: maps.mineral }),
    darkStone: std(0x858b87, { map: maps.mineral }),
    foundation: std(0x938e80),
    paving: std(0xb5b1a4, { map: maps.tiles }),
    asphalt: std(0x736d60, { map: maps.mineral }),
    tile: std(0x267a77, { map: maps.roof, side: T.DoubleSide, roughness: .53 }),
    ridge: std(0x33827c, { roughness: .55 }),
    bronze: std(0x4d3926),
    timber: std(0x523a30),
    glass: std(0x536e69, { roughness: .40, metalness: .19, emissive: 0x183330, emissiveIntensity: .25, side: T.DoubleSide }),
    iron: std(0x3d413a),
    aluminum: std(0xb4b0a2, { map: maps.metal, metalness: .34, roughness: .66, side: T.DoubleSide }),
    aluminumDim: std(0x8c8177, { map: maps.metal, metalness: .22, roughness: .75, side: T.DoubleSide }),
    terrace: std(0xab9282, { map: maps.tiles }),
    grass: std(0x46552d),
  };
}

function mappedBox(parent, material, x, y, z, width, height, depth, cast = true) {
  const geom = stoneUV(new T.BoxGeometry(width, height, depth), .31);
  return mesh(parent, geom, material, x, y, z, cast);
}

function slab(parent, material, outline, y, depth, cast = true) {
  const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z)));
  const geo = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2).translate(0, y - depth, 0);
  return mesh(parent, stoneUV(geo, .32), material, 0, 0, 0, cast);
}

function strip(parent, material, start, end, radius, sides = 6) {
  const delta = end.clone().sub(start);
  const item = mesh(parent, new T.CylinderGeometry(radius, radius, delta.length(), sides, 1, true),
    material, ...start.clone().lerp(end, .5), false);
  item.quaternion.setFromUnitVectors(v(0, 1, 0), delta.normalize());
  return item;
}

function line(parent, material, points, radius, sides = 6) {
  for (let i = 1; i < points.length; i++) strip(parent, material, points[i - 1], points[i], radius, sides);
}

function smallSteps(parent, m, { x, width, start, end, h0 = 0, h1, count }) {
  const run = (start - end) / count;
  for (let i = 0; i < count; i++) {
    const top = T.MathUtils.lerp(h0, h1, (i + 1) / count);
    mappedBox(parent, m.paving, x, top - .20, start - (i + .5) * run, width, .4, run + .03, false);
    mappedBox(parent, m.trim, x, top - .036, start - i*run + .015, width + .06, .07, .09, false);
  }
}

export function makeSongqing({ grain, low = false } = {}) {
  const root = new T.Group();
  root.name = '宋卿体育馆';
  const m = materials(grain);
  const approach = group(root);
  slab(approach, m.paving, gymApproach, 0, .87, false);
  smallSteps(approach, m, { x:0, width:17.8, start:18.40, end:14.05, h1:1.07, count:7 });
  for (const x of [-9.1, 9.1]) {
    line(approach, m.stone, [v(x,.14,18.6),v(x,1.39,14.05)], .13);
    mappedBox(approach, m.stone, x, .26, 18.60, .5,.52,.50);
  }

  songqingHall(root, m, songqingBlocks, low);
  return flatten(root);
}
function facadeSign(parent, textLines, width, height, center, yaw, color, font = 'sans-serif') {
  if (!globalThis.document && !globalThis.OffscreenCanvas) return;
  const map = canvasTexture(768, 320, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { text, size, position, weight } of textLines) {
      ctx.font = `${weight ?? 600} ${size}px ${font}`;
      ctx.fillText(text, w / 2, h * position, .97 * w);
    }
  });
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  const material = std(0xffffff, { map, transparent: true, alphaTest: .25, roughness: .80, polygonOffset: true,
    polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const sign = mesh(parent, new T.PlaneGeometry(width, height), material, ...center, false);
  sign.rotation.y = yaw;
  return sign;
}

function taperedColumn(parent, material, sections, low) {
  const ring = low ? 9 : 16;
  const coordinates = [];
  const uv = [];
  const index = [];
  for (let j = 0; j < sections.length; j++) {
    const [cy, x, z, rx, rz] = sections[j];
    for (let i = 0; i <= ring; i++) {
      const angle = i * Math.PI * 2 / ring;
      coordinates.push(x + Math.cos(angle) * rx, cy, z + Math.sin(angle) * rz);
      uv.push(i / ring, cy * .53);
      if (j) {
        const a = (j - 1) * (ring + 1) + i;
        const b = j * (ring + 1) + i;
        if (i < ring) index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(coordinates,3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
  geom.setIndex(index);
  geom.computeVertexNormals();
  return mesh(parent, geom, material);
}

function curvedWing(parent, material, side, low) {
  const profile = new T.Shape();
  const x = n => side * n;
  profile.moveTo(x(.06), .04);
  profile.bezierCurveTo(x(.49), -.19, x(.72), .20, x(.76), .59);
  profile.bezierCurveTo(x(.81), .99, x(.79), 1.27, x(.97), 1.59);
  profile.bezierCurveTo(x(1.12), 1.94, x(1.23), 2.08, x(1.25), 2.23);
  profile.quadraticCurveTo(x(1.28), 2.43, x(1.10), 2.39);
  profile.bezierCurveTo(x(.90), 2.40, x(.84), 2.22, x(.81), 2.04);
  profile.bezierCurveTo(x(.65), 1.64, x(.56), 1.30, x(.43), 1.10);
  profile.bezierCurveTo(x(.22), .89, x(.12), .64, x(.06), .04);
  const geometry = new T.ExtrudeGeometry(profile, {
    depth: .15, steps: 1, bevelEnabled: true, bevelThickness: .084, bevelSize: .07,
    bevelSegments: low ? 1 : 3, curveSegments: low ? 4 : 9,
  });
  geometry.translate(0, 0, -.06);
  const wing = mesh(parent, stoneUV(geometry, .59), material, 0, 4.58 + (side > 0 ? -.06 : 0),
    side * .080 - .055);
  wing.rotation.y = side * .35;
  wing.rotation.z = side * -.07;
  wing.scale.x = side < 0 ? .89 : .84;
  wing.rotation.x = .26 + side*.12;
  return wing;
}

export function makeKunpeng({ grain, low = false } = {}) {
  const root = new T.Group();
  root.name = '鲲鹏雕塑';
  const m = materials(grain);

  slab(root, m.paving, [[-7.08,-2.95],[7.06,-2.95],[7.02,3.44],[-7.10,3.44]], .88, 1.18);
  smallSteps(root, m, { x:0, width:6.16, start:5.93, end:1.93, h1:.88, count:6 });
  mappedBox(root,m.stone,0,.083,6.71,6.9,.19,1.63,false);
  for (const s of [-1,1]) {
    mappedBox(root,m.stone,s*5.10,.29,3.89,4.00,.58,2.1);
    mappedBox(root,m.grass,s*5.10,.555,3.88,3.74,.08,1.89,false);
    mappedBox(root,m.stone,s*3.29,.51,4.23,.43,1.04,3.47);
  }

  mappedBox(root, m.darkStone, -9.74, .31, 6.19, 5.54, .68, .47);
  mappedBox(root, m.stone, -9.74, .657, 6.19, 5.72, .11, .57);
  facadeSign(root, [{text:'鯤 鵬 廣 場',size:106,position:.50}],4.79,.74,
    v(-9.74,.37,6.437),0,'#344f47','"KaiTi",serif');

  for (const [y,w,d,h] of [[.96,1.92,1.85,.16],[1.14,1.58,1.47,.20],
    [2.23,1.35,1.27,1.98],[3.263,1.52,1.41,.108],[3.363,1.33,1.18,.119]]) {
    mappedBox(root,m.darkStone,0,y,0,w,h,d);
  }
  for (const y of [1.95,2.61]) {
    mappedBox(root,m.stone,0,y,.639,1.358,.016,.026);
    mappedBox(root,m.stone,.678,y,0,.019,.016,1.286);
  }
  facadeSign(root,[{text:'北冥深廣',size:58,position:.26},{text:'鯤翼垂天',size:58,position:.43},
    {text:'雲搏九萬',size:58,position:.60},{text:'水擊三千',size:58,position:.77}],
  .93,.91,v(0,2.46,.660),0,'#435b50','"KaiTi",serif');

  const rock = std(0x97958c, { map: grain ?? maps.mineral, roughness: .95 });
  taperedColumn(root,rock,[
    [3.37,-.035,.035,.415,.42],
    [3.53,-.035,.025,.37,.36],
    [3.93,-.06,-.004,.252,.265],
    [4.30,-.11,-.085,.217,.255],
    [4.55,-.084,-.03,.28,.318],
    [4.80,-.015,.042,.40,.38],
    [5.01,.037,.097,.361,.407],
    [5.28,.039,.098,.219,.26],
    [5.44,.074,.163,.132,.151],
    [5.50,.085,.179,.099,.105],
    [5.545,.084,.183,.032,.047],
    [5.555,.082,.182,.008,.012],
  ],low);

  curvedWing(root,rock,-1,low);
  curvedWing(root,rock,1,low);
  const crest = new T.Shape([
    new T.Vector2(-.03, 4.10), new T.Vector2(.43, 4.48),
    new T.Vector2(.61,5.17), new T.Vector2(.46,5.26),
    new T.Vector2(.27,4.92), new T.Vector2(-.03, 4.62),
  ]);
  const fin = new T.ExtrudeGeometry(crest, { depth: .15, bevelEnabled: true, bevelSize:.07,
    bevelThickness: .068, bevelSegments:2 });
  mesh(root,stoneUV(fin,.47),rock,0,0,-.29);
  return flatten(root);
}

const museumTop = [
  v(.72,24.30,-55.15), v(2.78,24.5,-50.20), v(16.40,26.45,-18.55),
  v(28.21,28.0,8.92), v(23.13,22.15,28.41), v(10.30,17.32,43.68),
  v(-26.48,18.65,31.07), v(-25.23,19.40,16.48), v(-19.54,20.19,9.07),
  v(-18.08,23.47,-41.30), v(-10.52,23.82,-46.98),
];

const museumBottom = [
  v(.12,12.86,-54.15), v(2.00,12.79,-49.65), v(14.80,7.50,-18.42),
  v(24.25,4.26,8.23), v(20.06,-.13,26.78), v(8.52,-.35,42.94),
  v(-21.48,-.22,31.03), v(-21.16,2.91,16.15), v(-16.29,4.00,8.25),
  v(-16.77,11.52,-39.94), v(-9.93,12.16,-45.92),
];

const museumCourtyard = [
  v(-.44,17.06,-34.55), v(.85,17.06,-32.83), v(6.72,17.06,-12.30),
  v(11.25,17.06,2.90), v(9.56,17.06,16.9), v(4.56,17.06,24.06),
  v(-13.48,17.06,22.53), v(-12.06,17.06,13.76), v(-11.00,17.06,4.37),
  v(-11.45,17.06,-24.35), v(-5.27,17.06,-30.24),
];

function quad(parent, material, a,b,c,d, cast = true) {
  const span = a.distanceTo(b);
  const depth = (a.distanceTo(c) + b.distanceTo(d)) / 2;
  const geom = new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...d],3));
  geom.setAttribute('uv',new T.Float32BufferAttribute([0,0,span/4.1,0,0,depth/3.4,span/4.1,depth/3.4],2));
  geom.setIndex([0,1,2,1,3,2]);
  geom.computeVertexNormals();
  return mesh(parent,geom,material,0,0,0,cast);
}

function curtainWall(parent, m, topStart, topEnd, bottomStart, bottomEnd, { low, columns, door = false }) {
  quad(parent,m.glass,bottomStart,bottomEnd,topStart,topEnd);
  const n = low ? Math.max(4,Math.ceil(columns / 1.6)) : columns;
  const normal = bottomEnd.clone().sub(bottomStart).cross(topStart.clone().sub(bottomStart)).normalize();
  const frame = (a,b,radius) => {
    // Glazing is visible from both the pavilion and the covered square. Keep both faces proud.
    for (const side of [-1,1]) {
      const lift = normal.clone().multiplyScalar(side * .115);
      strip(parent,m.trim,a.clone().add(lift),b.clone().add(lift),radius,4);
    }
  };
  for (let i = 0; i <= n; i++) {
    const t = i/n;
    frame(bottomStart.clone().lerp(bottomEnd,t), topStart.clone().lerp(topEnd,t), .061);
  }
  for (const t of (door ? [.09,.61,.94] : [.055,.48,.96])) {
    frame(bottomStart.clone().lerp(topStart,t),bottomEnd.clone().lerp(topEnd,t),.065);
  }
}

function wanlinSign(parent, index) {
  const next = (index + 1) % museumTop.length;
  const high = museumTop[index].clone().lerp(museumTop[next],.73);
  const low = museumBottom[index].clone().lerp(museumBottom[next],.73);
  const sign = high.clone().lerp(low,.27);
  const tangent = museumTop[next].clone().sub(museumTop[index]);
  const outward = tangent.clone().cross(low.clone().sub(high)).normalize();
  sign.addScaledVector(outward,.13);
  const plate = facadeSign(parent,[
    {text:'WM',size:151,position:.31,weight:900},
    {text:'Wanlin Art Museum',size:55,position:.65,weight:750},
    {text:'万林艺术博物馆',size:50,position:.86,weight:720},
  ],8.08,4.05,sign,0,'#403b34','"Microsoft YaHei",sans-serif');
  if (!plate) return;
  const right = tangent.normalize();
  const up = outward.clone().cross(right).normalize();
  if (up.y < 0) {
    up.negate();
    right.negate();
  }
  plate.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,outward));
}

function museumShell(root, m, low) {
  for (let i = 0; i < museumTop.length; i++) {
    const j = (i + 1) % museumTop.length;
    const a = museumBottom[i], b = museumBottom[j];
    const c = museumTop[i], d = museumTop[j];
    if (i >= 9) {
      curtainWall(root,m,c,d,a,b,{low,columns:Math.max(3,Math.round(c.distanceTo(d)/1.92))});
    } else {
      quad(root,m.aluminum,b,a,d,c);
    }

    const r = museumCourtyard[i], s = museumCourtyard[j];
    if (i >= 2 && i <= 4) {
      const ridgeA = r.clone().lerp(c,.20).setY(r.y + 4.83);
      const ridgeB = s.clone().lerp(d,.20).setY(s.y + 4.83);
      quad(root, m.aluminum, c,d,ridgeA,ridgeB);
      curtainWall(root,m,ridgeA,ridgeB,r,s,{low,columns:Math.ceil(r.distanceTo(s)/1.1)});
    } else {
      quad(root,m.aluminum,r,s,c,d);
    }
    if (i < 8) strip(root,m.darkStone,r.clone().add(v(0,.76,0)),s.clone().add(v(0,.76,0)),.078,4);
  }
  slab(root,m.terrace,museumCourtyard.map(q=>[q.x,q.z]),17.06,.56);
  const shape = new T.Shape(museumBottom.map(p=>new T.Vector2(p.x,p.z)));
  const tri = T.ShapeUtils.triangulateShape(shape.getPoints(),[]);
  const position = [], uv = [];
  for (const [a,b,c] of tri) {
    for (const index of [a,b,c]) {
      const point = museumBottom[index];
      position.push(...point);
      uv.push(point.x / 4,point.z / 3.4);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  mesh(root,g,m.aluminumDim);
  wanlinSign(root,8);
}

function museumLobby(root, m, low) {
  const ground = [v(-15.35,0,-14.06), v(6.67,0,-12.03), v(15.43,0,12.12), v(-17.05,0,12.32)];
  const rim = [v(-18.17,6.15,-15.62), v(6.38,5.54,-11.27), v(15.90,5.05,12.47), v(-19.38,4.12,13.22)];
  slab(root,m.stone,ground.map(p=>[p.x,p.z]),.058,.47,false);
  for (let i = 0; i < ground.length; i++) {
    const j = (i+1) % ground.length;
    curtainWall(root,m,rim[i],rim[j],ground[i],ground[j],
      {low,columns:Math.ceil(rim[i].distanceTo(rim[j])/1.72),door:i===3});
  }
  mappedBox(root,m.wall,9.02,1.65,11.96,15.9,3.51,8.44);
  mappedBox(root,m.glass,-18.29,1.34,-4.2,.49,2.80,3.34);
  for (const z of [-5.66,-4.20,-2.74]) {
    mappedBox(root,m.iron,-18.55,1.39,z,.14,2.92,.08);
  }
  mappedBox(root,m.trim,-18.54,2.87,-4.20,.15,.08,3.17);
}

export function makeWanlin({ grain, low = false } = {}) {
  const root = new T.Group();
  root.name = '万林艺术博物馆';
  const m = materials(grain);
  slab(root,m.paving,museumApproach,0,1.15,false);
  museumShell(root,m,low);
  museumLobby(root,m,low);
  return flatten(root);
}
