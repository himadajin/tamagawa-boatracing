import * as T from 'three'
import { randomStream } from '../game/math'
import type { WakeField } from './hydrodynamics'

// The crests of pressure splashes shear into droplets at different times.
// Unlike prop wash these are finite events; they stop drawing as soon as
// the camera has passed them. All sources share one point buffer.
const vertex = `
attribute float slot;
uniform vec4 jets[5],origins[5];
uniform float focal;
varying float brightness,opacity,fog;
varying vec2 streak;
void main(){
  int index=int(slot);
  vec4 hit=jets[index],origin=origins[index];
  float angle=position.x*6.2831853;
  float r=position.y,seed=position.z;
  fog=step(.926,seed);
  float birth=.017*r+.045*seed*seed;
  float t=max(.0,hit.z-birth);
  float impulse=hit.w;
  float direction=sin(angle);
  float gust=sin(angle*11.+origin.w)*.22+.073*sin(angle*31.+origin.w);
  float launch=(.22+.78*r*r)*(.91+gust)*impulse;
  float up=(1.31+6.72*launch)*(1.-.24*fog);
  float outflow=2.46+3.56*(1.-r)+.91*gust;
  float radial=origin.x*(.5+.73*seed)+t*outflow*impulse;
  float y=.033+up*t-4.905*t*t;
  float horizontal=cos(angle);
  float x=hit.x+horizontal*radial;
  float z=hit.y+radial*direction*.715+(seed-.36)*.426*origin.y;
  // Inner sheets erupt along the two shoulders of the impact, then
  // separate into coarse spume underneath the higher scattered droplets.
  float sheet=step(.39,fract(137.318*seed));
  if(sheet>.5){
    float side=sign(direction);
    float breakUp=fract(seed*31.815);
    float spray=fract(43.517*r);
    float sheetHeight=.55+.26*sin(8.6*angle+origin.w)+.13*cos(21.*angle-origin.w)+.27*spray;
    float vertical=sqrt(seed)*sheetHeight;
    float fan=.31+breakUp+.76*vertical+.19*r;
    float height=t*(2.19+3.53*impulse);
    y=.011+(height*vertical-4.905*t*t)*(.56+.756*r);
    x=hit.x+side*(.346+.118*origin.x+t*(.81+3.3*fan)+.217*horizontal+.311*(spray-.5));
    z=hit.y-.876+1.08*horizontal+(r-.5)*1.71+origin.y*(spray-.62)*.243;
  }
  vec3 p=vec3(x,origin.z+y,z);
  vec4 view=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*view;
  float size=mix(.01+.033*seed*seed+.016*(1.-r)+.015*sheet,.145+.87*t,fog);
  gl_PointSize=clamp(size*focal/max(.7,-view.z),1.,137.);
  vec2 v=vec2(horizontal*outflow,up-9.81*t);
  streak=normalize(v+vec2(.0001,.0001));
  brightness=mix(.33+2.37*r*r+seed*.51,1.08,fog);
  brightness=mix(brightness,.76+.64*seed+.23*r,sheet);
  opacity=mix(.81-.33*sheet,.07,fog)*smoothstep(.0,.065,y)*smoothstep(.0,.017,t)
    *(1.-smoothstep(.36,1.16,t))*smoothstep(2.21,4.83,-view.z);
  // Fine spray may cross the boat silhouette. Thin the diffuse core in
  // the sight line, so the passing side remains readable during a crash.
  vec2 screen=gl_Position.xy/max(.01,gl_Position.w);
  opacity*=.32+.68*smoothstep(.05,.51,abs(screen.x));
}`
const fragment = `
uniform vec3 tint;
uniform float heat;
varying float brightness,opacity,fog;
varying vec2 streak;
void main(){
  vec2 uv=gl_PointCoord-.5;
  float x=dot(uv,vec2(streak.y,streak.x)),y=dot(uv,vec2(-streak.x,streak.y));
  vec2 d=vec2(x*mix(1.84,1.,fog),y);
  float edge=smoothstep(.13,.483,length(d));
  float light=brightness+.96*(1.-smoothstep(.02,.17,length(d-vec2(.06,-.143))));
  vec3 mist=mix(tint,vec3(luminance(tint))*.93,.43);
  vec3 col=mix(mist*light,vec3(1.,.368,.053)*brightness,heat);
  gl_FragColor=vec4(col,(1.-edge)*opacity);
  #include <colorspace_fragment>
}`

const cloud = 4850
export class Plume {
  private uniforms = {
    origins: { value: [] as T.Vector4[] },
    jets: { value: [] as T.Vector4[] },
    focal: { value: 1 },
    tint: { value: new T.Color() },
    heat: { value: 0 },
  }
  readonly points: T.Points
  constructor() {
    const n = cloud * 5
    const rand = randomStream(375641)
    const params = Float32Array.from({ length: n * 3 }, () => rand())
    const ids = Float32Array.from({ length: n }, (_, i) => Math.floor(i / cloud))
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(params, 3))
    geometry.setAttribute('slot', new T.BufferAttribute(ids, 1))
    geometry.setDrawRange(0, 0)
    this.points = new T.Points(
      geometry,
      new T.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.points.layers.set(1)
    this.points.renderOrder = 4
    this.points.frustumCulled = false
  }
  update(field: WakeField, focal: number, color: T.Color, heat: number, low: boolean) {
    const { jets, origins, count } = field.impacts
    this.points.visible = count > 0 && field.afloat(0) > 0.5
    if (!this.points.visible) return
    for (let i = 0; i < count; i++) {
      const j = jets[i]
      origins[i].z = field.height(j.x, j.y)
      origins[i].w = j.x * 1.73
    }
    this.uniforms.origins.value = origins
    this.uniforms.jets.value = jets
    this.uniforms.focal.value = focal
    this.uniforms.tint.value.copy(color)
    this.uniforms.heat.value = heat
    this.points.geometry.setDrawRange(0, low ? 1650 : count * cloud)
  }
}
