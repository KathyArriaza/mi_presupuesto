import { round2 } from './utils.js';

// Lo que pagué por otros al registrar una cuenta compartida en el presupuesto. Va en
// `transactions` con esta categoría fija (no existe en `categories`): resta del dinero
// disponible pero no del límite de ninguna categoría, que solo carga con mi parte.
export const SPLIT_PRESTADO = 'split-prestado';
export const esPrestado = (t) => t.categoryId === SPLIT_PRESTADO;

// Cuentas compartidas («Split»): cada documento es lo que una persona me debe
// (tipo 'cobrar') o lo que yo le debo (tipo 'pagar').

export const TIPOS_SPLIT = {
  cobrar: { titulo: 'Por cobrar', accion: 'Cobrado', vacio: 'Nadie te debe nada.' },
  pagar: { titulo: 'Por pagar', accion: 'Pagado', vacio: 'No le debes nada a nadie.' },
};

// Solo los datos de la cuenta, sin los de liquidación. `netoDe` marca el saldo que quedó
// de una compensación (id de la compensación) y se conserva.
export const splitBase = ({ id, tipo, persona, amount, description, date, netoDe }) =>
  ({ id, tipo, persona, amount, description, date, saldado: false, ...(netoDe ? { netoDe } : {}) });

// Nombres de personas: se comparan sin mayúsculas, acentos ni espacios de más, así
// «Fernanda», «fernanda » y «Férnanda» son la misma persona.
export const claveNombre = (n) => (n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
const limpiarNombre = (n) => (n || '').trim().replace(/\s+/g, ' ');
const clavePersona = (s) => claveNombre(s.persona);

// Lista sin repetidos (gana la primera forma escrita), en orden alfabético
export const unirPersonas = (...listas) => {
  const vistos = new Map();
  for (const n of listas.flat()) {
    const k = claveNombre(n);
    if (k && !vistos.has(k)) vistos.set(k, limpiarNombre(n));
  }
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'es'));
};

// El nombre como está guardado si ya existe (evita duplicados por mayúsculas o acentos)
export const nombreCanonico = (nombre, guardadas) =>
  guardadas.find(g => claveNombre(g) === claveNombre(nombre)) || limpiarNombre(nombre);

const distancia = (a, b) => {
  const fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return fila[b.length];
};

// Nombres guardados que encajan con lo escrito: los que lo contienen y, para atajar
// errores de tipeo, los que se parecen (hasta 2 letras distintas). `parecido` marca estos.
export const sugerirPersonas = (texto, guardadas, max = 8) => {
  const t = claveNombre(texto);
  if (!t) return guardadas.slice(0, max).map(nombre => ({ nombre, parecido: false }));
  return guardadas
    .map(nombre => {
      const k = claveNombre(nombre);
      if (k === t) return null;
      const pos = k.indexOf(t);
      if (pos >= 0) return { nombre, parecido: false, orden: pos === 0 ? 0 : 1 };
      const d = t.length >= 3 ? Math.min(distancia(k, t), distancia(k.slice(0, t.length), t)) : 9;
      return d <= 2 ? { nombre, parecido: true, orden: 2 + d } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, max)
    .map(({ nombre, parecido }) => ({ nombre, parecido }));
};

// Personas a las que les debo y que a la vez me deben: lo que se puede compensar.
// `neto` > 0 significa que me deben; < 0, que les debo.
export const compensables = (pendientes) => {
  const grupos = new Map();
  for (const s of pendientes) {
    const g = grupos.get(clavePersona(s)) || { persona: s.persona.trim(), items: [], cobrar: 0, pagar: 0 };
    g.items.push(s);
    g[s.tipo] = round2(g[s.tipo] + s.amount);
    grupos.set(clavePersona(s), g);
  }
  return [...grupos.values()]
    .filter(g => g.cobrar > 0 && g.pagar > 0)
    .map(g => ({ ...g, neto: round2(g.cobrar - g.pagar) }))
    .sort((a, b) => a.persona.localeCompare(b.persona, 'es'));
};

// Pendientes agrupados por persona, con su total; los grupos de mayor monto primero
export const agruparPorPersona = (items) => {
  const grupos = new Map();
  for (const s of items) {
    const clave = clavePersona(s);
    const g = grupos.get(clave) || { persona: s.persona.trim(), items: [], total: 0 };
    g.items.push(s);
    g.total = round2(g.total + s.amount);
    grupos.set(clave, g);
  }
  return [...grupos.values()]
    .map(g => ({ ...g, items: g.items.sort((a, b) => b.date.localeCompare(a.date)) }))
    .sort((a, b) => b.total - a.total || a.persona.localeCompare(b.persona, 'es'));
};

// Reparte un total en partes iguales entre las personas y yo; los centavos que
// sobren quedan en mi parte.
export const partesIguales = (total, personas) => round2(total / (personas + 1));
