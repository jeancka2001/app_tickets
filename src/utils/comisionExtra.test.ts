import { describe, expect, test } from 'vitest';
import { calcularComisionExtra, comisionExtraDeEvento } from './comisionExtra';

describe('comision adicional del evento', () => {
  test('sin configurar: 0', () => {
    expect(calcularComisionExtra(comisionExtraDeEvento({}), 100, 3)).toEqual({ monto: 0, nombre: '' });
  });
  test('fijo por boleto', () => {
    const cfg = comisionExtraDeEvento({ comision_extra_nombre: 'Fondo', comision_extra_tipo: 'fijo', comision_extra_valor: '0.50' });
    expect(calcularComisionExtra(cfg, 100, 3)).toEqual({ monto: 1.5, nombre: 'Fondo' });
  });
  test('porcentaje del subtotal', () => {
    const cfg = comisionExtraDeEvento({ comision_extra_nombre: 'Seguro', comision_extra_tipo: 'porcentaje', comision_extra_valor: '3' });
    expect(calcularComisionExtra(cfg, 75, 3)).toEqual({ monto: 2.25, nombre: 'Seguro' });
  });
});
