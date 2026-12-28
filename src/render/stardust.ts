import * as T from 'three'
import { mix, randomStream } from '../game/math'
import type { Race } from '../game/race'
import type { StageId } from '../game/stages'
import { turbulence } from './drift'
import type { WakeField } from './hydrodynamics'
import { nightfall } from './orbits'

// Dust that the sun lights up as the boat flies through it. Both kinds cover
// what is behind them instead of adding light, so they also read against the
// bright face of a planet. Patches of the passage are dense, others clear.
const common = `
uniform float travel,density,boatX;
uniform vec2 gap;
uniform vec3 sunColor,sunDirection,tint,bounce;
// Harmonics of one period, so the patches stay continuous over any distance.
float patches(vec3 p){
 float s=(p.z-travel)*.00604152;
 float a=sin(s*7.+p.x*.06+1.1)+sin(s*13.-p.y*.17+p.x*.031)+.7*sin(s*29.+p.x*.11+p.y*.09);
 return smoothstep(-.9,1.5,a);
}
// Fine dust scatters mostly forward. It lights up on the side of the sun.
vec3 lit(vec3 p){
 float c=dot(normalize(p-cameraPosition),sunDirection);
 float forward=.1/pow(1.32-1.12*c,1.5);
 return tint*(sunColor*(.3+forward)+bounce);
}
float within(float z){return step(gap.x,-z)*step(-z,gap.y);}`

const moteVertex = `
attribute vec4 seed;
uniform float speed,focal,rush;
uniform vec2 screen;
varying vec4 vColor;
varying vec3 vShape;
${common}
const float reach=80.;
void main(){
 vec3 p;
 p.z=mod(seed.z*reach+travel,reach)-reach+7.;
 // Most of it streams past close to the boat, where the parallax is strongest.
 float span=mix(24.,76.,step(.62,fract(seed.w*91.7)));
 p.x=mod(seed.x*span-boatX,span)-.5*span+boatX;
 float level=seed.y*2.-1.;
 p.y=.7+level*abs(level)*mix(5.5,12.,step(30.,span));
 float grade=seed.w*seed.w*seed.w;
 float radius=mix(.006,.03,grade);
 // An open shutter, like a film camera.
 vec3 q=p-vec3(0.,0.,min(speed,95.)*.0105*(1.+13.*rush*rush));
 vec4 a=modelViewMatrix*vec4(p,1.),b=modelViewMatrix*vec4(q,1.);
 float z=-a.z;
 // Keep the air in front of the driver clear.
 float open=1.-.8*(1.-smoothstep(2.2,5.,abs(p.x-boatX)))*step(-.5,p.y);
 float share=patches(p)*density;
 float exists=step(fract(seed.x*713.7+seed.w*37.1),share)*open*within(p.z);
 exists*=smoothstep(.9,2.6,z)*smoothstep(reach-16.,18.,z);
 if(exists<=0.){gl_Position=vec4(2.,2.,2.,1.);vColor=vec4(0.);vShape=vec3(0.);return;}
 vec4 ca=projectionMatrix*a,cb=projectionMatrix*b;
 vec2 axis=(cb.xy/cb.w-ca.xy/ca.w)*screen*.5;
 float extent=length(axis);
 axis=extent>.01?axis/extent:vec2(0.,1.);
 // A grain has a size, a diffraction limit and a circle of confusion.
 float own=radius*focal/z;
 float blur=focal*.006*max(0.,1./z-1./11.);
 float limit=max(.42,.00042*screen.y);
 float wide=sqrt(own*own+blur*blur+limit*limit);
 float across=position.y*wide*2.;
 float along=(position.x*.5+.5)*extent+position.x*wide*2.;
 vec4 at=mix(ca,cb,clamp(position.x*.5+.5,0.,1.));
 at.xy+=(vec2(-axis.y,axis.x)*across+axis*position.x*wide*2.)*2./screen*at.w;
 gl_Position=at;
 vShape=vec3(along/wide,position.y*2.,extent/wide);
 // The same light spreads over the whole streak.
 float cover=min(1.,(own*own+.4*limit*limit)/(wide*wide)*(wide*7./(wide*7.+extent))*mix(8.4,3.1,smoothstep(8.,34.,z)));
 // Sooty grains stand out against a planet, icy ones against the night.
 float pale=fract(seed.w*53.9+seed.y*7.7);
 vColor=vec4(mix(lit(p)*(pale<.36?.1:1.+1.1*pale),vec3(.75,1.15,1.9),.75*rush*rush),cover*exists*(1.+2.*rush));
}`
const moteFragment = `
varying vec4 vColor;
varying vec3 vShape;
void main(){
 float beyond=max(max(-vShape.x,vShape.x-vShape.z),0.);
 // The shutter opens and closes gradually.
 float s=clamp(vShape.x/max(.01,vShape.z),0.,1.);
 float taper=mix(1.,4.*s*(1.-s),smoothstep(2.,9.,vShape.z));
 float a=vColor.a*taper*exp(-1.3*(beyond*beyond+vShape.y*vShape.y));
 gl_FragColor=vec4(vColor.rgb*a,a);
}`

