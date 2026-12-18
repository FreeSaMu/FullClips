import fs from 'node:fs';import path from 'node:path';import {randomUUID} from 'node:crypto';import multer from 'multer';import {writeJsonAtomic} from './atomic.mjs';
// Biblioteca global de avatares VTuber / PNGTuber guardada en work/vtuber-library/.
export const VTUBER_ID=/^[a-z0-9][a-z0-9_-]{0,47}$/i;
export const VTUBER_POSITIONS=['bottom-right','bottom-left','top-right','top-left'];
export const VTUBER_BOUNCES=['off','subtle','lively'];
export const VTUBER_TYPES=['.png','.webp'];
const MAX_BYTES=15*1024**2;
const PNG_SIG=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

/** Inspect PNG or WebP headers directly so fake extensions or corrupt uploads are rejected fast. */
export function inspectVtuberImage(file){
 const buf=fs.readFileSync(file);
 if(buf.length>=24&&buf.subarray(0,8).equals(PNG_SIG)&&buf.toString('ascii',12,16)==='IHDR'){
  const width=buf.readUInt32BE(16),height=buf.readUInt32BE(20);
  if(width>0&&height>0&&width<=8192&&height<=8192)return {ext:'.png',width,height};
 }
 if(buf.length>=30&&buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP'){
  const chunk=buf.toString('ascii',12,16);
  if(chunk==='VP8X'){
   const width=1+buf.readUIntLE(24,3),height=1+buf.readUIntLE(27,3);
   if(width>0&&height>0&&width<=8192&&height<=8192)return {ext:'.webp',width,height};
  }
  if(chunk==='VP8 '&&buf.length>=30){
   const width=buf.readUInt16LE(26)&0x3fff,height=buf.readUInt16LE(28)&0x3fff;
   if(width>0&&height>0&&width<=8192&&height<=8192)return {ext:'.webp',width,height};
  }
  if(chunk==='VP8L'&&buf.length>=25){
   const bits=buf.readUInt32LE(21),width=1+(bits&0x3fff),height=1+((bits>>14)&0x3fff);
   if(width>0&&height>0&&width<=8192&&height<=8192)return {ext:'.webp',width,height};
  }
  return {ext:'.webp',width:512,height:512};
 }
 throw fail('Sube imágenes válidas en formato PNG o WebP');
}

const cleanName=v=>{const s=String(v||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,48);return s||'Mi VTuber';};
const cleanPos=v=>VTUBER_POSITIONS.includes(v)?v:'bottom-right';
const cleanScale=v=>{const n=Number(v);return Number.isFinite(n)?+clamp(n,.15,.55).toFixed(2):.32;};
const cleanBounce=v=>VTUBER_BOUNCES.includes(v)?v:'lively';

