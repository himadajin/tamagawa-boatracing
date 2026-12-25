import * as T from 'three'
import { clamp, randomStream } from '../game/math'
import type { Race } from '../game/race'
import { isBoat, isObstacle, SHIPS } from '../game/course'
import { Plume } from './plume'
import { trailShader } from './displacement'
import { driftAngle, type WakeField } from './hydrodynamics'

// Stratified GPU emissions. The numbers in each vertex are launch parameters,
// not world coordinates. Points follow ballistic arcs relative to their emitter.
const vertex =
  trailShader +
  `
uniform float time,px,heel,speed,wet,heat;
uniform vec3 sun;
uniform vec4 boats[7];
uniform vec3 surfaces[7];
uniform vec2 sizeYaw[7];
attribute float source;
varying float alpha, mist, light, aspect;
varying vec2 stretch;
void main(){
 int id=int(source);
 vec4 boat=boats[id];
 float s=sign(position.y-.5);
 float u=abs(position.y-.5)*2.;
 float seed=fract(sin(235.1*position.x+position.z*56.)*1351.813);
 // The three sources are bow sheets, rail spray and a narrow propeller jet.
 float jet=1.-step(.279,fract(194.*position.x));
 float sheet=(1.-jet)*step(.528,fract(position.y*113.6));
 mist=step(.949,seed);
 float age=fract(position.x+time*(1.83+seed*.52))*.526;
 float lateral=id==0?heel:0.;
 float thrust=id==0?speed:clamp(boat.w*.116,.32,.99);
 float v=position.z*position.z;
 // Air entrainment creates a narrow foamy core with a softer outer envelope.
 // Saltation from the plate begins with each facet, not a solid cone.
 float fan=fract(position.x*713.23+u*7.2);
 float haze=mix(1.,.57,mist);
 float outside=max(0.,-s*lateral);
 float pulse=.77+.15*sin(time*27.3-18.*age+s*1.27)+.129*sin(time*41.-age*22.8+u*4.21);
 float hSpeed=(1.33+5.87*v+2.1*outside+.37*mist)*thrust;
 float h=.026+age*hSpeed*haze*pulse-4.905*age*age;
 vec3 velocity=vec3(1.07+u*4.04+outside*3.2,hSpeed*haze*pulse-9.81*age,mix(5.9,13.46,thrust));
 float dx=boat.z*.846+age*velocity.x;
 float dz=-.28+age*velocity.z+u*.74;
 if(sheet>.5){
   float a=age*(1.5+thrust*.74);
   float lift=(1.92+outside*.77+v*.43)*thrust*pulse*(1.-.41*u);
   velocity=vec3((1.5+thrust*.74)*(.84+u*.93+.54*outside),
                 (1.5+thrust*.74)*(lift-12.4*a),mix(6.5,15.,thrust));
   dz=-.65+age*velocity.z+.28*seed;
   dx=boat.z*(.85+.083*seed)+age*velocity.x;
   h=.012+a*lift-6.2*a*a;
 }else if(jet>.5){
   float lift=1.-smoothstep(.0,.114,age);
   float flicker=sin(age*43.1-time*24.1+s);
   velocity=vec3(u*(2.73+fan*1.15),velocity.y*.681,mix(5.1,12.4,thrust));
   dx=u*boat.z*.149+age*velocity.x+.034*lift;
   dz=sizeYaw[id].x*.96+age*velocity.z+.1*fan;
   h=h*.681+lift*(.019+.083*v+.027*flicker)*thrust;
 }
 // Coastal carriers have two submerged screws and a broad, raked
 // transom. Low turbulent fans boil up behind them. Keep a sparse bow
 // sheet outboard; spray must not originate inside the deck house.
 if(boat.z>1.1&&id!=0&&(jet>.5||fan>.49)){
    float halfKeel=sizeYaw[id].x;
    float port=boat.z*.394;
    dz=halfKeel-.17+age*(2.8+thrust*4.6)+fan*.61;
    dx=port+(u-.5)*boat.z*.38+(fan-.4)*age*4.;
    h=.024+thrust*(.91+v*3.97)*pulse*age-5.7*age*age;
    if(fan>.88){
       dz=halfKeel-.65+age*4.16;
       dx=boat.z*(.794+.178*u)+.17+age*2.81;
    }
    h*=.76;
    velocity=vec3(fan>.88?4.16:(fan-.4)*4.,
      .76*(thrust*(.91+v*3.97)*pulse-11.4*age),2.8+thrust*4.6);
    jet=1.;
    mist=step(.947,seed);
 }else if(id!=0&&jet<.5){
    dz-=.86*sizeYaw[id].x;
    dx*=.82+.19*smoothstep(.0,1.26,age*9.);
 }
 float follow=id==0?followPath(dz):-sizeYaw[id].y*dz;
 vec3 plane=surfaces[id];
 float waterline=jet>.5?mix(plane.y,plane.z,step(0.,s)):plane.x;
 vec3 p=vec3(boat.x+s*dx+follow,h+waterline,boat.y+dz);
 vec4 mv=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*mv;
 // Integrate the image-space travel during a short exposure. Perspective
 // changes its direction as a droplet climbs past the camera and falls.
 velocity.x*=s;
 vec3 dv=mat3(modelViewMatrix)*velocity;
 vec2 drift=(dv.xy+mv.xy*(dv.z/max(.1,-mv.z)))*vec2(1.,-1.);
 float driftSpeed=length(drift);
 stretch=driftSpeed>.0001?drift/driftSpeed:vec2(0.,1.);
 float spatial=px/max(.1,-mv.z);
 float diameter=.00162+(.0109+.0031*sheet+.0038*jet)*seed*seed*(1.-v*.64);
 if(boat.z>1.1&&jet>.5)diameter*=2.27;
 float across=max(.93,diameter*spatial);
 float sweep=min(3.27*across,.00143*spatial*driftSpeed);
 float size=across+sweep;
 aspect=mix(size/across,1.,mist);
 gl_PointSize=clamp(mix(1.,.768,heat)*mix(size,(.043+age*.147)*spatial,mist),1.,116.);
 alpha=(.99-age)*smoothstep(.0,.059,h)*smoothstep(1.28,2.92,-mv.z)*thrust;
 if(jet>.5)alpha*=1.31;
 alpha*=id==0?wet:1.;
 alpha*=mix(1.,.044,mist)*mix(1.,.784,sheet);
 vec3 sight=normalize(p-cameraPosition);
 float forward=pow(max(.0,dot(sun,sight)),7.4);
 float rim=pow(max(.0,dot(normalize(vec3(s*.61,.62,-.48)),sun)),4.);
 float backLight=.31+forward*.63+rim*.82;
 light=(.211+seed*.922+v*1.69+.11*sheet)*(.63+backLight);
 if(id!=0)light*=1.42;
 if(heat>.001){
   float fresh=1.-smoothstep(.0,.45,age);
   light=mix(light,(.21+fresh*(1.36+3.76*position.z))*step(.56,seed),heat);
   alpha*=mix(1.,mix(.569,1.,step(.79,seed)),heat);
 }

}`
const fragment = `
varying float alpha,mist,light,aspect;
varying vec2 stretch;
uniform vec3 tint;
void main(){
 vec2 p=gl_PointCoord-.5;
 vec2 d=vec2(dot(p,stretch),dot(p,vec2(-stretch.y,stretch.x)));
 d.y*=aspect;
 float r=length(d);
 float mask=1.-smoothstep(.114-.101*mist,.494,r);
 // Thin transparent core, edge return and a direct glint. On the mist
 // component the same energy is scattered over a larger area.
 float rim=smoothstep(.137,.351,r);
 float glint=1.-smoothstep(.041,.173,length(d-vec2(-.043,-.129)));
 float reflection=.451*rim+1.38*glint;
 mask*=mix(.73+.28*rim+.39*glint,1.,mist);
 vec3 c=tint*(light+reflection*(1.-mist)*1.89+max(.0,-d.y)*.34);
 gl_FragColor=vec4(c,mask*alpha);
 #include <colorspace_fragment>
}`

