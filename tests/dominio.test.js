import test from 'node:test';
import assert from 'node:assert/strict';
import { planQuincenas, restoDeQuincena, creditCats } from '../src/lib/plantillas.js';
import { buildSchedule, resumenCredito, CREDITO_DEFAULT } from '../src/lib/credit.js';
import { compensables, partesIguales, unirPersonas } from '../src/lib/split.js';

test('P01 · reserva para la segunda quincena y residual de cada mitad', () => {
  const categorias = [{ quincena: 1, budget: 650 }, { quincena: 2, budget: 800 },
    { quincena: 1, budget: 999, resto: true }];
  const salario = q => ({ 1: 800, 2: 700 })[q];
  const { faltante, tope1, corto } = planQuincenas(categorias, salario);
  assert.deepEqual([faltante, tope1, corto], [100, 700, 0]);
  assert.deepEqual([1, 2].map(q => restoDeQuincena(categorias, q, salario)), [50, 0]);
});

test('C01 · primera cuota al centavo', () => {
  const cuota = buildSchedule(CREDITO_DEFAULT)[0];
  assert.deepEqual(cuota, { tipo: 'cuota', n: 1, date: '2026-11-03', interes: 191.59,
    principal: 73.34, seguroDeuda: 16.30, seguroDesempleo: 4.77, pago: 286, saldo: 17926.66 });
});

test('C02 · abono antes de cuota y exclusión del planeado del mes', () => {
  const abono = { id: 'ejemplo', date: '2026-11-03', amount: 50 };
  const proyeccion = resumenCredito(CREDITO_DEFAULT, [abono], '2026-11-01');
  const [primero, cuota] = proyeccion.rows;
  assert.equal(primero.tipo, 'abono');
  assert.equal(primero.saldo, 17950);
  assert.equal(cuota.interes, 191.59);
  assert.equal(proyeccion.rows.some(r => r.planned && r.date.startsWith('2026-11')), false);
  assert.equal(proyeccion.rows.some(r => r.planned && r.date === '2026-12-31'), true);
  assert.ok(proyeccion.fechaFin <= proyeccion.fechaFinReal);
  assert.ok(proyeccion.fechaFinReal <= proyeccion.fechaFinBase);
});

test('C03 · descuento quincenal conserva monto y vencimientos mensuales', () => {
  const credito = { ...CREDITO_DEFAULT, cuotaTotal: 286.01, fechaApertura: '2026-12-31', primeraCuota: '2027-01-31' };
  for (const cuotaQuincenal of [false, true]) {
    const config = { ...credito, cuotaQuincenal };
    const descuentos = creditCats(config).filter(c => c.creditKind === 'cuota');
    assert.equal(descuentos.length, cuotaQuincenal ? 2 : 1);
    assert.equal(descuentos.reduce((s, c) => s + Math.round(c.budget * 100), 0), 28601);
    assert.deepEqual(buildSchedule(config).slice(0, 3).map(r => r.date),
      ['2027-01-31', '2027-02-28', '2027-03-31']);
  }
});

test('S01 · parte de cada tercero', () => assert.equal(partesIguales(10, 2), 3.33));

test('S02 y S03 · nombres equivalentes y tres sentidos de compensación', () => {
  assert.deepEqual(unirPersonas(['José Pérez', ' jose   perez ']), ['José Pérez']);
  for (const [cobrar, pagar, esperado] of [[50, 35, 15], [35, 50, -15], [35, 35, 0]]) {
    const grupos = compensables([{ persona: 'José Pérez', tipo: 'cobrar', amount: cobrar },
      { persona: ' jose   perez ', tipo: 'pagar', amount: pagar }]);
    assert.equal(grupos.length, 1);
    assert.equal(grupos[0].neto, esperado);
  }
});
