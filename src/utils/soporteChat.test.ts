import { beforeEach, describe, expect, it } from 'vitest';
import { guardarChat, leerChats, marcarVisto, partesConEnlaces, rutaEnApp, sesionActual, sinLeer } from './soporteChat';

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

  it('abre dentro de la app los enlaces de compra y de asientos', () => {
    expect(rutaEnApp('https://t-ickets.com/?compra=9')).toBe('/dashboard/compras');
    expect(rutaEnApp('https://tickets.com.ec/asignar-asiento/0912345678/abc')).toBe('/asignar-asiento/0912345678/abc');
    expect(rutaEnApp('https://otro.com/?compra=9')).toBeNull();
    expect(rutaEnApp('https://malt-ickets.com/?compra=9')).toBeNull();
    expect(partesConEnlaces('Mira https://t-ickets.com/?compra=9 ya')).toEqual(['Mira ', 'https://t-ickets.com/?compra=9', ' ya']);
  });
});
