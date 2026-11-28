/**
 * Componente raíz de "Onda Viva · Bitácora de Relevos".
 * Coordina la autenticación persistente con Google (Firebase Auth),
 * la sincronización en tiempo real con Cloud Firestore, las alertas de cabina
 * y la navegación entre Bitácora, Parrilla Semanal, Equipo y Reportes/RR. HH.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Compass,
  Database,
  LogOut,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BackupModal } from './components/BackupModal';
import { BitacoraView } from './components/BitacoraView';
import {
  BuscadorDisponibilidadModal,
  PrellenadoTurno,
} from './components/BuscadorDisponibilidadModal';
import { ConfirmModal } from './components/ConfirmModal';
import { MonitorEnVivo } from './components/MonitorEnVivo';
import { OndaSonoraSVG } from './components/OndaSonoraSVG';
import { ParrillaSemanalView } from './components/ParrillaSemanalView';
import { PresentadoresStatsView } from './components/PresentadoresStatsView';
import { RelevoFormModal } from './components/RelevoFormModal';
import { ResumenReportesView } from './components/ResumenReportesView';
import { ModoTour, TourGuiadoModal } from './components/TourGuiadoModal';
import {
  generarRelevosEjemplo,
  PRESENTADORES_INICIALES,
  PROGRAMAS_INICIALES,
} from './data/seedData';
import { auth } from './firebase';
import {
  BackupData,
  CambioHistorialRelevo,
  EstadoRelevo,
  FiltrosBitacora,
  MotivoPersonalizado,
  Presentador,
  Programa,
  Relevo,
} from './types/bitacora';
import { formatearRangoHorario, getHoyYMananaISO } from './utils/dateUtils';
import {
  actualizarPreferenciasPerfilCloud,
  actualizarPresentadorCloud,
  actualizarProgramaCloud,
  actualizarRelevoCloud,
  asegurarPerfilYEspacioCloud,
  borrarTodosRelevosCloud,
  cambiarEstadoRelevoCloud,
  crearMotivoPersonalizadoCloud,
  crearPresentadorCloud,
  crearProgramaCloud,
  crearRelevoCloud,
  eliminarMotivoPersonalizadoCloud,
  eliminarPresentadorCloud,
  eliminarProgramaCloud,
  eliminarRelevoCloud,
  PerfilCoordinador,
  reemplazarCatalogoYRelevosCloud,
  restaurarBackupCloud,
  sincronizarParrillaCompletaSiEsLegada,
  suscribirEspacioCloud,
} from './utils/firestoreBitacora';
import {
  detectarChoquesHorario,
  obtenerCodigoMotivo,
  obtenerEstadoSoporte,
  obtenerTodosTitularesPrograma,
  soporteATipoRemuneracion,
} from './utils/relevoLogic';

/** Pestañas principales de navegación dentro de la cabina */
type VistaActiva = 'bitacora' | 'parrilla' | 'equipo' | 'resumen';

/** Acciones destructivas o de reinicio que requieren confirmación modal previa */
type AccionConfirmacion =
  | { tipo: 'eliminarRelevo'; relevo: Relevo }
  | { tipo: 'eliminarPresentador'; presentador: Presentador }
  | { tipo: 'eliminarPrograma'; programa: Programa }
  | { tipo: 'empezarDeCero' }
  | { tipo: 'cargarEjemplo' }
  | null;

