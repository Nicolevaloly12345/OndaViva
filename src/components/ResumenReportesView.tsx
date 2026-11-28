/**
 * Vista de Reportes, Gráficas y Nómina para Recursos Humanos.
 * Permite elegir granularidad (Diario, Semanal, Mensual o Anual) y descargar
 * informes en PDF, PDF de RR. HH., impresión directa o archivo CSV para Excel/Sheets.
 */
import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  Printer,
  User,
  Users,
} from 'lucide-react';
import {
  MOTIVOS_AUSENCIA,
  MotivoPersonalizado,
  MotivoRelevo,
  PeriodoReporte,
  Presentador,
  Relevo,
} from '../types/bitacora';
import { exportarRelevosCSV } from '../utils/csvExport';
import {
  addDaysISO,
  calcularDuracionHoras,
  formatearFechaCorta,
  formatearFechaLarga,
  formatearHoras,
  formatearMesAnio,
  formatearMesCorto,
  formatearRangoHorario,
  getDiasLaboralesSemana,
  getMesKey,
  getSemanaRango,
  parseISODateLocal,
  toISODateLocal,
} from '../utils/dateUtils';
import {
  descargarReportePeriodoPDF,
  descargarReporteRecursosHumanosPDF,
  DesgloseBarraReporte,
  ResumenOperativoPeriodo,
} from '../utils/pdfReport';
import {
  calcularEstadisticasPresentadores,
  calcularResumenRecursosHumanos,
  etiquetaSoportePago,
  obtenerCodigoMotivo,
  obtenerEstadoSoporte,
  obtenerNumeroIdentificacionPresentador,
  obtenerTipoRemuneracion,
  ordenarRelevosCronologico,
} from '../utils/relevoLogic';
import { StatusBadge } from './StatusBadge';

/** Calcula los KPIs operativos y conteos de soporte documental a partir de un conjunto de relevos */
function calcularResumenOperativo(listaRelevos: Relevo[]): ResumenOperativoPeriodo {
  let cubiertos = 0;
  let pendientes = 0;
  let sinCubrir = 0;
  let horasTotales = 0;
  let remunerados = 0;
  let noRemunerados = 0;
  let pendientesSoporte = 0;
  let horasRemuneradas = 0;
  let horasNoRemuneradas = 0;
  let horasPendientesSoporte = 0;

  for (const r of listaRelevos) {
    const dur = calcularDuracionHoras(r.horaInicio, r.horaFin);
    if (r.estado === 'Cubierto') {
      cubiertos += 1;
      horasTotales += dur;
    } else if (r.estado === 'Pendiente') {
      pendientes += 1;
    } else {
      sinCubrir += 1;
    }

    const rem = obtenerTipoRemuneracion(r);
    if (rem === 'Remunerado') {
      remunerados += 1;
      horasRemuneradas += dur;
    } else if (rem === 'No remunerado') {
      noRemunerados += 1;
      horasNoRemuneradas += dur;
    } else {
      pendientesSoporte += 1;
      horasPendientesSoporte += dur;
    }
  }

  return {
    total: listaRelevos.length,
    cubiertos,
    pendientes,
    sinCubrir,
    horasTotales: Math.round(horasTotales * 100) / 100,
    remunerados,
    noRemunerados,
    pendientesSoporte,
    horasRemuneradas: Math.round(horasRemuneradas * 100) / 100,
    horasNoRemuneradas: Math.round(horasNoRemuneradas * 100) / 100,
    horasPendientesSoporte: Math.round(horasPendientesSoporte * 100) / 100,
  };
}

