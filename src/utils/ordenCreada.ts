/* Retroceso tras generar la orden de compra.

   El botón atrás de Android retrocede UN paso en el historial: de la
   pantalla final del pago vuelve a la selección de asientos, donde "Pagar"
   seguiría activo con los mismos asientos (riesgo de una orden duplicada).
   Con la orden ya creada queremos llegar a Eventos:
   1. Pago, al crear la orden, deja la marca VOLVER_A_EVENTOS.
   2. Localidad, al reaparecer por un retroceso con esa marca, retrocede
      otro paso sola (sin recargar ni liberar los asientos, que ya son de
      la orden) y deja NO_REABRIR_LOCALIDADES.
   3. Eventos, con esa marca, no reabre la ventana de localidades.
   Son dos retrocesos de UN paso (history.go(-2) no sirve: el router de
   Ionic trata todo retroceso como un solo paso y se desincroniza). */

const VOLVER_A_EVENTOS = 'ordenCreadaVolverAEventos';
const NO_REABRIR_LOCALIDADES = 'ordenCreadaNoReabrirLocalidades';

const poner = (k: string) => { try { sessionStorage.setItem(k, '1'); } catch { /* sin storage */ } };
const quitar = (k: string) => { try { sessionStorage.removeItem(k); } catch { /* sin storage */ } };
const consumir = (k: string): boolean => {
  try {
    const hay = sessionStorage.getItem(k) === '1';
    sessionStorage.removeItem(k);
    return hay;
  } catch { return false; }
};

export const marcarOrdenCreada = (): void => poner(VOLVER_A_EVENTOS);
/** Una Localidad nueva (compra nueva) descarta marcas de compras anteriores. */
export const olvidarOrdenCreada = (): void => { quitar(VOLVER_A_EVENTOS); quitar(NO_REABRIR_LOCALIDADES); };
export const consumirVolverAEventos = (): boolean => consumir(VOLVER_A_EVENTOS);
export const marcarNoReabrirLocalidades = (): void => poner(NO_REABRIR_LOCALIDADES);
export const consumirNoReabrirLocalidades = (): boolean => consumir(NO_REABRIR_LOCALIDADES);
