import * as T from 'three'
import { clamp, randomStream } from '../game/math'
import { aerial } from './daylight'
import { Model, type Vec } from './geometry'
import { FUCHU, azimuth, groundAt, rangeAt } from './foothills'

/** Draw surveyed elevations in the local tangent frame. The hills are well
 * behind the playable terrain. Successive rings paint from back to front,
 * outside the short depth range reserved for hardware on the player boat. */
function relief(heights: Uint16Array) {
  const { columns, rows } = FUCHU
  const width = columns + 1,
    count = width * (rows + 1)
  if (heights.length !== count) throw Error('Fuchu elevation grid has the wrong dimensions')
  const p = new Float32Array(count * 3)
  const indices: number[] = []
  for (let y = rows; y >= 0; y--) {
    const d = rangeAt(y)
    for (let x = 0; x <= columns; x++) {
      const angle = azimuth(x)
      const i = x + y * width
      p[i * 3] = Math.sin(angle) * d
      p[i * 3 + 1] = groundAt(heights[i], d)
      p[i * 3 + 2] = -Math.cos(angle) * d
    }
  }
  // Different index strides share one position and normal buffer.
  function strip(step: number) {
    for (let y = rows; y >= step; y -= step)
      for (let x = 0; x < columns; x += step) {
        const i = x + y * width,
          j = i - width * step
        indices.push(i, j, i + step, i + step, j, j + step)
      }
  }
  strip(1)
  const full = indices.length
  strip(4)
  const geo = new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new T.BufferAttribute(p, 3))
  geo.computeVertexNormals()
  const uniforms = { ...T.UniformsUtils.clone(T.UniformsLib.fog), visibility: { value: 1 } }
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: false,
    depthTest: false,
    fog: true,
    uniforms,
    vertexShader: `
    varying vec3 ridge,axis;
    varying float range;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*view;
      gl_Position.z=.99999*gl_Position.w;
      ridge=position;
      axis=normal;
      range=length(view.xyz);
    }
   `,
    fragmentShader: `
    uniform vec3 fogColor;
    uniform float visibility;
    varying vec3 ridge,axis;
    varying float range;
    void main(){
      vec3 n=normalize(axis)*sign(axis.y);
      float warm=.19+.73*max(.0,dot(n,normalize(vec3(-.73,.51,-.52))));
      float snow=smoothstep(1540.,2520.,ridge.y+220.*warm);
      vec3 land=mix(vec3(.039,.067,.075)*(.43+warm),vec3(.729,.771,.803)*(.63+.47*warm),snow);
      vec3 scatter=mix(vec3(.364,.473,.521),fogColor,.81);
      float trans=exp(-.0000261*range)*(.237+.54*smoothstep(46.,1430.,ridge.y));
      vec3 c=mix(scatter,land,trans);
      float mask=(1.-smoothstep(.646,.764,abs(ridge.x)/length(ridge.xz)))*visibility;
      gl_FragColor=vec4(mix(fogColor,c,mask),1.);
      #include <colorspace_fragment>
    }
   `,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -92
  return {
    mesh,
    update(low: boolean, v: number) {
      uniforms.visibility.value = v
      geo.setDrawRange(low ? full : 0, low ? indices.length - full : full)
    },
  }
}

function transmission(m: Model, x: number, z: number, height: number, dz: number) {
  const steel = 0x61686b
  const face = (t: number) => 1.394 + (1 - t) ** 1.5 * 3.137
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const corner = (t: number): Vec => [x + a * face(t), height * t, z + b * face(t)]
      m.branch(steel, corner(0), corner(1), 0.213, 0.112)
      for (let k = 0; k < 11; k++) {
        const t = (k + 1) / 11
        const p = corner(k / 11)
        m.branch(steel, p, [x - a * face(t), height * t, z + b * face(t)], 0.071, 0.068)
        m.branch(steel, p, [x + a * face(t), height * t, z - b * face(t)], 0.071, 0.068)
      }
    }
  for (let j = 0; j < 3; j++) {
    const y = height - 3.68 - j * 4.87
    for (const s of [-1, 1]) {
      const offset = s * (j === 1 ? 8.64 : 7.23)
      m.branch(steel, [x, y, z], [x + offset, y, z], 0.23, 0.13)
      m.branch(steel, [x, y - 2.64, z], [x + offset, y, z], 0.12, 0.082)
      m.rod(0x525b59, [x + offset, y, z], [x + offset, y - 1.7, z], 0.145)
      if (dz)
        for (let k = 0; k < 16; k++) {
          const point = (t: number): Vec => [x + offset, y - 1.7 - 31.51 * t * (1 - t), z + dz * t]
          m.branch(steel, point(k / 16), point((k + 1) / 16), 0.072, 0.069)
        }
    }
  }
}

// Medium-distance rooflines break up the foothills. All buildings stay outside
// the real river banks; the void down the middle is the route to Haneda.
function skyline(root: T.Object3D, fade: { value: number }) {
  const r = randomStream(589),
    m = new Model()
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 117; i++) {
      const z = -272 - i * 8.26
      const x = side * (i < 33 ? 79 + r() * 119 : 123 + r() * 171)
      const h = 5.6 + r() ** 3 * 19,
        w = 7 + r() * 12
      const col = [0x706e65, 0x888d8a, 0x566160, 0x737977][i % 4]
      m.box(col, [x, h * 0.5, z], [w, h, 11.2])
      if (i % 3) m.box(0x77817f, [x + w * 0.12, h + 1.05, z], [w * 0.26, 2.14, 5])
      for (let y = 2.65; y < h - 0.5; y += 3.11) m.box(0x363e3d, [x, y, z + 5.64], [w * 0.93, 1.43, 0.22])
      if (i % 7 === 0) m.cylinder(0x484f50, [x, h + 2, z], 0.106, 0.18, 5.86, undefined, 5)
    }
    for (let i = 0; i < 3; i++) transmission(m, side * 133, -583 - i * 238, 45.12, i === 2 ? 0 : -238)
  }
  // A second line of development lies beyond the visible reach of this leg.
  for (let i = -37; i <= 37; i++) {
    const x = i * 14.58,
      z = -1751 - r() * 221,
      h = 7 + r() ** 2 * 25
    m.box(0x666f70, [x, h / 2, z], [12 + r() * 8, h, 24])
    if (r() < 0.5) m.box(0x818381, [x, h + 0.85, z], [8.12, 2.84, 12])
  }
  const mesh = m.mesh(root)!
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = (s) => {
    s.uniforms.visibilityFactor = fade
    s.fragmentShader =
      'uniform float visibilityFactor;\n' +
      s.fragmentShader.replace('#include <fog_fragment>', aerial('visibilityFactor'))
  }
  mesh.material = mat
}
export class WesternRange extends T.Group {
  private ground?: ReturnType<typeof relief>
  private skylineFade = { value: 1 }
  readonly ready: Promise<void>
  constructor() {
    super()
    skyline(this, this.skylineFade)
    const src = import.meta.env.BASE_URL + 'terrain/fuchu.bin'
    this.ready = fetch(src)
      .then(async (response) => {
        if (!response.ok) throw Error(response.statusText)
        this.ground = relief(new Uint16Array(await response.arrayBuffer()))
        this.add(this.ground.mesh)
        this.ground.update(false, 1)
      })
      .catch(() => {
        /* Offline clients keep the local buildings and atmosphere. */
      })
  }
  track(advance: number, low: boolean) {
    this.position.z = advance
    this.skylineFade.value = clamp((1184 - advance) / 145)
    this.ground?.update(low, this.skylineFade.value)
  }
}
