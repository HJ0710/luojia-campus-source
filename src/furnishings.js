import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const UP = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, material)
  part.position.set(x, y, z)
  part.castShadow = true
  part.receiveShadow = true
  parent.add(part)
  return part
}

function box(parent, material, w, h, d, x, y, z, radius = 0) {
  const geometry = radius
    ? new RoundedBoxGeometry(w, h, d, 1, radius)
    : new THREE.BoxGeometry(w, h, d)
  geometry.clearGroups()
  return mesh(parent, geometry, material, x, y, z)
}

function cylinder(parent, material, rt, rb, h, x, y, z, segments = 16) {
  const geometry = new THREE.CylinderGeometry(rt, rb, h, segments)
  geometry.clearGroups()
  return mesh(parent, geometry, material, x, y, z)
}

function rod(parent, material, start, end, radius, segments = 8) {
  const a = new THREE.Vector3(...start)
  const b = new THREE.Vector3(...end)
  const delta = b.clone().sub(a)
  const middle = a.addScaledVector(delta, 0.5)
  const part = cylinder(parent, material, radius, radius, delta.length(), ...middle, segments)
  part.quaternion.setFromUnitVectors(UP, delta.normalize())
  return part
}

function turned(parent, material, profile, x = 0, y = 0, z = 0, segments = 20) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([radius, height]) => new THREE.Vector2(radius, height)),
    segments,
  )
  return mesh(parent, geometry, material, x, y, z)
}

function group(name) {
  const model = new THREE.Group()
  model.name = name
  return model
}

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...options })
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function surfaceTexture(kind) {
  const size = 128
  const random = seededRandom(kind === 'wood' ? 21 : kind === 'soil' ? 89 : 61)
  const pixels = new Uint8Array(size * size * 4)
  const stripe = Array.from({ length: size }, () => random() - 0.5)
  const grit = Array.from({ length: size * size }, () => random() - 0.5)
  const at = (x, y) => grit[(y & 127) * size + (x & 127)]

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const grain = at(x, y)
      const cluster = (at(x - 1, y) + at(x, y - 1) + at(x + 1, y) + at(x, y + 1)) / 4
      let r, g, b
      if (kind === 'wood') {
        const curve = Math.sin((x / size) * TAU) * 1.3 + Math.cos((x / size) * TAU * 2) * 0.65
        const line = (y + curve + size) % size
        const fore = Math.floor(line)
        const shade = THREE.MathUtils.lerp(stripe[fore], stripe[(fore + 1) % size], line - fore)
        const ridge = Math.sin(line * TAU / 16) * 4
        const tone = shade * 32 + ridge + grain * 8
        r = 137 + tone
        g = 98 + tone * 0.78
        b = 67 + tone * 0.57
      } else if (kind === 'soil') {
        const speck = random()
        const tone = grain * 17 + cluster * 33 + (speck > 0.982 ? 28 : 0)
        r = 77 + tone
        g = 66 + tone * 0.92
        b = 48 + tone * 0.78
      } else {
        const speck = random()
        const tone = grain * 19 + cluster * 21 + (speck < 0.065 ? -17 : speck > 0.94 ? 10 : 0)
        r = 218 + tone
        g = 215 + tone
        b = 205 + tone
      }
      pixels[i] = r
      pixels[i + 1] = g
      pixels[i + 2] = b
      pixels[i + 3] = 255
    }
  }

  const texture = new THREE.DataTexture(pixels, size, size)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

// The stream owns this image request in both the worker and main-thread paths.
// Transparent print layers can be rendered before the PNG arrives.
export function printTexture(filename) {
  const texture = new THREE.Texture()
  texture.userData.asset = 'props/' + filename
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function print(parent, ink, width, height, x, y, z, xRotation = 0, uvRange) {
  if (ink === null) return null
  const geometry = new THREE.PlaneGeometry(width, height)
  if (uvRange) {
    const [left, top, right, bottom] = uvRange
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, THREE.MathUtils.lerp(left, right, uv.getX(i)),
        THREE.MathUtils.lerp(1 - bottom, 1 - top, uv.getY(i)))
    }
  }
  const part = mesh(parent, geometry, ink, x, y, z)
  part.rotation.x = xRotation
  part.castShadow = false
  return part
}

