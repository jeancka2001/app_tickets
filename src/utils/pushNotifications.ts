import { PushNotifications, type PushNotificationSchema } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import axios from 'axios';
import { MS_LOGIN_AUTH_HEADERS } from './msLoginAuth';
import { sesionActual } from './soporteChat';

const URL_PUSH = 'https://api.t-ickets.com/ms_login/api/v1/push';
const cfg = () => ({ headers: { ...MS_LOGIN_AUTH_HEADERS, 'Content-Type': 'application/json' }, timeout: 15000 });

/* Avisos que usa el resto de la app (ChatsContext) */
export const EVENTO_PUSH_CHAT = 'tk-push-chat';       // llegó una respuesta con la app abierta
export const EVENTO_ABRIR_CHAT = 'tk-abrir-chat';     // el cliente tocó la notificación
export const CLAVE_ABRIR_CHAT = 'tk_push_chat';       // chat por abrir (si la app arrancó al tocar el aviso)

/* Último token de FCM y último error de registro, para el diagnóstico de
   Perfil (copiar el token y mandar "Enviar mensaje de prueba" desde la
   Consola de Firebase solo a este teléfono). No es dato sensible. */
const KEY_TOKEN = 'fcmToken';
const KEY_ERROR = 'fcmError';

let escuchando = false;

/* Cuando la notificación push llega con la app ABIERTA, Android no la muestra
   solo por sí mismo (eso solo pasa en 2do plano/cerrada) — hay que mostrarla
   nosotros a mano con una notificación local idéntica. */
const mostrarComoLocal = async (notification: PushNotificationSchema): Promise<void> => {
  try {
    const permiso = await LocalNotifications.checkPermissions();
    if (permiso.display !== 'granted') {
      const pedido = await LocalNotifications.requestPermissions();
      if (pedido.display !== 'granted') return;
    }

    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 2147483647),
          title: notification.title || 'T-ickets',
          body: notification.body || '',
        },
      ],
    });
  } catch (e) {
    console.warn('[push] no se pudo mostrar la notificación en primer plano', e);
  }
};

const tokenGuardado = (): string | null => {
  try { return localStorage.getItem(KEY_TOKEN); } catch { return null; }
};

/* Liga este teléfono a la cuenta del cliente en el servidor, para poder avisarle cuando soporte le responda con la app
   cerrada. El servidor comprueba la cédula con el correo o el celular de la cuenta. */
export const registrarDispositivo = async (): Promise<void> => {
  const token = tokenGuardado();
  const s = sesionActual();
  if (!token || !s) return;
  try {
    await axios.post(`${URL_PUSH}/dispositivo`, { token, app: 'clientes', cedula: s.cedula, email: s.email, telefono: s.telefono }, cfg());
  } catch { /* sin conexión: se reintenta al abrir la app o el chat */ }
};

/* Al cerrar sesión este teléfono deja de recibir los avisos de esa cuenta */
export const bajaDispositivo = async (): Promise<void> => {
  const token = tokenGuardado();
  if (!token) return;
  try { await axios.post(`${URL_PUSH}/dispositivo/baja`, { token }, cfg()); } catch { /* sin conexión */ }
};

/* Los listeners van ANTES de register(): el token puede llegar apenas
   se registra y, si nadie escucha todavía, se pierde. */
const escuchar = async (): Promise<void> => {
  if (escuchando) return;
  escuchando = true;

  await PushNotifications.addListener('registration', (token) => {
    try { localStorage.setItem(KEY_TOKEN, token.value); } catch { /* sin storage */ }
    registrarDispositivo();
  });

  await PushNotifications.addListener('registrationError', (error) => {
    console.warn('[push] error al registrar el dispositivo', error);
    try { localStorage.setItem(KEY_ERROR, JSON.stringify(error)); } catch { /* sin storage */ }
  });

  await PushNotifications.addListener('pushNotificationReceived', (notification) => {
    // Las del chat las muestra ChatsContext (con "Ver"), para no avisar dos veces
    if (notification.data?.tipo === 'chat') { window.dispatchEvent(new CustomEvent(EVENTO_PUSH_CHAT)); return; }
    mostrarComoLocal(notification);
  });

  await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    const data = action.notification.data;
    if (data?.tipo !== 'chat' || !data.chat) return;
    try { sessionStorage.setItem(CLAVE_ABRIR_CHAT, String(data.chat)); } catch { /* sin storage */ }
    window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_CHAT));
  });
};

export type EstadoAvisos = 'activo' | 'preguntar' | 'bloqueado' | 'no';

export const estadoAvisos = async (): Promise<EstadoAvisos> => {
  if (!Capacitor.isNativePlatform()) return 'no';
  try {
    const { receive } = await PushNotifications.checkPermissions();
    if (receive === 'granted') return 'activo';
    return receive === 'denied' ? 'bloqueado' : 'preguntar';
  } catch {
    return 'no';
  }
};

/* Pide permiso de notificaciones (si todavía se puede), registra el teléfono en
   Firebase Cloud Messaging y lo liga a la cuenta. Se puede llamar las veces que haga falta. */
export const inicializarNotificaciones = async (): Promise<EstadoAvisos> => {
  try {
    let estado = await PushNotifications.checkPermissions();

    if (estado.receive === 'prompt' || estado.receive === 'prompt-with-rationale') {
      estado = await PushNotifications.requestPermissions();
    }

    if (estado.receive !== 'granted') return estado.receive === 'denied' ? 'bloqueado' : 'preguntar';

    await escuchar();
    await PushNotifications.register();
    await registrarDispositivo();
    return 'activo';
  } catch (e) {
    console.warn('[push] no se pudo inicializar notificaciones', e);
    return 'no';
  }
};

export interface DiagnosticoNotificaciones {
  permiso: string;
  token: string | null;
  error: string | null;
}

export const diagnosticoNotificaciones = async (): Promise<DiagnosticoNotificaciones> => {
  let permiso = 'desconocido';
  try { permiso = (await PushNotifications.checkPermissions()).receive; } catch { permiso = 'no disponible (solo en la app instalada)'; }
  let token: string | null = null;
  let error: string | null = null;
  try { token = localStorage.getItem(KEY_TOKEN); error = localStorage.getItem(KEY_ERROR); } catch { /* sin storage */ }
  return { permiso, token, error };
};