/** Construye la serie de barras apiladas según la granularidad elegida */
function construirDesgloseGrafica(
  listaRelevos: Relevo[],
  periodoTipo: PeriodoReporte,
  fechaSemanal: string,
  anioSeleccionado: string
): DesgloseBarraReporte[] {
  if (periodoTipo === 'diario') {
    const mapa = new Map<string, DesgloseBarraReporte>();
    for (const r of listaRelevos) {
      const key = `${r.horaInicio}-${r.programaNombre}`;
      const actual = mapa.get(key) || {
        etiqueta: r.programaNombre.slice(0, 14),
        cubiertos: 0,
        pendientes: 0,
        sinCubrir: 0,
        total: 0,
      };
      if (r.estado === 'Cubierto') actual.cubiertos += 1;
      else if (r.estado === 'Pendiente') actual.pendientes += 1;
      else actual.sinCubrir += 1;
      actual.total += 1;
      mapa.set(key, actual);
    }
    return Array.from(mapa.values());
  }

  if (periodoTipo === 'semanal') {
    const dias = getDiasLaboralesSemana(fechaSemanal);
    return dias.map((d) => {
      const delDia = listaRelevos.filter((r) => r.fecha === d.fecha);
      return {
        etiqueta: d.diaCorto,
        cubiertos: delDia.filter((r) => r.estado === 'Cubierto').length,
        pendientes: delDia.filter((r) => r.estado === 'Pendiente').length,
        sinCubrir: delDia.filter((r) => r.estado === 'Sin cubrir').length,
        total: delDia.length,
      };
    });
  }

  if (periodoTipo === 'anual') {
    return Array.from({ length: 12 }, (_, idx) => {
      const mesNum = String(idx + 1).padStart(2, '0');
      const mesKey = `${anioSeleccionado}-${mesNum}`;
      const delMes = listaRelevos.filter((r) => getMesKey(r.fecha) === mesKey);
      return {
        etiqueta: formatearMesCorto(mesKey),
        cubiertos: delMes.filter((r) => r.estado === 'Cubierto').length,
        pendientes: delMes.filter((r) => r.estado === 'Pendiente').length,
        sinCubrir: delMes.filter((r) => r.estado === 'Sin cubrir').length,
        total: delMes.length,
      };
    });
  }

  const mapa = new Map<string, { lunes: string } & DesgloseBarraReporte>();
  for (const r of listaRelevos) {
    const sem = getSemanaRango(r.fecha);
    const actual = mapa.get(sem.lunes) || {
      lunes: sem.lunes,
      etiqueta: sem.etiqueta,
      cubiertos: 0,
      pendientes: 0,
      sinCubrir: 0,
      total: 0,
    };
    if (r.estado === 'Cubierto') actual.cubiertos += 1;
    else if (r.estado === 'Pendiente') actual.pendientes += 1;
    else actual.sinCubrir += 1;
    actual.total += 1;
    mapa.set(sem.lunes, actual);
  }
  return Array.from(mapa.values())
    .sort((a, b) => a.lunes.localeCompare(b.lunes))
    .map(({ lunes: _lunes, ...rest }) => rest);
}

/** Propiedades de la vista de reportes estadísticos y evaluación de nómina RR. HH. */
interface ResumenReportesViewProps {
  relevos: Relevo[];
  presentadores: Presentador[];
  motivosPersonalizados?: MotivoPersonalizado[];
  coordinadoraNombre: string;
}

/** Orden base de los motivos oficiales para construir la gráfica de ausencias */
const MOTIVOS_ORDEN: readonly MotivoRelevo[] = MOTIVOS_AUSENCIA;

/** Opciones de granularidad temporal disponibles en los reportes */
const PERIODOS: { id: PeriodoReporte; label: string }[] = [
  { id: 'diario', label: 'Diario' },
  { id: 'semanal', label: 'Semanal' },
  { id: 'mensual', label: 'Mensual' },
  { id: 'anual', label: 'Anual' },
];

