uniform mat4 mirrorVP;
uniform float time, flow, wave, power, crest, boatX, jump, cruise;
varying vec3 wp;
varying vec4 clip;
void main(){
  wp=(modelMatrix*vec4(position,1.)).xyz;
  float z=wp.z-flow;
  float near=1.-smoothstep(4.,37.,length(wp.xz-cameraPosition.xz));
  float y=sin(z*1.65+wp.x*1.3+time*1.7)*.036+sin(z*2.7-wp.x*.76-time*2.57)*.019;
  y+=sin(z*.64+wp.x*.42+time*.97)*.057;
  wp.y+=wave*(y*near+.061*sin(z*.4+time+wp.x*.21)*(1.-near));
  // A breaking swell lifts the sea, the boats, and the chase camera together.
  float d=crest+wp.z;
  wp.y+=(1.98+.25*sin(wp.x*.46))*smoothstep(-9.,0.,d)*(1.-smoothstep(0.,20.,d));
  float wake=abs(wp.x-boatX)-1.1-max(wp.z,0.)*.46;
  wp.y+=.46*smoothstep(.64,1.,power)*cruise*(1.-smoothstep(.0,.82,abs(wake)))
     *smoothstep(-.32,2.,wp.z)*(1.-smoothstep(4.,12.,wp.z))*(1.-smoothstep(.05,1.1,jump));
  clip=mirrorVP*vec4(wp,1.);
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}
