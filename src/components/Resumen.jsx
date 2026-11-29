import React from 'react';
import { ChevronRight } from 'lucide-react';
import { formatMoney } from '../lib/utils';

const SEMAFORO = {
  ok: { texto: 'text-emerald-600', punto: 'bg-emerald-500', etiqueta: 'Vas bien' },
  alerta: { texto: 'text-amber-600', punto: 'bg-amber-400', etiqueta: 'Con cuidado' },
  peligro: { texto: 'text-red-600', punto: 'bg-red-500', etiqueta: 'Sin margen' },
};

// Resumen del mes: lo que quedaría a fin de mes (semáforo), una fila por quincena y el
// total. Tocar una quincena la muestra.
export default function Resumen({ filas, restante, onSelect }) {
  const sem = SEMAFORO[restante.nivel];
  return (
    <section className="bg-card rounded-2xl border border-slate-200 divide-y divide-slate-100">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-700">{restante.cerrado ? 'Te sobró' : 'Te quedaría a fin de mes'}</div>
          <div className="text-xs text-slate-400">
            {restante.cerrado ? 'Ingresos menos gastos' : restante.conOtros ? 'Si gastas lo presupuestado (de «Otros», solo lo ya gastado)' : 'Si gastas todo lo presupuestado'}
            {restante.prestado > 0 && ` · sin contar ${formatMoney(restante.prestado)} por cobrar`}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className={`text-2xl font-extrabold leading-tight tabular-nums ${sem.texto}`}>{formatMoney(restante.valor)}</div>
          {!restante.cerrado && (
            <div className={`text-[11px] font-semibold flex items-center justify-end gap-1 ${sem.texto}`}>
              <span className={`w-2 h-2 rounded-full ${sem.punto}`} /> {sem.etiqueta}
            </div>
          )}
        </div>
      </div>
      {filas.map(f => {
        const ref = f.presupuesto > 0 ? f.presupuesto : f.ingreso;
        const pct = ref > 0 ? Math.min((f.gastado / ref) * 100, 100) : 0;
        const over = ref > 0 && f.gastado > ref;
        const barra = over ? 'bg-red-500' : pct > 80 ? 'bg-amber-400' : f.color;
        const Fila = f.q ? 'button' : 'div';
        return (
          <Fila key={f.label} {...(f.q ? { onClick: () => onSelect(f.q) } : {})} className="w-full flex items-center gap-2 px-4 py-2.5 text-left">
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className={`flex items-center gap-1.5 ${f.q ? 'font-medium text-slate-700' : 'font-bold text-slate-800'}`}>
                  {f.label}
                  {f.actual && <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full">ahora</span>}
                </span>
                <span className="text-xs text-slate-400 whitespace-nowrap">
                  <b className={over ? 'text-red-600' : 'text-slate-700'}>{formatMoney(f.gastado)}</b> / {formatMoney(ref)}
                </span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-1.5">
                <div className={`${barra} h-1.5 rounded-full transition-all duration-700`} style={{ width: `${pct}%` }} />
              </div>
            </div>
            {f.q && <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />}
          </Fila>
        );
      })}
    </section>
  );
}
