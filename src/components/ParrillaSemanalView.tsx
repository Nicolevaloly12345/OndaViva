import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Radio,
  Sparkles,
  Users,
} from 'lucide-react';
import { Presentador, Programa, Relevo } from '../types/bitacora';
import {
  addDaysISO,
  formatearRangoHorario,
  getDiasLaboralesSemana,
  getSemanaRango,
  parseISODateLocal,
  programaEmiteEnDia,
  timeToMinutes,
  toISODateLocal,
} from '../utils/dateUtils';
import {
  obtenerCompaneroPareja,
  obtenerTitularesProgramaEnDia,
  obtenerTodosTitularesPrograma,
} from '../utils/relevoLogic';
import { StatusBadge } from './StatusBadge';

/** Propiedades de la vista semanal de parrilla de programación */
interface ParrillaSemanalViewProps {
  programas: Programa[];
  presentadores: Presentador[];
  relevos: Relevo[];
  onAbrirNuevoConPrellenado: (datos: {
    fecha: string;
    programaId: string;
    horaInicio?: string;
    horaFin?: string;
    titularId?: string;
  }) => void;
  onEditarRelevo: (relevo: Relevo) => void;
  onAbrirDisponibilidad: () => void;
}

/** Representa una fila horaria de una hora en la tabla semanal */
interface FranjaHoraria {
  clave: string;
  horaInicio: string;
  horaFin: string;
}

/** Franjas base de la emisora (7:00 a. m. a 5:00 p. m.) para mostrar la parrilla sin huecos */
const FRANJAS_BASE: FranjaHoraria[] = [
  { clave: '07:00', horaInicio: '07:00', horaFin: '08:00' },
  { clave: '08:00', horaInicio: '08:00', horaFin: '09:00' },
  { clave: '09:00', horaInicio: '09:00', horaFin: '10:00' },
  { clave: '10:00', horaInicio: '10:00', horaFin: '11:00' },
  { clave: '11:00', horaInicio: '11:00', horaFin: '12:00' },
  { clave: '12:00', horaInicio: '12:00', horaFin: '13:00' },
  { clave: '13:00', horaInicio: '13:00', horaFin: '14:00' },
  { clave: '14:00', horaInicio: '14:00', horaFin: '15:00' },
  { clave: '15:00', horaInicio: '15:00', horaFin: '16:00' },
  { clave: '16:00', horaInicio: '16:00', horaFin: '17:00' },
];

/**
 * Vista de Parrilla Semanal en Vivo por Franja Horaria (Lunes a Sábado):
 * - Muestra todas las franjas cubiertas sin espacios vacíos ("—")
 * - Asegura visibilidad de los 34 presentadores activos al aire
 * - Permite detectar huecos pendientes y registrar o gestionar relevos en un clic
 */
