import { describe, it, expect } from 'vitest';
import { esLocalidadGratis, maximoGratis, textoPrecio, MAX_GRATIS_DEFECTO } from './localidadGratis';

describe('localidades gratis', () => {
  it('reconoce la localidad gratis (1, "1" o true) y la normal', () => {
    expect(esLocalidadGratis({ gratis: 1 })).toBe(true);
    expect(esLocalidadGratis({ gratis: '1' })).toBe(true);
    expect(esLocalidadGratis({ gratis: true })).toBe(true);
    expect(esLocalidadGratis({ gratis: 0 })).toBe(false);
    expect(esLocalidadGratis({})).toBe(false);
    expect(esLocalidadGratis(null)).toBe(false);
  });

  it('maximo por persona: el de la localidad o el de defecto', () => {
    expect(maximoGratis({ max_gratis_por_persona: 4 })).toBe(4);
    expect(maximoGratis({ max_gratis_por_persona: '3' })).toBe(3);
    expect(maximoGratis({ max_gratis_por_persona: 0 })).toBe(MAX_GRATIS_DEFECTO);
    expect(maximoGratis({})).toBe(MAX_GRATIS_DEFECTO);
  });

  it('texto del precio', () => {
    expect(textoPrecio({ gratis: 1 }, '0')).toBe('GRATIS');
    expect(textoPrecio({ gratis: 0 }, '12.5')).toBe('$12.50');
    expect(textoPrecio(null, undefined)).toBe('$0.00');
  });
});
