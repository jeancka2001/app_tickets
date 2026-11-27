import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  chatPendientes, chatResumen, guardarChat, leerChats, olvidarChat, sesionActual, sinLeer,
  type ChatGuardado, type ResumenChat,
} from '../utils/soporteChat';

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

export const ChatsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useLocation(); // al iniciar o cerrar sesión cambia la ruta: así se vuelve a leer la sesión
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

  const nuevos = chats.filter((c) => sinLeer(c, resumen[c.id])).length;

  return <Contexto.Provider value={{ chats, resumen, nuevos, actualizar, sincronizar, releer }}>{children}</Contexto.Provider>;
};

export const useChats = () => useContext(Contexto);
