// "Ready to post?" checks for one clip, shared by the clip cards and the editor.
// Each check is pass, warn (worth fixing, does not block) or fail (fix before posting).
import {playSegments,tightLength} from './logic.mjs';
const STRONG=/\b(?:no puede ser|no me lo creo|dios mío|vamos+|qué locura|qué|cómo|por qué|espera|para|mira|bro|tío|wey|no way|oh my (?:god|gosh)|let'?s go|what the|why|how|wait|stop|look at|yo+)\b|[!?]/iu;
const words=s=>String(s||'').split(/\s+/).filter(Boolean);
const norm=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const nameRe=n=>new RegExp(`(^|[^\\p{L}\\p{N}])${String(n).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?=$|[^\\p{L}\\p{N}])`,'iu');

/** Seconds of output before source time `t` in the main range (cuts removed). */
export function outputTime(clip,t){return t-clip.start-(clip.cuts||[]).reduce((s,c)=>s+Math.max(0,Math.min(t,c.end)-Math.max(clip.start,c.start)),0);}

/** Approximate output length: main range minus cuts and tightened pauses, plus parts, cold open, freezes and slow-motion replays. */
export function playLength(clip){
 const s=clip.settings||{},spoken=clip.words?.length?clip.words:null,tight=(a,b)=>{const t=spoken&&tightLength(spoken,a,b,s);return t||b-a;};
 const main=spoken?playSegments(clip.start,clip.end,clip.cuts||[]).reduce((n,p)=>n+tight(p.start,p.end),0):outputTime(clip,clip.end),parts=(clip.parts||[]).reduce((n,p)=>n+tight(p.start,p.end),0);
 const fx=(clip.effects||[]).reduce((n,e)=>n+(e.type==='freeze'?e.duration??.9:e.type==='replay'?(e.duration??2)/.6:0),0);
 return main+parts+fx+(s.coldOpen?Number(s.coldOpenSeconds)||1.6:0);
}

export function readiness(clip,job,exportInfo){
 const s=clip.settings||{},checks=[],add=(id,label,level,fix='')=>checks.push({id,label,pass:level==='pass',level,fix});
 const format=s.outputFormat||job?.options?.outputFormat||'shorts',cuts=clip.cuts||[];
 const spoken=(clip.words||[]).filter(w=>w.end>clip.start&&w.start<clip.end&&!cuts.some(c=>w.start>=c.start-.01&&w.end<=c.end+.01)).sort((a,b)=>a.start-b.start);
 const raw=!!s.rawClip;
 // 1. Somebody talks right away (a cold open starts on the payoff, so it counts). Raw clips are cut as they happened.
 if(raw){}
 else if(s.coldOpen)add('speech','Abre en el remate (inicio en frío)','pass');
 else if(!spoken.length)add('speech','Voz en los primeros 2 segundos','warn','Abre el editor para revisar las primeras palabras');
 else{const first=Math.max(0,outputTime(clip,spoken[0].start));add('speech',first<=2?'Voz en los primeros 2 segundos':`Primeras palabras a los ${first.toFixed(1)} s`,first<=2?'pass':'fail','Recorta el inicio o quita el silencio inicial');}
 // 2. Short on-screen hook that names who it is about.
 const hook=String(s.hookText||clip.hook||'').trim(),host=job?.host;
 if(raw){}
 else if(s.hookEnabled===false||!hook)add('hook','Título en pantalla','warn','Activa el título en pantalla para que el espectador sepa qué está viendo');
 else if(words(hook).length>9)add('hook',`El gancho tiene ${words(hook).length} palabras`,'warn','Mantén el gancho en pantalla en 9 palabras o menos');
 else if(host&&![host.name,host.short].filter(Boolean).some(n=>nameRe(n).test(hook)))add('hook',`El gancho no nombra a ${host.short||host.name}`,'warn',`Di quién lo hizo, por ejemplo “${host.short||host.name} …”`);
 else add('hook','Gancho corto que dice quién','pass');
 // 3. Length that suits the format.
 const length=playLength(clip),moment=job?.moments?.[s.editTemplate||job?.options?.editTemplate];
 if(format!=='video'&&length>60)add('length',`Dura ${Math.round(length)} s`,'fail','Recórtalo a 60 segundos o menos');
 else if(moment)add('length',`Dura ${Math.round(length)} s`,length<moment.play[0]-2?'warn':'pass',`${moment.label} dura ${moment.play[0]}–${moment.play[1]} s; añade contexto antes del remate`);
 else if(length<20)add('length',`Dura ${Math.round(length)} s`,'warn','Los clips muy cortos retienen poco; añade contexto');
 else if(format==='shorts'&&length<40&&!raw)add('length',`Dura ${Math.round(length)} s`,'warn','Añade contexto: alrededor de un minuto ayuda a entender el momento');
 else add('length',`Dura ${Math.round(length)} s`,'pass');
 // 4. Captions.
 if(raw)add('captions','Clip sin editar · sin subtítulos por diseño','pass');
 else add('captions',s.captionsEnabled===false?'Subtítulos desactivados':'Subtítulos activados',s.captionsEnabled===false?'warn':'pass','Mucha gente ve sin sonido; activa los subtítulos');
 // 5. Exported with the latest edits.
 if(!exportInfo)add('export','Aún no exportado','fail','Exporta el clip');
 else if(clip.dirty)add('export','Cambios aún sin aplicar al video','fail','Pulsa Actualizar video en el clip');
 else if(clip.exportError)add('export','Falló la última exportación','fail',clip.exportError);
 else add('export','Exportado con tus cambios','pass');
 // 6. A strong first line or a cold open (soft check).
 const opening=spoken.slice(0,8).map(w=>w.text).join(' ');
 const early=(clip.effects||[]).some(e=>e.at>=clip.start&&outputTime(clip,e.at)<=3);
 if(s.coldOpen||early||STRONG.test(opening))add('opening',s.coldOpen?'Inicio en frío':early?'Efecto en los primeros 3 segundos':'Buena primera frase','pass');
 else add('opening','Inicio lento','warn','Activa el inicio en frío o añade un zoom o sonido en los primeros 3 segundos');
 // 7. The title is a who-did-what line, not a raw transcript quote.
 const title=String(clip.title||'').trim(),said=norm(clip.sourceContext?.transcript||spoken.map(w=>w.text).join(' '));
 const quote=/^["“'‘]/.test(title)||(words(title).length>=4&&said&&said.includes(norm(title)));
 add('title',quote?'El título es una cita literal del clip':'El título dice quién hizo qué',quote?'warn':'pass','Reescríbelo como “quién hizo qué” o pulsa Reescribir títulos');
 // 8. The finished file itself (server/qc.mjs): sound, black or frozen picture, measured after each export.
 if(exportInfo&&Array.isArray(exportInfo.checks)&&!clip.dirty){const w=exportInfo.checks;add('file',w.length?w[0]:'Audio e imagen correctos',w.length?'warn':'pass',w.slice(1).join(' · ')||(w.length?'Abre el clip y reprodúcelo entero antes de publicar':''));}
 const failed=checks.filter(c=>c.level==='fail').length,warned=checks.filter(c=>c.level==='warn').length;
 return {ok:!failed,failed,warned,passed:checks.length-failed-warned,checks};
}
