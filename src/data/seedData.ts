import { Presentador, Programa, Relevo } from '../types/bitacora';
import {
  addDaysISO,
  getHoyYMananaISO,
  getSemanaRango,
  parseISODateLocal,
  programaEmiteEnDia,
} from '../utils/dateUtils';
import { obtenerTitularesProgramaEnDia } from '../utils/relevoLogic';

/**
 * Catálogo inicial con los 34 presentadores titulares de Onda Viva
 * (incluyendo a Laura Gómez y Andrés Pinto mencionados en las bases del reto).
 */
export const PRESENTADORES_INICIALES: Presentador[] = [
  { id: 'p-01', nombre: 'Laura Gómez', numeroIdentificacion: '1014285931', especialidad: 'Mañanas y cultura', activo: true },
  { id: 'p-02', nombre: 'Andrés Pinto', numeroIdentificacion: '1020743812', especialidad: 'Actualidad y entrevistas', activo: true },
  { id: 'p-03', nombre: 'Camila Duarte', numeroIdentificacion: '1032481920', especialidad: 'Música urbana', activo: true },
  { id: 'p-04', nombre: 'Mateo Salcedo', numeroIdentificacion: '1018492034', especialidad: 'Deportes y debate', activo: true },
  { id: 'p-05', nombre: 'Valentina Ríos', numeroIdentificacion: '1026583917', especialidad: 'Indie y pop alternativo', activo: true },
  { id: 'p-06', nombre: 'Santiago Mora', numeroIdentificacion: '1019374825', especialidad: 'Tecnología y videojuegos', activo: true },
  { id: 'p-07', nombre: 'Sofía Castro', numeroIdentificacion: '1031649208', especialidad: 'Magazine juvenil', activo: true },
  { id: 'p-08', nombre: 'Julián Vargas', numeroIdentificacion: '1015829346', especialidad: 'Rock y clásicos', activo: true },
  { id: 'p-09', nombre: 'Mariana León', numeroIdentificacion: '1023910472', especialidad: 'Cine y series', activo: true },
  { id: 'p-10', nombre: 'Daniel Herrera', numeroIdentificacion: '1034758291', especialidad: 'Podcast y crónica', activo: true },
  { id: 'p-11', nombre: 'Lucía Mendoza', numeroIdentificacion: '1016294850', especialidad: 'Tendencias y redes', activo: true },
  { id: 'p-12', nombre: 'Tomás Navarro', numeroIdentificacion: '1028471935', especialidad: 'Electrónica y mezclas', activo: true },
  { id: 'p-13', nombre: 'Isabella Cruz', numeroIdentificacion: '1030592847', especialidad: 'Literatura y campus', activo: true },
  { id: 'p-14', nombre: 'Nicolás Paredes', numeroIdentificacion: '1017382941', especialidad: 'Humor y entretenimiento', activo: true },
  { id: 'p-15', nombre: 'Gabriela Ortiz', numeroIdentificacion: '1024859302', especialidad: 'Medioambiente y ciudad', activo: true },
  { id: 'p-16', nombre: 'Sebastián Rojas', numeroIdentificacion: '1036194827', especialidad: 'Fútbol y polideportivo', activo: true },
  { id: 'p-17', nombre: 'Paula Cárdenas', numeroIdentificacion: '1013948275', especialidad: 'Latina y tropical', activo: true },
  { id: 'p-18', nombre: 'Emilio Suárez', numeroIdentificacion: '1029384716', especialidad: 'Jazz, soul y acústico', activo: true },
  { id: 'p-19', nombre: 'Antonia Silva', numeroIdentificacion: '1035829104', especialidad: 'Ciencia y curiosidades', activo: true },
  { id: 'p-20', nombre: 'Felipe Lozano', numeroIdentificacion: '1012847392', especialidad: 'Entrevistas de autor', activo: true },
  { id: 'p-21', nombre: 'Valeria Peña', numeroIdentificacion: '1021938475', especialidad: 'Arte y diseño local', activo: true },
  { id: 'p-22', nombre: 'Samuel Acosta', numeroIdentificacion: '1037482910', especialidad: 'Hip-hop y freestyle', activo: true },
  { id: 'p-23', nombre: 'Sara Quintero', numeroIdentificacion: '1011928374', especialidad: 'Bienestar y vida estudiantil', activo: true },
  { id: 'p-24', nombre: 'Martín Arias', numeroIdentificacion: '1025748391', especialidad: 'Noticias breves', activo: true },
  { id: 'p-25', nombre: 'Juliana Mejía', numeroIdentificacion: '1033829471', especialidad: 'Eventos y agenda cultural', activo: true },
  { id: 'p-26', nombre: 'Simón Delgado', numeroIdentificacion: '1010839274', especialidad: 'Gaming y eSports', activo: true },
  { id: 'p-27', nombre: 'Manuela Torres', numeroIdentificacion: '1022948173', especialidad: 'Voces femeninas', activo: true },
  { id: 'p-28', nombre: 'Esteban Gil', numeroIdentificacion: '1038192745', especialidad: 'Sesiones en vivo', activo: true },
  { id: 'p-29', nombre: 'Catalina Vélez', numeroIdentificacion: '1016829304', especialidad: 'Educación y orientación', activo: true },
  { id: 'p-30', nombre: 'Diego Ramírez', numeroIdentificacion: '1027391846', especialidad: 'Reggae y fusiones', activo: true },
  { id: 'p-31', nombre: 'Renata Franco', numeroIdentificacion: '1039482715', especialidad: 'Moda y cultura pop', activo: true },
  { id: 'p-32', nombre: 'Alejandro Niño', numeroIdentificacion: '1019482736', especialidad: 'Reportaje urbano', activo: true },
  { id: 'p-33', nombre: 'Elena Buitrago', numeroIdentificacion: '1028394751', especialidad: 'Bandas emergentes', activo: true },
  { id: 'p-34', nombre: 'Joaquín Prieto', numeroIdentificacion: '1031928475', especialidad: 'Cierre nocturno', activo: true },
];

