import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

/** Propiedades del diálogo reutilizable de confirmación para acciones sensibles */
interface ConfirmModalProps {
  abierto: boolean;
  titulo: string;
  mensaje: string;
  textoConfirmar: string;
  textoCancelar?: string;
  variante?: 'peligro' | 'advertencia' | 'primario';
  onConfirmar: () => void;
  onCancelar: () => void;
}

/**
 * Modal de confirmación accesible con variantes visuales según el nivel de riesgo.
 */
export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  abierto,
  titulo,
  mensaje,
  textoConfirmar,
  textoCancelar = 'Cancelar',
  variante = 'peligro',
  onConfirmar,
  onCancelar,
}) => {
  if (!abierto) return null;

  // Define el color del botón principal según la severidad de la acción
  const btnClasses =
    variante === 'peligro'
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : variante === 'advertencia'
      ? 'bg-amber-600 hover:bg-amber-700 text-white'
      : 'bg-slate-900 hover:bg-slate-800 text-white';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                variante === 'peligro'
                  ? 'bg-red-50 text-red-600'
                  : variante === 'advertencia'
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 id="confirm-modal-title" className="text-lg font-bold text-slate-900">
              {titulo}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancelar}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar confirmación"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">{mensaje}</p>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancelar}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            {textoCancelar}
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            className={`min-h-[42px] rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${btnClasses}`}
          >
            {textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
};
