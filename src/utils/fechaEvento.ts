/* Evento con la fecha por confirmar (eventos.fecha_por_confirmar = 1): se cambio de fecha y la nueva aun no se sabe.
   Sigue ACTIVO y se vende como siempre, pero no se muestra la fecha ni la hora (sale "Fecha por confirmar") y no se
   da por terminado aunque la fecha guardada ya haya pasado. Igual que la pagina (utils/fechaEvento.js). */

export const TEXTO_FECHA_POR_CONFIRMAR = 'Fecha por confirmar';

export interface ConFecha {
  fechaConcierto?: string | null;
  horaConcierto?: string | null;
  fecha_por_confirmar?: number | boolean | string | null;
}

export const fechaPorConfirmar = (ev?: ConFecha | null): boolean => {
  const v = ev?.fecha_por_confirmar;
  return v === true || Number(v) === 1 || String(v).toLowerCase() === 'true';
};

/* true si el evento todavia no termino: fecha por confirmar, o su fecha (hasta las 23:59:59) aun no pasa */
export const eventoVigente = (ev?: ConFecha | null, ahora: Date = new Date()): boolean =>
  fechaPorConfirmar(ev) || new Date(`${String(ev?.fechaConcierto || '').slice(0, 10)}T23:59:59`) > ahora;

/* "Fecha por confirmar", o "<fecha formateada> · <hora>" */
export const fechaYHora = (ev: ConFecha | null | undefined, formatear: (fecha: string) => string): string => {
  if (fechaPorConfirmar(ev)) return TEXTO_FECHA_POR_CONFIRMAR;
  const fecha = ev?.fechaConcierto ? formatear(String(ev.fechaConcierto)) : '';
  return [fecha, ev?.horaConcierto || ''].filter(Boolean).join(' · ');
};
