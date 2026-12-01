import {useState} from 'react';import {Languages,Loader2,RotateCcw} from 'lucide-react';
import type {Word,Range} from './types';import {captionPhrases,spreadTranslation} from './logic.mjs';import {LANGUAGES,languageName,savedLanguage} from './translate';

// Clip editor: translate the clip's captions into another language. Each spoken phrase is translated as a whole and
// its words are spread back over the phrase's original word timings, so the subtitles stay in sync with the speech.
// The result is ordinary caption edits: undo, Edit captions and Save all work on it. Translation runs in the browser
// (Chrome / Edge on-device translator) when it can, else with the user's own AI key through the server.
type BrowserTranslator={translate:(text:string)=>Promise<string>;destroy?:()=>void};
type TranslatorApi={availability:(o:{sourceLanguage:string;targetLanguage:string})=>Promise<string>;create:(o:{sourceLanguage:string;targetLanguage:string;monitor?:(m:EventTarget)=>void})=>Promise<BrowserTranslator>};
const browserApi=()=>(globalThis as unknown as {Translator?:TranslatorApi}).Translator;
const CHOICES=['es',...LANGUAGES];
const base=(code:string)=>code.split('-')[0].toLowerCase();

async function translateLines(jobId:string,from:string,to:string,lines:string[],onProgress:(text:string)=>void):Promise<string[]>{
 const api=browserApi();let stuck=false;
 if(api&&from){const ready=await api.availability({sourceLanguage:from,targetLanguage:to}).catch(()=>'unavailable');
  if(ready!=='unavailable'){
   if(ready!=='available')onProgress('Descargando el paquete de idioma una vez (se guarda en este equipo)…');
   // A language pack download can stall (offline, blocked, or Chrome busy): after 20 s without progress, use the AI key.
   let moved=Date.now();
   const making=api.create({sourceLanguage:from,targetLanguage:to,monitor:m=>m.addEventListener('downloadprogress',e=>{moved=Date.now();onProgress(`Descargando paquete de idioma · ${Math.round(((e as ProgressEvent).loaded||0)*100)}%`);})});
   let timer=0;const stalled=new Promise<null>(resolve=>{timer=window.setInterval(()=>{if(Date.now()-moved>20000)resolve(null);},1000);});
   const t=await Promise.race([making.catch(()=>null),stalled]).finally(()=>clearInterval(timer));
   if(t){try{const out:string[]=[];for(let i=0;i<lines.length;i++){onProgress(`Traduciendo línea ${i+1} de ${lines.length}…`);out.push(await t.translate(lines[i]));}return out;}finally{t.destroy?.();}}
   making.then(late=>late.destroy?.()).catch(()=>{});
   onProgress('El paquete del navegador no se está descargando. Probando con tu clave de IA…');stuck=true;
  }}
 onProgress('Traduciendo con tu clave de IA…');
 const r=await fetch(`/api/jobs/${jobId}/captions/translate`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({from,to,lines})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(stuck&&r.status===409?'El paquete del navegador no se descargó. Comprueba tu internet y pulsa Traducir de nuevo, o añade una clave gratuita de IA (por ejemplo GEMINI_API_KEY) en .env y reinicia.':d.error||'Error al traducir');
 return d.lines;
}

export default function CaptionTranslate({jobId,words,edits,setEdits,ranges,spoken}:{jobId:string;words:Word[];edits:Record<string,string>;setEdits:(e:Record<string,string>)=>void;ranges:Range[];spoken:string}){
 const from=base(spoken||'es'),ui=savedLanguage();
 const [to,setTo]=useState(ui&&base(ui)!==from?ui:from==='es'?'en':'es');
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState('');
 const [done,setDone]=useState<{to:string;before:Record<string,string>;after:Record<string,string>}|null>(null);
 // Translating again starts from the words before the last translation, never from a translation.
 const current=done&&done.after===edits?done:null;
 async function run(){
  if(base(to)===from){setError(`Los subtítulos ya están en ${languageName(to,'es')}.`);return;}
  const start=current?current.before:edits,text=(i:number)=>start[i]??words[i].text;
  const phrases=captionPhrases(words.map((w,i)=>({...w,text:text(i)})),ranges);
  if(!phrases.length){setError('Este clip no tiene palabras habladas para traducir.');return;}
  setBusy(true);setError('');setStatus('Iniciando…');
  try{const out=await translateLines(jobId,from,to,phrases.map(p=>p.map(text).join(' ')),setStatus);
   if(out.length!==phrases.length)throw new Error('La traducción llegó incompleta. Inténtalo de nuevo.');
   const next={...start};phrases.forEach((p,k)=>spreadTranslation(p.length,out[k],to).forEach((t,j)=>{next[p[j]]=t;}));
   setEdits(next);setDone({to,before:start,after:next});setStatus('');
  }catch(e){setError((e as Error).message||'Error al traducir');setStatus('');}finally{setBusy(false);}
 }
 function back(){if(!current)return;setEdits(current.before);setDone(null);}
 return <div className="caption-translate">
  <div className="caption-translate-row"><Languages size={16} aria-hidden="true"/><label htmlFor="caption-language">Traducir subtítulos a</label>
   <select id="caption-language" translate="no" value={to} disabled={busy} onChange={e=>{setTo(e.target.value);setError('');}}>{CHOICES.filter(c=>base(c)!==from).map(c=><option key={c} value={c}>{languageName(c)} · {languageName(c,'es')}</option>)}</select>
   <button type="button" className="secondary small" disabled={busy} onClick={run}>{busy?<Loader2 className="spin" size={14}/>:<Languages size={14}/>}{busy?'Traduciendo…':current?'Traducir de nuevo':'Traducir'}</button>
   {current&&!busy&&<button type="button" className="text-button" onClick={back}><RotateCcw size={14}/>Volver al texto original</button>}</div>
  {status&&<small role="status">{status}</small>}
  {current&&!busy&&<small role="status">Los subtítulos están en {languageName(current.to,'es')} y conservan la sincronización. Revísalos en la vista previa, corrige cualquier palabra con Editar subtítulos y pulsa Guardar.</small>}
  {error&&<small role="alert" className="caption-translate-error">{error}</small>}
 </div>;
}
