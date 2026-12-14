import * as T from 'three';
import { box, canvasTexture, group, mesh, std, stoneUV, v } from '../core.js';

// All ornament is drawn locally. One opaque atlas serves both the worker and the
// main-thread renderer. Its gutters keep the stone, timber and tiles apart.
const cells = {
  door: [4, 4, 360, 220], sash: [372, 4, 292, 144],
  fanlight: [4, 232, 440, 88], grid: [4, 328, 312, 178], side: [456, 158, 212, 162],
  lintel: [328, 330, 432, 58], tiles: [328, 396, 432, 52], rail: [328, 456, 432, 48],
  key: [676, 4, 88, 88], carving: [676, 104, 88, 98],
};

function joinery(low) {
  const scale = low ? .5 : 1;
  const map = canvasTexture(768 * scale, 512 * scale, ctx => {
    ctx.scale(scale, scale);
    ctx.fillStyle = '#574139';
    ctx.fillRect(0, 0, 768, 512);
    function area(name, paint) {
      const [x, y, w, h] = cells[name];
      ctx.save();
      ctx.translate(x, y);
      paint(w, h);
      ctx.restore();
    }
    function rect(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function stroke(x, y, w, h, color, weight = 2) {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.strokeRect(x, y, w, h);
    }
    function path(points, color, weight = 2) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.lineWidth = weight;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    function relief(points) {
      path(points, '#817f73', 3.8);
      path(points.map(([x, y]) => [x, y + 2]), '#f0ebe1', 2.2);
    }
    function glaze(x, y, w, h, index) {
      const g = ctx.createLinearGradient(x, y, x + w * .15, y + h);
      g.addColorStop(0, '#384447');
      g.addColorStop(.42, ['#839495', '#958c76', '#778c8b', '#8c9489'][index % 4]);
      g.addColorStop(.70, '#5e6c63');
      g.addColorStop(1, '#434942');
      rect(x, y, w, h, g);
      stroke(x + 1, y + 1, w - 2, h - 2, '#2d2927', 2.5);
    }
    for (const name of ['door', 'sash', 'grid', 'side']) area(name, (w, h) => {
      const door = name === 'door', gable = name === 'grid' || name === 'side';
      const count = gable ? (name === 'grid' ? 3 : 2) : 4;
      const pitch = (w - 6) / count, top = door ? 148 : h - 5;
      rect(0, 0, w, h, '#422c26');
      for (let i = 0; i < count; i++) {
        const x = 3 + i * pitch;
        rect(x + 1, 3, pitch - 2, h - 6, door ? '#713e32' : '#59352b');
        glaze(x + 5, 6, pitch - 10, top - 7, i);
        const cols = gable ? 5 : 3, rows = gable ? 8 : door ? 6 : 4;
        for (let j = 1; j < cols; j++) {
          const u = x + 5 + (pitch - 10) * (gable ? j / cols : j === 1 ? .22 : .78);
          rect(u - 1.3, 6, 2.6, top - 7, '#3c2823');
        }
        for (let j = 1; j < rows; j++) {
          const y = 6 + (top - 7) * j / rows;
          rect(x + 4, y - 1.5, pitch - 8, 3.2, '#382321');
          rect(x + 6, y + 1, pitch - 12, 1, '#956849');
        }
        if (door) {
          for (const [y, height] of [[154, 17], [177, 31]]) {
            rect(x + 7, y, pitch - 14, height, '#603329');
            stroke(x + 7, y, pitch - 14, height, '#362121', 3);
            stroke(x + 10, y + 3, pitch - 20, height - 6, '#925b42');
          }
          rect(x + 1, h - 8, pitch - 2, 5, '#332824');
        }
      }
    });
    area('fanlight', (w, h) => {
      rect(0, 0, w, h, '#412d26');
      for (const [x, width] of [[6, 96], [112, 216], [338, 96]]) {
        glaze(x, 6, width, 76, x === 112 ? 2 : 0);
        stroke(x + 17, 20, width - 34, 48, '#402922', 5);
        for (const dx of [9, width - 9]) {
          for (const y of [30, 54]) rect(x + dx - 10, y - 2, 20, 4, '#402922');
          for (const y of [3, 67]) rect(x + dx - 2, y, 4, 18, '#402922');
        }
        for (const y of [2, 68]) stroke(x + width / 2 - 5, y, 10, 18, '#402922', 4);
      }
    });
    area('lintel', (w, h) => {
      rect(-3, -3, w + 6, h + 6, '#d4cebd');
      rect(0, 0, w, 4, '#a09a8c');
      rect(0, h - 4, w, 3, '#eee9d7');
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s < 0 ? w : 0, 0);
        ctx.scale(s, 1);
        relief([[74, 3], [74, 54]]);
        relief([[10, 29], [23, 18], [50, 18], [63, 29], [50, 40], [23, 40], [10, 29]]);
        relief([[76, 19], [87, 19], [96, 11], [w / 2, 11]]);
        relief([[76, 39], [87, 39], [96, 47], [w / 2, 47]]);
        relief([[111, 11], [101, 21], [108, 29], [101, 37], [111, 47]]);
        ctx.restore();
      }
    });
    area('tiles', (w, h) => {
      rect(-3, -3, w + 6, h + 6, '#3c453c');
      rect(0, 22, w, 8, '#c7c7ad');
      for (let i = 0; i < 12; i++) {
        const x = i * 36 + 18;
        rect(x - 8, 32, 16, 17, '#e2ded0');
        rect(x - 8, 31, 16, 5, '#908775');
        for (const [r, color] of [[15, '#154948'], [12, '#51978a'], [9, '#237974'], [4, '#67a69a']]) {
          ctx.beginPath();
          ctx.arc(x, 10, r, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
        }
      }
    });
    area('rail', (w, h) => {
      rect(-3, -3, w + 6, h + 6, '#434b45');
      for (let x = 0; x < w; x += 18) {
        rect(x, 2, 8, h - 6, '#afae9f');
        rect(x + 1, 2, 3, h - 6, '#ded9c6');
        rect(x + 8, 8, 4, 30, '#787c73');
      }
    });
    area('key', (w, h) => {
      rect(-3, -3, w + 6, h + 6, '#d5d0bf');
      relief([[8, 82], [56, 82], [56, 77], [76, 77], [76, 65], [82, 65], [82, 23], [77, 23], [77, 10],
        [64, 10], [64, 6], [27, 6], [27, 11], [13, 11], [13, 20], [8, 20], [8, 47], [15, 47], [15, 58],
        [26, 58], [26, 64], [49, 64], [49, 57], [56, 57], [56, 32], [43, 32]]);
    });
    area('carving', (w, h) => {
      rect(-3, -3, w + 6, h + 6, '#c5c1b0');
      ctx.lineJoin = 'round';
      for (const y of [0, 7, 14]) relief([[6, 38 + y], [25, 24 + y], [38, 26 + y], [66, 48 + y], [73, 59 + y]]);
      for (const [x, y, size] of [[32, 17, 9], [27, 72, 19], [57, 82, 14]]) {
        relief(Array.from({ length: 35 }, (_, i) => {
          const r = size * (1 - i / 38);
          return [x + Math.cos(i * .32) * r, y + Math.sin(i * .32) * r];
        }));
      }
    });
  });
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  return std(0xffffff, { map, roughness: .71, side: T.DoubleSide });
}

