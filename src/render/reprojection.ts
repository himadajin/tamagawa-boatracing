import * as T from 'three'

function plate() {
  return new T.WebGLRenderTarget(1, 1, { depthBuffer: false, generateMipmaps: false })
}

export const fullScreen =
  'varying vec2 uvScreen; void main(){uvScreen=uv; gl_Position=vec4(position.xy,0.,1.);}'
/** The scene origin advances down the track every frame. Transform a
 * homogeneous clip position into the previous frame including that offset.
 * We avoid per-object velocities by rejecting foreground geometry in GLSL. */
export function previousClip(into: T.Matrix4, previous: T.Matrix4, current: T.Camera, advance: number) {
  return into
    .makeTranslation(0, 0, -advance)
    .premultiply(previous)
    .multiply(current.matrixWorld)
    .multiply(current.projectionMatrixInverse)
}

export class Reprojection {
  private last = plate()
  private next = plate()
  private previous = new T.Matrix4()
  private distance = NaN
  private start = 0
  readonly uniforms = {
    history: { value: null as T.Texture | null },
    restore: { value: new T.Matrix4() },
    accumulate: { value: false },
    encode: { value: false },
  }
  private display = { value: null as T.Texture | null }
  private scene = new T.Scene()
  constructor() {
    // Two RGBA8 targets store perceptual colour and logarithmic distance.
    // No auxiliary motion buffer, no projection jitter on the controls.
    this.scene.add(
      new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          uniforms: { image: this.display },
          depthWrite: false,
          depthTest: false,
          vertexShader: fullScreen,
          fragmentShader: `
         uniform sampler2D image;
         varying vec2 uvScreen;
         void main(){
           vec3 code=texture2D(image,uvScreen).rgb;
           gl_FragColor=vec4(code*code,1.);
           #include <colorspace_fragment>
         }`,
        }),
      ),
    )
  }
  release() {
    this.distance = NaN
    this.last.dispose()
    this.next.dispose()
    this.uniforms.history.value = this.display.value = null
  }
  resize(w: number, h: number, enabled: boolean) {
    this.distance = NaN
    this.uniforms.encode.value = enabled
    if (enabled) {
      this.last.setSize(w, h)
      this.next.setSize(w, h)
    } else this.release()
  }
  present(
    gl: T.WebGLRenderer,
    screen: T.Scene,
    ortho: T.OrthographicCamera,
    camera: T.PerspectiveCamera,
    flow: number,
    time: number,
  ) {
    const u = this.uniforms
    if (!u.encode.value) {
      gl.setRenderTarget(null)
      gl.render(screen, ortho)
      return
    }
    const delta = flow - this.distance
    u.accumulate.value = delta >= 0 && delta < 3.4 && time > this.start && time - this.start < 0.09
    if (u.accumulate.value) previousClip(u.restore.value, this.previous, camera, delta)
    this.distance = flow
    this.start = time
    this.previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    u.history.value = u.accumulate.value ? this.last.texture : null
    gl.setRenderTarget(this.next)
    gl.render(screen, ortho)
    this.display.value = this.next.texture
    gl.setRenderTarget(null)
    gl.render(this.scene, ortho)
    const t = this.next
    this.next = this.last
    this.last = t
  }
}