export class VtuberLibrary{
 constructor(root){this.root=root;fs.mkdirSync(root,{recursive:true});this.indexFile=path.join(root,'vtubers.json');}
 read(){try{const list=JSON.parse(fs.readFileSync(this.indexFile,'utf8'));return Array.isArray(list)?list:[];}catch{return [];}}
 save(list){writeJsonAtomic(this.indexFile,list);}
 publicItem(v){
  const q=v.updatedAt?`?v=${encodeURIComponent(v.updatedAt)}`:'';
  return {...v,idleUrl:`/api/vtubers/${v.id}/idle${q}`,talkUrl:v.talkFile?`/api/vtubers/${v.id}/talk${q}`:null};
 }
 list(){
  return this.read().filter(v=>v&&VTUBER_ID.test(v.id)&&v.idleFile&&fs.existsSync(path.join(this.root,v.idleFile))).map(v=>{
   const hasTalk=!!(v.talkFile&&fs.existsSync(path.join(this.root,v.talkFile)));
   return this.publicItem({...v,talkFile:hasTalk?v.talkFile:null});
  }).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
 }
 get(id){return VTUBER_ID.test(String(id||''))?this.list().find(v=>v.id===id)||null:null;}
 file(id,pose){
  if(!VTUBER_ID.test(String(id||''))||!['idle','talk'].includes(pose))return null;
  const item=this.read().find(v=>v.id===id);if(!item)return null;
  const name=pose==='talk'?item.talkFile:item.idleFile;
  if(!name||name!==path.basename(name))return null;
  const full=path.join(this.root,name);
  return fs.existsSync(full)?full:null;
 }
 upload(){
  return multer({
   storage:multer.diskStorage({
    destination:(req,file,cb)=>cb(null,this.root),
    filename:(req,file,cb)=>{
     const ext=path.extname(file.originalname).toLowerCase();
     if(!VTUBER_TYPES.includes(ext))return cb(fail('Solo se permiten imágenes PNG o WebP transparentes'));
     cb(null,`incoming-${randomUUID()}${ext}`);
    }
   }),
   limits:{fileSize:MAX_BYTES,files:2,fields:8}
  });
 }
 accept({name,defaultPosition,defaultScale,defaultBounce,mirror,files}){
  const idle=files?.idle?.[0],talk=files?.talk?.[0];
  const cleanup=()=>{if(idle?.path)fs.rmSync(idle.path,{force:true});if(talk?.path)fs.rmSync(talk.path,{force:true});};
  try{
   if(!idle)throw fail('Sube la imagen en reposo (boca cerrada) del VTuber');
   const idleMeta=inspectVtuberImage(idle.path),talkMeta=talk?inspectVtuberImage(talk.path):null;
   const id=randomUUID().slice(0,8),idleFile=`${id}-idle${idleMeta.ext}`,talkFile=talkMeta?`${id}-talk${talkMeta.ext}`:null;
   fs.renameSync(idle.path,path.join(this.root,idleFile));
   if(talkFile)fs.renameSync(talk.path,path.join(this.root,talkFile));
   const now=new Date().toISOString();
   const item={id,name:cleanName(name),idleFile,talkFile,width:idleMeta.width,height:idleMeta.height,defaultPosition:cleanPos(defaultPosition),defaultScale:cleanScale(defaultScale),defaultBounce:cleanBounce(defaultBounce),mirror:mirror===true||mirror==='true',createdAt:now,updatedAt:now};
   const list=[item,...this.read().filter(x=>x.id!==id)];
   this.save(list);
   return this.publicItem(item);
  }catch(e){cleanup();throw e;}
 }
 update(id,{name,defaultPosition,defaultScale,defaultBounce,mirror,removeTalk,files}={}){
  const list=this.read(),idx=list.findIndex(v=>v.id===id);
  const idle=files?.idle?.[0],talk=files?.talk?.[0];
  const cleanup=()=>{if(idle?.path)fs.rmSync(idle.path,{force:true});if(talk?.path)fs.rmSync(talk.path,{force:true});};
  try{
   if(idx<0)throw fail('VTuber no encontrado',404);
   const cur={...list[idx]};
   if(name!==undefined)cur.name=cleanName(name);
   if(defaultPosition!==undefined)cur.defaultPosition=cleanPos(defaultPosition);
   if(defaultScale!==undefined)cur.defaultScale=cleanScale(defaultScale);
   if(defaultBounce!==undefined)cur.defaultBounce=cleanBounce(defaultBounce);
   if(mirror!==undefined)cur.mirror=mirror===true||mirror==='true';
   if(idle){
    const meta=inspectVtuberImage(idle.path),nextFile=`${id}-idle-${Date.now()}${meta.ext}`;
    fs.renameSync(idle.path,path.join(this.root,nextFile));
    if(cur.idleFile&&cur.idleFile!==nextFile)fs.rmSync(path.join(this.root,cur.idleFile),{force:true});
    cur.idleFile=nextFile;cur.width=meta.width;cur.height=meta.height;
   }
   if(talk){
    const meta=inspectVtuberImage(talk.path),nextFile=`${id}-talk-${Date.now()}${meta.ext}`;
    fs.renameSync(talk.path,path.join(this.root,nextFile));
    if(cur.talkFile&&cur.talkFile!==nextFile)fs.rmSync(path.join(this.root,cur.talkFile),{force:true});
    cur.talkFile=nextFile;
   }else if(removeTalk===true||removeTalk==='true'){
    if(cur.talkFile)fs.rmSync(path.join(this.root,cur.talkFile),{force:true});
    cur.talkFile=null;
   }
   cur.updatedAt=new Date().toISOString();
   list[idx]=cur;this.save(list);
   return this.publicItem(cur);
  }catch(e){cleanup();throw e;}
 }
 remove(id){
  if(!VTUBER_ID.test(String(id||'')))throw fail('VTuber inválido');
  const list=this.read(),item=list.find(v=>v.id===id);
  if(!item)throw fail('VTuber no encontrado',404);
  if(item.idleFile)fs.rmSync(path.join(this.root,item.idleFile),{force:true});
  if(item.talkFile)fs.rmSync(path.join(this.root,item.talkFile),{force:true});
  this.save(list.filter(v=>v.id!==id));
  return {ok:true};
 }
}