export const ResumenReportesView: React.FC<ResumenReportesViewProps> = ({
  relevos,
  presentadores,
  motivosPersonalizados = [],
  coordinadoraNombre,
}) => {
  const hoyISO = toISODateLocal(new Date());
  const mesActual = getMesKey(hoyISO);
  const anioActual = hoyISO.slice(0, 4);

  // Lista única de meses (YYYY-MM) con registros para poblar el selector mensual
  const mesesDisponibles = useMemo(() => {
    const set = new Set<string>([mesActual]);
    for (const r of relevos) {
      if (r.fecha) set.add(getMesKey(r.fecha));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [relevos, mesActual]);

  // Lista única de años presentes en la bitácora para poblar el selector anual
  const aniosDisponibles = useMemo(() => {
    const set = new Set<string>([anioActual]);
    for (const r of relevos) {
      if (r.fecha) set.add(r.fecha.slice(0, 4));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [relevos, anioActual]);

  const [periodoTipo, setPeriodoTipo] = useState<PeriodoReporte>('mensual');
  const [fechaDiaria, setFechaDiaria] = useState(hoyISO);
  const [fechaSemanal, setFechaSemanal] = useState(hoyISO);
  const [mesSeleccionado, setMesSeleccionado] = useState(mesActual);
  const [anioSeleccionado, setAnioSeleccionado] = useState(anioActual);
  const [presentadorPDFId, setPresentadorPDFId] = useState<string>('todos');
  const [filtroRRHH, setFiltroRRHH] = useState<'todos' | 'descuento' | 'pendiente' | 'remunerado'>('todos');
  const [avisoImpresion, setAvisoImpresion] = useState(false);

  // Presentadores ordenados alfabéticamente para el selector de alcance PDF
  const presentadoresOrdenados = useMemo(
    () => [...presentadores].sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [presentadores]
  );

  // Presentador elegido cuando el PDF se genera de forma individual
  const presentadorFiltro = useMemo(
    () =>
      presentadorPDFId === 'todos'
        ? null
        : presentadores.find((p) => p.id === presentadorPDFId) ?? null,
    [presentadorPDFId, presentadores]
  );

  const semanaSeleccionada = useMemo(
    () => getSemanaRango(fechaSemanal),
    [fechaSemanal]
  );

  // Etiqueta e identificador del periodo elegido
  const { periodoTitulo, archivoSlug, tituloDesglose } = useMemo(() => {
    if (periodoTipo === 'diario') {
      return {
        periodoTitulo: formatearFechaLarga(fechaDiaria),
        archivoSlug: fechaDiaria,
        tituloDesglose: 'Relevos por programa del día',
      };
    }
    if (periodoTipo === 'semanal') {
      return {
        periodoTitulo: `Semana ${semanaSeleccionada.etiqueta} (${semanaSeleccionada.lunes.slice(0, 4)})`,
        archivoSlug: semanaSeleccionada.lunes,
        tituloDesglose: 'Relevos por día (Lunes a Sábado)',
      };
    }
    if (periodoTipo === 'anual') {
      return {
        periodoTitulo: `Año ${anioSeleccionado}`,
        archivoSlug: anioSeleccionado,
        tituloDesglose: `Relevos por mes (${anioSeleccionado})`,
      };
    }
    return {
      periodoTitulo: formatearMesAnio(mesSeleccionado),
      archivoSlug: mesSeleccionado,
      tituloDesglose: 'Relevos por semana',
    };
  }, [periodoTipo, fechaDiaria, semanaSeleccionada, mesSeleccionado, anioSeleccionado]);

  // Relevos filtrados al periodo elegido
  const relevosPeriodo = useMemo(() => {
    const filtrados = relevos.filter((r) => {
      if (!r.fecha) return false;
      if (periodoTipo === 'diario') return r.fecha === fechaDiaria;
      if (periodoTipo === 'semanal') {
        return (
          r.fecha >= semanaSeleccionada.lunes &&
          r.fecha <= semanaSeleccionada.domingo
        );
      }
      if (periodoTipo === 'anual') return r.fecha.startsWith(`${anioSeleccionado}-`);
      return getMesKey(r.fecha) === mesSeleccionado;
    });
    return ordenarRelevosCronologico(filtrados);
  }, [
    relevos,
    periodoTipo,
    fechaDiaria,
    semanaSeleccionada,
    mesSeleccionado,
    anioSeleccionado,
  ]);

  // KPIs operativos y de soporte documental
  const resumenPeriodo = useMemo(
    () => calcularResumenOperativo(relevosPeriodo),
    [relevosPeriodo]
  );

  // Contadores por presentador en el periodo
  const resumenPresentadores = useMemo(() => {
    const stats = calcularEstadisticasPresentadores(presentadores, relevosPeriodo);
    return stats
      .filter((s) => s.relevosHechos > 0 || s.vecesRelevado > 0)
      .sort((a, b) => {
        if (b.horasCubiertas !== a.horasCubiertas) {
          return b.horasCubiertas - a.horasCubiertas;
        }
        return b.relevosHechos - a.relevosHechos;
      });
  }, [presentadores, relevosPeriodo]);

  // Consolidado documental para Recursos Humanos
  const resumenNomina = useMemo(
    () => calcularResumenRecursosHumanos(relevosPeriodo),
    [relevosPeriodo]
  );

  // Subconjunto de la tabla de nómina según el filtro elegido por RR. HH.
  const nominaFiltrada = useMemo(() => {
    if (filtroRRHH === 'descuento') {
      return resumenNomina.filter((r) => r.evaluarDescuento);
    }
    if (filtroRRHH === 'pendiente') {
      return resumenNomina.filter((r) => r.ausenciasPendientesSoporte > 0);
    }
    if (filtroRRHH === 'remunerado') {
      return resumenNomina.filter((r) => r.ausenciasRemuneradas > 0);
    }
    return resumenNomina;
  }, [resumenNomina, filtroRRHH]);

  // Turnos que quedaron Pendientes o Sin cubrir dentro del corte analizado
  const programasSinResolver = useMemo(
    () => relevosPeriodo.filter((r) => r.estado !== 'Cubierto'),
    [relevosPeriodo]
  );

  // Gráfica 1 dinámica según granularidad (Diario / Semanal / Mensual / Anual)
  const desgloseGrafica: DesgloseBarraReporte[] = useMemo(
    () =>
      construirDesgloseGrafica(
        relevosPeriodo,
        periodoTipo,
        fechaSemanal,
        anioSeleccionado
      ),
    [periodoTipo, relevosPeriodo, fechaSemanal, anioSeleccionado]
  );

  // Gráfica 2: Top presentadores con más horas cubiertas
  const topPresentadoresHoras = useMemo(
    () => resumenPresentadores.filter((p) => p.horasCubiertas > 0).slice(0, 7),
    [resumenPresentadores]
  );

  // Gráfica 3: Motivos de ausencia (oficiales + personalizados)
  const datosPorMotivo = useMemo(() => {
    const listaMotivos: MotivoRelevo[] = [...MOTIVOS_ORDEN];
    const vistos = new Set<string>(listaMotivos);
    const codigosPorMotivo = new Map<string, string>();

    for (const m of motivosPersonalizados) {
      codigosPorMotivo.set(m.motivo, m.codigo);
      if (!vistos.has(m.motivo)) {
        vistos.add(m.motivo);
        listaMotivos.push(m.motivo);
      }
    }

    const conteo = new Map<string, number>();
    for (const m of listaMotivos) conteo.set(m, 0);
    for (const r of relevosPeriodo) {
      if (r.motivoCodigo && !codigosPorMotivo.has(r.motivo)) {
        codigosPorMotivo.set(r.motivo, r.motivoCodigo);
      }
      if (!vistos.has(r.motivo)) {
        vistos.add(r.motivo);
        listaMotivos.push(r.motivo);
      }
      conteo.set(r.motivo, (conteo.get(r.motivo) || 0) + 1);
    }

    return listaMotivos.map((motivo) => ({
      motivo,
      codigo: obtenerCodigoMotivo(
        motivo,
        motivosPersonalizados,
        codigosPorMotivo.get(motivo)
      ),
      cantidad: conteo.get(motivo) || 0,
    }));
  }, [relevosPeriodo, motivosPersonalizados]);

  const maxDesglose = Math.max(1, ...desgloseGrafica.map((s) => s.total));
  const maxHorasPres = Math.max(
    1,
    ...topPresentadoresHoras.map((p) => p.horasCubiertas)
  );
  const maxMotivo = Math.max(1, ...datosPorMotivo.map((m) => m.cantidad));

  /** Descarga el reporte operativo del periodo en PDF (general o de un presentador específico) */
  const handleDescargarPDFGeneral = () => {
    if (!presentadorFiltro) {
      descargarReportePeriodoPDF({
        periodoTipo,
        periodoTitulo,
        archivoSlug,
        coordinadoraNombre,
        resumen: resumenPeriodo,
        tituloDesglose,
        desgloseGrafica,
        resumenPresentadores,
        resumenNomina,
        programasSinResolver,
        relevosPeriodo,
        presentadores,
        presentadorFiltro: null,
        motivosPersonalizados,
      });
      return;
    }

    const relevosIndividual = relevosPeriodo.filter(
      (r) => r.titularId === presentadorFiltro.id || r.relevoId === presentadorFiltro.id
    );
    const relevosAusenciasTitular = relevosPeriodo.filter(
      (r) => r.titularId === presentadorFiltro.id
    );
    const resumenIndividual = calcularResumenOperativo(relevosIndividual);
    const statsIndividual = calcularEstadisticasPresentadores(
      [presentadorFiltro],
      relevosIndividual
    ).filter((s) => s.relevosHechos > 0 || s.vecesRelevado > 0);
    const nominaIndividual = calcularResumenRecursosHumanos(relevosAusenciasTitular);

    descargarReportePeriodoPDF({
      periodoTipo,
      periodoTitulo,
      archivoSlug,
      coordinadoraNombre,
      resumen: resumenIndividual,
      tituloDesglose,
      desgloseGrafica: construirDesgloseGrafica(
        relevosIndividual,
        periodoTipo,
        fechaSemanal,
        anioSeleccionado
      ),
      resumenPresentadores: statsIndividual,
      resumenNomina: nominaIndividual,
      programasSinResolver: relevosIndividual.filter((r) => r.estado !== 'Cubierto'),
      relevosPeriodo: relevosIndividual,
      presentadores,
      presentadorFiltro,
      motivosPersonalizados,
    });
  };

  /** Descarga el informe dedicado para Recursos Humanos en PDF (general o de un presentador específico) */
  const handleDescargarPDFRRHH = () => {
    if (!presentadorFiltro) {
      descargarReporteRecursosHumanosPDF({
        periodoTipo,
        periodoTitulo,
        archivoSlug,
        coordinadoraNombre,
        resumen: resumenPeriodo,
        resumenNomina,
        relevosPeriodo,
        presentadores,
        presentadorFiltro: null,
        motivosPersonalizados,
      });
      return;
    }

    const relevosTitular = relevosPeriodo.filter(
      (r) => r.titularId === presentadorFiltro.id
    );
    descargarReporteRecursosHumanosPDF({
      periodoTipo,
      periodoTitulo,
      archivoSlug,
      coordinadoraNombre,
      resumen: calcularResumenOperativo(relevosTitular),
      resumenNomina: calcularResumenRecursosHumanos(relevosTitular),
      relevosPeriodo: relevosTitular,
      presentadores,
      presentadorFiltro,
      motivosPersonalizados,
    });
  };

  /** Exporta los relevos del periodo seleccionado a CSV para Excel o Google Sheets */
  const handleDescargarCSVPeriodo = () => {
    exportarRelevosCSV(
      relevosPeriodo,
      `onda-viva-${periodoTipo}-${archivoSlug}`
    );
  };

  /** Abre la impresión del navegador y muestra un aviso alternativo si corre en iframe */
  const handleImprimir = () => {
    const enIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    try {
      window.print();
    } catch {
      // Ignorar si el navegador restringe window.print
    }

    if (enIframe) {
      setAvisoImpresion(true);
    }
  };

  /** Desplaza la fecha base del reporte semanal 7 días hacia atrás o adelante */
  const cambiarSemana = (deltaDias: number) => {
    setFechaSemanal(addDaysISO(parseISODateLocal(fechaSemanal), deltaDias));
  };

  return (
    <section className="space-y-6">
      {/* Barra de controles: Granularidad + Selector + Descargas PDF */}
      <div className="no-print space-y-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Selector Diario / Semanal / Mensual / Anual */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              role="group"
              aria-label="Tipo de informe por periodo"
            >
              {PERIODOS.map((p) => {
                const activo = periodoTipo === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriodoTipo(p.id)}
                    className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      activo
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Selector contextual del periodo */}
            {periodoTipo === 'diario' && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="selector-dia"
                  className="text-xs font-semibold text-slate-600"
                >
                  Día:
                </label>
                <input
                  id="selector-dia"
                  type="date"
                  value={fechaDiaria}
                  onChange={(e) => setFechaDiaria(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#F04E2A] focus:outline-none"
                />
              </div>
            )}

            {periodoTipo === 'semanal' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => cambiarSemana(-7)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-slate-700 hover:bg-slate-50"
                  aria-label="Semana anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  id="selector-semana"
                  type="date"
                  aria-label="Fecha dentro de la semana"
                  value={fechaSemanal}
                  onChange={(e) => setFechaSemanal(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#F04E2A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => cambiarSemana(7)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-slate-700 hover:bg-slate-50"
                  aria-label="Semana siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  {semanaSeleccionada.etiqueta}
                </span>
              </div>
            )}

            {periodoTipo === 'mensual' && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="selector-mes"
                  className="text-xs font-semibold text-slate-600"
                >
                  Mes:
                </label>
                <select
                  id="selector-mes"
                  value={mesSeleccionado}
                  onChange={(e) => setMesSeleccionado(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#F04E2A] focus:outline-none"
                >
                  {mesesDisponibles.map((m) => (
                    <option key={m} value={m}>
                      {formatearMesAnio(m)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {periodoTipo === 'anual' && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="selector-anio"
                  className="text-xs font-semibold text-slate-600"
                >
                  Año:
                </label>
                <select
                  id="selector-anio"
                  value={anioSeleccionado}
                  onChange={(e) => setAnioSeleccionado(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#F04E2A] focus:outline-none"
                >
                  {aniosDisponibles.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDescargarCSVPeriodo}
              disabled={relevosPeriodo.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={handleImprimir}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={handleDescargarPDFGeneral}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0B1120] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-4 w-4 text-[#F04E2A]" />
              Descargar PDF
            </button>
            <button
              type="button"
              onClick={handleDescargarPDFRRHH}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#F04E2A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#d93e1b] whitespace-nowrap shrink-0"
            >
              <Briefcase className="h-4 w-4" />
              PDF RR. HH.
            </button>
          </div>
        </div>

        {/* Selector de alcance de informes PDF: General (todos) o Presentador específico */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-slate-700">
              Alcance de los PDF:
            </span>
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5">
              <button
                type="button"
                onClick={() => setPresentadorPDFId('todos')}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  presentadorPDFId === 'todos'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                General (todos)
              </button>
              <button
                type="button"
                onClick={() => {
                  if (presentadorPDFId === 'todos' && presentadoresOrdenados.length > 0) {
                    setPresentadorPDFId(presentadoresOrdenados[0].id);
                  }
                }}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  presentadorPDFId !== 'todos'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                Presentador específico
              </button>
            </div>

            {presentadorPDFId !== 'todos' && (
              <select
                aria-label="Seleccionar presentador para el PDF"
                value={presentadorPDFId}
                onChange={(e) => setPresentadorPDFId(e.target.value)}
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 focus:border-[#F04E2A] focus:outline-none"
              >
                {presentadoresOrdenados.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} · ID{' '}
                    {obtenerNumeroIdentificacionPresentador(p.id, presentadores, p.nombre)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <p className="text-xs text-slate-500">
            Periodo evaluado: <strong className="text-slate-800">{periodoTitulo}</strong> ·{' '}
            <span className="font-mono-num">{relevosPeriodo.length}</span> relevo(s) encontrado(s)
            {presentadorFiltro && (
              <span className="ml-2 inline-block rounded bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700 border border-orange-200">
                PDF individual: {presentadorFiltro.nombre}
              </span>
            )}
          </p>
        </div>

        {avisoImpresion && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Si el navegador bloquea la ventana de impresión dentro de esta vista previa, haz clic
            en <strong>Descargar PDF</strong> o <strong>PDF RR. HH. (Nómina)</strong> para guardar
            el archivo oficial sin restricciones.
          </p>
        )}
      </div>

      {/* Cabecera visible únicamente al imprimir */}
      <div className="hidden print-only border-b-2 border-slate-900 pb-4 mb-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
              Onda Viva · Emisora Digital Juvenil
            </p>
            <h1 className="font-display text-3xl font-bold text-slate-900">
              Informe de Relevos y Nómina — {periodoTitulo}
            </h1>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p>
              Coordinador/a: <strong className="text-slate-900">{coordinadoraNombre}</strong>
            </p>
            <p>Emitido el {formatearFechaCorta(hoyISO)}</p>
          </div>
        </div>
      </div>

      {/* Tarjetas KPI operativas */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total relevos</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-slate-900">
            {resumenPeriodo.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Cubiertos</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-700">
            {resumenPeriodo.cubiertos}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Pendientes</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-amber-700">
            {resumenPeriodo.pendientes}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Sin cubrir</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-orange-600">
            {resumenPeriodo.sinCubrir}
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Horas cubiertas</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-slate-900">
            {formatearHoras(resumenPeriodo.horasTotales)}
          </p>
        </div>
      </div>

      {/* Resumen de documentación de soporte entregada */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Presenta soporte
            </p>
            <p className="mt-1 text-xs text-emerald-900">
              Ausencias con documentación de respaldo entregada y registrada.
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-mono-num text-2xl font-bold text-emerald-800">
              {resumenPeriodo.remunerados}
            </p>
            <p className="font-mono-num text-xs font-semibold text-emerald-700">
              {formatearHoras(resumenPeriodo.horasRemuneradas)}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-red-800">
              No presenta soporte
            </p>
            <p className="mt-1 text-xs text-red-900">
              Ausencias reportadas sin documentación de respaldo adjunta.
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-mono-num text-2xl font-bold text-red-800">
              {resumenPeriodo.noRemunerados}
            </p>
            <p className="font-mono-num text-xs font-semibold text-red-700">
              {formatearHoras(resumenPeriodo.horasNoRemuneradas)}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
              Pendiente por entregar soporte
            </p>
            <p className="mt-1 text-xs text-amber-900">
              Ausencias con documentación pendiente de entrega por el titular.
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-mono-num text-2xl font-bold text-amber-800">
              {resumenPeriodo.pendientesSoporte}
            </p>
            <p className="font-mono-num text-xs font-semibold text-amber-700">
              {formatearHoras(resumenPeriodo.horasPendientesSoporte)}
            </p>
          </div>
        </div>
      </div>

      {/* Gráficas visuales dinámicas según periodo */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 print-break-inside-avoid">
        {/* Gráfica 1 */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {tituloDesglose}
              </h3>
              <p className="text-xs text-slate-500">{periodoTitulo}</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-900" />
                Cubiertos
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
                Pendientes
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-orange-600" />
                Sin cubrir
              </span>
            </div>
          </div>

          {desgloseGrafica.length === 0 || resumenPeriodo.total === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No hay relevos registrados en este periodo.
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <svg
                viewBox={`0 0 ${Math.max(360, desgloseGrafica.length * 64)} 190`}
                className="w-full min-w-[320px] h-52 overflow-visible"
                role="img"
                aria-label={tituloDesglose}
              >
                {[0, 0.5, 1].map((frac, idx) => {
                  const y = 145 - frac * 115;
                  return (
                    <line
                      key={idx}
                      x1="8"
                      x2={Math.max(350, desgloseGrafica.length * 64 - 8)}
                      y1={y}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={frac > 0 ? '3 3' : undefined}
                    />
                  );
                })}

                {desgloseGrafica.map((item, i) => {
                  const gap = Math.max(54, Math.floor(Math.max(360, desgloseGrafica.length * 64) / desgloseGrafica.length));
                  const barW = Math.min(34, gap - 18);
                  const x = i * gap + (gap - barW) / 2;
                  const hCub = (item.cubiertos / maxDesglose) * 115;
                  const hPen = (item.pendientes / maxDesglose) * 115;
                  const hSin = (item.sinCubrir / maxDesglose) * 115;

                  const yCub = 145 - hCub;
                  const yPen = yCub - hPen;
                  const ySin = yPen - hSin;

                  return (
                    <g key={`${item.etiqueta}-${i}`}>
                      {item.cubiertos > 0 && (
                        <rect
                          x={x}
                          y={yCub}
                          width={barW}
                          height={hCub}
                          rx={item.pendientes === 0 && item.sinCubrir === 0 ? 4 : 0}
                          fill="#0f172a"
                        />
                      )}
                      {item.pendientes > 0 && (
                        <rect
                          x={x}
                          y={yPen}
                          width={barW}
                          height={hPen}
                          fill="#fbbf24"
                        />
                      )}
                      {item.sinCubrir > 0 && (
                        <rect
                          x={x}
                          y={ySin}
                          width={barW}
                          height={hSin}
                          rx="4"
                          fill="#ea580c"
                        />
                      )}
                      {item.total > 0 && (
                        <text
                          x={x + barW / 2}
                          y={ySin - 6}
                          textAnchor="middle"
                          className="fill-slate-800 text-[11px] font-bold"
                        >
                          {item.total}
                        </text>
                      )}
                      <text
                        x={x + barW / 2}
                        y={166}
                        textAnchor="middle"
                        className="fill-slate-500 text-[10.5px]"
                      >
                        {item.etiqueta}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Gráfica 2: Top presentadores con más horas cubiertas */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-bold text-slate-900">
            Presentadores con más horas cubiertas
          </h3>
          <p className="text-xs text-slate-500">Acumulado · {periodoTitulo}</p>

          {topPresentadoresHoras.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Aún no hay horas cubiertas en este periodo.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {topPresentadoresHoras.map((item) => {
                const porcentaje = Math.max(
                  6,
                  Math.round((item.horasCubiertas / maxHorasPres) * 100)
                );
                return (
                  <div key={item.presentador.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {item.presentador.nombre}
                      </span>
                      <span className="font-mono-num font-semibold text-slate-700">
                        {formatearHoras(item.horasCubiertas)} ({item.relevosHechos} rel.)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-orange-600 transition-all"
                        style={{ width: `${porcentaje}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Gráfica 3: Motivos de ausencia codificados */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 print-break-inside-avoid">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Relevos por motivo de ausencia · {periodoTitulo}
            </h3>
            <p className="text-xs text-slate-500">
              Clasificación oficial por código de ausencia reportada
            </p>
          </div>
          <span className="text-xs font-mono-num font-semibold text-slate-600">
            {resumenPeriodo.total} registro(s)
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {datosPorMotivo.map((m) => {
            const pct = Math.round((m.cantidad / maxMotivo) * 100);
            return (
              <div
                key={m.motivo}
                className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 space-y-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    <span className="mr-1 font-mono-num text-[10px] font-bold text-orange-700">
                      {m.codigo}
                    </span>
                    {m.motivo}
                  </span>
                  <span className="font-mono-num text-sm font-bold text-slate-900">
                    {m.cantidad}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-slate-900"
                    style={{ width: `${m.cantidad > 0 ? Math.max(10, pct) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* INFORME DEDICADO PARA RECURSOS HUMANOS */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white print-break-inside-avoid">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-[#0B1120] px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#F04E2A]">
              Área de Recursos Humanos · Consolidado general
            </p>
            <h3 className="font-display text-2xl font-bold text-white">
              Consolidado de soportes por presentador · {periodoTitulo}
            </h3>
            <p className="mt-0.5 text-xs text-slate-300">
              Relación de ausencias y estado de entrega de soporte documental para el área de Recursos Humanos.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDescargarPDFRRHH}
            className="no-print inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg bg-[#F04E2A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#d93e1b] whitespace-nowrap"
          >
            <FileDown className="h-4 w-4" />
            Descargar PDF RR. HH.
          </button>
        </div>

        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setFiltroRRHH('todos')}
              className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                filtroRRHH === 'todos'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todos ({resumenNomina.length})
            </button>
            <button
              type="button"
              onClick={() => setFiltroRRHH('descuento')}
              className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                filtroRRHH === 'descuento'
                  ? 'bg-white text-red-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sin soporte ({resumenNomina.filter((r) => r.evaluarDescuento).length})
            </button>
            <button
              type="button"
              onClick={() => setFiltroRRHH('pendiente')}
              className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                filtroRRHH === 'pendiente'
                  ? 'bg-white text-amber-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pendiente ({resumenNomina.filter((r) => r.ausenciasPendientesSoporte > 0).length})
            </button>
            <button
              type="button"
              onClick={() => setFiltroRRHH('remunerado')}
              className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                filtroRRHH === 'remunerado'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Con soporte ({resumenNomina.filter((r) => r.ausenciasRemuneradas > 0).length})
            </button>
          </div>
          <span className="text-xs text-slate-500">
            Total horas sin soporte:{' '}
            <strong className="font-mono-num text-red-700">
              {formatearHoras(resumenPeriodo.horasNoRemuneradas)}
            </strong>
          </span>
        </div>

        {nominaFiltrada.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            No hay ausencias registradas con este filtro en el periodo seleccionado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Número de ident.</th>
                  <th className="px-4 py-3 font-semibold">Presentador titular</th>
                  <th className="px-4 py-3 font-semibold text-right">Número de aus.</th>
                  <th className="px-4 py-3 font-semibold text-right">Con soporte</th>
                  <th className="px-4 py-3 font-semibold text-right">Sin soporte</th>
                  <th className="px-4 py-3 font-semibold text-right">Pendiente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {nominaFiltrada.map((row) => (
                  <tr key={row.titularId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono-num text-slate-600">
                      {obtenerNumeroIdentificacionPresentador(
                        row.titularId,
                        presentadores,
                        row.titularNombre
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {row.titularNombre}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num">
                      {row.totalAusencias}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-emerald-700">
                      {row.ausenciasRemuneradas} ({formatearHoras(row.horasRemuneradas)})
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold text-red-700">
                      {row.ausenciasNoRemuneradas} ({formatearHoras(row.horasNoRemuneradas)})
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold text-amber-700">
                      {row.ausenciasPendientesSoporte} ({formatearHoras(row.horasPendientesSoporte)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Tabla de horas cubiertas y relevos por presentador */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white print-break-inside-avoid">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900">
            Horas cubiertas y relevos por presentador · {periodoTitulo}
          </h3>
        </div>
        {resumenPresentadores.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            No hay movimientos de presentadores en este periodo.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2.5 font-semibold">Presentador</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Relevos cubiertos</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Horas cubiertas</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Veces relevado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resumenPresentadores.map((st) => (
                  <tr key={st.presentador.id}>
                    <td className="px-3 py-2 font-semibold text-slate-900">
                      {st.presentador.nombre}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num">
                      {st.relevosHechos}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num">
                      {formatearHoras(st.horasCubiertas)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num">
                      {st.vecesRelevado}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Programas pendientes o sin cubrir */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 print-break-inside-avoid">
        <h3 className="text-base font-bold text-slate-900">
          Programas pendientes o sin cubrir · {periodoTitulo}
        </h3>
        {programasSinResolver.length === 0 ? (
          <p className="mt-2 text-xs text-emerald-700 font-medium">
            Todos los programas registrados en este periodo quedaron cubiertos.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {programasSinResolver.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-900">
                    {r.programaNombre}
                  </span>{' '}
                  ·{' '}
                  <span className="font-mono-num text-slate-600">
                    {formatearFechaCorta(r.fecha)} (
                    {formatearRangoHorario(r.horaInicio, r.horaFin)})
                  </span>{' '}
                  · Titular: {r.titularNombre} ·{' '}
                  {(() => {
                    const sop = obtenerEstadoSoporte(r);
                    return (
                      <span
                        className={
                          sop === 'Si'
                            ? 'text-emerald-700 font-semibold'
                            : sop === 'No'
                            ? 'text-red-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {etiquetaSoportePago(sop)}
                      </span>
                    );
                  })()}
                </div>
                <StatusBadge estado={r.estado} detallado />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Detalle tabular para el reporte */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white print-break-inside-avoid">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900">
            Detalle completo de relevos · {periodoTitulo} ({relevosPeriodo.length})
          </h3>
        </div>
        {relevosPeriodo.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            Sin registros en el periodo seleccionado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2.5 font-semibold">Fecha</th>
                  <th className="px-3 py-2.5 font-semibold">Programa</th>
                  <th className="px-3 py-2.5 font-semibold">Horario</th>
                  <th className="px-3 py-2.5 font-semibold">Titular</th>
                  <th className="px-3 py-2.5 font-semibold">Relevo</th>
                  <th className="px-3 py-2.5 font-semibold">Motivo de ausencia</th>
                  <th className="px-3 py-2.5 font-semibold">Soporte</th>
                  <th className="px-3 py-2.5 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {relevosPeriodo.map((r) => {
                  const soporte = obtenerEstadoSoporte(r);
                  return (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                        {formatearFechaCorta(r.fecha)}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        {r.programaNombre}
                      </td>
                      <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                        {formatearRangoHorario(r.horaInicio, r.horaFin)}
                      </td>
                      <td className="px-3 py-2">{r.titularNombre}</td>
                      <td className="px-3 py-2 font-medium">
                        {r.relevoNombre || '—'}
                      </td>
                      <td className="px-3 py-2">
                        <span className="mr-1 font-mono-num text-[10px] font-bold text-slate-600">
                          {obtenerCodigoMotivo(r.motivo, motivosPersonalizados, r.motivoCodigo)}
                        </span>
                        {r.motivo}
                      </td>
                      <td
                        className={`px-3 py-2 font-semibold whitespace-nowrap ${
                          soporte === 'Si'
                            ? 'text-emerald-700'
                            : soporte === 'No'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {etiquetaSoportePago(soporte)}
                      </td>
                      <td className="px-3 py-2 font-semibold">{r.estado}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
