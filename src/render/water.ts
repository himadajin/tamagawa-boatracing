import * as T from 'three'
import { clamp, mix, randomStream, smooth } from '../game/math'
import { crestDistance, type Place, type Stage } from '../game/stages'
import waterVert from './water.vert?raw'
import waterFrag from './water.frag?raw'
import skyFrag from './sky.frag?raw'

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
  const read = (x: number, y: number) => noise[((y + size) % size) * size + ((x + size) % size)]
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4
      data[k] = 255 * clamp(0.5 + (read(x - 1, y) - read(x + 1, y)) * 2.97)
      data[k + 1] = 255 * clamp(0.5 + (read(x, y - 1) - read(x, y + 1)) * 2.97)
      data[k + 2] = 255 * clamp(0.5 + 0.76 * read(x, y))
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

function channel(hex: number) {
  return new T.Color(hex).convertLinearToSRGB()
}
function night(stage: Stage) {
  return +['rainbow', 'bermuda', 'lava', 'galaxy', 'saturn', 'hole', 'edge'].includes(stage.id)
}
function sunset(stage: Stage) {
  return +['bay', 'canal', 'nile', 'lava'].includes(stage.id)
}
function cosmic(stage: Stage) {
  return +['galaxy', 'saturn', 'hole', 'edge'].includes(stage.id)
}

export class WaterWorld {
  readonly ready: Promise<T.Texture>
  private mirror = new T.WebGLRenderTarget(384, 320, { depthBuffer: true })
  private cam = new T.PerspectiveCamera()
  private sky: T.Mesh
  private sea: T.Mesh
  private uniforms = {
    mirrorTex: { value: this.mirror.texture },
    mirrorVP: { value: new T.Matrix4() },
    ripple: { value: rippleMap() },
    clouds: { value: null as T.Texture | null },
    time: { value: 0 },
    flow: { value: 0 },
    wave: { value: 0 },
    crest: { value: 10000 },
    fever: { value: 0 },
    power: { value: 0 },
    halfWidth: { value: 0 },
    boatX: { value: 0 },
    cruise: { value: 0 },
    slip: { value: 0 },
    jump: { value: 0 },
    water: { value: new T.Color() },
    deep: { value: new T.Color() },
    horizon: { value: new T.Color() },
    zenith: { value: new T.Color() },
    haze: { value: new T.Color() },
    night: { value: 0 },
    space: { value: 0 },
    sunset: { value: 0 },
  }
  private sun = new T.DirectionalLight(0xfff7e4, 2.21)
  private ambient = new T.HemisphereLight(0xe9f6ff, 0x9bcbef, 1.88)
  private rim = new T.DirectionalLight(0xc9faff, 0.51)
  private fog = new T.FogExp2(0xc0efff, 0.0088)
  private look = new T.Vector3()
  private frame = 0

  constructor(scene: T.Scene) {
    this.ready = new T.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'clouds.jpg').then((map) => {
      map.wrapS = T.RepeatWrapping
      this.uniforms.clouds.value = map
      return map
    })
    const uniforms = this.uniforms
    this.sky = new T.Mesh(
      new T.SphereGeometry(395, 48, 26),
      new T.ShaderMaterial({
        uniforms,
        side: T.BackSide,
        depthWrite: false,
        vertexShader:
          'varying vec3 ray; void main() {ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: skyFrag,
      }),
    )
    this.sky.renderOrder = -100
    // More vertices near the boat, with successively longer edges near the horizon.
    const geo = new T.PlaneGeometry(2, 2, 94, 136).rotateX(-Math.PI / 2)
    const p = geo.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      p.setXYZ(i, x * (16 + 245 * x * x), 0, z * (20 + 270 * z * z))
    }
    this.sea = new T.Mesh(
      geo,
      new T.ShaderMaterial({ uniforms, vertexShader: waterVert, fragmentShader: waterFrag }),
    )
    this.sea.frustumCulled = false
    scene.add(this.sea, this.sky, this.sun, this.ambient, this.rim)
    this.sun.position.set(-6, 8, -5)
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, {
      left: -2.7,
      right: 2.7,
      bottom: -2.7,
      top: 2.7,
      near: 0.45,
      far: 24,
    })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.mapSize.setScalar(512)
    this.sun.shadow.bias = -0.00035
    this.sun.shadow.normalBias = 0.012
    this.sun.shadow.radius = 2
    scene.add(this.sun.target)
    this.rim.position.set(20, 14, 35)
    scene.fog = this.fog
  }

  releaseContext() {
    this.mirror.dispose()
    this.sun.shadow.dispose()
    this.uniforms.ripple.value.dispose()
    this.uniforms.clouds.value?.dispose()
  }

  resize(aspect: number, high: boolean) {
    const size = high ? 640 : 352
    this.mirror.setSize(Math.round(size * Math.min(aspect, 1)), Math.round(size / Math.max(aspect, 1)))
    this.frame = 0
  }

  update(
    place: Place,
    time: number,
    flow: number,
    x: number,
    slip: number,
    jump: number,
    cruise: number,
    power: number,
    fever: number,
  ) {
    const { stage, next, blend } = place
    const u = this.uniforms
    for (const [dest, key] of [
      ['zenith', 'sky'],
      ['haze', 'haze'],
      ['water', 'water'],
      ['deep', 'depth'],
    ] as const) {
      u[dest].value.copy(channel(stage[key])).lerp(channel(next[key]), blend)
    }
    u.horizon.value.copy(u.haze.value)
    const dark = mix(night(stage), night(next), blend)
    u.night.value = dark
    u.sunset.value = mix(sunset(stage), sunset(next), blend)
    u.space.value = mix(cosmic(stage), cosmic(next), blend)
    u.halfWidth.value = place.width + 1.9
    u.crest.value = crestDistance(place)
    u.wave.value = mix(stage.wave, next.wave, blend)
    u.time.value = time
    u.flow.value = flow
    u.power.value = power
    u.fever.value = fever
    u.boatX.value = x
    u.cruise.value = cruise
    u.slip.value = slip
    u.jump.value = jump
    this.fog.color.copy(u.haze.value).convertSRGBToLinear()
    this.sun.intensity = 2.04 - 1.13 * dark
    this.sun.position.x = x - 6
    this.sun.target.position.x = x
    this.ambient.intensity = 1.59 - 0.42 * dark
    this.rim.intensity = 0.47 + 0.48 * dark
  }

  render(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, updateEvery: number) {
    this.sky.position.copy(camera.position)
    if (this.frame++ % updateEvery === 0) {
      const cam = this.cam
      cam.position.copy(camera.position)
      cam.position.y *= -1
      camera.getWorldDirection(this.look)
      this.look.y *= -1
      cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
      cam.up.x *= -1
      cam.up.z *= -1
      cam.lookAt(this.look.add(cam.position))
      cam.projectionMatrix.copy(camera.projectionMatrix)
      cam.updateMatrixWorld()
      this.uniforms.mirrorVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      this.sea.visible = false
      renderer.setRenderTarget(this.mirror)
      renderer.render(scene, cam)
      renderer.setRenderTarget(null)
      this.sea.visible = true
    }
    renderer.render(scene, camera)
  }
}
