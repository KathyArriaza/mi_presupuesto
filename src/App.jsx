import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, Wallet, X, Trash2, DollarSign, Calendar, History, Loader2, Cloud, CloudOff, RefreshCw, ChevronLeft, ChevronRight, ChevronDown, Copy, FilePlus, Lock, Landmark, Sparkles, Users, Gift, Pencil } from 'lucide-react';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from 'firebase/auth';
import { collection, doc, setDoc, deleteDoc, onSnapshot, getDocs, getDoc, getDocFromServer, getDocsFromServer, query, limit, writeBatch } from 'firebase/firestore';
import { auth, db, mesesPath, mesPath, creditoPath, splitPath, perfilPath } from './firebase';
import Credito from './components/Credito';
import Modal from './components/Modal';
import Resumen from './components/Resumen';
import Movimientos from './components/Movimientos';
import Ajustes, { Avatar } from './components/Ajustes';
import QuincenaView from './components/QuincenaView';
import AvisoPlan from './components/AvisoPlan';
import Split from './components/Split';
import { CREDITO_DEFAULT } from './lib/credit';
import { useTema } from './lib/tema';
import { splitBase, SPLIT_PRESTADO, esPrestado, unirPersonas } from './lib/split';
import { creditCats, claveCredito, alinearConCredito, aplicarAlineacion, categoriasFaltantes, ordenarCategorias, restoDeQuincena, conResto, moverCategoria, planQuincenas, PLANTILLA_BASE, MES_PLANTILLA_INICIAL } from './lib/plantillas';
import { getTodayYMD, getCurrentMesId, mesIdToLabel, shiftMes, closestPrev, ultimoDiaMes, round2, sumAmounts, formatMoney, formatDate, quincenaDeFecha } from './lib/utils';

// Origen especial para "copiar plantilla": la plantilla base en código
const PLANTILLA_BASE_ID = 'base';
const INCOMES_VACIOS = { 1: 0, 2: 0 };
// Cuántos meses en adelante se pueden abrir para planificar
const MESES_PLANIFICACION = 3;
const TABS = [
  { id: 'presupuesto', label: 'Presupuesto', icon: Wallet },
  { id: 'credito', label: 'Crédito', icon: Landmark },
  { id: 'split', label: 'Split', icon: Users },
];
const TabIcon = ({ tab, className }) => React.createElement(tab.icon, { className });

// ─── Operaciones de datos (sin estado de React) ─────────────────────────────

// Copia las categorías de un mes —o de la plantilla base— a otro, en un solo batch.
// `ingresos` (el salario del perfil) se escribe en el mes destino si viene.
async function copiarPlantilla(uid, origen, destino, { ingresos, credit }) {
  const origenCats = origen === PLANTILLA_BASE_ID
    ? PLANTILLA_BASE.categorias
    : (await getDocs(collection(db, ...mesPath(uid, origen), 'categories'))).docs.map(d => d.data());
  // Los gastos del crédito se ajustan a su configuración actual (montos, cuota quincenal)
  const cats = credit ? aplicarAlineacion(origenCats, alinearConCredito(origenCats, credit)) : origenCats;
  const dst = mesPath(uid, destino);
  const batch = writeBatch(db);
  batch.set(doc(db, ...dst), { id: destino, plantillaDe: origen }, { merge: true });
  if (ingresos) batch.set(doc(db, ...dst, 'settings', 'incomes'), ingresos);
  cats.forEach(c => batch.set(doc(db, ...dst, 'categories', c.id), c));
  if (credit) {
    creditCats(credit)
      .filter(c => !cats.some(x => x.creditKind && claveCredito(x) === claveCredito(c)))
      .forEach(c => batch.set(doc(db, ...dst, 'categories', c.id), c));
  }
  await batch.commit();
}

// Llena una sola vez el mes inicial con la plantilla base. Respeta lo que ya exista:
// solo agrega los gastos que falten y solo pone ingresos si estaban en cero.
async function sembrarPlantillaInicial(uid) {
  const base = mesPath(uid, MES_PLANTILLA_INICIAL);
  const padre = await getDocFromServer(doc(db, ...base));
  if (padre.exists() && padre.data().plantillaBase) return;
  const [catsSnap, incSnap] = await Promise.all([
    getDocsFromServer(collection(db, ...base, 'categories')),
    getDocFromServer(doc(db, ...base, 'settings', 'incomes')),
  ]);
  const existentes = catsSnap.docs.map(d => d.data());
  const batch = writeBatch(db);
  batch.set(doc(db, ...base), { id: MES_PLANTILLA_INICIAL, plantillaBase: true }, { merge: true });
  categoriasFaltantes(PLANTILLA_BASE.categorias, existentes)
    .forEach(c => batch.set(doc(db, ...base, 'categories', c.id), c));
  // Si ya existía un gasto con el mismo nombre que uno del crédito, se vincula
  PLANTILLA_BASE.categorias.filter(c => c.creditKind).forEach(c => {
    const igual = existentes.find(e => e.quincena === c.quincena && e.name.trim().toLowerCase() === c.name.toLowerCase() && !e.creditKind);
    if (igual && !existentes.some(e => e.creditKind === c.creditKind)) {
      batch.set(doc(db, ...base, 'categories', igual.id), { creditKind: c.creditKind }, { merge: true });
    }
  });
  const inc = incSnap.exists() ? incSnap.data() : {};
  batch.set(doc(db, ...base, 'settings', 'incomes'), {
    1: Number(inc[1]) > 0 ? Number(inc[1]) : PLANTILLA_BASE.ingresos[1],
    2: Number(inc[2]) > 0 ? Number(inc[2]) : PLANTILLA_BASE.ingresos[2],
  });
  await batch.commit();
}

// Crea el perfil la primera vez, con el salario del mes actual (o el de la plantilla base)
async function asegurarPerfil(uid) {
  const ref = doc(db, ...perfilPath(uid));
  const actual = await getDocFromServer(ref);
  if (actual.exists() && actual.data().ingresos) return;
  const inc = await getDocFromServer(doc(db, ...mesPath(uid, getCurrentMesId()), 'settings', 'incomes'));
  const d = inc.exists() ? inc.data() : {};
  await setDoc(ref, { ingresos: {
    1: Number(d[1]) || PLANTILLA_BASE.ingresos[1],
    2: Number(d[2]) || PLANTILLA_BASE.ingresos[2],
  } }, { merge: true });
}

// Asegura que el mes tenga las categorías del crédito (buscadas por su vínculo, no por nombre)
async function ensureCreditCategories(uid, mesId, cfg) {
  const base = mesPath(uid, mesId);
  const snap = await getDocs(collection(db, ...base, 'categories'));
  const existentes = snap.docs.map(d => d.data());
  const batch = writeBatch(db);
  batch.set(doc(db, ...base), { id: mesId }, { merge: true });
  const result = {};
  for (const c of creditCats(cfg)) {
    const found = existentes.find(e => e.creditKind && claveCredito(e) === claveCredito(c));
    if (!found) batch.set(doc(db, ...base, 'categories', c.id), c);
    result[c.creditKind] = found || c;
  }
  await batch.commit();
  return result;
}

// Aplica las escrituras de un mes en un solo lote (todo o nada) y registra el
// documento del mes para que aparezca en la lista de meses.
function commitMes(uid, mesId, aplicar) {
  const base = mesPath(uid, mesId);
  const batch = writeBatch(db);
  batch.set(doc(db, ...base), { id: mesId }, { merge: true });
  aplicar(batch, base);
  return batch.commit();
}