// Each strip has two rows. Gable lights use a curved top and level bottom.
// Their UVs use true height so the lattice stays level under the arch.
function ribbon(parent, material, lower, upper, cell, cast = false, mirror = false, repeat = 1) {
  const xyz = [], uv = [], index = [];
  const [x, y, w, h] = cells[cell] ?? [0, 0, 0, 0];
  const height = cell ? Math.max(...upper.map((p, i) => p.y - lower[i].y)) : 1;
  for (let i = 0; i < lower.length; i++) {
    const a = lower[i], b = upper[i], u = i / (lower.length - 1);
    xyz.push(...a, ...b);
    if (cell) {
      const s = (x + 1 + (mirror ? 1 - u : u) * (w - 2)) / 768;
      const t = 1 - (y + h - 1) / 512;
      uv.push(s, t, s, t + (h - 2) / 512 * (b.y - a.y) / height);
    } else uv.push(u * repeat, 0, u * repeat, 1);
    const k = 2 * i;
    if (i) index.push(k - 2, k, k - 1, k - 1, k, k + 1);
  }
  const geo = new T.BufferGeometry().setIndex(index);
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  mesh(parent, geo, material, 0, 0, 0, cast);
}

function detail(parent, m, cell, x, y, z, width, height, mirror = false) {
  const edge = dy => [v(x - width / 2, y + dy, z), v(x + width / 2, y + dy, z)];
  ribbon(parent, m.detail, edge(-height / 2), edge(height / 2), cell, false, mirror);
}

