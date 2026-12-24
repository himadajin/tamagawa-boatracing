#include <fog_pars_fragment>
uniform sampler2D grain;
uniform float clock;
varying vec2 current;
varying vec3 faceNormal,eye;
float field(vec2 uv){return texture2D(grain,uv).r;}

// current.x is arc length in metres. current.y is vertical drop / 57 m,
// or signed upstream distance in units of the ballistic throw. Equal
// increments in travel time spread as the water gains vertical speed.
void main(){
 float x=current.x*670.;
 float drop=max(0.,current.y);
 float age=current.y<0.?current.y:sqrt(drop);
 float travel=age-clock*sqrt(9.81/114.);
 float drift=field(vec2(x*.00087,travel*.036));
 float side=field(vec2(x*.0036,.021*travel+.17*drift));
 float sliver=field(vec2(.022*x,.061*travel));
 float warp=(.43+.92*age*age)*(.41*(side-.5)+.29*(drift-.5));
 vec2 p=vec2(x+warp,travel+.0023*(sliver-.5));
 // Deep channels persist while white patches are carried over them.
 float lip=.49*field(vec2(x*.00039,.317))+.31*field(vec2(x*.00162,.426))+.2*field(vec2(x*.0073,.16));
 float wide=field(p*vec2(.0015,.024));
 float detail=field(p*vec2(.0051,.084));
 float boil=field(p*vec2(.0168,.25));
 float bubbles=field(p*vec2(.0437,.517));
 float caustic=field(vec2(.067*x,.225*travel)+.004*vec2(boil,detail));
 vec3 normal=normalize(faceNormal);
 vec3 view=normalize(eye);
 float fresnel=.025+.81*pow(1.-clamp(abs(dot(normal,view)),0.,1.),5.);
 float bath=smoothstep(-.076,.268,age);
 float variation=.38*wide+.27*detail+.24*boil+.11*bubbles;
 float lines=.41*lip+.37*drift+.22*side;
 float air=.54*lines+.46*variation+.078*bath+.179*drop;
 float froth=smoothstep(.451,.653,air);
 float scallop=smoothstep(.305,.64,variation+.056*(caustic-.5));
 vec3 turbidity=mix(vec3(.021,.081,.078),vec3(.097,.236,.211),.55*scallop+.45*lip);
 vec3 reflection=vec3(.41,.494,.535)*(.66+.53*detail);
 vec3 sheet=mix(turbidity,reflection,fresnel);
 float streak=side*.37+.286*wide+.207*detail+.137*bubbles;
 float shadow=.56+.281*abs(dot(normal,normalize(vec3(.72,.48,.39))))+.19*streak;
 vec3 white=mix(vec3(.361,.451,.471),vec3(.947,1.012,1.03),streak);
 white*=.82+.18*scallop+.17*boil+.12*(caustic-.5);
 // Resolve the torn edges of the front as it atomises, then let entrained
 // mist obscure the deep layer in the last third of the fall.
 vec3 color=mix(sheet,white,froth)*shadow;
 color+=vec3(.071,.109,.115)*smoothstep(.46,.83,boil)*bath;
 color=mix(color,vec3(.641,.737,.752),.494*smoothstep(.354,.94,drop+(.23*boil-.11)));
 gl_FragColor=vec4(color,1.);
 #include <fog_fragment>
 #include <colorspace_fragment>
}
