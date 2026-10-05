import { useEffect, useRef, useState } from 'react';
import { IonButton, IonIcon, IonSpinner, IonToast } from '@ionic/react';
import { fingerPrintOutline, lockClosedOutline } from 'ionicons/icons';
import { useHistory, useLocation } from 'react-router-dom';
import marcaTickets from '../images/MARCA_TICKETS.png';
import { obtenerCredencialesBiometricas } from '../utils/biometricAuth';
import { useAppLock } from '../context/AppLockContext';
import { cerrarSesionLocal } from '../utils/bloqueoSesion';
import './LockScreen.css';

/* Rutas públicas que nunca deben quedar tapadas por el bloqueo de huella,
   aunque exista otra sesión bloqueada en el mismo teléfono — no dependen de
   userData y su única credencial va en la propia URL (cédula+token). */
const RUTAS_EXENTAS = ['/asignar-asiento'];

const LockScreen: React.FC = () => {
  const { locked, unlock, sesionExpirada, confirmarExpiracion } = useAppLock();
  const history = useHistory();
  const location = useLocation();
  const [verificando, setVerificando] = useState(false);
  const intentadoAuto = useRef(false);
  const [avisoExpirada, setAvisoExpirada] = useState(false);

  const rutaExenta = RUTAS_EXENTAS.some((r) => location.pathname.startsWith(r));

  const intentarHuella = async () => {
    setVerificando(true);
    try {
      /* Ya hay una sesión válida (userData); la huella solo reconfirma identidad
         para volver a mostrar el contenido, sin volver a llamar al backend. */
      const creds = await obtenerCredencialesBiometricas();
      if (creds) unlock();
    } finally {
      setVerificando(false);
    }
  };

  useEffect(() => {
    if (locked && !rutaExenta && !intentadoAuto.current) {
      intentadoAuto.current = true;
      /* Pequeña espera: al volver de segundo plano o en arranque en frío el
         sensor a veces aún no está listo y el primer intento falla solo. */
      const t = setTimeout(intentarHuella, 400);
      return () => clearTimeout(t);
    }
    if (!locked) intentadoAuto.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked, rutaExenta]);

  /* Teléfonos sin huella: pasó el tiempo elegido y se cerró la sesión. */
  useEffect(() => {
    if (!sesionExpirada) return;
    confirmarExpiracion();
    if (!rutaExenta) {
      history.replace('/home');
      setAvisoExpirada(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesionExpirada]);

  const toastExpirada = (
    <IonToast
      isOpen={avisoExpirada}
      message="Tu sesión se cerró por inactividad. Vuelve a iniciar sesión."
      duration={3000}
      position="top"
      onDidDismiss={() => setAvisoExpirada(false)}
    />
  );

  if (!locked || rutaExenta) return toastExpirada;

  /* Se cierra la sesión (no solo se oculta el bloqueo): si solo se navegara
     a /home, el botón atrás de Android devolvía al contenido sin huella.
     Las credenciales con huella quedan guardadas para el próximo login. */
  const usarContrasena = () => {
    cerrarSesionLocal();
    unlock();
    history.replace('/home');
  };

  return (
    <div className="lock-screen">
      <img src={marcaTickets} alt="T-ickets" className="lock-logo" />
      <div className="lock-card">
        <IonIcon icon={lockClosedOutline} className="lock-icon" />
        <h2 className="lock-title">Sesión bloqueada</h2>
        <p className="lock-sub">Usa tu huella para continuar</p>

        <IonButton expand="block" className="lock-btn-huella" onClick={intentarHuella} disabled={verificando}>
          {verificando
            ? <><IonSpinner name="crescent" className="btn-spinner" /> Verificando…</>
            : <><IonIcon icon={fingerPrintOutline} slot="start" /> Ingresar con huella</>
          }
        </IonButton>

        <IonButton expand="block" fill="clear" className="lock-btn-clave" onClick={usarContrasena}>
          Usar usuario y contraseña
        </IonButton>
      </div>
    </div>
  );
};

export default LockScreen;