function masonry(parent, mat, x, y, z, w, h, d) {
  mesh(parent, stoneUV(new T.BoxGeometry(w, h, d), .44), mat, x, y, z);
}

// The four folding leaves share one grid, with raised stiles, a deep reveal
// and a pair of pulls at the central meeting rail.
function opening(face, m, low, x, z, width, bottom, top, type) {
  const h = top - bottom, y = bottom + h / 2, door = type === 'door';
  box(face, m.timber, x, y, z + .032, width, h, .108);
  detail(face, m, type, x, y, z + .094, width - .09, h - .085);
  if (!low || door) {
    for (const i of (door || type === 'sash' ? [-1, 0, 1] : [-1, 1])) {
      const dx = width * (type === 'fanlight' ? .255 : .25) * i;
      box(face, m.timber, x + dx, y, z + .113, .056, h - .05, .06);
    }
  }
  if (door) {
    for (const s of [-1, 1]) {
      box(face, m.iron, x + s * .105, bottom + 1.12, z + .17, .05, .34, .09);
      if (!low) for (const dy of [-.15, .15]) {
        box(face, m.iron, x + s * .105, bottom + 1.12 + dy, z + .136, .087, .07, .093);
      }
    }
  } else if (type !== 'fanlight') {
    masonry(face, m.stone, x, bottom - .072, z + .086, width + .24, .145, .34);
  }
}

function lintel(face, m, low, x, z, width, y) {
  masonry(face, m.trim, x, y + .238, z + .1, width + .22, .48, .33);
  detail(face, m, 'lintel', x, y + .238, z + .272, width + .16, .455);
  if (low) return;
  for (const s of [-1, 1]) {
    const bracket = new T.Shape();
    bracket.moveTo(0, 0);
    bracket.lineTo(0, -.38);
    bracket.quadraticCurveTo(-.34 * s, -.35, -.42 * s, 0);
    bracket.closePath();
    mesh(face, new T.ExtrudeGeometry(bracket, { depth: .19, bevelEnabled: false, curveSegments: 3 }),
      m.trim, x + s * width / 2, y, z + .06);
  }
}

function corbel(face, m, low, x, z) {
  if (low) {
    masonry(face, m.trim, x, 7.04, z + .22, .42, .82, .70);
    masonry(face, m.trim, x, 7.39, z + .39, .68, .22, .99);
    return;
  }
  const support = new T.Shape();
  support.moveTo(-.37, .78);
  support.lineTo(.37, .78);
  support.lineTo(.37, .66);
  support.bezierCurveTo(.23, .64, .12, .50, .08, .32);
  support.bezierCurveTo(.03, .12, -.10, .04, -.25, .05);
  support.lineTo(-.37, .05);
  support.closePath();
  const geometry = new T.ExtrudeGeometry(support, { depth: .58, bevelEnabled: true,
    bevelThickness: .022, bevelSize: .018, bevelSegments: 2, curveSegments: 5 });
  geometry.translate(0, 0, -.29);
  mesh(face, geometry, m.trim, x, 6.55, z + .49);
  masonry(face, m.trim, x, 7.37, z + .39, .76, .17, .96);
  detail(face, m, 'key', x, 7.08, z + .793, .39, .39);
}

