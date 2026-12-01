import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonModal, IonPage, IonSpinner,
  IonTextarea, IonTitle, IonToolbar, useIonActionSheet, useIonViewDidEnter, useIonViewWillLeave,
} from '@ionic/react';
import { cameraOutline, closeCircle, imageOutline, send } from 'ionicons/icons';
import { useHistory, useParams } from 'react-router-dom';
import { useChats } from '../context/ChatsContext';
import { obtenerImagen, type OrigenImagen } from '../utils/elegirImagen';
import ZoomableImage from '../components/ZoomableImage';
import AvisoRespuestas from '../components/AvisoRespuestas';
import {
  AVISO_PACIENCIA, chatEnviar, chatMensajes, claveDia, dia, estadoHttp, hora, leerChats, marcarVisto, mensajeError, olvidarChat,
  partesConEnlaces, rutaEnApp, sesionActual, subirImagenChat, terminado, type Mensaje, type Ticket,
} from '../utils/soporteChat';
import './Soporte.css';

const ChatSoporte: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const history = useHistory();
  const { actualizar, releer } = useChats();
  const sesion = sesionActual();
  const chat = sesion ? leerChats(sesion.cedula).find((c) => String(c.id) === id) : undefined;
  const chatId = chat?.id ?? 0;
  const token = chat?.token ?? '';

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState('');
  const [foto, setFoto] = useState<{ archivo: File; vista: string } | null>(null);
  const [ampliada, setAmpliada] = useState('');
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(true);
  const ultimoId = useRef(0);
  const contenido = useRef<HTMLIonContentElement>(null);
  const [menuFoto] = useIonActionSheet();

  const cargar = useCallback(async () => {
    if (!chatId) return;
    try {
      const r = await chatMensajes(chatId, token, ultimoId.current);
      if (!r?.success) return;
      setTicket(r.ticket || null);
      const llegan: Mensaje[] = r.mensajes || [];
      if (llegan.length) {
        setMensajes((prev) => {
          const base = prev.filter((m) => !m.pendiente);
          const vistos = new Set(base.map((m) => `${m.de}-${m.id}`));
          return [...base, ...llegan.filter((m) => !vistos.has(`${m.de}-${m.id}`))];
        });
        ultimoId.current = llegan.reduce((a, m) => Math.max(a, Number(m.id) || 0), ultimoId.current);
      }
      setError('');
    } catch (err) {
      if (estadoHttp(err) === 404) { olvidarChat(chatId); releer(); history.replace('/dashboard/soporte'); return; }
      setError(mensajeError(err, 'No pudimos cargar la conversación.'));
    } finally {
      setCargando(false);
    }
  }, [chatId, token, history, releer]);

  useIonViewDidEnter(() => setVisible(true));
  useIonViewWillLeave(() => { setVisible(false); actualizar(); });

  // Mientras la conversación está a la vista se piden los mensajes nuevos cada 5 s
  useEffect(() => {
    if (!chatId || !visible) return undefined;
    cargar();
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') cargar(); }, 5000);
    return () => window.clearInterval(t);
  }, [chatId, visible, cargar]);

  useEffect(() => {
    const maximo = mensajes.reduce((a, m) => (m.de === 'equipo' ? Math.max(a, Number(m.id) || 0) : a), 0);
    if (visible && maximo && marcarVisto(chatId, maximo)) releer();
    const t = window.setTimeout(() => contenido.current?.scrollToBottom(200), 80);
    return () => window.clearTimeout(t);
  }, [mensajes, visible, chatId, releer]);

  const elegir = async (origen: OrigenImagen) => {
    const archivo = await obtenerImagen(origen);
    if (!archivo) return;
    if (foto) URL.revokeObjectURL(foto.vista);
    setFoto({ archivo, vista: URL.createObjectURL(archivo) });
  };
  const quitarFoto = () => { if (foto) URL.revokeObjectURL(foto.vista); setFoto(null); };
  const adjuntar = () => menuFoto({
    header: 'Enviar una imagen',
    buttons: [
      { text: 'Tomar foto', icon: cameraOutline, handler: () => { elegir('camara'); } },
      { text: 'Elegir de la galería', icon: imageOutline, handler: () => { elegir('galeria'); } },
      { text: 'Cancelar', role: 'cancel' },
    ],
  });

  const enviar = async () => {
    const t = texto.trim().slice(0, foto ? 500 : 1000);
    if ((!t && !foto) || enviando || !chatId) return;
    const envio = foto;
    const temporal: Mensaje = { id: `p${Date.now()}`, de: 'cliente', texto: t, imagen: envio?.vista, creado_en: new Date().toISOString(), pendiente: true };
    setEnviando(true);
    setError('');
    setMensajes((m) => [...m, temporal]);
    setTexto('');
    setFoto(null);
    const devolver = (mensaje: string) => {
      setMensajes((m) => m.filter((x) => x.id !== temporal.id));
      setTexto(t);
      if (envio) setFoto(envio);
      setError(mensaje);
    };
    try {
      let url = '';
      if (envio) {
        url = (await subirImagenChat(envio.archivo)) || '';
        if (!url) { devolver('No pudimos subir la imagen. Inténtalo de nuevo.'); return; }
      }
      const r = await chatEnviar(chatId, token, t, url);
      if (!r?.success) { devolver(r?.message || 'No pudimos enviar tu mensaje.'); return; }
      if (envio) URL.revokeObjectURL(envio.vista);
      await cargar();
    } catch (err) {
      devolver(mensajeError(err, 'No pudimos enviar tu mensaje.'));
    } finally {
      setEnviando(false);
    }
  };

  const abrirEnlace = (url: string) => {
    const ruta = rutaEnApp(url);
    if (ruta) history.push(ruta); else window.open(url, '_blank', 'noopener');
  };

  let ultimoDia = '';

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar className="sop-toolbar">
          <IonButtons slot="start"><IonBackButton defaultHref="/dashboard/soporte" text="" /></IonButtons>
          <IonTitle>
            <span className="sop-cab-titulo">Soporte T-ickets</span>
            <span className="sop-cab-sub">{ticket ? `${ticket.operador ? `Te atiende ${ticket.operador} · ` : ''}${ticket.codigo} · ${ticket.estado}` : chat?.codigo}</span>
          </IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent ref={contenido} className="sop-content">
        <div className="sop-mensajes" aria-live="polite">
          <p className="sop-paciencia">{AVISO_PACIENCIA}</p>
          {!chat && <p className="sop-ayuda">No encontramos esta conversación.</p>}
          {chat && cargando && !mensajes.length && <div className="sop-centro"><IonSpinner name="crescent" /></div>}
          {mensajes.map((m) => {
            const d = claveDia(m.creado_en);
            const separador = d && d !== ultimoDia;
            if (separador) ultimoDia = d;
            return (
              <div key={`${m.de}-${m.id}`} className="sop-grupo">
                {separador && <div className="sop-dia">{dia(m.creado_en)}</div>}
                <div className={`sop-burbuja ${m.de === 'cliente' ? 'sop-yo' : 'sop-ellos'} ${m.pendiente ? 'sop-pendiente' : ''}`}>
                  {m.de === 'equipo' && <span className="sop-autor">{m.autor || 'Soporte T-ickets'}</span>}
                  {m.imagen && <img src={m.imagen} alt="Imagen enviada" onClick={() => setAmpliada(m.imagen!)} />}
                  {m.texto && (
                    <p>
                      {partesConEnlaces(m.texto).map((p, i) => (p.startsWith('https://')
                        ? <button key={i} type="button" className="sop-enlace" onClick={() => abrirEnlace(p)}>{p.replace('https://', '')}</button>
                        : p))}
                    </p>
                  )}
                  <time>{m.pendiente ? 'Enviando…' : hora(m.creado_en)}</time>
                </div>
              </div>
            );
          })}
          {terminado(ticket?.estado) && <p className="sop-ayuda">Este caso fue marcado como {ticket!.estado.toLowerCase()}. Si necesitas algo más, escribe y lo reabrimos.</p>}
        </div>
      </IonContent>

      {chat && (
        <IonFooter className="sop-pie">
          <AvisoRespuestas mensajesCliente={mensajes.filter((m) => m.de === 'cliente').length} />
          {error && <p className="sop-error" role="alert">{error}</p>}
          {foto && (
            <div className="sop-previa">
              <img src={foto.vista} alt="Imagen que vas a enviar" />
              <span>Se enviará esta imagen.</span>
              <IonButton fill="clear" onClick={quitarFoto} aria-label="Quitar la imagen"><IonIcon icon={closeCircle} slot="icon-only" /></IonButton>
            </div>
          )}
          <div className="sop-redactar">
            <IonButton fill="clear" onClick={adjuntar} disabled={enviando} aria-label="Adjuntar una imagen"><IonIcon icon={imageOutline} slot="icon-only" /></IonButton>
            <IonTextarea autoGrow rows={1} maxlength={foto ? 500 : 1000} value={texto} aria-label="Escribe tu mensaje"
              placeholder={foto ? 'Agrega un mensaje (opcional)…' : 'Escribe tu mensaje…'} onIonInput={(e) => setTexto(e.detail.value ?? '')} />
            <IonButton className="sop-enviar" onClick={enviar} disabled={enviando || (!texto.trim() && !foto)} aria-label="Enviar mensaje">
              <IonIcon icon={send} slot="icon-only" />
            </IonButton>
          </div>
        </IonFooter>
      )}

      <IonModal isOpen={!!ampliada} onDidDismiss={() => setAmpliada('')}>
        <IonHeader>
          <IonToolbar className="sop-toolbar">
            <IonTitle>Imagen</IonTitle>
            <IonButtons slot="end"><IonButton onClick={() => setAmpliada('')}>Cerrar</IonButton></IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent>{ampliada && <ZoomableImage src={ampliada} alt="Imagen ampliada" />}</IonContent>
      </IonModal>
    </IonPage>
  );
};

export default ChatSoporte;
