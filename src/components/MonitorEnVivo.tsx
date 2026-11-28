/**
 * Monitor "Al Aire Ahora" en vivo para la cabina de Onda Viva.
 * Detecta la hora local actual, muestra qué programa está saliendo al aire,
 * quién lo conduce hoy (titular habitual o relevo asignado) y cuánto falta para el cambio de turno.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Mic2,
  PauseCircle,
  Radio,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { MotivoPersonalizado, Presentador, Programa, Relevo } from '../types/bitacora';
import {
  formatearRangoHorario,
  getNombreDia,
  programaEmiteEnDia,
  timeToMinutes,
  toISODateLocal,
} from '../utils/dateUtils';
import {
  obtenerCodigoMotivo,
  obtenerCompaneroPareja,
  obtenerTitularesProgramaEnDia,
} from '../utils/relevoLogic';

/** Propiedades del monitor superior de señal en vivo */
interface MonitorEnVivoProps {
  programas: Programa[];
  presentadores: Presentador[];
  relevos: Relevo[];
  motivosPersonalizados?: MotivoPersonalizado[];
  onEditarRelevo: (relevo: Relevo) => void;
  onRegistrarParaPrograma: (datos: {
    fecha: string;
    programaId: string;
    horaInicio?: string;
    horaFin?: string;
    titularId?: string;
  }) => void;
}

