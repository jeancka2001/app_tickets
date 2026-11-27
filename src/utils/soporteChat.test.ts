import { beforeEach, describe, expect, it } from 'vitest';
import { guardarChat, leerChats, marcarVisto, partesConEnlaces, porNotificar, rutaEnApp, sesionActual, sinLeer } from './soporteChat';

beforeEach(() => localStorage.clear());

describe('chat de soporte', () => {
  it('toma la sesión del cliente guardada en la app', () => {
    expect(sesionActual()).toBeNull();
    localStorage.setItem('userData', JSON.stringify({ cedula: '0912345678', nombreCompleto: 'Ana', email: 'a@x.com', movil: '098 765 4321' }));
    expect(sesionActual()).toEqual({ cedula: '0912345678', nombre: 'Ana', email: 'a@x.com', telefono: '0987654321' });
  });

  it('separa los chats por cuenta y recuerda lo leído', () => {
    guardarChat({ id: 1, codigo: 'TS00001', token: 't' }, 'A');
    guardarChat({ id: 2, codigo: 'TS00002', token: 'u' }, 'B');
    expect(leerChats('A').map((c) => c.id)).toEqual([1]);
    const resumen = { ultimo_equipo_id: 9 } as never;
    expect(sinLeer(leerChats('A')[0], resumen)).toBe(true);
    expect(marcarVisto(1, 9)).toBe(true);
    expect(marcarVisto(1, 9)).toBe(false);
    expect(sinLeer(leerChats('A')[0], resumen)).toBe(false);
  });

  it('notifica una sola vez cada mensaje reciente sin leer', () => {
    guardarChat({ id: 3, codigo: 'TS00003', token: 't' }, 'A');
    const r = { 3: { ultimo_equipo_id: 4, ultimo_texto: 'Pago aprobado', ultimo_en: new Date().toISOString() } } as never;
    expect(porNotificar(leerChats('A'), r)).toEqual([{ id: 3, texto: 'Pago aprobado' }]);
    expect(porNotificar(leerChats('A'), r)).toEqual([]);
    const viejo = { 3: { ultimo_equipo_id: 9, ultimo_texto: 'x', ultimo_en: '2020-01-01T00:00:00Z' } } as never;
    expect(porNotificar(leerChats('A'), viejo)).toEqual([]);
  });

  it('abre dentro de la app los enlaces de compra y de asientos', () => {
    expect(rutaEnApp('https://t-ickets.com/?compra=9')).toBe('/dashboard/compras');
    expect(rutaEnApp('https://tickets.com.ec/asignar-asiento/0912345678/abc')).toBe('/asignar-asiento/0912345678/abc');
    expect(rutaEnApp('https://otro.com/?compra=9')).toBeNull();
    expect(rutaEnApp('https://malt-ickets.com/?compra=9')).toBeNull();
    expect(partesConEnlaces('Mira https://t-ickets.com/?compra=9 ya')).toEqual(['Mira ', 'https://t-ickets.com/?compra=9', ' ya']);
  });
});
