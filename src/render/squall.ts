import * as T from 'three'
import { clamp, mix, randomStream, smooth } from '../game/math'
import { lengthOf } from '../game/stages'
import { Drift, turbulence } from './drift'
import { foliageTime } from './site'
import { group } from './geometry'
import { feeder } from './feeder'
import type { Region } from './region'

export const squall = {
  strength: { value: 0 },
  discharge: { value: 0 },
  speed: { value: 0 },
  travel: { value: 0 },
  economy: { value: false },
}
export function updateSquall(
  strength: number,
  clock: number,
  flow: number,
  speed: number,
  low: boolean,
  reduced: boolean,
) {
  squall.strength.value = strength
  squall.travel.value = flow
  squall.speed.value = speed
  squall.economy.value = low
  // A single distant discharge, with a soft rise and a wider afterglow.
  // The accessibility switch leaves the sky completely steady.
  const phase = (clock + 2.1) % 8.14
  squall.discharge.value = reduced
    ? 0
    : strength * smooth(phase / 0.167) * (1 - smooth((phase - 0.139) / 0.539))
}

const rain = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  forceSinglePass: true,
  side: T.DoubleSide,
  uniforms: { ...squall, clock: foliageTime },
  vertexShader: `
 uniform float clock,strength,travel,speed;
 attribute vec4 seed;
 varying vec2 v;
 varying float light;
 void main(){
   vec3 drop=seed.xyz*vec3(39.,17.,42.);
   drop.x=mod(drop.x-clock*8.7+1.07*sin(clock+seed.z*32.),39.)-19.5;
   drop.y=mod(drop.y-clock*(7.69+seed.w*3.3),17.);
   drop.z=mod(drop.z+travel+clock*2.91,42.)-36.;
   float exposure=.008+.008*seed.w;
   vec3 trail=vec3(-8.7,-9.6,speed+2.91)*exposure;
   drop+=trail*position.y;
   vec4 mv=modelViewMatrix*vec4(drop,1.);
   mv.x+=position.x*(.009+.0021*abs(mv.z));
   light=strength*(.047+.19*seed.w)*smoothstep(.91,3.91,-mv.z)*(1.-smoothstep(18.,38.,-mv.z));
   v=position.xy;
   gl_Position=projectionMatrix*mv;
 }`,
  fragmentShader: `
 varying vec2 v;
 varying float light;
 void main(){
   float a=(1.-smoothstep(.07,.5,abs(v.x)))*(1.-smoothstep(.17,.5,abs(v.y)));
   gl_FragColor=vec4(.49,.575,.63,a*light);
   #include <colorspace_fragment>
 }`,
})
function shower(region: Region) {
  const r = randomStream(9147)
  const geom = new T.InstancedBufferGeometry()
  const blade = new T.PlaneGeometry(1, 1)
  geom.setIndex(blade.index!)
  geom.setAttribute('position', blade.attributes.position)
  const count = 12700
  geom.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, r), 4))
  const drops = new T.Mesh(geom, rain)
  drops.renderOrder = 7
  drops.layers.set(1)
  drops.frustumCulled = false
  region.root.add(drops)
  region.motion.push((_t, s) => {
    geom.instanceCount = squall.economy.value ? 3900 : count
    drops.position.z = -s
  })
}

