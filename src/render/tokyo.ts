import { shibaWaterfront } from './shiba'
import { shibauraQuay } from './shore'
import { Color, DoubleSide, MeshBasicMaterial, MeshLambertMaterial, type Group, Mesh } from 'three'
import { CANAL, RAINBOW } from '../game/landmarks'
import { randomStream } from '../game/math'
import { Model, PI, group, sign } from './geometry'
import { Grove, masonry, quay } from './site'
import { City, streetLamp, twilight } from './city'
import { surfaceMaterial } from './materials'
import { houseboat } from './marine'
import type { Region } from './region'

const zinc = 0x868d89,
  stone = 0x87837b,
  white = 0xbdbdb4,
  iron = 0x363e41,
  painted = 0x427080,
  light = 0xf6dbb0
const sides = [-1, 1]
function canalBridge(root: Group, b: (typeof CANAL)[number], first: boolean) {
  const { length, width, height: y } = b,
    m = new Model(),
    fixtures = new Model()
  const l = length * 0.5,
    w = width * 0.5
  m.box(iron, [0, y, 0], [length, 0.71, width])
  m.box(0x787973, [0, y + 0.383, 0], [length, 0.119, width])
  for (let i = 0; i < 6; i++) m.box(zinc, [0, y - 0.54, (i - 2.5) * width * 0.166], [length, 0.652, 0.184])
  for (const s of sides) {
    const x = (l - 6.8) * s
    m.box(stone, [x, y * 0.47, 0], [3.44, y + 1.18, width + 1.91])
    m.box(0x5a6567, [x, y - 1.19, 0], [4.33, 1.01, width + 0.83])
    m.box(white, [0, y + 0.2, s * w], [length, 0.42, 0.4])
    for (let i = 0; i <= Math.floor(length / 1.95); i++)
      m.box(zinc, [-l + 1.95 * i, y + 0.91, w * s], [0.082, 1.27, 0.077])
    for (let i = 0; i < 4; i++) m.box(0xa7aaa4, [0, y + 0.58 + 0.29 * i, w * s], [length, 0.049, 0.057])
    for (let j = 0; j < 5; j++) {
      const x = l * (j - 2) * 0.417
      m.cylinder(zinc, [x, y + 3.24, w * s], 0.063, 0.108, 5.49, undefined, 7)
      m.box(iron, [x + 0.18, y + 6.021, w * s], [0.88, 0.092, 0.31])
      fixtures.box(light, [x + 0.24, y + 5.978, w * s], [0.65, 0.051, 0.224])
    }
    if (first) {
      m.box(painted, [0, y - 0.34, s * (w + 0.116)], [length, 1.272, 0.317])
      for (let j = 0; j < 43; j++)
        m.box(0x638187, [-l + (j * length) / 42, y - 0.34, s * (w + 0.341)], [0.079, 1.271, 0.134])
      for (const h of [y - 0.984, y + 0.27]) m.box(0x5c7981, [0, h, s * (w + 0.18)], [length, 0.093, 0.552])
    } else {
      m.box(0x604a42, [0, y - 0.341, s * (w + 0.116)], [length, 1.272, 0.317])
      for (let j = 0; j < 32; j++) {
        const p = (t: number): [number, number, number] => [
          length * (t - 0.5),
          y + 0.47 + 3.35 * Math.sin(t * PI),
          s * (w - 0.36),
        ]
        m.rod(0xbab9af, p(j / 32), p((j + 1) / 32), 0.31, 0.31, 12)
        if (j % 2 === 1) m.rod(zinc, p(j / 32), [p(j / 32)[0], y + 0.33, s * (w - 0.36)], 0.064)
      }
    }
  }
  for (let i = -4; i <= 4; i++) m.box(0x4c5350, [(i * length) / 9, y - 0.917, 0], [0.151, 0.186, width])
  sign(
    root,
    first ? '渚　橋' : '芝 浦',
    [0, y - 0.324, w + 0.317],
    [3.15, 0.84],
    [0, 0, 0],
    '#d7d7cc',
    '#344541',
  )
  masonry(m, root)
  fixtures.mesh(root, 'lit')
}
export function* shibaura(region: Region) {
  for (const [i, b] of CANAL.entries()) {
    canalBridge(group(region.root, [0, 0, -b.at]), b, !i)
    yield
  }
  const city = new City(randomStream(5761))
  for (const s of sides) {
    for (let j = 0; j < 6; j++) city.tower(s * (81 + j * 31), -63 - j * 68, 22 + j * 4, 32, 32)
    for (let j = 0; j < 5; j++) city.tower(s * (89 + j * 14), -505 - j * 45, 11 + (j % 3) * 9, 24.6, 25)
    yield
  }
  city.build(region.root)
  for (const [x, z] of [
    [-25.32, -147],
    [-25.32, -166],
    [20.36, -271],
  ]) {
    yield
    const boat = group(region.root, [x, 0, z])
    const skin = new Mesh(houseboat(z === -166 ? 1 : z === -271 ? 2 : 0), surfaceMaterial('cabin'))
    skin.layers.enable(3)
    boat.add(skin)
    region.motion.push((t) => {
      boat.position.y = 0.061 * Math.sin(t * 1.25 + z)
      boat.rotation.z = 0.017 * Math.cos(1.15 * t + x)
    })
  }
}
export function canalTile(root: Group, n: number) {
  const r = randomStream(5187 + n * 35),
    m = new Model(),
    bulbs = new Model(),
    grove = new Grove(r),
    city = new City(r)
  for (const s of sides) {
    const edge = s * shibauraQuay(n)
    quay(m, edge, 1.81, 0, 60, s)
    m.box(0x767875, [edge + 57 * s, 0.766, 0], [112, 2.11, 60])
    m.box(0x60645a, [edge + 5.07 * s, 2.104, 0], [2.36, 0.57, 59.943])
    for (let i = 0; i < 10; i++) {
      const z = i * 6 - 27,
        at = n * 60 + 30 - z
      if (CANAL.some((b) => Math.abs(b.at - at) < 8)) continue
      if (i % 3 === 0) streetLamp(m, bulbs, edge + 1.62 * s, 1.85, z, s)
      grove.tree(edge + 5 * s, 2.09, z, 4.9 + r() * 5.44, r() > 0.61)
      m.box(0x4b5540, [edge + 5 * s, 2.46, z], [1.75, 0.67, 5.982])
      if (i % 3 === 1) {
        m.box(0x654937, [edge + 3.53 * s, 2.29, z], [0.59, 0.116, 2.31])
        for (const k of sides) m.box(iron, [edge + 3.53 * s, 2.066, z + k * 0.82], [0.453, 0.453, 0.078])
      }
    }
    const floors = 8 + Math.floor(r() ** 1.5 * 29)
    const w = 17 + 12 * r()
    city.tower(edge + s * (w * 0.5 + 10 + r() * 2), -14.6, floors, w, 22 + r() * 7, true)
    city.tower(edge + s * (24.8 + 8 * r()), 15.6, 6 + Math.floor(r() * 14), 23.422, 19 + r() * 7.3, true)
    city.tower(edge + s * 69, 0, 11 + Math.floor(r() * 28), 32.227, 36)
    if ((n === 2 && s === -1) || (n === 4 && s === 1)) {
      m.box(0x686c66, [edge - s * 2.51, 0.78, 0], [5.1, 0.81, 39.24])
      for (let j = 0; j < 7; j++)
        m.cylinder(iron, [edge - s * 4.8, 1.316, j * 6 - 18], 0.112, 0.122, 3.16, undefined, 9)
    }
  }
  city.build(root)
  masonry(m, root)
  grove.build(root)
  bulbs.mesh(root, 'lit')
}

