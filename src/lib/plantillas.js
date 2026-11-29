// Categorías del presupuesto vinculadas al crédito. Sus ids son fijos para que
// la hoja de Crédito y el presupuesto puedan encontrarse entre sí en cualquier mes.
export const CREDIT_CAT_CUOTA = 'credito-cuota';
export const CREDIT_CAT_CUOTA_Q1 = 'credito-cuota-q1';
export const CREDIT_CAT_ABONO = 'credito-abono';

// Mitades de la cuota cuando el banco la descuenta cada quincena (los centavos impares
// quedan en la 2ª)
const mitades = (total) => {
  const q1 = Math.round((total / 2) * 100) / 100;
  return [q1, Math.round((total - q1) * 100) / 100];
};

// Gastos vinculados al crédito según su configuración. Con `cuotaQuincenal` la cuota se
// parte en dos «Desc. Nómina», una por quincena.
export const creditCats = (credit) => {
  const cuota = { name: 'Desc. Nómina', type: 'fijo', creditKind: 'cuota', orden: 0 };
  const [q1, q2] = mitades(credit.cuotaTotal);
  return [
    ...(credit.cuotaQuincenal
      ? [{ ...cuota, id: CREDIT_CAT_CUOTA_Q1, quincena: 1, budget: q1 }, { ...cuota, id: CREDIT_CAT_CUOTA, quincena: 2, budget: q2 }]
      : [{ ...cuota, id: CREDIT_CAT_CUOTA, quincena: 2, budget: credit.cuotaTotal }]),
    ...(credit.abonoPlan > 0
      ? [{ id: CREDIT_CAT_ABONO, quincena: 2, name: 'Abono Extra', budget: credit.abonoPlan, type: 'fijo', creditKind: 'abono', orden: 0.5 }]
      : []),
  ];
};

// Un gasto vinculado se identifica por su tipo de vínculo y su quincena
export const claveCredito = (c) => `${c.creditKind}|${c.quincena}`;

// Gasto sin vincular que parece ser la cuota del crédito (para vincularlo en vez de duplicarlo)
const pareceCuota = (c) => !c.creditKind && /nomina|credito|prestamo/.test(normalizar(c.name));

/**
 * Cambios para que los gastos de un mes queden alineados con el crédito:
 *  - los vinculados toman el monto de la configuración,
 *  - una cuota de una quincena que ya no lleva cuota se desvincula (o se borra si no
 *    tiene movimientos),
 *  - la cuota que falte se crea, o se vincula un gasto de esa quincena que parezca serlo.
 * Devuelve { set: [cat], merge: [{ id, ...campos }], borrar: [id] }.
 * `conMovimientos(id)` dice si el gasto tiene movimientos en el mes.
 */
export function alinearConCredito(existentes, credit, conMovimientos = () => false) {
  const objetivo = new Map(creditCats(credit).map(c => [claveCredito(c), c]));
  const res = { set: [], merge: [], borrar: [] };
  const vistos = new Set();
  for (const c of existentes.filter(c => c.creditKind)) {
    const o = objetivo.get(claveCredito(c));
    if (o && !vistos.has(claveCredito(c))) {
      vistos.add(claveCredito(c));
      if (c.budget !== o.budget) res.merge.push({ id: c.id, budget: o.budget });
    } else if (c.creditKind === 'cuota') {
      if (conMovimientos(c.id)) res.merge.push({ id: c.id, creditKind: null });
      else res.borrar.push(c.id);
    }
  }
  for (const [clave, o] of objetivo) {
    if (vistos.has(clave) || o.creditKind !== 'cuota') continue;
    const parecido = existentes.find(c => c.quincena === o.quincena && pareceCuota(c));
    if (parecido) res.merge.push({ id: parecido.id, creditKind: 'cuota', type: 'fijo', budget: o.budget });
    else if (!existentes.some(c => c.id === o.id)) res.set.push(o);
  }
  return res;
}

// Aplica en memoria el resultado de `alinearConCredito` (para copiar a un mes nuevo)
export const aplicarAlineacion = (cats, { set, merge, borrar }) => [
  ...cats.filter(c => !borrar.includes(c.id)).map(c => {
    const m = merge.find(x => x.id === c.id);
    if (!m) return c;
    const { creditKind, ...resto } = { ...c, ...m };
    return creditKind ? { ...resto, creditKind } : resto;
  }),
  ...set,
];

