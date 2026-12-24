import * as T from 'three'
import { clamp, mix } from '../game/math'
import { group, Model, PI, TAU, type Vec } from './geometry'
import { finishModel, surfaceMaterial } from './materials'

const leather = 0x202529,
  rubber = 0x111517,
  steel = 0xadb0aa
const rings = 64,
  facets = 24,
  stride = rings + 1

/** Lay out the sewn panels once. Each ring stores its offset in a frame that
 * follows the arm, so a fold and its stitching move together as the elbow bends. */
function sleeves(root: T.Group, paint: number) {
  const geometry = new T.BufferGeometry()
  const n = 2 * stride * facets
  const position = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)
  const normals = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)
  const tint = new T.BufferAttribute(new Float32Array(n * 3), 3)
  const index: number[] = [],
    fabric = new T.Color(paint),
    black = new T.Color(leather),
    piping = new T.Color(0x7a8081)
  const offsets = new Float32Array(n * 2),
    directions = new Float32Array(n * 3)
  for (let arm = 0; arm < 2; arm++) {
    const radius = (a: number, t: number) => {
      const bunch = Math.exp(-((t - 0.518) ** 2) * 72)
      const wave =
        Math.sin(69 * t + 3 * Math.sin(a + arm) + 0.57 * Math.sin(8 * a + 31 * t)) * 0.0052 +
        0.003 * Math.sin(110 * t + 7 * a) +
        0.0028 * Math.cos(43 * t - 3 * a)
      const cuff = 0.004 * Math.sin(2 * a) * Math.exp(-((t - 0.94) ** 2) * 90)
      return (
        0.097 - 0.041 * t + 0.008 * bunch - 0.023 * clamp(1 - t * 10) + wave * (0.53 + 1.18 * bunch) + cuff
      )
    }
    for (let j = 0; j <= rings; j++) {
      const t = j / rings
      const line = [15, 16, 44, 45, 54, 55, 58, 59].includes(j)
        ? black
        : j === 18 || j === 19
          ? piping
          : fabric
      for (let k = 0; k < facets; k++) {
        const a = (TAU * k) / facets,
          i = (arm * stride + j) * facets + k
        const edge = k === 7 || k === 18
        const r = radius(a, t) + (edge ? 0.0009 : 0)
        const c = Math.cos(a),
          s = Math.sin(a)
        offsets[2 * i] = r * c
        offsets[2 * i + 1] = r * s
        // Analytic surface frame: approximate derivatives before skinning.
        const dr = (radius(a + 0.06, t) - radius(a - 0.06, t)) / (0.12 * r)
        const slope = (radius(a, t + 0.005) - radius(a, t - 0.005)) / 0.0054
        const scale = 1 / Math.sqrt(1 + dr * dr + slope * slope)
        directions[3 * i] = (c + s * dr) * scale
        directions[3 * i + 1] = (s - c * dr) * scale
        directions[3 * i + 2] = -slope * scale
        const shade = edge ? 0.83 : 1
        tint.setXYZ(i, line.r * shade, line.g * shade, line.b * shade)
        if (j < rings) {
          const next = k + 1 === facets ? i + 1 - facets : i + 1
          index.push(i, next, i + facets, next, next + facets, i + facets)
        }
      }
    }
  }
  geometry.setIndex(index)
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normals)
  geometry.setAttribute('color', tint)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0.69, 0), 0.89)
  root.add(new T.Mesh(geometry, surfaceMaterial('textile')))

  const upper = new T.Vector3(),
    lower = new T.Vector3(),
    elbow = new T.Vector3()
  const axis = new T.Vector3(),
    normal = new T.Vector3(),
    across = new T.Vector3(),
    p = new T.Vector3()
  const fix = new T.Vector3()
  return (arm: number, shoulder: T.Vector3, wrist: T.Vector3) => {
    // The elbow lies on a circle at the intersection of the two joint spheres.
    // Bias the bend down and away from the driver's ribs. The two cuffs are
    // anchored to the actual controls even at full lock or on landing.
    const side = 2 * arm - 1
    axis.subVectors(wrist, shoulder)
    const distance = axis.length()
    axis.normalize()
    fix.set(side * 0.77, -1, 0.49)
    fix.addScaledVector(axis, -fix.dot(axis)).normalize()
    const along = 0.5 * (distance + (0.265 ** 2 - 0.25 ** 2) / Math.max(0.01, distance))
    elbow
      .copy(shoulder)
      .addScaledVector(axis, along)
      .addScaledVector(fix, Math.sqrt(Math.max(0.001, 0.265 ** 2 - along ** 2)))
    elbow.x = side * Math.min(0.405, side * elbow.x)
    elbow.y = Math.max(0.493, elbow.y)
    upper.subVectors(elbow, shoulder)
    lower.subVectors(wrist, elbow)
    normal.set(side, 0, 0)
    for (let j = 0; j <= rings; j++) {
      // Smooth the hinge over the central 22% of the sleeve length.
      const t = j / rings
      const blend = clamp((t - 0.39) / 0.22)
      const b = t > 0.61 ? t - 0.5 : 0.11 * blend * blend
      p.copy(shoulder)
        .addScaledVector(upper, (t - b) * 2)
        .addScaledVector(lower, 2 * b)
      axis.lerpVectors(upper, lower, blend).normalize()
      normal.addScaledVector(axis, -normal.dot(axis)).normalize()
      across.crossVectors(axis, normal)
      for (let k = 0; k < facets; k++) {
        const i = (arm * stride + j) * facets + k
        const x = offsets[2 * i],
          y = offsets[2 * i + 1]
        position.setXYZ(
          i,
          p.x + x * normal.x + y * across.x,
          p.y + x * normal.y + y * across.y,
          p.z + x * normal.z + y * across.z,
        )
        const a = directions[3 * i],
          d = directions[3 * i + 1],
          c = directions[3 * i + 2]
        normals.setXYZ(
          i,
          a * normal.x + d * across.x + c * axis.x,
          a * normal.y + d * across.y + c * axis.y,
          a * normal.z + d * across.z + c * axis.z,
        )
      }
    }
    if (arm === 1) position.needsUpdate = normals.needsUpdate = true
  }
}

