/* Comision adicional del evento (backend: function/comisionesEvento.js; web: utils/comisionExtra.js).
   Viene en el evento (comision_extra_nombre / _tipo / _valor):
     - "fijo":       valor $ por cada boleto
     - "porcentaje": valor % del subtotal de los boletos
   Se suma al total sin IVA ni comision bancaria encima, igual que el Servicio Em. por Boleto. */

export interface ComisionExtraEvento {
  comisionExtraNombre?: string | null;
  comisionExtraTipo?: string | null;
  comisionExtraValor?: string | number | null;
}

const numero = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const redondear = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/* Lo que viene del evento (columnas de la BD) a lo que se pasa entre pantallas */
export const comisionExtraDeEvento = (ev?: { comision_extra_nombre?: string | null; comision_extra_tipo?: string | null; comision_extra_valor?: string | number | null } | null): ComisionExtraEvento => ({
  comisionExtraNombre: ev?.comision_extra_nombre ?? null,
  comisionExtraTipo: ev?.comision_extra_tipo ?? null,
  comisionExtraValor: ev?.comision_extra_valor ?? null,
});

export const calcularComisionExtra = (cfg: ComisionExtraEvento | null | undefined, subtotal: number, boletos: number): { monto: number; nombre: string } => {
  const valor = numero(cfg?.comisionExtraValor);
  const tipo = cfg?.comisionExtraTipo;
  if (!(valor > 0) || (tipo !== 'fijo' && tipo !== 'porcentaje')) return { monto: 0, nombre: '' };
  const nombre = String(cfg?.comisionExtraNombre || '').trim() || 'Comisión adicional';
  const monto = tipo === 'porcentaje'
    ? redondear(Math.max(0, subtotal) * valor / 100)
    : redondear(valor * Math.max(0, boletos));
  return { monto, nombre };
};
