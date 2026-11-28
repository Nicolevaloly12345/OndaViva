/**
 * Generador de partes operativos listos para copiar y enviar por WhatsApp o correo
 * al grupo de coordinación o dirección de Onda Viva.
 */
import { Relevo } from '../types/bitacora';
import {
  formatearFechaCorta,
  formatearFechaLarga,
  formatearRangoHorario,
  getSemanaRango,
  toISODateLocal,
} from './dateUtils';
import {
  etiquetaSoportePago,
  obtenerCodigoMotivo,
  obtenerEstadoSoporte,
  ordenarRelevosRecientePrimero,
} from './relevoLogic';

/** Periodos disponibles para generar el parte rápido de WhatsApp */
export type PeriodoParteWhatsApp = 'hoy' | 'semana' | 'filtrado';

/** Estructura del parte generado junto con sus contadores de resumen */
export interface ResultadoParteWhatsApp {
  texto: string;
  tituloPeriodo: string;
  total: number;
  cubiertos: number;
  pendientes: number;
  sinCubrir: number;
  soportesPendientes: number;
}

/**
 * Construye el texto formateado con negritas de WhatsApp para compartir el parte
 * operativo del día, de la semana en curso o de la vista actualmente filtrada.
 */
export function generarParteWhatsApp(params: {
  tipo: PeriodoParteWhatsApp;
  relevosTodos: Relevo[];
  relevosFiltrados: Relevo[];
  coordinadoraNombre: string;
}): ResultadoParteWhatsApp {
  const { tipo, relevosTodos, relevosFiltrados, coordinadoraNombre } = params;
  const hoyISO = toISODateLocal(new Date());
  const semana = getSemanaRango(hoyISO);

  let seleccionados: Relevo[] = [];
  let tituloPeriodo = '';

  // Selecciona y ordena los relevos según el corte solicitado (hoy, semana o filtro activo)

  if (tipo === 'hoy') {
    seleccionados = ordenarRelevosRecientePrimero(
      relevosTodos.filter((r) => r.fecha === hoyISO)
    );
    tituloPeriodo = `Hoy (${formatearFechaLarga(hoyISO)})`;
  } else if (tipo === 'semana') {
    seleccionados = ordenarRelevosRecientePrimero(
      relevosTodos.filter(
        (r) => r.fecha >= semana.lunes && r.fecha <= semana.domingo
      )
    );
    tituloPeriodo = `Semana ${semana.etiqueta}`;
  } else {
    seleccionados = ordenarRelevosRecientePrimero(relevosFiltrados);
    tituloPeriodo = 'Vista filtrada de bitácora';
  }

  // Clasifica las novedades por estado de cobertura y pendientes de soporte
  const cubiertos = seleccionados.filter((r) => r.estado === 'Cubierto');
  const pendientes = seleccionados.filter((r) => r.estado === 'Pendiente');
  const sinCubrir = seleccionados.filter((r) => r.estado === 'Sin cubrir');
  const soportesPendientes = seleccionados.filter(
    (r) => obtenerEstadoSoporte(r) === 'Pendiente'
  );

  // Encabezado del mensaje con formato compatible con WhatsApp (*negrita*)
  const lineas: string[] = [
    '*ONDA VIVA · PARTE DE CABINA Y RELEVOS*',
    `Periodo: ${tituloPeriodo}`,
    `Coordinación: ${coordinadoraNombre}`,
    '',
    `*Resumen:* ${seleccionados.length} novedad(es) | Cubiertos: ${cubiertos.length} | Pendientes: ${pendientes.length} | Sin cubrir: ${sinCubrir.length}`,
  ];

  if (seleccionados.length === 0) {
    lineas.push('', 'Sin novedades de relevo registradas en este periodo. Programación normal al aire.');
  } else {
    // Bloque prioritario: turnos que todavía necesitan reemplazo
    if (pendientes.length > 0 || sinCubrir.length > 0) {
      lineas.push('', '*ATENCIÓN PRIORITARIA (Pendientes / Sin cubrir):*');
      for (const r of [...pendientes, ...sinCubrir]) {
        const codigo = obtenerCodigoMotivo(r.motivo, [], r.motivoCodigo);
        lineas.push(
          `• [${r.estado.toUpperCase()}] ${formatearFechaCorta(r.fecha)} · ${r.programaNombre} (${formatearRangoHorario(r.horaInicio, r.horaFin)}) — Falta: ${r.titularNombre} · [${codigo}] ${r.motivo}`
        );
      }
    }

    // Bloque informativo: relevos ya confirmados con reemplazo y estado de pago
    if (cubiertos.length > 0) {
      lineas.push('', '*RELEVOS CUBIERTOS:*');
      for (const r of cubiertos) {
        const codigo = obtenerCodigoMotivo(r.motivo, [], r.motivoCodigo);
        const soporteTxt = etiquetaSoportePago(obtenerEstadoSoporte(r));
        lineas.push(
          `• ${formatearFechaCorta(r.fecha)} · ${r.programaNombre} (${formatearRangoHorario(r.horaInicio, r.horaFin)}): ${r.relevoNombre || 'Confirmado'} cubre a ${r.titularNombre} · [${codigo}] · ${soporteTxt}`
        );
      }
    }

    // Recordatorio final de soportes médicos o documentales pendientes por entregar

    if (soportesPendientes.length > 0) {
      lineas.push(
        '',
        `*SOPORTES POR ENTREGAR (${soportesPendientes.length}):*`
      );
      for (const r of soportesPendientes) {
        lineas.push(
          `• ${r.titularNombre} — ${r.programaNombre} (${formatearFechaCorta(r.fecha)}) · [${obtenerCodigoMotivo(r.motivo, [], r.motivoCodigo)}]`
        );
      }
    }
  }

  return {
    texto: lineas.join('\n'),
    tituloPeriodo,
    total: seleccionados.length,
    cubiertos: cubiertos.length,
    pendientes: pendientes.length,
    sinCubrir: sinCubrir.length,
    soportesPendientes: soportesPendientes.length,
  };
}
