/**
 * Definición de tipos e interfaces principales para la Bitácora de Relevos de Onda Viva.
 * Centraliza los modelos de datos usados entre la interfaz, las validaciones y Firestore.
 */

/** Estados posibles de un registro de relevo */
export type EstadoRelevo = 'Pendiente' | 'Cubierto' | 'Sin cubrir';

/** Estado del soporte físico/digital del titular que define el pago en nómina */
export type EstadoSoporte = 'Si' | 'No' | 'Pendiente';

/** Categorías para agrupar y desplegar ordenadamente los motivos de ausencia */
export type CategoriaMotivoAusencia =
  | 'Salud y atención médica'
  | 'Operación y programación'
  | 'Licencias y calamidad'
  | 'Permisos, transporte y novedades';

/** Lista descriptiva de categorías usada en el acordeón del selector de motivos */
export const CATEGORIAS_MOTIVOS_AUSENCIA: {
  id: CategoriaMotivoAusencia;
  descripcion: string;
}[] = [
  {
    id: 'Salud y atención médica',
    descripcion: 'Voz, incapacidades médicas y consultas',
  },
  {
    id: 'Operación y programación',
    descripcion: 'Transmisiones remotas y turnos pregrabados',
  },
  {
    id: 'Licencias y calamidad',
    descripcion: 'Calamidad doméstica, luto y maternidad/paternidad',
  },
  {
    id: 'Permisos, transporte y novedades',
    descripcion: 'Permisos personales, transporte, descansos y ausencias',
  },
];

/** Elemento del catálogo (oficial o personalizado) de motivos de ausencia en cabina */
export interface CatalogoMotivoAusencia {
  id?: string;
  codigo: string;
  motivo: MotivoRelevo;
  categoria: CategoriaMotivoAusencia;
  cuandoUsarlo: string;
  soportePorDefecto: EstadoSoporte;
  esPersonalizado?: boolean;
}

/** Motivo de ausencia personalizado creado por la coordinación y guardado en la nube */
export interface MotivoPersonalizado extends CatalogoMotivoAusencia {
  id: string;
  esPersonalizado: true;
}

/**
 * Catálogo oficial de motivos de ausencia para la bitácora de Onda Viva.
 * Incluye categoría, código operativo, nombre en bitácora y criterio de uso para coordinación.
 */
export const CATALOGO_MOTIVOS_AUSENCIA = [
  {
    codigo: 'INC-V',
    motivo: 'Afección vocal / Disfonía',
    categoria: 'Salud y atención médica',
    cuandoUsarlo:
      'Laringitis, faringitis o fatiga vocal que impide hablar al aire (con o sin incapacidad general).',
    soportePorDefecto: 'Pendiente',
  },
  {
    codigo: 'INC-G',
    motivo: 'Incapacidad médica general',
    categoria: 'Salud y atención médica',
    cuandoUsarlo:
      'Enfermedad común o accidente que impide asistir a la emisora.',
    soportePorDefecto: 'Pendiente',
  },
  {
    codigo: 'CIT-M',
    motivo: 'Cita médica / Terapia vocal',
    categoria: 'Salud y atención médica',
    cuandoUsarlo:
      'Ausencia parcial o total por consulta médica, odontológica o fonoaudiología.',
    soportePorDefecto: 'Pendiente',
  },
  {
    codigo: 'REM-E',
    motivo: 'Transmisión remota / Evento',
    categoria: 'Operación y programación',
    cuandoUsarlo:
      'El locutor no está en cabina porque transmite desde la calle, un concierto o evento comercial.',
    soportePorDefecto: 'Si',
  },
  {
    codigo: 'PRG-A',
    motivo: 'Turno pregrabado autorizado',
    categoria: 'Operación y programación',
    cuandoUsarlo:
      'El locutor no asiste en vivo porque dejó su franja grabada y editada previamente.',
    soportePorDefecto: 'Si',
  },
  {
    codigo: 'CAL-D',
    motivo: 'Calamidad doméstica',
    categoria: 'Licencias y calamidad',
    cuandoUsarlo:
      'Emergencia familiar grave o daño urgente en el hogar.',
    soportePorDefecto: 'Pendiente',
  },
  {
    codigo: 'LIC-L',
    motivo: 'Licencia de luto',
    categoria: 'Licencias y calamidad',
    cuandoUsarlo: 'Ausencia legal por fallecimiento de un familiar.',
    soportePorDefecto: 'Pendiente',
  },
  {
    codigo: 'LIC-MP',
    motivo: 'Licencia maternidad / paternidad',
    categoria: 'Licencias y calamidad',
    cuandoUsarlo: 'Ausencia programada por nacimiento o adopción.',
    soportePorDefecto: 'Pendiente',
  },
  {
    codigo: 'PER-P',
    motivo: 'Permiso personal autorizado',
    categoria: 'Permisos, transporte y novedades',
    cuandoUsarlo:
      'Diligencias personales o compromisos comerciales externos aprobados por dirección.',
    soportePorDefecto: 'No',
  },
  {
    codigo: 'NOV-T',
    motivo: 'Falla de transporte / Orden público',
    categoria: 'Permisos, transporte y novedades',
    cuandoUsarlo:
      'Retraso o imposibilidad de llegar a cabina por tráfico extremo, clima o bloqueos.',
    soportePorDefecto: 'Pendiente',
  },
  {
    codigo: 'AUS-NJ',
    motivo: 'Ausencia no justificada',
    categoria: 'Permisos, transporte y novedades',
    cuandoUsarlo:
      'El locutor no llega a su turno al aire y no reporta novedad a tiempo.',
    soportePorDefecto: 'No',
  },
  {
    codigo: 'VAC',
    motivo: 'Vacaciones / Descanso compensatorio',
    categoria: 'Permisos, transporte y novedades',
    cuandoUsarlo:
      'Periodo de descanso programado o compensación por turnos festivos.',
    soportePorDefecto: 'Si',
  },
] as const;

