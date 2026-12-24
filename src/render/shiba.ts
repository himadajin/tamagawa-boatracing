import { Color, DoubleSide, MeshBasicMaterial, type Group } from 'three'
import { RAINBOW, SHIBA } from '../game/landmarks'
import { randomStream } from '../game/math'
import { City, twilight } from './city'
import { group, Model, PI, type Vec } from './geometry'
import { masonry } from './site'

// Sodium floodlighting on the ironwork. Use a finite marine layer, as on
// the coastal relief. At three kilometres the upper lattice emerges from
// the wet air over the port well before the four feet are visible.
const sodium = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
sodium.onBeforeCompile = (s) => {
  s.uniforms.twilight = twilight
  s.vertexShader =
    'varying float up;\n' +
    s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n up=position.y;')
  s.fragmentShader =
    'varying float up;uniform float twilight;\n' +
    s.fragmentShader.replace(
      '#include <fog_fragment>',
      `
    #ifdef USE_FOG
      float marine=exp(-.008*up);
      float air=exp(-vFogDepth*fogDensity*(.28+.41*marine));
      float lobe=.5+.5*cos((up-3.)*.231);
      float bulb=1.+(2.19+.744*lobe)*twilight;
      gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb*bulb,air);
    #endif
  `,
    )
}

// Station coordinates are relative to the bridge centre. The exact bearing
// of the navigable channel and the neighbouring street plan are authored.
const { at, axis, span } = RAINBOW
const lateral = axis - span * 0.5
export const shibaX = lateral * Math.cos(RAINBOW.yaw) + SHIBA.east
export const shibaZ = -at - lateral * Math.sin(RAINBOW.yaw) - Math.sqrt(SHIBA.range ** 2 - SHIBA.east ** 2)

function broadcastTower(root: Group) {
  const tower = group(root, [shibaX, 15, shibaZ], [0, 0.289, 0])
  const frame = new Model()
  const { footing, main, top, mast, height } = SHIBA
  const corner = (y: number, n: number): Vec => {
    const r =
      y < main
        ? 11.5 + (0.5 * footing - 11.5) * (1 - y / main) ** 1.68
        : 11.5 - (7.85 * (y - main)) / (mast - main)
    return [n === 0 || n === 3 ? -r : r, y, n < 2 ? r : -r]
  }
  const paint = (y: number) =>
    y < main ? 0xec7732 : Math.floor(((y - main) * 7) / (height - main)) % 2 ? 0xf17531 : 0xffbd79
  const bands = [
    0,
    18,
    36,
    55,
    71,
    86,
    100,
    113,
    125,
    137,
    main,
    162,
    174,
    186,
    198,
    210,
    222,
    234,
    top,
    261,
    mast,
  ]
  for (let i = 0; i + 1 < bands.length; i++) {
    const a = bands[i],
      b = bands[i + 1],
      tint = paint((a + b) * 0.5)
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4,
        near = corner(a, k),
        far = corner(b, k)
      const gauge = 0.51 - (0.22 * a) / mast
      frame.rod(tint, near, far, gauge, gauge, 5)
      frame.rod(0xed872e, far, corner(b, j), 0.224, 0.224, 4)
      frame.rod(tint, near, corner(b, j), 0.169, 0.169, 4)
      frame.rod(tint, corner(a, j), far, 0.161, 0.161, 4)
    }
  }
  frame.box(0xc86522, [0, main / 2, 0], [4.24, main, 4.24])
  for (const y of [main, top]) {
    const large = y === main
    const half = large ? 15 : 7.35
    for (const [dh, size, tone] of [
      [-4, 0.74, 0xd96b25],
      [-2.8, 1.55, 0xffb054],
      [0.73, 1.46, 0xffc780],
      [2, 0.86, 0xec873e],
    ]) {
      frame.cylinder(tone, [0, y + dh, 0], half, half - 0.25, size, [0, PI / 8, 0], large ? 8 : 16)
    }
    frame.cylinder(0xa44520, [0, y - 0.93, 0], half - 0.72, half - 0.91, 4.15, [0, PI / 8, 0], large ? 8 : 16)
  }
  // The aerial and upper lattice are separate from the two observation rooms.
  for (let j = 0; j < 6; j++) {
    const length = (height - mast) / 6
    frame.cylinder(
      j % 2 ? 0xffb674 : 0xf07532,
      [0, mast + (j + 0.5) * length, 0],
      1.8 - j * 0.24,
      2 - j * 0.24,
      length,
      undefined,
      8,
    )
  }
  const steel = frame.mesh(tower)!
  steel.material = sodium
}

