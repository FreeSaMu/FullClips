import {useEffect,useRef,useState} from 'react';
import {Upload,X,Loader2,ExternalLink,CalendarClock,MonitorPlay,Smartphone,RefreshCw,Sparkles} from 'lucide-react';
import type {Job,Clip,UploadMetadata} from './types';import {TitleOptions} from './ThumbnailPicker';
import {TikTokExport} from './TikTokExport';

type Publication={metadata:UploadMetadata;exported:boolean;format:'shorts'|'video';media?:{width:number;height:number};connected:boolean;channelTitle:string;ai:boolean};
type AiDraft={metadata:UploadMetadata;hashtags:string[];rationale:string;trendingUsed:number};
type Post={id:string;state:string;error?:string;url?:string};
const CATEGORIES:[string,string][]=[['20','Videojuegos'],['24','Entretenimiento'],['22','Gente y blogs'],['23','Comedia'],['17','Deportes'],['10','Música'],['27','Educación'],['28','Ciencia y tecnología'],['26','Consejos y estilo'],['19','Viajes y eventos']];
const DONE=/^(uploaded-|scheduled$|published$|needs-retry$)/;

async function api<T>(url:string,init?:RequestInit):Promise<T>{const r=await fetch(url,{...init,headers:{'Content-Type':'application/json',...init?.headers}});
 // Una respuesta HTML significa que el servidor es de una versión anterior o está caído.
 if(!(r.headers.get('content-type')||'').includes('json'))throw new Error(r.status===404?'El servidor está ejecutando una versión anterior. Reinícialo (Ctrl+C y luego npm start) e intenta Publicar de nuevo.':`El servidor respondió de forma inesperada (${r.status}). Comprueba que está ejecutándose.`);
 const d=await r.json();if(!r.ok)throw new Error(d.error||`Error en la solicitud (${r.status})`);return d;}
const localInput=(d:Date)=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);

/** The finished video with its preview picture, so you see what you are about to post. */
function PostPreview({job,clipId,portrait,note}:{job:Job;clipId:string;portrait:boolean;note:string}){
 const summary=clipId==='stream-summary',v=encodeURIComponent(summary?job.summary?.createdAt||'':job.exports.find(e=>e.clipId===clipId)?.createdAt||'');
 const src=summary?`/api/jobs/${job.id}/summary?v=${v}`:`/api/jobs/${job.id}/export/${clipId}?v=${v}`,poster=summary?`/api/jobs/${job.id}/summary?type=jpg&v=${v}`:`/api/jobs/${job.id}/clips/${clipId}/poster?v=${v}`;
 return <div className={`post-preview ${portrait?'':'wide'}`}><video key={src} src={src} poster={poster} controls muted playsInline preload="none" aria-label="Vista previa del video que vas a publicar"/><div><strong>Vista previa</strong><p className="muted">{note}</p></div></div>;
}