const own = 23500,
  other = 3050
export class Spindrift {
  private geometry = new T.BufferGeometry()
  private plume = new Plume()
  private uniforms = {
    transom: { value: new T.Vector4() },
    sizeYaw: { value: Array.from({ length: 7 }, () => new T.Vector2()) },
    boats: { value: Array.from({ length: 7 }, () => new T.Vector4()) },
    surfaces: { value: Array.from({ length: 7 }, () => new T.Vector3()) },
    tint: { value: new T.Color() },
    sun: { value: new T.Vector3() },
    heat: { value: 0 },
    time: { value: 0 },
    px: { value: 0 },
    heel: { value: 0 },
    speed: { value: 0 },
    wet: { value: 0 },
  }
  readonly points: T.Points
  constructor() {
    const rand = randomStream(543)
    const length = own + 6 * other
    const params = new Float32Array(length * 3),
      source = new Float32Array(length)
    for (let i = 0; i < length; i++) {
      params[i * 3] = rand()
      params[i * 3 + 1] = rand()
      params[i * 3 + 2] = rand()
      source[i] = i < own ? 0 : 1 + Math.floor((i - own) / other)
    }
    this.geometry.setAttribute('position', new T.BufferAttribute(params, 3))
    this.geometry.setAttribute('source', new T.BufferAttribute(source, 1))
    this.points = new T.Points(
      this.geometry,
      new T.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.points.frustumCulled = false
    this.points.renderOrder = 5
    this.points.layers.set(1)
    this.points.add(this.plume.points)
  }
  update(
    run: Race,
    camera: T.PerspectiveCamera,
    height: number,
    light: T.Color,
    sun: T.Vector3,
    intensity: number,
    low: boolean,
    field: WakeField,
  ) {
    const u = this.uniforms,
      boat = run.boat
    const p = run.place
    u.heat.value = field.molten(p)
    u.time.value = run.elapsed
    u.heel.value = clamp(boat.vx / 12, -1, 1)
    u.speed.value = clamp(boat.throttle) * (0.93 + 0.11 * run.power + 0.103 * clamp(boat.speed / 51))
    u.px.value = height * 0.5 * camera.projectionMatrix.elements[5]
    u.wet.value = clamp(1 - boat.height * 3) * field.afloat(0)
    u.sun.value.copy(sun)
    u.tint.value.copy(light).multiplyScalar(intensity * (low ? 1.1 : 0.92))
    u.sizeYaw.value[0].set(1.45, 0)
    u.transom.value.copy(field.track.offsets)
    u.boats.value[0].set(boat.x, 0, 0.668, boat.speed)
    u.surfaces.value[0].setScalar(field.height(boat.x, 0, true))
    let n = 1
    if (!low)
      for (const e of run.course.entities) {
        if (e.z < -1 || e.z > 44 || e.removed || e.flight || !isObstacle(e.kind) || !isBoat(e.kind)) continue
        if (field.afloat(e.z) < 0.5) continue
        u.sizeYaw.value[n].set(SHIPS[e.kind].length, driftAngle(e))
        u.boats.value[n].set(e.x, -e.z, SHIPS[e.kind].width, e.velocity)
        const { width, length } = SHIPS[e.kind],
          lateral = width * 0.394
        const center = e.x - length * u.sizeYaw.value[n].y
        u.surfaces.value[n].set(
          field.height(e.x, -e.z - 0.73 * length),
          field.height(center - lateral, length - e.z),
          field.height(center + lateral, length - e.z),
        )
        if (++n === 7) break
      }
    this.plume.update(field, u.px.value, u.tint.value, u.heat.value, low)
    if (!u.wet.value && n === 1) this.geometry.setDrawRange(0, 0)
    else this.geometry.setDrawRange(0, low ? 6200 : own + (n - 1) * other)
  }
}
