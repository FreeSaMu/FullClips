import {useEffect,useRef,useState} from 'react';
import {Smile,Upload,Trash2,Check,Play,Pause,Sparkles,FlipHorizontal2,Loader2,Pencil} from 'lucide-react';
import type {Vtuber,VtuberBounce,VtuberPosition,Settings,EngagementSettings} from './types';

export const VTUBER_DEFAULT_KEY='fullclips-default-vtuber';
const POSITIONS:[VtuberPosition,string][]=[
 ['bottom-right','Abajo derecha'],
 ['bottom-left','Abajo izquierda'],
 ['top-right','Arriba derecha'],
 ['top-left','Arriba izquierda'],
];
const BOUNCES:[VtuberBounce,string][]=[
 ['lively','Animado · rebote al hablar'],
 ['subtle','Sutil · movimiento suave'],
 ['off','Fijo · solo cambia expresión'],
];

export function defaultVtuberSettings():Partial<Settings>{
 try{
  const raw=localStorage.getItem(VTUBER_DEFAULT_KEY);
  if(!raw)return {};
  const d=JSON.parse(raw);
  if(!d||typeof d.vtuberId!=='string'||!d.vtuberId)return {};
  return {
   vtuberId:d.vtuberId,
   vtuberPosition:POSITIONS.some(([k])=>k===d.vtuberPosition)?d.vtuberPosition:'bottom-right',
   vtuberScale:Number.isFinite(Number(d.vtuberScale))?Math.min(.55,Math.max(.15,Number(d.vtuberScale))):.32,
   vtuberBounce:BOUNCES.some(([k])=>k===d.vtuberBounce)?d.vtuberBounce:'lively',
   vtuberMirror:!!d.vtuberMirror,
  };
 }catch{return {};}
}

export function VtuberOverlaySprite({idleUrl,talkUrl,speaking,position,scale,bounce,mirror,wide}:{idleUrl:string;talkUrl?:string|null;speaking:boolean;position:VtuberPosition;scale:number;bounce:VtuberBounce;mirror:boolean;wide:boolean}){
 const left=position.endsWith('left'),top=position.startsWith('top'),vy=wide?'4.5%':'14%';
 const src=speaking&&talkUrl?talkUrl:idleUrl;
 const bounceClass=speaking&&bounce!=='off'?`is-talking bounce-${bounce}`:'';
 return <div className={`vtuber-overlay ${bounceClass}`} style={{
  position:'absolute',
  ...(left?{left:'3.5%'}:{right:'3.5%'}),
  ...(top?{top:vy}:{bottom:vy}),
  width:`${Math.round(Math.min(.55,Math.max(.15,scale))*100)}%`,
  pointerEvents:'none',
  zIndex:1,
 }}>
  <img src={src} alt="" draggable={false} style={{display:'block',width:'100%',height:'auto',transform:mirror?'scaleX(-1)':undefined,transformOrigin:'bottom center'}}/>
 </div>;
}

