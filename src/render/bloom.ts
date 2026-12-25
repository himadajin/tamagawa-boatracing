import * as T from 'three'
import { fullScreen } from './reprojection'

const levels = 6
const pass = (body: string, uniforms: Record<string, T.IUniform>, additive = false) =>
  new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: additive ? T.AdditiveBlending : T.NoBlending,
    vertexShader: fullScreen,
    fragmentShader: `uniform sampler2D image;uniform vec2 texel;uniform bool first;varying vec2 uvScreen;
 vec3 tap(vec2 o){return min(texture2D(image,uvScreen+o*texel).rgb,vec3(9.));}
 void main(){${body}}`,
  })

/** The glare of a lens around the few sources that are really bright: a star, the
 * disc of a black hole, a jet. A pyramid of small targets spreads it widely. */
export class Bloom {
  private chain: T.WebGLRenderTarget[]
  private scene = new T.Scene()
  private quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  private image = { value: null as T.Texture | null }
  private texel = { value: new T.Vector2() }
  private first = { value: false }
  private down: T.ShaderMaterial
  private up: T.ShaderMaterial
  constructor(type: T.TextureDataType) {
    this.chain = Array.from(
      { length: levels },
      () => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false }),
    )
    const uniforms = { image: this.image, texel: this.texel, first: this.first }
    this.down = pass(
      `vec3 c=tap(vec2(0.))*4.+tap(vec2(1.,1.))+tap(vec2(-1.,1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,-1.));
   c*=.125;
   // Only what exceeds the range of the display spreads.
   if(first){float peak=max(c.r,max(c.g,c.b));c*=smoothstep(1.1,4.6,peak);}
   gl_FragColor=vec4(c,1.);`,
      uniforms,
    )
    this.up = pass(
      `vec3 c=tap(vec2(0.,2.))+tap(vec2(0.,-2.))+tap(vec2(2.,0.))+tap(vec2(-2.,0.));
   c+=2.*(tap(vec2(1.,1.))+tap(vec2(-1.,1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,-1.)));
   gl_FragColor=vec4(c/12.*.86,1.);`,
      uniforms,
      true,
    )
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }
  get texture() {
    return this.chain[0].texture
  }
  resize(w: number, h: number) {
    this.chain.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))))
  }
  release() {
    for (const t of this.chain) t.dispose()
  }
  private draw(gl: T.WebGLRenderer, from: T.WebGLRenderTarget, to: T.WebGLRenderTarget, camera: T.Camera) {
    this.image.value = from.texture
    this.texel.value.set(1 / from.width, 1 / from.height)
    gl.setRenderTarget(to)
    gl.render(this.scene, camera)
  }
  render(gl: T.WebGLRenderer, source: T.WebGLRenderTarget, camera: T.Camera) {
    const clear = gl.autoClear
    gl.autoClear = false
    this.quad.material = this.down
    for (let i = 0; i < levels; i++) {
      this.first.value = i === 0
      this.draw(gl, i ? this.chain[i - 1] : source, this.chain[i], camera)
    }
    this.quad.material = this.up
    for (let i = levels - 1; i > 0; i--) this.draw(gl, this.chain[i], this.chain[i - 1], camera)
    gl.autoClear = clear
  }
}