export default function PostDialog({job,clip,onClose,onReexport,onConnect}:{job:Job;clip:Pick<Clip,'id'|'title'>&{titleOptions?:string[]};onClose:()=>void;onReexport?:(format:'video'|'shorts')=>void;onConnect:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [pub,setPub]=useState<Publication|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[post,setPost]=useState<Post|null>(null),[postAs,setPostAs]=useState<'video'|'shorts'>('shorts'),[writing,setWriting]=useState(false),[ai,setAi]=useState<AiDraft|null>(null);
 const [title,setTitle]=useState(''),[description,setDescription]=useState(''),[tags,setTags]=useState(''),[categoryId,setCategoryId]=useState('22');
 const [privacy,setPrivacy]=useState('private'),[kids,setKids]=useState<''|'no'|'yes'>(''),[publishAt,setPublishAt]=useState(localInput(new Date(Date.now()+3600000)));
 const [destination,setDestination]=useState<'youtube'|'tiktok'>('youtube'),[preparingTikTok,setPreparingTikTok]=useState(false);
 useEffect(()=>{dialog.current?.showModal();api<Publication>(`/api/jobs/${job.id}/clips/${clip.id}/publication`).then(p=>{setPub(p);setPostAs(p.format);setTitle(p.metadata.title.slice(0,100));setDescription(p.metadata.description||'');setTags((p.metadata.tags||[]).join(', '));setCategoryId(p.metadata.categoryId||'22');}).catch(e=>setError(e.message));},[job.id,clip.id]);
 // Follow the upload until YouTube reports a final state.
 useEffect(()=>{if(!post||DONE.test(post.state))return;const timer=setInterval(()=>api<{posts:Post[]}>('/api/posting').then(r=>{const next=r.posts.find(p=>p.id===post.id);if(next)setPost(next);}).catch(()=>{}),2000);return ()=>clearInterval(timer);},[post]);
 const tagList=tags.split(',').map(t=>t.trim()).filter(Boolean),tagChars=tagList.join(',').length;
 const mismatch=!!pub&&postAs!==pub.format;
 const problem=!pub?'':mismatch?(pub.format==='shorts'?'Esta exportación es vertical, así que YouTube la publicaría como Short. Reexpórtala como video principal 16:9 primero.':'Esta exportación es 16:9, así que YouTube la publicaría como video normal. Reexpórtala en vertical para Shorts primero.'):!pub.exported?'Exporta este clip primero: el botón Publicar envía el archivo de video terminado.':!title.trim()?'Agrega un título.':title.length>100?'Los títulos tienen un límite de 100 caracteres.':/[<>]/.test(title+description)?'YouTube no permite < ni > en títulos o descripciones.':tagChars>440?'Las etiquetas superan el límite de 440 caracteres.':!kids?'Elige si este video es contenido creado para niños.':privacy==='schedule'&&Date.parse(publishAt)<Date.now()+60000?'Elige una hora de publicación al menos un minuto en el futuro.':'';
 async function writeWithAi(){setWriting(true);setError('');try{const d=await api<AiDraft>(`/api/jobs/${job.id}/clips/${clip.id}/metadata/ai`,{method:'POST',body:JSON.stringify({format:postAs,categoryId})});setTitle(d.metadata.title);setDescription(d.metadata.description);setTags(d.metadata.tags.join(', '));setAi(d);}catch(e){setError((e as Error).message);}finally{setWriting(false);}}
 async function submit(upload:boolean){setBusy(true);setError('');try{
  const draft=await api<Post>('/api/posting/export',{method:'POST',body:JSON.stringify({jobId:job.id,clipId:clip.id,format:postAs,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,metadata:{title:title.trim(),description,tags:tagList,categoryId},settings:{privacy,madeForKids:kids==='yes',publishAt:privacy==='schedule'?new Date(publishAt).toISOString():undefined}})});
  if(upload){await api('/api/posting/run',{method:'POST',body:JSON.stringify({ids:[draft.id]})});setPost({...draft,state:'uploading'});}else setPost({...draft,state:'draft'});
 }catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const close=()=>{dialog.current?.close();onClose();};
 const finished=post&&DONE.test(post.state),uploading=post&&post.state==='uploading';
 const portrait=!!pub&&(pub.media?pub.media.width<pub.media.height:pub.format==='shorts');
 return <dialog ref={dialog} className="editor-dialog post-dialog" aria-labelledby="post-title" onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();if(!preparingTikTok)close();}}>
  <header className="editor-header"><div><span>{destination==='youtube'?`Publicar en YouTube${pub?.channelTitle?` · ${pub.channelTitle}`:''}`:'Enviar a bandeja de TikTok'}</span><h2 id="post-title">¿Listo para publicar?</h2></div><button className="icon-button" disabled={preparingTikTok} aria-label="Cerrar" onClick={close}><X size={18}/></button></header>
  <div className="post-body">
   {!post&&<div className="post-destinations" role="group" aria-label="Destino de publicación">
    <button type="button" aria-pressed={destination==='youtube'} disabled={busy||preparingTikTok} onClick={()=>{setDestination('youtube');if(pub)setError('');}}><MonitorPlay size={17}/>YouTube</button>
    <button type="button" aria-pressed={destination==='tiktok'} disabled={busy||preparingTikTok} onClick={()=>{setDestination('tiktok');if(pub)setError('');}}><Smartphone size={17}/>TikTok</button>
   </div>}
   {pub?.exported&&!post&&<PostPreview job={job} clipId={clip.id} portrait={portrait} note={destination==='tiktok'?'TikTok te permite elegir la portada en su app antes de publicar.':postAs==='video'?'Al guardar, FullClips genera una miniatura automática de la mayor reacción del streamer. Puedes cambiarla en el Calendario (Editar).':'YouTube solo permite elegir la miniatura de un Short en su app móvil, tras subirlo. Este es el fotograma inicial.'}/>}
   {!pub&&!error&&<p className="loading-words"><Loader2 className="spin" size={16}/>Escribiendo el título y la descripción…</p>}
   {pub&&destination==='tiktok'&&<div className="post-destination-details">
    <p>TikTok recibe el video vertical terminado en tu Bandeja de entrada, donde podrás revisarlo y publicarlo.</p>
    {!pub.exported?<p className="trim-warning">Exporta primero el clip terminado.</p>:!portrait?<p className="trim-warning">TikTok requiere una exportación vertical.</p>:null}
    {pub.exported&&!portrait&&onReexport&&<button type="button" className="secondary" onClick={()=>{onReexport('shorts');close();}}><RefreshCw size={15}/>Reexportar en vertical</button>}
   </div>}
   {pub&&!post&&destination==='youtube'&&<form id="post-form" onSubmit={e=>{e.preventDefault();submit(true);}}>
    <div className="format-choice" role="radiogroup" aria-label="Publicar como"><button type="button" role="radio" aria-checked={postAs==='video'} className={postAs==='video'?'chosen':''} onClick={()=>setPostAs('video')}><MonitorPlay size={20}/><strong>Video principal</strong><small>16:9 en la pestaña Videos de tu canal</small></button><button type="button" role="radio" aria-checked={postAs==='shorts'} className={postAs==='shorts'?'chosen':''} onClick={()=>setPostAs('shorts')}><Smartphone size={20}/><strong>Shorts</strong><small>Vertical, hasta 3 minutos</small></button></div>
    {mismatch&&onReexport&&<button type="button" className="secondary" onClick={()=>{onReexport(postAs);close();}}><RefreshCw size={15}/>Reexportar como {postAs==='video'?'video principal (1920 × 1080)':'Short (1080 × 1920)'}</button>}
    {!pub.connected&&<p className="setup-warning">YouTube no está conectado. Guarda un borrador ahora y súbelo luego desde el Calendario de publicación, o conéctalo en Automatización.</p>}
    <div className="ai-row"><button type="button" className="secondary" disabled={writing||!pub.ai} onClick={writeWithAi}>{writing?<Loader2 className="spin" size={15}/>:<Sparkles size={15}/>}{writing?'Escribiendo…':ai?'Escribir de nuevo':'Escribir con IA'}</button>{!pub.ai&&<small>Agrega una clave gratuita <code>GEMINI_API_KEY</code> (aistudio.google.com/app/apikey) en tu archivo <code>.env</code> y reinicia para que la IA escriba ganchos, hashtags y etiquetas.</small>}{ai&&<small className="ai-note">{ai.rationale}{ai.trendingUsed>0?` · Adaptado a ${ai.trendingUsed} videos en tendencia.`:''} Verifica que sea exacto antes de publicar.</small>}</div>
    <TitleOptions options={clip.titleOptions||[]} current={title} onPick={setTitle}/><label><span className="field-label">Título <small>{title.length}/100</small></span><input value={title} maxLength={100} onChange={e=>setTitle(e.target.value)} required/></label>
    <label><span className="field-label">Descripción</span><textarea rows={6} value={description} onChange={e=>setDescription(e.target.value)}/></label>
    <label><span className="field-label">Etiquetas · separadas por comas <small>{tagChars}/440</small></span><input value={tags} onChange={e=>setTags(e.target.value)} placeholder="ibai, gta6, directos"/></label>
    <div className="post-grid">
     <label><span className="field-label">Categoría</span><select value={categoryId} onChange={e=>setCategoryId(e.target.value)}>{CATEGORIES.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
     
     <label><span className="field-label">Visibilidad</span><select value={privacy} onChange={e=>setPrivacy(e.target.value)}><option value="private">Privado · solo tú</option><option value="unlisted">Oculto · cualquiera con el enlace</option><option value="public">Público · publicar ahora</option><option value="schedule">Programar publicación</option></select></label>
     {privacy==='schedule'&&<label><span className="field-label"><CalendarClock size={13}/> Hora de publicación</span><input type="datetime-local" value={publishAt} onChange={e=>setPublishAt(e.target.value)}/></label>}
    </div>
    <fieldset className="kids-choice"><legend className="field-label">Audiencia · obligatorio en YouTube</legend><label className="check-option"><input type="radio" name="kids" checked={kids==='no'} onChange={()=>setKids('no')}/>No, no es contenido creado para niños</label><label className="check-option"><input type="radio" name="kids" checked={kids==='yes'} onChange={()=>setKids('yes')}/>Sí, es contenido creado para niños</label></fieldset>
    {problem&&<p className="trim-warning" role="status">{problem}</p>}
   </form>}
   {post&&<div className="post-result" role="status">
    {uploading&&<p className="loading-words"><Loader2 className="spin" size={16}/>Subiendo a YouTube… puedes cerrar esto; continúa en segundo plano.</p>}
    {post.state==='draft'&&<p>Guardado como borrador en el <strong>Calendario de publicación</strong>.</p>}
    {finished&&!post.error&&<p><strong>{post.state==='scheduled'?'¡Programado!':'¡Publicado!'}</strong> YouTube ya tiene tu video.</p>}
    {post.error&&<p className="trim-warning">{post.error}</p>}
    {post.url&&<a className="secondary" href={post.url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>Abrir en YouTube</a>}
   </div>}
   {error&&<p className="trim-warning" role="alert">{error}</p>}
  </div>
  <footer className="editor-footer"><button className="text-button" disabled={preparingTikTok} onClick={close}>{post?'Cerrar':'Cancelar'}</button>
   {pub&&!post&&(destination==='youtube'?<div><button className="secondary" type="button" disabled={busy||!!problem} onClick={()=>submit(false)}>Guardar borrador</button><button className="primary" type="submit" form="post-form" disabled={busy||!!problem||!pub.connected}>{busy?<Loader2 className="spin" size={16}/>:<Upload size={16}/>}{privacy==='schedule'?'Programar subida':'Subir a YouTube'}</button></div>:
    <div><TikTokExport jobId={job.id} clipId={clip.id} onConnect={onConnect} disabled={!pub.exported||!portrait} onPreparing={setPreparingTikTok}/></div>)}
  </footer>
 </dialog>;
}
