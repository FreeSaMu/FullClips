import {useEffect,useState} from 'react';
import {Check,ExternalLink,TriangleAlert,ChevronRight} from 'lucide-react';

// Steps checked against Google's help for the Google Auth Platform (support.google.com/cloud/answer/15544987,
// 15549945, 15549257). The Personal setup page (console.cloud.google.com/auth/overview/personal) makes the project and
// a Desktop client in one go; Personal apps need no test users, show no "unverified app" screen and don't expire
// every 7 days. The same guide, longer, is docs/YOUTUBE-SETUP.md.
export const FULL_GUIDE='https://github.com/FreeSaMu/FullClips/blob/main/docs/YOUTUBE-SETUP.md';
const PERSONAL='https://console.cloud.google.com/auth/overview/personal';
const API='https://console.cloud.google.com/apis/library/youtube.googleapis.com';

type Step={id:string;label:string;body:React.ReactNode;link?:{label:string;href:string}};
const A=({href,children}:{href:string;children:React.ReactNode})=><a href={href} target="_blank" rel="noreferrer">{children}</a>;

const steps:Step[]=[
 {id:'account',label:'Cuenta correcta',body:<>
  <p>Todo lo siguiente debe hacerse con <strong>la cuenta de Google dueña de tu canal de YouTube</strong>. Usar otra cuenta es el motivo más común por el que falla la configuración.</p>
  <ol>
   <li>Abre <A href="https://www.youtube.com">youtube.com</A>, haz clic en tu foto de perfil (arriba a la derecha) y verifica que muestre <strong>tu canal</strong>. ¿Aún no tienes canal? Haz clic primero en <strong>Crear un canal</strong>.</li>
   <li>¿Sesión iniciada en varias cuentas de Google en este navegador? Solución rápida: abre los enlaces de esta guía en una <strong>ventana privada / de incógnito</strong> e inicia sesión solo con la cuenta del canal.</li>
  </ol>
  <p className="yt-tip">No se necesita tarjeta de crédito ni facturación para nada de esto.</p></>},
 {id:'client',label:'Crear tu app',link:{label:'Abrir configuración personal de Google',href:PERSONAL},body:<>
  <p>Google tiene una página que crea todo lo que FullClips necesita. Ábrela con el botón de abajo e inicia sesión con la cuenta del canal.</p>
  <ol>
   <li><strong>Proyecto:</strong> deja el sugerido (<em>personal-mode-app</em>) o elige <strong>Crear un proyecto nuevo</strong>.</li>
   <li><strong>Tipo de aplicación:</strong> elige <strong>App de escritorio (Desktop app)</strong>, no Aplicación web.</li>
   <li>Marca la casilla para aceptar los Términos del servicio y haz clic en <strong>Continuar</strong>.</li>
   <li>En la ventana <strong>Cliente OAuth creado</strong>, haz clic en <strong>Descargar JSON</strong> <em>antes de cerrarla</em>. Google muestra el secreto una sola vez. El archivo se llama <code>client_secret_….json</code> y se guarda en Descargas.</li>
  </ol>
  <details className="yt-more"><summary>¿La página personal no abre o no ofrece modo Personal?</summary>
   <p>Usa la forma clásica:</p>
   <ol>
    <li>Crea un proyecto en <A href="https://console.cloud.google.com/projectcreate">console.cloud.google.com/projectcreate</A>.</li>
    <li>Abre <A href="https://console.cloud.google.com/auth/overview">Google Auth Platform</A> → <strong>Comenzar</strong>. Nombre <em>FullClips</em>, tu correo de soporte, Público <strong>Externo</strong>, tu correo de contacto, acepta y pulsa <strong>Crear</strong>.</li>
    <li>Ve a <strong>Público</strong> → <strong>Usuarios de prueba</strong> → <strong>Agregar usuarios</strong> y añade <strong>el correo del canal</strong>. Sin esto, Google dirá «Acceso bloqueado».</li>
    <li>Ve a <A href="https://console.cloud.google.com/auth/clients">Clientes</A> → <strong>Crear cliente</strong> → <strong>App de escritorio</strong> → <strong>Crear</strong> → <strong>Descargar JSON</strong>.</li>
   </ol>
   <p>Las apps externas en prueba piden volver a conectar cada 7 días.</p>
  </details></>},
 {id:'api',label:'Activar API',link:{label:'Abrir YouTube Data API v3',href:API},body:<>
  <p>Tu nuevo proyecto debe tener permiso para comunicarse con YouTube.</p>
  <ol>
   <li>Abre la página de la API con el botón de abajo.</li>
   <li>Arriba en la página, comprueba que esté seleccionado <strong>tu proyecto</strong> (por ejemplo <em>personal-mode-app</em>). Si no, haz clic en el nombre del proyecto y elígelo.</li>
   <li>Haz clic en <strong>Habilitar</strong>. Si ves <strong>Administrar</strong>, ya está activa. Espera un minuto antes de conectar.</li>
  </ol></>},
 {id:'json',label:'Agregar JSON',body:<>
  <p>Ahora entrega el archivo a FullClips usando el cuadro debajo de esta guía.</p>
  <ol>
   <li>Haz clic en <strong>Elegir archivo JSON</strong> y selecciona el archivo <code>client_secret_….json</code> de Descargas (o ábrelo con el Bloc de notas y pega todo su contenido en el cuadro).</li>
   <li>Haz clic en <strong>Guardar credenciales</strong>. Solo se guarda en este equipo.</li>
  </ol></>},
 {id:'connect',label:'Conectar',body:<>
  <ol>
   <li>Cierra esta ventana y haz clic en <strong>Conectar YouTube</strong>. Se abrirá una pestaña de Google.</li>
   <li>Elige <strong>la cuenta de Google del canal</strong>. Si administras varios canales, elige el correcto.</li>
   <li>En la pantalla de permisos, <strong>marca todas las casillas</strong> y haz clic en <strong>Continuar</strong>.</li>
   <li>La pestaña mostrará <strong>YouTube conectado</strong>. Ciérrala; FullClips mostrará el nombre de tu canal.</li>
  </ol>
  <p className="yt-tip">Solo app clásica (Externa): Google dirá primero <em>«Google no verificó esta app»</em>. Haz clic en <strong>Configuración avanzada</strong> → <strong>Ir a FullClips (no seguro)</strong>. Es tu propia app, no hay problema.</p>
  <p className="yt-tip">Los proyectos nuevos de Google solo pueden subir videos <strong>privados</strong> hasta que YouTube los audite. FullClips sube en privado por defecto; cámbialo a público en YouTube Studio cuando quieras.</p></>},
];

