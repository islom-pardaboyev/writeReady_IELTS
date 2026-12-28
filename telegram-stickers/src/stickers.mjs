// The seven big stickers, 512 x 512. t runs 0..1 and loops.
import { C,kf,wave,g,P,L,R,O,T,star,spark,mascot } from './rig.mjs';
const BOT='@writeready_student_bot';
const blink=(t,...at)=>Math.max(0,...at.map(a=>1-Math.abs(t-a)/.028));
const title=(s,z=50,k=1,y=444)=>g(`translate(256 ${y}) scale(${k})`,R(-(s.length*z*.315+34),-38,(s.length*z*.315+34)*2,76,38,C.gold,C.goldO,7)+T(s,0,z*.35,z,C.night,.05));
const handle=(k=1)=>g(`translate(256 478) scale(${k})`,R(-206,-24,412,48,24,'#fff',C.ink,6)+T(BOT,0,10,29,C.ind,.03));
const banner=(s,z,k=1)=>handle(k)+title(s,z,k,414);
const confetti=(t,t0,x,y,n=16,sp=230)=>{const u=(t-t0)/.5;if(u<=0||u>=1)return'';let o='';for(let i=0;i<n;i++){const a=-Math.PI*(.08+.84*((i*7)%n)/(n-1)),v=sp*(.6+.4*((i*5)%7)/6),e=1-(1-u)**2;const px=x+Math.cos(a)*v*e,py=y+Math.sin(a)*v*e+190*u*u,c=[C.gold,C.pink,C.green,C.sky,C.ind][i%5],s=u>.72?(1-u)/.28:1;o+=g(`translate(${px} ${py}) rotate(${i*47+u*400}) scale(${s})`,i%3?R(-9,-5,18,10,3,c,'none',0):O(0,0,7,7,c,'none',0))}return o};
const paper=(x,y,r,s,inner='')=>g(`translate(${x} ${y}) rotate(${r}) scale(${s})`,P('M-42 -56H22L44 -34V56H-42Z','#fff',C.ink,7)+P('M22 -56V-34H44Z','#dcd9ff',C.ink,6)+(inner||L('M-25 -28H4M-25 -8H27M-25 12H27M-25 32H10','#a9a4ee',7)));
const report=(x,y,r,s,b='7.5')=>paper(x,y,r,s,R(-28,-30,44,34,9,C.green,C.greenO,4)+T(b,-6,-6,24,'#fff')+L('M-26 20H28M-26 37H12','#a9a4ee',7));

