import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { formatMoney } from '../lib/utils';

// Aviso al crear o editar un gasto: si con ese límite los gastos de la 2ª quincena pasan su
// salario, lo que falta sale de lo que sobre de la 1ª, así que la 1ª tiene un tope.
// `plan` viene de planQuincenas (sin contar «Otros»).
export default function AvisoPlan({ plan, quincena }) {
  const { P1, s1, faltante, tope1, corto } = plan;
  let tono = 'alerta', texto = null;
  if (quincena === 1 && P1 > tope1) {
    tono = 'peligro';
    texto = faltante > 0
      ? `Para cubrir los gastos de la 2ª quincena no puedes gastar más de ${formatMoney(tope1)} en la 1ª. Con este límite llegarías a ${formatMoney(P1)} (te faltarían ${formatMoney(P1 - tope1)}).`
      : `Con este límite la 1ª quincena suma ${formatMoney(P1)} y pasa su salario (${formatMoney(s1)}) por ${formatMoney(P1 - s1)}.`;
  } else if (corto > 0) {
    tono = 'peligro';
    texto = `No alcanza el salario del mes: con este límite faltarían ${formatMoney(corto)} para cubrir todos los gastos.`;
  } else if (faltante > 0) {
    texto = quincena === 2
      ? `La 2ª quincena pasa su salario por ${formatMoney(faltante)}: saldrá de lo que sobre de la 1ª. En la 1ª no puedes gastar más de ${formatMoney(tope1)} (hoy lleva ${formatMoney(P1)}).`
      : `La 2ª quincena necesita ${formatMoney(faltante)} de lo que sobre de esta. En la 1ª no puedes gastar más de ${formatMoney(tope1)}; te quedan ${formatMoney(tope1 - P1)} libres.`;
  }
  if (!texto) return null;
  const Icono = tono === 'peligro' ? AlertTriangle : Info;
  const clase = tono === 'peligro' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-amber-50 text-amber-800 border-amber-200';
  return (
    <p role="status" className={`mt-2 flex items-start gap-2 text-xs rounded-xl border px-3 py-2 ${clase}`}>
      <Icono className="w-4 h-4 shrink-0 mt-px" /> <span>{texto}</span>
    </p>
  );
}
