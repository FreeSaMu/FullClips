import {useEffect,useMemo,useRef,useState} from 'react';
import {Languages,Check,ChevronDown,Loader2,RotateCcw,Search,Download,Sparkles,CircleAlert} from 'lucide-react';
import {translator,LANGUAGES,languageName,availability,startupLanguage,type Availability,type TranslateState} from './translate';

const NOTE:Record<Availability,string>={ready:'Listo',download:'Se descarga una vez',downloading:'Descargando',ai:'Usa tu clave de IA',none:'No disponible en este navegador'};

/** Menú de idioma superior. Español es el idioma original; la elección se guarda en el equipo. */
export default function LanguagePicker(){
 const [state,setState]=useState<TranslateState>({language:'es',busy:0,engine:null,download:null,error:'',needsClick:false});
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[avail,setAvail]=useState<Record<string,Availability>|null>(null);
 const box=useRef<HTMLDivElement>(null),search=useRef<HTMLInputElement>(null);
 useEffect(()=>translator.subscribe(setState),[]);
 useEffect(()=>{let live=true;startupLanguage().then(l=>{if(live&&l!=='es')void translator.use(l,{save:false});});return ()=>{live=false;};},[]);
 useEffect(()=>{if(!open)return;search.current?.focus();if(!avail)availability(LANGUAGES).then(setAvail);
  const away=(e:PointerEvent)=>{if(!box.current?.contains(e.target as Node))setOpen(false);},esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('pointerdown',away);document.addEventListener('keydown',esc);
  return ()=>{document.removeEventListener('pointerdown',away);document.removeEventListener('keydown',esc);};},[open,avail]);
 const list=useMemo(()=>{const q=query.trim().toLowerCase();return LANGUAGES.map(code=>({code,native:languageName(code),spanish:languageName(code,'es')}))
  .filter(l=>!q||l.native.toLowerCase().includes(q)||l.spanish.toLowerCase().includes(q)||l.code.startsWith(q))
  .sort((a,b)=>Number(avail?.[a.code]==='none')-Number(avail?.[b.code]==='none')||a.spanish.localeCompare(b.spanish));},[query,avail]);
 const pick=(code:string)=>{setOpen(false);setQuery('');void translator.use(code,{fromClick:true}).then(()=>setAvail(null));};
 const spanish=state.language==='es',busy=state.download!==null||state.busy>0;
 const label=spanish?'Español':languageName(state.language);
 return <div className="lang-picker" ref={box} translate="no">
  <button type="button" className={`update-button lang-button ${spanish?'':'active'}`} aria-haspopup="listbox" aria-expanded={open} title="Idioma"
   onClick={()=>setOpen(!open)}>
   {busy?<Loader2 className="spin" size={14}/>:<Languages size={14}/>}<span>{label}</span>{state.needsClick&&<i className="lang-dot" aria-label="Requiere un clic para terminar"/>}<ChevronDown size={13}/>
  </button>
  {open&&<div className="lang-menu" role="dialog" aria-label="Idioma">
   {state.needsClick&&<button type="button" className="lang-revert lang-finish" onClick={()=>pick(state.language)}><Download size={15}/>Terminar de configurar {label}</button>}
   {!spanish&&<button type="button" className="lang-revert" onClick={()=>pick('es')}><RotateCcw size={15}/>Volver a español</button>}
   <label className="lang-search"><Search size={14}/><input ref={search} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar idiomas" aria-label="Buscar idiomas"/></label>
   <ul role="listbox" aria-label="Idiomas">
    <li><button type="button" role="option" aria-selected={spanish} className={spanish?'on':''} onClick={()=>pick('es')}><span><strong>Español</strong><small>Original</small></span>{spanish&&<Check size={15}/>}</button></li>
    {list.map(l=>{const a=avail?.[l.code],on=state.language===l.code;return <li key={l.code}><button type="button" role="option" aria-selected={on} className={on?'on':''} disabled={a==='none'&&!on} onClick={()=>pick(l.code)}>
     <span><strong lang={l.code}>{l.native}</strong><small>{l.spanish}{a?` · ${NOTE[a]}`:''}</small></span>
     {on?<Check size={15}/>:a==='download'?<Download size={14}/>:a==='ai'?<Sparkles size={14}/>:null}</button></li>;})}
    {!list.length&&<li className="lang-empty">No hay ningún idioma llamado “{query}”.</li>}
   </ul>
   <p className="lang-note">{state.download!==null?<><Loader2 className="spin" size={13}/>Descargando paquete de {label}… {Math.round((state.download||0)*100)}%</>:
    state.busy?<><Loader2 className="spin" size={13}/>Traduciendo {state.busy} línea{state.busy===1?'':'s'}…</>:
    state.error?<><CircleAlert size={13}/>{state.error}</>:
    'Se traduce en este equipo y se guarda localmente. Los títulos, subtítulos y publicaciones mantienen su idioma original.'}</p>
  </div>}
 </div>;
}
