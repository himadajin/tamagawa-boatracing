uniform vec3 abyss,discPole,lensRadius;
uniform vec4 geodesicSize;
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
 float impact=length(transverse)*lensRadius.y;
 vec3 tangent=transverse/max(.000001,length(transverse));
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
vec3 universe(vec3 d){
 float pixel=max(length(dFdx(d)),length(dFdy(d)));
 vec3 field=starfield(d,pixel);
 vec3 col=field*max(.0,space-dot(visits,vec4(1.)));
 if(visits.x>.0)col+=visits.x*terra(d,field,pixel);
 if(visits.y>.0)col+=visits.y*ringSystem(d,field,pixel);
 if(visits.z>.0)col+=visits.z*singularity(d,field,pixel);
 if(visits.w>.0)col+=visits.w*(field+andromeda(d)+deepField(d,pixel));
 return mix(horizon,col/max(.00001,space),smoothstep(-.017,.012,d.y));
}
