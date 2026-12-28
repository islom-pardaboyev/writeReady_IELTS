import { createRequire } from 'module'; import { fileURLToPath } from 'url'; import path from 'path'; import { spawn } from 'child_process'; import fs from 'fs';
const req=createRequire(import.meta.url), here=path.dirname(fileURLToPath(import.meta.url)), root=path.join(here,'../..');
const { Resvg }=req('@resvg/resvg-js'); const sharp=req('sharp'); sharp.concurrency(1);
const fonts=['400Regular','600SemiBold'].map(f=>path.join(root,`api/_lib/questionInbox/fonts/Inter_${f}.ttf`));
/** SVG body → RGBA buffer. edge: width of the white sticker border. */
export async function raster(body,box,size,edge=0){
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}" width="${size}" height="${size}">${body}</svg>`;
  const png=new Resvg(svg,{fitTo:{mode:'width',value:size},font:{fontFiles:fonts,loadSystemFonts:false,defaultFontFamily:'Inter'}}).render().asPng();
  if(!edge) return sharp(png).ensureAlpha().raw().toBuffer();
  const a=await sharp(png).extractChannel(3).blur(edge).linear(14,-120).toColourspace('b-w').raw().toBuffer();
  const white=await sharp({create:{width:size,height:size,channels:3,background:'#fff'}}).joinChannel(a,{raw:{width:size,height:size,channels:1}}).png().toBuffer();
  return sharp(white).composite([{input:png}]).ensureAlpha().raw().toBuffer();
}
export const toPng=(b,size)=>sharp(b,{raw:{width:size,height:size,channels:4}}).png().toBuffer();
export function ffmpeg(args,frames){return new Promise((ok,no)=>{const p=spawn('ffmpeg',['-v','error','-y',...args]);let e='';p.stderr.on('data',d=>e+=d);p.on('close',c=>c?no(new Error(e)):ok());p.stdin.on('error',()=>{});for(const f of frames)p.stdin.write(f);p.stdin.end()})}
export { sharp, here, fs, path };