export default function App() {
  const [usuarioFirebase, setUsuarioFirebase] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [perfil, setPerfil] = useState<PerfilCoordinador | null>(null);
  const [cargandoNube, setCargandoNube] = useState(false);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);

  const [presentadores, setPresentadores] = useState<Presentador[]>([]);
  const [programas, setProgramas] = useState<Programa[]>([]);
  const [relevos, setRelevos] = useState<Relevo[]>([]);
  const [motivosPersonalizados, setMotivosPersonalizados] = useState<MotivoPersonalizado[]>([]);

  const [vista, setVista] = useState<VistaActiva>('bitacora');
  const [filtros, setFiltros] = useState<FiltrosBitacora>({
    busqueda: '',
    presentadorId: 'Todos',
    programaId: 'Todos',
    estado: 'Todos',
    fechaDesde: '',
    fechaHasta: '',
  });

  const [modalFormAbierto, setModalFormAbierto] = useState(false);
  const [modalDisponibilidadAbierto, setModalDisponibilidadAbierto] = useState(false);
  const [relevoEditar, setRelevoEditar] = useState<Relevo | null>(null);
  const [prellenadoModal, setPrellenadoModal] = useState<PrellenadoTurno | null>(null);
  const [modalBackupAbierto, setModalBackupAbierto] = useState(false);
  const [confirmacion, setConfirmacion] = useState<AccionConfirmacion>(null);
  const [avisoToast, setAvisoToast] = useState<string | null>(null);
  const [miPresentadorId, setMiPresentadorId] = useState<string>('');
  const [modoTour, setModoTour] = useState<ModoTour>('cerrado');
  const [temaOscuro, setTemaOscuro] = useState<boolean>(() => {
    try {
      return localStorage.getItem('onda_viva_tema') === 'oscuro';
    } catch {
      return false;
    }
  });

  // Aplicar y guardar preferencia del Modo Cabina Oscuro
  useEffect(() => {
    document.documentElement.classList.toggle('tema-cabina-oscuro', temaOscuro);
    try {
      localStorage.setItem('onda_viva_tema', temaOscuro ? 'oscuro' : 'claro');
    } catch {
      // Silencioso si el almacenamiento está restringido
    }
  }, [temaOscuro]);

  // Escuchar estado de autenticación persistente en Firebase
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioFirebase(user);
      setAuthReady(true);
      if (!user) {
        setPerfil(null);
        setPresentadores([]);
        setProgramas([]);
        setRelevos([]);
        setMotivosPersonalizados([]);
        setMiPresentadorId('');
        setCargandoNube(false);
        setModalFormAbierto(false);
        setModalDisponibilidadAbierto(false);
        setModalBackupAbierto(false);
        setConfirmacion(null);
        setModoTour('cerrado');
      }
    });
    return () => unsubAuth();
  }, []);

  // Sincronizar perfil y colecciones de Firestore cuando hay usuario autenticado
  useEffect(() => {
    if (!usuarioFirebase) return;

    let cancelado = false;
    let unsubDatos: (() => void) | null = null;
    const cargados = { pres: false, prog: false, rel: false, mot: false };

    setCargandoNube(true);
    setFirestoreError(null);

    const iniciarNube = async () => {
      try {
        const perfilObtenido = await asegurarPerfilYEspacioCloud(usuarioFirebase);
        if (cancelado) return;

        setPerfil(perfilObtenido);
        setMiPresentadorId(perfilObtenido.miPresentadorId || '');
        setVista('bitacora');
        setModoTour(!perfilObtenido.tourVisto ? 'invitacion' : 'cerrado');
        setAvisoToast(`Bienvenido/a coordinador/a: ${perfilObtenido.nombre}.`);

        unsubDatos = suscribirEspacioCloud(usuarioFirebase.uid, {
          onPresentadores: (lista) => {
            if (cancelado) return;
            setPresentadores(lista);
            cargados.pres = true;
            if (cargados.pres && cargados.prog && cargados.rel && cargados.mot) {
              setCargandoNube(false);
            }
          },
          onProgramas: (lista) => {
            if (cancelado) return;
            setProgramas(lista);
            cargados.prog = true;
            if (cargados.pres && cargados.prog && cargados.rel && cargados.mot) {
              setCargandoNube(false);
            }
          },
          onRelevos: (lista) => {
            if (cancelado) return;
            setRelevos(lista);
            cargados.rel = true;
            if (cargados.pres && cargados.prog && cargados.rel && cargados.mot) {
              setCargandoNube(false);
            }
          },
          onMotivosPersonalizados: (lista) => {
            if (cancelado) return;
            setMotivosPersonalizados(lista);
            cargados.mot = true;
            if (cargados.pres && cargados.prog && cargados.rel && cargados.mot) {
              setCargandoNube(false);
            }
          },
          onError: (err) => {
            if (cancelado) return;
            setFirestoreError(err);
            setCargandoNube(false);
          },
        });
      } catch (err) {
        if (cancelado) return;
        setFirestoreError(err instanceof Error ? err : new Error(String(err)));
        setCargandoNube(false);
      }
    };

    void iniciarNube();

    return () => {
      cancelado = true;
      if (unsubDatos) unsubDatos();
    };
  }, [usuarioFirebase]);

  // Migra automáticamente cuentas con parrillas antiguas de 10 o 34 programas al esquema oficial de 12 con parejas
  const parrillaSincronizadaUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!usuarioFirebase || cargandoNube || programas.length === 0) return;
    if (parrillaSincronizadaUidRef.current === usuarioFirebase.uid) return;
    parrillaSincronizadaUidRef.current = usuarioFirebase.uid;

    void sincronizarParrillaCompletaSiEsLegada(usuarioFirebase.uid, programas).then(
      (actualizada) => {
        if (actualizada) {
          setAvisoToast(
            'Parrilla actualizada a 12 programas (individuales y en pareja) con los 34 presentadores activos.'
          );
        }
      }
    );
  }, [usuarioFirebase, cargandoNube, programas]);

  /** Muestra un mensaje temporal de confirmación en la parte superior de la pantalla */
  const mostrarToast = (mensaje: string) => {
    setAvisoToast(mensaje);
  };

  // Oculta automáticamente la notificación tipo toast después de 4 segundos
  useEffect(() => {
    if (!avisoToast) return;
    const timer = setTimeout(() => setAvisoToast(null), 4000);
    return () => clearTimeout(timer);
  }, [avisoToast]);

  /** Guarda en Firestore el presentador asociado al botón "Mis turnos" */
  const handleSeleccionarMiPresentador = async (presentadorId: string) => {
    setMiPresentadorId(presentadorId);
    if (!usuarioFirebase) return;
    try {
      await actualizarPreferenciasPerfilCloud(usuarioFirebase.uid, {
        miPresentadorId: presentadorId,
      });
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Marca en el perfil en la nube que el coordinador ya completó o cerró el tour inicial */
  const handleMarcarTourVisto = async () => {
    if (!usuarioFirebase) return;
    setPerfil((prev) => (prev ? { ...prev, tourVisto: true } : prev));
    try {
      await actualizarPreferenciasPerfilCloud(usuarioFirebase.uid, {
        tourVisto: true,
      });
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Cierra la sesión activa de Google Firebase Auth y limpia los modales abiertos */
  const handleCerrarSesion = async () => {
    try {
      await signOut(auth);
      setModalFormAbierto(false);
      setModalDisponibilidadAbierto(false);
      setModalBackupAbierto(false);
      setConfirmacion(null);
      setModoTour('cerrado');
    } catch {
      mostrarToast('No se pudo cerrar sesión. Inténtalo nuevamente.');
    }
  };

  // Filtra los relevos pendientes cuya fecha es hoy o mañana para mostrar la alerta prioritaria
  const pendientesHoyYManana = useMemo(() => {
    const { hoy, manana } = getHoyYMananaISO();
    return relevos
      .filter(
        (r) =>
          r.estado === 'Pendiente' && (r.fecha === hoy || r.fecha === manana)
      )
      .sort(
        (a, b) =>
          a.fecha.localeCompare(b.fecha) || a.horaInicio.localeCompare(b.horaInicio)
      )
      .map((r) => ({
        ...r,
        etiquetaDia: r.fecha === hoy ? 'Hoy' : 'Mañana',
      }));
  }, [relevos]);

  // Calcula todos los cruces de horario donde un presentador cubre dos programas simultáneos
  const choques = useMemo(() => detectarChoquesHorario(relevos), [relevos]);

  /** Abre el formulario en blanco para registrar un nuevo relevo */
  const handleAbrirNuevoRelevo = () => {
    setRelevoEditar(null);
    setPrellenadoModal(null);
    setModalFormAbierto(true);
  };

  /** Abre el formulario prellenado desde una celda de la parrilla, monitor en vivo o simulador */
  const handleAbrirDesdeParrilla = (datos: PrellenadoTurno) => {
    setRelevoEditar(null);
    setPrellenadoModal(datos);
    setModalFormAbierto(true);
  };

  /** Abre el formulario cargado con los datos de un relevo existente para editarlo */
  const handleAbrirEditarRelevo = (relevo: Relevo) => {
    setPrellenadoModal(null);
    setRelevoEditar(relevo);
    setModalFormAbierto(true);
  };

  /** Crea o actualiza un relevo en Firestore generando automáticamente su registro de auditoría */
  const handleGuardarRelevo = async (
    datos: Omit<Relevo, 'id' | 'creadoEn'>,
    idExistente?: string
  ) => {
    if (!usuarioFirebase) return;
    const ahora = new Date().toISOString();
    const actor = perfil?.nombre || usuarioFirebase.displayName || 'Coordinador/a';

    try {
      if (idExistente) {
        const previo = relevos.find((r) => r.id === idExistente);
        const cambios: string[] = [];
        if (previo) {
          if (previo.estado !== datos.estado) {
            cambios.push(`Estado: ${previo.estado} → ${datos.estado}`);
          }
          if (previo.relevoNombre !== datos.relevoNombre) {
            cambios.push(
              `Relevo: ${previo.relevoNombre || 'Sin asignar'} → ${
                datos.relevoNombre || 'Sin asignar'
              }`
            );
          }
          if (previo.titularNombre !== datos.titularNombre) {
            cambios.push(`Titular: ${previo.titularNombre} → ${datos.titularNombre}`);
          }
          if (previo.fecha !== datos.fecha) {
            cambios.push(`Fecha: ${previo.fecha} → ${datos.fecha}`);
          }
          if (
            previo.horaInicio !== datos.horaInicio ||
            previo.horaFin !== datos.horaFin
          ) {
            cambios.push(
              `Horario: ${previo.horaInicio}-${previo.horaFin} → ${datos.horaInicio}-${datos.horaFin}`
            );
          }
          const sopPrev = obtenerEstadoSoporte(previo);
          const sopNuevo = obtenerEstadoSoporte(datos);
          if (sopPrev !== sopNuevo) {
            cambios.push(`Soporte/Pago: ${sopPrev} → ${sopNuevo}`);
          }
          if (previo.motivo !== datos.motivo) {
            cambios.push(
              `Motivo: ${obtenerCodigoMotivo(
                previo.motivo,
                motivosPersonalizados,
                previo.motivoCodigo
              )} → ${obtenerCodigoMotivo(
                datos.motivo,
                motivosPersonalizados,
                datos.motivoCodigo
              )}`
            );
          }
        }
        const estadoSoporteFinal = obtenerEstadoSoporte(datos);
        const tipoRemFinal = soporteATipoRemuneracion(estadoSoporteFinal);
        const entradaHistorial: CambioHistorialRelevo = {
          id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          fechaHora: ahora,
          usuario: actor,
          accion: 'Editado',
          detalle:
            cambios.length > 0
              ? cambios.join(' · ')
              : 'Motivo u observaciones actualizados',
        };
        await actualizarRelevoCloud(usuarioFirebase.uid, idExistente, {
          fecha: datos.fecha,
          programaId: datos.programaId,
          programaNombre: datos.programaNombre,
          horaInicio: datos.horaInicio,
          horaFin: datos.horaFin,
          titularId: datos.titularId,
          titularNombre: datos.titularNombre,
          relevoId: datos.relevoId,
          relevoNombre: datos.relevoNombre,
          motivo: datos.motivo,
          motivoCodigo: datos.motivoCodigo,
          estadoSoporte: estadoSoporteFinal,
          tipoRemuneracion: tipoRemFinal,
          estado: datos.estado,
          observaciones: datos.observaciones,
          actualizadoPor: actor,
          actualizadoEn: ahora,
          historial: [entradaHistorial, ...(previo?.historial ?? [])],
        });
        mostrarToast('Relevo actualizado y guardado en la nube.');
      } else {
        const estadoSoporteFinal = obtenerEstadoSoporte(datos);
        const remNueva = soporteATipoRemuneracion(estadoSoporteFinal);
        const entradaCreacion: CambioHistorialRelevo = {
          id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          fechaHora: ahora,
          usuario: actor,
          accion: 'Creado',
          detalle:
            datos.estado === 'Cubierto' && datos.relevoNombre
              ? `Registrado como Cubierto por ${datos.relevoNombre} (Soporte: ${estadoSoporteFinal})`
              : `Registrado con estado ${datos.estado} (Soporte: ${estadoSoporteFinal})`,
        };
        await crearRelevoCloud(usuarioFirebase.uid, {
          ...datos,
          estadoSoporte: estadoSoporteFinal,
          tipoRemuneracion: remNueva,
          creadoEn: ahora,
          creadoPor: actor,
          actualizadoPor: actor,
          actualizadoEn: ahora,
          historial: [entradaCreacion],
        });
        mostrarToast('Relevo guardado en tu cuenta en la nube.');
      }

      setModalFormAbierto(false);
      setRelevoEditar(null);
      setPrellenadoModal(null);
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Cambia el estado de un relevo en 1 clic; si pasa a Cubierto sin reemplazo, abre la ficha */
  const handleCambiarEstadoRapido = async (
    relevo: Relevo,
    nuevoEstado: EstadoRelevo
  ) => {
    if (!usuarioFirebase) return;
    if (nuevoEstado === relevo.estado) return;
    if (nuevoEstado === 'Cubierto' && !relevo.relevoId) {
      setPrellenadoModal(null);
      setRelevoEditar(relevo);
      setModalFormAbierto(true);
      mostrarToast('Selecciona quién cubrirá el turno para marcarlo como Cubierto.');
      return;
    }

    const ahora = new Date().toISOString();
    const actor = perfil?.nombre || usuarioFirebase.displayName || 'Coordinador/a';
    const entrada: CambioHistorialRelevo = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      fechaHora: ahora,
      usuario: actor,
      accion: 'Estado cambiado',
      detalle: `Estado: ${relevo.estado} → ${nuevoEstado}`,
    };

    try {
      await cambiarEstadoRelevoCloud(usuarioFirebase.uid, relevo.id, {
        estado: nuevoEstado,
        relevoId: nuevoEstado === 'Cubierto' ? relevo.relevoId : '',
        relevoNombre: nuevoEstado === 'Cubierto' ? relevo.relevoNombre : '',
        actualizadoPor: actor,
        actualizadoEn: ahora,
        historial: [entrada, ...(relevo.historial ?? [])],
      });
      mostrarToast(`"${relevo.programaNombre}" marcado como ${nuevoEstado}.`);
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Agrega un presentador nuevo al equipo sincronizado en la nube */
  const handleAgregarPresentador = async (datos: Omit<Presentador, 'id'>) => {
    if (!usuarioFirebase) return;
    try {
      await crearPresentadorCloud(
        usuarioFirebase.uid,
        datos,
        presentadores.length
      );
      mostrarToast(`Presentador "${datos.nombre}" agregado.`);
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Actualiza un presentador y propaga su nombre en los relevos asociados */
  const handleEditarPresentador = async (actualizado: Presentador) => {
    if (!usuarioFirebase) return;
    const indice = presentadores.findIndex((p) => p.id === actualizado.id);
    const orden = indice >= 0 ? indice : presentadores.length;
    const relevosAfectados = relevos.filter(
      (r) => r.titularId === actualizado.id || r.relevoId === actualizado.id
    );
    try {
      await actualizarPresentadorCloud(
        usuarioFirebase.uid,
        actualizado,
        relevosAfectados,
        orden
      );
      mostrarToast(`Datos de "${actualizado.nombre}" actualizados.`);
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Crea un nuevo programa dentro de la parrilla en Firestore */
  const handleAgregarPrograma = async (datos: Omit<Programa, 'id'>) => {
    if (!usuarioFirebase) return;
    try {
      await crearProgramaCloud(usuarioFirebase.uid, datos);
      mostrarToast(`Programa "${datos.nombre}" agregado.`);
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Actualiza un programa existente y sincroniza su nombre en la bitácora */
  const handleEditarPrograma = async (actualizado: Programa) => {
    if (!usuarioFirebase) return;
    const relevosAfectados = relevos.filter(
      (r) => r.programaId === actualizado.id
    );
    try {
      await actualizarProgramaCloud(
        usuarioFirebase.uid,
        actualizado,
        relevosAfectados
      );
      mostrarToast(`Programa "${actualizado.nombre}" actualizado.`);
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Ejecuta la acción confirmada por el coordinador (eliminar o reiniciar datos) */
  const handleEjecutarConfirmacion = async () => {
    if (!confirmacion || !usuarioFirebase) return;

    try {
      if (confirmacion.tipo === 'eliminarRelevo') {
        await eliminarRelevoCloud(usuarioFirebase.uid, confirmacion.relevo.id);
        mostrarToast('Registro de relevo eliminado.');
      } else if (confirmacion.tipo === 'eliminarPresentador') {
        const idEliminar = confirmacion.presentador.id;
        const programasAfectados = programas.filter((prog) =>
          obtenerTodosTitularesPrograma(prog).includes(idEliminar)
        );
        await eliminarPresentadorCloud(
          usuarioFirebase.uid,
          idEliminar,
          programasAfectados
        );
        mostrarToast(`"${confirmacion.presentador.nombre}" fue retirado de la lista.`);
      } else if (confirmacion.tipo === 'eliminarPrograma') {
        await eliminarProgramaCloud(usuarioFirebase.uid, confirmacion.programa.id);
        mostrarToast(`Programa "${confirmacion.programa.nombre}" eliminado.`);
      } else if (confirmacion.tipo === 'empezarDeCero') {
        await borrarTodosRelevosCloud(usuarioFirebase.uid);
        mostrarToast('Bitácora limpia: todos los relevos fueron borrados.');
      } else if (confirmacion.tipo === 'cargarEjemplo') {
        await reemplazarCatalogoYRelevosCloud(
          usuarioFirebase.uid,
          PRESENTADORES_INICIALES,
          PROGRAMAS_INICIALES,
          generarRelevosEjemplo(),
          true
        );
        mostrarToast('Datos de ejemplo restaurados en la nube.');
      }
      setConfirmacion(null);
    } catch (err) {
      setConfirmacion(null);
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Restaura una copia de seguridad JSON completa en Firestore */
  const handleRestaurarBackup = async (backup: BackupData) => {
    if (!usuarioFirebase) return;
    try {
      await restaurarBackupCloud(usuarioFirebase.uid, backup);
      mostrarToast('Copia de seguridad restaurada en la nube con éxito.');
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Guarda un código de motivo de ausencia personalizado creado desde el formulario */
  const handleCrearMotivoPersonalizado = async (
    datos: Omit<MotivoPersonalizado, 'id' | 'esPersonalizado'>
  ) => {
    if (!usuarioFirebase) return;
    try {
      await crearMotivoPersonalizadoCloud(usuarioFirebase.uid, datos);
      mostrarToast(`Código "${datos.codigo}" guardado en tu catálogo de motivos.`);
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  /** Elimina un código de motivo personalizado del catálogo en la nube */
  const handleEliminarMotivoPersonalizado = async (motivoId: string) => {
    if (!usuarioFirebase) return;
    try {
      await eliminarMotivoPersonalizadoCloud(usuarioFirebase.uid, motivoId);
      mostrarToast('Código personalizado eliminado del catálogo.');
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  // Textos y estilo del diálogo de confirmación según la acción pendiente
  const datosModalConfirm = useMemo(() => {
    if (!confirmacion) return null;
    if (confirmacion.tipo === 'eliminarRelevo') {
      return {
        titulo: '¿Eliminar este relevo?',
        mensaje: `Se borrará el registro de "${confirmacion.relevo.programaNombre}" (${confirmacion.relevo.fecha}) donde faltó ${confirmacion.relevo.titularNombre}. Esta acción no se puede deshacer.`,
        textoConfirmar: 'Sí, eliminar relevo',
        variante: 'peligro' as const,
      };
    }
    if (confirmacion.tipo === 'eliminarPresentador') {
      return {
        titulo: '¿Quitar presentador del equipo?',
        mensaje: `Se quitará a ${confirmacion.presentador.nombre} de la lista activa. Los relevos históricos ya guardados conservarán su nombre para no perder el historial.`,
        textoConfirmar: 'Quitar presentador',
        variante: 'peligro' as const,
      };
    }
    if (confirmacion.tipo === 'eliminarPrograma') {
      return {
        titulo: '¿Eliminar programa de la parrilla?',
        mensaje: `Se eliminará "${confirmacion.programa.nombre}" del catálogo de programas. Los registros ya anotados en la bitácora se conservarán.`,
        textoConfirmar: 'Eliminar programa',
        variante: 'peligro' as const,
      };
    }
    if (confirmacion.tipo === 'empezarDeCero') {
      return {
        titulo: '¿Borrar todos los relevos y empezar de cero?',
        mensaje:
          'Se eliminarán todos los registros de la bitácora actual para comenzar desde cero. Tu catálogo de presentadores y programas se mantendrá listo para usar.',
        textoConfirmar: 'Borrar todos los relevos',
        variante: 'peligro' as const,
      };
    }
    return {
      titulo: '¿Restaurar datos de ejemplo?',
      mensaje:
        'Se reemplazarán los datos actuales con los 34 presentadores, 12 programas y relevos de prueba de Onda Viva.',
      textoConfirmar: 'Cargar datos de ejemplo',
      variante: 'advertencia' as const,
    };
  }, [confirmacion]);

  // Propaga errores críticos de Firestore hacia el ErrorBoundary global
  if (firestoreError) {
    throw firestoreError;
  }

  // Pantalla de espera mientras Firebase verifica si existe una sesión activa
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B1120] onda-studio-grid flex flex-col items-center justify-center p-6 text-white">
        <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900/90 p-7 text-center space-y-4 shadow-2xl">
          <div className="mx-auto flex justify-center">
            <OndaSonoraSVG variante="marca" />
          </div>
          <p className="font-display text-2xl font-bold tracking-tight text-white">
            Onda Viva
          </p>
          <p className="text-xs text-slate-300">
            Verificando tu sesión guardada...
          </p>
        </div>
      </div>
    );
  }

  // Si no hay usuario autenticado, muestra el acceso con Google
  if (!usuarioFirebase) {
    return <AuthScreen />;
  }

  // Pantalla de carga inicial mientras se sincronizan las colecciones desde Firestore
  if (cargandoNube || !perfil) {
    return (
      <div className="min-h-screen bg-[#0B1120] onda-studio-grid flex flex-col items-center justify-center p-6 text-white">
        <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900/90 p-7 text-center space-y-4 shadow-2xl">
          <div className="mx-auto flex justify-center">
            <OndaSonoraSVG variante="banner" className="h-8" />
          </div>
          <p className="font-display text-2xl font-bold tracking-tight text-white">
            Cargando tu cabina...
          </p>
          <p className="text-xs text-slate-300 leading-relaxed">
            Sincronizando tus relevos, parrilla y equipo desde la nube.
          </p>
        </div>
      </div>
    );
  }

  const nombreCoordinador =
    perfil.nombre || usuarioFirebase.displayName || 'Coordinador/a';
  const correoCoordinador = perfil.email || usuarioFirebase.email || '';

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      {/* Barra superior (Top Bar Contract: 3 zonas en una sola línea) */}
      <header className="no-print border-b border-slate-800/80 bg-[#0B1120] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <a
            href="#inicio"
            onClick={(e) => {
              e.preventDefault();
              setVista('bitacora');
            }}
            className="inline-flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <OndaSonoraSVG variante="marca" />
            <span>Onda Viva</span>
          </a>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
          >
            <button
              type="button"
              onClick={() => setVista('bitacora')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                vista === 'bitacora'
                  ? 'border-[#F04E2A] text-white'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Bitácora
            </button>
            <button
              type="button"
              onClick={() => setVista('parrilla')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                vista === 'parrilla'
                  ? 'border-[#F04E2A] text-white'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Parrilla
            </button>
            <button
              type="button"
              onClick={() => setVista('equipo')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                vista === 'equipo'
                  ? 'border-[#F04E2A] text-white'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Equipo y Equidad
            </button>
            <button
              type="button"
              onClick={() => setVista('resumen')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                vista === 'resumen'
                  ? 'border-[#F04E2A] text-white'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Gráficas y PDF
            </button>
          </nav>

          <div className="shrink-0" data-tour-id="tour-registrar">
            <button
              type="button"
              onClick={handleAbrirNuevoRelevo}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F04E2A] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#d93e1b] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Registrar relevo
            </button>
          </div>
        </div>
      </header>

      {/* Navegación móvil compacta */}
      <nav
        aria-label="Navegación móvil"
        className="no-print md:hidden border-b border-slate-200 bg-white px-3 py-2"
      >
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setVista('bitacora')}
            className={`min-h-[38px] rounded-md px-1.5 text-[11px] font-semibold whitespace-nowrap ${
              vista === 'bitacora'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            Bitácora
          </button>
          <button
            type="button"
            onClick={() => setVista('parrilla')}
            className={`min-h-[38px] rounded-md px-1.5 text-[11px] font-semibold whitespace-nowrap ${
              vista === 'parrilla'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            Parrilla
          </button>
          <button
            type="button"
            onClick={() => setVista('equipo')}
            className={`min-h-[38px] rounded-md px-1.5 text-[11px] font-semibold whitespace-nowrap ${
              vista === 'equipo'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            Equipo
          </button>
          <button
            type="button"
            onClick={() => setVista('resumen')}
            className={`min-h-[38px] rounded-md px-1.5 text-[11px] font-semibold whitespace-nowrap ${
              vista === 'resumen'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            Gráficas
          </button>
        </div>
      </nav>

      {/* Franja de Cabina Onda Viva con onda sonora viva */}
      <section className="no-print bg-[#0B1120] onda-studio-grid border-b border-slate-800 text-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#F04E2A]">
                Al aire · Cabina de coordinación
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                {vista === 'bitacora'
                  ? 'Bitácora de Relevos'
                  : vista === 'parrilla'
                  ? 'Parrilla Semanal en Vivo'
                  : vista === 'equipo'
                  ? 'Presentadores, Contadores y Equidad'
                  : 'Reportes, Gráficas y Nómina RR. HH.'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 tabular-nums">
                Sesión: <strong className="text-white">{nombreCoordinador}</strong>
                {correoCoordinador ? ` (${correoCoordinador})` : ''} ·{' '}
                {relevos.length} relevos · {presentadores.length} presentadores ·{' '}
                {programas.length} programas
              </p>
            </div>

            <div className="flex flex-col items-start lg:items-end gap-3">
              <div className="w-full max-w-xs hidden sm:block opacity-90">
                <OndaSonoraSVG variante="banner" className="h-8" />
              </div>
              <div
                className="flex flex-wrap items-center gap-2"
                data-tour-id="tour-cabina-acciones"
              >
                <button
                  type="button"
                  onClick={() => setTemaOscuro((prev) => !prev)}
                  title={
                    temaOscuro
                      ? 'Cambiar a modo claro'
                      : 'Activar Modo Cabina Oscuro para estudio'
                  }
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  {temaOscuro ? (
                    <>
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                      Modo claro
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 text-[#F04E2A]" />
                      Modo cabina oscuro
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setModoTour('activo')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <Compass className="h-3.5 w-3.5 text-[#F04E2A]" />
                  Tour y dudas
                </button>
                <button
                  type="button"
                  onClick={() => setModalBackupAbierto(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <Database className="h-3.5 w-3.5 text-[#F04E2A]" />
                  Copia de seguridad
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmacion({ tipo: 'empezarDeCero' })}
                  disabled={relevos.length === 0}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-900/70 bg-red-950/60 px-3.5 py-1.5 text-xs font-semibold text-red-200 transition-colors hover:bg-red-900/70 disabled:opacity-40 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Empezar de cero
                </button>
                <button
                  type="button"
                  onClick={handleCerrarSesion}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5 text-slate-400" />
                  Cerrar sesión
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Monitor en vivo "Al Aire Ahora" con reloj real y cálculo de cambio de turno */}
      <div data-tour-id="tour-monitor-vivo">
        <MonitorEnVivo
          programas={programas}
          presentadores={presentadores}
          relevos={relevos}
          motivosPersonalizados={motivosPersonalizados}
          onEditarRelevo={handleAbrirEditarRelevo}
          onRegistrarParaPrograma={handleAbrirDesdeParrilla}
        />
      </div>

      {/* Contenido principal */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-5">
        {/* Notificación de confirmación */}
        {avisoToast && (
          <div
            role="status"
            className="no-print flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-900"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              {avisoToast}
            </span>
          </div>
        )}

        {/* Alertas visibles: Relevos pendientes de HOY y MAÑANA (Nivel 2 #3) */}
        {pendientesHoyYManana.length > 0 && (
          <div className="no-print rounded-xl border border-amber-300 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="flex-1 space-y-2">
                <div>
                  <h2 className="font-sans text-sm font-bold text-amber-950">
                    Atención: {pendientesHoyYManana.length} relevo(s) pendiente(s) para hoy y mañana
                  </h2>
                  <p className="text-xs text-amber-900">
                    Estos programas aún no tienen presentador de relevo confirmado:
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {pendientesHoyYManana.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {p.etiquetaDia} · {p.programaNombre}
                        </p>
                        <p className="truncate text-[11px] text-slate-600">
                          <span className="font-mono-num">
                            {formatearRangoHorario(p.horaInicio, p.horaFin)}
                          </span>{' '}
                          · Titular: {p.titularNombre}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAbrirEditarRelevo(p)}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-md bg-[#F04E2A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d93e1b] whitespace-nowrap"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Asignar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Alertas de choques de horario (Nivel 3 #1) */}
        {choques.length > 0 && (
          <div className="no-print rounded-xl border border-red-300 bg-red-50 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
              <div className="flex-1 space-y-2">
                <h2 className="font-sans text-sm font-bold text-red-950">
                  Choque de horario detectado ({choques.length})
                </h2>
                <div className="space-y-2">
                  {choques.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-white px-3.5 py-2.5 text-xs"
                    >
                      <p className="text-slate-800">
                        <strong>{c.presentadorNombre}</strong> tiene cruce el{' '}
                        <span className="font-mono-num">{c.fecha}</span> entre{' '}
                        <strong>{c.relevoA.programaNombre}</strong> (
                        {formatearRangoHorario(c.relevoA.horaInicio, c.relevoA.horaFin)}) y{' '}
                        <strong>{c.relevoB.programaNombre}</strong> (
                        {formatearRangoHorario(c.relevoB.horaInicio, c.relevoB.horaFin)}).
                      </p>
                      <button
                        type="button"
                        onClick={() => handleAbrirEditarRelevo(c.relevoB)}
                        className="rounded-md border border-red-300 bg-red-50 px-3 py-1.5 font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap"
                      >
                        Corregir cruce
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Vistas principales */}
        {vista === 'bitacora' && (
          <div data-tour-id="tour-vista-bitacora">
            <BitacoraView
              relevos={relevos}
              presentadores={presentadores}
              programas={programas}
              choques={choques}
              motivosPersonalizados={motivosPersonalizados}
              filtros={filtros}
              usuarioNombre={nombreCoordinador}
              miPresentadorId={miPresentadorId}
              onSeleccionarMiPresentador={handleSeleccionarMiPresentador}
              onCambiarFiltros={setFiltros}
              onNuevoRelevo={handleAbrirNuevoRelevo}
              onEditarRelevo={handleAbrirEditarRelevo}
              onCambiarEstadoRapido={handleCambiarEstadoRapido}
              onSolicitarEliminar={(relevo) =>
                setConfirmacion({ tipo: 'eliminarRelevo', relevo })
              }
              onAbrirDisponibilidad={() => setModalDisponibilidadAbierto(true)}
              onIrAGraficasYPDF={() => setVista('resumen')}
            />
          </div>
        )}

        {vista === 'parrilla' && (
          <div data-tour-id="tour-vista-parrilla">
            <ParrillaSemanalView
              programas={programas}
              presentadores={presentadores}
              relevos={relevos}
              onAbrirNuevoConPrellenado={handleAbrirDesdeParrilla}
              onEditarRelevo={handleAbrirEditarRelevo}
              onAbrirDisponibilidad={() => setModalDisponibilidadAbierto(true)}
            />
          </div>
        )}

        {vista === 'equipo' && (
          <div data-tour-id="tour-vista-equipo">
            <PresentadoresStatsView
              presentadores={presentadores}
              programas={programas}
              relevos={relevos}
              onAgregarPresentador={handleAgregarPresentador}
              onEditarPresentador={handleEditarPresentador}
              onSolicitarEliminarPresentador={(presentador) =>
                setConfirmacion({ tipo: 'eliminarPresentador', presentador })
              }
              onAgregarPrograma={handleAgregarPrograma}
              onEditarPrograma={handleEditarPrograma}
              onSolicitarEliminarPrograma={(programa) =>
                setConfirmacion({ tipo: 'eliminarPrograma', programa })
              }
            />
          </div>
        )}

        {vista === 'resumen' && (
          <div data-tour-id="tour-vista-resumen">
            <ResumenReportesView
              relevos={relevos}
              presentadores={presentadores}
              motivosPersonalizados={motivosPersonalizados}
              coordinadoraNombre={nombreCoordinador}
            />
          </div>
        )}
      </main>

      {/* Modales */}
      <RelevoFormModal
        abierto={modalFormAbierto}
        relevoEditar={relevoEditar}
        prellenado={prellenadoModal}
        presentadores={presentadores}
        programas={programas}
        relevosExistentes={relevos}
        motivosPersonalizados={motivosPersonalizados}
        onCrearMotivoPersonalizado={handleCrearMotivoPersonalizado}
        onEliminarMotivoPersonalizado={handleEliminarMotivoPersonalizado}
        onGuardar={handleGuardarRelevo}
        onCerrar={() => {
          setModalFormAbierto(false);
          setRelevoEditar(null);
          setPrellenadoModal(null);
        }}
      />

      <BackupModal
        abierto={modalBackupAbierto}
        presentadores={presentadores}
        programas={programas}
        relevos={relevos}
        motivosPersonalizados={motivosPersonalizados}
        onRestaurarBackup={handleRestaurarBackup}
        onSolicitarEmpezarDeCero={() => setConfirmacion({ tipo: 'empezarDeCero' })}
        onSolicitarCargarEjemplo={() => setConfirmacion({ tipo: 'cargarEjemplo' })}
        onCerrar={() => setModalBackupAbierto(false)}
      />

      <BuscadorDisponibilidadModal
        abierto={modalDisponibilidadAbierto}
        presentadores={presentadores}
        programas={programas}
        relevos={relevos}
        onAsignarTurno={handleAbrirDesdeParrilla}
        onCerrar={() => setModalDisponibilidadAbierto(false)}
      />

      {datosModalConfirm && (
        <ConfirmModal
          abierto={Boolean(confirmacion)}
          titulo={datosModalConfirm.titulo}
          mensaje={datosModalConfirm.mensaje}
          textoConfirmar={datosModalConfirm.textoConfirmar}
          variante={datosModalConfirm.variante}
          onConfirmar={handleEjecutarConfirmacion}
          onCancelar={() => setConfirmacion(null)}
        />
      )}

      <TourGuiadoModal
        modo={modoTour}
        nombreUsuario={nombreCoordinador}
        onCambiarVista={setVista}
        onAceptarTour={() => {
          void handleMarcarTourVisto();
          setModoTour('activo');
        }}
        onRechazarTour={() => {
          void handleMarcarTourVisto();
          setModoTour('cerrado');
        }}
        onFinalizarTour={() => {
          void handleMarcarTourVisto();
          setModoTour('cerrado');
          setVista('bitacora');
          mostrarToast(
            'Tour completado. Puedes volver a abrirlo o preguntar dudas desde "Tour y dudas".'
          );
        }}
      />
    </div>
  );
}
