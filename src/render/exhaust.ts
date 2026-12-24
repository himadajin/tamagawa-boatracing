import * as T from 'three'
import { tier } from '../game/economy'
import { approach, clamp } from '../game/math'
import type { Race } from '../game/race'

const vertex = `
uniform float time, power, reach, size, twin;
attribute float side;
varying vec2 strip;
void main() {
  float s=position.z;
  float rush=time*31.-s*16.+side*.74;
  float wobble=sin(rush)*.069+sin(rush*.641+1.1)*.078;
  float r=size*(1.-s)*(1.+sin(13.*s)*.17+wobble);
  vec3 p=vec3(side*twin*(.325+s*s*.135),mix(.278,.51,twin),1.879);
  p.xy+=position.xy*r;
  p.y+=s*(.025-.12*power)+s*s*wobble*.4;
  p.z+=reach*s*(1.+.061*sin(time*29.+side));
  strip=vec2(s,wobble);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
const fragment = `
varying vec2 strip;
uniform vec3 color;
uniform float power;
void main(){
  float s=strip.x;
  float falloff=1.-smoothstep(.36,1.,s);
  float flame=1.-smoothstep(.015,.54,s+strip.y);
  vec3 col=mix(color,vec3(1.,1.,.91),flame*.79);
  gl_FragColor=vec4(col,(.57+power*.4)*falloff);
}`

/** Two tapered plumes mounted directly on the outboard. The starter has one low outlet. */
export class Exhaust {
  private uniforms = {
    time: { value: 0 },
    power: { value: 0 },
    reach: { value: 0 },
    size: { value: 0 },
    twin: { value: 0 },
    color: { value: new T.Color() },
  }
  private amount = 0
  readonly mesh: T.Mesh
  constructor() {
    const vertices: number[] = [],
      side: number[] = [],
      faces: number[] = []
    for (const sign of [-1, 1]) {
      for (let j = 0; j <= 15; j++)
        for (let i = 0; i < 10; i++) {
          const angle = (i * Math.PI) / 5,
            a = side.length,
            b = i === 9 ? a - 9 : a + 1
          vertices.push(Math.cos(angle), Math.sin(angle), j / 15)
          side.push(sign)
          if (j < 15) faces.push(a, b, a + 10, a + 10, b, b + 10)
        }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setAttribute('side', new T.Float32BufferAttribute(side, 1))
    geo.setIndex(faces)
    this.mesh = new T.Mesh(
      geo,
      new T.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.mesh.layers.set(1)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
  update(run: Race | null, dt: number, boat: T.Object3D) {
    this.mesh.visible = false
    if (!run) {
      this.amount = 0
      return
    }
    const t = tier(run.levels.motor),
      u = this.uniforms
    const surge = run.boat.boost > 0 || run.fever > 0
    const on = t >= 2 || surge
    this.amount = approach(this.amount, on ? clamp(run.boat.throttle) : 0, 15, dt)
    if (this.amount < 0.045) return
    this.mesh.visible = true
    this.mesh.geometry.setDrawRange(0, t ? 1800 : 900)
    this.mesh.position.copy(boat.position)
    this.mesh.quaternion.copy(boat.quaternion)
    u.twin.value = t ? 1 : 0
    u.time.value = run.elapsed
    u.power.value = run.power
    u.size.value = (t ? 0.103 + Math.min(0.079, t * 0.017) : 0.07) * (0.86 + 0.25 * run.power)
    u.reach.value = (0.24 + 0.269 * Math.min(7, t) + (surge ? 1.03 : 0)) * this.amount
    u.color.value
      .setHex(run.fever ? 0xff9710 : t < 3 ? 0x18cfff : t < 5 ? 0xff4610 : t % 2 ? 0x9936ff : 0x18eeef)
      .convertLinearToSRGB()
  }
}
