uniform vec4 transit;
uniform mat4 mirrorVP;
uniform float time,flow,wind,crest,boatX,jump,cruise,slip;
uniform vec4 hulls[8],waves[8];
uniform vec2 brink,gap;
uniform int hullCount,hitCount;
uniform vec2 keels[8];
uniform vec4 impacts[5];
varying vec3 wp;
varying vec4 clip, projected;
varying vec2 swell;
void main(){
 wp=(modelMatrix*vec4(position,1.)).xyz;
 float x=wp.x;
 float far=1.-smoothstep(42.,260.,abs(wp.z));
 float near=1.-smoothstep(18.,81.,abs(wp.z));
 swell=vec2(.0);
 for(int i=0;i<8;i++){
    vec4 w=waves[i];
    float phase=dot(w.xy,wp.xz)+w.w;
    float height=w.z*(i<4?far:near);
    wp.y+=height*sin(phase);
    swell+=height*w.xy*cos(phase);
 }
 float bend=sin(x*.153)*1.15+sin(x*.61)*.49+smoothstep(15.,80.,abs(x))*15.*sin(x*.092);
 float d=crest+wp.z+bend;
 float bar=(1.98+.25*sin(wp.x*.46))*(1.-smoothstep(22.,89.,abs(x)));
 float crestShape=smoothstep(-9.,0.,d)*(1.-smoothstep(0.,20.,d));
 wp.y+=bar*crestShape;
 float climb=clamp((d+9.)/9.,0.,1.),recede=clamp(d/20.,0.,1.);
 float slope=bar*(.66667*climb*(1.-climb)-.3*recede*(1.-recede));
 swell+=vec2(slope*(.176*cos(x*.153)+.299*cos(x*.61))+.115*cos(x*.46)*crestShape,slope);
 float aft=wp.z;
 float dx=abs(x-boatX-followPath(aft))-.58-max(aft,0.)*.27;
 wp.y+=.123*cruise*(1.-smoothstep(.0,.42,abs(dx)))*smoothstep(-.64,1.5,aft)
       *(1.-smoothstep(3.,11.,aft))*(1.-smoothstep(.05,1.,jump));
 for(int i=1;i<8;i++){
   if(i>=hullCount)break;
   vec4 ship=hulls[i];
   float along=wp.z-ship.y;
   float wakeZ=along-max(.0,.93*keels[i].x-1.46);
   if(wakeZ<0.||wakeZ>42.)continue;
   float across=x-ship.x-crossing(keels[i],path[i],along);
   float edge=abs(across)-ship.z*.88-wakeZ*.214;
   float flank=sqrt(edge*edge+.015625);
   float amp=.146*ship.w*smoothstep(0.,2.4,wakeZ)*exp(-wakeZ*.076-1.58*(flank-.125));
   wp.y+=amp*cos(4.6*edge);
   swell-=vec2(sign(across),-.214)*amp*(4.6*sin(4.6*edge)+1.58*edge/flank*cos(4.6*edge));
 }
 if(transit.w!=0.){
   vec2 offset=wp.xz-transit.xy;
   float behind=dot(offset,transit.zw)-74.;
   float lateral=dot(offset,vec2(transit.w,-transit.z));
   float edge=abs(lateral)-9.65-behind*.35355339;
   if(behind>0.&&behind<285.&&abs(edge)<42.){
     float amp=.238*smoothstep(.0,9.,behind)*exp(-behind*.0101-.197*abs(edge))*(1.-smoothstep(197.,285.,behind));
     wp.y+=amp*cos(1.24*edge);
     vec2 gradient=sign(lateral)*vec2(transit.w,-transit.z)-.35355339*transit.zw;
     swell-=gradient*amp*(1.24*sin(1.24*edge)+.197*sign(edge)*cos(1.24*edge));
   }
 }
 for(int i=0;i<5;i++){
   if(i>=hitCount)break;
   vec4 hit=impacts[i];
   vec2 offset=wp.xz-hit.xy;
   float dist=length(offset);
   float r=dist-hit.z;
   float amp=.19*hit.w*exp(-2.55*abs(r));
   wp.y+=amp*cos(4.2*r);
   swell-=offset/max(.01,dist)*amp*(4.2*sin(4.2*r)+sign(r)*2.55*cos(4.2*r));
 }
 if(brink.x<9000.){
   float dst=-brink.x-wp.z;
   float table=brink.y+57.*(1.-smoothstep(0.,23.,dst));
   wp.y+=table;
   swell.y+=3.4*smoothstep(.0,11.,dst)*(1.-smoothstep(11.,23.,dst));
 }
 // The sheet curves down over both rims before it breaks up.
 float ahead=-wp.z;
 float lip=max(0.,ahead-gap.x+2.)*step(ahead,gap.y-9.)+max(0.,gap.y+3.-ahead)*step(gap.x+9.,ahead);
 wp.y-=.16*lip*lip;
 clip=mirrorVP*vec4(wp,1.);
 projected=projectionMatrix*viewMatrix*vec4(wp,1.);
 gl_Position=projected;
}