const veilVertex = `
attribute vec4 seed;
varying vec4 vColor;
varying vec2 vUv,vSeed;
${common}
const float reach=208.;
void main(){
 vec3 p;
 p.z=mod(seed.z*reach+travel,reach)-reach+4.;
 float side=seed.x<.5?-1.:1.;
 float u=fract(seed.x*2.);
 // Two out of three pass below the keel, the others to either side.
 if(seed.w<.66)p=vec3((u*2.-1.)*42.,-5.-13.*seed.y,p.z);
 else p=vec3(side*(15.+27.*u),-3.+15.*seed.y,p.z);
 float size=mix(5.,12.,fract(seed.w*7.3));
 vec4 eye=modelViewMatrix*vec4(p,1.);
 float z=-eye.z;
 float angle=seed.y*19.;
 mat2 turn=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
 eye.xy+=turn*(position.xy*vec2(1.5,.8))*size;
 gl_Position=projectionMatrix*eye;
 vUv=position.xy;
 vSeed=seed.xy*7.;
 float a=smoothstep(4.,24.,z)*smoothstep(reach-8.,reach-90.,z)*within(p.z);
 vColor=vec4(lit(p)*.7,a*density*(.25+.75*patches(p)));
}`
const veilFragment = `
uniform sampler2D grain;
uniform float strength;
varying vec4 vColor;
varying vec2 vUv,vSeed;
float n(vec2 p){return texture2D(grain,p).r;}
void main(){
 float r=dot(vUv,vUv);
 if(r>1.)discard;
 vec2 p=vUv*vec2(.011,.0075)+vSeed;
 vec2 warp=vec2(n(p*.7),n(p*.7+.37))-.5;
 p+=warp*.0035;
 float f=.5*n(p)+.28*n(p*2.13+.2)+.15*n(p*4.31+.4)+.07*n(p*9.1+.7);
 float a=smoothstep(.36,.72,f)*(1.-r)*(1.-r)*vColor.a*strength;
 gl_FragColor=vec4(vColor.rgb*(.7+.9*f)*a,a);
}`

interface Haze {
  density: number
  /** Opacity of the drifting veils. */
  veil: number
  tint: T.Color
  bounce: T.Color
}
const haze = (density: number, veil: number, tint: number, bounce: [number, number, number]): Haze => ({
  density,
  veil,
  tint: new T.Color(tint),
  bounce: new T.Color(...bounce),
})
const passages: Partial<Record<StageId, Haze>> = {
  galaxy: haze(0.92, 0.42, 0xd8d3ca, [0.03, 0.06, 0.12]),
  // Powdered ice above the ring plane.
  saturn: haze(1, 0.55, 0xefe6d6, [0.1, 0.09, 0.07]),
  hole: haze(0.9, 0.6, 0xd99a6a, [0.32, 0.13, 0.05]),
  edge: haze(0.92, 0.42, 0xcfd3dd, [0.1, 0.1, 0.13]),
}

const period = 1040,
  motes = 2200,
  veils = 34
function quads(count: number, seed: number) {
  const rand = randomStream(seed)
  const g = new T.InstancedBufferGeometry()
  g.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3),
  )
  g.setIndex([0, 1, 2, 2, 1, 3])
  g.setAttribute(
    'seed',
    new T.InstancedBufferAttribute(
      Float32Array.from({ length: count * 4 }, () => rand()),
      4,
    ),
  )
  g.instanceCount = count
  return g
}

export class Stardust {
  readonly root = new T.Group()
  private fine = quads(motes, 77123)
  private uniforms = {
    travel: { value: 0 },
    speed: { value: 0 },
    rush: { value: 0 },
    density: { value: 0 },
    strength: { value: 0 },
    boatX: { value: 0 },
    focal: { value: 500 },
    gap: { value: new T.Vector2() },
    screen: { value: new T.Vector2(1, 1) },
    sunColor: { value: new T.Color() },
    sunDirection: { value: new T.Vector3() },
    tint: { value: new T.Color() },
    bounce: { value: new T.Color() },
    grain: { value: turbulence() },
  }
  constructor() {
    for (const [geometry, vertexShader, fragmentShader, order] of [
      [quads(veils, 5077), veilVertex, veilFragment, 2],
      [this.fine, moteVertex, moteFragment, 3],
    ] as const) {
      const mesh = new T.Mesh(
        geometry,
        new T.ShaderMaterial({
          uniforms: this.uniforms,
          vertexShader,
          fragmentShader,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          forceSinglePass: true,
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
        }),
      )
      mesh.frustumCulled = false
      mesh.renderOrder = order
      mesh.layers.set(1)
      this.root.add(mesh)
    }
    this.root.visible = false
  }
  get meshes() {
    return this.root.children as T.Mesh[]
  }
  update(
    run: Race,
    camera: T.PerspectiveCamera,
    width: number,
    height: number,
    low: boolean,
    reduced: boolean,
    sea: WakeField,
    sunlight: T.Color,
    direction: T.Vector3,
  ) {
    const { gap } = sea
    this.root.visible = gap.x < 208 && gap.y > -9
    if (!this.root.visible) return
    const u = this.uniforms,
      { stage, next, blend } = run.place
    const from = passages[stage.id] ?? passages[next.id] ?? passages.edge!
    const to = passages[next.id] ?? from
    u.density.value = mix(from.density, to.density, blend)
    u.strength.value = mix(from.veil, to.veil, blend)
    u.tint.value.copy(from.tint).lerp(to.tint, blend)
    u.bounce.value.copy(from.bounce).lerp(to.bounce, blend)
    u.sunColor.value.copy(sunlight).multiplyScalar(1 - 0.6 * nightfall(run.place))
    u.sunDirection.value.copy(direction)
    // Keep the phase small, so single precision suffices after many laps.
    u.travel.value = run.flow % (period * 3)
    u.speed.value = run.boat.speed
    u.rush.value = reduced ? 0 : run.rush
    u.boatX.value = run.boat.x
    u.focal.value = height * 0.5 * camera.projectionMatrix.elements[5]
    u.screen.value.set(width, height)
    u.gap.value.copy(gap)
    this.fine.instanceCount = low ? 900 : motes
  }
}
