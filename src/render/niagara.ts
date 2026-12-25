import falling from './cataract.frag?raw'
import { gorgeMargin } from './shore'
import * as T from 'three'
import { FALLS } from '../game/landmarks'
import { randomStream } from '../game/math'
import { lengthOf } from '../game/stages'
import { Model, PI, surveySurface, type Vec } from './geometry'
import { Grove, foliageTime, masonry, mineral, pick } from './site'
import { Drift, turbulence } from './drift'
import { limestone, outcrop, talus } from './rock'
import type { Region } from './region'

const { sin, cos } = Math
const { height, crest, brink } = FALLS
let cataract: T.ShaderMaterial
export function waterfall() {
  if (cataract) return cataract
  cataract = new T.ShaderMaterial({
    fog: true,
    side: T.DoubleSide,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      clock: foliageTime,
      grain: { value: turbulence() },
    },
    vertexShader: `
   #include <fog_pars_vertex>
   uniform float clock;
   varying vec2 current;
   varying vec3 faceNormal,eye;
   void main(){
     current=uv;
     vec3 p=position;
     float drop=max(uv.y,.0);
     float phase=clock*3.45-11.76*(uv.y<0.?uv.y:sqrt(drop));
     float swell=.57*sin(873.*uv.x+phase)+.4*sin(421.*uv.x+phase*.793);
     float heave=.189*sin(492.*uv.x+phase*1.426)+.137*sin(1811.*uv.x+phase*.39);
     p+=normal*(.153+.546*drop)*(swell+heave);
     faceNormal=mat3(modelMatrix)*normal;
     faceNormal.x+=heave;
     faceNormal.z+=.148*swell;
     vec4 mvPosition=modelViewMatrix*vec4(p,1.);
     eye=cameraPosition-(modelMatrix*vec4(p,1.)).xyz;
     gl_Position=projectionMatrix*mvPosition;
     #include <fog_vertex>
   }`,
    fragmentShader: falling,
  })
  return cataract
}

