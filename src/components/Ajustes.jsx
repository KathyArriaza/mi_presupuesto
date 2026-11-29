import React, { useState } from 'react';
import { LogOut, Check, Settings, DollarSign } from 'lucide-react';
import Modal from './Modal';
import { MODOS, ACENTOS } from '../lib/tema';
import { round2 } from '../lib/utils';

// Perfil: salario por quincena, apariencia (modo y color de acento) y cerrar sesión
export default function Ajustes({ user, tema, onTema, onLogout, onClose, ingresos, syncing, onGuardarIngresos }) {
  const [salario, setSalario] = useState(() => ({ 1: String(ingresos?.[1] ?? ''), 2: String(ingresos?.[2] ?? '') }));
  const [guardado, setGuardado] = useState(false);
  const valores = { 1: round2(parseFloat(salario[1])), 2: round2(parseFloat(salario[2])) };
  const valido = [1, 2].every(q => !isNaN(valores[q]) && valores[q] >= 0);
  const cambio = valido && (valores[1] !== (ingresos?.[1] ?? 0) || valores[2] !== (ingresos?.[2] ?? 0));

  const guardar = async (e) => {
    e.preventDefault();
    if (!valido) return;
    if (await onGuardarIngresos(valores)) setGuardado(true);
  };

  return (
    <Modal size="max-w-sm" title={<><Settings className="w-5 h-5 text-blue-600" /> Ajustes</>} onClose={onClose}>
      <div className="p-5 space-y-5">
        <div className="flex items-center gap-3">
          <Avatar user={user} className="w-10 h-10" />
          <div className="min-w-0">
            <div className="font-semibold text-slate-800 truncate">{user.displayName || 'Usuario'}</div>
            <div className="text-xs text-slate-400 truncate">{user.email}</div>
          </div>
        </div>

        <form onSubmit={guardar}>
          <h4 className="text-sm font-medium text-slate-700">Salario por quincena</h4>
          <p className="text-xs text-slate-400 mb-2">Se aplica al mes actual y a los planificados. Los meses cerrados conservan el suyo.</p>
          <div className="grid grid-cols-2 gap-2">
            {[1, 2].map(q => (
              <label key={q} className="block">
                <span className="text-xs text-slate-500">{q}ª quincena</span>
                <div className="relative mt-0.5">
                  <DollarSign className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input id={`salario-${q}`} type="number" inputMode="decimal" step="0.01" min="0" required value={salario[q]}
                    onChange={e => { setSalario(p => ({ ...p, [q]: e.target.value })); setGuardado(false); }}
                    className="block w-full pl-8 pr-2 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 text-slate-700" />
                </div>
              </label>
            ))}
          </div>
          {(cambio || guardado) && (
            <button type="submit" disabled={syncing || !cambio} className="mt-2 w-full py-2 bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 disabled:opacity-60 flex items-center justify-center gap-1.5">
              {guardado && !cambio ? <><Check className="w-4 h-4" /> Guardado</> : syncing ? 'Guardando...' : 'Guardar salario'}
            </button>
          )}
        </form>

        <div>
          <h4 className="text-sm font-medium text-slate-700 mb-2">Modo</h4>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
            {MODOS.map(m => (
              <button key={m.id} onClick={() => onTema({ ...tema, modo: m.id })}
                className={`py-2 rounded-lg text-sm font-medium transition-colors ${tema.modo === m.id ? 'bg-card shadow-sm text-slate-800' : 'text-slate-500'}`}>{m.label}</button>
            ))}
          </div>
        </div>

        <div>
          <h4 className="text-sm font-medium text-slate-700 mb-2">Color</h4>
          <div className="flex gap-3">
            {ACENTOS.map(a => (
              <button key={a.id} onClick={() => onTema({ ...tema, acento: a.id })} title={a.label} aria-label={a.label} aria-pressed={tema.acento === a.id}
                className="w-9 h-9 rounded-full flex items-center justify-center"
                style={{ backgroundColor: a.hex, boxShadow: tema.acento === a.id ? `0 0 0 2px rgb(var(--c-card)), 0 0 0 4px ${a.hex}` : undefined }}>
                {tema.acento === a.id && <Check className="w-4 h-4 text-white" />}
              </button>
            ))}
          </div>
        </div>

        <button onClick={onLogout} className="w-full py-2.5 text-red-600 bg-red-50 hover:bg-red-100 font-medium rounded-xl flex items-center justify-center gap-2">
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </div>
    </Modal>
  );
}

export const Avatar = ({ user, className = 'w-8 h-8' }) => (user.photoURL
  ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className={`${className} rounded-full bg-slate-100`} />
  : <span className={`${className} rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center`}>{(user.displayName || 'U').charAt(0).toUpperCase()}</span>);
