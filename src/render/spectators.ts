import * as T from 'three'
import { randomStream } from '../game/math'
import { Model, TAU, type Vec } from './geometry'
import { receiveLight } from './daylight'
import { coarsePass } from './visibility'

const coats = [
  0x5c504b, 0x3d4751, 0x4a5151, 0x4f433a, 0x343638, 0x333b43, 0x555147, 0x75695c, 0x665053, 0x343631,
  0x716f6a, 0x26333b,
]
const wool = 0xffffff,
  cuff = 0x232425,
  slate = 0x34363b
const looks = ['programme', 'parka', 'scarf', 'camera', 'phone', 'standing'] as const
type Pose = (typeof looks)[number]

// A terrace has a horizontal seat pan and a lower step for the feet.
// Origin at the step, looking along -X. Leave room for the next row.
function body(pose: Pose, near: boolean) {
  const m = new Model()
  const standing = pose === 'phone' || pose === 'standing'
  const camera = pose === 'camera',
    reading = pose === 'programme',
    hood = pose === 'parka'
  const hip = standing ? 0.91 : 0.357
  const lean = standing ? -0.043 : reading ? -0.176 : camera ? -0.127 : -0.067
  const skin = pose === 'scarf' ? 0xbb8c76 : reading ? 0xb78a6c : 0xa67e65
  const hair = reading ? 0x57534d : 0x272729
  const glove = pose === 'phone' ? skin : cuff
  const x = standing ? -0.241 : 0.051
  const neck = x + lean,
    face = neck - 0.062,
    eye = hip + 0.702
  const waist: Vec = [x, hip + 0.054, 0]
  const radius = hood ? 0.27 : 0.242
  const head: Vec = [face, eye, -0.001]
  // Quilted jacket, broader over the shoulders, gathered at the waist.
  m.surface(wool, near ? 9 : 6, near ? 5 : 2, (u, v) => {
    const a = TAU * u
    const belt = 0.92 + 0.106 * v + 0.074 * Math.sin(v * 3.14159)
    const pad = v > 0.81 ? 0.78 : 1
    return [
      x + lean * v + 0.168 * belt * Math.cos(a) * pad,
      hip - 0.043 + 0.618 * v,
      radius * Math.sin(a) * belt * pad,
    ]
  })
  for (const side of [-1, 1]) {
    const leg = side * 0.103
    const knee: Vec = [standing ? x - 0.04 : x - 0.351, standing ? 0.496 : 0.344, leg * 1.18]
    const ankle: Vec = [standing ? x + 0.007 * side : x - 0.394, 0.089, leg * 1.26]
    m.branch(slate, [waist[0], hip, leg], knee, 0.111, 0.084, near ? 6 : 4)
    m.branch(slate, knee, ankle, 0.083, 0.061, near ? 6 : 4)
    if (near) {
      m.orb(cuff, [ankle[0] - 0.05, 0.058, ankle[2]], [0.135, 0.057, 0.066], undefined, 6)
      m.rock(slate, knee, [0.088, 0.079, 0.082])
    }
    const shoulder: Vec = [neck, hip + 0.462, 0.222 * side]
    const elbow: Vec = [neck - (camera ? 0.173 : 0.041), hip + (camera ? 0.298 : 0.203), 0.25 * side]
    let wrist: Vec = [neck - 0.171, hip + 0.137, 0.138 * side]
    if (camera) wrist = [face - 0.138, eye - 0.043, side * 0.095]
    if (reading) wrist = [neck - 0.315, hip + 0.304, 0.127 * side]
    if (pose === 'phone' && side === 1) {
      elbow[0] = neck - 0.247
      elbow[1] = hip + 0.324
      wrist = [neck - 0.384, hip + 0.56, 0.127]
    }
    m.branch(wool, shoulder, elbow, 0.106, 0.08, near ? 7 : 4)
    m.branch(wool, elbow, wrist, 0.082, 0.053, near ? 7 : 4)
    if (near) {
      m.orb(wool, shoulder, [0.102, 0.096, 0.096], undefined, 6)
      m.rock(wool, elbow, [0.085, 0.085, 0.083])
      m.rock(glove, wrist, [0.059, 0.059, 0.044])
    }
  }
  m.orb(skin, head, [0.109, 0.129, 0.091], [0, 0, reading ? 0.34 : 0.03], near ? 9 : 6)
  m.orb(hair, [face + 0.021, eye + 0.064, 0], [0.105, 0.095, 0.102], undefined, near ? 8 : 6)
  if (near) {
    m.orb(
      hood ? wool : pose === 'scarf' ? 0x805242 : slate,
      [neck + 0.029, hip + 0.536, 0],
      [0.188, 0.099, 0.179],
      undefined,
      8,
    )
    m.branch(cuff, [x - 0.166, hip - 0.013, 0], [neck - 0.155, hip + 0.486, 0], 0.006, 0.009, 4)
    m.rock(skin, [face - 0.104, eye - 0.011, 0], [0.019, 0.029, 0.022])
    m.box(0x563f36, [face - 0.102, eye + 0.024, 0], [0.009, 0.016, 0.102])
    if (hood || pose === 'standing') {
      m.orb(hood ? 0x784f3f : 0x454444, [face, eye + 0.108, 0], [0.123, 0.081, 0.105], undefined, 8)
      if (!hood) m.box(cuff, [face - 0.099, eye + 0.079, 0], [0.154, 0.011, 0.136])
    }
    if (pose === 'scarf')
      m.box(0x805242, [neck - 0.147, hip + 0.391, 0.068], [0.028, 0.307, 0.103], [0, 0, -lean])
    if (camera) {
      m.box(cuff, [face - 0.166, eye, 0], [0.082, 0.081, 0.19])
      m.branch(0x18191c, [face - 0.199, eye, 0], [face - 0.309, eye, 0], 0.041, 0.053, 8)
    }
    if (reading) {
      for (const s of [-1, 1])
        m.box(0xa8a89d, [neck - 0.324, hip + 0.347, s * 0.071], [0.01, 0.182, 0.147], [0, 0.168 * s, -0.51])
    }
    if (pose === 'phone')
      m.box(0x252526, [neck - 0.391, hip + 0.624, 0.127], [0.013, 0.136, 0.075], [0, 0.17, -0.1])
  }
  return m.geometry()
}

