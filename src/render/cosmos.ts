import { starGrid } from './catalog'
import { readSurface, retire, type TextureStream } from './textureStream'
import * as T from 'three'
import { ringProfile } from './ringProfile'
import type { Place } from '../game/stages'
import { station, stationOpacity, orbitalLeg, voyage } from './orbits'
import { geodesicGrid, orbitAtlas } from './geodesic'
import stars from './stars.frag?raw'
import terra from './earth.frag?raw'
import rings from './saturn.frag?raw'
import lens from './lens.frag?raw'

export const skyShader = [stars, terra, rings, lens].join('\n')
const map = () => ({ value: null as T.Texture | null })
export class Cosmos {
  readonly uniforms = {
    ...station,
    ...geodesicGrid,
    geodesic: map(),
    opacityMap: map(),
    stellarMap: map(),
    catalog: { value: 0 },
    measured: { value: false },
    earthMap: map(),
    nightMap: map(),
    cloudCover: map(),
    visits: { value: new T.Vector4() },
    space: { value: 0 },
    geodata: { value: 0 },
    economy: { value: false },
    /** Speed towards the horizon as a share of the speed of light. */
    beta: { value: 0 },
  }
  ready?: Promise<unknown>
  constructor(
    private refresh: () => void,
    private warm: TextureStream['warm'],
  ) {}
  private tracing?: ReturnType<typeof orbitAtlas>
  private full = false
  private generation = 0
  private catalogBytes?: Promise<Uint8Array>
  private light = false
  private starGeneration = 0
  private stars?: Promise<void>
  private async loadStars(economy: boolean, ticket: number) {
    const bytes = await (this.catalogBytes ??= fetch(import.meta.env.BASE_URL + 'surfaces/bsc5p.bin').then(
      async (response) => {
        if (!response.ok) throw Error('Star catalog unavailable')
        return new Uint8Array(await response.arrayBuffer())
      },
    ))
    if (ticket !== this.starGeneration) return
    const tx = starGrid(bytes, economy)
    await this.warm(tx, () => ticket === this.starGeneration)
    if (ticket !== this.starGeneration) {
      tx.dispose()
      return
    }
    const u = this.uniforms
    u.stellarMap.value?.dispose()
    u.stellarMap.value = tx
    u.catalog.value = tx.image.width
    if (u.space.value > 0) this.refresh()
  }
  private radial?: Promise<void>
  private async loadRings() {
    const response = await fetch(import.meta.env.BASE_URL + 'surfaces/saturn.bin')
    if (!response.ok) throw Error('Ring profile not available')
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.length !== ringProfile.bins) throw Error('Invalid ring radius grid')
    const tex = new T.DataTexture(bytes, bytes.length, 1, T.RedFormat)
    tex.generateMipmaps = true
    tex.magFilter = T.LinearFilter
    tex.minFilter = T.LinearMipmapLinearFilter
    tex.needsUpdate = true
    this.uniforms.opacityMap.value = tex
    this.uniforms.measured.value = true
    if (this.uniforms.space.value > 0) this.refresh()
  }
  private async load(high: boolean, ticket: number) {
    const u = this.uniforms
    const requests = [
      ['earth', u.earthMap],
      ['lights', u.nightMap],
      ['weather', u.cloudCover],
    ] as const
    for (const [key, slot] of requests) {
      if (ticket !== this.generation) return
      const url = import.meta.env.BASE_URL + 'surfaces/' + key + (high ? '' : '-compact') + '.webp'
      const texture = await readSurface(url, key !== 'earth')
      texture.wrapS = T.RepeatWrapping
      texture.anisotropy = 4
      await this.warm(texture, () => ticket === this.generation)
      if (ticket !== this.generation) {
        retire(texture)
        return
      }
      retire(slot.value)
      slot.value = texture
    }
    u.geodata.value = 1
    if (u.space.value > 0) this.refresh()
  }
  update(p: Place, economy: boolean, high: boolean) {
    const u = this.uniforms
    u.space.value = orbitalLeg(p)
    voyage(p)
    u.economy.value = economy
    u.visits.value.set(
      stationOpacity(p, 'galaxy'),
      stationOpacity(p, 'saturn'),
      stationOpacity(p, 'hole'),
      stationOpacity(p, 'edge'),
    )
    // Request these maps on the long approach to orbit. They are unrelated
    // to the title and must not compete with the first playable frame.
    const approach = p.index > 10 || (p.index === 10 && p.offset > 149)
    if (approach && (!this.stars || economy !== this.light)) {
      this.light = economy
      this.stars = this.loadStars(economy, ++this.starGeneration).catch(() => {
        this.catalogBytes = undefined
      })
    }
    if (approach && (!this.ready || high !== this.full)) {
      this.full = high
      const ticket = ++this.generation
      this.radial ??= this.loadRings().catch(() => {
        this.radial = undefined
      })
      const planet = this.load(high, ticket).catch(() =>
        high ? this.load(false, ticket).catch(() => undefined) : undefined,
      )
      this.ready = Promise.all([planet, this.radial])
    }
    // A trip back to the garage or a new lap leaves enough intervening
    // stages to stream the three maps again. Close decoded CPU images too.
    if (!approach && this.ready) {
      this.generation++
      this.starGeneration++
      this.stars = undefined
      u.catalog.value = 0
      u.stellarMap.value?.dispose()
      u.stellarMap.value = null
      this.ready = undefined
      u.geodata.value = 0
      for (const slot of [u.earthMap, u.cloudCover, u.nightMap]) {
        retire(slot.value)
        slot.value = null
      }
    }
    if (!approach) {
      this.tracing = undefined
      u.geodesic.value?.dispose()
      u.geodesic.value = null
    } else if (p.index >= 14 && !u.geodesic.value) {
      const solver = (this.tracing ??= orbitAtlas())
      let output = solver.next()
      // A direct jump in a review session may have skipped the approach.
      if (p.index >= 17) while (!output.done) output = solver.next()
      if (output.done) {
        u.geodesic.value = output.value
        this.tracing = undefined
      }
    }
  }
  async settle() {
    await Promise.all([this.ready, this.stars])
  }
  release() {
    const u = this.uniforms
    for (const map of [u.geodesic, u.stellarMap, u.opacityMap, u.earthMap, u.cloudCover, u.nightMap])
      map.value?.dispose()
  }
}
