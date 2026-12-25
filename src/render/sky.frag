uniform sampler2D clouds, ripple;
uniform bool scatterAir,captureSea;
uniform vec3 deep;
uniform vec3 zenith,horizon,solar,lightColor,sectors;
uniform float time,flow,boatX,space,storm,discharge,coverage,illumination;
varying vec3 ray;
const float TAU=6.283185307;
float noise(vec2 p){ return texture2D(ripple,p).b; }
float hazeLayer(vec2 uv) {
 return .54*noise(uv)+.29*noise(uv*2.12)+.17*noise(uv*5.91);
}
// Wind-sheared shelf and rain curtains beneath a convective cloud. Keep
// lightning local and sporadic. It never triggers a full-screen flash.
vec3 shelfCloud(vec3 d,vec3 sky){
 vec2 a=vec2(atan(d.x,-d.z),max(.0,d.y));
 vec2 w=a*vec2(.178,.516)+time*.006;
 float low=noise(w*.72);
 float sheet=1.-smoothstep(.031,.18,a.y+.025*(low-.5));
 float rain=noise(vec2(.47*a.x+.004*time,.077*a.y+time*.002));
 float front=hazeLayer(w*vec2(1.8,3.6));
 float shelf=smoothstep(.07,.119,a.y+.052*(low-.5)+.061*(front-.5));
 vec3 overcast=mix(sky*.21,vec3(.072,.089,.11),front*.62);
 vec3 silver=vec3(.13,.15,.167)*(.47+low*.56+rain*.31);
 sky=mix(sky*.35,silver,clamp(.44+sheet*.49+(rain-.5)*.39,.0,1.));
 sky=mix(sky,overcast,shelf);
 if(discharge>.0001){
   float bolt=a.x-.127+.153*a.y;
   float jag=(noise(vec2(a.y*.876,.46))-.5)*.034+(noise(vec2(a.y*4.9,.31))-.5)*.009;
   float r=abs(bolt+jag);
   float tip=smoothstep(.002,.02,a.y)*(1.-smoothstep(.15,.198,a.y));
   float line=1.-smoothstep(.00016,.00026+fwidth(a.x),r);
   float fork=abs(bolt-jag-.44*(a.y-.12));
   line+=.49*(1.-smoothstep(.00016,.00033+fwidth(a.x),fork))*smoothstep(.064,.118,a.y)*(1.-smoothstep(.113,.121,a.y));
   float glow=exp(-abs(bolt)*8.3)*(.123+.39*front);
   sky+=vec3(.631,.78,1.)*discharge*(glow+tip*(line*2.83+.19*exp(-r*148.)));
 }
 return sky;
}
// Evaluate attenuation along the line of sight below the cloud base.
// Project an air sample towards the sun onto the same advected optical
// table as the sky. Integrating the light there gives moving shafts under
// gaps in the deck. Lower quality uses the broad in-scattering term.
float vertical(float y){
 // Invert the density table's quadratic sampling of elevation.
 float theta=max(0.,asin(clamp(y,0.,1.))-.015)/1.555796327;
 return (sqrt(.064009+2.988*theta)-.253)/1.494;
}
float underCloud(vec3 d,vec2 wind) {
  float visible=0.;
  for(int i=0;i<7;i++){
    float r=(float(i)+.48)/7.;
    vec3 axis=normalize(d*solar.y*r+solar*max(.025,d.y)*(1.-r));
    vec2 q=vec2(atan(axis.x,-axis.z)/TAU+.5,vertical(axis.y))+wind;
    vec2 occ=textureLod(clouds,q+vec2(sectors.x,0.),2.8).rg;
    if(sectors.z>.0)occ=mix(occ,textureLod(clouds,q+vec2(sectors.y,0.),2.8).rg,sectors.z);
    visible+=1.-smoothstep(.33,.96,occ.x-.57*occ.y);
  }
  return visible/7.;
}
vec3 atmosphere(vec3 d) {
 float h=max(0.,d.y);
 float t=time*.002;
 float mu=clamp(dot(d,solar),0.,1.);
 float a=atan(d.x,-d.z)/TAU+.5;
 float elevation=vertical(h);
 float sunRadius=distance(d,solar);
 float density=1.-exp(-3.8*pow(h,.75));
 vec3 sky=mix(horizon,zenith,density);
 vec2 plane=d.xz/(h+.095);
 vec2 air=plane*.043+vec2(-t,t*.39);
 float veil=hazeLayer(air*vec2(1.,3.)+t*.26);
 float cirrus=smoothstep(.47,.83,veil)*.36;
 sky=mix(sky,lightColor*.77*illumination,cirrus*density);
 float glow=pow(mu,12.)*.074+pow(mu,165.)*.594;
 sky+=lightColor*illumination*glow;
 // The three components are integrated optical depth, single scattering and
 // diffuse sky visibility. Advect different heights with different winds.
 vec2 wind=vec2(time*.00051,0.);
 float edges=hazeLayer(air*5.5+time*.0007);
 vec2 coord=vec2(a,elevation)+wind+vec2(.004,.015)*(veil-.5)+vec2(.002,.011)*(edges-.5);
 vec3 field=texture2D(clouds,coord+vec2(sectors.x,0.)).rgb;
 if(sectors.z>.0){
   vec3 incoming=texture2D(clouds,coord+vec2(sectors.y,0.)).rgb;
   field=mix(field,incoming,sectors.z);
 }
 float den=field.r;
 float sunlight=clamp(field.g/max(.033,den),.0,1.);
 float diffuse=clamp(field.b/max(.033,den),.0,1.);
 float alpha=smoothstep(.02,1.,den+coverage*.18)*coverage;
 float phase=pow(mu,63.);
 vec3 base=mix(zenith,horizon,.28)*(.102+.522*diffuse);
 vec3 cloud=base+lightColor*illumination*pow(sunlight,1.13)*(.67+1.73*phase);
 float shafts=hazeLayer(air*.49+vec2(t*.82,.274));
 cloud+=lightColor*illumination*phase*(pow(sunlight,2.)*.89+.089*shafts);
 float fine=hazeLayer(air*15.7+time*.00047);
 cloud*=.69+.486*edges+.17*(fine-.5);
 cloud+=lightColor*illumination*phase*.153*smoothstep(.41,.69,veil);
 sky=mix(sky,cloud,alpha);
 // A bright photosphere is visible only through gaps. Optical depth controls
 // direct transmittance independently of diffuse in-scattering in the veil.
 float veilDepth=den*coverage;
 // Under an irregular deck, the thinnest rim admits grazing sunlight.
 // Absorption on both sides tames the highlight in open sky.
 float edgeGlint=3.42*veilDepth*(1.-veilDepth);
 sky+=lightColor*illumination*edgeGlint*(.071+.22*phase)*sunlight;
 float beam=exp(-16.7*veilDepth*veilDepth);
 float disc=1.-smoothstep(.004,.0054,sunRadius);
 sky+=lightColor*illumination*(beam*disc*14.+(.069*veilDepth+.114*beam)*exp(-sunRadius*13.));
 if(scatterAir&&coverage>.27&&h>.0&&solar.y>.008){
    float scatter=underCloud(d,wind);
    float depth=smoothstep(0.,.078,h)*(1.-smoothstep(.14,.56,h));
    float cloudlight=(scatter-.354)*smoothstep(.27,.77,coverage)*depth;
    sky+=lightColor*illumination*(.076+.16*pow(mu,12.))*cloudlight;
    sky=max(sky,vec3(.0));
 }
 float mist=.54*exp(-h*14.)+.46*exp(-h*6.71);
 sky=mix(sky,horizon,.89*mist);
 sky+=lightColor*illumination*(.04+phase*.1)*pow(shafts,1.85);
 if(storm>.001)sky=mix(sky,shelfCloud(d,sky),storm);
 return sky;
}
// DEEP SPACE
void main(){
 vec3 d=normalize(ray);
 // The probe excludes the water mesh, which would read last frame's
 // reprojected reflection. Integrate the remaining lower hemisphere here
 // with the same sky, a 1.33 IOR and a roughened pool horizon.
 bool below=captureSea&&d.y<0.&&space<.5;
 if(below){
   d.y=-d.y;
   float wave=noise(d.xz*vec2(3.83,7.32)+d.y*vec2(4.5,31.));
   d=normalize(d+vec3(.013,.083,-.017)*(wave-.5));
 }
 vec3 radiance=vec3(.0);
 // Water covers everything below the horizon, except where it ends in space.
 if(space<1.)radiance=mix(atmosphere(d),horizon*.075,smoothstep(-.015,-.09,d.y))*(1.-space);
 #ifdef ORBIT
 if(space>.0)radiance+=universe(d)*space;
 #endif
 if(below){
   float fresnel=.021+.796*pow(1.-clamp(d.y,.0,1.),5.);
   vec3 scatter=deep*illumination+space*vec3(.008,.012,.018);
   radiance=mix(scatter,radiance,fresnel);
 }
 gl_FragColor=vec4(radiance,1.);
 #include <colorspace_fragment>
}
