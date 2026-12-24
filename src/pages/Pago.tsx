import { calcularComisionExtra } from '../utils/comisionExtra';
import { useState, useRef, useEffect } from 'react';
import marcaTickets from '../images/MARCA_TICKETS.png';
import {
  IonContent, IonHeader, IonPage, IonTitle, IonToolbar,
  IonButtons, IonBackButton, IonButton, IonSpinner, IonIcon,
  IonModal, IonActionSheet,
} from '@ionic/react';
import { useLocation, useHistory } from 'react-router-dom';
import ZoomableImage from '../components/ZoomableImage';
import { marcarOrdenCreada } from '../utils/ordenCreada';
import { deslizarSiNoSeVe } from '../utils/deslizarABoton';
import { obtenerImagen, type OrigenImagen } from '../utils/elegirImagen';
import {
  checkmarkCircleOutline, openOutline, cameraOutline,
  copyOutline, checkmarkOutline, alertCircleOutline,
  closeCircleOutline, logoWhatsapp, chevronBackOutline, mailOutline,
  qrCodeOutline, linkOutline, shareSocialOutline, imageOutline, closeOutline,
  imagesOutline, documentOutline,
} from 'ionicons/icons';
import axios from 'axios';
import { MS_LOGIN_AUTH_HEADERS } from '../utils/msLoginAuth';
import { obtenerMetodosPagoActivos } from '../utils/metodosPago';
import { usePendientes } from '../context/PendientesContext';
import { qrDunaSrc, compartirQrDuna, puedeCompartirQr } from '../utils/dunaQr';
import { FORMA_PAGO_GRATIS } from '../utils/localidadGratis';
import './Pago.css';

interface PagoState {
  idLocalidad: string;
  codigoEvento: string;
  idPrecio: number;
  nombreEvento: string;
  localidadNombre: string;
  precio: number;
  cantidad: number;
  idSillas: number[];
  comisionBoleto: number;
  iva: string;
  // Comision adicional del evento (utils/comisionExtra.ts)
  comisionExtraNombre?: string | null;
  comisionExtraTipo?: string | null;
  comisionExtraValor?: string | number | null;
  // x2 / Promo 2x1: entradas por cada precio (1 = normal); cantidad = entradas. Codigo de la opcion de compra elegida
  factorBoletos?: number;
  modalidadCodigo?: string;
  // Localidad gratis: se pide con el metodo "Gratis" (sin pagar, hasta maxGratis por persona)
  gratis?: boolean;
  maxGratis?: number;
}

interface OcrExtracto {
  numero_comprobante?: string;
  referencia?: string;
  monto?: string | number;
  fecha?: string;
  banco_emisor?: string;
  banco_receptor?: string;
  nombre_receptor?: string;
  estado?: string;
  validacion?: {
    nivel_sospecha?: string;
    posible_adulteracion?: boolean;
  };
}

const API_HDR = {
  ...MS_LOGIN_AUTH_HEADERS,
  'Content-Type': 'application/json',
};
const URL_BASE = 'https://api.t-ickets.com/ms_login/api/v1';

interface MetodoItem {
  key: string;
  label: string;
  pct: number;
  desc: string;
  /* Si en este método se cobra el "Servicio Em. por Boleto" (comision_boleto
     de la localidad). Lo configura el admin por evento+método en la web
     (ComisionBoletoPanel → comision_boleto_metodos_evento) y el backend lo
     resuelve en metodos_pago_activos; sin restricción viene en true. */
  aplicaComisionBoleto: boolean;
}

/* Todos los métodos que el admin activa/desactiva y les configura la
   comisión (global y por evento) desde ConfiguracionPagos en la web —
   incluye tanto las pasarelas como los métodos manuales, porque desde
   la migración "config_metodos_manuales" (27-ago-2026) también son
   filas reales de configuracion_pagos, con el mismo switch
   activo/inactivo y comisión que PagoPlux/Payphone/Duna.
   "configMetodo" es el nombre exacto que usa configuracion_pagos en el
   backend; puede diferir de la key/etiqueta que usa esta pantalla.

   OJO: la opción pública "Transferencia/Deposito" en ModalFormasPago.js
   (web, checkout de cliente — clienteInfo()==null) manda forma_pago
   "Transferencia", NO "Deposito" — ese último radio existe en el mismo
   componente pero queda oculto con "d-none" y solo lo usa el flujo
   interno de venta en punto de venta (clienteInfo()!=null). Por eso acá
   la key de UI "Deposito" se resuelve contra configMetodo "Transferencia"
   (8% por defecto) y no contra "Deposito" (0% por defecto) — eran filas
   distintas en configuracion_pagos y estábamos leyendo la que no aplica
   al comprador final, de ahí que en la app la comisión saliera en 0%.
   Igual "Banco Guayaquil" en la app es el método "Efectivo" del admin.
   Comisión por defecto = valor sembrado en la tabla (fallback solo si
   falla la consulta en vivo). */
const METODOS_CONFIGURABLES: { key: string; configMetodo: string; label: string; pctDefault: number }[] = [
  { key: 'PagoPlux',        configMetodo: 'PagoPlux',      label: 'Tarjeta de crédito / débito', pctDefault: 0.11 },
  { key: 'Payphone',        configMetodo: 'Payphone',      label: 'Payphone',                     pctDefault: 0.11 },
  { key: 'Duna',            configMetodo: 'Duna',          label: 'Duna / Banco Pichincha',        pctDefault: 0.11 },
  { key: 'Deposito',        configMetodo: 'Transferencia', label: 'Transferencia / Depósito',      pctDefault: 0.08 },
  { key: 'Banco Guayaquil', configMetodo: 'Efectivo',      label: 'Banco Guayaquil App',           pctDefault: 0.08 },
];

/* Imagen de referencia para pagar por transferencia/depósito (botón
   "Abrir imagen" en la fase de depósito). */
const IMAGEN_TRANSFERENCIA = 'https://inbox.send.ec/api/upload?file=image/whatsapp-image-1790696998196.jpg';