/** Controles reutilizables para activar y ajustar un VTuber en Nuevo proyecto o en el Editor de clips. */
export function VtuberControls({value,vtubers,onChange,onOpenStudio,compact=false}:{value:Partial<Settings>&EngagementSettings;vtubers:Vtuber[];onChange:(v:Partial<Settings>&EngagementSettings)=>void;onOpenStudio?:()=>void;compact?:boolean}){
 const selectedId=String(value.vtuberId||''),chosen=vtubers.find(v=>v.id===selectedId)||null;
 const pick=(id:string)=>{
  const next=vtubers.find(v=>v.id===id);
  if(!next){onChange({...value,vtuberId:''});return;}
  onChange({
   ...value,
   vtuberId:next.id,
   vtuberPosition:next.defaultPosition||'bottom-right',
   vtuberScale:next.defaultScale??.32,
   vtuberBounce:next.defaultBounce||'lively',
   vtuberMirror:!!next.mirror,
  });
 };
 return <div className={`vtuber-controls ${compact?'compact':''}`}>
  <div className="vtuber-controls-head">
   <span className="field-label"><Smile size={14}/>VTuber / PNGTuber que reacciona</span>
   {onOpenStudio&&<button type="button" className="text-button" onClick={onOpenStudio}>Gestionar VTubers</button>}
  </div>
  <label><select aria-label="Personaje VTuber" value={selectedId} onChange={e=>pick(e.target.value)}>
   <option value="">Ninguno (sin VTuber)</option>
   {vtubers.map(v=><option key={v.id} value={v.id}>{v.name}{v.talkUrl?' · 2 poses':' · 1 pose'}</option>)}
  </select></label>
  {!vtubers.length&&<small className="field-note">Aún no has subido ningún PNGTuber. Ve a <strong>VTubers</strong> en el menú lateral para agregar uno.</small>}
  {!!selectedId&&!chosen&&vtubers.length>0&&<small className="trim-warning">El VTuber seleccionado ya no está en la biblioteca. Elige otro o desactívalo.</small>}
  {chosen&&<div className="vtuber-tweaks">
   <div className="vtuber-mini-badge">
    <img src={chosen.idleUrl} alt={chosen.name}/>
    <span><strong>{chosen.name}</strong><small>{chosen.talkUrl?'Cambia boca/expresión al hablar':'Rebota al detectar voz o reacciones'}</small></span>
   </div>
   <label><span className="field-label">Posición en el clip</span>
    <select aria-label="Posición del VTuber" value={String(value.vtuberPosition||'bottom-right')} onChange={e=>onChange({...value,vtuberPosition:e.target.value as VtuberPosition})}>
     {POSITIONS.map(([k,l])=><option key={k} value={k}>{l}</option>)}
    </select>
   </label>
   <label><span className="field-label">Tamaño · {Math.round(Number(value.vtuberScale??.32)*100)}% del ancho</span>
    <input type="range" aria-label="Tamaño del VTuber" min={.15} max={.55} step={.01} value={Number(value.vtuberScale??.32)} onChange={e=>onChange({...value,vtuberScale:e.target.valueAsNumber})}/>
   </label>
   <label><span className="field-label">Animación al reaccionar</span>
    <select aria-label="Animación del VTuber" value={String(value.vtuberBounce||'lively')} onChange={e=>onChange({...value,vtuberBounce:e.target.value as VtuberBounce})}>
     {BOUNCES.map(([k,l])=><option key={k} value={k}>{l}</option>)}
    </select>
   </label>
   <label className="check-option"><input type="checkbox" checked={!!value.vtuberMirror} onChange={e=>onChange({...value,vtuberMirror:e.target.checked})}/><FlipHorizontal2 size={15}/>Voltear horizontalmente (espejo)</label>
  </div>}
 </div>;
}

