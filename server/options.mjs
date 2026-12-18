import {EDIT_TEMPLATES,captionFont} from './templates.mjs';
import {validBox,SPLIT_MIN,SPLIT_MAX} from './stack.mjs';import {stripLinks} from './onscreen.mjs';
import {VTUBER_ID,VTUBER_POSITIONS,VTUBER_BOUNCES} from './vtuber.mjs';
export const MUSIC_NAME=/^(?!\.)[\w ().,'&-]{1,120}\.(?:mp3|wav|m4a|aac|ogg|flac)$/i;
export const RETIRED_TEMPLATES=['impact','podcast','explain','story','gaming'];
export function validateOptions(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Opciones inválidas');
 // Retired templates (no reference video): saved projects keep their stored look as a custom edit.
 if(RETIRED_TEMPLATES.includes(input.editTemplate))input={...input,editTemplate:'custom'};
 const template=input.editTemplate&&input.editTemplate!=='custom'?EDIT_TEMPLATES.find(t=>t.id===input.editTemplate):null;
 if(input.editTemplate&&input.editTemplate!=='custom'&&!template)throw new Error('Plantilla de edición inválida');
 const out={camBox:null,gameBox:null,stackSplit:null,camTakeover:'off',stackStyle:'panels',vtuberId:'',vtuberPosition:'bottom-right',vtuberScale:.32,vtuberBounce:'lively',vtuberMirror:false,count:'auto',autoExport:true,minDuration:45,maxDuration:90,threshold:.6,padding:.12,style:'clean',picker:'heuristic',model:'small',language:'es',punchIn:false,progressBar:false,faceTrack:false,framing:'center',musicEnabled:false,musicVolume:-29,editTemplate:'custom',font:'auto',accentColor:'auto',captionPosition:'lower',motionIntensity:'balanced',punchInterval:2.8,punchZoom:1.08,hookEnabled:false,hookText:'',hookDuration:2.8,titleMode:'persistent',contextText:'',seriesLabel:'',captionsEnabled:true,rankItems:[],rankActive:0,outputFormat:'shorts',captionReveal:'progressive',captionOffsetMs:0,vfx:'none',soundEffects:'off',soundVolume:-27,autoEffects:true,coldOpen:false,coldOpenSeconds:1.6,coldOpenAt:null,loopEnding:false,profanityAudio:'keep',cropX:null,musicTrack:'',letterboxAspect:'3:4',watermark:'',watermarkY:.82,flashColor:'auto',grade:'none',revealFx:false,cutFlash:false,tintFlashes:false,skullEnding:false,actionLabels:false,hookReveal:'pop',hookPosition:'top',keepPauses:false,scan:'auto',aiJudge:true,rawClip:false,campaign:'',autoHook:true,captionX:null,captionY:null,...template?.settings,...input};
 if(out.count!=='auto'&&(!Number.isInteger(out.count)||out.count<3||out.count>24))throw new Error('Cantidad inválida: se esperaba auto o 3–24');
 for(const [key,min,max] of [['minDuration',20,90],['maxDuration',20,90],['threshold',.2,2],['padding',.04,.25]])if(typeof out[key]!=='number'||!Number.isFinite(out[key])||out[key]<min||out[key]>max)throw new Error(`Valor inválido para ${key}: se esperaba ${min}–${max}`);
 if(out.minDuration>out.maxDuration)throw new Error('Rango de duración inválido');
 if(!['clean','creator','focus','impact','podcast','explain','story','gaming','editorial','reaction','boxed','boxed-yellow','facecam','rainbow','rainbow-rapid','neon-phrase','lowercase','raw-small','meme-word','meme-phrase','comic-word'].includes(out.style))throw new Error('Estilo de subtítulos inválido');if(!['heuristic','openai','anthropic'].includes(out.picker))throw new Error('Selector inválido');if(!['auto','full','fast'].includes(out.scan))throw new Error('Modo de escaneo inválido: se esperaba auto, full o fast');
 if(!['small','small.en','medium','medium.en','base','base.en','large-v3-turbo'].includes(out.model))throw new Error('Modelo de transcripción inválido');
 if(typeof out.language!=='string'||!/^auto$|^[a-z]{2,3}$/.test(out.language))throw new Error('Idioma inválido');
 for(const k of ['punchIn','progressBar','faceTrack','musicEnabled','hookEnabled','captionsEnabled','autoExport'])if(typeof out[k]!=='boolean')throw new Error(`Valor inválido para ${k}`);
 if(!['shorts','video'].includes(out.outputFormat))throw new Error('Formato de salida inválido');
 if(!['progressive','word','phrase'].includes(out.captionReveal))throw new Error('Modo de aparición de subtítulos inválido');
 if(!['none','accent','reaction'].includes(out.vfx)||!['off','soft','impact'].includes(out.soundEffects))throw new Error('Efectos inválidos');
 for(const [key,min,max]of [['captionOffsetMs',-1500,1500],['soundVolume',-40,-20]])if(!Number.isFinite(out[key])||out[key]<min||out[key]>max)throw new Error(`Valor inválido para ${key}`);
 if(!['opening','persistent'].includes(out.titleMode))throw new Error('Modo de título inválido');
 if(typeof out.contextText!=='string'||out.contextText.length>140)throw new Error('El contexto debe tener 140 caracteres o menos');
 // A link is never on-screen context (it ended up drawn on clips); the link belongs in the video link field.
 out.contextText=stripLinks(out.contextText);if(typeof out.hookText==='string')out.hookText=stripLinks(out.hookText);
 // Dragged caption position (shares of the frame); null keeps the captionPosition preset.
 for(const [k,min,max] of [['captionX',.15,.85],['captionY',.05,.95]])if(out[k]!==null&&(typeof out[k]!=='number'||!Number.isFinite(out[k])))throw new Error(`Valor inválido para ${k}`);else if(out[k]!==null)out[k]=+Math.min(max,Math.max(min,out[k])).toFixed(4);
 if(typeof out.seriesLabel!=='string'||out.seriesLabel.length>24)throw new Error('La etiqueta de serie debe tener 24 caracteres o menos');
 if(!Array.isArray(out.rankItems)||out.rankItems.length>5||out.rankItems.some(t=>typeof t!=='string'||t.length>60))throw new Error('Elementos de ranking inválidos');
 if(!Number.isInteger(out.rankActive)||out.rankActive<0||out.rankActive>5)throw new Error('Posición de ranking inválida');
 if(out.font!=='auto'&&!captionFont(out.font))throw new Error('Fuente de subtítulos inválida');
 if(out.accentColor!=='auto'&&(typeof out.accentColor!=='string'||!/^#[0-9a-f]{6}$/i.test(out.accentColor)))throw new Error('Color de énfasis inválido');
 if(!['lower','middle','center','upper','seam'].includes(out.captionPosition))throw new Error('Posición de subtítulos inválida');
 if(!['off','subtle','balanced','punchy'].includes(out.motionIntensity))throw new Error('Intensidad de movimiento inválida');
 if(typeof out.hookText!=='string'||out.hookText.length>80)throw new Error('El texto del gancho debe tener como máximo 80 caracteres');
 for(const [key,min,max]of [['punchInterval',1.5,8],['punchZoom',1,1.2],['hookDuration',1,5]])if(typeof out[key]!=='number'||!Number.isFinite(out[key])||out[key]<min||out[key]>max)throw new Error(`Valor inválido para ${key}: elige entre ${min} y ${max}`);
 if(!['center','face','fit','editorial','letterbox','stack'].includes(out.framing))throw new Error('Encuadre inválido');
 // Stacked facecam layout (server/stack.mjs): boxes are [x,y,w,h] shares of the source frame; null means automatic.
 for(const k of ['camBox','gameBox'])if(out[k]!==null&&!validBox(out[k]))throw new Error(`Valor inválido para ${k}: usa [x, y, ancho, alto] dentro del cuadro`);
 if(!['off','zoom'].includes(out.camTakeover))throw new Error('Valor inválido para camTakeover');
 if(!['panels','card'].includes(out.stackStyle))throw new Error('Valor inválido para stackStyle');
 if(out.stackSplit!==null&&(typeof out.stackSplit!=='number'||!Number.isFinite(out.stackSplit)||out.stackSplit<SPLIT_MIN||out.stackSplit>SPLIT_MAX))throw new Error(`Valor inválido para stackSplit: elige entre ${SPLIT_MIN} y ${SPLIT_MAX}`);
 // Template contract (docs/EDIT-CONTRACT.md): black letterbox band, faded @handle watermark, flash tint and colour grade.
 if(!['4:5','3:4'].includes(out.letterboxAspect))throw new Error('Valor inválido para letterboxAspect');
 if(typeof out.watermark!=='string'||out.watermark.length>32||/[{}\\]/.test(out.watermark))throw new Error('La marca de agua debe tener 32 caracteres o menos');
 if(typeof out.watermarkY!=='number'||!Number.isFinite(out.watermarkY)||out.watermarkY<.5||out.watermarkY>.95)throw new Error('Valor inválido para watermarkY: elige entre 0.5 y 0.95');
 if(out.flashColor!=='auto'&&!/^#[0-9a-f]{6}$/i.test(String(out.flashColor)))throw new Error('Color de destello inválido');
 if(!['none','vivid','mono-peaks'].includes(out.grade))throw new Error('Gradación de color inválida');
 // Automatic meme edit (server/meme-edit.mjs): reveal combo at the peak, flashes on cuts and shouted words, action labels, skull ending.
 if(!['top','middle'].includes(out.hookPosition))throw new Error('Valor inválido para hookPosition');
 for(const k of ['revealFx','cutFlash','tintFlashes','skullEnding','actionLabels'])if(typeof out[k]!=='boolean')throw new Error(`Valor inválido para ${k}`);
 if(!['pop','typewriter'].includes(out.hookReveal))throw new Error('Valor inválido para hookReveal');
 if(input.framing!==undefined)out.faceTrack=out.framing==='face';else if(out.faceTrack)out.framing='face';
 if(typeof out.musicVolume!=='number'||!Number.isFinite(out.musicVolume)||out.musicVolume< -35||out.musicVolume> -20)throw new Error('Volumen de música inválido: elige entre -35 y -20 LUFS');
 for(const k of ['autoEffects','coldOpen','loopEnding','keepPauses','aiJudge','rawClip','autoHook'])if(typeof out[k]!=='boolean')throw new Error(`Valor inválido para ${k}`);
 if(typeof out.coldOpenSeconds!=='number'||!Number.isFinite(out.coldOpenSeconds)||out.coldOpenSeconds<1||out.coldOpenSeconds>3)throw new Error('Valor inválido para coldOpenSeconds: elige entre 1 y 3');
 if(out.coldOpenAt!==null&&(typeof out.coldOpenAt!=='number'||!Number.isFinite(out.coldOpenAt)||out.coldOpenAt<0))throw new Error('Valor inválido para coldOpenAt');
 if(out.cropX!==null&&(typeof out.cropX!=='number'||!Number.isFinite(out.cropX)||out.cropX<0||out.cropX>1))throw new Error('Valor inválido para cropX: elige entre 0 y 1');
 if(!['keep','beep','mute'].includes(out.profanityAudio))throw new Error('Valor inválido para profanityAudio');
 // Music library entries are plain file names inside work/music-library; anything path-like is rejected.
 if(typeof out.musicTrack!=='string'||(out.musicTrack&&!MUSIC_NAME.test(out.musicTrack)))throw new Error('Pista de música inválida');
 if(typeof out.campaign!=='string'||out.campaign.length>6000)throw new Error('Los requisitos de campaña deben tener 6000 caracteres o menos');
 // Raw clips (server/raw.mjs) have no transcript: the whole range plays and there is nothing to caption.
 if(typeof out.vtuberId!=='string'||(out.vtuberId&&!VTUBER_ID.test(out.vtuberId)))throw new Error('VTuber inválido');
 if(!VTUBER_POSITIONS.includes(out.vtuberPosition))throw new Error('Posición de VTuber inválida');
 if(typeof out.vtuberScale!=='number'||!Number.isFinite(out.vtuberScale)||out.vtuberScale<.15||out.vtuberScale>.55)throw new Error('Tamaño de VTuber inválido: elige entre 0.15 y 0.55');
 if(!VTUBER_BOUNCES.includes(out.vtuberBounce))throw new Error('Animación de VTuber inválida');
 if(typeof out.vtuberMirror!=='boolean')throw new Error('Valor inválido para vtuberMirror');
 if(out.rawClip){out.keepPauses=true;out.captionsEnabled=false;}
 return out;
}
