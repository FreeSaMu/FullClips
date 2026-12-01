import Anthropic from '@anthropic-ai/sdk';import {zodOutputFormat} from '@anthropic-ai/sdk/helpers/zod';import {z} from 'zod';
import {dropProfanity} from './moments.mjs';import {titleCase} from './selection.mjs';import {unsupportedNames} from './people.mjs';import {shapeTitle,stripEmoji,normalizeTemplateMeta} from './context.mjs';
// AI writes YouTube packaging from what was actually said in the clip; local code re-enforces YouTube's hard limits.
const MODEL='claude-opus-5-5';
const Draft=z.object({
 title:z.string().describe('Título gancho en español tipo quién-hizo-qué, idealmente 45-70 caracteres, nunca más de 100'),
 description:z.string().describe('Las primeras dos líneas son el gancho mostrado en búsqueda; luego un resumen breve; luego los capítulos exactamente como se dan'),
 hashtags:z.array(z.string()).describe('Hasta 3 hashtags, el más relevante primero'),
 tags:z.array(z.string()).describe('8-15 etiquetas de búsqueda relevantes en español'),
 rationale:z.string().describe('Una o dos frases explicando por qué este empaquetado funcionará, para el creador')
});
export const WHO_DID_WHAT=`Los títulos dicen QUIÉN hizo QUÉ, coincidiendo con el video real, como los mejores canales de clips en español:
  "Ibai Se Asusta Con Una Araña Falsa", "AuronPlay Rompe El Setup En Directo", "ElXokas Reacciona Al Final Secreto".
  Patrón: <Persona> <hace/reacciona/descubre…> <cosa concreta>, 4-9 palabras, máximo 60 caracteres.
  Usa solo las personas listadas para ese clip (el anfitrión siempre está permitido). Usa el nombre con el que lo conocen los fans (ej. "Ibai", "Spreen"). Si no hay nadie listado, usa un sujeto neutro como "El streamer" — nunca inventes un nombre.
  Nunca uses etiquetas genéricas ni relleno como título ("VALE LA PENA", "CLÍPEALO", "MOMENTO GRACIOSO", "Ayo") y nunca pegues una línea literal de la transcripción. Sin groserías ni insultos en títulos ni ganchos.`;
const SYSTEM=`Empaquetas clips de directos para YouTube en español. Escribe metadatos que hagan clic a los espectadores correctos y cumplan la promesa del título.

Reglas:
- Sé fiel a la transcripción y al contexto que recibes. Sin eventos, citas, invitados, resultados, años, fechas, lugares, plataformas ni afirmaciones inventadas (no añadas un año a menos que el texto dado lo indique). Los nombres solo pueden salir de la lista de personas, la transcripción, el título de origen o el contexto del creador.
- ${WHO_DID_WHAT}
- El título es un gancho: abre con la parte más sorprendente, graciosa o intensa del momento, con palabras claras que la gente busca. La curiosidad es buena; el engaño no. Evita títulos enteros en mayúsculas (una palabra enfatizada está bien) y el spam de emojis.
- Las primeras dos líneas de la descripción aparecen en los resultados de búsqueda, así que hazlas un segundo gancho con quién y qué ocurre. Mantén la descripción breve y legible, y da crédito al streamer.
- Usa como máximo 3 hashtags; YouTube muestra los primeros tres encima del título.
- Las etiquetas (tags) deben ser frases de búsqueda concretas (personas, programa, juego, evento, tema), sin repetir la misma palabra, y nunca palabras como "grosería", "insulto" o "drama".
- Si se incluyen títulos en tendencia, toma solo su estilo y ritmo narrativo. No los copies ni afirmes conexiones que no están en el clip.
- Escribe siempre en español (salvo nombres propios o términos del juego).`;

