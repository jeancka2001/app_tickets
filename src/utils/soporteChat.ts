import axios from 'axios';
import { MS_LOGIN_AUTH_HEADERS } from './msLoginAuth';

/* Chat de soporte: el mismo de la página (MS-LOGIN-BOLETERIA, controller/Soporte.controller.js). Cada conversación se lee y se
   escribe con su clave secreta (token). Los chats abiertos en la página o por el equipo se traen con /chat/pendientes. */

const BASE = 'https://api.t-ickets.com/ms_login/api/v1/soporte/chat';
const cfg = (timeout = 20000) => ({ headers: { ...MS_LOGIN_AUTH_HEADERS, 'Content-Type': 'application/json' }, timeout });

export const MAX_ABIERTOS = 5;
export const AVISO_PACIENCIA = 'La lectura y respuesta de tu chat dependen de la disponibilidad del personal. Ten paciencia: te contestamos en cuanto nos sea posible.';
export const WHATSAPP = 'https://api.whatsapp.com/send?phone=593980009000&text=Necesito%20ayuda%20con%20mi%20compra%20(vengo%20desde%20la%20app).';
export const CATEGORIAS: [string, string][] = [['pago', 'Pago o compra'], ['boletos', 'Boletos / entradas'], ['evento', 'Un evento'], ['otro', 'Otro tema']];

export interface Sesion { cedula: string; nombre: string; email: string; telefono: string }
export interface ChatGuardado { id: number; codigo: string; token: string; cedula: string; visto: number }
export interface ResumenChat {
  id: number; valido: boolean; estado: string; estado_texto: string; categoria: string; operador: string;
  ultimo_texto: string; ultimo_de: 'cliente' | 'equipo'; ultimo_en: string; ultimo_equipo_id: number;
}
export interface Mensaje { id: number | string; de: 'cliente' | 'equipo'; autor?: string; texto: string; imagen?: string | null; creado_en: string; pendiente?: boolean }
export interface Ticket { codigo: string; estado: string; estado_texto: string; operador: string }

export const sesionActual = (): Sesion | null => {
  try {
    const u = JSON.parse(localStorage.getItem('userData') || 'null');
    if (!u?.cedula) return null;
    return { cedula: String(u.cedula), nombre: u.nombreCompleto || '', email: u.email || '', telefono: String(u.movil || '').replace(/\D/g, '') };
  } catch { return null; }
};

/* ── API ── */
export const chatIniciar = async (d: { cedula: string; nombre: string; email: string; telefono: string; categoria: string; mensaje: string }) =>
  (await axios.post(`${BASE}/iniciar`, d, cfg())).data;
export const chatMensajes = async (id: number, token: string, despues = 0) =>
  (await axios.post(`${BASE}/mensajes`, { id, token, ...(despues ? { despues } : {}) }, cfg(15000))).data;
export const chatEnviar = async (id: number, token: string, texto: string, imagen?: string) =>
  (await axios.post(`${BASE}/enviar`, { id, token, texto, ...(imagen ? { imagen } : {}) }, cfg())).data;
export const chatResumen = async (chats: ChatGuardado[]) =>
  (await axios.post(`${BASE}/resumen`, { chats: chats.map((c) => ({ id: c.id, token: c.token })) }, cfg(15000))).data;
export const chatPendientes = async (s: Sesion) =>
  (await axios.post(`${BASE}/pendientes`, { cedula: s.cedula, email: s.email, telefono: s.telefono }, cfg(15000))).data;

export const mensajeError = (err: unknown, porDefecto: string): string => {
  const e = err as { response?: { data?: { message?: string } } };
  if (!e?.response) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
  return e.response.data?.message || porDefecto;
};
export const estadoHttp = (err: unknown): number => (err as { response?: { status?: number } })?.response?.status || 0;

/* ── Chats guardados en el teléfono (separados por cuenta) ── */
const CLAVE = 'tickets_soporte_chats';
const leerTodos = (): ChatGuardado[] => {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) || '[]');
    return Array.isArray(g) ? g.filter((c) => c && c.id && c.token) : [];
  } catch { return []; }
};
const escribir = (l: ChatGuardado[]) => { try { localStorage.setItem(CLAVE, JSON.stringify(l.slice(0, 40))); } catch { /* sin almacenamiento */ } };

export const leerChats = (cedula: string): ChatGuardado[] => leerTodos().filter((c) => c.cedula === cedula);
export const guardarChat = (c: { id: number; codigo: string; token: string }, cedula: string) =>
  escribir([{ id: c.id, codigo: c.codigo, token: c.token, cedula, visto: 0 }, ...leerTodos().filter((x) => x.id !== c.id)]);
