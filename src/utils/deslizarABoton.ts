/* Según el tamaño del teléfono, el botón principal de una pantalla (Pagar,
   Confirmar, Enviar comprobante…) puede quedar debajo del borde y el cliente
   no sabe que tiene que bajar. Esto revisa, tras un momento para que la
   pantalla termine de dibujarse, si el botón quedó fuera de la vista y en
   ese caso desliza el contenido hasta abajo. Si ya se ve, no hace nada
   (no mueve la pantalla a quien está leyendo).
   Devuelve la función de limpieza para usarla dentro de un useEffect. */
export const deslizarSiNoSeVe = (
  content: HTMLIonContentElement | null,
  selector: string,
  demoraMs = 400,
): (() => void) => {
  if (!content) return () => {};
  const t = setTimeout(async () => {
    const boton = content.querySelector<HTMLElement>(selector);
    if (!boton) return;
    const area = (await content.getScrollElement()).getBoundingClientRect();
    const r = boton.getBoundingClientRect();
    /* 1 s: se ve bajar la pantalla con calma, no como un salto. */
    if (r.height > 0 && r.bottom > area.bottom - 8) content.scrollToBottom(1000);
  }, demoraMs);
  return () => clearTimeout(t);
};
