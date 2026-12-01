import {useEffect,useMemo,useRef,useState} from 'react';
import {Loader2,Play,Pause,Plus,Minus,Trash2,ArrowUp,ArrowDown,Download,ScissorsLineDashed,ZoomIn,ZoomOut,X,CircleAlert,RectangleVertical,RectangleHorizontal,Check,Sparkles,Film,Type,ScanFace,Captions,Upload,CalendarPlus,LayoutPanelTop,Maximize,Columns2} from 'lucide-react';
import type {Job,Cut} from './types';import {clock,parseClock} from './logic.mjs';
import {OUTPUT,PRESETS,defaultLayout,applyPreset,withPanel,withCamera,pixelAspect,shareRatio,coverSource,sameShapeLayout,refit} from './cutlayout.mjs';
import {TEXT_FONTS,newText,drawTexts,loadFonts,textLayer,drawCaption,type TextItem,type CaptionLook} from './cutText';
import {cleanCaption,CAPTION_PRESETS,captionGroups,captionAt,wordKey,cutFont} from './cutCaptions.mjs';
import CutBox from './CutBox';import {askTip} from './TipJar';
import {TikTokExport} from './TikTokExport';
import './cutter.css';

type Seg={start:number;end:number};
type Box=[number,number,number,number];
type Layout={cam:Box;game:Box;camOut:Box;gameOut:Box;camOnTop:boolean;camHidden:boolean};
type Format='shorts'|'video';type Framing='fill'|'fit'|'split';
type Bucket={t:number;loud:number;laugh:number;hype:number;cue:number};
type Candidate={start:number;end:number;score:number;category:string;title:string;reasons?:string[]};
type Timeline={duration:number;bucket:number;buckets:Bucket[];candidates:Candidate[];clips:{id:string;start:number;end:number;title:string;kept:boolean}[]};
type HdSection={start:number;end:number;width:number;height:number;requestedHeight?:number;url:string};
type Quality=720|1080|1440|2160;
const QUALITIES:[Quality,string][]=[[720,'720p HD'],[1080,'1080p Full HD'],[1440,'1440p 2K'],[2160,'2160p 4K']];
const isQuality=(quality:number|undefined):quality is Quality=>QUALITIES.some(([value])=>quality===value);
const short=(s:{width:number;height:number})=>Math.min(s.width||0,s.height||0);
type CaptionState={on:boolean;look:CaptionLook;edits:Record<string,string>};
type CapWord={start:number;end:number;text:string};
type Look={format:Format;framing:Framing;layouts:Record<Format,Layout|null>;texts:TextItem[];captions:CaptionState};
const capState=(c?:Partial<CaptionState>|null):CaptionState=>({on:!!c?.on,look:cleanCaption(c?.look||{}) as CaptionLook,edits:c?.edits&&typeof c.edits==='object'?c.edits as Record<string,string>:{}});
const busy=(j:Job)=>['queued','running','exporting'].includes(j.status);
const round=(t:number)=>Number(t.toFixed(2));
const isTyping=(el:EventTarget|null)=>{const e=el as HTMLElement|null;return !!e&&(e.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(e.tagName));};
async function call<T>(url:string,init?:RequestInit):Promise<T>{const r=await fetch(url,{...init,headers:{'Content-Type':'application/json',...init?.headers}});const type=r.headers.get('content-type')||'';if(!type.includes('json'))throw new Error(r.status===404?'El servidor está ejecutando una versión anterior. Reinícialo (Ctrl+C y luego npm start).':`Error en la solicitud (${r.status})`);const body=await r.json();if(!r.ok)throw new Error(body.error||`Error en la solicitud (${r.status})`);return body as T;}
// Drafts live in browser storage: parts, and the look (shape, framing, boxes, text). A convenience only.
const store={get<T>(key:string,fallback:T):T{try{const v=localStorage.getItem(key);return v?JSON.parse(v) as T:fallback;}catch{return fallback;}},set(key:string,value:unknown){try{localStorage.setItem(key,JSON.stringify(value));}catch{/* storage can be blocked */}}};
function loadDraft(id:string):Seg[]{const v=store.get<unknown>(`openclip-cut-${id}`,[]);return Array.isArray(v)?v.filter(s=>Number.isFinite(s?.start)&&Number.isFinite(s?.end)&&s.end>s.start):[];}
function saveDraft(id:string,segs:Seg[]){if(segs.length)store.set(`openclip-cut-${id}`,segs);else try{localStorage.removeItem(`openclip-cut-${id}`);}catch{/* ignore */}}
function loadLook(job:Job):Look{const v=store.get<Partial<Look>>(`openclip-cut-look-${job.id}`,{});const format:Format=v.format==='video'||v.format==='shorts'?v.format:job.options.outputFormat==='video'?'video':'shorts';
 return {format,framing:['fill','fit','split'].includes(String(v.framing))?v.framing as Framing:format==='video'?'fit':'fill',layouts:{shorts:sameShapeLayout(v.layouts?.shorts)?v.layouts!.shorts:null,video:sameShapeLayout(v.layouts?.video)?v.layouts!.video:null},texts:Array.isArray(v.texts)?v.texts.filter(t=>t&&typeof t.text==='string'):[],captions:capState(v.captions)};}
const mb=(n?:number)=>n?`${(n/1e6).toFixed(n>1e8?0:1)} MB`:'';

function TimeField({label,value,max,onChange}:{label:string;value:number;max:number;onChange:(v:number)=>void}){
 const [text,setText]=useState(clock(value));useEffect(()=>setText(clock(value)),[value]);
 const commit=()=>{const t=parseClock(text);if(Number.isFinite(t))onChange(round(Math.max(0,Math.min(max,t))));else setText(clock(value));};
 return <span className="cut-time"><button type="button" aria-label={`${label} medio segundo antes`} onClick={()=>onChange(round(Math.max(0,value-.5)))}><Minus size={13}/></button><input aria-label={label} inputMode="decimal" value={text} onChange={e=>setText(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();commit();}}}/><button type="button" aria-label={`${label} medio segundo después`} onClick={()=>onChange(round(Math.min(max,value+.5)))}><Plus size={13}/></button></span>;
}

function drawCover(ctx:CanvasRenderingContext2D,v:HTMLVideoElement,[sx,sy,sw,sh]:Box,[dx,dy,dw,dh]:Box){
 const [x,y,w,h]=coverSource(sx,sy,sw,sh,dw,dh);ctx.drawImage(v,x,y,w,h,dx,dy,dw,dh);
}

/** Draws one output frame from the source video: fill, fit (over a blurred copy) or the camera + gameplay layout. */
function drawFrame(ctx:CanvasRenderingContext2D,v:HTMLVideoElement,cw:number,ch:number,framing:Framing,layout:Layout|null){
 ctx.fillStyle='#000';ctx.fillRect(0,0,cw,ch);const sw=v.videoWidth,sh=v.videoHeight;if(!sw||!sh||v.readyState<2)return;
 const put=(sx:number,sy:number,w:number,h:number,dx:number,dy:number,dw:number,dh:number)=>drawCover(ctx,v,[sx,sy,w,h],[dx,dy,dw,dh]);
 if(framing==='split'&&layout){const panel=(src:Box,out:Box)=>put(src[0]*sw,src[1]*sh,src[2]*sw,src[3]*sh,out[0]*cw,out[1]*ch,out[2]*cw,out[3]*ch);
  const order=layout.camHidden?['game']:layout.camOnTop?['game','cam']:['cam','game'];for(const k of order)k==='game'?panel(layout.game,layout.gameOut):panel(layout.cam,layout.camOut);return;}
 if(framing==='fit'){ctx.save();ctx.filter=`blur(${Math.round(cw/45)}px)`;put(0,0,sw,sh,-cw*.05,-ch*.05,cw*1.1,ch*1.1);ctx.restore();const s=Math.min(cw/sw,ch/sh);ctx.drawImage(v,(cw-sw*s)/2,(ch-sh*s)/2,sw*s,sh*s);return;}
 put(0,0,sw,sh,0,0,cw,ch);
}

