import {useState} from 'react';import {Loader2,Plus,X,Check,CircleAlert} from 'lucide-react';
import type {Job} from './types';

// "Clip again": more clips from the same stream, never repeating one already made. They are added one at a time in
// the background and each renders on its own, so the clips already there stay watchable and editable.
const COUNTS=[3,5,10];

export function ClipAgain({job,disabled,onStart,onStop}:{job:Job;disabled:boolean;onStart:(count:number)=>void;onStop:()=>void}){
 const [count,setCount]=useState(5),room=30-job.clips.length,running=job.more?.status==='running';
 if(running)return <button type="button" className="secondary" onClick={onStop}><X size={16}/>Detener búsqueda</button>;
 return <div className="clip-again"><select aria-label="Cuántos clips más" value={Math.min(count,Math.max(1,room))} disabled={disabled||room<=0} onChange={e=>setCount(Number(e.target.value))}>{COUNTS.filter(n=>n<=Math.max(room,COUNTS[0])).map(n=><option key={n} value={n}>{Math.min(n,room)} más</option>)}</select>
  <button type="button" className="secondary" disabled={disabled||room<=0} title={room<=0?'Un proyecto admite hasta 30 clips':'Busca nuevos momentos sin repetir los clips existentes. Puedes seguir viendo y editando mientras tanto.'} onClick={()=>onStart(Math.min(count,room))}><Plus size={16}/>Buscar más clips</button></div>;
}

/** Progress of "Clip again" above the clips; the finished message can be closed. */
export function MoreStatus({job,onStop}:{job:Job;onStop:()=>void}){
 const more=job.more,[closed,setClosed]=useState('');const key=`${job.id}:${more?.status}:${more?.added}`;
 if(!more||closed===key)return null;
 if(more.status==='running')return <div className="more-status" role="status"><Loader2 className="spin" size={16}/><span>Buscando más clips · {more.added} de {more.wanted} agregados. Puedes ver y editar tus clips mientras aparecen los nuevos.</span><button type="button" className="text-button" onClick={onStop}>Detener</button></div>;
 const ok=more.added>0;
 return <div className={`more-status ${ok?'done':'failed'}`} role="status">{ok?<Check size={16}/>:<CircleAlert size={16}/>}<span>{ok?`Se agregaron ${more.added} clip${more.added===1?'':'s'} nuevo${more.added===1?'':'s'} (marcados Nuevo)${more.status==='stopped'?' antes de detener':''}. Se editan uno a uno con tu plantilla.`:more.status==='stopped'?'Detenido antes de agregar clips nuevos.':`No se agregaron clips nuevos: ${more.error||'no quedan momentos que no repitan tus clips'}.`}</span><button type="button" className="icon-button small" aria-label="Cerrar" onClick={()=>setClosed(key)}><X size={14}/></button></div>;
}