// ─── App ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [loginError, setLoginError] = useState('');
  const [syncStatus, setSyncStatus] = useState('idle');
  const errorTimer = useRef(null);

  const [mesesDisponibles, setMesesDisponibles] = useState([]);
  const [mesActivo, setMesActivo] = useState(getCurrentMesId());
  const [transactions, setTransactions] = useState([]);
  const [ingresosExtra, setIngresosExtra] = useState([]);
  const [incomes, setIncomes] = useState(null); // settings/incomes del mes (null si no existe)
  const [perfil, setPerfil] = useState(null);    // { ingresos: { 1, 2 } }: salario por quincena
  const [categories, setCategories] = useState([]);
  const [catsLoadedFor, setCatsLoadedFor] = useState('');
  const [bannerOcultoMes, setBannerOcultoMes] = useState('');

  const [vista, setVista] = useState('presupuesto');
  const [otraAbierta, setOtraAbierta] = useState(false); // la quincena que no está en foco
  const [ajustesOpen, setAjustesOpen] = useState(false);
  const [tema, setTema] = useTema();
  const [credit, setCredit] = useState(null);
  const [abonos, setAbonos] = useState([]);
  const [creditLoaded, setCreditLoaded] = useState(false);
  const [splits, setSplits] = useState([]);
  const [splitsLoaded, setSplitsLoaded] = useState(false);

  const [txModal, setTxModal] = useState(null); // { category }
  const [formAmount, setFormAmount] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formDate, setFormDate] = useState('');
  const [detailsCat, setDetailsCat] = useState(null);
  const [extraModal, setExtraModal] = useState(null); // { quincena, amount, description, date }
  const [categoryModal, setCategoryModal] = useState(null); // { mode, categoryId, quincena }
  const [catFormName, setCatFormName] = useState('');
  const [catFormBudget, setCatFormBudget] = useState('');
  const [catFormType, setCatFormType] = useState('variable');
  const [catFormResto, setCatFormResto] = useState(false);
  const [nuevoMesModal, setNuevoMesModal] = useState(false);
  const [nuevoMesId, setNuevoMesId] = useState('');
  const [nuevoMesOrigen, setNuevoMesOrigen] = useState('');

  const mesHoy = getCurrentMesId();
  // Solo los meses pasados son de solo lectura; el actual y los futuros se pueden editar
  const isReadOnly = mesActivo < mesHoy;
  const maxMesId = shiftMes(mesHoy, MESES_PLANIFICACION);
  const catsLoaded = catsLoadedFor === mesActivo;
  const syncing = syncStatus === 'syncing';
  // Fecha sugerida para registrar algo en el mes que se está viendo
  const fechaDelMes = mesActivo === mesHoy ? getTodayYMD() : `${mesActivo}-01`;
  // Salario del mes; si el mes aún no lo tiene guardado, el del perfil (salvo meses cerrados)
  const ingresosMes = incomes || (!isReadOnly && perfil?.ingresos) || INCOMES_VACIOS;
  const ingresoQ = (q) => Number(ingresosMes[q]) || 0;
  // Gastos con el límite de «Otros» ya calculado (lo que queda del salario de su quincena)
  const catsMes = conResto(categories, ingresoQ);
  // Cuánto de la 1ª necesita la 2ª para cubrir sus gastos, y hasta cuánto puede gastar la 1ª
  const planMes = planQuincenas(categories, ingresoQ);

  // ── Auth ──────────────────────────────────────────────────────────────────
  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u);
    if (!u) setIsLoading(false);
  }), []);

  const handleGoogleLogin = async () => {
    setLoginError('');
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (e) {
      console.error(e);
      if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
      setLoginError(
        e.code === 'auth/unauthorized-domain'
          ? `Firebase no tiene autorizado este dominio (${window.location.hostname}). Agrégalo en Firebase Console → Authentication → Settings → Authorized domains y vuelve a intentar.`
          : e.code === 'auth/popup-blocked'
            ? 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes para este sitio y vuelve a intentar.'
            : `No se pudo iniciar sesión (${e.code || e.message}).`
      );
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setTransactions([]); setIngresosExtra([]); setCategories([]); setIncomes(null);
      setMesesDisponibles([]); setCredit(null); setAbonos([]); setCreditLoaded(false);
      setSplits([]); setSplitsLoaded(false); setPerfil(null);
      setCatsLoadedFor(''); setMesActivo(getCurrentMesId()); setAjustesOpen(false);
    } catch (e) { console.error(e); }
  };

  // ── Cloud ─────────────────────────────────────────────────────────────────
  const handleError = useCallback((err) => {
    console.error(err);
    setErrorMsg(err.code === 'permission-denied'
      ? 'Error: Firebase rechazó la operación. Verifica las Reglas en Firebase Console (ver firestore.rules).'
      : 'Error de conexión: ' + err.message);
    clearTimeout(errorTimer.current);
    errorTimer.current = setTimeout(() => setErrorMsg(''), 8000);
  }, []);

  const runCloudOperation = async (operation) => {
    try {
      setSyncStatus('syncing');
      await operation();
      setSyncStatus('synced');
      setTimeout(() => setSyncStatus(p => p === 'synced' ? 'idle' : p), 3000);
      return true;
    } catch (err) {
      setSyncStatus('error');
      handleError(err);
      return false;
    }
  };

  // ── Lista de meses ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    return onSnapshot(collection(db, ...mesesPath(user.uid)), (snap) => {
      const ids = new Set(snap.docs.map(d => d.id));
      ids.add(getCurrentMesId());
      setMesesDisponibles([...ids].sort().reverse()); // más reciente primero
    }, handleError);
  }, [user, handleError]);

  // Al iniciar sesión:
  //  1. Los meses creados por versiones anteriores no tienen documento padre (solo
  //     subcolecciones) y Firestore no los lista: se buscan por sus ingresos o gastos.
  //  2. Se llena (una sola vez) el mes inicial con la plantilla base.
  //  3. Se crea el perfil (salario) si aún no existe.
  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    (async () => {
      const hoy = getCurrentMesId();
      const candidatos = Array.from({ length: 25 + MESES_PLANIFICACION }, (_, i) => shiftMes(hoy, i - 24));
      await Promise.all(candidatos.map(async (id) => {
        try {
          const base = mesPath(uid, id);
          const padre = await getDoc(doc(db, ...base));
          if (padre.exists()) return;
          const [inc, cats] = await Promise.all([
            getDoc(doc(db, ...base, 'settings', 'incomes')),
            getDocs(query(collection(db, ...base, 'categories'), limit(1))),
          ]);
          if (inc.exists() || !cats.empty) await setDoc(doc(db, ...base), { id }, { merge: true });
        } catch (e) { console.error(e); }
      }));
      try { await sembrarPlantillaInicial(uid); } catch (e) { console.error(e); }
      try { await asegurarPerfil(uid); } catch (e) { console.error(e); }
    })();
  }, [user]);

  // ── Crédito ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    const base = creditoPath(user.uid);
    const unsubCfg = onSnapshot(doc(db, ...base),
      (snap) => { setCredit(snap.exists() ? { ...CREDITO_DEFAULT, ...snap.data() } : null); setCreditLoaded(true); },
      (err) => { handleError(err); setCreditLoaded(true); });
    const unsubAb = onSnapshot(collection(db, ...base, 'abonos'),
      (snap) => setAbonos(snap.docs.map(d => d.data())), handleError);
    return () => { unsubCfg(); unsubAb(); };
  }, [user, handleError]);

  // ── Perfil ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, ...perfilPath(user.uid)), (snap) => setPerfil(snap.exists() ? snap.data() : null), handleError);
  }, [user, handleError]);

  // ── Split (cuentas por cobrar y por pagar) ────────────────────────────────
  useEffect(() => {
    if (!user) return;
    return onSnapshot(collection(db, ...splitPath(user.uid)),
      (snap) => { setSplits(snap.docs.map(d => d.data())); setSplitsLoaded(true); },
      (err) => { handleError(err); setSplitsLoaded(true); });
  }, [user, handleError]);

  // ── Datos del mes activo ──────────────────────────────────────────────────
  useEffect(() => {
    if (!user || !mesActivo) return;
    const base = mesPath(user.uid, mesActivo);
    const unsubInc = onSnapshot(doc(db, ...base, 'settings', 'incomes'),
      (snap) => { setIncomes(snap.exists() ? snap.data() : null); setIsLoading(false); },
      (err) => { handleError(err); setIsLoading(false); });
    const unsubCats = onSnapshot(collection(db, ...base, 'categories'),
      (snap) => { setCategories(snap.docs.map(d => d.data())); setCatsLoadedFor(mesActivo); },
      handleError);
    const unsubTxs = onSnapshot(collection(db, ...base, 'transactions'),
      (snap) => setTransactions(snap.docs.map(d => d.data())),
      handleError);
    const unsubExtra = onSnapshot(collection(db, ...base, 'ingresos'),
      (snap) => setIngresosExtra(snap.docs.map(d => d.data())),
      handleError);
    return () => { unsubInc(); unsubCats(); unsubTxs(); unsubExtra(); };
  }, [user, mesActivo, handleError]);

  // Cambiar de mes limpia los datos para no mostrar momentáneamente los del mes anterior
  const cambiarMes = (m) => {
    if (!m || m === mesActivo) return;
    setCategories([]); setTransactions([]); setIngresosExtra([]); setIncomes(null);
    setOtraAbierta(false);
    setMesActivo(m);
  };

  // ── Nuevo Mes / plantilla ─────────────────────────────────────────────────
  const ultimoMes = mesesDisponibles[0] || mesHoy; // la lista está en orden descendente
  const nuevoMesFueraDeRango = !!nuevoMesId && (nuevoMesId < mesHoy || nuevoMesId > maxMesId);

  const openNuevoMes = () => {
    const next = shiftMes(ultimoMes, 1);
    setNuevoMesId(next);
    setNuevoMesOrigen(closestPrev(next, mesesDisponibles) || PLANTILLA_BASE_ID);
    setNuevoMesModal(true);
  };

  const handleCrearMes = async () => {
    if (!user || !nuevoMesId || nuevoMesFueraDeRango) return;
    const destino = nuevoMesId;
    const ok = await runCloudOperation(async () => {
      const base = mesPath(user.uid, destino);
      const catsSnap = await getDocs(collection(db, ...base, 'categories'));
      if (catsSnap.empty && nuevoMesOrigen) {
        await copiarPlantilla(user.uid, nuevoMesOrigen, destino, { ingresos: perfil?.ingresos, credit });
      } else {
        await setDoc(doc(db, ...base), { id: destino }, { merge: true });
      }
      const inc = await getDoc(doc(db, ...base, 'settings', 'incomes'));
      if (!inc.exists()) await setDoc(doc(db, ...base, 'settings', 'incomes'), perfil?.ingresos || INCOMES_VACIOS);
    });
    if (ok) { cambiarMes(destino); setNuevoMesModal(false); }
  };

  const mesPlantilla = closestPrev(mesActivo, mesesDisponibles);
  const handleCargarPlantilla = async (origen) => {
    if (!user || isReadOnly) return;
    const sinIngresos = !incomes || (Number(incomes[1]) || 0) + (Number(incomes[2]) || 0) === 0;
    await runCloudOperation(() => copiarPlantilla(user.uid, origen, mesActivo, { ingresos: sinIngresos && perfil?.ingresos, credit }));
  };

  // ── Crédito (vinculado al presupuesto) ────────────────────────────────────
  // Guarda la configuración y alinea los gastos vinculados del mes actual y los futuros
  // (monto, y una o dos cuotas según se descuente al mes o cada quincena). Los meses
  // pasados quedan como historial.
  const handleSaveCredit = async (data) => {
    if (!user) return false;
    return runCloudOperation(async () => {
      const batch = writeBatch(db);
      batch.set(doc(db, ...creditoPath(user.uid)), data);
      for (const m of mesesDisponibles.filter(m => m >= getCurrentMesId())) {
        const base = mesPath(user.uid, m);
        const [catsSnap, txSnap] = await Promise.all([
          getDocs(collection(db, ...base, 'categories')),
          getDocs(collection(db, ...base, 'transactions')),
        ]);
        const cats = catsSnap.docs.map(d => d.data());
        // Solo los meses que ya llevan el crédito
        if (!cats.some(c => c.creditKind)) continue;
        const usados = new Set(txSnap.docs.map(d => d.data().categoryId));
        const { set, merge, borrar } = alinearConCredito(cats, data, id => usados.has(id));
        if (!set.length && !merge.length && !borrar.length) continue;
        batch.set(doc(db, ...base), { id: m }, { merge: true });
        set.forEach(c => batch.set(doc(db, ...base, 'categories', c.id), c));
        merge.forEach(({ id, ...campos }) => batch.set(doc(db, ...base, 'categories', id), campos, { merge: true }));
        borrar.forEach(id => batch.delete(doc(db, ...base, 'categories', id)));
      }
      await batch.commit();
    });
  };

  const registerAbono = async ({ amount, date }) => {
    if (!user) return false;
    const id = crypto.randomUUID();
    const mesId = date.slice(0, 7);
    // Si aún no se ha creado el crédito, se crea con los datos conocidos
    const cfg = credit || CREDITO_DEFAULT;
    return runCloudOperation(async () => {
      const cats = await ensureCreditCategories(user.uid, mesId, { ...cfg, abonoPlan: cfg.abonoPlan > 0 ? cfg.abonoPlan : amount });
      const cat = cats.abono;
      const batch = writeBatch(db);
      if (!credit) batch.set(doc(db, ...creditoPath(user.uid)), CREDITO_DEFAULT);
      batch.set(doc(db, ...creditoPath(user.uid), 'abonos', id), { id, amount, date });
      batch.set(doc(db, ...mesPath(user.uid, mesId), 'transactions', id), {
        id, creditAbonoId: id, categoryId: cat.id, categoryName: cat.name, quincena: cat.quincena ?? 2,
        amount, description: 'Abono a capital', date,
      });
      await batch.commit();
    });
  };

  const deleteAbono = async (abono) => {
    if (!user || !window.confirm(`¿Eliminar el abono de ${formatMoney(abono.amount)} del ${formatDate(abono.date)}? También se quitará del presupuesto.`)) return;
    await runCloudOperation(async () => {
      const batch = writeBatch(db);
      batch.delete(doc(db, ...creditoPath(user.uid), 'abonos', abono.id));
      batch.delete(doc(db, ...mesPath(user.uid, abono.date.slice(0, 7)), 'transactions', abono.id));
      await batch.commit();
    });
  };

  // ── Split (vinculado al presupuesto) ──────────────────────────────────────
  const splitDoc = (id) => doc(db, ...splitPath(user.uid), id);

  // Vuelve a dejar pendiente una cuenta saldada. Si salió de un pago parcial, se
  // junta otra vez con lo que quedó pendiente.
  const reabrir = (batch, s) => {
    const resto = splits.find(x => !x.saldado && x.id !== s.id && x.tipo === s.tipo
      && x.persona === s.persona && x.description === s.description && x.date === s.date);
    if (resto) {
      batch.set(splitDoc(resto.id), { ...splitBase(resto), amount: round2(resto.amount + s.amount) });
      batch.delete(splitDoc(s.id));
    } else {
      batch.set(splitDoc(s.id), splitBase(s));
    }
  };

  // Al borrar el movimiento que saldó una cuenta, la cuenta vuelve a quedar pendiente
  const reabrirSplit = (batch, splitId) => {
    const s = splitId && splits.find(x => x.id === splitId);
    if (s) reabrir(batch, s);
  };

  // Nombres guardados para Split (perfil). Mientras el perfil no tenga la lista, se toman
  // los de las cuentas existentes.
  const personasGuardadas = perfil?.personas ?? unirPersonas(splits.map(s => s.persona));
  const guardarPersonas = (batch, nombres) => {
    const lista = unirPersonas(personasGuardadas, nombres);
    if (perfil?.personas && lista.length === perfil.personas.length) return;
    batch.set(doc(db, ...perfilPath(user.uid)), { personas: lista }, { merge: true });
  };
  const handleGuardarPersonas = (lista) => {
    if (!user) return false;
    return runCloudOperation(() => setDoc(doc(db, ...perfilPath(user.uid)), { personas: lista }, { merge: true }));
  };

  // Categorías de cualquier mes, para registrar gastos desde Split (sin las del crédito)
  const cargarCategorias = useCallback(async (mesId) => {
    const snap = await getDocs(collection(db, ...mesPath(user.uid, mesId), 'categories'));
    return ordenarCategorias(snap.docs.map(d => d.data()).filter(c => !c.creditKind));
  }, [user]);

  const handleCrearSplit = ({ tipo, description, date, personas, gasto }) => {
    if (!user) return false;
    return runCloudOperation(async () => {
      const batch = writeBatch(db);
      guardarPersonas(batch, personas.map(p => p.persona));
      personas.forEach(p => {
        const id = crypto.randomUUID();
        batch.set(splitDoc(id), { id, tipo, persona: p.persona, amount: p.amount, description, date, saldado: false });
      });
      // Todo sale de mi bolsa, pero a la categoría solo le toca mi parte; lo de los
      // demás queda como «Por cobrar» hasta que me lo devuelvan.
      if (gasto) {
        const mesId = date.slice(0, 7);
        const base = mesPath(user.uid, mesId);
        batch.set(doc(db, ...base), { id: mesId }, { merge: true });
        if (gasto.miParte > 0) {
          const id = crypto.randomUUID();
          batch.set(doc(db, ...base, 'transactions', id), {
            id, categoryId: gasto.category.id, categoryName: gasto.category.name, quincena: gasto.category.quincena,
            amount: gasto.miParte, description: `${description} (mi parte)`, date,
          });
        }
        const id = crypto.randomUUID();
        batch.set(doc(db, ...base, 'transactions', id), {
          id, categoryId: SPLIT_PRESTADO, categoryName: 'Por cobrar', quincena: gasto.category?.quincena ?? quincenaDeFecha(date),
          amount: sumAmounts(personas), description: `${description}: ${personas.map(p => p.persona).join(', ')}`, date,
        });
      }
      await batch.commit();
    });
  };

  // Marca cuentas como cobradas/pagadas. Lo cobrado entra como devolución (ingreso)
  // y lo pagado, si se elige categoría, como gasto; ambos en el mes de `date`.
  const handleSaldarSplit = (items, { date, amount, registrar, category }) => {
    if (!user) return false;
    const mesId = date.slice(0, 7);
    const base = mesPath(user.uid, mesId);
    return runCloudOperation(async () => {
      const batch = writeBatch(db);
      if (registrar) batch.set(doc(db, ...base), { id: mesId }, { merge: true });
      for (const item of items) {
        let saldada = item;
        let monto = item.amount;
        // Pago parcial (solo con una cuenta): lo que falta queda en la cuenta original
        // y lo pagado pasa a una cuenta nueva ya saldada
        if (items.length === 1 && amount < item.amount) {
          batch.set(splitDoc(item.id), { ...splitBase(item), amount: round2(item.amount - amount) });
          saldada = { ...item, id: crypto.randomUUID() };
          monto = amount;
        }
        const movId = crypto.randomUUID();
        const detalle = `${item.persona} — ${item.description}`;
        if (registrar && item.tipo === 'cobrar') {
          batch.set(doc(db, ...base, 'ingresos', movId), {
            id: movId, tipo: 'devolucion', quincena: quincenaDeFecha(date), amount: monto,
            description: `Devolución: ${detalle}`, date, splitId: saldada.id,
          });
        } else if (registrar) {
          batch.set(doc(db, ...base, 'transactions', movId), {
            id: movId, categoryId: category.id, categoryName: category.name, quincena: category.quincena, amount: monto,
            description: `Pago a ${detalle}`, date, splitId: saldada.id,
          });
        }
        batch.set(splitDoc(saldada.id), {
          ...splitBase(saldada), amount: monto, saldado: true, fechaSaldado: date,
          ...(registrar ? { movMes: mesId, movId } : {}),
        });
      }
      await batch.commit();
    });
  };

  // Compensa lo que me debe una persona con lo que yo le debo: todas sus cuentas pendientes
  // quedan saldadas sin movimiento y la diferencia queda como una cuenta nueva («saldo neto»).
  const handleCompensarSplit = async ({ persona, items, cobrar, pagar, neto }) => {
    if (!user) return;
    const resultado = neto === 0 ? 'Quedan a mano.' : neto > 0 ? `Te queda debiendo ${formatMoney(neto)}.` : `Le quedas debiendo ${formatMoney(-neto)}.`;
    if (!window.confirm(`Compensar con ${persona}: te debe ${formatMoney(cobrar)} y le debes ${formatMoney(pagar)}. ${resultado}`)) return;
    const hoy = getTodayYMD();
    const compensacionId = crypto.randomUUID();
    await runCloudOperation(async () => {
      const batch = writeBatch(db);
      items.forEach(it => batch.set(splitDoc(it.id), { ...splitBase(it), saldado: true, fechaSaldado: hoy, compensacionId }));
      if (neto !== 0) {
        const id = crypto.randomUUID();
        batch.set(splitDoc(id), {
          id, tipo: neto > 0 ? 'cobrar' : 'pagar', persona, amount: Math.abs(neto),
          description: `Saldo neto: ${items.map(it => it.description).join(', ')}`.slice(0, 200),
          date: hoy, saldado: false, netoDe: compensacionId,
        });
      }
      await batch.commit();
    });
  };

  // Deshace una compensación completa: reabre sus cuentas y borra el saldo neto, siempre
  // que ese saldo no se haya cobrado o pagado ya.
  const deshacerCompensacion = async (s) => {
    const netos = splits.filter(x => x.netoDe === s.compensacionId);
    if (netos.some(x => x.saldado)) {
      setErrorMsg('El saldo neto de esta compensación ya se cobró o pagó. Deshaz eso primero en Saldadas.');
      return;
    }
    const cuentas = splits.filter(x => x.compensacionId === s.compensacionId);
    if (!window.confirm(`¿Deshacer la compensación con ${s.persona}? Sus ${cuentas.length} cuentas vuelven a quedar pendientes.`)) return;
    await runCloudOperation(async () => {
      const batch = writeBatch(db);
      cuentas.forEach(x => batch.set(splitDoc(x.id), splitBase(x)));
      netos.forEach(x => batch.delete(splitDoc(x.id)));
      await batch.commit();
    });
  };

  const handleDeshacerSplit = async (s) => {
    if (!user) return;
    if (s.compensacionId) return deshacerCompensacion(s);
    const aviso = s.movId ? ' También se borrará el movimiento que generó.' : '';
    if (!window.confirm(`¿Volver a dejar pendiente la cuenta de ${s.persona} (${formatMoney(s.amount)})?${aviso}`)) return;
    await runCloudOperation(async () => {
      const batch = writeBatch(db);
      reabrir(batch, s);
      if (s.movId) batch.delete(doc(db, ...mesPath(user.uid, s.movMes), s.tipo === 'cobrar' ? 'ingresos' : 'transactions', s.movId));
      await batch.commit();
    });
  };

  const handleEliminarSplit = async (s) => {
    if (!user) return;
    const msg = s.saldado
      ? `¿Quitar del historial la cuenta de ${s.persona} (${formatMoney(s.amount)})?${s.movId ? ' El movimiento registrado se conserva.' : ''}`
      : `¿Eliminar la cuenta de ${s.persona} por ${formatMoney(s.amount)}?`;
    if (!window.confirm(msg)) return;
    await runCloudOperation(() => deleteDoc(splitDoc(s.id)));
  };

  const handleEditarSplit = (s, cambios) => {
    if (!user) return false;
    return runCloudOperation(async () => {
      const batch = writeBatch(db);
      batch.set(splitDoc(s.id), { ...splitBase(s), ...cambios });
      if (cambios.persona) guardarPersonas(batch, [cambios.persona]);
      await batch.commit();
    });
  };

  // ── Transacciones ─────────────────────────────────────────────────────────
  const gastadoDe = (catId) => sumAmounts(transactions.filter(t => t.categoryId === catId));

  const openRegistrar = (category) => {
    if (isReadOnly) return;
    const remaining = round2(Math.max(0, category.budget - gastadoDe(category.id)));
    setTxModal({ category });
    setFormAmount(remaining > 0 ? remaining.toFixed(2) : '');
    setFormDesc(''); setFormDate(fechaDelMes);
  };

  const handleSaveTransaction = async (e) => {
    e.preventDefault();
    if (!user || isReadOnly || !txModal) return;
    const amount = round2(parseFloat(formAmount));
    if (isNaN(amount) || amount <= 0) return;
    const cat = txModal.category;
    const date = formDate || fechaDelMes;
    let ok;
    if (cat.creditKind === 'abono') {
      ok = await registerAbono({ amount, date });
    } else {
      const id = crypto.randomUUID();
      const tx = { id, categoryId: cat.id, categoryName: cat.name, quincena: cat.quincena, amount, description: formDesc.trim() || 'Gasto registrado', date };
      ok = await runCloudOperation(() => commitMes(user.uid, mesActivo, (batch, base) => batch.set(doc(db, ...base, 'transactions', id), tx)));
    }
    if (ok) setTxModal(null);
  };

  const handleCompletarFijo = async (cat) => {
    if (!user || isReadOnly) return;
    const remaining = round2(Math.max(0, cat.budget - gastadoDe(cat.id)));
    if (remaining <= 0) return;
    if (cat.creditKind === 'abono') {
      // El abono vive en la hoja de Crédito; se registra allí y de ahí baja al presupuesto
      await registerAbono({ amount: remaining, date: fechaDelMes });
      return;
    }
    const id = crypto.randomUUID();
    const tx = { id, categoryId: cat.id, categoryName: cat.name, quincena: cat.quincena, amount: remaining, description: 'Pago completado', date: fechaDelMes };
    await runCloudOperation(() => commitMes(user.uid, mesActivo, (batch, base) => batch.set(doc(db, ...base, 'transactions', id), tx)));
  };

  const handleDeleteTransaction = async (tx) => {
    if (!user || isReadOnly) return;
    const aviso = tx.creditAbonoId ? ' También se quitará de la hoja de Crédito.'
      : splits.some(s => s.id === tx.splitId) ? ' La cuenta volverá a quedar pendiente en Split.' : '';
    if (!window.confirm(`¿Eliminar ${formatMoney(tx.amount)} de «${tx.categoryName}»?${aviso}`)) return;
    await runCloudOperation(async () => {
      const batch = writeBatch(db);
      batch.delete(doc(db, ...mesPath(user.uid, mesActivo), 'transactions', tx.id));
      if (tx.creditAbonoId) batch.delete(doc(db, ...creditoPath(user.uid), 'abonos', tx.creditAbonoId));
      reabrirSplit(batch, tx.splitId);
      await batch.commit();
    });
  };

  // ── Salario (perfil) ──────────────────────────────────────────────────────
  // Se guarda en el perfil y se aplica al mes actual y a los planificados; los meses
  // cerrados conservan el que tenían.
  const handleGuardarSalario = (ingresos) => {
    if (!user) return false;
    return runCloudOperation(async () => {
      const batch = writeBatch(db);
      batch.set(doc(db, ...perfilPath(user.uid)), { ingresos }, { merge: true });
      for (const m of mesesDisponibles.filter(m => m >= getCurrentMesId())) {
        batch.set(doc(db, ...mesPath(user.uid, m)), { id: m }, { merge: true });
        batch.set(doc(db, ...mesPath(user.uid, m), 'settings', 'incomes'), ingresos);
      }
      await batch.commit();
    });
  };

  // ── Ingresos extra (fuera del salario) ────────────────────────────────────
  const openExtra = (quincena) => {
    if (isReadOnly) return;
    const hoy = getTodayYMD();
    const date = mesActivo === mesHoy && quincenaDeFecha(hoy) === quincena ? hoy : `${mesActivo}-${quincena === 1 ? '01' : '16'}`;
    setExtraModal({ quincena, amount: '', description: '', date });
  };

  const handleSaveExtra = async (e) => {
    e.preventDefault();
    if (!user || isReadOnly || !extraModal) return;
    const amount = round2(parseFloat(extraModal.amount));
    if (isNaN(amount) || amount <= 0 || !extraModal.date) return;
    const id = crypto.randomUUID();
    const ingreso = { id, tipo: 'extra', quincena: extraModal.quincena, amount, description: extraModal.description.trim() || 'Ingreso extra', date: extraModal.date };
    const ok = await runCloudOperation(() => commitMes(user.uid, mesActivo, (batch, base) => batch.set(doc(db, ...base, 'ingresos', id), ingreso)));
    if (ok) setExtraModal(null);
  };

  const handleDeleteIngreso = async (ing) => {
    if (!user || isReadOnly) return;
    const aviso = splits.some(s => s.id === ing.splitId) ? ' La cuenta volverá a quedar pendiente en Split.' : '';
    if (!window.confirm(`¿Eliminar el ingreso de ${formatMoney(ing.amount)} («${ing.description}»)?${aviso}`)) return;
    await runCloudOperation(async () => {
      const batch = writeBatch(db);
      batch.delete(doc(db, ...mesPath(user.uid, mesActivo), 'ingresos', ing.id));
      reabrirSplit(batch, ing.splitId);
      await batch.commit();
    });
  };

  // ── Categorías ────────────────────────────────────────────────────────────
  const openAddCategory = (quincena) => {
    if (isReadOnly) return;
    setCategoryModal({ mode: 'add', categoryId: null, quincena });
    setCatFormName(''); setCatFormBudget(''); setCatFormType('variable'); setCatFormResto(false);
  };

  const openEditCategory = (cat) => {
    if (isReadOnly) return;
    setCategoryModal({ mode: 'edit', categoryId: cat.id, quincena: cat.quincena });
    const actual = catsMes.find(c => c.id === cat.id) || cat;
    setCatFormName(cat.name); setCatFormBudget(String(actual.budget)); setCatFormType(cat.type); setCatFormResto(!!cat.resto);
  };

  const handleSaveCategoryConfig = async (e) => {
    e.preventDefault();
    if (!user || isReadOnly || !categoryModal) return;
    const catId = categoryModal.mode === 'add' ? crypto.randomUUID() : categoryModal.categoryId;
    const resto = catFormResto && catFormType !== 'fijo';
    const budget = resto
      ? restoDeQuincena(categories.filter(c => c.id !== catId), categoryModal.quincena, ingresoQ)
      : round2(parseFloat(catFormBudget));
    const name = catFormName.trim();
    if (!name || isNaN(budget) || budget < 0) return;
    const prev = categories.find(c => c.id === catId);
    const orden = prev?.orden ?? Math.max(0, ...categories.map(c => c.orden ?? 0)) + 1;
    const newCat = {
      id: catId, quincena: categoryModal.quincena, name, budget, type: catFormType, orden,
      ...(prev?.creditKind ? { creditKind: prev.creditKind } : {}), ...(resto ? { resto: true } : {}),
    };
    const ok = await runCloudOperation(() => commitMes(user.uid, mesActivo, (batch, base) => {
      batch.set(doc(db, ...base, 'categories', catId), newCat);
      if (prev && prev.name !== name) {
        transactions.filter(t => t.categoryId === catId)
          .forEach(t => batch.set(doc(db, ...base, 'transactions', t.id), { categoryName: name }, { merge: true }));
      }
    }));
    if (ok) setCategoryModal(null);
  };

  const handleDeleteCategoryConfig = async (id) => {
    if (!user || isReadOnly) return;
    const cat = categories.find(c => c.id === id);
    const txs = transactions.filter(t => t.categoryId === id);
    const aviso = txs.length ? ` Se borrarán también sus ${txs.length} movimiento(s)${txs.some(t => t.creditAbonoId) ? ' y los abonos vinculados en la hoja de Crédito' : ''}.` : '';
    if (!window.confirm(`¿Eliminar «${cat?.name}» de ${mesIdToLabel(mesActivo)}?${aviso}`)) return;
    const base = mesPath(user.uid, mesActivo);
    const ok = await runCloudOperation(async () => {
      const batch = writeBatch(db);
      batch.delete(doc(db, ...base, 'categories', id));
      txs.forEach(t => {
        batch.delete(doc(db, ...base, 'transactions', t.id));
        if (t.creditAbonoId) batch.delete(doc(db, ...creditoPath(user.uid), 'abonos', t.creditAbonoId));
        reabrirSplit(batch, t.splitId);
      });
      await batch.commit();
    });
    if (ok) setCategoryModal(null);
    return ok;
  };

  // «Otros»: gasto variable con lo que queda del salario de la quincena
  const handleAddOtros = async (quincena) => {
    if (!user || isReadOnly || categories.some(c => c.quincena === quincena && c.resto)) return;
    const id = crypto.randomUUID();
    const cat = {
      id, quincena, name: 'Otros', type: 'variable', resto: true,
      budget: restoDeQuincena(categories, quincena, ingresoQ),
      orden: Math.max(0, ...categories.map(c => c.orden ?? 0)) + 1,
    };
    await runCloudOperation(() => commitMes(user.uid, mesActivo, (batch, base) => batch.set(doc(db, ...base, 'categories', id), cat)));
  };

  // Lleva un gasto (arrastrado) a la posición `destino` dentro de su grupo
  const handleMoverCategoria = async (cat, destino) => {
    if (!user || isReadOnly) return;
    const cambios = moverCategoria(categories, cat, destino);
    if (!cambios.length) return;
    await runCloudOperation(() => commitMes(user.uid, mesActivo, (batch, base) =>
      cambios.forEach(({ id, orden }) => batch.set(doc(db, ...base, 'categories', id), { orden }, { merge: true }))));
  };

  // ── Guards ────────────────────────────────────────────────────────────────
  if (isLoading) return (
    <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center gap-4">
      <Loader2 className="w-10 h-10 animate-spin text-blue-600" />
      <p className="font-medium text-slate-700">Verificando sesión...</p>
    </div>
  );

  if (!user) return (
    <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4">
      <div className="bg-card p-8 rounded-2xl border border-slate-200 text-center max-w-sm w-full">
        <Wallet className="w-12 h-12 text-blue-600 mx-auto mb-4" />
        <h1 className="text-2xl font-extrabold text-slate-800 mb-2">Mi Presupuesto</h1>
        <p className="text-slate-500 mb-8">Inicia sesión para ver tus finanzas en cualquier dispositivo.</p>
        <button onClick={handleGoogleLogin} className="w-full flex items-center justify-center gap-3 bg-card border border-slate-300 text-slate-700 px-4 py-3 rounded-xl font-medium hover:bg-slate-50">
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-5 h-5" /> Continuar con Google
        </button>
        {loginError && <p className="mt-4 text-sm text-red-600 text-left break-words">{loginError}</p>}
      </div>
    </div>
  );

  // ── Cálculos ──────────────────────────────────────────────────────────────
  const gastadoPorCat = {};
  transactions.forEach(t => { gastadoPorCat[t.categoryId] = round2((gastadoPorCat[t.categoryId] || 0) + t.amount); });
  const gastos = transactions.filter(t => !esPrestado(t));
  const gastadoQ = (q) => sumAmounts(gastos.filter(t => t.quincena === q));
  const prestadoQ = (q) => sumAmounts(transactions.filter(t => esPrestado(t) && t.quincena === q));
  const presupuestoQ = (q) => round2(catsMes.filter(c => c.quincena === q).reduce((s, c) => s + c.budget, 0));
  const extrasQ = (q) => sumAmounts(ingresosExtra.filter(i => i.quincena === q));
  const ingresoTotalQ = (q) => round2(ingresoQ(q) + extrasQ(q));
  const gastadoQ1 = gastadoQ(1), gastadoQ2 = gastadoQ(2);
  const mesIdx = mesesDisponibles.indexOf(mesActivo);
  const porFecha = (a, b) => (b.date || '').localeCompare(a.date || '');
  const txOrdenadas = [...transactions].sort(porFecha);
  // Historial: gastos e ingresos extra juntos
  const movimientos = [
    ...transactions,
    ...ingresosExtra.map(i => ({ ...i, esIngreso: true, categoryName: i.tipo === 'devolucion' ? 'Devolución' : 'Ingreso extra' })),
  ].sort(porFecha);
  const borrarMovimiento = (m) => (m.esIngreso ? handleDeleteIngreso(m) : handleDeleteTransaction(m));
  const splitsPendientes = splits.filter(s => !s.saldado).length;
  const mostrarBanner = catsLoaded && categories.length === 0 && !isReadOnly && bannerOcultoMes !== mesActivo;

  // Quincena en foco: la de hoy en el mes actual, la 1ª al planificar y la 2ª en meses
  // cerrados. La otra se puede desplegar; en la 1ª quincena del mes actual la 2ª solo
  // aparece en el resumen hasta que se toque.
  const esMesActual = mesActivo === mesHoy;
  const foco = esMesActual ? quincenaDeFecha(getTodayYMD()) : mesActivo > mesHoy ? 1 : 2;
  const otra = 3 - foco;
  const otraVisible = otraAbierta || !(esMesActual && foco === 1);
  const verQuincena = (q) => {
    if (q === otra) setOtraAbierta(true);
    setTimeout(() => document.getElementById(`q${q}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const datosQuincena = (q) => ({
    quincena: q,
    title: q === 1 ? '1ª quincena' : '2ª quincena',
    categories: ordenarCategorias(catsMes.filter(c => c.quincena === q)),
    restoDisponible: categories.some(c => c.quincena === q && c.resto) ? null : restoDeQuincena(categories, q, ingresoQ),
    ...(q === 1 ? { reservaQ2: planMes.faltante } : {}),
    totalGastado: gastadoQ(q), prestado: prestadoQ(q), ingreso: ingresoQ(q), extras: extrasQ(q),
    ...(q === 2 ? { remanenteAnterior: round2(ingresoTotalQ(1) - gastadoQ1 - prestadoQ(1)) } : {}),
  });
  // Lo que quedaría a fin de mes si se gasta todo lo presupuestado (lo ya pasado de un
  // límite cuenta completo). En meses cerrados es lo que de verdad sobró. El semáforo mide
  // cuánto del sobrante planeado (salario − presupuesto) se han comido los excesos.
  const salarioMes = round2(ingresoQ(1) + ingresoQ(2));
  const prestadoMes = round2(prestadoQ(1) + prestadoQ(2));
  // «Otros» es el margen libre: cuenta solo lo que ya se gastó de él, no su límite
  const comprometido = round2(catsMes.reduce((s, c) => s + (c.resto ? gastadoPorCat[c.id] || 0 : Math.max(c.budget, gastadoPorCat[c.id] || 0)), 0)
    + sumAmounts(gastos.filter(t => !categories.some(c => c.id === t.categoryId))));
  const finDeMes = round2(salarioMes + extrasQ(1) + extrasQ(2) - prestadoMes - (isReadOnly ? gastadoQ1 + gastadoQ2 : comprometido));
  const presupuestoSinOtros = round2(catsMes.filter(c => !c.resto).reduce((s, c) => s + c.budget, 0));
  const sobrantePlaneado = round2(salarioMes - presupuestoSinOtros);
  const consumido = sobrantePlaneado > 0 ? (sobrantePlaneado - finDeMes) / sobrantePlaneado : (finDeMes > 0 ? 0 : 1);
  const restante = {
    valor: finDeMes, cerrado: isReadOnly, prestado: prestadoMes, conOtros: categories.some(c => c.resto),
    nivel: finDeMes <= 0 || consumido >= 0.8 ? 'peligro' : consumido >= 0.5 ? 'alerta' : 'ok',
  };
  const filasResumen = [
    { q: 1, label: '1ª quincena', gastado: gastadoQ1, presupuesto: presupuestoQ(1), ingreso: ingresoTotalQ(1), color: 'bg-blue-500', actual: esMesActual && foco === 1 },
    { q: 2, label: '2ª quincena', gastado: gastadoQ2, presupuesto: presupuestoQ(2), ingreso: ingresoTotalQ(2), color: 'bg-indigo-500', actual: esMesActual && foco === 2 },
    { label: 'Total del mes', gastado: round2(gastadoQ1 + gastadoQ2), presupuesto: round2(presupuestoQ(1) + presupuestoQ(2)), ingreso: round2(ingresoTotalQ(1) + ingresoTotalQ(2)), color: 'bg-violet-500' },
  ];

  const quincenaProps = {
    gastadoPorCat, isReadOnly, syncing,
    onShowDetails: setDetailsCat,
    onCompletar: handleCompletarFijo, onRegistrar: openRegistrar, onAddCategory: openAddCategory, onAddExtra: openExtra,
    onAddOtros: handleAddOtros, onMover: handleMoverCategoria,
  };

  const inputClass = 'block w-full px-3 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 text-slate-700';
  const btnPrimary = 'flex-1 py-2.5 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 disabled:opacity-70 flex justify-center items-center gap-2';
  const btnSecondary = 'flex-1 py-2.5 bg-slate-100 text-slate-700 font-medium rounded-xl hover:bg-slate-200';
  const esAbono = txModal?.category.creditKind === 'abono';
  const badge = (id) => id === 'split' && splitsPendientes > 0 && (
    <span className="absolute -top-1 -right-2 sm:static min-w-4 h-4 px-1 text-[10px] leading-4 font-bold rounded-full bg-blue-600 text-white">{splitsPendientes}</span>
  );

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 font-sans pb-20 sm:pb-8">

      {/* Encabezado */}
      <header className="sticky top-0 z-30 bg-slate-100/90 backdrop-blur border-b border-slate-200/70 pt-[env(safe-area-inset-top)]">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 h-14 flex items-center gap-2">
          <h1 className="text-lg font-extrabold text-slate-900 tracking-tight flex-1">Mi Presupuesto</h1>
          <nav className="hidden sm:flex gap-1 mr-1">
            {TABS.map(t => (
              <button key={t.id} onClick={() => setVista(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium ${vista === t.id ? 'bg-card text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                <TabIcon tab={t} className="w-4 h-4" /> {t.label} {badge(t.id)}
              </button>
            ))}
          </nav>
          {syncStatus === 'syncing' && <RefreshCw className="w-4 h-4 text-amber-500 animate-spin" aria-label="Guardando" />}
          {syncStatus === 'synced' && <Cloud className="w-4 h-4 text-emerald-500" aria-label="Sincronizado" />}
          {syncStatus === 'error' && <CloudOff className="w-4 h-4 text-red-500" aria-label="Error de nube" />}
          <button onClick={() => setAjustesOpen(true)} className="rounded-full" aria-label="Ajustes">
            <Avatar user={user} />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3 sm:px-4 pt-3 space-y-3">
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 p-3 rounded-xl flex justify-between items-start gap-3">
            <p className="text-sm font-medium text-red-800">{errorMsg}</p>
            <button onClick={() => setErrorMsg('')} className="p-1 text-red-400 hover:bg-red-100 rounded-lg" aria-label="Cerrar"><X className="w-4 h-4" /></button>
          </div>
        )}

        {vista === 'credito' && (
          <Credito credit={credit} abonos={abonos} loaded={creditLoaded} syncing={syncing}
            onSaveConfig={handleSaveCredit} onAddAbono={registerAbono} onDeleteAbono={deleteAbono} />
        )}

        {vista === 'split' && (
          <Split splits={splits} personas={personasGuardadas} onGuardarPersonas={handleGuardarPersonas} loaded={splitsLoaded} syncing={syncing} maxMesId={maxMesId} cargarCategorias={cargarCategorias}
            onCrear={handleCrearSplit} onSaldar={handleSaldarSplit} onDeshacer={handleDeshacerSplit}
            onEliminar={handleEliminarSplit} onEditar={handleEditarSplit} onCompensar={handleCompensarSplit} />
        )}

        {vista === 'presupuesto' && <>
          {/* Mes: anterior / elegir / siguiente / nuevo */}
          <div className="flex items-center gap-1 bg-card rounded-2xl border border-slate-200 p-1.5">
            <button onClick={() => cambiarMes(mesesDisponibles[mesIdx + 1])} disabled={mesIdx < 0 || mesIdx >= mesesDisponibles.length - 1} className="p-2 rounded-xl hover:bg-slate-50 disabled:opacity-30" aria-label="Mes anterior">
              <ChevronLeft className="w-5 h-5 text-slate-600" />
            </button>
            <label className="relative flex-1 min-w-0 flex items-center justify-center gap-1.5 py-1 cursor-pointer">
              <span className="font-bold text-slate-800 truncate">{mesIdToLabel(mesActivo)}</span>
              {isReadOnly
                ? <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-label="Solo lectura" />
                : mesActivo > mesHoy && <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full shrink-0">Plan</span>}
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              <select value={mesActivo} onChange={e => cambiarMes(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" aria-label="Elegir mes">
                {mesesDisponibles.map(m => <option key={m} value={m}>{mesIdToLabel(m)}{m === mesHoy ? ' (actual)' : ''}</option>)}
              </select>
            </label>
            <button onClick={() => cambiarMes(mesesDisponibles[mesIdx - 1])} disabled={mesIdx <= 0} className="p-2 rounded-xl hover:bg-slate-50 disabled:opacity-30" aria-label="Mes siguiente">
              <ChevronRight className="w-5 h-5 text-slate-600" />
            </button>
            <button onClick={openNuevoMes} disabled={ultimoMes >= maxMesId}
              title={ultimoMes >= maxMesId ? `Puedes planificar hasta ${mesIdToLabel(maxMesId)}` : 'Nuevo mes'}
              className="p-2 rounded-xl text-blue-600 hover:bg-blue-50 disabled:opacity-30" aria-label="Nuevo mes">
              <FilePlus className="w-5 h-5" />
            </button>
          </div>

          {/* Mes vacío: ofrecer plantilla */}
          {mostrarBanner && (
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 space-y-2">
              <p className="text-sm text-slate-700"><b>{mesIdToLabel(mesActivo)}</b> está vacío. Carga una plantilla de gastos para empezar.</p>
              <div className="flex flex-wrap gap-2">
                {mesPlantilla && (
                  <button onClick={() => handleCargarPlantilla(mesPlantilla)} disabled={syncing} className="px-3 py-1.5 text-sm bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-60 flex items-center gap-1.5"><Copy className="w-4 h-4" /> Copiar {mesIdToLabel(mesPlantilla)}</button>
                )}
                <button onClick={() => handleCargarPlantilla(PLANTILLA_BASE_ID)} disabled={syncing} className="px-3 py-1.5 text-sm bg-card border border-blue-200 text-blue-700 font-medium rounded-lg hover:bg-blue-100 disabled:opacity-60 flex items-center gap-1.5"><Sparkles className="w-4 h-4" /> Plantilla base</button>
                <button onClick={() => setBannerOcultoMes(mesActivo)} className="px-3 py-1.5 text-sm text-slate-500 hover:text-slate-700">Ahora no</button>
              </div>
            </div>
          )}

          <Resumen filas={filasResumen} restante={restante} onSelect={verQuincena} />

          <QuincenaView key={`${mesActivo}-${foco}`} {...quincenaProps} {...datosQuincena(foco)} />
          {otraVisible && (
            <QuincenaView key={`${mesActivo}-${otra}`} {...quincenaProps} {...datosQuincena(otra)}
              abierta={otraAbierta} onToggle={() => setOtraAbierta(a => !a)} />
          )}

          <Movimientos key={mesActivo} movimientos={movimientos} isReadOnly={isReadOnly} syncing={syncing} onBorrar={borrarMovimiento} />
        </>}
      </main>

      {/* Navegación inferior (móvil) */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-card border-t border-slate-200 grid grid-cols-3 pb-[env(safe-area-inset-bottom)]">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setVista(t.id)} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${vista === t.id ? 'text-blue-600' : 'text-slate-400'}`}>
            <span className="relative"><TabIcon tab={t} className="w-5 h-5" />{badge(t.id)}</span>
            {t.label}
          </button>
        ))}
      </nav>

      {/* ════ MODALES ════ */}

      {ajustesOpen && <Ajustes user={user} tema={tema} onTema={setTema} onLogout={handleLogout} onClose={() => setAjustesOpen(false)}
        ingresos={perfil?.ingresos} syncing={syncing} onGuardarIngresos={handleGuardarSalario} />}

      {/* Registrar gasto */}
      {txModal && (
        <Modal title={`Registrar: ${txModal.category.name}`} subtitle={esAbono ? 'Se registrará también como abono en la hoja de Crédito.' : undefined} onClose={() => setTxModal(null)}>
          <form onSubmit={handleSaveTransaction} className="p-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Monto</label>
              <div className="relative"><div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><DollarSign className="h-5 w-5 text-slate-400" /></div>
                <input type="number" inputMode="decimal" step="0.01" min="0.01" required autoFocus value={formAmount} onChange={e => setFormAmount(e.target.value)} className={`${inputClass} pl-10`} placeholder="0.00" /></div>
            </div>
            {!esAbono && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
                <input type="text" value={formDesc} onChange={e => setFormDesc(e.target.value)} className={inputClass} placeholder="Ej. Salida al cine..." />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Fecha</label>
              <div className="relative"><div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><Calendar className="h-5 w-5 text-slate-400" /></div>
                <input type="date" required value={formDate} onChange={e => setFormDate(e.target.value)}
                  min={esAbono ? undefined : `${mesActivo}-01`} max={esAbono ? undefined : ultimoDiaMes(mesActivo)}
                  className={`${inputClass} pl-10`} /></div>
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setTxModal(null)} className={btnSecondary}>Cancelar</button>
              <button type="submit" disabled={syncing} className={btnPrimary}><Plus className="w-4 h-4" /> {syncing ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Ver registros de categoría */}
      {detailsCat && (() => {
        const cat = catsMes.find(c => c.id === detailsCat.id) || detailsCat;
        const catTxs = txOrdenadas.filter(t => t.categoryId === cat.id);
        return (
          <Modal size="max-w-lg" onClose={() => setDetailsCat(null)}
            title={<><History className="w-5 h-5 text-blue-600" /> {cat.name}</>}
            subtitle={`Presupuesto: ${formatMoney(cat.budget)} · Gastado: ${formatMoney(gastadoPorCat[cat.id] || 0)} · ${mesIdToLabel(mesActivo)}`}>
            {!catTxs.length
              ? <p className="text-center py-8 text-slate-400 text-sm">Sin movimientos este mes.</p>
              : (
                <ul className="divide-y divide-slate-100">
                  {catTxs.map(t => (
                    <li key={t.id} className="flex items-center gap-3 px-5 py-2.5">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm text-slate-700 truncate">{t.description}</span>
                          <span className="font-semibold text-slate-800 whitespace-nowrap">{formatMoney(t.amount)}</span>
                        </div>
                        <div className="text-xs text-slate-400">{formatDate(t.date)}</div>
                      </div>
                      {!isReadOnly && (
                        <button onClick={() => handleDeleteTransaction(t)} disabled={syncing} className="p-1.5 -mr-1.5 text-slate-300 hover:text-red-500 disabled:opacity-50 shrink-0" aria-label="Eliminar"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            {!isReadOnly && (
              <div className="flex gap-3 p-5 border-t border-slate-100">
                <button onClick={async () => { if (await handleDeleteCategoryConfig(cat.id)) setDetailsCat(null); }} disabled={syncing}
                  className="px-4 py-2.5 text-red-600 bg-red-50 hover:bg-red-100 font-medium rounded-xl disabled:opacity-50" aria-label="Eliminar gasto" title="Eliminar gasto"><Trash2 className="w-5 h-5" /></button>
                <button onClick={() => { setDetailsCat(null); openEditCategory(cat); }} className={btnSecondary}><Pencil className="w-4 h-4 inline mr-1.5" />Editar</button>
                <button onClick={() => { setDetailsCat(null); openRegistrar(cat); }} className={btnPrimary}><Plus className="w-4 h-4" /> Registrar</button>
              </div>
            )}
          </Modal>
        );
      })()}

      {/* Ingreso extra */}
      {extraModal && (
        <Modal size="max-w-sm" title={<><Gift className="w-5 h-5 text-emerald-600" /> Ingreso extra</>}
          subtitle="Dinero fuera del salario: un regalo, un pago pendiente, una venta..." onClose={() => setExtraModal(null)}>
          <form onSubmit={handleSaveExtra} className="p-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Monto</label>
              <div className="relative"><div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><DollarSign className="h-5 w-5 text-slate-400" /></div>
                <input type="number" inputMode="decimal" step="0.01" min="0.01" required autoFocus value={extraModal.amount} onChange={e => setExtraModal(p => ({ ...p, amount: e.target.value }))} className={`${inputClass} pl-10`} placeholder="0.00" /></div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
              <input type="text" maxLength={200} value={extraModal.description} onChange={e => setExtraModal(p => ({ ...p, description: e.target.value }))} className={inputClass} placeholder="Ej. Regalo de cumpleaños" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Fecha</label>
                <input type="date" required min={`${mesActivo}-01`} max={ultimoDiaMes(mesActivo)} value={extraModal.date}
                  onChange={e => setExtraModal(p => ({ ...p, date: e.target.value, ...(e.target.value ? { quincena: quincenaDeFecha(e.target.value) } : {}) }))} className={inputClass} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Quincena</label>
                <select value={extraModal.quincena} onChange={e => setExtraModal(p => ({ ...p, quincena: Number(e.target.value) }))} className={inputClass}>
                  <option value={1}>1ª Quincena</option>
                  <option value={2}>2ª Quincena</option>
                </select>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setExtraModal(null)} className={btnSecondary}>Cancelar</button>
              <button type="submit" disabled={syncing} className={btnPrimary}><Plus className="w-4 h-4" /> {syncing ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Añadir / Editar categoría */}
      {categoryModal && (() => {
        const linked = categories.find(c => c.id === categoryModal.categoryId)?.creditKind;
        const otroResto = categories.some(c => c.quincena === categoryModal.quincena && c.resto && c.id !== categoryModal.categoryId);
        const puedeResto = !linked && catFormType !== 'fijo' && !otroResto;
        const usaResto = catFormResto && puedeResto;
        const resto = categories.filter(c => c.id !== categoryModal.categoryId);
        const montoResto = restoDeQuincena(resto, categoryModal.quincena, ingresoQ);
        // Plan del mes con el límite que se está escribiendo, para avisar si no alcanza
        const limiteForm = usaResto ? 0 : round2(parseFloat(catFormBudget)) || 0;
        const planForm = planQuincenas([...resto, { id: '_', quincena: categoryModal.quincena, budget: limiteForm, resto: usaResto }], ingresoQ);
        return (
          <Modal title={categoryModal.mode === 'add' ? 'Añadir Nuevo Gasto' : 'Editar Gasto'}
            subtitle={linked ? 'Vinculado a la hoja de Crédito.' : undefined} onClose={() => setCategoryModal(null)}>
            <form onSubmit={handleSaveCategoryConfig} className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nombre</label>
                <input type="text" required autoFocus value={catFormName} onChange={e => setCatFormName(e.target.value)} className={inputClass} placeholder="Ej. Internet..." />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Límite</label>
                <div className="relative"><div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><DollarSign className="h-5 w-5 text-slate-400" /></div>
                  <input type="number" inputMode="decimal" step="0.01" min="0" required={!usaResto} disabled={usaResto}
                    value={usaResto ? montoResto.toFixed(2) : catFormBudget} onChange={e => setCatFormBudget(e.target.value)} className={`${inputClass} pl-10 disabled:opacity-60`} /></div>
                {puedeResto && (
                  <label className="mt-2 flex items-start gap-2 text-sm text-slate-600">
                    <input type="checkbox" checked={catFormResto} onChange={e => setCatFormResto(e.target.checked)} className="mt-0.5 w-4 h-4 accent-blue-600" />
                    <span>Usar el restante del salario de la quincena<span className="block text-xs text-slate-400">
                      El límite se ajusta solo cuando cambian los demás gastos.
                      {categoryModal.quincena === 1 && planForm.faltante > 0 && ` Ya descuenta ${formatMoney(planForm.faltante)} que necesita la 2ª quincena.`}
                    </span></span>
                  </label>
                )}
                <AvisoPlan plan={planForm} quincena={categoryModal.quincena} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Tipo</label>
                <select value={catFormType} onChange={e => setCatFormType(e.target.value)} className={inputClass}>
                  <option value="fijo">Gasto Fijo</option>
                  <option value="variable">Gasto Variable</option>
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                {categoryModal.mode === 'edit' && (
                  <button type="button" onClick={() => handleDeleteCategoryConfig(categoryModal.categoryId)} disabled={syncing} className="px-4 py-2.5 text-red-600 bg-red-50 hover:bg-red-100 font-medium rounded-xl disabled:opacity-50" aria-label="Eliminar gasto"><Trash2 className="w-5 h-5" /></button>
                )}
                <button type="button" onClick={() => setCategoryModal(null)} className={btnSecondary}>Cancelar</button>
                <button type="submit" disabled={syncing} className={btnPrimary}>{syncing ? 'Guardando...' : 'Guardar'}</button>
              </div>
            </form>
          </Modal>
        );
      })()}

      {/* Crear nuevo mes */}
      {nuevoMesModal && (
        <Modal title={<><FilePlus className="w-5 h-5 text-blue-600" /> Crear Nuevo Mes</>} onClose={() => setNuevoMesModal(false)}>
          <div className="p-5 space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mes a crear</label>
              <input type="month" value={nuevoMesId} min={mesHoy} max={maxMesId} onChange={e => { setNuevoMesId(e.target.value); setNuevoMesOrigen(closestPrev(e.target.value, mesesDisponibles) || PLANTILLA_BASE_ID); }} className={inputClass} />
              {nuevoMesId && !nuevoMesFueraDeRango && <p className="text-sm text-blue-600 font-medium mt-1">{mesIdToLabel(nuevoMesId)}{mesesDisponibles.includes(nuevoMesId) && <span className="text-slate-500 font-normal"> · ya existe (solo se llenará si está vacío)</span>}</p>}
              {nuevoMesFueraDeRango && <p className="text-sm text-red-600 font-medium mt-1">Elige un mes entre {mesIdToLabel(mesHoy)} y {mesIdToLabel(maxMesId)}.</p>}
            </div>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-3">
              <label className="text-sm font-semibold text-slate-700 flex items-center gap-1.5"><Copy className="w-3.5 h-3.5 text-blue-500" /> Plantilla de gastos</label>
              <select value={nuevoMesOrigen} onChange={e => setNuevoMesOrigen(e.target.value)} className={`${inputClass} bg-card`}>
                <option value="">Empezar en blanco</option>
                <option value={PLANTILLA_BASE_ID}>Plantilla base</option>
                {mesesDisponibles.filter(m => m !== nuevoMesId).map(m => <option key={m} value={m}>Copiar de {mesIdToLabel(m)}</option>)}
              </select>
              <p className="text-xs text-slate-400">Copia los mismos gastos y presupuestos (sin los movimientos). El salario se toma de tu perfil.</p>
            </div>

            <div className="flex gap-3">
              <button onClick={() => setNuevoMesModal(false)} className={btnSecondary}>Cancelar</button>
              <button onClick={handleCrearMes} disabled={!/^\d{4}-\d{2}$/.test(nuevoMesId) || nuevoMesFueraDeRango || syncing} className={btnPrimary}>
                {syncing ? <><Loader2 className="w-4 h-4 animate-spin" /> Creando...</> : <><FilePlus className="w-4 h-4" /> Crear Mes</>}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
