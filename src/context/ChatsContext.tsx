import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import { IonToast } from '@ionic/react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  chatPendientes, chatResumen, guardarChat, leerChats, olvidarChat, porNotificar, sesionActual, sinLeer,
  type ChatGuardado, type ResumenChat,
} from '../utils/soporteChat';
import { CLAVE_ABRIR_CHAT, EVENTO_ABRIR_CHAT, EVENTO_PUSH_CHAT, registrarDispositivo } from '../utils/pushNotifications';

/* Lista de chats del cliente, compartida por la pestaña Soporte (y su contador) y la conversación. Se actualiza sola mientras
   la app está a la vista: el resumen cada 30 s y los chats creados en la página o por el equipo cada 60 s. */
interface ChatsCtx {
  chats: ChatGuardado[];
  resumen: Record<number, ResumenChat>;
  nuevos: number; // chats con una respuesta sin leer
  actualizar: () => Promise<void>;
  sincronizar: () => Promise<void>;
  releer: () => void;
}

const Contexto = createContext<ChatsCtx>({
  chats: [], resumen: {}, nuevos: 0, actualizar: async () => {}, sincronizar: async () => {}, releer: () => {},
});

const misChats = () => { const s = sesionActual(); return s ? leerChats(s.cedula) : []; };

// Notificación del teléfono (solo en la app instalada y si dio permiso); el aviso dentro de la app sale siempre
const notificarEnTelefono = async (id: number, texto: string) => {
  if (!Capacitor.isNativePlatform()) return;
  try {
    let permiso = await LocalNotifications.checkPermissions();
    if (permiso.display !== 'granted') permiso = await LocalNotifications.requestPermissions();
    if (permiso.display !== 'granted') return;
    await LocalNotifications.schedule({ notifications: [{ id: id % 2147483647, title: 'T-ickets', body: texto, extra: { chat: id } }] });
  } catch { /* sin notificaciones */ }
};

export const ChatsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation(); // al iniciar o cerrar sesión cambia la ruta: así se vuelve a leer la sesión
  const history = useHistory();
  const ruta = useRef(pathname);
  ruta.current = pathname;
  const [aviso, setAviso] = useState<{ id: number; texto: string } | null>(null);
  const cedula = sesionActual()?.cedula ?? '';
  const [chats, setChats] = useState<ChatGuardado[]>(misChats);
  const [resumen, setResumen] = useState<Record<number, ResumenChat>>({});

  const releer = useCallback(() => setChats(misChats()), []);

  const actualizar = useCallback(async () => {
    const mios = misChats();
    setChats(mios);
    if (!mios.length) return;
    try {
      const r = await chatResumen(mios);
      if (!r?.success) return;
      const porId: Record<number, ResumenChat> = {};
      (r.chats || []).forEach((c: ResumenChat) => { if (c.valido) porId[c.id] = c; else olvidarChat(c.id); });
      setResumen(porId);
      setChats(misChats());
      porNotificar(misChats(), porId)
        .filter((n) => ruta.current !== `/chat/${n.id}`)
        .forEach((n) => { setAviso(n); notificarEnTelefono(n.id, n.texto); });
    } catch { /* sin conexión: se reintenta */ }
  }, []);

  const sincronizar = useCallback(async () => {
    const s = sesionActual();
    if (!s) return;
    try {
      const r = await chatPendientes(s);
      const tengo = new Set(leerChats(s.cedula).map((c) => c.id));
      const faltan = (r?.chats || []).filter((c: { id: number }) => !tengo.has(c.id));
      faltan.reverse().forEach((c: { id: number; codigo: string; token: string }) => guardarChat(c, s.cedula));
    } catch { /* sin conexión: se reintenta */ }
    await actualizar();
  }, [actualizar]);

  useEffect(() => {
    setResumen({});
    setChats(misChats());
    if (!cedula) return undefined;
    sincronizar();
    const visible = () => document.visibilityState === 'visible';
    const a = window.setInterval(() => { if (visible()) actualizar(); }, 30000);
    const b = window.setInterval(() => { if (visible()) sincronizar(); }, 60000);
    const alVolver = () => { if (visible()) sincronizar(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { window.clearInterval(a); window.clearInterval(b); document.removeEventListener('visibilitychange', alVolver); };
  }, [cedula, actualizar, sincronizar]);

  // Tocar la notificación del teléfono abre su conversación
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    const sub = LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      const id = a.notification.extra?.chat;
      if (id) history.push(`/chat/${id}`);
    });
    return () => { sub.then((h) => h.remove()); };
  }, [history]);

  // Notificaciones push del servidor: ligar el teléfono a la cuenta, refrescar al llegar una y abrir el chat al tocarla
  useEffect(() => { if (cedula) registrarDispositivo(); }, [cedula]);
  useEffect(() => {
    const alLlegar = () => { sincronizar(); };
    const alTocar = async () => {
      let id = '';
      try { id = sessionStorage.getItem(CLAVE_ABRIR_CHAT) || ''; } catch { /* sin storage */ }
      if (!id || !sesionActual()) return;
      try { sessionStorage.removeItem(CLAVE_ABRIR_CHAT); } catch { /* sin storage */ }
      await sincronizar(); // puede ser un chat que este teléfono todavía no tenía
      history.push(misChats().some((c) => String(c.id) === id) ? `/chat/${id}` : '/dashboard/soporte');
    };
    window.addEventListener(EVENTO_PUSH_CHAT, alLlegar);
    window.addEventListener(EVENTO_ABRIR_CHAT, alTocar);
    alTocar();
    return () => { window.removeEventListener(EVENTO_PUSH_CHAT, alLlegar); window.removeEventListener(EVENTO_ABRIR_CHAT, alTocar); };
  }, [cedula, sincronizar, history]);

  const nuevos = chats.filter((c) => sinLeer(c, resumen[c.id])).length;

  return (
    <Contexto.Provider value={{ chats, resumen, nuevos, actualizar, sincronizar, releer }}>
      {children}
      <IonToast isOpen={!!aviso} header="Soporte T-ickets" message={aviso?.texto} position="top" duration={7000} onDidDismiss={() => setAviso(null)}
        buttons={[{ text: 'Ver', handler: () => { if (aviso) history.push(`/chat/${aviso.id}`); } }, { text: 'Cerrar', role: 'cancel' }]} />
    </Contexto.Provider>
  );
};

export const useChats = () => useContext(Contexto);