/** Cut any parts of a project's video into one MP4: suggestions from the stream timeline, drag or I/O to mark, a camera + gameplay layout and text, then export. */
export default function VideoCutter({jobs,jobId,onPick,onChanged,onNewProject,onOpenCalendar,onConnectPosting}:{jobs:Job[];jobId:string|null;onPick:(id:string)=>void;onChanged:(job:Job)=>void;onNewProject:()=>void;onOpenCalendar:()=>void;onConnectPosting:()=>void}){
 const usable=jobs.filter(j=>j.sourceUrl&&j.metadata?.duration),job=usable.find(j=>j.id===jobId)||null;
 // The chosen project may still be importing: stay on it (never switch the app to another project behind the user's
 // back) and open it here as soon as its video is in. Only with no project chosen, or one that was deleted, pick one.
 const importing=!job&&jobId?jobs.find(j=>j.id===jobId)||null:null;
 useEffect(()=>{if(!job&&!importing&&usable[0])onPick(usable[0].id);},[job?.id,importing?.id,usable.length]);
 if(importing){const waiting=busy(importing),failed=importing.status==='failed'||importing.status==='cancelled';
  return <section className="cutter"><div className="cutter-empty cutter-importing" role="status">{waiting?<Loader2 className="spin" size={42}/>:<CircleAlert size={42}/>}
  <h2>{waiting?'Tu video aún se está importando':failed?(importing.status==='failed'?'Este video no se pudo importar':'Se detuvo la importación'):'No se puede cortar el video de este proyecto'}</h2>
  <p>{waiting?`${importing.message||'Preparando el video'}. El cortador lo abrirá automáticamente en cuanto termine de descargarse, mientras se buscan los clips.`:failed?importing.message||'Reinténtalo desde la página del proyecto.':'El video fuente ya no está en este equipo. Elige otro proyecto.'}</p>
  {waiting&&<span className="cutter-import-bar" aria-hidden="true"><i style={{width:`${Math.round(Math.min(1,Math.max(.03,(importing.progress||0)/.15))*100)}%`}}/></span>}
  {usable.length>0&&<label className="cutter-project"><span className="field-label">{waiting?'O corta ahora un proyecto listo':'Cortar otro proyecto'}</span><select aria-label="Proyecto a cortar" value="" onChange={e=>{if(e.target.value)onPick(e.target.value);}}><option value="">Elige un proyecto…</option>{usable.map(j=><option key={j.id} value={j.id}>{j.title||'Video sin título'} · {clock(j.metadata?.duration||0)}</option>)}</select></label>}
 </div></section>;}
 if(!usable.length)return <section className="cutter"><div className="cutter-empty"><Film size={42}/><h2>Nada para cortar aún</h2><p>Inicia primero un proyecto con un enlace o archivo de video. Cuando se importe, podrás cortar aquí cualquier parte.</p><button className="primary" onClick={onNewProject}><Plus size={17}/>Nuevo proyecto</button></div></section>;
 if(!job)return <section className="cutter"><p className="muted"><Loader2 className="spin" size={16}/> Abriendo el proyecto…</p></section>;
 return <CutterFor key={job.id} job={job} jobs={usable} onPick={onPick} onChanged={onChanged} onOpenCalendar={onOpenCalendar} onConnectPosting={onConnectPosting}/>;
}

