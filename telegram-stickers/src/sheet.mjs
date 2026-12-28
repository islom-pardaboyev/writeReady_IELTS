// node sheet.mjs <stickers|emoji> <out.png> [names]: frames of each item, to look at
import { raster,toPng,sharp } from './render.mjs';
const [,,kind,out,names]=process.argv; const mod=(await import(`./${kind}.mjs`))[kind], big=kind==='stickers', box=big?512:100, sz=big?230:88;
const keys=names?names.split(','):Object.keys(mod), ts=big?[0,.1,.22,.36,.45,.6,.75,.92]:[0,.15,.3,.45,.6,.8]; const cols=big?1:3;
const comps=[];await Promise.all(keys.map(async(k,i)=>{for(let j=0;j<ts.length;j++){const b=await raster(mod[k](ts[j]),box,sz,big?3:0);comps.push({input:await toPng(b,sz),left:(i%cols)*(ts.length*sz+14)+j*sz,top:Math.floor(i/cols)*sz})}}));
const W=cols*(ts.length*sz+14),H=Math.ceil(keys.length/cols)*sz;
await sharp({create:{width:W,height:H,channels:3,background:'#8fb59a'}}).composite([...(big?[]:[{input:{create:{width:W,height:H>>1,channels:3,background:'#17212b'}},left:0,top:H-(H>>1)}]),...comps]).png().toFile(out);
