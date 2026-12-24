// Offline hemispherical optical-depth tables for sky.frag. No photographs.
// clang++ -O3 -ffast-math -std=c++17 scripts/clouds.cpp -o /tmp/clouds
// /tmp/clouds > /tmp/sky.ppm && cwebp -quiet -q 90 -sharp_yuv /tmp/sky.ppm -o public/stratus.webp
// cwebp -quiet -q 79 -sharp_yuv -resize 2688 630 /tmp/sky.ppm -o public/stratus-compact.webp
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <random>
#include <thread>
#include <vector>
using namespace std;

constexpr int W=6144,H=1440,N=128;
float lattice[N][N][N];
uint8_t pixels[H][W][3];
float sat(float n){return clamp(n,0.f,1.f);}
float smooth(float t){return t*t*(3.f-2.f*t);}
float lerp(float a,float b,float f){return a+(b-a)*f;}
float noise(float x,float y,float z) {
  int i=floorf(x),j=floorf(y),k=floorf(z);
  float a=smooth(x-i),b=smooth(y-j),c=smooth(z-k);
  auto layer=[&](int s){
    auto row=[&](int l){auto &p=lattice[s&127][l&127];return lerp(p[i&127],p[(i+1)&127],a);};
    return lerp(row(j),row(j+1),b);
  };
  return lerp(layer(k),layer(k+1),c);
}
struct V {
  float x,y,z;
  V operator+(const V &a)const{return {x+a.x,y+a.y,z+a.z};}
  V operator*(float a)const{return {x*a,y*a,z*a};}
  float sample()const{return noise(x,y,z);}
  V turn()const{return {1.86f*x-.88f*z,2.01f*y,.88f*x+1.86f*z};}
};
// Positions in kilometres. Cellular banks with a stratified base and turbulent edges.
float density(V p,int octaves){
  float d=(p.y-1.26f);
  V q=p*1.41f;
  float broad=(q*.34f).sample();
  float m=(q+V{.4f*broad,5.f,.22f*broad}).sample();
  float bottom=1.12f+.35f*m+.19f*broad;
  float base=sat((p.y-bottom)*11.f);
  if(base<=0)return 0;
  float v=-.066f+broad*.68f+m*.98f-d*.36f-.42f*d*d;
  if(v<-.57f)return 0;
  q=q.turn()+V{.18f*m,1.73f,.24f*m};
  float weight=.556f;
  for(int i=0;i<octaves;i++) {
    float f=q.sample();
    v+=weight*f;
    if(v < -weight*.7f) return 0;
    q=q.turn()+V{1.6f,4.1f,1.47f};
    weight*=.658f;
  }
  return sat(v*2.7f)*base;
}
void bake(int thread) {
  for(int y=thread;y<H;y+=8){
    // Spend more samples close to the horizon. The visible sky and
    // below-cloud shadow rays use the same inverse in sky.frag.
    float s=(y+.5f)/H;
    float h=.015f+1.555796327f*s*(.253f+.747f*s);
    float u=sinf(h);
    if(u<.025f)u=.025f;
    for(int x=0;x<W;x++){
      float a=((x+.5f)/W-.5f)*6.2831853f;
      // Transport along the local forward-scattering direction.
      // The real sun/eye angle and source radiance enter at run time.
      V sun={.9656f*sinf(a-.052f),.26f,-.9656f*cosf(a-.052f)};
      V dir={sinf(a)*cosf(h),u,-cosf(a)*cosf(h)};
      float opacity=0, direct=0, ambient=0;
      float stride=.009f+.00191f/u;
      float jitter=fmodf(float((x*3761+y*3529)%1237)/1237.f,1.f);
      for(float t=.81f/u+stride*jitter;t<2.66f/u&&opacity<.997f;t+=stride){
        V p=dir*t;
        float rho=density(p,7);
        if(rho<.005f)continue;
        float ds=.019f, l=.0095f, shadow=0;
        for(int i=0;i<9;i++){
          shadow+=density(p+sun*l,i<2?6:i<5?4:2)*ds;
          l+=ds;ds*=1.6f;
        }
        float extinction=1.f-expf(-rho*stride*17.8f);
        float contribution=extinction*(1.f-opacity);
        float scatter=.81f*expf(-12.3f*shadow)+.19f*expf(-2.65f*shadow);
        float above=.47f*density(p+V{.026f,.111f,.008f},4)+
                    .33f*density(p+V{-.063f,.213f,.023f},3)+
                    .20f*density(p+V{.069f,.423f,-.073f},3);
        float bounce=sat(.122f+.177f*(p.y-.86f)+.15f*(1.f-rho)+.09f*scatter+.44f*(1.f-above));
        direct+=contribution*scatter;
        ambient+=contribution*bounce;
        opacity+=contribution;
      }
      auto& rgb=pixels[H-1-y][x];
      rgb[0]=uint8_t(255*sat(opacity));
      rgb[1]=uint8_t(255*sat(direct));
      rgb[2]=uint8_t(255*sat(ambient));
    }
  }
}
int main(){
  mt19937 gen(4519);
  for(auto &plane:lattice)for(auto &line:plane)for(auto &v:line)v=gen()/float(gen.max())-.5f;
  thread workers[8];
  for(int i=0;i<8;i++)workers[i]=thread(bake,i);
  for(auto &w:workers)w.join();
  printf("P6\n%d %d\n255\n",W,H);
  fwrite(pixels,1,sizeof(pixels),stdout);
}
