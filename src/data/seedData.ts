import { Presentador, Programa, Relevo } from '../types/bitacora';
import {
  addDaysISO,
  getHoyYMananaISO,
  getSemanaRango,
  parseISODateLocal,
} from '../utils/dateUtils';

/**
 * Catálogo inicial con los 34 presentadores titulares ficticios de Onda Viva
 * (incluyendo a Laura Gómez y Andrés Pinto mencionados en las bases del reto).
 */
export const PRESENTADORES_INICIALES: Presentador[] = [
  { id: 'p-01', nombre: 'Laura Gómez', especialidad: 'Mañanas y cultura', activo: true },
  { id: 'p-02', nombre: 'Andrés Pinto', especialidad: 'Actualidad y entrevistas', activo: true },
  { id: 'p-03', nombre: 'Camila Duarte', especialidad: 'Música urbana', activo: true },
  { id: 'p-04', nombre: 'Mateo Salcedo', especialidad: 'Deportes y debate', activo: true },
  { id: 'p-05', nombre: 'Valentina Ríos', especialidad: 'Indie y pop alternativo', activo: true },
  { id: 'p-06', nombre: 'Santiago Mora', especialidad: 'Tecnología y videojuegos', activo: true },
  { id: 'p-07', nombre: 'Sofía Castro', especialidad: 'Magazine juvenil', activo: true },
  { id: 'p-08', nombre: 'Julián Vargas', especialidad: 'Rock y clásicos', activo: true },
  { id: 'p-09', nombre: 'Mariana León', especialidad: 'Cine y series', activo: true },
  { id: 'p-10', nombre: 'Daniel Herrera', especialidad: 'Podcast y crónica', activo: true },
  { id: 'p-11', nombre: 'Lucía Mendoza', especialidad: 'Tendencias y redes', activo: true },
  { id: 'p-12', nombre: 'Tomás Navarro', especialidad: 'Electrónica y mezclas', activo: true },
  { id: 'p-13', nombre: 'Isabella Cruz', especialidad: 'Literatura y campus', activo: true },
  { id: 'p-14', nombre: 'Nicolás Paredes', especialidad: 'Humor y entretenimiento', activo: true },
  { id: 'p-15', nombre: 'Gabriela Ortiz', especialidad: 'Medioambiente y ciudad', activo: true },
  { id: 'p-16', nombre: 'Sebastián Rojas', especialidad: 'Fútbol y polideportivo', activo: true },
  { id: 'p-17', nombre: 'Paula Cárdenas', especialidad: 'Latina y tropical', activo: true },
  { id: 'p-18', nombre: 'Emilio Suárez', especialidad: 'Jazz, soul y acústico', activo: true },
  { id: 'p-19', nombre: 'Antonia Silva', especialidad: 'Ciencia y curiosidades', activo: true },
  { id: 'p-20', nombre: 'Felipe Lozano', especialidad: 'Entrevistas de autor', activo: true },
  { id: 'p-21', nombre: 'Valeria Peña', especialidad: 'Arte y diseño local', activo: true },
  { id: 'p-22', nombre: 'Samuel Acosta', especialidad: 'Hip-hop y freestyle', activo: true },
  { id: 'p-23', nombre: 'Sara Quintero', especialidad: 'Bienestar y vida estudiantil', activo: true },
  { id: 'p-24', nombre: 'Martín Arias', especialidad: 'Noticias breves', activo: true },
  { id: 'p-25', nombre: 'Juliana Mejía', especialidad: 'Eventos y agenda cultural', activo: true },
  { id: 'p-26', nombre: 'Simón Delgado', especialidad: 'Gaming y eSports', activo: true },
  { id: 'p-27', nombre: 'Manuela Torres', especialidad: 'Voces femeninas', activo: true },
  { id: 'p-28', nombre: 'Esteban Gil', especialidad: 'Sesiones en vivo', activo: true },
  { id: 'p-29', nombre: 'Catalina Vélez', especialidad: 'Educación y orientación', activo: true },
  { id: 'p-30', nombre: 'Diego Ramírez', especialidad: 'Reggae y fusiones', activo: true },
  { id: 'p-31', nombre: 'Renata Franco', especialidad: 'Moda y cultura pop', activo: true },
  { id: 'p-32', nombre: 'Alejandro Niño', especialidad: 'Reportaje urbano', activo: true },
  { id: 'p-33', nombre: 'Elena Buitrago', especialidad: 'Bandas emergentes', activo: true },
  { id: 'p-34', nombre: 'Joaquín Prieto', especialidad: 'Cierre nocturno', activo: true },
];