/** Lista ordenada de los nombres oficiales de motivos de ausencia */
export const MOTIVOS_AUSENCIA = [
  'Afección vocal / Disfonía',
  'Incapacidad médica general',
  'Cita médica / Terapia vocal',
  'Transmisión remota / Evento',
  'Turno pregrabado autorizado',
  'Calamidad doméstica',
  'Licencia de luto',
  'Licencia maternidad / paternidad',
  'Permiso personal autorizado',
  'Falla de transporte / Orden público',
  'Ausencia no justificada',
  'Vacaciones / Descanso compensatorio',
] as const;

/** Alias mantenido para compatibilidad interna */
export const MOTIVOS_PERMISO = MOTIVOS_AUSENCIA;

/** Nombre literal de cualquiera de los 12 motivos oficiales */
export type MotivoOficial = (typeof MOTIVOS_AUSENCIA)[number];
/** Motivo oficial o código personalizado creado por la coordinación */
export type MotivoRelevo = MotivoOficial | (string & {});

/** Clasificación salarial derivada del soporte para evaluación de nómina en RR. HH. */
export type TipoRemuneracion = 'Remunerado' | 'No remunerado' | 'Pendiente';

/** Granularidad disponible para los informes y gráficas */
export type PeriodoReporte = 'diario' | 'semanal' | 'mensual' | 'anual';

/** Presentador o integrante del equipo radial */
export interface Presentador {
  id: string;
  nombre: string;
  numeroIdentificacion?: string;
  especialidad: string;
  activo: boolean;
}

/** Programa fijo de la parrilla semanal de Onda Viva (individual o en pareja) */
export interface Programa {
  id: string;
  nombre: string;
  horaInicio: string; // Formato HH:mm (24h)
  horaFin: string;    // Formato HH:mm (24h)
  dias: string;       // Ej: "Lunes a viernes" o "Sábados"
  titularDefaultId: string;
  titularSecundarioId?: string;          // Pareja habitual en cabina (opcional)
  titularAlternoId?: string;             // Titular para martes y jueves si rota equipo (opcional)
  titularAlternoSecundarioId?: string;   // Pareja del titular alterno en martes y jueves (opcional)
}

/** Entrada del historial de auditoría por cada cambio en una ficha */
export interface CambioHistorialRelevo {
  id: string;
  fechaHora: string; // Timestamp ISO
  usuario: string;
  accion: 'Creado' | 'Editado' | 'Estado cambiado';
  detalle: string;
}

/** Ficha completa de un relevo con sus 8 datos principales + soporte/nómina y auditoría */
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
  motivoCodigo?: string; // Código operativo (ej. INC-V o código personalizado)
  estadoSoporte?: EstadoSoporte;        // Si (se paga), No (no se paga), Pendiente (por verificar)
  tipoRemuneracion?: TipoRemuneracion;  // Sincronizado con estadoSoporte para RR. HH.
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
  motivosPersonalizados?: MotivoPersonalizado[];
}
