uniform vec4 saturn;
uniform vec3 saturnPole;
uniform float polarRatio;
float band(float r,float a,float b,float width){
 return smoothstep(a-width,a+width,r)*(1.-smoothstep(b-width,b+width,r));
}
uniform bool measured;
uniform sampler2D opacityMap;
// Voyager 2, Delta Scorpii. The UV measurement is a proxy for optical
// density, not a colour sample. Integrate the transmission over the
// projected footprint before making the oblique path correction.
float opticalDepth(float km,float width){
 if(measured){
    float coord=(km-72000.)/70500.;
    float lod=log2(max(1.,1.41*width*(2048./70500.)));
    float attenuation=textureLod(opacityMap,vec2(coord,.5),lod).r;
    float inside=band(km,74658.,136775.,width);
    float core=-log(max(.018,1.-attenuation))*inside;
    // The much fainter, unresolved F ring is narrower than a pixel.
    return core+.192*band(km,139934.,140174.,width)*min(1.,173./width);
 }
 // A slow or interrupted connection still shows the principal divisions.
 float t=.14*band(km,74658.,92000.,width);
 t+=1.34*band(km,92000.,117507.,width);
 t+=.45*band(km,122170.,136775.,width);
 return t*(1.-.94*band(km,133589.,133914.,width));
}
vec3 oblate(vec3 p){
 return p+saturnPole*dot(saturnPole,p)*(1./polarRatio-1.);
}
// Intersection of a ray with a rotated oblate spheroid, in equatorial radii.
vec2 intercept(vec3 origin,vec3 d){
 vec3 p=oblate(origin),v=oblate(d);
 float a=dot(v,v);
 float t=-dot(p,v)/a;
 vec3 off=p+v*t;
 float k=1.-dot(off,off);
 return vec2(t-sqrt(max(.0,k)/a),k);
}
vec3 ringSystem(vec3 d,vec3 background,float pixel){
 vec3 eye=-saturn.xyz/saturn.w;
 float px=pixel/saturn.w;
 vec2 planet=intercept(eye,d);
 float hit=planet.x;
 float den=dot(d,saturnPole);
 float plane=-dot(eye,saturnPole)/min(den,-.0001);
 vec3 ice=eye+plane*d;
 float radius=length(ice);
 float thickness=clamp(.365*length(vec2(dFdx(radius),dFdy(radius)))*60268.,26.,1910.);
 float castLight=max(.0001,dot(solar,saturnPole));
 vec3 result=background;
 if(planet.y>-2.*px){
    vec3 p=eye+d*hit;
    vec3 normal=normalize(oblate(oblate(p)));
    float elevation=asin(clamp(dot(p,saturnPole)/polarRatio,-1.,1.));
    // Cloud belts are advected around the spin axis. Long waves curl
    // along the boundaries of adjacent zonal jets.
    vec3 east=normalize(cross(saturnPole,-saturn.xyz));
    vec3 facing=cross(east,saturnPole);
    float longitude=atan(dot(p,east),dot(p,facing))+time*.000166;
    vec2 coord=vec2(longitude*.163,elevation*.82);
    float storm=noise(coord*vec2(3.61,5.71));
    float fine=noise(coord*vec2(8.12,17.16)+storm*.014);
    float wave=noise(coord*vec2(.319,1.461))-.5;
    float sector=mod(longitude+PI_RAD/6.,PI_RAD/3.)-PI_RAD/6.;
    float cap=(PI_RAD*.5-elevation)*cos(sector);
    float vortex=1.-smoothstep(.175,.193,cap+.0027*wave);
    float v=elevation+.0066*wave+.0061*storm+.0037*fine;
    float zonal=noise(vec2(v*.421,.786))-.5;
    float fineBands=noise(vec2(v*1.15,.174))-.5;
    float streak=noise(vec2(v*3.71,.371))-.5;
    float equator=exp(-v*v*12.6);
    float belts=.53+.272*cos(v*15.41+.367)+.81*zonal+.43*wave;
    // Golden ammonia at low latitudes, grey-greens under the polar haze.
    vec3 lightCloud=vec3(.82,.69,.494)+equator*vec3(.101,.104,.127);
    vec3 pigment=mix(vec3(.512,.387,.234),lightCloud,clamp(.311+.619*belts,.04,1.));
    float polar=smoothstep(.47,1.51,abs(v));
    pigment=mix(pigment,vec3(.241,.287,.283),polar*.774);
    pigment*=.97+.227*fineBands+.129*streak+.149*(fine-.5)+.076*(storm-.5);
    pigment=mix(pigment,vec3(.141,.209,.214)+.142*storm,vortex*.819);
    pigment*=1.-.396*exp(-cap*cap*1431.);
    float noon=max(.0,dot(solar,normal));
    float view=max(0.,dot(normal,-d));
    float shade=1.;
    float toRing=-dot(p,saturnPole)/castLight;
    if(toRing>0.){
       float km=length(p+solar*toRing)*60268.;
       shade=exp(-opticalDepth(km,376.)/max(.1,abs(castLight)));
    }
    vec3 clouds=pigment*(.004+1.027*pow(noon,.722)*(.81*shade+.19*sqrt(shade)))*(.64+.36*view);
    clouds+=vec3(.037,.032,.024)*(1.-view)*(.11+.72*noon);
    // Dim reflected light from the near side of the rings.
    float bounce=exp(-abs(v)*4.4);
    clouds+=vec3(.009,.008,.006)*bounce*(.21+.81*shade);
    clouds+=vec3(.097,.101,.111)*pow(1.-view,3.2)*(.19+.89*noon);
    clouds+=vec3(.047,.038,.026)*exp(-abs(dot(solar,normal))*8.93)*(.16+.84*view);
    result=mix(background,clouds,smoothstep(-px,px,planet.y));
 }
 if(plane>0.&&radius<2.43&&radius>1.16&&(planet.y<.0||plane<hit)){
    float k=radius*60268.;
    float tau=opticalDepth(k,thickness);
    // Density waves and ringlets below the resolution of the occultation.
    // Each scale fades out before it becomes narrower than a pixel.
    float wide=noise(vec2(k/5200.,.31))-.5;
    float middle=(noise(vec2(k/1130.,.57))-.5)*(1.-smoothstep(60.,240.,thickness));
    float narrow=(noise(vec2(k/270.,.83))-.5)*(1.-smoothstep(26.,64.,thickness));
    float ringlets=1.4*wide+1.2*middle+.7*narrow;
    tau*=clamp(1.+1.7*ringlets,.12,2.3);
    float opacity=1.-exp(-tau/abs(den));
    vec2 h=intercept(ice,solar);
    float shadow=h.x>.0?smoothstep(-.033,.033,h.y):0.;
    // The C ring, Cassini Division and A ring contain darker material.
    // Account for projected area, mutual shadowing and Saturn-shine.
    float cRing=1.-smoothstep(90100.,92600.,k);
    float albedo=.18+.53*(1.-exp(-tau*1.12))+.17*band(k,122170.,136775.,thickness);
    albedo*=1.-.27*cRing;
    float mu=abs(den),mu0=abs(castLight);
    float phase=mu0/(mu+mu0);
    vec3 stone=mix(vec3(.644,.543,.439),vec3(.963,.919,.85),1.-exp(-2.*tau));
    float warm=1.-smoothstep(.29,.9,tau);
    stone*=mix(vec3(1.),vec3(1.03,.971,.916),warm);
    stone*=mix(vec3(.74,.6,.47),vec3(1.1,1.06,1.),clamp(.55+1.6*ringlets,0.,1.))*(1.+.9*ringlets);
    float sideLight=.026/(radius*radius);
    float light=albedo*(sideLight+.759*phase*(1.-shadow*.983));
    // Self-gravity gathers the ice into trailing wakes. They pass right under
    // the boat, on a scale of metres instead of kilometres.
    float range=9./mu;
    vec2 ground=vec2(boatX,-flow)+d.xz*range;
    vec2 trail=mat2(.94,.342,-.342,.94)*ground;
    float wakes=noise(trail*vec2(.0061,.021)+.05*noise(ground*.011));
    float clumps=noise(trail*vec2(.031,.083)+.11*wakes);
    float relief=(.63*wakes+.37*clumps-.5)*exp(-range*.0052);
    light*=clamp(1.+1.3*relief,.4,1.7)*1.35;
    result=mix(result,stone*light,opacity);
 }
 return result;
}