/**
 * Programas con franja horaria fija dentro del horario tradicional:
 * Lunes a viernes de 7:00 a. m. a 5:00 p. m. y sábados de 7:00 a. m. a 12:00 m.
 */
export const PROGRAMAS_INICIALES: Programa[] = [
  {
    id: 'prog-01',
    nombre: 'Despierta Onda',
    horaInicio: '07:00',
    horaFin: '08:00',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-01', // Laura Gómez
  },
  {
    id: 'prog-02',
    nombre: 'Campus al Día',
    horaInicio: '08:00',
    horaFin: '09:30',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-02', // Andrés Pinto
  },
  {
    id: 'prog-03',
    nombre: 'Latido Urbano',
    horaInicio: '09:30',
    horaFin: '11:00',
    dias: 'Lunes a sábado',
    titularDefaultId: 'p-03', // Camila Duarte
  },
  {
    id: 'prog-04',
    nombre: 'Marcador Juvenil',
    horaInicio: '11:00',
    horaFin: '12:00',
    dias: 'Lunes a sábado',
    titularDefaultId: 'p-04', // Mateo Salcedo
  },
  {
    id: 'prog-05',
    nombre: 'Frecuencia Indie',
    horaInicio: '12:00',
    horaFin: '13:30',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-05', // Valentina Ríos
  },
  {
    id: 'prog-06',
    nombre: 'Código Abierto',
    horaInicio: '13:30',
    horaFin: '14:30',
    dias: 'Martes y jueves',
    titularDefaultId: 'p-06', // Santiago Mora
  },
  {
    id: 'prog-07',
    nombre: 'Tarde en Onda',
    horaInicio: '14:30',
    horaFin: '15:30',
    dias: 'Lunes a viernes',
    titularDefaultId: 'p-07', // Sofía Castro
  },
  {
    id: 'prog-08',
    nombre: 'Distorsión Clásica',
    horaInicio: '15:30',
    horaFin: '16:30',
    dias: 'Lunes, miércoles y viernes',
    titularDefaultId: 'p-08', // Julián Vargas
  },
  {
    id: 'prog-09',
    nombre: 'Plano Secuencia',
    horaInicio: '16:00',
    horaFin: '17:00',
    dias: 'Martes y jueves',
    titularDefaultId: 'p-09', // Mariana León
  },
  {
    id: 'prog-10',
    nombre: 'Sábado Mix',
    horaInicio: '07:00',
    horaFin: '09:30',
    dias: 'Sábados',
    titularDefaultId: 'p-12', // Tomás Navarro
  },
];

function asegurarDiaHabil(isoDate: string, direccion: 1 | -1 = -1): string {
  const d = parseISODateLocal(isoDate);
  if (d.getDay() === 0) {
    return addDaysISO(d, direccion);
  }
  return isoDate;
}