const WHATSAPP_SOPORTE = 'https://api.whatsapp.com/send?phone=593999070572';

const CUENTAS = [
  { banco: 'Banco Pichincha', cuenta: '2100298093', ruc: '0993377293001', tipo: 'Corriente'   },
  { banco: 'Banco Guayaquil',  cuenta: '18057352',   ruc: '0993377293001', tipo: 'Corriente' },
];

const getUserData = () => {
  try { return JSON.parse(localStorage.getItem('userData') || '{}'); }
  catch { return {}; }
};

/* seleccion → resumen (revisar y confirmar) → deposito | bg | exito */
type Fase = 'seleccion' | 'resumen' | 'deposito' | 'bg' | 'exito';

/* Pantalla de carga al registrar la compra o el pago: dura al menos esto
   aunque el servidor responda al instante (p.ej. transferencia), para que
   no parezca que "no pasó nada". */
const DURACION_MIN_CARGA_MS = 2000;
const MENSAJES_CARGA = ['Registrando tu compra…', 'Verificando los datos…', '¡Ya casi está!'];

/* Pasarelas cuyo link de pago el backend además envía por correo al cliente
   (enviarCorreoLinkPago en MS-LOGIN-BOLETERIA/functionPagos.js). Duna NO
   manda correo hoy, por eso no se le muestra el aviso. */
const METODOS_LINK_POR_CORREO = ['PagoPlux', 'Payphone'];

