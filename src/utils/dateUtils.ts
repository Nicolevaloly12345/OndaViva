/**
 * Utilidades de fecha y hora en tiempo local (evita desfases por zona horaria UTC).
 */

/** Nombres completos de los meses del año en español para formatear fechas */
const MESES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** Nombres de los días de la semana en español (índice 0 = domingo) */
const DIAS_ES = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

/** Convierte un objeto Date local a YYYY-MM-DD */
export function toISODateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parsea YYYY-MM-DD como fecha local a medianoche */
export function parseISODateLocal(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/** Devuelve hoy y mañana en formato YYYY-MM-DD */
export function getHoyYMananaISO(): { hoy: string; manana: string } {
  const hoyDate = new Date();
  const mananaDate = new Date(hoyDate);
  mananaDate.setDate(hoyDate.getDate() + 1);
  return {
    hoy: toISODateLocal(hoyDate),
    manana: toISODateLocal(mananaDate),
  };
}

/** Suma o resta días a una fecha base */
export function addDaysISO(baseDate: Date, offsetDays: number): string {
  const copy = new Date(baseDate);
  copy.setDate(copy.getDate() + offsetDays);
  return toISODateLocal(copy);
}

/** Formatea YYYY-MM-DD como "3 de diciembre de 2026" */
export function formatearFechaLarga(isoDate: string): string {
  if (!isoDate) return '';
  const date = parseISODateLocal(isoDate);
  const dia = date.getDate();
  const mes = MESES_ES[date.getMonth()];
  const anio = date.getFullYear();
  return `${dia} de ${mes} de ${anio}`;
}

/** Formatea YYYY-MM-DD como "3 dic 2026" */
export function formatearFechaCorta(isoDate: string): string {
  if (!isoDate) return '';
  const date = parseISODateLocal(isoDate);
  const dia = date.getDate();
  const mes = MESES_ES[date.getMonth()].slice(0, 3);
  const anio = date.getFullYear();
  return `${dia} ${mes} ${anio}`;
}

/** Devuelve el nombre del día de la semana (ej. "lunes") */
export function getNombreDia(isoDate: string): string {
  const date = parseISODateLocal(isoDate);
  return DIAS_ES[date.getDay()];
}

/** Convierte HH:mm a minutos desde medianoche */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/** Formatea HH:mm a reloj de 12 horas en español (ej. "7:00 a. m.") */
export function formatearHora12(hhmm: string): string {
  if (!hhmm) return '';
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return hhmm;
  const periodo = hRaw >= 12 ? 'p. m.' : 'a. m.';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  const min = String(mRaw).padStart(2, '0');
  return `${h12}:${min} ${periodo}`;
}

/** Formatea un rango horario como "7:00 a 8:00 a. m." o "11:00 a. m. a 1:00 p. m." */
export function formatearRangoHorario(horaInicio: string, horaFin: string): string {
  if (!horaInicio || !horaFin) return '';
  const [h1, m1] = horaInicio.split(':').map(Number);
  const [h2, m2] = horaFin.split(':').map(Number);
  const p1 = h1 >= 12 ? 'p. m.' : 'a. m.';
  const p2 = h2 >= 12 ? 'p. m.' : 'a. m.';
  const h1_12 = h1 % 12 === 0 ? 12 : h1 % 12;
  const h2_12 = h2 % 12 === 0 ? 12 : h2 % 12;
  const min1 = String(m1).padStart(2, '0');
  const min2 = String(m2).padStart(2, '0');

  if (p1 === p2) {
    return `${h1_12}:${min1} a ${h2_12}:${min2} ${p2}`;
  }
  return `${h1_12}:${min1} ${p1} a ${h2_12}:${min2} ${p2}`;
}

/** Calcula duración en horas decimales (ej. 1.5 h) */
export function calcularDuracionHoras(horaInicio: string, horaFin: string): number {
  const diff = timeToMinutes(horaFin) - timeToMinutes(horaInicio);
  if (diff <= 0) return 0;
  return Math.round((diff / 60) * 100) / 100;
}

/** Formatea horas con precisión limpia (ej. "2 h" o "1.5 h") */
export function formatearHoras(horas: number): string {
  const rounded = Math.round(horas * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} h`;
}

/**
 * Obtiene el rango de la semana calendario (Lunes a Domingo) para una fecha dada.
 * Onda Viva transmite de lunes a sábado, así que la semana inicia el lunes.
 */
export function getSemanaRango(isoDate: string): {
  lunes: string;
  domingo: string;
  etiqueta: string;
} {
  const date = parseISODateLocal(isoDate);
  const dayOfWeek = date.getDay(); // 0 = dom, 1 = lun, ... 6 = sab
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(date);
  monday.setDate(date.getDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const lunesISO = toISODateLocal(monday);
  const domingoISO = toISODateLocal(sunday);

  const d1 = monday.getDate();
  const m1 = MESES_ES[monday.getMonth()].slice(0, 3);
  const d2 = sunday.getDate();
  const m2 = MESES_ES[sunday.getMonth()].slice(0, 3);

  const etiqueta = m1 === m2 ? `${d1}–${d2} ${m1}` : `${d1} ${m1}–${d2} ${m2}`;
  return { lunes: lunesISO, domingo: domingoISO, etiqueta };
}

/** Devuelve el mes YYYY-MM de una fecha */
export function getMesKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** Formatea YYYY-MM como "Diciembre 2026" */
export function formatearMesAnio(mesKey: string): string {
  const [y, m] = mesKey.split('-').map(Number);
  if (!y || !m) return mesKey;
  const nombre = MESES_ES[m - 1];
  return `${nombre.charAt(0).toUpperCase() + nombre.slice(1)} ${y}`;
}

/**
 * Devuelve los 6 días de emisión (Lunes a Sábado) de la semana de una fecha dada.
 */
export function getDiasLaboralesSemana(fechaISO: string): {
  fecha: string;
  diaNombre: string;
  diaCorto: string;
  dayOfWeek: number;
}[] {
  const { lunes } = getSemanaRango(fechaISO);
  const lunesDate = parseISODateLocal(lunes);
  const resultado = [];

  for (let i = 0; i < 6; i++) {
    const d = new Date(lunesDate);
    d.setDate(lunesDate.getDate() + i);
    const iso = toISODateLocal(d);
    const nombre = DIAS_ES[d.getDay()];
    resultado.push({
      fecha: iso,
      diaNombre: nombre.charAt(0).toUpperCase() + nombre.slice(1),
      diaCorto: `${nombre.slice(0, 3)} ${d.getDate()}`,
      dayOfWeek: d.getDay(), // 1=Lun .. 6=Sáb
    });
  }
  return resultado;
}

/**
 * Determina si un programa emite en un día específico (1=Lunes .. 6=Sábado)
 * interpretando textos como "Lunes a viernes", "Martes y jueves", "Sábados", etc.
 */
export function programaEmiteEnDia(diasTexto: string, dayOfWeek: number): boolean {
  if (dayOfWeek === 0) return false; // Onda Viva transmite de lunes a sábado
  const norm = diasTexto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (norm.includes('lunes a sabado') || norm.includes('todos')) return true;
  if (norm.includes('lunes a viernes')) return dayOfWeek >= 1 && dayOfWeek <= 5;

  const mapa: [string, number][] = [
    ['lunes', 1],
    ['martes', 2],
    ['miercoles', 3],
    ['jueves', 4],
    ['viernes', 5],
    ['sabado', 6],
  ];

  const mencionados = mapa
    .filter(([clave]) => norm.includes(clave))
    .map(([, num]) => num);

  if (mencionados.length > 0) {
    return mencionados.includes(dayOfWeek);
  }

  return dayOfWeek >= 1 && dayOfWeek <= 5;
}

/** Formatea YYYY-MM como "Nov" */
export function formatearMesCorto(mesKey: string): string {
  const [, m] = mesKey.split('-').map(Number);
  if (!m || !MESES_ES[m - 1]) return mesKey;
  const nombre = MESES_ES[m - 1].slice(0, 3);
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
}

/**
 * Valida que una fecha y franja horaria cumplan el horario tradicional de Onda Viva:
 * - Lunes a viernes: 7:00 a. m. a 5:00 p. m. (07:00 a 17:00)
 * - Sábados: 7:00 a. m. a 12:00 p. m. (07:00 a 12:00)
 * - Domingos: sin emisión tradicional
 */
export function validarHorarioTradicional(
  fechaISO: string,
  horaInicio: string,
  horaFin: string
): { valido: boolean; mensaje?: string } {
  // Si falta algún dato aún no se marca error de rango horario
  if (!fechaISO || !horaInicio || !horaFin) {
    return { valido: true };
  }
  const day = parseISODateLocal(fechaISO).getDay();
  const minIni = timeToMinutes(horaInicio);
  const minFin = timeToMinutes(horaFin);
  const min07 = 7 * 60;
  const min12 = 12 * 60;
  const min17 = 17 * 60;

  // Regla 1: los domingos no hay franja de emisión tradicional
  if (day === 0) {
    return {
      valido: false,
      mensaje:
        'Los domingos no hay emisión tradicional. El horario es lunes a viernes (7:00 a. m. a 5:00 p. m.) y sábados (7:00 a. m. a 12:00 p. m.).',
    };
  }

  // Regla 2: los sábados la jornada cierra al mediodía (12:00 p. m.)
  if (day === 6) {
    if (minIni < min07 || minFin > min12) {
      return {
        valido: false,
        mensaje:
          'Los sábados el horario tradicional es únicamente de 7:00 a. m. a 12:00 p. m.',
      };
    }
    return { valido: true };
  }

  // Regla 3: de lunes a viernes la jornada tradicional va de 7:00 a. m. a 5:00 p. m.
  if (minIni < min07 || minFin > min17) {
    return {
      valido: false,
      mensaje:
        'De lunes a viernes el horario tradicional es de 7:00 a. m. a 5:00 p. m.',
    };
  }

  return { valido: true };
}

/**
 * Valida el horario tradicional al crear o editar un programa de la parrilla.
 */
export function validarHorarioProgramaTradicional(
  diasTexto: string,
  horaInicio: string,
  horaFin: string
): { valido: boolean; mensaje?: string } {
  if (!horaInicio || !horaFin) return { valido: true };
  const minIni = timeToMinutes(horaInicio);
  const minFin = timeToMinutes(horaFin);
  const min07 = 7 * 60;
  const min12 = 12 * 60;
  const min17 = 17 * 60;

  // Detecta si el programa también se transmite los sábados o solo entre semana
  const emiteSabado = programaEmiteEnDia(diasTexto, 6);
  const emiteEntreSemana = [1, 2, 3, 4, 5].some((d) =>
    programaEmiteEnDia(diasTexto, d)
  );

  // Ningún programa de la parrilla base puede abrir antes de las 7:00 a. m. ni pasar de 5:00 p. m.
  if (minIni < min07 || minFin > min17) {
    return {
      valido: false,
      mensaje:
        'El horario tradicional es de 7:00 a. m. a 5:00 p. m. (lunes a viernes) y hasta las 12:00 p. m. los sábados.',
    };
  }

  // Si incluye emisión sabatina, no puede terminar después de las 12:00 p. m.
  if (emiteSabado && minFin > min12) {
    return {
      valido: false,
      mensaje: emiteEntreSemana
        ? 'Si el programa incluye sábados, debe terminar máximo a las 12:00 p. m. para respetar el horario sabatino (7:00 a. m. a 12:00 p. m.).'
        : 'Los sábados el horario tradicional es de 7:00 a. m. a 12:00 p. m.',
    };
  }

  return { valido: true };
}

