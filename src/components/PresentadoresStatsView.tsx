import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Edit3,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { Presentador, Programa, Relevo } from '../types/bitacora';
import {
  formatearHoras,
  formatearRangoHorario,
  getSemanaRango,
  toISODateLocal,
  validarHorarioProgramaTradicional,
} from '../utils/dateUtils';
import {
  calcularEstadisticasPresentadores,
  MAX_RELEVOS_POR_SEMANA,
  obtenerTodosTitularesPrograma,
} from '../utils/relevoLogic';

/** Propiedades de la vista de equipo, equidad y administración de catálogos */
interface PresentadoresStatsViewProps {
  presentadores: Presentador[];
  programas: Programa[];
  relevos: Relevo[];
  onAgregarPresentador: (datos: Omit<Presentador, 'id'>) => void;
  onEditarPresentador: (presentador: Presentador) => void;
  onSolicitarEliminarPresentador: (presentador: Presentador) => void;
  onAgregarPrograma: (datos: Omit<Programa, 'id'>) => void;
  onEditarPrograma: (programa: Programa) => void;
  onSolicitarEliminarPrograma: (programa: Programa) => void;
}

/** Subpestañas disponibles dentro de Equipo y Equidad */
type SubTab = 'equidad' | 'presentadores' | 'programas';

/**
 * Vista de Equipo y Equidad:
 * - Muestra contadores de relevos hechos, recibidos, horas y saldo de equidad
 * - Controla visualmente la regla de descanso (máximo 3 relevos por semana)
 * - Permite agregar, editar y eliminar presentadores y programas sin tocar el código
 */
