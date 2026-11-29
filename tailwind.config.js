import colors from 'tailwindcss/colors'
import plugin from 'tailwindcss/plugin'

// Temas: los colores que usa la app salen de variables CSS, así los mismos
// className sirven en modo claro y oscuro, y con cualquier color de acento.
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
const PALETAS = ['slate', 'blue', 'indigo', 'violet', 'emerald', 'amber', 'red']
// Color de acento (atributo data-accent en <html>): reemplaza a 'blue'.
// Mantener las claves en sincronía con ACENTOS en src/lib/tema.js
const ACENTOS = { violeta: colors.violet, verde: colors.teal, rosa: colors.rose, naranja: colors.orange }

const mezcla = (a, b, t) => '#' + [1, 3, 5].map(i => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16)
  return Math.round(x + (y - x) * t).toString(16).padStart(2, '0')
}).join('')

// Modo oscuro: cada color de acento trae sus propias neutras (fondo, tarjetas, bordes y
// textos), así el oscuro toma el tono del color elegido. Las neutras se invierten
// (50-100 son fondos, 700-900 textos claros).
// Azul: el oscuro original, azul-pizarra.
const SLATE_OSCURO = {
  50: '#172033', 100: '#111a2b', 200: '#334155', 300: '#475569', 400: '#7c8aa0', 500: '#94a3b8',
  600: '#cbd5e1', 700: '#e2e8f0', 800: '#f1f5f9', 900: '#f8fafc', 950: '#ffffff',
}
// Neutras a partir del fondo de página, las tarjetas, los bordes y el texto principal
const neutras = ({ fondo, card, borde, texto }) => ({
  50: mezcla(fondo, card, 0.45), 100: fondo, 200: borde, 300: mezcla(borde, texto, 0.15),
  400: mezcla(card, texto, 0.47), 500: mezcla(card, texto, 0.6), 600: mezcla(card, texto, 0.8),
  700: mezcla(card, texto, 0.9), 800: mezcla(card, texto, 0.96), 900: texto, 950: '#ffffff',
})
// Violeta, todo en morados, con la paleta del usuario: Velvet Purple #643a71,
// Lavender Purple #8b5fbf y Pink Orchid #ffc8fb; fondo y tarjetas son Velvet oscurecido
const VELVET = '#643a71', LAVANDA = '#8b5fbf', ORQUIDEA = '#ffc8fb'
const CARD_VIOLETA = mezcla(VELVET, '#000000', 0.55)
const VIOLETA_OSCURO = {
  50: mezcla(CARD_VIOLETA, VELVET, 0.45), 100: mezcla(CARD_VIOLETA, VELVET, 0.7), 200: VELVET,
  300: mezcla(LAVANDA, ORQUIDEA, 0.35), 400: mezcla(LAVANDA, ORQUIDEA, 0.2), 500: LAVANDA, 600: LAVANDA,
  700: mezcla(LAVANDA, ORQUIDEA, 0.85), 800: ORQUIDEA, 900: mezcla(ORQUIDEA, '#ffffff', 0.4), 950: '#ffffff',
}
// id → { card, slate, blue? }. Sin `blue`, el acento es su paleta de Tailwind ajustada
// al oscuro (fondos suaves mezclados con la tarjeta y textos claros).
const OSCUROS = {
  azul: { card: '#1e293b', slate: SLATE_OSCURO },
  violeta: {
    card: CARD_VIOLETA, blue: VIOLETA_OSCURO,
    slate: neutras({ fondo: mezcla(VELVET, '#000000', 0.72), card: CARD_VIOLETA, borde: mezcla(CARD_VIOLETA, VELVET, 0.75), texto: '#f8eefa' }),
  },
  verde: { card: '#13302d', slate: neutras({ fondo: '#0a1c1a', card: '#13302d', borde: '#24504b', texto: '#effaf8' }) },
  rosa: { card: '#2e1720', slate: neutras({ fondo: '#1b0c12', card: '#2e1720', borde: '#53303e', texto: '#fdf2f5' }) },
  naranja: { card: '#2d2017', slate: neutras({ fondo: '#1a110b', card: '#2d2017', borde: '#523b2a', texto: '#fdf6ef' }) },
}

// Paleta de color en oscuro: los fondos suaves (50-200) son el color mezclado con la
// tarjeta y los textos oscuros (700-900) pasan a sus tonos claros
const oscuro = (p, card) => ({
  ...p,
  50: mezcla(card, p[500], 0.14), 100: mezcla(card, p[500], 0.22), 200: mezcla(card, p[500], 0.35),
  700: p[300], 800: p[200], 900: p[100],
})

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`
}
const vars = (nombre, paleta) => Object.fromEntries(SHADES.map(s => [`--c-${nombre}-${s}`, rgb(paleta[s])]))
const color = (nombre) => Object.fromEntries(SHADES.map(s => [s, `rgb(var(--c-${nombre}-${s}) / <alpha-value>)`]))

// Todas las variables de un tema oscuro
const varsOscuro = (id) => {
  const t = OSCUROS[id]
  const acento = id === 'azul' ? colors.blue : ACENTOS[id]
  return Object.assign(
    { '--c-card': rgb(t.card) },
    ...PALETAS.map(p => vars(p, p === 'slate' ? t.slate : p === 'blue' ? (t.blue || oscuro(acento, t.card)) : oscuro(colors[p], t.card))),
  )
}

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ...Object.fromEntries(PALETAS.map(p => [p, color(p)])),
        card: 'rgb(var(--c-card) / <alpha-value>)',
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      const claro = Object.assign({}, ...PALETAS.map(p => vars(p, colors[p])))
      addBase({
        ':root': { ...claro, '--c-card': rgb('#ffffff'), colorScheme: 'light' },
        '.dark': { ...varsOscuro('azul'), colorScheme: 'dark' },
        ...Object.fromEntries(Object.entries(ACENTOS).flatMap(([id, p]) => [
          [`[data-accent="${id}"]`, vars('blue', p)],
          [`.dark[data-accent="${id}"]`, varsOscuro(id)],
        ])),
      })
    }),
  ],
}
