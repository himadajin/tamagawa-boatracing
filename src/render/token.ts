import * as T from 'three'
import { texture, TAU } from './geometry'

// Bake the embossed face once. Each coin needs only two caps and a narrow, bevel-coloured edge.
export function coinModel(rich: boolean) {
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  const segments = 20
  for (const side of [1, -1]) {
    const start = positions.length / 3
    positions.push(0, 0, 0.065 * side)
    uvs.push(0.5, 0.5)
    for (let i = 0; i < segments; i++) {
      const x = Math.cos((TAU * i) / segments),
        y = Math.sin((TAU * i) / segments)
      positions.push(x * 0.412, y * 0.412, 0.065 * side)
      uvs.push(0.5 + 0.487 * x * side, 0.5 + 0.487 * y)
      const a = start + i + 1,
        b = start + ((i + 1) % segments) + 1
      if (side === 1) indices.push(start, a, b)
      else indices.push(start, b, a)
    }
  }
  for (let i = 0; i < segments; i++) {
    const a = (TAU * i) / segments,
      b = (TAU * (i + 1)) / segments,
      k = positions.length / 3
    for (const [angle, z] of [
      [a, 0.065],
      [a, -0.065],
      [b, 0.065],
      [b, -0.065],
    ]) {
      positions.push(0.412 * Math.cos(angle), 0.412 * Math.sin(angle), z)
      uvs.push(0.005, 0.5 + 0.476 * Math.sin(angle))
    }
    indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  const map = texture(256, 256, (ctx) => {
    const grad = ctx.createLinearGradient(0, 12, 0, 248)
    grad.addColorStop(0, rich ? '#ffe83e' : '#fffd81')
    grad.addColorStop(0.45, rich ? '#ff7c09' : '#ffc011')
    grad.addColorStop(0.7, rich ? '#de3902' : '#f99d04')
    grad.addColorStop(1, rich ? '#ffa304' : '#ffdd1e')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 256, 256)
    for (const [radius, size, color] of [
      [118, 13, '#fff584'],
      [102, 7, rich ? '#ba3600' : '#e67700'],
      [97, 3, '#ffe851'],
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = size
      ctx.beginPath()
      ctx.arc(128, 128, radius, 0, TAU)
      ctx.stroke()
    }
    ctx.font = '1000 178px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = rich ? '#a61f09' : '#ce6200'
    ctx.fillText('¥', 128, 145)
    ctx.fillStyle = '#fffbd7'
    ctx.fillText('¥', 128, 136)
    ctx.strokeStyle = 'white'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.arc(128, 128, 118, 3.58, 4.79)
    ctx.stroke()
  })
  return { geo, material: new T.MeshBasicMaterial({ map, side: T.DoubleSide }) }
}
