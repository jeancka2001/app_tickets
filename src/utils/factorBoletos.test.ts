import { describe, it, expect } from 'vitest';
import { factorDePrecio } from './factorBoletos';

describe('factorDePrecio (entradas por precio, igual que la pagina y el backend)', () => {
  it('localidad normal sin x2: 1', () => {
    expect(factorDePrecio({ tipo_localidad: 'correlativo', factor_boletos: null })).toBe(1);
    expect(factorDePrecio({ tipo_localidad: 'fila', factor_boletos: '1' })).toBe(1);
    expect(factorDePrecio(null)).toBe(1);
  });

  it('mesas o filas x2: el factor de la raiz', () => {
    expect(factorDePrecio({ tipo_localidad: 'mesa', factor_boletos: '2' })).toBe(2);
  });

  it('correlativo: datos.factor_boletos o, en disenos viejos, doble boleto = 2', () => {
    expect(factorDePrecio({ tipo_localidad: 'correlativo', correlativo_factor_boletos: '3' })).toBe(3);
    expect(factorDePrecio({ tipo_localidad: 'correlativo', correlativo_doble_boleto: 'true' })).toBe(2);
    expect(factorDePrecio({ tipo_localidad: 'Correlativo', correlativo_doble_boleto: true })).toBe(2);
  });

  it('opcion de compra (Promo 2x1): manda su factor aunque la localidad tenga otro', () => {
    expect(factorDePrecio({ tipo_localidad: 'correlativo', factor_boletos: 2, correlativo_factor_boletos: '1', modalidadCodigo: 'PROMO2X1' })).toBe(2);
    expect(factorDePrecio({ tipo_localidad: 'mesa', factor_boletos: 1, modalidadCodigo: 'IND' })).toBe(1);
  });

  it('valores raros no rompen la venta', () => {
    expect(factorDePrecio({ tipo_localidad: 'mesa', factor_boletos: 'abc' })).toBe(1);
    expect(factorDePrecio({ tipo_localidad: 'mesa', factor_boletos: 50 })).toBe(10);
  });
});
