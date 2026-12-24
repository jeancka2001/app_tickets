import { describe, expect, test } from 'vitest';
import { TEXTO_FECHA_POR_CONFIRMAR, eventoVigente, fechaPorConfirmar, fechaYHora } from './fechaEvento';

describe('fecha del evento por confirmar', () => {
  const ahora = new Date('2026-12-24T12:00:00');
  const pasado = { fechaConcierto: '2026-12-01', horaConcierto: '20:00' };

  test('lee la marca', () => {
    expect(fechaPorConfirmar({ fecha_por_confirmar: 1 })).toBe(true);
    expect(fechaPorConfirmar({ fecha_por_confirmar: '1' })).toBe(true);
    expect(fechaPorConfirmar({ fecha_por_confirmar: 0 })).toBe(false);
    expect(fechaPorConfirmar(undefined)).toBe(false);
  });

  test('sigue vigente aunque la fecha guardada ya paso', () => {
    expect(eventoVigente(pasado, ahora)).toBe(false);
    expect(eventoVigente({ ...pasado, fecha_por_confirmar: 1 }, ahora)).toBe(true);
  });

  test('no muestra fecha ni hora', () => {
    const f = (x: string) => `F(${x})`;
    expect(fechaYHora({ ...pasado, fecha_por_confirmar: 1 }, f)).toBe(TEXTO_FECHA_POR_CONFIRMAR);
    expect(fechaYHora(pasado, f)).toBe('F(2026-12-01) · 20:00');
  });
});
