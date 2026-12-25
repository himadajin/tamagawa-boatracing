uniform vec3 abyss,discPole,lensRadius;
uniform vec4 geodesicSize;
uniform float closeness;
uniform vec3 homeward;
uniform sampler2D geodesic;
float orbit(float x,float phase){
 return texture2D(geodesic,vec2(x,(phase*geodesicSize.z/PI_RAD+.5)/geodesicSize.y)).r;
}
// Keep the shear bounded. A single map wound since race start would
// have completely collapsed to its coarsest mip level on a later lap.
float currents(float phase,float radius,float seed){
 vec2 orbit=vec2(cos(phase),sin(phase));
 vec2 p=orbit*radius;
 float curl=noise(p*.0117+seed)-.5;
 float streak=dot(orbit,vec2(.144,.096))+seed;
 float ring=radius*(.078+.00049*curl)+.015*curl+seed;
 vec2 uv=vec2(streak,ring);
 float density=noise(uv);
 float rivulet=noise(uv*vec2(1.61,3.31)+.048*density);
 float knots=noise(uv*vec2(5.64,7.119)-.036*rivulet);
 float field=.416*density+.311*rivulet+.187*knots+.086*noise(p*.071);
 return field+.174*curl;
}
// Thin, differentially rotating disc. The orbit table stores inverse radius
// at the exact polar phase where this ray crosses the equatorial plane.
vec4 accretion(float x,vec3 tangent,float phase,float impact){
 float u=orbit(x,phase);
 if(u<1./27.||u>.18)return vec4(0.);
 float r=1./u;
 vec3 p=tangent*sin(phase)-abyss*cos(phase);
 vec3 orbitX=normalize(cross(discPole,abyss));
 vec3 orbitZ=cross(orbitX,discPole);
 float angle=atan(dot(p,orbitX),dot(p,orbitZ));
 float rate=1./(r*sqrt(r));
 float doppler=dot(cross(-abyss,tangent),discPole)*impact*rate;
 float frequency=sqrt((1.-3.*u)/(1.-2./lensRadius.z))/max(.1,1.+doppler);
 // Inward winding density streaks follow Keplerian orbital frequency.
 float epoch=fract(time/26.17);
 float next=fract(epoch+.5);
 float weight=.5-.5*cos(TAU*epoch);
 float a=angle+time*.059+log(r)*1.86;
 float shear=(rate-.019)*81.65;
 float flow1=currents(a+(epoch-.5)*shear,r,.167);
 float flow2=currents(a+(next-.5)*shear,r,.674);
 float eddy=mix(flow2,flow1,weight);
 float spiral=sin(r*5.18+1.23*sin(a*7.)+3.1*eddy)*.049+sin(r*9.41+3.68*eddy)*.044;
 float flux=clamp(eddy+spiral*.57,.039,.919);
 float radial=smoothstep(5.86,6.63,r)*(1.-smoothstep(15.61,25.8,r));
 float material=.133+3.23*flux*flux;
 float scale=pow(7.81*u,2.56)*radial*.774;
 float emission=material*scale*pow(frequency,3.);
 float temperature=frequency*sqrt(scale)+.163*material;
 vec3 warm=mix(vec3(1.42,.373,.139),vec3(1.597,1.271,.954),smoothstep(.24,1.36,temperature));
 warm=mix(warm,vec3(1.48,1.382,1.289),smoothstep(1.34,2.56,temperature));
 vec3 light=warm*emission+vec3(.051,.026,.014)*material*radial;
 return vec4(light,radial*clamp(.37+material*.62,.24,.987));
}
float impactCoordinate(float delta){
 float split=geodesicSize.w;
 float s=split+(delta<.0?-split*sqrt(max(.0,-delta/lensRadius.x)):(1.-split)*sqrt(delta/(lensRadius.y-lensRadius.x)));
 return (s*(geodesicSize.x-1.)+.5)/geodesicSize.x;
}
// Instead of randomly hitting a ray a fraction of a pixel wide, intersect
// a pixel footprint with the projected interval of a higher order image.
// The limits are solved from these same null orbits in geodesic.ts.
vec4 higherImage(vec3 tangent,float phase,float delta,float pixel){
 float ix=(phase/PI_RAD-1.)*geodesicSize.z;
 float row=1.-1.5/geodesicSize.y;
 float lo=textureLod(geodesic,vec2((ix+.5)/geodesicSize.x,row),.0).r;
 float hi=textureLod(geodesic,vec2((ix+2.*geodesicSize.z+1.5)/geodesicSize.x,row),.0).r;
 if(delta>hi+pixel||delta<lo-pixel)return vec4(.0);
 if(hi-lo>4.*pixel||economy&&hi-lo>2.*pixel)return accretion(impactCoordinate(delta),tangent,phase,delta+lensRadius.x);
 float a=max(lo,delta-.63*pixel),b=min(hi,delta+.63*pixel);
 if(a>=b)return vec4(.0);
 vec4 sum=vec4(.0);
 for(int i=0;i<3;i++){
   float dist=mix(a,b,(float(i)+.5)/3.);
   sum+=accretion(impactCoordinate(dist),tangent,phase,dist+lensRadius.x);
 }
 return sum*((b-a)/(3.78*pixel));
}
vec3 singularity(vec3 d,vec3 background,float pixel){
 float toward=dot(d,abyss);
 if(toward<.06)return background;
 vec3 transverse=d-toward*abyss;
 // Magnify the solved view about the hole. Its surroundings stay where they are.
 float aside=length(transverse);
 float zoom=mix(closeness,1.,smoothstep(.2,.92,aside));
 float impact=aside/zoom*lensRadius.y;
 pixel/=zoom;
 vec3 tangent=transverse/max(.000001,aside);
 float delta=impact-lensRadius.x;
 float x=impactCoordinate(delta);
 float phi=texture2D(geodesic,vec2(x,1.-.5/geodesicSize.y)).r;
 vec3 ray=tangent*sin(phi)-abyss*cos(phi);
 vec3 light=vec3(.0);
 if(phi>.0&&delta>.0)light=starfield(ray,pixel);
 if(impact<29.){
   float phase=atan(dot(abyss,discPole),dot(tangent,discPole));
   if(phase<.0)phase+=PI_RAD;
   float footprint=max(.006,pixel*lensRadius.y);
   if(delta>-footprint&&delta<5.3+footprint){
     for(int i=2;i>=1;i--){
       vec4 image=higherImage(tangent,phase+float(i)*PI_RAD,delta,footprint);
       light=light*(1.-image.a)+image.rgb;
     }
   }
   vec4 direct=accretion(x,tangent,phase,impact);
   light=light*(1.-direct.a)+direct.rgb;
 }
 return mix(background,light,smoothstep(.06,.23,toward));
}
// Thin plasma streaming into the disc. It glows by itself and stays transparent,
// so sharp octaves of the noise are only left to the filaments.
float plume(vec2 p,float soft){return texture2D(ripple,p,soft).b;}
vec3 inflow(vec3 d,vec3 background){
 float haze=d.y<0.?exp(d.y*11.):exp(-d.y*30.);
 vec3 light=background+vec3(.5,.19,.07)*haze*.11;
 if(d.y>-.001)return light;
 for(int i=0;i<3;i++){
   if(economy&&i==1)continue;
   float k=float(i);
   float range=(110.-39.*k)/-d.y;
   vec2 q=vec2(boatX,0.)+d.xz*range;
   // Streams wind into the hole, which stays the same distance ahead.
   vec2 arm=q+vec2(0.,1500.);
   float r=length(arm);
   float inward=r-flow;
   float along=atan(arm.x,arm.y)*1500.+.55*r+time*(6.+5.*k);
   vec2 p=vec2(along*.0016,inward*.00052)*(1.+.35*k)+k*.37;
   vec2 warp=vec2(plume(p*.6+.13,3.),plume(p*.6+.57,3.))-.5;
   p+=warp*vec2(.3,.17);
   float body=plume(p,3.2);
   float veil=plume(p*vec2(2.7,1.7)+.1*body,2.6);
   float thread=plume(p*vec2(6.1,1.3)+.12*veil,1.2);
   float density=smoothstep(.45,.71,.56*body+.44*veil);
   float strand=pow(max(0.,1.-abs(2.*thread-1.)*1.25),7.);
   float open=1.-smoothstep(650.,2500.,range);
   float hot=1.-exp(-range*.0021);
   vec3 smoke=mix(vec3(.018,.0052,.0026),vec3(.34,.112,.038),hot*hot)*(.12+1.2*veil*veil);
   vec3 fire=mix(vec3(.26,.07,.022),vec3(1.9,.87,.36),hot*hot);
   vec3 radiance=smoke*density+fire*strand*density*density*.62;
   light=light*(1.-.5*density*open)+radiance*open*(.95-.14*k);
 }
 return light;
}
// Looking back over the disc of our own galaxy, the unit is its radius.
vec3 homeGalaxy(vec3 d,vec3 background,float pixel){
 const vec3 pole=vec3(-.1386,.9851,.1018);
 vec3 centre=homeward;
 vec3 light=background;
 float slope=dot(d,pole);
 float height=dot(centre,pole);
 if(slope<-.0008){
   float range=height/slope;
   vec3 at=d*range-centre;
   vec3 east=normalize(cross(pole,vec3(0.,0.,1.)));
   vec3 north=cross(east,pole);
   vec2 q=vec2(dot(at,east),dot(at,north));
   float r=length(q);
   if(r<1.7){
     float footprint=pixel*range/max(.03,-slope);
     vec2 warp=vec2(noise(q*.43+.17),noise(q*.43+.71))-.5;
     vec2 s=q+warp*.17;
     float broad=noise(s*1.31);
     float mottled=noise(s*3.7+.13*broad);
     float grain=economy?.5:noise(s*11.3+.09*mottled);
     float phase=2.*atan(s.y,s.x)+6.9*log(length(s)+.055)+1.7*(broad-.5);
     float arms=pow(max(0.,.5+.5*cos(phase)),2.3);
     float spurs=pow(max(0.,.5+.5*cos(2.*phase+1.9+3.*(mottled-.5))),3.);
     float disc=exp(-r*3.05)*(1.-smoothstep(1.05,1.62,r+.3*(broad-.5)));
     float clumps=.38+1.9*mottled*mottled+.7*(grain-.5);
     vec3 old=vec3(.93,.71,.47)*exp(-r*6.1)*2.1;
     vec3 young=vec3(.42,.6,1.)*(arms*1.45+spurs*.33)*clumps*smoothstep(.09,.33,r);
     vec3 emission=(old+vec3(.55,.53,.6)*.21+young)*disc;
     // Dust lies on the inside of the arms, in feathered lanes.
     float lane=pow(max(0.,.5+.5*cos(phase+1.08+.9*(mottled-.5))),4.);
     float dust=lane*smoothstep(.33,.66,.6*mottled+.4*grain+.14)*smoothstep(.05,.2,r);
     float feather=smoothstep(.56,.72,.55*mottled+.45*grain)*(.25+.75*arms)*.7;
     // Close below, the thin disc dissolves into faint veils of dust.
     float grainy=economy?.5:noise(mat2(.6,.8,-.8,.6)*q*19.+.07*mottled);
     emission*=.62+.76*grainy;
     float path=min(4.2,.24/max(.03,-slope));
     emission*=mix(vec3(1.),vec3(.34,.2,.13),clamp((dust+feather)*(.62+.16*path),0.,.94));
     // Nurseries and resolved giants along the arms.
     vec2 cell=q*37.;
     vec3 h=population(floor(cell)+17.);
     vec2 off=(fract(cell)-.2-.6*h.xy)/37.;
     float size=.0011+.0031*h.x*h.x;
     float blur=size*size+.4*footprint*footprint;
     float bright=step(.62,h.z)*arms*exp(-dot(off,off)/blur)*size*size/blur;
     emission+=mix(vec3(1.5,.31,.46),vec3(.55,.75,1.5),step(.5,h.x))*bright*disc*2.1;
     vec3 points=vec3(.0);
     if(!economy){
       for(int i=0;i<2;i++){
         float k=float(i);
         vec2 star=mat2(.8,.6,-.6,.8)*(q*(211.+97.*k)+k*7.3);
         if(i==1)star=mat2(.31,.95,-.95,.31)*star;
         vec3 g=population(floor(star)+5.);
         vec2 o=(fract(star)-.12-.76*g.xy)/(211.+97.*k);
         float spot=.0000004,wide=spot+.4*footprint*footprint;
         points+=mix(vec3(1.,.72,.5),vec3(.62,.79,1.),g.x)*smoothstep(.9,1.,g.z)*exp(-dot(o,o)/wide)*spot/wide;
       }
     }
     light+=(emission*path*1.45+points*disc*1.6);
     light-=background*clamp(disc*path*1.5,0.,.86);
   }
 }
 // The bulge stands well above the plane.
 float ahead=dot(centre,d);
 float nearest=length(cross(centre,d));
 if(ahead>.0)light+=vec3(1.,.78,.52)*(.62*exp(-nearest*17.)+1.9*exp(-nearest*61.));
 return light;
}
vec3 universe(vec3 d){
 float pixel=max(length(dFdx(d)),length(dFdy(d)));
 vec3 field=starfield(d,pixel);
 vec3 col=field*max(.0,space-dot(visits,vec4(1.)));
 if(visits.x>.0)col+=visits.x*terra(d,field,pixel);
 if(visits.y>.0)col+=visits.y*ringSystem(d,field,pixel);
 if(visits.z>.0)col+=visits.z*inflow(d,singularity(d,field,pixel));
 if(visits.w>.0)col+=visits.w*homeGalaxy(d,field+andromeda(d)+deepField(d,pixel),pixel);
 return col/max(.00001,space);
}
