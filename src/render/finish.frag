uniform sampler2D frame,depthMap,history;
uniform bool encode,accumulate;
uniform mat4 restore;
uniform vec4 lens;
uniform bool occlusion;
float viewDepth(vec2 uv){
 return lens.y*lens.x/(lens.y-texture2D(depthMap,uv).r*(lens.y-lens.x));
}
// Opposite samples cancel the slope on flat decks. Clamp the metric radius
// to reject silhouettes across the horizon and along the wearer's outline.
float cavity(vec2 uv){
 float z=viewDepth(uv);
 if(z>33.)return 1.;
 float blocked=0.;
 for(int i=0;i<8;i++){
   float angle=float(i)*1.94;
   float r=(.025+.018*float(i));
   vec2 offset=vec2(cos(angle),sin(angle))*r*lens.zw/(z*2.);
   vec2 delta=z-vec2(viewDepth(uv+offset),viewDepth(uv-offset));
   vec2 slope=delta*inversesqrt(delta*delta+r*r);
   vec2 valid=1.-smoothstep(vec2(.15),vec2(.51),abs(delta));
   blocked+=clamp(dot(slope,valid)-.08,0.,1.55);
 }
 return 1.-min(.62,blocked*.121)*(1.-smoothstep(12.,33.,z));
}
uniform vec2 pixel;
uniform float motion, exposure, grade, mist;
uniform vec3 veil;
uniform bool full;
uniform sampler2D glare;
uniform float glareGain;
varying vec2 uvScreen;
// Edge-directed reconstruction for single-sample targets. Only integrate along
// contrast discontinuities, so water and the lettering stay sharp.
vec3 reconstruct(vec2 uv,vec3 center) {
  vec3 n=texture2D(frame,uv+vec2(0.,pixel.y)).rgb;
  vec3 s=texture2D(frame,uv-vec2(0.,pixel.y)).rgb;
  vec3 w=texture2D(frame,uv-vec2(pixel.x,0.)).rgb;
  vec3 e=texture2D(frame,uv+vec2(pixel.x,0.)).rgb;
  vec4 l=sqrt(max(vec4(0.),vec4(luminance(n),luminance(s),luminance(w),luminance(e))));
  float v=sqrt(max(.0,luminance(center)));
  float lo=min(v,min(min(l.x,l.y),min(l.z,l.w)));
  float hi=max(v,max(max(l.x,l.y),max(l.z,l.w)));
  float range=hi-lo;
  if(range<max(.064,.19*hi))return center;
  vec2 dir=vec2(l.x-l.y,l.z-l.w);
  dir*=inversesqrt(dot(dir,dir)+.001);
  vec3 sides=texture2D(frame,uv-.6*dir*pixel).rgb+texture2D(frame,uv+.6*dir*pixel).rgb;
  float sub=abs(dot(l,vec4(.25))-v)/max(.01,range);
  return mix(center,sides*.5,.69)+clamp(sub-.38,.0,.29)*((n+e+w+s)*.25-center);
}
// A view- and depth-validated history removes subpixel glitter on distant
// wakes, branches and railings. Reject camera cuts, disocclusions and moving
// foreground. Limit the weight where a sun fleck or racer changes colour.
vec4 temporal(vec2 uv, vec3 rgb){
 float depth=texture2D(depthMap,uv).r;
 float metres=lens.x*lens.y/(lens.y-depth*(lens.y-lens.x));
 vec3 now=sqrt(clamp(rgb,.0,1.));
 float logZ=log2(max(1.,metres))/12.;
 // Include the harbour skyline and the distant iron lattice, excluding sky
 // and distances beyond the 12 stops of the history.
 if(accumulate&&metres>7.4&&metres<min(.95*lens.y,4000.)){
   vec4 ndc=vec4(uv*2.-1.,depth*2.-1.,1.);
   vec4 then=restore*ndc;
   vec2 oldUV=then.xy/then.w*.5+.5;
   float expected=then.w*metres;
   if(expected>7.&&all(greaterThan(oldUV,pixel))&&all(lessThan(oldUV,1.-pixel))){
      vec4 last=texture2D(history,oldUV);
      float delta=abs(log2(expected)-12.*last.a);
      float agree=1.-smoothstep(.04,.18,delta);
      vec3 diff=last.rgb-now;
      float change=max(max(abs(diff.r),abs(diff.g)),abs(diff.b));
      float match=1.-smoothstep(.082,.326,change);
      float distanceWeight=smoothstep(7.4,21.,metres);
      float amount=mix(.21,.662,distanceWeight)*agree*match;
      now+=clamp(diff,vec3(-.124),vec3(.124))*amount;
   }
 }
 return vec4(now,logZ);
}
void main(){
 vec2 uv=uvScreen;
 vec3 color=texture2D(frame,uv).rgb;
 vec2 xy=uv-.5;
 if(occlusion)color*=cavity(uv);
 else if(full)color=max(vec3(0.),reconstruct(uv,color));
 if (full) {
   vec3 halo=vec3(0.);
   // Only highlights contribute. Keep the sky, all text and fine silhouettes clean.
   bool sky=texture2D(depthMap,uv).r>.99999;
   for(int i=0;i<8;i++){
     float u=float(i)+.5;
     // A sparse wide kernel repeats subpixel stars and lensed arcs
     // inside their own shadows. Only spread a few pixels in the sky.
     float r=sky?.86*u+.43:.41*u*u+.5;
     vec2 delta=vec2(cos(u*2.4),sin(u*2.4))*r;
     vec3 sampleColor=texture2D(frame,uv+delta*pixel).rgb;
     halo+=max(vec3(0.),min(sampleColor,vec3(4.))-vec3(1.));
   }
   color+=glareGain>.0?texture2D(glare,uv).rgb*glareGain:halo*.018;
 }
 // Vertex movement is fast in the periphery. Never blur the route or the driver.
 // The faster the boat, the higher up the banks the streaks reach.
 float rise=.4*clamp((motion-1.)*.5,0.,1.);
 float blur=motion*smoothstep(.24,.49,abs(xy.x))*(1.-smoothstep(.12+rise,.58+rise,uv.y));
 // The sky of the space stages is too far away to smear.
 if(glareGain>.0&&texture2D(depthMap,uv).r>.99999)blur=0.;
 vec2 v=vec2(xy.x,uv.y-.65)*blur*.013;
 if(blur>.01){
   vec3 smear=color*.46+.27*(texture2D(frame,uv-v).rgb+texture2D(frame,uv+v).rgb);
   // A longer streak needs more samples, or it falls apart into separate copies.
   if(motion>1.){
     vec3 streak=color;
     for(int i=1;i<5;i++){
       vec2 reach=v*float(i)*.25;
       streak+=texture2D(frame,uv-reach).rgb+texture2D(frame,uv+reach).rgb;
     }
     smear=mix(smear,streak/9.,min(1.,motion-1.));
   }
   color=smear;
 }
 if(mist>.0){
   float d=viewDepth(uv);
   float v=1.-exp(-max(.0,min(182.,d)-14.)*mist*mist*.06);
   float skylight=smoothstep(.62,.945,uv.y);
   v*=1.-.39*skylight*(1.-mist);
   float ripples=sin(uv.x*11.+uv.y*21.)*.39+sin(uv.x*4.-uv.y*7.)*.34+sin(uv.x*28.+uv.y*39.)*.15;
   v=min(1.,v*(.996+.16*ripples*(1.-v)));
   vec3 fogTint=veil*.72+vec3(.021,.022,.022);
   color=mix(color,fogTint,v);
 }
 color*=exposure*(1.05-.62*dot(xy,xy));
 color=(color*(2.51*color+.03))/(color*(2.43*color+.59)+.14);
 float y=luminance(color);
 color=mix(vec3(y),color,grade);
 color+=vec3(.0015,.0035,.0045)*(1.-y)*(1.-y);
 if(encode){gl_FragColor=temporal(uv,color);return;}
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}
