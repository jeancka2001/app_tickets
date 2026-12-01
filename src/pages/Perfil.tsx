import { useState, useEffect, useRef } from 'react';
import {
  IonContent, IonHeader, IonPage, IonTitle, IonToolbar,
  IonIcon, IonButton, IonButtons, IonItem, IonLabel,
  IonModal, IonInput, IonSpinner, IonToast, IonAlert,
  IonActionSheet,
} from '@ionic/react';
import {
  mailOutline, callOutline, cardOutline,
  locationOutline, logOutOutline, logoWhatsapp,
  createOutline, alertCircleOutline, checkmarkCircleOutline,
  cameraOutline, trashOutline, lockClosedOutline, chevronForwardOutline,
} from 'ionicons/icons';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { useHistory } from 'react-router-dom';
import axios from 'axios';
import marcaTickets from '../images/MARCA_TICKETS.png';
import { eliminarCredencialesBiometricas } from '../utils/biometricAuth';
import { MS_LOGIN_AUTH_HEADERS } from '../utils/msLoginAuth';
import { obtenerImgSuscriptor, actualizarImgSuscriptor, subirImagenPerfil } from '../utils/imgSuscriptor';
import { LegalLinks } from '../components/Legal';
import { App as CapApp } from '@capacitor/app';
import { bajaDispositivo, diagnosticoNotificaciones, type DiagnosticoNotificaciones } from '../utils/pushNotifications';
import { useAppLock } from '../context/AppLockContext';
import { borrarConfigBloqueo, etiquetaBloqueo, sinBloqueo } from '../utils/bloqueoSesion';
import './Perfil.css';

interface UserData {
  cedula: string;
  nombreCompleto: string;
  email: string;
  movil: string;
  ciudad: string;
}

const getUserData = (): UserData => {
  try { return JSON.parse(localStorage.getItem('userData') || '{}'); }
  catch { return {} as UserData; }
};

