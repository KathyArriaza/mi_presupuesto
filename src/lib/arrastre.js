import { useState, useRef } from 'react';

// Reordenar una lista arrastrando (dedo o mouse) desde una agarradera.
// `items` necesita `id`; al soltar se llama onSoltar(item, nuevaPosicion).
// Uso: <li {...fila(item.id)}> ... <span {...agarradera(item.id)} /> </li>
export function useArrastre(items, onSoltar) {
  const [drag, setDrag] = useState(null); // { from, to, dy, alto }
  const filas = useRef({});
  const inicio = useRef(null);

  const empezar = (e, id) => {
    if (e.button !== undefined && e.button !== 0) return;
    const from = items.findIndex(i => i.id === id);
    const rects = items.map(i => filas.current[i.id]?.getBoundingClientRect());
    if (from < 0 || rects.some(r => !r)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    inicio.current = { y: e.clientY, rects, from, to: from };
    setDrag({ from, to: from, dy: 0, alto: rects[from].height });
  };

  const mover = (e) => {
    const st = inicio.current;
    if (!st) return;
    const { rects, from } = st;
    const dy = e.clientY - st.y;
    const centro = rects[from].top + rects[from].height / 2 + dy;
    // Nueva posición: cuántas de las otras filas quedan por encima del centro de la arrastrada
    const to = rects.filter((r, j) => j !== from && r.top + r.height / 2 < centro).length;
    st.to = to;
    setDrag(d => d && { ...d, dy, to });
  };

  const soltar = () => {
    const st = inicio.current;
    inicio.current = null;
    setDrag(null);
    if (st && st.to !== st.from) onSoltar(items[st.from], st.to);
  };

  const estilo = (i) => {
    if (!drag) return undefined;
    const { from, to, dy, alto } = drag;
    if (i === from) return { transform: `translateY(${dy}px)`, position: 'relative', zIndex: 10 };
    const desplaza = from < to && i > from && i <= to ? -alto : to < from && i >= to && i < from ? alto : 0;
    return { transform: `translateY(${desplaza}px)`, transition: 'transform 150ms ease' };
  };

  return {
    arrastrando: drag ? items[drag.from]?.id : null,
    fila: (id) => ({
      ref: (el) => { filas.current[id] = el; },
      style: estilo(items.findIndex(i => i.id === id)),
    }),
    agarradera: (id) => ({
      onPointerDown: (e) => empezar(e, id),
      onPointerMove: mover,
      onPointerUp: soltar,
      onPointerCancel: soltar,
      style: { touchAction: 'none', cursor: drag ? 'grabbing' : 'grab' },
    }),
  };
}
