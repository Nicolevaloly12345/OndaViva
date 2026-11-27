/**
 * Definición de tipos e interfaces principales para la Bitácora de Relevos de Onda Viva.
 * Centraliza los modelos de datos usados entre la interfaz, las validaciones y Firestore.
 */

/** Estados posibles de un registro de relevo */
export type EstadoRelevo = 'Pendiente' | 'Cubierto' | 'Sin cubrir';

/**
 * Catálogo oficial de tipos de permiso o novedad que justifican un relevo.
 * Se excluye la palabra genérica "Permiso" porque cada opción representa un tipo específico.
 */
export const MOTIVOS_PERMISO = [
  'Enfermedad',
  'Cita médica',
  'Calamidad',
  'Licencia o luto',
  'Comisión de emisora',
  'Capacitación / Evento',
  'Diligencia personal',
  'Estudio / Académico',
  'Viaje / Asunto familiar',
  'Vacaciones / Descanso',
  'Otro',
] as const;

export type MotivoRelevo = (typeof MOTIVOS_PERMISO)[number];

/** Clasificación salarial del permiso para evaluación de nómina en Recursos Humanos */
export type TipoRemuneracion = 'Remunerado' | 'No remunerado';

/** Granularidad disponible para los informes y gráficas */
export type PeriodoReporte = 'diario' | 'semanal' | 'mensual' | 'anual';

/** Presentador o integrante del equipo radial */
export interface Presentador {
  id: string;
  nombre: string;
  especialidad: string;
  activo: boolean;
}

/** Programa fijo de la parrilla semanal de Onda Viva */
export interface Programa {
  id: string;
  nombre: string;
  horaInicio: string; // Formato HH:mm (24h)
  horaFin: string;    // Formato HH:mm (24h)
  dias: string;       // Ej: "Lunes a viernes" o "Sábados"
  titularDefaultId: string;
}

/** Entrada del historial de auditoría por cada cambio en una ficha */
export interface CambioHistorialRelevo {
  id: string;
  fechaHora: string; // Timestamp ISO
  usuario: string;
  accion: 'Creado' | 'Editado' | 'Estado cambiado';
  detalle: string;
}

/** Ficha completa de un relevo con sus 8 datos principales + nómina y auditoría */
export interface Relevo {
  id: string;
  fecha: string;         // Formato YYYY-MM-DD
  programaId: string;    // Referencia al catálogo o 'custom'
  programaNombre: string;
  horaInicio: string;    // HH:mm
  horaFin: string;       // HH:mm
  titularId: string;
  titularNombre: string;
  relevoId: string;      // Vacío cuando estado es 'Pendiente' o 'Sin cubrir'
  relevoNombre: string;
  motivo: MotivoRelevo;
  tipoRemuneracion?: TipoRemuneracion; // Remunerado (pago normal) o No remunerado (evaluar descuento)
  estado: EstadoRelevo;
  observaciones: string;
  creadoEn: string;      // Timestamp ISO
  creadoPor?: string;
  actualizadoPor?: string;
  actualizadoEn?: string;
  historial?: CambioHistorialRelevo[];
}

/** Filtros activos en la vista de Bitácora */
export interface FiltrosBitacora {
  busqueda: string;
  presentadorId: string;
  programaId: string;
  estado: 'Todos' | EstadoRelevo;
  fechaDesde: string;
  fechaHasta: string;
}

/** Conflicto detectado cuando un presentador tiene dos relevos solapados el mismo día */
export interface ChoqueHorario {
  id: string;
  presentadorId: string;
  presentadorNombre: string;
  fecha: string;
  relevoA: Relevo;
  relevoB: Relevo;
}

/** Contadores acumulados y saldo de equidad por presentador */
export interface EstadisticaPresentador {
  presentador: Presentador;
  relevosHechos: number;
  horasCubiertas: number;
  vecesRelevado: number;
  relevosSemanaActual: number;
  saldoEquidad: number; // relevosHechos - vecesRelevado
}

/** Candidato sugerido automáticamente para cubrir un turno disponible */
export interface SugerenciaRelevo {
  presentador: Presentador;
  relevosSemana: number;
  saldoEquidad: number;
  horasTotales: number;
  tieneProgramaHabitualEnFranja: boolean;
  razon: string;
}

/** Estructura de archivo JSON para copias de seguridad y restauración */
export interface BackupData {
  version: number;
  app: string;
  exportedAt: string;
  presentadores: Presentador[];
  programas: Programa[];
  relevos: Relevo[];
}
