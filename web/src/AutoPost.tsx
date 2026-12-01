import {useEffect,useState} from 'react';import {Zap} from 'lucide-react';

type Settings={enabled:boolean;postNow:number;times:string[];maxScheduled:number;titleStyle:'hook'|'standard';madeForKids:boolean;skipWarnings:boolean;connected?:boolean};

/** Auto-post: when a project finishes editing, post its best clips right away and schedule the rest. */
export default function AutoPost(){
 const [s,setS]=useState<Settings|null>(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{fetch('/api/autopost').then(r=>r.json()).then(setS).catch(()=>setMsg('No se pudo cargar la configuración de autopublicación'));},[]);
 if(!s)return <div className="posting-form"><h2><Zap size={18}/>Autopublicación</h2><p className="muted">{msg||'Cargando…'}</p></div>;
 async function save(next:Settings){setBusy(true);setMsg('');try{const r=await fetch('/api/autopost',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)});const d=await r.json();if(!r.ok&&r.status!==409)throw new Error(d.error||'No se pudo guardar');setS({...next,...d});setMsg(d.error||'Guardado');}catch(e){setMsg((e as Error).message);}finally{setBusy(false);}}
 const set=(patch:Partial<Settings>)=>save({...s,...patch});
 return <div className="posting-form auto-post"><h2><Zap size={18}/>Autopublicación</h2>
  <p className="muted">Cuando un proyecto termina de editarse, sus mejores clips se suben solos a YouTube. Los canales que publican en las horas posteriores al directo consiguen más vistas.</p>
  <label className="check-option"><input type="checkbox" checked={s.enabled} disabled={busy} onChange={e=>set({enabled:e.target.checked})}/>Autopublicar proyectos terminados</label>
  {!s.connected&&<p className="muted">Conecta YouTube primero en Automatización.</p>}
  <label>Publicar de inmediato<select value={s.postNow} disabled={busy} onChange={e=>set({postNow:Number(e.target.value)})}>{[0,1,2,3,4].map(n=><option key={n} value={n}>{n===0?'Ninguno, programar todos':`Los ${n} mejores, públicos ahora`}</option>)}</select></label>
  <label>Luego programar hasta<select value={s.maxScheduled} disabled={busy} onChange={e=>set({maxScheduled:Number(e.target.value)})}>{[0,3,6,9,12,15].map(n=><option key={n} value={n}>{n} más</option>)}</select></label>
  <label>Horarios diarios de publicación<input value={s.times.join(', ')} disabled={busy} onChange={e=>setS({...s,times:e.target.value.split(/[,\s]+/).filter(Boolean)})} onBlur={()=>save(s)}/></label>
  <label>Título en YouTube<select value={s.titleStyle} disabled={busy} onChange={e=>set({titleStyle:e.target.value as Settings['titleStyle']})}><option value="hook">Gancho + emoji + hashtags («El Xokas pierde la cabeza en directo 💀 #elxokas #clips»)</option><option value="standard">Título del clip</option></select></label>
  <label className="check-option"><input type="checkbox" checked={!s.madeForKids} disabled={busy} onChange={e=>set({madeForKids:!e.target.checked})}/>No creado para niños</label>
  <label className="check-option"><input type="checkbox" checked={s.skipWarnings} disabled={busy} onChange={e=>set({skipWarnings:e.target.checked})}/>Omitir clips con advertencias de audio o imagen</label>
  <p className="muted">YouTube permite unas 6 subidas al día, así que mantén el total diario cerca de ese límite. Los clips ya subidos nunca se duplican.</p>
  {msg&&<p className="muted" role="status">{msg}</p>}
 </div>;
}
