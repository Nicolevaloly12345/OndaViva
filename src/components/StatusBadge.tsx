import React from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { EstadoRelevo } from '../types/bitacora';

/** Propiedades de la insignia de estado de cobertura */
interface StatusBadgeProps {
  estado: EstadoRelevo;
  detallado?: boolean;
}

/**
 * Indicador de estado accesible (color + icono + etiqueta de texto explícita).
 */
export const StatusBadge: React.FC<StatusBadgeProps> = ({ estado, detallado = false }) => {
  // Estado resuelto: ya hay reemplazo confirmado para cubrir el programa
  if (estado === 'Cubierto') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-900 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
        <span>Cubierto</span>
      </span>
    );
  }

  // Estado abierto: aún falta asignar presentador de relevo
  if (estado === 'Pendiente') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 whitespace-nowrap shrink-0">
        <Clock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
        <span>{detallado ? 'Pendiente · aún sin relevo' : 'Pendiente'}</span>
      </span>
    );
  }

  // Estado crítico: la franja quedó sin cubrir y no salió al aire

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-600 bg-orange-600 px-2.5 py-1 text-xs font-semibold text-white whitespace-nowrap shrink-0">
      <AlertCircle className="h-3.5 w-3.5 text-white" aria-hidden="true" />
      <span>{detallado ? 'Sin cubrir · no salió al aire' : 'Sin cubrir'}</span>
    </span>
  );
};