function gallery(hall, m, blocks, low, side) {
  const face = group(hall);
  face.rotation.y = side > 0 ? 0 : Math.PI;
  const front = side > 0, z = front ? 13.65 : 13.80;
  const sill = front ? 1.07 : .22;
  // Keep the west door centres and the seven-step approach from the walk mesh.
  const bays = front ? [[0, 5.05, 'door'], [4.66, 2.64, 'sash'], [9.42, 4.13, 'door'], [12.98, 1.73, 'sash']]
    : [[0, 4.62, 'door'], [5.69, 4.62, 'sash'], [11.38, 4.62, 'sash']];
  for (const [cx, width, kind] of bays) {
    for (const s of cx ? [-1, 1] : [1]) {
      const x = s * cx;
      opening(face, m, low, x, z, width, kind === 'door' ? sill : sill + .77, 3.86, kind);
      lintel(face, m, low, x, z, width, 3.86);
    }
  }
  const posts = front ? [2.94, 6.53, 11.73] : [2.845, 8.535, 14.225];
  for (const s of [-1, 1]) {
    for (const d of posts) {
      const x = s * d;
      masonry(face, m.wall, x, 2.23, z, .88, 4.60, .50);
      masonry(face, m.trim, x, 4.32, z + .08, .98, .15, .54);
      masonry(face, m.stone, x, .67, z + .01, .99, 1.03, .53);
    }
    // Corner rooms follow the surveyed returns. Leave the gallery roof exposed.
    const [a, b, c, d] = blocks.find(([u, w, r, t]) =>
      Math.sign(u + w) === s * side && Math.sign(r + t) === side);
    const x = side * (a + b) / 2, depth = d - c, width = b - a, end = side > 0 ? d : -c;
    const centre = end - depth / 2;
    masonry(face, m.wall, x, 2.04, centre, width - .12, 4.72, depth - .16);
    masonry(face, m.stone, x, .25, centre, width, .73, depth);
    masonry(face, m.stone, x, 4.47, centre, width + .42, .3, depth + .42);
    masonry(face, m.trim, x, 4.67, centre, width + .56, .11, depth + .56);
    for (const dx of [-3.32, 0, 3.32]) {
      opening(face, m, low, x + dx, end - .08, 2.29, 1.25, 3.57, 'sash');
      lintel(face, m, low, x + dx, end - .08, 2.29, 3.57);
    }
    const outer = group(face, x + s * (width / 2 - .06), 0, centre);
    outer.rotation.y = s * Math.PI / 2;
    for (const dx of [-2.69, 2.69]) {
      opening(outer, m, low, dx, 0, 3.44, 2.54, 3.52, 'fanlight');
      masonry(outer, m.trim, dx, 3.66, .08, 3.82, .24, .28);
    }
    const inside = group(face, x - s * (width / 2 - .06), 0, end - 2.22);
    inside.rotation.y = -s * Math.PI / 2;
    opening(inside, m, low, 0, 0, 2.31, 1.21, 3.62, 'sash');
    masonry(face, m.wall, s * 19.45, 5.94, 13.02, 4.22, 2.85, .45);
    opening(face, m, low, s * 19.45, 13.25, 2.78, 5.69, 6.50, 'fanlight');
  }
  masonry(face, m.stone, 0, 4.52, z + .31, 29.60, .32, 3.11);
  masonry(face, m.trim, 0, 4.76, z + 1.79, 29.43, .21, .25);
  masonry(face, m.stone, 0, 5.045, z + 1.79, 29.38, .40, .19);
  masonry(face, m.trim, 0, 5.265, z + 1.79, 29.47, .11, .27);
  for (let i = -3; i <= 3; i++) {
    detail(face, m, 'rail', i * 4.18, 5.04, z + 1.893, 4.18, .35);
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * 6.68;
    opening(face, m, low, x, 12.88, 5.52, 4.76, 6.72, 'sash');
    lintel(face, m, low, x, 12.88, 5.52, 6.72);
  }
  for (let i = -2.5; i <= 2.5; i++) {
    const x = i * 6.68;
    masonry(face, m.wall, x, 6.16, 12.88, 1.06, 3.09, .45);
    corbel(face, m, low, x, 12.88);
  }
}

function endDoors(hall, m, low, side) {
  const face = group(hall, side * 21.39, 0, 0);
  face.rotation.y = side * Math.PI / 2;
  for (const x of [-4.53, 0, 4.53]) {
    const width = x ? 2.64 : 4.39;
    opening(face, m, low, x, 0, width, .16, 3.75, 'door');
    lintel(face, m, low, x, 0, width, 3.75);
  }
  masonry(face, m.stone, 0, 4.49, .45, 13.37, .40, 1.66);
  masonry(face, m.trim, 0, 4.76, 1.18, 13.42, .15, .29);
  masonry(face, m.trim, 0, 5.21, 1.18, 13.42, .13, .29);
  for (let i = -1; i <= 1; i++) detail(face, m, 'rail', i * 4.43, 4.985, 1.20, 4.43, .36);
  for (const x of [-5.96, -2.68, 2.68, 5.96]) {
    masonry(face, m.wall, x, 2.21, .04, .69, 4.46, .41);
    masonry(face, m.trim, x, 4.18, .10, .76, .22, .58);
  }
  for (const x of [-5.49, 0, 5.49]) {
    opening(face, m, low, x, .04, x ? 3.58 : 5.36, 4.80, 6.78, 'sash');
  }
  for (const x of [-9.97, -7.87, -3.19, 3.19, 7.87, 9.97]) corbel(face, m, low, x, .035);
}

