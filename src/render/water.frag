uniform vec4 transit;
uniform vec2 survey;
uniform sampler2D bankSurvey,mirrorTex,ripple,beneath,bedDepth,film;
uniform vec3 through;
uniform float transmission;
uniform bool scatterAir;
varying vec4 projected;
uniform vec3 shallow,deep,horizon,solar,lightColor;
uniform float time,flow,wind,crest,cruise,boatX,slip,jump,illumination,extinction,space,storm,discharge;
uniform vec4 hulls[8];
uniform vec2 brink,gap;
uniform int hullCount,hitCount;
uniform vec2 keels[8];
uniform vec4 impacts[5],dive;
varying vec3 wp;
varying vec4 clip;
varying vec2 swell;

// LAVA
void main(){
 float tear=2.6*texture2D(ripple,vec2(wp.x,wp.z-flow)*.043).b+1.3*texture2D(ripple,vec2(wp.x,wp.z-flow)*.17).b;
 if(-wp.z>gap.x+tear&&-wp.z<gap.y-tear)discard;
 vec3 eye=cameraPosition-wp;
 float dist=length(eye);
 vec3 view=eye/dist;
 vec2 p=wp.xz-vec2(0.,flow);
 float t=time;
 // Counter-propagating capillary bands with independent bearings.
 // The long current bends the texture coordinates to break up tiling in
 // the large footprint visible above an open swell or a waterfall.
 vec2 current=texture2D(ripple,p*vec2(.0087,.0053)+t*vec2(.0017,-.002)).bg-.5;
 vec2 uv=mat2(.977,-.213,.213,.977)*p;
 vec4 a=texture2D(ripple,vec2(.062,.143)*uv+vec2(.008,-.016)*t+vec2(.174,.146)*current);
 vec2 back=mat2(.877,.48,-.48,.877)*p;
 vec4 b=texture2D(ripple,back*vec2(.157,.372)+vec2(-.021,.032)*t+.061*a.rg+.23*current);
 vec4 c=texture2D(ripple,mat2(.441,-.416,.416,.441)*p-vec2(.038,.077)*t+.083*b.rg+.33*current.yx);
 vec4 fine=texture2D(ripple,mat2(1.764,.42,-.42,1.764)*p+t*.134+.058*c.rg);
 float textureWave=(a.b+.7*b.b+.3*c.b)*.5;
 // High viewpoints resolve much larger areas of white water. This field
 // is sampled at 1.4 m, 47 cm and 14 cm; its tiling is wider than the gorge.
 float fromAbove=smoothstep(7.,28.,eye.y);
 if(fromAbove>.0){
   vec2 world=wp.xz-vec2(0.,flow)+vec2(.02,-.18)*t;
   vec2 curl=vec2(texture2D(ripple,world*.0014).a,texture2D(ripple,world*.00156+.34).a);
   vec2 local=world+(curl-.5)*1.63;
   float cloud=texture2D(ripple,local*.002691).a;
   float front=texture2D(ripple,local*.008231+t*.0007).a;
   float rime=texture2D(ripple,world*.02718+t*.00144+curl*.063).a;
   a.b=mix(a.b,.6*cloud+.4*front,fromAbove);
   b.b=mix(b.b,.44*cloud+.56*rime,fromAbove);
   c.b=mix(c.b,.7*front+.3*rime,fromAbove);
   fine.b=mix(fine.b,rime,fromAbove);
 }
 vec2 slopes=mat2(.977,.213,-.213,.977)*(a.xy-.5)*.71+mat2(.877,-.48,.48,.877)*(b.xy-.5)*.49
    +mat2(.729,.685,-.685,.729)*(c.xy-.5)*.28+(fine.xy-.5)*.16;
 slopes*=vec2(.77,1.02)*(.62+.69*wind);
 slopes-=swell;
 float foam=0., occlusion=1.;
 float rough=c.b*.48+b.b*.29+fine.b*.23;
 if(transit.w!=0.){
    vec2 offset=wp.xz-transit.xy;
    float along=dot(offset,transit.zw);
    float side=dot(offset,vec2(transit.w,-transit.z));
    float shoulder=abs(side);
    float beam=13.4*(1.-smoothstep(53.,86.,-along))*(1.-.74*smoothstep(61.,84.,along));
    float body=smoothstep(-87.,-81.,along)*(1.-smoothstep(79.,87.,along));
    float shadow=1.-smoothstep(.0,6.91,shoulder-beam);
    occlusion*=1.-.78*body*shadow;
    float wet=shoulder-beam+1.36*(rough-.5);
    float fringe=body*exp(-abs(wet)*1.17);
    float source=max(.0,along-73.);
    float wake=shoulder-9.65-source*.35355339+1.14*(a.b-.5);
    float surge=smoothstep(0.,8.,source)*exp(-source*.015)*(1.-smoothstep(94.,207.,source));
    float offsetWash=shoulder+3.29*(textureWave-.46);
    float stern=(1.-smoothstep(1.46,9.13+source*.051,offsetWash))*exp(-.011*source)*smoothstep(69.,84.,along);
    float roll=surge*exp(-.401*abs(wake));
    foam+=.86*fringe+.77*roll+.96*stern;
    slopes+=vec2(sign(side),-.31)*(.036*fringe+.38*roll)*sin(2.43*wake+3.11*textureWave);
    slopes+=vec2(c.b-.5,a.a-.5)*(.87*stern+.334*fringe);
 }
 for(int i=0;i<8;i++){
   if(i>=hullCount)break;
   vec4 boat=hulls[i];
   vec2 pos=wp.xz-boat.xy;
   float w=boat.z;
   float halfLength=keels[i].x;
   float z=pos.y;
   if(z< -halfLength-1.||z>52.)continue;
   pos.x-=i==0 ? followPath(z) : crossing(keels[i],path[i],z);
   if(abs(pos.x)>w*2.1+max(z,0.)*.68)continue;
   float strength=boat.w;
   float x=pos.x;
   float depth=abs(x);
   float radius=length(vec2(x/w,z/halfLength));
   occlusion*=.26+.74*smoothstep(.51,1.63,radius);
   if (i==0) {
     float idle=abs(radius-.93+.088*sin(time*2.1+pos.y*2.7)+.38*(textureWave-.5));
     slopes+=vec2(sign(x),-.14)*cos(28.*idle+time*1.83)*exp(-idle*3.)*.117;
     occlusion*=.39+.61*smoothstep(.73,1.21,radius);
     foam=max(foam,.21*(1.-smoothstep(.0,.12,idle))*smoothstep(.56,.82,rough));
   }else{
     float bowShape=1.-.75*(1.-smoothstep(-halfLength,-.36*halfLength,z));
     float contact=abs(depth-w*bowShape+.18*(textureWave-.5));
     float hullBand=smoothstep(-halfLength-.14,-halfLength+.09,z)*(1.-smoothstep(.64*halfLength,halfLength+.3,z));
     foam=max(foam,.79*strength*hullBand*exp(-contact*5.)*(.48+rough));
     slopes+=vec2(sign(x),-.29)*.165*strength*hullBand*exp(-contact*2.1)*sin(contact*9.+time*3.2);
   }
   if(w>1.1&&i>0){
     float behind=z-halfLength;
     float aftGate=smoothstep(-.66,.15,behind);
     float shadowWidth=w*(.964-.16*smoothstep(.72*halfLength,halfLength,z));
     // Near the transom the elliptical keel mask would admit open sky.
     // Keep a short penumbra and twin aerated vortices on the waterline.
     float sternShadow=1.-smoothstep(.0,.64,max(behind,depth-shadowWidth));
     occlusion*=1.-.57*sternShadow*(1.-smoothstep(1.,4.,abs(behind)));
     float contact=exp(-3.24*abs(behind+.09+.14*(a.b-.55)))*(1.-smoothstep(.74*w,.948*w,depth));
     float boil=max(.0,behind);
     float eddy=sin(2.3*boil-5.9*time+3.67*depth+.94*b.b);
     float axis=abs(depth-w*.394+.41*(textureWave-.5)+.16*eddy);
     float washWidth=.22+.061*w+.121*boil;
     float tube=exp(-axis/washWidth);
     float wash=aftGate*strength*exp(-boil*.29/max(1.6,w));
     float white=wash*tube*(.91+.66*rough+.25*eddy);
     float rim=exp(-abs(depth-.84*w-.22*boil+.33*(c.b-.5))*3.66);
     foam=max(foam,.89*strength*contact+.711*wash*rim+white);
     slopes+=vec2(eddy,.52-.83*a.b)*(.27*white+.151*contact);
     z-=max(.0,.93*halfLength-1.46);
   }
   if(z<-.72*w)continue;
   float approach=smoothstep(-.72*w,.91*w,z);
   float aft=max(0.,z);
   float wash=strength*approach*exp(-aft*.114/max(.81,w));
   float d=depth-w*.88-aft*(i==0?.255:.214);
   // Sheared Kelvin crests roll back into a bubbly inner wake. Turbulent
   // filaments divide and rejoin downstream of each chine.
   // Residual cross sea disrupts the two bands at different rates. The
   // crests lose coherence as the short waves dissipate downstream.
   float spread=smoothstep(1.3,16.,aft);
   float shear=(a.b-.5)*.57+(b.b-.5)*.29+.23*current.x;
   float bend=(rough-.5)*(.63+.037*min(13.,aft))+shear*spread;
   float band=abs(d+bend);
   float curl=sin(8.3*d-2.66*aft+(b.b-.5)*8.7+time*2.47);
   float trail=exp(-abs(d+.12+.048*aft+.174*curl+bend)*3.8);
   float swirl=smoothstep(.26,.73,c.b*.58+.19*curl+fine.b*.36);
   float inner=exp(-depth/(w*.57+.21*aft))*smoothstep(.85*halfLength,halfLength+2.22*w,pos.y);
   foam=max(foam,wash*(.83*trail+.81*inner)*(.27+swirl));
   slopes+=vec2(.094*curl,.087*sin(curl+aft*4.41))*wash*trail;

   float bow=exp(-band/(.124+.058*aft));
   float jet=exp(-depth/(w*.215+.108*aft))*smoothstep(.79*halfLength,1.21*halfLength,pos.y);
   foam=max(foam,wash*(bow*1.43+jet*1.32+.18*(1.-smoothstep(-.17,.13,d+bend))));
   float phase=d+shear*(.39+spread)+.093*curl;
   float fringe=sin(11.*phase+textureWave)*exp(-band*1.45);
   float crossWind=(a.g-.5)*.19*spread;
   slopes+=vec2(sign(x),-.24+crossWind)*wash*
     ((.31-.19*spread)*fringe+.106*cos(5.3*phase)*exp(-band*.48));
 }
 // Plunging animals push water out in all directions. The depression
 // trails the crest and white air rises inside the spreading ring.
 if(dive.w>.0){
   vec2 offset=wp.xz-dive.xy;
   float range=length(offset);
   float r=range-dive.z+.86*(textureWave-.5);
   float shoulder=exp(-.81*abs(r))*dive.w;
   float basin=(1.-smoothstep(-.81,.09,r))*dive.w;
   float rings=sin(6.67*r-time*2.7);
   slopes+=offset/max(.17,range)*(.32*rings+.42*((c.b*.6+b.b*.4)-.5))*shoulder;
   foam+=shoulder*(.63+.32*rings)+basin*smoothstep(.36,.74,rough)*.36;
 }
 for(int i=0;i<5;i++){
   if(i>=hitCount)break;
   vec4 hit=impacts[i];
   vec2 sep=wp.xz-hit.xy;
   float ring=length(sep)-hit.z;
   float fold=ring+(textureWave-.5)*.54;
   float wash=hit.w*exp(-1.6*abs(fold));
   float collapse=smoothstep(.0,1.24,-fold)*exp(-.43*abs(ring))*hit.w;
   foam+=wash*(.84+.41*sin(7.*fold+3.*b.b))+.81*collapse*rough;
   slopes+=(sep/max(.01,length(sep)))*(.097*wash*sin(fold*11.));
 }
 float x=wp.x;
 float bend=sin(x*.153)*1.15+sin(x*.61)*.49+smoothstep(15.,80.,abs(x))*15.*sin(x*.092);
 float d=crest+wp.z+bend+(a.b-.5)*6.;
 float breaker=smoothstep(-9.,0.,d)*(1.-smoothstep(0.,16.,d))*(1.-smoothstep(22.,89.,abs(x)));
 breaker*=clamp(.47+textureWave*.78+.319*sin(x*.439+time*.78),.24,1.);

 slopes.y+=breaker*.102;
 foam+=breaker*smoothstep(.35,.63,rough+.1);
 // Steep wind seas break along their crests. The high-frequency froth
 // thins out in the lee. A launch swell and wind wash can overlap.
 float whitecap=smoothstep(.95,1.83,wind)*smoothstep(.119,.474,wp.y)*smoothstep(.61,.913,rough+.65*length(swell));
 foam+=whitecap*(.63+.22*a.b);
 if(brink.x<9000.){
   float lip=-brink.x-wp.z;
   float rush=smoothstep(-22.,1.,lip)*(1.-smoothstep(25.,136.,lip));
   float heel=smoothstep(12.,44.,wp.x+15.*rough)*(1.-smoothstep(130.,241.,lip));
   vec2 pool=vec2(wp.x,lip)*vec2(.0146,.0129)+.154*current;
   float flowNoise=texture2D(ripple,pool+vec2(.006,-.014)*t).b;
   float spray=texture2D(ripple,pool*2.19+vec2(.044,-.015)*t+.213*(b.rg-.5)).b;
   float turbulence=rough*.27+.47*flowNoise+.35*spray;
   float outflow=1.-smoothstep(47.,232.,lip+65.*(flowNoise-.5));
   float eddy=mix(.35,.93,smoothstep(.36,.74,turbulence));
   foam+=max(rush,heel)*eddy*.716+.179*max(rush,heel)*turbulence;
   foam+=outflow*smoothstep(.527,.81,turbulence)*(.38+.46*flowNoise);
   slopes+=(a.gr-.5)*.18*(rush+heel);
   float base=smoothstep(0.,24.,lip);
   // An oblique reflection referenced to the upper shelf cannot represent a
   // second water level 57 metres below. Fall back to diffuse sky there.
   occlusion*=mix(1.,.8+.19*flowNoise,base*outflow);
 }
 if(storm>.0){
    vec2 patchUv=p*4.65;
    vec2 cell=floor(patchUv);
    float seed=texture2D(ripple,(cell+.5)/256.).a;
    vec2 d=fract(patchUv)-.5;
    float age=fract(seed+time*3.1);
    float r=length(d);
    float tap=cos(66.*(r-age*.43))*exp(-41.*abs(r-age*.446))*(1.-age);
    float visible=storm*(1.-smoothstep(5.,14.5,dist));
    slopes+=d*(tap*visible*.384);
    foam+=visible*max(.0,tap)*.316;
 }
 vec3 n=normalize(vec3(slopes.x,1.,slopes.y));
 vec2 uvMirror=clip.xy/max(.001,clip.w)*.5+.5;
 vec2 delta=n.xz*vec2(.125,.34)*min(1.,23./dist);
 vec2 uvReflect=clamp(uvMirror+delta,.003,.997);
 vec3 reflection=texture2D(mirrorTex,uvReflect).rgb;
 // Approximate the footprint reflected by a pixel-sized patch of the
 // deformed surface. Limit spread at a wake crest to keep edges legible.
 vec2 dx=dFdx(n.xz),dy=dFdy(n.xz);
 if(scatterAir){
    vec2 x=clamp(dFdx(delta)*.245,vec2(-.0038),vec2(.0038));
    vec2 y=clamp(dFdy(delta)*.245,vec2(-.008),vec2(.008));
    reflection=.36*reflection+.16*(
      texture2D(mirrorTex,uvReflect+x).rgb+texture2D(mirrorTex,uvReflect-x).rgb+
      texture2D(mirrorTex,uvReflect+y).rgb+texture2D(mirrorTex,uvReflect-y).rgb);
 }

 if(brink.x<9000.){
    float datum=brink.y+57.*(1.-smoothstep(.0,23.,4.-brink.x));
    reflection=mix(reflection,horizon*.71,smoothstep(1.,6.,abs(wp.y-datum)));
 }
 float fresnel=.022+.978*pow(1.-clamp(dot(n,view),0.,1.),5.);
 // Beer-Lambert attenuation near the bank. Sediment and fetch differ by basin.
 vec4 section=texture2D(bankSurvey,vec2(survey.x-wp.z*survey.y,.5));
 float bank=min(section.x+wp.x,section.y-wp.x);
 float depth=.24+section.z*max(.0,bank)+textureWave;
 vec3 body=mix(deep,shallow,exp(-.61*depth)+.13*textureWave);
 body*=.74+rough*.45+.13*n.x;
 // Screen-space transmission from a separate depth-tested layer of immersed
 // hulls, flippers, propellers and ice. Reject objects above the local surface.
 if(through.z>.5){
    vec2 q=projected.xy/projected.w*.5+.5;
    q+=n.xz*min(.023,.081/dist);
    float bufferDepth=texture2D(bedDepth,q).x;
    float visibleDepth=through.x*through.y/(through.y-bufferDepth*(through.y-through.x));
    float path=visibleDepth-projected.w;
    if(path>0.&&path<transmission*4.){
      vec3 incoming=texture2D(beneath,q).rgb;
      vec3 extinctionThrough=exp(-vec3(1.57,.946,.843)*path/transmission);
      body=mix(body,incoming,extinctionThrough*.822);
    }
 }
 vec2 shade=overhead(wp);
 float bankVisibility=shadeAt(wp,vec3(0.,1.,0.));
 shade.y=min(shade.y,bankVisibility);
 shade.x*=.58+.42*bankVisibility;
 vec3 color=mix(body*shade.x,reflection*mix(vec3(.76,.88,.91),vec3(1.),space),fresnel)*occlusion;
 float sun=max(0.,dot(reflect(-view,n),solar));
 // A narrow specular lobe aliases when the reflected solar disc is
 // smaller than a fragment. Convolve it with local slope variance and
 // conserve the integrated reflected energy as the peak broadens.
 float variance=min(.004,.068*(dot(dx,dx)+dot(dy,dy)));
 float narrow=1./(1.+1648.*variance);
 float wide=1./(1.+182.*variance);
 float sparkle=pow(sun,1648.*narrow)*(7.93*narrow)+pow(sun,182.*wide)*(.31*wide)+pow(sun,33.)*.046;
 color+=shade.y*lightColor*sparkle*illumination;
 float edgeFoam=section.w*exp(-abs(bank-.39-.81*(a.b-.49))*1.82);
 edgeFoam*=smoothstep(.483,.753,textureWave+.32*(rough-.5));
 // Resolve separate patches of air and the thin films between them. Pass
 // the undistorted footprint through the curl so derivative spikes at an
 // eddy do not erase the individual bubbles. Beyond the breaking region,
 // the mip chain gives the integrated coverage instead of glitter.
 vec2 dxp=dFdx(p),dyp=dFdy(p);
 if(foam+edgeFoam>.007){
   float fizz=textureGrad(ripple,p*3.21+vec2(.221,-.163)*time+.43*b.rg+.31*current,dxp*3.21,dyp*3.21).b;
   float air=.037+rough*1.67+.63*(fizz-.39)+(fine.a-.5)*1.42;
   float veins=0.;
   if(scatterAir&&dist<48.){
     vec2 eddy=vec2(.46*a.b+.16*b.b,.26*b.b+.33*current.x);
     vec2 drift=wp.xz+vec2(.014,-1.37)*time-vec2(0.,flow*.046)+eddy;
     vec2 group=textureGrad(film,drift*vec2(.248,.181),dxp*.327,dyp*.281).rg;
     vec2 thread=textureGrad(film,(drift+.033*c.b+.067*group)*vec2(1.39,1.08),dxp*1.95,dyp*1.63).rg;
     float strands=(group.g-.519)*.79+(group.r-.362)*.253;
     float cells=(thread.g-.519)*.52+(thread.r-.362)*.6;
     float visibility=1.-smoothstep(12.,48.,dist);
     veins=(strands+cells)*visibility;
     air=max(.0,air*(1.+veins));
   }
   float bubbles=clamp((foam+edgeFoam)*air,0.,1.);
   vec3 froth=mix(vec3(.118,.163,.178),lightColor*.963,smoothstep(.261,.866,rough+n.x*.407+.21*(fizz-.41)+veins*.26));
   color=mix(color,froth*max(.16,illumination)*mix(shade.x,shade.y,.26),bubbles);
 }
 if(lava>.0001)color=mix(color,caldera(p,foam,occlusion,reflection,fresnel,dist),lava);
 float fog=1.-exp(-extinction*extinction*dist*dist);
 color=mix(color,horizon,min(1.,fog+smoothstep(600.,950.,dist)));
 if(discharge>.0)color+=discharge*vec3(.146,.165,.21)*exp(-abs(view.x+.127+.261*n.x)*18.)*fresnel;
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}
