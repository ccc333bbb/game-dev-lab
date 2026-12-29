// Wangyun Village dawn - original procedural C++ film prototype.
// Inspired by style recipes #473 (ink wash), #570 (aerial perspective),
// #300 (lantern glow) from cpp-3d-styles; no code copied from that repo.
// Outputs packed RGB24 frames to stdout: W H FPS FRAMES via argv.
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <algorithm>
using namespace std;
int W=960,H=540;
struct Col{float r,g,b;};
Col mixc(Col a,Col b,float t){t=clamp(t,0.f,1.f);return{a.r+(b.r-a.r)*t,a.g+(b.g-a.g)*t,a.b+(b.b-a.b)*t};}
float clampf(float x,float a,float b){return max(a,min(b,x));}
float smooth(float a,float b,float x){float t=clampf((x-a)/(b-a),0,1);return t*t*(3-2*t);}
float hashf(int x,int y){unsigned n=(unsigned)x*374761393u+(unsigned)y*668265263u;n=(n^(n>>13))*1274126177u;return ((n^(n>>16))&0xffff)/65535.f;}
struct FB{
 vector<Col> p;
 FB(){p.assign(W*H,{0,0,0});}
 void blend(int x,int y,Col c,float a){
   if(x<0||y<0||x>=W||y>=H||a<=0)return; a=clampf(a,0,1);
   Col&d=p[y*W+x]; d=mixc(d,c,a);
 }
 void rect(float x0,float y0,float x1,float y1,Col c,float a=1){
   for(int y=(int)floor(y0);y<ceil(y1);y++)for(int x=(int)floor(x0);x<ceil(x1);x++)blend(x,y,c,a);
 }
 void ellipse(float cx,float cy,float rx,float ry,Col c,float a=1,float shade=0){
   for(int y=(int)floor(cy-ry);y<=ceil(cy+ry);y++)for(int x=(int)floor(cx-rx);x<=ceil(cx+rx);x++){
     float dx=(x-cx)/rx,dy=(y-cy)/ry,d=dx*dx+dy*dy; if(d>1)continue;
     float edge=smooth(1,0.92,d);
     Col cc=c;
     if(shade>0){float lit=clampf(0.5-0.55*dx-0.75*dy,0,1); cc=mixc(mixc(c,{0,0,0},0.35*shade),mixc(c,{1,0.95,0.85},0.45*shade),lit);}
     blend(x,y,cc,a*edge);
   }
 }
 void circle(float cx,float cy,float r,Col c,float a=1){ellipse(cx,cy,r,r,c,a);}
 void capsule(float x0,float y0,float x1,float y1,float r,Col c,float a=1){
   float minx=min(x0,x1)-r,maxx=max(x0,x1)+r,miny=min(y0,y1)-r,maxy=max(y0,y1)+r;
   float vx=x1-x0,vy=y1-y0,len2=vx*vx+vy*vy+1e-6;
   for(int y=(int)floor(miny);y<=ceil(maxy);y++)for(int x=(int)floor(minx);x<=ceil(maxx);x++){
     float t=clampf(((x-x0)*vx+(y-y0)*vy)/len2,0,1);
     float dx=x-(x0+vx*t),dy=y-(y0+vy*t),d=sqrt(dx*dx+dy*dy);
     blend(x,y,c,a*smooth(r,r*0.75,d));
   }
 }
 void poly(vector<pair<float,float>> v,Col c,float a=1){
   float miny=1e9,maxy=-1e9; for(auto&q:v){miny=min(miny,q.second);maxy=max(maxy,q.second);}
   for(int y=(int)floor(miny);y<=ceil(maxy);y++){
     vector<float> xs;
     for(size_t i=0;i<v.size();i++){auto A=v[i],B=v[(i+1)%v.size()];
       if((A.second<=y&&B.second>y)||(B.second<=y&&A.second>y))
         xs.push_back(A.first+(y-A.second)/(B.second-A.second)*(B.first-A.first));}
     sort(xs.begin(),xs.end());
     for(size_t i=0;i+1<xs.size();i+=2)rect(xs[i],y,xs[i+1],y+1,c,a);
   }
 }
};
float bridgeY(float x){ // deck height, arch peak centre
 float u=(x-180.f)/600.f; u=clampf(u,0,1);
 return 392.f-72.f*sin(u*M_PI);
}
void house(FB&f,float x,float y,float s,Col wall,Col roof,float lit){
 f.rect(x,y-38*s,x+74*s,y,wall);
 f.poly({{x-8*s,y-38*s},{x+37*s,y-64*s},{x+82*s,y-38*s}},roof);
 f.poly({{x-8*s,y-38*s},{x+37*s,y-64*s},{x+82*s,y-38*s},{x+74*s,y-33*s},{x+37*s,y-56*s},{x,y-33*s}},mixc(roof,{0,0,0},.25));
 for(int i=0;i<5;i++)f.capsule(x+(6+i*15)*s,y-40*s,x+(20+i*11)*s,y-58*s,1.2*s,mixc(roof,{1,1,1},.12),.5);
 f.rect(x+12*s,y-26*s,x+26*s,y-10*s,mixc(Col{0.25,0.22,0.2},Col{1,0.72,0.35},lit));
 f.rect(x+46*s,y-26*s,x+60*s,y-10*s,mixc(Col{0.25,0.22,0.2},Col{1,0.72,0.35},lit*.85));
 f.rect(x+31*s,y-24*s,x+43*s,y,mixc(wall,{0,0,0},.45));
}
void pine(FB&f,float x,float y,float s,Col c){
 f.capsule(x,y,x+4*s,y-46*s,3*s,mixc(c,{0,0,0},.3));
 for(int i=0;i<4;i++){float yy=y-(30+i*14)*s,w=(34-i*6)*s;
   f.poly({{x-w,yy},{x+4*s,yy-18*s},{x+w,yy}},c,.92);}
}
void lantern(FB&f,float x,float y,float on,float t){
 if(on>0.01){
   for(int r=46;r>0;r-=4)f.circle(x,y,r,{1,0.62,0.25},0.035*on*(1-r/52.f));
 }
 f.capsule(x,y-26,x,y-12,2,{0.16,0.12,0.1});
 f.ellipse(x,y,11,14,mixc(Col{0.45,0.2,0.16},Col{1,0.55,0.22},on),1,.5);
 for(int i=-2;i<=2;i++)f.capsule(x+i*4,y-13,x+i*4,y+13,0.8,mixc(Col{0.3,0.12,0.1},Col{0.75,0.3,0.12},on),.65);
 f.rect(x-7,y-16,x+7,y-12,{0.2,0.14,0.1}); f.rect(x-7,y+12,x+7,y+16,{0.2,0.14,0.1});
 f.capsule(x,y+16,x+sin(t*2+x)*2,y+26,1.4,{0.8,0.25,0.18});
 if(on>0.01)f.circle(x,y,4.5,{1,0.9,0.6},.9*on);
}
void dog(FB&f,float x,float groundY,float run,float t,float flip){
 // contact shadow first
 f.ellipse(x,groundY+3,44,7,{0.05,0.08,0.08},.35);
 float bob=run>0?fabs(sin(t*11))*5:sin(t*2)*1.2;
 float y=groundY-34-bob;
 Col gold{0.86,0.58,0.24},dark{0.62,0.38,0.16},cream{0.98,0.85,0.58};
 float wag=sin(t*(run>0?14:6))*10;
 // tail plume behind
 f.capsule(x-38*flip,y-4,x-66*flip,y-22+wag*.4,9,dark);
 f.capsule(x-52*flip,y-12,x-74*flip,y-24+wag*.5,6,cream,.9);
 // far legs
 for(int i=0;i<2;i++){
   float hx=x+(i?26:-26)*flip, ph=t*11+(i?0:M_PI);
   float fx=hx+(run>0?sin(ph)*22*flip:0), fy=groundY-(run>0?max(0.f,cos(ph))*12:0);
   f.capsule(hx,y+14,(hx+fx)/2+4*flip,(y+fy)/2,6.5,dark);
   f.capsule((hx+fx)/2+4*flip,(y+fy)/2,fx,fy,5.5,dark);
   f.ellipse(fx+4*flip,fy,8,4,dark);
 }
 // body shaded ellipsoid + chest
 f.ellipse(x,y,46,24,gold,1,.85);
 f.ellipse(x+30*flip,y+6,24,19,cream,1,.6);
 f.ellipse(x-6,y-12,34,13,mixc(gold,{1,0.85,0.5},.35),.8,.5);
 // near legs
 for(int i=0;i<2;i++){
   float hx=x+(i?28:-28)*flip, ph=t*11+(i?M_PI:0);
   float fx=hx+(run>0?sin(ph)*24*flip:(i?4:-4)), fy=groundY-(run>0?max(0.f,cos(ph))*13:0);
   f.capsule(hx,y+15,(hx+fx)/2+5*flip,(y+fy)/2,7.5,gold);
   f.capsule((hx+fx)/2+5*flip,(y+fy)/2,fx,fy,6,mixc(gold,cream,.25));
   f.ellipse(fx+5*flip,fy,9,4.5,cream);
 }
 // neck/head
 float hx=x+52*flip,hy=y-22+(run>0?sin(t*11)*2:0);
 f.capsule(x+34*flip,y-6,hx,hy+8,15,gold);
 f.ellipse(hx,hy,23,18,gold,1,.9);
 f.ellipse(hx+20*flip,hy+7,17,10,cream,1,.55); // muzzle
 f.circle(hx+35*flip,hy+4,4.5,{0.12,0.08,0.07}); // nose
 f.circle(hx+7*flip,hy-5,3.4,{0.1,0.07,0.06}); // eye
 f.circle(hx+8*flip,hy-6,1.1,{1,1,1});
 // floppy ear with swing
 float es=sin(t*11-0.7)*(run>0?7:2);
 f.ellipse(hx-8*flip+es*.3,hy+2,10,19,dark,1,.7);
 f.ellipse(hx-8*flip+es*.3,hy-8,11,8,mixc(dark,gold,.4),1,.5);
 // tongue when running
 if(run>0.3)f.ellipse(hx+27*flip,hy+15,8,4.5,{0.92,0.45,0.48},.95);
 // red collar
 f.capsule(hx-17*flip,hy+13,hx-4*flip,hy+22,4,{0.72,0.16,0.14});
}
int main(int argc,char**argv){
 if(argc>4){W=atoi(argv[1]);H=atoi(argv[2]);}
 int fps=argc>3?atoi(argv[3]):24;
 int frames=argc>4?atoi(argv[4]):288;
 float SX=W/960.f,SY=H/540.f;
 vector<unsigned char> out(W*H*3);
 for(int fr=0;fr<frames;fr++){
   float t=fr/(float)fps; float T=t/12.f;
   FB f;
   float dawn=smooth(0,10,t);
   float pan=-14+28*smooth(0,12,t); // slow camera drift, parallax via layer factors
   // sky
   for(int y=0;y<H;y++){
     float v=y/(float)H;
     Col top=mixc({0.16,0.22,0.38},{0.45,0.62,0.78},dawn);
     Col mid=mixc({0.55,0.5,0.55},{0.98,0.8,0.6},dawn);
     Col c=v<0.55?mixc(top,mid,v/0.55):mid;
     for(int x=0;x<W;x++)f.p[y*W+x]=c;
   }
   // sun rising right
   float sunx=(720+pan*.2)*SX,suny=(300-150*dawn)*SY;
   for(int r=120;r>0;r-=6)f.circle(sunx,suny,r*SX,{1,0.72,0.42},0.028*(1-r/130.f)*(0.4+dawn));
   f.circle(sunx,suny,30*SX,mixc({0.95,0.6,0.4},{1,0.88,0.62},dawn),.95);
   // far ink mountains (aerial perspective: desaturated, hazed)
   auto ridge=[&](float base,float amp,Col c,float a,float par,float seed){
     vector<pair<float,float>> v;
     for(int x=0;x<=960;x+=24){
       float y=base-amp*(0.55+0.45*sin(x*0.011+seed)+0.28*sin(x*0.031+seed*2));
       v.push_back({(x+pan*par)*SX,y*SY});
     }
     v.push_back({W,base*SY});v.push_back({0,base*SY});
     f.poly(v,c,a);
   };
   ridge(330,120,mixc({0.42,0.5,0.58},{0.62,0.72,0.76},dawn),.75,.25,1.7);
   // mist band
   for(int i=0;i<26;i++){
     float mx=fmod(i*173+t*9,1100)-70,my=268+hashf(i,3)*46;
     f.ellipse((mx+pan*.35)*SX,my*SY,(90+hashf(i,4)*90)*SX,13*SY,{0.94,0.93,0.88},.16);
   }
   ridge(372,86,mixc({0.25,0.36,0.38},{0.36,0.52,0.5},dawn),.9,.5,4.2);
   // village banks
   f.poly({{0,372*SY},{330*SX,372*SY},{300*SX,430*SY},{0,450*SY}},mixc({0.3,0.42,0.32},{0.45,0.6,0.4},dawn));
   f.poly({{630*SX,372*SY},{(float)W,360*SY},{(float)W,450*SY},{660*SX,430*SY}},mixc({0.3,0.42,0.32},{0.45,0.6,0.4},dawn));
   Col wall=mixc({0.72,0.66,0.56},{0.88,0.82,0.7},dawn),roof=mixc({0.22,0.26,0.3},{0.32,0.38,0.42},dawn);
   float win=smooth(2.5,5,t)*.9;
   house(f,(28+pan*.7)*SX,386*SY,1.05*SX,wall,roof,win);
   house(f,(128+pan*.7)*SX,378*SY,.8*SX,mixc(wall,{0.9,0.8,0.6},.3),roof,win*.8);
   house(f,(782+pan*.7)*SX,382*SY,.95*SX,wall,roof,win);
   house(f,(876+pan*.7)*SX,392*SY,.75*SX,mixc(wall,{0.85,0.75,0.6},.3),roof,win*.7);
   pine(f,(238+pan*.7)*SX,392*SY,1.0*SX,mixc({0.16,0.3,0.24},{0.22,0.44,0.3},dawn));
   pine(f,(742+pan*.7)*SX,390*SY,1.15*SX,mixc({0.16,0.3,0.24},{0.22,0.44,0.3},dawn));
   pine(f,(66+pan*.7)*SX,398*SY,.8*SX,mixc({0.14,0.28,0.22},{0.2,0.42,0.28},dawn));
   // river
   for(int y=(int)(408*SY);y<H;y++){
     float v=(y/SY-408)/132.f;
     Col c=mixc(mixc({0.14,0.3,0.34},{0.2,0.48,0.5},dawn),mixc({0.08,0.18,0.24},{0.13,0.32,0.38},dawn),v);
     for(int x=0;x<W;x++)f.p[y*W+x]=c;
   }
   // sun glitter path
   for(int i=0;i<130;i++){
     float yy=416+hashf(i,7)*112, xx=720+(hashf(i,8)-.5)*(60+(yy-408)*1.4)+sin(t*2+i)*4;
     f.capsule((xx-8-hashf(i,9)*16)*SX,yy*SY,(xx+8+hashf(i,9)*16)*SX,yy*SY,1.3*SY,mixc({1,0.7,0.4},{1,0.9,0.65},dawn),.28*dawn+.08);
   }
   // ripples
   for(int i=0;i<70;i++){
     float yy=418+hashf(i,11)*108, xx=fmod(hashf(i,12)*980+t*(6+hashf(i,13)*10),980)-10;
     f.capsule(xx*SX,yy*SY,(xx+14+hashf(i,14)*26)*SX,yy*SY,1.1*SY,{0.75,0.9,0.88},.16);
   }
   // stone bridge: arch body + deck + rails
   vector<pair<float,float>> arch;
   for(int x=180;x<=780;x+=20)arch.push_back({(x+pan)*SX,bridgeY(x)*SY});
   for(int x=780;x>=180;x-=20){float u=(x-180)/600.f;arch.push_back({(x+pan)*SX,(bridgeY(x)+26+58*sin(u*M_PI))*SY});}
   f.poly(arch,mixc({0.42,0.42,0.4},{0.58,0.57,0.52},dawn));
   // arch opening shadow + stone joints
   f.ellipse((480+pan)*SX,438*SY,150*SX,44*SY,mixc({0.1,0.2,0.22},{0.16,0.34,0.36},dawn),.92);
   for(int x=205;x<780;x+=42)f.capsule((x+pan)*SX,bridgeY(x)*SY,(x+pan)*SX,(bridgeY(x)+30)*SY,1.6*SX,{0.3,0.3,0.28},.45);
   for(int x=180;x<780;x+=18)f.capsule((x+pan)*SX,bridgeY(x)*SY,(x+18+pan)*SX,bridgeY(x+18)*SY,7*SY,mixc({0.55,0.54,0.5},{0.72,0.7,0.64},dawn));
   // rails + posts
   for(int x=196;x<=764;x+=47){
     float y=bridgeY(x);
     f.capsule((x+pan)*SX,y*SY,(x+pan)*SX,(y-30)*SY,3.4*SX,{0.36,0.34,0.32});
     f.circle((x+pan)*SX,(y-32)*SY,5*SX,{0.45,0.43,0.4});
   }
   for(int x=196;x<764;x+=18)f.capsule((x+pan)*SX,(bridgeY(x)-27)*SY,(x+18+pan)*SX,(bridgeY(x+18)-27)*SY,2.6*SY,{0.4,0.38,0.36});
   // dog path: wait left, run bridge 1.6-8.2s, stop right bank, look back tail wag
   float dogx,run=0,flip=1,gy;
   if(t<1.6){dogx=118+pan;gy=392;}
   else if(t<8.2){float u=smooth(1.6,8.2,t);dogx=118+u*712+pan;run=smooth(1.6,2.2,t)*(1-smooth(7.6,8.2,t));gy=dogx-pan<180?392:(dogx-pan>780?390:bridgeY(dogx-pan));}
   else {dogx=830+pan;gy=390;flip=(t>9.2?-1:1);} // turn to look back at village
   // lanterns light as dog passes (story beat), stay lit
   float lx[6]={216,322,428,534,640,744};
   for(int i=0;i<6;i++){
     float on=smooth(lx[i]-40,lx[i]+30,dogx-pan+ (t>=8.2?200:0));
     if(t<1.6)on=0;
     float y=bridgeY(lx[i])-58;
     f.capsule((lx[i]+pan)*SX,bridgeY(lx[i])*SY,(lx[i]+pan)*SX,(y+14)*SY,2.6*SX,{0.3,0.24,0.18});
     lantern(f,(lx[i]+pan)*SX,y*SY,on,t);
     if(on>0.02){ // reflection streak
       for(int k=0;k<9;k++){float yy=424+k*11+sin(t*3+i+k)*2;
         f.capsule((lx[i]+pan-7+hashf(i,k)*14)*SX,yy*SY,(lx[i]+pan+7-hashf(i,k+20)*14)*SX,yy*SY,1.8*SY,{1,0.6,0.28},.3*on*(1-k/10.f));}
     }
   }
   // dog reflection in river when on bridge
   if(dogx-pan>240&&dogx-pan<720){
     f.ellipse(dogx*SX,452*SY,40*SX,8*SY,{0.9,0.62,0.3},.22);
     f.ellipse((dogx+40)*SX,458*SY,16*SX,5*SY,{0.95,0.75,0.45},.18);
   }
   dog(f,dogx*SX,gy*SY,run,t,flip);
   // birds
   for(int i=0;i<5;i++){
     float bx=fmod(120+i*90+t*(16+i*3),1080)-60,by=96+i*22+sin(t*1.4+i)*7;
     float flap=sin(t*7+i*1.7)*5;
     f.capsule((bx-11)*SX,(by-flap)*SY,bx*SX,by*SY,1.8*SX,{0.16,0.2,0.26},.8);
     f.capsule(bx*SX,by*SY,(bx+11)*SX,(by-flap)*SY,1.8*SX,{0.16,0.2,0.26},.8);
   }
   // drifting mist foreground + leaves
   for(int i=0;i<16;i++){
     float mx=fmod(i*211+t*13,1120)-80,my=386+hashf(i,21)*60;
     f.ellipse((mx+pan)*SX,my*SY,(70+hashf(i,22)*80)*SX,10*SY,{0.95,0.94,0.9},.1);
   }
   for(int i=0;i<22;i++){
     float lx2=fmod(hashf(i,31)*960+t*(12+hashf(i,32)*16),980)-10;
     float ly2=120+fmod(hashf(i,33)*300+t*(7+hashf(i,34)*9),330);
     f.ellipse(lx2*SX,ly2*SY,3.4*SX,2*SY,{0.95,0.72,0.45},.5);
   }
   // paper grain + vignette + fade in/out
   float fade=smooth(0,.7,t)*(1-smooth(11.3,12,t)*.85);
   for(int y=0;y<H;y++)for(int x=0;x<W;x++){
     Col&c=f.p[y*W+x];
     float g=(hashf(x,y)-.5)*0.035;
     float dx=x/(float)W-.5,dy=y/(float)H-.5;
     float vig=1-0.34*clampf((dx*dx+dy*dy)*2.2-.25,0,1);
     c.r=clampf((c.r+g)*vig*fade,0,1);c.g=clampf((c.g+g)*vig*fade,0,1);c.b=clampf((c.b+g)*vig*fade,0,1);
     size_t o=((size_t)y*W+x)*3;
     out[o]=(unsigned char)(c.r*255);out[o+1]=(unsigned char)(c.g*255);out[o+2]=(unsigned char)(c.b*255);
   }
   fwrite(out.data(),1,out.size(),stdout);
 }
 return 0;
}