// Plantilla base de gastos (usada para llenar octubre 2026 y disponible para meses vacíos)
export const PLANTILLA_BASE = {
  ingresos: { 1: 801.52, 2: 777.52 },
  categorias: [
    { id: 'q1-alquiler', quincena: 1, name: 'Alquiler', budget: 250, type: 'fijo', orden: 1 },
    { id: 'q1-sostengo', quincena: 1, name: 'Sostengo', budget: 32.6, type: 'fijo', orden: 2 },
    { id: 'q1-gasolina', quincena: 1, name: 'Gasolina', budget: 70, type: 'variable', orden: 3 },
    { id: 'q1-almuerzos', quincena: 1, name: 'Almuerzos Mes', budget: 115, type: 'variable', orden: 4 },
    { id: 'q1-youtube', quincena: 1, name: 'Youtube', budget: 15.99, type: 'fijo', orden: 5 },
    { id: 'q1-netflix', quincena: 1, name: 'Netflix', budget: 9.99, type: 'fijo', orden: 6 },
    { id: 'q1-hormiga', quincena: 1, name: 'Hormiga', budget: 60, type: 'variable', orden: 7 },
    { id: 'q1-clases', quincena: 1, name: 'Clases', budget: 30, type: 'fijo', orden: 8 },
    { id: CREDIT_CAT_CUOTA, quincena: 2, name: 'Desc. Nómina', budget: 286, type: 'fijo', creditKind: 'cuota', orden: 9 },
    { id: CREDIT_CAT_ABONO, quincena: 2, name: 'Abono Extra', budget: 114, type: 'fijo', creditKind: 'abono', orden: 10 },
    { id: 'q2-claro-hogar', quincena: 2, name: 'Claro Hogar', budget: 42, type: 'fijo', orden: 11 },
    { id: 'q2-claro-pospago', quincena: 2, name: 'Claro Pospago', budget: 19, type: 'fijo', orden: 12 },
    { id: 'q2-gasolina', quincena: 2, name: 'Gasolina', budget: 70, type: 'variable', orden: 13 },
    { id: 'q2-alimentacion', quincena: 2, name: 'Alimentación', budget: 60, type: 'variable', orden: 14 },
    { id: 'q2-hormiga', quincena: 2, name: 'Hormiga', budget: 52.44, type: 'variable', orden: 15 },
    { id: 'q2-plus', quincena: 2, name: 'Plus', budget: 3.59, type: 'fijo', orden: 16 },
  ],
};

// Mes que se llena automáticamente (una sola vez) con la plantilla base
export const MES_PLANTILLA_INICIAL = '2026-10';

const normalizar = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

// Categorías de la plantilla que aún no existen en el mes (por id o por nombre+quincena)
export const categoriasFaltantes = (plantilla, existentes) => {
  const ids = new Set(existentes.map(c => c.id));
  const nombres = new Set(existentes.map(c => `${c.quincena}|${normalizar(c.name)}`));
  return plantilla.filter(c => !ids.has(c.id) && !nombres.has(`${c.quincena}|${normalizar(c.name)}`));
};

// Orden de presentación: el de la plantilla (campo `orden`) y luego por nombre
export const ordenarCategorias = (cats) =>
  [...cats].sort((a, b) => (a.orden ?? 1e6) - (b.orden ?? 1e6) || a.name.localeCompare(b.name, 'es'));

const r2 = (x) => Math.round(x * 100) / 100;
const presupuestoSinOtros = (cats, q) => r2(cats.filter(c => c.quincena === q && !c.resto).reduce((s, c) => s + (Number(c.budget) || 0), 0));

// Plan del mes sin contar «Otros»: si los gastos de la 2ª pasan su salario, lo que falta
// (`faltante`) tiene que salir de lo que sobre de la 1ª, y la 1ª no puede pasar de `tope1`.
// `corto` es lo que faltaría en el mes aunque se juntaran las dos quincenas.
export const planQuincenas = (cats, salarioDe) => {
  const P1 = presupuestoSinOtros(cats, 1), P2 = presupuestoSinOtros(cats, 2);
  const s1 = salarioDe(1), s2 = salarioDe(2);
  const faltante = r2(Math.max(0, P2 - s2));
  return { P1, P2, s1, s2, faltante, tope1: r2(s1 - faltante), corto: r2(Math.max(0, P1 + P2 - s1 - s2)) };
};

// «Otros» (campo `resto`): un gasto variable cuyo límite es lo que queda del salario de
// la quincena después de los demás gastos. En la 1ª se descuenta antes lo que la 2ª
// necesite de ella. Se calcula al mostrarlo, así sigue los cambios.
export const restoDeQuincena = (cats, quincena, salarioDe) => {
  const disponible = quincena === 1 ? planQuincenas(cats, salarioDe).tope1 : salarioDe(2);
  return Math.max(0, r2(disponible - presupuestoSinOtros(cats, quincena)));
};

export const conResto = (cats, salarioDe) =>
  cats.map(c => (c.resto ? { ...c, budget: restoDeQuincena(cats, c.quincena, salarioDe) } : c));

// Orden nuevo tras llevar un gasto a la posición `destino` dentro de su grupo (fijos o
// variables) en su quincena. Devuelve [{ id, orden }] solo de los que cambian.
export const moverCategoria = (cats, cat, destino) => {
  const deQ = ordenarCategorias(cats.filter(c => c.quincena === cat.quincena));
  const fijos = deQ.filter(c => c.type === 'fijo');
  const variables = deQ.filter(c => c.type !== 'fijo');
  const grupo = cat.type === 'fijo' ? fijos : variables;
  const i = grupo.findIndex(c => c.id === cat.id);
  if (i < 0 || destino === i || destino < 0 || destino >= grupo.length) return [];
  grupo.splice(destino, 0, ...grupo.splice(i, 1));
  return [...fijos, ...variables]
    .map((c, k) => ({ id: c.id, orden: k + 1, antes: c.orden }))
    .filter(c => c.orden !== c.antes)
    .map(({ id, orden }) => ({ id, orden }));
};
