import * as T from 'three'
import { SHIPS, type Entity, type Obstacle } from '../game/course'
import type { Race } from '../game/race'

// Height above the waterline, distance aft of the centre, and glare diameter, in metres.
const mounts: Partial<Record<Obstacle, [number, number, number]>> = {
  racer: [0.78, 1.32, 0.62],
  gold: [0.78, 1.32, 0.62],
  skiff: [1.12, 2.8, 0.7],
  gondola: [1.25, 4.4, 0.7],
  fishing: [2.62, 0.9, 0.9],
  treasure: [2.62, 1.4, 0.9],
  lantern: [2.95, 4.9, 1],
  barge: [3.86, 6.9, 1.3],
  // Low on the stern, so the lamp stays in the picture at close range.
  tanker: [2.75, 99, 2.4],
  bullion: [2.75, 99, 2.4],
}
const vertex = `
attribute float glow;
attribute float size;
uniform float focal;
varying float vGlow;
void main(){
  vec4 eye=modelViewMatrix*vec4(position,1.);
  // Pull the lamp towards the lens, so its own housing never hides it.
  eye.xyz*=.985;
  gl_Position=projectionMatrix*eye;
  gl_PointSize=clamp(focal*size*projectionMatrix[1][1]/max(1.,-eye.z),9.,180.);
  vGlow=glow;
}`
const fragment = `
varying float vGlow;
void main(){
  float r=length(gl_PointCoord-.5)*2.;
  float core=1.-smoothstep(.1,.2,r);
  float halo=pow(max(0.,1.-r),2.6);
  vec3 col=vec3(2.4,1.25,.7)*core+vec3(1.9,.16,.05)*halo;
  gl_FragColor=vec4(col*vGlow,1.);
  #include <colorspace_fragment>
}`
const capacity = 6

/** Red lamps on the ships ahead that would repel the boat at its present speed. */
export class Beacons {
  readonly root: T.Points
  private pos = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage)
  private glow = new T.BufferAttribute(new Float32Array(capacity), 1).setUsage(T.DynamicDrawUsage)
  private size = new T.BufferAttribute(new Float32Array(capacity), 1).setUsage(T.DynamicDrawUsage)
  private focal = { value: 500 }
  private count = 0
  constructor() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', this.pos)
    g.setAttribute('glow', this.glow)
    g.setAttribute('size', this.size)
    g.setDrawRange(0, 0)
    this.root = new T.Points(
      g,
      new T.ShaderMaterial({
        uniforms: { focal: this.focal },
        vertexShader: vertex,
        fragmentShader: fragment,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.root.frustumCulled = false
    this.root.renderOrder = 5
    this.root.layers.set(1)
  }
  begin(pixels: number) {
    this.count = 0
    this.focal.value = pixels * 0.5
  }
  /** Two flashes per second, well below the rate that can trigger seizures. */
  add(e: Entity, hull: T.Matrix4, r: Race, steady: boolean) {
    const mount = mounts[e.kind as Obstacle]
    if (!mount || this.count >= capacity) return
    point.set(0, mount[0], Math.min(mount[1], SHIPS[e.kind as Obstacle].length)).applyMatrix4(hull)
    const phase = (r.elapsed * 2 + e.id * 0.37) % 1
    this.pos.setXYZ(this.count, point.x, point.y, point.z)
    this.size.setX(this.count, mount[2])
    this.glow.setX(this.count++, steady || phase < 0.55 ? 1 : 0.12)
  }
  end() {
    this.root.geometry.setDrawRange(0, this.count)
    this.root.visible = this.count > 0
    this.pos.needsUpdate = this.glow.needsUpdate = this.size.needsUpdate = this.count > 0
  }
}
const point = new T.Vector3()
