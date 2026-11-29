import { useState, useEffect } from 'react';

// Tema de la app: modo (claro/oscuro/sistema) y color de acento. Se guarda en
// localStorage (solo en este dispositivo) y se aplica como clase `dark` y atributo
// `data-accent` en <html>; los colores salen de variables CSS (tailwind.config.js).
// index.html aplica lo guardado antes de que cargue React, para que no parpadee.

export const MODOS = [
  { id: 'sistema', label: 'Sistema' },
  { id: 'claro', label: 'Claro' },
  { id: 'oscuro', label: 'Oscuro' },
];

// Mantener en sincronía con ACENTOS y OSCUROS en tailwind.config.js (azul es el
// predeterminado). `fondoOscuro` es el fondo de página de su modo oscuro (barra del navegador).
export const ACENTOS = [
  { id: 'azul', label: 'Azul', hex: '#2563eb', fondoOscuro: '#111a2b' },
  { id: 'violeta', label: 'Violeta', hex: '#7c3aed', fondoOscuro: '#1c1020' },
  { id: 'verde', label: 'Verde', hex: '#0d9488', fondoOscuro: '#0a1c1a' },
  { id: 'rosa', label: 'Rosa', hex: '#e11d48', fondoOscuro: '#1b0c12' },
  { id: 'naranja', label: 'Naranja', hex: '#ea580c', fondoOscuro: '#1a110b' },
];

const CLAVE = 'mi-presupuesto-tema';

export const leerTema = () => {
  try {
    const t = JSON.parse(localStorage.getItem(CLAVE)) || {};
    return { modo: t.modo || 'sistema', acento: t.acento || 'azul' };
  } catch {
    return { modo: 'sistema', acento: 'azul' };
  }
};

export const guardarTema = (tema) => {
  try { localStorage.setItem(CLAVE, JSON.stringify(tema)); } catch { /* sin almacenamiento */ }
};

const oscuroDelSistema = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

export const aplicarTema = ({ modo, acento }) => {
  const oscuro = modo === 'oscuro' || (modo === 'sistema' && oscuroDelSistema());
  const html = document.documentElement;
  html.classList.toggle('dark', oscuro);
  html.dataset.accent = acento;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? (ACENTOS.find(a => a.id === acento) || ACENTOS[0]).fondoOscuro : '#f1f5f9');
};

// Sigue los cambios del sistema mientras el modo sea "sistema"
export const seguirSistema = (alCambiar) => {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', alCambiar);
  return () => mq.removeEventListener('change', alCambiar);
};

// Estado del tema, aplicado al documento y guardado en cada cambio
export function useTema() {
  const [tema, setTema] = useState(leerTema);
  useEffect(() => {
    aplicarTema(tema);
    guardarTema(tema);
    if (tema.modo !== 'sistema') return;
    return seguirSistema(() => aplicarTema(tema));
  }, [tema]);
  return [tema, setTema];
}
