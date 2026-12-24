import * as T from 'three'

// A second, stable shadow frustum for the actual shore. We only rasterize
// opaque land, piers and buildings. The boat retains its own 7 m close cascade.
const surface = { value: null as T.DepthTexture | null }
const projection = { value: new T.Matrix4() }
const texel = { value: 0 }
export const daylight = { landDepth: surface, landProjection: projection, shadowTexel: texel }
export const projectLight = `
 uniform sampler2D landDepth;
 uniform mat4 landProjection;
 uniform float shadowTexel;
 float shadeAt(vec3 p,vec3 axis){
   if(shadowTexel==0.)return 1.;
   float scale=shadowTexel*154.;
   vec3 q=(landProjection*vec4(p+axis*(1.76*scale),1.)).xyz;
   vec2 d=abs(q.xy);
   float border=1.-smoothstep(.81,1.,max(d.x,d.y));
   if(border<=.0||abs(q.z)>1.)return 1.;
   q=.5+.5*q;
   float delta=(.075+scale*.75)/780.;
   vec2 uv=q.xy/shadowTexel-.5;
   vec2 t=fract(uv);
   vec2 base=(floor(uv)+.5)*shadowTexel;
   vec3 o=vec3(0.,shadowTexel,0.);
   vec4 depth=vec4(texture2D(landDepth,base).r,texture2D(landDepth,base+o.yx).r,
                   texture2D(landDepth,base+o.xy).r,texture2D(landDepth,base+o.yy).r);
   vec4 hit=smoothstep(vec4(q.z-3.*delta),vec4(q.z-delta),depth);
   float visibility=mix(mix(hit.x,hit.y,t.x),mix(hit.z,hit.w,t.x),t.y);
   return mix(1.,visibility,.9*border);
 }`
// Water-level humidity has finite vertical extent. Use an asymptotic
// optical depth at distance so a tall ridge remains legible through haze.
export const aerial = (factor = '1.', stratified = false) => `
 #ifdef USE_FOG
    float path=max(.0,vFogDepth)*fogDensity;
    ${
      stratified
        ? `
    // Below the inversion, most sea spray hangs within a few dozen metres
    // of the surface. Integrate an exponential density along the view ray.
    float altitude=max(.001,shadowPoint.y/28.);
    float humidity=(1.-exp(-altitude))/altitude;
    path*=.35+.65*humidity;
    `
        : ''
    }
    float opticalDepth=path*path/(1.+.354*path*path);
    float visibility=exp(-opticalDepth);
    gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb,visibility*${factor});
 #endif`
export function receiveLight(m: T.Material, tag: string) {
  const prep = m.onBeforeCompile
  m.customProgramCacheKey = () => 'daylight-' + tag
  m.onBeforeCompile = function (s, r) {
    prep.call(this, s, r)
    Object.assign(s.uniforms, daylight)
    s.vertexShader =
      'varying vec3 shadowPoint,shadowAxis;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    vec4 localShadow=vec4(position,1.);
    #ifdef USE_INSTANCING
    localShadow=instanceMatrix*localShadow;
    #endif
    shadowPoint=(modelMatrix*localShadow).xyz;
    shadowAxis=normalize(mat3(modelMatrix)*normal);`,
      )
    s.fragmentShader =
      projectLight +
      '\nvarying vec3 shadowPoint,shadowAxis;\n' +
      s.fragmentShader
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
      vec3 wsNormal=gl_FrontFacing?shadowAxis:-shadowAxis;
      float shoreVisibility=shadeAt(shadowPoint,wsNormal);
      reflectedLight.directDiffuse*=shoreVisibility;
      reflectedLight.indirectDiffuse*=.77+.23*shoreVisibility;
    `,
        )
        .replace('#include <fog_fragment>', aerial('1.', tag === 'stone'))
  }
}

export class Daylight {
  private map = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
    format: T.RedFormat,
    generateMipmaps: false,
  })
  private camera = new T.OrthographicCamera(-74, 74, 89, -89, 1, 781)
  private depth = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false })
  private look = new T.Vector3()
  private savedSun = new T.Vector3()
  private staticProjection = new T.Matrix4()
  private shift = new T.Matrix4()
  private last = NaN
  private size = 0
  constructor() {
    this.camera.layers.set(3)
  }
  resize(size: number) {
    if (size === this.size) return
    this.size = size
    this.release()
    if (size) this.map.setSize(size, size)
  }
  release() {
    this.last = NaN
    this.map.dispose()
    surface.value = null
    texel.value = 0
  }
  render(renderer: T.WebGLRenderer, scene: T.Scene, flow: number, sun: T.Vector3) {
    if (!this.size) return
    if (!Number.isFinite(this.last) || Math.abs(flow - this.last) > 17 || this.savedSun.dot(sun) < 0.998) {
      const cam = this.camera
      this.look.set(0, 14, -48)
      cam.position.copy(this.look).addScaledVector(sun, 520)
      cam.lookAt(this.look)
      cam.updateMatrixWorld()
      this.staticProjection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      this.savedSun.copy(sun)
      const original = scene.overrideMaterial
      scene.overrideMaterial = this.depth
      renderer.setRenderTarget(this.map)
      renderer.render(scene, cam)
      scene.overrideMaterial = original
      surface.value = this.map.depthTexture
      texel.value = 1 / this.size
      this.last = flow
    }
    // The render origin follows the boat. Translate receivers back to the
    // previous sampling point so the shadows stay locked to their casters.
    this.shift.makeTranslation(0, 0, this.last - flow)
    projection.value.multiplyMatrices(this.staticProjection, this.shift)
  }
}
