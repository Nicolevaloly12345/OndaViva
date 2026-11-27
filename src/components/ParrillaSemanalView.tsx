import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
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
  toISODateLocal,
} from '../utils/dateUtils';
import { StatusBadge } from './StatusBadge';

interface ParrillaSemanalViewProps {
  programas: Programa[];
  presentadores: Presentador[];
  relevos: Relevo[];
  onAbrirNuevoConPrellenado: (datos: {
    fecha: string;
    programaId: string;
  }) => void;
  onEditarRelevo: (relevo: Relevo) => void;
  onAbrirDisponibilidad: () => void;
}

/**
 * Vista de Parrilla Semanal (Lunes a Sábado):
 * Permite ver toda la programación en vivo de la semana,
 * detectar huecos pendientes y registrar o asignar relevos en un clic.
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
    () =>
      [...programas].sort((a, b) => a.horaInicio.localeCompare(b.horaInicio)),
    [programas]
  );

  const presentadoresMap = useMemo(
    () => new Map(presentadores.map((p) => [p.id, p.nombre])),
    [presentadores]
  );

  // Índice rápido de relevos por (fecha + programaId)
  const relevosPorSlot = useMemo(() => {
    const mapa = new Map<string, Relevo>();
    for (const r of relevos) {
      mapa.set(`${r.fecha}__${r.programaId}`, r);
    }
    return mapa;
  }, [relevos]);

  const cambiarSemana = (deltaDias: number) => {
    const d = parseISODateLocal(fechaBase);
    setFechaBase(addDaysISO(d, deltaDias));
  };

  return (
    <section className="space-y-4">
      {/* Barra de navegación semanal */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Parrilla Semanal en Vivo · {semanaInfo.etiqueta}
          </h2>
          <p className="text-xs text-slate-500">
            Horario tradicional: lunes a viernes de 7:00 a. m. a 5:00 p. m. y sábados de 7:00 a. m. a 12:00 m. Haz clic en cualquier programa para registrar o gestionar su relevo.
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

      {/* Grilla de Lunes a Sábado (en escritorio) */}
      <div className="hidden lg:block overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-900 text-white">
                <th className="px-4 py-3 font-semibold w-48">Programa y franja</th>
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
              {programasOrdenados.map((prog) => {
                const titularDefault =
                  presentadoresMap.get(prog.titularDefaultId) || 'Sin titular';
                return (
                  <tr key={prog.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 align-top border-r border-slate-100">
                      <p className="font-bold text-slate-900">{prog.nombre}</p>
                      <p className="font-mono-num text-[11px] text-slate-500 mt-0.5">
                        {formatearRangoHorario(prog.horaInicio, prog.horaFin)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Titular: {titularDefault}
                      </p>
                    </td>

                    {diasSemana.map((dia) => {
                      const emite = programaEmiteEnDia(prog.dias, dia.dayOfWeek);
                      if (!emite) {
                        return (
                          <td
                            key={dia.fecha}
                            className="px-2 py-2 text-center bg-slate-50/60 text-slate-300"
                          >
                            —
                          </td>
                        );
                      }

                      const relevo = relevosPorSlot.get(`${dia.fecha}__${prog.id}`);
                      if (relevo) {
                        return (
                          <td key={dia.fecha} className="px-2 py-2 align-top">
                            <button
                              type="button"
                              onClick={() => onEditarRelevo(relevo)}
                              className={`w-full rounded-lg border p-2 text-left transition-colors ${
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
                                  <Sparkles className="h-3 w-3 text-amber-700" />
                                )}
                              </div>
                              <p
                                className={`mt-1 truncate text-[11px] font-semibold ${
                                  relevo.estado === 'Cubierto'
                                    ? 'text-white'
                                    : 'text-slate-900'
                                }`}
                              >
                                {relevo.estado === 'Cubierto'
                                  ? `Cubre: ${relevo.relevoNombre}`
                                  : `Falta: ${relevo.titularNombre}`}
                              </p>
                            </button>
                          </td>
                        );
                      }

                      return (
                        <td key={dia.fecha} className="px-2 py-2 align-top">
                          <button
                            type="button"
                            onClick={() =>
                              onAbrirNuevoConPrellenado({
                                fecha: dia.fecha,
                                programaId: prog.id,
                              })
                            }
                            className="group w-full rounded-lg border border-slate-200 bg-white p-2 text-left transition-colors hover:border-[#F04E2A] hover:bg-orange-50/40"
                          >
                            <div className="flex items-center justify-between text-[10px] text-slate-400 group-hover:text-[#F04E2A]">
                              <span className="inline-flex items-center gap-1 font-medium">
                                <Radio className="h-3 w-3" />
                                Al aire
                              </span>
                              <Plus className="h-3 w-3 opacity-0 group-hover:opacity-100" />
                            </div>
                            <p className="mt-1 truncate text-[11px] font-medium text-slate-700">
                              {titularDefault}
                            </p>
                          </button>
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
                  const titularDefault =
                    presentadoresMap.get(prog.titularDefaultId) || 'Sin titular';
                  return (
                    <div
                      key={prog.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{prog.nombre}</p>
                        <p className="font-mono-num text-[11px] text-slate-500">
                          {formatearRangoHorario(prog.horaInicio, prog.horaFin)} ·{' '}
                          {relevo
                            ? relevo.estado === 'Cubierto'
                              ? `Cubre ${relevo.relevoNombre}`
                              : `Falta ${relevo.titularNombre}`
                            : titularDefault}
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
