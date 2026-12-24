// Optional offline bake of the seamless cloud mask used by the sky shader.
// clang++ -O3 -std=c++17 scripts/clouds.cpp -o /tmp/clouds && /tmp/clouds | ffmpeg -i - -q:v 2 public/clouds.jpg
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <random>
#include <thread>
#include <vector>
using namespace std;

constexpr int W=4096, H=832;
struct Puff { float x,y,z,rx,ry,rz; };
vector<Puff> puffs;
float tex[128][128][128];
unsigned char pixels[H][W][3];
float sat(float n) {return clamp(n,0.f,1.f);}
float curve(float n){return n*n*(3-2*n);}
float lerp(float a,float b,float v){return a+v*(b-a);}
float noise(float a,float b,float c) {
  int x=floorf(a),y=floorf(b),z=floorf(c);
  float u=curve(a-x),v=curve(b-y),w=curve(c-z);
  auto plane=[&](int k) {
    auto row=[&](int j) {auto& t=tex[k&127][j&127];return lerp(t[x&127],t[(x+1)&127],u);};
    return lerp(row(y),row(y+1),v);
  };
  return lerp(plane(z),plane(z+1),w);
}
float fbm(float x,float y,float z) {
  float out=0,s=1;
  for(int i=0;i<6;i++,s*=.51f,x*=2,y*=2,z*=2) out+=s*noise(x,y,z);
  return out;
}
void stripe(int start) {
  for(int ix=start;ix<W;ix+=6) {
    vector<Puff> local;
    for(auto p:puffs) if(abs(p.x-ix)<p.rx+85) local.push_back(p);
    for(int iy=0;iy<H;iy++) {
      float x=ix, y=iy;
      float k=fbm(x/64,y/62,32);
      float du=29*k, dv=20*fbm(x/64,y/57,88);
      float high=fbm((x+.45f*y)/128,y/25+1.3f*noise(x/128,y/120,67),0);
      float a=0,l=0;
      auto density=[&](float sx,float sy,float sz,bool fine){
        float d=-1000;
        for(const auto& p:local) {
          float dx=(sx+du-p.x)/p.rx,dy=(sy+dv-p.y)/p.ry,dz=(sz-p.z)/p.rz;
          float s=1-dx*dx-dy*dy-dz*dz;
          d=max(d,s*p.ry*.52f);
        }
        if(d < -44) return 0.f;
        float n= fine ? fbm(sx/32,sy/30,sz/36) : noise(sx/32,sy/30,sz/36);
        return sat((d+18*n+1)/14)*sat((sy+30+k*10)/46);
      };
      if(iy<560)for(float z=145+2*k;z>=-144 && a<.997;z-=4) {
        float f=density(x,y,z,true);
        if (f<=.01f) continue;
        float shade=0;
        for(float s: {6.f,16.f,31.f,55.f,93.f}) shade+=density(x+s*.6f,y+s,z+s*.25f,false);
        float lit=.28f+.67f*expf(-.7f*shade)+.17f*sat(y/230)+.18f*(1-f);
        float op=(1-a)*sat(f*.65f);
        a+=op;
        l+=op*sat(lit);
      }
      float cirrus=sat((high-.24f)*1.1f)*sat((y-40)/300);
      auto& pixel=pixels[H-1-iy][ix];
      pixel[0]=(unsigned char)(255*sat(a));
      pixel[1]=(unsigned char)(255*sat(l));
      pixel[2]=(unsigned char)(255*cirrus);
    }
  }
}
int main() {
  mt19937 gen(831);
  auto rnd=[&](){return gen()/float(gen.max());};
  for(auto& plane:tex)for(auto& row:plane)for(auto& n:row)n=rnd()-.5f;
  auto add=[](Puff p) {
    for(int i=-1;i<=1;i++) {auto q=p;q.x+=i*W;puffs.push_back(q);}
  };
  for(int i=0;i<47;i++) add({i*W/47.f,7+34*rnd(),-86,67+112*rnd(),30+35*rnd(),38});
  for(auto c:vector<array<float,2>>{{65,145},{475,228},{800,163},{1350,72},{1610,230},{1800,155},{2280,310},{2520,141},{2810,202},{3130,155},{3670,281},{3890,168}}) {
    auto x=c[0], h=c[1];
    for(int i=0;i<22;i++) {
      float s=2*rnd()-1, y=(.12f+.69f*rnd())*(1-s*s);
      float r=h*(.14f+.21f*rnd());
      add({x+s*h*.9f,40+y*h,-70+rnd()*124,1.45f*r,r,r});
    }
  }
  thread workers[6];
  for(int i=0;i<6;i++)workers[i]=thread(stripe,i);
  for(auto& w:workers)w.join();
  printf("P6\n%d %d\n255\n",W,H);
  fwrite(pixels,1,sizeof(pixels),stdout);
}
