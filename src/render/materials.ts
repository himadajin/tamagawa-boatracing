import * as T from 'three'
import { randomStream } from '../game/math'
import type { Model } from './geometry'
import { twilight } from './city'
import { daylight, projectLight } from './daylight'
import { deck, penumbra } from './spans'

// Each channel has a different physical use: grain, micro-bead height, run-off
// and mottling. Reuse the mipmapped data for metal, glass, nylon and paint.
function finishTexture() {
  const n = 512,
    rand = randomStream(1811),
    bytes = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const p = (y * n + x) * 4
      bytes[p] = rand() * 255
      bytes[p + 2] = 126 + 69 * Math.sin(1.64 * y) * Math.cos(1.5 * x) + 57 * (rand() - 0.5)
      bytes[p + 3] = rand() * 255
    }
  for (let i = 0; i < 4300; i++) {
    const x = rand() * n,
      y = rand() * n,
      r = 0.56 + rand() ** 5 * 3.4
    const length = 1 + rand() ** 8 * 3.1
    for (let j = Math.floor(y - r * length); j <= y + r * length; j++)
      for (let k = Math.floor(x - r); k <= x + r; k++) {
        const d = ((k - x) / r) ** 2 + ((j - y) / (length * r)) ** 2
        if (d > 1) continue
        const p = (((j + n) % n) * n + ((k + n) % n)) * 4 + 1
        bytes[p] = Math.max(bytes[p], Math.sqrt(1 - d) * 255)
      }
  }
  const tex = new T.DataTexture(bytes, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
const coatings = {
  enamel: [0.26, 0.09, 1],
  alloy: [0.29, 0.81, 0.82],
  steel: [0.21, 0.92, 0.87],
  rubber: [0.71, 0.02, 0.54],
  textile: [0.81, 0.01, 0.12],
  visor: [0.086, 0.44, 0.53],
  carbon: [0.36, 0.36, 0.66],
  timber: [0.573, 0.014, 0.84],
  hull: [0.4, 0.14, 0.58],
  cabin: [0.46, 0.109, 0.48],
  freighter: [0.532, 0.174, 0.236],
} as const
export type Coating = keyof typeof coatings
const cache = new Map<Coating, T.MeshStandardMaterial>()
let finish: T.DataTexture
export function surfaceMaterial(name: Coating) {
  const existing = cache.get(name)
  if (existing) return existing
  const mat = makeMaterial(name)
  cache.set(name, mat)
  return mat
}

// The rival fleet shares the same response to light and spray as the
// player's boat. Its packed vertex attributes select each part's finish.
export function fleetMaterial(numbers: T.Texture) {
  return makeMaterial('enamel', numbers)
}

function makeMaterial(name: Coating, numbers?: T.Texture) {
  finish ??= finishTexture()
  const [roughness, metalness, wet] = coatings[name]
  const cloth = name === 'textile',
    carbon = name === 'carbon'
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness, side: T.DoubleSide })
  mat.name = numbers ? 'Racing fleet' : name
  if (numbers) mat.defines = { ...mat.defines, FLEET: 1 }
  if (name === 'cabin') mat.defines = { ...mat.defines, CABIN: 1 }
  if (name === 'freighter') mat.defines = { ...mat.defines, FREIGHTER: 1 }
  mat.envMapIntensity = metalness > 0.5 ? 1.64 : 1.04
  mat.customProgramCacheKey = () => 'finish-v2'
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, daylight)
    shader.uniforms.deck = deck
    if (name === 'cabin') shader.uniforms.twilight = twilight
    if (numbers) shader.uniforms.numbers = { value: numbers }
    shader.uniforms.grain = { value: finish }
    shader.uniforms.marinePaint = { value: name === 'hull' || name === 'freighter' }
    shader.uniforms.clearSight = { value: !!numbers || name === 'hull' || name === 'freighter' }
    shader.uniforms.shield = { value: name === 'visor' }
    shader.uniforms.timber = { value: name === 'timber' }
    shader.uniforms.properties = { value: new T.Vector3(wet, +cloth, +carbon) }
    shader.vertexShader =
      `#ifdef CABIN
      attribute float cabinLight;
      varying float source;
      #endif
      #ifdef FLEET
      attribute vec4 finish,crew;
      varying vec3 stock;
      varying vec2 printAt;
      #endif
      varying vec3 localP,localN,sceneP;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  localP=position; localN=normal;
  #ifdef CABIN
    source=cabinLight;
  #endif
  #ifdef FLEET
    stock=finish.xyz;
    if(finish.w>.75&&crew.w>5.5)vColor.rgb*=vec3(.556,.348,.095);
    else if(finish.w>.25&&finish.w<.75)vColor.rgb*=crew.rgb;
    printAt=uv;
    if(uv.x>=0.&&uv.x<.125)printAt.x+=crew.w*.125;
    // Brace against the roll. The sleeves follow the shoulders, while
    // the hands remain on the throttle and steering wheel.
    float lean=clamp(instanceMatrix[1].x,-.43,.43);
    float shoulder=smoothstep(.584,1.08,position.y);
    transformed.x+=.162*lean*shoulder;
    transformed.y-=.053*abs(lean)*shoulder;
  #endif
  vec4 point=vec4(transformed,1.);
  #ifdef USE_INSTANCING
  point=instanceMatrix*point;
  #endif
  sceneP=(modelMatrix*point).xyz;`,
      )
    shader.fragmentShader =
      projectLight +
      penumbra +
      `\n#ifdef CABIN
        varying float source;
        uniform float twilight;
      #endif
      #ifdef FLEET
        varying vec3 stock;
        varying vec2 printAt;
        uniform sampler2D numbers;
      #endif
      ` +
      '\nvarying vec3 localP,localN,sceneP; uniform vec3 properties; uniform bool marinePaint,shield,timber,clearSight; uniform sampler2D grain;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  #ifdef FLEET
    if(printAt.x>=0.){
      vec4 ink=texture2D(numbers,printAt);
      if(ink.a<.27)discard;
      diffuseColor.rgb=ink.rgb;
    }
    float nylon=step(.75,stock.z);
    vec3 surface=vec3(.88-.77*nylon,nylon,0.);
    bool isShield=stock.z>.25&&stock.z<.75;
  #else
    vec3 surface=properties;
    bool isShield=shield;
  #endif
  vec3 weights=pow(abs(normalize(localN)),vec3(5.));
  weights/=max(.0001,dot(weights,vec3(1.)));
  vec3 p=localP*2.27;
  vec4 finishSample=texture2D(grain,p.yz)*weights.x+texture2D(grain,p.xz)*weights.y+texture2D(grain,p.xy)*weights.z;
  float weather=texture2D(grain,(p.xy+p.zy*.41)*.042).a;
  float drops=finishSample.g*surface.x;
  float weave=finishSample.b-.5;
  diffuseColor.rgb*=.953+.068*weather+.043*(finishSample.r-.5)+weave*(surface.y*.42+surface.z*.62);
  diffuseColor.rgb*=1.-.131*drops;
  #ifdef USE_INSTANCING
  if(timber){
     float across=atan(localP.y-.12,localP.z);
     float twist=across+.12*sin(2.5*localP.x+1.5*across);
     vec2 fiber=vec2(.008*localP.x,.159*twist);
     float growth=texture2D(grain,fiber).a;
     float fissure=texture2D(grain,fiber*.37+.0018*growth).a;
     diffuseColor.rgb*=.33+.86*fissure+.45*growth;
     float wet=1.-smoothstep(-.06,.124,localP.y+.091*fissure);
     diffuseColor.rgb*=1.-.35*wet;
     drops+=.82*wet;
  }
  #endif
  #if defined( USE_INSTANCING ) || defined( FREIGHTER )
  if(marinePaint){
    // Mill scale, salt bloom, seams and rust below rain paths. This is in
    // object space, so the broken paint stays on a plate as a hull rolls.
    vec2 abaft=vec2(abs(localN.z)>.55?localP.x:localP.z,localP.y);
    #ifdef FREIGHTER
    vec2 sheet=abaft*vec2(.124,.463);
    #else
    vec2 sheet=abaft*vec2(.625,1.37);
    #endif
    float blemish=texture2D(grain,sheet*.004+localP.zx*.000041).a;
    float wear=texture2D(grain,abaft*vec2(.032,.0031)).a;
    float rivulet=texture2D(grain,abaft*vec2(.084,.0039)).a;
    float streak=smoothstep(.52,.96,wear*.56+.27*rivulet+.33*blemish);
    float waterline=1.-smoothstep(-.31,.85,localP.y-.22*blemish);
    vec2 edge=abs(fract(sheet)-.5);
    vec2 w=min(vec2(.19),.006+fwidth(sheet));
    vec2 seam=smoothstep(vec2(.491)-w,vec2(.491)+w,edge);
    #ifdef FREIGHTER
    float mask=(1.-smoothstep(91.,361.,vViewPosition.z))*(1.-abs(localN.y));
    // The longitudinal folds of the outermost container skins have a
    // 0.3 m pitch. Band-limit them beyond the separating power of the lens.
    if(abs(localN.x)>.89&&abs(localP.x)>9.5&&localP.y>5.64&&localP.z<46.){
       float pitch=localP.z/.304;
       float band=1.-smoothstep(.14,.86,fwidth(pitch));
       diffuseColor.rgb*=.928+.107*band*sin(6.283185*pitch);
    }
    #else
    float mask=(1.-smoothstep(13.,57.,vViewPosition.z))*(1.-abs(localN.y));
    #endif
    float speckle=.77+.21*blemish+.21*wear-.27*streak-.112*max(seam.x,seam.y);
    vec3 paint=diffuseColor.rgb*speckle;
    paint=mix(paint,vec3(.085,.042,.021),streak*streak*.48);
    paint=mix(paint,vec3(.132,.157,.139),waterline*(.23+.29*rivulet));
    diffuseColor.rgb=mix(diffuseColor.rgb,paint,mask);
    drops+=waterline*.23;
  }
  if(clearSight){
    // Retain a clear line between camera and transom in close chain reactions.
    // The intact vessel ahead is always fully opaque.
    float along=sceneP.z;
    if(along>.36){
      float cover=smoothstep(.36,2.47,along)*(1.-smoothstep(.52,1.31,abs(sceneP.x-cameraPosition.x)));
      float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(cover>dither)discard;
    }
  }
  #endif`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
    #ifdef FLEET
    roughnessFactor=stock.x;
    #endif
    roughnessFactor=clamp(roughnessFactor+.1*(weather-.5)+.14*(finishSample.r-.5)-drops*.44,.055,1.);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
    #ifdef FLEET
    metalnessFactor=stock.y;
    #endif`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
    float bump=drops*.268+surface.y*weave*.17+finishSample.r*.026;
    if(isShield)bump*=.37;
    normal=normalize(normal+vec3(dFdx(bump),dFdy(bump),0.));`,
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
    vec2 transmittance=overhead(sceneP);
    float sunlight=shadeAt(sceneP,vec3(0.,1.,0.));
    transmittance.y=min(sunlight,transmittance.y);
    transmittance.x*=.87+.13*sunlight;
    reflectedLight.directDiffuse*=transmittance.y;
    reflectedLight.directSpecular*=transmittance.y;
    reflectedLight.indirectDiffuse*=transmittance.x;
    reflectedLight.indirectSpecular*=transmittance.x;
    if(isShield){
      // Neutral smoke behind a reflective film. Replace the diffuse
      // paint lobe with a separate, sharp return from the outer laminate.
      #ifdef USE_ENVMAP
      vec3 view=normalize(vViewPosition);
      float glancing=pow(1.-clamp(dot(normal,view),0.,1.),5.);
      vec3 film=mix(vec3(.409,.447,.468),vec3(.91),glancing);
      reflectedLight.indirectSpecular=getIBLRadiance(view,normal,.062+drops*.067)*film*transmittance.x;
      #endif
      reflectedLight.indirectDiffuse*=.13;
      reflectedLight.directDiffuse*=.28;
    }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    #ifdef CABIN
    float level=smoothstep(.12,.91,twilight);
    vec3 warm=vec3(1.,.529,.204);
    float side=step(1.18,abs(localP.x));
    float across=mix(localP.x,localP.z,side);
    if(source>1.5){
      float fold=1.+.105*cos(263.*localP.y)*(1.-smoothstep(.006,.024,fwidth(localP.y)));
      float core=exp(-110.*pow(abs(localP.y-mix(2.49,2.44,side)),2.));
      vec3 paper=mix(vec3(1.,.167,.041),warm,smoothstep(.081,.53,vColor.g));
      outgoingLight+=paper*fold*(.42+1.22*core)*level;
    }else if(source>.5){
      // Shoji diffuse the light across half-open rooms. Low-intensity
      // shadows beneath the window line break up the otherwise even panels.
      float alcove=.5+.5*cos(4.73*across+1.34*sin(3.7*across));
      float wash=.39+.61*exp(-3.5*(localP.y-2.17)*(localP.y-2.17));
      float high=smoothstep(1.78,2.31,localP.y);
      outgoingLight+=level*warm*(.12+.127*alcove+.154*high)*wash;
    }else{
      float gap=abs(localP.y-2.31)+max(0.,localP.z-4.76);
      float roof=clamp(.29-localN.y,.0,1.);
      outgoingLight+=level*warm*exp(-gap*1.12)*(.045+.23*roof)*(.11+diffuseColor.rgb);
    }
    #endif
    float fresnelEdge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    float skyWeight=smoothstep(-.24,.87,dot(normal,normalize(vec3(-.63,.9,-.14))));
    outgoingLight+=vec3(.82,.89,.95)*fresnelEdge*skyWeight*(.13+.16*surface.y)*clamp(dot(reflectedLight.indirectDiffuse,vec3(.6)),.04,1.);
    #include <opaque_fragment>`,
        )
  }
  return mat
}
export function finishModel(model: Model, parent: T.Object3D, coating: Coating) {
  const mesh: T.Mesh | undefined = model.mesh(parent)
  if (mesh) mesh.material = surfaceMaterial(coating)
  return mesh
}

// White vinyl is not a light source. Keep the route's lights, contact
// shadows and wet specular response continuous across painted graphics.
const vinyl = new WeakMap<T.Texture, T.MeshStandardMaterial>()
export function applyDecals(root: T.Object3D) {
  root.traverse((object) => {
    if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshBasicMaterial)) return
    const map = object.material.map
    if (!map) return
    let mat = vinyl.get(map)
    if (!mat) {
      const enamel = surfaceMaterial('enamel')
      mat = enamel.clone()
      mat.vertexColors = false
      mat.map = map
      mat.alphaTest = 0.23
      mat.polygonOffset = true
      mat.polygonOffsetFactor = -1
      mat.name = 'vinyl'
      mat.roughness = 0.41
      mat.onBeforeCompile = enamel.onBeforeCompile
      mat.customProgramCacheKey = enamel.customProgramCacheKey
      vinyl.set(map, mat)
    }
    object.material = mat
    object.receiveShadow = true
  })
}
