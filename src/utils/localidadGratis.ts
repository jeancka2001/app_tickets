/* Localidades gratis (la marca el panel en Evento > Precios > Editar > "Localidad gratis"; backend:
   MS-LOGIN-BOLETERIA function/localidadesGratis.js; pagina: utils/localidadGratis.js).
   - Se piden con el metodo "Gratis": no se paga nada, la compra queda pagada al momento y los boletos llegan al correo.
   - La compra va sola (solo localidades gratis). En la app cada compra es de una sola localidad, asi que siempre va sola.
   - Cada cedula puede pedir hasta max_gratis_por_persona boletos de cada localidad gratis (el backend lo revisa y
     responde con el motivo si ya no le quedan). */

export const FORMA_PAGO_GRATIS = 'Gratis';
export const MAX_GRATIS_DEFECTO = 2;

export interface FilaPrecioGratis {
  gratis?: number | string | boolean | null;
  max_gratis_por_persona?: number | string | null;
}

export const esLocalidadGratis = (p: FilaPrecioGratis | null | undefined): boolean => {
  const v = p?.gratis;
  return v === true || Number(v) === 1;
};

export const maximoGratis = (p: FilaPrecioGratis | null | undefined): number => {
  const n = parseInt(String(p?.max_gratis_por_persona ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? n : MAX_GRATIS_DEFECTO;
};

/* Texto del precio en las listas: "GRATIS" o "$12.00" */
export const textoPrecio = (p: FilaPrecioGratis | null | undefined, precio: string | number | null | undefined): string =>
  esLocalidadGratis(p) ? 'GRATIS' : `$${(parseFloat(String(precio ?? '0')) || 0).toFixed(2)}`;