export const stickers={
  'botga-ot'(t){ // ducks behind the sign, pops up, jabs the handle twice
    const y=kf(t,[[0,392],[.08,408],[.2,384,'o'],[.28,392],[.84,392],[.93,398],[1,392]]);
    const j=kf(t,[[0,0],[.3,0],[.38,-26],[.44,20,'i'],[.52,-22],[.58,20,'i'],[.66,0],[1,0]]), hit=kf(t,[[0,0],[.43,0],[.45,1],[.52,0],[.57,0],[.59,1],[.68,0],[1,0]]);
    const up=kf(t,[[0,0],[.22,0],[.32,1,'b'],[.8,1],[.94,0],[1,0]]);
    const m=mascot({x:232,y,s:.76,rot:up*6,sq:kf(t,[[0,0],[.08,.08],[.18,-.07],[.28,0],[1,0]])+hit*.03,tip:up*14-hit*12,eyes:'open',blink:blink(t,.12,.74),look:[up*.75,up*(.2+hit*.6)],mouth:up>.5?'open':'smile',brow:[[-6,-up*8],[6,-up*8]],
      L:{x:-128+up*6,y:-96-up*24},R:{x:150+up*12,y:-120-(1-up)*70+up*(12+j),k:up>.35?'point':'open',a:up>.35?180:14+wave(t,4)*14,s:1.15,bx:46,by:-10},front:['R']});
    const rays=hit>0?[-34,0,34].map(a=>g(`translate(376 372) rotate(${a})`,L(`M0 -${44+hit*8}V-${52+hit*20}`,C.gold,9,`opacity="${hit}"`))).join(''):'';
    return m+g(`translate(256 450) scale(${1+hit*.035} ${1-hit*.05}) translate(-256 -450)`,banner('Botga o‘t!',54));
  },
  'essay-tashla'(t){ // throws the essay into the phone, the phone chews, a report pops out
    const f=t>.95?0:kf(t,[[0,0],[.16,0],[.36,1,'l'],[1,1]]), chew=t>.36&&t<.58?wave((t-.36)/.22,3):0, pop=kf(t,[[0,0],[.58,0],[.7,1,'b'],[.9,1],[.98,0,'i'],[1,0]]);
    const wind=kf(t,[[0,0],[.1,-1],[.2,1,'o'],[.34,.2],[.9,.2],[1,0]]);
    const px=316+(-316+128)*f, py=170-150*Math.sin(f*Math.PI)*.7+f*10;
    const hold=t<.16||t>.97;
    const joy=pop;
    const phone=g(`translate(128 282) rotate(${-5+chew*2}) scale(${1+chew*.05} ${1-chew*.05})`,R(-74,-112,148,226,28,C.night,C.ink,8)+R(-60,-96,120,192,16,'#e9e7ff','none',0)+R(-22,-106,44,8,4,'#4b47a0','none',0)
      +(t<.6&&t>.34?O(-24,-20,8,10,C.night)+O(24,-20,8,10,C.night)+(chew>0?O(0,16,17,14,'#6d1230',C.night,5):L('M-16 16H16',C.night,8)):pop>0?'':O(-24,-20,8,10+0,C.night)+O(24,-20,8,10,C.night)+(f>0?O(0,20,26*Math.min(1,f*2),24*Math.min(1,f*2),'#6d1230',C.night,5):L('M-14 14Q0 26 14 14',C.night,8)))
      +(pop>0?P('M-20 -2L-5 14L24 -20','none',C.green,14,`opacity="${Math.min(1,pop)}"`):''));
    const m=mascot({x:352,y:380,s:.74,rot:wind*-6+joy*3,sq:joy*.02*wave(t,8),tip:wind*-22+joy*8,eyes:joy>.5?'happy':'open',look:[-.9,kf(t,[[0,-.4],[.3,-.4],[.4,.2],[.88,.2],[1,-.4]])],blink:blink(t,.48),mouth:joy>.5?'open':t<.36||t>.9?'smile':'o',
      L:{x:-128-wind*26,y:-190-Math.abs(wind)*40-joy*60,k:'open',a:-26-wind*22,s:1.1,by:30},R:{x:128+joy*10,y:-96-joy*170,k:joy>.5?'open':'fist',a:joy*18}});
    const flying=t<.37?(hold||t<.16?paper(248+wind*-8,196-wind*6,-14+wind*8,.8*(t>.97?kf(t,[[.97,0],[1,1,'o']]):1)):paper(248+(128-248)*f,190-120*Math.sin(f*Math.PI)+(260-190)*f,-14-f*300,.8*(1-kf(f,[[0,0],[.75,.1],[1,.95]])))):t>.97?paper(248,196,-14,.8*kf(t,[[.97,0],[1,1,'o']])):'';
    const rep=pop>0?report(120,280-pop*140,-8+wave(t,2)*3,pop*1.08)+spark(48,110,22*pop*(.7+.3*wave(t,5)),C.gold)+spark(196,84,16*pop*(.7+.3*wave(t,5,.4)),C.gold):'';
    return phone+m+flying+rep+banner('Essay tashla!',46);
  },
  'mashq-vaqti'(t){ // alarm clock rings, the pencil taps the watch face and waits
    const ring=t<.42?wave(t,24)*kf(t,[[0,0],[.05,1],[.36,1],[.42,0]]):0, look=kf(t,[[0,-1],[.42,-1],[.5,.1],[.88,.1],[1,-1]]);
    const tap=t>.5&&t<.86?Math.max(0,wave((t-.5)/.36,3)):0, h=360*t;
    const clock=g(`translate(136 214) rotate(${ring*7})`,L('M-44 76L-58 98M44 76L58 98',C.ink,16)+[-1,1].map(s=>g(`rotate(${s*36}) translate(0 -96)`,P('M-32 8A32 30 0 0 1 32 8Z',C.gold,C.goldO,7))).join('')+g(`rotate(${ring*18})`,L('M0 -88V-112',C.ink,9)+O(0,-116,10,10,C.ink))+O(0,0,86,86,C.pink,C.pinkO,8)+O(0,0,64,64,'#fff',C.pinkO,6)+[0,90,180,270].map(a=>g(`rotate(${a})`,L('M0 -52V-46',C.ink,7))).join('')+g(`rotate(${h})`,L('M0 0V-40',C.ink,8))+g(`rotate(${h/12+120})`,L('M0 0V-26',C.ind,10))+O(0,0,7,7,C.ink)+L('M-68 -34Q-58 -56 -38 -68','#ffd3df',9));
    const arcs=ring?[-1,1].map(s=>g(`translate(136 206) scale(${s} 1)`,L('M104 -26Q116 0 104 26M122 -40Q140 0 122 40',C.gold,9,`opacity="${Math.abs(ring)}"`))).join(''):'';
    const m=mascot({x:348,y:382,s:.76,rot:look*3,tip:-look*8+ring*8,eyes:t<.3||t>.94?'wide':'open',look:[look*.9,look<0?0:.1],blink:blink(t,.3,.46,.68,.94),mouth:t<.36||t>.94?'o':'smirk',brow:t<.4||t>.94?[[-10,-12],[10,-12]]:[[8,4],[14,-16]],fr:tap*16,
      L:{x:-118,y:-120+kf(t,[[0,-120],[.4,-120],[.5,0],[.88,0],[1,-120]])*.8,k:t<.45||t>.93?'open':'point',a:t<.45||t>.93?-30:-72+tap*10},R:{x:112,y:-86,k:'fist'},front:['L']});
    return arcs+clock+m+banner('Mashq qildingmi?',42);
  },
  'bepul-hisobot'(t){ // box shakes, the lid flies off, a report jumps out
    const sh=t<.26?wave(t,14)*kf(t,[[0,0],[.06,1],[.26,1.4]]):0, o=kf(t,[[0,0],[.27,0],[.4,1,'b'],[.86,1],[.97,0],[1,0]]);
    const box=g(`translate(146 352) rotate(${sh*3})`,(o>.02?report(0,-60-o*104,wave(t,2)*5,Math.min(1,o)*1.12,'FREE'.length?'7.0':''):'')+P('M-84 -84H84V20Q84 30 74 30H-74Q-84 30 -84 20Z',C.ind,C.ink,8)+R(-18,-84,36,114,0,C.gold,C.goldO,6)+L('M-66 -62V-8','#b9b4ff',9)
      +g(`translate(${o*4} ${-84-o*150}) rotate(${-o*9+wave(t,2)*5*o})`,P('M-10 -30C-60 -80 -84 -30 -10 -28ZM10 -30C60 -80 84 -30 10 -28Z',C.gold,C.goldO,7)+R(-96,-30,192,38,11,C.indD,C.ink,8)+R(-18,-30,36,38,0,C.gold,C.goldO,6)));
    const m=mascot({x:356,y:382,s:.76,rot:o*4,sq:t<.27?.05*kf(t,[[0,0],[.2,1],[.27,0]]):-.03*kf(t,[[0,0],[.27,0],[.36,1],[.5,0],[1,0]]),tip:-o*14,eyes:o>.5?'star':'open',spin:wave(t,2)*10,look:[-1,.3],blink:blink(t,.1),mouth:o>.5?'open':'smile',
      L:{x:-126-o*4,y:-130-o*110,k:'open',a:-24+wave(t,4)*o*12},R:{x:126+o*8,y:-100-o*160,k:o>.3?'open':'fist',a:o*20+wave(t,4,.3)*o*12}});
    return m+box+confetti(t,.3,146,250,17,200)+banner('Bepul hisobot',46);
  },
  'salom-stiker'(t){
    const w=kf(t,[[0,0],[.12,1,'b'],[.82,1],[.95,0],[1,0]]), k=wave(t,5)*w;
    return mascot({x:246,y:398,s:.86,rot:-w*5+k*1.5,sq:kf(t,[[0,0],[.06,.07],[.14,-.06],[.22,0],[1,0]]),tip:k*9,eyes:t>.3&&t<.7?'happy':'open',look:[.2,0],blink:blink(t,.24,.9),mouth:w>.5?'open':'smile',L:{x:-122,y:-96,k:'fist'},R:{x:140+w*12+k*12,y:-120-w*180,k:'open',a:14+k*24,s:1.25,bx:46,by:20}})
      +(w>.5?L('M428 92q16 10 18 28M452 74q26 16 28 46',C.gold,9,`opacity="${.5+.5*wave(t,5)}"`):'')+title('Salom!',62,1,448);
  },
  'band-7'(t){ // crouch, jump with the trophy, land
    const j=kf(t,[[0,0],[.16,0],[.34,1,'o'],[.5,0,'i'],[1,0]]), up=kf(t,[[0,0],[.1,0],[.28,1,'b'],[.88,1],[1,0]]);
    const sq=kf(t,[[0,0],[.14,.13],[.22,-.08],[.44,-.04],[.52,.12],[.62,-.03],[.7,0],[1,0]]), s=.58;
    const y=402-j*30;
    const cup=g(`translate(256 ${y-s*(95+up*300)-18-up*26}) rotate(${wave(t,2)*5*up}) scale(${.62+.38*up})`,L('M-46 -52C-92 -56 -84 4 -34 4M46 -52C92 -56 84 4 34 4',C.goldO,20)+L('M-46 -52C-92 -56 -84 4 -34 4M46 -52C92 -56 84 4 34 4',C.gold,9)+P('M-52 -70H52C52 -8 34 22 0 26C-34 22 -52 -8 -52 -70Z',C.gold,C.goldO,7)+P('M-10 24H10V44H30V58H-30V44H-10Z',C.goldD,C.goldO,6)+T('7+',0,-14,48,C.night,.06)+L('M-38 -54Q-38 -24 -28 -8','#ffe9b0',7));
    const m=mascot({x:256,y,s,sq,tip:-j*10+wave(t,3)*4,eyes:up>.5?'happy':'open',blink:blink(t,.06),look:[0,-.6],mouth:'open',fl:j*14,fr:j*22,L:{x:-52-up*8,y:-100-up*290,k:'fist',bx:-34-up*66,by:0},R:{x:52+up*8,y:-100-up*290,k:'fist',bx:34+up*66,by:0},front:up<.4?['L','R']:[]});
    return up<.4?m.replace(/$/,'')+cup+title('Band 7+',56,1,456):m+cup+confetti(t,.26,256,170,23,270)+spark(92,120,24*up*(.6+.4*wave(t,4)),C.gold)+spark(424,150,20*up*(.6+.4*wave(t,4,.5)),C.gold)+title('Band 7+',56,1+.05*kf(t,[[0,0],[.5,0],[.53,1],[.62,0],[1,0]]),456);
  },
  'omad-stiker'(t){ // offers a clover, winks
    const u=kf(t,[[0,0],[.16,1,'b'],[.86,1],[1,0]]), wk=t>.42&&t<.66;
    const leaf=a=>g(`rotate(${a})`,P('M0 0C-44 -26 -40 -66 -18 -66C-6 -66 0 -56 0 -52C0 -56 6 -66 18 -66C40 -66 44 -26 0 0Z',C.green,C.greenO,6)+L('M0 -10V-38',C.greenO,4));
    const cl=L('M150 -186Q160 -150 150 -120',C.greenO,12)+g(`translate(152 ${-212-u*34}) rotate(${wave(t,2)*10}) scale(${.75+.4*u})`,L('M0 0Q10 36 -2 70',C.greenO,12)+[0,90,180,270].map(a=>leaf(a+45)).join(''));
    return mascot({x:226,y:398,s:.84,rot:-u*4,tip:wave(t,2)*7,sq:kf(t,[[0,0],[.42,0],[.47,.04],[.56,0],[1,0]]),eyes:'open',eyeR:wk?'happy':'open',look:[.6*u,0],blink:blink(t,.25,.8),mouth:u>.5?'open':'smile',L:{x:-124,y:-130-u*110,k:'thumb',a:-8},R:{x:150,y:-134-u*24,k:'fist',hold:cl},front:['R']})
      +spark(424,96,26*u*(.6+.4*wave(t,3)),C.gold)+spark(328,60,16*u*(.6+.4*wave(t,3,.4)),C.gold)+title('Omad!',62,1,448);
  },
};
