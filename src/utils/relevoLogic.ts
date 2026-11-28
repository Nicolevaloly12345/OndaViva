/**
 * Motor de reglas de negocio de Onda Viva:
 * - Validación de relevos (campos obligatorios, titular distinto, tope 3/semana, horario tradicional)
 * - Detección de choques de horario
 * - Sugerencia automática de reemplazos según equidad y carga
 * - Consolidado de soporte y nómina para Recursos Humanos (Sí se paga / No se paga / Pendiente)
 */
import {
  BackupData,
  CATALOGO_MOTIVOS_AUSENCIA,
  CatalogoMotivoAusencia,
  ChoqueHorario,
  EstadisticaPresentador,
  EstadoSoporte,
  FiltrosBitacora,
  MotivoRelevo,
  Presentador,
  Programa,
  Relevo,
  SugerenciaRelevo,
  TipoRemuneracion,
} from '../types/bitacora';
import {
  calcularDuracionHoras,
  formatearFechaLarga,
  formatearRangoHorario,
  getSemanaRango,
  parseISODateLocal,
  programaEmiteEnDia,
  timeToMinutes,
  toISODateLocal,
  validarHorarioTradicional,
} from './dateUtils';

/** Límite máximo de relevos que un presentador puede cubrir en una misma semana */
export const MAX_RELEVOS_POR_SEMANA = 3;

/** Ordena los relevos del más reciente al más antiguo (fecha desc, horaInicio desc) */
export function ordenarRelevosRecientePrimero(relevos: Relevo[]): Relevo[] {
  return [...relevos].sort((a, b) => {
    if (a.fecha !== b.fecha) {
      return b.fecha.localeCompare(a.fecha);
    }
    if (a.horaInicio !== b.horaInicio) {
      return b.horaInicio.localeCompare(a.horaInicio);
    }
    return b.creadoEn.localeCompare(a.creadoEn);
  });
}

/** Ordena los relevos cronológicamente de menor a mayor (fecha asc, horaInicio asc) */
export function ordenarRelevosCronologico(relevos: Relevo[]): Relevo[] {
  return [...relevos].sort((a, b) => {
    if (a.fecha !== b.fecha) {
      return a.fecha.localeCompare(b.fecha);
    }
    if (a.horaInicio !== b.horaInicio) {
      return a.horaInicio.localeCompare(b.horaInicio);
    }
    return a.creadoEn.localeCompare(b.creadoEn);
  });
}

/** Cuenta cuántos relevos cubiertos ha realizado un presentador en la semana de una fecha dada */
export function contarRelevosEnSemana(
  relevos: Relevo[],
  presentadorId: string,
  fechaISO: string,
  excluirRelevoId?: string
): number {
  if (!presentadorId || !fechaISO) return 0;
  const { lunes, domingo } = getSemanaRango(fechaISO);
  return relevos.filter(
    (r) =>
      r.id !== excluirRelevoId &&
      r.estado === 'Cubierto' &&
      r.relevoId === presentadorId &&
      r.fecha >= lunes &&
      r.fecha <= domingo
  ).length;
}

/** Detecta si dos intervalos de tiempo en HH:mm se superponen */
export function seCruzanHorarios(
  inicioA: string,
  finA: string,
  inicioB: string,
  finB: string
): boolean {
  const a1 = timeToMinutes(inicioA);
  const a2 = timeToMinutes(finA);
  const b1 = timeToMinutes(inicioB);
  const b2 = timeToMinutes(finB);
  return a1 < b2 && b1 < a2;
}

/**
 * Busca si un presentador ya tiene un relevo asignado que se cruce en fecha y hora.
 */
export function buscarChoqueParaCandidato(
  relevos: Relevo[],
  presentadorId: string,
  fecha: string,
  horaInicio: string,
  horaFin: string,
  excluirRelevoId?: string
): Relevo | undefined {
  if (!presentadorId || !fecha || !horaInicio || !horaFin) return undefined;
  return relevos.find(
    (r) =>
      r.id !== excluirRelevoId &&
      r.fecha === fecha &&
      r.estado === 'Cubierto' &&
      r.relevoId === presentadorId &&
      seCruzanHorarios(horaInicio, horaFin, r.horaInicio, r.horaFin)
  );
}

