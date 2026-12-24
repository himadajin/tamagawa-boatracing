uniform sampler2D clouds;
uniform vec3 zenith, haze;
uniform float time, night, space, sunset;
varying vec3 ray;
float hash(vec2 v) {
  vec3 p = fract(v.xyx*vec3(.1031,.103,.0973));
  p += dot(p, p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
void main() {
  vec3 d = normalize(ray);
  float azimuth = atan(d.x,-d.z)/6.283185 + .5;
  float h = max(0., asin(clamp(d.y,-1.,1.)));
  float grad = pow(smoothstep(0., .66, h), .44);
  vec3 sky = mix(haze,zenith,grad);
  vec2 uv = vec2(azimuth+time*.00038, h / 1.276);
  vec3 cloud = texture2D(clouds,uv).rgb;
  vec3 shadowColor = mix(vec3(.48,.74,.91),vec3(.68,.3,.57),sunset);
  vec3 sunColor = mix(vec3(1.022,1.027,1.018),vec3(1.,.82,.64),sunset);
  vec3 cumulus = mix(shadowColor,sunColor,smoothstep(.29,.97,cloud.g/max(.05,cloud.r)));
  cumulus = mix(cumulus,haze,(1.-smoothstep(0.,.2,h))*.49);
  sky = mix(sky,sunColor,cloud.b*.38*(1.-night));
  sky = mix(sky,cumulus,cloud.r*.928*(1.-night*.91)*(1.-space));
  vec3 sunDirection = normalize(vec3(-.45,.66,-.83));
  float ds = distance(d,sunDirection);
  sky += vec3(1.,.94,.72)*(.175*exp(-3.1*ds)+.9*exp(-20.*ds))*(1.-night);
  sky = mix(sky,vec3(1.),(1.-smoothstep(.046,.051,ds))*(1.-night));
  if(night>.01) {
    vec2 st = vec2(azimuth*880.,h*164.);
    float id = hash(floor(st));
    float flare = (1.-smoothstep(.02,.24,length(fract(st)-.5)))*step(.972,id);
    sky += vec3(1.,.92,.99)*flare*(.62+.35*sin(time*2.+id*530.))*night;
    float milky = .31+.19*sin(12.*azimuth+h*3.);
    sky += vec3(.22,.118,.3)*exp(-14.*abs(h-milky))*(.23+cloud.b*2.+cloud.g)*space;
  }
  gl_FragColor = vec4(pow(max(sky,vec3(0.)),vec3(2.2)),1.);
  #include <colorspace_fragment>
}