// White bridge finish under banks of upward-facing architectural floodlights.
const floodlit = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
floodlit.onBeforeCompile = (s) => {
  s.uniforms.twilight = twilight
  s.vertexShader =
    'varying vec3 localSite,face;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 localSite=position;face=normal;`,
    )
  s.fragmentShader =
    'varying vec3 localSite,face;uniform float twilight;\n' +
    s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
 float h=localSite.y;
 float x=abs(localSite.x-53.);
 float q=min(x,abs(x-570.));
 float u=dot(localSite.xz,face.zx);
 float stripes=.968+.032*cos(u*5.6);
 float side=.28+.72*abs(face.z);
 float lobeA=clamp(1.-(h-62.)/74.,0.,1.)*(1.-smoothstep(.5,2.7+.049*(h-62.),q));
 float lobeB=clamp(1.-(h-10.)/39.,0.,1.)*(1.-smoothstep(.5,3.4+.071*(h-10.),q));
 // Winter white. Each bank of luminaires throws a widening pool up
 // the tapered leg. The lower bank is above the fenders, on the caisson.
 float rim=1.-smoothstep(.13,.46,abs(q-3.7));
 float lower=.128+.83*lobeB+.14*rim+.139*exp(-abs(h-48.)*.191);
 float upper=.442+lobeA*1.106+.19*rim+.228*exp(-abs(h-116.)*.118);
 float light=mix(lower,upper,smoothstep(48.,65.,h));
 float plate=1.-.15*(1.-smoothstep(.015,.043,abs(fract((h+.183)*.217)-.5)));
 outgoingLight+=twilight*side*stripes*vec3(1.,.908,.776)*light*plate;
 #include <opaque_fragment>`,
    )
}
// Separate illumination on the two decks, trusses and concrete feet.
// Lengths are in bridge-local metres, independent of motion along the route.
const roadway = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
roadway.onBeforeCompile = (s) => {
  s.uniforms.twilight = twilight
  s.vertexShader =
    'varying vec3 localSite,face;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
     localSite=position;face=normal;`,
    )
  s.fragmentShader =
    'varying vec3 localSite,face;uniform float twilight;\n' +
    s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float height=localSite.y;
      float edge=abs(localSite.z);
      float dx=abs(localSite.x-53.);
      float pier=min(dx,abs(dx-570.));
      float station=(localSite.x+631.)*(95./798.);
      float bay=3.*abs(fract(station/3.+.5)-.5);
      float slot=exp(-bay*bay*3.84);
      float rib=exp(-12.*abs(fract(station+.5)-.5));
      vec3 sodium=vec3(1.,.713,.423);
      // Floodlights strike the outer face of the truss and the edge of
      // the roadbed. The space between the beams remains in deep shade.
      float flange=smoothstep(8.,14.,edge);
      float light=.038+(.16+.276*slot+.064*rib)*flange;
      light*=.55+.45*abs(face.z)+.31*abs(face.x);
      light*=.61+.51*exp(-abs(height-54.)*.216);
      vec3 extra=vec3(.92,.897,.844)*light;
      extra+=sodium*slot*(.43*exp(-abs(height-59.6)*.491)+.17*exp(-abs(height-62.5)*.214));
      if(height<46.) {
         float lamp=abs(pier-10.37);
         float cone=exp(-.18*min(pier*pier,lamp*lamp));
         float wash=exp(-abs(height-6.)*.397);
         extra=vec3(.94,.836,.706)*(.015+wash*(.078+.353*cone))*(.31+.69*abs(face.z));
      }
      outgoingLight+=twilight*extra*min(vec3(1.2),vColor.rgb*2.79);
      #include <opaque_fragment>`,
    )
}
const warmBulb = new MeshBasicMaterial({
  color: new Color().setRGB(4.1, 3.7, 3.18),
  vertexColors: true,
  side: DoubleSide,
})
function bright(lamps: Model, parent: Group) {
  const mesh: Mesh | undefined = lamps.mesh(parent, 'lit')
  if (mesh) mesh.material = warmBulb
}