/**
 * Parrilla oficial de 12 programas (individuales y en pareja) donde participan
 * los 34 presentadores titulares (p-01 a p-34), cubriendo el 100 % del horario
 * tradicional sin espacios en blanco:
 * Lunes a viernes de 7:00 a. m. a 5:00 p. m. y sábados de 7:00 a. m. a 12:00 p. m.
 */
export const PROGRAMAS_INICIALES: Programa[] = [
  {
    id: 'prog-01',
    nombre: 'Despierta Onda',
    horaInicio: '07:00',
    horaFin: '08:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-01',
    titularSecundarioId: 'p-02',
    titularAlternoId: 'p-11',
    titularAlternoSecundarioId: 'p-12',
  },
  {
    id: 'prog-02',
    nombre: 'Campus al Día',
    horaInicio: '08:00',
    horaFin: '09:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-03',
    titularSecundarioId: 'p-14',
    titularAlternoId: 'p-13',
    titularAlternoSecundarioId: 'p-24',
  },
  {
    id: 'prog-03',
    nombre: 'Latido Urbano',
    horaInicio: '09:00',
    horaFin: '10:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-04',
    titularSecundarioId: 'p-05',
  },
  {
    id: 'prog-04',
    nombre: 'Marcador Juvenil',
    horaInicio: '10:00',
    horaFin: '11:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-06',
    titularSecundarioId: 'p-16',
    titularAlternoId: 'p-26',
    titularAlternoSecundarioId: 'p-30',
  },
  {
    id: 'prog-05',
    nombre: 'Frecuencia Indie',
    horaInicio: '11:00',
    horaFin: '12:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-07',
    titularAlternoId: 'p-15',
  },
  {
    id: 'prog-06',
    nombre: 'Código Abierto',
    horaInicio: '12:00',
    horaFin: '13:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-08',
    titularSecundarioId: 'p-09',
    titularAlternoId: 'p-20',
    titularAlternoSecundarioId: 'p-19',
  },
  {
    id: 'prog-07',
    nombre: 'Tarde en Onda',
    horaInicio: '13:00',
    horaFin: '14:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-10',
    titularAlternoId: 'p-31',
  },
  {
    id: 'prog-08',
    nombre: 'Distorsión Clásica',
    horaInicio: '14:00',
    horaFin: '15:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-18',
    titularSecundarioId: 'p-28',
    titularAlternoId: 'p-33',
  },
  {
    id: 'prog-09',
    nombre: 'Plano Secuencia',
    horaInicio: '15:00',
    horaFin: '16:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-21',
    titularAlternoId: 'p-29',
  },
  {
    id: 'prog-10',
    nombre: 'Crónica y Podcast',
    horaInicio: '16:00',
    horaFin: '17:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-17',
    titularSecundarioId: 'p-22',
    titularAlternoId: 'p-27',
    titularAlternoSecundarioId: 'p-34',
  },
  {
    id: 'prog-11',
    nombre: 'Despertar Sabatino',
    horaInicio: '07:00',
    horaFin: '09:00',
    dias: 'Sábados',
    titularDefaultId: 'p-23',
    titularSecundarioId: 'p-25',
  },
  {
    id: 'prog-12',
    nombre: 'Agenda y Fin de Semana',
    horaInicio: '09:00',
    horaFin: '12:00',
    dias: 'Sábados',
    titularDefaultId: 'p-32',
  },
];

