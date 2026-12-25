import * as T from 'three'
import { clamp } from '../game/math'
import { SHIPS, type Obstacle } from '../game/course'
import type { Burst, Race } from '../game/race'

const capacity = 1536
const pointVertex = `
attribute vec4 style;
varying vec4 vStyle;
uniform float scale;
void main(){
  vec4 eye=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*eye;
  gl_PointSize=clamp(scale*style.x*projectionMatrix[1][1]/max(.7,-eye.z),1.,style.z>1.5?420.:92.);
  vStyle=style;
  // Fire thins out close to the lens, so the way ahead stays readable.
  float heat=step(1.5,style.z);
  vStyle.y*=smoothstep(mix(1.6,4.6,heat),mix(3.3,9.,heat),-eye.z);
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
  col*=light;
  // Burning fuel gives off its own light. Kind 2 to 3 carries its age.
  float fire=step(1.5,vStyle.z)*step(vStyle.z,3.5);
  float cool=clamp(vStyle.z-2.,0.,1.);
  float lick=.5+.5*sin(uv.x*17.+vStyle.w*5.)*sin(uv.y*13.-vStyle.w*3.);
  vec3 flame=mix(vec3(2.1,.95,.24),vec3(.72,.1,.015),clamp(cool*1.1+r*1.5-.35*lick,0.,1.));
  col=mix(col,flame,fire);
  float soot=step(3.5,vStyle.z)*step(vStyle.z,4.5);
  col=mix(col,light*(.1+.09*lick),soot);
  // Molten sparks draw a line along their flight. Kind 5 to 6 carries their age.
  float chip=step(4.5,vStyle.z);
  float age=clamp(vStyle.z-5.,0.,1.);
  vec3 ember=mix(vec3(9.,6.2,3.4),vec3(3.4,.62,.08),smoothstep(.0,.8,age));
  col=mix(col,ember,chip);
  float taper=clamp(.5+uv.x,0.,1.);
  float line=exp(-uv.y*uv.y*mix(5200.,1500.,taper))*smoothstep(.0,.75,taper)*smoothstep(1.,.93,taper);
  fade=mix(fade,line,chip);
  fade*=mix(1.,.72+.28*lick,max(fire,soot));
  gl_FragColor=vec4(col,fade*vStyle.y);
  #include <colorspace_fragment>
}`

/** Short-lived pressure splashes, distinct from the continuous propeller wash.
 * Fuel fires use the same buffer, with larger sprites that rise instead of falling. */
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
  burst(effect: Burst, x: number, z: number, y: number, count: number, dry = false, source?: Obstacle) {
    const rand = Math.random
    if (effect === 'blast') this.ignite(x, z, y, Math.sqrt(count / 19), source && SHIPS[source])
    if (dry) return this.shatter(x, z, y, effect === 'foam' || effect === 'wave' ? count * 0.6 : count * 3)
    const force = effect === 'explosion' || effect === 'blast' ? 1.8 : effect === 'impact' ? 1.23 : 0.81
    const amount = Math.min(capacity / 2, count * 5)
    for (let i = 0; i < amount; i++) {
      const a = rand() * Math.PI * 2,
        dx = Math.cos(a),
        dz = Math.sin(a)
      const p = this.particles[this.index++ % capacity]
      const v = (0.4 + rand() * 5.4) * force
      const steam = rand() < 0.138
      p.x = x + dx * 0.48
      p.y = Math.max(0.036, y * 0.34)
      p.z = -z + dz * 0.46
      p.vx = v * dx
      p.vz = v * dz
      p.vy = (0.9 + rand() * 6.1) * force
      p.kind = steam ? 1 : 0
      p.rot = a
      p.size = steam ? 0.18 + 0.28 * rand() : 0.017 + rand() * 0.033
      p.age = 0
      p.life = 0.32 + rand() * 0.47
    }
  }
  /** Without water, a collision only throws off sparks. They fly on in straight lines. */
  private shatter(x: number, z: number, y: number, count: number) {
    const rand = Math.random
    for (let i = 0; i < Math.min(capacity / 3, count); i++) {
      const p = this.particles[this.index++ % capacity]
      const a = rand() * Math.PI * 2,
        up = rand() * 2 - 1,
        v = 1 + 8 * rand() * rand()
      p.x = x + Math.cos(a) * 0.4
      p.y = y + up * 0.3
      p.z = -z + Math.sin(a) * 0.4
      p.vx = Math.cos(a) * v
      p.vy = up * v
      p.vz = Math.sin(a) * v
      p.kind = 5
      p.rot = a
      p.size = 0.22 + 0.75 * rand() ** 3
      p.age = 0
      p.life = 0.25 + rand() ** 2 * 0.9
    }
  }
  /** A short fireball inside a column of dark smoke, spread over the length of the ship. */
  private ignite(x: number, z: number, y: number, scale: number, ship = { width: 0.7, length: 0.7 }) {
    const rand = Math.random
    const smoke = 34,
      fire = 52
    for (let i = 0; i < smoke + fire; i++) {
      const p = this.particles[this.index++ % capacity]
      const a = rand() * Math.PI * 2,
        burning = i >= smoke
      const v = (burning ? 1 + rand() * 4.2 : 0.6 + rand() * 2.4) * scale
      p.x = x + Math.cos(a) * rand() * ship.width
      p.z = -z + Math.sin(a) * rand() * ship.length * 0.8
      p.y = y + rand() * 0.8 * scale
      p.vx = Math.cos(a) * v
      p.vz = Math.sin(a) * v
      p.vy = (burning ? 1.5 + rand() * 4.6 : 2.6 + rand() * 3.4) * scale
      p.kind = burning ? 2 : 4
      p.rot = a
      p.size = (burning ? 0.4 + rand() * 0.7 : 0.6 + rand() * 0.8) * scale
      p.age = 0
      p.life = burning ? 0.3 + rand() * 0.42 : 0.8 + rand() * 0.7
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
      // The burning wreck is thrown forward and takes its fire along.
      const chip = p.kind === 5
      p.z += (r.boat.speed * (chip ? 0.45 : p.kind > 1 ? 0.22 : 1) + p.vz) * dt
      if (p.kind > 1) {
        const drag = Math.exp((chip ? -0.6 : -2.6) * dt)
        p.vx *= drag
        p.vz *= drag
        p.vy *= drag
      } else p.vy -= 9.81 * dt
      if ((!chip && p.y < -0.08) || p.z > 7 || t >= 1) {
        p.age = p.life
        continue
      }
      const mist = p.kind === 1
      const heat = p.kind > 1
      const size = p.size * (chip ? 1 - t * 0.5 : heat ? 0.55 + t * 1.5 : mist ? 1 + t * 1.63 : 1 - t * 0.28)
      this.pos.setXYZ(n, p.x, p.y, p.z)
      // Turn a spark along its path on the screen, including its approach to the lens.
      const nearing = (r.boat.speed * 0.45 + p.vz) / Math.max(1, 6.3 - p.z)
      const angle = chip
        ? Math.atan2(p.vy + (p.y - 2.5 - r.boat.height) * nearing, p.vx + (p.x - r.boat.x) * nearing)
        : p.rot + t * 0.31
      this.style.setXYZW(
        n,
        size,
        (1 - t * t) * clamp(t * 18) * (p.kind === 4 ? 0.62 : p.kind === 2 ? 0.7 : mist ? 0.116 : 0.87),
        chip ? 5 + t * 0.99 : p.kind === 2 ? 2 + t * 0.99 : p.kind,
        angle,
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