/** Mensajes de error comunes con su solución. */
const PROBLEMS:[string,React.ReactNode][]=[
 ['«Acceso bloqueado: … no completó el proceso de verificación de Google» (Error 403: access_denied)',<>Iniciaste sesión con una cuenta no permitida. Con página Personal: usa la cuenta que creó la app. Con la forma clásica: agrega ese correo exacto en <strong>Público → Usuarios de prueba</strong>.</>],
 ['«client_user_mismatch» o «Esta app solo puede usarla su propietario»',<>Elegiste otra cuenta de Google al iniciar sesión. Haz clic en <strong>Conectar YouTube</strong> otra vez y elige la cuenta del paso 2.</>],
 ['«Error 400: redirect_uri_mismatch» o «Ese JSON corresponde a una aplicación web»',<>El cliente es del tipo incorrecto. Crea uno nuevo con tipo <strong>App de escritorio (Desktop app)</strong>, descarga su JSON y guárdalo de nuevo.</>],
 ['«YouTube Data API v3 está desactivada» / «no se ha usado en el proyecto»',<>Haz el paso 3 en el <strong>mismo proyecto</strong> de tu cliente, espera dos minutos y vuelve a conectar.</>],
 ['«El JSON no tiene client secret» o «invalid_client»',<>El secreto solo se muestra al crear el cliente. Abre <A href="https://console.cloud.google.com/auth/clients">Clientes</A>, entra a tu cliente, haz clic en <strong>Agregar secreto</strong>, descarga de nuevo el JSON y guárdalo.</>],
 ['«FullClips no recibió permiso para subir»',<>Quedó alguna casilla de permisos sin marcar. Haz clic en <strong>Desconectar</strong>, luego <strong>Conectar YouTube</strong> y marca todas las casillas.</>],
 ['«Esta cuenta de Google aún no tiene canal de YouTube»',<>Crea el canal en youtube.com (foto de perfil → <strong>Crear un canal</strong>), o conecta con la cuenta dueña del canal.</>],
 ['Funcionó, pero una semana después fallan las subidas («invalid_grant»)',<>Las apps Externas en prueba caducan cada 7 días. Haz clic en <strong>Desconectar</strong> y <strong>Conectar YouTube</strong> otra vez, o reházla con la página Personal para evitarlo.</>],
 ['Las subidas quedan en privado',<>Es normal en proyectos nuevos de Google hasta que YouTube los audita. Haz público el video en YouTube Studio o solicita la auditoría de YouTube API.</>],
 ['«Se agotó la cuota gratuita diaria de YouTube»',<>La cuota gratuita de Google es de unas 6 subidas al día por proyecto. Se reinicia a medianoche (hora del Pacífico).</>],
];

export default function YouTubeSetupGuide({connected,configured=false}:{connected:boolean;configured?:boolean}){
 const done=(id:string)=>id==='json'?configured||connected:id==='connect'?connected:false;
 const first=connected?steps.length-1:configured?steps.findIndex(s=>s.id==='connect'):0;
 const [selected,setSelected]=useState(first);
 useEffect(()=>setSelected(first),[first]);
 const step=steps[selected];
 return <div className="youtube-guide">
  <ol className="youtube-guide-steps" aria-label="Pasos de configuración de YouTube">
   {steps.map(({id,label},index)=><li key={id}><button type="button" aria-current={selected===index?'step':undefined} className={done(id)?'done':''} onClick={()=>setSelected(index)}>
    <span className="yt-num">{done(id)?<Check size={13}/>:index+1}</span>{label}
   </button></li>)}
  </ol>
  <div className="youtube-guide-panel" aria-live="polite">
   <h3>Paso {selected+1} de {steps.length}: {step.label}</h3>
   {connected&&step.id==='connect'?<p className="yt-ok"><Check size={16}/>Tu canal está conectado. Para usar otro cliente de Google, pulsa primero Desconectar y abre de nuevo esta guía.</p>:step.body}
   {step.link&&<a className="yt-link" href={step.link.href} target="_blank" rel="noreferrer">{step.link.label}<ExternalLink size={14}/></a>}
   <div className="youtube-guide-nav">{selected>0?<button type="button" className="text-button" onClick={()=>setSelected(selected-1)}>← Atrás</button>:<span/>}{selected<steps.length-1&&<button type="button" className="text-button" onClick={()=>setSelected(selected+1)}>Listo, siguiente paso <ChevronRight size={14}/></button>}</div>
  </div>
  <details className="yt-problems">
   <summary><TriangleAlert size={15}/>¿Atascado? Soluciones a errores comunes</summary>
   <dl>{PROBLEMS.map(([q,a])=><div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
   <p>¿Sigues con problemas? La <A href={FULL_GUIDE}>guía completa en GitHub</A> tiene más detalles.</p>
  </details>
 </div>;
}
