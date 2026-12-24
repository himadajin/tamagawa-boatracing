import * as T from 'three'
import { clamp } from '../game/math'
import type { Burst, Race } from '../game/race'

const capacity = 1536
const pointVertex = `
attribute vec4 style;
varying vec4 vStyle;
uniform float scale;
void main(){
  vec4 eye=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*eye;
  gl_PointSize=clamp(scale*style.x*projectionMatrix[1][1]/max(.7,-eye.z),1.,92.);
  vStyle=style;
  vStyle.y*=smoothstep(1.6,3.3,-eye.z);
}`
const pointFragment = `
uniform vec3 light;
varying vec4 vStyle;
void main(){
  vec2 uv=gl_PointCoord-.5;
  float c=cos(vStyle.w),s=sin(vStyle.w);
  uv=mat2(c,-s,s,c)*uv;
  float mist=step(.5,vStyle.z);
  vec2 q=uv*vec2(mix(1.71,1.,mist),1.);
  float r=length(q);
  float fade=1.-smoothstep(.015,.48,r);
  vec3 col=vec3(.57,.65,.70)+smoothstep(-.25,.13,q.y)*.52;
  col+=vec3(1.3)*(1.-smoothstep(.04,.17,length(q+vec2(.09,.15))));
  col=mix(col,vec3(.76,.8,.81),mist);
  col=mix(col,vec3(1.38,1.16,.86),step(1.5,vStyle.z));
  gl_FragColor=vec4(col*light,fade*vStyle.y);
  #include <colorspace_fragment>
}`

/** Short-lived pressure splashes, distinct from the continuous propeller wash.
 * Use real-sized droplets even for bonuses. The HUD carries the actual reward. */
export class Spray {
  private pos = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage)
  private style = new T.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  private geom = new T.BufferGeometry()
  private scale = { value: 500 }
  private light = { value: new T.Color() }
  private index = 0
  private particles = Array.from({ length: capacity }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    age: 0,
    size: 0,
    rot: 0,
    kind: 0,
  }))
  root: T.Points
  constructor() {
    this.geom.setAttribute('position', this.pos)
    this.geom.setAttribute('style', this.style)
    this.root = new T.Points(
      this.geom,
      new T.ShaderMaterial({
        uniforms: { scale: this.scale, light: this.light },
        transparent: true,
        depthWrite: false,
        vertexShader: pointVertex,
        fragmentShader: pointFragment,
      }),
    )
    this.root.frustumCulled = false
    this.root.renderOrder = 6
    this.root.layers.set(1)
  }
  reset() {
    for (const p of this.particles) p.life = 0
    this.geom.setDrawRange(0, 0)
  }
  resize(height: number) {
    this.scale.value = height * 0.5
  }
  burst(effect: Burst, x: number, z: number, y: number, count: number) {
    const rand = Math.random
    const coin = effect === 'gold'
    const force = coin ? 0.25 : effect === 'explosion' ? 1.8 : effect === 'impact' ? 1.23 : 0.81
    const amount = Math.min(capacity, coin ? count : count * 5)
    for (let i = 0; i < amount; i++) {
      const a = rand() * Math.PI * 2,
        dx = Math.cos(a),
        dz = Math.sin(a)
      const p = this.particles[this.index++ % capacity]
      const v = (0.4 + rand() * 5.4) * force
      const steam = !coin && rand() < 0.138
      p.x = x + dx * (coin ? 0.15 : 0.48)
      p.y = Math.max(0.036, y * (coin ? 0.91 : 0.34))
      p.z = -z + dz * 0.46
      p.vx = v * dx
      p.vz = v * dz
      p.vy = (0.9 + rand() * 6.1) * force
      p.kind = coin ? 2 : steam ? 1 : 0
      p.rot = a
      p.size = coin ? 0.013 + rand() * 0.024 : steam ? 0.18 + 0.28 * rand() : 0.017 + rand() * 0.033
      p.age = 0
      p.life = 0.32 + rand() * 0.47
    }
  }
  update(dt: number, r: Race, light: T.Color, intensity: number) {
    this.light.value.copy(light).multiplyScalar(intensity)
    let n = 0
    for (const p of this.particles) {
      if (p.age >= p.life) continue
      p.age += dt
      const t = p.age / p.life
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += (r.boat.speed + p.vz) * dt
      p.vy -= 9.81 * dt
      if (p.y < -0.08 || p.z > 7 || t >= 1) {
        p.age = p.life
        continue
      }
      const mist = p.kind === 1
      const size = p.size * (mist ? 1 + t * 1.63 : 1 - t * 0.28)
      this.pos.setXYZ(n, p.x, p.y, p.z)
      this.style.setXYZW(
        n,
        size,
        (1 - t * t) * clamp(t * 18) * (mist ? 0.116 : 0.87),
        p.kind,
        p.rot + t * 0.31,
      )
      n++
    }
    this.geom.setDrawRange(0, n)
    for (const attr of [this.pos, this.style]) {
      attr.clearUpdateRanges()
      if (n) attr.addUpdateRange(0, n * attr.itemSize)
      attr.needsUpdate = !!n
    }
  }
}