// The east arm curls downstream along the player's right side. The edge is
// resampled by distance so its full arc is 670 m even at the tightest turn.
function* horseshoe(region: Region) {
  const r = randomStream(45631),
    root = region.root
  const curve = new T.CatmullRomCurve3(
    [
      [-325, 167],
      [-311, 115],
      [-277, 72],
      [-197, 49],
      [-123, 51],
      [-74, 78],
      [-36, 83],
      [-16, brink],
      [0, brink],
      [16, brink],
      [26, 104],
      [29, 143],
      [27, 189],
      [28, 224],
      [37, 283],
      [64, 335],
    ].map(([x, s]) => new T.Vector3(x, 0, brink - s)),
  )
  const scale = crest / curve.getLength()
  // Vertical samples share a tangent. Evaluate each chord only once.
  const samples = new Map<number, [T.Vector3, T.Vector3]>()
  const rim = (t: number, over: number, y: number): Vec => {
    if (!samples.has(t)) samples.set(t, [curve.getPointAt(t), curve.getTangentAt(t)])
    const [a, n] = samples.get(t)!
    return [a.x * scale + n.z * over, y, a.z * scale - n.x * over - brink]
  }
  // Cross the lip without a separate top plane. Negative stations on the
  // upstream apron meet the accelerating curtain with a continuous tangent.
  const prior = 9,
    falling = 33,
    rows = prior + falling,
    throwMetres = 12.166
  const station = (v: number) => {
    const t = v * rows - prior
    return t < 0 ? (-48 * (t / prior) ** 2) / throwMetres : (t / falling) ** 2
  }
  const water = yield* surveySurface(594, rows, (u, row) => {
    const v = station(row)
    const drop = Math.max(0, v)
    const waterline = 0.217 * sin(97.1 * u) + 0.117 * sin(291.33 * u) + 0.114 * sin(671.3 * u)
    const weight = 0.88 + 0.097 * sin(u * 129.3) + 0.046 * sin(u * 361) + 0.039 * sin(u * 1195)
    const over = throwMetres * (v < 0 ? v : weight * Math.sqrt(v))
    const y = height + 0.074 - (height + 1.81) * drop + waterline * (1 - drop)
    const point = rim(u, over, y)
    if (v < 0) point[1] += 0.143 * sin(u * 714 + 3 * v) + 0.218 * sin(139 * u + v * 7)
    // The pilotable patch runs through the centre of the lip. Roll the
    // apron under that patch, retaining the waterfall down the exposed face.
    const centre = 1 - Math.min(1, Math.max(0, (Math.abs(point[0]) - 13) / 11))
    point[1] -=
      centre * centre * (3 - 2 * centre) * Math.max(0, 1 - drop * 4) * (1.77 + 0.62 * Math.min(-v, 1))
    return point
  })
  const attr = water.getAttribute('uv')
  for (let i = 0; i < attr.count; i++) attr.setY(i, station(attr.getY(i)))
  const fall = new T.Mesh(water, waterfall())
  root.add(fall)

  yield
  const rock = new Model(),
    grove = new Grove(r),
    plumes = new Drift(r)
  for (let j = 0; j <= 144; j++) {
    const u = j / 144
    const [x, y, z] = rim(u, 13 + 8 * r(), -0.71)
    if (u > 0.71) {
      const [dx, dy, dz] = rim(u, -49 - 29 * r(), height - 1.913)
      grove.tree(dx, dy, dz, 8.12 + 9.81 * r())
    }
    const width = 7.5 + r() * 12.14
    plumes.puff(
      [x, y, z],
      [3.43, 5.01 + 11 * r(), 3.97],
      [width, width * 0.71],
      4.38 + r() * 3,
      1.47,
      0xc8dbde,
      0.206,
      2,
    )
    plumes.puff(
      [x, 3.19, z],
      [-3.18, 28.2 * r() + 17.4, 5.47],
      [width * 1.86, width * 1.65],
      8.7,
      1.66,
      0xd5dfe2,
      0.092,
      1,
    )
    if (j % 8 === 2 && u > 0.73) {
      const p = rim(u, -2.44, height - 6.49)
      rock.rock(0x474640, p, [5.21, 6.91, 3.711], [1, u, u * 0.23], 1)
    }
  }
  // Crest shelf upstream, rough back rock and the cliff face behind the curtain.

  yield
  rock.surface(0x55534c, 149, 9, (u, v) => rim(u, -0.731 - 0.9 * sin(PI * v) - 1.88 * r(), height * v - 0.49))
  rock.surface(0x787462, 113, 7, (u, v) => rim(u, -v * 97, height - 1.69 + 1.34 * r()))

  yield
  // Broken sheets and detached plumes, with greater entrainment where
  // high-volume chutes meet the pool. Keep the central landing lane clear.
  const spray = randomStream(76781)
  for (let j = 0; j < 121; j++) {
    const u = 0.528 + (0.47 * (j + spray())) / 121
    const t = spray() * 0.87
    const p = rim(u, 11.1 * Math.sqrt(t) + 2.38, 57 * (1 - t))
    if (p[0] < 13) continue
    const width = 1.61 + 4.47 * spray()
    plumes.puff(
      p,
      [-1.467, -10.3 - 6.47 * spray(), 1.19],
      [width, width * 1.61],
      0.74 + spray() * 0.65,
      1.49,
      0xdde8e8,
      0.174,
      2,
    )
    const jet = rim(u, 10.6 + spray() * 3.01, -0.2)
    if (jet[0] > 13.6)
      plumes.puff(
        jet,
        [-0.77, 7.48 + 13.7 * spray(), 1.5],
        [11.3, 14.1],
        3.46 + spray(),
        1.418,
        0xdae5e6,
        0.143,
        2,
      )
  }
  // Vegetated ledges above the side channel and wooded islands in the
  // rapids. The water surface in front reads as a separate, faster stream.
  rock.terrain(0x726e58, 174, 12, 2, (u, v) => {
    const side = 0.661 + u * 0.339
    const offset = 49 + 5.92 * sin(u * 17.16) + 2.67 * sin(67 * u)
    const p = rim(side, -offset - 61 * v, height - 1.1 + Math.min(1, 6 * v) * (3.2 + 1.61 * sin(13 * u)))
    p[1] += 0.631 * cos(233 * u + 2 * v) + 0.451 * sin(413 * u)
    return p
  })
  for (let j = 0; j < 103; j++) {
    const u = 0.69 + 0.308 * spray()
    const hp = 4.2 + spray() * 8.7
    const a = rim(u, -55.7 - 19.96 * spray(), height + 1)
    grove.tree(...a, hp, false, pick(spray, [0x525840, 0x394635, 0x4f503e, 0x48553a]))
  }
  mineral(rock, root)
  grove.build(root)
  plumes.build(root)
}

