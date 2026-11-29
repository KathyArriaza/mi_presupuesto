import React, { useState, useEffect } from 'react';
import { Users, Plus, Trash2, Pencil, DollarSign, Calendar, CheckCircle2, Undo2, HandCoins, UserPlus, X, ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronUp, ArrowLeftRight, UserRound } from 'lucide-react';
import Modal from './Modal';
import { TIPOS_SPLIT, agruparPorPersona, partesIguales, compensables, sugerirPersonas, nombreCanonico, unirPersonas, claveNombre } from '../lib/split';
import { formatMoney, formatDate, getTodayYMD, mesIdToLabel, quincenaDeFecha, round2, sumAmounts } from '../lib/utils';

const INPUT = 'block w-full px-3 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 text-slate-700';
const BTN_PRIMARY = 'flex-1 py-2.5 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 disabled:opacity-70 flex justify-center items-center gap-2';
const BTN_SECONDARY = 'flex-1 py-2.5 bg-slate-100 text-slate-700 font-medium rounded-xl hover:bg-slate-200';
const LABEL = 'block text-sm font-medium text-slate-700 mb-1';

const quincenaLabel = (q) => (q === 1 ? '1ª quincena' : '2ª quincena');

export default function Split({ splits, personas, loaded, syncing, maxMesId, cargarCategorias, onCrear, onSaldar, onDeshacer, onEliminar, onEditar, onCompensar, onGuardarPersonas }) {
  const [nueva, setNueva] = useState(null);     // tipo inicial del formulario
  const [saldar, setSaldar] = useState(null);   // { items }
  const [editar, setEditar] = useState(null);   // item
  const [verHistorial, setVerHistorial] = useState(false);

  if (!loaded) return <div className="text-center text-slate-400 py-16">Cargando cuentas...</div>;

  const pendientes = splits.filter(s => !s.saldado);
  const saldados = splits.filter(s => s.saldado).sort((a, b) => (b.fechaSaldado || '').localeCompare(a.fechaSaldado || ''));
  const totalDe = (tipo) => sumAmounts(pendientes.filter(s => s.tipo === tipo));
  const mesHoy = getTodayYMD().slice(0, 7);

  return (
    <div className="space-y-3">
      {/* Resumen */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl p-3 bg-emerald-50 border border-emerald-100">
          <p className="text-xs sm:text-sm font-bold text-emerald-600 uppercase tracking-wider flex items-center gap-1.5"><ArrowDownLeft className="w-4 h-4" /> Te deben</p>
          <p className="text-xl min-[400px]:text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums truncate">{formatMoney(totalDe('cobrar'))}</p>
          <button onClick={() => setNueva('cobrar')} className="mt-2 text-sm font-medium text-emerald-700 bg-card border border-emerald-200 px-3 py-1.5 rounded-lg hover:bg-emerald-100 flex items-center gap-1.5"><Plus className="w-4 h-4" /> Me deben</button>
        </div>
        <div className="rounded-2xl p-3 bg-amber-50 border border-amber-100">
          <p className="text-xs sm:text-sm font-bold text-amber-600 uppercase tracking-wider flex items-center gap-1.5"><ArrowUpRight className="w-4 h-4" /> Debes</p>
          <p className="text-xl min-[400px]:text-2xl font-extrabold text-amber-700 mt-1 tabular-nums truncate">{formatMoney(totalDe('pagar'))}</p>
          <button onClick={() => setNueva('pagar')} className="mt-2 text-sm font-medium text-amber-700 bg-card border border-amber-200 px-3 py-1.5 rounded-lg hover:bg-amber-100 flex items-center gap-1.5"><Plus className="w-4 h-4" /> Yo debo</button>
        </div>
      </div>

      <Compensables grupos={compensables(pendientes)} syncing={syncing} onCompensar={onCompensar} />

      <div className="space-y-3">
        {['cobrar', 'pagar'].map(tipo => (
          <SeccionPendientes key={tipo} tipo={tipo} items={pendientes.filter(s => s.tipo === tipo)} syncing={syncing}
            onSaldar={(items) => setSaldar({ items })} onEditar={setEditar} onEliminar={onEliminar} />
        ))}
      </div>

      {/* Historial */}
      {saldados.length > 0 && (
        <div className="bg-card rounded-2xl border border-slate-200 overflow-hidden">
          <button onClick={() => setVerHistorial(v => !v)} className="w-full px-4 py-3 flex justify-between items-center text-left">
            <h3 className="font-bold text-slate-800">Saldadas ({saldados.length})</h3>
            {verHistorial ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
          </button>
          {verHistorial && (
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {saldados.map(s => (
                <li key={s.id} className="px-4 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-700 truncate">{s.persona} <span className="text-slate-400 font-normal">· {s.description}</span></div>
                    <div className="text-xs text-slate-400">
                      {s.compensacionId ? 'Compensado' : s.tipo === 'cobrar' ? 'Cobrado' : 'Pagado'} el {formatDate(s.fechaSaldado)}
                      {s.movMes ? ` · en movimientos de ${mesIdToLabel(s.movMes)}` : s.compensacionId ? '' : ' · sin movimiento'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className={`font-semibold mr-1 whitespace-nowrap ${s.tipo === 'cobrar' ? 'text-emerald-600' : 'text-amber-600'}`}>{formatMoney(s.amount)}</span>
                    {(!s.movMes || s.movMes >= mesHoy) && (
                      <button onClick={() => onDeshacer(s)} disabled={syncing} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg disabled:opacity-50" title="Deshacer (vuelve a pendiente)" aria-label="Deshacer"><Undo2 className="w-4 h-4" /></button>
                    )}
                    <button onClick={() => onEliminar(s)} disabled={syncing} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-50" title="Quitar del historial" aria-label="Eliminar"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <PersonasGuardadas personas={personas} syncing={syncing} onGuardar={onGuardarPersonas} />

      {nueva && <NuevaCuentaModal tipoInicial={nueva} personas={personas} syncing={syncing} maxMesId={maxMesId} cargarCategorias={cargarCategorias}
        onClose={() => setNueva(null)} onCrear={async (datos) => { if (await onCrear(datos)) setNueva(null); }} />}
      {saldar && <SaldarModal items={saldar.items} syncing={syncing} cargarCategorias={cargarCategorias}
        onClose={() => setSaldar(null)} onSaldar={async (datos) => { if (await onSaldar(saldar.items, datos)) setSaldar(null); }} />}
      {editar && <EditarModal item={editar} personas={personas} syncing={syncing}
        onClose={() => setEditar(null)} onGuardar={async (cambios) => { if (await onEditar(editar, cambios)) setEditar(null); }} />}
    </div>
  );
}

// Personas que te deben y a las que les debes a la vez: se puede cruzar una cosa con la otra
function Compensables({ grupos, syncing, onCompensar }) {
  if (!grupos.length) return null;
  return (
    <div className="bg-card rounded-2xl border border-blue-200 overflow-hidden">
      <h3 className="px-4 pt-3 text-sm font-bold text-slate-800 flex items-center gap-1.5"><ArrowLeftRight className="w-4 h-4 text-blue-600" /> Para compensar</h3>
      <p className="px-4 text-xs text-slate-400">Cruza lo que te deben con lo que debes y queda solo la diferencia.</p>
      <ul className="divide-y divide-slate-100 mt-1">
        {grupos.map(g => (
          <li key={g.persona} className="flex items-center gap-3 px-4 py-2.5">
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-slate-800 truncate">{g.persona}</div>
              <div className="text-xs text-slate-400">Te debe {formatMoney(g.cobrar)} · le debes {formatMoney(g.pagar)}</div>
              <div className={`text-xs font-semibold ${g.neto > 0 ? 'text-emerald-600' : g.neto < 0 ? 'text-amber-600' : 'text-slate-500'}`}>
                {g.neto > 0 ? `Neto: te debe ${formatMoney(g.neto)}` : g.neto < 0 ? `Neto: le debes ${formatMoney(-g.neto)}` : 'Neto: quedan a mano'}
              </div>
            </div>
            <button onClick={() => onCompensar(g)} disabled={syncing} className="text-sm font-medium px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 shrink-0">Compensar</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SeccionPendientes({ tipo, items, syncing, onSaldar, onEditar, onEliminar }) {
  const t = TIPOS_SPLIT[tipo];
  const grupos = agruparPorPersona(items);
  const color = tipo === 'cobrar' ? 'text-emerald-600' : 'text-amber-600';
  const btnSaldar = tipo === 'cobrar'
    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
    : 'bg-amber-50 text-amber-700 hover:bg-amber-100';
  return (
    <div className="bg-card rounded-2xl border border-slate-200 p-4 sm:p-5">
      <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3">{t.titulo}</h3>
      {grupos.length === 0 && <p className="text-slate-400 text-sm py-6 text-center">{t.vacio}</p>}
      <div className="space-y-3">
        {grupos.map(g => (
          <div key={g.persona} className="rounded-xl border border-slate-100 overflow-hidden">
            <div className="flex justify-between items-center gap-2 px-3 py-2.5 bg-slate-50">
              <span className="font-bold text-slate-800 truncate min-w-0">{g.persona}</span>
              <span className={`font-extrabold whitespace-nowrap ${color}`}>{formatMoney(g.total)}</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {g.items.map(s => (
                <li key={s.id} className="px-3 py-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm text-slate-700 truncate min-w-0">{s.description}</span>
                    <span className="text-sm font-semibold text-slate-800 whitespace-nowrap">{formatMoney(s.amount)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="text-xs text-slate-400 flex items-center gap-1 whitespace-nowrap"><Calendar className="w-3 h-3" /> {formatDate(s.date)}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => onEditar(s)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg" aria-label="Editar"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => onEliminar(s)} disabled={syncing} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-50" aria-label="Eliminar"><Trash2 className="w-3.5 h-3.5" /></button>
                      <button onClick={() => onSaldar([s])} disabled={syncing} className={`text-xs font-medium px-2.5 py-1.5 rounded-lg flex items-center gap-1 disabled:opacity-50 ${btnSaldar}`}><CheckCircle2 className="w-3.5 h-3.5" /> {t.accion}</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {g.items.length > 1 && (
              <button onClick={() => onSaldar(g.items)} disabled={syncing} className={`w-full text-xs font-semibold py-2 border-t border-slate-100 disabled:opacity-50 ${btnSaldar}`}>{t.accion} todo ({formatMoney(g.total)})</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Campo de nombre con los nombres guardados como sugerencias (para no escribir el mismo
// nombre de dos formas). Los parecidos (posible error de tipeo) se marcan con «¿Es...?».
function CampoPersona({ value, onChange, personas, className = '', ...props }) {
  const [abierto, setAbierto] = useState(false);
  const sugerencias = abierto ? sugerirPersonas(value, personas, 6) : [];
  const exacto = personas.some(p => claveNombre(p) === claveNombre(value));
  return (
    <div className={`min-w-0 ${className}`}>
      <input type="text" autoComplete="off" maxLength={100} value={value} onChange={e => onChange(e.target.value)}
        onFocus={() => setAbierto(true)} onBlur={() => setTimeout(() => setAbierto(false), 150)} className={`${INPUT} bg-card`} {...props} />
      {sugerencias.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {sugerencias.map(({ nombre, parecido }) => (
            <button key={nombre} type="button" onMouseDown={e => e.preventDefault()} onClick={() => { onChange(nombre); setAbierto(false); }}
              className={`text-xs font-medium px-2.5 py-1 rounded-full border flex items-center gap-1 ${parecido ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-blue-50 border-blue-100 text-blue-700'}`}>
              <UserRound className="w-3 h-3" /> {parecido && !exacto ? `¿Es ${nombre}?` : nombre}
            </button>
          ))}
        </div>
      )}
      {value.trim() && !exacto && !abierto && personas.length > 0 && (
        <p className="text-[11px] text-slate-400 mt-1">Nombre nuevo: se guardará para la próxima vez.</p>
      )}
    </div>
  );
}

// Personas guardadas: se pueden agregar o quitar de la lista de sugerencias
function PersonasGuardadas({ personas, syncing, onGuardar }) {
  const [abierto, setAbierto] = useState(false);
  const [nuevo, setNuevo] = useState('');
  const agregar = async (e) => {
    e.preventDefault();
    if (!nuevo.trim()) return;
    if (await onGuardar(unirPersonas(personas, [nombreCanonico(nuevo, personas)]))) setNuevo('');
  };
  const quitar = (nombre) => {
    if (window.confirm(`¿Quitar a ${nombre} de las sugerencias? Sus cuentas no se borran.`)) onGuardar(personas.filter(p => p !== nombre));
  };
  return (
    <div className="bg-card rounded-2xl border border-slate-200 overflow-hidden">
      <button onClick={() => setAbierto(v => !v)} className="w-full px-4 py-3 flex justify-between items-center text-left">
        <h3 className="font-bold text-slate-800 flex items-center gap-1.5"><Users className="w-4 h-4 text-slate-400" /> Personas guardadas ({personas.length})</h3>
        {abierto ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
      </button>
      {abierto && (
        <div className="px-4 pb-4 space-y-3 border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-400">Aparecen como sugerencia al escribir un nombre. Los nombres nuevos se guardan solos.</p>
          {personas.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {personas.map(p => (
                <span key={p} className="text-sm pl-3 pr-1 py-1 rounded-full bg-slate-100 text-slate-700 flex items-center gap-1">
                  {p}
                  <button onClick={() => quitar(p)} disabled={syncing} className="p-0.5 text-slate-400 hover:text-red-500 rounded-full disabled:opacity-50" aria-label={`Quitar a ${p}`}><X className="w-3.5 h-3.5" /></button>
                </span>
              ))}
            </div>
          )}
          <form onSubmit={agregar} className="flex gap-2">
            <input type="text" maxLength={100} value={nuevo} onChange={e => setNuevo(e.target.value)} className={`${INPUT} py-2 min-w-0 flex-1`} placeholder="Agregar nombre" />
            <button type="submit" disabled={syncing || !nuevo.trim()} className="px-3 bg-blue-600 text-white rounded-xl disabled:opacity-50 shrink-0" aria-label="Agregar"><Plus className="w-4 h-4" /></button>
          </form>
        </div>
      )}
    </div>
  );
}

// Categorías del mes `mesId` (solo se piden cuando `activo`)
function useCategoriasDelMes(mesId, activo, cargarCategorias) {
  const [estado, setEstado] = useState({ mes: '', lista: [] });
  useEffect(() => {
    if (!activo || !mesId) return;
    let vigente = true;
    cargarCategorias(mesId)
      .then(lista => { if (vigente) setEstado({ mes: mesId, lista }); })
      .catch(() => { if (vigente) setEstado({ mes: mesId, lista: [] }); });
    return () => { vigente = false; };
  }, [mesId, activo, cargarCategorias]);
  return { lista: estado.mes === mesId ? estado.lista : [], cargando: activo && estado.mes !== mesId };
}

function SelectCategoria({ categorias, value, onChange, vacio }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} className={`${INPUT} bg-card`}>
      <option value="">{vacio}</option>
      {[1, 2].map(q => {
        const cs = categorias.filter(c => c.quincena === q);
        return cs.length > 0 && (
          <optgroup key={q} label={q === 1 ? '1ª Quincena' : '2ª Quincena'}>
            {cs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </optgroup>
        );
      })}
    </select>
  );
}

function NuevaCuentaModal({ tipoInicial, personas: guardadas, syncing, maxMesId, cargarCategorias, onClose, onCrear }) {
  const hoy = getTodayYMD();
  const mesHoy = hoy.slice(0, 7);
  const [tipo, setTipo] = useState(tipoInicial);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(hoy);
  const [total, setTotal] = useState('');
  const [personas, setPersonas] = useState([{ persona: '', amount: '' }]);
  const [registrarGasto, setRegistrarGasto] = useState(false);
  const [categoriaId, setCategoriaId] = useState('');
  const [error, setError] = useState('');

  const cobrar = tipo === 'cobrar';
  const mes = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 7) : '';
  const mesEditable = !!mes && mes >= mesHoy && mes <= maxMesId;
  const conGasto = cobrar && registrarGasto && mesEditable;
  const { lista: categorias, cargando } = useCategoriasDelMes(mes, conGasto, cargarCategorias);

  const totalNum = round2(parseFloat(total) || 0);
  const sumaOtros = round2(personas.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0));
  const miParte = round2(totalNum - sumaOtros);

  const setPersona = (i, campo, valor) => setPersonas(ps => ps.map((p, j) => (j === i ? { ...p, [campo]: valor } : p)));
  const dividir = () => {
    const parte = partesIguales(totalNum, personas.length);
    setPersonas(ps => ps.map(p => ({ ...p, amount: parte.toFixed(2) })));
  };

  const submit = (e) => {
    e.preventDefault();
    setError('');
    const lista = personas
      .map(p => ({ persona: p.persona.trim() && nombreCanonico(p.persona, guardadas), amount: round2(parseFloat(p.amount)) }))
      .filter(p => p.persona || p.amount);
    if (!lista.length) return setError('Agrega al menos una persona.');
    if (lista.some(p => !p.persona || isNaN(p.amount) || p.amount <= 0)) return setError('Cada persona necesita nombre y un monto mayor que cero.');
    const desc = description.trim() || (cobrar ? 'Cuenta compartida' : 'Préstamo');
    let gasto = null;
    if (conGasto) {
      if (totalNum <= 0) return setError('Escribe el total que pagaste.');
      const parte = round2(totalNum - sumAmounts(lista));
      if (parte < 0) return setError('Lo que te deben supera el total pagado.');
      const cat = categorias.find(c => c.id === categoriaId) || null;
      if (parte > 0 && !cat) return setError('Elige la categoría de tu parte.');
      gasto = { category: cat, miParte: parte };
    }
    onCrear({ tipo, description: desc, date, personas: lista, gasto });
  };

  return (
    <Modal title={<><Users className="w-5 h-5 text-blue-600" /> Nueva cuenta</>} onClose={onClose}>
      <form onSubmit={submit} className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
          {[['cobrar', 'Me deben'], ['pagar', 'Yo debo']].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTipo(id)}
              className={`py-2 rounded-lg text-sm font-medium transition-colors ${tipo === id ? 'bg-card shadow-sm text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}>{label}</button>
          ))}
        </div>
        <div>
          <label className={LABEL}>Descripción</label>
          <input type="text" autoFocus maxLength={200} value={description} onChange={e => setDescription(e.target.value)} className={INPUT} placeholder={cobrar ? "Ej. Combos de Wendy's" : 'Ej. Me prestó para el cine'} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className={LABEL}>Fecha</label>
            <input type="date" required max={hoy} value={date} onChange={e => setDate(e.target.value)} className={INPUT} />
          </div>
          {cobrar && (
            <div>
              <label className={LABEL}>Total que pagaste</label>
              <div className="relative"><DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input type="number" inputMode="decimal" step="0.01" min="0" value={total} onChange={e => setTotal(e.target.value)} className={`${INPUT} pl-9`} placeholder="Opcional" /></div>
            </div>
          )}
        </div>

        <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-semibold text-slate-700">{cobrar ? '¿Quién te debe?' : '¿A quién le debes?'}</span>
            {cobrar && totalNum > 0 && (
              <button type="button" onClick={dividir} className="text-xs font-medium text-blue-600 hover:underline">Dividir en partes iguales</button>
            )}
          </div>
          {personas.map((p, i) => (
            <div key={i} className="flex gap-2 items-start">
              <CampoPersona value={p.persona} onChange={v => setPersona(i, 'persona', v)} personas={guardadas} className="flex-[3]" placeholder="Nombre" />
              <div className="relative flex-[2] min-w-0"><DollarSign className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input type="number" inputMode="decimal" step="0.01" min="0" value={p.amount} onChange={e => setPersona(i, 'amount', e.target.value)} className={`${INPUT} bg-card pl-8`} placeholder="0.00" /></div>
              {personas.length > 1 && (
                <button type="button" onClick={() => setPersonas(ps => ps.filter((_, j) => j !== i))} className="p-2 mt-1 text-slate-400 hover:text-red-500 shrink-0" aria-label="Quitar persona"><X className="w-4 h-4" /></button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setPersonas(ps => [...ps, { persona: '', amount: '' }])} className="text-sm font-medium text-blue-600 hover:underline flex items-center gap-1"><UserPlus className="w-4 h-4" /> Agregar persona</button>
          {cobrar && totalNum > 0 && (
            <p className={`text-xs ${miParte < 0 ? 'text-red-600' : 'text-slate-500'}`}>Te deben {formatMoney(sumaOtros)} · tu parte: {formatMoney(miParte)}</p>
          )}
        </div>

        {cobrar && (
          <div className="space-y-2">
            <label className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={registrarGasto} onChange={e => setRegistrarGasto(e.target.checked)} className="accent-blue-600 mt-0.5" disabled={!mesEditable} />
              <span>Registrar en el presupuesto: tu parte como gasto y lo de los demás como «Por cobrar»{!mesEditable && mes && <span className="text-slate-400"> (no disponible: {mesIdToLabel(mes)} está cerrado)</span>}</span>
            </label>
            {conGasto && (cargando
              ? <p className="text-xs text-slate-400">Cargando categorías de {mesIdToLabel(mes)}...</p>
              : categorias.length === 0
                ? <p className="text-xs text-amber-600">{mesIdToLabel(mes)} no tiene categorías todavía.</p>
                : <SelectCategoria categorias={categorias} value={categoriaId} onChange={setCategoriaId} vacio="Categoría de tu parte..." />)}
          </div>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-3 pt-1">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancelar</button>
          <button type="submit" disabled={syncing} className={BTN_PRIMARY}><Plus className="w-4 h-4" /> {syncing ? 'Guardando...' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  );
}

function SaldarModal({ items, syncing, cargarCategorias, onClose, onSaldar }) {
  const hoy = getTodayYMD();
  const mesHoy = hoy.slice(0, 7);
  const tipo = items[0].tipo;
  const cobrar = tipo === 'cobrar';
  const unico = items.length === 1;
  const total = sumAmounts(items);
  const [date, setDate] = useState(hoy);
  const [monto, setMonto] = useState(total.toFixed(2));
  const [registrar, setRegistrar] = useState(true);
  const [categoriaId, setCategoriaId] = useState('');
  const [error, setError] = useState('');

  const mes = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 7) : '';
  const { lista: categorias, cargando } = useCategoriasDelMes(mes, !cobrar, cargarCategorias);

  const submit = (e) => {
    e.preventDefault();
    setError('');
    if (!mes || date < `${mesHoy}-01` || date > hoy) return setError('Elige una fecha de este mes, hasta hoy.');
    const amount = unico ? round2(parseFloat(monto)) : total;
    if (isNaN(amount) || amount <= 0 || amount > total) return setError(`El monto debe estar entre $0.01 y ${formatMoney(total)}.`);
    const category = cobrar ? null : categorias.find(c => c.id === categoriaId) || null;
    onSaldar({ date, amount, registrar: cobrar ? registrar : !!category, category });
  };

  const persona = items[0].persona;
  return (
    <Modal size="max-w-sm" onClose={onClose}
      title={<><HandCoins className="w-5 h-5 text-blue-600" /> {cobrar ? `Cobrar a ${persona}` : `Pagar a ${persona}`}</>}
      subtitle={unico ? items[0].description : `${items.length} cuentas · ${formatMoney(total)}`}>
      <form onSubmit={submit} className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className={LABEL}>{cobrar ? 'Monto recibido' : 'Monto pagado'}</label>
            <div className="relative"><DollarSign className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input type="number" inputMode="decimal" step="0.01" min="0.01" max={total} required disabled={!unico} value={monto} onChange={e => setMonto(e.target.value)} className={`${INPUT} pl-8 disabled:bg-slate-50`} /></div>
          </div>
          <div>
            <label className={LABEL}>Fecha</label>
            <input type="date" required min={`${mesHoy}-01`} max={hoy} value={date} onChange={e => setDate(e.target.value)} className={INPUT} />
          </div>
        </div>
        {unico && parseFloat(monto) < total && parseFloat(monto) > 0 && (
          <p className="text-xs text-slate-500">Pago parcial: quedarán pendientes {formatMoney(round2(total - parseFloat(monto)))}.</p>
        )}
        {cobrar ? (
          <label className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" checked={registrar} onChange={e => setRegistrar(e.target.checked)} className="accent-blue-600 mt-0.5" />
            <span>Registrar en movimientos como <b>devolución</b> (ingreso){mes && <span className="text-slate-400"> · {quincenaLabel(quincenaDeFecha(date))} de {mesIdToLabel(mes)}</span>}</span>
          </label>
        ) : (
          <div>
            <label className={LABEL}>Registrar como gasto en</label>
            {cargando
              ? <p className="text-xs text-slate-400">Cargando categorías...</p>
              : <SelectCategoria categorias={categorias} value={categoriaId} onChange={setCategoriaId} vacio="No registrar en el presupuesto" />}
          </div>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-3 pt-1">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancelar</button>
          <button type="submit" disabled={syncing} className={BTN_PRIMARY}><CheckCircle2 className="w-4 h-4" /> {TIPOS_SPLIT[tipo].accion}</button>
        </div>
      </form>
    </Modal>
  );
}

function EditarModal({ item, personas: guardadas, syncing, onClose, onGuardar }) {
  const [persona, setPersona] = useState(item.persona);
  const [description, setDescription] = useState(item.description);
  const [amount, setAmount] = useState(String(item.amount));
  const [date, setDate] = useState(item.date);

  const submit = (e) => {
    e.preventDefault();
    const n = round2(parseFloat(amount));
    if (!persona.trim() || isNaN(n) || n <= 0 || !date) return;
    onGuardar({ persona: nombreCanonico(persona, guardadas), description: description.trim() || item.description, amount: n, date });
  };

  return (
    <Modal size="max-w-sm" title="Editar cuenta" onClose={onClose}>
      <form onSubmit={submit} className="p-5 space-y-4">
        <div>
          <label className={LABEL}>{item.tipo === 'cobrar' ? 'Quién te debe' : 'A quién le debes'}</label>
          <CampoPersona value={persona} onChange={setPersona} personas={guardadas} required />
        </div>
        <div>
          <label className={LABEL}>Descripción</label>
          <input type="text" maxLength={200} value={description} onChange={e => setDescription(e.target.value)} className={INPUT} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className={LABEL}>Monto</label>
            <input type="number" inputMode="decimal" step="0.01" min="0.01" required value={amount} onChange={e => setAmount(e.target.value)} className={INPUT} />
          </div>
          <div>
            <label className={LABEL}>Fecha</label>
            <input type="date" required value={date} onChange={e => setDate(e.target.value)} className={INPUT} />
          </div>
        </div>
        <div className="flex gap-3 pt-1">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancelar</button>
          <button type="submit" disabled={syncing} className={BTN_PRIMARY}>{syncing ? 'Guardando...' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  );
}
