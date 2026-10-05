import axios from 'axios';
import { Capacitor, CapacitorHttp } from '@capacitor/core';

/* Acortador de links propio (cron_speed_ticktes, servicio "mikrotiv2"): el
   mismo que usa TicketsWeb para "copiar link" de un ticket (Suscritorid.js)
   y para los descuentos. POST { originalUrl } → { shortUrl } del estilo
   https://api.t-ickets.com/mikrotiv2/api/link/AbC123xY (redirige al boleto).

   OJO (UrlModel.create en el backend): si se vuelve a pedir un link corto
   para la MISMA url, el backend le cambia el código y el link corto
   anterior deja de funcionar. Por eso se guarda el link corto por boleto y
   se reutiliza: así el que ya se mandó por WhatsApp sigue sirviendo. */
const URL_ACORTADOR = 'https://api.t-ickets.com/mikrotiv2/api/shorten';
const KEY = 'linksCortosBoletos';

const leerCache = (): Record<string, { largo: string; corto: string }> => {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
};

const guardarCache = (id: string, largo: string, corto: string) => {
  try {
    const cache = leerCache();
    cache[id] = { largo, corto };
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch { /* sin storage: la próxima vez se vuelve a pedir */ }
};

/* Devuelve el link corto del boleto, o el largo si el acortador falla
   (best-effort: compartir nunca debe fallar por esto). */
export const linkCortoBoleto = async (idBoleto: number | string, linkLargo: string): Promise<string> => {
  const id = String(idBoleto);
  const enCache = leerCache()[id];
  if (enCache && enCache.largo === linkLargo) return enCache.corto;

  try {
    /* En la app nativa por CapacitorHttp (no depende de CORS del WebView). */
    const data = Capacitor.isNativePlatform()
      ? (await CapacitorHttp.post({
          url: URL_ACORTADOR,
          headers: { 'Content-Type': 'application/json' },
          data: { originalUrl: linkLargo },
        })).data
      : (await axios.post(URL_ACORTADOR, { originalUrl: linkLargo })).data;
    const corto = typeof data?.shortUrl === 'string' && data.shortUrl.startsWith('http') ? data.shortUrl : '';
    if (!corto) return linkLargo;
    guardarCache(id, linkLargo, corto);
    return corto;
  } catch {
    return linkLargo;
  }
};
