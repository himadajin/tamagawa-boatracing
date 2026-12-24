// Stellar population in spherical coordinates. A normalized PSF keeps faint
// stars visible in the small reflection buffer without inflating their radii.
uniform vec3 galactic;
uniform vec4 spiral;
uniform vec4 visits;
uniform bool economy;
uniform mat3 equator,localGroup;
uniform vec3 galaxyPole;
uniform sampler2D stellarMap;
uniform float catalog;
const float PI_RAD=3.14159265359;
vec3 population(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yxz+33.33);
 return fract((p3.xxy+p3.yxx)*p3.zyx);
}
vec3 stars(vec2 sky,float count,float lens,float threshold){
 vec2 uv=sky*count;
 vec3 h=population(floor(uv));
 vec2 q=fract(uv)-.16-.68*h.xy;
 float mag=h.z;
 float intensity=pow(mag,13.)*1.21+pow(mag,87.)*3.84;
 float visible=smoothstep(threshold-.068,threshold+.067,mag);
 float px=max(.00023,lens)*count;
 float r2=dot(q,q);
 float spot=pow(.000264*count,2.);
 float footprint=.47*px*px+spot;
 float flux=spot/footprint;
 float irradiance=exp(-r2/footprint)*flux+exp(-r2/(footprint*5.27))*.039*sqrt(flux);
 vec3 temperature=mix(vec3(1.,.675,.457),vec3(.54,.75,1.),smoothstep(.08,.74,h.x));
 return temperature*visible*irradiance*intensity;
}
float gas(vec2 p){
 return .46*noise(p)+.28*noise(p*2.197)+.15*noise(p*4.513)+.077*noise(p*10.93)+.033*noise(p*21.1);
}
// A catalogue star is far below the angular resolution of the phone.
// Preserve apparent magnitude as flux and let the pixel filter set its size.
vec3 resolvedStars(vec3 equatorial,float pixel){
 if(catalog<1.)return vec3(0.);
 vec2 address=vec2(fract(atan(equatorial.y,equatorial.x)/TAU),.25+asin(clamp(equatorial.z,-1.,1.))/TAU)*catalog;
 address.y=clamp(address.y,.0,.5*catalog-.001);
 vec4 source=texelFetch(stellarMap,ivec2(floor(address)),0);
 if(source.z<=0.)return vec3(.0);
 vec2 residual=fract(address)-.5-3.*(source.xy-.5);
 residual.x*=length(equatorial.xy);
 vec2 delta=residual*(TAU/catalog);
 float m=8.-9.5*((source.z*255.-1.)/254.);
 float bv=source.w*2.6-.4;
 vec3 ice=mix(vec3(.624,.756,1.),vec3(1.,.952,.891),smoothstep(-.29,.546,bv));
 vec3 hue=mix(ice,vec3(1.,.452,.192),smoothstep(.51,1.689,bv));
 float signal=exp2((3.87-m)*1.328771);
 float radius2=.0000000841;
 float sigma2=radius2+.576*pixel*pixel;
 float q=dot(delta,delta)/sigma2;
 float spot=exp(-q);
 float wings=exp(-.198*q)*.061+exp(-.0326*q)*.0047;
 float power=radius2/sigma2;
 return hue*signal*(spot+max(.0,wings))*.847*power;
}
vec3 starfield(vec3 d,float pixel){
 vec2 coord=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)));
 vec3 nearSky=equator*d;
 vec3 remote=localGroup*d;
 // Lay the faint dust and field stars in the same equatorial frame. During
 // the crossing, blend radiance instead of swinging the camera through space.
 float latitude=dot(nearSky,galaxyPole);
 vec2 v=vec2(dot(d,vec3(.783,.61,.0)),latitude);
 vec2 p=v*vec2(.952,1.97)+vec2(.37,.22);
 p+=(texture2D(ripple,v*.59+.117).bb-.5)*.128;
 float knots=noise(p*12.43+noise(p*2.11)*.33);
 float tide=gas(p*.56);
 float filaments=gas(p*2.1+.166*tide);
 float cloud=gas(p*4.91+.195*filaments);
 float lane=v.y+(tide-.5)*.092+(filaments-.5)*.051;
 float glow=exp(-abs(lane)*12.53)*(.21+filaments*1.14);
 float dust=exp(-abs(lane+.012+(cloud-.5)*.029)*64.)*smoothstep(.215,.66,cloud);
 float album=(.241+tide)*(.21+filaments*.66+cloud*.49);
 vec3 veil=mix(vec3(.021,.033,.047),vec3(.109,.088,.071),smoothstep(.25,.91,album));
 vec3 nebula=veil*glow*album*(1.-.91*dust)+vec3(.003,.004,.009)*cloud;
 nebula*=.727+.51*knots+.12*noise(p*53.);
 float dark=1.-.959*visits.w;
 vec3 background=vec3(.00037,.00063,.00134)+nebula*dark;
 vec3 observed=vec3(0.);
 if(visits.w<1.)observed+=(1.-visits.w)*resolvedStars(nearSky,pixel);
 if(visits.w>0.)observed+=visits.w*resolvedStars(remote,pixel);
 // Unresolved background stars and interstellar dust supplement the bright
 // catalogue. A missing catalogue leaves the sky navigable offline.
 vec3 points=stars(coord,87.,pixel,.868)*(catalog>0.?.31:1.);
 if(!economy)points+=stars(coord,231.,pixel,.966-.119*glow)*(.045+.169*glow);
 if(!economy)points+=stars(coord,419.,pixel,.771)*(.041+.083*glow);
 return background+observed+points*(.87-.41*dust)*(.78+glow*dark*1.04);
}