/** Sección dedicada en el menú lateral para subir, previsualizar y gestionar PNGTubers / VTubers. */
export default function VtuberStudio({vtubers,defaultVtuberId,onSetDefault,onRefresh,onUseInNewProject}:{vtubers:Vtuber[];defaultVtuberId:string;onSetDefault:(v:Vtuber|null)=>void;onRefresh:()=>Promise<void>;onUseInNewProject:(v:Vtuber)=>void}){
 const [editingId,setEditingId]=useState<string|null>(null);
 const [name,setName]=useState('');
 const [position,setPosition]=useState<VtuberPosition>('bottom-right');
 const [scale,setScale]=useState(.32);
 const [bounce,setBounce]=useState<VtuberBounce>('lively');
 const [mirror,setMirror]=useState(false);
 const [idleFile,setIdleFile]=useState<File|null>(null);
 const [talkFile,setTalkFile]=useState<File|null>(null);
 const [idlePreview,setIdlePreview]=useState('');
 const [talkPreview,setTalkPreview]=useState('');
 const [removeTalk,setRemoveTalk]=useState(false);
 const [simulating,setSimulating]=useState(true);
 const [pulseTalk,setPulseTalk]=useState(false);
 const [previewShape,setPreviewShape]=useState<'shorts'|'video'>('shorts');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const idleInput=useRef<HTMLInputElement>(null),talkInput=useRef<HTMLInputElement>(null);

 useEffect(()=>{
  if(!idleFile){setIdlePreview('');return;}
  const url=URL.createObjectURL(idleFile);setIdlePreview(url);
  return()=>URL.revokeObjectURL(url);
 },[idleFile]);
 useEffect(()=>{
  if(!talkFile){setTalkPreview('');return;}
  const url=URL.createObjectURL(talkFile);setTalkPreview(url);
  return()=>URL.revokeObjectURL(url);
 },[talkFile]);
 useEffect(()=>{
  if(!simulating){setPulseTalk(false);return;}
  const t=setInterval(()=>setPulseTalk(p=>!p),380);
  return()=>clearInterval(t);
 },[simulating]);

 const edited=editingId?vtubers.find(v=>v.id===editingId)||null:null;
 const shownIdle=idlePreview||edited?.idleUrl||'';
 const shownTalk=removeTalk?'':talkPreview||edited?.talkUrl||'';

 function resetForm(){
  setEditingId(null);setName('');setPosition('bottom-right');setScale(.32);setBounce('lively');setMirror(false);
  setIdleFile(null);setTalkFile(null);setRemoveTalk(false);setError('');
  if(idleInput.current)idleInput.current.value='';
  if(talkInput.current)talkInput.current.value='';
 }

 function startEdit(v:Vtuber){
  setEditingId(v.id);setName(v.name);setPosition(v.defaultPosition);setScale(v.defaultScale);setBounce(v.defaultBounce);setMirror(v.mirror);
  setIdleFile(null);setTalkFile(null);setRemoveTalk(false);setError('');setNotice('');
  if(idleInput.current)idleInput.current.value='';
  if(talkInput.current)talkInput.current.value='';
 }

 async function save(e:React.FormEvent){
  e.preventDefault();setError('');setNotice('');
  if(!editingId&&!idleFile){setError('Sube al menos la imagen en reposo (PNG o WebP) del VTuber.');return;}
  setBusy(true);
  try{
   const form=new FormData();
   form.append('name',name.trim()||'Mi VTuber');
   form.append('defaultPosition',position);
   form.append('defaultScale',String(scale));
   form.append('defaultBounce',bounce);
   form.append('mirror',String(mirror));
   if(idleFile)form.append('idle',idleFile);
   if(talkFile)form.append('talk',talkFile);
   if(editingId&&removeTalk)form.append('removeTalk','true');
   const r=await fetch(editingId?`/api/vtubers/${editingId}`:'/api/vtubers',{method:editingId?'PATCH':'POST',body:form});
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(d.error||'No se pudo guardar el VTuber');
   await onRefresh();
   setNotice(editingId?`«${d.name}» actualizado correctamente.`:`«${d.name}» guardado en tu biblioteca.`);
   resetForm();
  }catch(err){setError(err instanceof Error?err.message:String(err));}
  finally{setBusy(false);}
 }

 async function remove(v:Vtuber){
  setError('');setNotice('');setBusy(true);
  try{
   const r=await fetch(`/api/vtubers/${v.id}`,{method:'DELETE'});
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(d.error||'No se pudo eliminar');
   if(defaultVtuberId===v.id)onSetDefault(null);
   if(editingId===v.id)resetForm();
   await onRefresh();
   setNotice(`«${v.name}» eliminado.`);
  }catch(err){setError(err instanceof Error?err.message:String(err));}
  finally{setBusy(false);}
 }

 return <section className="vtuber-page">
  <div className="page-heading">
   <span className="section-kicker"><Sparkles size={15}/>REACCIONES PNGTUBER · SIN CÁMARA</span>
   <h1>Agrega un VTuber que reaccione a tus clips.</h1>
   <p>Sube tu avatar en formato PNG o WebP con fondo transparente (reposo y hablando). FullClips sincroniza su boca y rebote con la voz y las reacciones de cada clip, tanto en la vista previa como en el MP4 final.</p>
  </div>

  {error&&<p role="alert" className="trim-warning">{error}</p>}
  {notice&&<p role="status" className="posting-notice">{notice}</p>}

  <div className="vtuber-layout">
   <form className="vtuber-form" onSubmit={save}>
    <div className="vtuber-form-head">
     <h2>{editingId?`Editando: ${edited?.name||'VTuber'}`:'Nuevo VTuber / PNGTuber'}</h2>
     {editingId&&<button type="button" className="text-button" onClick={resetForm}>Crear nuevo</button>}
    </div>

    <label><span className="field-label">Nombre del personaje</span>
     <input maxLength={48} value={name} onChange={e=>setName(e.target.value)} placeholder="Ej. FreeSaMu Bot"/>
    </label>

    <div className="vtuber-uploads">
     <label className="vtuber-drop">
      <span className="field-label">1. En reposo (boca cerrada){!editingId&&' *'}</span>
      <input ref={idleInput} type="file" accept=".png,.webp,image/png,image/webp" onChange={e=>setIdleFile(e.target.files?.[0]||null)}/>
      <span className="vtuber-drop-box">{shownIdle?<img src={shownIdle} alt="Vista previa reposo"/>:<><Upload size={22}/><small>PNG / WebP transparente</small></>}</span>
     </label>

     <label className="vtuber-drop">
      <span className="field-label">2. Hablando / reaccionando (opcional)</span>
      <input ref={talkInput} type="file" accept=".png,.webp,image/png,image/webp" onChange={e=>{setTalkFile(e.target.files?.[0]||null);setRemoveTalk(false);}}/>
      <span className="vtuber-drop-box">{shownTalk?<img src={shownTalk} alt="Vista previa hablando"/>:<><Upload size={22}/><small>Boca abierta o gesto</small></>}</span>
      {editingId&&edited?.talkUrl&&!talkFile&&!removeTalk&&<button type="button" className="text-button" onClick={()=>setRemoveTalk(true)}>Quitar segunda pose</button>}
     </label>
    </div>

    <div className="vtuber-grid-fields">
     <label><span className="field-label">Posición por defecto</span>
      <select value={position} onChange={e=>setPosition(e.target.value as VtuberPosition)}>
       {POSITIONS.map(([k,l])=><option key={k} value={k}>{l}</option>)}
      </select>
     </label>
     <label><span className="field-label">Animación al reaccionar</span>
      <select value={bounce} onChange={e=>setBounce(e.target.value as VtuberBounce)}>
       {BOUNCES.map(([k,l])=><option key={k} value={k}>{l}</option>)}
      </select>
     </label>
    </div>

    <label><span className="field-label">Tamaño · {Math.round(scale*100)}% del ancho del video</span>
     <input type="range" min={.15} max={.55} step={.01} value={scale} onChange={e=>setScale(e.target.valueAsNumber)}/>
    </label>

    <label className="check-option"><input type="checkbox" checked={mirror} onChange={e=>setMirror(e.target.checked)}/><FlipHorizontal2 size={15}/>Voltear horizontalmente (espejo)</label>

    <button type="submit" className="primary" disabled={busy}>{busy?<Loader2 className="spin" size={16}/>:<Check size={16}/>}{editingId?'Guardar cambios':'Guardar VTuber en biblioteca'}</button>
   </form>

   <div className="vtuber-right">
    <section className="vtuber-stage-card" aria-label="Probador en vivo del VTuber">
     <div className="vtuber-stage-top">
      <strong>Vista previa de reacción</strong>
      <div className="vtuber-stage-actions">
       <button type="button" className={`secondary small ${previewShape==='shorts'?'chosen':''}`} onClick={()=>setPreviewShape('shorts')}>9:16</button>
       <button type="button" className={`secondary small ${previewShape==='video'?'chosen':''}`} onClick={()=>setPreviewShape('video')}>16:9</button>
       <button type="button" className="secondary small" onClick={()=>setSimulating(s=>!s)}>{simulating?<><Pause size={14}/>Pausar prueba</>:<><Play size={14}/>Simular voz</>}</button>
      </div>
     </div>
     <div className={`vtuber-stage-frame ${previewShape}`}>
      <div className="vtuber-stage-mock">
       <span>{pulseTalk?'🎙️ Voz / reacción detectada':'… en silencio'}</span>
       <small>Tu clip de fondo aparecerá aquí</small>
      </div>
      {shownIdle?<VtuberOverlaySprite idleUrl={shownIdle} talkUrl={shownTalk||null} speaking={pulseTalk} position={position} scale={scale} bounce={bounce} mirror={mirror} wide={previewShape==='video'}/>:<p className="vtuber-stage-empty">Sube tu imagen en reposo a la izquierda para probar la animación aquí.</p>}
     </div>
    </section>

    <section className="vtuber-library-card" aria-label="Biblioteca de VTubers">
     <div className="vtuber-library-head">
      <h2>Tu biblioteca de VTubers ({vtubers.length})</h2>
     </div>
     {!vtubers.length?<div className="posting-empty">Aún no tienes personajes guardados. Crea el primero a la izquierda y úsalo en cualquier proyecto o clip.</div>:
      <div className="vtuber-cards">
       {vtubers.map(v=>{const isDef=defaultVtuberId===v.id;return <article key={v.id} className={`vtuber-card ${isDef?'is-default':''}`}>
        <div className="vtuber-card-thumbs">
         <img src={v.idleUrl} alt={`${v.name} en reposo`}/>
         {v.talkUrl&&<img src={v.talkUrl} alt={`${v.name} hablando`}/>}
        </div>
        <div className="vtuber-card-info">
         <strong>{v.name}</strong>
         <small>{v.talkUrl?'2 poses (reposo + hablando)':'1 pose (rebote reactivo)'} · {Math.round(v.defaultScale*100)}% · {POSITIONS.find(([k])=>k===v.defaultPosition)?.[1]}</small>
         {isDef&&<span className="vtuber-default-pill">Activo por defecto en nuevos proyectos</span>}
        </div>
        <div className="vtuber-card-actions">
         <button type="button" className="secondary small" onClick={()=>onUseInNewProject(v)}>Usar en Nuevo proyecto</button>
         <button type="button" className="secondary small" onClick={()=>onSetDefault(isDef?null:v)}>{isDef?'Quitar predeterminado':'Fijar predeterminado'}</button>
         <button type="button" className="icon-button small" title="Editar VTuber" aria-label={`Editar ${v.name}`} onClick={()=>startEdit(v)}><Pencil size={14}/></button>
         <button type="button" className="icon-button small danger-text" title="Eliminar VTuber" aria-label={`Eliminar ${v.name}`} disabled={busy} onClick={()=>remove(v)}><Trash2 size={14}/></button>
        </div>
       </article>;})}
      </div>}
    </section>
   </div>
  </div>
 </section>;
}
