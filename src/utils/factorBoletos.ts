/* Entradas por precio (x2) de una fila de ListaPreciosLocalidades, con la misma regla que la pagina (Modallocalida.js) y
   el backend (RegistraCompra.controller.js, obtenerFactorCorrelativoLocalidad):
   - opcion de compra elegida (Promo 2x1...): su propio factor (la fila ya trae factor_boletos = el de la opcion);
   - correlativo: datos.factor_boletos (correlativo_factor_boletos) o, en disenos viejos, doble_boleto = 2;
   - filas y mesas: el factor de la raiz del diseno (factor_boletos).
   Antes la app solo miraba factor_boletos: en un correlativo con solo "doble boleto" vendia 1 entrada por precio y el
   backend entregaba 2, y la venta en taquilla fallaba por asientos faltantes. */
export interface FilaPrecioFactor {
  tipo_localidad?: string | null;
  factor_boletos?: string | number | null;
  correlativo_factor_boletos?: string | number | null;
  correlativo_doble_boleto?: string | boolean | null;
  modalidadCodigo?: string;
}

const entero = (v: unknown): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 1 ? Math.min(n, 10) : 0;
};

export const factorDePrecio = (p: FilaPrecioFactor | null | undefined): number => {
  if (!p) return 1;
  if (p.modalidadCodigo) return entero(p.factor_boletos) || 1;
  if (String(p.tipo_localidad || '').trim().toLowerCase() === 'correlativo') {
    const doble = String(p.correlativo_doble_boleto ?? '').trim().toLowerCase();
    return entero(p.correlativo_factor_boletos) || entero(p.factor_boletos) || (doble === 'true' || doble === '1' ? 2 : 1);
  }
  return entero(p.factor_boletos) || 1;
};