let stormColumn: T.ShaderMaterial
function funnel() {
  if (stormColumn) return stormColumn
  stormColumn = new T.ShaderMaterial({
    uniforms: { ...squall, clock: foliageTime, grain: { value: turbulence() } },
    transparent: true,
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
   varying vec3 target,observer;
   void main(){
     target=position;
     observer=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
    fragmentShader: `
   uniform sampler2D grain;
   uniform float clock,discharge;
   uniform bool economy;
   varying vec3 target,observer;
   float f(vec2 p){return texture2D(grain,p).r;}
   void main(){
     vec3 d=normalize(target-observer);
     vec3 nearest=observer-d*observer.z/d.z;
     float anvil=clamp(nearest.y/381.+.5,0.,1.);
     if(abs(nearest.x)>68.+117.*anvil*anvil)discard;
     float trans=1.;
     vec3 color=vec3(0.);
     float dt=economy?23.5:12.5;
     float start=-86.+f(gl_FragCoord.xy*.00390625)*dt;
     for(int i=0;i<16;i++){
       float t=start+dt*float(i);
       if(t>98.||trans<.061)break;
       vec3 p=nearest+d*t;
       float h=clamp(p.y/381.+.5,.0,1.);
       float clockAngle=clock*.633-h*8.68;
       vec2 axis=vec2(38.*h+9.*sin(clockAngle)*h+7.*sin(11.*h),8.4*sin(8.4*h+clock*.4));
       vec2 q=p.xz-axis;
       float radius=19.5+8.*sin(7.6*h)+118.*pow(h,6.);
       // A lee plume of entrained sea spray flares out as it reaches
       // the water. Its broad base meets the condensation funnel above.
       float skirt=exp(-h*25.);
       float skirtRadius=radius+69.*skirt;
       float angle=atan(q.y,q.x)+clock*1.11;
       vec2 uv=vec2(.017*angle,.132*h-.011*clock);
       float bands=f(uv)+.32*f(uv*3.61)+.12*f(uv*8.17);
       float mass=length(q)/radius+.39*(bands-.69);
       float density=1.-smoothstep(.54,1.48,mass);
       density*=smoothstep(.0,.024,h)*(1.-smoothstep(.71,.94,h));
       float scud=1.-smoothstep(.46,1.41,length(q)/skirtRadius+.48*(bands-.67));
       float froth=skirt*scud*(.34+.54*f(uv*6.3+.14))*smoothstep(.0,.004,h);
       density=max(density,froth);
       float extinction=1.-exp(-dt*.064*density);
       float k=clamp(.57+.56*q.x/radius+.42*(bands-.75),.0,1.);
       vec3 flux=mix(vec3(.024,.03,.04),vec3(.12,.154,.174),k);
       flux=mix(flux,vec3(.492,.56,.609),min(.86,froth*1.69));
       color+=trans*extinction*flux*(.88+.36*discharge);
       trans*=1.-extinction;
     }
     float a=1.-trans;
     if(a<.005)discard;
     gl_FragColor=vec4(color/a,a*.846);
     #include <colorspace_fragment>
   }`,
  })
  return stormColumn
}

export function* bermuda(region: Region) {
  shower(region)
  const end = lengthOf('bermuda')
  const r = randomStream(3116),
    swell = new Drift(r),
    skirt = new Drift(r)
  // The waterspout wanders ahead of the boat and crosses the route in the distance.
  const spout = group(region.root)
  const trunk = new T.Mesh(new T.BoxGeometry(363, 381, 264), funnel())
  trunk.position.set(0, 190, 0)
  trunk.renderOrder = -2
  spout.add(trunk)
  for (let i = 0; i < 32; i++) {
    const a = r() * Math.PI * 2,
      radius = 22 + 27 * r()
    skirt.puff(
      [radius * Math.sin(a), 1.13, radius * Math.cos(a)],
      [-11, 5.2 + r() * 11.3, 15.8],
      [22 + r() * 20, 10 + r() * 13],
      2.16,
      1.54,
      0xbbbfc2,
      0.291,
      2,
    )
  }
  skirt.build(spout)
  for (let i = 0; i < end / 16.7; i++) {
    const x = (r() - 0.5) * 537
    swell.puff(
      [x, 0.33, -120 - r() * (end + 61)],
      [-26, 1.83 + r() * 3.31, -2.45],
      [68.61, 6.147],
      3.41,
      1.12,
      0x6b7c86,
      0.216,
      3,
    )
  }
  swell.build(region.root)
  // A powerless container vessel lists to port, clear of the playable corridor.
  const hulk = group(region.root, [86.21, -1.88, -521], [0, -0.453, 0.207])
  yield* feeder(hulk, 'adrift')
  // A sister ship went down by the stern further on.
  const wreck = hulk.clone()
  wreck.position.set(-83, -9.4, -1263)
  wreck.rotation.order = 'YXZ'
  region.root.add(wreck)
  region.motion.push((t, advance) => {
    hulk.rotation.z = 0.188 + 0.047 * Math.sin(0.827 * t)
    hulk.position.y = -2.33 + 0.36 * Math.cos(t * 0.927)
    wreck.rotation.set(-0.087 + 0.012 * Math.sin(t * 0.61), 2.71, -0.164 + 0.031 * Math.sin(0.734 * t))
    const progress = clamp(advance / end)
    spout.position.set(mix(-128, 171, progress), 0, -advance - mix(1284, 684, progress))
  })
}
