import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { sinBloqueo } from './bloqueoSesion';

export type OrigenImagen = 'camara' | 'galeria';

/* Toma una foto con la cámara o elige una de la galería (plugin de Capacitor,
   el mismo que usa la foto de perfil) y la devuelve como File, para pasarla
   igual que si viniera de un <input type="file">.
   null = el usuario canceló o no dio permiso (flujo normal, sin error).
   sinBloqueo: abrir la cámara/galería no cuenta como salir de la app. */
export const obtenerImagen = async (origen: OrigenImagen): Promise<File | null> => {
  try {
    const foto = await sinBloqueo(() => Camera.getPhoto({
      quality: 85,
      resultType: CameraResultType.Uri,
      source: origen === 'camara' ? CameraSource.Camera : CameraSource.Photos,
      correctOrientation: true,
      /* En navegador no hay cámara nativa: usa un <input> con capture. */
      webUseInput: !Capacitor.isNativePlatform(),
    }));
    if (!foto.webPath) return null;
    const blob = await (await fetch(foto.webPath)).blob();
    const ext = foto.format || 'jpeg';
    return new File([blob], `comprobante_${Date.now()}.${ext}`, { type: blob.type || `image/${ext}` });
  } catch {
    return null;
  }
};
