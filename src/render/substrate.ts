import { readSurface, retire, type TextureStream } from './textureStream'
import * as T from 'three'
import { receiveLight } from './daylight'

// Linear relief data is never gamma corrected. Diffuse samples are divided by
// each scan's mean in display space to modulate the underlying paint colour.
// Author, source and measured coverage are in public/licenses/environment.txt.
const surfaces = {
  concrete: ['concrete_wall_009', 1.8, 0.596, 0.23],
  stone: ['rock_face_03', 2.7, 0.423, 0.78],
  plaster: ['worn_plaster_wall', 1.8, 0.43, 0.43],
} as const
type Surface = keyof typeof surfaces
export type Wall = Exclude<Surface, 'stone'> | 'ashlar' | 'limestone'
function samples() {
  return {
    siteAlbedo: { value: null as T.Texture | null },
    siteRelief: { value: null as T.Texture | null },
    strength: { value: new T.Vector2() },
  }
}
const maps = { concrete: samples(), stone: samples(), plaster: samples() }
export const rockAlbedo = maps.stone.siteAlbedo
export const rockScan = maps.stone
const pending = new Map<string, Promise<unknown>>()
const detail = { value: 1 }
function demand(k: Surface, normal: boolean, enabled: boolean, stream: TextureStream) {
  const name = surfaces[k][0] + (normal ? '_nor_gl' : '_diff')
  const data = maps[k],
    slot = normal ? data.siteRelief : data.siteAlbedo
  const lane = normal ? 'y' : 'x'
  if (!enabled) {
    pending.delete(name)
    retire(slot.value)
    slot.value = null
    data.strength.value[lane] = 0
    return
  }
  if (pending.has(name)) return
  const task = readSurface(import.meta.env.BASE_URL + 'surfaces/' + name + '.webp', false)
    .then(async (texture) => {
      texture.anisotropy = 4
      texture.wrapS = texture.wrapT = T.RepeatWrapping
      // The grandstand uses concrete immediately. Bedrock and stucco are
      // needed later, prepare them separately while the player is elsewhere.
      if (k !== 'concrete') await stream.warm(texture, () => pending.get(name) === task)
      // Ignore stale completions when a setting changed during a download.
      if (pending.get(name) !== task) {
        retire(texture)
        return
      }
      slot.value = texture
      data.strength.value[lane] = normal ? surfaces[k][3] : 1
    })
    .catch(() => undefined)
  pending.set(name, task)
}
export function prepareSurfaces(index: number, grade: string, stream: TextureStream) {
  detail.value = grade === 'low' ? 0 : grade === 'medium' ? 0.67 : 1
  for (const k of ['concrete', 'stone', 'plaster'] as const) {
    // Plaster is only needed on the lagoon, stream before the approach.
    const used = k !== 'plaster' || (index >= 5 && index <= 9)
    demand(k, false, used && grade !== 'low', stream)
    demand(k, true, used && grade === 'high', stream)
  }
}
export function releaseSurfaces() {
  for (const pair of Object.values(maps)) {
    pair.siteAlbedo.value?.dispose()
    pair.siteRelief.value?.dispose()
  }
}
export const settleSurfaces = () => Promise.all([...pending.values()])

export function dress(mat: T.MeshLambertMaterial, kind: Surface | 'ashlar' | 'limestone') {
  const k = kind === 'ashlar' ? 'concrete' : kind === 'limestone' ? 'stone' : kind
  const scan = surfaces[k]
  const prep = mat.onBeforeCompile
  mat.onBeforeCompile = function (s, r) {
    prep.call(this, s, r)
    Object.assign(s.uniforms, maps[k], { surfaceQuality: detail })
    s.vertexShader =
      'varying vec3 parcel,parcelAxis;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
   parcel=position;parcelAxis=normal;`,
      )
    s.fragmentShader =
      `
   varying vec3 parcel,parcelAxis;
   uniform sampler2D siteAlbedo,siteRelief;
   uniform vec2 strength;
   uniform float surfaceQuality;
   ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
   vec3 axis=abs(parcelAxis);
   vec2 metres=axis.y>max(axis.x,axis.z)?parcel.xz:(axis.x>axis.z?parcel.zy:parcel.xy);
   vec2 stoneUV=metres/${scan[1]};
   float showDetail=strength.x*surfaceQuality*(1.-smoothstep(53.,176.,vViewPosition.z));
   if(showDetail>.0){
     float value=dot(texture2D(siteAlbedo,stoneUV).rgb,vec3(.25,.67,.08))/${scan[2]};
     diffuseColor.rgb*=mix(1.,clamp(value*value,.28,1.58),showDetail*${k === 'concrete' ? '.49' : k === 'stone' ? '.72' : '.396'});
   }
   ${
     kind === 'limestone'
       ? `
     // Surface erosion is correlated across courses. A metre-scale
     // stone joint becomes a coverage average beyond screen resolution.
     vec2 loc=vec2(parcel.x-.23*parcel.z,parcel.y);
     float sand=texture2D(grit,loc*vec2(.063,.09)/256.).r;
     float coarse=texture2D(grit,loc*vec2(.182,.265)/256.).r;
     float seam=texture2D(grit,(vec2(floor(loc.x*.746+sand*1.6),floor(loc.y*1.48))+.5)/256.).r;
     float crust=texture2D(grit,loc*vec2(.62,.976)/256.).r;
     float shell=mix(1.,.70,step(158.,parcel.y));
     diffuseColor.rgb*=1.+shell*(.247*(sand-.5)+.26*(coarse-.5)+.31*(crust-.5)+.43*(seam-.5));
   `
       : ''
   }
   ${
     kind === 'ashlar'
       ? `
     vec2 block=metres*vec2(.97,2.617);
     block.x+=.5*mod(floor(block.y),2.);
     vec2 face=abs(fract(block)-.5);
     vec2 filterSize=min(vec2(.21),.5*fwidth(block)+.004);
     vec2 joints=smoothstep(vec2(.485,.476)-filterSize,vec2(.485,.476)+filterSize,face);
     float patina=texture2D(grit,(floor(block)+.5)*.00390625).r;
     diffuseColor.rgb*=.892+.219*patina-.23*max(joints.x,joints.y);
   `
       : ''
   }
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
   if(strength.y*showDetail>.01){
     vec3 e1=dFdx(-vViewPosition),e2=dFdy(-vViewPosition);
     vec2 f1=dFdx(stoneUV),f2=dFdy(stoneUV);
     vec3 dx=cross(e2,normal),dy=cross(normal,e1);
     vec3 binormal=dx*f1.y+dy*f2.y;
     vec3 tangent=dx*f1.x+dy*f2.x;
     float inv=inversesqrt(max(1.e-10,max(dot(tangent,tangent),dot(binormal,binormal))));
     vec2 slope=texture2D(siteRelief,stoneUV).xy*2.-1.;
     normal=normalize(normal+strength.y*showDetail*inv*(slope.x*tangent+slope.y*binormal));
   }
   `,
        )
  }
  receiveLight(mat, kind)
}
