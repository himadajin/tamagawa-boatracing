uniform vec4 earth,moon;
uniform vec3 northPole,meridian,daybreak;
uniform float air,weatherDeck,geodata;
uniform sampler2D earthMap,cloudCover,nightMap;

vec2 geodetic(vec3 n){
 vec3 east=normalize(cross(northPole,-meridian));
 vec3 front=cross(east,northPole);
 float longitude=atan(dot(n,east),dot(n,front));
 float latitude=asin(clamp(dot(n,northPole),-1.,1.));
 return vec2(.5+(longitude-1.14+time*.00007292+flow*.0004)/TAU,.5+latitude/PI_RAD);
}
vec2 cloudCoords(vec3 n){
 vec2 p=geodetic(n);
 float wind=.00008*time;
 p+=vec2(wind*(.19+.73*sin(14.1*p.y)),.00047*sin(time*.036+p.x*47.));
 p+=.00166*(texture2D(ripple,p*4.7+time*.00031).rg-.5);
 return p;
}

// Single scattering through spherical air. Distances in km, coefficients
// in km^-1. A sea-level tangent samples much more gas than a vertical ray.
const float groundKm=6371.;
const vec3 molecular=vec3(.0058,.0135,.0331);
const float aerosol=.00436;
float airColumn(float cosine,float scale){
 float mu=max(.0,cosine);
 return scale/(.5*mu+sqrt(.25*mu*mu+.63661977*scale/groundKm));
}
vec3 toSun(float h,float cosine){
 // The tangent altitude tells whether a sunward ray on the night side
 // grazes the planet. A two-kilometre penumbra avoids a hard shadow.
 float mu=min(.0,cosine);
 float tangent=max(-3.,h-.5*groundKm*mu*mu);
 float visibility=smoothstep(-2.,1.7,tangent);
 vec2 density=exp(-max(.0,tangent)/vec2(8.,1.2));
 vec2 path=density*vec2(airColumn(cosine,8.),airColumn(cosine,1.2));
 if(cosine<.0)path*=2.-exp(43.*cosine);
 return visibility*exp(-molecular*path.x-aerosol*path.y);
}
vec3 atmosphereLight(vec3 tangent,vec3 rayDir,float r2,vec3 below){
 float outer=sqrt(max(.0,(1.+air)*(1.+air)-r2));
 float base=r2<1.?sqrt(1.-r2):-outer;
 float stepCount=economy?4.:8.;
 float cosine=dot(rayDir,daybreak);
 float phase=.319*(1.+cosine*cosine);
 float forward=.117/(pow(1.49-1.4*cosine,1.5));
 vec3 light=vec3(.0),transmission=vec3(1.);
 float high=outer;
 for(int i=0;i<8;i++){
    if(float(i)>=stepCount)break;
    float f=1.-float(i+1)/stepCount;
    float low=mix(base,outer,r2<1.?f*f:f);
    vec3 p=tangent-rayDir*(.5*(high+low));
    float radius=length(p);
    float h=max(.0,groundKm*(radius-1.));
    vec2 airMass=exp(-h/vec2(8.,1.2))*groundKm*(high-low);
    vec3 scattering=molecular*airMass.x;
    vec3 extinction=scattering+aerosol*airMass.y;
    vec3 direct=toSun(h,dot(p/radius,daybreak));
    vec3 passing=exp(-extinction);
    vec3 intensity=(phase*scattering+forward*aerosol*airMass.y)/max(vec3(.0000001),extinction);
    light+=transmission*(1.-passing)*direct*intensity;
    transmission*=passing;
    high=low;
 }
 // Integrated skylight along the upper limb. Approximate multiple
 // scattering using the optical depth already evaluated along this ray.
 float grazing=pow(min(1.,r2),3.);
 float side=smoothstep(-.29,.44,dot(tangent,daybreak));
 vec3 diffuse=vec3(.018,.135,.299)*(.19+.81*grazing)*(.056+.944*side);
 light+=(1.-transmission)*diffuse;
 return below*transmission+light;
}