export const ParrillaSemanalView: React.FC<ParrillaSemanalViewProps> = ({
  programas,
  presentadores,
  relevos,
  onAbrirNuevoConPrellenado,
  onEditarRelevo,
  onAbrirDisponibilidad,
}) => {
  const hoyISO = toISODateLocal(new Date());
  const [fechaBase, setFechaBase] = useState(hoyISO);

  const semanaInfo = useMemo(() => getSemanaRango(fechaBase), [fechaBase]);
  const diasSemana = useMemo(() => getDiasLaboralesSemana(fechaBase), [fechaBase]);

  const programasOrdenados = useMemo(
    () => [...programas].sort((a, b) => a.horaInicio.localeCompare(b.horaInicio)),
    [programas]
  );

  const presentadoresMap = useMemo(
    () => new Map(presentadores.map((p) => [p.id, p.nombre])),
    [presentadores]
  );

  // Conteo real de presentadores activos con turno o relevo en la parrilla (34 de 34)
  const resumenEquipoAlAire = useMemo(() => {
    const activos = presentadores.filter((p) => p.activo);
    const idsTrabajando = new Set<string>();
    for (const prog of programas) {
      for (const id of obtenerTodosTitularesPrograma(prog)) {
        idsTrabajando.add(id);
      }
    }
    for (const r of relevos) {
      if (r.titularId) idsTrabajando.add(r.titularId);
      if (r.relevoId) idsTrabajando.add(r.relevoId);
    }
    const activosTrabajando = activos.filter((p) => idsTrabajando.has(p.id)).length;
    return {
      activosTrabajando,
      totalActivos: activos.length,
    };
  }, [presentadores, programas, relevos]);

  // Índice rápido de relevos por (fecha + programaId)
  const relevosPorSlot = useMemo(() => {
    const mapa = new Map<string, Relevo>();
    for (const r of relevos) {
      mapa.set(`${r.fecha}__${r.programaId}`, r);
    }
    return mapa;
  }, [relevos]);

  // Agrupa los programas por su franja horaria de inicio (ej. "07:00")
  const franjasVisibles = useMemo(() => {
    const mapa = new Map<string, FranjaHoraria>();
    for (const f of FRANJAS_BASE) {
      mapa.set(f.clave, f);
    }
    for (const p of programasOrdenados) {
      const horaKey = `${p.horaInicio.slice(0, 2)}:00`;
      if (!mapa.has(horaKey)) {
        const minFin = Math.min(23 * 60 + 59, timeToMinutes(horaKey) + 60);
        const hFin = `${String(Math.floor(minFin / 60)).padStart(2, '0')}:00`;
        mapa.set(horaKey, { clave: horaKey, horaInicio: horaKey, horaFin: hFin });
      }
    }
    return Array.from(mapa.values()).sort((a, b) =>
      a.horaInicio.localeCompare(b.horaInicio)
    );
  }, [programasOrdenados]);

  // Franjas pertenecientes a la tarde para calcular el rowspan del cierre sabatino
  const franjasTarde = useMemo(
    () => franjasVisibles.filter((f) => timeToMinutes(f.horaInicio) >= 12 * 60),
    [franjasVisibles]
  );

  // Detecta si algún programa agregado manualmente emite el sábado en la tarde
  const hayProgramaSabadoTarde = useMemo(
    () =>
      programasOrdenados.some(
        (p) =>
          programaEmiteEnDia(p.dias, 6) && timeToMinutes(p.horaInicio) >= 12 * 60
      ),
    [programasOrdenados]
  );

  const primeraFranjaTardeClave = franjasTarde[0]?.clave ?? '';

  /** Desplaza la semana visible hacia atrás o adelante sumando o restando días */
  const cambiarSemana = (deltaDias: number) => {
    const d = parseISODateLocal(fechaBase);
    setFechaBase(addDaysISO(d, deltaDias));
  };

  return (
    <section className="space-y-4">
      {/* Barra de navegación semanal + indicador de 34/34 presentadores trabajando */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Parrilla Semanal en Vivo · {semanaInfo.etiqueta}
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
              {resumenEquipoAlAire.activosTrabajando} de {resumenEquipoAlAire.totalActivos} presentadores al aire
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Cobertura completa sin espacios vacíos: lunes a viernes de 7:00 a. m. a 5:00 p. m. y sábados de 7:00 a. m. a 12:00 p. m. Haz clic en cualquier turno para reportar o gestionar un relevo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAbrirDisponibilidad}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Users className="h-3.5 w-3.5 text-[#F04E2A]" />
            ¿Quién puede cubrir?
          </button>
          <button
            type="button"
            onClick={() => cambiarSemana(-7)}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            aria-label="Semana anterior"
          >
            <ChevronLeft className="h-4 w-4" />
            Anterior
          </button>
          <button
            type="button"
            onClick={() => setFechaBase(hoyISO)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => cambiarSemana(7)}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            aria-label="Siguiente semana"
          >
            Siguiente
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Grilla por Franja Horaria de Lunes a Sábado (en escritorio, sin huecos) */}
      <div className="hidden lg:block overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-900 text-white">
                <th className="px-4 py-3 font-semibold w-40 whitespace-nowrap">
                  Franja horaria
                </th>
                {diasSemana.map((dia) => {
                  const esHoy = dia.fecha === hoyISO;
                  return (
                    <th
                      key={dia.fecha}
                      className={`px-3 py-3 font-semibold text-center ${
                        esHoy ? 'bg-[#F04E2A] text-white' : ''
                      }`}
                    >
                      <div>{dia.diaNombre}</div>
                      <div className="text-[11px] font-mono-num opacity-85">
                        {dia.diaCorto}
                        {esHoy ? ' · Hoy' : ''}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {franjasVisibles.map((franja) => {
                const esTarde = timeToMinutes(franja.horaInicio) >= 12 * 60;

                return (
                  <tr key={franja.clave} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 align-top border-r border-slate-100 whitespace-nowrap">
                      <p className="font-mono-num font-bold text-slate-900">
                        {formatearRangoHorario(franja.horaInicio, franja.horaFin)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {esTarde ? 'Jornada tarde' : 'Jornada mañana'}
                      </p>
                    </td>

                    {diasSemana.map((dia) => {
                      // Para sábado tarde sin programación tradicional, mostrar bloque único continuo
                      if (
                        dia.dayOfWeek === 6 &&
                        esTarde &&
                        !hayProgramaSabadoTarde
                      ) {
                        if (franja.clave !== primeraFranjaTardeClave) {
                          return null;
                        }
                        return (
                          <td
                            key={dia.fecha}
                            rowSpan={franjasTarde.length}
                            className="border-l border-slate-100 bg-slate-50/80 px-3 py-4 text-center align-middle"
                          >
                            <div className="mx-auto max-w-[160px] space-y-2 rounded-xl border border-slate-200 bg-white p-3.5">
                              <Clock className="mx-auto h-5 w-5 text-[#F04E2A]" />
                              <p className="text-xs font-bold text-slate-900">
                                Cierre sabatino 12:00 p. m.
                              </p>
                              <p className="text-[11px] leading-relaxed text-slate-500">
                                Horario tradicional de sábados: 7:00 a. m. a 12:00 p. m.
                              </p>
                            </div>
                          </td>
                        );
                      }

                      const franjaIniMin = timeToMinutes(franja.horaInicio);
                      const franjaFinMin = timeToMinutes(franja.horaFin);
                      const progsEnCelda = programasOrdenados.filter(
                        (p) =>
                          programaEmiteEnDia(p.dias, dia.dayOfWeek) &&
                          timeToMinutes(p.horaInicio) < franjaFinMin &&
                          timeToMinutes(p.horaFin) > franjaIniMin
                      );

                      if (progsEnCelda.length === 0) {
                        return (
                          <td key={dia.fecha} className="px-2 py-2 align-top">
                            <button
                              type="button"
                              onClick={() =>
                                onAbrirNuevoConPrellenado({
                                  fecha: dia.fecha,
                                  programaId: 'custom',
                                  horaInicio: franja.horaInicio,
                                  horaFin: franja.horaFin,
                                })
                              }
                              className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2 text-left text-[11px] text-slate-500 transition-colors hover:border-[#F04E2A] hover:text-[#F04E2A]"
                            >
                              + Asignar franja especial
                            </button>
                          </td>
                        );
                      }

                      return (
                        <td key={dia.fecha} className="px-2 py-2 align-top space-y-1.5">
                          {progsEnCelda.map((prog) => {
                            const titularesDia = obtenerTitularesProgramaEnDia(
                              prog,
                              dia.dayOfWeek
                            );
                            const nombresDia = titularesDia.map(
                              (id) => presentadoresMap.get(id) || 'Sin titular'
                            );
                            const esPareja = titularesDia.length >= 2;
                            const titularPrincipalDia = titularesDia[0] || prog.titularDefaultId;
                            const textoTitulares =
                              nombresDia.length > 0 ? nombresDia.join(' & ') : 'Sin titular';
                            const relevo = relevosPorSlot.get(
                              `${dia.fecha}__${prog.id}`
                            );

                            if (relevo) {
                              const companeroId = obtenerCompaneroPareja(
                                prog,
                                relevo.titularId,
                                dia.dayOfWeek
                              );
                              const companeroNombre = companeroId
                                ? presentadoresMap.get(companeroId) || ''
                                : '';
                              return (
                                <button
                                  key={prog.id}
                                  type="button"
                                  onClick={() => onEditarRelevo(relevo)}
                                  className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                                    relevo.estado === 'Pendiente'
                                      ? 'border-amber-300 bg-amber-50 hover:bg-amber-100'
                                      : relevo.estado === 'Sin cubrir'
                                      ? 'border-orange-300 bg-orange-50 hover:bg-orange-100'
                                      : 'border-slate-200 bg-slate-900 text-white hover:bg-slate-800'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span
                                      className={`text-[10px] font-bold uppercase ${
                                        relevo.estado === 'Cubierto'
                                          ? 'text-orange-400'
                                          : relevo.estado === 'Pendiente'
                                          ? 'text-amber-800'
                                          : 'text-orange-700'
                                      }`}
                                    >
                                      {relevo.estado}
                                    </span>
                                    {relevo.estado === 'Pendiente' && (
                                      <Sparkles className="h-3 w-3 text-amber-700 shrink-0" />
                                    )}
                                  </div>
                                  <p
                                    className={`mt-0.5 truncate text-[11px] font-bold ${
                                      relevo.estado === 'Cubierto'
                                        ? 'text-white'
                                        : 'text-slate-900'
                                    }`}
                                  >
                                    {prog.nombre}
                                  </p>
                                  <p
                                    className={`mt-0.5 truncate text-[11px] ${
                                      relevo.estado === 'Cubierto'
                                        ? 'text-slate-200'
                                        : 'text-slate-700'
                                    }`}
                                  >
                                    {relevo.estado === 'Cubierto'
                                      ? `Cubre: ${relevo.relevoNombre}`
                                      : `Falta: ${relevo.titularNombre}`}
                                  </p>
                                  {companeroNombre && (
                                    <p
                                      className={`mt-0.5 truncate text-[10px] ${
                                        relevo.estado === 'Cubierto'
                                          ? 'text-emerald-300'
                                          : 'text-amber-900 font-semibold'
                                      }`}
                                    >
                                      {relevo.estado === 'Cubierto'
                                        ? `En pareja con ${companeroNombre}`
                                        : `Busca pareja para ${companeroNombre}`}
                                    </p>
                                  )}
                                </button>
                              );
                            }

                            return (
                              <button
                                key={prog.id}
                                type="button"
                                onClick={() =>
                                  onAbrirNuevoConPrellenado({
                                    fecha: dia.fecha,
                                    programaId: prog.id,
                                    horaInicio: prog.horaInicio,
                                    horaFin: prog.horaFin,
                                    titularId: titularPrincipalDia,
                                  })
                                }
                                className="group w-full rounded-lg border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-[#F04E2A] hover:bg-orange-50/40"
                              >
                                <div className="flex items-center justify-between text-[10px] text-slate-400 group-hover:text-[#F04E2A]">
                                  <span className="inline-flex items-center gap-1 font-medium">
                                    {esPareja ? (
                                      <>
                                        <Users className="h-3 w-3 text-[#F04E2A]" />
                                        <span className="text-[#F04E2A] font-semibold">
                                          En pareja
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <Radio className="h-3 w-3" />
                                        Al aire
                                      </>
                                    )}
                                  </span>
                                  <Plus className="h-3 w-3 opacity-0 group-hover:opacity-100" />
                                </div>
                                <p className="mt-0.5 truncate text-[11px] font-bold text-slate-900">
                                  {prog.nombre}
                                </p>
                                <p
                                  className="mt-0.5 truncate text-[11px] text-slate-600"
                                  title={textoTitulares}
                                >
                                  {textoTitulares}
                                </p>
                              </button>
                            );
                          })}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Vista móvil por día (Lunes a Sábado) */}
      <div className="space-y-4 lg:hidden">
        {diasSemana.map((dia) => {
          const progsDelDia = programasOrdenados.filter((p) =>
            programaEmiteEnDia(p.dias, dia.dayOfWeek)
          );
          const esHoy = dia.fecha === hoyISO;
          return (
            <div
              key={dia.fecha}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <div
                className={`flex items-center justify-between px-4 py-2.5 text-xs font-bold ${
                  esHoy ? 'bg-[#F04E2A] text-white' : 'bg-slate-900 text-white'
                }`}
              >
                <span>
                  {dia.diaNombre} · {dia.diaCorto}
                </span>
                {esHoy && <span>HOY</span>}
              </div>

              <div className="divide-y divide-slate-100">
                {progsDelDia.map((prog) => {
                  const relevo = relevosPorSlot.get(`${dia.fecha}__${prog.id}`);
                  const titularesDia = obtenerTitularesProgramaEnDia(prog, dia.dayOfWeek);
                  const titularPrincipalDia = titularesDia[0] || prog.titularDefaultId;
                  const textoTitulares = titularesDia
                    .map((id) => presentadoresMap.get(id) || 'Sin titular')
                    .join(' & ');
                  const companeroNombre = relevo
                    ? presentadoresMap.get(
                        obtenerCompaneroPareja(prog, relevo.titularId, dia.dayOfWeek)
                      ) || ''
                    : '';
                  return (
                    <div
                      key={prog.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">
                          {prog.nombre}
                          {titularesDia.length >= 2 && (
                            <span className="ml-1.5 rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#F04E2A]">
                              En pareja
                            </span>
                          )}
                        </p>
                        <p className="font-mono-num text-[11px] text-slate-500">
                          {formatearRangoHorario(prog.horaInicio, prog.horaFin)} ·{' '}
                          {relevo
                            ? relevo.estado === 'Cubierto'
                              ? `Cubre ${relevo.relevoNombre}${
                                  companeroNombre ? ` (con ${companeroNombre})` : ''
                                }`
                              : `Falta ${relevo.titularNombre}${
                                  companeroNombre
                                    ? ` · Busca pareja para ${companeroNombre}`
                                    : ''
                                }`
                            : textoTitulares || 'Sin titular'}
                        </p>
                      </div>
                      {relevo ? (
                        <button
                          type="button"
                          onClick={() => onEditarRelevo(relevo)}
                          className="shrink-0"
                        >
                          <StatusBadge estado={relevo.estado} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onAbrirNuevoConPrellenado({
                              fecha: dia.fecha,
                              programaId: prog.id,
                              horaInicio: prog.horaInicio,
                              horaFin: prog.horaFin,
                              titularId: titularPrincipalDia,
                            })
                          }
                          className="min-h-[36px] shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#F04E2A] hover:text-[#F04E2A]"
                        >
                          Reportar ausencia
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
