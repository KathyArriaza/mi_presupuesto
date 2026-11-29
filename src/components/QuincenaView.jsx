import React, { useState } from 'react';
import { Plus, CheckCircle2, Eye, Link2, Gift, ChevronDown, GripVertical, ArrowUpDown, Check } from 'lucide-react';
import { formatMoney } from '../lib/utils';
import { useArrastre } from '../lib/arrastre';

const EPS = 0.005;

// Una quincena: cabecera con el disponible y lista compacta de gastos. Tocar el
// nombre de un gasto abre su historial (y desde ahí se edita). Con «Ordenar» (⇅) aparece una
// agarradera (⋮⋮) para arrastrar cada gasto dentro de su grupo y dejar arriba los prioritarios.
export default function QuincenaView({
  quincena, title, categories, gastadoPorCat, totalGastado, prestado = 0, ingreso, extras = 0, remanenteAnterior,
  restoDisponible, reservaQ2 = 0, isReadOnly, syncing, abierta = true, onToggle,
  onShowDetails, onCompletar, onRegistrar, onAddCategory, onAddExtra, onAddOtros, onMover,
}) {
  const [ordenando, setOrdenando] = useState(false);
  const ordenar = ordenando && !isReadOnly;
  const fijos = categories.filter(c => c.type === 'fijo');
  const variables = categories.filter(c => c.type !== 'fijo');
  const saldoReal = (remanenteAnterior ?? 0) + ingreso + extras - totalGastado - prestado;
  const totalPresupuesto = categories.reduce((s, c) => s + c.budget, 0);
  const gastado = (cat) => gastadoPorCat[cat.id] || 0;
  const linkIcon = (cat) => cat.creditKind && <Link2 className="w-3 h-3 text-blue-400 shrink-0" aria-label="Vinculado a Crédito" />;
  const arrFijos = useArrastre(fijos, onMover);
  const arrVariables = useArrastre(variables, onMover);
  // Agarradera para arrastrar el gasto dentro de su grupo
  const agarradera = (arr, cat, total) => ordenar && total > 1 && (
    <span {...arr.agarradera(cat.id)} className="-ml-2 p-1.5 text-slate-400 hover:text-slate-600 shrink-0 select-none" title="Arrastra para ordenar" aria-hidden="true">
      <GripVertical className="w-4 h-4" />
    </span>
  );
  const claseFila = (arr, cat) => arr.arrastrando === cat.id ? 'bg-card shadow-lg rounded-lg ring-1 ring-slate-200' : '';
  const mostrarOtros = !isReadOnly && !ordenar && restoDisponible > 0;

  const Cabecera = onToggle ? 'button' : 'div';
  return (
    <section id={`q${quincena}`} className="bg-card rounded-2xl border border-slate-200 overflow-hidden scroll-mt-16">
      <Cabecera {...(onToggle ? { onClick: onToggle, 'aria-expanded': abierta } : {})}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left">
        <div className="min-w-0">
          <h2 className="font-bold text-slate-800 flex items-center gap-1.5">
            {title}
            {isReadOnly && <Eye className="w-3.5 h-3.5 text-slate-400" aria-label="Solo lectura" />}
          </h2>
          <p className="text-xs text-slate-500">Gastado {formatMoney(totalGastado)} de {formatMoney(totalPresupuesto)}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">{remanenteAnterior !== undefined ? 'Disponible real' : 'Disponible'}</div>
            <div className={`text-lg font-extrabold leading-tight ${saldoReal >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatMoney(saldoReal)}</div>
          </div>
          {onToggle && <ChevronDown className={`w-5 h-5 text-slate-400 transition-transform ${abierta ? 'rotate-180' : ''}`} />}
        </div>
      </Cabecera>

      {abierta && <>
        {(extras > 0 || prestado > 0 || reservaQ2 > 0 || remanenteAnterior !== undefined) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-2 text-xs text-slate-500">
            {extras > 0 && <span className="text-emerald-600 font-semibold">+{formatMoney(extras)} extra</span>}
            {prestado > 0 && <span className="text-amber-600" title="Lo que pagaste por otros (Split)">Por cobrar {formatMoney(prestado)}</span>}
            {remanenteAnterior !== undefined && <span>Incluye lo que sobró de la 1ª</span>}
            {reservaQ2 > 0 && <span className="text-amber-600" title="Los gastos de la 2ª quincena pasan su salario">Reserva {formatMoney(reservaQ2)} para la 2ª</span>}
          </div>
        )}

        {categories.length === 0 && (
          <p className="text-center py-6 text-slate-400 text-sm border-t border-slate-100">
            {isReadOnly ? 'Sin gastos en esta quincena.' : 'Aún no hay gastos en esta quincena.'}
          </p>
        )}

        {fijos.length > 0 && (
          <Grupo titulo="Fijos">
            {fijos.map(cat => {
              const g = gastado(cat);
              const isPaid = cat.budget > 0 ? g >= cat.budget - EPS : g > 0;
              const parcial = !isPaid && g > 0;
              return (
                <li key={cat.id} {...arrFijos.fila(cat.id)} className={`flex items-center gap-2 px-4 py-1.5 ${claseFila(arrFijos, cat)}`}>
                  {agarradera(arrFijos, cat, fijos.length)}
                  <button onClick={() => !ordenar && onShowDetails(cat)} className="flex-1 min-w-0 flex items-baseline justify-between gap-2 py-1 text-left">
                    <span className={`text-sm font-medium flex items-center gap-1 min-w-0 ${isPaid ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                      <span className="truncate">{cat.name}</span>{linkIcon(cat)}
                    </span>
                    <span className="text-xs text-slate-400 whitespace-nowrap">
                      {parcial && <span className="text-amber-600">{formatMoney(g)} / </span>}{formatMoney(cat.budget)}
                    </span>
                  </button>
                  {ordenar ? null : isPaid
                    ? <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" aria-label="Pagado" />
                    : !isReadOnly && <>
                      <button onClick={() => onRegistrar(cat)} disabled={syncing} className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg disabled:opacity-50" aria-label="Registrar otro monto"><Plus className="w-4 h-4" /></button>
                      <button onClick={() => onCompletar(cat)} disabled={syncing} className="text-xs font-semibold bg-blue-50 text-blue-700 px-2.5 py-1.5 rounded-lg hover:bg-blue-100 disabled:opacity-50">Pagar</button>
                    </>}
                </li>
              );
            })}
          </Grupo>
        )}

        {(variables.length > 0 || mostrarOtros) && (
          <Grupo titulo="Variables">
            {variables.map(cat => {
              const g = gastado(cat);
              const disponible = cat.budget - g;
              const percent = cat.budget > 0 ? Math.min((g / cat.budget) * 100, 100) : (g > 0 ? 100 : 0);
              const barra = percent >= 100 ? 'bg-red-500' : percent > 80 ? 'bg-amber-400' : 'bg-blue-500';
              return (
                <li key={cat.id} {...arrVariables.fila(cat.id)} className={`flex items-center gap-2 px-4 py-2 ${claseFila(arrVariables, cat)}`}>
                  {agarradera(arrVariables, cat, variables.length)}
                  <button onClick={() => !ordenar && onShowDetails(cat)} className="flex-1 min-w-0 text-left">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-slate-700 flex items-center gap-1 min-w-0">
                        <span className="truncate">{cat.name}</span>{linkIcon(cat)}
                        {cat.resto && <span className="text-[10px] font-normal text-slate-400 shrink-0" title="Lo que queda del salario de la quincena">restante</span>}
                      </span>
                      <span className="text-xs text-slate-400 whitespace-nowrap">
                        <b className={disponible < 0 ? 'text-red-600' : 'text-slate-700'}>{formatMoney(disponible)}</b> / {formatMoney(cat.budget)}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 mt-1.5">
                      <div className={`${barra} h-1.5 rounded-full transition-all duration-500`} style={{ width: `${percent}%` }} />
                    </div>
                  </button>
                  {!isReadOnly && !ordenar && (
                    <button onClick={() => onRegistrar(cat)} className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg shrink-0" aria-label={`Registrar en ${cat.name}`}><Plus className="w-4 h-4" /></button>
                  )}
                </li>
              );
            })}
            {mostrarOtros && (
              <li>
                <button onClick={() => onAddOtros(quincena)} disabled={syncing} className="w-full flex items-center justify-between gap-2 px-4 py-2 text-left text-sm text-slate-500 hover:bg-slate-50 disabled:opacity-50">
                  <span className="flex items-center gap-1.5"><Plus className="w-4 h-4 text-blue-600" /> Agregar «Otros»</span>
                  <span className="text-xs text-slate-400 text-right">restante del salario: {formatMoney(restoDisponible)}{reservaQ2 > 0 && <span className="block text-amber-600">ya sin los {formatMoney(reservaQ2)} de la 2ª</span>}</span>
                </button>
              </li>
            )}
          </Grupo>
        )}

        {ordenar && (
          <div className="border-t border-slate-100">
            <p className="px-4 pt-2 text-xs text-slate-400 text-center">Arrastra desde ⋮⋮ para cambiar el orden</p>
            <button onClick={() => setOrdenando(false)} className="w-full py-2.5 text-sm font-semibold text-blue-600 hover:bg-blue-50 flex items-center justify-center gap-1.5"><Check className="w-4 h-4" /> Listo</button>
          </div>
        )}
        {!isReadOnly && !ordenar && (
          <div className="grid grid-cols-[1fr_1fr_auto] border-t border-slate-100 text-sm font-medium">
            <button onClick={() => onAddCategory(quincena)} className="py-2.5 text-slate-500 hover:text-blue-600 hover:bg-slate-50 flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" /> Gasto</button>
            <button onClick={() => onAddExtra(quincena)} className="py-2.5 text-emerald-600 hover:bg-emerald-50 flex items-center justify-center gap-1.5 border-l border-slate-100"><Gift className="w-4 h-4" /> Ingreso extra</button>
            {categories.length > 1 && (
              <button onClick={() => setOrdenando(true)} className="px-4 py-2.5 text-slate-500 hover:text-blue-600 hover:bg-slate-50 flex items-center justify-center gap-1.5 border-l border-slate-100" aria-label="Ordenar gastos" title="Ordenar gastos por prioridad"><ArrowUpDown className="w-4 h-4" /><span className="hidden sm:inline">Ordenar</span></button>
            )}
          </div>
        )}
      </>}
    </section>
  );
}

const Grupo = ({ titulo, children }) => (
  <div className="border-t border-slate-100">
    <h3 className="px-4 pt-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider">{titulo}</h3>
    <ul className="divide-y divide-slate-100">{children}</ul>
  </div>
);
