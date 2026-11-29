import React, { useState, useMemo } from 'react';
import { Landmark, Plus, Trash2, Pencil, DollarSign, Calendar, CheckCircle2, PartyPopper, TrendingDown, Link2 } from 'lucide-react';
import Modal from './Modal';
import { resumenCredito, CREDITO_DEFAULT } from '../lib/credit';
import { formatMoney, formatDate, formatDateLong, getTodayYMD } from '../lib/utils';

// Celdas de la tabla de pagos: más compactas en móvil
const TD = 'px-2 py-2 sm:p-3';

const FIELDS = [
  { key: 'nombre', label: 'Nombre', type: 'text' },
  { key: 'montoOriginal', label: 'Monto original', type: 'number', step: '0.01' },
  { key: 'tasaNominal', label: 'Tasa nominal anual (%)', type: 'number', step: '0.01' },
  { key: 'plazo', label: 'Plazo (meses)', type: 'number', step: '1', int: true },
  { key: 'fechaApertura', label: 'Fecha de apertura', type: 'date' },
  { key: 'primeraCuota', label: 'Primera cuota', type: 'date' },
  { key: 'cuotaTotal', label: 'Cuota de nómina (total del mes)', type: 'number', step: '0.01' },
  { key: 'cuotaQuincenal', label: 'Se descuenta cada quincena (la mitad en cada una)', type: 'checkbox' },
  { key: 'seguroDesempleo', label: 'Seguro de desempleo', type: 'number', step: '0.01' },
  { key: 'seguroDeudaTasa', label: 'Seguro de deuda (% mensual del saldo)', type: 'number', step: '0.0001', pct: true },
  { key: 'abonoPlan', label: 'Abono extra mensual planeado', type: 'number', step: '0.01' },
];

