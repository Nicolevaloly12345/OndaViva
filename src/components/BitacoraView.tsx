/**
 * Vista principal de la Bitácora de Relevos:
 * - Muestra todos los relevos ordenados del más reciente al más antiguo
 * - Permite filtrar por estado, presentador, programa, fechas y "Mis turnos"
 * - Incluye exportación directa a CSV para Excel/Google Sheets, ficha detallada y auditoría
 */
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Clock,
  Copy,
  Edit3,
  Eye,
  FileSpreadsheet,
  History,
  MessageSquareText,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  ChoqueHorario,
  EstadoRelevo,
  FiltrosBitacora,
  MotivoPersonalizado,
  Presentador,
  Programa,
  Relevo,
} from '../types/bitacora';
import { exportarRelevosCSV } from '../utils/csvExport';
import {
  calcularDuracionHoras,
  formatearFechaCorta,
  formatearFechaLarga,
  formatearHoras,
  formatearRangoHorario,
  getNombreDia,
  toISODateLocal,
} from '../utils/dateUtils';
import {
  etiquetaSoportePago,
  filtrarRelevos,
  obtenerCodigoMotivo,
  obtenerEstadoSoporte,
} from '../utils/relevoLogic';
import {
  generarParteWhatsApp,
  PeriodoParteWhatsApp,
} from '../utils/whatsappReport';
import { StatusBadge } from './StatusBadge';

/** Propiedades de la vista principal de la bitácora y sus acciones rápidas */
interface BitacoraViewProps {
  relevos: Relevo[];
  presentadores: Presentador[];
  programas: Programa[];
  choques: ChoqueHorario[];
  motivosPersonalizados?: MotivoPersonalizado[];
  filtros: FiltrosBitacora;
  usuarioNombre: string;
  miPresentadorId: string;
  onSeleccionarMiPresentador: (presentadorId: string) => void;
  onCambiarFiltros: (nuevos: FiltrosBitacora) => void;
  onNuevoRelevo: () => void;
  onEditarRelevo: (relevo: Relevo) => void;
  onCambiarEstadoRapido: (relevo: Relevo, nuevoEstado: EstadoRelevo) => void;
  onSolicitarEliminar: (relevo: Relevo) => void;
  onAbrirDisponibilidad: () => void;
  onIrAGraficasYPDF: () => void;
}

/** Opciones de pestañas rápidas para filtrar la bitácora por estado */
const ESTADOS_FILTRO: ('Todos' | EstadoRelevo)[] = [
  'Todos',
  'Pendiente',
  'Cubierto',
  'Sin cubrir',
];