vec3 terra(vec3 d,vec3 background,float pixel){
 vec3 c=earth.xyz;
 float along=dot(c,d);
 float lun=dot(moon.xyz,d);
   if(lun>.9998){
      vec3 tangent=(d*lun-moon.xyz)/moon.w;
      float q2=dot(tangent,tangent);
      float f=pixel/moon.w;
      float a=1.-smoothstep(1.-f,1.+f,q2);
      vec3 normal=tangent-d*sqrt(max(.0,1.-q2));
      float albedo=.41+.36*noise(tangent.xy*.32)+.28*noise(tangent.xy*1.17);
      return mix(background,albedo*vec3(.316,.314,.302)*(.061+max(.0,dot(normal,solar))),a);
   }
 if(along<.0)return background;
 // Reciprocal distance in planet radii. Work in units near one at the limb.
 vec3 tangent=(along*d-c)/earth.w;
 float r2=dot(tangent,tangent);
 float r=sqrt(r2);
 float footprint=pixel/earth.w;
 if(r>1.+air+footprint)return background;
 float chord=sqrt(max(0.,1.-r2));
 vec3 n=normalize(tangent-d*chord);
 float cosine=dot(n,daybreak);
 float day=smoothstep(-.061,.104,cosine);
 float sun=max(.0,cosine);
 float limb=1.-clamp(dot(-d,n),0.,1.);
 vec2 coords=geodetic(n);
 vec3 paint=texture2D(earthMap,coords).rgb;
 float water=1.-smoothstep(.013,.073,paint.r+paint.g*.64);
 vec3 ocean=vec3(.0048,.030,.066)*(.87+.27*noise(coords*9.));
 vec3 ground=paint*paint*1.21+.004;
 vec3 natural=mix(ground,ocean,water);
 // Lay a second illuminated, wind-sheared shell above the mountains.
 float h=1.+weatherDeck;
 vec3 q=normalize(tangent-d*sqrt(max(0.,h*h-r2)));
 vec3 overheadCloud=normalize(n+daybreak*(weatherDeck/max(.093,sun)));
 vec2 cu=cloudCoords(q);
 float coverage=texture2D(cloudCover,cu).r;
 // The global map resolves about 20 km. Break up the edges of its cloud fields
 // with sheared turbulence, which only shows from a low orbit.
 // Rotate each scale, so the lattices of the noise never line up.
 vec2 shear=mat2(.82,.57,-.57,.82)*cu*vec2(17.,9.);
 float eddies=noise(shear+.21*noise(shear*.43));
 float cells=noise(mat2(.47,-.88,.88,.47)*cu*vec2(41.,23.)+.19*eddies);
 float ragged=(.62*eddies+.38*cells-.5)*coverage*(1.12-coverage)*2.9;
 float density=clamp(coverage*1.084+ragged,0.,1.);
 float opacity=1.-pow(1.-density,1.46+1.81*limb);
 float shadow=texture2D(cloudCover,cloudCoords(overheadCloud)).r;
 float fine=texture2D(ripple,cu*51.).b;
 if(geodata<.5){
   opacity=smoothstep(.39,.79,gas(cu*6.));
   natural=ocean;
 }
 vec3 sunlight=toSun(.65,cosine);
 vec3 cloudLight=toSun(groundKm*weatherDeck,dot(q,daybreak));
 vec3 daylight=vec3(.974,1.059,1.236)*(.044+1.412*pow(sun,.694))*day;
 daylight*=mix(vec3(1.),sunlight,.423);
 vec3 surface=natural*daylight*(1.-shadow*.72);
 float glint=max(.0,dot(reflect(d,n),daybreak));
 surface+=vec3(1.,.913,.743)*water*sun*(.731*pow(glint,376.)+.113*pow(glint,31.));
 float city=texture2D(nightMap,coords).r;
 float night=1.-smoothstep(-.116,.014,cosine);
 surface+=vec3(1.,.549,.176)*pow(max(0.,city-.026),1.26)*2.98*night;
 surface+=vec3(.00128,.00206,.00474)+natural*.029;
 vec3 ice=vec3(.887,.948,1.068)*(mix(daylight,cloudLight*(.069+1.3*sun),.388)*(.51+.24*fine+.29*density)+.003);
 surface=mix(surface,ice,opacity);
 float silhouette=1.-smoothstep(1.-footprint*.64,1.+footprint*.64,r);
 // Very near the limb one phone pixel covers tens of km. Integrate at
 // two angular offsets instead of painting a halo beyond the atmosphere.
 if(!economy&&abs(r-1.)<air+.51*footprint){
    vec3 radiance=vec3(.0);
    for(int i=0;i<2;i++){
       float radius=r+(float(i)-.5)*.574*footprint;
       float opacity=1.-smoothstep(1.-.33*footprint,1.+.33*footprint,radius);
       radiance+=atmosphereLight(tangent*(radius/r),d,radius*radius,mix(background,surface,opacity));
    }
    return radiance*.5;
 }
 return atmosphereLight(tangent,d,r2,mix(background,surface,silhouette));
}
