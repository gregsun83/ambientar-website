import {Worker,workerData,isMainThread,parentPort} from 'node:worker_threads'
import {model} from './model.mjs'
import {spawn} from 'node:child_process'
import os from 'node:os'
import {once} from 'node:events'
if(!isMainThread){
 const {W,fps,cfg}=workerData,f=model(cfg,W)
 parentPort.on('message',i=>{let a=Uint8Array.from(f(i/fps));parentPort.postMessage(a,[a.buffer])})
}
export async function animate(cfg,out,progress=()=>{},w=1080,fps=24){
 if(!['selva','playa'].includes(cfg.landscape)||!Number.isInteger(w/9)||w<270||w>1440)throw Error('Configuración inválida')
 const N=42*fps,nt=Math.min(6,Math.max(1,os.availableParallelism()-2))
 const pool=Array.from({length:nt},()=>new Worker(new URL(import.meta.url),{workerData:{W:w,fps,cfg}}))
 const enc=spawn('ffmpeg',['-loglevel','error','-n','-f','rawvideo','-pix_fmt','rgb24','-video_size',w+'x'+w*16/9,'-framerate',String(fps),'-i','pipe:0','-c:v','libx264','-threads','3','-preset','veryfast','-crf','14','-pix_fmt','yuv420p',out],{stdio:['pipe','ignore','inherit']})
 const done=once(enc,'close')
 const next=(i)=>{let p=pool[i%nt],r=once(p,'message');p.postMessage(i);return r}
 try{
 const pending=pool.map((_,i)=>next(i))
 for(let i=0;i<N;i++){
  const [frame]=await pending[i%nt]
  if(i+nt<N)pending[i%nt]=next(i+nt)
  if(!enc.stdin.write(frame))await once(enc.stdin,'drain')
  if(i%48===0)await progress(Math.floor(i/N*100),'Animando la maqueta')
 }
 enc.stdin.end()
 if((await done)[0]!==0)throw Error('Error de FFmpeg')
 }finally{await Promise.all(pool.map(p=>p.terminate()));if(enc.exitCode===null)enc.kill()}
}
