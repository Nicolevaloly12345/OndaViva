/**
 * Modal de creación y edición de un relevo (Ficha de 8 datos en orden del 1 al 8).
 * Aplica validaciones en tiempo real: horario tradicional, tope 3/semana, choques y nómina.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Sparkles, UserCheck, X } from 'lucide-react';
import {
  EstadoRelevo,
  MOTIVOS_PERMISO,
  MotivoRelevo,
  Presentador,
  Programa,
  Relevo,
  TipoRemuneracion,
} from '../types/bitacora';
import {
  calcularDuracionHoras,
  formatearHoras,
  formatearRangoHorario,
  getSemanaRango,
  parseISODateLocal,
  programaEmiteEnDia,
  toISODateLocal,
  validarHorarioTradicional,
} from '../utils/dateUtils';
import {
  contarRelevosEnSemana,
  esMotivoRemuneradoPorDefecto,
  MAX_RELEVOS_POR_SEMANA,
  obtenerTipoRemuneracion,
  seCruzanHorarios,
  sugerirRelevosDisponibles,
  validarRelevo,
} from '../utils/relevoLogic';

interface RelevoFormModalProps {
  abierto: boolean;
  relevoEditar: Relevo | null;
  prellenado?: {
    fecha: string;
    programaId: string;
    horaInicio?: string;
    horaFin?: string;
    titularId?: string;
    relevoId?: string;
  } | null;
  presentadores: Presentador[];
  programas: Programa[];
  relevosExistentes: Relevo[];
  onGuardar: (relevo: Omit<Relevo, 'id' | 'creadoEn'>, idExistente?: string) => void;
  onCerrar: () => void;
}

// Lista de opciones seleccionables para el campo "Tipo de permiso / novedad"
const MOTIVOS: readonly MotivoRelevo[] = MOTIVOS_PERMISO;

const ESTADOS: { valor: EstadoRelevo; etiqueta: string; ayuda: string }[] = [
  { valor: 'Pendiente', etiqueta: 'Pendiente', ayuda: 'Aún sin relevo asignado' },
  { valor: 'Cubierto', etiqueta: 'Cubierto', ayuda: 'Otro presentador toma el micrófono' },
  { valor: 'Sin cubrir', etiqueta: 'Sin cubrir', ayuda: 'No salió al aire' },
];

export const RelevoFormModal: React.FC<RelevoFormModalProps> = ({
  abierto,
  relevoEditar,
  prellenado,
  presentadores,
  programas,
  relevosExistentes,
  onGuardar,
  onCerrar,
}) => {
  const [fecha, setFecha] = useState(() => toISODateLocal(new Date()));
  const [programaId, setProgramaId] = useState('');
  const [programaNombreManual, setProgramaNombreManual] = useState('');
  const [horaInicio, setHoraInicio] = useState('07:00');
  const [horaFin, setHoraFin] = useState('08:00');
  const [titularId, setTitularId] = useState('');
  const [relevoId, setRelevoId] = useState('');
  const [motivo, setMotivo] = useState<MotivoRelevo>('Enfermedad');
  const [tipoRemuneracion, setTipoRemuneracion] =
    useState<TipoRemuneracion>('Remunerado');
  const [estado, setEstado] = useState<EstadoRelevo>('Pendiente');
  const [observaciones, setObservaciones] = useState('');
  const [erroresSubmit, setErroresSubmit] = useState<string[]>([]);
  const [mostrarSugerencias, setMostrarSugerencias] = useState(true);

  useEffect(() => {
    if (!abierto) return;

    if (relevoEditar) {
      setFecha(relevoEditar.fecha);
      setProgramaId(relevoEditar.programaId);
      setProgramaNombreManual(
        relevoEditar.programaId === 'custom' ? relevoEditar.programaNombre : ''
      );
      setHoraInicio(relevoEditar.horaInicio);
      setHoraFin(relevoEditar.horaFin);
      setTitularId(relevoEditar.titularId);
      setRelevoId(relevoEditar.relevoId);
      setMotivo(relevoEditar.motivo);
      setTipoRemuneracion(obtenerTipoRemuneracion(relevoEditar));
      setEstado(relevoEditar.estado);
      setObservaciones(relevoEditar.observaciones);
      setErroresSubmit([]);
      setMostrarSugerencias(true);
    } else {
      const progObjetivo = prellenado
        ? prellenado.programaId === 'custom'
          ? null
          : programas.find((p) => p.id === prellenado.programaId) || programas[0]
        : programas[0];
      setFecha(prellenado?.fecha || toISODateLocal(new Date()));
      setProgramaId(
        prellenado?.programaId === 'custom'
          ? 'custom'
          : progObjetivo
          ? progObjetivo.id
          : 'custom'
      );
      setProgramaNombreManual('');
      setHoraInicio(
        prellenado?.horaInicio || (progObjetivo ? progObjetivo.horaInicio : '07:00')
      );
      setHoraFin(
        prellenado?.horaFin || (progObjetivo ? progObjetivo.horaFin : '08:00')
      );
      setTitularId(
        prellenado?.titularId ||
          progObjetivo?.titularDefaultId ||
          (presentadores[0]?.id ?? '')
      );
      setRelevoId(prellenado?.relevoId || '');
      setMotivo('Enfermedad');
      setTipoRemuneracion('Remunerado');
      setEstado(prellenado?.relevoId ? 'Cubierto' : 'Pendiente');
      setObservaciones('');
      setErroresSubmit([]);
      setMostrarSugerencias(true);
    }
  }, [abierto, relevoEditar, prellenado, programas, presentadores]);

  const programaSeleccionado = useMemo(
    () => programas.find((p) => p.id === programaId),
    [programas, programaId]
  );

  const programaNombreFinal =
    programaId === 'custom'
      ? programaNombreManual.trim()
      : programaSeleccionado?.nombre || '';

  const handleCambioPrograma = (nuevoProgId: string) => {
    setProgramaId(nuevoProgId);
    const prog = programas.find((p) => p.id === nuevoProgId);
    if (prog) {
      setHoraInicio(prog.horaInicio);
      setHoraFin(prog.horaFin);
      if (prog.titularDefaultId) {
        setTitularId(prog.titularDefaultId);
        if (relevoId === prog.titularDefaultId) {
          setRelevoId('');
        }
      }
    }
  };

  const handleCambioEstado = (nuevoEstado: EstadoRelevo) => {
    setEstado(nuevoEstado);
    if (nuevoEstado !== 'Cubierto') {
      setRelevoId('');
    }
  };

  const validacionLive = useMemo(
    () =>
      validarRelevo(
        {
          id: relevoEditar?.id,
          fecha,
          programaNombre: programaNombreFinal,
          horaInicio,
          horaFin,
          titularId,
          relevoId,
          estado,
        },
        relevosExistentes
      ),
    [
      relevoEditar?.id,
      fecha,
      programaNombreFinal,
      horaInicio,
      horaFin,
      titularId,
      relevoId,
      estado,
      relevosExistentes,
    ]
  );

  const sugerencias = useMemo(() => {
    if (!fecha || !horaInicio || !horaFin || !titularId) return [];
    return sugerirRelevosDisponibles(presentadores, programas, relevosExistentes, {
      fecha,
      horaInicio,
      horaFin,
      titularId,
      excluirRelevoId: relevoEditar?.id,
      evitarPresentadorId: relevoId || undefined,
    }).slice(0, 6);
  }, [
    presentadores,
    programas,
    relevosExistentes,
    fecha,
    horaInicio,
    horaFin,
    titularId,
    relevoEditar?.id,
    relevoId,
  ]);

  const choqueProgramaPropio = useMemo(() => {
    if (estado !== 'Cubierto' || !relevoId || !fecha || !horaInicio || !horaFin) {
      return null;
    }
    const dayOfWeek = parseISODateLocal(fecha).getDay();
    return (
      programas.find(
        (prog) =>
          prog.titularDefaultId === relevoId &&
          programaEmiteEnDia(prog.dias, dayOfWeek) &&
          seCruzanHorarios(horaInicio, horaFin, prog.horaInicio, prog.horaFin)
      ) || null
    );
  }, [estado, relevoId, fecha, horaInicio, horaFin, programas]);

  const semanaInfo = useMemo(() => getSemanaRango(fecha), [fecha]);
  const duracion = useMemo(
    () => calcularDuracionHoras(horaInicio, horaFin),
    [horaInicio, horaFin]
  );

  const validacionTradicional = useMemo(
    () => validarHorarioTradicional(fecha, horaInicio, horaFin),
    [fecha, horaInicio, horaFin]
  );

  const handleAplicarSugerencia = (idPresentador: string) => {
    setRelevoId(idPresentador);
    setEstado('Cubierto');
    setErroresSubmit([]);
  };

  /** Actualiza el tipo de permiso y sugiere automáticamente si es remunerado o no */
  const handleCambioMotivo = (nuevoMotivo: MotivoRelevo) => {
    setMotivo(nuevoMotivo);
    if (!relevoEditar) {
      setTipoRemuneracion(
        esMotivoRemuneradoPorDefecto(nuevoMotivo)
          ? 'Remunerado'
          : 'No remunerado'
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validacionLive.valido) {
      setErroresSubmit(validacionLive.errores);
      return;
    }

    const titularObj = presentadores.find((p) => p.id === titularId);
    const relevoObj = presentadores.find((p) => p.id === relevoId);

    onGuardar(
      {
        fecha,
        programaId: programaId || 'custom',
        programaNombre: programaNombreFinal,
        horaInicio,
        horaFin,
        titularId,
        titularNombre: titularObj?.nombre || 'Presentador eliminado',
        relevoId: estado === 'Cubierto' ? relevoId : '',
        relevoNombre: estado === 'Cubierto' ? relevoObj?.nombre || '' : '',
        motivo,
        tipoRemuneracion,
        estado,
        observaciones: observaciones.trim(),
      },
      relevoEditar?.id
    );
  };

  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="relevo-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Cabecera del formulario */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-400">
              Ficha de relevo · 8 datos
            </p>
            <h2 id="relevo-modal-title" className="font-display text-2xl font-bold tracking-tight">
              {relevoEditar ? 'Editar registro de relevo' : 'Registrar nuevo relevo'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Cerrar formulario"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cuerpo desplazable */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Errores de validación al intentar guardar */}
          {erroresSubmit.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p className="font-semibold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                Revisa estos datos antes de guardar:
              </p>
              <ul className="mt-1.5 list-disc pl-5 space-y-1">
                {erroresSubmit.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Fila 1: Fecha y Programa */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="campo-fecha" className="block text-xs font-semibold text-slate-700">
                1. Fecha del programa <span className="text-orange-600">*</span>
              </label>
              <input
                id="campo-fecha"
                type="date"
                required
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
              <p className="mt-1 text-xs text-slate-500">
                Semana evaluada: {semanaInfo.etiqueta}
              </p>
            </div>

            <div>
              <label htmlFor="campo-programa" className="block text-xs font-semibold text-slate-700">
                2. Programa <span className="text-orange-600">*</span>
              </label>
              <select
                id="campo-programa"
                value={programaId}
                onChange={(e) => handleCambioPrograma(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              >
                {programas.map((prog) => (
                  <option key={prog.id} value={prog.id}>
                    {prog.nombre} ({formatearRangoHorario(prog.horaInicio, prog.horaFin)})
                  </option>
                ))}
                <option value="custom">Otro programa (escribir nombre)...</option>
              </select>
              {programaId === 'custom' && (
                <input
                  type="text"
                  placeholder="Nombre del programa..."
                  value={programaNombreManual}
                  onChange={(e) => setProgramaNombreManual(e.target.value)}
                  className="mt-2 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                />
              )}
            </div>
          </div>

          {/* Fila 2: 3a. Hora inicio, 3b. Hora fin y Duración */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="campo-inicio" className="block text-xs font-semibold text-slate-700">
                  3a. Hora de inicio <span className="text-orange-600">*</span>
                </label>
                <input
                  id="campo-inicio"
                  type="time"
                  min="07:00"
                  max="17:00"
                  required
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-num text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                />
              </div>

              <div>
                <label htmlFor="campo-fin" className="block text-xs font-semibold text-slate-700">
                  3b. Hora de fin <span className="text-orange-600">*</span>
                </label>
                <input
                  id="campo-fin"
                  type="time"
                  min="07:00"
                  max="17:00"
                  required
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-num text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                />
              </div>

              <div className="flex flex-col justify-end">
                <div className="flex min-h-[44px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-500">Duración</span>
                  <span
                    className={`font-mono-num font-semibold ${
                      duracion <= 0 ? 'text-red-600' : 'text-slate-900'
                    }`}
                  >
                    {duracion > 0 ? formatearHoras(duracion) : 'Hora fin inválida'}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Horario tradicional: lunes a viernes de 7:00 a. m. a 5:00 p. m. y sábados de 7:00 a. m. a 12:00 m.
            </p>

            {!validacionTradicional.valido && validacionTradicional.mensaje && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{validacionTradicional.mensaje}</span>
              </div>
            )}
          </div>

          {/* Fila 3: 4. Presentador Titular */}
          <div>
            <label htmlFor="campo-titular" className="block text-xs font-semibold text-slate-700">
              4. Presentador titular (quien falta) <span className="text-orange-600">*</span>
            </label>
            <select
              id="campo-titular"
              required
              value={titularId}
              onChange={(e) => {
                const nuevoTitular = e.target.value;
                setTitularId(nuevoTitular);
                if (nuevoTitular === relevoId) {
                  setRelevoId('');
                }
              }}
              className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            >
              <option value="">Selecciona al titular...</option>
              {presentadores.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Fila 4: 5. Presentador de relevo + Sugerencia inteligente (en estricto orden numérico) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="campo-relevo" className="text-xs font-semibold text-slate-800">
                5. Presentador de relevo (quien cubre)
                {estado === 'Cubierto' && <span className="text-orange-600"> *</span>}
              </label>
              <button
                type="button"
                onClick={() => setMostrarSugerencias((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:text-orange-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {mostrarSugerencias ? 'Ocultar sugerencias' : 'Sugerir relevo disponible'}
              </button>
            </div>

            <select
              id="campo-relevo"
              value={relevoId}
              disabled={estado === 'Sin cubrir'}
              onChange={(e) => {
                setRelevoId(e.target.value);
                if (e.target.value && estado === 'Pendiente') {
                  setEstado('Cubierto');
                }
              }}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            >
              <option value="">
                {estado === 'Sin cubrir'
                  ? 'No aplica (programa sin cubrir)'
                  : 'Sin asignar todavía...'}
              </option>
              {presentadores
                .filter((p) => p.activo && p.id !== titularId)
                .map((p) => {
                  const usados = contarRelevosEnSemana(
                    relevosExistentes,
                    p.id,
                    fecha,
                    relevoEditar?.id
                  );
                  const alLimite = usados >= MAX_RELEVOS_POR_SEMANA;
                  return (
                    <option key={p.id} value={p.id} disabled={alLimite}>
                      {p.nombre} — {usados}/{MAX_RELEVOS_POR_SEMANA} sem.
                      {alLimite ? ' (En descanso · no disponible)' : ''}
                    </option>
                  );
                })}
            </select>

            {/* Aviso explícito de presentadores que deben descansar esta semana */}
            {(() => {
              const enDescanso = presentadores.filter(
                (p) =>
                  p.activo &&
                  contarRelevosEnSemana(
                    relevosExistentes,
                    p.id,
                    fecha,
                    relevoEditar?.id
                  ) >= MAX_RELEVOS_POR_SEMANA
              );
              if (enDescanso.length === 0) return null;
              return (
                <p className="text-[11px] text-slate-600">
                  <strong className="text-slate-800">
                    En descanso esta semana ({MAX_RELEVOS_POR_SEMANA}/{MAX_RELEVOS_POR_SEMANA} cubiertos):
                  </strong>{' '}
                  {enDescanso.map((p) => p.nombre).join(', ')}. No se les pueden asignar más relevos hasta la próxima semana.
                </p>
              );
            })()}

            {/* Aviso en vivo si el presentador elegido llegó al límite o choca */}
            {estado === 'Cubierto' &&
              relevoId &&
              contarRelevosEnSemana(relevosExistentes, relevoId, fecha, relevoEditar?.id) >=
                MAX_RELEVOS_POR_SEMANA && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                  <strong>En descanso obligatorio:</strong> este presentador ya cubrió{' '}
                  {MAX_RELEVOS_POR_SEMANA} relevos en la semana {semanaInfo.etiqueta} y no puede
                  volver a cubrir. Selecciona una de las sugerencias libres abajo.
                </div>
              )}

            {validacionLive.advertenciaChoque && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                  Choque de horario detectado
                </p>
                <p className="mt-1">
                  Este presentador ya está asignado a{' '}
                  <strong>{validacionLive.advertenciaChoque.programaNombre}</strong> el mismo día
                  de{' '}
                  {formatearRangoHorario(
                    validacionLive.advertenciaChoque.horaInicio,
                    validacionLive.advertenciaChoque.horaFin
                  )}
                  . Te recomendamos elegir otra opción disponible.
                </p>
              </div>
            )}

            {choqueProgramaPropio && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                  Cruce con su propio programa al aire
                </p>
                <p className="mt-1">
                  A esa misma hora emite su programa habitual{' '}
                  <strong>{choqueProgramaPropio.nombre}</strong> (
                  {formatearRangoHorario(
                    choqueProgramaPropio.horaInicio,
                    choqueProgramaPropio.horaFin
                  )}
                  ). Verifica que no quede sin conductor.
                </p>
              </div>
            )}

            {/* Panel de sugerencia inteligente */}
            {mostrarSugerencias && estado !== 'Sin cubrir' && (
              <div className="pt-1">
                <p className="text-xs font-medium text-slate-600 mb-2">
                  Sugerencias disponibles (sin choques, menor carga y por debajo de 3/semana):
                </p>
                {sugerencias.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    No hay presentadores libres sin choque en esa franja horaria. Puedes dejarlo
                    como Pendiente o revisar los horarios.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {sugerencias.map((sug) => {
                      const elegido = relevoId === sug.presentador.id;
                      return (
                        <button
                          key={sug.presentador.id}
                          type="button"
                          onClick={() => handleAplicarSugerencia(sug.presentador.id)}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                            elegido
                              ? 'border-orange-600 bg-orange-50 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {sug.presentador.nombre}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {sug.tieneProgramaHabitualEnFranja
                                ? `Nota: franja de su programa · ${sug.relevosSemana}/3 sem.`
                                : sug.razon}
                            </p>
                          </div>
                          {elegido ? (
                            <Check className="h-4 w-4 shrink-0 text-orange-600" />
                          ) : (
                            <UserCheck className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Fila 5: 6. Tipo de permiso / novedad + clasificación salarial debajo */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div>
              <label htmlFor="campo-motivo" className="block text-xs font-semibold text-slate-700">
                6. Tipo de permiso / novedad
              </label>
              <select
                id="campo-motivo"
                value={motivo}
                onChange={(e) => handleCambioMotivo(e.target.value as MotivoRelevo)}
                className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              >
                {MOTIVOS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700">
                Clasificación del permiso en nómina (Recursos Humanos)
              </span>
              <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTipoRemuneracion('Remunerado')}
                  className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                    tipoRemuneracion === 'Remunerado'
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-xs font-bold">Permiso remunerado</span>
                  <span className="mt-0.5 text-[11px] opacity-85">
                    Se paga normal en nómina (sin descuento al titular)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTipoRemuneracion('No remunerado')}
                  className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                    tipoRemuneracion === 'No remunerado'
                      ? 'border-red-700 bg-red-50 text-red-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-xs font-bold">Permiso no remunerado</span>
                  <span className="mt-0.5 text-[11px] opacity-85">
                    No se paga este tiempo · RR. HH. evalúa descuento en nómina
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Fila 6: 7. Estado del relevo */}
          <div>
            <span className="block text-xs font-semibold text-slate-700">
              7. Estado del relevo <span className="text-orange-600">*</span>
            </span>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {ESTADOS.map((item) => {
                const activo = estado === item.valor;
                return (
                  <button
                    key={item.valor}
                    type="button"
                    onClick={() => handleCambioEstado(item.valor)}
                    className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                      activo
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-sm font-semibold">{item.etiqueta}</span>
                    <span
                      className={`mt-0.5 text-xs ${
                        activo ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {item.ayuda}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fila 7: 8. Observaciones */}
          <div>
            <label htmlFor="campo-obs" className="block text-xs font-semibold text-slate-700">
              8. Observaciones
            </label>
            <textarea
              id="campo-obs"
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej. Avisó a las 6:30 a. m., guion listo en carpeta compartida..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>

          {/* Botones de acción */}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onCerrar}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-orange-600 px-6 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-700 whitespace-nowrap"
            >
              {relevoEditar ? 'Guardar cambios' : 'Guardar relevo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
