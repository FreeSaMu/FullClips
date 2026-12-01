import {useEffect,useState} from 'react';
import {KeyRound,RotateCcw} from 'lucide-react';

type Status={file:string|null;encoding:string|null;problems:string[];keys:Record<string,boolean>};
const NAMES:Record<string,string>={GEMINI_API_KEY:'Gemini',GROQ_API_KEY:'Groq',OLLAMA:'Ollama',ANTHROPIC_API_KEY:'Claude',OPENAI_API_KEY:'OpenAI'};

/** Home page: which AI keys OpenClip found in .env, and what to fix when a key isn't being picked up. */
export default function SettingsNotice(){
 const [s,setS]=useState<Status|null>(null),[checking,setChecking]=useState(false);
 const check=()=>{setChecking(true);fetch('/api/settings-check').then(r=>r.ok?r.json():null).then(d=>{if(d)setS(d);}).catch(()=>{}).finally(()=>setChecking(false));};
 useEffect(check,[]);
 if(!s)return null;const found=Object.entries(s.keys).filter(([,on])=>on).map(([k])=>NAMES[k]||k);
 if(found.length&&!s.problems.length)return <p className="settings-ok"><KeyRound size={15}/>IA activada: clave de {found.join(', ')} encontrada en {s.file}.</p>;
 return <section className="settings-notice" role="status"><KeyRound size={18}/><div>
  <strong>{found.length?`IA activada (${found.join(', ')}), pero revisa tu archivo de configuración`:'Funciones de IA desactivadas: no se encontró clave API'}</strong>
  <ul>{s.problems.map(p=><li key={p}>{p}</li>)}{!found.length&&s.file&&<li>{s.file} no tiene ninguna clave configurada. Escríbela justo después del signo =, por ejemplo <code>GEMINI_API_KEY=AIza…</code>, sin # delante. Para usar Ollama en este equipo, define <code>OLLAMA_MODEL</code> con un modelo descargado.</li>}</ul>
  <small>FullClips lee el archivo .env de su propia carpeta y aplica los cambios solo. No hace falta recompilar ni reiniciar la configuración.</small>
 </div><button type="button" className="text-button" disabled={checking} onClick={check}><RotateCcw size={14}/>Comprobar de nuevo</button></section>;
}