/**
 * Merge spoken words and reaction beats into smooth talking bursts [start,end] inside [0,duration]
 * so the PNGTuber swaps poses cleanly and FFmpeg expressions stay compact.
 */
export function talkingWindows(words=[],duration=0,{beats=[],gap=.18,maxWindows=36}={}){
 const endMax=Number.isFinite(duration)&&duration>0?duration:Infinity;
 const raw=[
  ...words.filter(w=>w&&Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.end>w.start&&String(w.text||'').trim()).map(w=>[Math.max(0,w.start),Math.min(endMax,w.end+.06)]),
  ...beats.filter(t=>Number.isFinite(t)&&t>=0&&t<endMax).map(t=>[Math.max(0,t),Math.min(endMax,t+.4)])
 ].filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
 if(!raw.length)return [];
 let merged=[raw[0]];
 for(let i=1;i<raw.length;i++){
  const prev=merged[merged.length-1],cur=raw[i];
  if(cur[0]<=prev[1]+gap)prev[1]=Math.max(prev[1],cur[1]);
  else merged.push(cur);
 }
 // If a long clip still has many bursts, coalesce the shortest pauses until within FFmpeg's comfortable expression size.
 while(merged.length>maxWindows){
  let best=0,bestGap=Infinity;
  for(let i=0;i<merged.length-1;i++){const g=merged[i+1][0]-merged[i][1];if(g<bestGap){bestGap=g;best=i;}}
  merged.splice(best,2,[merged[best][0],Math.max(merged[best][1],merged[best+1][1])]);
 }
 return merged.map(([a,b])=>[+a.toFixed(3),+b.toFixed(3)]);
}

/** FFmpeg filter lines compositing a 1-pose or 2-pose reactive PNGTuber over `[base]` -> `[out]`. */
export function vtuberFilters({base='vbase',out='vvt',idleIndex,talkIndex=null,width=1080,height=1920,position='bottom-right',scale=.32,bounce='lively',mirror=false,windows=[],duration=0}={}){
 const wide=width>height,mx=Math.round(width*.035),my=Math.round(height*(wide?.045:.14));
 const targetW=Math.max(80,Math.round(width*clamp(Number(scale)||.32,.15,.55)/2)*2);
 const left=position.endsWith('left'),top=position.startsWith('top');
 const xExpr=left?String(mx):`W-w-${mx}`,yBase=top?String(my):`H-h-${my}`;
 const durTrim=Number.isFinite(duration)&&duration>0?`,trim=duration=${duration.toFixed(3)}`:'';
 const prep=`format=rgba,scale=${targetW}:-2${mirror?',hflip':''},loop=loop=-1:size=1:start=0,setpts=N/(30*TB)${durTrim}`;
 const filters=[`[${idleIndex}:v]${prep}[vt_idle]`];
 if(talkIndex!==null)filters.push(`[${talkIndex}:v]${prep}[vt_talk]`);
 const active=windows.map(([a,b])=>`between(t,${a.toFixed(3)},${b.toFixed(3)})`).join('+');
 const amp=bounce==='lively'?Math.max(8,Math.round(height*.008)):bounce==='subtle'?Math.max(4,Math.round(height*.0035)):0;
 const yExpr=active&&amp>0?`'${yBase}-if(gt(${active},0),${amp}*abs(sin(t*14)),0)'`:yBase;
 const evalMode=active&&amp>0?':eval=frame':'';
 if(talkIndex!==null&&active){
  filters.push(`[${base}][vt_idle]overlay=x=${xExpr}:y=${yExpr}${evalMode}:enable='not(${active})':eof_action=pass:format=auto[vt_bg]`);
  filters.push(`[vt_bg][vt_talk]overlay=x=${xExpr}:y=${yExpr}${evalMode}:enable='${active}':eof_action=pass:format=auto[${out}]`);
 }else{
  filters.push(`[${base}][vt_idle]overlay=x=${xExpr}:y=${yExpr}${evalMode}:eof_action=pass:format=auto[${out}]`);
 }
 return filters;
}
