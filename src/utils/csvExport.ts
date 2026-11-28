/**
 * Utilidad para exportar los relevos a un archivo CSV compatible con
 * Microsoft Excel y Google Sheets (cumple requisito de Nivel 2).
 */
import { Relevo } from '../types/bitacora';
import {
  calcularDuracionHoras,
  formatearHoras,
  formatearRangoHorario,
  getNombreDia,
} from './dateUtils';
import {
  etiquetaSoportePago,
  obtenerCodigoMotivo,
  obtenerEstadoSoporte,
} from './relevoLogic';

/**
 * Escapa un valor de celda según RFC 4180 para evitar que comas, comillas
 * o saltos de línea rompan las columnas al abrirse en Excel o Sheets.
 */
function escaparCeldaCSV(valor: string | number): string {
  const texto = String(valor ?? '');
  if (/[",\n\r;]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

/**
 * Genera y descarga un archivo .csv con codificación UTF-8 + BOM (\uFEFF)
 * para que las tildes y la ñ se muestren correctamente al abrirlo en Excel o Google Sheets.
 */
export function exportarRelevosCSV(
  relevos: Relevo[],
  nombreArchivo = 'onda-viva-relevos'
): void {
  // Definición de las columnas que aparecerán en la primera fila del archivo CSV
  const encabezados = [
    'Fecha',
    'Día',
    'Programa',
    'Hora inicio',
    'Hora fin',
    'Horario legible',
    'Duración',
    'Presentador titular',
    'Presentador de relevo',
    'Código motivo',
    'Motivo de ausencia',
    'Tiene soporte',
    'Pago en nómina',
    'Estado',
    'Observaciones',
  ];

  // Convierte cada relevo en una fila con sus valores calculados y escapados para CSV
  const filas = relevos.map((r) => {
    const duracion = calcularDuracionHoras(r.horaInicio, r.horaFin);
    const soporte = obtenerEstadoSoporte(r);
    const etiquetaSoporte =
      soporte === 'Si' ? 'Sí' : soporte === 'No' ? 'No' : 'Pendiente';

    return [
      r.fecha,
      getNombreDia(r.fecha),
      r.programaNombre,
      r.horaInicio,
      r.horaFin,
      formatearRangoHorario(r.horaInicio, r.horaFin),
      formatearHoras(duracion),
      r.titularNombre,
      r.relevoNombre || 'Sin asignar',
      obtenerCodigoMotivo(r.motivo, [], r.motivoCodigo),
      r.motivo,
      etiquetaSoporte,
      etiquetaSoportePago(soporte),
      r.estado,
      r.observaciones || '',
    ].map(escaparCeldaCSV);
  });

  // Se antepone el BOM UTF-8 para compatibilidad directa con Excel en Windows y Mac
  const contenidoCSV =
    '\uFEFF' +
    [encabezados.map(escaparCeldaCSV).join(','), ...filas.map((f) => f.join(','))].join(
      '\r\n'
    );

  // Crea un enlace temporal en memoria para disparar la descarga directa en el navegador
  const blob = new Blob([contenidoCSV], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `${nombreArchivo}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(url);
}