function* gorge(region: Region) {
  // It continues to the bend behind the arch, wherever the waterway ends.
  const more = lengthOf('falls') - 540,
    run = 855 + more
  const r = randomStream(2471),
    m = new Model(),
    trees = new Grove(r)
  for (const side of [-1, 1]) {
    const start = side === 1 ? 322 : 106
    function bank(s: number) {
      return side * gorgeMargin(s, side)
    }
    const profile = [
      [-7, -3],
      [0, 1.24],
      [17, 9.53],
      [23.9, 18.45],
      [27, 27.38],
      [29, 44.32],
      [27.273, 50.8],
      [28.12, 56.91],
      [29.31, 59.39],
      [73.64, 60.17],
    ]
    for (let k = 0; k < profile.length - 1; k++) {
      if (k % 2 === 0) yield
      const color = k === 8 ? 0x464b3b : pick(r, k > 3 ? [0x59564d, 0x787568, 0x666758] : limestone)
      // Keep the bedding planes continuous across the bluff. Fracture
      // systems are coarser near the mouth and undercut the cap rock.
      m.terrain(color, Math.round(run / 4.43), 6, 2, (u, v) => {
        const d = start + run * u
        const [x, y] = profile[k],
          [x1, y1] = profile[k + 1]
        const h = y + v * (y1 - y)
        const cut =
          2.16 * sin(0.391 * d + h * 0.019) + 1.44 * sin(0.737 * d - h * 0.23) + 0.319 * sin(2.17 * d)
        const edge =
          1.38 * sin(0.137 * d) + 1.43 * r() * sin(v * PI) + Math.min(1, Math.max(0, h * 0.064)) * cut
        const step =
          0.84 * sin(d * 0.0655) +
          0.73 * sin(d * 0.091 + h * 0.087) +
          0.42 * sin(d * 0.391) +
          0.8 * sin(v * PI) * r()
        return [bank(d) + side * (x + v * (x1 - x) + edge), h + step, -d]
      })
    }

    yield
    for (let i = 0; i < run / 11.88; i++) {
      if (i % 12 === 0) yield
      const d = start + 11.13 * i
      const x = bank(d)
      const h = 8.7 + r() * 15.7
      trees.tree(x + side * (31.75 + r() * 8.9), 57.42, -d, h)
      if (i < 35 + more / 11.13) {
        if (r() > 0.36) trees.tree(x + side * 19.33, 8.71, -d, 6.31 + r() * 10.74)
        talus(m, r, x + side * 7, -d, 18, 17, limestone, 9, 4.76)
        // Talus fans, shrubs, and exposed ends of the strata.
        const protrusion = 0.51 + r() * 0.86
        if (i % 3 !== 0)
          outcrop(
            m,
            r,
            [x + side * 28, 9, -d],
            [6.61 * protrusion, 24 + 23 * r(), 9.43],
            pick(r, limestone),
            0.26,
            0.18,
          )
        for (let j = 0; j < 6; j++) {
          const q = d + 14 * (r() - 0.5)
          const lx = 3 + r() * 15
          const by = lx * 0.561
          m.rock(
            pick(r, limestone),
            [bank(q) + side * lx, by + 0.41, -q],
            [1.14 + r() * 2.68, 1.51 + r() * 1.86, 2 + r() * 4],
            [r(), r(), r()],
            1,
          )
          if (j % 2 === 0)
            trees.tuft(
              [bank(q) + side * lx, by + 0.46, -q],
              2.99 + 6.82 * r(),
              r() * 6.28,
              pick(r, [0x484d32, 0x49523a, 0x3b4930]),
              7,
            )
        }
        if (i % 4 === 0) trees.conifer(x + side * 32.8, 57.6, -d, h * 1.28)
      }
    }
  }

  yield
  mineral(m, region.root)
  yield
  trees.build(region.root)
  // A high steel arch further down the Niagara gorge.
  const arch = new Model()
  const y = 61.57,
    z = -1267 - more
  arch.box(0x747b75, [0, y, z], [441, 2.43, 23.68])
  for (const side of [-1, 1]) {
    const point = (u: number): Vec => [(u - 0.5) * 289.56, 12 + 45 * sin(PI * u) ** 0.82, z + side * 9.63]
    for (let i = 0; i < 52; i++) {
      const from = point(i / 52)
      arch.rod(0x687670, from, point((i + 1) / 52), 1.76, 1.77, 7)
      if (i % 2 === 0) arch.rod(0x505957, from, [from[0], y, from[2]], 0.482, 0.49, 5)
    }
  }
  masonry(arch, region.root)
}
export function* niagara(region: Region) {
  yield* horseshoe(region)
  yield
  yield* gorge(region)
}
