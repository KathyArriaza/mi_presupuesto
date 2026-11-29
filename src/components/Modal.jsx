import React, { useEffect } from 'react';
import { X } from 'lucide-react';

// Contenedor común de los diálogos: cierra con Escape o tocando el fondo.
export default function Modal({ title, subtitle, onClose, children, size = 'max-w-md' }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" className={`bg-card rounded-t-2xl sm:rounded-2xl shadow-xl w-full ${size} overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh]`}>
        <div className="flex justify-between items-start gap-3 p-5 border-b border-slate-100 shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">{title}</h3>
            {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:bg-slate-100 p-1.5 rounded-lg shrink-0" aria-label="Cerrar"><X className="w-5 h-5" /></button>
        </div>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
