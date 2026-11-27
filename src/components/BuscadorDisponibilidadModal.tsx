import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  Sparkles,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { Presentador, Programa, Relevo } from '../types/bitacora';
import {
  formatearRangoHorario,
  getSemanaRango,
  timeToMinutes,
  toISODateLocal,
  validarHorarioTradicional,
} from '../utils/dateUtils';
import { evaluarDisponibilidadTurno } from '../utils/relevoLogic';

export interface PrellenadoTurno {
  fecha: string;
  programaId: string;
  horaInicio?: string;
  horaFin?: string;
  titularId?: string;
  relevoId?: string;
}

interface BuscadorDisponibilidadModalProps {
  abierto: boolean;
  presentadores: Presentador[];
  programas: Programa[];
  relevos: Relevo[];
  onAsignarTurno: (datos: PrellenadoTurno) => void;
  onCerrar: () => void;
}

export const BuscadorDisponibilidadModal: React.FC<BuscadorDisponibilidadModalProps> = ({
  abierto,
  presentadores,
  programas,
  relevos,
  onAsignarTurno,
  onCerrar,
}) => {
  const [fecha, setFecha] = useState(() => toISODateLocal(new Date()));
  const [programaId, setProgramaId] = useState<string>(() => programas[0]?.id || 'custom');
  const [horaInicio, setHoraInicio] = useState(() => programas[0]?.horaInicio || '07:00');
  const [horaFin, setHoraFin] = useState(() => programas[0]?.horaFin || '08:00');
  const [titularId, setTitularId] = useState(() => programas[0]?.titularDefaultId || '');
  const [filtroNombre, setFiltroNombre] = useState('');
  const [verNoDisponibles, setVerNoDisponibles] = useState(false);

  const handleCambioPrograma = (nuevoId: string) => {
    setProgramaId(nuevoId);
    const prog = programas.find((p) => p.id === nuevoId);
    if (prog) {
      setHoraInicio(prog.horaInicio);
      setHoraFin(prog.horaFin);
      setTitularId(prog.titularDefaultId || '');
    }
  };

  const horarioValido =
    Boolean(fecha) &&
    Boolean(horaInicio) &&
    Boolean(horaFin) &&
    timeToMinutes(horaFin) > timeToMinutes(horaInicio);

  const evaluacion = useMemo(() => {
    if (!horarioValido) {
      return { disponibles: [], noDisponibles: [] };
    }
    return evaluarDisponibilidadTurno(presentadores, programas, relevos, {
      fecha,
      horaInicio,
      horaFin,
      titularId,
    });
  }, [horarioValido, presentadores, programas, relevos, fecha, horaInicio, horaFin, titularId]);

  const disponiblesFiltrados = useMemo(() => {
    const q = filtroNombre.trim().toLowerCase();
    if (!q) return evaluacion.disponibles;
    return evaluacion.disponibles.filter(
      (d) =>
        d.presentador.nombre.toLowerCase().includes(q) ||
        d.presentador.especialidad.toLowerCase().includes(q)
    );
  }, [evaluacion.disponibles, filtroNombre]);

  const semanaInfo = useMemo(() => getSemanaRango(fecha), [fecha]);
  const validacionTradicional = useMemo(
    () => validarHorarioTradicional(fecha, horaInicio, horaFin),
    [fecha, horaInicio, horaFin]
  );

  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="buscador-disp-titulo"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Cabecera */}
        <div className="flex items-center justify-between bg-[#0B1120] px-6 py-4 text-white shrink-0">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#F04E2A]">
              <Sparkles className="h-3.5 w-3.5" />
              Simulador de disponibilidad en cabina
            </p>
            <h2
              id="buscador-disp-titulo"
              className="mt-0.5 font-display text-2xl font-bold tracking-tight"
            >
              ¿Quién puede cubrir este turno?
            </h2>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar buscador de disponibilidad"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Controles del turno a consultar */}
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 space-y-3 shrink-0">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="disp-fecha"
                className="block text-[11px] font-semibold text-slate-600"
              >
                Fecha del turno
              </label>
              <input
                id="disp-fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#F04E2A] focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="disp-programa"
                className="block text-[11px] font-semibold text-slate-600"
              >
                Programa (o franja libre)
              </label>
              <select
                id="disp-programa"
                value={programaId}
                onChange={(e) => handleCambioPrograma(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#F04E2A] focus:outline-none"
              >
                {programas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} ({formatearRangoHorario(p.horaInicio, p.horaFin)})
                  </option>
                ))}
                <option value="custom">Franja horaria personalizada...</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="disp-inicio"
                className="block text-[11px] font-semibold text-slate-600"
              >
                Hora inicio
              </label>
              <input
                id="disp-inicio"
                type="time"
                min="07:00"
                max="17:00"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-num text-slate-900 focus:border-[#F04E2A] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="disp-fin"
                className="block text-[11px] font-semibold text-slate-600"
              >
                Hora fin
              </label>
              <input
                id="disp-fin"
                type="time"
                min="07:00"
                max="17:00"
                value={horaFin}
                onChange={(e) => setHoraFin(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-num text-slate-900 focus:border-[#F04E2A] focus:outline-none"
              />
            </div>
          </div>

          {!validacionTradicional.valido && validacionTradicional.mensaje && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>{validacionTradicional.mensaje}</span>
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span>
                Semana evaluada: <strong className="text-slate-900">{semanaInfo.etiqueta}</strong>
              </span>
              <span className="text-emerald-700 font-semibold tabular-nums">
                {evaluacion.disponibles.length} disponibles
              </span>
              <span className="text-slate-500 tabular-nums">
                {evaluacion.noDisponibles.length} en descanso o con cruce
              </span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={filtroNombre}
                onChange={(e) => setFiltroNombre(e.target.value)}
                placeholder="Buscar presentador..."
                className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 py-1 text-xs text-slate-900 focus:border-[#F04E2A] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Lista de resultados */}
        <div className="overflow-y-auto p-6 space-y-5">
          {!horarioValido ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                Elige una fecha válida y asegúrate de que la hora de fin sea posterior a la hora de inicio.
              </span>
            </div>
          ) : (
            <>
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Presentadores disponibles (ordenados por menor carga y equidad)
                  </h3>
                </div>

                {disponiblesFiltrados.length === 0 ? (
                  <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    No hay presentadores disponibles con ese criterio en esta franja.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {disponiblesFiltrados.map((item, idx) => (
                      <div
                        key={item.presentador.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 hover:border-slate-300"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-[11px] font-bold text-[#F04E2A]">
                              #{idx + 1}
                            </span>
                            <p className="truncate text-sm font-bold text-slate-900">
                              {item.presentador.nombre}
                            </p>
                          </div>
                          <p className="truncate text-[11px] text-slate-500">
                            {item.presentador.especialidad} · {item.relevosSemana}/3 sem. · Saldo{' '}
                            <span className="font-mono-num font-semibold">
                              {item.saldoEquidad > 0 ? `+${item.saldoEquidad}` : item.saldoEquidad}
                            </span>
                          </p>
                          {item.tieneProgramaHabitualEnFranja && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Tiene programa habitual en esta hora
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onAsignarTurno({
                              fecha,
                              programaId,
                              horaInicio,
                              horaFin,
                              titularId,
                              relevoId: item.presentador.id,
                            });
                            onCerrar();
                          }}
                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-[#0B1120] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#F04E2A] whitespace-nowrap"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Asignar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {evaluacion.noDisponibles.length > 0 && (
                <div className="border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={() => setVerNoDisponibles((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    <UserX className="h-4 w-4 text-slate-400" />
                    {verNoDisponibles
                      ? `Ocultar no disponibles (${evaluacion.noDisponibles.length})`
                      : `Ver quiénes no están disponibles y por qué (${evaluacion.noDisponibles.length})`}
                  </button>

                  {verNoDisponibles && (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {evaluacion.noDisponibles.map((item) => (
                        <div
                          key={item.presentador.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <p className="font-semibold text-slate-800">
                            {item.presentador.nombre}
                          </p>
                          <p className="text-[11px] text-slate-500">{item.motivo}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
