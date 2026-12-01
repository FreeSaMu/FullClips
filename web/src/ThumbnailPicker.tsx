import {useRef,useState} from 'react';import {ImagePlus,Loader2,Trash2,Sparkles,Download} from 'lucide-react';import './publishing.css';
// Custom thumbnail for a main-video post: scrub to a frame, add big text, render it on the server.
type ThumbPost={id:string;format:string;locked:boolean;source?:{jobId?:string;clipId?:string};thumbnail?:{time:number|null;text:string;auto?:boolean;updatedAt:string};thumbnailError?:string};
async function call(url:string,init?:RequestInit){const r=await fetch(url,{...init,headers:{'Content-Type':'application/json'}});const data=r.headers.get('content-type')?.includes('json')?await r.json():{};if(!r.ok)throw new Error(data.error||`Error en la solicitud (${r.status})`);return data;}
export function ThumbnailPicker({post,onSaved}:{post:ThumbPost;onSaved:()=>void|Promise<void>}){
 const video=useRef<HTMLVideoElement>(null),[time,setTime]=useState(post.thumbnail?.time||0),[text,setText]=useState(post.thumbnail?.text||''),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const [version,setVersion]=useState(post.thumbnail?.updatedAt||''),[shortImage,setShortImage]=useState(''),[live,setLive]=useState(false);
 const linked=!!post.source?.clipId&&post.source.clipId!=='stream-summary';
 // Miniatura automática: recorta la mejor reacción del streamer sobre el gameplay, texto grande y nombre del juego (server/autothumb.mjs).
 async function auto(){setBusy('auto');setError('');try{const p=await call(`/api/posting/${post.id}/thumbnail/auto`,{method:'POST',body:JSON.stringify({...(text.trim()?{text:text.trim()}:{}),live})});if(p.shortThumbnail)setShortImage(p.shortThumbnail.url);else setVersion(p.thumbnail?.updatedAt||String(Date.now()));await onSaved();}catch(e){setError((e as Error).message);}finally{setBusy('');}}
 const autoControls=linked&&<div className="thumb-auto"><label><input type="checkbox" checked={live} disabled={post.locked} onChange={e=>setLive(e.target.checked)}/> Etiqueta EN VIVO</label><button type="button" className="secondary" disabled={!!busy||post.locked} onClick={auto}>{busy==='auto'?<Loader2 className="spin" size={16}/>:<Sparkles size={16}/>}{post.format==='video'?'Crear miniatura automática':'Crear imagen de miniatura'}</button><small className="muted">Elige la mayor reacción del streamer y la recorta sobre el gameplay. El texto grande toma el campo de abajo o el título del clip.</small></div>;
 if(post.format!=='video')return <div className="thumb-picker thumb-note"><strong>Miniatura</strong><p className="muted">YouTube no permite definir miniaturas de Shorts desde apps externas; elígela en la app móvil tras subirlo. Aquí puedes generar una imagen para otras plataformas.</p>
  {linked&&<label>Texto grande (opcional) <span className="counter">{text.length}/40</span><input maxLength={40} value={text} placeholder="NO PUEDE SER" onChange={e=>setText(e.target.value)}/></label>}{autoControls}
  {shortImage&&<div className="thumb-current"><img alt="Miniatura automática" src={shortImage}/><a className="text-button" href={shortImage} download="miniatura.jpg"><Download size={14}/>Descargar imagen</a></div>}{error&&<p role="alert" className="trim-warning">{error}</p>}</div>;
 async function save(){setBusy('save');setError('');try{const p=await call(`/api/posting/${post.id}/thumbnail`,{method:'POST',body:JSON.stringify({time:Number(time.toFixed(2)),text:text.trim()})});setVersion(p.thumbnail?.updatedAt||String(Date.now()));await onSaved();}catch(e){setError((e as Error).message);}finally{setBusy('');}}
 async function remove(){setBusy('remove');setError('');try{await call(`/api/posting/${post.id}/thumbnail`,{method:'DELETE'});setVersion('');await onSaved();}catch(e){setError((e as Error).message);}finally{setBusy('');}}
 return <div className="thumb-picker"><div className="thumb-head"><strong>Miniatura</strong><small className="muted">1280×720 · se sube después del video</small></div>
  <div className="thumb-grid"><div className="thumb-frame"><video ref={video} muted preload="metadata" src={`/api/posting/${post.id}/video`} onLoadedMetadata={e=>{e.currentTarget.currentTime=time;}} onSeeked={e=>setTime(e.currentTarget.currentTime)}/>{text.trim()&&<span className="thumb-overlay">{text.trim()}</span>}</div>
   <div className="thumb-current">{version?<><img alt="Miniatura personalizada actual" src={`/api/posting/${post.id}/thumbnail?v=${encodeURIComponent(version)}`}/><button type="button" className="text-button" disabled={!!busy||post.locked} onClick={remove}>{busy==='remove'?<Loader2 className="spin" size={14}/>:<Trash2 size={14}/>}Usar la que elija YouTube</button></>:<p className="muted">Sin miniatura personalizada. YouTube elegirá un fotograma por ti.</p>}</div></div>
  <label>Fotograma <span className="counter">{time.toFixed(1)} s</span><input type="range" min={0} max={video.current?.duration||600} step={0.1} value={time} disabled={post.locked} onChange={e=>{const t=Number(e.target.value);setTime(t);if(video.current)video.current.currentTime=t;}}/></label>
  <label>Texto grande en la miniatura (opcional) <span className="counter">{text.length}/40</span><input maxLength={40} value={text} disabled={post.locked} placeholder="IBAI SE PASA" onChange={e=>setText(e.target.value)}/></label>
  {autoControls}
  <button type="button" className="secondary" disabled={!!busy||post.locked} onClick={save}>{busy==='save'?<Loader2 className="spin" size={16}/>:<ImagePlus size={16}/>}Usar este fotograma</button>
  {post.thumbnailError&&<p role="alert" className="trim-warning">{post.thumbnailError}</p>}{error&&<p role="alert" className="trim-warning">{error}</p>}
 </div>;
}
// Title choices from the AI: tap one to use it as the post title.
export function TitleOptions({options,current,onPick}:{options:string[];current:string;onPick:(t:string)=>void}){
 if(options.length<2)return null;
 return <div className="title-options" role="group" aria-label="Opciones de título"><small className="muted">Opciones de título</small>{options.map(t=><button type="button" key={t} aria-pressed={t===current} onClick={()=>onPick(t)}>{t}</button>)}</div>;
}