/** Si una fecha cae en domingo (día sin emisión), la ajusta al día hábil anterior o siguiente */
function asegurarDiaHabil(isoDate: string, direccion: 1 | -1 = -1): string {
  const d = parseISODateLocal(isoDate);
  if (d.getDay() === 0) {
    return addDaysISO(d, direccion);
  }
  return isoDate;
}

/** Busca el programa y titular activo en una fecha y hora determinadas para armar relevos semilla */
function buscarProgramaDelDia(isoDate: string, horaObjetivo: string): {
  programa: Programa;
  titularId: string;
  titularNombre: string;
} {
  const dow = parseISODateLocal(isoDate).getDay();
  const progsDia = PROGRAMAS_INICIALES.filter((p) => programaEmiteEnDia(p.dias, dow));
  const prog =
    progsDia.find((p) => p.horaInicio === horaObjetivo) ||
    progsDia[0] ||
    PROGRAMAS_INICIALES[0];
  const titularesDia = obtenerTitularesProgramaEnDia(prog, dow);
  const titularId = titularesDia[0] || prog.titularDefaultId;
  const titular = PRESENTADORES_INICIALES.find((p) => p.id === titularId);
  return {
    programa: prog,
    titularId,
    titularNombre: titular?.nombre || 'Presentador titular',
  };
}

/**
 * Genera datos de ejemplo realistas relativos a la fecha actual dentro del horario tradicional
 * (Lunes a viernes 7:00 a. m. - 5:00 p. m., Sábados 7:00 a. m. - 12:00 p. m.)
 * incluyendo programas en pareja y el catálogo codificado de motivos de ausencia.
 */