/** Formatea la hora actual de cabina en reloj de 12 horas */
function formatearRelojVivo(fecha: Date): string {
  return fecha.toLocaleTimeString('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** Convierte los minutos restantes del turno en un texto compacto legible */
function formatearMinutosRestantes(minRestantes: number): string {
  if (minRestantes <= 1) return 'menos de 1 min';
  if (minRestantes < 60) return `${minRestantes} min`;
  const h = Math.floor(minRestantes / 60);
  const m = minRestantes % 60;
  return m > 0 ? `${h} h ${m} min` : `${h} h`;
}

export const MonitorEnVivo: React.FC<MonitorEnVivoProps> = ({
  programas,
  presentadores,
  relevos,
  motivosPersonalizados = [],
  onEditarRelevo,
  onRegistrarParaPrograma,
}) => {
  const [ahora, setAhora] = useState(() => new Date());

  // Actualizar el reloj de cabina cada 15 segundos
  useEffect(() => {
    const id = setInterval(() => {
      setAhora(new Date());
    }, 15000);
    return () => clearInterval(id);
  }, []);

  // Calcula en tiempo real qué programa suena hoy, su relevo si existe y el avance del turno
  const estadoCabina = useMemo(() => {
    const hoyISO = toISODateLocal(ahora);
    const diaSemana = ahora.getDay(); // 0 = domingo, 1..6 = lun..sab
    const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();

    // Filtra y ordena cronológicamente los programas programados para el día de hoy
    const programasHoy = programas
      .filter((p) => programaEmiteEnDia(p.dias, diaSemana))
      .sort((a, b) => timeToMinutes(a.horaInicio) - timeToMinutes(b.horaInicio));

    // Busca el programa cuya franja contiene la hora actual
    const programaEnVivo =
      programasHoy.find((p) => {
        const ini = timeToMinutes(p.horaInicio);
        const fin = timeToMinutes(p.horaFin);
        return minutosAhora >= ini && minutosAhora < fin;
      }) || null;

    // Identifica el próximo programa en parrilla para anunciarlo en la barra
    const siguientePrograma =
      programasHoy.find((p) => timeToMinutes(p.horaInicio) > minutosAhora) || null;

    // Revisa si el programa en emisión tiene una novedad de relevo registrada hoy
    const buscarRelevoDePrograma = (prog: Programa): Relevo | null =>
      relevos.find(
        (r) =>
          r.fecha === hoyISO &&
          (r.programaId === prog.id ||
            (r.programaNombre.toLowerCase() === prog.nombre.toLowerCase() &&
              r.horaInicio === prog.horaInicio))
      ) || null;

    const relevoEnVivo = programaEnVivo ? buscarRelevoDePrograma(programaEnVivo) : null;
    const titularesIdsEnVivo = programaEnVivo
      ? obtenerTitularesProgramaEnDia(programaEnVivo, diaSemana)
      : [];
    const titularesNombresEnVivo = titularesIdsEnVivo
      .map((id) => presentadores.find((p) => p.id === id)?.nombre)
      .filter((n): n is string => Boolean(n));

    // Si es programa en pareja y falta uno de los dos, obtiene al compañero que sigue en cabina
    const companeroParejaId =
      programaEnVivo && relevoEnVivo
        ? obtenerCompaneroPareja(programaEnVivo, relevoEnVivo.titularId, diaSemana)
        : '';
    const companeroParejaNombre = companeroParejaId
      ? presentadores.find((p) => p.id === companeroParejaId)?.nombre || ''
      : '';

    let minutosRestantes = 0;
    let porcentajeAvance = 0;
    if (programaEnVivo) {
      const ini = timeToMinutes(programaEnVivo.horaInicio);
      const fin = timeToMinutes(programaEnVivo.horaFin);
      const total = Math.max(1, fin - ini);
      minutosRestantes = Math.max(0, fin - minutosAhora);
      porcentajeAvance = Math.min(100, Math.max(0, Math.round(((minutosAhora - ini) / total) * 100)));
    }

    return {
      hoyISO,
      diaNombre: getNombreDia(hoyISO),
      relojTexto: formatearRelojVivo(ahora),
      programaEnVivo,
      relevoEnVivo,
      titularesIdsEnVivo,
      titularesNombresEnVivo,
      companeroParejaNombre,
      siguientePrograma,
      minutosRestantes,
      porcentajeAvance,
    };
  }, [ahora, programas, presentadores, relevos]);

  const {
    hoyISO,
    diaNombre,
    relojTexto,
    programaEnVivo,
    relevoEnVivo,
    titularesIdsEnVivo,
    titularesNombresEnVivo,
    companeroParejaNombre,
    siguientePrograma,
    minutosRestantes,
    porcentajeAvance,
  } = estadoCabina;

  return (
    <div className="no-print border-b border-slate-800 bg-[#080d1a] text-white">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Izquierda: Indicador de señal en vivo + programa actual */}
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            {programaEnVivo ? (
              <span className="inline-flex items-center gap-2 rounded-md border border-[#F04E2A]/40 bg-[#F04E2A]/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F04E2A] shrink-0">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F04E2A] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#F04E2A]" />
                </span>
                Al aire ahora
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-300 shrink-0">
                <PauseCircle className="h-3.5 w-3.5 text-slate-400" />
                Cabina en pausa
              </span>
            )}

            <div className="flex items-center gap-1.5 text-xs text-slate-300 font-mono-num shrink-0">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span className="capitalize">{diaNombre}</span> · <strong>{relojTexto}</strong>
            </div>

            {programaEnVivo ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-bold text-white truncate">
                  <Radio className="h-4 w-4 text-[#F04E2A] shrink-0" />
                  <span className="truncate">{programaEnVivo.nombre}</span>
                  <span className="text-xs font-normal font-mono-num text-slate-400">
                    ({formatearRangoHorario(programaEnVivo.horaInicio, programaEnVivo.horaFin)})
                  </span>
                </div>

                {/* Quién conduce en este instante */}
                {relevoEnVivo?.estado === 'Cubierto' ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    {companeroParejaNombre ? (
                      <>
                        En micrófono (pareja): <strong>{relevoEnVivo.relevoNombre}</strong> &amp;{' '}
                        <strong>{companeroParejaNombre}</strong>
                      </>
                    ) : (
                      <>
                        En micrófono (Relevo): <strong>{relevoEnVivo.relevoNombre}</strong>
                      </>
                    )}
                    <span className="text-emerald-300/80 font-normal">
                      (cubre a {relevoEnVivo.titularNombre} · [
                      {obtenerCodigoMotivo(
                        relevoEnVivo.motivo,
                        motivosPersonalizados,
                        relevoEnVivo.motivoCodigo
                      )}
                      ])
                    </span>
                  </span>
                ) : relevoEnVivo?.estado === 'Pendiente' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    {companeroParejaNombre
                      ? `Falta ${relevoEnVivo.titularNombre} · Busca pareja para ${companeroParejaNombre}`
                      : `Titular ausente (${relevoEnVivo.titularNombre}) · Relevo pendiente`}
                  </span>
                ) : relevoEnVivo?.estado === 'Sin cubrir' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-xs font-semibold text-red-200">
                    <AlertTriangle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                    {companeroParejaNombre
                      ? `Sin cubrir pareja de ${companeroParejaNombre} (faltó ${relevoEnVivo.titularNombre})`
                      : `Franja sin cubrir (${relevoEnVivo.titularNombre})`}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-xs text-slate-200">
                    <Mic2 className="h-3.5 w-3.5 text-[#F04E2A] shrink-0" />
                    {titularesNombresEnVivo.length >= 2 ? (
                      <>
                        Conducen en pareja:{' '}
                        <strong className="text-white">
                          {titularesNombresEnVivo.join(' y ')}
                        </strong>
                      </>
                    ) : (
                      <>
                        Conduce titular:{' '}
                        <strong className="text-white">
                          {titularesNombresEnVivo[0] || 'Por confirmar'}
                        </strong>
                      </>
                    )}
                  </span>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Fuera de emisión tradicional (Lun–Vie 7:00 a. m.–5:00 p. m. · Sáb 7:00 a. m.–12:00 p. m.).
              </p>
            )}
          </div>

          {/* Derecha: progreso de turno, siguiente programa y acción rápida */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {programaEnVivo && (
              <div className="flex items-center gap-2.5">
                <div className="w-24 hidden sm:block">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-[#F04E2A] transition-all duration-500"
                      style={{ width: `${porcentajeAvance}%` }}
                    />
                  </div>
                </div>
                <span className="text-[11px] text-slate-300 font-mono-num">
                  Cambio en <strong className="text-white">{formatearMinutosRestantes(minutosRestantes)}</strong>
                </span>
              </div>
            )}

            {siguientePrograma && (
              <span className="text-[11px] text-slate-400 border-l border-slate-800 pl-3 hidden sm:inline">
                Siguiente:{' '}
                <strong className="text-slate-200">{siguientePrograma.nombre}</strong>{' '}
                <span className="font-mono-num">
                  ({formatearRangoHorario(siguientePrograma.horaInicio, siguientePrograma.horaFin)})
                </span>
              </span>
            )}

            {programaEnVivo && (
              <button
                type="button"
                onClick={() => {
                  if (relevoEnVivo) {
                    onEditarRelevo(relevoEnVivo);
                  } else {
                    onRegistrarParaPrograma({
                      fecha: hoyISO,
                      programaId: programaEnVivo.id,
                      horaInicio: programaEnVivo.horaInicio,
                      horaFin: programaEnVivo.horaFin,
                      titularId: titularesIdsEnVivo[0] || programaEnVivo.titularDefaultId,
                    });
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:border-[#F04E2A]/60 hover:text-white whitespace-nowrap"
              >
                <Sparkles className="h-3 w-3 text-[#F04E2A]" />
                {relevoEnVivo ? 'Gestionar turno en vivo' : 'Registrar relevo hoy'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
