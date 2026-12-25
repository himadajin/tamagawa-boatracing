import * as T from 'three'
import { clamp } from '../game/math'
import type { Race } from '../game/race'
import { isBoat, isObstacle, SHIPS } from '../game/course'
import type { WakeField } from './hydrodynamics'

// Without water to push against, the engines burn. Integrate the glowing gas
// through a box around each jet, so it has depth from any angle.
const vertex = `
attribute float source;
uniform vec4 jets[7];
uniform vec2 shapes[7];
varying vec3 at;
varying vec4 form;
varying vec3 eye;
void main(){
 int id=int(source);
 vec4 jet=jets[id];
 vec2 shape=shapes[id];
 vec3 local=vec3(position.xy*shape.x*2.4,(position.z+.5)*shape.y);
 at=local;
 eye=cameraPosition-jet.xyz;
 form=vec4(shape,jet.w,source);
 gl_Position=jet.w<=.0?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(jet.xyz+local,1.);
}`
const fragment = `
uniform float time;
varying vec3 at;
varying vec4 form;
varying vec3 eye;
void main(){
 vec3 ray=normalize(at-eye);
 vec3 bound=vec3(form.x*2.4,form.x*2.4,form.y);
 vec3 inv=1./(ray+vec3(.00001));
 vec3 a=(vec3(-bound.xy,0.)-at)*inv,b=(bound-at)*inv;
 vec3 far=max(a,b);
 float depth=min(far.x,min(far.y,far.z));
 float stride=depth/12.;
 vec3 light=vec3(0.);
 float flicker=.9+.1*sin(time*71.+form.w*9.)*sin(time*43.);
 for(int i=0;i<12;i++){
   vec3 p=at+ray*stride*(float(i)+.5);
   float s=clamp(p.z/form.y,0.,1.);
   float width=form.x*(.7+1.3*s);
   float r=length(p.xy)/width;
   float turbulent=1.+.16*sin(p.z/form.x*2.3-time*61.+atan(p.y,p.x)*3.)*s;
   float sheath=exp(-r*r*3.1*turbulent)*pow(1.-s,2.2);
   float node=.5+.5*cos(p.z/form.x*3.4);
   float core=exp(-r*r*(15.+30.*s))*pow(1.-s,1.35)*(.42+1.5*node*node*node);
   light+=(vec3(.07,.2,.62)*sheath+vec3(1.5,1.95,2.6)*core)*stride/form.x;
 }
 gl_FragColor=vec4(light*form.z*flicker,1.);
}`

const jets = 7
export class Exhaust {
  readonly mesh: T.Mesh
  private uniforms = {
    time: { value: 0 },
    jets: { value: Array.from({ length: jets }, () => new T.Vector4()) },
    shapes: { value: Array.from({ length: jets }, () => new T.Vector2(1, 1)) },
  }
  constructor() {
    const box = new T.BoxGeometry(2, 2, 1)
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', box.getAttribute('position'))
    g.setIndex(box.index)
    g.setAttribute(
      'source',
      new T.InstancedBufferAttribute(
        Float32Array.from({ length: jets }, (_, i) => i),
        1,
      ),
    )
    g.instanceCount = jets
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: vertex,
        fragmentShader: fragment,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
    this.mesh.layers.set(1)
    this.mesh.visible = false
  }
  update(run: Race, sea: WakeField) {
    const { gap } = sea
    this.mesh.visible = gap.x < 90 && gap.y > -9
    if (!this.mesh.visible) return
    const u = this.uniforms,
      b = run.boat
    u.time.value = run.elapsed % 100
    const surge = Number(b.surge > 0)
    u.jets.value[0].set(
      b.x,
      b.height - 0.13,
      1.5,
      clamp(b.thrust) * clamp(0.3 + b.throttle) * (1 - sea.afloat(0)),
    )
    u.shapes.value[0].set(0.105 + 0.03 * surge, 1.15 + 0.75 * surge)
    let n = 1
    for (const e of run.course.entities) {
      if (e.z < -1 || e.z > 90 || e.flight || !isObstacle(e.kind) || !isBoat(e.kind)) continue
      if (e.z < gap.x || e.z > gap.y) continue
      const { length, width } = SHIPS[e.kind]
      const large = width > 1.1
      const power = clamp(0.5 + e.velocity * 0.05)
      u.jets.value[n].set(e.x, large ? 0.35 : -0.08, length - e.z, power)
      u.shapes.value[n].set(large ? width * 0.13 : 0.11, (large ? width * 1.7 : 1.9) * power)
      if (++n === jets) break
    }
    for (; n < jets; n++) u.jets.value[n].w = 0
  }
}