export default function Credito({ credit, abonos, loaded, syncing, onSaveConfig, onAddAbono, onDeleteAbono }) {
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoFecha, setAbonoFecha] = useState(getTodayYMD());
  const [verTodo, setVerTodo] = useState(false);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [cfg, setCfg] = useState({});
  const [cfgError, setCfgError] = useState('');

  const hoy = getTodayYMD();
  const r = useMemo(() => (credit ? resumenCredito(credit, abonos, hoy) : null), [credit, abonos, hoy]);

  if (!loaded) return <div className="text-center text-slate-400 py-16">Cargando crédito...</div>;

  if (!credit) {
    return (
      <div className="max-w-xl mx-auto bg-card rounded-2xl border border-slate-200 p-8 text-center">
        <Landmark className="w-12 h-12 text-blue-600 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-slate-800 mb-1">Aún no hay un crédito</h2>
        <p className="text-slate-500 text-sm mb-6">Cargaremos los datos de tu crédito de $18,000 a 96 meses. Después puedes ajustarlos con el lápiz.</p>
        <button onClick={() => onSaveConfig(CREDITO_DEFAULT)} disabled={syncing} className="px-5 py-2.5 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 disabled:opacity-60">
          Crear crédito
        </button>
      </div>
    );
  }

  const openCfg = () => {
    setCfg(Object.fromEntries(FIELDS.map(f => [f.key, f.pct ? +(credit[f.key] * 100).toFixed(4) : credit[f.key]])));
    setCfgError('');
    setCfgOpen(true);
  };

  const saveCfg = async (e) => {
    e.preventDefault();
    const next = { ...credit };
    for (const f of FIELDS) {
      const v = cfg[f.key];
      if (f.type === 'checkbox') {
        next[f.key] = !!v;
      } else if (f.type === 'number') {
        const n = f.int ? parseInt(v, 10) : parseFloat(v);
        if (isNaN(n) || n < 0) return;
        next[f.key] = f.pct ? n / 100 : n;
      } else {
        next[f.key] = typeof v === 'string' ? v.trim() : v;
      }
    }
    if (!next.montoOriginal || !next.plazo || !next.cuotaTotal) return setCfgError('Monto, plazo y cuota deben ser mayores que cero.');
    if (next.primeraCuota <= next.fechaApertura) return setCfgError('La primera cuota debe ser posterior a la fecha de apertura.');
    if (await onSaveConfig(next)) setCfgOpen(false);
  };

  const submitAbono = async (e) => {
    e.preventDefault();
    const amount = parseFloat(abonoMonto);
    if (isNaN(amount) || amount <= 0 || !abonoFecha) return;
    const ok = await onAddAbono({ amount, date: abonoFecha });
    if (ok) setAbonoMonto('');
  };

  const liquidado = r.saldoActual <= 0;
  const pctPagado = Math.min(100, (r.capitalPagado / credit.montoOriginal) * 100);

  // Tabla: por defecto desde un poco antes de hoy; "ver todo" muestra el calendario completo
  const idxFuturo = r.rows.findIndex(x => x.date > hoy);
  const primerFuturo = idxFuturo < 0 ? Math.max(0, r.rows.length - 14) : Math.max(0, idxFuturo - 2);
  const filas = verTodo ? r.rows : r.rows.slice(primerFuturo, primerFuturo + 14);
  const abonosOrdenados = abonos.slice().sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-3">
      {/* Terminas de pagar */}
      <div className="rounded-2xl p-4 text-white bg-gradient-to-br from-blue-600 to-indigo-600">
        <div className="flex justify-between items-start gap-4">
          <div>
            <p className="text-white/80 text-sm font-semibold uppercase tracking-wider flex items-center gap-2"><Landmark className="w-4 h-4" /> {credit.nombre}</p>
            {liquidado ? (
              <h2 className="text-xl sm:text-2xl font-extrabold mt-2 flex items-center gap-3"><PartyPopper className="w-6 h-6" /> ¡Crédito liquidado!</h2>
            ) : (
              <h2 className="text-xl sm:text-2xl font-extrabold mt-2">Terminas de pagar el {formatDateLong(r.fechaFin)}</h2>
            )}
            {!liquidado && r.mesesAhorrados > 0 && (
              <p className="text-white/80 mt-3 text-sm flex items-center gap-2 flex-wrap">
                <TrendingDown className="w-4 h-4" />
                {r.mesesAhorrados} meses antes que sin abonos ({formatDateLong(r.fechaFinBase)}) · ahorras ≈ {formatMoney(r.interesAhorrado)} en intereses
              </p>
            )}
            {!liquidado && credit.abonoPlan > 0 && (
              <p className="text-white/70 text-xs mt-1">
                Proyección: abonos registrados + {formatMoney(credit.abonoPlan)} extra cada mes. Solo con lo ya abonado: {formatDateLong(r.fechaFinReal)}.
              </p>
            )}
          </div>
          <button onClick={openCfg} className="p-2 bg-white/15 hover:bg-white/25 rounded-lg shrink-0" title="Editar datos del crédito"><Pencil className="w-4 h-4" /></button>
        </div>
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Stat label="Cuotas pagadas" value={`${r.cuotasPagadas} de ${r.totalCuotas}`} sub={`Plazo original: ${credit.plazo}`} />
        <Stat label="Saldo actual" value={formatMoney(r.saldoActual)} sub={`de ${formatMoney(credit.montoOriginal)}`} />
        <Stat label="Capital pagado" value={formatMoney(r.capitalPagado)} sub={`${pctPagado.toFixed(1)} %`} />
        <Stat label="Intereses restantes" value={formatMoney(r.interesTotal)} sub={`Sin abonos: ${formatMoney(r.interesBase)}`} />
      </div>
      <div className="bg-card rounded-2xl border border-slate-200 p-4">
        <div className="w-full bg-slate-100 rounded-full h-3"><div className="bg-emerald-500 h-3 rounded-full transition-all duration-700" style={{ width: `${pctPagado}%` }} /></div>
      </div>

      <div className="space-y-3">
        {/* Próxima cuota */}
        <div className="bg-card rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3">Próxima cuota (nómina{credit.cuotaQuincenal ? ', cada quincena' : ', 2ª quincena'})</h3>
          {r.proxima ? (
            <>
              <div className="flex items-end justify-between mb-3">
                <span className="text-2xl font-extrabold text-slate-800">{formatMoney(r.proxima.pago)}</span>
                <span className="text-sm text-slate-500">Cuota #{r.proxima.n} · {formatDate(r.proxima.date)}</span>
              </div>
              <dl className="text-sm divide-y divide-slate-100">
                <Row k="Capital" v={r.proxima.principal} />
                <Row k="Intereses" v={r.proxima.interes} />
                <Row k="Seguro de deuda" v={r.proxima.seguroDeuda} />
                <Row k="Seguro de desempleo" v={r.proxima.seguroDesempleo} />
              </dl>
            </>
          ) : <p className="text-slate-400 text-sm">Sin cuotas pendientes.</p>}
          <p className="text-xs text-slate-400 mt-3 flex items-center gap-1.5"><Link2 className="w-3.5 h-3.5" /> En el presupuesto: «Desc. Nómina» {credit.cuotaQuincenal ? `en cada quincena (${formatMoney(credit.cuotaTotal / 2)} c/u)` : '(2ª quincena)'}. Las cuotas se cuentan como pagadas a partir de su fecha.</p>
        </div>

        {/* Abonos */}
        <div className="bg-card rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3">Abonos extra</h3>
          <form onSubmit={submitAbono} className="flex flex-wrap gap-2 mb-2">
            <div className="relative flex-1 min-w-[7rem]">
              <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input type="number" step="0.01" required value={abonoMonto} onChange={e => setAbonoMonto(e.target.value)} placeholder={credit.abonoPlan ? credit.abonoPlan.toFixed(2) : '0.00'} className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500" />
            </div>
            <input type="date" required value={abonoFecha} onChange={e => setAbonoFecha(e.target.value)} className="px-3 py-2.5 border border-slate-300 rounded-xl text-slate-700 focus:ring-2 focus:ring-blue-500" />
            <button type="submit" disabled={syncing} className="flex items-center gap-1 px-4 py-2.5 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 disabled:opacity-60"><Plus className="w-4 h-4" /> Abonar</button>
          </form>
          {credit.abonoPlan > 0 && (
            <button onClick={() => onAddAbono({ amount: credit.abonoPlan, date: abonoFecha || hoy })} disabled={syncing} className="text-xs text-blue-600 hover:underline disabled:opacity-50 mb-3">
              Registrar abono planeado de {formatMoney(credit.abonoPlan)} (total {formatMoney(credit.cuotaTotal + credit.abonoPlan)} al mes)
            </button>
          )}
          <p className="text-xs text-slate-400 mb-3 flex items-center gap-1.5"><Link2 className="w-3.5 h-3.5" /> Cada abono se registra también en el presupuesto («Abono Extra», 2ª quincena).</p>
          {abonosOrdenados.length === 0 ? (
            <p className="text-slate-400 text-sm py-4 text-center">Aún no hay abonos registrados.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {abonosOrdenados.map(a => (
                <div key={a.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50">
                  <div>
                    <div className="font-semibold text-slate-800">{formatMoney(a.amount)}</div>
                    <div className="text-xs text-slate-400 flex items-center gap-1"><Calendar className="w-3 h-3" /> {formatDate(a.date)}{a.date > hoy ? ' · programado' : ''}</div>
                  </div>
                  <button onClick={() => onDeleteAbono(a)} disabled={syncing} className="text-slate-400 hover:text-red-500 p-2 bg-card rounded-lg shadow-sm border border-slate-200 disabled:opacity-50"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          )}
          {r.totalAbonado > 0 && <p className="text-sm text-slate-600 mt-3">Total abonado: <span className="font-semibold">{formatMoney(r.totalAbonado)}</span></p>}
        </div>
      </div>

      {/* Calendario */}
      <div className="bg-card rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 flex justify-between items-center border-b border-slate-100">
          <h3 className="font-bold text-slate-800">Tabla de pagos</h3>
          <button onClick={() => setVerTodo(v => !v)} className="text-sm text-blue-600 hover:underline">{verTodo ? 'Ver menos' : `Ver todo (${r.rows.length})`}</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm text-left">
            <thead className="bg-slate-50 text-slate-500 font-medium">
              <tr>
                <th className={TD}>#</th><th className={TD}>Fecha</th><th className={`${TD} text-right`}>Capital</th>
                <th className={`${TD} text-right`}>Intereses</th><th className={`${TD} text-right hidden sm:table-cell`}>Seguros</th>
                <th className={`${TD} text-right hidden sm:table-cell`}>Pago</th><th className={`${TD} text-right`}>Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filas.map((x, i) => x.tipo === 'abono' ? (
                <tr key={`a${x.id}${i}`} className={`${x.planned ? 'text-slate-400 italic' : 'bg-emerald-50 text-emerald-700'}`}>
                  <td className={TD}>+</td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(x.date)}<span className="sm:hidden block text-[10px]">{x.planned ? 'Abono planeado' : 'Abono extra'}</span></td>
                  <td className={`${TD} text-right`}>{formatMoney(x.principal)}</td><td className={`${TD} text-right`}>—</td>
                  <td className={`${TD} text-right hidden sm:table-cell`}>—</td>
                  <td className={`${TD} text-right font-medium hidden sm:table-cell`}>{x.planned ? 'Abono planeado' : 'Abono extra'}</td>
                  <td className={`${TD} text-right`}>{formatMoney(x.saldo)}</td>
                </tr>
              ) : (
                <tr key={`c${x.n}`} className={x.date <= hoy ? 'text-slate-400' : 'text-slate-700'}>
                  <td className={`${TD} font-medium`}>{x.n}</td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(x.date)} {x.date <= hoy && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 inline ml-1" />}</td>
                  <td className={`${TD} text-right`}>{formatMoney(x.principal)}</td><td className={`${TD} text-right`}>{formatMoney(x.interes)}</td>
                  <td className={`${TD} text-right hidden sm:table-cell`}>{formatMoney(x.seguroDeuda + x.seguroDesempleo)}</td>
                  <td className={`${TD} text-right font-semibold hidden sm:table-cell`}>{formatMoney(x.pago)}</td>
                  <td className={`${TD} text-right`}>{formatMoney(x.saldo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400 p-4 border-t border-slate-100">Estimación: interés = saldo × tasa × días reales / 365; los abonos reducen capital desde el día en que se pagan. Puede diferir unos centavos del estado del banco.</p>
      </div>

      {cfgOpen && (
        <Modal title="Datos del crédito" onClose={() => setCfgOpen(false)}>
          <form onSubmit={saveCfg} className="p-5 space-y-3">
            {FIELDS.map(f => f.type === 'checkbox' ? (
              <label key={f.key} className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={!!cfg[f.key]} onChange={e => setCfg(p => ({ ...p, [f.key]: e.target.checked }))} className="mt-0.5 w-4 h-4 accent-blue-600" />
                <span>{f.label}{cfg.cuotaTotal > 0 && <span className="block text-xs text-slate-400">{formatMoney(Math.round(cfg.cuotaTotal * 50) / 100)} en la 1ª y el resto en la 2ª. En el presupuesto queda un «Desc. Nómina» vinculado en cada quincena.</span>}</span>
              </label>
            ) : (
              <div key={f.key}>
                <label className="block text-sm font-medium text-slate-700 mb-1">{f.label}</label>
                <input type={f.type} step={f.step} min={f.type === 'number' ? 0 : undefined} inputMode={f.type === 'number' ? 'decimal' : undefined} required value={cfg[f.key] ?? ''} onChange={e => setCfg(p => ({ ...p, [f.key]: e.target.value }))} className="block w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 text-slate-700" />
              </div>
            ))}
            {cfgError && <p className="text-sm text-red-600">{cfgError}</p>}
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setCfgOpen(false)} className="flex-1 py-2.5 bg-slate-100 text-slate-700 font-medium rounded-xl hover:bg-slate-200">Cancelar</button>
              <button type="submit" disabled={syncing} className="flex-1 py-2.5 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 disabled:opacity-70">Guardar</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

const Stat = ({ label, value, sub }) => (
  <div className="bg-card rounded-2xl border border-slate-200 p-4">
    <span className="text-xs text-slate-400 uppercase font-bold tracking-wider">{label}</span>
    <div className="text-xl font-extrabold text-slate-800 mt-1">{value}</div>
    <div className="text-xs text-slate-400 mt-0.5">{sub}</div>
  </div>
);

const Row = ({ k, v }) => (
  <div className="flex justify-between py-2"><dt className="text-slate-500">{k}</dt><dd className="font-medium text-slate-700">{formatMoney(v)}</dd></div>
);
