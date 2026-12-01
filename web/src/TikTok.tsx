import {useEffect,useRef,useState} from 'react';
import {Copy,ExternalLink,Loader2,Settings2,Upload,X} from 'lucide-react';

type Connection={configured:boolean;connected:boolean;displayName:string;accountId:string|null};
type Draft={caption:string;state:string;error?:string;checkable:boolean;resumable?:boolean;videoError?:string};
type CalendarPost={id:string;metadata:{title:string}};
const states:Record<string,string>={
 draft:'Listo para preparar',processing:'TikTok está procesando el video',
 inbox:'Entregado a la bandeja de TikTok',published:'Publicado en TikTok',failed:'Falló la subida a TikTok',
};

async function request<T>(url:string,method='GET',body?:unknown):Promise<T>{
 const response=await fetch(url,{method,cache:'no-store',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await response.json().catch(()=>null);
 if(!data)throw new Error('Reinicia FullClips para cargar las rutas de TikTok.');
 if(!response.ok)throw new Error(data.error||'Falló la solicitud a TikTok.');
 return data;
}
const status=()=>request<Connection>('/api/tiktok/status');
const message=(error:unknown)=>error instanceof Error?error.message:'Falló la solicitud a TikTok.';

export function TikTokConnection(){
 const dialog=useRef<HTMLDialogElement>(null),connectWindow=useRef<Window|null>(null);
 const [connection,setConnection]=useState<Connection|null>(null);
 const [clientKey,setClientKey]=useState(''),[clientSecret,setClientSecret]=useState('');
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[setupOpen,setSetupOpen]=useState(false);
 useEffect(()=>{
  status().then(setConnection).catch(e=>setError(message(e)));
  const timer=setInterval(()=>{
   if(connectWindow.current)status().then(next=>{
    setConnection(next);
    if(next.connected||connectWindow.current?.closed)connectWindow.current=null;
   }).catch(()=>{});
  },3000);
  return()=>clearInterval(timer);
 },[]);

 async function save(){
  setBusy('save');setError('');
  try{
   setConnection(await request<Connection>('/api/tiktok/configure','POST',{clientKey,clientSecret}));
   dialog.current?.close();
  }catch(e){setError(message(e));}
  finally{setBusy('');}
 }
 async function connect(){
  const popup=window.open('','openclip-tiktok','width=620,height=760');
  setBusy('connect');setError('');
  try{
   const data=await request<{url:string}>('/api/tiktok/connect','POST');
   if(popup){connectWindow.current=popup;popup.location.href=data.url;}
   else window.location.href=data.url;
  }catch(e){popup?.close();setError(message(e));}
  finally{setBusy('');}
 }
 async function disconnect(){
  setBusy('disconnect');setError('');
  try{setConnection(await request<Connection>('/api/tiktok/disconnect','POST'));}
  catch(e){setError(message(e));}
  finally{setBusy('');}
 }
 return <>
  <section className="youtube-connection">
   <div><h2>Cuenta de TikTok</h2><p>{connection?.connected?`Conectado a ${connection.displayName}`:'Envía videos verticales del calendario a la bandeja de TikTok para revisarlos.'}</p>
    {error&&!setupOpen&&<p role="alert" className="trim-warning">{error}</p>}
   </div>
   <div className="connection-actions">
    <button type="button" className="secondary" disabled={!connection||(!!busy&&busy!=='save')} aria-haspopup="dialog" onClick={()=>{setError('');setSetupOpen(true);dialog.current?.showModal();}}><Settings2 size={15}/>Configurar TikTok</button>
    {connection?.connected?<button type="button" className="secondary" disabled={!!busy} onClick={disconnect}>Desconectar TikTok</button>:
     <button type="button" className="primary" disabled={!connection?.configured||!!busy} onClick={connect}>Conectar TikTok<ExternalLink size={15}/></button>}
   </div>
  </section>
  <dialog ref={dialog} className="youtube-setup-dialog tiktok-setup-dialog" aria-labelledby="tiktok-setup-title" onCancel={e=>{if(busy)e.preventDefault();}} onClose={()=>{setClientKey('');setClientSecret('');setError('');setSetupOpen(false);}}>
   <h2 id="tiktok-setup-title"><Settings2 size={20}/>Configurar acceso a TikTok</h2>
   <ol>
    <li>En <a href="https://developers.tiktok.com/apps/" target="_blank" rel="noreferrer">TikTok for Developers</a>, registra una aplicación Desktop y añade Login Kit y Content Posting API.</li>
    <li>Registra esta URI de redirección en Desktop Login Kit. Solicita los permisos <code>user.info.basic</code> y <code>video.upload</code>.</li>
   </ol>
   <code className="tiktok-redirect">{location.origin}/api/tiktok/callback</code>
   {connection?.connected?<><p>Desconecta TikTok antes de cambiar las credenciales de la app.</p><footer><button type="button" className="secondary" onClick={()=>dialog.current?.close()}>Cerrar</button></footer></>:
    <form onSubmit={e=>{e.preventDefault();void save();}} autoComplete="off">
     <label>Client key<input value={clientKey} disabled={!!busy} onChange={e=>setClientKey(e.target.value)} autoComplete="off" maxLength={256}/></label>
     <label>Client secret<input type="password" value={clientSecret} disabled={!!busy} onChange={e=>setClientSecret(e.target.value)} autoComplete="new-password" maxLength={256}/></label>
     <p>Cuando TikTok apruebe el permiso de subida de video, guarda las credenciales y pulsa Conectar TikTok.</p>
     {error&&<p role="alert" className="trim-warning">{error}</p>}
     <footer><button type="button" className="secondary" disabled={!!busy} onClick={()=>dialog.current?.close()}>Cancelar</button><button type="submit" className="primary" disabled={!!busy||!clientKey.trim()||!clientSecret.trim()}>Guardar credenciales</button></footer>
    </form>}
  </dialog>
 </>;
}

export function TikTokPost({post,onClose,onConnect}:{post:CalendarPost;onClose:()=>void;onConnect:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),endpoint=`/api/posting/${post.id}/tiktok`;
 const [connection,setConnection]=useState<Connection|null>(null),[draft,setDraft]=useState<Draft|null>(null);
 const [caption,setCaption]=useState(''),[consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const dirty=!!draft&&caption!==draft.caption;
 useEffect(()=>{
  dialog.current?.showModal();
  Promise.all([request<Draft>(endpoint),status()]).then(([post,account])=>{
   setDraft(post);setCaption(post.caption);setConnection(account);
  }).catch(e=>setError(message(e)));
 },[endpoint]);
 async function run(action:'save'|'send'|'check'){
  setBusy(action);setError('');setNotice('');
  try{
   if(action==='save'||(action==='send'&&dirty)){
    const saved=await request<Draft>(endpoint,'PUT',{caption});
    setDraft(old=>({...old,...saved}));
    if(action==='save')setNotice('Descripción de TikTok guardada.');
   }
   if(action==='send'||action==='check'){
    const result=await request<Draft>(action==='check'?`${endpoint}/check`:endpoint,'POST',{consent,accountId:connection?.accountId});
    setDraft(old=>({...old,...result}));
    if(action==='send')setConsent(false);
   }
  }catch(e){
   setError(message(e));
   if(action==='send')request<Draft>(endpoint).then(setDraft).catch(()=>{});
  }finally{setBusy('');}
 }
 const canSend=draft&&(draft.state==='draft'||draft.state==='failed'||draft.resumable)&&!draft.videoError;
 return <dialog ref={dialog} className="post-editor tiktok-post-dialog" aria-labelledby="tiktok-post-title" onClose={onClose} onCancel={e=>{if(busy)e.preventDefault();}}>
  <header><div><h2 id="tiktok-post-title">Enviar a TikTok</h2><p className="muted">{post.metadata.title}</p></div><button type="button" className="icon-button" aria-label="Cerrar" disabled={!!busy} onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
  <div className="post-editor-body">
   <div className="post-editor-media"><video controls preload="metadata" src={`${endpoint}/video`}/></div>
   <div className="post-editor-fields">
    {connection?.connected?<p>Enviar a <strong>{connection.displayName}</strong> para revisar.</p>:connection&&<p>TikTok no está conectado. <button type="button" className="text-button" onClick={()=>{dialog.current?.close();onConnect();}}>Conectar en Automatización</button></p>}
    {draft&&<>
     <label>Descripción y hashtags de TikTok <span className="counter">{caption.length}/2200</span><textarea rows={6} value={caption} maxLength={2200} disabled={!!busy} onChange={e=>{setCaption(e.target.value);setNotice('');}}/></label>
     <button type="button" className="secondary tiktok-copy" disabled={!caption.trim()} onClick={()=>navigator.clipboard.writeText(caption).then(()=>setNotice('Descripción de TikTok copiada.')).catch(()=>setError('Selecciona el campo de descripción y cópialo manualmente.'))}><Copy size={15}/>Copiar descripción</button>
     <p className="muted">La bandeja de entrada de TikTok recibe el video. Pega esta descripción en TikTok antes de publicar.</p>
     <p role="status">{states[draft.state]||draft.state}{draft.state==='inbox'?' · Abre la notificación en la bandeja de TikTok para terminar.':''}</p>
     {draft.videoError&&<p className="trim-warning">{draft.videoError}</p>}
     {draft.error&&<p className="trim-warning">{draft.error}</p>}
     {canSend&&connection?.connected&&<label className="tiktok-consent"><input type="checkbox" checked={consent} disabled={!!busy} onChange={e=>setConsent(e.target.checked)}/>Quiero enviar este video a la bandeja de TikTok.</label>}
    </>}
    {notice&&<p role="status">{notice}</p>}
    {error&&<p role="alert" className="trim-warning">{error}</p>}
   </div>
  </div>
  {draft&&<footer>
   {draft?.checkable&&connection?.connected&&<button type="button" className="secondary" disabled={!!busy} onClick={()=>run('check')}>Comprobar estado en TikTok</button>}
   <button type="button" className="secondary" disabled={!dirty||!!busy} onClick={()=>run('save')}>Guardar descripción</button>
   {canSend&&<button type="button" className="primary" disabled={!connection?.connected||!consent||!!busy} onClick={()=>run('send')}>{busy==='send'?<Loader2 size={16} className="spin"/>:<Upload size={16}/>} {draft.resumable?'Reanudar subida a TikTok':'Enviar a bandeja de TikTok'}</button>}
  </footer>}
 </dialog>;
}
