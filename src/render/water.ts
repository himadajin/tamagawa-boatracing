import { TextureStream } from './textureStream'
import { Soundings } from './shore'
import * as T from 'three'
import { clamp, mix, randomStream, smooth } from '../game/math'
import { type Place } from '../game/stages'
import waterVert from './water.vert?raw'
import waterFrag from './water.frag?raw'
import lavaFrag from './lava.frag?raw'
import { nightfall, solarChange } from './orbits'
import { Cosmos, skyShader } from './cosmos'
import skyFrag from './sky.frag?raw'

import { prepareSurfaces, releaseSurfaces, settleSurfaces, rockAlbedo } from './substrate'
import { squall, updateSquall } from './squall'
import { Daylight, daylight, projectLight } from './daylight'
import { mistDensity } from './passage'
import { WEATHER, cloudSector } from './weather'
import { streetLighting } from './city'
import { foliageCoverage } from './site'
import { deck, penumbra, projectSpan } from './spans'
import type { Race } from '../game/race'
import { foamFilm } from './foam'
import { WaterGrid } from './waterGrid'
import { shortWaves } from './capillary'
import { trailShader } from './displacement'
import { ATMOSPHERE, coarseView, PLAYER, PROXY, REFLECTED_RACER } from './visibility'
import { crossingShader, WakeField } from './hydrodynamics'
import finish from './finish.frag?raw'
import { fullScreen, Reprojection } from './reprojection'
import { Bloom } from './bloom'

function rippleMap() {
  const size = 256,
    rand = randomStream(884)
  const noise = new Float32Array(size * size)
  for (let cells = 4; cells <= 128; cells *= 2) {
    const array = Float32Array.from({ length: cells * cells }, () => rand() - 0.5)
    const at = (x: number, y: number) => array[(y % cells) * cells + (x % cells)]
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = (x * cells) / size,
          v = (y * cells) / size,
          i = Math.floor(u),
          j = Math.floor(v)
        const fx = smooth(u - i),
          fy = smooth(v - j)
        noise[y * size + x] +=
          mix(mix(at(i, j), at(i + 1, j), fx), mix(at(i, j + 1), at(i + 1, j + 1), fx), fy) *
          (4 / cells) ** 0.67
      }
  }
  const data = new Uint8Array(size * size * 4)
  const waves = shortWaves(size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const k = i * 4
      data[k] = 255 * clamp(0.5 + 0.149 * waves.dx[i])
      data[k + 1] = 255 * clamp(0.5 + 0.149 * waves.dy[i])
      data[k + 2] = 255 * clamp(0.5 + 0.743 * noise[i] + 0.042 * waves.height[i])
      data[k + 3] = 255 * rand()
    }
  const map = new T.DataTexture(data, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipMapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

type Grade = 'high' | 'medium' | 'low'
const plate = (size: number) => new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType })
const float = (value: number) => ({ value })
const color = () => ({ value: new T.Color() })

