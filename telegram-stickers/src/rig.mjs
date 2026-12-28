// WriteReady Telegram stickers: drawing helpers and the pencil mascot.
export const C = { ind:'#6a61ff', indD:'#4a40dc', ink:'#2b2674', night:'#17143d', gold:'#ffb224', goldD:'#f08c00', goldO:'#b85c00', wood:'#ffe2b0', woodO:'#c07a2c', pink:'#ff8fb0', pinkO:'#c23b6b', white:'#fff', line:'#c9c8f0', green:'#22c983', greenO:'#0b7a4c', red:'#ff5353', redO:'#a81d2c', sky:'#58c4ff', skyO:'#1470b0' };
const E = { io:x=>x<.5?4*x*x*x:1-(-2*x+2)**3/2, o:x=>1-(1-x)**3, i:x=>x*x*x, l:x=>x, b:x=>1+2.9*(x-1)**3+1.9*(x-1)**2 };
/** Keyframes [[time, value, ease into it]], time 0..1. */
export const kf=(t,k)=>{ if(t<=k[0][0])return k[0][1]; for(let i=1;i<k.length;i++) if(t<=k[i][0]){const a=k[i-1],b=k[i];return a[1]+(b[1]-a[1])*E[b[2]||'io']((t-a[0])/(b[0]-a[0]))} return k.at(-1)[1]; };
export const wave=(t,n=1,p=0)=>Math.sin((t*n+p)*Math.PI*2);
export const g=(tr,s,x='')=>`<g transform="${tr}" ${x}>${s}</g>`;
export const P=(d,f,s,w=6,x='')=>`<path d="${d}" fill="${f||'none'}" stroke="${s||'none'}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${x}/>`;
export const L=(d,s,w,x='')=>P(d,'none',s,w,x);
export const R=(x,y,w,h,r,f,s,sw=6,e='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${s||'none'}" stroke-width="${sw}" ${e}/>`;
export const O=(x,y,rx,ry,f,s,w=6,e='')=>`<ellipse cx="${x}" cy="${y}" rx="${Math.max(0,rx)}" ry="${Math.max(0,ry)}" fill="${f}" stroke="${s||'none'}" stroke-width="${w}" ${e}/>`;
export const T=(s,x,y,z,f,sw=.045,e='')=>`<text x="${x}" y="${y}" font-family="Inter" font-weight="600" font-size="${z}" text-anchor="middle" fill="${f}" stroke="${f}" stroke-width="${z*sw}" stroke-linejoin="round" ${e}>${s}</text>`;
export const star=(x,y,r,f,s,w=4,rot=0,n=5,k=.5)=>{let d='';for(let i=0;i<n*2;i++){const a=(i/(n*2))*Math.PI*2-Math.PI/2,q=i%2?r*k:r;d+=(i?'L':'M')+(Math.cos(a)*q).toFixed(1)+' '+(Math.sin(a)*q).toFixed(1)}return g(`translate(${x} ${y}) rotate(${rot})`,P(d+'Z',f,s,w))};
export const spark=(x,y,r,f='#fff')=>r<=0?'':g(`translate(${x} ${y})`,P(`M0 ${-r}Q${r*.14} ${-r*.14} ${r} 0Q${r*.14} ${r*.14} 0 ${r}Q${-r*.14} ${r*.14} ${-r} 0Q${-r*.14} ${-r*.14} 0 ${-r}Z`,f,'none',0));
const glove=(kind,x,y,a,s=1)=>{
  const f={open:[[-22,-34],[-7,-44],[9,-43],[25,-31],[33,2]],point:[[0,-58],[26,-12]],fist:[[14,-14]],thumb:[[-2,-50]]}[kind], w={point:20,thumb:22,open:17,fist:18}[kind];
  const o=f.map(p=>L(`M0 0L${p}`,C.ink,w+11)).join('')+O(0,0,26,25,'#fff',C.ink,11)+f.map(p=>L(`M0 0L${p}`,'#fff',w)).join('')+O(0,0,24,23,'#fff');
  const d=kind==='open'?'':L('M-14 4h22M-12 14h18',C.line,4);
  return g(`translate(${x} ${y}) rotate(${a}) scale(${s})`,o+d);
};
const arm=(side,h)=>{ const sx=side*90,sy=-150,mx=(sx+h.x)/2+(h.bx??side*26),my=(sy+h.y)/2+(h.by??24),d=`M${sx} ${sy}Q${mx} ${my} ${h.x} ${h.y}`; return L(d,C.ink,36)+L(d,C.indD,24)+(h.hold||'')+glove(h.k||'fist',h.x,h.y,h.a??0,h.s??1); };
const eye=(x,k,p)=>{
  const dark=C.night;
  if(k==='happy')return L(`M${x-25} -205Q${x} -246 ${x+25} -205`,dark,11);
  if(k==='shut')return L(`M${x-24} -214Q${x} -196 ${x+24} -214`,dark,10);
  if(k==='star')return star(x,-216,36,C.gold,C.goldO,6,p.spin||0);
  const wd=k==='wide'?1.18:1, b=Math.max(.06,1-(p.blink||0)), lx=(p.look?.[0]||0)*10, ly=(p.look?.[1]||0)*12;
  const pr=k==='wide'?.72:1;
  return g(`translate(${x} -216) scale(${wd} ${wd*b})`,O(0,0,31,36,'#fff',C.ink,7)+O(lx,ly,17*pr,21*pr,dark)+O(lx-6,ly-9,6.5*pr,7.5*pr,'#fff')+O(lx+6,ly+8,3*pr,3*pr,'#fff'));
};
const MOUTH={
  smile:L('M-24 -160Q0 -136 24 -160',C.night,9),
  smirk:L('M-20 -152Q8 -142 26 -164',C.night,9),
  open:P('M-32 -166Q0 -156 32 -166Q32 -118 0 -118Q-32 -118 -32 -166Z','#6d1230',C.night,7)+P('M-19 -130Q0 -147 19 -130Q12 -121 0 -121Q-12 -121 -19 -130Z','#ff6f86')+P('M-26 -162Q0 -154 26 -162L24 -153Q0 -146 -24 -153Z','#fff'),
  o:O(0,-146,13,17,'#6d1230',C.night,7),
  flat:L('M-20 -150H20',C.night,9),
  wavy:L('M-26 -150Q-17 -162 -9 -150T9 -150T26 -150',C.night,8),
};
/** Origin: between the feet. About 450 tall, 200 wide. */
export function mascot(p={}){
  const {x=256,y=400,s=.8,rot=0,sq=0,tip=0,eyes='open',eyeR,mouth='smile',brow,blush=.55,L:l,R:r,fl=0,fr=0,front=[]}=p;
  const legs=[[-40,fl],[40,fr]].map(([q,f])=>L(`M${q} -24V${2-f}`,C.ink,26)+P(`M${q-28} ${22-f}q0 -28 28 -28t30 28z`,C.night,C.ink,6)+L(`M${q-14} ${8-f}q6 -7 13 -7`,'#7d78c9',5)).join('');
  const a=tip, lt=tip*.5;
  const body=P('M-90 -74V-40Q-90 -8 -54 -8H54Q90 -8 90 -40V-74Z',C.pink,C.pinkO,7)+L('M-72 -56V-42Q-72 -28 -58 -26','#ffd3df',8)
    +P('M-98 -290C-108 -220 -108 -160 -98 -100H98C108 -160 108 -220 98 -290Z',C.ind,C.ink,7)
    +P('M62 -290C72 -220 72 -160 64 -104H95C104 -160 104 -220 95 -290Z',C.indD)
    +R(-101,-108,202,36,13,C.gold,C.goldO,7)+L('M-84 -90H-40','#ffe39a',8)+L('M46 -98V-82M66 -98V-82',C.goldD,6)
    +P(`M-99 -286C-74 -340 ${-34+lt} -398 ${a-17} -420Q${a} -440 ${a+17} -420C${34+lt} -398 74 -340 99 -286Q66 -256 33 -284Q0 -254 -33 -284Q-66 -256 -99 -286Z`,C.wood,C.woodO,7)
    +P(`M${-45+lt} -372Q${-22+lt} -356 ${lt} -370Q${22+lt} -356 ${45+lt} -372C${30+lt} -396 ${a+22} -412 ${a+17} -420Q${a} -440 ${a-17} -420C${a-22} -412 ${-30+lt} -396 ${-45+lt} -372Z`,C.gold,C.goldO,6)
    +L(`M-66 -306Q-52 -334 -40 -350`,'#fff',9)+L('M-82 -250Q-86 -200 -83 -160','#b9b4ff',9)+L('M-82 -138V-134','#b9b4ff',9);
  const br=brow?[-1,1].map((q,i)=>g(`translate(${q*38} ${-268+(brow[i][1]||0)}) rotate(${brow[i][0]})`,L('M-18 0H18',C.night,10))).join(''):'';
  const face=O(-68,-172,15,10,'#ff7fa8','none',0,`opacity="${blush}"`)+O(68,-172,15,10,'#ff7fa8','none',0,`opacity="${blush}"`)+eye(-38,eyes,p)+eye(38,eyeR||eyes,p)+br+(MOUTH[mouth]||'');
  const aL=l?arm(-1,l):'',aR=r?arm(1,r):'';
  return g(`translate(${x} ${y}) rotate(${rot}) scale(${s*(1+sq)} ${s*(1-sq)}) translate(0 -22)`,legs+(front.includes('L')?'':aL)+(front.includes('R')?'':aR)+body+face+(front.includes('L')?aL:'')+(front.includes('R')?aR:''));
}
