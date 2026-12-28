// node build.mjs [names]: writes ../webm (for Telegram) and ../preview (animated WebP for the preview page)
import { raster,ffmpeg,here,fs,path,sharp } from './render.mjs';
import { stickers } from './stickers.mjs'; import { emoji } from './emoji.mjs';
const N=84,FPS=30,out=path.join(here,'..'); for(const d of ['webm/emoji','preview'])fs.mkdirSync(path.join(out,d),{recursive:true});
const only=process.argv[2]?.split(','), jobs=[...Object.entries(stickers).map(([k,f])=>['stickers',k,f]),...Object.entries(emoji).map(([k,f])=>['emoji',k,f])].filter(j=>!only||only.includes(j[1]));
for(const [kind,k,f] of jobs){
  const big=kind==='stickers',box=big?512:100,size=big?512:100,frames=[];
  for(let i=0;i<N;i++)frames.push(await raster(f(i/N),box,size,big?5:0));
  const jump=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=Math.abs(a[i]-b[i]);return s/a.length};
  const steps=frames.slice(1).map((x,i)=>jump(x,frames[i])),seam=jump(frames[N-1],frames[0]);
  const raw=['-f','rawvideo','-pix_fmt','rgba','-s',`${size}x${size}`,'-r',`${FPS}`,'-i','-'], file=path.join(out,'webm',kind,`${k}.webm`);
  let crf=big?24:18; do{ await ffmpeg([...raw,'-an','-c:v','libvpx-vp9','-pix_fmt','yuva420p','-auto-alt-ref','0','-crf',`${crf}`,'-b:v','0','-deadline','good','-cpu-used','3',file],frames); crf+=6 }while(fs.statSync(file).size>(big?250:62)*1024&&crf<60);
  const ps=big?512:200, pf=big?frames:[]; if(!big)for(let i=0;i<N;i++)pf.push(await raster(f(i/N),box,ps));
  await sharp(Buffer.concat(pf.filter((_,i)=>i%2===0)),{raw:{width:ps,height:ps*N/2,channels:4,pageHeight:ps}}).webp({quality:80,effort:2,loop:0,delay:Array(N/2).fill(67)}).toFile(path.join(out,'preview',`${k}.webp`));
  console.log(k.padEnd(16),(fs.statSync(file).size/1024).toFixed(0)+'KB','webp',(fs.statSync(path.join(out,'preview',`${k}.webp`)).size/1024).toFixed(0)+'KB','seam',seam.toFixed(2),'max',Math.max(...steps).toFixed(2));
}
