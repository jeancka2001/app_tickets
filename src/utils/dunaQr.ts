import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { sinBloqueo } from './bloqueoSesion';

/* Deuna devuelve UNA sola cosa por orden y el backend la guarda en
   registraCompra.link_pago: si la compra se registró con canal "Web", un
   código QR (imagen en base64, ver LinkPagoDuna en MS-LOGIN-BOLETERIA);
   con cualquier otro canal, un deeplink que abre la app de Deuna.
   Devuelve el `src` listo para <img> si es un QR, o null si es un link. */
export const qrDunaSrc = (link?: string | null): string | null => {
  const v = (link || '').trim();
  if (!v) return null;
  if (v.startsWith('data:image')) return v;
  /* Por si llega el base64 "pelado", sin el prefijo data: */
  if (/^[A-Za-z0-9+/=\s]{200,}$/.test(v)) return `data:image/png;base64,${v.replace(/\s/g, '')}`;
  return null;
};

/* Comparte el QR como imagen (WhatsApp, guardar en galería, etc.) para que
   otra persona pueda pagarlo desde su teléfono. Solo en la app nativa: en
   navegador Share no admite archivos. */
export const puedeCompartirQr = (): boolean => Capacitor.isNativePlatform();

export const compartirQrDuna = async (src: string, idOrden?: number | null): Promise<void> => {
  const [cabecera, base64] = src.split('base64,');
  if (!base64) throw new Error('QR inválido');
  const ext = /image\/jpe?g/.test(cabecera) ? 'jpg' : 'png';
  const nombre = `qr_deuna_${idOrden ?? Date.now()}.${ext}`;
  await Filesystem.writeFile({ path: nombre, data: base64, directory: Directory.Cache });
  const { uri } = await Filesystem.getUri({ path: nombre, directory: Directory.Cache });
  await sinBloqueo(() => Share.share({
    title: 'Código QR de pago Deuna',
    text: 'Escanea este código con la app de Deuna o de tu banco para pagar.',
    dialogTitle: 'Compartir código QR',
    files: [uri],
  }));
};
