import type {CSSProperties} from 'react';
import type {EditTemplate} from './types';
import {HookTitle} from './LivePreview';

const FONT:Record<string,string>={anton:'Anton',barlow:"'Barlow Condensed'",work:"'Work Sans'"};
const CAPTION:Record<string,string>={impact:'NO PUEDE SER',gaming:'ESPERA AL FINAL',podcast:'aquí está la clave',explain:'primero explica esto',story:'y ahí cambió todo',editorial:'todo el contexto',reaction:'mira su cara'};

/** Drawn card art for templates without an original reference: shows each template's layout, font and colours. */
export default function TemplateMock({template}:{template:EditTemplate}){
 const s=template.settings,font=FONT[String(s.font)]||template.fontFamily,framing=String(s.framing||'center'),caption=CAPTION[String(s.style)]||'la mejor parte';
 const words=caption.split(' '),hit=Math.min(words.length-1,1);
 return <span className={`template-mock mock-${framing} caption-${String(s.captionPosition||'lower')}`} style={{'--mock-accent':template.accent,fontFamily:font} as CSSProperties} aria-hidden="true">
  {framing==='stack'?<span className="mock-scene"><span className="mock-cam"><span className="mock-person"/></span><span className="mock-game"/></span>:<span className="mock-scene"><span className="mock-person"/></span>}
  {/* Raw clips have no title or captions: just the picture. */}
  {!s.rawClip&&<><span className="mock-hook"><HookTitle text={template.sample} accent={template.accent} fontFamily={font}/></span>
  <span className="mock-caption">{words.map((w,i)=><span key={i} className={i===hit?'accent':undefined}>{w} </span>)}</span></>}
 </span>;
}
