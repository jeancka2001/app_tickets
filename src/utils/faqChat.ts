/* Preguntas frecuentes de Soporte. Para agregar o cambiar una, edita esta lista (la página tiene la suya en
   TicketsWeb/src/components/SoporteChat/faqChat.js). "ir" = botón que lleva a una pestaña; "consulta" = abre un chat con ese texto. */
export interface Pregunta {
  id: string;
  titulo: string;
  respuesta: string[];
  ir?: { texto: string; ruta: string };
  consulta?: { texto: string; categoria: string; mensaje: string };
}

export const FAQ: Pregunta[] = [
  {
    id: 'no-llegaron',
    titulo: 'No me llegaron mis entradas',
    respuesta: [
      'Cuando tu pago queda aprobado, tus entradas aparecen en la pestaña «Boletos».',
      'Si tu compra está en revisión o esperando el pago, todavía no se generan: primero hay que confirmar el pago.',
    ],
    ir: { texto: 'Ver mis boletos', ruta: '/dashboard/boletos' },
    consulta: { texto: 'Hablar con un asesor', categoria: 'boletos', mensaje: 'Hola, no me han llegado mis entradas.' },
  },
  {
    id: 'transferencia',
    titulo: 'Pagué por transferencia, ¿cuándo se aprueba?',
    respuesta: [
      'El equipo revisa cada comprobante y te avisa por este chat en cuanto queda aprobado.',
      'Para que no se demore, confirma que subiste la foto del comprobante y que el número de comprobante está bien escrito.',
    ],
    ir: { texto: 'Ver mis compras', ruta: '/dashboard/compras' },
    consulta: { texto: 'Preguntar a un asesor', categoria: 'pago', mensaje: 'Hola, pagué por transferencia y quisiera saber el estado de mi compra.' },
  },
  {
    id: 'usar-entrada',
    titulo: '¿Cómo uso mi entrada el día del evento?',
    respuesta: [
      'Abre tu entrada en la pestaña «Boletos» y presenta el código QR en el acceso, desde tu celular o impreso.',
      'Si tu compra fue con boleto físico, presenta ese boleto. Cada entrada se puede usar una sola vez.',
    ],
    ir: { texto: 'Ir a mis boletos', ruta: '/dashboard/boletos' },
  },
  {
    id: 'asientos',
    titulo: '¿Cómo elijo mis asientos?',
    respuesta: [
      'Si tu localidad es de asientos numerados, apenas se aprueba tu pago te enviamos por este chat (y por correo) un enlace para elegir tus asientos.',
      'Ese enlace es personal y vence en 72 horas. Si venció o no te llegó, escríbenos y te generamos otro.',
    ],
    consulta: { texto: 'No me llegó el enlace', categoria: 'boletos', mensaje: 'Hola, mi compra es de asientos numerados y no me llegó el enlace para elegirlos.' },
  },
  {
    id: 'pendiente',
    titulo: 'Mi compra quedó pendiente',
    respuesta: ['Una orden pendiente espera tu pago y vence si no se completa a tiempo. En «Compras» puedes completarla o anularla. Si ya venció, puedes volver a comprar.'],
    ir: { texto: 'Ver mis compras', ruta: '/dashboard/compras' },
  },
  {
    id: 'metodos',
    titulo: '¿Qué métodos de pago puedo usar?',
    respuesta: ['Los métodos disponibles se muestran al momento de pagar y pueden variar según el evento.'],
    ir: { texto: 'Ver eventos', ruta: '/dashboard/eventos' },
  },
  {
    id: 'devolucion',
    titulo: 'Quiero anular mi compra o pedir una devolución',
    respuesta: ['Las devoluciones las revisa el equipo caso por caso. Cuéntanos el motivo y el número de tu compra y te ayudamos.'],
    consulta: { texto: 'Hablar con un asesor', categoria: 'pago', mensaje: 'Hola, quiero consultar por la devolución o anulación de mi compra.' },
  },
];