const Pago: React.FC = () => {
  const location = useLocation<PagoState>();
  const history  = useHistory();
  const { refreshPendientes } = usePendientes();
  const st = location.state ?? ({} as PagoState);
  const ud = getUserData();
  /* Localidad gratis: un solo "metodo" (Gratis), todo en $0.00 y los boletos llegan al correo */
  const esGratis = !!st.gratis;

  /* ── Selección ── */
  const [metodo, setMetodo]     = useState('');
  /* Deuna: "link" abre la app de Deuna al instante en este teléfono; "qr"
     genera un código para que lo pague otra persona/otro teléfono. El QR
     queda guardado en la orden y se puede volver a ver en Compras. */
  const [dunaModo, setDunaModo] = useState<'link' | 'qr'>('link');
  const [metodosDisponibles, setMetodosDisponibles] = useState<MetodoItem[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError]       = useState('');
  const [urlPago, setUrlPago]   = useState('');
  const [fase, setFase]         = useState<Fase>('seleccion');
  /* Orden ya generada (pantalla final): al retroceder se debe llegar a
     Eventos, no a los asientos (ver utils/ordenCreada.ts). */
  useEffect(() => {
    if (fase === 'deposito' || fase === 'bg' || fase === 'exito') marcarOrdenCreada();
  }, [fase]);
  const [idRegistro, setIdRegistro] = useState<number | null>(null);
  const [procesandoCompra, setProcesandoCompra] = useState(false);
  const [verImagenTransf, setVerImagenTransf] = useState(false);

  const [mensajeCargaIdx, setMensajeCargaIdx] = useState(0);

  useEffect(() => {
    if (!procesandoCompra) { setMensajeCargaIdx(0); return; }
    const t = setInterval(() => setMensajeCargaIdx(i => (i + 1) % MENSAJES_CARGA.length), 900);
    return () => clearInterval(t);
  }, [procesandoCompra]);

  const conCargaMinima = async (fn: () => Promise<void>) => {
    setProcesandoCompra(true);
    const inicio = Date.now();
    try {
      await fn();
    } finally {
      const resta = DURACION_MIN_CARGA_MS - (Date.now() - inicio);
      if (resta > 0) await new Promise(r => setTimeout(r, resta));
      setProcesandoCompra(false);
    }
  };


  /* Trae, igual que ModalFormasPago.js/ModalPago.js en la web, qué
     pasarelas están activas y su comisión bancaria configurada — así si
     el admin desactiva una pasarela o cambia el % en el panel web, la
     app lo refleja sin necesidad de actualizar la app. Se manda el
     codigoEvento para que aplique, si existe, la comisión específica de
     ese evento configurada en "Comisión por evento" (en vez de la
     comisión global del método). */
  useEffect(() => {
    let cancelado = false;
    if (esGratis) {
      setMetodosDisponibles([{
        key: FORMA_PAGO_GRATIS, label: 'Boletos gratis', pct: 0, aplicaComisionBoleto: false,
        desc: `Sin costo · máximo ${Math.max(1, Number(st.maxGratis) || 2)} por persona`,
      }]);
      setMetodo(FORMA_PAGO_GRATIS);
      return;
    }
    (async () => {
      const activos = await obtenerMetodosPagoActivos(st.codigoEvento);
      const porMetodo = new Map(activos.map(a => [a.metodo, a]));
      const lista: MetodoItem[] = METODOS_CONFIGURABLES
        .filter(m => activos.length === 0 || porMetodo.get(m.configMetodo)?.activo)
        .map(m => {
          const pct = porMetodo.get(m.configMetodo)?.comision_porcentaje ?? m.pctDefault;
          const desc = m.key === 'Deposito'
            ? (pct > 0 ? `+${Math.round(pct * 100)}% · aprobación manual` : 'Aprobación manual')
            : `+${Math.round(pct * 100)}% comisión procesamiento`;
          const aplicaComisionBoleto = porMetodo.get(m.configMetodo)?.aplica_comision_boleto ?? true;
          return { key: m.key, label: m.label, pct, desc, aplicaComisionBoleto };
        });
      if (cancelado) return;
      setMetodosDisponibles(lista);
      setMetodo(prev => prev || lista[0]?.key || '');
    })();
    return () => { cancelado = true; };
  }, [st.codigoEvento, esGratis, st.maxGratis]);

  /* ── Depósito ── */
  const inputRef       = useRef<HTMLInputElement>(null);
  const [imagenLocal,  setImagenLocal]  = useState<string | null>(null);
  const [imagenUrl,    setImagenUrl]    = useState<string | null>(null);
  const [analizando,   setAnalizando]   = useState(false);
  const [ocr,          setOcr]          = useState<OcrExtracto | null>(null);
  const [ocrError,     setOcrError]     = useState(false);
  const [copiado,      setCopiado]      = useState<string | null>(null);
  const [enviandoPago, setEnviandoPago] = useState(false);
  const [errorDep,     setErrorDep]     = useState('');

  /* Si el botón principal de la fase quedó debajo del borde de la pantalla
     (teléfonos chicos), se desliza hasta abajo para que se vea:
     - seleccion: "Confirmar", cuando ya cargaron los métodos de pago,
     - resumen: "Confirmar y pagar",
     - deposito: "Enviar comprobante", recién cuando el comprobante ya se
       analizó (antes el cliente tiene que ver las cuentas y subirlo),
     - bg / exito: los botones finales ("Ver mis compras"…). */
  const contentRef = useRef<HTMLIonContentElement>(null);
  const metodosListos = metodosDisponibles !== null;
  const comprobanteListo = !!imagenUrl && !analizando;
  useEffect(() => {
    if (procesandoCompra) return;
    if (fase === 'seleccion' && !metodosListos) return;
    if (fase === 'deposito' && !comprobanteListo) return;
    const selector = fase === 'exito' ? '.pago-exito ion-button:last-of-type' : '.btn-confirmar';
    return deslizarSiNoSeVe(contentRef.current, selector);
  }, [fase, metodosListos, comprobanteListo, procesandoCompra]);

  const met = metodosDisponibles?.find(x => x.key === metodo)
    ?? { key: '', label: '', pct: 0, desc: '', aplicaComisionBoleto: true };

  const esQrDuna = metodo === 'Duna' && dunaModo === 'qr';
  /* QR ya generado (pantalla de éxito): se reconoce por el contenido de la
     url que devolvió el backend, no solo por el modo elegido. */
  const qrExito = metodo === 'Duna' ? qrDunaSrc(urlPago) : null;

  const compartirQr = async () => {
    if (!qrExito) return;
    try {
      await compartirQrDuna(qrExito, idRegistro);
    } catch (e) {
      if (/cancel|in progress/i.test(String((e as Error)?.message ?? e))) return;
      setError('No se pudo compartir el código QR.');
    }
  };

  /* Convertir siempre a number — location.state puede venir como string
     cuando Ionic reutiliza la página en la pila de navegación */
  const precioNum   = esGratis ? 0 : Number(st.precio || 0);
  const cantidadNum = Number(st.cantidad      || 1);
  const comBoleto   = esGratis ? 0 : Number(st.comisionBoleto || 0);
  // x2 / Promo 2x1: se cobra un precio por cada "factor" entradas (igual que la pagina y la app de venta)
  const factorNum     = Math.max(1, Math.min(10, Math.floor(Number(st.factorBoletos) || 1)));
  const cantidadCobro = factorNum > 1 ? Math.ceil(cantidadNum / factorNum) : cantidadNum;

  const subtotal         = precioNum * cantidadCobro;
  /* El backend (registraCompra) guarda lo que se le manda: si este método
     no cobra emisión por boleto para el evento, va en 0 en total y detalle.
     La emisión sigue siendo por entrada (con x2: factor por cada precio). */
  const comisionServicio = met.aplicaComisionBoleto ? cantidadCobro * comBoleto * factorNum : 0;
  const ivaRate          = parseFloat((st.iva || '1.00').replace('1.', '0.'));
  const ivaImporte       = subtotal * ivaRate;
  const comisionBancaria = (subtotal + ivaImporte) * met.pct;
  // Comision adicional del evento: $ por boleto o % del subtotal; sin IVA ni comision bancaria encima. Gratis: nada
  const comisionExtra    = esGratis ? { monto: 0, nombre: '' } : calcularComisionExtra(st, subtotal, cantidadNum);
  const total            = subtotal + comisionServicio + ivaImporte + comisionBancaria + comisionExtra.monto;

  const copiar = (texto: string, id: string) => {
    navigator.clipboard.writeText(texto).then(() => {
      setCopiado(id);
      setTimeout(() => setCopiado(null), 2000);
    }).catch(() => {});
  };

  /* ── Crear orden ── (desde el resumen, con pantalla de carga) */
  const confirmar = () => conCargaMinima(registrarCompra);

  const registrarCompra = async () => {
    setCargando(true);
    setError('');
    try {
      const payload = {
        id_usuario:  ud.id || ud.id_usuario || 0,
        cedula:      ud.cedula || '',
        email:       metodo === 'Deposito' ? 'pending.aprobacion@no-mail.local' : (ud.email || ''),
        /* "Deposito" es solo la key interna de esta pantalla (controla qué
           fase/UI mostrar) — al backend se manda "Transferencia", que es
           lo que realmente envía ModalFormasPago.js en el checkout
           público de la web para esta misma opción (ver comentario en
           METODOS_CONFIGURABLES). "Banco Guayaquil" en la app == "Efectivo"
           en el admin/backend. */
        forma_pago: esGratis ? FORMA_PAGO_GRATIS
          : metodo === 'Banco Guayaquil' ? 'Efectivo'
          : metodo === 'Deposito' ? 'Transferencia'
          : metodo,
        concierto: [{
          nombreConcierto:     st.nombreEvento    || '',
          id_localidad:        st.idLocalidad,
          idespaciolocalida:   st.idPrecio        || 0,
          CODIGEVENTO:         st.codigoEvento    || '',
          cantidad:            st.cantidad        || 1,
          // x2: el backend arma las entradas como paquetes x factor (y valida sillas de a pares por mesa o fila)
          cantidad_paquetes:   cantidadCobro,
          factor_boletos:      factorNum,
          ...(st.modalidadCodigo ? { modalidad_codigo: st.modalidadCodigo } : {}),
          localidad_nombre:    st.localidadNombre || '',
          localidad_precio:    precioNum,
          comision_por_boleto: comisionServicio.toFixed(2),
          iva:                 ivaImporte.toFixed(2),
          discapacida:         false,
          menor:               false,
          naipes:              false,
          id_sillas:           st.idSillas        || [],
        }],
        valores: {
          total:             total.toFixed(2),
          comision:          comisionServicio.toFixed(2),
          subtotal:          subtotal.toFixed(2),
          comision_bancaria: comisionBancaria.toFixed(2),
          description:       st.localidadNombre || '',
          iva:               ivaImporte.toFixed(2),
          comision_extra:        comisionExtra.monto.toFixed(2),
          comision_extra_nombre: comisionExtra.nombre,
        },
        transaccion: '',
        /* El backend decide QR vs deeplink de Deuna por el canal: "Web" →
           QR, cualquier otro → link (LinkPagoDuna). Mismo criterio que la
           web y la app de ventas. Efecto secundario: esa orden queda con
           canal "Web" en los reportes. */
        canal: esQrDuna ? 'Web' : 'app',
      };

      const { data } = await axios.post(`${URL_BASE}/registraCompra`, payload, { headers: API_HDR });

      /* ── Banco Guayaquil: recaudación presencial ──────────────────────
         Solo mostramos el código (cédula) con instrucciones. No abrimos
         ninguna URL ni procesamos respuesta adicional. Si el backend
         devuelve explícitamente success:false con mensaje, mostramos error. */
      if (metodo === 'Banco Guayaquil') {
        if (data?.success === false && data?.message) {
          setError(data.message);
        } else {
          refreshPendientes();
          setFase('bg');
        }
        return;
      }

      if (data.success || data.idRegistro) {
        /* La orden nace "Pendiente": se refresca el contador ya mismo para
           que Eventos bloquee otra compra hasta pagarla o anularla (antes
           solo se refrescaba al montar el Dashboard o entrar a Compras). */
        refreshPendientes();
        setIdRegistro(data.idRegistro || data.id || 0);
        if (metodo === 'Deposito') {
          setFase('deposito');
        } else {
          /* En modo QR la "url" es la imagen del código, no una página: no se abre. */
          if (data.url) { setUrlPago(data.url); if (!esQrDuna) window.open(data.url, '_system'); }
          setFase('exito');
        }
      } else {
        setError(data.message ?? 'No se pudo procesar el pago. Intenta de nuevo.');
      }
    } catch (err: unknown) {
      setError(
        axios.isAxiosError(err) && err.response?.data?.message
          ? err.response.data.message
          : 'Error de conexión. Verifica tu internet e intenta de nuevo.'
      );
    } finally {
      setCargando(false);
    }
  };

  /* ── Subir imagen + OCR ──
     El comprobante puede venir de 3 lados (menú "Subir comprobante"):
     cámara, galería (plugin Camera) o un archivo del teléfono (<input>).
     Los tres terminan en procesarComprobante. */
  const [elegirOrigen, setElegirOrigen] = useState(false);

  const desdeCamara = async (origen: OrigenImagen) => {
    const file = await obtenerImagen(origen);
    if (file) procesarComprobante(file);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (inputRef.current) inputRef.current.value = '';
    if (file) procesarComprobante(file);
  };

  const procesarComprobante = async (file: File) => {

    const reader = new FileReader();
    reader.onload = (ev) => setImagenLocal(ev.target?.result as string);
    reader.readAsDataURL(file);

    setImagenUrl(null);
    setOcr(null);
    setOcrError(false);
    setErrorDep('');
    setAnalizando(true);

    try {
      // 1. Subir imagen
      const form = new FormData();
      form.append('file', file);
      const { data: up } = await axios.post('https://codigomarret.online/upload/api/img', form);
      if (!up.success) throw new Error('upload_failed');
      const url: string = up.url || '';
      if (!url) throw new Error('no_url');
      setImagenUrl(url);

      // 2. OCR
      const { data: ocrResp } = await axios.post(
        'https://api.t-ickets.com/mikroti/Boleteria/imagenocr/analizar',
        { url_imagen: url, request_id: String(Date.now()), guardar_bd: false },
        { headers: { 'Content-Type': 'application/json' } }
      );

      const extraido = (ocrResp?.data ?? {}) as OcrExtracto;
      setOcr(extraido);
    } catch {
      setOcrError(true);
      setErrorDep('No se pudo analizar la imagen. Intenta tomar la foto con mejor iluminación.');
    } finally {
      setAnalizando(false);
    }
  };

  /* ── Confirmar pago con datos OCR ── (con pantalla de carga) */
  const confirmarDeposito = (forzarRevision = false) => {
    if (!imagenUrl) { setErrorDep('Adjunta la imagen del comprobante.'); return; }
    return conCargaMinima(() => enviarDeposito(forzarRevision));
  };

  const enviarDeposito = async (forzarRevision: boolean) => {
    setEnviandoPago(true);
    setErrorDep('');
    try {
      const { data } = await axios.post(
        `${URL_BASE}/registraPagos`,
        {
          id:                idRegistro,
          id_usuario:        ud.id || ud.id_usuario || 0,
          forma_pago:        'Deposito',
          link_comprobante:  imagenUrl,
          numeroTransaccion: numTxDep,
          estado:            (!forzarRevision && esOCRFuerte) ? 'Pagado' : 'Comprobar',
          banco:             bancoDep,
          bancos:            bancoDep,
          cedula:            ud.cedula || '',
          total_pago:        total.toFixed(2),
        },
        { headers: API_HDR }
      );
      if (data.success) {
        setFase('exito');
      } else {
        setErrorDep(data.message ?? 'No se pudo registrar el pago. Intenta de nuevo.');
      }
    } catch {
      setErrorDep('Error de conexión al confirmar el pago.');
    } finally {
      setEnviandoPago(false);
    }
  };

  /* Variables derivadas para la fase depósito */
  const numTxDep   = String(ocr?.numero_comprobante || ocr?.referencia || '').trim();
  const bancoDep   = String(ocr?.banco_emisor || ocr?.banco_receptor || '').trim();
  const montoOCR   = Number(ocr?.monto);
  const montoOk    = Number.isFinite(montoOCR) && Math.abs(montoOCR - total) <= 0.05;
  const ocrOk      = String(ocr?.estado || '').toLowerCase() === 'aprobado';
  const nivelSosp  = String(ocr?.validacion?.nivel_sospecha || '').toLowerCase();
  const adulter    = Boolean(ocr?.validacion?.posible_adulteracion);
  const esOCRFuerte = ocr !== null && ocrOk && nivelSosp === 'bajo' && !adulter && montoOk && numTxDep.length >= 4;

  /* ── Un único IonPage siempre montado — evita blank screen en Ionic ── */
  return (
    <IonPage>
      <IonHeader>
        <IonToolbar className="pago-toolbar">
          {fase === 'seleccion' && (
            <IonButtons slot="start">
              <IonBackButton defaultHref="/dashboard/eventos" text="" />
            </IonButtons>
          )}
          {fase === 'resumen' && (
            <IonButtons slot="start">
              <IonButton onClick={() => setFase('seleccion')} disabled={procesandoCompra}>
                <IonIcon icon={chevronBackOutline} slot="icon-only" />
              </IonButton>
            </IonButtons>
          )}
          <IonTitle>
            {fase === 'exito'    ? (esGratis ? 'Boletos confirmados' : 'Pago registrado')
              : fase === 'resumen'  ? 'Resumen de compra'
              : fase === 'deposito' ? 'Realizar transferencia'
              : fase === 'bg'       ? 'Código de pago'
              : 'Confirmar pago'}
          </IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="pago-content" ref={contentRef}>
        <div aria-hidden="true" className="page-watermark">
          <img src={marcaTickets} alt="" />
        </div>

        {/* ─── ÉXITO ─── */}
        {fase === 'exito' && (
          <div className="pago-exito">
            <IonIcon icon={checkmarkCircleOutline} className="pago-exito-icon" />
            <h2>{esGratis ? '¡Listo!' : '¡Pedido registrado!'}</h2>
            {esGratis
              ? <p>Tus boletos gratis ya están confirmados. Te llegan en unos minutos a {ud.email ? <strong>{ud.email}</strong> : 'tu correo'} y también los ves en Mis compras.</p>
              : metodo === 'Deposito'
              ? <p>Tu comprobante fue recibido. Verificaremos tu pago y activaremos tus boletos en breve.</p>
              : qrExito
                ? <p>Escanea este código con la app de Deuna o de tu banco (desde cualquier teléfono) para completar el pago. También lo encuentras en Compras.</p>
                : <p>Completa tu pago en la pasarela. Si no se abrió automáticamente, usa el botón de abajo.</p>
            }
            {qrExito && (
              <div className="duna-qr-wrap">
                <img src={qrExito} alt="Código QR de pago Deuna" className="duna-qr-img" />
              </div>
            )}
            {qrExito && puedeCompartirQr() && (
              <IonButton fill="outline" className="btn-volver-inicio" onClick={compartirQr}>
                <IonIcon icon={shareSocialOutline} slot="start" />
                Compartir código QR
              </IonButton>
            )}
            {metodo !== 'Deposito' && urlPago && METODOS_LINK_POR_CORREO.includes(metodo) && (
              <div className="pago-aviso-correo">
                <IonIcon icon={mailOutline} />
                <span>
                  También te enviamos el link de pago a tu correo
                  {ud.email ? <> <strong>{ud.email}</strong></> : null}. Revisa tu bandeja de entrada o spam.
                </span>
              </div>
            )}
            {urlPago && !qrExito && (
              <IonButton className="btn-ir-pago" href={urlPago} target="_blank">
                <IonIcon icon={openOutline} slot="start" />
                Ir al pago
              </IonButton>
            )}
            {metodo === 'Deposito' && (
              <IonButton fill="outline" className="btn-whatsapp"
                onClick={() => window.open(WHATSAPP_SOPORTE, '_blank')}>
                <IonIcon icon={logoWhatsapp} slot="start" />
                Contactar por WhatsApp
              </IonButton>
            )}
            <IonButton fill="outline" className="btn-volver-inicio"
              onClick={() => history.replace('/dashboard/compras')}>
              Ver mis compras
            </IonButton>
          </div>
        )}

        {/* ─── DEPÓSITO ─── */}
        {fase === 'deposito' && (
          <div className="pago-container">

            <div className="pago-card dep-total-card">
              <p className="dep-total-label">Total a transferir</p>
              <p className="dep-total-monto">${total.toFixed(2)}</p>
              <p className="dep-total-sub">{st.nombreEvento || '—'}</p>
            </div>

            <IonButton expand="block" fill="outline" className="btn-abrir-imagen"
              onClick={() => setVerImagenTransf(true)}>
              <IonIcon icon={imageOutline} slot="start" />
              Abrir imagen
            </IonButton>

            <div className="pago-card">
              <h3 className="pago-card-title">Cuentas bancarias</h3>
              {CUENTAS.map(c => (
                <div key={c.banco} className="dep-cuenta">
                  <div className="dep-cuenta-head">
                    <span className="dep-banco-nombre">{c.banco}</span>
                    <span className="dep-cuenta-tipo">{c.tipo}</span>
                  </div>
                  <div className="dep-dato-fila">
                    <div>
                      <p className="dep-dato-lbl">Número de cuenta</p>
                      <p className="dep-dato-val">{c.cuenta}</p>
                    </div>
                    <button className="dep-copy-btn"
                      onClick={() => copiar(c.cuenta, `cta-${c.banco}`)}>
                      <IonIcon icon={copiado === `cta-${c.banco}` ? checkmarkOutline : copyOutline} />
                      <span>{copiado === `cta-${c.banco}` ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                  <div className="dep-dato-fila">
                    <div>
                      <p className="dep-dato-lbl">RUC beneficiario</p>
                      <p className="dep-dato-val">{c.ruc}</p>
                    </div>
                    <button className="dep-copy-btn"
                      onClick={() => copiar(c.ruc, `ruc-${c.banco}`)}>
                      <IonIcon icon={copiado === `ruc-${c.banco}` ? checkmarkOutline : copyOutline} />
                      <span>{copiado === `ruc-${c.banco}` ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pago-card">
              <h3 className="pago-card-title">Comprobante de transferencia</h3>

              <input type="file" accept="image/*" ref={inputRef}
                style={{ display: 'none' }} onChange={handleImageChange} />

              {imagenLocal ? (
                <div className="dep-preview">
                  <img src={imagenLocal} alt="Comprobante" className="dep-preview-img" />
                  {!analizando && (
                    <button className="dep-change-btn" onClick={() => setElegirOrigen(true)}>
                      Cambiar imagen
                    </button>
                  )}
                </div>
              ) : (
                <div className="dep-upload-area" onClick={() => setElegirOrigen(true)}>
                  <IonIcon icon={cameraOutline} className="dep-upload-icon" />
                  <p className="dep-upload-texto">Toca para tomar foto o subir imagen</p>
                  <p className="dep-upload-sub">Captura el comprobante de tu transferencia</p>
                </div>
              )}

              {analizando && (
                <div className="dep-ocr-loading">
                  <IonSpinner name="crescent" />
                  <span>Analizando comprobante</span>
                </div>
              )}

              {ocrError && !analizando && (
                <div className="dep-ocr-chip dep-ocr-chip-error">
                  <IonIcon icon={closeCircleOutline} />
                  <span>No se pudo leer el comprobante. Intenta con mejor iluminación.</span>
                </div>
              )}

              {ocr && !analizando && (
                <div className="dep-ocr-panel">
                  <div className={`dep-ocr-estado ${ocrOk ? 'dep-ocr-ok' : 'dep-ocr-warn'}`}>
                    <IonIcon icon={ocrOk ? checkmarkCircleOutline : alertCircleOutline} />
                    <span>{ocrOk ? 'Comprobante verificado' : 'Requiere revisión manual'}</span>
                  </div>
                  <div className="dep-ocr-datos">
                    {numTxDep && (
                      <div className="dep-ocr-dato">
                        <span className="dep-ocr-lbl">N° Transacción</span>
                        <span className="dep-ocr-val">{numTxDep}</span>
                      </div>
                    )}
                    {ocr.monto !== undefined && (
                      <div className="dep-ocr-dato">
                        <span className="dep-ocr-lbl">Monto detectado</span>
                        <span className={`dep-ocr-val ${montoOk ? 'dep-ocr-monto-ok' : 'dep-ocr-monto-err'}`}>
                          ${Number(ocr.monto).toFixed(2)}{montoOk ? ' ✓' : ' — difiere del total'}
                        </span>
                      </div>
                    )}
                    {(ocr.banco_emisor || ocr.banco_receptor) && (
                      <div className="dep-ocr-dato">
                        <span className="dep-ocr-lbl">Banco</span>
                        <span className="dep-ocr-val">{ocr.banco_emisor || ocr.banco_receptor}</span>
                      </div>
                    )}
                    {ocr.fecha && (
                      <div className="dep-ocr-dato">
                        <span className="dep-ocr-lbl">Fecha</span>
                        <span className="dep-ocr-val">{ocr.fecha}</span>
                      </div>
                    )}
                    {ocr.nombre_receptor && (
                      <div className="dep-ocr-dato">
                        <span className="dep-ocr-lbl">Beneficiario</span>
                        <span className="dep-ocr-val">{ocr.nombre_receptor}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {errorDep && <p className="pago-error">{errorDep}</p>}

            {/* Un solo botón: si el OCR validó todo, el pago entra como "Pagado";
                si no, va igual pero a revisión ("Comprobar") — el cliente no
                necesita elegir, solo enviar su comprobante. */}
            <IonButton expand="block" className="btn-confirmar"
              onClick={() => confirmarDeposito(!esOCRFuerte)}
              disabled={!imagenUrl || analizando || enviandoPago}>
              Enviar comprobante
            </IonButton>

            <p className="pago-disclaimer">
              Tu pago será verificado y recibirás confirmación por correo electrónico.
            </p>
          </div>
        )}

        {/* ─── Efectivo / RECAUDACIÓN ─── */}
        {fase === 'bg' && (
          <div className="pago-container">

            {/* Cabecera orden */}
            <div className="bg-orden-header">
              <p className="bg-orden-label">Orden generada correctamente</p>
              <p className="bg-orden-sub">
                ¡Estás a punto de finalizar tu compra en T-ickets!
              </p>
            </div>

            {/* Card código */}
            <div className="pago-card bg-codigo-card">
              <div className="bg-servicio-bar">
                <span className="bg-servicio-titulo">Servicio Recaudación</span>
                <span className="bg-servicio-empresa">Empresa: Comnet · Speed · T-ickets</span>
              </div>
              <div className="bg-codigo-row">
                <div className="bg-codigo-col">
                  <span className="bg-col-label">CÓDIGO DE PAGO</span>
                  <span className="bg-col-valor bg-codigo-val">{ud.cedula || '—'}</span>
                </div>
                <div className="bg-codigo-col">
                  <span className="bg-col-label">MONTO A PAGAR</span>
                  <span className="bg-col-valor bg-monto-val">${total.toFixed(2)}</span>
                </div>
              </div>
              <button className="dep-copy-btn bg-copiar-btn"
                onClick={() => copiar(ud.cedula || '', 'bg-code')}>
                <IonIcon icon={copiado === 'bg-code' ? checkmarkOutline : copyOutline} />
                <span>{copiado === 'bg-code' ? 'Código copiado' : 'Copiar código'}</span>
              </button>
            </div>

            {/* Instrucciones */}
            <div className="pago-card">
              <h3 className="pago-card-title">Cómo realizar el pago</h3>
              <ol className="bg-pasos">
                <li className="bg-paso">
                  Dirígete a un punto de pago: <strong>Banco del Barrio, Banco Guayaquil, BienMovil, Facilito</strong> o cualquier red de recaudación.
                </li>
                <li className="bg-paso">
                  Indica que vas a realizar un pago a la empresa: <strong>COMNET - SPEED</strong>
                </li>
                <li className="bg-paso">
                  Proporciona tu número de cédula <strong>{ud.cedula}</strong> como código de pago.
                </li>
                <li className="bg-paso">
                  Cancela el valor de <strong>${total.toFixed(2)}</strong>
                </li>
                <li className="bg-paso">
                  Una vez realizado el pago, tus boletos llegarán al correo <strong>{ud.email}</strong>
                </li>
              </ol>
            </div>

            {/* Canales disponibles */}
            <div className="pago-card">
              <h3 className="pago-card-title">Canales disponibles</h3>
              <div className="bg-canales">
                {['Banco del Barrio', 'Banco Guayaquil App', 'BienMovil', 'Mi Comisariato', 'Facilito', 'Farmacias'].map(c => (
                  <span key={c} className="bg-canal-chip">{c}</span>
                ))}
              </div>
            </div>

            <IonButton expand="block" className="btn-confirmar"
              onClick={() => history.replace('/dashboard/compras')}>
              Ver mis compras
            </IonButton>

            <p className="pago-disclaimer">
              Tu orden quedará activa por 24 horas. Luego del pago, tus boletos se activarán automáticamente.
            </p>
          </div>
        )}

        {/* ─── SELECCIÓN ─── */}
        {fase === 'seleccion' && (
          <div className="pago-container">

            <div className="pago-card">
              <h3 className="pago-card-title">Resumen de compra</h3>
              <p className="pago-evento-nombre">{st.nombreEvento || '—'}</p>
              <div className="pago-fila">
                <span className="pago-lbl">Localidad</span>
                <span className="pago-val">{st.localidadNombre || '—'}</span>
              </div>
              <div className="pago-fila">
                <span className="pago-lbl">Cantidad</span>
                <span className="pago-val">
                  {st.idSillas?.length
                    ? `${st.idSillas.length} asiento${st.idSillas.length > 1 ? 's' : ''}`
                    : `${cantidadNum} boleto${cantidadNum > 1 ? 's' : ''}`}
                </span>
              </div>
              <div className="pago-fila">
                <span className="pago-lbl">{factorNum > 1 ? `Precio (cada ${factorNum} entradas)` : 'Precio por boleto'}</span>
                <span className="pago-val">{esGratis ? 'GRATIS' : `$${precioNum.toFixed(2)}`}</span>
              </div>
            </div>

            <div className="pago-card">
              <h3 className="pago-card-title">{esGratis ? 'Boletos gratis' : 'Método de pago'}</h3>
              {metodosDisponibles === null ? (
                <div className="dep-ocr-loading">
                  <IonSpinner name="crescent" />
                  <span>Cargando métodos de pago…</span>
                </div>
              ) : (
                <div className="metodos-lista">
                  {metodosDisponibles.map(m => (
                    <div key={m.key}
                      className={`metodo-item ${metodo === m.key ? 'metodo-sel' : ''}`}
                      onClick={() => setMetodo(m.key)}>
                      <div className={`radio-circle ${metodo === m.key ? 'radio-on' : ''}`} />
                      <div className="metodo-info">
                        <span className="metodo-lbl">{m.label}</span>
                        <span className="metodo-desc">{m.desc}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {metodo === 'Duna' && (
                <div className="duna-modo-opciones">
                  <span className="duna-modo-label">¿Cómo quieres pagar con Deuna?</span>
                  <div className="duna-modo-row">
                    <div className={`duna-modo-item ${dunaModo === 'link' ? 'duna-modo-sel' : ''}`}
                      onClick={() => setDunaModo('link')}>
                      <IonIcon icon={linkOutline} />
                      <span>Abrir Deuna</span>
                    </div>
                    <div className={`duna-modo-item ${dunaModo === 'qr' ? 'duna-modo-sel' : ''}`}
                      onClick={() => setDunaModo('qr')}>
                      <IonIcon icon={qrCodeOutline} />
                      <span>Código QR</span>
                    </div>
                  </div>
                  <span className="duna-modo-hint">
                    {dunaModo === 'link'
                      ? 'Se abre la app de Deuna en este teléfono para pagar al instante.'
                      : 'Se genera un código QR para pagarlo desde otro teléfono. Lo podrás ver también en Compras.'}
                  </span>
                </div>
              )}
            </div>

            <div className="pago-card">
              <h3 className="pago-card-title">Detalle de precios</h3>
              <div className="pago-fila">
                <span className="pago-lbl">Subtotal</span>
                <span className="pago-val">${subtotal.toFixed(2)}</span>
              </div>
              {comisionServicio > 0 && (
                <div className="pago-fila">
                  <span className="pago-lbl">Servicio Em. por Boleto</span>
                  <span className="pago-val">${comisionServicio.toFixed(2)}</span>
                </div>
              )}
              {comisionExtra.monto > 0 && (
                <div className="pago-fila">
                  <span className="pago-lbl">{comisionExtra.nombre}</span>
                  <span className="pago-val">${comisionExtra.monto.toFixed(2)}</span>
                </div>
              )}
              {ivaImporte > 0 && (
                <div className="pago-fila">
                  <span className="pago-lbl">IVA ({Math.round(ivaRate * 100)}%)</span>
                  <span className="pago-val">${ivaImporte.toFixed(2)}</span>
                </div>
              )}
              {!esGratis && (
                <div className="pago-fila">
                  <span className="pago-lbl">Comisión Bancaria ({Math.round(met.pct * 100)}%)</span>
                  <span className="pago-val">${comisionBancaria.toFixed(2)}</span>
                </div>
              )}
              <div className="pago-divider" />
              <div className="pago-fila pago-total-row">
                <span>TOTAL A PAGAR</span>
                <span>${total.toFixed(2)}</span>
              </div>
            </div>

            <div className="pago-card">
              <h3 className="pago-card-title">Datos del comprador</h3>
              <div className="pago-fila">
                <span className="pago-lbl">Nombre</span>
                <span className="pago-val">{ud.nombreCompleto || ud.nombres || '—'}</span>
              </div>
              <div className="pago-fila">
                <span className="pago-lbl">Cédula</span>
                <span className="pago-val">{ud.cedula || '—'}</span>
              </div>
              <div className="pago-fila">
                <span className="pago-lbl">Correo</span>
                <span className="pago-val">{ud.email || '—'}</span>
              </div>
            </div>

            <IonButton expand="block" className="btn-confirmar"
              onClick={() => { setError(''); setFase('resumen'); }}
              disabled={!metodo || metodosDisponibles === null}>
              Confirmar
            </IonButton>
          </div>
        )}

        {/* ─── RESUMEN (revisar antes de generar la orden) ─── */}
        {fase === 'resumen' && (
          <div className="pago-container">

            <div className="pago-card">
              <h3 className="pago-card-title">Tu compra</h3>
              <p className="pago-evento-nombre">{st.nombreEvento || '—'}</p>
              <div className="pago-fila">
                <span className="pago-lbl">Localidad</span>
                <span className="pago-val">{st.localidadNombre || '—'}</span>
              </div>
              <div className="pago-fila">
                <span className="pago-lbl">Cantidad</span>
                <span className="pago-val">
                  {st.idSillas?.length
                    ? `${st.idSillas.length} asiento${st.idSillas.length > 1 ? 's' : ''}`
                    : `${cantidadNum} boleto${cantidadNum > 1 ? 's' : ''}`}
                </span>
              </div>
              <div className="pago-fila">
                <span className="pago-lbl">Método de pago</span>
                <span className="pago-val">
                  {met.label || '—'}
                  {metodo === 'Duna' ? (esQrDuna ? ' · Código QR' : ' · Abrir Deuna') : ''}
                </span>
              </div>
            </div>

            <div className="pago-card">
              <h3 className="pago-card-title">Detalle de precios</h3>
              <div className="pago-fila">
                <span className="pago-lbl">Subtotal ({cantidadCobro} × ${precioNum.toFixed(2)}{factorNum > 1 ? `, x${factorNum}` : ''})</span>
                <span className="pago-val">${subtotal.toFixed(2)}</span>
              </div>
              {comisionServicio > 0 && (
                <div className="pago-fila">
                  <span className="pago-lbl">Servicio Em. por Boleto</span>
                  <span className="pago-val">${comisionServicio.toFixed(2)}</span>
                </div>
              )}
              {comisionExtra.monto > 0 && (
                <div className="pago-fila">
                  <span className="pago-lbl">{comisionExtra.nombre}</span>
                  <span className="pago-val">${comisionExtra.monto.toFixed(2)}</span>
                </div>
              )}
              {ivaImporte > 0 && (
                <div className="pago-fila">
                  <span className="pago-lbl">IVA ({Math.round(ivaRate * 100)}%)</span>
                  <span className="pago-val">${ivaImporte.toFixed(2)}</span>
                </div>
              )}
              {!esGratis && (
                <div className="pago-fila">
                  <span className="pago-lbl">Comisión Bancaria ({Math.round(met.pct * 100)}%)</span>
                  <span className="pago-val">${comisionBancaria.toFixed(2)}</span>
                </div>
              )}
              <div className="pago-divider" />
              <div className="pago-fila pago-total-row">
                <span>TOTAL A PAGAR</span>
                <span>${total.toFixed(2)}</span>
              </div>
            </div>

            <div className="pago-card">
              <h3 className="pago-card-title">Datos del comprador</h3>
              <div className="pago-fila">
                <span className="pago-lbl">Nombre</span>
                <span className="pago-val">{ud.nombreCompleto || ud.nombres || '—'}</span>
              </div>
              <div className="pago-fila">
                <span className="pago-lbl">Cédula</span>
                <span className="pago-val">{ud.cedula || '—'}</span>
              </div>
              <div className="pago-fila">
                <span className="pago-lbl">Correo</span>
                <span className="pago-val">{ud.email || '—'}</span>
              </div>
            </div>

            {error && <p className="pago-error">{error}</p>}

            <IonButton expand="block" className="btn-confirmar"
              onClick={confirmar} disabled={cargando || procesandoCompra}>
              {esGratis ? 'Obtener boletos gratis' : `Confirmar y pagar  $${total.toFixed(2)}`}
            </IonButton>

            <IonButton expand="block" fill="outline" className="btn-volver-compra"
              onClick={() => setFase('seleccion')} disabled={cargando || procesandoCompra}>
              <IonIcon icon={chevronBackOutline} slot="start" />
              Volver a la compra
            </IonButton>

            <p className="pago-disclaimer">
              Al confirmar aceptas los términos y condiciones del evento.
            </p>
          </div>
        )}

      </IonContent>

      <IonActionSheet
        isOpen={elegirOrigen}
        header="Subir comprobante"
        onDidDismiss={() => setElegirOrigen(false)}
        buttons={[
          { text: 'Tomar foto', icon: cameraOutline, handler: () => { desdeCamara('camara'); } },
          { text: 'Elegir de la galería', icon: imagesOutline, handler: () => { desdeCamara('galeria'); } },
          { text: 'Seleccionar archivo', icon: documentOutline, handler: () => { inputRef.current?.click(); } },
          { text: 'Cancelar', role: 'cancel' },
        ]}
      />

      <IonModal isOpen={verImagenTransf} onDidDismiss={() => setVerImagenTransf(false)}
        breakpoints={[0, 1]} initialBreakpoint={1}>
        <IonHeader>
          <IonToolbar className="pago-toolbar">
            <IonTitle>Datos para transferir</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => setVerImagenTransf(false)}>
                <IonIcon icon={closeOutline} slot="icon-only" />
              </IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className="pago-content" scrollY={false}>
          <ZoomableImage src={IMAGEN_TRANSFERENCIA} alt="Datos para transferencia o depósito" />
        </IonContent>
      </IonModal>

      {procesandoCompra && (
        <div className="pago-carga-overlay">
          <img src={marcaTickets} alt="T-ickets" className="pago-carga-logo" />
          <IonSpinner name="crescent" className="pago-carga-spinner" />
          <p key={mensajeCargaIdx} className="pago-carga-texto">{MENSAJES_CARGA[mensajeCargaIdx]}</p>
        </div>
      )}
    </IonPage>
  );
};

export default Pago;
