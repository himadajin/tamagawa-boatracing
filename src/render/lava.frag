// Rafts of slowly moving basalt. f2-f1 gives a thin cooling fracture. A second
// coordinate field wrinkles the skin as it folds against a neighbouring raft.
uniform float lava;
uniform sampler2D crust;
float fracture(vec2 p){
  vec2 id=floor(p);
  vec2 s=fract(p);
  vec2 f=vec2(8.);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 g=vec2(float(i),float(j));
    vec2 seed=textureLod(ripple,(mod(id+g,256.)+.5)/256.,.0).ba;
    vec2 v=g+.052+.89*seed-s;
    float d=dot(v,v);
    f=vec2(min(f.x,d),min(f.y,max(f.x,d)));
  }
  return sqrt(f.y)-sqrt(f.x);
}
vec3 caldera(vec2 p,float wash,float ao,vec3 reflection,float fresnel,float distanceToEye){
  p.y+=time*.34;
  vec4 a=texture2D(ripple,p*.018+time*.00087);
  vec4 b=texture2D(ripple,p*.053+time*vec2(.0006,-.0011));
  vec4 fold=texture2D(ripple,p*vec2(.22,.59)+a.bb*.57+b.rr*.025);
  vec4 clast=texture2D(ripple,p*.93+fold.rg*.062);
  float ash=textureSize(crust,0).x>1?texture2D(crust,p*vec2(.27,.376)+.096*a.bg).g:.321+.297*fold.b;
  float crustHeight=clamp((ash-.28)*2.37,.0,1.);
  float vesicles=sin(p.x*9.61+p.y*3.+fold.b*16.9+b.b*53.);
  float solid=.37*clast.b+.21*fold.b+.23*crustHeight+.19*b.b;
  vec2 advect=p*vec2(.318,.129)+.63*(a.bb-.5)+.21*(b.bg-.5)+.12*(fold.br-.5)+.106*(ash-.4);
  float gap=fracture(advect);
  float rind=fold.b*.67+clast.b*.33;
  float seam=abs(.53-b.b+.25*(rind-.5)+.13*(crustHeight-.53));
  float breaking=clamp(wash*(.03+.76*solid),0.,.88);
  float opening=.007+.026*smoothstep(.17,.82,a.b)+.09*(rind-.5);
  float width=max(.016,min(.096,.53*fwidth(gap)));
  float hot=(1.-smoothstep(opening-width,opening+width,gap))*(.3+.64*b.b)*(.216+.95*smoothstep(.13,.77,a.b));
  hot+=.276*exp(-gap*22.)+.47*exp(-seam*82.)*(.41+.84*crustHeight);
  hot+=breaking*(.32+.79*clast.b)+.61*smoothstep(.73,1.,solid+.21*a.b);
  float heat=clamp(hot+.236*solid,0.,1.26);
  // Thermal emission falls sharply with the insulating skin's thickness.
  vec3 magma=vec3(1.91,.168,.017)*heat*heat*heat+vec3(.61,.527,.056)*pow(heat,8.);
  float ropes=.5+.5*sin(p.y*43.+a.b*94.+b.b*28.+12.*rind);
  float mineral=.19+.39*rind+fold.y*.31+.17*ropes+.77*crustHeight+.11*vesicles;
  vec3 basalt=vec3(.024,.023,.026)*mineral*mineral;
  basalt*=.51+.62*clast.r;
  basalt+=reflection*(.059+.273*fresnel)*(.47+.9*rind);
  vec3 result=basalt*ao+magma*(.153+.847*ao);
  return mix(result,vec3(.18,.04,.01),smoothstep(83.,351.,distanceToEye)*.57);
}
