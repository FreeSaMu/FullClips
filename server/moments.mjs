// Señales compartidas de momentos para el selector de clips y el resumen: reacciones en español e inglés,
// volumen frente al nivel base del directo y texto en pantalla apto para todo público.
export const laugh=/\b(?:ja(?:ja)+j?|je(?:je)+j?|ji(?:ji)+j?|ha(?:ha)+h?|hah|lol|lmao|lmfao|hehe+|laugh\w*|me muero|me parto|qué risa|que risa|i'?m dead|dying)\b|\(risa|\(laugh/iu;
export const strong=/\b(?:no puede ser|no me lo creo|qué locura|que locura|qué pasada|que pasada|qué brutal|que brutal|dios mío|dios mio|madre mía|madre mia|vamos+|vamoo+s|increíble|increible|brutal|épico|epico|impresionante|qué barbaridad|no mames|no manches|a la verga|qué miedo|que miedo|let'?s go+|no way|oh my god|oh my gosh|omg|insane|holy|we did it|unbelievable|clutch|what the)\b/iu;
export const weak=/\b(?:loco|loca|bro|tío|tio|tía|tia|hermano|wey|güey|parce|pana|espera|mira|ojo|cuidado|venga|dale|crazy|wow|dude|yo+|wait|yes+|hell no|nah)\b/iu;
export const clipCue=/\b(?:clípealo|clipealo|clipea eso|clip eso|clip de eso|saca clip|eso es clip|hagan clip|clip (?:that|it|this)|clipped|that'?s a clip)\b/iu;
export const hook=/\b(?:cómo|como|por qué|porque|para|error|secreto|primero|nunca|siempre|qué|que|mira|adivina|escucha|sabías|how|why|stop|mistake|secret|first|never|always|what|here|because|guess|watch)\b/iu;
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

// Insultos graves se eliminan; groserías conservan la primera letra para que la frase siga leyéndose.
const SLURS=/\b(?:nigg(?:a|as|er|ers|ah)|faggots?|fags?|retards?|retarded|maric(?:a|ón|on|ones|ona)|sudaca\w*)\b/giu;
const SWEARS=/\b(?:motherfuck\w*|fuck\w*|shit\w*|bitch\w*|bullshit|asshole\w*|dick(?:head)?s?|pussy|cunt\w*|damn|goddamn|hoes?|puta\w*|puto\w*|mierda\w*|joder|coño\w*|verga\w*|chinga\w*|cabr[oó]n\w*|gilipollas|pendej\w*|carajo\w*|hostia\w*|culer[oa]\w*|follar\w*|pelotud\w*|bolud\w*|gonorrea\w*|hijueputa\w*|malparid\w*)\b/giu;
/** Mask profanity for text burned into the video or used as a title. */
export function maskProfanity(text){
 return String(text||'').replace(SLURS,'').replace(SWEARS,w=>w[0]+'*'.repeat(Math.min(3,w.length-1))).replace(/\s+([,.!?])/g,'$1').replace(/\s{2,}/g,' ').replace(/^[\s,]+/,'').trim();
}
/** Drop swearing and slurs entirely for titles and hooks ("what the fuck are you doing" -> "what are you doing"). */
export function dropProfanity(text){
 return String(text||'').replace(SLURS,'').replace(/\b(?:the\s+)?(?:motherfuck\w*|fuck\w*|shit\w*|bitch\w*|bullshit|asshole\w*|dick(?:head)?s?|pussy|cunt\w*|goddamn|damn|hoes?|puta\w*|puto\w*|mierda\w*|joder|coño\w*|verga\w*|chinga\w*|cabr[oó]n\w*|gilipollas|pendej\w*|carajo\w*|hostia\w*|culer[oa]\w*|follar\w*|pelotud\w*|bolud\w*|gonorrea\w*|hijueputa\w*|malparid\w*)\b/giu,'').replace(/\s+([,.!?])/g,'$1').replace(/\s{2,}/g,' ').replace(/^[\s,]+/,'').trim();
}
export const hasProfanity=text=>{SWEARS.lastIndex=0;SLURS.lastIndex=0;const out=SWEARS.test(text)||SLURS.test(text);SWEARS.lastIndex=0;SLURS.lastIndex=0;return out;};

/** Loudness helper over the worker's 0.5 s RMS bins: ratio to the stream median, peak against its 90th percentile. */
export function loudness(transcript){
 const energy=transcript.energy||[],rms=energy.map(e=>e.rms),sorted=[...rms].sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)]||0,p90=sorted[Math.floor(sorted.length*.9)]||0;
 const sum=[0];rms.forEach((v,i)=>{sum[i+1]=sum[i]+v;});const bin=energy.length>1?energy[1].time-energy[0].time:.5;
 const span=(a,b)=>{const i=clamp(Math.floor(a/bin),0,Math.max(0,rms.length-1)),j=clamp(Math.ceil(b/bin),i+1,rms.length);return [i,j];};
 return {
  available:!!(rms.length&&median),
  at(a,b){if(!rms.length||!median)return {ratio:1,peak:1};const [i,j]=span(a,b);let max=0;for(let k=i;k<j;k++)max=Math.max(max,rms[k]);return {ratio:(sum[j]-sum[i])/(j-i)/median,peak:p90?max/p90:1};}
 };
}

/** Prefix sums of reaction cues per word, so any word range is scored in O(1). */
export function cueSums(words){
 const sums={laugh:[0],strong:[0],weak:[0],clip:[0],exclaim:[0]};
 words.forEach((w,i)=>{const t=w.text||'',pair=`${words[i-1]?.text||''} ${t}`;sums.laugh[i+1]=sums.laugh[i]+(laugh.test(t)?1:0);sums.strong[i+1]=sums.strong[i]+(strong.test(t)||strong.test(pair)?1:0);sums.weak[i+1]=sums.weak[i]+(weak.test(t)?1:0);sums.clip[i+1]=sums.clip[i]+(clipCue.test(pair)?1:0);sums.exclaim[i+1]=sums.exclaim[i]+(/[!?]$/.test(t)?1:0);});
 return {range:(k,a,b)=>sums[k][b]-sums[k][a]};
}

/** Category scores shared by the summary and the clip picker. */
export function categoryScores({cues,i,j,ratio,peak,opening,density}){
 return {
  funny:22*Math.min(3,cues.range('laugh',i,j+1))+5*Math.min(4,cues.range('weak',i,j+1))+8*clamp(ratio-1,0,2),
  highlight:14*Math.min(3,cues.range('strong',i,j+1))+18*clamp(peak-1,0,1.5)+10*clamp(ratio-1,0,2)+3*Math.min(4,cues.range('exclaim',i,j+1)),
  clippable:30*Math.min(1,cues.range('clip',i,j+1))+(hook.test(opening)?14:0)+(opening.includes('?')?8:0)+Math.min(12,density*4)
 };
}