/**
 * Genera datos de ejemplo realistas relativos a la fecha actual dentro del horario tradicional
 * (Lunes a viernes 7:00 a. m. - 5:00 p. m., Sábados 7:00 a. m. - 12:00 m.)
 * usando el catálogo codificado de motivos de ausencia y estado de soporte (Sí / No / Pendiente).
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
  const sabadoSemanaActual = addDaysISO(lunesDate, 5);
  const sabadoAnterior = addDaysISO(lunesDate, -2);

  const esSabadoHoy = parseISODateLocal(fechaHoyHabil).getDay() === 6;

  return [
    {
      id: 'rel-01',
      fecha: fechaMananaHabil,
      programaId: 'prog-03',
      programaNombre: 'Latido Urbano',
      horaInicio: '09:30',
      horaFin: '11:00',
      titularId: 'p-03',
      titularNombre: 'Camila Duarte',
      relevoId: '',
      relevoNombre: '',
      motivo: 'Cita médica / Terapia vocal',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Pendiente',
      observaciones: 'Confirmó cita odontológica con constancia adjunta; se paga normal.',
      creadoEn: new Date(base.getTime() - 1000 * 60 * 90).toISOString(),
    },
    {
      id: 'rel-02',
      fecha: fechaHoyHabil,
      programaId: esSabadoHoy ? 'prog-04' : 'prog-07',
      programaNombre: esSabadoHoy ? 'Marcador Juvenil' : 'Tarde en Onda',
      horaInicio: esSabadoHoy ? '11:00' : '14:30',
      horaFin: esSabadoHoy ? '12:00' : '15:30',
      titularId: esSabadoHoy ? 'p-04' : 'p-07',
      titularNombre: esSabadoHoy ? 'Mateo Salcedo' : 'Sofía Castro',
      relevoId: '',
      relevoNombre: '',
      motivo: 'Afección vocal / Disfonía',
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
      relevoId: 'p-02',
      relevoNombre: 'Andrés Pinto',
      motivo: 'Incapacidad médica general',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Avisó a las 6:30 a. m. Presentó incapacidad médica; Andrés cubrió la franja.',
      creadoEn: new Date(base.getTime() - 1000 * 60 * 300).toISOString(),
    },
    {
      id: 'rel-04',
      fecha: diaSemana2,
      programaId: 'prog-05',
      programaNombre: 'Frecuencia Indie',
      horaInicio: '12:00',
      horaFin: '13:30',
      titularId: 'p-05',
      titularNombre: 'Valentina Ríos',
      relevoId: 'p-02',
      relevoNombre: 'Andrés Pinto',
      motivo: 'Permiso personal autorizado',
      estadoSoporte: 'No',
      tipoRemuneracion: 'No remunerado',
      estado: 'Cubierto',
      observaciones: 'Diligencia personal autorizada sin pago; segundo relevo semanal de Andrés.',
      creadoEn: new Date(base.getTime() - 1000 * 60 * 240).toISOString(),
    },
    {
      id: 'rel-05',
      fecha: diaSemana3,
      programaId: 'prog-08',
      programaNombre: 'Distorsión Clásica',
      horaInicio: '15:30',
      horaFin: '16:30',
      titularId: 'p-08',
      titularNombre: 'Julián Vargas',
      relevoId: 'p-02',
      relevoNombre: 'Andrés Pinto',
      motivo: 'Falla de transporte / Orden público',
      estadoSoporte: 'Pendiente',
      tipoRemuneracion: 'Pendiente',
      estado: 'Cubierto',
      observaciones: 'Bloqueo vial; tercer relevo semanal de Andrés (pasa a descanso).',
      creadoEn: new Date(base.getTime() - 1000 * 60 * 180).toISOString(),
    },
    {
      id: 'rel-06',
      fecha: asegurarDiaHabil(addDaysISO(lunesDate, 3)),
      programaId: 'prog-04',
      programaNombre: 'Marcador Juvenil',
      horaInicio: '11:00',
      horaFin: '12:00',
      titularId: 'p-04',
      titularNombre: 'Mateo Salcedo',
      relevoId: 'p-16',
      relevoNombre: 'Sebastián Rojas',
      motivo: 'Transmisión remota / Evento',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Cobertura deportiva externa para la emisora; pago normal.',
      creadoEn: new Date(base.getTime() - 86400000).toISOString(),
    },
    {
      id: 'rel-07',
      fecha: asegurarDiaHabil(addDaysISO(lunesDate, -3)),
      programaId: 'prog-06',
      programaNombre: 'Código Abierto',
      horaInicio: '13:30',
      horaFin: '14:30',
      titularId: 'p-06',
      titularNombre: 'Santiago Mora',
      relevoId: 'p-26',
      relevoNombre: 'Simón Delgado',
      motivo: 'Turno pregrabado autorizado',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Dejó entrevista grabada y Simón acompañó la emisión en vivo.',
      creadoEn: new Date(base.getTime() - 86400000 * 2).toISOString(),
    },
    {
      id: 'rel-08',
      fecha: asegurarDiaHabil(addDaysISO(lunesDate, -4)),
      programaId: 'prog-09',
      programaNombre: 'Plano Secuencia',
      horaInicio: '16:00',
      horaFin: '17:00',
      titularId: 'p-09',
      titularNombre: 'Mariana León',
      relevoId: '',
      relevoNombre: '',
      motivo: 'Calamidad doméstica',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Sin cubrir',
      observaciones: 'Calamidad doméstica con soporte entregado; salió lista musical automática.',
      creadoEn: new Date(base.getTime() - 86400000 * 3).toISOString(),
    },
    {
      id: 'rel-09',
      fecha: asegurarDiaHabil(addDaysISO(lunesDate, -6)),
      programaId: 'prog-02',
      programaNombre: 'Campus al Día',
      horaInicio: '08:00',
      horaFin: '09:30',
      titularId: 'p-02',
      titularNombre: 'Andrés Pinto',
      relevoId: 'p-10',
      relevoNombre: 'Daniel Herrera',
      motivo: 'Ausencia no justificada',
      estadoSoporte: 'No',
      tipoRemuneracion: 'No remunerado',
      estado: 'Cubierto',
      observaciones: 'No reportó novedad antes del aire; sin soporte ni pago.',
      creadoEn: new Date(base.getTime() - 86400000 * 5).toISOString(),
    },
    {
      id: 'rel-10',
      fecha: sabadoSemanaActual > hoy ? sabadoAnterior : sabadoSemanaActual,
      programaId: 'prog-10',
      programaNombre: 'Sábado Mix',
      horaInicio: '07:00',
      horaFin: '09:30',
      titularId: 'p-12',
      titularNombre: 'Tomás Navarro',
      relevoId: 'p-11',
      relevoNombre: 'Lucía Mendoza',
      motivo: 'Vacaciones / Descanso compensatorio',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Compensatorio aprobado por turno festivo; Lucía cubrió franja matutina.',
      creadoEn: new Date(base.getTime() - 86400000 * 7).toISOString(),
    },
    {
      id: 'rel-11',
      fecha: asegurarDiaHabil(addDaysISO(lunesDate, -10)),
      programaId: 'prog-01',
      programaNombre: 'Despierta Onda',
      horaInicio: '07:00',
      horaFin: '08:00',
      titularId: 'p-01',
      titularNombre: 'Laura Gómez',
      relevoId: 'p-11',
      relevoNombre: 'Lucía Mendoza',
      motivo: 'Cita médica / Terapia vocal',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Terapia de fonoaudiología con constancia médica.',
      creadoEn: new Date(base.getTime() - 86400000 * 10).toISOString(),
    },
    {
      id: 'rel-12',
      fecha: asegurarDiaHabil(addDaysISO(lunesDate, -13)),
      programaId: 'prog-03',
      programaNombre: 'Latido Urbano',
      horaInicio: '09:30',
      horaFin: '11:00',
      titularId: 'p-03',
      titularNombre: 'Camila Duarte',
      relevoId: 'p-22',
      relevoNombre: 'Samuel Acosta',
      motivo: 'Licencia de luto',
      estadoSoporte: 'Si',
      tipoRemuneracion: 'Remunerado',
      estado: 'Cubierto',
      observaciones: 'Licencia legal con soporte; Samuel cubrió segmento completo.',
      creadoEn: new Date(base.getTime() - 86400000 * 13).toISOString(),
    },
  ];
}