// Stone profiles have a separate flat normal per cut and metric UVs.
function chamferedProfile(levels, repeat = 0.8) {
  const rings = levels.map(([y, w, d, cut, z = 0]) => {
    const x = w / 2
    d /= 2
    return [
      [-x + cut, y, z + d], [x - cut, y, z + d],
      [x, y, z + d - cut], [x, y, z - d + cut],
      [x - cut, y, z - d], [-x + cut, y, z - d],
      [-x, y, z - d + cut], [-x, y, z + d - cut],
    ]
  })
  const position = []
  const uv = []
  const vertex = (p, s, t) => {
    position.push(...p)
    uv.push(s * repeat, t * repeat)
  }
  for (let j = 1; j < rings.length; j++) {
    for (let i = 0; i < 8; i++) {
      const k = (i + 1) % 8
      const a = rings[j - 1][i]
      const b = rings[j - 1][k]
      const c = rings[j][k]
      const d = rings[j][i]
      const width = Math.hypot(b[0] - a[0], b[2] - a[2])
      const v0 = a[1] + a[2] * 0.47
      const v1 = d[1] + d[2] * 0.47
      const offset = i * 0.163
      vertex(a, offset, v0)
      vertex(b, offset + width, v0)
      vertex(c, offset + width, v1)
      vertex(a, offset, v0)
      vertex(c, offset + width, v1)
      vertex(d, offset, v1)
    }
  }
  for (const [ring, bottom] of [[rings[0], true], [rings.at(-1), false]]) {
    const corners = bottom ? [...ring].reverse() : ring
    for (let j = 1; j < 7; j++) {
      for (const p of [corners[0], corners[j], corners[j + 1]]) vertex(p, p[0], p[2])
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  return geometry
}

function stoneSlab(parent, material, w, h, d, x, y, z, cut = 0.02) {
  const levels = [
    [0, w - cut * 2, d - cut * 2, cut * 0.6],
    [cut, w, d, cut],
    [h - cut, w, d, cut],
    [h, w - cut * 2, d - cut * 2, cut * 0.6],
  ]
  return mesh(parent, chamferedProfile(levels), material, x, y, z)
}

function buildPier(m) {
  const pier = group('石灯柱')
  const stoneLevels = [
    [0, 0.52, 0.52, 0.041], [0.04, 0.55, 0.55, 0.051],
    [0.105, 0.55, 0.55, 0.051], [0.123, 0.524, 0.524, 0.043],
    [0.135, 0.524, 0.524, 0.043], [0.151, 0.548, 0.548, 0.047],
    [0.177, 0.548, 0.548, 0.047], [0.186, 0.512, 0.512, 0.045],
    [0.201, 0.512, 0.512, 0.045], [0.211, 0.541, 0.541, 0.044],
    [0.23, 0.541, 0.541, 0.044], [0.25, 0.505, 0.505, 0.043],
    [2.32, 0.477, 0.477, 0.041], [2.342, 0.494, 0.494, 0.042],
    [2.546, 0.494, 0.494, 0.042], [2.557, 0.479, 0.479, 0.040],
    [2.569, 0.493, 0.493, 0.042], [2.631, 0.493, 0.493, 0.042],
    [2.684, 0.438, 0.438, 0.037], [2.704, 0.405, 0.405, 0.029],
  ]
  mesh(pier, chamferedProfile(stoneLevels), m.pierStone)

  // A continuous fret runs around the four flat faces of the stone neck.
  const fret = [
    [-0.197, 0.01], [-0.147, 0.01], [-0.147, 0.116], [-0.023, 0.116],
    [-0.023, 0.01], [-0.102, 0.01], [-0.102, 0.067], [-0.066, 0.067],
    [-0.066, 0.036],
  ]
  const neck = group('颈部回纹')
  for (const offset of [0, 0.201]) {
    for (let i = 1; i < fret.length; i++) {
      const start = fret[i - 1]
      const end = fret[i]
      rod(neck, m.fret, [start[0] + offset, start[1] + 2.381, 0.2471],
        [end[0] + offset, end[1] + 2.381, 0.2471], 0.0035, 4)
    }
  }
  for (let quarter = 0; quarter < 4; quarter++) {
    const side = neck.clone()
    side.rotation.y = quarter * Math.PI / 2
    pier.add(side)
  }

  turned(pier, m.pierStone, [[0.134, 0], [0.189, 0], [0.208, 0.015], [0.21, 0.043],
    [0.194, 0.059], [0.145, 0.059]], 0, 2.674, 0, 24)
  turned(pier, m.pierStone, [[0.132, 0], [0.197, 0], [0.211, 0.019],
    [0.205, 0.039], [0.174, 0.055], [0, 0.059]], 0, 3.235, 0, 24)
  cylinder(pier, m.smokedGlass, 0.046, 0.047, 0.429, 0, 2.988, 0, 12)
  cylinder(pier, m.darkMetal, 0.073, 0.074, 0.029, 0, 2.775, 0, 12)

  // Opposite helical stone bands leave the characteristic open diamond apertures.
  for (const direction of [-1, 1]) {
    for (const phase of [Math.PI / 4, Math.PI * 1.25]) {
      const positions = []
      const uv = []
      const sides = 54
      const point = (step, edge, inner) => {
        const s = step / sides
        const angle = phase + direction * s * TAU * 1.25
        const bandWidth = 0.035 + 0.012 * Math.pow(Math.cos(angle * 2.05 + phase), 2)
        const y = THREE.MathUtils.clamp(2.708 + 0.548 * s + edge * bandWidth, 2.711, 3.254)
        const radius = (inner ? 0.167 : 0.203) + Math.sin(s * TAU * 2 + phase) * 0.003
        return [Math.cos(angle) * radius, y, Math.sin(angle) * radius]
      }
      const quad = (a, b, c, d, s) => {
        positions.push(...a, ...b, ...c, ...a, ...c, ...d)
        uv.push(s, 0, s + 0.03, 0, s + 0.03, 0.083, s, 0, s + 0.03, 0.083, s, 0.083)
      }
      for (let i = 0; i < sides; i++) {
        const s = i * 0.03
        const a = point(i, -1, false)
        const b = point(i + 1, -1, false)
        const c = point(i + 1, 1, false)
        const d = point(i, 1, false)
        const ai = point(i, -1, true)
        const bi = point(i + 1, -1, true)
        const ci = point(i + 1, 1, true)
        const di = point(i, 1, true)
        if (direction < 0) {
          quad(a, b, c, d, s)
          quad(ai, di, ci, bi, s)
          quad(a, ai, bi, b, s)
          quad(d, c, ci, di, s)
        } else {
          quad(a, d, c, b, s)
          quad(ai, bi, ci, di, s)
          quad(a, b, bi, ai, s)
          quad(d, di, ci, c, s)
        }
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geo.computeVertexNormals()
      mesh(pier, geo, m.pierStone)
    }
  }
  return pier
}

function buildMotto(m, inscription) {
  const motto = group('校训石与花池')
  const plaque = group('校训石')
  plaque.position.z = 8.89
  motto.add(plaque)
  stoneSlab(plaque, m.granite, 3.80, 0.24, 1.37, 0, 0.003, 0.925, 0.033)
  const lower = { y: 0.238, z: 1.587 }
  const upper = { y: 0.769, z: 0.418 }
  mesh(plaque, chamferedProfile([
    [lower.y, 3.773, 1.32, 0.033, lower.z - 0.66],
    [lower.y + 0.032, 3.76, 1.239, 0.032, lower.z - 0.075 - 1.239 / 2],
    [upper.y, 3.68, 0.152, 0.027, upper.z - 0.076],
    [upper.y + 0.032, 3.64, 0.104, 0.024, upper.z - 0.093],
  ]), m.polishedGranite)

  // The relief print lies on the main slope, between the sloped bevels.
  const faceBottomY = lower.y + 0.032
  const faceBottomZ = lower.z - 0.075
  const angle = -Math.atan2(faceBottomZ - upper.z, upper.y - faceBottomY)
  const length = Math.hypot(faceBottomZ - upper.z, upper.y - faceBottomY)
  const centerY = (upper.y + faceBottomY) / 2
  const centerZ = (upper.z + faceBottomZ) / 2
  const nY = -Math.sin(angle)
  const nZ = Math.cos(angle)
  box(plaque, m.polishedGranite, 3.28, length * 0.91, 0.029, 0,
    centerY + nY * 0.009, centerZ + nZ * 0.009, 0.010).rotation.x = angle
  print(plaque, inscription, 3.22, length * 0.85, 0,
    centerY + nY * 0.024, centerZ + nZ * 0.024, angle)

  const bed = group('花池')
  motto.add(bed)
  const backSpan = 6.70 / 8
  for (let i = 0; i < 8; i++) {
    const x = (i + 0.5) * backSpan - 3.35
    stoneSlab(bed, m.granite, backSpan - 0.008, 0.237, 0.268, x, 0.001, -10.35, 0.020)
    stoneSlab(bed, m.polishedGranite, backSpan - 0.007, 0.080, 0.300, x, 0.225, -10.35, 0.014)
  }
  for (const side of [-1, 1]) {
    for (const offset of [2.256, 2.983]) {
      stoneSlab(bed, m.granite, 0.72, 0.237, 0.260, side * offset, 0.001, 10.01, 0.020)
      stoneSlab(bed, m.polishedGranite, 0.72, 0.080, 0.300, side * offset, 0.225, 10.01, 0.014)
    }
    const span = 20.06 / 20
    for (let i = 0; i < 20; i++) {
      const z = -10.20 + (i + 0.5) * span
      stoneSlab(bed, m.granite, 0.260, 0.237, span - 0.008, side * 3.20, 0.001, z, 0.020)
      stoneSlab(bed, m.polishedGranite, 0.300, 0.080, span - 0.007, side * 3.20, 0.225, z, 0.014)
    }
  }
  const soil = new THREE.PlaneGeometry(6.08, 20.045, 12, 40)
  const coordinates = soil.getAttribute('uv')
  const vertices = soil.getAttribute('position')
  const random = seededRandom(109)
  for (let i = 0; i < coordinates.count; i++) {
    coordinates.setXY(i, coordinates.getX(i) * 11, coordinates.getY(i) * 36)
    vertices.setZ(i, (random() - 0.5) * 0.014)
  }
  soil.computeVertexNormals()
  mesh(bed, soil, m.soil, 0, 0.248, -0.165).rotateX(-Math.PI / 2)
  motto.userData.plantingAreas = [
    { minX: -2.97, maxX: 2.97, minZ: -10.08, maxZ: 9.02, y: 0.248 },
    { minX: -2.97, maxX: -2.03, minZ: 9.02, maxZ: 9.77, y: 0.248 },
    { minX: 2.03, maxX: 2.97, minZ: 9.02, maxZ: 9.77, y: 0.248 },
  ]
  return motto
}

function curvedTube(parent, material, points, radius, segments = 14) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  return mesh(parent, new THREE.TubeGeometry(curve, segments, radius, 8, false), material)
}

function buildBench(m) {
  const bench = group('木座椅')
  const width = 1.86
  for (let i = 0; i < 5; i++) {
    const z = -0.171 + i * 0.09
    box(bench, m.wood[i % 3], width, 0.038, 0.083, 0, 0.439 + (z + 0.171) * 0.037, z, 0.008)
  }
  for (let i = 0; i < 4; i++) {
    box(bench, m.wood[(i + 1) % 3], width, 0.067, 0.038, 0,
      0.583 + i * 0.078, -0.236 - i * 0.013, 0.008).rotation.x = -0.16
  }
  for (const x of [-0.685, 0.685]) {
    box(bench, m.darkMetal, 0.102, 0.017, 0.117, x, 0.009, 0.175, 0.006)
    box(bench, m.darkMetal, 0.102, 0.017, 0.117, x, 0.009, -0.194, 0.006)
    box(bench, m.darkMetal, 0.049, 0.049, 0.446, x, 0.402, 0.006, 0.006)
    box(bench, m.darkMetal, 0.048, 0.401, 0.05, x, 0.215, 0.169, 0.006).rotation.x = 0.095
    box(bench, m.darkMetal, 0.047, 0.802, 0.049, x, 0.411, -0.227, 0.006).rotation.x = -0.137
    curvedTube(bench, m.darkMetal, [
      [x, 0.443, 0.182], [x, 0.543, 0.182], [x, 0.588, 0.137],
      [x, 0.595, 0.034], [x, 0.596, -0.170], [x, 0.580, -0.248],
    ], 0.013, 12)
    for (const z of [-0.171, 0, 0.189]) {
      cylinder(bench, m.steel, 0.0045, 0.0045, 0.003, x, 0.459 + (z + 0.171) * 0.037, z, 8)
    }
    for (let i = 0; i < 4; i++) {
      cylinder(bench, m.steel, 0.0048, 0.0048, 0.003, x, 0.583 + i * 0.078, -0.214 - i * 0.013, 8)
        .rotateX(Math.PI / 2)
    }
  }
  return bench
}

function buildLamp(m) {
  const lamp = group('细杆路灯')
  turned(lamp, m.darkMetal, [
    [0, 0.003], [0.151, 0.003], [0.157, 0.017], [0.157, 0.039],
    [0.133, 0.056], [0.093, 0.073], [0.078, 0.107], [0.074, 0.291],
    [0.057, 0.351], [0.044, 0.370],
  ])
  cylinder(lamp, m.darkMetal, 0.028, 0.043, 3.552, 0, 2.137, 0, 16)
  turned(lamp, m.bronze, [[0.044, 0], [0.047, 0.008], [0.047, 0.025], [0.041, 0.035]], 0, 0.355, 0)
  turned(lamp, m.darkMetal, [[0.030, 0], [0.037, 0.009], [0.037, 0.027], [0.027, 0.033]], 0, 3.893, 0)
  for (let i = 0; i < 4; i++) {
    const angle = (i + 0.5) * Math.PI / 2
    cylinder(lamp, m.steel, 0.008, 0.009, 0.011, Math.cos(angle) * 0.139, 0.043,
      Math.sin(angle) * 0.139, 6)
  }
  curvedTube(lamp, m.darkMetal, [
    [0, 3.899, 0], [0, 4.100, 0], [0, 4.295, 0.087], [0, 4.371, 0.269],
    [0, 4.282, 0.477], [0, 4.139, 0.508],
  ], 0.023)
  turned(lamp, m.darkMetal, [
    [0, 0], [0.037, 0], [0.051, -0.023], [0.092, -0.078],
    [0.191, -0.131], [0.220, -0.156], [0.224, -0.178],
    [0.207, -0.190], [0.181, -0.192], [0, -0.192],
  ].reverse(), 0, 4.161, 0.508, 24)
  turned(lamp, m.opal, [
    [0, 0], [0.108, 0], [0.151, 0.014], [0.188, 0.059], [0.194, 0.082],
  ], 0, 3.901, 0.508, 24)
  return lamp
}

function buildSign(m, labels) {
  const sign = group('珞珈山路指示牌')
  cylinder(sign, m.darkMetal, 0.040, 0.046, 2.42, 0, 1.226, 0)
  turned(sign, m.darkMetal, [[0, 0], [0.101, 0], [0.103, 0.012],
    [0.098, 0.027], [0.067, 0.047], [0.055, 0.118], [0.043, 0.142]])
  turned(sign, m.darkMetal, [[0.045, 0], [0.047, 0.017],
    [0.041, 0.036], [0, 0.043]], 0, 2.427)
  const blades = [
    { y: 2.214, width: 1.30, height: 0.268, finish: m.signBlue, top: 0 },
    { y: 1.914, width: 1.30, height: 0.247, finish: m.signGreen, top: 0.25 },
    { y: 1.638, width: 1.30, height: 0.247, finish: m.signGreen, top: 0.50 },
  ]
  for (const blade of blades) {
    box(sign, m.metalBack, blade.width, blade.height, 0.033, 0, blade.y, 0.081, 0.012)
    box(sign, blade.finish, blade.width - 0.020, blade.height - 0.020, 0.009, 0, blade.y, 0.100, 0.004)
    print(sign, labels, blade.width - 0.030, blade.height - 0.024, 0, blade.y, 0.105, 0,
      [0, blade.top, 1, blade.top + 0.25])
    for (const offset of [-0.060, 0.060]) {
      cylinder(sign, m.steel, 0.052, 0.052, 0.024, 0, blade.y + offset, 0)
      box(sign, m.steel, 0.209, 0.026, 0.031, 0, blade.y + offset, 0.057, 0.004)
      for (const x of [-0.083, 0.083]) {
        cylinder(sign, m.steel, 0.007, 0.009, 0.008, x, blade.y + offset, 0.041, 6).rotateX(Math.PI / 2)
      }
    }
    for (const x of [-0.610, 0.610]) {
      cylinder(sign, m.steel, 0.0044, 0.0052, 0.0036, x, blade.y, 0.107, 8).rotateX(Math.PI / 2)
    }
  }
  return sign
}

function buildBin(m, labels) {
  const bin = group('分类双桶')
  box(bin, m.darkMetal, 0.96, 0.052, 0.42, 0, 0.062, 0, 0.011)
  for (const x of [-0.37, 0.37]) {
    box(bin, m.darkMetal, 0.118, 0.039, 0.27, x, 0.02, -0.013, 0.006)
  }
  const compartments = [
    { x: -0.234, paint: m.recycle, uv: [0, 0.75, 0.5, 1] },
    { x: 0.234, paint: m.waste, uv: [0.5, 0.75, 1, 1] },
  ]
  for (const { x, paint, uv } of compartments) {
    box(bin, paint, 0.439, 0.684, 0.395, x, 0.414, 0, 0.025)
    box(bin, m.darkMetal, 0.459, 0.051, 0.421, x, 0.782, -0.005, 0.013)
    box(bin, m.darkMetal, 0.459, 0.039, 0.427, x, 0.951, -0.005, 0.013).rotation.x = -0.036
    box(bin, m.darkMetal, 0.448, 0.151, 0.023, x, 0.864, -0.192, 0.006)
    for (const edge of [-0.211, 0.211]) {
      box(bin, m.darkMetal, 0.025, 0.151, 0.392, x + edge, 0.864, -0.012, 0.006)
    }
    box(bin, m.metalBack, 0.318, 0.046, 0.021, x, 0.899, -0.038, 0.006).rotation.x = -0.4
    box(bin, paint, 0.383, 0.595, 0.013, x, 0.410, 0.196, 0.010)
    box(bin, m.darkMetal, 0.033, 0.018, 0.007, x + 0.146, 0.625, 0.204, 0.003)
    print(bin, labels, 0.274, 0.204, x, 0.484, 0.206, 0, uv)
  }
  return bin
}

/**
 * Meter-scale props with ground at y=0 and their fronts toward +Z.
 * The optional stone map is shared and retains its caller-defined sampling.
 */
export function makeFurnishings(stoneMap = null) {
  const granite = surfaceTexture('granite')
  const wood = surfaceTexture('wood')
  const stone = { map: stoneMap || granite, bumpMap: granite, bumpScale: 0.018 }
  const m = {
    pierStone: material(0xf8f6ed, { ...stone, roughness: 0.90 }),
    granite: material(0xe0dcd3, { ...stone, roughness: 0.86 }),
    polishedGranite: material(0xf1ede5, { ...stone, roughness: 0.66, bumpScale: 0.011 }),
    fret: material(0x8d8b81),
    soil: material(0xfff9ee, { map: surfaceTexture('soil'), roughness: 0.99 }),
    wood: [0xf1e4d5, 0xfff2db, 0xe8d8d2].map(color =>
      material(color, { map: wood, roughness: 0.78, bumpMap: wood, bumpScale: 0.008 })),
    darkMetal: material(0x303532, { metalness: 0.46, roughness: 0.48 }),
    steel: material(0x858784, { metalness: 0.62, roughness: 0.38 }),
    metalBack: material(0x666e6b, { metalness: 0.49, roughness: 0.53 }),
    bronze: material(0x555447, { metalness: 0.62, roughness: 0.43 }),
    smokedGlass: material(0x53544b, { roughness: 0.48 }),
    opal: material(0xd9d6be, { roughness: 0.54, emissive: 0xb9aa84, emissiveIntensity: 0.045 }),
    signBlue: material(0x18476a, { roughness: 0.65, metalness: 0.10 }),
    signGreen: material(0x175858, { roughness: 0.65, metalness: 0.10 }),
    recycle: material(0x246184, { roughness: 0.66, metalness: 0.1 }),
    waste: material(0x566363, { roughness: 0.64, metalness: 0.1 }),
  }
  const inscriptionMap = printTexture('motto-inscription.png')
  const labelsMap = printTexture('campus-signs.png')
  const ink = map => map ? material(0xffffff, {
    map, transparent: true, depthWrite: false, roughness: 0.82, polygonOffset: true,
    polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }) : null
  const labels = ink(labelsMap)
  return {
    pier: buildPier(m),
    motto: buildMotto(m, ink(inscriptionMap)),
    bench: buildBench(m),
    lamp: buildLamp(m),
    sign: buildSign(m, labels),
    bin: buildBin(m, labels),
  }
}
