import * as T from 'three'
import { mix, smooth, randomStream } from '../game/math'
import { lengthOf } from '../game/stages'
import { Model, TAU, type Vec } from './geometry'
import { turbulence, Drift } from './drift'
import { type Rand } from './site'
import { peninsula } from './relief'
import { receiveLight } from './daylight'
import type { Region } from './region'

const { sin, cos, abs } = Math
// Sky-lit snow, a blue basal layer and dirt strata in the vertical calving face.
function iceMaterial(close: boolean) {
  const iceSkin = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  iceSkin.onBeforeCompile = (s) => {
    s.uniforms.pressure = { value: turbulence() }
    s.vertexShader =
      'varying vec3 strat,faceN;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
 strat=position;faceN=normal;`,
      )
    s.fragmentShader =
      (close ? '#define ICE_FLOE\n' : '') +
      `varying vec3 strat,faceN;
 uniform sampler2D pressure;
 float cracks(vec2 p){return texture2D(pressure,p).r;}
 ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
   #ifdef ICE_FLOE
   // The encounter ice can pass within arm's reach. Keep frost, welds
   // and fracture edges attached in object space when the piece rolls.
   vec2 plane=strat.xy+vec2(.724,-.586)*strat.z;
   vec2 bedding=vec2(strat.x+.429*strat.z,strat.y-.34*strat.x+.124*strat.z);
   float gas=cracks(plane*.0234);
   float ripple=cracks(plane*.0794+.0028*gas);
   float grains=cracks(plane*.372);
   float snow=cracks(plane*.947);
   float fill=.47*gas+.328*ripple+.202*grains;
   float folded=cracks(bedding*vec2(.00381,.0837)+vec2(.16,.00131*(gas+.433*ripple)));
   float vein=cracks(plane*vec2(.009,.0058)+.00063*vec2(ripple,gas))-.455;
   float jagged=cracks(plane.yx*vec2(.011,.019)+.00038*ripple)-.63;
   float gap=min(abs(vein),abs(jagged)*1.82);
   float pixel=min(.4,fwidth(gap));
   float focus=1.-smoothstep(11.,42.,vViewPosition.z);
   float fissure=(1.-smoothstep(.001,.021+pixel,gap))*(1.-smoothstep(.02,.1,pixel))*focus;
   float fringe=(1.-smoothstep(.006,.046,abs(gap-.036)))*focus;
   float seam=smoothstep(.74,.94,folded+.12*(ripple-.5));
   float cellar=smoothstep(-.17,.94,strat.y+.29*fill);
   float frost=smoothstep(.52,.87,fill+.134*faceN.y+.141*cellar+.148*(folded-.5));
   float wet=1.-smoothstep(-.1,.47,strat.y+.098*gas+.042*grains);
   vec3 deep=mix(vec3(.097,.269,.314),vec3(.453,.612,.663),cellar);
   diffuseColor.rgb=mix(deep,vec3(.797,.847,.835),frost*(1.-wet));
   diffuseColor.rgb*=.729+.327*fill+.193*grains+.189*(snow-.5)+.117*fringe;
   diffuseColor.rgb*=1.-vec3(.357,.236,.183)*fissure-vec3(.174,.096,.081)*seam;
   float micro=focus*(.43*grains+.102*snow+.224*folded+.213*ripple-.34*fissure);
   float abrasion=seam*.43+grains*.14;
   #else
   float z=strat.x+strat.z+.046*strat.y*sin(.37*strat.z+.6*strat.x);
   float y=strat.y;
   vec2 p=vec2(z+.13*y,y);
   float uneven=cracks(p*vec2(.00052,.00014));
   float bed=cracks(p*vec2(.0034,.0171));
   float seams=cracks(p*vec2(.033,.0012));
   float slots=cracks(p*vec2(.0038,.00038));
   float band=cracks(vec2(z*.00012,(y+uneven*1.17+z*.031+.156*sin(.051*z))*.011));
   float veins=smoothstep(.71,.91,band);
   float lateral=1.-smoothstep(.29,.9,abs(faceN.y));
   float fissure=(.71*smoothstep(.69,.979,slots)+.18*seams+.15*veins)*lateral;
   diffuseColor.rgb*=.81+.24*bed+.13*uneven;
   diffuseColor.rgb*=1.-vec3(.71,.48,.39)*fissure;
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.52,.689,.74),.72*(1.-smoothstep(.03,1.47,y+.26*seams)));
   #endif
 `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
   #ifdef ICE_FLOE
   vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
   vec3 u=cross(b,normal),v=cross(normal,a);
   float dd=dot(a,u);
   vec3 grad=dFdx(micro)*u+dFdy(micro)*v;
   normal=normalize(normal-.0031*grad*sign(dd)/max(1.e-8,abs(dd)));
   #endif
 `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
   #ifdef ICE_FLOE
   vec3 dir=normalize(vViewPosition);
   float facing=clamp(dot(dir,normal),.0,1.);
   float film=mix(.036,.68,pow(1.-facing,4.));
   float sky=pow(max(.0,reflect(-dir,normal).y),3.);
   float glisten=pow(max(0.,dot(normal,normalize(vec3(.3,.63,.88)))),42.);
   vec3 shine=vec3(.761,.846,.923)*(.49+1.31*sky);
   outgoingLight=mix(outgoingLight,shine,film*(1.-frost*.74));
   outgoingLight+=vec3(.091,.172,.187)*(.504+.34*wet+.31*fringe+.3*abrasion)*(1.-fissure);
   outgoingLight+=vec3(.59,.631,.66)*glisten*.68*(1.-.71*frost);
   #else
   float transmitted=.86-fissure*.56;
   float tint=max(.0,1.-dot(normal,normalize(vViewPosition)));
   outgoingLight+=vec3(.041,.084,.106)*transmitted*lateral*(.82+.61*tint);
   outgoingLight+=vec3(.056,.082,.091)*veins*(1.-fissure);
   #endif
   #include <opaque_fragment>
 `,
        )
  }
  receiveLight(iceSkin, close ? 'ice-floe' : 'glacial')
  return iceSkin
}
export const iceSkin = iceMaterial(true)
const glacial = iceMaterial(false)
function glaze(m: Model, root: T.Group) {
  const mesh: T.Mesh | undefined = m.mesh(root)
  if (mesh) {
    mesh.material = glacial
    mesh.layers.enable(3)
    mesh.layers.enable(4)
  }
}
const ice = [0x6b9ba6, 0x81a9af, 0x90b0b8, 0xabc4ce, 0xc9d8d9, 0xd5e0df, 0xeaf0ec, 0xf7f6ef]
const power = (x: number, n: number) => Math.sign(x) * Math.pow(abs(x), n)

function berg(m: Model, r: Rand, base: Vec, dimensions: Vec, tabular: boolean, fine = true) {
  const [x, y, z] = base,
    [w, h, d] = dimensions
  const cols = fine ? 66 : 18,
    seed = r() * TAU
  const grooves = Array.from({ length: cols }, () => r())
  const curve = tabular ? 0.38 : 0.7
  const section = tabular
    ? [
        [-0.24, 1.04],
        [0.006, 1.057],
        [0.036, 0.984],
        [0.146, 0.962],
        [0.89, 0.922],
        [0.963, 0.914],
        [0.998, 0.876],
        [1, 0.727],
        [1.016, 0],
      ]
    : [
        [-0.54, 0.91],
        [0.009, 1],
        [0.111, 0.97],
        [0.25, 0.932],
        [0.49, 0.738],
        [0.768, 0.557],
        [0.91, 0.331],
        [0.97, 0.183],
        [1, 0],
      ]
  function vertex(u: number, k: number, v: number): Vec {
    const a = TAU * u,
      f = grooves[Math.round(cols * u) % cols]
    const [y0, r0] = section[k],
      [y1, r1] = section[k + 1]
    const t = mix(y0, y1, v),
      radius = mix(r0, r1, v)
    const rough = sin(4 * a + seed + t * 1.1) * 0.048 + sin(11 * a + seed) * 0.032 + 0.097 * (f - 0.5)
    const mass = radius * (1 + rough)
    const crown = tabular
      ? 0.972 + 0.015 * f + 0.023 * sin(7 * a + seed)
      : 0.879 + 0.255 * sin(a * 3 + seed) + 0.232 * (f - 0.5)
    const tilt = tabular ? 0.05 : 0.42
    const elevation = y + h * t * (1 + (crown - 1) * Math.min(1, radius * 3))
    return [
      x + w * (power(cos(a), curve) * mass + tilt * t * sin(seed)),
      elevation,
      z + d * (power(sin(a), curve) * mass + tilt * t * cos(seed)),
    ]
  }
  for (let k = 0; k < 8; k++) {
    m.surface(ice[k], cols, k === 3 && fine ? 7 : 1, (u, v) => vertex(u, k, v))
  }
}
// Broken floe, ~4 m at the water line. A submerged keel closes the mesh
// when it capsizes. The shelf and fluting change with the ice's own seed.
export function growler(m: Model, seed: number) {
  const r = randomStream(seed)
  const height = 1.56 + r() * 1.09,
    a0 = r() * TAU,
    slope = 0.137 + 0.26 * r()
  const chips = Array.from({ length: 8 }, () => ({
    a: r() * TAU,
    w: 0.032 + 0.085 * r(),
    loss: 0.04 + 0.17 * r(),
    skew: 0.257 * (r() - 0.5),
  }))
  const ridge = 0.57 + 0.32 * r()
  const p = (u: number, v: number): Vec => {
    const a = u * TAU
    const t = v * 2 - 1
    const h = t > 0 ? t * height : t * 1.69
    const c = cos(a),
      s = sin(a)
    const coarse = 0.058 * cos(a * 4 + a0 + t * 2.14) + 0.057 * sin(a * 7 + a0 - t * 1.3)
    const veins = 0.016 * cos(19 * a + 1.51 * h) + 0.021 * sin(11 * a + 1.9 * h + a0)
    let pits = 0
    for (const crack of chips) {
      const d = (1 - cos(a - crack.a + crack.skew * t)) / crack.w
      pits += crack.loss * Math.max(0, 1 - d) ** 2
    }
    const loft = smooth((h - 0.21) / 0.42)
    const erosion = 0.13 * Math.exp(-((h - 0.08) ** 2) * 68)
    const bevel = Math.max(0, 1 - abs(t) ** (t > 0 ? 2.031 : 4.36)) ** ridge
    const radius = bevel * (1 - erosion + coarse + veins - pits * (0.55 + loft))
    const x = power(c, 0.786) * radius,
      z = power(s, 0.742) * radius
    const doline = 0.121 * sin(6 * x + a0) * cos(z * 3.817) + 0.031 * sin(13 * x + z * 21.8)
    const top =
      h + loft * (doline + height * (0.114 * c + 0.09 * sin(3 * a + a0) - 0.079 * cos(6 * a)) * bevel)
    return [1.964 * (x + t * slope * sin(a0)), top, 1.886 * (z + t * slope * cos(a0))]
  }
  m.surface(0xc0d9de, 57, 34, p)
}
function pancake(m: Model, r: Rand, x: number, z: number, scale: number) {
  const a = r() * TAU,
    b = r() * TAU
  const sides = 5 + Math.floor(r() * 5)
  const thickness = 0.107 + 0.104 * r()
  const radius = Array.from({ length: sides }, () => 0.65 + 0.54 * r())
  const top = (i: number): Vec => {
    const t = a + (TAU * i) / sides
    const u = scale * radius[i % sides]
    return [x + u * cos(t), thickness + 0.055 * cos(t + b), z + 0.854 * u * sin(t)]
  }
  for (let i = 0; i < sides; i++) {
    const p = top(i),
      q = top(i + 1)
    m.quad(0xb2cfd8, p, q, [q[0], -0.31, q[2]], [p[0], -0.29, p[2]])
    m.quad(0xe1edeb, p, q, [x + 0.07, thickness + 0.028, z], [x, thickness + 0.03, z])
  }
}
export function* packIce(root: T.Group, n: number) {
  const r = randomStream(653 + n * 51),
    m = new Model()
  for (const side of [-1, 1]) {
    const cluster = r()
    for (let i = 0; i < 41; i++) {
      const x = side * (21.616 + r() ** 1.31 * 57.16)
      const z = r() * 60 - 30
      if (r() > 0.36 + 0.14 * cluster) pancake(m, r, x, z, 0.53 + r() ** 2 * 4.55)
      else
        m.rock(
          0xc4dfe1,
          [x, -0.062, z],
          [0.43 + r(), 0.19 + r() * 0.61, 0.536 + r()],
          [r() * 0.2, r(), 0.34],
          1,
        )
    }
    if ((side === -1 && n % 3 === 2) || (side === 1 && n % 4 === 2))
      berg(m, r, [side * (36.84 + r() * 5), 0, 0], [10.622, r() * 10 + 6.46, 15.1], false)
    yield
  }
  glaze(m, root)
}
export function* polarSound(region: Region) {
  const end = lengthOf('ice')
  const m = new Model(),
    r = randomStream(589671),
    haze = new Drift(r)
  for (const [x, z, w, h, d, tabular] of [
    [-116, -303, 61, 38, 147, 1],
    [-94, -517, 49, 27, 73, 0],
    [114, -513, 77, 44, 132, 1],
    [122, -160, 58, 17, 133, 0],
    [-87, -731, 41, 34, 58, 0],
    [131, -868, 71, 57, 121, 0],
    // The front of a drifting ice island, too long to see around.
    [-168, -1107, 117, 49, 262, 1],
    [97, -1196, 43, 21, 74, 0],
    [156, -1441, 98, 61, 187, 1],
    [-103, -1522, 53, 72, 82, 0],
    [-84, -1748, 47, 26, 97, 0],
    [118, -1826, 69, 38, 118, 1],
    [-316, -182 - end, 181, 53, 136, 1],
    [237, -203 - end, 147, 31, 152, 1],
    [45, -216 - end, 33, 23, 56, 0],
    [-63, -94 - end, 28, 17, 44, 0],
  ]) {
    berg(m, r, [x, -0.018, z], [w, h, d], !!tabular)
    yield
  }
  for (let i = 0; i < 24; i++) {
    const x = (r() - 0.5) * 1276
    berg(
      m,
      r,
      [x, 0, -321 - end - r() * 117],
      [41 + r() * 124, 9.3 + r() * 21, 21.37 + r() * 144],
      true,
      false,
    )
    haze.puff([x, 4, -167 - end], [35, 3, -12], [155, 23], 17, 1.37, 0xc9d1d2, 0.09, 2)
  }

  yield
  glaze(m, region.root)
  haze.build(region.root)

  yield
  yield* peninsula(region.root, end + 371, 2.146, 178)

  yield
  yield* peninsula(region.root, end + 801, 17.791, 342)
}