vec3 andromeda(vec3 d){
 vec3 right=normalize(vec3(-galactic.z,0.,galactic.x));
 vec3 up=cross(right,galactic);
 float z=dot(d,galactic);
 vec2 uv=vec2(dot(d,right),dot(d,up))/max(.01,z)/spiral.x;
 if(dot(uv,uv)>7.)return vec3(0.);
 vec2 v=mat2(spiral.z,spiral.w,-spiral.w,spiral.z)*uv;
 vec2 planar=v*vec2(1.,1./spiral.y);
 float r=length(planar);
 float a=atan(planar.y,planar.x);
 float nucleus=length(v*vec2(1.,1.48));
 float n=gas(planar*.87+.181);
 float h=gas(planar*3.41+n*.203);
 float arms=.5+.5*sin(a*2.+9.8*log(r+.165)+2.73*n);
 float starFormation=(.11+arms*.72)*(.21+1.481*h)*(.49+n*.63);
 float obscured=smoothstep(.33,.73,n+.216*arms)*smoothstep(.04,.163,r);
 vec3 spiralDisc=mix(vec3(.067,.101,.174),vec3(.167,.143,.111),arms)*starFormation;
 spiralDisc*=exp(-r*2.97)*(1.-smoothstep(.63,1.07,r));
 vec3 bulge=vec3(.91,.715,.443)*(.374*exp(-nucleus*12.)+1.91*exp(-nucleus*89.));
 float companion=length((v-vec2(-.073,.186))*vec2(1.14,1.92));
 float satellite=length((v-vec2(.112,-.092))*vec2(1.,1.17));
 vec3 dwarfs=vec3(.63,.492,.377)*(.296*exp(-companion*46.)+.42*exp(-satellite*103.));
 return spiralDisc*2.41+bulge*(1.-.84*obscured)*1.48+dwarfs;
}

// Irregular projected field of remote, unresolvable galaxies. All lengths
// below are in megaparsecs, reduced to a tangent angle at the point of use.
vec3 deepField(vec3 d,float pixel){
 vec2 uv=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)))*47.;
 vec3 h=population(floor(uv)+95.64);
 vec2 q=(fract(uv)-.23-.54*h.yz)/47.;
 vec3 u=population(floor(uv)-32.13);
 float mpc=12.+137.*u.z;
 float major=.006+.021*h.x;
 float angle=TAU*u.x;
 vec2 v=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*q;
 float width=major/mpc;
 float minor=width*(.224+.776*u.y);
 vec2 radii=vec2(width,minor);
 vec2 psf=sqrt(radii*radii+pixel*pixel*.38);
 float luminosity=min(1.,width*minor/(psf.x*psf.y));
 float edge=length(v/psf);
 float core=length(q)/length(psf);
 vec3 amber=mix(vec3(.97,.732,.541),vec3(.47,.716,.912),h.z);
 float fade=(exp(-edge*1.47)*.73+exp(-core*6.72)*.93);
 float mu=length(d-solar);
 float diffraction=exp(-mu*1134.)*1.5;
 vec3 sun=lightColor*(exp(-mu*57.)*.024+exp(-mu*222.)*.11+diffraction);
 return sun+amber*fade*luminosity*(.042+.383*h.x);
}
