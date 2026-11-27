import { useState } from 'react';
import {
  IonAccordion, IonAccordionGroup, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonModal,
  IonPage, IonRefresher, IonRefresherContent, IonSelect, IonSelectOption, IonSpinner, IonTextarea, IonTitle, IonToolbar,
  useIonViewWillEnter,
} from '@ionic/react';
import { addOutline, logoWhatsapp } from 'ionicons/icons';
import { useHistory } from 'react-router-dom';
import marcaTickets from '../images/MARCA_TICKETS.png';
import { useChats } from '../context/ChatsContext';
import { FAQ, type Pregunta } from '../utils/faqChat';
import {
  AVISO_PACIENCIA, CATEGORIAS, MAX_ABIERTOS, WHATSAPP, chatIniciar, cuando, esNovedad, guardarChat, mensajeError, sesionActual, sinLeer, terminado,
  type ChatGuardado,
} from '../utils/soporteChat';
import './Soporte.css';

const Soporte: React.FC = () => {
  const history = useHistory();
  const { chats, resumen, sincronizar, releer } = useChats();
  const [nuevo, setNuevo] = useState(false);
  const [categoria, setCategoria] = useState('pago');
  const [mensaje, setMensaje] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [verResueltos, setVerResueltos] = useState(false);

  useIonViewWillEnter(() => { sincronizar(); });

  // Arriba: los abiertos y los avisos recientes sin leer (aunque ya vengan resueltos)
  const pendientes = chats.filter((c) => !terminado(resumen[c.id]?.estado) || esNovedad(c, resumen[c.id]));
  const resueltos = chats.filter((c) => !pendientes.includes(c));
  const lleno = chats.filter((c) => !terminado(resumen[c.id]?.estado)).length >= MAX_ABIERTOS;

  const abrirNuevo = (cat = 'pago', texto = '') => { setCategoria(cat); setMensaje(texto); setError(''); setNuevo(true); };

  const iniciar = async () => {
    const s = sesionActual();
    if (!s || enviando) return;
    if (mensaje.trim().length < 5) { setError('Cuéntanos con un poco más de detalle qué pasó.'); return; }
    setEnviando(true);
    setError('');
    try {
      const r = await chatIniciar({ cedula: s.cedula, nombre: s.nombre, email: s.email, telefono: s.telefono, categoria, mensaje: mensaje.trim() });
      if (!r?.success) { setError(r?.message || 'No pudimos abrir el chat.'); return; }
      guardarChat({ id: r.id, codigo: r.codigo, token: r.token }, s.cedula);
      releer();
      setNuevo(false);
      setMensaje('');
      history.push(`/chat/${r.id}`);
    } catch (err) {
      setError(mensajeError(err, 'No pudimos abrir el chat. Inténtalo de nuevo.'));
    } finally {
      setEnviando(false);
    }
  };

  const tarjeta = (c: ChatGuardado) => {
    const x = resumen[c.id];
    const hayNuevo = sinLeer(c, x);
    return (
      <button key={c.id} type="button" className={`sop-chat ${hayNuevo ? 'sop-chat-nuevo' : ''}`} onClick={() => history.push(`/chat/${c.id}`)}>
        <span className="sop-chat-cab">
          <strong>{x?.categoria || 'Chat de soporte'}</strong>
          {x && <em className={`sop-etq ${terminado(x.estado) ? 'sop-etq-fin' : x.estado === 'En proceso' ? 'sop-etq-proc' : ''}`}>{x.estado}</em>}
        </span>
        <span className="sop-chat-msj">{x ? `${x.ultimo_de === 'equipo' ? 'Soporte: ' : 'Tú: '}${x.ultimo_texto}` : 'Cargando…'}</span>
        <span className="sop-chat-pie">
          <span>{c.codigo}{x?.operador ? ` · Te atiende ${x.operador}` : ''}</span>
          <span>{x ? cuando(x.ultimo_en) : ''}</span>
        </span>
        {hayNuevo && <span className="sop-punto" aria-label="Respuesta nueva" />}
      </button>
    );
  };

  const irA = (ruta: string) => history.push(ruta);
  const pregunta = (f: Pregunta) => (
    <IonAccordion key={f.id} value={f.id}>
      <IonItem slot="header"><IonLabel className="ion-text-wrap">{f.titulo}</IonLabel></IonItem>
      <div slot="content" className="sop-respuesta">
        {f.respuesta.map((t) => <p key={t}>{t}</p>)}
        {f.ir && <IonButton size="small" fill="outline" onClick={() => irA(f.ir!.ruta)}>{f.ir.texto}</IonButton>}
        {f.consulta && <IonButton size="small" fill="clear" onClick={() => abrirNuevo(f.consulta!.categoria, f.consulta!.mensaje)}>{f.consulta.texto}</IonButton>}
      </div>
    </IonAccordion>
  );

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar className="sop-toolbar">
          <IonButtons slot="start"><img src={marcaTickets} alt="T-ickets" className="toolbar-logo" /></IonButtons>
          <IonTitle>Soporte</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="sop-content">
        <IonRefresher slot="fixed" onIonRefresh={(e) => { sincronizar().finally(() => e.detail.complete()); }}>
          <IonRefresherContent />
        </IonRefresher>

        <div className="sop-cuerpo">
          <IonButton expand="block" className="sop-boton" disabled={lleno} onClick={() => abrirNuevo()}>
            <IonIcon icon={addOutline} slot="start" /> Escribir a soporte
          </IonButton>
          {lleno && <p className="sop-ayuda">Tienes {MAX_ABIERTOS} chats abiertos. Continúa uno de ellos.</p>}

          {!chats.length && <p className="sop-ayuda">Aún no tienes conversaciones. Escríbenos y te respondemos aquí y en la página.</p>}
          {pendientes.length > 0 && <h2 className="sop-titulo">Mis chats y avisos</h2>}
          {pendientes.map(tarjeta)}
          {resueltos.length > 0 && (
            <>
              <IonButton fill="clear" size="small" onClick={() => setVerResueltos((v) => !v)}>
                {verResueltos ? 'Ocultar' : 'Ver'} resueltos ({resueltos.length})
              </IonButton>
              {verResueltos && resueltos.map(tarjeta)}
            </>
          )}

          <h2 className="sop-titulo">Preguntas frecuentes</h2>
          <IonAccordionGroup className="sop-faq">{FAQ.map(pregunta)}</IonAccordionGroup>

          <IonButton expand="block" fill="outline" color="success" href={WHATSAPP} target="_blank">
            <IonIcon icon={logoWhatsapp} slot="start" /> Prefiero WhatsApp
          </IonButton>
        </div>
      </IonContent>

      <IonModal isOpen={nuevo} onDidDismiss={() => setNuevo(false)}>
        <IonHeader>
          <IonToolbar className="sop-toolbar">
            <IonTitle>Nuevo chat</IonTitle>
            <IonButtons slot="end"><IonButton onClick={() => setNuevo(false)}>Cancelar</IonButton></IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className="sop-content">
          <div className="sop-cuerpo">
            <p className="sop-paciencia">{AVISO_PACIENCIA}</p>
            <IonSelect label="Tema" labelPlacement="stacked" fill="outline" interface="action-sheet" value={categoria} onIonChange={(e) => setCategoria(e.detail.value)}>
              {CATEGORIAS.map(([v, t]) => <IonSelectOption key={v} value={v}>{t}</IonSelectOption>)}
            </IonSelect>
            <IonTextarea label="¿En qué te ayudamos?" labelPlacement="stacked" fill="outline" autoGrow rows={4} maxlength={1500}
              value={mensaje} placeholder="Ej.: Pagué mis entradas y no me llegaron." onIonInput={(e) => setMensaje(e.detail.value ?? '')} />
            {error && <p className="sop-error" role="alert">{error}</p>}
            <IonButton expand="block" className="sop-boton" disabled={enviando} onClick={iniciar}>
              {enviando ? <IonSpinner name="crescent" /> : 'Iniciar chat'}
            </IonButton>
          </div>
        </IonContent>
      </IonModal>
    </IonPage>
  );
};

export default Soporte;