function CutterFor({job,jobs,onPick,onChanged,onOpenCalendar,onConnectPosting}:{job:Job;jobs:Job[];onPick:(id:string)=>void;onChanged:(job:Job)=>void;onOpenCalendar:()=>void;onConnectPosting:()=>void}){
 const [posted,setPosted]=useState<Record<string,string>>({}),[posting,setPosting]=useState<string|null>(null);
 const postPicker=useRef<HTMLDialogElement>(null);
 const [postChoice,setPostChoice]=useState<Cut|null>(null),[preparingTikTok,setPreparingTikTok]=useState(false);
 useEffect(()=>{if(postChoice&&!postPicker.current?.open)postPicker.current?.showModal();},[postChoice]);
 const duration=job.metadata?.duration||0,video=useRef<HTMLVideoElement>(null),strip=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),drag=useRef<number|null>(null),queue=useRef<{list:Seg[];i:number}|null>(null);
 const [segs,setSegsRaw]=useState<Seg[]>(()=>loadDraft(job.id)),[markIn,setMarkIn]=useState<number|null>(null),[t,setT]=useState(0),[playing,setPlaying]=useState(false);
 const [data,setData]=useState<Timeline|null>(null),[timelineNote,setTimelineNote]=useState(''),[view,setView]=useState<[number,number]|null>(null),[pick,setPick]=useState<[number,number]|null>(null);
 const [title,setTitle]=useState(''),[error,setError]=useState(''),[sending,setSending]=useState(false),[showAll,setShowAll]=useState(false);
 const [look,setLookRaw]=useState<Look>(()=>loadLook(job)),[size,setSize]=useState<[number,number]>([job.metadata?.width||1920,job.metadata?.height||1080]);
 const [selected,setSelected]=useState<string|null>(null),[camBusy,setCamBusy]=useState(false),[camNote,setCamNote]=useState(''),[bounds,setBounds]=useState<Record<string,Box>>({});
 const proxy=!!job.remote?.proxy,[hd,setHdRaw]=useState<HdSection[]>([]),hdRef=useRef<HdSection[]>([]),[hdBusy,setHdBusy]=useState(''),[hdNote,setHdNote]=useState(''),[sourceSide,setSourceSide]=useState<number|null>(null);
 const [src,setSrc]=useState<HdSection|null>(null),srcRef=useRef<HdSection|null>(null),pendingSeek=useRef<{t:number;play:boolean}|null>(null);
 const [quality,setQualityRaw]=useState<Quality>(()=>{const q=Number(store.get('openclip-cut-quality',1080));return isQuality(q)?q:1080;});const setQuality=(q:Quality)=>{setQualityRaw(q);store.set('openclip-cut-quality',q);};
 const [showCameraPixels,setShowCameraPixels]=useState(false),cameraCanvas=useRef<HTMLCanvasElement>(null),[cameraPreviewBusy,setCameraPreviewBusy]=useState(false);
 const cameraRequest=useRef(false),unplayable=useRef(new Set<string>());
 const [cs,setCs]=useState(360);
 const setHd=(list:HdSection[])=>{hdRef.current=list;setHdRaw(list);};
 // Source time of the playhead: the player shows either the light copy or a full-quality part that starts at src.start.
 const cur=()=>{const v=video.current;return pendingSeek.current?.t??(v?v.currentTime+(srcRef.current?.start||0):0);};
 const hasTime=(x:HdSection,t:number)=>t>=(x.start===0?0:x.start+.05)&&t<x.end-.4;
 const covering=(t:number)=>hdRef.current.filter(x=>!unplayable.current.has(x.url)&&hasTime(x,t)).sort((a,b)=>short(b)-short(a))[0]||null;
 /** Jump to source time t, on the sharpest copy that has it (switching files when needed). */
 function go(t:number,play?:boolean){const v=video.current;if(!v)return;const want=proxy?covering(t):null,now=srcRef.current,resume=play??!v.paused;
  if((want?.url||null)===(now?.url||null)){v.currentTime=Math.max(0,t-(now?.start||0));if(play)v.play().catch(()=>{});return;}
  pendingSeek.current={t,play:resume};srcRef.current=want;setSrc(want);}
 const [capWords,setCapWords]=useState<{key:string;words:CapWord[][]}|null>(null),[capBusy,setCapBusy]=useState(false),[capNote,setCapNote]=useState(''),[fixing,setFixing]=useState<string|null>(null);
 const {format,framing,texts}=look,captions=look.captions||capState(null),[sw,sh]=size,out=OUTPUT[format],layout:Layout=(look.layouts[format]||defaultLayout(format,sw,sh)) as Layout,split=framing==='split';
 const setSegs=(next:Seg[])=>{setSegsRaw(next);saveDraft(job.id,next);};
 const setLook=(patch:Partial<Look>)=>setLookRaw(old=>{const next={...old,...patch};store.set(`openclip-cut-look-${job.id}`,next);return next;});
 const setLayout=(next:Layout)=>setLook({layouts:{...look.layouts,[format]:next}});
 const setTexts=(next:TextItem[])=>setLook({texts:next});
 const setCaptions=(patch:Partial<CaptionState>)=>setLook({captions:{...captions,...patch}});
 const setCapLook=(patch:Partial<CaptionLook>)=>setCaptions({look:{...captions.look,...patch}});
 useEffect(()=>{let live=true;call<Timeline>(`/api/jobs/${job.id}/timeline`).then(d=>{if(live)setData(d);}).catch(e=>{if(live)setTimelineNote(/(not ready|no está list|aún no)/i.test((e as Error).message)?'Las sugerencias aparecen cuando el proyecto termina de buscar momentos.':(e as Error).message);});return()=>{live=false;};},[job.id,job.status]);
 useEffect(()=>{call<{sections:HdSection[];sourceHeight:number|null}>(`/api/jobs/${job.id}/hd`).then(d=>{setHd(d.sections);setSourceSide(d.sourceHeight);}).catch(()=>{});},[job.id]);
 // Directos largos: descarga calidad completa para cada parte (una a la vez) para verla nítida donde importa.
 const partsKey=segs.map(x=>`${x.start}-${x.end}`).join();
 useEffect(()=>{if(!proxy||!segs.length)return;let stop=false;(async()=>{for(const [i,p] of segs.entries()){if(stop)return;const end=Math.min(p.end,p.start+600);if(hdRef.current.some(x=>x.start<=p.start+.05&&x.end>=end-.4))continue;
   setHdBusy(`Obteniendo calidad completa para la parte ${i+1} de ${segs.length}…`);try{const r=await call<{sections:HdSection[]}>(`/api/jobs/${job.id}/hd`,{method:'POST',body:JSON.stringify({start:p.start,end})});if(!stop){setHd(r.sections);setHdNote('');}}catch(e){if(!stop)setHdNote(`No se pudo descargar la calidad completa para la parte ${i+1} (${(e as Error).message}). Se reintentará al exportar.`);}}
  if(!stop)setHdBusy('');})();return()=>{stop=true;};},[partsKey,proxy]);
 // Paused on the light copy for a moment: fetch full quality around the playhead (once per spot).
 const hdBusyRef=useRef('');hdBusyRef.current=hdBusy;const autoTimer=useRef(0),asked=useRef<number[]>([]);
 function maybeSharpen(){if(!proxy)return;window.clearTimeout(autoTimer.current);{const v=video.current;if(v&&v.paused&&!srcRef.current&&!pendingSeek.current&&covering(cur())){go(cur());return;}}autoTimer.current=window.setTimeout(()=>{const v=video.current;if(!v||!v.paused||hdBusyRef.current||cameraRequest.current||pendingSeek.current)return;const at=cur();if(covering(at)){if(!srcRef.current)go(at);return;}if(asked.current.some(a=>Math.abs(a-at)<25))return;asked.current.push(at);sharpenHere();},1200);}
 useEffect(()=>()=>window.clearTimeout(autoTimer.current),[]);
 async function sharpenHere(camera=false){
  if(!proxy)return;
  const t=cur(),cached=covering(t),height=camera&&(!sourceSide||sourceSide>1080)?2160:1080;
  const improvePreview=()=>{const here=cur(),best=covering(here),current=srcRef.current;if(!pendingSeek.current&&best&&(!current||short(best)>short(current)))go(here);};
  improvePreview();
  const requested=hdRef.current.some(x=>hasTime(x,t)&&(x.requestedHeight||1080)>=height);
  if((cached&&short(cached)>=Math.min(sourceSide||height,height)-8)||requested)return;
  if(camera){if(cameraRequest.current)return;cameraRequest.current=true;setCameraPreviewBusy(true);}
  else setHdBusy('Obteniendo calidad completa alrededor de la posición…');
  setHdNote('');
  const fetchPreview=async(quality:number)=>{const r=await call<{sections:HdSection[]}>(`/api/jobs/${job.id}/hd`,{method:'POST',body:JSON.stringify({start:Math.max(0,t-5),end:Math.min(duration,t+40),height:quality})});setHd(r.sections);improvePreview();};
  try{try{await fetchPreview(height);}catch(e){if(height===1080)throw e;await fetchPreview(1080);}}
  catch(e){setHdNote((e as Error).message);}
  finally{if(camera){cameraRequest.current=false;setCameraPreviewBusy(false);}else setHdBusy('');}
 }
 function selectCamera(box:'cam'|'camOut'){setSelected(box);void sharpenHere(true);}
 function recoverPreview(){const failed=srcRef.current;if(!failed)return;unplayable.current.add(failed.url);go(cur(),pendingSeek.current?.play??playing);setHdNote('Este navegador no pudo reproducir la copia de mayor calidad. Se cambió a una versión disponible.');}
 // Auto captions: the words of every part (the server transcribes parts that aren't yet), refreshed when the parts change.
 useEffect(()=>{if(!captions.on||!segs.length||busy(job))return;if(capWords?.key===partsKey)return;let stop=false;const timer=window.setTimeout(async()=>{setCapBusy(true);setCapNote('');
  try{const r=await call<{words:CapWord[][]}>(`/api/jobs/${job.id}/cut-words`,{method:'POST',body:JSON.stringify({segments:segs})});if(!stop)setCapWords({key:partsKey,words:r.words});}
  catch(e){if(!stop)setCapNote((e as Error).message);}finally{if(!stop)setCapBusy(false);}},600);return()=>{stop=true;window.clearTimeout(timer);};},[captions.on,partsKey,job.status]);
 const capGroups=useMemo(()=>capWords&&capWords.key===partsKey?segs.flatMap((_,i)=>captionGroups(capWords.words[i]||[],{per:captions.look.words,edits:captions.edits,upper:captions.look.upper})):[],[capWords,partsKey,captions.look.words,captions.look.upper,captions.edits]);
 const wordCount=capWords?.key===partsKey?capWords.words.reduce((n,w)=>n+w.length,0):0;
 useEffect(()=>{if(captions.on){const f=cutFont(captions.look.font);document.fonts.load(`${f.weight} 48px "${f.family}"`).catch(()=>{});}},[captions.on,captions.look.font]);
 // Sharp preview canvas: as many pixels as the screen shows (up to the export size).
 useEffect(()=>{const c=canvas.current;if(!c)return;const ro=new ResizeObserver(()=>{const w=Math.min(OUTPUT[format].width,Math.round(c.clientWidth*(window.devicePixelRatio||1)));if(w>40)setCs(w);});ro.observe(c);return()=>ro.disconnect();},[format]);
 // Cuts render in the background: keep the project fresh until they finish (the live connection also pushes updates).
 const rendering=(job.cuts||[]).some(c=>c.status==='rendering');
 useEffect(()=>{if(!rendering)return;const timer=setInterval(()=>{call<Job>(`/api/jobs/${job.id}`).then(onChanged).catch(()=>{});},2000);return()=>clearInterval(timer);},[rendering,job.id]);
 // Keyboard: space plays, I marks the start, O adds the part from the mark to the playhead.
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(isTyping(e.target)||e.ctrlKey||e.metaKey||e.altKey||(e.target as HTMLElement)?.closest?.('.cut-box, .cut-camera-sample'))return;const v=video.current;if(!v)return;const k=e.key.toLowerCase();
  if(e.key===' '){e.preventDefault();if(v.paused)v.play().catch(()=>{});else v.pause();}else if(k==='i')setMarkIn(round(cur()));else if(k==='o')endHere();
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();go(Math.max(0,Math.min(duration,cur()+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?5:1))));}};
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);});
 // Live preview: redraw every animation frame from the source video, with the text on top.
 const latest=useRef({framing,layout,texts,format,captions,capGroups});latest.current={framing,layout,texts,format,captions,capGroups};
 useEffect(()=>{let frame=0,lastBounds='',lastPreview='',previewDrawnAt=0,lastScene:typeof latest.current|null=null,lastSample='',sampleDrawnAt=0,sampleCanvas:HTMLCanvasElement|null=null;const draw=(now:number)=>{frame=requestAnimationFrame(draw);const c=canvas.current,v=video.current;if(!c||!v)return;const s=latest.current;
  if(pendingSeek.current&&v.readyState<2)return;
  const frameKey=[v.currentSrc,v.currentTime,v.readyState,c.width,c.height].join('|');
  if(s!==lastScene||frameKey!==lastPreview||now-previewDrawnAt>250){const ctx=c.getContext('2d');if(!ctx)return;ctx.imageSmoothingQuality='high';
   drawFrame(ctx,v,c.width,c.height,s.framing,s.framing==='split'?s.layout:null);
   const cb=s.captions.on?drawCaption(ctx,s.captions.look,captionAt(s.capGroups,cur()),c.width,c.height,{sample:true}):null;
   const b={...drawTexts(ctx,s.texts,c.width,c.height),...(cb?{__caption:cb}:{})},key=JSON.stringify(b);if(key!==lastBounds){lastBounds=key;setBounds(b as Record<string,Box>);}
   lastScene=s;lastPreview=frameKey;previewDrawnAt=now;
  }
  const sample=cameraCanvas.current;
  if(sample&&v.readyState>=2&&s.framing==='split'&&!s.layout.camHidden){
   const key=[v.currentSrc,v.currentTime,s.layout.cam,sample.width,sample.height].join('|');
   if(sample!==sampleCanvas||key!==lastSample||now-sampleDrawnAt>250){const sampleCtx=sample.getContext('2d'),[x,y,w,h]=s.layout.cam;
    if(sampleCtx){sampleCtx.imageSmoothingQuality='high';drawCover(sampleCtx,v,[x*v.videoWidth,y*v.videoHeight,w*v.videoWidth,h*v.videoHeight],[0,0,sample.width,sample.height]);}
    sampleCanvas=sample;lastSample=key;sampleDrawnAt=now;
   }
  }
 };
  frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame);},[]);
 useEffect(()=>{loadFonts(texts).then(()=>setBounds(b=>({...b})));},[texts.map(t=>t.font).join()]);
 const [v0,v1]=view||[0,Math.max(1,duration)],span=Math.max(1,v1-v0),pct=(x:number)=>`${((x-v0)/span*100).toFixed(3)}%`,width=(a:number,b:number)=>`${(Math.max(0,Math.min(b,v1)-Math.max(a,v0))/span*100).toFixed(3)}%`;
 const visible=useMemo(()=>(data?.buckets||[]).filter(b=>b.t+(data?.bucket||5)>=v0&&b.t<=v1),[data,v0,v1]),maxLoud=useMemo(()=>Math.max(1.5,...(data?.buckets||[]).map(b=>b.loud)),[data]);
 const suggestions=useMemo(()=>[...(data?.candidates||[])].sort((a,b)=>b.score-a.score).slice(0,showAll?30:8),[data,showAll]);
 const total=segs.reduce((n,s)=>n+s.end-s.start,0),overlapping=segs.some((s,i)=>segs.some((o,k)=>k!==i&&s.start<o.end&&o.start<s.end));
 const seek=(x:number,play=false)=>{queue.current=null;go(Math.max(0,Math.min(duration,x)),play||undefined);};
 function add(seg:Seg){const s={start:round(Math.max(0,seg.start)),end:round(Math.min(duration,seg.end))};if(s.end-s.start<.5){setError('Cada parte debe durar al menos medio segundo.');return;}setError('');setSegs([...segs,s]);}
 function endHere(){if(!video.current)return;const now=round(cur());if(markIn===null){setError('Pulsa I (o Marcar inicio) primero, y luego O al final de la parte.');return;}add({start:Math.min(markIn,now),end:Math.max(markIn,now)});setMarkIn(null);}
 function playList(list:Seg[]){if(!video.current||!list.length)return;queue.current={list,i:0};go(list[0].start,true);}
 function onTime(){const v=video.current;if(!v||pendingSeek.current)return;const now=cur();setT(now);const q=queue.current,part=q?.list[q.i];
  if(q&&part&&now>=part.end-.03){q.i++;const next=q.list[q.i];if(next)go(next.start,true);else{v.pause();queue.current=null;}return;}
  // Leaving a full-quality part: carry on in the light copy (or the next part). Entering one while playing: switch up.
  const at=srcRef.current;if(at&&now>=at.end-.4)go(now);else if(proxy&&!v.paused){const best=covering(now);if(best&&(!at||short(best)>short(at)))go(now,true);}}
 const update=(i:number,patch:Partial<Seg>)=>setSegs(segs.map((s,k)=>k===i?{...s,...patch}:s));
 const move=(i:number,d:number)=>{const k=i+d;if(k<0||k>=segs.length)return;const next=[...segs];[next[i],next[k]]=[next[k],next[i]];setSegs(next);};
 const timeAt=(x:number)=>{const r=strip.current!.getBoundingClientRect();return Math.max(0,Math.min(duration,v0+(x-r.left)/r.width*span));};
 function down(e:React.PointerEvent){if((e.target as HTMLElement).closest('button'))return;e.currentTarget.setPointerCapture(e.pointerId);drag.current=timeAt(e.clientX);setPick([drag.current,drag.current]);}
 function moveDrag(e:React.PointerEvent){if(drag.current===null)return;const x=timeAt(e.clientX);setPick([Math.min(drag.current,x),Math.max(drag.current,x)]);}
 function up(){if(drag.current===null)return;const p=pick;drag.current=null;setPick(null);if(!p)return;if(p[1]-p[0]<Math.max(.5,span/400))seek(p[0]);else add({start:p[0],end:p[1]});}
 const zoom=(f:number)=>{const c=video.current?cur():(v0+v1)/2,next=Math.max(10,Math.min(duration,span*f));if(next>=duration){setView(null);return;}const a=Math.max(0,Math.min(duration-next,c-next/2));setView([a,a+next]);};
 const ticks=useMemo(()=>Array.from({length:5},(_,k)=>v0+span*k/4),[v0,span]);
 // Shapes and layouts.
 const chooseFormat=(f:Format)=>{if(f===format)return;setLook({format:f,framing:framing==='split'?'split':f==='video'?'fit':'fill'});};
 const camRatio=shareRatio(pixelAspect(layout.camOut,out.width,out.height),sw,sh),gameRatio=shareRatio(pixelAspect(layout.gameOut,out.width,out.height),sw,sh);
 async function findCamera(){const at=cur(),range={start:Math.max(0,at-20),end:Math.min(duration,Math.max(at+20,Math.min(duration,40)))};setCamBusy(true);setCamNote('');setError('');
  try{const r=await call<{facecam:{found:boolean;box:Box|null;full:boolean;face:Box|null}}>(`/api/jobs/${job.id}/facecam`,{method:'POST',body:JSON.stringify({start:range.start,end:range.end})});
   if(r.facecam.found&&r.facecam.box){setLayout(withCamera(layout,r.facecam.box,format,sw,sh) as Layout);setCamNote('Cámara encontrada. Arrastra el recuadro rosa para ajustarla.');}
   else if(r.facecam.face){const f=r.facecam.face,b:Box=[Math.max(0,f[0]-f[2]*.9),Math.max(0,f[1]-f[3]*.7),Math.min(1,f[2]*2.8),Math.min(1,f[3]*2.4)];setLayout({...layout,cam:refit(b,pixelAspect(layout.camOut,out.width,out.height),sw,sh) as Box,camHidden:false});setCamNote('No se detectó borde de cámara; se encuadró el rostro del streamer.');}
   else setCamNote(r.facecam.full?'La cámara ocupa todo el video aquí, así que no hay cámara separada para encuadrar.':`No se encontró cámara alrededor de ${clock(at)}. Muévete a un momento donde se vea la cámara o arrastra el recuadro rosa encima.`);}
  catch(e){setError((e as Error).message);}finally{setCamBusy(false);}}
 // Text.
 const chosen=texts.find(x=>x.id===selected)||null;
 const editText=(id:string,patch:Partial<TextItem>)=>setTexts(texts.map(x=>x.id===id?{...x,...patch}:x));
 function addText(){const t=newText(texts.length);setTexts([...texts,t]);setSelected(t.id);}
 // Export.
 async function exportCut(){askTip();setSending(true);setError('');try{const overlay=await textLayer(texts,exportSize.width,exportSize.height);
  await call<Cut>(`/api/jobs/${job.id}/cuts`,{method:'POST',body:JSON.stringify({segments:segs,format,quality,framing,title,layout:split?layout:undefined,overlay:overlay||undefined,texts,captions:captions.on?{...captions.look,edits:captions.edits}:undefined})});onChanged(await call<Job>(`/api/jobs/${job.id}`));}
  catch(e){setError((e as Error).message);}finally{setSending(false);}}
 // Post: the cut goes to the Posting calendar as a private draft (title, schedule and upload are set there).
 async function postCut(c:Cut){setPosting(c.id);try{const r=await call<{existing?:string}>('/api/posting/export',{method:'POST',body:JSON.stringify({jobId:job.id,clipId:`cut:${c.id}`,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,settings:{privacy:'private',madeForKids:false}})});
  setPosted(p=>({...p,[c.id]:r.existing==='posted'?'Este corte ya fue publicado.':r.existing?'Este corte ya está en tu Calendario de publicación.':'Agregado a tu Calendario de publicación como borrador privado. Configura allí el título y la hora para subirlo.'}));}
  catch(e){setPosted(p=>({...p,[c.id]:`No se pudo agregar: ${(e as Error).message}`}));}finally{setPosting(null);}}
 async function cancelCut(c:Cut){try{await call(`/api/jobs/${job.id}/cuts/${c.id}/cancel`,{method:'POST'});}catch(e){setError((e as Error).message);}}
 async function removeCut(c:Cut){try{onChanged(await call<Job>(`/api/jobs/${job.id}/cuts/${c.id}`,{method:'DELETE'}));}catch(e){setError((e as Error).message);}}
 function loadCut(c:Cut){setSegs(c.segments);setTitle(c.title);if(isQuality(c.quality))setQuality(c.quality);const f=c.format==='video'?'video':'shorts';setLook({format:f,framing:c.framing,texts:Array.isArray(c.texts)?c.texts as TextItem[]:[],captions:c.captions?{on:true,look:cleanCaption(c.captions) as CaptionLook,edits:(c.captions as {edits?:Record<string,string>}).edits||{}}:capState(null),layouts:{...look.layouts,...(c.layout&&sameShapeLayout(c.layout)?{[f]:c.layout}:{})}});}
 const locked=busy(job),aspect=sw/sh,k=quality/1080,exportSize={width:Math.round(out.width*k/2)*2,height:Math.round(out.height*k/2)*2},upscaled=!!sourceSide&&quality>sourceSide+8;
 const cameraWidth=Math.max(2,Math.round(layout.camOut[2]*exportSize.width/2)*2),cameraHeight=Math.max(2,Math.round(layout.camOut[3]*exportSize.height/2)*2);
 const [,,cropWidth,cropHeight]=coverSource(0,0,layout.cam[2]*sw,layout.cam[3]*sh,cameraWidth,cameraHeight),cameraScale=Math.max(cameraWidth/cropWidth,cameraHeight/cropHeight);
 const framings:[Framing,string,string,React.ReactNode][]=format==='video'?[['fit','Imagen completa','Todo el cuadro sobre un fondo difuminado si no encaja',<Maximize size={17}/>],['split','Cámara + gameplay','Encuadra la cámara y el gameplay y coloca cada uno',<LayoutPanelTop size={17}/>]]:[['fill','Rellenar','Recorta los lados para llenar toda la pantalla vertical',<Maximize size={17}/>],['fit','Imagen completa','Conserva todo sobre un fondo difuminado',<Columns2 size={17}/>],['split','Cámara + gameplay','Encuadra la cámara y el gameplay y coloca cada uno',<LayoutPanelTop size={17}/>]];

 return <section className="cutter" aria-labelledby="cutter-title">
  <div className="cutter-head"><div><h1 id="cutter-title"><ScissorsLineDashed size={26}/>Cortador de video</h1><p className="muted">Elige las partes que quieras, encuadra la cámara y el gameplay, añade texto y obtén un solo video.</p></div>
   <label className="cutter-project"><span className="field-label">Proyecto</span><select aria-label="Proyecto a cortar" value={job.id} onChange={e=>onPick(e.target.value)}>{jobs.map(j=><option key={j.id} value={j.id}>{j.title||'Video sin título'} · {clock(j.metadata?.duration||0)}</option>)}</select></label></div>
  {locked&&<p className="cutter-warning" role="status"><Loader2 className="spin" size={16}/>Este proyecto sigue procesándose ({job.stage}). Puedes marcar partes ahora; exportar se desbloquea al terminar.</p>}
  {proxy&&!src&&<p className="cutter-note">La copia ligera mantiene el desplazamiento fluido. Selecciona el recuadro de cámara para cargar una vista más nítida aquí.</p>}
  <div className="cutter-grid">
   <div className="cutter-left">
   <div className="cutter-player">
    <div className="cutter-video" style={{aspectRatio:String(aspect),width:`min(100%, calc(62vh * ${aspect.toFixed(4)}))`}}>
     <video ref={video} src={src?.url||job.sourceUrl} preload="auto" playsInline onLoadedMetadata={e=>{const v=e.currentTarget;if(v.videoWidth&&v.videoHeight)setSize([v.videoWidth,v.videoHeight]);const p=pendingSeek.current;if(p){pendingSeek.current=null;v.currentTime=Math.max(0,p.t-(srcRef.current?.start||0));if(p.play)v.play().catch(()=>{});}}} onError={recoverPreview} onTimeUpdate={onTime} onPlay={()=>setPlaying(true)} onPause={()=>{setPlaying(false);maybeSharpen();}} onSeeked={maybeSharpen} onCanPlay={maybeSharpen} onClick={e=>{const v=e.currentTarget;if(v.paused)v.play().catch(()=>{});else v.pause();}}/>
     <span className={`cut-quality-badge ${src||!proxy?'hd':''}`}>{src?`Tramo original · ${short(src)}p`:proxy?`Copia ligera · ${Math.min(sw,sh)}p`:`${Math.min(sw,sh)}p`}</span>
     {split&&<div className="cut-box-layer">
      <CutBox box={layout.game} tone="game" label="Gameplay" ratio={gameRatio} lines={[0,.5,1]} selected={selected==='game'} onSelect={()=>setSelected('game')} onChange={b=>setLayout({...layout,game:b})}/>
      {!layout.camHidden&&<CutBox box={layout.cam} tone="cam" label="Cámara" ratio={camRatio} lines={[0,.5,1]} selected={selected==='cam'} onSelect={()=>selectCamera('cam')} onChange={b=>setLayout({...layout,cam:b})}/>}
     </div>}
    </div>
    {split&&<p className="cutter-hint"><span className="swatch cam"/>Rosa es la cámara, <span className="swatch game"/>verde es el gameplay. Arrastra un recuadro para moverlo y una esquina para redimensionar. Cada recuadro mantiene la proporción de su panel.</p>}
    <div className="cutter-controls">
     <button type="button" className="secondary" onClick={()=>{const v=video.current;if(!v)return;queue.current=null;if(v.paused)v.play().catch(()=>{});else v.pause();}}>{playing?<Pause size={16}/>:<Play size={16}/>}{playing?'Pausar':'Reproducir'}</button>
     <span className="cutter-clock" aria-live="off">{clock(t)} / {clock(duration)}</span>
     <button type="button" className="secondary" title="Atajo: I" onClick={()=>setMarkIn(round(cur()))}>Marcar inicio (I)</button>
     <button type="button" className="primary" title="Atajo: O" disabled={markIn===null} onClick={endHere}><Plus size={16}/>Agregar parte hasta aquí (O)</button>
     {markIn!==null&&<span className="cutter-mark">Inicio marcado en {clock(markIn)}<button type="button" className="text-button" aria-label="Quitar marca de inicio" onClick={()=>setMarkIn(null)}><X size={14}/></button></span>}
    </div>
    {proxy&&<div className="cutter-hd" role="status">{cameraPreviewBusy||hdBusy?<span><Loader2 className="spin" size={14}/>{cameraPreviewBusy?'Cargando vista nítida de cámara…':hdBusy}</span>:<span>{hd.length?'Hay tramos de alta calidad listos donde se descargaron.':'Pausa en cualquier punto o agrega una parte para cargar mejor calidad.'}</span>}<button type="button" className="text-button" disabled={!!hdBusy||cameraPreviewBusy} onClick={()=>sharpenHere(true)}>Mejorar calidad aquí</button>{hdNote&&<small className="trim-warning">{hdNote}</small>}</div>}
    <div className="cutter-timeline">
     <div className="cutter-zoom"><span className="muted">Arrastra por la línea para añadir una parte · clic para saltar · barras altas indican más volumen</span><span><button type="button" className="text-button" onClick={()=>zoom(.25)}><ZoomIn size={15}/>Acercar</button><button type="button" className="text-button" disabled={!view} onClick={()=>zoom(4)}><ZoomOut size={15}/>Alejar</button>{view&&<button type="button" className="text-button" onClick={()=>setView(null)}>Todo el video</button>}</span></div>
     <div ref={strip} className="timeline-strip cutter-strip" role="presentation" onPointerDown={down} onPointerMove={moveDrag} onPointerUp={up}>
      {visible.map(b=><span key={b.t} className={`timeline-bar ${b.laugh?'laugh':b.hype||b.cue?'hype':''}`} style={{left:pct(b.t),width:width(b.t,b.t+(data?.bucket||5)),height:`${Math.max(6,Math.min(100,b.loud/maxLoud*100)).toFixed(1)}%`}}/>)}
      {suggestions.filter(c=>c.end>v0&&c.start<v1).map((c,i)=><button type="button" key={'s'+i} className="cut-suggestion" style={{left:pct(Math.max(v0,c.start)),width:width(c.start,c.end)}} title={`Sugerido · ${clock(c.start)}–${clock(c.end)} · ${c.title}`} onClick={()=>seek(c.start,true)}/>)}
      {segs.map((s,i)=>s.end>v0&&s.start<v1&&<button type="button" key={'p'+i} className={`cut-part ${overlapping?'warn':''}`} style={{left:pct(Math.max(v0,s.start)),width:width(s.start,s.end)}} title={`Parte ${i+1} · ${clock(s.start)}–${clock(s.end)}`} onClick={()=>playList([s])}>{i+1}</button>)}
      {pick&&<span className="timeline-pick" style={{left:pct(pick[0]),width:width(pick[0],pick[1])}}/>}
      {markIn!==null&&markIn>=v0&&markIn<=v1&&<span className="cut-markline" style={{left:pct(markIn)}}/>}
      {t>=v0&&t<=v1&&<span className="cut-playhead" style={{left:pct(t)}}/>}
     </div>
     <div className="timeline-ticks">{ticks.map((x,i)=><span key={i} style={{left:`${i*25}%`}}>{clock(x)}</span>)}</div>
     <p className="cutter-legend"><i className="lg-part"/>Tus partes <i className="lg-suggest"/>Momentos sugeridos</p>
    </div>
    <section className="cutter-parts-inline" aria-labelledby="parts-title"><div className="cutter-panel-head"><h2 id="parts-title">Tus partes</h2>{segs.length>0&&<span className="cutter-total">{segs.length} parte{segs.length===1?'':'s'} · {clock(total)}</span>}</div>
    {!segs.length?<p className="muted">Aún no hay partes. Arrastra en la línea de tiempo, pulsa I y O durante la reproducción o agrega una sugerencia.</p>:<ol className="cut-parts">{segs.map((s,i)=><li key={i}><b>{i+1}</b><TimeField label={`Inicio parte ${i+1}`} value={s.start} max={duration} onChange={v=>update(i,{start:Math.min(v,s.end-.5)})}/><span className="cut-arrow">→</span><TimeField label={`Fin parte ${i+1}`} value={s.end} max={duration} onChange={v=>update(i,{end:Math.max(v,s.start+.5)})}/><small>{(s.end-s.start).toFixed(1)} s</small>
    <span className="cut-row-actions"><button type="button" aria-label={`Reproducir parte ${i+1}`} onClick={()=>playList([s])}><Play size={14}/></button><button type="button" aria-label={`Subir parte ${i+1}`} disabled={i===0} onClick={()=>move(i,-1)}><ArrowUp size={14}/></button><button type="button" aria-label={`Bajar parte ${i+1}`} disabled={i===segs.length-1} onClick={()=>move(i,1)}><ArrowDown size={14}/></button><button type="button" aria-label={`Quitar parte ${i+1}`} onClick={()=>setSegs(segs.filter((_,k)=>k!==i))}><Trash2 size={14}/></button></span></li>)}</ol>}
    {segs.length>0&&<div className="cut-parts-actions"><button type="button" className="secondary" onClick={()=>playList(segs)}><Play size={15}/>Ver todo el corte</button><button type="button" className="text-button" onClick={()=>setSegs([...segs].sort((a,b)=>a.start-b.start))}>Ordenar por tiempo</button><button type="button" className="text-button" onClick={()=>{setSegs([]);setMarkIn(null);}}>Limpiar todo</button></div>}
    {overlapping&&<p className="cutter-warning">Algunas partes se solapan y ese tramo saldrá repetido. Puedes dejarlo así si es intencional.</p>}
    </section>
       </div>
   <section className="cutter-panel cutter-suggestions" aria-labelledby="suggest-title"><div className="cutter-panel-head"><h2 id="suggest-title"><Sparkles size={18}/>Momentos sugeridos</h2>{(data?.candidates.length||0)>8&&<button type="button" className="text-button" onClick={()=>setShowAll(!showAll)}>{showAll?'Ver menos':`Ver los ${data!.candidates.length}`}</button>}</div>
    {!data?<p className="muted">{timelineNote||<><Loader2 className="spin" size={15}/> Buscando las partes intensas y activas…</>}</p>:!suggestions.length?<p className="muted">No hay sugerencias para este video.</p>:
    <ul className="timeline-candidates">{suggestions.map((c,i)=><li key={i}><button type="button" className="candidate-time" onClick={()=>seek(c.start,true)}>{clock(c.start)}</button><span className="candidate-kind">{Math.round(c.end-c.start)} s</span><span className="candidate-title">{c.title}{c.reasons?.[0]&&<small className="cut-reason"> · {c.reasons[0]}</small>}</span><span className="candidate-score">{c.score}</span><button type="button" className="secondary" onClick={()=>add(c)}><Plus size={14}/>Agregar</button></li>)}</ul>}
    {!!data?.clips.length&&<button type="button" className="text-button" onClick={()=>setSegs([...segs,...data.clips.filter(c=>c.kept).map(c=>({start:round(c.start),end:round(c.end)}))])}><Plus size={14}/>Agregar los {data.clips.filter(c=>c.kept).length} clips conservados de este proyecto</button>}
   </section>
   </div>
   <aside className="cutter-side">
    <section className="cutter-panel" aria-labelledby="look-title"><div className="cutter-panel-head"><h2 id="look-title">Vista previa</h2><span className="cutter-total">{format==='video'?'16:9':'9:16'} · {exportSize.width} × {exportSize.height}</span></div>
     <div className="cut-shape-tabs" role="radiogroup" aria-label="Forma del video">{([['shorts','Vertical 9:16',<RectangleVertical key="v" size={17}/>],['video','Horizontal 16:9',<RectangleHorizontal key="h" size={17}/>]] as const).map(([f,name,icon])=><button type="button" role="radio" key={f} aria-checked={format===f} className={format===f?'selected':''} onClick={()=>chooseFormat(f)}>{icon}{name}</button>)}</div>
     <div className={`cut-preview ${format}`} style={{maxWidth:format==='video'?'100%':'300px'}}>
      <canvas ref={canvas} width={cs} height={Math.round(cs*out.height/out.width)} aria-label="Vista previa del video exportado"/>
      <div className="cut-box-layer" onPointerDown={()=>setSelected(null)}>
       {split&&<CutBox box={layout.gameOut} tone="game" label="Panel gameplay" lines={[0,.5,1,...(layout.camHidden?[]:[layout.camOut[1],layout.camOut[1]+layout.camOut[3],layout.camOut[0],layout.camOut[0]+layout.camOut[2]])]} selected={selected==='gameOut'} onSelect={()=>setSelected('gameOut')} onChange={b=>setLayout(withPanel(layout,'game',b,format,sw,sh) as Layout)}/>}
       {split&&!layout.camHidden&&<CutBox box={layout.camOut} tone="cam" label="Panel cámara" lines={[0,.5,1,layout.gameOut[1],layout.gameOut[1]+layout.gameOut[3],layout.gameOut[0],layout.gameOut[0]+layout.gameOut[2]]} selected={selected==='camOut'} onSelect={()=>selectCamera('camOut')} onChange={b=>setLayout(withPanel(layout,'cam',b,format,sw,sh) as Layout)}/>}
       {captions.on&&bounds.__caption&&<CutBox box={bounds.__caption} tone="text" label="Subtítulos" resizable={false} lines={[.5]} selected={selected==='__caption'} onSelect={()=>setSelected('__caption')} onChange={nb=>setCapLook({x:+(nb[0]+nb[2]/2).toFixed(4),y:+(nb[1]+nb[3]/2).toFixed(4)})}/>}
       {texts.filter(x=>bounds[x.id]).map(x=>{const b=bounds[x.id];return <CutBox key={x.id} box={b} tone="text" label={`Texto: ${x.text.slice(0,24)}`} resizable={false} lines={[.5]} selected={selected===x.id} onSelect={()=>setSelected(x.id)} onChange={nb=>editText(x.id,{x:+(nb[0]+nb[2]/2).toFixed(4),y:+(nb[1]+nb[3]/2).toFixed(4)})}/>;})}
      </div>
     </div>
     <p className="cutter-hint">{split?'Arrastra los paneles para ubicar la cámara y el gameplay; arrastra una esquina para redimensionar. Arrastra el texto para moverlo.':'Arrastra el texto para moverlo. Elige Cámara + gameplay para encuadrar y ubicar la cámara.'}</p>
     {split&&!layout.camHidden&&<div className="cut-layout-tools">
      <div className="cut-layout-row"><button type="button" className="text-button" aria-expanded={showCameraPixels} onClick={()=>{setShowCameraPixels(!showCameraPixels);if(!showCameraPixels)void sharpenHere(true);}}><ZoomIn size={15}/>Cámara al 100%</button></div>
      <p className="cutter-hint">Recorte de cámara {Math.round(cropWidth)} × {Math.round(cropHeight)} → panel {cameraWidth} × {cameraHeight}{cameraScale>1.05?` · ampliación ${cameraScale.toFixed(1)}×`:''}</p>
      {showCameraPixels&&<div className="cut-camera-sample" tabIndex={0} role="region" aria-label="Recorte de cámara a tamaño de salida"><canvas ref={cameraCanvas} width={cameraWidth} height={cameraHeight} aria-label="Recorte de cámara al 100%"/></div>}
     </div>}
     <div className="cut-shapes" role="radiogroup" aria-label="Encuadre">{framings.map(([id,name,about,icon])=><button type="button" role="radio" key={id} aria-checked={framing===id} className={framing===id?'selected':''} onClick={()=>setLook({framing:id})}>{icon}<span><strong>{name}</strong><small>{about}</small></span>{framing===id&&<Check size={15}/>}</button>)}</div>
     {split&&<div className="cut-layout-tools">
      <div className="cut-presets" role="group" aria-label="Diseños predefinidos">{PRESETS[format].map(p=><button type="button" key={p.id} className="chip" onClick={()=>setLayout(applyPreset(layout,p,format,sw,sh) as Layout)}>{p.name}</button>)}<button type="button" className="chip" onClick={()=>setLayout(defaultLayout(format,sw,sh) as Layout)}>Restablecer</button></div>
      <div className="cut-layout-row"><button type="button" className="secondary" disabled={camBusy} title="Busca la cámara del streamer en la posición actual" onClick={findCamera}>{camBusy?<Loader2 className="spin" size={15}/>:<ScanFace size={15}/>}Buscar cámara aquí</button>
       <label className="check-option"><input type="checkbox" checked={!layout.camHidden} onChange={e=>setLayout({...layout,camHidden:!e.target.checked})}/>Mostrar cámara</label>
       <label className="check-option"><input type="checkbox" checked={layout.camOnTop} disabled={layout.camHidden} onChange={e=>setLayout({...layout,camOnTop:e.target.checked})}/>Cámara al frente</label></div>
      {camNote&&<p className="cutter-note" role="status">{camNote}</p>}
     </div>}
     <div className="cut-texts cut-captions"><div className="cutter-panel-head"><h3><Captions size={17}/>Subtítulos</h3>{captions.on?<button type="button" className="text-button danger-text" onClick={()=>setCaptions({on:false})}><Trash2 size={14}/>Quitar subtítulos</button>:<button type="button" className="secondary" disabled={!segs.length} title={segs.length?'Transcribe tus partes y muestra las palabras sincronizadas':'Agrega primero una parte'} onClick={()=>setCaptions({on:true})}><Plus size={15}/>Agregar subtítulos automáticos</button>}</div>
      {!captions.on?<p className="muted">{segs.length?'Transcribe tus partes y coloca las palabras habladas en pantalla, sincronizadas. Puedes darles estilo como texto.':'Agrega una parte y luego activa los subtítulos automáticos.'}</p>:<>
       <p className="cutter-hint" role="status">{capBusy?<><Loader2 className="spin" size={14}/> Transcribiendo tus partes… (1 minuto de video toma unos 10–30 s)</>:capNote?<span className="trim-warning">{capNote}</span>:busy(job)?'Los subtítulos cargan cuando termina el proceso del proyecto.':wordCount?`${wordCount} palabras · arrastra los subtítulos en la vista previa para moverlos`:segs.length?'No se detectó voz en estas partes.':'Agrega una parte para obtener subtítulos.'}</p>
       <div className="cut-presets" role="group" aria-label="Estilos de subtítulos">{CAPTION_PRESETS.map(p=><button type="button" key={p.id} className="chip" onClick={()=>setCapLook(p.look as Partial<CaptionLook>)}>{p.name}</button>)}</div>
       <div className="cut-text-grid">
        <label><span className="field-label">Fuente</span><select aria-label="Tipografía de subtítulos automáticos" value={captions.look.font} onChange={e=>setCapLook({font:e.target.value})} style={{fontFamily:`"${cutFont(captions.look.font).family}"`}}>{TEXT_FONTS.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
        <label><span className="field-label">Estilo</span><select aria-label="Estilo de subtítulos automáticos" value={captions.look.style} onChange={e=>setCapLook({style:e.target.value as CaptionLook['style']})}><option value="outline">Contorno negro</option><option value="box">Caja de fondo</option><option value="shadow">Sombra marcada</option></select></label>
        <label><span className="field-label">Tamaño · {Math.round(captions.look.size*100)}</span><input aria-label="Tamaño de subtítulos automáticos" type="range" min="3" max="18" step=".5" value={captions.look.size*100} onChange={e=>setCapLook({size:e.target.valueAsNumber/100})}/></label>
        <label><span className="field-label">Palabras a la vez</span><select aria-label="Palabras a la vez" value={captions.look.words} onChange={e=>setCapLook({words:Number(e.target.value)})}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
        <label className="color-field"><span className="field-label">Color</span><input aria-label="Color de subtítulos automáticos" type="color" value={captions.look.color} onChange={e=>setCapLook({color:e.target.value})}/></label>
        <label className="color-field"><span className="field-label">Palabra hablada</span><input aria-label="Color de palabra activa" type="color" value={captions.look.highlight} onChange={e=>setCapLook({highlight:e.target.value})}/></label>
        {captions.look.style==='box'&&<label className="color-field"><span className="field-label">Caja</span><input aria-label="Color de caja de subtítulos" type="color" value={captions.look.boxColor} onChange={e=>setCapLook({boxColor:e.target.value})}/></label>}
       </div>
       <div className="cut-layout-row"><label className="check-option"><input type="checkbox" checked={captions.look.upper} onChange={e=>setCapLook({upper:e.target.checked})}/>MAYÚSCULAS</label><button type="button" className="text-button" onClick={()=>setCapLook({x:.5})}>Centrar</button></div>
       {wordCount>0&&<details className="cut-fix-words"><summary>Corregir una palabra</summary><p className="cutter-hint">Haz clic en una palabra para corregirla. El audio no cambia.</p><div className="cut-word-chips">{capWords!.words.flatMap((list,i)=>list.map(w=>({w,i}))).map(({w,i})=>{const k=wordKey(w),fixed=captions.edits[k];return fixing===k?<input key={i+k} className="cut-word-input" autoFocus aria-label={`Corregir "${w.text}"`} maxLength={60} defaultValue={fixed??w.text} onBlur={e=>{const v=e.currentTarget.value.trim(),next={...captions.edits};if(!v||v===w.text)delete next[k];else next[k]=v;setCaptions({edits:next});setFixing(null);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape')setFixing(null);}}/>:<button type="button" key={i+k} className={`cut-word ${fixed!==undefined?'fixed':''}`} title={`${clock(w.start)} · clic para corregir`} onClick={()=>{setFixing(k);seek(w.start);}}>{fixed??w.text}</button>;})}</div></details>}
      </>}
     </div>
     <div className="cut-texts"><div className="cutter-panel-head"><h3><Type size={17}/>Texto</h3><button type="button" className="secondary" disabled={texts.length>=8} onClick={addText}><Plus size={15}/>Agregar texto</button></div>
      {!texts.length?<p className="muted">Agrega un subtítulo, título o @usuario. Permanece en pantalla todo el video.</p>:<div className="cut-text-chips">{texts.map((x,i)=><button type="button" key={x.id} className={`chip ${selected===x.id?'selected':''}`} onClick={()=>setSelected(x.id)}>{x.text.trim().slice(0,18)||`Texto ${i+1}`}</button>)}</div>}
      {chosen&&<div className="cut-text-edit">
       <label><span className="field-label">Texto</span><textarea aria-label="Texto en pantalla" rows={2} maxLength={200} value={chosen.text} onChange={e=>editText(chosen.id,{text:e.target.value})}/></label>
       <div className="cut-text-grid">
        <label><span className="field-label">Fuente</span><select aria-label="Fuente del texto" value={chosen.font} onChange={e=>editText(chosen.id,{font:e.target.value})} style={{fontFamily:`"${TEXT_FONTS.find(f=>f.id===chosen.font)?.family}"`}}>{TEXT_FONTS.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
        <label><span className="field-label">Estilo</span><select aria-label="Estilo del texto" value={chosen.style} onChange={e=>editText(chosen.id,{style:e.target.value as TextItem['style']})}><option value="outline">Contorno negro</option><option value="box">Caja de fondo</option><option value="plain">Sombra suave</option></select></label>
        <label><span className="field-label">Tamaño · {Math.round(chosen.size*100)}</span><input aria-label="Tamaño del texto" type="range" min="2" max="20" step=".5" value={chosen.size*100} onChange={e=>editText(chosen.id,{size:e.target.valueAsNumber/100})}/></label>
        <label className="color-field"><span className="field-label">Color</span><input aria-label="Color del texto" type="color" value={chosen.color} onChange={e=>editText(chosen.id,{color:e.target.value})}/></label>
        {chosen.style==='box'&&<label className="color-field"><span className="field-label">Caja</span><input aria-label="Color de caja del texto" type="color" value={chosen.boxColor} onChange={e=>editText(chosen.id,{boxColor:e.target.value})}/></label>}
       </div>
       <div className="cut-layout-row"><label className="check-option"><input type="checkbox" checked={chosen.upper} onChange={e=>editText(chosen.id,{upper:e.target.checked})}/>MAYÚSCULAS</label><button type="button" className="text-button" onClick={()=>editText(chosen.id,{x:.5})}>Centrar</button><button type="button" className="text-button danger-text" onClick={()=>{setTexts(texts.filter(x=>x.id!==chosen.id));setSelected(null);}}><Trash2 size={14}/>Quitar</button></div>
      </div>}
     </div>
    </section>
    <section className="cutter-panel" aria-labelledby="export-title"><h2 id="export-title">Exportar</h2>
     <div className="cut-quality" role="radiogroup" aria-label="Calidad de exportación">{QUALITIES.map(([q,name])=><button type="button" role="radio" key={q} aria-checked={quality===q} className={`chip ${quality===q?'selected':''}`} onClick={()=>setQuality(q)}>{name}</button>)}</div>
     <p className="cutter-hint">{exportSize.width} × {exportSize.height}{quality>1080?' · usa metraje original de mayor resolución si existe. Metraje menor se reescala.':quality===720?' · archivo más liviano, exportación más rápida.':' · lo habitual para Shorts y YouTube.'}</p>
     {upscaled&&<p className="cutter-note">Este video tiene como máximo {sourceSide}p, así que {quality}p se reescala: un archivo más grande pero sin detalle extra.</p>}
     <label><span className="field-label">Nombre (opcional)</span><input aria-label="Nombre del corte" maxLength={80} value={title} placeholder={`Corte de ${job.title||'este video'}`.slice(0,80)} onChange={e=>setTitle(e.target.value)}/></label>
     {format==='shorts'&&total>60&&<p className="cutter-note">Supera el minuto. YouTube admite Shorts de hasta 3 minutos, pero bloquea cualquier Short de más de 1 minuto que reciba reclamo de copyright.</p>}
     {error&&<p className="trim-warning" role="alert"><CircleAlert size={15}/>{error}</p>}
     <button type="button" className="primary cut-export" disabled={!segs.length||sending||locked||rendering||(captions.on&&capBusy)} onClick={exportCut}>{sending?<Loader2 className="spin" size={17}/>:<ScissorsLineDashed size={17}/>}{rendering?'Renderizando un corte…':!segs.length?'Agrega una parte para exportar':`Exportar ${segs.length} parte${segs.length===1?'':'s'} · ${clock(total)}`}</button>
    </section>
   </aside>
  </div>
  {!!job.cuts?.length&&<section className="cutter-panel" aria-labelledby="cuts-title"><h2 id="cuts-title">Tus cortes</h2><ul className="cut-list">{job.cuts.map(c=><li key={c.id} className={`cut-item ${c.status}`}>
   {c.status==='done'?<video controls preload="none" src={`/api/jobs/${job.id}/cuts/${c.id}?v=${encodeURIComponent(c.finishedAt||'')}`} className={c.format==='video'?'wide':'tall'}/>:<div className={`cut-thumb ${c.format==='video'?'wide':'tall'}`}>{c.status==='rendering'?<Loader2 className="spin" size={26}/>:<CircleAlert size={26}/>}</div>}
   <div className="cut-info"><strong>{c.title}</strong><small>{c.quality||1080}p · {c.format==='video'?'Horizontal 16:9':'Vertical 9:16'} · {c.framing==='split'?'cámara + gameplay':c.framing==='fit'?'imagen completa':'rellenar'}{c.captions?' · subtítulos':''}{c.texts?.length?` · ${c.texts.length} texto${c.texts.length===1?'':'s'}`:''} · {c.segments.length} parte{c.segments.length===1?'':'s'} · {clock(c.duration||c.length)}{c.bytes?` · ${mb(c.bytes)}`:''}</small>
    {c.status==='rendering'&&<><div className="progress-track"><i style={{width:`${Math.max(2,c.progress*100)}%`}}/></div><button type="button" className="text-button" onClick={()=>cancelCut(c)}>Cancelar</button></>}
    {c.status==='failed'&&<p className="trim-warning">{c.error||'El corte falló.'}</p>}
    {c.status==='done'&&!!c.sourceSide&&(c.quality||1080)>c.sourceSide+8&&<p className="cutter-note">Reescalado: este tramo del directo solo estaba en {c.sourceSide}p.</p>}
    {c.preview&&<p className="cutter-note">Algunas partes usaron la copia ligera (menor calidad) porque falló la descarga en alta calidad{c.previewReason?`: ${c.previewReason}`:''}. Exporta de nuevo para reintentar.</p>}
    {posted[c.id]&&<p className="cutter-note" role="status">{posted[c.id]} <button type="button" className="text-button" onClick={onOpenCalendar}><CalendarPlus size={14}/>Abrir Calendario</button></p>}
    <span className="cut-item-actions">{c.status==='done'&&<button type="button" className="primary" disabled={posting===c.id||locked} aria-haspopup="dialog" onClick={()=>setPostChoice(c)}>{posting===c.id?<Loader2 className="spin" size={15}/>:<Upload size={15}/>}Publicar</button>}{c.status==='done'&&<a className="secondary" href={`/api/jobs/${job.id}/cuts/${c.id}?download=1`}><Download size={15}/>Descargar</a>}{c.status!=='rendering'&&<><button type="button" className="text-button" onClick={()=>loadCut(c)}>Editar de nuevo</button><button type="button" className="text-button danger-text" onClick={()=>removeCut(c)}><Trash2 size={14}/>Eliminar</button></>}</span></div></li>)}</ul></section>}
 {postChoice&&<dialog ref={postPicker} className="editor-dialog post-dialog cut-post-dialog" aria-labelledby="cut-post-title"
  onClose={e=>{if(e.target===e.currentTarget)setPostChoice(null);}} onCancel={e=>{if(e.target===e.currentTarget&&preparingTikTok)e.preventDefault();}}>
  <header className="editor-header"><div><span>{postChoice.title}</span><h2 id="cut-post-title">Publicar este corte</h2></div><button type="button" className="icon-button" aria-label="Cerrar" disabled={preparingTikTok} onClick={()=>postPicker.current?.close()}><X size={18}/></button></header>
  <div className="post-body post-destination-details">
   <div><p>Guarda un borrador de YouTube en el Calendario de publicación para editar sus datos o programarlo.</p>
    <button type="button" className="secondary" disabled={preparingTikTok} onClick={()=>{postPicker.current?.close();void postCut(postChoice);}}><CalendarPlus size={16}/>Guardar borrador en YouTube</button></div>
   <div><p>{postChoice.format==='shorts'?'Envía este corte vertical a la bandeja de TikTok para revisarlo.':'Exporta un corte vertical para poder enviarlo a TikTok.'}</p>
    <TikTokExport jobId={job.id} clipId={`cut:${postChoice.id}`} onConnect={onConnectPosting} disabled={postChoice.format!=='shorts'} onPreparing={setPreparingTikTok}/></div>
  </div>
 </dialog>}
 </section>;
}