/** Padded leather palm, separate curled fingers, thumb and a ribbed cuff.
 * Local Y follows the handle; the fastening faces the outside of the grip. */
function glove(parent: T.Group, side: number, centre: Vec) {
  const m = new Model()
  const [x, y, z] = centre
  m.orb(leather, [x + side * 0.014, y, z + 0.025], [0.051, 0.058, 0.047], [0.15, 0, 0], 16)
  m.orb(leather, [x + side * 0.016, y, z + 0.065], [0.054, 0.053, 0.051], undefined, 16)
  m.round(0x32393c, [x + side * 0.057, y, z + 0.041], [0.018, 0.074, 0.064], 0.008, [0, side * 0.12, 0])
  for (let j = 0; j < 4; j++) {
    const at = y + 0.032 - j * 0.022
    const f = 0.011 - (j === 3 ? 0.001 : 0)
    const knuckle: Vec = [x + side * 0.031, at, z - 0.017]
    m.rod(leather, [x + side * 0.04, at, z + 0.016], knuckle, f, f)
    m.orb(0x2e3639, knuckle, [f, f, f], undefined, 8)
    m.rod(leather, knuckle, [x - side * 0.014, at, z - 0.027], f, 0.009)
    m.rod(rubber, [x - side * 0.014, at, z - 0.027], [x - side * 0.026, at, z + 0.004], 0.01, 0.009)
  }
  m.rod(
    leather,
    [x - side * 0.012, y + 0.007, z + 0.041],
    [x - side * 0.038, y + 0.042, z + 0.008],
    0.018,
    0.014,
  )
  m.orb(0x33373a, [x - side * 0.037, y + 0.041, z + 0.008], [0.015, 0.014, 0.015], undefined, 9)
  m.rod(
    leather,
    [x - side * 0.038, y + 0.042, z + 0.008],
    [x - side * 0.009, y + 0.05, z - 0.013],
    0.014,
    0.011,
  )
  m.rod(0x343c40, [x + side * 0.016, y, z + 0.068], [x + side * 0.016, y, z + 0.085], 0.055, 0.054, 20)
  finishModel(m, parent, 'rubber')
}