export function generarRelevosEjemplo(): Relevo[] {
  const base = new Date();
  const { hoy, manana } = getHoyYMananaISO();
  const fechaHoyHabil = asegurarDiaHabil(hoy, 1);
  const fechaMananaHabil = asegurarDiaHabil(manana, 1);
  const { lunes } = getSemanaRango(hoy);
  const lunesDate = parseISODateLocal(lunes);
  const diaSemana1 = lunes;
  const diaSemana2 = addDaysISO(lunesDate, 1);
  const diaSemana3 = addDaysISO(lunesDate, 2);
  const diaSemana4 = addDaysISO(lunesDate, 3);
  const sabadoSemanaActual = addDaysISO(lunesDate, 5);
  const sabadoAnterior = addDaysISO(lunesDate, -2);

  const slotManana = buscarProgramaDelDia(fechaMananaHabil, '09:00');
  const slotHoy = buscarProgramaDelDia(fechaHoyHabil, '11:00');

  return [
    {
      id: 'rel-01',
      fecha: fechaMananaHabil,
      programaId: slotManana.programa.id,
      programaNombre: slotManana.programa.nombre,
      horaInicio: slotManana.programa.horaInicio,
      horaFin: slotManana.programa.horaFin,
      titularId: slotManana.titularId,
      titularNombre: slotManana.titularNombre,
      relevoId: '',
      relevoNombre: '',
      motivo: 'Cita médica / Terapia vocal',
      motivoCodigo: 'CIT-M',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Pendiente',
      observaciones: 'Confirmó cita odontológica con constancia adjunta; se busca pareja de reemplazo.',
      creadoEn: new Date(base.getTime() - 1000 * 60 * 90).toISOString(),
    },
    {
      id: 'rel-02',
      fecha: fechaHoyHabil,
      programaId: slotHoy.programa.id,
      programaNombre: slotHoy.programa.nombre,
      horaInicio: slotHoy.programa.horaInicio,
      horaFin: slotHoy.programa.horaFin,
      titularId: slotHoy.titularId,
      titularNombre: slotHoy.titularNombre,
      relevoId: '',
      relevoNombre: '',
      motivo: 'Afección vocal / Disfonía',
      motivoCodigo: 'INC-V',
      estadoSoporte: 'Pendiente',
      tipoRemuneracion: 'Pendiente',
      estado: 'Pendiente',
      observaciones: 'Avisó hace 40 minutos por afonía; pendiente entregar soporte médico.',
      creadoEn: new Date(base.getTime() - 1000 * 60 * 40).toISOString(),
    },
    {
      id: 'rel-03',
      fecha: diaSemana1,
      programaId: 'prog-01',
      programaNombre: 'Despierta Onda',
      horaInicio: '07:00',
      horaFin: '08:00',
      titularId: 'p-01',
      titularNombre: 'Laura Gómez',
      relevoId: 'p-07',
      relevoNombre: 'Sofía Castro',
      motivo: 'Incapacidad médica general',
      motivoCodigo: 'INC-G',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones:
        'Programa en pareja con Andrés Pinto: Laura presentó incapacidad y Sofía cubrió para hacer pareja con Andrés.',
      creadoEn: new Date(base.getTime() - 1000 * 60 * 300).toISOString(),
    },
    {
      id: 'rel-04',
      fecha: diaSemana2,
      programaId: 'prog-05',
      programaNombre: 'Frecuencia Indie',
      horaInicio: '11:00',
      horaFin: '12:00',
      titularId: 'p-15',
      titularNombre: 'Gabriela Ortiz',
      relevoId: 'p-02',
      relevoNombre: 'Andrés Pinto',
      motivo: 'Permiso personal autorizado',
      motivoCodigo: 'PER-P',
      estadoSoporte: 'No',
      tipoRemuneracion: 'No remunerado',
      estado: 'Cubierto',
      observaciones: 'Diligencia personal autorizada sin pago; primer relevo semanal de Andrés.',
      creadoEn: new Date(base.getTime() - 1000 * 60 * 240).toISOString(),
    },
    {
      id: 'rel-05',
      fecha: diaSemana3,
      programaId: 'prog-06',
      programaNombre: 'Código Abierto',
      horaInicio: '12:00',
      horaFin: '13:00',
      titularId: 'p-08',
      titularNombre: 'Julián Vargas',
      relevoId: 'p-02',
      relevoNombre: 'Andrés Pinto',
      motivo: 'Falla de transporte / Orden público',
      motivoCodigo: 'NOV-T',
      estadoSoporte: 'Pendiente',
      tipoRemuneracion: 'Pendiente',
      estado: 'Cubierto',
      observaciones:
        'Bloqueo vial: Andrés cubrió para hacer pareja con Mariana León (segundo relevo semanal de Andrés).',
      creadoEn: new Date(base.getTime() - 1000 * 60 * 180).toISOString(),
    },
    {
      id: 'rel-06',
      fecha: diaSemana4,
      programaId: 'prog-07',
      programaNombre: 'Tarde en Onda',
      horaInicio: '13:00',
      horaFin: '14:00',
      titularId: 'p-31',
      titularNombre: 'Renata Franco',
      relevoId: 'p-02',
      relevoNombre: 'Andrés Pinto',
      motivo: 'Transmisión remota / Evento',
      motivoCodigo: 'REM-E',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones:
        'Cobertura externa de Renata; tercer relevo semanal de Andrés (pasa a descanso 3/3).',
      creadoEn: new Date(base.getTime() - 86400000).toISOString(),
    },
    {
      id: 'rel-07',
      fecha: addDaysISO(lunesDate, -4), // Jueves anterior
      programaId: 'prog-04',
      programaNombre: 'Marcador Juvenil',
      horaInicio: '10:00',
      horaFin: '11:00',
      titularId: 'p-26',
      titularNombre: 'Simón Delgado',
      relevoId: 'p-16',
      relevoNombre: 'Sebastián Rojas',
      motivo: 'Turno pregrabado autorizado',
      motivoCodigo: 'PRG-A',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Simón dejó segmento grabado y Sebastián acompañó en pareja a Diego Ramírez.',
      creadoEn: new Date(base.getTime() - 86400000 * 2).toISOString(),
    },
    {
      id: 'rel-08',
      fecha: addDaysISO(lunesDate, -7), // Lunes anterior
      programaId: 'prog-09',
      programaNombre: 'Plano Secuencia',
      horaInicio: '15:00',
      horaFin: '16:00',
      titularId: 'p-21',
      titularNombre: 'Valeria Peña',
      relevoId: '',
      relevoNombre: '',
      motivo: 'Calamidad doméstica',
      motivoCodigo: 'CAL-D',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Sin cubrir',
      observaciones: 'Calamidad doméstica con soporte entregado; salió lista musical automática.',
      creadoEn: new Date(base.getTime() - 86400000 * 3).toISOString(),
    },
    {
      id: 'rel-09',
      fecha: addDaysISO(lunesDate, -6), // Martes anterior
      programaId: 'prog-02',
      programaNombre: 'Campus al Día',
      horaInicio: '08:00',
      horaFin: '09:00',
      titularId: 'p-24',
      titularNombre: 'Martín Arias',
      relevoId: 'p-10',
      relevoNombre: 'Daniel Herrera',
      motivo: 'Ausencia no justificada',
      motivoCodigo: 'AUS-NJ',
      estadoSoporte: 'No',
      tipoRemuneracion: 'No remunerado',
      estado: 'Cubierto',
      observaciones: 'No reportó novedad antes del aire; Daniel hizo pareja con Isabella Cruz.',
      creadoEn: new Date(base.getTime() - 86400000 * 5).toISOString(),
    },
    {
      id: 'rel-10',
      fecha: sabadoSemanaActual > hoy ? sabadoAnterior : sabadoSemanaActual,
      programaId: 'prog-11',
      programaNombre: 'Despertar Sabatino',
      horaInicio: '07:00',
      horaFin: '09:00',
      titularId: 'p-23',
      titularNombre: 'Sara Quintero',
      relevoId: 'p-11',
      relevoNombre: 'Lucía Mendoza',
      motivo: 'Vacaciones / Descanso compensatorio',
      motivoCodigo: 'VAC',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Compensatorio aprobado; Lucía acompañó en pareja a Juliana Mejía.',
      creadoEn: new Date(base.getTime() - 86400000 * 7).toISOString(),
    },
    {
      id: 'rel-11',
      fecha: addDaysISO(lunesDate, -12), // Miércoles antepasado
      programaId: 'prog-01',
      programaNombre: 'Despierta Onda',
      horaInicio: '07:00',
      horaFin: '08:00',
      titularId: 'p-01',
      titularNombre: 'Laura Gómez',
      relevoId: 'p-11',
      relevoNombre: 'Lucía Mendoza',
      motivo: 'Cita médica / Terapia vocal',
      motivoCodigo: 'CIT-M',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Terapia de fonoaudiología con constancia médica; Lucía hizo pareja con Andrés.',
      creadoEn: new Date(base.getTime() - 86400000 * 10).toISOString(),
    },
    {
      id: 'rel-12',
      fecha: addDaysISO(lunesDate, -14), // Lunes antepasado
      programaId: 'prog-03',
      programaNombre: 'Latido Urbano',
      horaInicio: '09:00',
      horaFin: '10:00',
      titularId: 'p-04',
      titularNombre: 'Mateo Salcedo',
      relevoId: 'p-22',
      relevoNombre: 'Samuel Acosta',
      motivo: 'Licencia de luto',
      motivoCodigo: 'LIC-L',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Licencia legal con soporte; Samuel acompañó en pareja a Valentina Ríos.',
      creadoEn: new Date(base.getTime() - 86400000 * 13).toISOString(),
    },
  ];
}