/** The shipping lane passes near the eastern tower, where a 53 m lateral
 * offset keeps one tower in frame without shrinking the 570 m centre span. */
export function* rainbowBridge(region: Region) {
  const { length, span, axis, height, at, clearance } = RAINBOW
  const bridge = group(region.root, [0, 0, -at], [0, RAINBOW.yaw, 0])
  const m = new Model(),
    lit = new Model(),
    wires = new Model(),
    towers = new Model()
  const mid = axis - span * 0.5,
    start = mid - length * 0.5
  const shade = 0xa4acb0,
    lightTower = 0xe1e3df
  // Two separate decks, steel truss, inspection platforms and roadway lighting.
  for (const h of [clearance + 0.81, clearance + 9.14]) {
    m.box(0x697176, [mid, h, 0], [length, 1.33, 29.11])

    yield
    for (const s of sides) {
      m.box(0xa5abad, [mid, h + 0.61, s * 14.74], [length, 0.71, 0.628])
      m.box(0x475154, [mid, h - 0.74, s * 14.35], [length, 0.465, 0.531])
      m.box(white, [mid, h + 1.68, s * 14.72], [length, 0.113, 0.092])
      for (let i = 0; i < 154; i++)
        m.box(zinc, [start + (i * length) / 153, h + 1.299, s * 14.72], [0.073, 1.021, 0.072])
    }
  }

  yield
  for (let j = 0; j < 95; j++) {
    const x = start + (j * length) / 95
    m.box(0x434d51, [x, clearance + 0.406, 0], [0.711, 1.11, 29.49])
    for (const s of sides) {
      const z = s * 13.814
      m.box(shade, [x, clearance + 4.85, z], [0.481, 8.01, 0.504])
      m.box(shade, [x + 4.17, clearance + 4.91, z], [11.31, 0.48, 0.49], [0, 0, j % 2 ? 0.752 : -0.752])
      if (j % 3 === 0) {
        m.box(shade, [x, clearance + 13.6, s * 13.86], [0.144, 8.16, 0.178])
        m.box(white, [x, clearance + 17.8, s * 13.39], [0.21, 0.17, 1.16])
        lit.box(0xffdea6, [x, clearance + 17.57, s * 13.39], [0.417, 0.307, 1.18])
        lit.box(0xe8b378, [x, clearance + 7.78, s * 14.033], [1.278, 0.27, 0.542])
      }
    }
  }

  yield
  for (const x of [axis, axis - span]) {
    m.box(0x555959, [x, 2.468, 0], [29.2, 6.11, 49.1])
    m.box(0x707775, [x, 7.564, 0], [20.633, 4.71, 42.36])
    for (const s of sides) {
      const z = s * 16.822
      towers.box(shade, [x, 31.3, z], [10.61, 46.79, 6.76])
      towers.box(lightTower, [x, 89, z], [8.01, 73.99, 5.46])
      m.box(0x69747a, [x - 3.96, 89, z], [0.367, 73.4, 4.66])
      m.box(0x949a9a, [x + 3.97, 89, z], [0.367, 73.47, 4.65])
      // Floodlit edges catch the light below each crossbeam.
      for (let k = -1; k <= 1; k++) {
        lit.box(0xffdba9, [x + 3.2 * k, 9.99, s * 20.367], [0.963, 0.233, 0.468])
        lit.box(0xffc985, [x + 10.37 * k, 5.564, s * 24.087], [0.849, 0.176, 0.307])
      }
      m.box(white, [x, height - 0.53, z], [9.07, 1.06, 6.81])
      lit.orb(0xd13c18, [x, height + 0.31, z], [0.46, 0.38, 0.43], undefined, 8)
      for (let j = 0; j < 8; j++) m.box(0x434b4c, [x - 11 + j * 3.057, 4.9, s * 24.54], [1.54, 3.77, 0.33])
    }
    for (const y of [30.6, 51.37, 68.9, 117.29]) {
      towers.box(lightTower, [x, y, 0], [7.3, 4.66, 33.87])
      m.box(0x6f7879, [x, y - 2.311, 0], [6.77, 0.43, 33.04])
      if (y > 55) lit.box(0xc8d6de, [x, y - 1.81, 0], [7.36, 0.116, 31.25])
    }
  }
  // Parabolic main cable between saddle points. Vertical hangers, a second
  // parallel cable, beacon pairs, and side spans are geometrically separate.
  for (const s of sides) {
    const z = 16.82 * s
    for (const section of [-1, 0, 1]) {
      const width = section === 0 ? span : (length - span) * 0.5
      const origin = section < 0 ? start : section === 0 ? axis - span : axis
      const steps = section === 0 ? 112 : 20
      const cable = (t: number): [number, number, number] => {
        const rise = section === 0 ? (2 * t - 1) ** 2 : 1 - (section > 0 ? t : 1 - t) * 0.966
        return [origin + width * t, 65.59 + 58.77 * rise, z]
      }
      for (let j = 0; j < steps; j++) {
        const a = cable(j / steps),
          b = cable((j + 1) / steps)
        wires.rod(0xb2b8b8, a, b, 0.513, 0.513, 8)
        if (j % 2 === 1) {
          for (const k of sides)
            wires.rod(zinc, [a[0] + k * 0.25, a[1], z], [a[0] + k * 0.25, clearance + 9.69, z * 0.892], 0.059)
        }
        // 56 lamps on each main cable and ten on either side span.
        if (j % 2 === 0)
          lit.orb(
            j % 6 === 0 ? 0xffedcd : 0xe4e2da,
            [a[0], a[1] + 0.57, z],
            [0.353, 0.361, 0.355],
            undefined,
            6,
          )
      }
    }
  }
  for (const s of sides) {
    const x = mid + s * length * 0.5
    m.box(0x878887, [x, 28, 0], [26.4, 59.47, 44.72])
    m.box(0x697073, [x + s * 495, 56.62, 0], [992, 8.94, 27.71])
    for (let j = 0; j < 14; j++) m.box(stone, [x + s * (j + 1) * 71, 26.41, 0], [8.38, 53.4, 19.55])
  }
  const road = m.mesh(bridge)!
  road.layers.enable(3)
  road.material = roadway
  wires.mesh(bridge)
  bright(lit, bridge)
  const tower: Mesh = towers.mesh(bridge)!
  tower.material = floodlit
  yield
  yield* bridgeTraffic(bridge, region)
  yield* shibaWaterfront(region.root)
}

