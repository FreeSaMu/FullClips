// Plain-language explanations for what Google says during YouTube setup and uploads. Each names the cause and the fix
// as the user sees it (docs/YOUTUBE-SETUP.md has the same list with more detail).

export const SETUP_GUIDE='https://github.com/FreeSaMu/FullClips/blob/main/docs/YOUTUBE-SETUP.md';

const FIXES={
 // OAuth (sign-in) errors
 access_denied:'Google rechazó el inicio de sesión. O pulsaste Cancelar, o esta cuenta de Google no tiene permiso para usar tu app. Crea la app con la página Personal de Google iniciando sesión con la cuenta del canal, o si es Externa añade ese correo en Público → Usuarios de prueba. Luego pulsa Conectar YouTube de nuevo.',
 client_user_mismatch:'Iniciaste sesión con una cuenta de Google distinta a la que creó la app. Una app Personal solo funciona con la cuenta que la creó. Pulsa Conectar YouTube de nuevo y elige esa cuenta.',
 admin_policy_enforced:'Tu administrador de Google Workspace bloquea esta app. Pídele que la permita o usa una cuenta personal dueña del canal.',
 org_internal:'Esta app está configurada como Interna, así que solo pueden entrar cuentas de su organización. Crea una app nueva con la página Personal.',
 invalid_client:'Google no reconoce los datos guardados de la app. El cliente fue eliminado o cambió su secreto. Descarga un JSON nuevo (Google Auth Platform → Clientes), guárdalo en FullClips y conecta de nuevo.',
 deleted_client:'El cliente de Google en tu JSON fue eliminado. Crea un cliente nuevo de tipo Aplicación de escritorio, descarga su JSON, guárdalo en FullClips y conecta de nuevo.',
 unauthorized_client:'Este cliente no puede usarse para este inicio de sesión. Asegúrate de que sea de tipo Aplicación de escritorio y vuelve a descargar su JSON.',
 invalid_grant:'Google cerró el acceso de FullClips (caducó o se revocó el acceso, o cambió la contraseña). Las apps Externas en prueba caducan cada 7 días. Pulsa Desconectar y luego Conectar YouTube de nuevo.',
 redirect_uri_mismatch:'El JSON corresponde a un cliente de Aplicación web. Crea un cliente de tipo “Aplicación de escritorio”, descarga su JSON y guárdalo en FullClips.',
 // YouTube Data API errors
 accessNotConfigured:'YouTube Data API v3 está desactivada en tu proyecto de Google Cloud. Abre la página de la API, verifica que tu proyecto esté seleccionado arriba, pulsa Habilitar, espera dos minutos e inténtalo de nuevo.',
 SERVICE_DISABLED:'YouTube Data API v3 está desactivada en tu proyecto de Google Cloud. Abre la página de la API, verifica que tu proyecto esté seleccionado arriba, pulsa Habilitar, espera dos minutos e inténtalo de nuevo.',
 insufficientPermissions:'FullClips no recibió permiso para subir videos. Pulsa Desconectar, luego Conectar YouTube y marca todas las casillas en la pantalla de permisos de Google.',
 ACCESS_TOKEN_SCOPE_INSUFFICIENT:'FullClips no recibió permiso para subir videos. Pulsa Desconectar, luego Conectar YouTube y marca todas las casillas en la pantalla de permisos de Google.',
 youtubeSignupRequired:'Esta cuenta de Google aún no tiene canal de YouTube. Crea uno en youtube.com (foto de perfil → Crear canal) y vuelve a conectar.',
 quotaExceeded:'Tu proyecto de Google agotó la cuota gratuita diaria de YouTube (unas 6 subidas al día). Podrás subir de nuevo tras la medianoche (hora del Pacífico).',
 dailyLimitExceeded:'Tu proyecto de Google agotó la cuota gratuita diaria de YouTube (unas 6 subidas al día). Podrás subir de nuevo tras la medianoche (hora del Pacífico).',
 uploadLimitExceeded:'Se alcanzó el límite diario de subidas de YouTube para este canal. Inténtalo en 24 horas; verificar tu teléfono en YouTube Studio amplía el límite.',
 forbidden:'YouTube rechazó la solicitud para este canal. Comprueba que la cuenta conectada sea propietaria o administradora del canal.',
};
/** The explanation for a Google error code, or null. */
export const googleFix=code=>FIXES[String(code||'')]||null;

/** Reads a Google API error response and explains it ("reason" for YouTube errors, "error" for OAuth ones). */
export async function googleApiError(response,fallback){
 let data={};try{data=await response.json();}catch{/* not JSON */}
 const e=data?.error,reasons=[e?.errors?.[0]?.reason,e?.status,...(e?.details||[]).map(d=>d?.reason),typeof e==='string'?e:null].filter(Boolean);
 const fix=reasons.map(googleFix).find(Boolean);
 return new Error(fix||`${fallback} (${reasons[0]||`HTTP ${response.status}`}). Consulta la guía de YouTube: ${SETUP_GUIDE}`);
}

/** Checks a pasted or chosen client JSON before saving, with a message for each usual mistake. */
export function clientFromJson(input){
 if(!input||typeof input!=='object')throw new Error('Ese archivo no es un JSON de cliente de Google. Descárgalo desde Google Auth Platform → Clientes (botón Descargar JSON).');
 if(input.type==='service_account')throw new Error('Esa es una clave de cuenta de servicio, no un cliente OAuth. Crea un cliente de tipo “Aplicación de escritorio” y descarga su JSON.');
 if(input.web)throw new Error('Ese JSON es para un cliente “Aplicación web”. Crea un cliente de tipo “Aplicación de escritorio” y descarga ese JSON.');
 const data=input.installed;
 if(!data)throw new Error('Ese JSON no corresponde a un cliente de Aplicación de escritorio. Crea uno de tipo “Aplicación de escritorio” y descarga su JSON.');
 if(typeof data.client_id!=='string'||!data.client_id.endsWith('.apps.googleusercontent.com'))throw new Error('El JSON no tiene un client ID válido. Descárgalo de nuevo desde Google Auth Platform → Clientes.');
 if(typeof data.client_secret!=='string'||!data.client_secret)throw new Error('El JSON no tiene client secret. Google solo lo muestra una vez: abre el cliente, pulsa Añadir secreto y descarga el JSON de nuevo.');
 return {client_id:data.client_id,client_secret:data.client_secret};
}