export function controls(root: T.Group, rider: T.Group, color: number) {
  const mount = new Model(),
    hub = new Model(),
    rim = new Model()
  const wheel = group(root, [0, 0.587, -0.189], [-0.72, 0, 0])
  mount.rod(steel, [0, 0.48, -0.475], [0, 0.587, -0.189], 0.023)
  const dial = group(wheel)
  rim.torus(rubber, [0, 0, 0], 0.152, 0.016, undefined, TAU, 44)
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + 0.19
    const v: Vec = [Math.cos(a) * 0.148, Math.sin(a) * 0.148, 0]
    hub.rod(0x7c8487, [0, 0, 0], v, 0.012, 0.008, 10)
    hub.rod(steel, [v[0] * 0.226, v[1] * 0.226, 0], [v[0] * 0.226, v[1] * 0.226, 0.016], 0.006, 0.005, 6)
  }
  hub.rod(steel, [0, 0, -0.022], [0, 0, 0.021], 0.036, 0.027, 22)
  hub.rod(0x383e40, [0, 0, 0.021], [0, 0, 0.034], 0.014, 0.013, 6)
  rim.torus(0xaaa085, [0, 0, 0], 0.152, 0.017, [0, 0, PI * 0.473], 0.17, 5)
  finishModel(hub, dial, 'alloy')
  finishModel(rim, dial, 'rubber')
  glove(dial, 1, [0.152, 0, 0])

  // Cable throttle on the port-side coaming. The stick pivots at its hinge.
  const handle = group(root, [-0.335, 0.37, -0.078])
  mount.round(0x333b41, [-0.354, 0.358, -0.075], [0.102, 0.085, 0.211], 0.012)
  mount.rod(steel, [-0.38, 0.381, -0.078], [-0.302, 0.381, -0.078], 0.028, 0.028, 14)
  mount.rod(rubber, [-0.302, 0.381, -0.078], [-0.296, 0.381, -0.078], 0.013, 0.012, 6)
  mount.hose(
    rubber,
    [
      [-0.315, 0.35, 0.012],
      [-0.35, 0.354, 0.52],
      [-0.373, 0.36, 0.934],
      [-0.311, 0.416, 1.145],
      [-0.16, 0.44, 1.253],
    ],
    0.009,
    26,
  )
  finishModel(mount, root, 'alloy')
  const lever = new Model()
  lever.rod(steel, [0, 0, 0], [0, 0.119, 0], 0.016, 0.011)
  lever.rod(rubber, [0, 0.09, 0], [0, 0.223, 0], 0.018, 0.018, 16)
  lever.rod(0x6d767a, [0, 0.219, 0], [0, 0.226, 0], 0.019, 0.016, 16)
  finishModel(lever, handle, 'rubber')
  glove(handle, -1, [0, 0.155, 0])
  const fit = sleeves(root, color)
  const shoulder = new T.Vector3(),
    wrist = new T.Vector3()
  return (steer: number, power: number) => {
    dial.rotation.z = -0.64 * steer
    handle.rotation.x = mix(-0.225, 0.14, clamp(power))
    rider.updateMatrix()
    wheel.updateMatrix()
    dial.updateMatrix()
    handle.updateMatrix()
    shoulder.set(-0.196, 0.388, -0.215).applyMatrix4(rider.matrix)
    wrist.set(-0.012, 0.155, 0.076).applyMatrix4(handle.matrix)
    fit(0, shoulder, wrist)
    shoulder.set(0.196, 0.388, -0.215).applyMatrix4(rider.matrix)
    wrist.set(0.167, 0, 0.075).applyMatrix4(dial.matrix).applyMatrix4(wheel.matrix)
    fit(1, shoulder, wrist)
  }
}
