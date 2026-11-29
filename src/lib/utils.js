const pad = (n) => String(n).padStart(2, '0');

export const getTodayYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const getCurrentMesId = () => getTodayYMD().slice(0, 7);

export const mesIdToLabel = (mesId) => {
  if (!mesId) return '';
  const [year, month] = mesId.split('-').map(Number);
  return new Date(year, month - 1, 1)
    .toLocaleDateString('es-SV', { month: 'long', year: 'numeric' })
    .replace(/^\p{L}/u, c => c.toUpperCase());
};

export const shiftMes = (mesId, delta) => {
  const [y, m] = mesId.split('-').map(Number);
  const t = y * 12 + (m - 1) + delta;
  return `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`;
};

// Mes más cercano anterior a `mesId` dentro de `lista` ('' si no hay)
export const closestPrev = (mesId, lista) => [...lista].filter(m => m < mesId).sort().pop() || '';

export const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

export const sumAmounts = (items) => round2(items.reduce((s, t) => s + (Number(t.amount) || 0), 0));

export const formatMoney = (amount) =>
  new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD' }).format(amount ?? 0);

const parseYMD = (dateString) => {
  const [year, month, day] = dateString.split('T')[0].split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const formatDate = (dateString) =>
  dateString ? parseYMD(dateString).toLocaleDateString('es-SV', { month: 'short', day: 'numeric', year: 'numeric' }) : '';

export const formatDateLong = (dateString) =>
  dateString ? parseYMD(dateString).toLocaleDateString('es-SV', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

// Último día del mes 'YYYY-MM' como 'YYYY-MM-DD'
export const ultimoDiaMes = (mesId) => {
  const [y, m] = mesId.split('-').map(Number);
  return `${mesId}-${pad(new Date(y, m, 0).getDate())}`;
};

// Quincena a la que pertenece una fecha 'YYYY-MM-DD' (1 hasta el día 15, luego 2)
export const quincenaDeFecha = (ymd) => (Number(ymd.slice(8, 10)) <= 15 ? 1 : 2);
