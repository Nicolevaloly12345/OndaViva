/**
 * Vista en pantalla completa para registrar y editar una ficha de relevo (datos del 1 al 8).
 * Incluye el catálogo codificado de motivos de ausencia, selector de soporte (Sí / No / Pendiente),
 * sugerencias inteligentes, validación de horario tradicional y botón inferior "Salir".
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCheck2,
  HeartPulse,
  Plus,
  Radio,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  CATALOGO_MOTIVOS_AUSENCIA,
  CATEGORIAS_MOTIVOS_AUSENCIA,
  CategoriaMotivoAusencia,
  EstadoRelevo,
  EstadoSoporte,
  MotivoPersonalizado,
  MotivoRelevo,
  Presentador,
  Programa,
  Relevo,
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
  combinarCatalogoMotivos,
  contarRelevosEnSemana,
  MAX_RELEVOS_POR_SEMANA,
  obtenerCodigoMotivo,
  obtenerCompaneroPareja,
  obtenerEstadoSoporte,
  obtenerTitularesProgramaEnDia,
  seCruzanHorarios,
  soporteATipoRemuneracion,
  soportePorDefectoDeMotivo,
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
  motivosPersonalizados?: MotivoPersonalizado[];
  onCrearMotivoPersonalizado?: (
    datos: Omit<MotivoPersonalizado, 'id' | 'esPersonalizado'>
  ) => Promise<void> | void;
  onEliminarMotivoPersonalizado?: (motivoId: string) => Promise<void> | void;
  onGuardar: (
    relevo: Omit<Relevo, 'id' | 'creadoEn'>,
    idExistente?: string
  ) => Promise<void> | void;
  onCerrar: () => void;
}

const ESTADOS: { valor: EstadoRelevo; etiqueta: string; ayuda: string }[] = [
  { valor: 'Pendiente', etiqueta: 'Pendiente', ayuda: 'Aún sin relevo asignado' },
  { valor: 'Cubierto', etiqueta: 'Cubierto', ayuda: 'Otro presentador toma el micrófono' },
  { valor: 'Sin cubrir', etiqueta: 'Sin cubrir', ayuda: 'No salió al aire' },
];

const OPCIONES_SOPORTE: {
  valor: EstadoSoporte;
  titulo: string;
  subtitulo: string;
  icono: React.ReactNode;
  claseActivo: string;
}[] = [
  {
    valor: 'Si',
    titulo: 'Sí · Tiene soporte',
    subtitulo: 'Sí se le paga normal en nómina',
    icono: <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />,
    claseActivo: 'border-emerald-700 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-700/20',
  },
  {
    valor: 'No',
    titulo: 'No · Sin soporte',
    subtitulo: 'No se le paga este turno (evaluar descuento)',
    icono: <XCircle className="h-4 w-4 text-red-700 shrink-0" />,
    claseActivo: 'border-red-700 bg-red-50 text-red-950 ring-1 ring-red-700/20',
  },
  {
    valor: 'Pendiente',
    titulo: 'Pendiente · Por entregar',
    subtitulo: 'Soporte pendiente · pago en revisión',
    icono: <Clock className="h-4 w-4 text-amber-700 shrink-0" />,
    claseActivo: 'border-amber-600 bg-amber-50 text-amber-950 ring-1 ring-amber-600/20',
  },
];

export const RelevoFormModal: React.FC<RelevoFormModalProps> = ({
  abierto,
  relevoEditar,
  prellenado,
  presentadores,
  programas,
  relevosExistentes,
  motivosPersonalizados = [],
  onCrearMotivoPersonalizado,
  onEliminarMotivoPersonalizado,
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
  const [motivo, setMotivo] = useState<MotivoRelevo>('Afección vocal / Disfonía');
  const [motivoDesplegado, setMotivoDesplegado] = useState(false);
  const [categoriaAbierta, setCategoriaAbierta] = useState<CategoriaMotivoAusencia | null>(
    'Salud y atención médica'
  );
  const [estadoSoporte, setEstadoSoporte] = useState<EstadoSoporte>('Pendiente');
  const [estado, setEstado] = useState<EstadoRelevo>('Pendiente');
  const [observaciones, setObservaciones] = useState('');
  const [erroresSubmit, setErroresSubmit] = useState<string[]>([]);
  const [mostrarSugerencias, setMostrarSugerencias] = useState(true);
  const [guardando, setGuardando] = useState(false);

  // Estado del formulario inline para añadir un nuevo código personalizado de ausencia
  const [mostrandoNuevoCodigo, setMostrandoNuevoCodigo] = useState(false);
  const [nuevoCodigo, setNuevoCodigo] = useState('');
  const [nuevoMotivoNombre, setNuevoMotivoNombre] = useState('');
  const [nuevaCategoria, setNuevaCategoria] = useState<CategoriaMotivoAusencia>(
    'Permisos, transporte y novedades'
  );
  const [nuevoCuandoUsarlo, setNuevoCuandoUsarlo] = useState('');
  const [nuevoSoporteDefecto, setNuevoSoporteDefecto] = useState<EstadoSoporte>('Pendiente');
  const [errorNuevoCodigo, setErrorNuevoCodigo] = useState('');
  const [guardandoCodigo, setGuardandoCodigo] = useState(false);

  const catalogoCompleto = useMemo(
    () => combinarCatalogoMotivos(motivosPersonalizados),
    [motivosPersonalizados]
  );

  useEffect(() => {
    if (!abierto) return;

    setGuardando(false);
    setMostrandoNuevoCodigo(false);
    setNuevoCodigo('');
    setNuevoMotivoNombre('');
    setNuevaCategoria('Permisos, transporte y novedades');
    setNuevoCuandoUsarlo('');
    setNuevoSoporteDefecto('Pendiente');
    setErrorNuevoCodigo('');
    setGuardandoCodigo(false);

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
      const itemEditar = catalogoCompleto.find((m) => m.motivo === relevoEditar.motivo);
      setCategoriaAbierta(itemEditar?.categoria ?? 'Salud y atención médica');
      setMotivoDesplegado(false);
      setEstadoSoporte(obtenerEstadoSoporte(relevoEditar));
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
      const fechaInicial = prellenado?.fecha || toISODateLocal(new Date());
      const diaInicial = parseISODateLocal(fechaInicial).getDay();
      const titularesIniciales = progObjetivo
        ? obtenerTitularesProgramaEnDia(progObjetivo, diaInicial)
        : [];
      setFecha(fechaInicial);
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
          titularesIniciales[0] ||
          progObjetivo?.titularDefaultId ||
          (presentadores[0]?.id ?? '')
      );
      setRelevoId(prellenado?.relevoId || '');
      const motivoInicial: MotivoRelevo = 'Afección vocal / Disfonía';
      setMotivo(motivoInicial);
      setCategoriaAbierta('Salud y atención médica');
      setMotivoDesplegado(false);
      setEstadoSoporte(soportePorDefectoDeMotivo(motivoInicial, catalogoCompleto));
      setEstado(prellenado?.relevoId ? 'Cubierto' : 'Pendiente');
      setObservaciones('');
      setErroresSubmit([]);
      setMostrarSugerencias(true);
    }
  }, [abierto, relevoEditar, prellenado, programas, presentadores, catalogoCompleto]);

  const programaSeleccionado = useMemo(
    () => programas.find((p) => p.id === programaId),
    [programas, programaId]
  );

  const diaSemanaSeleccionado = useMemo(
    () => (fecha ? parseISODateLocal(fecha).getDay() : undefined),
    [fecha]
  );

  const titularesProgramaDia = useMemo(
    () =>
      programaSeleccionado
        ? obtenerTitularesProgramaEnDia(programaSeleccionado, diaSemanaSeleccionado)
        : [],
    [programaSeleccionado, diaSemanaSeleccionado]
  );

  const companeroParejaId = useMemo(
    () =>
      obtenerCompaneroPareja(
        programaSeleccionado,
        titularId,
        diaSemanaSeleccionado
      ),
    [programaSeleccionado, titularId, diaSemanaSeleccionado]
  );

  const companeroParejaObj = useMemo(
    () => presentadores.find((p) => p.id === companeroParejaId),
    [presentadores, companeroParejaId]
  );

  const programaNombreFinal =
    programaId === 'custom'
      ? programaNombreManual.trim()
      : programaSeleccionado?.nombre || '';

  const handleCambioFecha = (nuevaFecha: string) => {
    setFecha(nuevaFecha);
    if (!relevoEditar && programaSeleccionado && nuevaFecha) {
      const nuevoDia = parseISODateLocal(nuevaFecha).getDay();
      const titularesNuevoDia = obtenerTitularesProgramaEnDia(programaSeleccionado, nuevoDia);
      if (titularesNuevoDia.length > 0 && !titularesNuevoDia.includes(titularId)) {
        const titularDef = titularesNuevoDia[0];
        setTitularId(titularDef);
        if (titularesNuevoDia.includes(relevoId)) {
          setRelevoId('');
        }
      }
    }
  };

  const handleCambioPrograma = (nuevoProgId: string) => {
    setProgramaId(nuevoProgId);
    const prog = programas.find((p) => p.id === nuevoProgId);
    if (prog) {
      setHoraInicio(prog.horaInicio);
      setHoraFin(prog.horaFin);
      const titularesDia = obtenerTitularesProgramaEnDia(prog, diaSemanaSeleccionado);
      const titularDef = titularesDia[0] || prog.titularDefaultId;
      if (titularDef) {
        setTitularId(titularDef);
        if (titularesDia.includes(relevoId) || relevoId === titularDef) {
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
      companeroParejaId: companeroParejaId || undefined,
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
    companeroParejaId,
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
          obtenerTitularesProgramaEnDia(prog, dayOfWeek).includes(relevoId) &&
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

  const motivoActualInfo = useMemo(() => {
    const encontrado = catalogoCompleto.find((item) => item.motivo === motivo);
    if (encontrado) return encontrado;
    return {
      codigo: relevoEditar?.motivoCodigo || 'PERS',
      motivo,
      categoria: 'Permisos, transporte y novedades' as CategoriaMotivoAusencia,
      cuandoUsarlo: 'Código personalizado agregado por la coordinación.',
      soportePorDefecto: 'Pendiente' as EstadoSoporte,
      esPersonalizado: true,
    };
  }, [catalogoCompleto, motivo, relevoEditar?.motivoCodigo]);

  const iconoCategoria = (categoria: CategoriaMotivoAusencia) => {
    switch (categoria) {
      case 'Salud y atención médica':
        return <HeartPulse className="h-4 w-4 text-rose-600 shrink-0" />;
      case 'Operación y programación':
        return <Radio className="h-4 w-4 text-orange-600 shrink-0" />;
      case 'Licencias y calamidad':
        return <ShieldAlert className="h-4 w-4 text-indigo-600 shrink-0" />;
      case 'Permisos, transporte y novedades':
        return <Briefcase className="h-4 w-4 text-slate-600 shrink-0" />;
    }
  };

  /** Al seleccionar un motivo dentro de una categoría, actualiza soporte sugerido y cierra el desplegable */
  const handleSeleccionarMotivo = (nuevoMotivo: MotivoRelevo) => {
    setMotivo(nuevoMotivo);
    const info = catalogoCompleto.find((item) => item.motivo === nuevoMotivo);
    if (info) {
      setCategoriaAbierta(info.categoria);
    }
    if (!relevoEditar) {
      setEstadoSoporte(soportePorDefectoDeMotivo(nuevoMotivo, catalogoCompleto));
    }
    setMotivoDesplegado(false);
  };

  /** Guarda un nuevo código personalizado creado por la coordinadora */
  const handleGuardarNuevoCodigo = async () => {
    const codigoLimpio = nuevoCodigo.trim().toUpperCase();
    const motivoLimpio = nuevoMotivoNombre.trim();
    const cuandoLimpio = nuevoCuandoUsarlo.trim();

    if (codigoLimpio.length < 2 || codigoLimpio.length > 16) {
      setErrorNuevoCodigo('El código debe tener entre 2 y 16 caracteres (ej. CAP-E).');
      return;
    }
    if (motivoLimpio.length < 2 || motivoLimpio.length > 80) {
      setErrorNuevoCodigo('El nombre del motivo debe tener entre 2 y 80 caracteres.');
      return;
    }
    if (!cuandoLimpio) {
      setErrorNuevoCodigo('Describe brevemente cuándo usar este código.');
      return;
    }
    if (
      catalogoCompleto.some(
        (item) => item.codigo.trim().toUpperCase() === codigoLimpio
      )
    ) {
      setErrorNuevoCodigo(`Ya existe un motivo con el código "${codigoLimpio}".`);
      return;
    }
    if (
      catalogoCompleto.some(
        (item) => item.motivo.trim().toLowerCase() === motivoLimpio.toLowerCase()
      )
    ) {
      setErrorNuevoCodigo(`Ya existe un motivo llamado "${motivoLimpio}".`);
      return;
    }

    if (!onCrearMotivoPersonalizado) return;
    setErrorNuevoCodigo('');
    setGuardandoCodigo(true);
    try {
      await onCrearMotivoPersonalizado({
        codigo: codigoLimpio,
        motivo: motivoLimpio,
        categoria: nuevaCategoria,
        cuandoUsarlo: cuandoLimpio.slice(0, 240),
        soportePorDefecto: nuevoSoporteDefecto,
      });
      setMotivo(motivoLimpio);
      setCategoriaAbierta(nuevaCategoria);
      setEstadoSoporte(nuevoSoporteDefecto);
      setMostrandoNuevoCodigo(false);
      setMotivoDesplegado(false);
      setNuevoCodigo('');
      setNuevoMotivoNombre('');
      setNuevoCuandoUsarlo('');
    } finally {
      setGuardandoCodigo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validacionLive.valido) {
      setErroresSubmit(validacionLive.errores);
      return;
    }

    const titularObj = presentadores.find((p) => p.id === titularId);
    const relevoObj = presentadores.find((p) => p.id === relevoId);
    const codigoElegido = obtenerCodigoMotivo(
      motivo,
      catalogoCompleto,
      relevoEditar?.motivoCodigo
    );

    setGuardando(true);
    try {
      await onGuardar(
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
          motivoCodigo: codigoElegido,
          estadoSoporte,
          tipoRemuneracion: soporteATipoRemuneracion(estadoSoporte),
          estado,
          observaciones: observaciones.trim(),
        },
        relevoEditar?.id
      );
    } finally {
      setGuardando(false);
    }
  };

  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#f6f7f9] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="relevo-modal-title"
    >
      {/* Cabecera fija superior en pantalla completa */}
      <header className="shrink-0 border-b border-slate-800 bg-[#0B1120] px-4 py-4 text-white sm:px-8">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#F04E2A]">
              Ficha de relevo · 8 datos · Cabina Onda Viva
            </p>
            <h2
              id="relevo-modal-title"
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
            >
              {relevoEditar ? 'Editar registro de relevo' : 'Registrar nuevo relevo'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Salir
          </button>
        </div>
      </header>

      {/* Cuerpo desplazable a pantalla completa */}
      <form
        id="form-relevo-pantalla-completa"
        onSubmit={handleSubmit}
        className="flex-1 overflow-y-auto px-4 py-6 sm:px-8"
      >
        <div className="mx-auto w-full max-w-5xl space-y-6">
          {/* Errores de validación al intentar guardar */}
          {erroresSubmit.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-sm">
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

          {/* Bloque 1-3: Fecha, Programa y Horario */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 shadow-sm">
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
                  onChange={(e) => handleCambioFecha(e.target.value)}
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

            {/* 3a. Hora inicio, 3b. Hora fin y Duración */}
            <div className="space-y-2 border-t border-slate-100 pt-4">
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
                Horario tradicional: lunes a viernes de 7:00 a. m. a 5:00 p. m. y sábados de 7:00 a. m. a 12:00 p. m.
              </p>

              {!validacionTradicional.valido && validacionTradicional.mensaje && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                  <span>{validacionTradicional.mensaje}</span>
                </div>
              )}
            </div>
          </div>

          {/* Bloque 4-5: Titular y Relevo */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="space-y-3">
              <label htmlFor="campo-titular" className="block text-xs font-semibold text-slate-700">
                4. Presentador titular (quien falta) <span className="text-orange-600">*</span>
              </label>

              {titularesProgramaDia.length >= 2 && (
                <div className="rounded-lg border border-orange-200 bg-orange-50/60 p-3 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-orange-800">
                    Programa en pareja · ¿Quién de los dos falta hoy?
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {titularesProgramaDia.map((idSocio) => {
                      const socio = presentadores.find((p) => p.id === idSocio);
                      const otroId = titularesProgramaDia.find((id) => id !== idSocio);
                      const otro = presentadores.find((p) => p.id === otroId);
                      const seleccionado = titularId === idSocio;
                      if (!socio) return null;
                      return (
                        <button
                          key={idSocio}
                          type="button"
                          onClick={() => {
                            setTitularId(idSocio);
                            if (relevoId === idSocio || (otroId && relevoId === otroId)) {
                              setRelevoId('');
                            }
                          }}
                          className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                            seleccionado
                              ? 'border-orange-600 bg-white text-slate-900 ring-1 ring-orange-600/30'
                              : 'border-orange-200/80 bg-white/70 text-slate-700 hover:bg-white'
                          }`}
                        >
                          <span className="block text-xs font-bold">
                            Falta {socio.nombre}
                          </span>
                          {otro && (
                            <span className="block text-[11px] text-slate-500">
                              Se busca pareja para {otro.nombre}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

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
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              >
                <option value="">Selecciona al titular...</option>
                {presentadores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>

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

              {companeroParejaObj && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                  <strong>Modo pareja al aire:</strong> se busca reemplazo para hacer pareja con{' '}
                  <strong>{companeroParejaObj.nombre}</strong> (por eso{' '}
                  {companeroParejaObj.nombre} no aparece como opción de reemplazo).
                </div>
              )}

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
                  .filter((p) => p.activo && p.id !== titularId && p.id !== companeroParejaId)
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
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
          </div>

          {/* Bloque 6: Motivo de ausencia desplegable dividido por categorías + Códigos personalizados + Soporte */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  6. Motivo de ausencia <span className="text-orange-600">*</span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Despliega el selector para ver las categorías o añade un nuevo código personalizado si la coordinación lo requiere.
                </p>
              </div>
              {onCrearMotivoPersonalizado && (
                <button
                  type="button"
                  onClick={() => {
                    setMostrandoNuevoCodigo((prev) => !prev);
                    setErrorNuevoCodigo('');
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800 transition-colors hover:bg-orange-100 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {mostrandoNuevoCodigo ? 'Cerrar nuevo código' : 'Añadir nuevo código'}
                </button>
              )}
            </div>

            {/* Subformulario para que la coordinadora añada nuevos códigos de ausencia */}
            {mostrandoNuevoCodigo && (
              <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Crear nuevo código de ausencia en cabina
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Se guardará en tu nube para usarlo hoy y en futuros relevos.
                    </p>
                  </div>
                </div>

                {errorNuevoCodigo && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {errorNuevoCodigo}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="nuevo-motivo-codigo"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Código <span className="text-orange-600">*</span>
                    </label>
                    <input
                      id="nuevo-motivo-codigo"
                      type="text"
                      maxLength={16}
                      value={nuevoCodigo}
                      onChange={(e) => setNuevoCodigo(e.target.value.toUpperCase())}
                      placeholder="Ej. CAP-E"
                      className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono-num text-xs uppercase text-slate-900 focus:border-orange-600 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="nuevo-motivo-nombre"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Motivo en bitácora <span className="text-orange-600">*</span>
                    </label>
                    <input
                      id="nuevo-motivo-nombre"
                      type="text"
                      maxLength={80}
                      value={nuevoMotivoNombre}
                      onChange={(e) => setNuevoMotivoNombre(e.target.value)}
                      placeholder="Ej. Capacitación o taller externo"
                      className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="nuevo-motivo-categoria"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Categoría donde aparecerá
                    </label>
                    <select
                      id="nuevo-motivo-categoria"
                      value={nuevaCategoria}
                      onChange={(e) =>
                        setNuevaCategoria(e.target.value as CategoriaMotivoAusencia)
                      }
                      className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none"
                    >
                      {CATEGORIAS_MOTIVOS_AUSENCIA.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.id}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="nuevo-motivo-soporte"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Soporte / pago sugerido por defecto
                    </label>
                    <select
                      id="nuevo-motivo-soporte"
                      value={nuevoSoporteDefecto}
                      onChange={(e) =>
                        setNuevoSoporteDefecto(e.target.value as EstadoSoporte)
                      }
                      className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none"
                    >
                      <option value="Si">Sí tiene soporte (Sí se paga)</option>
                      <option value="Pendiente">Pendiente (Por verificar)</option>
                      <option value="No">Sin soporte (No se paga)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="nuevo-motivo-cuando"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Cuándo usarlo <span className="text-orange-600">*</span>
                  </label>
                  <input
                    id="nuevo-motivo-cuando"
                    type="text"
                    maxLength={240}
                    value={nuevoCuandoUsarlo}
                    onChange={(e) => setNuevoCuandoUsarlo(e.target.value)}
                    placeholder="Ej. Cuando el presentador asiste a formación, foro o actividad aprobada por dirección."
                    className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMostrandoNuevoCodigo(false);
                      setErrorNuevoCodigo('');
                    }}
                    className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={guardandoCodigo}
                    onClick={handleGuardarNuevoCodigo}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F04E2A] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#d93e1b] disabled:opacity-60"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {guardandoCodigo ? 'Guardando código...' : 'Guardar y seleccionar código'}
                  </button>
                </div>
              </div>
            )}

            {/* Desplegable principal: muestra el motivo elegido y abre las categorías al hacer clic */}
            <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
              <button
                type="button"
                aria-expanded={motivoDesplegado}
                onClick={() => setMotivoDesplegado((prev) => !prev)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-block rounded bg-orange-600 px-2 py-0.5 font-mono-num text-[11px] font-bold text-white">
                      {obtenerCodigoMotivo(
                        motivo,
                        catalogoCompleto,
                        relevoEditar?.motivoCodigo
                      )}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{motivo}</span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {motivoActualInfo.categoria}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {motivoActualInfo.cuandoUsarlo}
                  </p>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                  {motivoDesplegado ? 'Ocultar lista' : 'Cambiar motivo'}
                  <ChevronDown
                    className={`h-4 w-4 text-slate-500 transition-transform ${
                      motivoDesplegado ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {/* Panel desplegable dividido en categorías colapsables */}
              {motivoDesplegado && (
                <div className="border-t border-slate-200 bg-slate-50/70 p-3 space-y-2">
                  {CATEGORIAS_MOTIVOS_AUSENCIA.map((cat) => {
                    const itemsCategoria = catalogoCompleto.filter(
                      (item) => item.categoria === cat.id
                    );
                    const abierta = categoriaAbierta === cat.id;
                    const contieneSeleccionado = itemsCategoria.some(
                      (item) => item.motivo === motivo
                    );

                    return (
                      <div
                        key={cat.id}
                        className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                      >
                        {/* Cabecera de la categoría desplegable */}
                        <button
                          type="button"
                          aria-expanded={abierta}
                          onClick={() =>
                            setCategoriaAbierta((prev) => (prev === cat.id ? null : cat.id))
                          }
                          className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                            abierta
                              ? 'bg-slate-900 text-white'
                              : 'bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {iconoCategoria(cat.id)}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold">{cat.id}</span>
                                <span
                                  className={`text-[11px] ${
                                    abierta ? 'text-slate-300' : 'text-slate-500'
                                  }`}
                                >
                                  ({itemsCategoria.length} opciones)
                                </span>
                                {contieneSeleccionado && !abierta && (
                                  <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800">
                                    Actual:{' '}
                                    {obtenerCodigoMotivo(
                                      motivo,
                                      catalogoCompleto,
                                      relevoEditar?.motivoCodigo
                                    )}
                                  </span>
                                )}
                              </div>
                              <p
                                className={`text-[11px] truncate ${
                                  abierta ? 'text-slate-300' : 'text-slate-500'
                                }`}
                              >
                                {cat.descripcion}
                              </p>
                            </div>
                          </div>

                          {abierta ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-300" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                        </button>

                        {/* Tabla desplegada de esta categoría: Código | Motivo en bitácora | Cuándo usarlo */}
                        {abierta && (
                          <div className="overflow-x-auto border-t border-slate-200">
                            <table className="w-full border-collapse text-left text-xs">
                              <thead>
                                <tr className="border-b border-slate-200 bg-slate-100 text-slate-700">
                                  <th className="px-3 py-2 font-semibold whitespace-nowrap">Código</th>
                                  <th className="px-3 py-2 font-semibold">Motivo en bitácora</th>
                                  <th className="px-3 py-2 font-semibold">Cuándo usarlo</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {itemsCategoria.map((item) => {
                                  const seleccionado = motivo === item.motivo;
                                  return (
                                    <tr
                                      key={item.id || item.codigo}
                                      onClick={() => handleSeleccionarMotivo(item.motivo)}
                                      className={`cursor-pointer transition-colors ${
                                        seleccionado
                                          ? 'bg-orange-50 text-slate-950'
                                          : 'bg-white text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      <td className="px-3 py-2.5 align-top whitespace-nowrap">
                                        <span
                                          className={`inline-block rounded px-2 py-0.5 font-mono-num text-[11px] font-bold ${
                                            seleccionado
                                              ? 'bg-orange-600 text-white'
                                              : 'bg-slate-100 text-slate-800'
                                          }`}
                                        >
                                          {item.codigo}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2.5 align-top font-semibold text-slate-900">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span>{item.motivo}</span>
                                          {item.esPersonalizado && (
                                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                              Personalizado
                                            </span>
                                          )}
                                          {seleccionado && (
                                            <Check className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                                          )}
                                        </div>
                                      </td>
                                      <td className="px-3 py-2.5 align-top text-slate-600 leading-relaxed">
                                        <div className="flex items-start justify-between gap-2">
                                          <span>{item.cuandoUsarlo}</span>
                                          {item.esPersonalizado &&
                                            item.id &&
                                            onEliminarMotivoPersonalizado && (
                                              <button
                                                type="button"
                                                title="Eliminar código personalizado"
                                                aria-label={`Eliminar código ${item.codigo}`}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  void onEliminarMotivoPersonalizado(item.id!);
                                                }}
                                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                                              >
                                                <Trash2 className="h-3.5 w-3.5" />
                                              </button>
                                            )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {onCrearMotivoPersonalizado && !mostrandoNuevoCodigo && (
                    <button
                      type="button"
                      onClick={() => {
                        setMostrandoNuevoCodigo(true);
                        setErrorNuevoCodigo('');
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-orange-300 bg-white px-3 py-2 text-xs font-semibold text-orange-700 transition-colors hover:bg-orange-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      ¿No encuentras el motivo? Añadir nuevo código personalizado
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Selector debajo del motivo: ¿Tiene soporte? (define si se le paga o no) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-orange-600 shrink-0" />
                <div>
                  <span className="block text-xs font-bold text-slate-900">
                    ¿Tiene soporte? (define si se le paga o no en nómina)
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Elige si el titular presentó soporte válido para el pago, no tiene soporte o quedó pendiente por entregar.
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {OPCIONES_SOPORTE.map((op) => {
                  const activo = estadoSoporte === op.valor;
                  return (
                    <button
                      key={op.valor}
                      type="button"
                      onClick={() => setEstadoSoporte(op.valor)}
                      className={`flex items-start gap-2.5 rounded-lg border p-3.5 text-left transition-colors ${
                        activo
                          ? op.claseActivo
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="mt-0.5">{op.icono}</div>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold">{op.titulo}</span>
                        <span className="mt-0.5 block text-[11px] opacity-85">
                          {op.subtitulo}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bloque 7-8: Estado del relevo y Observaciones */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 shadow-sm">
            <div>
              <span className="block text-xs font-semibold text-slate-700">
                7. Estado del relevo <span className="text-orange-600">*</span>
              </span>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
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

            <div>
              <label htmlFor="campo-obs" className="block text-xs font-semibold text-slate-700">
                8. Observaciones
              </label>
              <textarea
                id="campo-obs"
                rows={3}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Ej. Avisó a las 6:30 a. m., guion listo en carpeta compartida, adjuntó incapacidad..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>
          </div>
        </div>
      </form>

      {/* Barra inferior fija con botón Salir y Guardar relevo */}
      <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3.5 sm:px-8">
        <div className="mx-auto flex w-full max-w-5xl flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500 hidden sm:block">
            Al presionar <strong>Guardar relevo</strong>, la ficha se guarda en tu nube y vuelves automáticamente a la bitácora.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onCerrar}
              disabled={guardando}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-6 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              Salir
            </button>
            <button
              type="submit"
              form="form-relevo-pantalla-completa"
              disabled={guardando}
              className="min-h-[44px] rounded-lg bg-[#F04E2A] px-7 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#d93e1b] disabled:opacity-60 whitespace-nowrap"
            >
              {guardando
                ? 'Guardando...'
                : relevoEditar
                ? 'Guardar cambios'
                : 'Guardar relevo'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