// Service piers and small warehouses are closer to the viewer than the
// high-rise neighbourhoods. The base of each block is above a real quay.
const wharfLight = new MeshBasicMaterial({
  vertexColors: true,
  side: DoubleSide,
  color: new Color().setRGB(3.15, 2.91, 2.67),
})
export function* shibaWaterfront(root: Group) {
  const city = new City(randomStream(5639)),
    r = randomStream(602)
  const land = new Model(),
    lamps = new Model()
  // The port opens into a wide turning basin. A break in the tall buildings
  // is left over the old district and its grid of lower roofs.
  for (let row = 0; row < 4; row++) {
    const depth = [914, 1240, 1705, 2270][row]
    let x = -890
    while (x < 890) {
      const width = 21 + r() * 23,
        d = 19 + r() * 21
      const z = -depth - 135 * r()
      const centre = x + width * 0.5
      const avenue = Math.abs(centre - shibaX * (z / shibaZ))
      const waterfront = Math.abs(centre) < 142
      const floors =
        row === 0
          ? 2 + Math.floor(r() ** 2 * (waterfront ? 3 : 10))
          : 5 + Math.floor(r() ** 1.56 * (avenue < 67 ? row * 3 + 1 : row === 1 ? 27 : 44))
      city.tower(centre, z, floors, width, d)
      x += width + 4 + r() * 12
    }
    land.box(0x303637, [0, 0.292, -depth - 62], [1880, 3.25, 230])
    yield
  }
  // Berths turn away on either side. Leave a continuous approach to the open bay.
  for (const side of [-1, 1]) {
    let x = 121
    for (let i = 0; i < 14; i++) {
      const w = 24 + 19 * r(),
        z = -740 - r() * 64
      const h = 3 + Math.floor(4 * r() + Math.min(17, i * 2.15) * r())
      city.tower(side * (x + w * 0.5), z, h, w, 28 + 13 * r())
      x += w + 6 + r() * 9
    }
    land.box(0x434748, [side * 429, 0.93, -813], [688, 3.04, 225])
    land.box(0x777a76, [side * 429, 2.514, -700.1], [688, 0.278, 0.766])
    land.box(0x34393a, [side * 411, 1.2, -712], [613, 1.93, 36])
    for (let j = 0; j < 73; j++) {
      const x = side * (88 + j * 8.21)
      land.box(0x26292b, [x, 0.791, -699.35], [1.32, 3.24, 0.775])
      if (j % 3 === 0) {
        land.cylinder(0x77746c, [x, 5.11, -701], 0.11, 0.21, 6.11, undefined, 5)
        lamps.box(r() > 0.19 ? 0xffc687 : 0xd1d7d8, [x, 8.28, -701], [1.12, 0.532, 0.535])
      }
      if (j % 9 === 0) lamps.box(0xea612d, [x, 2.68, -699], [0.544, 0.441, 0.593])
    }
    for (let j = 0; j < 7; j++) {
      const x = side * (111 + 30 * j),
        z = -734
      const h = 6 + r() * 8
      land.box(0x626c6f, [x, h * 0.5 + 1.21, z], [25.37, h, 18.74])
      land.box(0x34393b, [x, h + 1.22, z], [26.2, 0.922, 19.58])
      for (let k = -2; k <= 2; k++)
        lamps.box(r() > 0.55 ? 0xb49567 : 0x574633, [x + k * 4, h + 0.06, z + 9.51], [2.72, 0.79, 0.212])
    }
    yield
  }
  city.build(root)
  masonry(land, root)
  lamps.mesh(root, 'lit')!.material = wharfLight
  yield
  broadcastTower(root)
}
