import {useRef,useState} from 'react';
import {RefreshCw,Loader2,Check,X,Copy,ArrowUpRight,CircleAlert} from 'lucide-react';

type Result={status:'current'|'behind'|'ahead'|'diverged'|'unknown';current?:string;latest?:string;behind?:number;ahead?:number;commits?:{hash:string;subject:string;when:string}[];dependencies?:boolean;python?:boolean;dirty?:boolean;message?:string;repo:string};

/** Top-bar "Check for updates": asks the server to compare this copy with GitHub, then shows what's new and how to update. */
export default function UpdateCheck(){
 const dialog=useRef<HTMLDialogElement>(null),[busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[copied,setCopied]=useState(false);
 async function check(){setBusy(true);setCopied(false);setResult(null);dialog.current?.showModal();
  try{const r=await fetch('/api/update');if(!r.headers.get('content-type')?.includes('json'))throw new Error('Reinicia FullClips (Ctrl+C y luego npm start) para comprobar actualizaciones.');setResult(await r.json());}
  catch(e){setResult({status:'unknown',message:(e as Error).message,repo:'https://github.com/FreeSaMu/FullClips'});}finally{setBusy(false);}}
 const steps=result?.status==='behind'||result?.status==='diverged'?['git pull',...(result.dependencies?['npm ci']:[]),...(result.python?['npm run setup']:[]),'npm run build']:[];
 const close=()=>dialog.current?.close();
 return <>
  <button type="button" className="update-button" onClick={check} disabled={busy} title="Comparar esta copia con la versión más reciente en GitHub">{busy?<Loader2 className="spin" size={14}/>:<RefreshCw size={14}/>}Buscar actualizaciones</button>
  <dialog ref={dialog} className="update-dialog" aria-labelledby="update-title" onClick={e=>{if(e.target===e.currentTarget)close();}}>
   <button type="button" className="tip-close" aria-label="Cerrar" onClick={close}><X size={18}/></button>
   <h2 id="update-title"><RefreshCw size={20}/>Actualizaciones</h2>
   {!result?<p className="update-status"><Loader2 className="spin" size={16}/>Consultando GitHub…</p>:
    result.status==='current'?<p className="update-status ok"><Check size={18}/>Tienes la versión más reciente ({result.current}).</p>:
    result.status==='ahead'?<p className="update-status ok"><Check size={18}/>Estás al día, con {result.ahead} cambio{result.ahead===1?'':'s'} propio{result.ahead===1?'':'s'} aún sin subir a GitHub ({result.current}).</p>:
    result.status==='unknown'?<><p className="update-status warn"><CircleAlert size={18}/>{result.message}</p><a className="secondary" href={result.repo} target="_blank" rel="noopener noreferrer"><ArrowUpRight size={15}/>Abrir repositorio en GitHub</a></>:
    <>
     <p className="update-status new"><RefreshCw size={18}/>{result.behind} actualizaci{result.behind===1?'ón disponible':'ones disponibles'} ({result.current} → {result.latest}).</p>
     {!!result.commits?.length&&<ul className="update-list">{result.commits.map(c=><li key={c.hash}><strong>{c.subject}</strong><small>{c.when}</small></li>)}</ul>}
     <p className="update-help">Detén FullClips (Ctrl+C en su terminal), ejecuta esto en la carpeta de FullClips y vuelve a iniciarlo con <code>npm start</code>:</p>
     <pre className="update-steps">{steps.join('\n')}</pre>
     <button type="button" className="secondary" onClick={()=>navigator.clipboard.writeText(steps.join('\n')).then(()=>setCopied(true)).catch(()=>{})}>{copied?<Check size={15}/>:<Copy size={15}/>}{copied?'Copiado':'Copiar comandos'}</button>
     {result.dirty&&<p className="update-help warn">Modificaste archivos de FullClips. Si <code>git pull</code> lo rechaza, guarda tus cambios primero (<code>git stash</code>) y vuelve a ejecutarlo.</p>}
     {result.status==='diverged'&&<p className="update-help warn">Tu copia también tiene {result.ahead} cambio{result.ahead===1?'':'s'} propio{result.ahead===1?'':'s'}, así que git los combinará con la actualización.</p>}
    </>}
   <p className="tip-by"><a href={result?.repo||'https://github.com/FreeSaMu/FullClips'} target="_blank" rel="noopener noreferrer">Novedades en GitHub</a></p>
  </dialog>
 </>;
}