// Roof bands are closed at the gable ends. The narrow side slopes used to be
// missing, leaving a view into the roof from an oblique or overhead camera.
function roofs(hall, m, low) {
  const n = low ? 6 : 12;
  function pitch(parent, point, width, depth, edge, across = n, rows = low ? 4 : 6) {
    const pos = [], uv = [], indices = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= across; i++) {
        const u = i / across, t = j / rows;
        const p = point(u, t);
        pos.push(...p);
        uv.push((u - .5) * width / 3.12, t * depth / 2.7);
        if (i && j) {
          const b = j * (across + 1) + i, a = b - across - 1;
          indices.push(a - 1, a, b - 1, b - 1, a, b);
        }
      }
    }
    const geo = new T.BufferGeometry().setIndex(indices);
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    mesh(parent, geo, m.tile);
    if (!edge) return;
    const lips = Array.from({ length: across + 1 }, (_, i) => point(i / across, 0));
    const soffit = lips.map(p => p.clone().add(v(0, -.30, -.04)));
    ribbon(parent, m.timber, soffit, lips, null, true);
    ribbon(parent, m.trim, soffit.map(p => p.clone().add(v(0, .08, -edge))), soffit, null, true);
    for (let i = 0; i < across; i++) {
      const a = lips[i].clone(), b = lips[i + 1].clone();
      a.z += .024;
      b.z += .024;
      ribbon(parent, m.detail, [a.clone().add(v(0, -.30, 0)), b.clone().add(v(0, -.30, 0))], [a, b], 'tiles');
    }
  }
  // A separate raised stone verge bounds the five-bay roof lantern.
  function verge(parent, profile, x, width) {
    const path = new T.Shape();
    const points = profile.map(([z, y]) => new T.Vector2(-z, y + .24));
    path.setFromPoints([...points, ...points.slice().reverse().map(p => p.clone().sub(new T.Vector2(0, .38)))]);
    const g = new T.ExtrudeGeometry(path, { depth: width, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    mesh(parent, stoneUV(g, .4), m.trim, x - width / 2, 0, 0);
  }
  masonry(hall, m.trim, 0, 9.40, 0, 33.4, 2.73, 21.86);
  masonry(hall, m.trim, 0, 12.08, 0, 33.45, 2.42, 11.88);
  masonry(hall, m.trim, 0, 15.08, 0, 43.48, .24, .39);
  masonry(hall, m.trim, 0, 15.20, 0, 7.17, .11, .46);
  for (const s of [-1, 1]) {
    const face = group(hall);
    face.rotation.y = s > 0 ? 0 : Math.PI;
    const end = group(hall);
    end.rotation.y = s * Math.PI / 2;
    const base = (u, t) => v((u - .5) * (46.6 - 4 * t),
      7.59 + 1.19 * t ** 1.56 + .53 * Math.abs(2 * u - 1) ** 8 * (1 - t) ** 2,
      16.1 - 5.58 * t);
    pitch(face, base, 46.6, 5.67, 3.40, low ? 8 : 16);
    // Both surfaces use the same hip curve, including its lifted corner.
    const short = (u, t) => v((u - .5) * (32.2 - 11.16 * t),
      7.59 + 1.19 * t ** 1.56 + .53 * Math.abs(2 * u - 1) ** 8 * (1 - t) ** 2,
      23.3 - 2 * t);
    pitch(end, short, 32.2, 2.34, 2.00);
    for (const corner of [0, 1]) {
      const edge = Array.from({ length: 7 }, (_, i) => base(corner, i / 6).add(v(0, .09, 0)));
      const lip = side => edge.map(p => p.clone().add(v(.085 * side, -.055, 0)));
      ribbon(face, m.trim, lip(-1), edge, null, true);
      ribbon(face, m.trim, edge, lip(1), null, true);
    }
    for (const [z, bottom, top] of [[10.93, 9.02, 10.19], [5.94, 12.05, 12.78]]) {
      for (let i = -2; i <= 2; i++) opening(face, m, low, i * 6.59, z, 5.68, bottom, top, 'fanlight');
    }
    for (const [outer, inner, y0, y1] of [[12.03, 5.81, 10.66, 11.85], [6.92, 0, 13.12, 15.02]]) {
      const point = (u, t) => v((u - .5) * 33.82, y0 + (y1 - y0) * (.24 * t + .76 * t ** 1.52),
        T.MathUtils.lerp(outer, inner, t));
      pitch(face, point, 33.82, outer - inner, 1.21);
      for (const d of [-1, 1]) {
        verge(face, [0, .25, .50, .75, 1].map(t => {
          const a = point(.5, t);
          return [a.z, a.y];
        }), d * 16.80, .29);
        masonry(face, m.trim, d * 16.80, y0 + .11, outer - .18, .36, .60, .50);
        masonry(face, m.trim, d * 16.80, y0 + .45, outer - .18, .41, .17, .36);
      }
    }
    // The two flanking wings run uninterrupted from ridge to lower eave.
    for (const d of [-1, 1]) {
      const shoulder = (u, t) => v(d * 19.11 + (u - .5) * 4.94,
        8.77 + 6.25 * (.55 * t + .45 * t ** 1.55), 10.52 * (1 - t));
      pitch(face, shoulder, 4.94, 12.48, 0, 2);
    }
    const shoulderWall = new T.Shape();
    shoulderWall.setFromPoints([[-12.03, 8.66], [-12.03, 10.64], [-6.94, 11.56], [-6.94, 13.12],
      [0, 14.95], [6.94, 13.12], [6.94, 11.56], [12.03, 10.64], [12.03, 8.66]].map(p => new T.Vector2(...p)));
    const g = new T.ExtrudeGeometry(shoulderWall, { depth: .36, bevelEnabled: false });
    mesh(end, stoneUV(g, .4), m.trim, 0, 0, 16.51);
  }
}

function wheelGable(hall, m, low, side) {
  const face = group(hall, side * 21.33, 0, 0);
  face.rotation.y = side * Math.PI / 2;
  const half = [[0,15.22],[1.7,15.11],[3.6,14.75],[6.8,13.82],[8.4,13.55],[8.92,13.55],
    [8.92,13.40],[9.17,13.40],[9.17,13.24],[9.39,13.24],[9.39,13.05],[9.67,13.05],
    [9.67,13.38],[9.89,13.38],[9.89,13.63],[10.13,13.63],[10.13,13.85],[11.55,13.85],
    [11.55,13.67],[11.79,13.67],[11.79,13.42],[11.98,13.42],[11.98,12.02],
    [12.14,11.32],[12.53,10.64],[13.08,10.14],[13.75,9.87],[14.35,9.74],[14.35,9.58],
    [14.53,9.58],[14.53,9.41],[14.69,9.41],[14.69,10.05],[16.06,10.05],[16.06,8.55]];
  const contour = [...half.slice(1).reverse().map(([x,y]) => [-x,y]), ...half,
    [16.06,7.56], [13.28,7.76], [10.52,8.56], [-10.52,8.56], [-13.28,7.76], [-16.06,7.56]];
  const outline = new T.Shape(contour.map(p => new T.Vector2(...p)));
  const g = new T.ExtrudeGeometry(outline, { depth: .54, bevelEnabled: false }).translate(0, 0, -.29);
  mesh(face, stoneUV(g, .34), m.trim);
  masonry(face, m.trim, 0, 8.78, .17, 32.14, .32, .50);
  // A second profile traces the bottom of the tiled arch. The three lights
  // share one spring line and stay completely inside the moulding.
  const arc = x => 12.87 - .0292 * x * x;
  const count = low ? 14 : 24;
  const curve = (elevation, z) => Array.from({ length: count + 1 }, (_, i) => {
    const x = 9.16 * (2 * i / count - 1);
    return v(x, arc(x) + elevation, z);
  });
  ribbon(face, m.stone, curve(-.65, .268), curve(-.54, .268), null, true);
  ribbon(face, m.trim, curve(.08, .265), curve(.33, .265), null, true);
  // Eighty-four tile channels track the projecting arch above the three lights.
  ribbon(face, m.tile, curve(-.08, 1.05), curve(.23, .25), null, true, false, 7);
  const lip = curve(-.08, 1.05);
  for (let i = 0; i < count; i += 2) {
    const edge = lip.slice(i, i + 3);
    ribbon(face, m.detail, edge.map(p => p.clone().add(v(0, -.24, 0))), edge, 'tiles');
  }
  for (const centre of [-5.97, 0, 5.97]) {
    const width = centre ? 3.35 : 5.37;
    const edge = (dy, z) => Array.from({ length: 7 }, (_, i) => {
      const x = centre + width * (i / 6 - .5);
      return v(x, arc(x) - 1.32 + dy, z);
    });
    const top = edge(0, .30);
    ribbon(face, m.detail, top.map(p => p.clone().setY(9.25)), top, centre ? 'side' : 'grid');
    ribbon(face, m.timber, edge(0, .34), edge(.095, .34), null, true);
    masonry(face, m.stone, centre, 9.19, .30, width + .29, .12, .24);
    for (const s of [-1, 1]) {
      const x = centre + s * width / 2, h = arc(x) - 10.48;
      box(face, m.timber, x, 9.24 + h / 2, .32, .08, h, .12);
    }
  }
  const profile = half.slice(0, 6).map(([x,y]) => v(x, y, .34));
  const arris = [...profile.slice(1).reverse().map(p => p.clone().setX(-p.x)), ...profile];
  ribbon(face, m.stone, arris.map(p => p.clone().add(v(0, -.15, 0))), arris, null, true);
  masonry(face, m.trim, 0, 15.17, .24, .49, .68, .43);
  for (const s of [-1, 1]) {
    for (const x of [3.08, 9.1]) {
      masonry(face, m.trim, s * x, arc(x) + .06, .68, .26, .55, 1.02);
      masonry(face, m.trim, s * x, arc(x) - .34, .48, .27, .35, .56);
    }
    masonry(face, m.trim, s * 10.84, 13.93, .05, .89, .18, .78);
    masonry(face, m.trim, s * 10.84, 14.39, .04, 1.01, .78, .95);
    masonry(face, m.trim, s * 10.84, 14.82, .05, 1.09, .09, .99);
    for (const [x, y, size] of [[10.87, 12.93, 1.47], [15.39, 9.42, 1.22]]) {
      masonry(face, m.trim, s * x, y, .31, size + .06, size + .07, .26);
      detail(face, m, 'key', s * x, y, .451, size, size, s < 0);
    }
    if (!low) {
      const scroll = [[7.95,9.01],[8.27,9.40],[8.39,10.09],[8.95,10.39],[9.32,10.30],[9.56,9.94],
        [9.98,9.62],[10.65,9.11],[10.65,9.01]];
      const shape = new T.Shape(scroll.map(([x,y]) => new T.Vector2(s*x,y)));
      mesh(face, stoneUV(new T.ExtrudeGeometry(shape, {depth: .27, bevelEnabled: false}), .4), m.stone, 0, 0, .25);
      detail(face, m, 'carving', s * 9.03, 9.60, .53, 1.35, 1.25, s < 0);
      const reliefLine = (path, radius) => {
        const curve = new T.CatmullRomCurve3(path.map(([x, y]) => v(s * x, y, .574)), false, 'centripetal', .42);
        const relief = new T.TubeGeometry(curve, 42, radius, 6, false);
        mesh(face, relief, m.trim, 0, 0, 0, false);
      };
      reliefLine([[7.82,9.02],[8.18,9.15],[8.32,9.56],[8.72,9.94],[9.30,10.06],
        [9.86,10.47],[10.16,10.39],[10.35,10.02],[10.06,9.73],[9.70,9.86],[9.60,10.16]], .066);
      reliefLine([[8.00,9.18],[8.53,9.10],[9.05,9.30],[9.38,9.62],[9.31,9.91],
        [9.05,10.03],[8.83,9.83],[8.92,9.62],[9.14,9.66]], .043);
    }
  }
}

export function songqingHall(root, m, blocks, low) {
  const hall = group(root);
  m.detail = joinery(low);
  m.wall.color.setHex(0x96968f);
  m.trim.color.setHex(0xd3d0c8);
  m.timber.color.setHex(0x52332a);
  m.tile.color.setHex(0x30878a);
  masonry(hall, m.stone, 0, -.39, 0, 43.28, 1.06, 27.85);
  masonry(hall, m.wall, 0, 2.20, -.075, 42.78, 4.54, 27.45);
  masonry(hall, m.wall, 0, 6.15, 0, 42.86, 3.74, 25.76);
  masonry(hall, m.paving, 0, .919, 13.88, 28.52, .30, .69);
  masonry(hall, m.stone, 0, .45, 13.80, 28.48, .94, .45);
  for (const side of [-1, 1]) {
    gallery(hall, m, blocks, low, side);
    endDoors(hall, m, low, side);
    wheelGable(hall, m, low, side);
  }
  roofs(hall, m, low);
}
