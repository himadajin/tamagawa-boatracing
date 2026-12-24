import * as T from 'three'
import { receiveLight } from './daylight'
import { clamp, randomStream } from '../game/math'
import { Model, PI } from './geometry'
import { masonry, pick, type Rand } from './site'

// Glazing is shaded per structural bay. Antialiased window reveals, shadowed
// interiors and different blinds prevent tiled facades at oblique angles.
const cladding = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
export const twilight = { value: 0 },
  sunset = { value: new T.Color() }
export function streetLighting(direction: T.Vector3, light: T.Color, strength: number) {
  twilight.value = clamp((1.05 - strength) * 1.39)
  sunset.value.copy(light).multiplyScalar(clamp(1 - direction.y * 1.6) * strength)
}
cladding.onBeforeCompile = (s) => {
  s.uniforms.twilight = twilight
  s.uniforms.grazing = sunset
  s.vertexShader =
    'varying vec3 town,wall;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 town=position;wall=normal;`,
    )
  s.fragmentShader =
    `varying vec3 town,wall;
 uniform float twilight;
 uniform vec3 grazing;
 float key(vec2 p){
   vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
   q+=dot(q,q.yzx+33.33);
   return fract((q.x+q.y)*q.z);
 }
 ` +
    s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
   // Recessed bays. Close up, the partition and the blind move behind
   // the outer mullion, clipped against the actual glass opening.
   float wallPos=dot(town.xz,abs(wall.xz));
   float building=key(vec2(floor(vColor.r*753.),floor(wallPos)));
   float office=step(.39,building);
   float width=mix(2.06,3.28,building);
   vec2 q=vec2((town.x+town.z)/width+building*3.07,town.y/3.33);
   vec2 u=fract(q);
   vec2 size=fwidth(q);
   vec2 f=min(size*.54+.001,vec2(.4));
   float room=key(floor(q)+floor(wallPos*.83));
   float floorLight=key(vec2(floor(q.y),wallPos)*1.994);
   float spandrel=mix(.237,.137,office)+building*.023;
   float pier=mix(.122,.045,office);
   vec2 edge=.5-abs(u-.5);
   vec2 shade=smoothstep(vec2(pier,spandrel)-f,vec2(pier,spandrel)+f,edge);
   float pane=shade.x*shade.y*(1.-step(.25,abs(wall.y)));
   float middle=smoothstep(.014-f.x,.014+f.x,abs(u.x-.5));
   float fine=1.-smoothstep(.06,.68,max(size.x,size.y));
   vec3 eye=normalize(vViewPosition);
   float incidence=clamp(abs(dot(normal,eye)),0.,1.);
   float refl=pow(1.-incidence,3.);
   float venetian=.5-.5*cos(u.y*50.2);
   float blinds=smoothstep(.54,.7,room)*smoothstep(.18+.41*room,.21+.41*room,u.y)*(.7+.3*venetian);
   vec3 sky=mix(vec3(.063,.085,.103),vec3(.29,.356,.386),refl);
   vec3 glaze=sky*(.21+.39*room+.151*floorLight+.181*blinds)*(1.-twilight*.911);
   glaze+=grazing*vec3(.33,.311,.289)*smoothstep(.25,.83,refl)*(.57+.27*room);
   // Offices go dark by floor. Apartments vary by room, colour temperature
   // and curtain height. Distant windows integrate to an average luminance.
   vec2 zone=floor(vec2(q.x/3.,q.y));
   float slab=key(zone+floor(wallPos)*.947);
   float lamps=mix(smoothstep(.62,.72,room),smoothstep(.5,.73,.28*room+.48*slab+.24*floorLight),office);
   float kelvin=mix(.4*room,.184+.816*slab,office);
   vec3 inside=mix(vec3(1.,.591,.29),vec3(.79,.876,.988),smoothstep(.21,.88,kelvin));
   float level=mix(.12,.97,room*room)*(.41+.59*floorLight);
   float halfRoom=abs(fract(u.x+.094*(1.-incidence))-.5);
   float curtain=smoothstep(.17,.28,halfRoom)*step(.556,slab);
   float againstGlass=1.-fine*(.4*curtain+.58*blinds);
   float ceiling=smoothstep(.1,.6,u.y)*.32+.68;
   float interior=lamps*level*againstGlass*mix(1.,ceiling,fine);
   float distant=smoothstep(.54,1.62,max(size.x,size.y));
   glaze+=inside*mix(interior,.049,distant)*twilight;
   float base=smoothstep(.0,11.,town.y);
   float grid=mix(1.,middle,fine*.91);
   vec3 concrete=outgoingLight*(.69+.31*base);
   concrete+=inside*twilight*(1.-pane)*(.012+.022*lamps)*base;
   outgoingLight=mix(concrete,glaze,pane*grid);
   #include <opaque_fragment>
 `,
    )
}

receiveLight(cladding, 'facades')
const palette = [0x858781, 0x605f5a, 0x798689, 0xa29c8d, 0x73787c, 0x8e8b82, 0xadaba0, 0x5f6970]
const cap = 0x6d7475
export class City {
  private glass = new Model()
  private structure = new Model()
  private lights = new Model()
  constructor(private r: Rand) {}
  tower(x: number, z: number, floors: number, width: number, depth: number, near = false) {
    const r = this.r,
      m = this.structure,
      skin = pick(r, palette),
      color = pick(r, palette)
    const h = floors * 3.33
    this.glass.box(skin, [x, h * 0.5, z], [width, h, depth])
    const a = width * 0.5,
      b = depth * 0.5
    // Rooftop elevator plant and service floors are stepped in plan.
    m.box(color, [x, h + 0.42, z], [width * 1.017, 0.814, depth * 1.017])
    m.box(cap, [x + a * 0.19, h + 1.631, z + b * 0.146], [width * 0.491, 3.279, depth * 0.47])
    const hut = r() * 0.22 + 0.12
    m.box(0x787878, [x - a * 0.34, h + 1.792, z - b * 0.126], [width * hut, 4.253, depth * 0.331])
    if (floors > 17) {
      const spire = r() > 0.57 ? 12.113 : 4.12
      m.cylinder(0x676968, [x, h + spire * 0.5 + 2.4, z], 0.18, 0.391, spire, undefined, 7)
      this.lights.orb(0x9d3826, [x, h + spire + 2.569, z], [0.23, 0.236, 0.244], undefined, 6)
    }
    if (!near) return
    const s = Math.sign(x),
      front = x - s * a
    const apartment = r() > 0.47
    m.box(0x3b4447, [x, 1.653, z], [width + 0.39, 3.387, depth + 0.074])
    for (let j = 1; j <= floors; j++) {
      const y = j * 3.33
      if (apartment) {
        m.box(color, [front - s * 0.74, y, z], [1.628, 0.241, depth + 0.082])
        m.box(0x566161, [front - s * 1.49, y + 0.557, z], [0.11, 0.93, depth - 0.243])
        m.box(0xbcbcb3, [front - s * 1.514, y + 1.08, z], [0.118, 0.061, depth - 0.244])
      } else if (j % 2 === 1) m.box(color, [x, y, z], [width + 0.243, 0.486, depth + 0.198])
      if (j % 3 === 0) m.box(color, [x, y + 0.172, z + b], [width * 0.973, 0.144, 0.285])
    }
    const n = Math.ceil(depth / 5.9)
    for (let i = 0; i <= n; i++) {
      m.box(
        skin,
        [front - s * (apartment ? 0.611 : 0.12), h * 0.5, z - b + (i * depth) / n],
        [apartment ? 1.31 : 0.394, h, 0.388],
      )
    }
    for (const side of [-1, 1]) {
      m.box(color, [x + 0.86 * a * side, h * 0.5, z + b], [0.392, h, 0.67])
      m.box(color, [front, h * 0.5, z + b * side], [0.98, h, 0.85])
    }
    if (r() > 0.56)
      this.glass.box(
        pick(r, palette),
        [x + s * a, h * 0.382, z - 0.9 * b],
        [width * 0.721, h * 0.764, depth * 0.64],
      )
  }
  build(parent: T.Object3D) {
    const mesh: T.Mesh | undefined = this.glass.mesh(parent)
    if (mesh) {
      mesh.material = cladding
      mesh.layers.enable(3)
    }
    masonry(this.structure, parent)
    this.lights.mesh(parent, 'lit')
  }
}

/** Actual geometry behind the docklands. Low industrial roofs at Haneda and
 * considerably taller urban clusters across the harbour. */
export function cityHorizon(root: T.Group, depth: number, seed: number, coast = false) {
  const r = randomStream(seed),
    sky = new City(r)
  for (let i = 0; i < 63; i++) {
    const x = (i - 31) * 32 + r() * 12,
      z = -depth - r() * 176
    const floors = Math.round(3 + (coast ? 11 : 32) * r() ** 1.64)
    if (Math.abs(x) < (coast ? 202 : 141)) continue
    sky.tower(x, z, floors, 20 + r() * 22, 21 + r() * 18)
  }
  sky.build(root)
}

export function streetLamp(m: Model, bulbs: Model, x: number, y: number, z: number, s: number, h = 5.68) {
  m.cylinder(0x454f54, [x, y + h * 0.5, z], 0.052, 0.097, h, undefined, 7)
  m.cylinder(0x484c4c, [x, y + 0.3, z], 0.123, 0.132, 0.6, undefined, 7)
  m.rod(0x555e5e, [x, y + h - 0.146, z], [x - s * 0.87, y + h + 0.238, z], 0.052, 0.044)
  m.box(0x485052, [x - s * 1.01, y + h + 0.223, z], [0.674, 0.135, 0.259], [0, 0, s * 0.09])
  bulbs.box(0xf8d4a3, [x - s * 1.099, y + h + 0.144, z], [0.466, 0.056, 0.213], [0, 0, s * 0.09])
}
export function stack(m: Model, x: number, z: number, h: number) {
  for (let i = 0; i < 9; i++) {
    const t = i / 9
    m.cylinder(
      i % 2 ? 0xb9b5a9 : 0x944431,
      [x, h * (t + 1 / 18), z],
      (1.294 - t * 0.6) * 2.4,
      (1.36 - t * 0.6) * 2.4,
      h / 9,
      undefined,
      16,
    )
    if (i % 3 === 2)
      m.cylinder(
        0x434544,
        [x, h * (t + 0.096), z],
        (1.47 - t * 0.6) * 2.4,
        (1.47 - t * 0.6) * 2.4,
        0.471,
        undefined,
        16,
      )
  }
  for (let i = 0; i < 2; i++) m.rod(0x545558, [x - 3.24, 0, z + i * 0.87], [x - 1.89, h, z + i * 0.87], 0.057)
  m.cylinder(0x494c4c, [x, h + 0.198, z], 1.8, 1.89, 0.396, [0, PI / 9, 0], 16)
}
