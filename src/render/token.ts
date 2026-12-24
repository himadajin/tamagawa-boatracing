import * as T from 'three'
import { TAU, texture } from './geometry'

/** A struck brass medallion. The bevel, milled edge, inner lip and recess
 * are profile geometry. The embossing shares the face artwork as a bump map. */
function strike(far: boolean) {
  const n = far ? 12 : 32
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    colors: number[] = []
  const profile = far
    ? [
        [0.001, -0.025, 1],
        [0.168, -0.025, 1],
        [0.168, 0.025, 0.83],
        [0.001, 0.025, 0.99],
      ]
    : [
        [0.001, -0.022, 0.95],
        [0.147, -0.022, 0.93],
        [0.149, -0.027, 1],
        [0.164, -0.027, 0.91],
        [0.172, -0.019, 0.82],
        [0.172, 0.019, 0.82],
        [0.164, 0.027, 1],
        [0.149, 0.027, 1],
        [0.147, 0.022, 0.9],
        [0.001, 0.022, 0.98],
      ]
  for (let j = 0; j < profile.length; j++) {
    const [r, z, value] = profile[j]
    for (let i = 0; i <= n; i++) {
      const a = (TAU * i) / n,
        x = Math.cos(a) * r,
        y = Math.sin(a) * r
      positions.push(x, y, z)
      uvs.push(0.5 + (x / 0.355) * Math.sign(z), 0.5 + y / 0.355)
      const f = (j === 4 || j === 5) && i % 2 === 0 ? 0.59 : value
      colors.push(f, f, f)
      const k = j * (n + 1) + i
      if (i < n && j < profile.length - 1) indices.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
export function coinModel(rich: boolean) {
  const map = texture(256, 256, (ctx) => {
    ctx.fillStyle = rich ? '#c8a462' : '#bc9c69'
    ctx.fillRect(0, 0, 256, 256)
    ctx.translate(128, 128)
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = i % 4 ? '#edd29a' : '#66441f'
      ctx.fillRect(-1, 94, 2, i % 4 ? 5 : 9)
      ctx.rotate(TAU / 48)
    }
    for (const [r, c] of [
      [108, '#fce4ab'],
      [90, '#855a27'],
      [86, '#f1cf85'],
    ] as const) {
      ctx.strokeStyle = c
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, TAU)
      ctx.stroke()
    }
    ctx.font = 'bold 142px Arial'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#613b15'
    ctx.fillText('¥', 2, 54)
    ctx.fillStyle = '#f9e4bf'
    ctx.fillText('¥', 0, 49)
  })
  return {
    near: strike(false),
    far: strike(true),
    material: new T.MeshStandardMaterial({
      map,
      bumpMap: map,
      bumpScale: 0.17,
      vertexColors: true,
      metalness: 0.68,
      roughness: 0.384,
      emissive: rich ? 0x876c3b : 0x775732,
      emissiveMap: map,
      emissiveIntensity: 1.08,
      envMapIntensity: 1.52,
      side: T.DoubleSide,
    }),
  }
}
