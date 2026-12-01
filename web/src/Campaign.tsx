import {Target,CircleAlert} from 'lucide-react';
import type {Job} from './types';

/** Project page: the campaign rules the AI read from the pasted brief, and what they changed. */
export default function CampaignCard({campaign}:{campaign:NonNullable<Job['campaign']>}){
 if(campaign.status!=='done'||!campaign.rules)return <section className="campaign-card warn" role="status"><CircleAlert size={18}/><div><strong>No se aplicaron los requisitos de campaña</strong><p>{campaign.error||'La IA no pudo interpretar las instrucciones.'} Estos clips se seleccionaron sin ellos.</p></div></section>;
 const r=campaign.rules,length=r.minSeconds||r.maxSeconds?`${r.minSeconds?`${r.minSeconds}`:'0'}–${r.maxSeconds?`${r.maxSeconds}`:'∞'} s`:'';
 return <section className="campaign-card" aria-labelledby="campaign-title"><Target size={20}/><div>
  <h2 id="campaign-title">Campaña: {r.name}</h2>{r.summary&&<p>{r.summary}</p>}
  <ul className="campaign-rules">
   {length&&<li><b>Duración</b>{length}</li>}{r.format!=='any'&&<li><b>Formato</b>{r.format==='vertical'?'Vertical 9:16':'Horizontal 16:9'}</li>}
   {r.mustShow.length>0&&<li><b>Debe mostrar</b>{r.mustShow.join(' · ')}</li>}{r.avoid.length>0&&<li><b>Evitar</b>{r.avoid.join(' · ')}</li>}
   {(r.requiredHashtags.length>0||r.requiredMentions.length>0)&&<li><b>Añadido en cada publicación</b>{[...r.requiredMentions,...r.requiredHashtags].join(' ')}</li>}
   {r.titleRules&&<li><b>Títulos</b>{r.titleRules}</li>}
  </ul>
  {!!campaign.applied?.length&&<p className="campaign-applied">Aplicado: {campaign.applied.join(' · ')}</p>}
  <small>La IA eligió momentos según estas reglas ({campaign.provider||'IA'}). Revisa cada clip contra la campaña antes de enviarlo.</small>
 </div></section>;
}