/** One linear-light path for the reflection, IBL probe and visible framebuffer. */
export class WaterWorld {
  readonly ready: Promise<unknown>
  private mirror = plate(1)
  private throughDepth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  private below = new T.WebGLRenderTarget(1, 1, { depthTexture: this.throughDepth })
  private depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  private hdr = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthTexture: this.depth })
  private cam = new T.PerspectiveCamera()
  private sky: T.Mesh
  private planetarium: T.ShaderMaterial
  private terrestrial: T.ShaderMaterial
  private stream: TextureStream
  private cosmos = new Cosmos(
    () => {
      this.probeStage = -1
    },
    (t, valid) => this.stream.warm(t, valid),
  )
  private sea: T.Mesh<WaterGrid>
  readonly field = new WakeField()
  private terrainLight = new Daylight()
  private soundings = new Soundings()
  private uniforms = {
    ...daylight,
    captureSea: { value: false },
    scatterAir: { value: false },
    beneath: { value: this.below.texture },
    bedDepth: { value: this.throughDepth },
    through: { value: new T.Vector3() },
    transmission: float(0),
    mirrorTex: { value: this.mirror.texture },
    mirrorVP: { value: new T.Matrix4() },
    crust: rockAlbedo,
    ripple: { value: rippleMap() },
    film: { value: foamFilm() },
    clouds: { value: null as T.Texture | null },
    time: float(0),
    flow: float(0),
    wind: float(0),
    crest: float(1e4),
    brink: { value: new T.Vector2() },
    gap: { value: this.field.gap },
    bankSurvey: { value: this.soundings.texture },
    survey: { value: this.soundings.mapping },
    boatX: float(0),
    cruise: float(0),
    slip: float(0),
    jump: float(0),
    deep: color(),
    shallow: color(),
    horizon: color(),
    zenith: color(),
    lightColor: color(),
    sectors: { value: new T.Vector3() },
    solar: { value: new T.Vector3() },
    coverage: float(1),
    illumination: float(1),
    extinction: float(0.003),
    ...this.cosmos.uniforms,
    lava: float(0),
    deck,
    storm: squall.strength,
    discharge: squall.discharge,
    hullCount: float(1),
    transom: { value: this.field.track.offsets },
    impacts: { value: this.field.impacts.rings },
    hitCount: float(0),
    transit: { value: this.field.transit },
    keels: { value: this.field.keels },
    path: { value: this.field.path },
    hulls: { value: this.field.hulls },
    dive: { value: this.field.dive },
    waves: { value: this.field.spectrum.trains },
  }
  private sun = new T.DirectionalLight(0xfff7e4, 2.6)
  private bounce = new T.PointLight(0xffeee0, 0, 6.5, 1.8)
  private warm = new T.Color(0xff722e)
  private ash = new T.Color(0xbc3915)
  private ambient = new T.HemisphereLight(0xe2e9eb, 0x697879, 1)
  private fog = new T.FogExp2(0xbac3c5, 0.0028)
  private probe = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType })
  private probeCam = new T.CubeCamera(0.1, 2600, this.probe)
  private probeStage = -1
  private probeCell = -1
  private currentStage = 0
  private skyPrepared = false
  private screen = new T.Scene()
  private ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private reconstruction = new Reprojection()
  private grade = {
    ...this.reconstruction.uniforms,
    frame: { value: this.hdr.texture },
    depthMap: { value: this.depth },
    lens: { value: new T.Vector4() },
    occlusion: { value: true },
    pixel: { value: new T.Vector2(1, 1) },
    exposure: float(0.9),
    mist: float(0),
    veil: this.uniforms.horizon,
    motion: float(0),
    grade: float(0.82),
    full: { value: true },
    glare: { value: null as T.Texture | null },
    glareGain: float(0),
  }
  private bloom!: Bloom
  private look = new T.Vector3()
  private clip = new T.Vector4()
  private q = new T.Vector4()
  private plane = new T.Plane()
  private frame = 0
  private rush = 0
  private quality: Grade = 'medium'
  private floating = true
  private multisampling: number[] = []
  private skyWidth = 4096
  private opticalTable?: Promise<unknown>
  private requestedSky?: boolean
  private skyGeneration = 0
  // Release the large optical table after a quality downgrade. A slower
  // fetch must never displace the variant chosen by a later settings tap.
  private requestClouds(high: boolean) {
    const full = high && this.skyWidth >= 6144
    if (full === this.requestedSky && this.opticalTable) return this.opticalTable
    this.requestedSky = full
    const generation = ++this.skyGeneration
    const current = this.uniforms.clouds
    if (current.value && (current.value.image as HTMLImageElement).naturalWidth >= 6144 === full) {
      return (this.opticalTable = Promise.resolve())
    }
    const load = (asset: string) => new T.TextureLoader().loadAsync(import.meta.env.BASE_URL + asset)
    const pending = load(full ? 'stratus.webp' : 'stratus-compact.webp')
      .catch((error) => {
        if (current.value || generation !== this.skyGeneration) return null
        if (full) return load('stratus-compact.webp')
        throw error
      })
      .then((map) => {
        if (!map) return
        if (generation !== this.skyGeneration) {
          map.dispose()
          return
        }
        map.wrapS = T.RepeatWrapping
        current.value?.dispose()
        current.value = map
        this.probeStage = -1
      })
    this.opticalTable = pending
    return pending
  }
  async settleQuality() {
    await this.ready
    await this.opticalTable
    await Promise.all([settleSurfaces(), this.cosmos.settle()])
  }
  get sunDirection() {
    return this.uniforms.solar.value
  }
  get sunlight() {
    return this.uniforms.lightColor.value
  }
  get intensity() {
    return this.uniforms.illumination.value
  }

  constructor(scene: T.Scene, renderer: T.WebGLRenderer, high = false) {
    this.stream = new TextureStream(renderer)
    this.floating =
      renderer.extensions.has('EXT_color_buffer_float') ||
      renderer.extensions.has('EXT_color_buffer_half_float')
    const gl = renderer.getContext() as WebGL2RenderingContext
    if (this.floating)
      this.multisampling = Array.from(
        gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) ?? [],
      )
    if (!this.floating) {
      for (const rt of [this.mirror, this.hdr, this.probe]) rt.texture.type = T.UnsignedByteType
    }
    this.bloom = new Bloom(this.floating ? T.HalfFloatType : T.UnsignedByteType)
    this.grade.glare.value = this.bloom.texture
    const u = this.uniforms
    this.skyWidth = renderer.capabilities.maxTextureSize
    this.ready = this.requestClouds(high)
    const skyOptions = {
      side: T.BackSide as T.Side,
      depthWrite: false,
      uniforms: u,
      vertexShader:
        'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    }
    this.terrestrial = new T.ShaderMaterial({ ...skyOptions, fragmentShader: skyFrag })
    this.planetarium = new T.ShaderMaterial({
      ...skyOptions,
      defines: { ORBIT: 1 },
      fragmentShader: skyFrag.replace('// DEEP SPACE', skyShader),
    })
    this.sky = new T.Mesh(new T.SphereGeometry(2150, 48, 26), this.terrestrial)
    this.sky.renderOrder = -100
    this.sky.layers.enable(2)
    this.sky.layers.enable(ATMOSPHERE)
    this.probeCam.layers.set(2)
    this.sea = new T.Mesh(
      new WaterGrid(),
      new T.ShaderMaterial({
        uniforms: u,
        vertexShader: trailShader + crossingShader + waterVert,
        fragmentShader:
          trailShader +
          crossingShader +
          projectLight +
          penumbra +
          '\n' +
          waterFrag.replace('// LAVA', lavaFrag),
      }),
    )
    this.sea.frustumCulled = false
    this.sea.layers.set(1)
    scene.add(this.sea, this.sky, this.sun, this.sun.target, this.ambient, this.bounce)
    for (const light of [this.sun, this.bounce, this.ambient]) {
      light.layers.enable(2)
      light.layers.enable(4)
      // Keep the sky-only probe's light counts in sync with compileAsync.
      // The sky shader has no direct lights, but Three keys even unlit
      // programs by those counts. A separate variant would stall its first draw.
      light.layers.enable(ATMOSPHERE)
    }
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, {
      left: -3.45,
      right: 3.45,
      bottom: -3.45,
      top: 3.45,
      near: 1,
      far: 50,
    })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.mapSize.setScalar(1024)
    this.sun.shadow.bias = -0.00008
    this.sun.shadow.normalBias = 0.004
    this.sun.shadow.radius = 2.6
    scene.fog = this.fog
    this.screen.add(
      new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          uniforms: this.grade,
          vertexShader: fullScreen,
          fragmentShader: finish,
          depthTest: false,
          depthWrite: false,
        }),
      ),
    )
  }
  releaseContext() {
    this.cosmos.release()
    releaseSurfaces()
    this.skyPrepared = false
    this.terrainLight.release()
    this.reconstruction.release()
    this.bloom.release()
    this.mirror.dispose()
    this.below.dispose()
    this.probe.dispose()
    this.hdr.dispose()
    this.sun.shadow.dispose()
    this.uniforms.ripple.value.dispose()
    this.uniforms.film.value.dispose()
    this.soundings.texture.dispose()
    this.uniforms.clouds.value?.dispose()
    this.probeStage = -1
  }
  resize(w: number, h: number, quality: Grade) {
    const aspect = w / h
    const low = quality === 'low'
    if (low !== (this.quality === 'low')) this.probeStage = -1
    this.quality = quality
    this.probeCam.layers.set(low ? ATMOSPHERE : 2)
    coarseView(this.cam, quality !== 'high')
    this.sea.geometry.select(quality)
    this.cam.layers.set(0)
    this.cam.layers.enable(REFLECTED_RACER)
    this.cam.layers.enable(quality === 'high' ? PLAYER : PROXY)
    this.sun.shadow.camera.layers.set(low ? PROXY : PLAYER)
    this.sun.shadow.mapSize.setScalar(quality === 'high' ? 1536 : quality === 'medium' ? 1024 : 384)
    this.sun.shadow.radius = quality === 'low' ? 1.13 : quality === 'high' ? 3.28 : 2.6
    prepareSurfaces(this.currentStage, quality, this.stream)
    this.terrainLight.resize(quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 0)
    this.requestClouds(quality === 'high')
    const size = quality === 'high' ? 1280 : quality === 'medium' ? 832 : 448
    this.mirror.setSize(Math.round(size * Math.min(aspect, 1)), Math.round(size / Math.max(1, aspect)))
    const refraction = quality === 'high' ? 963 : quality === 'medium' ? 555 : 1
    this.below.setSize(
      Math.max(1, Math.round(refraction * Math.min(aspect, 1))),
      Math.max(1, Math.round(refraction / Math.max(1, aspect))),
    )
    // Use the supported half-float sample counts. On big panels the
    // multisample colour and depth storage stay below six million samples.
    const samples =
      quality === 'high'
        ? Math.max(0, ...this.multisampling.filter((n) => n <= 4 && (n <= 2 || w * h * n <= 6.5e6)))
        : 0
    if (this.hdr.samples !== samples) {
      this.hdr.dispose()
      this.hdr.samples = samples
    }
    this.hdr.setSize(w, h)
    this.bloom.resize(low ? 2 : w, low ? 2 : h)
    this.reconstruction.resize(w, h, quality === 'high')
    this.grade.pixel.value.set(1 / w, 1 / h)
    this.grade.full.value = quality !== 'low'
    this.uniforms.scatterAir.value = quality === 'high'
    this.grade.occlusion.value = quality === 'high'
    this.frame = 0
  }
  update(place: Place, time: number, flow: number, run: Race | null, reduced: boolean) {
    const { stage, next, blend } = place
    const u = this.uniforms,
      a = WEATHER[stage.id],
      b = WEATHER[next.id]
    const boat = run?.boat,
      x = boat?.x ?? 0
    const slip = clamp((boat?.vx ?? 0) / 13, -1, 1),
      speed = clamp(boat?.throttle ?? 0)
    if (this.currentStage !== place.index) prepareSurfaces(place.index, this.quality, this.stream)
    this.currentStage = place.index
    u.zenith.value.copy(a.sky).lerp(b.sky, blend)
    u.horizon.value.copy(a.horizon).lerp(b.horizon, blend)
    u.deep.value.copy(a.deep).lerp(b.deep, blend)
    u.shallow.value.copy(a.shallows).lerp(b.shallows, blend)
    u.lightColor.value.copy(a.light).lerp(b.light, blend)
    u.solar.value.copy(a.direction).lerp(b.direction, solarChange(place)).normalize()
    projectSpan(place, u.solar.value.y, u.solar.value.z)
    u.extinction.value = mix(a.extinction, b.extinction, blend)
    u.coverage.value = mix(a.cloud, b.cloud, blend)
    u.sectors.value.set(cloudSector[stage.id], cloudSector[next.id], blend)
    this.field.prepare(place, time, flow, run, this.quality === 'low')
    u.wind.value = this.field.wind
    u.brink.value.set(this.field.drop.brink, this.field.drop.lower)
    const clarity = (id: string) =>
      id === 'ancient' ? 5.8 : id === 'ice' ? 4.1 : id === 'pacific' ? 1.69 : id === 'pool' ? 0.547 : 0.213
    u.transmission.value = this.quality === 'low' ? 0 : mix(clarity(stage.id), clarity(next.id), blend)
    this.soundings.update(place)
    const lava = mix(+(stage.id === 'lava'), +(next.id === 'lava'), blend)
    // The lava stays molten right up to the rim where it ends in space.
    u.lava.value = this.field.molten(place)
    this.cosmos.update(place, this.quality === 'low', this.quality === 'high' && this.skyWidth >= 3072)
    this.cosmos.uniforms.beta.value = run && u.space.value > 0 ? run.light : 0
    // Spread the cost of the orbital sky program, its first draw and its
    // texture uploads across different parts of the approach to space.
    this.sky.material = place.index >= 12 ? this.planetarium : this.terrestrial
    updateSquall(
      mix(+(stage.id === 'bermuda'), +(next.id === 'bermuda'), blend),
      time,
      flow,
      boat?.speed ?? 0,
      this.quality === 'low',
      reduced,
    )
    u.crest.value = this.field.crest
    u.time.value = time
    u.flow.value = flow
    u.boatX.value = x
    u.cruise.value = speed
    u.slip.value = slip
    u.jump.value = boat?.height ?? 0
    u.hullCount.value = this.field.count
    u.hitCount.value = this.field.impacts.count
    this.sea.position.x = x
    // The returning water first shows inside the fog bank.
    this.sea.visible = this.field.gap.x > -9 || this.field.gap.y < 130
    this.fog.color.copy(u.horizon.value)
    this.fog.density = u.extinction.value
    this.sun.color.copy(u.lightColor.value)
    this.sun.intensity =
      mix(a.direct, b.direct, blend) * (1 - 0.6 * nightfall(place)) + 0.96 * squall.discharge.value
    this.sun.target.position.set(x, u.jump.value + 0.6, 0)
    this.sun.position.copy(this.sun.target.position).addScaledVector(u.solar.value, 23)
    this.ambient.intensity = mix(a.fill, b.fill, blend)
    const night = mix(+(stage.id === 'rainbow'), +(next.id === 'rainbow'), blend)
    this.bounce.position.set(x + 1.54, u.jump.value + 2.21, 2.23)
    this.bounce.intensity = night * 2.46 + u.space.value * 3.24 + u.storm.value * 1.16
    if (u.space.value > 0) this.bounce.position.set(x + 0.81, u.jump.value + 1.34, 3.246)
    this.ambient.groundColor.setHex(0x697879).lerp(this.ash, lava)
    this.bounce.color.setHex(0xffeee0).lerp(this.warm, lava)
    if (u.space.value > 0) this.bounce.color.lerp(u.lightColor.value, 0.53 * u.space.value)
    if (lava) {
      this.bounce.intensity += lava * (5.56 + 1.08 * Math.sin(time * 8.85) + 0.6 * Math.sin(time * 21.71))
      this.bounce.position.set(x + 0.61 * Math.sin(time * 1.76), -0.37, 2.32)
    }
    streetLighting(u.solar.value, u.lightColor.value, this.ambient.intensity)
    u.illumination.value = clamp(this.ambient.intensity * 0.96, 0.18, 1.2)
    this.grade.mist.value = mistDensity(place)
    this.rush = reduced ? 0 : (run?.rush ?? 0)
    this.grade.motion.value = reduced
      ? 0
      : clamp(((boat?.speed ?? 0) - 17) / 52) + 1.9 * Math.min(1.7, run?.haste ?? 0)
    this.grade.grade.value = 0.79 + u.space.value * 0.14
    this.grade.exposure.value = 0.91 + u.space.value * 0.14
  }
  private reflect(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
    const cam = this.cam
    cam.position.copy(camera.position)
    const basin = this.field.drop.water(-4)
    cam.position.y = 2 * basin - cam.position.y
    camera.getWorldDirection(this.look)
    this.look.y *= -1
    cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    cam.up.x *= -1
    cam.up.z *= -1
    cam.lookAt(this.look.add(cam.position))
    cam.updateMatrixWorld()
    cam.projectionMatrix.copy(camera.projectionMatrix)
    this.uniforms.mirrorVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    // Oblique near plane rejects submerged keels and wall foundations.
    this.plane.setComponents(0, 1, 0, 0.04 - basin).applyMatrix4(cam.matrixWorldInverse)
    const { normal, constant } = this.plane,
      m = cam.projectionMatrix.elements
    const v = this.clip.set(normal.x, normal.y, normal.z, constant)
    const q = this.q.set(
      (Math.sign(v.x) + m[8]) / m[0],
      (Math.sign(v.y) + m[9]) / m[5],
      -1,
      (1 + m[10]) / m[14],
    )
    v.multiplyScalar(2 / v.dot(q))
    m[2] = v.x
    m[6] = v.y
    m[10] = v.z + 1
    m[14] = v.w
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    this.sky.position.copy(cam.position)
    renderer.setRenderTarget(this.mirror)
    renderer.render(scene, cam)
  }
  precompile(renderer: T.WebGLRenderer, subset: T.Object3D, scene: T.Scene, camera: T.Camera) {
    // All scene lighting is evaluated into a linear framebuffer. Compiling
    // against the sRGB canvas instead would produce the wrong shader variant.
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(this.hdr)
    void renderer.compileAsync(subset, camera, scene)
    renderer.setRenderTarget(previous)
  }
  render(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, updateEvery: number) {
    // The low preset still has a compact boat shadow, refreshed on mirror frames.
    const updateShadows =
      renderer.shadowMap.needsUpdate &&
      (this.quality !== 'low' || this.frame % updateEvery === 0 || !this.sun.shadow.map)
    renderer.shadowMap.needsUpdate = false
    if (!this.skyPrepared && this.currentStage >= 9 && this.currentStage < 12) {
      this.skyPrepared = true
      const orbitalSky = new T.Mesh(this.sky.geometry, this.planetarium)
      this.precompile(renderer, orbitalSky, scene, camera)
    }
    this.terrainLight.render(renderer, scene, this.uniforms.flow.value, this.uniforms.solar.value)
    // A low-frequency, boat-height cubemap gives enamel and smoked
    // polycarbonate a real horizon. Do not capture self or water feedback.
    const cell = this.quality === 'high' ? Math.floor(this.uniforms.flow.value / 212) : 0
    if (this.probeStage !== this.currentStage || this.probeCell !== cell) {
      renderer.shadowMap.needsUpdate = false
      this.probeStage = this.currentStage
      this.probeCell = cell
      this.probeCam.position.set(this.uniforms.boatX.value, 1.02, 0)
      this.sky.position.copy(this.probeCam.position)
      this.uniforms.captureSea.value = true
      this.probeCam.update(renderer, scene)
      this.uniforms.captureSea.value = false
      scene.environment = this.probe.texture
      this.frame = 0
    }
    renderer.shadowMap.needsUpdate = updateShadows
    scene.environmentIntensity = 0.57 * this.intensity
    if (this.frame++ % updateEvery === 0 && this.sea.visible) this.reflect(renderer, scene, camera)
    const u = this.uniforms
    const send =
      this.sea.visible &&
      u.lava.value < 0.99 &&
      (this.quality === 'high' || (this.quality === 'medium' && u.transmission.value > 1.04))
    if (send) {
      u.through.value.set(camera.near, camera.far, 1)
      const layers = camera.layers.mask
      camera.layers.set(4)
      renderer.setRenderTarget(this.below)
      renderer.render(scene, camera)
      camera.layers.mask = layers
    } else u.through.value.z = 0
    this.sky.position.copy(camera.position)
    const m = camera.projectionMatrix.elements
    this.grade.lens.value.set(camera.near, camera.far, m[0], m[5])
    renderer.setRenderTarget(this.hdr)
    foliageCoverage.value = this.hdr.samples > 1
    renderer.render(scene, camera)
    foliageCoverage.value = false
    this.grade.glareGain.value = this.quality === 'low' ? 0 : (0.17 + 0.16 * this.rush) * u.space.value
    if (this.grade.glareGain.value) this.bloom.render(renderer, this.hdr, this.ortho)
    this.reconstruction.present(
      renderer,
      this.screen,
      this.ortho,
      camera,
      this.uniforms.flow.value,
      this.uniforms.time.value,
    )
  }
}