/**
 * Detecta todos los choques de horario en la bitácora completa (Nivel 3).
 * Avisa cuando un mismo presentador queda asignado como relevo en dos programas que se cruzan.
 */
export function detectarChoquesHorario(relevos: Relevo[]): ChoqueHorario[] {
  const cubiertos = relevos.filter((r) => r.estado === 'Cubierto' && r.relevoId);
  const choques: ChoqueHorario[] = [];
  const paresVistos = new Set<string>();

  for (let i = 0; i < cubiertos.length; i++) {
    for (let j = i + 1; j < cubiertos.length; j++) {
      const a = cubiertos[i];
      const b = cubiertos[j];
      if (
        a.relevoId === b.relevoId &&
        a.fecha === b.fecha &&
        seCruzanHorarios(a.horaInicio, a.horaFin, b.horaInicio, b.horaFin)
      ) {
        const key = [a.id, b.id].sort().join('__');
        if (!paresVistos.has(key)) {
          paresVistos.add(key);
          choques.push({
            id: key,
            presentadorId: a.relevoId,
            presentadorNombre: a.relevoNombre,
            fecha: a.fecha,
            relevoA: a,
            relevoB: b,
          });
        }
      }
    }
  }

  return choques.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/** Resultado de validar un relevo antes de guardarlo en la bitácora */
export interface ValidacionResultado {
  valido: boolean;
  errores: string[];
  advertenciaChoque: Relevo | null;
}

/**
 * Valida un relevo antes de guardarlo según las reglas de Nivel 1 y Nivel 3.
 */
export function validarRelevo(
  candidato: {
    id?: string;
    fecha: string;
    programaNombre: string;
    horaInicio: string;
    horaFin: string;
    titularId: string;
    relevoId: string;
    estado: Relevo['estado'];
    motivo?: string;
  },
  relevosExistentes: Relevo[]
): ValidacionResultado {
  const errores: string[] = [];

  // Verifica campos obligatorios y coherencia básica del rango horario
  if (!candidato.fecha) {
    errores.push('La fecha del relevo es obligatoria.');
  }
  if (!candidato.programaNombre.trim()) {
    errores.push('Debes seleccionar o indicar un programa.');
  }
  if (!candidato.titularId) {
    errores.push('Debes seleccionar al presentador titular que falta.');
  }
  if (candidato.motivo !== undefined && !candidato.motivo.trim()) {
    errores.push('Debes seleccionar un motivo de ausencia.');
  }
  if (!candidato.estado) {
    errores.push('Debes elegir el estado del relevo.');
  }
  if (!candidato.horaInicio || !candidato.horaFin) {
    errores.push('La hora de inicio y la hora de fin son obligatorias.');
  } else if (timeToMinutes(candidato.horaFin) <= timeToMinutes(candidato.horaInicio)) {
    errores.push('La hora de fin debe ser posterior a la hora de inicio.');
  } else if (candidato.fecha) {
    const resHorario = validarHorarioTradicional(
      candidato.fecha,
      candidato.horaInicio,
      candidato.horaFin
    );
    if (!resHorario.valido && resHorario.mensaje) {
      errores.push(resHorario.mensaje);
    }
  }

  // Si el turno figura como Cubierto, valida asignado, no auto-relevo y tope semanal de 3
  if (candidato.estado === 'Cubierto') {
    if (!candidato.relevoId) {
      errores.push('Si el estado es "Cubierto", debes elegir al presentador de relevo.');
    } else if (candidato.relevoId === candidato.titularId) {
      errores.push('El presentador titular y el de relevo no pueden ser la misma persona.');
    } else if (candidato.fecha) {
      const cantidadSemana = contarRelevosEnSemana(
        relevosExistentes,
        candidato.relevoId,
        candidato.fecha,
        candidato.id
      );
      if (cantidadSemana >= MAX_RELEVOS_POR_SEMANA) {
        errores.push(
          `Este presentador ya cubrió ${MAX_RELEVOS_POR_SEMANA} relevos en esa semana y debe descansar. Elige otra sugerencia disponible.`
        );
      }
    }
  }

  const advertenciaChoque =
    candidato.estado === 'Cubierto' && candidato.relevoId && candidato.fecha
      ? buscarChoqueParaCandidato(
          relevosExistentes,
          candidato.relevoId,
          candidato.fecha,
          candidato.horaInicio,
          candidato.horaFin,
          candidato.id
        ) ?? null
      : null;

  return {
    valido: errores.length === 0,
    errores,
    advertenciaChoque,
  };
}

/**
 * Calcula estadísticas completas y saldo de equidad por presentador (Niveles 1, 2 y 3).
 */
export function calcularEstadisticasPresentadores(
  presentadores: Presentador[],
  relevos: Relevo[],
  fechaReferenciaISO?: string
): EstadisticaPresentador[] {
  const refISO = fechaReferenciaISO || toISODateLocal(new Date());
  const { lunes, domingo } = getSemanaRango(refISO);

  return presentadores.map((p) => {
    let relevosHechos = 0;
    let horasCubiertas = 0;
    let vecesRelevado = 0;
    let relevosSemanaActual = 0;

    for (const r of relevos) {
      if (r.titularId === p.id) {
        vecesRelevado += 1;
      }
      if (r.estado === 'Cubierto' && r.relevoId === p.id) {
        relevosHechos += 1;
        horasCubiertas += calcularDuracionHoras(r.horaInicio, r.horaFin);
        if (r.fecha >= lunes && r.fecha <= domingo) {
          relevosSemanaActual += 1;
        }
      }
    }

    return {
      presentador: p,
      relevosHechos,
      horasCubiertas: Math.round(horasCubiertas * 100) / 100,
      vecesRelevado,
      relevosSemanaActual,
      saldoEquidad: relevosHechos - vecesRelevado,
    };
  });
}

/**
 * Devuelve los IDs de los presentadores titulares asignados a un programa en un día específico
 * (0=dom, 1=lun..6=sáb). Si el programa rota equipo martes/jueves y tiene titularAlternoId, usa ese equipo.
 */
export function obtenerTitularesProgramaEnDia(
  prog: Programa,
  dayOfWeek?: number
): string[] {
  const esMarJue = dayOfWeek === 2 || dayOfWeek === 4;
  const crudos =
    esMarJue && prog.titularAlternoId
      ? [prog.titularAlternoId, prog.titularAlternoSecundarioId || '']
      : [prog.titularDefaultId || '', prog.titularSecundarioId || ''];
  const unicos: string[] = [];
  for (const id of crudos) {
    if (id && !unicos.includes(id)) unicos.push(id);
  }
  return unicos;
}

/**
 * Devuelve todos los IDs de presentadores titulares vinculados a un programa en la semana.
 */
export function obtenerTodosTitularesPrograma(prog: Programa): string[] {
  const crudos = [
    prog.titularDefaultId || '',
    prog.titularSecundarioId || '',
    prog.titularAlternoId || '',
    prog.titularAlternoSecundarioId || '',
  ];
  const unicos: string[] = [];
  for (const id of crudos) {
    if (id && !unicos.includes(id)) unicos.push(id);
  }
  return unicos;
}

/**
 * Si el programa se conduce en pareja ese día y falta uno de los dos, devuelve el ID del otro compañero
 * para saber a quién hay que buscarle pareja al aire.
 */
export function obtenerCompaneroPareja(
  prog: Programa | undefined,
  titularAusenteId: string,
  dayOfWeek?: number
): string {
  if (!prog || !titularAusenteId) return '';
  const titularesDia = obtenerTitularesProgramaEnDia(prog, dayOfWeek);
  if (titularesDia.length < 2 || !titularesDia.includes(titularAusenteId)) {
    return '';
  }
  return titularesDia.find((id) => id !== titularAusenteId) || '';
}

/**
 * Motor de sugerencia inteligente de relevos (Nivel 1 #5).
 * Filtra quienes no pueden (titular, compañero de pareja ya en cabina, inactivos, >=3 en la semana, con choque horario)
 * y ordena priorizando equidad y disponibilidad.
 */
export function sugerirRelevosDisponibles(
  presentadores: Presentador[],
  programas: Programa[],
  relevos: Relevo[],
  params: {
    fecha: string;
    horaInicio: string;
    horaFin: string;
    titularId: string;
    companeroParejaId?: string;
    excluirRelevoId?: string;
    evitarPresentadorId?: string;
  }
): SugerenciaRelevo[] {
  const stats = calcularEstadisticasPresentadores(presentadores, relevos, params.fecha);
  const statsMap = new Map(stats.map((s) => [s.presentador.id, s]));

  const candidatos: SugerenciaRelevo[] = [];

  for (const p of presentadores) {
    if (!p.activo) continue;
    if (p.id === params.titularId) continue;
    if (params.companeroParejaId && p.id === params.companeroParejaId) continue;
    if (params.evitarPresentadorId && p.id === params.evitarPresentadorId) continue;

    const relevosSemana = contarRelevosEnSemana(
      relevos,
      p.id,
      params.fecha,
      params.excluirRelevoId
    );
    if (relevosSemana >= MAX_RELEVOS_POR_SEMANA) continue;

    const choque = buscarChoqueParaCandidato(
      relevos,
      p.id,
      params.fecha,
      params.horaInicio,
      params.horaFin,
      params.excluirRelevoId
    );
    if (choque) continue;

    // Verificar si tiene un programa fijo propio (solo o en pareja) en esa misma franja horaria y día
    const diaSemana = parseISODateLocal(params.fecha).getDay();
    const tieneProgramaHabitualEnFranja = programas.some(
      (prog) =>
        obtenerTitularesProgramaEnDia(prog, diaSemana).includes(p.id) &&
        programaEmiteEnDia(prog.dias, diaSemana) &&
        seCruzanHorarios(params.horaInicio, params.horaFin, prog.horaInicio, prog.horaFin)
    );

    const st = statsMap.get(p.id);
    const saldoEquidad = st ? st.saldoEquidad : 0;
    const horasTotales = st ? st.horasCubiertas : 0;

    let razon = `${relevosSemana}/3 esta semana`;
    if (saldoEquidad < 0) {
      razon = `Saldo ${saldoEquidad} (prioridad equidad) · ${relevosSemana}/3 esta semana`;
    } else if (relevosSemana === 0) {
      razon = `Sin relevos esta semana · ${horasTotales} h acumuladas`;
    }

    candidatos.push({
      presentador: p,
      relevosSemana,
      saldoEquidad,
      horasTotales,
      tieneProgramaHabitualEnFranja,
      razon,
    });
  }

  // Ordenar: 1) Sin programa fijo en esa franja, 2) Menos relevos en la semana, 3) Menor saldo de equidad, 4) Menos horas totales
  return candidatos.sort((a, b) => {
    if (a.tieneProgramaHabitualEnFranja !== b.tieneProgramaHabitualEnFranja) {
      return a.tieneProgramaHabitualEnFranja ? 1 : -1;
    }
    if (a.relevosSemana !== b.relevosSemana) {
      return a.relevosSemana - b.relevosSemana;
    }
    if (a.saldoEquidad !== b.saldoEquidad) {
      return a.saldoEquidad - b.saldoEquidad;
    }
    return a.horasTotales - b.horasTotales;
  });
}

/** Combina el catálogo oficial con los códigos personalizados de la coordinación */
export function combinarCatalogoMotivos(
  motivosExtra: readonly CatalogoMotivoAusencia[] = []
): CatalogoMotivoAusencia[] {
  return [...CATALOGO_MOTIVOS_AUSENCIA, ...motivosExtra];
}

/** Devuelve el código operativo (ej. INC-V o personalizado) asociado a un motivo de ausencia */
export function obtenerCodigoMotivo(
  motivo: MotivoRelevo | string,
  motivosExtra: readonly CatalogoMotivoAusencia[] = [],
  codigoGuardado?: string
): string {
  const oficial = CATALOGO_MOTIVOS_AUSENCIA.find((item) => item.motivo === motivo);
  if (oficial) return oficial.codigo;
  const personalizado = motivosExtra.find((item) => item.motivo === motivo);
  if (personalizado) return personalizado.codigo;
  if (codigoGuardado && codigoGuardado.trim()) return codigoGuardado.trim();
  return 'OTRO';
}

/** Devuelve el estado de soporte sugerido por defecto según el motivo de ausencia */
export function soportePorDefectoDeMotivo(
  motivo: MotivoRelevo,
  motivosExtra: readonly CatalogoMotivoAusencia[] = []
): EstadoSoporte {
  const oficial = CATALOGO_MOTIVOS_AUSENCIA.find((item) => item.motivo === motivo);
  if (oficial) return oficial.soportePorDefecto;
  const personalizado = motivosExtra.find((item) => item.motivo === motivo);
  return personalizado?.soportePorDefecto ?? 'Pendiente';
}

/** Convierte el estado de soporte (Sí/No/Pendiente) al estado salarial de RR. HH. */
export function soporteATipoRemuneracion(soporte: EstadoSoporte): TipoRemuneracion {
  if (soporte === 'Si') return 'Remunerado';
  if (soporte === 'No') return 'No remunerado';
  return 'Pendiente';
}

/** Etiqueta clara en español para mostrar el estado de entrega del soporte documental */
export function etiquetaSoportePago(soporte: EstadoSoporte): string {
  if (soporte === 'Si') return 'Presenta soporte';
  if (soporte === 'No') return 'No presenta soporte';
  return 'Pendiente por entregar soporte';
}

/**
 * Obtiene el estado de soporte normalizado de un relevo (con respaldo para fichas antiguas).
 */
export function obtenerEstadoSoporte(
  relevo: Pick<Relevo, 'motivo' | 'estadoSoporte' | 'tipoRemuneracion'>
): EstadoSoporte {
  if (
    relevo.estadoSoporte === 'Si' ||
    relevo.estadoSoporte === 'No' ||
    relevo.estadoSoporte === 'Pendiente'
  ) {
    return relevo.estadoSoporte;
  }
  if (relevo.tipoRemuneracion === 'Remunerado') return 'Si';
  if (relevo.tipoRemuneracion === 'No remunerado') return 'No';
  if (relevo.tipoRemuneracion === 'Pendiente') return 'Pendiente';
  return soportePorDefectoDeMotivo(relevo.motivo);
}

/** Filtra relevos según criterios de Nivel 2 (incluye búsqueda por código de motivo) */
export function filtrarRelevos(
  relevos: Relevo[],
  filtros: FiltrosBitacora,
  motivosExtra: readonly CatalogoMotivoAusencia[] = []
): Relevo[] {
  const q = filtros.busqueda.trim().toLowerCase();

  return ordenarRelevosRecientePrimero(relevos).filter((r) => {
    if (filtros.estado !== 'Todos' && r.estado !== filtros.estado) {
      return false;
    }
    if (filtros.programaId !== 'Todos' && r.programaId !== filtros.programaId) {
      return false;
    }
    if (
      filtros.presentadorId !== 'Todos' &&
      r.titularId !== filtros.presentadorId &&
      r.relevoId !== filtros.presentadorId
    ) {
      return false;
    }
    if (filtros.fechaDesde && r.fecha < filtros.fechaDesde) {
      return false;
    }
    if (filtros.fechaHasta && r.fecha > filtros.fechaHasta) {
      return false;
    }
    if (q) {
      const codigo = obtenerCodigoMotivo(r.motivo, motivosExtra, r.motivoCodigo);
      const texto = [
        r.programaNombre,
        r.titularNombre,
        r.relevoNombre,
        codigo,
        r.motivo,
        r.observaciones,
        formatearFechaLarga(r.fecha),
      ]
        .join(' ')
        .toLowerCase();
      if (!texto.includes(q)) return false;
    }
    return true;
  });
}

/** Resultado del buscador de disponibilidad para un turno específico */
export interface ResultadoDisponibilidad {
  disponibles: SugerenciaRelevo[];
  noDisponibles: {
    presentador: Presentador;
    motivo: string;
    relevosSemana: number;
  }[];
}

/**
 * Evalúa qué presentadores pueden cubrir una fecha y franja horaria específicas
 * y explica por qué los demás no están disponibles.
 */
export function evaluarDisponibilidadTurno(
  presentadores: Presentador[],
  programas: Programa[],
  relevos: Relevo[],
  params: {
    fecha: string;
    horaInicio: string;
    horaFin: string;
    titularId?: string;
    companeroParejaId?: string;
  }
): ResultadoDisponibilidad {
  const disponibles = sugerirRelevosDisponibles(presentadores, programas, relevos, {
    fecha: params.fecha,
    horaInicio: params.horaInicio,
    horaFin: params.horaFin,
    titularId: params.titularId || '',
    companeroParejaId: params.companeroParejaId,
  });
  const idsDisponibles = new Set(disponibles.map((d) => d.presentador.id));

  const noDisponibles: ResultadoDisponibilidad['noDisponibles'] = [];
  for (const p of presentadores) {
    if (!p.activo) continue;
    if (idsDisponibles.has(p.id)) continue;

    const relevosSemana = contarRelevosEnSemana(relevos, p.id, params.fecha);
    if (params.titularId && p.id === params.titularId) {
      noDisponibles.push({
        presentador: p,
        motivo: 'Es el titular ausente de este programa',
        relevosSemana,
      });
    } else if (params.companeroParejaId && p.id === params.companeroParejaId) {
      noDisponibles.push({
        presentador: p,
        motivo: 'Ya conduce este programa en pareja (se le busca reemplazo)',
        relevosSemana,
      });
    } else if (relevosSemana >= MAX_RELEVOS_POR_SEMANA) {
      noDisponibles.push({
        presentador: p,
        motivo: `En descanso obligatorio (${relevosSemana}/${MAX_RELEVOS_POR_SEMANA} relevos en la semana)`,
        relevosSemana,
      });
    } else {
      const choque = buscarChoqueParaCandidato(
        relevos,
        p.id,
        params.fecha,
        params.horaInicio,
        params.horaFin
      );
      noDisponibles.push({
        presentador: p,
        motivo: choque
          ? `Choque con "${choque.programaNombre}" (${formatearRangoHorario(
              choque.horaInicio,
              choque.horaFin
            )})`
          : 'No disponible en esta franja',
        relevosSemana,
      });
    }
  }

  return { disponibles, noDisponibles };
}

/**
 * Indica si un motivo de ausencia corresponde por defecto a pago normal (con soporte 'Si').
 */
export function esMotivoRemuneradoPorDefecto(motivo: MotivoRelevo): boolean {
  return soportePorDefectoDeMotivo(motivo) === 'Si';
}

/**
 * Devuelve si una ausencia es Remunerada (Sí se paga), No remunerada (No se paga)
 * o Pendiente de soporte (en revisión).
 */
export function obtenerTipoRemuneracion(
  relevo: Pick<Relevo, 'motivo' | 'estadoSoporte' | 'tipoRemuneracion'>
): TipoRemuneracion {
  if (relevo.estadoSoporte) {
    return soporteATipoRemuneracion(relevo.estadoSoporte);
  }
  if (
    relevo.tipoRemuneracion === 'Remunerado' ||
    relevo.tipoRemuneracion === 'No remunerado' ||
    relevo.tipoRemuneracion === 'Pendiente'
  ) {
    return relevo.tipoRemuneracion;
  }
  return soporteATipoRemuneracion(soportePorDefectoDeMotivo(relevo.motivo));
}

/** Números de identificación de 10 dígitos asignados a los 34 presentadores base */
const IDENTIFICACIONES_BASE_PRESENTADORES: Record<string, string> = {
  'p-01': '1014285931',
  'p-02': '1020743812',
  'p-03': '1032481920',
  'p-04': '1018492034',
  'p-05': '1026583917',
  'p-06': '1019374825',
  'p-07': '1031649208',
  'p-08': '1015829346',
  'p-09': '1023910472',
  'p-10': '1034758291',
  'p-11': '1016294850',
  'p-12': '1028471935',
  'p-13': '1030592847',
  'p-14': '1017382941',
  'p-15': '1024859302',
  'p-16': '1036194827',
  'p-17': '1013948275',
  'p-18': '1029384716',
  'p-19': '1035829104',
  'p-20': '1012847392',
  'p-21': '1021938475',
  'p-22': '1037482910',
  'p-23': '1011928374',
  'p-24': '1025748391',
  'p-25': '1033829471',
  'p-26': '1010839274',
  'p-27': '1022948173',
  'p-28': '1038192745',
  'p-29': '1016829304',
  'p-30': '1027391846',
  'p-31': '1039482715',
  'p-32': '1019482736',
  'p-33': '1028394751',
  'p-34': '1031928475',
};

/**
 * Devuelve un número de identificación de 10 dígitos consistente para cada presentador,
 * usando su dato registrado o generando uno determinístico de 10 dígitos si fue creado en la nube.
 */
export function obtenerNumeroIdentificacionPresentador(
  presentadorId: string,
  presentadores: Presentador[] = [],
  presentadorNombre = ''
): string {
  const encontrado = presentadores.find((p) => p.id === presentadorId);
  if (encontrado?.numeroIdentificacion && /^\d{10}$/.test(encontrado.numeroIdentificacion)) {
    return encontrado.numeroIdentificacion;
  }
  if (IDENTIFICACIONES_BASE_PRESENTADORES[presentadorId]) {
    return IDENTIFICACIONES_BASE_PRESENTADORES[presentadorId];
  }
  const semilla = `${presentadorId}|${presentadorNombre}`;
  let hash = 0;
  for (let i = 0; i < semilla.length; i++) {
    hash = (hash * 31 + semilla.charCodeAt(i)) % 100000000;
  }
  const sufijo = String(Math.abs(hash)).padStart(8, '0').slice(-8);
  return `10${sufijo}`;
}

/** Consolidado individual de ausencias y horas para revisión de nómina en RR. HH. */
export interface ResumenNominaPresentador {
  titularId: string;
  titularNombre: string;
  totalAusencias: number;
  ausenciasRemuneradas: number;
  horasRemuneradas: number;
  ausenciasNoRemuneradas: number;
  horasNoRemuneradas: number;
  ausenciasPendientesSoporte: number;
  horasPendientesSoporte: number;
  vecesSinCubrir: number;
  evaluarDescuento: boolean;
}

/**
 * Resume las ausencias por presentador titular para evaluación de nómina por Recursos Humanos.
 * - Sí tiene soporte (Remunerado): se paga normal, sin descuento.
 * - Sin soporte (No remunerado): no se paga / se evalúa descuento en nómina.
 * - Pendiente: soporte por entregar para definir pago antes del cierre de nómina.
 */
export function calcularResumenRecursosHumanos(
  relevos: Relevo[]
): ResumenNominaPresentador[] {
  const mapa = new Map<string, ResumenNominaPresentador>();

  for (const r of relevos) {
    const dur = calcularDuracionHoras(r.horaInicio, r.horaFin);
    const tipo = obtenerTipoRemuneracion(r);
    const actual = mapa.get(r.titularId) || {
      titularId: r.titularId,
      titularNombre: r.titularNombre,
      totalAusencias: 0,
      ausenciasRemuneradas: 0,
      horasRemuneradas: 0,
      ausenciasNoRemuneradas: 0,
      horasNoRemuneradas: 0,
      ausenciasPendientesSoporte: 0,
      horasPendientesSoporte: 0,
      vecesSinCubrir: 0,
      evaluarDescuento: false,
    };

    actual.totalAusencias += 1;
    if (tipo === 'Remunerado') {
      actual.ausenciasRemuneradas += 1;
      actual.horasRemuneradas = Math.round((actual.horasRemuneradas + dur) * 100) / 100;
    } else if (tipo === 'No remunerado') {
      actual.ausenciasNoRemuneradas += 1;
      actual.horasNoRemuneradas =
        Math.round((actual.horasNoRemuneradas + dur) * 100) / 100;
      actual.evaluarDescuento = true;
    } else {
      actual.ausenciasPendientesSoporte += 1;
      actual.horasPendientesSoporte =
        Math.round((actual.horasPendientesSoporte + dur) * 100) / 100;
    }
    if (r.estado === 'Sin cubrir') {
      actual.vecesSinCubrir += 1;
    }

    mapa.set(r.titularId, actual);
  }

  return Array.from(mapa.values()).sort((a, b) => {
    if (b.horasNoRemuneradas !== a.horasNoRemuneradas) {
      return b.horasNoRemuneradas - a.horasNoRemuneradas;
    }
    if (b.horasPendientesSoporte !== a.horasPendientesSoporte) {
      return b.horasPendientesSoporte - a.horasPendientesSoporte;
    }
    if (b.totalAusencias !== a.totalAusencias) {
      return b.totalAusencias - a.totalAusencias;
    }
    return a.titularNombre.localeCompare(b.titularNombre);
  });
}

/** Valida un archivo JSON de copia de seguridad antes de restaurar */
export function parsearBackupJSON(rawText: string): BackupData {
  const parsed = JSON.parse(rawText);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray(parsed.presentadores) ||
    !Array.isArray(parsed.programas) ||
    !Array.isArray(parsed.relevos)
  ) {
    throw new Error('El archivo no tiene el formato válido de copia de seguridad de Onda Viva.');
  }
  return parsed as BackupData;
}