/** Normaliza nombres eliminando tildes y mayúsculas para emparejar con la cuenta del usuario */
function normalizarNombre(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/** Formatea marcas de tiempo ISO del historial de auditoría en formato local legible */
function formatearFechaHoraAudit(iso: string): string {
  try {
    return new Date(iso).toLocaleString('es-CO', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const BitacoraView: React.FC<BitacoraViewProps> = ({
  relevos,
  presentadores,
  programas,
  choques,
  motivosPersonalizados = [],
  filtros,
  usuarioNombre,
  miPresentadorId,
  onSeleccionarMiPresentador,
  onCambiarFiltros,
  onNuevoRelevo,
  onEditarRelevo,
  onCambiarEstadoRapido,
  onSolicitarEliminar,
  onAbrirDisponibilidad,
  onIrAGraficasYPDF,
}) => {
  const [fichaSeleccionada, setFichaSeleccionada] = useState<Relevo | null>(null);
  const [avisoCopiado, setAvisoCopiado] = useState(false);
  const [csvDescargado, setCsvDescargado] = useState(false);
  const [selectorMiTurnoAbierto, setSelectorMiTurnoAbierto] = useState(false);
  const [modalParteAbierto, setModalParteAbierto] = useState(false);
  const [periodoParte, setPeriodoParte] = useState<PeriodoParteWhatsApp>('hoy');
  const [parteCopiado, setParteCopiado] = useState(false);

  // Detecta el presentador vinculado a la sesión actual (guardado o por coincidencia de nombre)
  const presentadorAutoMatch = useMemo(() => {
    if (miPresentadorId) {
      const guardado = presentadores.find((p) => p.id === miPresentadorId);
      if (guardado) return guardado;
    }
    const uNorm = normalizarNombre(usuarioNombre);
    if (!uNorm) return null;
    return (
      presentadores.find((p) => normalizarNombre(p.nombre) === uNorm) || null
    );
  }, [miPresentadorId, presentadores, usuarioNombre]);

  const misTurnosActivo = Boolean(
    presentadorAutoMatch && filtros.presentadorId === presentadorAutoMatch.id
  );

  /** Activa o desactiva el filtro "Mis turnos", o abre el selector si aún no hay perfil asociado */
  const handleToggleMisTurnos = () => {
    if (presentadorAutoMatch) {
      onCambiarFiltros({
        ...filtros,
        presentadorId: misTurnosActivo ? 'Todos' : presentadorAutoMatch.id,
      });
      setSelectorMiTurnoAbierto(false);
    } else {
      setSelectorMiTurnoAbierto((prev) => !prev);
    }
  };

  /** Copia al portapapeles un aviso puntual de relevo listo para enviar por chat */
  const handleCopiarMensaje = async (r: Relevo) => {
    const horario = formatearRangoHorario(r.horaInicio, r.horaFin);
    const fechaTxt = formatearFechaLarga(r.fecha);
    const soporte = obtenerEstadoSoporte(r);
    const remTexto = etiquetaSoportePago(soporte);
    const codigo = obtenerCodigoMotivo(r.motivo, motivosPersonalizados, r.motivoCodigo);
    const mensaje =
      r.estado === 'Cubierto' && r.relevoNombre
        ? `Onda Viva · Confirmación de relevo: ${r.relevoNombre} cubrirá a ${r.titularNombre} en "${r.programaNombre}" el ${fechaTxt} (${horario}). Motivo de ausencia: [${codigo}] ${r.motivo} · ${remTexto}.`
        : `Onda Viva · Relevo ${r.estado.toUpperCase()}: "${r.programaNombre}" el ${fechaTxt} (${horario}). Titular ausente: ${r.titularNombre}. Motivo de ausencia: [${codigo}] ${r.motivo} · ${remTexto}.`;

    try {
      await navigator.clipboard.writeText(mensaje);
      setAvisoCopiado(true);
      setTimeout(() => setAvisoCopiado(false), 2500);
    } catch {
      // Silencioso si el navegador restringe portapapeles
    }
  };

  /** Filtra y ordena los relevos del más reciente al más antiguo según los filtros activos */
  const relevosFiltrados = useMemo(
    () => filtrarRelevos(relevos, filtros, motivosPersonalizados),
    [relevos, filtros, motivosPersonalizados]
  );

  /** Descarga la vista actual de relevos en formato CSV para Excel o Google Sheets */
  const handleExportarCSV = () => {
    const fechaSlug = toISODateLocal(new Date());
    exportarRelevosCSV(relevosFiltrados, `onda-viva-bitacora-${fechaSlug}`);
    setCsvDescargado(true);
    setTimeout(() => setCsvDescargado(false), 2500);
  };

  /** Parte operativo formateado para WhatsApp / Dirección */
  const parteWhatsApp = useMemo(
    () =>
      generarParteWhatsApp({
        tipo: periodoParte,
        relevosTodos: relevos,
        relevosFiltrados,
        coordinadoraNombre: usuarioNombre,
      }),
    [periodoParte, relevos, relevosFiltrados, usuarioNombre]
  );

  /** Copia al portapapeles el resumen consolidado de WhatsApp para el periodo seleccionado */
  const handleCopiarParteWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(parteWhatsApp.texto);
      setParteCopiado(true);
      setTimeout(() => setParteCopiado(false), 2500);
    } catch {
      // Silencioso si el navegador restringe el portapapeles
    }
  };

  // Mapa rápido de IDs de relevos con choque de horario
  const idsConChoque = useMemo(() => {
    const set = new Set<string>();
    for (const c of choques) {
      set.add(c.relevoA.id);
      set.add(c.relevoB.id);
    }
    return set;
  }, [choques]);

  const hayFiltrosActivos =
    filtros.busqueda.trim() !== '' ||
    filtros.presentadorId !== 'Todos' ||
    filtros.programaId !== 'Todos' ||
    filtros.estado !== 'Todos' ||
    filtros.fechaDesde !== '' ||
    filtros.fechaHasta !== '';

  /** Restablece todos los filtros de búsqueda de la bitácora a su estado inicial */
  const limpiarFiltros = () => {
    onCambiarFiltros({
      busqueda: '',
      presentadorId: 'Todos',
      programaId: 'Todos',
      estado: 'Todos',
      fechaDesde: '',
      fechaHasta: '',
    });
  };

  return (
    <section className="space-y-4">
      {/* Barra de búsqueda y filtros */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Filtro rápido de estado */}
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
            role="group"
            aria-label="Filtrar por estado"
          >
            {ESTADOS_FILTRO.map((est) => {
              const activo = filtros.estado === est;
              return (
                <button
                  key={est}
                  type="button"
                  onClick={() => onCambiarFiltros({ ...filtros, estado: est })}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activo
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {est}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMisTurnos}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                misTurnosActivo
                  ? 'border-[#F04E2A] bg-orange-50 text-[#F04E2A]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              {presentadorAutoMatch
                ? misTurnosActivo
                  ? `Mis turnos (${presentadorAutoMatch.nombre})`
                  : 'Mis turnos'
                : 'Mis turnos'}
            </button>
            <button
              type="button"
              onClick={onAbrirDisponibilidad}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Users className="h-3.5 w-3.5 text-[#F04E2A]" />
              ¿Quién puede cubrir?
            </button>
            {hayFiltrosActivos && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Limpiar filtros
              </button>
            )}
            <button
              type="button"
              onClick={handleExportarCSV}
              disabled={relevosFiltrados.length === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap"
            >
              {csvDescargado ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  CSV descargado
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  Exportar CSV
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setParteCopiado(false);
                setModalParteAbierto(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 whitespace-nowrap"
            >
              <MessageSquareText className="h-3.5 w-3.5 text-emerald-700" />
              Parte WhatsApp
            </button>
            <button
              type="button"
              onClick={onIrAGraficasYPDF}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0B1120] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5 text-[#F04E2A]" />
              Gráficas y reporte PDF
            </button>
          </div>
        </div>

        {/* Selector de identidad para "Mis turnos" cuando el usuario no coincide automáticamente */}
        {selectorMiTurnoAbierto && (
          <div className="flex flex-col gap-2 rounded-lg border border-orange-200 bg-orange-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-800">
              Elige con cuál presentador del equipo quieres filtrar <strong>Mis turnos</strong>:
            </p>
            <div className="flex items-center gap-2">
              <select
                aria-label="Seleccionar mi perfil de presentador"
                value={miPresentadorId}
                onChange={(e) => {
                  const idElegido = e.target.value;
                  onSeleccionarMiPresentador(idElegido);
                  if (idElegido) {
                    onCambiarFiltros({ ...filtros, presentadorId: idElegido });
                    setSelectorMiTurnoAbierto(false);
                  }
                }}
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
              >
                <option value="">Selecciona tu nombre...</option>
                {presentadores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setSelectorMiTurnoAbierto(false)}
                className="rounded p-1 text-slate-500 hover:text-slate-800"
                aria-label="Cerrar selector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Controles detallados: texto, presentador, programa, fechas */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filtros.busqueda}
              onChange={(e) =>
                onCambiarFiltros({ ...filtros, busqueda: e.target.value })
              }
              placeholder="Buscar nota, nombre..."
              aria-label="Buscar en relevos"
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>

          <select
            aria-label="Filtrar por presentador"
            value={filtros.presentadorId}
            onChange={(e) =>
              onCambiarFiltros({ ...filtros, presentadorId: e.target.value })
            }
            className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
          >
            <option value="Todos">Todos los presentadores</option>
            {presentadores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por programa"
            value={filtros.programaId}
            onChange={(e) =>
              onCambiarFiltros({ ...filtros, programaId: e.target.value })
            }
            className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
          >
            <option value="Todos">Todos los programas</option>
            {programas.map((prog) => (
              <option key={prog.id} value={prog.id}>
                {prog.nombre}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <label htmlFor="filtro-desde" className="text-[11px] font-medium text-slate-500 shrink-0">
              Desde
            </label>
            <input
              id="filtro-desde"
              type="date"
              value={filtros.fechaDesde}
              onChange={(e) =>
                onCambiarFiltros({ ...filtros, fechaDesde: e.target.value })
              }
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="filtro-hasta" className="text-[11px] font-medium text-slate-500 shrink-0">
              Hasta
            </label>
            <input
              id="filtro-hasta"
              type="date"
              value={filtros.fechaHasta}
              onChange={(e) =>
                onCambiarFiltros({ ...filtros, fechaHasta: e.target.value })
              }
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>
        </div>
      </div>

      {/* Estado vacío */}
      {relevosFiltrados.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="font-display text-2xl font-bold text-slate-900">
            {relevos.length === 0
              ? 'La bitácora está vacía'
              : 'No hay relevos con esos filtros'}
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            {relevos.length === 0
              ? 'Registra el primer relevo de Onda Viva para llevar la cuenta de horarios, presentadores y horas cubiertas.'
              : 'Prueba quitando o ajustando los filtros para ver los demás registros.'}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {relevos.length === 0 ? (
              <button
                type="button"
                onClick={onNuevoRelevo}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700"
              >
                <Plus className="h-4 w-4" />
                Registrar primer relevo
              </button>
            ) : (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Mostrar todos los relevos
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Tabla en computador (del más reciente al más antiguo) */}
          <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-4 py-3">Fecha y horario</th>
                    <th className="px-4 py-3">Programa</th>
                    <th className="px-4 py-3">Titular · quien falta</th>
                    <th className="px-4 py-3">Relevo · quien cubre</th>
                    <th className="px-4 py-3">Motivo de ausencia y soporte</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {relevosFiltrados.map((r) => {
                    const tieneChoque = idsConChoque.has(r.id);
                    const dur = calcularDuracionHoras(r.horaInicio, r.horaFin);
                    return (
                      <tr
                        key={r.id}
                        className={`transition-colors hover:bg-slate-50/80 ${
                          tieneChoque ? 'bg-red-50/50' : ''
                        }`}
                      >
                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <div className="font-semibold text-slate-900 tabular-nums">
                            {formatearFechaCorta(r.fecha)}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 capitalize">
                            {getNombreDia(r.fecha)} ·{' '}
                            <span className="font-mono-num">
                              {formatearRangoHorario(r.horaInicio, r.horaFin)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] font-mono-num text-slate-400">
                            {formatearHoras(dur)}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="font-semibold text-slate-900">
                            {r.programaNombre}
                          </div>
                          {tieneChoque && (
                            <div className="mt-1 inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Choque de horario
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top font-medium text-slate-800">
                          {r.titularNombre}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          {r.estado === 'Cubierto' && r.relevoNombre ? (
                            <span className="font-semibold text-slate-900">
                              {r.relevoNombre}
                            </span>
                          ) : r.estado === 'Pendiente' ? (
                            <button
                              type="button"
                              onClick={() => onEditarRelevo(r)}
                              className="inline-flex items-center gap-1 rounded-md border border-orange-300 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-100 whitespace-nowrap"
                            >
                              <Sparkles className="h-3 w-3" />
                              Sugerir relevo
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Sin relevo</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top max-w-[270px]">
                          <div className="flex items-start gap-1.5 text-xs font-semibold text-slate-800">
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-700">
                              {obtenerCodigoMotivo(r.motivo, motivosPersonalizados, r.motivoCodigo)}
                            </span>
                            <span>{r.motivo}</span>
                          </div>
                          {(() => {
                            const soporte = obtenerEstadoSoporte(r);
                            return (
                              <div
                                className={`mt-1 text-[11px] font-semibold ${
                                  soporte === 'Si'
                                    ? 'text-emerald-700'
                                    : soporte === 'No'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                                }`}
                              >
                                {etiquetaSoportePago(soporte)}
                              </div>
                            );
                          })()}
                          {r.observaciones && (
                            <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                              {r.observaciones}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top space-y-1.5">
                          <StatusBadge estado={r.estado} />
                          <div className="flex flex-wrap items-center gap-1">
                            {(['Cubierto', 'Pendiente', 'Sin cubrir'] as EstadoRelevo[])
                              .filter((est) => est !== r.estado)
                              .map((est) => (
                                <button
                                  key={est}
                                  type="button"
                                  onClick={() => onCambiarEstadoRapido(r, est)}
                                  title={`Cambiar a ${est} en 1 clic`}
                                  className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 transition-colors hover:border-[#F04E2A]/60 hover:text-[#F04E2A] whitespace-nowrap"
                                >
                                  → {est}
                                </button>
                              ))}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setFichaSeleccionada(r)}
                              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                              title="Ver ficha de 8 datos"
                              aria-label={`Ver ficha de ${r.programaNombre}`}
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditarRelevo(r)}
                              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                              title="Editar relevo"
                              aria-label={`Editar relevo de ${r.programaNombre}`}
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSolicitarEliminar(r)}
                              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                              title="Eliminar relevo"
                              aria-label={`Eliminar relevo de ${r.programaNombre}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Vista en tarjetas tipo Ficha de 8 datos para celular */}
          <div className="space-y-3 md:hidden">
            {relevosFiltrados.map((r) => {
              const tieneChoque = idsConChoque.has(r.id);
              return (
                <article
                  key={r.id}
                  className={`overflow-hidden rounded-xl border ${
                    tieneChoque
                      ? 'border-red-300 bg-red-50/30'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between bg-slate-900 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-orange-400">
                    <span>Ficha de relevo</span>
                    <span className="text-slate-300 normal-case font-normal">
                      {formatearHoras(calcularDuracionHoras(r.horaInicio, r.horaFin))}
                    </span>
                  </div>

                  <div className="p-4 space-y-3">
                    {tieneChoque && (
                      <div className="inline-flex items-center gap-1.5 rounded-md bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Choque de horario detectado
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Fecha
                        </span>
                        <span className="font-semibold text-slate-900">
                          {formatearFechaLarga(r.fecha)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Programa
                        </span>
                        <span className="font-semibold text-slate-900">
                          {r.programaNombre}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Horario
                        </span>
                        <span className="font-mono-num font-semibold text-slate-900">
                          {formatearRangoHorario(r.horaInicio, r.horaFin)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Estado
                        </span>
                        <div className="mt-0.5">
                          <StatusBadge estado={r.estado} />
                        </div>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Titular · quien falta
                        </span>
                        <span className="font-semibold text-slate-900">
                          {r.titularNombre}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Relevo · quien cubre
                        </span>
                        <span className="font-semibold text-slate-900">
                          {r.relevoNombre || 'Sin asignar'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Motivo de ausencia y soporte
                        </span>
                        <span className="font-semibold text-slate-800">
                          [{obtenerCodigoMotivo(r.motivo, motivosPersonalizados, r.motivoCodigo)}] {r.motivo}
                        </span>
                        {(() => {
                          const soporte = obtenerEstadoSoporte(r);
                          return (
                            <span
                              className={`block text-[11px] font-semibold ${
                                soporte === 'Si'
                                  ? 'text-emerald-700'
                                  : soporte === 'No'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {etiquetaSoportePago(soporte)}
                            </span>
                          );
                        })()}
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Observaciones
                        </span>
                        <span className="text-slate-600">
                          {r.observaciones || 'Sin observaciones'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-1">
                        {(['Cubierto', 'Pendiente', 'Sin cubrir'] as EstadoRelevo[])
                          .filter((est) => est !== r.estado)
                          .map((est) => (
                            <button
                              key={est}
                              type="button"
                              onClick={() => onCambiarEstadoRapido(r, est)}
                              className="min-h-[34px] rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700"
                            >
                              → {est}
                            </button>
                          ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFichaSeleccionada(r)}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ficha
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditarRelevo(r)}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => onSolicitarEliminar(r)}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Borrar
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Modal de Ficha de Relevo (8 datos exactos de la diapositiva) */}
      {fichaSeleccionada && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ficha-modal-title"
        >
          <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-slate-900 px-6 py-3.5 text-white">
              <h3
                id="ficha-modal-title"
                className="text-xs font-bold uppercase tracking-wider text-orange-400"
              >
                Ficha de relevo · 8 datos
              </h3>
              <button
                type="button"
                onClick={() => setFichaSeleccionada(null)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Cerrar ficha"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Fecha
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {formatearFechaLarga(fichaSeleccionada.fecha)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Programa
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {fichaSeleccionada.programaNombre}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Horario
                </p>
                <p className="mt-1 text-base font-bold text-slate-900 font-mono-num">
                  {formatearRangoHorario(
                    fichaSeleccionada.horaInicio,
                    fichaSeleccionada.horaFin
                  )}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Estado
                </p>
                <div className="mt-1.5">
                  <StatusBadge estado={fichaSeleccionada.estado} detallado />
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Titular · quien falta
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {fichaSeleccionada.titularNombre}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Relevo · quien cubre
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {fichaSeleccionada.relevoNombre || 'Aún sin asignar'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Motivo de ausencia y soporte
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  <span className="mr-1.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-xs font-bold text-slate-700">
                    {obtenerCodigoMotivo(
                      fichaSeleccionada.motivo,
                      motivosPersonalizados,
                      fichaSeleccionada.motivoCodigo
                    )}
                  </span>
                  {fichaSeleccionada.motivo}
                </p>
                {(() => {
                  const soporte = obtenerEstadoSoporte(fichaSeleccionada);
                  return (
                    <p
                      className={`mt-0.5 text-xs font-semibold ${
                        soporte === 'Si'
                          ? 'text-emerald-700'
                          : soporte === 'No'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {etiquetaSoportePago(soporte)}
                    </p>
                  );
                })()}
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Observaciones
                </p>
                <p className="mt-1 text-sm font-medium text-slate-700">
                  {fichaSeleccionada.observaciones || 'Sin observaciones adicionales.'}
                </p>
              </div>
            </div>

            {/* Historial de cambios (Auditoría) */}
            <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <History className="h-3.5 w-3.5 text-[#F04E2A]" />
                  Historial de cambios (auditoría)
                </p>
                <span className="text-[11px] text-slate-500">
                  Registrado: {formatearFechaHoraAudit(fichaSeleccionada.creadoEn)}
                  {fichaSeleccionada.creadoPor ? ` por ${fichaSeleccionada.creadoPor}` : ''}
                </span>
              </div>

              {fichaSeleccionada.historial && fichaSeleccionada.historial.length > 0 ? (
                <ul className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                  {fichaSeleccionada.historial.map((h) => (
                    <li
                      key={h.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900">{h.accion}</span>
                        <span className="text-slate-600"> · {h.detalle}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 shrink-0">
                        <Clock className="h-3 w-3" />
                        {formatearFechaHoraAudit(h.fechaHora)} · {h.usuario}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">
                  Registro base inicializado en la bitácora sin ediciones posteriores.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => handleCopiarMensaje(fichaSeleccionada)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                {avisoCopiado ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Aviso copiado para chat
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                    Copiar aviso para chat
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = fichaSeleccionada;
                    setFichaSeleccionada(null);
                    onEditarRelevo(target);
                  }}
                  className="min-h-[40px] rounded-lg bg-[#0B1120] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Editar ficha
                </button>
                <button
                  type="button"
                  onClick={() => setFichaSeleccionada(null)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Parte Diario / Semanal para WhatsApp y Dirección */}
      {modalParteAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="parte-whatsapp-title"
        >
          <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0B1120] px-6 py-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#F04E2A]">
                  Cierre rápido de coordinación
                </p>
                <h3
                  id="parte-whatsapp-title"
                  className="font-display text-2xl font-bold tracking-tight"
                >
                  Parte operativo para WhatsApp o Dirección
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalParteAbierto(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Cerrar parte operativo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Selector de alcance del parte */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { id: 'hoy', label: 'Hoy' },
                      { id: 'semana', label: 'Esta semana' },
                      { id: 'filtrado', label: 'Vista filtrada' },
                    ] as { id: PeriodoParteWhatsApp; label: string }[]
                  ).map((op) => {
                    const activo = periodoParte === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => {
                          setPeriodoParte(op.id);
                          setParteCopiado(false);
                        }}
                        className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                          activo
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {op.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="rounded-md bg-slate-100 px-2.5 py-1 text-slate-700">
                    {parteWhatsApp.total} novedad(es)
                  </span>
                  <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-emerald-800">
                    {parteWhatsApp.cubiertos} cubiertos
                  </span>
                  {parteWhatsApp.pendientes > 0 && (
                    <span className="rounded-md bg-amber-50 px-2.5 py-1 text-amber-800">
                      {parteWhatsApp.pendientes} pendientes
                    </span>
                  )}
                  {parteWhatsApp.soportesPendientes > 0 && (
                    <span className="rounded-md bg-orange-50 px-2.5 py-1 text-orange-800">
                      {parteWhatsApp.soportesPendientes} soporte(s) faltante(s)
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="parte-whatsapp-preview"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Mensaje listo para pegar en WhatsApp ({parteWhatsApp.tituloPeriodo}):
                </label>
                <textarea
                  id="parte-whatsapp-preview"
                  readOnly
                  rows={11}
                  value={parteWhatsApp.texto}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-800 font-mono-num focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-6 py-3.5">
              <p className="text-[11px] text-slate-500">
                Incluye formato con negritas para WhatsApp y códigos oficiales de ausencia.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalParteAbierto(false)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={handleCopiarParteWhatsApp}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#F04E2A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#d93e1b]"
                >
                  {parteCopiado ? (
                    <>
                      <Check className="h-4 w-4" />
                      Copiado para WhatsApp
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copiar parte
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
