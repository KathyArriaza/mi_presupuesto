import React, { useState } from 'react';
import { ReceiptText, Trash2, ChevronDown } from 'lucide-react';
import { esPrestado } from '../lib/split';
import { formatMoney, formatDate } from '../lib/utils';

const colorCategoria = (t) => (t.esIngreso ? 'text-emerald-600' : esPrestado(t) ? 'text-amber-600' : 'text-slate-700');

// Movimientos del mes (gastos e ingresos extra), plegados por defecto
export default function Movimientos({ movimientos, isReadOnly, syncing, onBorrar }) {
  const [abierta, setAbierta] = useState(false);
  if (!movimientos.length) return null;
  return (
    <section className="bg-card rounded-2xl border border-slate-200 overflow-hidden">
      <button onClick={() => setAbierta(a => !a)} aria-expanded={abierta} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left">
        <span className="font-bold text-slate-800 flex items-center gap-2"><ReceiptText className="w-4 h-4 text-slate-400" /> Movimientos <span className="text-xs font-semibold text-slate-400">{movimientos.length}</span></span>
        <ChevronDown className={`w-5 h-5 text-slate-400 transition-transform ${abierta ? 'rotate-180' : ''}`} />
      </button>
      {abierta && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {movimientos.map(t => (
            <li key={t.id} className="flex items-center gap-2 px-4 py-2">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${t.quincena === 1 ? 'bg-blue-400' : 'bg-indigo-400'}`} title={`${t.quincena}ª quincena`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className={`font-medium truncate ${colorCategoria(t)}`}>{t.categoryName}</span>
                  <span className={`font-semibold whitespace-nowrap ${t.esIngreso ? 'text-emerald-600' : 'text-slate-800'}`}>{t.esIngreso ? '+' : ''}{formatMoney(t.amount)}</span>
                </div>
                <div className="text-xs text-slate-400 truncate">{formatDate(t.date)} · {t.description}</div>
              </div>
              {!isReadOnly && (
                <button onClick={() => onBorrar(t)} disabled={syncing} className="p-1.5 -mr-1.5 text-slate-300 hover:text-red-500 disabled:opacity-50 shrink-0" aria-label="Eliminar"><Trash2 className="w-4 h-4" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