const Perfil: React.FC = () => {
  const history = useHistory();
  const [user, setUser]     = useState<UserData>(getUserData);
  const inicial             = user?.nombreCompleto?.charAt(0) ?? '?';
  const { modo, config, abrirConfig } = useAppLock();

  /* ── Foto de perfil ── */
  const [imgSuscriptor, setImgSuscriptor] = useState<string | null>(null);
  const [subiendoFoto, setSubiendoFoto]   = useState(false);
  const [showFotoSheet, setShowFotoSheet] = useState(false);

  useEffect(() => {
    if (!user.cedula) return;
    obtenerImgSuscriptor(user.cedula).then(setImgSuscriptor);
  }, [user.cedula]);

  /* Camera.getPhoto con source "Prompt" muestra el selector nativo de
     Android (Cámara / Galería) y pide el permiso correspondiente solo si
     aún no fue concedido — si ya se concedió antes, no vuelve a preguntar. */
  const cambiarFotoPerfil = async () => {
    setShowFotoSheet(false);
    try {
      /* sinBloqueo: abrir la cámara/galería no cuenta como salir de la app. */
      const foto = await sinBloqueo(() => Camera.getPhoto({
        quality: 80,
        resultType: CameraResultType.Uri,
        source: CameraSource.Prompt,
        promptLabelHeader: 'Foto de perfil',
        promptLabelPhoto: 'Elegir de galería',
        promptLabelPicture: 'Tomar foto',
      }));
      if (!foto.webPath) return;

      setSubiendoFoto(true);
      const blob = await (await fetch(foto.webPath)).blob();
      const url = await subirImagenPerfil(blob, `perfil_${user.cedula}.jpg`);
      if (!url) {
        setToast('No se pudo subir la imagen.'); setToastColor('danger'); return;
      }
      const resp = await actualizarImgSuscriptor(user.cedula, url);
      if (resp.success) {
        setImgSuscriptor(url);
        setToast('Foto de perfil actualizada.'); setToastColor('success');
      } else {
        setToast(resp.message ?? 'No se pudo guardar la imagen.'); setToastColor('danger');
      }
    } catch {
      /* Usuario canceló el selector o el permiso fue denegado — no se
         muestra error, es un flujo normal de cancelación. */
    } finally {
      setSubiendoFoto(false);
    }
  };

  const quitarFotoPerfil = async () => {
    setShowFotoSheet(false);
    setSubiendoFoto(true);
    try {
      const resp = await actualizarImgSuscriptor(user.cedula, null);
      if (resp.success) {
        setImgSuscriptor(null);
        setToast('Foto de perfil eliminada.'); setToastColor('success');
      } else {
        setToast(resp.message ?? 'No se pudo quitar la imagen.'); setToastColor('danger');
      }
    } finally {
      setSubiendoFoto(false);
    }
  };

  /* ── Diagnóstico de notificaciones (escondido) ──
     Tocar 5 veces la versión de abajo muestra el permiso y el token de FCM,
     para mandar "Enviar mensaje de prueba" desde la Consola de Firebase
     solo a este teléfono. */
  const [version, setVersion] = useState('');
  const [diag, setDiag] = useState<DiagnosticoNotificaciones | null>(null);
  const toquesVersion = useRef<{ n: number; t: number }>({ n: 0, t: 0 });

  useEffect(() => {
    CapApp.getInfo().then(i => setVersion(`${i.version} (${i.build})`)).catch(() => setVersion('web'));
  }, []);

  const tocarVersion = async () => {
    const ahora = Date.now();
    const c = toquesVersion.current;
    c.n = ahora - c.t < 800 ? c.n + 1 : 1;
    c.t = ahora;
    if (c.n >= 5) {
      c.n = 0;
      setDiag(await diagnosticoNotificaciones());
    }
  };

  const copiarToken = () => {
    if (!diag?.token) return;
    navigator.clipboard.writeText(diag.token)
      .then(() => { setToast('Token copiado.'); setToastColor('success'); })
      .catch(() => { setToast('No se pudo copiar el token.'); setToastColor('danger'); });
  };

  /* ── Alert cerrar sesión ── */
  const [alertLogout, setAlertLogout] = useState(false);

  /* ── Modal editar ── */
  const [modalEdit, setModalEdit] = useState(false);
  const [nuevoEmail, setNuevoEmail] = useState('');
  const [nuevoMovil, setNuevoMovil] = useState('');
  const [guardando, setGuardando]   = useState(false);
  const [toast, setToast]           = useState('');
  const [toastColor, setToastColor] = useState<'success' | 'danger'>('success');

  const abrirEditar = () => {
    setNuevoEmail(user.email ?? '');
    setNuevoMovil(user.movil ?? '');
    setModalEdit(true);
  };

  const guardarCambios = async () => {
    const email = nuevoEmail.trim();
    const movil = nuevoMovil.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setToast('Ingresa un correo válido.'); setToastColor('danger'); return;
    }
    if (!movil || movil.length < 7) {
      setToast('Ingresa un teléfono válido.'); setToastColor('danger'); return;
    }
    setGuardando(true);
    try {
      const { data } = await axios.post(
        'https://api.t-ickets.com/ms_login/api/v1/crear_suscriptor',
        {
          nombreCompleto: user.nombreCompleto,
          email,
          password: user.cedula,
          movil,
          ciudad: user.ciudad ?? '',
          cedula: user.cedula,
        },
        { headers: { 'Content-Type': 'application/json', ...MS_LOGIN_AUTH_HEADERS } }
      );
      if (data.success) {
        const updated = { ...user, email, movil };
        localStorage.setItem('userData', JSON.stringify(updated));
        setUser(updated);
        setModalEdit(false);
        setToast('Datos actualizados correctamente.');
        setToastColor('success');
      } else {
        setToast(data.message ?? 'No se pudo actualizar.');
        setToastColor('danger');
      }
    } catch {
      setToast('Error de conexión. Intenta de nuevo.');
      setToastColor('danger');
    } finally {
      setGuardando(false);
    }
  };

  const cerrarSesion = () => {
    bajaDispositivo(); // este teléfono deja de recibir los avisos de la cuenta
    localStorage.removeItem('userData');
    eliminarCredencialesBiometricas();
    borrarConfigBloqueo();
    history.replace('/home');
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar className="perfil-toolbar">
          <IonButtons slot="start">
            <img src={marcaTickets} alt="T-ickets" className="toolbar-logo" />
          </IonButtons>
          <IonTitle>Mi Perfil</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="perfil-content">
        <div aria-hidden="true" className="page-watermark">
          <img src={marcaTickets} alt="" />
        </div>

        <div className="perfil-avatar-section">
          {imgSuscriptor && (
            <div
              className="perfil-avatar-cover"
              style={{ backgroundImage: `url(${imgSuscriptor})` }}
              aria-hidden="true"
            />
          )}
          <div className="avatar-wrap">
            <div className="avatar-circle">
              {imgSuscriptor
                ? <img src={imgSuscriptor} alt="Foto de perfil" className="avatar-img" />
                : <span className="avatar-inicial">{inicial}</span>}
              {subiendoFoto && (
                <div className="avatar-loading"><IonSpinner name="crescent" /></div>
              )}
            </div>
            <button
              type="button"
              className="avatar-edit-btn"
              onClick={() => setShowFotoSheet(true)}
              disabled={subiendoFoto}
              aria-label="Cambiar foto de perfil"
            >
              <IonIcon icon={cameraOutline} />
            </button>
          </div>
          <h2 className="perfil-nombre">{user?.nombreCompleto ?? 'Usuario'}</h2>
          <p className="perfil-rol">Suscriptor</p>
        </div>

        {/* ── Información personal ── */}
        <div className="perfil-section-header">
          <span className="perfil-section-title" style={{ padding: 0 }}>Información personal</span>
          <IonButton fill="clear" size="small" className="btn-editar-perfil" onClick={abrirEditar}>
            <IonIcon icon={createOutline} slot="start" />
            Editar
          </IonButton>
        </div>

        <div className="perfil-items">

          <IonItem className="perfil-item" lines="none">
            <IonIcon icon={mailOutline} slot="start" className="item-icon" />
            <IonLabel>
              <p className="item-label">Correo electrónico</p>
              <h3 className="item-value">{user?.email ?? '—'}</h3>
            </IonLabel>
          </IonItem>

          <IonItem className="perfil-item" lines="none">
            <IonIcon icon={callOutline} slot="start" className="item-icon" />
            <IonLabel>
              <p className="item-label">Teléfono / Móvil</p>
              <h3 className="item-value">{user?.movil ?? 'No registrado'}</h3>
            </IonLabel>
          </IonItem>

          <IonItem className="perfil-item" lines="none">
            <IonIcon icon={cardOutline} slot="start" className="item-icon" />
            <IonLabel>
              <p className="item-label">Cédula</p>
              <h3 className="item-value">{user?.cedula ?? '—'}</h3>
            </IonLabel>
          </IonItem>

          <IonItem className="perfil-item" lines="none">
            <IonIcon icon={locationOutline} slot="start" className="item-icon" />
            <IonLabel>
              <p className="item-label">Ciudad</p>
              <h3 className="item-value">{user?.ciudad ?? '—'}</h3>
            </IonLabel>
          </IonItem>

        </div>

        <div className="perfil-soporte">
          <div className="perfil-section-title" style={{ padding: '20px 0 8px' }}>Seguridad</div>
          <IonItem className="perfil-item" lines="none" button detail={false} onClick={abrirConfig}>
            <IonIcon icon={lockClosedOutline} slot="start" className="item-icon" />
            <IonLabel>
              <p className="item-label">{modo === 'huella' ? 'Pedir huella después de' : 'Cerrar sesión después de'}</p>
              <h3 className="item-value">{config?.modo === modo ? etiquetaBloqueo(config) : 'Sin configurar'}</h3>
            </IonLabel>
            <IonIcon icon={chevronForwardOutline} slot="end" className="item-icon" />
          </IonItem>

          <div className="perfil-section-title" style={{ padding: '20px 0 8px' }}>Soporte</div>
          <IonButton expand="block" className="btn-whatsapp-perfil"
            onClick={() => window.open('https://api.whatsapp.com/send?phone=593999070572', '_blank')}>
            <IonIcon icon={logoWhatsapp} slot="start" />
            Contactar por WhatsApp
          </IonButton>
        </div>

        <div className="perfil-logout">
          <IonButton expand="block" className="btn-logout" onClick={() => setAlertLogout(true)}>
            <IonIcon icon={logOutOutline} slot="start" />
            Cerrar Sesión
          </IonButton>
          <LegalLinks />
          {version && (
            <p className="perfil-version" onClick={tocarVersion}>Versión {version}</p>
          )}
        </div>

      </IonContent>

      <IonActionSheet
        isOpen={showFotoSheet}
        header="Foto de perfil"
        onDidDismiss={() => setShowFotoSheet(false)}
        buttons={[
          { text: 'Cambiar foto', icon: cameraOutline, handler: cambiarFotoPerfil },
          ...(imgSuscriptor
            ? [{ text: 'Quitar foto', icon: trashOutline, role: 'destructive' as const, handler: quitarFotoPerfil }]
            : []),
          { text: 'Cancelar', role: 'cancel' as const },
        ]}
      />

      <IonAlert
        isOpen={!!diag}
        header="Notificaciones"
        message={diag
          ? `Permiso: ${diag.permiso}

Token: ${diag.token ?? 'todavía no registrado (inicia sesión y acepta las notificaciones)'}${diag.error ? `

Error: ${diag.error}` : ''}`
          : ''}
        cssClass="alert-diagnostico"
        buttons={[
          ...(diag?.token ? [{ text: 'Copiar token', handler: copiarToken }] : []),
          { text: 'Cerrar', role: 'cancel' },
        ]}
        onDidDismiss={() => setDiag(null)}
      />

      <IonAlert
        isOpen={alertLogout}
        header="Cerrar sesión"
        message="¿Estás seguro de que deseas cerrar sesión?"
        buttons={[
          { text: 'Cancelar', role: 'cancel' },
          { text: 'Sí, salir', role: 'confirm', handler: cerrarSesion },
        ]}
        onDidDismiss={() => setAlertLogout(false)}
      />

      {/* ── Modal editar correo y teléfono ── */}
      <IonModal isOpen={modalEdit} onDidDismiss={() => setModalEdit(false)}
        breakpoints={[0, 1]} initialBreakpoint={1}>
        <IonHeader>
          <IonToolbar className="perfil-toolbar">
            <IonTitle>Editar datos</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => setModalEdit(false)}>Cancelar</IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className="perfil-content">
          <div className="edit-modal-body">

            <div className="edit-aviso">
              <IonIcon icon={alertCircleOutline} className="edit-aviso-icon" />
              <p>Puedes actualizar tu correo electrónico (preferiblemente gmail) y número de teléfono.</p>
            </div>

            <IonInput
              className="edit-inp"
              label="Correo electrónico"
              labelPlacement="floating"
              fill="outline"
              type="email"
              inputmode="email"
              value={nuevoEmail}
              onIonInput={e => setNuevoEmail(e.detail.value!)}
            />

            <IonInput
              className="edit-inp"
              label="Teléfono / Móvil"
              labelPlacement="floating"
              fill="outline"
              type="tel"
              inputmode="tel"
              value={nuevoMovil}
              onIonInput={e => setNuevoMovil(e.detail.value!)}
            />

            <IonButton expand="block" className="btn-guardar-perfil"
              onClick={guardarCambios}
              disabled={guardando || !nuevoEmail.trim() || !nuevoMovil.trim()}>
              {guardando
                ? <><IonSpinner name="crescent" style={{ marginRight: 8 }} />Guardando…</>
                : <><IonIcon icon={checkmarkCircleOutline} slot="start" />Guardar cambios</>
              }
            </IonButton>

          </div>
        </IonContent>
      </IonModal>

      <IonToast
        isOpen={!!toast}
        message={toast}
        duration={3500}
        position="top"
        color={toastColor}
        onDidDismiss={() => setToast('')}
      />
    </IonPage>
  );
};

export default Perfil;
