import {useEffect,useRef,useState} from 'react';
import {Coffee,X,ExternalLink} from 'lucide-react';
import BrandLogo from './BrandLogo';
import kofiQr from './assets/tip-kofi-qr.png';

// Diálogo de apoyo con el enlace y código QR de Ko-fi del creador. Nunca bloquea el trabajo en segundo plano.
export const AUTHOR='FreeSaMu',AUTHOR_URL='https://ko-fi.com/freesamu',KOFI_URL='https://ko-fi.com/freesamu';
const EVENT='openclip:tip';
/** Show the tip popup (the action that triggered it carries on in the background). */
export function askTip(){window.dispatchEvent(new Event(EVENT));}

export function TipButton({compact=false}:{compact?:boolean}){
 return <button type="button" className={`tip-button ${compact?'compact':''}`} onClick={askTip}><Coffee size={compact?15:17}/>{compact?'Propina':'Apoyar con un café'}</button>;
}

function TipCard({qr,size,alt,tag,note,badge=false,link}:{qr:string;size:number;alt:string;tag:string;note:string;badge?:boolean;link?:React.ReactNode}){
 return <figure className="tip-card">
  <figcaption className="tip-card-name" translate="no"><span className="brand-mark" aria-hidden="true"><BrandLogo size={20}/></span>FullClips</figcaption>
  <div className="tip-card-qr"><i className="tip-corner tl"/><i className="tip-corner tr"/><i className="tip-corner bl"/><i className="tip-corner br"/><img src={qr} alt={alt} width={size} height={size} style={{width:size}}/>{badge&&<span className="tip-qr-badge" aria-hidden="true"><Coffee size={26}/></span>}</div>
  <span className="tip-tag">{tag}</span><small className="tip-note">{note}</small>{link}
 </figure>;
}

export default function TipJar(){
 const dialog=useRef<HTMLDialogElement>(null),[open,setOpen]=useState(false);
 useEffect(()=>{const show=()=>setOpen(true);window.addEventListener(EVENT,show);return()=>window.removeEventListener(EVENT,show);},[]);
 useEffect(()=>{const d=dialog.current;if(!d)return;if(open&&!d.open)d.showModal();if(!open&&d.open)d.close();},[open]);
 return <dialog ref={dialog} className="tip-dialog" aria-labelledby="tip-title" onCancel={e=>{e.preventDefault();setOpen(false);}} onClick={e=>{if(e.target===e.currentTarget)setOpen(false);}}>
  <button type="button" className="tip-close" aria-label="Cerrar" onClick={()=>setOpen(false)}><X size={18}/></button>
  <h2 id="tip-title"><Coffee size={22}/>¿Me invitas a un café?</h2>
  <p>FullClips es gratuito. Si te ahorró tiempo, puedes apoyar al creador con un café en Ko-fi. ¡Gracias!</p>
  <div className="tip-cards">
   <TipCard qr={kofiQr} size={328} alt="Código QR de Ko-fi para apoyar a FullClips" tag="Ko-fi · FreeSaMu" note="Tarjeta o PayPal desde cualquier país" badge
    link={<a className="tip-link" href={KOFI_URL} target="_blank" rel="noopener noreferrer">ko-fi.com/freesamu<ExternalLink size={14}/></a>}/>
  </div>
  <div className="tip-actions"><button type="button" className="primary" onClick={()=>setOpen(false)}>Quizás más tarde</button></div>
  <p className="tip-by">FullClips · por <a href={AUTHOR_URL} target="_blank" rel="noopener noreferrer">{AUTHOR}</a></p>
 </dialog>;
}