export function harbourTile(root: Group, n: number) {
  const r = randomStream(n + 321),
    m = new Model(),
    lights = new Model()
  for (const s of sides) {
    const x = s * (s < 0 ? 187 : 138)
    quay(m, x, 2.44, 0, 60, s, false)
    m.box(0x5e625c, [x + s * 52, 0.72, 0], [104, 3.233, 60])
    for (let i = 0; i < 3; i++) streetLamp(m, lights, x + s * 1.767, 2.57, i * 20 - 20, s, 6.51)
    if (n % 3 === 0) {
      const x = s * (27.1 + r() * 9.14)
      m.cylinder(0x873523, [x, 0.126, 0], 0.683, 0.834, 0.46, undefined, 14)
      m.cylinder(0x9a9a89, [x, 1.339, 0], 0.133, 0.167, 2.431)
      lights.orb(s === 1 ? 0xa4d7b5 : 0xd46a58, [x, 2.51, 0], [0.19, 0.19, 0.19])
    }
  }
  masonry(m, root)
  lights.mesh(root, 'lit')
}

// The highway and the port road are separated vertically. Keep the vehicle
// spacing in metres and loop the strips beyond either anchorage.
function* bridgeTraffic(bridge: Group, region: Region) {
  const r = randomStream(16439)
  const length = 680
  const paint = [0xd5d4cf, 0x383e45, 0x8d9190, 0xabab9e, 0x574243, 0x6b7c83]
  for (const side of sides) {
    const lane = group(bridge)
    const body = new Model(),
      lamps = new Model()
    for (let layer = 0; layer < 2; layer++) {
      const y = RAINBOW.clearance + (layer === 0 ? 1.505 : 9.805)
      for (let i = 0; i < 21; i++) {
        const x = -length * 0.5 + ((i + 0.66 * r()) * length) / 21
        const z = side * (layer === 0 ? 8.61 : i % 2 ? 7.447 : 3.75)
        const box = r() > 0.844
        const long = box ? 8.75 : 3.91 + 1.134 * r()
        const width = box ? 2.42 : 1.712 + 0.147 * r()
        const color = paint[Math.floor(r() * paint.length)]
        body.box(color, [x, y + 0.663, z], [long, 0.81, width])
        body.box(
          0x202932,
          [x + side * (box ? 3.374 : -0.119), y + 1.264, z],
          [box ? 1.678 : long * 0.632, 0.652, width * 0.914],
        )
        body.box(
          color,
          [x + side * (box ? 3.38 : -0.118), y + 1.612, z],
          [box ? 1.768 : long * 0.54, 0.139, width * 0.877],
        )
        if (box)
          body.box(r() > 0.39 ? 0xbcbcb6 : 0xa4a199, [x - side * 1.015, y + 2.25, z], [6.61, 2.59, 2.404])
        for (const sign of sides) {
          lamps.box(
            sign === 1 ? 0xfff4de : 0xe9532d,
            [x + side * sign * (long * 0.5 + 0.016), y + 0.724, z + 0.33 * width],
            [0.213, 0.217, 0.483],
          )
        }
      }
    }
    body.mesh(lane)!.material = roadway
    bright(lamps, lane)
    const speed = side > 0 ? 18.3 : -15.22
    // The three strips share buffers. At the wrap boundary every visible
    // car continues in the adjacent strip with the same body and position.
    const strips = [lane.clone(), lane, lane.clone()]
    bridge.add(strips[0], strips[2])
    region.motion.push((t) => {
      const phase = (t * speed) / length
      const x = (phase - Math.floor(phase + 0.5)) * length
      for (let j = 0; j < 3; j++) strips[j].position.x = -232 + x + (j - 1) * length
    })
    yield
  }
  // A six-car guided train on the centre of the lower deck. The port road
  // and vertical truss obscure parts of it as the player approaches.
  const track = group(bridge, [0, RAINBOW.clearance + 1.54, 1.955])
  const train = new Model(),
    lit = new Model()
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 9
    train.box(0xbfc5c4, [x, 1.707, 0], [8.5, 3.218, 2.47])
    train.box(0x336478, [x, 1.211, 1.244], [8.49, 0.194, 0.065])
    train.box(0x353e43, [x, 2.14, 1.252], [8.43, 1.327, 0.091])
    for (let j = 0; j < 5; j++) {
      const side = x + (j - 2) * 1.536
      lit.box(r() > 0.35 ? 0xd6dddc : 0x90a8af, [side, 2.241, 1.31], [1.326, 1.017, 0.064])
      if (r() > 0.37) train.box(0x626969, [side - 0.139, 1.911, 1.353], [0.37, 0.371, 0.064])
    }
  }
  train.mesh(track)
  bright(lit, track)
  region.motion.push((time) => {
    track.position.x = 678 - ((time * 14.37 + 627) % 1910)
  })
}