export const olvidarChat = (id: number) => escribir(leerTodos().filter((c) => c.id !== id));
export const marcarVisto = (id: number, visto: number): boolean => {
  const todos = leerTodos();
  const c = todos.find((x) => x.id === id);
  if (!c || c.visto >= visto) return false;
  c.visto = visto;
  escribir(todos);
  return true;
};

export const terminado = (estado?: string) => estado === 'Resuelto' || estado === 'Cerrado';
export const sinLeer = (c: ChatGuardado, r?: ResumenChat) => !!r && r.ultimo_equipo_id > (c.visto || 0);

/* ── Novedades ── un mensaje del equipo sin leer y reciente (p. ej. el aviso de pago aprobado o de devolución, que llega ya resuelto) */
const DIAS_AVISO = 7;
export const esNovedad = (c: ChatGuardado, r?: ResumenChat) => sinLeer(c, r) && Date.now() - new Date(r!.ultimo_en).getTime() < DIAS_AVISO * 86400000;

// Devuelve las novedades que todavía no se notificaron y las marca como notificadas (una notificación por mensaje)
const CLAVE_AVISADO = 'tickets_soporte_avisado';
export const porNotificar = (chats: ChatGuardado[], resumen: Record<number, ResumenChat>) => {
  let hechos: Record<string, number> = {};
  try { hechos = JSON.parse(localStorage.getItem(CLAVE_AVISADO) || '{}') || {}; } catch { /* se empieza de cero */ }
  const nuevos = chats.filter((c) => esNovedad(c, resumen[c.id]) && resumen[c.id].ultimo_equipo_id > (hechos[c.id] || 0));
  nuevos.forEach((c) => { hechos[c.id] = resumen[c.id].ultimo_equipo_id; });
  if (nuevos.length) { try { localStorage.setItem(CLAVE_AVISADO, JSON.stringify(hechos)); } catch { /* sin almacenamiento */ } }
  return nuevos.map((c) => ({ id: c.id, texto: resumen[c.id].ultimo_texto }));
};

/* ── Fechas (hora de Ecuador) ── */
const ZONA = 'America/Guayaquil';
const fecha = (v: string) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d; };
export const hora = (v: string) => fecha(v)?.toLocaleTimeString('es-EC', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false }) ?? '';
export const claveDia = (v: string) => fecha(v)?.toLocaleDateString('en-CA', { timeZone: ZONA }) ?? '';
export const dia = (v: string) => {
  const t = fecha(v)?.toLocaleDateString('es-EC', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' }) ?? '';
  return t.charAt(0).toUpperCase() + t.slice(1);
};
export const cuando = (v: string) =>
  claveDia(v) === claveDia(new Date().toISOString()) ? hora(v) : fecha(v)?.toLocaleDateString('es-EC', { timeZone: ZONA, day: 'numeric', month: 'short' }) ?? '';

/* ── Enlaces dentro de un mensaje ──
   Los avisos de pago aprobado traen el link de la compra y el de elegir asientos: dentro de la app se abren en su pantalla. */
export const partesConEnlaces = (texto: string): string[] => String(texto || '').split(/(https:\/\/[^\s]+)/g).filter(Boolean);
export const rutaEnApp = (url: string): string | null => {
  try {
    const u = new URL(url);
    if (!/(^|\.)(t-ickets\.com|tickets\.com\.ec)$/i.test(u.hostname)) return null;
    const a = u.pathname.match(/^\/asignar-asiento\/([^/]+)\/([^/]+)/i);
    if (a) return `/asignar-asiento/${a[1]}/${a[2]}`;
    if (u.searchParams.get('compra')) return '/dashboard/compras';
    return null;
  } catch { return null; }
};

/* ── Imágenes ── mismo servidor de los comprobantes; se reducen antes de subirlas */
const reducir = async (archivo: File, maxAncho = 1600): Promise<Blob> => {
  try {
    const img = await createImageBitmap(archivo);
    const escala = Math.min(1, maxAncho / Math.max(img.width, img.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.width * escala);
    lienzo.height = Math.round(img.height * escala);
    lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.82));
    return blob && blob.size < archivo.size ? blob : archivo;
  } catch { return archivo; }
};
export const subirImagenChat = async (archivo: File): Promise<string | null> => {
  try {
    const form = new FormData();
    form.append('file', await reducir(archivo), `chat_${Date.now()}.jpg`);
    const { data } = await axios.post('https://codigomarret.online/upload/api/img', form, { timeout: 60000 });
    return data?.success ? data.url || null : null;
  } catch { return null; }
};
