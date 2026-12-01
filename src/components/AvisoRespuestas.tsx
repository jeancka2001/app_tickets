import { useEffect, useState } from 'react';
import { IonButton } from '@ionic/react';
import { estadoAvisos, inicializarNotificaciones, registrarDispositivo, type EstadoAvisos } from '../utils/pushNotifications';

/* En la conversación: si el teléfono no puede recibir avisos, cuando el cliente ya escribió se le pide activarlos para
   enterarse de la respuesta. Si lo cierra, vuelve a salir al enviar otro mensaje. */
const AvisoRespuestas: React.FC<{ mensajesCliente: number }> = ({ mensajesCliente }) => {
  const [estado, setEstado] = useState<EstadoAvisos>('no');
  const [cerradoEn, setCerradoEn] = useState(-1);

  useEffect(() => {
    let vigente = true;
    estadoAvisos().then((e) => {
      if (!vigente) return;
      setEstado(e);
      if (e === 'activo') registrarDispositivo();
    });
    // Al volver de los Ajustes del teléfono se revisa otra vez
    const alVolver = () => { if (document.visibilityState === 'visible') estadoAvisos().then((e) => vigente && setEstado(e)); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { vigente = false; document.removeEventListener('visibilitychange', alVolver); };
  }, [mensajesCliente]);

  if (!mensajesCliente || cerradoEn === mensajesCliente || (estado !== 'preguntar' && estado !== 'bloqueado')) return null;

  return (
    <div className="sop-avisos" role="status">
      <span>
        {estado === 'preguntar'
          ? '🔔 Activa las notificaciones para avisarte cuando el equipo de T-ickets te responda.'
          : '🔔 Las notificaciones están apagadas: no podremos avisarte cuando te respondan. Actívalas en Ajustes del teléfono > Apps > T-ickets > Notificaciones.'}
      </span>
      <div>
        {estado === 'preguntar' && <IonButton size="small" onClick={async () => setEstado(await inicializarNotificaciones())}>Activar notificaciones</IonButton>}
        <IonButton size="small" fill="clear" onClick={() => setCerradoEn(mensajesCliente)}>Ahora no</IonButton>
      </div>
    </div>
  );
};

export default AvisoRespuestas;
