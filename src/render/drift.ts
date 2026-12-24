import * as T from 'three'
import { randomStream } from '../game/math'
import type { Vec } from './geometry'
import { foliageTime } from './site'

// Mipmapped, seamless density octaves shared by spume, fog and suspended ash.
// A particle is a 3-D parcel advected from its own world-space origin. Billows
// expand in the camera's local tangent plane and attenuate at the perimeter.
let density: T.DataTexture
export function turbulence() {
  if (density) return density
  const n = 256,
    bytes = new Uint8Array(n * n),
    r = randomStream(926)
  for (let i = 0; i < n * n; i++) bytes[i] = 255 * r()
  density = new T.DataTexture(bytes, n, n, T.RedFormat)
  density.generateMipmaps = true
  density.wrapS = density.wrapT = T.RepeatWrapping
  density.magFilter = T.LinearFilter
  density.minFilter = T.LinearMipMapLinearFilter
  density.needsUpdate = true
  return density
}
let weather: T.ShaderMaterial
function vapor() {
  if (weather) return weather
  weather = new T.ShaderMaterial({
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog]),
    fog: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
  #include <fog_pars_vertex>
  uniform float clock;
  attribute vec4 rise,shape,base;
  attribute vec3 tint;
  varying vec4 pigment;
  varying vec3 sampleP;
  void main(){
   float t=fract(clock*rise.w+base.w);
   vec3 p=position+rise.xyz*t;
   vec4 mvPosition=modelViewMatrix*vec4(p,1.);
   float size=mix(1.,shape.z,t);
   mvPosition.xy+=(uv-.5)*shape.xy*size;
   float fade=smoothstep(.0,.17,t)*(1.-smoothstep(.38,1.,t));
   fade*=smoothstep(1.5,4.+min(12.,shape.x*.36),-mvPosition.z);
   pigment=vec4(tint,fade*shape.w);
   sampleP=vec3(uv,base.w*13.+t*.361);
   gl_Position=projectionMatrix*mvPosition;
   #include <fog_vertex>
  }`,
    fragmentShader: `
  #include <fog_pars_fragment>
  varying vec4 pigment;
  varying vec3 sampleP;
  uniform sampler2D grain;
  float field(vec2 p){return texture2D(grain,p).r;}
  void main(){
   vec2 d=sampleP.xy-.5;
   float r2=dot(d,d);
   if(r2>.25)discard;
   vec2 p=d*.016+sampleP.z;
   float f=.51*field(p)+.26*field(p*2.41)+.15*field(p*5.87)+.08*field(p*14.1);
   float opacity=(1.-smoothstep(.007,.245,r2))*smoothstep(.1,.77,f);
   gl_FragColor=vec4(pigment.rgb*(.7+.67*f),opacity*pigment.a);
   #include <fog_fragment>
   #include <colorspace_fragment>
  }`,
  })
  weather.uniforms.grain = { value: turbulence() }
  weather.uniforms.clock = foliageTime
  return weather
}

export class Drift {
  private data: number[] = []
  private indices: number[] = []
  constructor(private r: () => number) {}
  puff(
    p: Vec,
    travel: Vec,
    dimensions: [number, number],
    duration: number,
    growth: number,
    color: number,
    alpha: number,
    count = 1,
  ) {
    const rgb = new T.Color(color)
    for (let n = 0; n < count; n++) {
      const start = this.data.length / 20
      const phase = this.r(),
        hz = (0.88 + 0.23 * this.r()) / duration
      for (let k = 0; k < 4; k++)
        this.data.push(
          ...p,
          k % 2,
          k >> 1,
          ...travel,
          hz,
          ...dimensions,
          growth,
          alpha,
          0,
          0,
          0,
          phase,
          rgb.r,
          rgb.g,
          rgb.b,
        )
      this.indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
    }
  }
  build(root: T.Object3D) {
    if (!this.indices.length) return
    const g = new T.BufferGeometry()
    const attr = new T.InterleavedBuffer(new Float32Array(this.data), 20)
    g.setIndex(this.indices)
    for (const [name, size, base] of [
      ['position', 3, 0],
      ['uv', 2, 3],
      ['rise', 4, 5],
      ['shape', 4, 9],
      ['base', 4, 13],
      ['tint', 3, 17],
    ] as const) {
      g.setAttribute(name, new T.InterleavedBufferAttribute(attr, size, base))
    }
    const plume = new T.Mesh(g, vapor())
    plume.frustumCulled = false
    plume.renderOrder = 3
    // Thin suspended media is composited once. Dense rock and ice reflect fully.
    plume.layers.set(1)
    root.add(plume)
    return plume
  }
}
