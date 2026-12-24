import * as T from 'three'
import { clamp } from '../game/math'
import type { Burst, Race } from '../game/race'

const capacity = 1450
const pointVertex = `
attribute vec4 style;
varying vec4 vStyle;
uniform float scale;
void main() {
  vStyle=style;
  vec4 eye=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*eye;
  gl_PointSize=min(100.,scale*style.x*projectionMatrix[1][1]/max(.16,-eye.z));
}`
const pointFragment = `
varying vec4 vStyle;
void main() {
  vec2 uv=(gl_PointCoord-.5)*2.;
  float c=cos(vStyle.w),s=sin(vStyle.w);
  uv=mat2(c,-s,s,c)*uv;
  float d=length(uv);
  float id=vStyle.z;
  vec3 col=vec3(.89,.985,1.);
  float fade=1.-smoothstep(.22,1.,d);
  if(id<.5) {
    // Individual, sharp droplets surrounded by a much softer veil of mist.
    fade=(1.-smoothstep(.52,.94,length(uv*vec2(1.36,.93))))*.91;
    col=mix(vec3(.42,.875,1.),vec3(1.),smoothstep(-.48,.25,uv.y));
  } else if(id<1.5) {
    uv=abs(uv);
    fade=(1.-smoothstep(.7,1.,uv.x+uv.y+uv.x*uv.y*8.))+.22*fade;
    col=vec3(1.,.948,.406);
  } else if(id<2.5) {
    float r=length(uv*vec2(1.5,1.));
    fade=1.-smoothstep(.83,.93,r);
    col=mix(vec3(1.,.53,.01),vec3(1.,.96,.237),smoothstep(-.55,.08,uv.y)+.44*step(.58,r));
  } else if(id<3.5) {
    fade=1.-smoothstep(.73,.92,max(abs(uv.x),abs(uv.y*2.3)));
    col=mix(vec3(.91,.123,.074),vec3(1.,.73,.13),step(.5,fract(vStyle.w)));
  } else if(id<4.5) {
    col=vec3(.39,.935,1.);
    fade=1.-smoothstep(.08,.94,length(uv*vec2(3.3,1.)));
  } else if(id<5.5) {
    col=vec3(.956,1.,1.);
    fade=(1.-smoothstep(.0,.79,d))*.56;
  } else {
    col=vec3(1.,.965,.58);
    fade=1.-smoothstep(.07,.87,length(uv*vec2(1.3,1.)));
  }
  gl_FragColor=vec4(col,clamp(fade*vStyle.y,0.,1.));
}`
interface Drop {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  size: number
  rot: number
  spin: number
  kind: number
  gravity: number
}
export class Spray {
  root = new T.Group()
  private particles: Drop[] = Array.from({ length: capacity }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 1,
    life: 0,
    size: 0,
    rot: 0,
    spin: 0,
    kind: 0,
    gravity: 0,
  }))
  private pos = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage)
  private style = new T.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  private geom = new T.BufferGeometry()
  private uniform = { value: 500 }
  private index = 0
  private spawn = 0
  private rings: {
    model: T.Mesh<T.RingGeometry, T.MeshBasicMaterial>
    age: number
    size: number
    up: boolean
  }[] = []
  private cursor = 0
  constructor() {
    this.geom.setAttribute('position', this.pos)
    this.geom.setAttribute('style', this.style)
    const points = new T.Points(
      this.geom,
      new T.ShaderMaterial({
        uniforms: { scale: this.uniform },
        transparent: true,
        depthWrite: false,
        vertexShader: pointVertex,
        fragmentShader: pointFragment,
      }),
    )
    points.frustumCulled = false
    points.renderOrder = 6
    points.layers.set(1)
    this.root.add(points)
    const ring = new T.RingGeometry(0.938, 1, 72)
    for (let i = 0; i < 10; i++) {
      const model = new T.Mesh(
        ring,
        new T.MeshBasicMaterial({
          color: 0xefffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      )
      model.visible = false
      model.layers.set(1)
      this.root.add(model)
      this.rings.push({ model, age: 1, size: 0, up: false })
    }
  }
  reset() {
    for (const p of this.particles) p.life = 0
    for (const r of this.rings) {
      r.age = 1
      r.model.visible = false
    }
    this.spawn = 0
    this.geom.setDrawRange(0, 0)
  }
  resize(height: number) {
    this.uniform.value = height * 0.5
  }
  private add(
    kind: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    gravity = 14,
  ) {
    const p = this.particles[this.index]
    this.index = (this.index + 1) % capacity
    p.x = x
    p.y = y
    p.z = z
    p.vx = vx
    p.vy = vy
    p.vz = vz
    p.life = life
    p.age = 0
    p.size = size
    p.kind = kind
    p.rot = Math.random() * 6
    p.spin = Math.random() * 8 - 4
    p.gravity = gravity
  }
  burst(effect: Burst, x: number, z: number, y: number, count: number) {
    const rand = Math.random
    if (['wave', 'sonic', 'warp', 'light', 'plasma', 'explosion', 'impact'].includes(effect)) {
      const r = this.rings[this.cursor++ % this.rings.length]
      r.age = 0
      r.up = effect === 'sonic' || effect === 'warp' || effect === 'light' || effect === 'plasma'
      r.size = effect === 'impact' ? 4.8 : r.up ? 10 : 8.42
      r.model.position.set(x, r.up ? y : 0.124, -z)
      r.model.rotation.x = r.up ? 0 : -Math.PI / 2
      r.model.material.color.setHex(effect === 'plasma' ? 0xff781f : effect === 'warp' ? 0xc875ff : 0xeaffff)
      r.model.visible = true
    }
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.284,
        d = rand(),
        s = Math.sin(a),
        c = Math.cos(a)
      if (effect === 'gold') {
        this.add(
          i % 3 ? 1 : 2,
          x,
          y,
          -z,
          s * (1 + 4 * d),
          2 + rand() * 5,
          c * 3,
          0.41 + rand() * 0.31,
          0.137 + d * 0.311,
          14,
        )
      } else if (effect === 'impact' || effect === 'explosion') {
        const strength = effect === 'impact' ? 1 : 1.7
        this.add(
          i % 3 === 0 ? 3 : i % 2 ? 0 : 5,
          x,
          y,
          -z,
          s * d * 10 * strength,
          rand() * 12,
          c * d * 6 * strength,
          0.49 + rand() * 0.49,
          (0.22 + rand() * 0.62) * strength,
        )
      } else if (effect === 'foam' || effect === 'wave') {
        this.add(
          i % 4 ? 0 : 5,
          x + s * 0.53,
          0.25,
          -z + c * 0.45,
          s * (1 + rand() * 5),
          rand() * 7,
          c * 3,
          0.43 + rand() * 0.32,
          0.13 + rand() * 0.43,
        )
      } else
        this.add(
          effect === 'plasma' ? 6 : 4,
          x + s * 3.23,
          1.36 + c * 3,
          -z - 4 - rand() * 15,
          s,
          0,
          6 + rand() * 3,
          0.53,
          rand() * 0.61 + 0.38,
          0,
        )
    }
  }
  update(dt: number, r: Race, low: boolean) {
    const b = r.boat,
      rand = Math.random
    const level = r.power,
      move = b.speed * dt
    const speed = clamp(b.throttle),
      slip = clamp(b.vx / 12, -1, 1)
    this.spawn += dt * speed * (low ? 173 : 335) * (1 + level * 0.9)
    while (this.spawn >= 1) {
      this.spawn--
      const side = rand() > 0.5 ? 1 : -1
      const outside = Math.max(0, -side * slip),
        v = rand(),
        j = rand()
      const h = 0.064 + b.height
      if (b.height < 0.4) {
        const mist = rand() < 0.252
        this.add(
          mist ? 5 : r.fever ? 6 : 0,
          b.x + side * (0.5 + 0.37 * v) - slip * 0.379,
          h,
          -0.58 + v * 1.32,
          side * (1.53 + j * 3.78 + outside * 4.52) - slip * 1.86,
          1.028 + j * (3.11 + level * 2.24 + outside * 2.74),
          rand() * 2.9 - b.speed * 0.54,
          0.167 + 0.417 * j,
          mist ? 0.732 + rand() * 0.728 : 0.045 + rand() ** 1.4 * 0.252,
          13.6,
        )
      }
      if (level > 0.2 || r.fever || b.boost) {
        this.add(
          r.fever ? 1 : 4,
          b.x + side * 0.31 - slip * 0.37,
          h + 0.391,
          1.68,
          side * 0.687,
          rand() * 1.4 - 0.47,
          3,
          0.19 + level * 0.146,
          0.168 + level * 0.32,
          0,
        )
      }
    }
    let n = 0
    for (let i = 0; i < capacity; i++) {
      const p = this.particles[i]
      if (p.age >= p.life) continue
      p.age += dt
      const t = p.age / p.life
      p.x += dt * p.vx
      p.y += dt * p.vy
      p.z += move + dt * p.vz
      p.vy -= dt * p.gravity
      if (p.y < -0.12 || p.z > 13 || t > 1) {
        p.age = p.life
        continue
      }
      const size = p.size * (p.kind === 5 ? 1 + t * 0.84 : 1 - t * 0.44)
      this.pos.setXYZ(n, p.x, p.y, p.z)
      this.style.setXYZW(n, size, (1 - t * t) * clamp(t * 11), p.kind, p.rot + p.spin * p.age)
      n++
    }
    this.geom.setDrawRange(0, n)
    for (const a of [this.pos, this.style]) {
      a.clearUpdateRanges()
      if (n) a.addUpdateRange(0, n * a.itemSize)
      a.needsUpdate = !!n
    }
    for (const ring of this.rings) {
      if (ring.age >= 1) continue
      ring.age = clamp(ring.age + dt * 1.92)
      ring.model.visible = ring.age < 1
      ring.model.position.z += move * (ring.up ? 0.31 : 0.638)
      ring.model.material.opacity = (1 - ring.age) ** 1.4
      ring.model.scale.setScalar((0.14 + 1 - (1 - ring.age) ** 2) * ring.size)
    }
  }
}
