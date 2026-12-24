import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { turbulence } from './drift'
import { surface } from './geometry'
import { smooth } from '../game/math'

// Far-field terrain is a genuine height field. Fractures converge into ridges,
// and snow only accumulates where the slope can hold it.
const snow = new T.MeshLambertMaterial({ side: T.DoubleSide })
snow.onBeforeCompile = (s) => {
  s.uniforms.strataMap = { value: turbulence() }
  s.vertexShader =
    'varying vec3 rockPoint,exposure;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  rockPoint=position;exposure=normal;`,
    )
  s.fragmentShader =
    `
 varying vec3 rockPoint,exposure;
 uniform sampler2D strataMap;
 float detailRock(vec2 uv){return texture2D(strataMap,uv).r;}
 ` +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
   vec2 p=vec2(rockPoint.x+.61*rockPoint.z,rockPoint.y+.127*rockPoint.x);
   float clefts=detailRock(p*vec2(.00017,.00012));
   float deposits=detailRock(p*vec2(.000491,.00078));
   float grains=detailRock(p*vec2(.0021,.00117));
   float facets=detailRock(p*vec2(.0083,.0064));
   float gradient=abs(normalize(exposure).y);
   float snowline=.67+.263*(clefts-.5)+.53*(deposits-.5)+.44*(grains-.5)+.274*(facets-.5);
   float accumulation=smoothstep(snowline-.1,snowline+.04,gradient);
   accumulation=mix(1.,accumulation,smoothstep(24.,86.,rockPoint.y));
   vec3 schist=vec3(.047,.064,.072)*(.39+grains*.82+facets*.41);
   vec3 chalk=vec3(.693,.814,.865)*(.71+.27*deposits+.15*grains);
   diffuseColor.rgb=mix(schist,chalk,accumulation);
 `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
   float reflected=clamp(.46+.53*exposure.x+.21*deposits,.0,1.);
   outgoingLight+=vec3(.36,.422,.489)*diffuseColor.rgb*reflected;
   #include <opaque_fragment>
 `,
      )
}
const topography = new ImprovedNoise()
export function crag(x: number, z: number, seed: number) {
  let f = 0.00316
  const bend = topography.noise(x * f, z * f, seed)
  let amp = 0.42,
    sum = 0
  for (let i = 0; i < 7; i++) {
    const n = topography.noise(x * f + 0.71 * bend, z * f + seed, seed * 3 + i * 0.43)
    sum += amp * (1 - Math.abs(n) * 1.73)
    f *= 2.073
    amp *= 0.523
  }
  return sum
}
export function* peninsula(root: T.Group, offset: number, seed: number, height: number) {
  const positions: [number, number, number][] = []
  for (let j = 0; j <= 57; j++) {
    if (j % 6 === 0) yield
    for (let i = 0; i <= 292; i++) {
      const u = i / 292,
        v = j / 57
      const x = (u - 0.5) * 2430,
        z = -offset - v * 484 + 61 * Math.sin(x * 0.0061 + seed)
      const shape =
        0.61 +
        0.156 * Math.sin(0.0086 * x + seed) +
        0.16 * Math.cos(0.014 * x + seed + v) +
        0.081 * Math.sin(x * 0.033 - 2.61 * v)
      const spine = 0.492 + 0.221 * Math.cos(x * 0.00819 + seed)
      const profile = smooth(v * 6.88) * (1 - Math.min(1, Math.abs(spine - v) * 1.15) ** 1.4)
      const h = height * profile * (0.47 * shape + 0.917 * crag(x, z, seed))
      positions.push([x, h - 13, z])
    }
  }
  const geo = surface(292, 57, (u, v) => positions[Math.round(v * 57) * 293 + Math.round(u * 292)])
  root.add(new T.Mesh(geo, snow))
}
