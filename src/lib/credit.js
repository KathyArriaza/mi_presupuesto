// Lógica pura del crédito (sin React ni Firebase).
//
// Modelo (verificado contra las dos primeras cuotas del banco):
//  - Interés del periodo = saldo × tasa nominal × días reales / 365
//  - Seguro de deuda     = saldo × seguroDeudaTasa (≈ 0.0906 % mensual)
//  - Seguro desempleo    = monto fijo
//  - Cuota total fija; capital = cuota − interés − seguros
//  - Un abono extra reduce el capital el día que se paga, así que deja de
//    generar interés desde ese día.

export const CREDITO_DEFAULT = {
  nombre: 'Crédito',
  fechaApertura: '2026-09-22',
  montoOriginal: 18000,
  tasaNominal: 9.25,
  plazo: 96,
  primeraCuota: '2026-11-03',
  cuotaTotal: 286,
  seguroDeudaTasa: 0.0009057,
  seguroDesempleo: 4.77,
  abonoPlan: 114,
};

const pad = (n) => String(n).padStart(2, '0');
const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

const toUTC = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);

export const addMonthsYMD = (ymd, n, day) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = m - 1 + n;
  const yy = y + Math.floor(t / 12);
  const mm = ((t % 12) + 12) % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${pad(mm + 1)}-${pad(Math.min(day ?? d, last))}`;
};

const lastDayOfMonth = (ymd) => addMonthsYMD(`${ymd.slice(0, 7)}-01`, 0, 31);

/**
 * Genera el calendario completo: filas de tipo 'cuota' y 'abono' ordenadas por fecha.
 * abonos: [{ id, date: 'YYYY-MM-DD', amount, planned? }]
 */
export function buildSchedule(credit, abonos = []) {
  const rate = credit.tasaNominal / 100;
  const dia = Number(credit.primeraCuota.split('-')[2]);
  const events = abonos
    .filter((a) => a.amount > 0 && a.date)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  let bal = credit.montoOriginal;
  let cursor = credit.fechaApertura;
  let accrued = 0;
  let ei = 0;
  const rows = [];

  const accrue = (to) => {
    accrued += (bal * rate * Math.max(0, daysBetween(cursor, to))) / 365;
    if (to > cursor) cursor = to;
  };

  for (let n = 1; n <= credit.plazo && bal > 0; n++) {
    const fecha = addMonthsYMD(credit.primeraCuota, n - 1, dia);

    while (ei < events.length && events[ei].date <= fecha && bal > 0) {
      const ev = events[ei++];
      accrue(ev.date);
      const amt = Math.min(ev.amount, bal);
      bal = round2(bal - amt);
      rows.push({ tipo: 'abono', id: ev.id, date: ev.date, planned: !!ev.planned, principal: amt, pago: amt, saldo: bal });
    }
    if (bal <= 0) break;

    accrue(fecha);
    const interes = round2(accrued);
    accrued = 0;
    const seguroDeuda = round2(bal * credit.seguroDeudaTasa);
    const seguroDesempleo = credit.seguroDesempleo;
    let pago = credit.cuotaTotal;
    let principal = round2(pago - interes - seguroDeuda - seguroDesempleo);
    if (n === credit.plazo || principal >= bal) {
      principal = bal;
      pago = round2(bal + interes + seguroDeuda + seguroDesempleo);
    }
    bal = round2(bal - principal);
    rows.push({ tipo: 'cuota', n, date: fecha, interes, principal, seguroDeuda, seguroDesempleo, pago, saldo: bal });
  }
  return rows;
}

const totalInteres = (rows) => round2(rows.filter((r) => r.tipo === 'cuota').reduce((s, r) => s + r.interes, 0));
const lastCuota = (rows) => [...rows].reverse().find((r) => r.tipo === 'cuota');

/**
 * Resumen para la pantalla.
 *  - rows:   calendario proyectado (abonos reales + abono mensual planeado)
 *  - base:   sin ningún abono extra
 *  - real:   solo con abonos ya registrados
 */
export function resumenCredito(credit, abonos, today) {
  const reales = abonos.map((a) => ({ ...a, planned: false }));

  // Abono planeado: uno por mes a fin de mes, en los meses sin abono real.
  const planeados = [];
  if (credit.abonoPlan > 0) {
    const mesesConAbono = new Set(reales.map((a) => a.date.slice(0, 7)));
    let cursor = `${today.slice(0, 7)}-01`;
    for (let i = 0; i < 120; i++) {
      const mes = cursor.slice(0, 7);
      const fin = lastDayOfMonth(cursor);
      if (!mesesConAbono.has(mes) && fin >= today) {
        planeados.push({ id: `plan-${mes}`, date: fin, amount: credit.abonoPlan, planned: true });
      }
      cursor = addMonthsYMD(cursor, 1, 1);
    }
  }

  const rows = buildSchedule(credit, [...reales, ...planeados]);
  const real = buildSchedule(credit, reales);
  const base = buildSchedule(credit, []);

  const hechas = rows.filter((r) => !r.planned && r.date <= today);
  const cuotasPagadas = hechas.filter((r) => r.tipo === 'cuota').length;
  const ultimo = hechas[hechas.length - 1];
  const saldoActual = ultimo ? ultimo.saldo : credit.montoOriginal;
  const proxima = rows.find((r) => r.tipo === 'cuota' && r.date > today);

  const fin = lastCuota(rows);
  const finBase = lastCuota(base);
  const finReal = lastCuota(real);
  const totalCuotas = rows.filter((r) => r.tipo === 'cuota').length;
  const totalCuotasBase = base.filter((r) => r.tipo === 'cuota').length;

  return {
    rows,
    cuotasPagadas,
    totalCuotas,
    saldoActual,
    capitalPagado: round2(credit.montoOriginal - saldoActual),
    proxima,
    fechaFin: fin?.date,
    fechaFinReal: finReal?.date,
    fechaFinBase: finBase?.date,
    mesesAhorrados: totalCuotasBase - totalCuotas,
    interesTotal: totalInteres(rows),
    interesBase: totalInteres(base),
    interesAhorrado: round2(totalInteres(base) - totalInteres(rows)),
    totalAbonado: round2(reales.reduce((s, a) => s + a.amount, 0)),
  };
}