const clean=s=>String(s||'').replace(/<\/?[a-z][^>]*>/gi,'').replace(/[<>]/g,'').trim();
const cutWords=(s,max)=>s.length<=max?s:s.slice(0,max+1).replace(/\s+\S*$/,'').replace(/[,;:\s]+$/,'');
/** Enforce YouTube's hard limits no matter what the model returned. */
export function finishDraft(draft,{chapters=[]}={}){
 const title=cutWords(dropProfanity(clean(draft.title)).replace(/\s+/g,' '),100);
 const hashtags=[...new Set((draft.hashtags||[]).map(h=>'#'+clean(h).replace(/^#+/,'').replace(/[^\p{L}\p{N}_]/gu,'')).filter(h=>h.length>1))].slice(0,3);
 const tags=[];let chars=0;for(const t of (draft.tags||[]).map(t=>clean(t).replace(/,/g,' ').replace(/\s+/g,' ')).filter(Boolean)){if(tags.some(x=>x.toLowerCase()===t.toLowerCase()))continue;const cost=t.length+(t.includes(' ')?2:0)+(tags.length?1:0);if(chars+cost>440)break;tags.push(t);chars+=cost;}
 let description=clean(draft.description);const missing=chapters.filter(c=>!description.includes(c.line));if(missing.length===chapters.length&&chapters.length)description+='\n\nCapítulos\n'+chapters.map(c=>c.line).join('\n');
 if(hashtags.length&&!hashtags.every(h=>description.includes(h)))description+='\n\n'+hashtags.join(' ');
 while(Buffer.byteLength(description)>5000)description=description.slice(0,-100);
 return {title,description,tags,hashtags,rationale:clean(draft.rationale).slice(0,400)};
}

const peopleLine=people=>people?.length?people.map(p=>`${p.name}${p.short&&p.short!==p.name?` ("${p.short}")`:''} — ${p.evidence}`).join('; '):'nadie identificado (usa un sujeto neutro)';
export function metadataPrompt({kind,format,sourceTitle,contextText,transcript,moments=[],chapters=[],trending=[],sourceUrl,people}){
 const lines=[`Empaqueta esto como un ${format==='shorts'?'YouTube Short (vertical, menos de 3 minutos)':'video normal de YouTube (16:9)'} en español.`,`Directo de origen: ${clean(sourceTitle)||'desconocido'}`,`Personas con evidencia: ${peopleLine(people)}`];
 if(contextText)lines.push(`Contexto del creador: ${clean(contextText)}`);if(sourceUrl)lines.push(`Enlace de crédito para la descripción: ${sourceUrl}`);
 if(kind==='summary'){lines.push('Este es un resumen de los mejores momentos del directo, en orden:',...moments.map((m,i)=>`${i+1}. ${clean(m.title)}`));if(chapters.length)lines.push('Incluye estos capítulos exactamente en la descripción, uno por línea:',...chapters.map(c=>c.line));}
 lines.push('','Transcripción de lo que se dice en el video:',clean(transcript).slice(0,12000)||'(sin voz)');
 if(trending.length)lines.push('','En tendencia ahora en esta categoría y región (solo referencia de estilo):',...trending.slice(0,12).map(t=>`- ${clean(t.title)}${t.tags.length?` [tags: ${t.tags.slice(0,6).join(', ')}]`:''}`));
 return lines.join('\n');
}

// Free tiers first (Gemini, then Groq) unless METADATA_AI names one; Claude when only its key is set.
const OPEN_PROVIDERS={
 // Gemini's free tier often answers "high demand" for its newest model, so a lighter model is tried next.
 gemini:{label:'Gemini',key:'GEMINI_API_KEY',url:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',model:env=>env.GEMINI_MODEL||'gemini-3.8-flash',fallbacks:env=>String(env.GEMINI_FALLBACK_MODELS??'gemini-3.5-flash-lite').split(',').map(s=>s.trim()).filter(Boolean)},
 groq:{label:'Groq',key:'GROQ_API_KEY',url:'https://api.groq.com/openai/v1/chat/completions',model:env=>env.GROQ_MODEL||'openai/gpt-oss-120b',fallbacks:()=>[]},
 // Ollama: the app on this computer (no key; set OLLAMA_MODEL to a model you pulled) or Ollama's cloud with OLLAMA_API_KEY.
 // Both speak the OpenAI chat API at <host>/v1 (docs.ollama.com/api/openai-compatibility).
 ollama:{label:'Ollama',key:'OLLAMA_API_KEY',ready:env=>!!(env.OLLAMA_API_KEY||env.OLLAMA_MODEL||env.OLLAMA_HOST),url:env=>`${ollamaBase(env)}/v1/chat/completions`,
  model:env=>env.OLLAMA_MODEL||'gpt-oss:120b',fallbacks:()=>[],offline:env=>env.OLLAMA_API_KEY&&!env.OLLAMA_HOST?'No se pudo conectar con Ollama Cloud. Comprueba tu conexión a internet.':`No se pudo conectar con Ollama en ${ollamaBase(env)}. ¿Está abierta la app de Ollama?`}
};
/** Ollama's address: OLLAMA_HOST ("localhost:11434" or a full URL), else Ollama Cloud with a key, else this computer. */
export function ollamaBase(env=process.env){const host=String(env.OLLAMA_HOST||'').trim().replace(/\/+$/,'').replace(/\/v1$/,'');if(host)return /^https?:\/\//.test(host)?host:`http://${host.replace(/^0\.0\.0\.0/,'localhost')}`;return env.OLLAMA_API_KEY?'https://ollama.com':'http://localhost:11434';}
const providerReady=(p,env)=>p.ready?p.ready(env):!!env[p.key];
const modelsOf=(p,env)=>[...new Set([p.model(env),...p.fallbacks(env)])];
const hasClaude=env=>!!(env.ANTHROPIC_API_KEY||env.ANTHROPIC_AUTH_TOKEN);
/** Providers to try in order; a busy or rate-limited one hands over to the next. */
export function metadataProviders(env=process.env){
 const pick=String(env.METADATA_AI||'').toLowerCase();
 if(pick==='claude')return hasClaude(env)?['claude']:[];if(OPEN_PROVIDERS[pick])return providerReady(OPEN_PROVIDERS[pick],env)?[pick]:[];
 return [...Object.keys(OPEN_PROVIDERS).filter(id=>providerReady(OPEN_PROVIDERS[id],env)),...(hasClaude(env)?['claude']:[])];
}
export const metadataProvider=env=>metadataProviders(env)[0]||null;
const busy=message=>Object.assign(new Error(message),{busy:true});

async function askOpenProvider(id,{schema,system,user,env,fetchImpl,retryDelays,timeout,model}){
 const p=OPEN_PROVIDERS[id],shape=JSON.stringify(z.toJSONSchema(schema));let response,temperature=.8,jsonRetry=false;model||=p.model(env);
 for(let attempt=0;;attempt++){
  const url=typeof p.url==='function'?p.url(env):p.url,key=env[p.key];
  try{response=await fetchImpl(url,{method:'POST',signal:AbortSignal.timeout(timeout),headers:{...(key?{Authorization:`Bearer ${key}`}:{}),'Content-Type':'application/json'},body:JSON.stringify({model,temperature,response_format:{type:'json_object'},messages:[{role:'system',content:`${system}\n\nResponde ÚNICAMENTE con un objeto JSON que cumpla este esquema:\n${shape}`},{role:'user',content:user}]})});}
  catch{throw busy(p.offline?.(env)||`No se pudo conectar con ${p.label}. Comprueba tu conexión a internet.`);}
  // Free tiers: wait out a short rate-limit hint once; retry overloaded (5xx) replies with backoff.
  const hint=response.status!==429?0:Number(response.headers?.get?.('retry-after'))||Number((typeof response.clone==='function'?await response.clone().text().catch(()=>''):'').match(/try again in ([\d.]+)s/i)?.[1])||0;
  if(response.status===429&&hint>0&&hint<=20&&attempt<1){await new Promise(r=>setTimeout(r,hint*1000+250));continue;}
  // Groq's JSON mode sometimes rejects its own reply ("Failed to validate JSON"); one cooler retry usually fixes it.
  if(response.status===400&&!jsonRetry&&typeof response.clone==='function'&&/validate JSON/i.test(await response.clone().text().catch(()=>''))){jsonRetry=true;temperature=.3;continue;}
  if(response.status<500||attempt>=retryDelays.length)break;await new Promise(r=>setTimeout(r,retryDelays[attempt]));
 }
 const detail=response.ok||typeof response.text!=='function'?'':await response.text().then(t=>{try{return JSON.parse(t).error?.message||t;}catch{return t;}}).then(t=>String(t).replace(/\s+/g,' ').slice(0,160)).catch(()=>'');
 if(response.status===401||response.status===403)throw new Error(`${p.label} rechazó la clave API. Revisa ${p.key} en tu archivo .env.`);
 if(response.status===413)throw busy(`El nivel gratuito de ${p.label} no admite una solicitud tan grande ahora. Probando el siguiente proveedor.`);
 if(response.status===429)throw busy(`Se alcanzó el límite gratuito de ${p.label}. Espera un minuto (o hasta mañana para el límite diario) e inténtalo de nuevo.`);
 if(response.status>=500)throw busy(`${p.label} está saturado ahora mismo (HTTP ${response.status}). Inténtalo de nuevo en un minuto.`);
 if(!response.ok)throw new Error(`La solicitud a ${p.label} falló (HTTP ${response.status})${detail?`: ${detail}`:''}.`);
 const data=await response.json(),text=String(data.choices?.[0]?.message?.content||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
 let parsed;try{parsed=schema.safeParse(JSON.parse(text));}catch{parsed={success:false};}
 if(!parsed.success)throw new Error(`${p.label} devolvió metadatos con un formato inesperado. Inténtalo de nuevo.`);
 return {data:parsed.data,model:data.model||model,provider:id};
}

/** One structured request through the configured providers: free ones first, falling over when busy, then Claude. */
export async function askAI({schema,system,user,maxTokens=16000,timeout=90000},{client,env=process.env,fetchImpl=fetch,retryDelays=[1000,3000],skip}={}){
 const providers=client?['claude']:metadataProviders(env);
 if(!providers.length)throw new Error('No hay ninguna IA configurada. Añade GEMINI_API_KEY o GROQ_API_KEY (gratis) a .env, u OLLAMA_MODEL para usar Ollama en este equipo.');
 let lastError;
 // `skip` lets a multi-request batch stop retrying a provider that already proved busy.
 for(const provider of providers.filter(p=>p!=='claude'&&!skip?.has(p))){
  const models=modelsOf(OPEN_PROVIDERS[provider],env);
  for(const [k,model] of models.entries()){try{return await askOpenProvider(provider,{schema,system,user,env,fetchImpl,retryDelays:k<models.length-1?retryDelays.slice(0,1):retryDelays,timeout,model});}catch(error){if(!error.busy)throw error;lastError=error;}}
  skip?.add(provider);
 }
 if(skip&&!lastError&&!providers.includes('claude'))throw new Error('Todos los proveedores de IA están ocupados ahora mismo.');
 if(!providers.includes('claude'))throw lastError;
 client??=new Anthropic();let response;
 try{response=await client.beta.messages.parse({model:MODEL,max_tokens:maxTokens,betas:['server-side-fallback-2026-07-01'],fallbacks:'default',output_config:{effort:'medium',format:zodOutputFormat(schema)},system,messages:[{role:'user',content:user}]});}
 catch(error){
  if(error instanceof Anthropic.AuthenticationError)throw new Error('Claude rechazó la clave API. Revisa ANTHROPIC_API_KEY en tu archivo .env.');
  if(error instanceof Anthropic.RateLimitError)throw new Error('Claude está limitando las solicitudes ahora mismo. Inténtalo en un minuto.');
  if(error instanceof Anthropic.APIConnectionError)throw new Error('No se pudo conectar con Claude. Comprueba tu conexión a internet.');
  if(error instanceof Anthropic.APIError)throw new Error(`La solicitud a Claude falló (${error.status}): ${error.message}`);
  throw error;
 }
 if(response.stop_reason==='refusal')throw new Error('Claude rechazó escribir metadatos para este clip. Escribe el título y la descripción manualmente.');
 if(!response.parsed_output)throw new Error('Claude devolvió metadatos con un formato inesperado. Inténtalo de nuevo.');
 return {data:response.parsed_output,model:response.model,provider:'claude'};
}

export async function writeMetadataAI(input,options={}){
 const {data,model}=await askAI({schema:Draft,system:SYSTEM,user:metadataPrompt(input)},options);
 const out=finishDraft(data,{chapters:input.chapters});
 if(input.people&&unsupportedNames(out.title,input.people).length)out.title=input.fallbackTitle||out.title.replace(new RegExp(unsupportedNames(out.title,input.people).join('|'),'gi'),'').replace(/\s{2,}/g,' ').trim();
 return {...out,model};
}

/** Gen-Z hooks keep the writer's casing (slang reads wrong in Title Case) without a closing full stop. */
export const genzCase=s=>{const t=String(s||'').replace(/[.]+$/,'').trim();return t.charAt(0).toUpperCase()+t.slice(1);};
// Batched hooks and titles for every clip of a project in one request, so a free tier spends one call per stream.
const BatchClip=z.object({
 index:z.coerce.number().int().describe('El número de clip indicado en el prompt'),
 hook:z.string().describe('Gancho en pantalla en español, máximo 9 palabras, quién-hizo-qué con el tono pedido, sin groserías'),
 title:z.string().describe('Título de clip en español quién-hizo-qué, 4-9 palabras, máximo 60 caracteres'),
 altTitles:z.array(z.string()).optional().describe('1-2 títulos alternativos en español con distinto enfoque (uno de reacción, otro de curiosidad), mismas reglas de veracidad y máximo 60 caracteres'),
 youtubeTitle:z.string().optional().describe('Título de YouTube en español: gancho quién-hizo-qué, 45-70 caracteres'),
 description:z.string().default('').describe('Gancho de dos líneas en español, resumen de una línea y crédito al streamer con enlace si se dio'),
 hashtags:z.array(z.string()).default([]).describe('Hasta 3 hashtags'),
 tags:z.array(z.string()).default([]).describe('8-15 etiquetas de búsqueda concretas en español'),
 labels:z.array(z.object({text:z.string().describe('Acción física de 1-3 palabras en mayúsculas en español (ej. SE CAE, GRITA), sin asteriscos'),after:z.string().describe('Las 2-5 palabras consecutivas exactas de la transcripción dichas justo antes de la acción')})).optional().describe('Solo cuando el clip pide etiquetas de acción')
});
const Batch=z.preprocess(v=>Array.isArray(v)?{clips:v}:v?.clip&&!v.clips?{clips:[v.clip]}:v,z.object({clips:z.array(BatchClip)}));
// Meme-edit labels narrate what the speaker does, the way clip editors write *SE CAE*; they must come from the clip's own words.
export const LABEL_RULE='Etiquetas de acción: devuelve también 1-4 etiquetas nombrando una acción física o revelación que el hablante diga o muestre claramente con sus palabras (como SE CAE, CORRE, GRITA, MUESTRA EL MÓVIL), 1-3 palabras cada una en español, nunca una opinión, nombre ni insulto; cada una con `after` copiado exactamente de la transcripción: las 2-5 palabras seguidas dichas justo antes de que ocurra. No devuelvas etiquetas si no ocurre nada físico.';
export function batchPrompt({format='shorts',sourceTitle,contextText,sourceUrl,clips}){
 const lines=[`Escribe el empaquetado en español para ${clips.length} clip${clips.length>1?'s':''} cortado${clips.length>1?'s':''} de un directo, cada uno como ${format==='video'?'video normal de YouTube (16:9)':'YouTube Short (vertical)'}.`,`Directo de origen: ${clean(sourceTitle)||'desconocido'}`];
 if(contextText)lines.push(`Contexto del creador: ${clean(contextText)}`);if(sourceUrl)lines.push(`Enlace de crédito para las descripciones: ${sourceUrl}`);
 lines.push('Devuelve una entrada por clip con el mismo índice. Cada título debe coincidir con lo que pasa en ese clip.');
 for(const c of clips)lines.push('',`Clip ${c.index} (${c.category||'momento'}, ${Math.round(c.duration||0)}s)`,`Personas con evidencia: ${peopleLine(c.people)}`,...(c.template?[templateStyle(c.template)]:[GENZ_HOOK]),...(c.peakLine?[`Línea pico: ${clean(c.peakLine).slice(0,200)}`]:[]),...(c.labels?[LABEL_RULE]:[]),`Transcripción: ${clean(c.transcript).slice(0,1100)||'(sin voz)'}`);
 return lines.join('\n');
}
// Gen-Z hook voice (Glow Card): still a true who-did-what line, written like a clip-channel caption.
export const GENZ_HOOK='Tono del gancho en pantalla: subtítulo de meme viral en español (estilo Gen-Z), 4-9 palabras y máximo 40 caracteres, texto plano sin emojis ni hashtags y sin todo en mayúsculas. Nombra al streamer de la lista con evidencia y di qué hizo o qué le pasó realmente en este clip (debe ser fiel a la transcripción), haciéndolo gracioso como los canales de clips en español. Sé específico: nombra el elemento concreto de la transcripción (el NPC, el coche, la escena, la frase) en vez de palabras genéricas como juego o gráficos, y dale un ángulo distinto a cada clip. Estructuras que funcionan: "[streamer] no estaba listo para [cosa]"; "[thing] dejó a [streamer] en shock"; "[streamer] la lió con [cosa]"; "[streamer] cuando [lo que pasó]"; "[streamer] en modo tryhard con [meta]". Nunca inventes eventos, nunca insultes ni uses groserías.';
/** The edit template's title rules as one prompt line (the pattern is abstract; it is never a real title to copy). */
export function templateStyle(meta){
 const t=normalizeTemplateMeta(meta);if(!t)return '';const guide=t.titleGuide.replace(/</g,'[').replace(/>/g,']').replace(/\s+/g,' ');
 return 'Estilo de título de YouTube: '+[guide&&`sigue el patrón ${guide} (es solo un patrón, rellénalo con las personas y hechos reales de este clip en español)`,t.case&&{title:'Mayúsculas iniciales',upper:'TODO EN MAYÚSCULAS',sentence:'Tipo oración'}[t.case],t.emojiCount?`termina youtubeTitle y altTitles con ${t.emojiCount} emoji de ${t.emoji.join(' ')}`:'sin emojis',`máximo ${t.maxLength} caracteres`,'sin hashtags en los títulos','hook y title en texto plano sin emojis'].filter(Boolean).join('; ')+'.'+(t.hookVoice==='genz'?' '+GENZ_HOOK:'');
}
const wordsOf=s=>String(s||'').split(/\s+/).filter(Boolean).length;
// Models sometimes misspell a name by one letter ("Kai Cenet"); snap such words back to the evidence spelling.
const near=(a,b)=>{if(Math.abs(a.length-b.length)>1||a===b)return false;let i=0,j=0,edits=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++edits>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}return edits+(a.length-i)+(b.length-j)<=1;};
export function fixNames(text,people=[]){const known=[...new Set(people.flatMap(p=>`${p.name} ${p.short||''}`.split(/\s+/)).filter(w=>w.length>=4))];return String(text||'').replace(/[\p{L}\p{N}]{4,}/gu,w=>known.find(k=>near(w.toLowerCase(),k.toLowerCase()))||w);}
/** Returns per-clip packaging; any field that breaks the rules (too long, unsupported name) is left out so callers keep local text. */
export async function writeClipBatchAI(input,{chunk=6,...options}={}){
 const skip=new Set();
 // Chunks keep each request inside free-tier token-per-minute limits; a failed chunk leaves its clips on local titles.
 const byIndex=new Map();let model=null,provider=null,lastError=null;
 for(let k=0;k<input.clips.length;k+=chunk){try{const r=await askAI({schema:Batch,system:SYSTEM,user:batchPrompt({...input,clips:input.clips.slice(k,k+chunk)}),maxTokens:16000,timeout:60000},{...options,skip});const asked=input.clips.slice(k,k+chunk),fit=r.data.clips.length===asked.length&&!r.data.clips.every(c=>asked.some(x=>x.index===c.index));r.data.clips.forEach((c,n)=>byIndex.set(fit?asked[n].index:c.index,c));model??=r.model;provider??=r.provider;}catch(error){lastError=error;}}
 if(!byIndex.size)throw lastError||new Error('La IA no devolvió títulos.');
 const clips=input.clips.map(c=>{
  const a=byIndex.get(c.index);if(!a)return {index:c.index};
  const allowed=c.people||[],named=t=>!unsupportedNames(t,allowed).length;
  // Hooks and clip titles are drawn on screen and name files, so emoji are removed; the template shapes YouTube titles.
  const genz=(normalizeTemplateMeta(c.template)?.hookVoice||'genz')==='genz',fix=t=>fixNames(t,allowed),hook=(genz?genzCase:titleCase)(fix(dropProfanity(clean(stripEmoji(a.hook))).replace(/^["“]|["”]$/g,'').trim())),title=titleCase(fix(cutWords(dropProfanity(clean(stripEmoji(a.title))).replace(/\s+/g,' '),60)));
  const shape=(t,k,max=100)=>c.template?shapeTitle(t,{...c.template,maxLength:Math.min(normalizeTemplateMeta(c.template).maxLength,max)},{seed:`${c.seed??c.index}${k?`:${k}`:''}`,people:allowed}):t;
  const draft=finishDraft({title:fix(a.youtubeTitle||a.title),description:fix(a.description),hashtags:a.hashtags,tags:(a.tags||[]).map(fix).filter(t=>!/\b(?:profanity|curs(?:e|ing)|swear\w*|insult\w*|drama|cancel\w*|groser[ií]a\w*|insulto\w*)\b/i.test(t)),rationale:''});
  if(input.sourceUrl&&!draft.description.includes(input.sourceUrl))draft.description=`${draft.description}\n\nDirecto completo: ${input.sourceUrl}`.slice(0,4900);
  draft.title=shape(draft.title,0);
  const alts=[...new Set((a.altTitles||[]).slice(0,2).map(t=>titleCase(fix(cutWords(dropProfanity(clean(t)).replace(/\s+/g,' '),60)))))].filter(t=>wordsOf(stripEmoji(t))>=3&&named(t)&&stripEmoji(t)!==title).map((t,n)=>shape(t,n+2,60));
  return {index:c.index,...(c.labels&&Array.isArray(a.labels)?{labels:a.labels.slice(0,6)}:{}),...(alts.length?{altTitles:alts}:{}),...(hook&&wordsOf(hook)<=(genz?10:6)&&hook.length<=(genz?48:60)&&named(hook)?{hook}:{}),...(wordsOf(title)>=3&&named(title)?{title}:{}),...(named(draft.title)&&draft.title.length>=10?{metadata:{title:draft.title,description:draft.description,tags:draft.tags}}:{})};
 });
 return {clips,model,provider,partial:!!lastError,error:lastError?.message};
}
