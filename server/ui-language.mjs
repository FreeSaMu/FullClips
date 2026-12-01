// Idioma de la interfaz. El idioma original es español ('es'). Para otros idiomas, el navegador traduce en local
// (traductor integrado de Chrome/Edge) o la clave de IA del usuario. Los textos traducidos se guardan en work/ui-language/.
import fs from 'node:fs';import path from 'node:path';import {z} from 'zod';
import {WORK} from './config.mjs';import {askAI,metadataProviders} from './metadata-ai.mjs';

export const UI_LANGUAGE_DIR=path.join(WORK,'ui-language');
const CODE=/^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/;
const MAX_ENTRIES=20000,MAX_TEXT=600;
export const validLanguage=code=>typeof code==='string'&&CODE.test(code);
const dir=(root=UI_LANGUAGE_DIR)=>{fs.mkdirSync(root,{recursive:true});return root;};
function readJson(file,fallback){try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{return fallback;}}
function writeJson(file,value){const tmp=`${file}.${process.pid}.tmp`;fs.writeFileSync(tmp,JSON.stringify(value));fs.renameSync(tmp,file);}

/** Idioma guardado ('es' por defecto). */
export function getLanguage(root=UI_LANGUAGE_DIR){const v=readJson(path.join(root,'settings.json'),{}).language;return validLanguage(v)?v:'es';}
export function setLanguage(language,root=UI_LANGUAGE_DIR){
 if(!validLanguage(language))throw new Error('Idioma desconocido');
 writeJson(path.join(dir(root),'settings.json'),{language,updatedAt:new Date().toISOString()});return language;
}
/** Líneas ya traducidas a `language`, como {original: traducido}. */
export function readStrings(language,root=UI_LANGUAGE_DIR){
 if(!validLanguage(language)||language==='es')return {};
 const v=readJson(path.join(root,`${language}.json`),{});return v&&typeof v==='object'&&!Array.isArray(v)?v:{};
}
const cleanPair=([src,tr])=>typeof src==='string'&&typeof tr==='string'&&src.trim()&&tr.trim()&&src.length<=MAX_TEXT&&tr.length<=MAX_TEXT*3;
/** Añade líneas traducidas a las guardadas (las más antiguas salen primero pasado MAX_ENTRIES). */
export function saveStrings(language,entries,root=UI_LANGUAGE_DIR){
 if(!validLanguage(language)||language==='es')throw new Error('Idioma desconocido');
 if(!entries||typeof entries!=='object'||Array.isArray(entries))throw new Error('Traducciones inválidas');
 const fresh=Object.entries(entries).filter(cleanPair);if(!fresh.length)return 0;
 const all={...readStrings(language,root)};for(const [src,tr] of fresh){delete all[src];all[src]=tr;}
 const keys=Object.keys(all);for(const k of keys.slice(0,Math.max(0,keys.length-MAX_ENTRIES)))delete all[k];
 writeJson(path.join(dir(root),`${language}.json`),all);return fresh.length;
}

export const aiTranslateReady=(env=process.env)=>metadataProviders(env).length>0;
const Reply=z.object({translations:z.array(z.string())});
/**
 * Respaldo para navegadores sin traductor integrado: la clave de IA del usuario traduce líneas de interfaz desde español.
 */
export async function aiTranslate(language,texts,{ask=askAI,chunk=60}={}){
 if(!validLanguage(language)||language==='es')throw new Error('Idioma desconocido');
 const list=[...new Set((Array.isArray(texts)?texts:[]).filter(t=>typeof t==='string'&&t.trim()&&t.length<=MAX_TEXT))].slice(0,400);
 const out={};
 for(let i=0;i<list.length;i+=chunk){
  const part=list.slice(i,i+chunk);
  const {data}=await ask({schema:Reply,maxTokens:8000,timeout:60000,
   system:`You translate the interface of OpenClip, a desktop app that cuts livestreams into short clips, from Spanish into the language with the code "${language}". Return exactly one translation per input line, in the same order. Keep them short like button and menu labels. Keep {0}, {1} and similar placeholders, numbers, emoji, file names, commands (npm, git), and the names OpenClip, YouTube, TikTok, Twitch, Kick, Whop, Gemini, Groq, Ollama, Claude, FFmpeg unchanged.`,
   user:JSON.stringify({language,lines:part})});
  if(data.translations.length!==part.length)throw new Error('La IA devolvió un número incorrecto de líneas. Inténtalo de nuevo.');
  part.forEach((src,k)=>{const tr=String(data.translations[k]||'').trim();if(tr)out[src]=tr;});
 }
 return out;
}

/**
 * Traducción de subtítulos con la clave de IA del usuario: frases habladas de `from` a `to`,
 * una traducción por línea, suficientemente corta para leerse como subtítulo.
 */
export async function aiTranslateCaptions(from,to,lines,{ask=askAI,chunk=40}={}){
 if(!validLanguage(to))throw new Error('Idioma desconocido');if(from&&!validLanguage(from))from='';
 if(!Array.isArray(lines)||!lines.length||lines.length>400||lines.some(l=>typeof l!=='string'||l.length>MAX_TEXT))throw new Error('Envía hasta 400 líneas de subtítulos');
 const out=[];
 for(let i=0;i<lines.length;i+=chunk){
  const part=lines.slice(i,i+chunk);
  const {data}=await ask({schema:Reply,maxTokens:8000,timeout:90000,
   system:`You translate the spoken captions of a livestream clip${from?` from the language with the code "${from}"`:''} into the language with the code "${to}". Each input line is one spoken phrase; return exactly one translation per line, in the same order, never merging or splitting lines. Translate the meaning the way a native speaker would say it out loud, keeping it about as short as the original. Keep people's names, channel names, game names and numbers as they are. Keep swearing as mild or strong as it was. No quotes, notes or explanations.`,
   user:JSON.stringify({from:from||'auto',to,lines:part})});
  if(data.translations.length!==part.length)throw new Error('La IA devolvió un número incorrecto de líneas. Inténtalo de nuevo.');
  out.push(...part.map((l,k)=>String(data.translations[k]??'').replace(/\s+/g,' ').trim().slice(0,MAX_TEXT)));
 }
 return out;
}