export const PresentadoresStatsView: React.FC<PresentadoresStatsViewProps> = ({
  presentadores,
  programas,
  relevos,
  onAgregarPresentador,
  onEditarPresentador,
  onSolicitarEliminarPresentador,
  onAgregarPrograma,
  onEditarPrograma,
  onSolicitarEliminarPrograma,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('equidad');
  const [busqueda, setBusqueda] = useState('');
  const [filtroDescanso, setFiltroDescanso] = useState<'todos' | 'disponibles' | 'descanso'>('todos');
  const [orden, setOrden] = useState<'hechos' | 'equidadDesc' | 'equidadAsc' | 'nombre'>('hechos');

  // Estados para formulario de Presentador (Nivel 2)
  const [editPresId, setEditPresId] = useState<string | null>(null);
  const [presNombre, setPresNombre] = useState('');
  const [presEspecialidad, setPresEspecialidad] = useState('');
  const [presActivo, setPresActivo] = useState(true);

  // Estados para formulario de Programa (Nivel 2)
  const [editProgId, setEditProgId] = useState<string | null>(null);
  const [progNombre, setProgNombre] = useState('');
  const [progInicio, setProgInicio] = useState('07:00');
  const [progFin, setProgFin] = useState('08:00');
  const [progDias, setProgDias] = useState('Lunes a viernes');
  const [progTitular, setProgTitular] = useState('');
  const [progSecundario, setProgSecundario] = useState('');
  const [progAlterno, setProgAlterno] = useState('');
  const [progAlternoSecundario, setProgAlternoSecundario] = useState('');

  const hoyISO = toISODateLocal(new Date());
  const semanaActual = getSemanaRango(hoyISO);

  // Calcula métricas de relevos hechos, recibidos y saldo de equidad por cada presentador
  const estadisticas = useMemo(
    () => calcularEstadisticasPresentadores(presentadores, relevos, hoyISO),
    [presentadores, relevos, hoyISO]
  );

  // Índice rápido que relaciona a cada presentador con los programas donde es titular (solo o en pareja)
  const programasPorTitular = useMemo(() => {
    const mapa = new Map<string, Programa[]>();
    for (const prog of programas) {
      const titulares = obtenerTodosTitularesPrograma(prog);
      for (const titularId of titulares) {
        const lista = mapa.get(titularId) || [];
        lista.push(prog);
        mapa.set(titularId, lista);
      }
    }
    return mapa;
  }, [programas]);

  // Verifica cuántos presentadores activos están trabajando al aire (titulares o relevando)
  const presentadoresTrabajando = useMemo(() => {
    const activos = presentadores.filter((p) => p.activo);
    const trabajando = activos.filter((p) => {
      const tienePrograma = (programasPorTitular.get(p.id)?.length || 0) > 0;
      const tieneRelevo = relevos.some(
        (r) => r.titularId === p.id || r.relevoId === p.id
      );
      return tienePrograma || tieneRelevo;
    }).length;
    return { trabajando, totalActivos: activos.length };
  }, [presentadores, programasPorTitular, relevos]);

  // Líderes de saldo de equidad (Nivel 3)
  const { mayorAporte, mayorDeficit } = useMemo(() => {
    if (estadisticas.length === 0) return { mayorAporte: null, mayorDeficit: null };
    const ordenados = [...estadisticas].sort((a, b) => {
      if (b.saldoEquidad !== a.saldoEquidad) return b.saldoEquidad - a.saldoEquidad;
      return b.horasCubiertas - a.horasCubiertas;
    });
    return {
      mayorAporte: ordenados[0],
      mayorDeficit: ordenados[ordenados.length - 1],
    };
  }, [estadisticas]);

  // Aplica filtros de búsqueda y estado de descanso semanal junto con el orden elegido
  const statsFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const lista = estadisticas.filter((s) => {
      const coincideTexto =
        !q ||
        s.presentador.nombre.toLowerCase().includes(q) ||
        s.presentador.especialidad.toLowerCase().includes(q);
      if (!coincideTexto) return false;
      if (filtroDescanso === 'descanso') {
        return s.relevosSemanaActual >= MAX_RELEVOS_POR_SEMANA;
      }
      if (filtroDescanso === 'disponibles') {
        return s.presentador.activo && s.relevosSemanaActual < MAX_RELEVOS_POR_SEMANA;
      }
      return true;
    });

    return [...lista].sort((a, b) => {
      if (orden === 'hechos') {
        if (b.relevosHechos !== a.relevosHechos) return b.relevosHechos - a.relevosHechos;
        return b.horasCubiertas - a.horasCubiertas;
      }
      if (orden === 'equidadDesc') {
        return b.saldoEquidad - a.saldoEquidad;
      }
      if (orden === 'equidadAsc') {
        return a.saldoEquidad - b.saldoEquidad;
      }
      return a.presentador.nombre.localeCompare(b.presentador.nombre);
    });
  }, [estadisticas, busqueda, filtroDescanso, orden]);

  /** Guarda un presentador nuevo o actualiza el que se encuentra en edición */
  const handleSubmitPresentador = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presNombre.trim()) return;
    if (editPresId) {
      onEditarPresentador({
        id: editPresId,
        nombre: presNombre.trim(),
        especialidad: presEspecialidad.trim() || 'Presentador general',
        activo: presActivo,
      });
    } else {
      onAgregarPresentador({
        nombre: presNombre.trim(),
        especialidad: presEspecialidad.trim() || 'Presentador general',
        activo: presActivo,
      });
    }
    setEditPresId(null);
    setPresNombre('');
    setPresEspecialidad('');
    setPresActivo(true);
  };

  /** Carga los datos de un presentador existente en el formulario lateral para editarlo */
  const iniciarEdicionPresentador = (p: Presentador) => {
    setEditPresId(p.id);
    setPresNombre(p.nombre);
    setPresEspecialidad(p.especialidad);
    setPresActivo(p.activo);
  };

  // Valida que la franja del programa cumpla los límites tradicionales (Lun-Vie 7-5 / Sáb 7-12)
  const validacionProg = useMemo(
    () => validarHorarioProgramaTradicional(progDias, progInicio, progFin),
    [progDias, progInicio, progFin]
  );

  /** Crea o actualiza un programa en la parrilla con su equipo titular o pareja */
  const handleSubmitPrograma = (e: React.FormEvent) => {
    e.preventDefault();
    if (!progNombre.trim() || progFin <= progInicio || !validacionProg.valido) return;
    const payload: Omit<Programa, 'id'> = {
      nombre: progNombre.trim(),
      horaInicio: progInicio,
      horaFin: progFin,
      dias: progDias.trim() || 'Lunes a viernes',
      titularDefaultId: progTitular,
      titularSecundarioId: progSecundario || '',
      titularAlternoId: progAlterno || '',
      titularAlternoSecundarioId: progAlternoSecundario || '',
    };
    if (editProgId) {
      onEditarPrograma({
        id: editProgId,
        ...payload,
      });
    } else {
      onAgregarPrograma(payload);
    }
    setEditProgId(null);
    setProgNombre('');
    setProgInicio('07:00');
    setProgFin('08:00');
    setProgDias('Lunes a viernes');
    setProgTitular('');
    setProgSecundario('');
    setProgAlterno('');
    setProgAlternoSecundario('');
  };

  /** Carga un programa existente en el formulario para modificar horarios o titulares */
  const iniciarEdicionPrograma = (prog: Programa) => {
    setEditProgId(prog.id);
    setProgNombre(prog.nombre);
    setProgInicio(prog.horaInicio);
    setProgFin(prog.horaFin);
    setProgDias(prog.dias);
    setProgTitular(prog.titularDefaultId);
    setProgSecundario(prog.titularSecundarioId || '');
    setProgAlterno(prog.titularAlternoId || '');
    setProgAlternoSecundario(prog.titularAlternoSecundarioId || '');
  };

  return (
    <section className="space-y-5">
      {/* Navegación interna de sección */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'equidad'}
            onClick={() => setSubTab('equidad')}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'equidad'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Contadores y Equidad
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'presentadores'}
            onClick={() => setSubTab('presentadores')}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'presentadores'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Administrar Presentadores ({presentadores.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'programas'}
            onClick={() => setSubTab('programas')}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'programas'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Administrar Programas ({programas.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">
            {presentadoresTrabajando.trabajando} de {presentadoresTrabajando.totalActivos} trabajando al aire
          </span>
          <span>
            Semana activa: <strong className="text-slate-700">{semanaActual.etiqueta}</strong> · Límite{' '}
            <span className="font-mono-num">{MAX_RELEVOS_POR_SEMANA}</span> relevos/semana
          </span>
        </div>
      </div>

      {/* SUBVISTA 1: CONTADORES Y SALDO DE EQUIDAD (Nivel 1 #7 + Nivel 3 #3) */}
      {subTab === 'equidad' && (
        <div className="space-y-4">
          {/* Tarjetas destacadas de equidad */}
          {mayorAporte && mayorDeficit && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Mayor aporte de equipo (saldo positivo)
                </p>
                <div className="mt-2 flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {mayorAporte.presentador.nombre}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Ha cubierto {mayorAporte.relevosHechos} relevo(s) y lo han relevado{' '}
                      {mayorAporte.vecesRelevado} vez/veces.
                    </p>
                  </div>
                  <span className="font-mono-num text-2xl font-bold text-emerald-700">
                    {mayorAporte.saldoEquidad > 0
                      ? `+${mayorAporte.saldoEquidad}`
                      : mayorAporte.saldoEquidad}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
                  Quien más relevos ha recibido (saldo menor)
                </p>
                <div className="mt-2 flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {mayorDeficit.presentador.nombre}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Lo han relevado {mayorDeficit.vecesRelevado} vez/veces y ha cubierto{' '}
                      {mayorDeficit.relevosHechos} relevo(s).
                    </p>
                  </div>
                  <span
                    className={`font-mono-num text-2xl font-bold ${
                      mayorDeficit.saldoEquidad < 0 ? 'text-orange-600' : 'text-slate-800'
                    }`}
                  >
                    {mayorDeficit.saldoEquidad > 0
                      ? `+${mayorDeficit.saldoEquidad}`
                      : mayorDeficit.saldoEquidad}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Barra de filtro y orden */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar presentador..."
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:border-[#F04E2A] focus:outline-none"
                />
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setFiltroDescanso('todos')}
                  className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    filtroDescanso === 'todos'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroDescanso('disponibles')}
                  className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    filtroDescanso === 'disponibles'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Disponibles
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroDescanso('descanso')}
                  className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    filtroDescanso === 'descanso'
                      ? 'bg-white text-red-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  En descanso (3/3)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <ArrowDownUp className="h-4 w-4 text-slate-400" />
              <select
                aria-label="Ordenar contadores"
                value={orden}
                onChange={(e) => setOrden(e.target.value as typeof orden)}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-[#F04E2A] focus:outline-none"
              >
                <option value="hechos">Más relevos cubiertos</option>
                <option value="equidadDesc">Mayor saldo de equidad</option>
                <option value="equidadAsc">Menor saldo de equidad</option>
                <option value="nombre">Orden alfabético (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Tabla de contadores */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-4 py-3">Presentador</th>
                    <th className="px-4 py-3">Programa titular en parrilla</th>
                    <th className="px-4 py-3 text-right">Relevos hechos</th>
                    <th className="px-4 py-3 text-right">Horas cubiertas</th>
                    <th className="px-4 py-3 text-right">Veces relevado</th>
                    <th className="px-4 py-3 text-right">Esta semana</th>
                    <th className="px-4 py-3 text-right">Saldo equidad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {statsFiltradas.map((st) => {
                    const alLimite = st.relevosSemanaActual >= MAX_RELEVOS_POR_SEMANA;
                    const programasTitular = programasPorTitular.get(st.presentador.id) || [];
                    return (
                      <tr key={st.presentador.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {st.presentador.nombre}
                            {!st.presentador.activo && (
                              <span className="ml-2 text-[11px] font-normal text-slate-400">
                                (Inactivo)
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            {st.presentador.especialidad}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {programasTitular.length > 0 ? (
                            <div className="space-y-1">
                              {programasTitular.map((prog) => {
                                const esLMV =
                                  prog.titularDefaultId === st.presentador.id ||
                                  prog.titularSecundarioId === st.presentador.id;
                                const esMJ =
                                  prog.titularAlternoId === st.presentador.id ||
                                  prog.titularAlternoSecundarioId === st.presentador.id;
                                const enParejaLMV =
                                  esLMV &&
                                  Boolean(prog.titularDefaultId && prog.titularSecundarioId);
                                const enParejaMJ =
                                  esMJ &&
                                  Boolean(prog.titularAlternoId && prog.titularAlternoSecundarioId);
                                const etiquetaRol = prog.titularAlternoId
                                  ? esLMV && esMJ
                                    ? ' · L–V'
                                    : esMJ
                                    ? ` · Mar/Jue${enParejaMJ ? ' (en pareja)' : ''}`
                                    : ` · Lun/Mié/Vie${enParejaLMV ? ' (en pareja)' : ''}`
                                  : enParejaLMV
                                  ? ' · En pareja'
                                  : '';
                                return (
                                  <div key={prog.id}>
                                    <span className="font-semibold text-slate-900">
                                      {prog.nombre}
                                    </span>
                                    <span className="block text-[11px] text-slate-500">
                                      {prog.dias}
                                      {etiquetaRol} ·{' '}
                                      <span className="font-mono-num">
                                        {formatearRangoHorario(prog.horaInicio, prog.horaFin)}
                                      </span>
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              Rotación de relevos
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900">
                          {st.relevosHechos}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-slate-700">
                          {formatearHoras(st.horasCubiertas)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-slate-700">
                          {st.vecesRelevado}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
                              alLimite
                                ? 'bg-red-100 text-red-800'
                                : st.relevosSemanaActual > 0
                                ? 'bg-slate-100 text-slate-800'
                                : 'text-slate-400'
                            }`}
                          >
                            {alLimite
                              ? `En descanso (${st.relevosSemanaActual}/${MAX_RELEVOS_POR_SEMANA})`
                              : `${st.relevosSemanaActual}/${MAX_RELEVOS_POR_SEMANA}`}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold">
                          <span
                            className={
                              st.saldoEquidad > 0
                                ? 'text-emerald-700'
                                : st.saldoEquidad < 0
                                ? 'text-orange-600'
                                : 'text-slate-500'
                            }
                          >
                            {st.saldoEquidad > 0 ? `+${st.saldoEquidad}` : st.saldoEquidad}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBVISTA 2: ADMINISTRAR PRESENTADORES (Nivel 2 #4) */}
      {subTab === 'presentadores' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 items-start">
          <form
            onSubmit={handleSubmitPresentador}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-orange-600" />
              <h3 className="text-base font-bold text-slate-900">
                {editPresId ? 'Editar presentador' : 'Agregar presentador'}
              </h3>
            </div>

            <div>
              <label htmlFor="pres-nombre" className="block text-xs font-semibold text-slate-700">
                Nombre completo <span className="text-orange-600">*</span>
              </label>
              <input
                id="pres-nombre"
                type="text"
                required
                value={presNombre}
                onChange={(e) => setPresNombre(e.target.value)}
                placeholder="Ej. Andrea Morales"
                className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pres-esp" className="block text-xs font-semibold text-slate-700">
                Franja o especialidad
              </label>
              <input
                id="pres-esp"
                type="text"
                value={presEspecialidad}
                onChange={(e) => setPresEspecialidad(e.target.value)}
                placeholder="Ej. Cultura y entrevistas"
                className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={presActivo}
                onChange={(e) => setPresActivo(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-600"
              />
              Disponible para cubrir relevos
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {editPresId ? 'Guardar cambios' : 'Agregar al equipo'}
              </button>
              {editPresId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditPresId(null);
                    setPresNombre('');
                    setPresEspecialidad('');
                    setPresActivo(true);
                  }}
                  className="min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-2 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-500" />
                Lista oficial del equipo ({presentadores.length})
              </span>
            </div>
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {presentadores.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {p.nombre}
                      {!p.activo && (
                        <span className="ml-2 text-xs font-normal text-amber-700">
                          · No disponible
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">{p.especialidad}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => iniciarEdicionPresentador(p)}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      aria-label={`Editar a ${p.nombre}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSolicitarEliminarPresentador(p)}
                      className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Quitar a ${p.nombre}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBVISTA 3: ADMINISTRAR PROGRAMAS (Nivel 2 #4) */}
      {subTab === 'programas' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 items-start">
          <form
            onSubmit={handleSubmitPrograma}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-orange-600" />
              <h3 className="text-base font-bold text-slate-900">
                {editProgId ? 'Editar programa' : 'Agregar programa'}
              </h3>
            </div>

            <div>
              <label htmlFor="prog-nombre" className="block text-xs font-semibold text-slate-700">
                Nombre del programa <span className="text-orange-600">*</span>
              </label>
              <input
                id="prog-nombre"
                type="text"
                required
                value={progNombre}
                onChange={(e) => setProgNombre(e.target.value)}
                placeholder="Ej. Despierta Onda"
                className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prog-ini" className="block text-xs font-semibold text-slate-700">
                  Inicio
                </label>
                <input
                  id="prog-ini"
                  type="time"
                  min="07:00"
                  max="17:00"
                  required
                  value={progInicio}
                  onChange={(e) => setProgInicio(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="prog-fin" className="block text-xs font-semibold text-slate-700">
                  Fin
                </label>
                <input
                  id="prog-fin"
                  type="time"
                  min="07:00"
                  max="17:00"
                  required
                  value={progFin}
                  onChange={(e) => setProgFin(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Horario tradicional: Lun–Vie 7:00 a. m.–5:00 p. m. · Sáb 7:00 a. m.–12:00 p. m.
            </p>
            {progFin <= progInicio && (
              <p className="text-xs text-red-600">
                La hora de fin debe ser posterior a la de inicio.
              </p>
            )}
            {progFin > progInicio && !validacionProg.valido && validacionProg.mensaje && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {validacionProg.mensaje}
              </p>
            )}

            <div>
              <label htmlFor="prog-dias" className="block text-xs font-semibold text-slate-700">
                Días de emisión
              </label>
              <input
                id="prog-dias"
                type="text"
                value={progDias}
                onChange={(e) => setProgDias(e.target.value)}
                placeholder="Ej. Lunes a viernes"
                className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prog-titular" className="block text-xs font-semibold text-slate-700">
                Presentador titular principal
              </label>
              <select
                id="prog-titular"
                value={progTitular}
                onChange={(e) => setProgTitular(e.target.value)}
                className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Sin titular asignado</option>
                {presentadores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prog-secundario" className="block text-xs font-semibold text-slate-700">
                Segundo titular · pareja al aire (opcional)
              </label>
              <select
                id="prog-secundario"
                value={progSecundario}
                onChange={(e) => setProgSecundario(e.target.value)}
                className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Programa individual (sin pareja)</option>
                {presentadores
                  .filter((p) => p.id !== progTitular)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3">
              <div>
                <label htmlFor="prog-alterno" className="block text-xs font-semibold text-slate-700">
                  Titular Mar/Jue · si rota equipo (opcional)
                </label>
                <select
                  id="prog-alterno"
                  value={progAlterno}
                  onChange={(e) => {
                    setProgAlterno(e.target.value);
                    if (!e.target.value) setProgAlternoSecundario('');
                  }}
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="">Mismo equipo todos los días</option>
                  {presentadores.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </div>

              {progAlterno && (
                <div>
                  <label
                    htmlFor="prog-alterno-sec"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Pareja Mar/Jue (opcional)
                  </label>
                  <select
                    id="prog-alterno-sec"
                    value={progAlternoSecundario}
                    onChange={(e) => setProgAlternoSecundario(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="">Sin pareja Mar/Jue</option>
                    {presentadores
                      .filter((p) => p.id !== progAlterno)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={progFin <= progInicio || !validacionProg.valido}
                className="flex-1 min-h-[42px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                {editProgId ? 'Guardar cambios' : 'Agregar programa'}
              </button>
              {editProgId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditProgId(null);
                    setProgNombre('');
                    setProgInicio('07:00');
                    setProgFin('08:00');
                    setProgDias('Lunes a viernes');
                    setProgTitular('');
                    setProgSecundario('');
                    setProgAlterno('');
                    setProgAlternoSecundario('');
                  }}
                  className="min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-2 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
              Parrilla de programas ({programas.length})
            </div>
            <div className="divide-y divide-slate-100">
              {programas.map((prog) => {
                const nombreDe = (id?: string) =>
                  id ? presentadores.find((p) => p.id === id)?.nombre || '' : '';
                const t1 = nombreDe(prog.titularDefaultId);
                const t2 = nombreDe(prog.titularSecundarioId);
                const a1 = nombreDe(prog.titularAlternoId);
                const a2 = nombreDe(prog.titularAlternoSecundarioId);

                const equipoBase = t1 && t2 ? `${t1} y ${t2}` : t1 || 'Sin asignar';
                const equipoAlt = a1 && a2 ? `${a1} y ${a2}` : a1;
                const esEnPareja = Boolean((t1 && t2) || (a1 && a2));

                return (
                  <div
                    key={prog.id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-900">{prog.nombre}</p>
                        {esEnPareja && (
                          <span className="rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-700 border border-orange-200">
                            En pareja
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono-num font-medium text-slate-700">
                          {formatearRangoHorario(prog.horaInicio, prog.horaFin)}
                        </span>{' '}
                        · {prog.dias} ·{' '}
                        {equipoAlt ? (
                          <span>
                            <strong className="text-slate-700">L/Mi/V:</strong> {equipoBase} ·{' '}
                            <strong className="text-slate-700">Ma/Ju:</strong> {equipoAlt}
                          </span>
                        ) : (
                          <span>
                            Titular{t2 ? 'es' : ''}:{' '}
                            <span className="font-medium text-slate-700">{equipoBase}</span>
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => iniciarEdicionPrograma(prog)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={`Editar programa ${prog.nombre}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSolicitarEliminarPrograma(prog)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Eliminar programa ${prog.nombre}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
