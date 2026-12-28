// Original Ambientar site study. Right-handed world: x east, y north, z up.
const {sin,cos,sqrt,hypot,PI,max,min,abs,floor,pow}=Math;
const clamp=x=>max(0,min(1,x)),ease=x=>(x=clamp(x), x*x*(3-2*x)),mix=(a,b,t)=>a+(b-a)*t;
export function model(cfg,W){
 const H=W*16/9,S=1024,sea=cfg.landscape==='playa',D=new Float32Array(2400000),out=Buffer.alloc(W*H*3),lamps=new Uint8Array(W*H),dep=new Float32Array(W*H),sm=new Float32Array(S*S);
 let n=0,seed=cfg.seed|0;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
 const tint=(c,k)=> (min(255,((c>>16)&255)*k)<<16)|(min(255,((c>>8)&255)*k)<<8)|min(255,(c&255)*k);
 function tri(a,b,c,col,light=0){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
  let X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u;
  const len=sqrt(X*X+Y*Y+Z*Z)||1;
  let k=.76+.13*Z/len+.30*max(0,(-.56*X-.37*Y+.74*Z)/len);
  for(const p of [a,b,c]){D[n++]=p[0];D[n++]=p[1];D[n++]=p[2]}
  D[n++]=((col>>16)&255)*k; D[n++]=((col>>8)&255)*k; D[n++]=(col&255)*k; D[n++]=light;
 }
 function quad(a,b,c,d,col,l=0){tri(a,b,c,col,l);tri(a,c,d,col,l)}
 function box(x,y,z,w,d,h,c,l=0,ang=0,slope=0){
  let X=cos(ang)*w*.5,Y=sin(ang)*w*.5,U=-sin(ang)*d*.5,V=cos(ang)*d*.5;
  const A=[x-X-U,y-Y-V,z-slope],B=[x+X-U,y+Y-V,z-slope],C=[x+X+U,y+Y+V,z+slope],E=[x-X+U,y-Y+V,z+slope];
  const [a,b,f,g]=[A,B,C,E].map(p=>[p[0],p[1],p[2]+h]);
  quad(a,b,f,g,c,l);quad(A,B,b,a,c,l);quad(B,C,f,b,c,l);quad(C,E,g,f,c,l);quad(E,A,a,g,c,l);
 }
 function line(a,b,w,c,l=0,h=.045){let x=b[0]-a[0],y=b[1]-a[1];box((a[0]+b[0])/2,(a[1]+b[1])/2,a[2],hypot(x,y)+.025,w,h,c,l,Math.atan2(y,x))}
 function stone(x,y,z,r,col,scale=1,N=6){
  const top=[x,y,z+r*scale],base=[x,y,z-r*.86*scale],start=rnd()*PI;
  let ring=[];
  for(let j=0;j<N;j++){let a=start+j*PI*2/N,R=r*(.8+.32*rnd());ring.push([x+cos(a)*R,y+sin(a)*R,z+r*(rnd()-.45)*.43*scale])}
  for(let j=0;j<N;j++){let a=ring[j],b=ring[(j+1)%N],k=.87+.17*rnd();tri(a,b,top,tint(col,k));tri(b,a,base,tint(col,k*.8))}
 }
 function tree(x,y,r,palm=false){
  let h=r*(1.55+rnd()), c=[0x4a7047,0x64834a,0x98a74e,0x385f49,0x79954e,0x406b51][floor(rnd()*6)];
  box(x,y,-.1,r*.18,r*.18,h+.2,0x775338);
  if(palm){
   for(let j=0;j<12;j++){let a=j*2.4,R=r*(1+rnd()*.7),b=[x,y,h],leaf=(k,w,Z)=>[x+R*(k*cos(a)-w*sin(a)),y+R*(k*sin(a)+w*cos(a)),h+Z*r],A=leaf(.47,.105,.24),B=leaf(.47,-.105,.24),C=leaf(.5,0,.39),tip=leaf(1,0,-.35+rnd()*.56);
    tri(b,B,C,c);tri(b,C,A,tint(c,1.23));tri(C,B,tip,c);tri(C,tip,A,tint(c,1.2))}
  }else{
   for(let j=0;j<5;j++){let a=j*2.4;stone(x+.56*r*cos(a),y+.56*r*sin(a),h+r*rnd()*.32,r*(.52+rnd()*.38),tint(c,.82+.22*rnd()),.93,7)}
   stone(x,y,h+.56*r,r*.88,tint(c,1.15),.94,8)
  }
 }
 const river=y=>sea?2+sin(y*.25)*.65:1.2+sin(y*.34)*1.1+.3*cos(.73*y);
 function site(){
  box(0,0,-1,100,100,.74,sea?0x48b9bb:0x418d89);
  for(let j=-46;j<46;j++){
   let y=j*.65,a=river(y),b=river(y+.65);
   for(let s of sea?[-1]:[-1,1]){
    let lo=a+s*1.22,hi=b+s*1.22,l=lo+s*(sea?5:1.1),u=hi+s*(sea?5:1.1);
    function strip(x,x2,Y,Y2,z,Z,c){let A=[x,y,z],B=[Y,y,Z],C=[Y2,y+.65,Z],E=[x2,y+.65,z];if(s===1)quad(A,B,C,E,c);else quad(E,C,B,A,c)}
    strip(lo,hi,l,u,-.32,0,sea?0xeed193:0x839355);
    strip(l,u,42*s,42*s,0,0,sea?0xc0be77:0x8d9f5d);
    strip(lo-s*.58,hi-s*.58,lo,hi,-.249,-.249,sea?0x99d8c9:0x69aba0);
    if(!sea){stone(lo+.15*rnd(),y,-.15,.12+rnd()*.4,0xaaa68d,.76);if(rnd()<.69)stone(l,y,.08,.18+rnd()*.42,0x497746,.9)}
    else line([lo+.12,y,-.21],[hi+.12,y+.65],.12,0xe9f6dc)
   }
  }
  for(let i=0;i<535;i++){
   let x=rnd()*52-26,y=rnd()*55-26;
   if((sea&&x>-10&&abs(y)<14)||(sea&&x>0)||(!sea&&abs(x-river(y))<2.4))continue;
   if(abs(y)<13&&abs(x)<11.6)continue;
   if(y< -11&&abs(x)<11)continue;
   tree(x,y,1.1+rnd()*1.34,sea||rnd()<.21)
  }
  for(let i=0;i<640;i++){
   let x=rnd()*34-17,y=rnd()*36-18;
   if(sea?x>river(y)-2:abs(x-river(y))<2)continue;
   let r=rnd()*.32;
   stone(x,y,.012,r+.08,rnd()>.55?0x707e44:0x466937,rnd()*.95,5);
  }
  for(let y of [-11,-3.9,3.8,11.6]){
   tree(-6.4,y,1,true);tree(-3.35,y,1.22,true);
   if(!sea)tree(9.6,y,1.3,true);for(let i=0;i<17;i++)stone(-7.6+rnd()*5.6,y+rnd()*.9-.45,.18,.22+rnd()*.51,0x557b3b,.97)
  }
  for(let i=0;i<26;i++)box(-9.55,-19.5+i*.29,.025,2,.25,.08,0xc8a478)
 }
 site();const base=n;
 function cabin(x,y,k,roof=1){
  if(k<=.001)return;
  const wood=0xb47444,dark=0x4a3526,trim=0x263630;
  function b(X,Y,Z,w,d,h,c,l=0,s=0){box(x+X,y+Y,Z*k,w,d,h*k,c,l,0,s*k)}
  for(let X of [-2.16,0,2.16])for(let Y of [-2.2,.1,2.2])b(X,Y,0,.18,.18,.94,dark);
  b(0,0,.8,4.92,5,.22,dark);
  for(let j=0;j<25;j++)b(0,-2.4+.2*j,1.02,4.92,.191,.052,tint(0xd69d63,1-.1*(j%3)),0);
  b(-.65,2.22,1.07,3.42,.13,2.37,0xe4c7a0);b(-2.24,.66,1.07,.13,3.24,2.36,wood);
  b(-.55,.88,1.09,1.99,2.12,.38,0x7a4a2c);b(-.55,.88,1.47,1.95,2.06,.21,0xffefd6);b(-.55,.3,1.68,1.95,.68,.045,0x7d956c);
  for(let X of [-1.03,-.06])b(X,1.52,1.68,.8,.42,.12,0xfff7df);
  b(1.6,1.6,1.07,1.21,1.2,2.31,0xd8b184);b(1.6,1.6,3.38,1.04,1.02,.03,0x725540);
  for(let i=0;i<10;i++)b(-2.34,-.9+.34*i,1.09,.13,.15,2.46,0xf1bb83);
  for(let X of [-2.19,-.96,.06,1.1,2.2])b(X,-1.02,1.07,.078,.09,2.55,trim);
  for(let Y of [-.98,.12,.98,2.23])b(2.22,Y,1.07,.09,.09,2.4,trim);
  b(2.18,1.57,1.12,.034,1.14,2.19,0x56777a,.5);
  for(let X of [-1.55,.04]){b(X,-1.79,1.18,.59,.55,.25,wood);b(X,-1.56,1.39,.6,.1,.48,0xe6d2a8);b(X,-1.85,1.43,.58,.47,.1,0xffeac4)}
  b(-.78,-1.8,1.08,.4,.4,.52,dark);b(-.78,-1.8,1.6,.36,.36,.06,0xffbf67,1);
  for(let i=0;i<=6;i++)b(-2.37+i*.79,-2.45,1.07,.045,.045,.83,trim);
  b(0,-2.45,1.9,4.8,.07,.07,dark);
  for(let Y of [-2.24,2.17])for(let X of [-2.26,2.26])b(X,Y,1.07,.135,.135,Y<0?2.95:2.42,dark);
  b(.4,2.11,1.5,.52,.12,1.43,0xffcc80,1);
  for(let i=0;i<6;i++)b(-2.57-.24*i,-1.75,.85-i*.16,.25,1.3,.18,0xd1985f);
  if(roof>0){
   const z=3.69+6*(1-roof);let d=5.18*roof;
   b(0,0,z,5.55,d,.16,wood,0,-.36*roof);
   b(0,0,z+.16,5.56,d,.09,0x3a5250,0,-.36*roof);
   for(let i=0;i<=18;i++)b(-2.74+.305*i,0,z+.25,.045,d,.055,0x76918a,0,-.36*roof)
  }
 }

 let cx,cy,cz,A,B,U,V,F,night;
 function project(x,y,z){x-=cx;y-=cy;z-=cz;return [W*.5+F*(x*A+y*B),H*.5+F*(U*(x*B-y*A)-V*z),V*(x*B-y*A)+U*z]}
 function draw(sh){
  const L=sh?S:W,M=sh?S:H,buf=sh?sm:dep;
  buf.fill(-1e4);const p=new Float64Array(9),sc=S/48;
  for(let i=0;i<n;i+=13){
   for(let j=0;j<9;j+=3){
    const x=D[i+j],y=D[i+j+1],z=D[i+j+2];
    if(sh){p[j]=S*.5+sc*(x+.76*z);p[j+1]=S*.5+sc*(y+.5*z);p[j+2]=z}
    else{let q=(x-cx)*B-(y-cy)*A;p[j]=W*.5+F*((x-cx)*A+(y-cy)*B);p[j+1]=H*.5+F*(U*q-V*(z-cz));p[j+2]=V*q+U*(z-cz)}
   }
   const x=p[0],y=p[1],z=p[2],a=p[3]-x,b=p[4]-y,c=p[5]-z,d=p[6]-x,e=p[7]-y,f=p[8]-z,det=a*e-b*d;
   if(abs(det)<.001)continue;
   const y1=max(0,Math.ceil(min(y,p[4],p[7]))),y2=min(M-1,floor(max(y,p[4],p[7])));
   if(y2<y1||min(x,p[3],p[6])>L||max(x,p[3],p[6])<0)continue;
   const zx=(c*e-b*f)/det,zy=(f*a-c*d)/det;
   const R=D[i+9],G=D[i+10],Bl=D[i+11],glow=D[i+12];
   for(let v=y1;v<=y2;v++){
    let left=L,right=-1;
    for(let j=0;j<9;j+=3){
     let k=j===6?0:j+3,Y=p[j+1],Y2=p[k+1];
     if((v>=Y&&v<Y2)||(v>=Y2&&v<Y)){
      let edge=p[j]+(v-Y)*(p[k]-p[j])/(Y2-Y);left=min(left,edge);right=max(right,edge)
     }
    }
    let end=min(L-1,floor(right)),begin=max(0,Math.ceil(left)),depth=z+zx*(begin-x)+zy*(v-y);
    for(let u=begin;u<=end;u++,depth+=zx){
     let id=v*L+u;if(depth<buf[id])continue;buf[id]=depth;
     if(!sh){out[id*3]=min(255,R);out[id*3+1]=min(255,G);out[id*3+2]=min(255,Bl);lamps[id]=glow>0}
    }
   }
  }
 }
 function finish(t){
  for(let v=0;v<H;v++){
   let dv=(v-H*.5)/F,g=1-.26*pow(abs(v/H-.48)*2,3),veil=15*max(0,1-3*v/H);
   for(let u=0;u<W;u++){
    let i=v*W+u,idx=i*3,q=dep[i],glow=lamps[i];
    if(glow){out[idx]=255;out[idx+1]=196;out[idx+2]=101;continue}
    let du=(u-W*.5)/F,dx=U*dv+V*q,Z=cz-V*dv+U*q,X=cx+A*du+B*dx,Y=cy+B*du-A*dx;
    let sx=512+21.33333*(X+.76*Z),sy=512+21.33333*(Y+.5*Z);
    let a=floor(sx),b=floor(sy),ii=a+b*S,fx=sx-a,fy=sy-b,m=Z+.093;
    let shadow=(1-fy)*((sm[ii]>m)*(1-fx)+(sm[ii+1]>m)*fx)+fy*((sm[ii+S]>m)*(1-fx)+(sm[ii+S+1]>m)*fx);
    let light=(1-.4*shadow)*g*(1-.34*(u/W-.5)**2);
    let spec=0;
    if(Z<-.19||(Z>.015&&Z<.02)){
     let w=sin(Y*15+X*3+t*3+sin(13*X))+sin(Y*6.8-X*3.9+t*1.4);
     spec=w>1.77?60:w*5;
    }
    let warm=0;
    if(night>.001){let xx=X+5.1-.18*Y,yy=Y+1.7-7.5*Math.round((Y+1.7)/7.5);
     if(abs(Y)<11.5)warm=night*max(0,1-abs(xx)*.25)*max(0,1-abs(yy)*.39)*max(0,1-abs(Z-1.33)*.41);
    }
    const grain=(((u*73+v*179+(u*v)%37)%23)-11)*.21;
    out[idx]=min(255,max(0,(light*out[idx]+veil+spec)*(1-.76*night)+warm*205+grain));
    out[idx+1]=min(255,max(0,(light*out[idx+1]+veil+spec)*(1-.61*night)+warm*103+grain));
    out[idx+2]=min(255,max(0,(light*out[idx+2]+veil+spec+shadow*8)*(1-.35*night)+night*22+warm*32+grain))
   }
  }
 }

 function frame(t){
  n=base;seed=8390;
  const T=(a,b)=>ease((t-a)/(b-a));
  function shot(from,to,a,b){
   let p=clamp((t-from)/(to-from));p=.62*p+.38*ease(p);
   let [x,y,z,ang,el,span]=a.map((v,i)=>mix(v,b[i],p));cx=x;cy=y;cz=z;
   A=cos(ang);B=sin(ang);U=sin(el);V=cos(el);F=W/span;
  }
  if(t<3.65)shot(0,3.65,[-5,0,1.9,.73,.6,17.9],[-4.6,0,1.6,.45,.91,17]);
  else if(t<7.45)shot(3.65,7.45,[0,0,.4,.06,1.49,27],[sea?-1:2,0,0,.01,1.46,22]);
  else if(t<11.55)shot(7.45,11.55,[-1,-5,.7,.07,1.32,24],[-.35,-5.6,.65,.15,1.32,20.9]);
  else if(t<15.65)shot(11.55,15.65,[sea?-2:0,-6,.8,-.43,.73,10],[sea?-2:0,-6,.8,-.12,.84,14]);
  else if(t<23.65)shot(15.65,23.65,[0,0,.85,.05,1.51,25],[-5.4,0,.3,.04,1.4,17.4]);
  else if(t<27.7)shot(23.65,27.7,[-5.3,0,1.3,.32,.95,17],[-4.55,.2,1.5,.70,.64,18.7]);
  else if(t<31.55)shot(27.7,31.55,[-1.4,0,.75,.14,1.12,13],[-.6,0,.45,.01,1.49,17.2]);
  else if(t<37.5)shot(31.55,37.5,[-5.1,0,1.6,.42,.92,8.65],[-5.1,0,1.65,.94,.44,10.2]);
  else shot(37.5,42,[-5,0,1.4,.73,.49,19],[-5,0,1.5,.59,.64,18.6]);
  night=T(34.4,38.9)*.95;
  function route(points,progress,col,w,level){
   for(let i=1;i<points.length;i++){
    let p=clamp(progress*(points.length-1)-i+1);if(p<=0)continue;
    const [x,y]=points[i-1],[u,v]=points[i];
    line([x,y,level],[mix(x,u,p),mix(y,v,p)],w,col,0,.06);
   }
  }
  const before=t>3.64&&t<15.65,first=sea?-2.15:6.7;
  for(let i=0;i<3;i++){
   let y=(i-1)*7.5,final=-5.1+.18*y;
   let x=t<=3.64?final:mix(first,final,T(15.8+i*.54,17.1+i*.54));
   let k=t<=3.64?1:T(3.7+i*.52,4.33+i*.52);
   let roof=t>=31.55&&t<34.8&&i===1?T(33.35,34.8):1;
   cabin(x,y,k,roof);
   if(t>=23.8&&t<27.7){
    let k=T(23.8+.47*i,24.8+.47*i);
    for(let j=-1;j<=1;j++){let X=x+2.45,Y=y-1.55;
     if(k>.02)line([X,Y,1.69],[X+4.6*k,Y+k*(j*1.57-.5)],.068,0xffc346,1)}
   }
  }
  if(before||t>=15.65&&t<18.6){
   let p=T(7.45,9.72)*(1-T(15.7,16.9));
   route(sea?[[-9.5,-12],[-9.5,-4.35],[.9,-4.35],[.9,4.5],[3,4.5]]:[[-9.5,-12],[-9.5,-6],[first-3.6,-6],[first-3.6,-9.3],[first-3.6,5.9]],p,0xffae35,.43,.31);
   if(!sea&&t>8.64&&t<15.65){
    const x=sea?.9:river(-6),r=.85+.11*cos(6*t);
    for(let s of [-1,1])line([x-r,-6+s*r,.55],[x+r,-6-s*r],.36,0xee3020,0,.22)
   }
  }else{
   let p=t<3.65?1:T(19.32,22.36);
   route([[-9.5,-12],[-9.7,-9.25],[-8.6,-1.75],[-7.34,5.75]],p,0xe5bc83,1.14,.05);
   for(let j=0;j<44;j++){
    let y=-12+j*.41;if(j/44>p)break;
    let x=y< -9.25?-9.55:-9.74+(y+9.25)*.158;
    box(x,y,.12,1.18,.36,.05,0xc58e56,0,-.145);
    if(j%6===0){box(x-.64,y,.03,.12,.12,.66,0x422b1d);box(x-.64,y,.69,.17,.17,.19,0xffdf77,1)}
   }
  }
  if(t>=19.8&&t<23.65){
   let p=T(19.8,22.8);
   route([[-9.5,-12],[-9.7,-9.25],[-8.6,-1.75],[-7.34,5.75]],p,0xffcc45,.33,.23)
  }
  if(t>=27.7&&t<31.55){
   let k=T(27.7,30.7);
   for(let j=-30;j<30;j++){
    let y=j*.68,r=river(y),s=river(y+.68),d=1.15+k*1.12;if(sea){d=.75+k*2.6;quad([r-d,y,.018],[34,y,.018],[34,y+.68,.018],[s-d,y+.68,.018],0x52b9ba);line([r-d,y,.088],[s-d,y+.68],.087,0xffffff);continue}
    quad([r-d,y,.018],[r+d,y,.018],[s+d,y+.68,.018],[s-d,y+.68,.018],0x459ba4);
    line([r-d,y,.088],[s-d,y+.68],.087,0xffffff)
   }
  }
  draw(true);draw(false);finish(t);return out
 }
 return frame
}