function variants(pose: Pose) {
  const detail = body(pose, true),
    outline = body(pose, false)
  const model = new Model()
  model.add(detail, 0xffffff, [0, 0, 0])
  model.add(outline, 0xffffff, [0, 0, 0])
  const geometry = model.geometry()
  const first = detail.index!.count,
    last = outline.index!.count
  return { geometry, first, last }
}

type Seat = { x: number; y: number; z: number }
export class Crowd {
  private rand = randomStream(2653)
  private time = { value: 0 }
  private clothing = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  private people = looks.map(variants)
  private sections = looks.map(() => [] as Seat[])
  constructor() {
    this.clothing.onBeforeCompile = (s) => {
      s.uniforms.watchTime = this.time
      s.vertexShader =
        'uniform float watchTime;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      vec3 bench=instanceMatrix[3].xyz;
      float id=dot(bench,vec3(27.41,-8.51,12.75));
      float phase=watchTime*(1.32+.32*sin(id*5.6))+id;
      float f=smoothstep(.31,1.26,position.y);
      vec3 location=(modelMatrix*vec4(bench,1.)).xyz;
      float follow=clamp(-location.z/max(1.,location.x),-.88,.88);
      float yaw=(.21+.19*cos(id))*follow+.052*sin(phase*.53);
      float a=yaw*f;
      transformed.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xz;
      transformed.x+=f*.019*cos(phase);
      transformed.y+=f*.012*sin(phase);
      // Only the jackets use per-instance dyes. Hair, faces, gloves,
      // phones and folded race cards retain their own colours.
      if(color.r<.97)vColor.rgb=color.rgb*(.79+.18*cos(id*12.3));
      vColor.rgb*=.64+.36*smoothstep(.3,1.42,position.y);
      `,
        )
    }
    receiveLight(this.clothing, 'terrace')
  }
  add(x: number, y: number, z: number) {
    const sample = this.rand()
    const pose =
      sample < 0.23 ? 0 : sample < 0.48 ? 1 : sample < 0.69 ? 2 : sample < 0.81 ? 3 : sample < 0.895 ? 4 : 5
    this.sections[pose].push({ x, y, z })
  }
  // Each group covers eight bays. A passing camera culls the group once
  // it leaves the lens, without an individual draw per head or limb.
  finishSection(parent: T.Group) {
    const pivot = new T.Object3D()
    for (let i = 0; i < looks.length; i++) {
      const seats = this.sections[i]
      if (!seats.length) continue
      const { geometry, first, last } = this.people[i]
      const mesh = new T.InstancedMesh(geometry, this.clothing, seats.length)
      const middle = 0.5 * (seats[0].z + seats.at(-1)!.z)
      for (let j = 0; j < seats.length; j++) {
        const { x, y, z } = seats[j]
        const scale = 0.907 + 0.174 * this.rand()
        pivot.position.set(x, y, z + 0.096 * (this.rand() - 0.5))
        pivot.rotation.y = (this.rand() - 0.52) * 0.772
        pivot.scale.set(0.949 + 0.133 * this.rand(), scale, 0.897 + 0.192 * this.rand())
        pivot.updateMatrix()
        mesh.setMatrixAt(j, pivot.matrix)
        mesh.setColorAt(j, new T.Color(coats[Math.floor(this.rand() * coats.length)]))
      }
      mesh.name = 'Terrace / ' + looks[i]
      mesh.onBeforeRender = (_gl, _scene, camera) => {
        const z = mesh.matrixWorld.elements[14] + middle - camera.position.z
        const near = Math.abs(z) < 77 && camera.layers.isEnabled(1) && !coarsePass(camera)
        geometry.setDrawRange(near ? 0 : first, near ? first : last)
      }
      parent.add(mesh)
      seats.length = 0
    }
  }
  tick = (t: number) => {
    this.time.value = t
  }
}
