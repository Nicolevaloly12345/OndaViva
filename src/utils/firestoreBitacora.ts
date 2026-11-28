import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  generarRelevosEjemplo,
  PRESENTADORES_INICIALES,
  PROGRAMAS_INICIALES,
} from '../data/seedData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BackupData,
  CambioHistorialRelevo,
  CATALOGO_MOTIVOS_AUSENCIA,
  CATEGORIAS_MOTIVOS_AUSENCIA,
  CategoriaMotivoAusencia,
  EstadoRelevo,
  EstadoSoporte,
  MOTIVOS_AUSENCIA,
  MotivoPersonalizado,
  MotivoRelevo,
  Presentador,
  Programa,
  Relevo,
  TipoRemuneracion,
} from '../types/bitacora';
import {
  obtenerCodigoMotivo,
  obtenerEstadoSoporte,
  ordenarRelevosRecientePrimero,
  soporteATipoRemuneracion,
} from './relevoLogic';

/**
 * Servicio de persistencia en la nube (Firestore) para la bitácora de Onda Viva.
 * Centraliza la inicialización de cuentas, suscripciones en tiempo real y CRUD en lotes.
 */

/** Perfil del usuario coordinador almacenado en `users/{uid}` */
export interface PerfilCoordinador {
  uid: string;
  nombre: string;
  email: string;
  tourVisto: boolean;
  miPresentadorId: string;
  inicializado: boolean;
}

/** Mapa de respaldo para convertir motivos antiguos o códigos al nuevo catálogo oficial */
const MAPA_MOTIVOS_LEGADO: Record<string, MotivoRelevo> = {
  Enfermedad: 'Incapacidad médica general',
  'Cita médica': 'Cita médica / Terapia vocal',
  Calamidad: 'Calamidad doméstica',
  'Licencia o luto': 'Licencia de luto',
  'Comisión de emisora': 'Transmisión remota / Evento',
  'Capacitación / Evento': 'Transmisión remota / Evento',
  'Diligencia personal': 'Permiso personal autorizado',
  'Estudio / Académico': 'Permiso personal autorizado',
  'Viaje / Asunto familiar': 'Permiso personal autorizado',
  'Vacaciones / Descanso': 'Vacaciones / Descanso compensatorio',
  Permiso: 'Permiso personal autorizado',
  Otro: 'Permiso personal autorizado',
};

/** Normaliza un motivo de ausencia (oficial, legado o personalizado creado por coordinación) */
function normalizarMotivoPermiso(rawMotivo: unknown): MotivoRelevo {
  if (typeof rawMotivo !== 'string') return 'Permiso personal autorizado';
  const limpio = rawMotivo.trim().slice(0, 80);
  if (limpio.length < 2) return 'Permiso personal autorizado';
  if ((MOTIVOS_AUSENCIA as readonly string[]).includes(limpio)) {
    return limpio as MotivoRelevo;
  }
  const porCodigo = CATALOGO_MOTIVOS_AUSENCIA.find(
    (item) => item.codigo.toUpperCase() === limpio.toUpperCase()
  );
  if (porCodigo) return porCodigo.motivo;
  if (limpio in MAPA_MOTIVOS_LEGADO) {
    return MAPA_MOTIVOS_LEGADO[limpio];
  }
  return limpio;
}

/** Lista de IDs de categorías válidas para validar motivos personalizados */
const CATEGORIAS_VALIDAS = CATEGORIAS_MOTIVOS_AUSENCIA.map((c) => c.id);

/** Garantiza que la categoría de un motivo pertenezca al catálogo permitido */
function normalizarCategoriaMotivo(raw: unknown): CategoriaMotivoAusencia {
  if (
    typeof raw === 'string' &&
    CATEGORIAS_VALIDAS.includes(raw as CategoriaMotivoAusencia)
  ) {
    return raw as CategoriaMotivoAusencia;
  }
  return 'Permisos, transporte y novedades';
}

/** Valida el valor por defecto del soporte documental */
function normalizarSoportePorDefecto(raw: unknown): EstadoSoporte {
  if (raw === 'Si' || raw === 'No' || raw === 'Pendiente') {
    return raw;
  }
  return 'Pendiente';
}

/** Estados operativos permitidos en las reglas de Firestore */
const ESTADOS_VALIDOS: EstadoRelevo[] = ['Pendiente', 'Cubierto', 'Sin cubrir'];

/** Limpia un identificador para que sea seguro como ID de documento en Firestore */
function sanitizarId(rawId: string, prefix = 'id'): string {
  const clean = String(rawId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return clean || `${prefix}-${Date.now()}`;
}

/** Verifica formato YYYY-MM-DD y aplica fecha de respaldo si es inválido */
function sanitizarFecha(fecha: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : '2026-11-26';
}

/** Verifica formato HH:mm en 24 horas antes de escribir en Firestore */
function sanitizarHora(hora: string, fallback = '07:00'): string {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(hora) ? hora : fallback;
}

/** Limita y depura las entradas del historial de auditoría de un relevo (máx. 50) */
function sanitizarHistorial(
  historial?: CambioHistorialRelevo[]
): CambioHistorialRelevo[] {
  if (!Array.isArray(historial)) return [];
  return historial.slice(0, 50).map((item, idx) => ({
    id: String(item?.id || `hist-${Date.now()}-${idx}`).slice(0, 64),
    fechaHora: String(item?.fechaHora || new Date().toISOString()).slice(0, 64),
    usuario: String(item?.usuario || 'Coordinador/a').slice(0, 120),
    accion:
      item?.accion === 'Creado' ||
      item?.accion === 'Editado' ||
      item?.accion === 'Estado cambiado'
        ? item.accion
        : 'Editado',
    detalle: String(item?.detalle || '').slice(0, 240),
  }));
}

/** Construye y recorta el payload de un presentador cumpliendo el esquema de Firestore */
function construirPayloadPresentador(
  uid: string,
  p: Omit<Presentador, 'id'>,
  orden: number,
  incluirCreatedAt: boolean
) {
  const base = {
    ownerId: uid,
    nombre: (p.nombre || 'Presentador').trim().slice(0, 120),
    especialidad: (p.especialidad || 'Presentador general').trim().slice(0, 160),
    activo: Boolean(p.activo),
    orden,
    updatedAt: serverTimestamp(),
  };
  return incluirCreatedAt ? { ...base, createdAt: serverTimestamp() } : base;
}

/** Construye el payload de un programa incluyendo titulares principales y alternos de pareja */
function construirPayloadPrograma(
  uid: string,
  prog: Omit<Programa, 'id'>,
  incluirCreatedAt: boolean
) {
  const base = {
    ownerId: uid,
    nombre: (prog.nombre || 'Programa').trim().slice(0, 140),
    horaInicio: sanitizarHora(prog.horaInicio, '07:00'),
    horaFin: sanitizarHora(prog.horaFin, '08:00'),
    dias: (prog.dias || 'Lunes a viernes').trim().slice(0, 120),
    titularDefaultId: (prog.titularDefaultId || '').slice(0, 128),
    titularSecundarioId: (prog.titularSecundarioId || '').slice(0, 128),
    titularAlternoId: (prog.titularAlternoId || '').slice(0, 128),
    titularAlternoSecundarioId: (prog.titularAlternoSecundarioId || '').slice(0, 128),
    updatedAt: serverTimestamp(),
  };
  return incluirCreatedAt ? { ...base, createdAt: serverTimestamp() } : base;
}

/** Construye el payload de un código de ausencia personalizado creado por coordinación */
function construirPayloadMotivoPersonalizado(
  uid: string,
  m: Omit<MotivoPersonalizado, 'id' | 'esPersonalizado'>,
  incluirCreatedAt: boolean
) {
  const codigo = (m.codigo || 'PERS')
    .trim()
    .toUpperCase()
    .slice(0, 16);
  const motivo = (m.motivo || 'Motivo personalizado').trim().slice(0, 80);
  const cuandoUsarlo = (
    m.cuandoUsarlo || 'Código agregado por la coordinación de Onda Viva.'
  )
    .trim()
    .slice(0, 240);
  const base = {
    ownerId: uid,
    codigo: codigo.length >= 2 ? codigo : `${codigo}X`,
    motivo: motivo.length >= 2 ? motivo : `${motivo} `,
    categoria: normalizarCategoriaMotivo(m.categoria),
    cuandoUsarlo,
    soportePorDefecto: normalizarSoportePorDefecto(m.soportePorDefecto),
    updatedAt: serverTimestamp(),
  };
  return incluirCreatedAt ? { ...base, createdAt: serverTimestamp() } : base;
}

/** Construye el payload completo y normalizado de un relevo listo para guardar en Firestore */
function construirPayloadRelevo(
  uid: string,
  r: Omit<Relevo, 'id'>,
  incluirCreatedAt: boolean
) {
  const motivo: MotivoRelevo = normalizarMotivoPermiso(r.motivo);
  const motivoCodigo = obtenerCodigoMotivo(motivo, [], r.motivoCodigo)
    .trim()
    .slice(0, 20);
  const estado: EstadoRelevo = ESTADOS_VALIDOS.includes(r.estado)
    ? r.estado
    : 'Pendiente';
  const estadoSoporte: EstadoSoporte = obtenerEstadoSoporte({
    motivo,
    estadoSoporte: r.estadoSoporte,
    tipoRemuneracion: r.tipoRemuneracion,
  });
  const tipoRemuneracion: TipoRemuneracion =
    soporteATipoRemuneracion(estadoSoporte);

  const base = {
    ownerId: uid,
    fecha: sanitizarFecha(r.fecha),
    programaId: (r.programaId || 'custom').slice(0, 128),
    programaNombre: (r.programaNombre || 'Programa').trim().slice(0, 140),
    horaInicio: sanitizarHora(r.horaInicio, '07:00'),
    horaFin: sanitizarHora(r.horaFin, '08:00'),
    titularId: (r.titularId || 'sin-titular').slice(0, 128),
    titularNombre: (r.titularNombre || 'Titular').trim().slice(0, 120),
    relevoId: estado === 'Cubierto' ? (r.relevoId || '').slice(0, 128) : '',
    relevoNombre:
      estado === 'Cubierto' ? (r.relevoNombre || '').trim().slice(0, 120) : '',
    motivo,
    motivoCodigo,
    estadoSoporte,
    tipoRemuneracion,
    estado,
    observaciones: (r.observaciones || '').trim().slice(0, 1000),
    creadoEn: (r.creadoEn || new Date().toISOString()).slice(0, 64),
    creadoPor: (r.creadoPor || '').slice(0, 120),
    actualizadoPor: (r.actualizadoPor || '').slice(0, 120),
    actualizadoEn: (r.actualizadoEn || new Date().toISOString()).slice(0, 64),
    historial: sanitizarHistorial(r.historial),
    updatedAt: serverTimestamp(),
  };
  return incluirCreatedAt ? { ...base, createdAt: serverTimestamp() } : base;
}

/**
 * Busca si existían datos locales previos (antes de migrar a la nube) para no perderlos
 * en la primera sincronización del usuario.
 */
function leerDatosLocalesPrevios(): {
  presentadores: Presentador[];
  programas: Programa[];
  relevos: Relevo[];
  tourVisto: boolean;
} | null {
  try {
    const sesionRaw = localStorage.getItem('onda_viva_sesion_v1');
    const sesion = sesionRaw ? JSON.parse(sesionRaw) : null;
    const candidatosIds = [sesion?.id, 'coord-principal'].filter(Boolean) as string[];

    for (const id of candidatosIds) {
      const raw = localStorage.getItem(`onda_viva_espacio_${id}_v1`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          Array.isArray(parsed?.presentadores) &&
          Array.isArray(parsed?.programas) &&
          Array.isArray(parsed?.relevos)
        ) {
          const tourVisto =
            localStorage.getItem(`onda_viva_tour_visto_${id}_v1`) === 'true';
          return {
            presentadores: parsed.presentadores,
            programas: parsed.programas,
            relevos: parsed.relevos,
            tourVisto,
          };
        }
      }
    }
  } catch {
    // Ignorar errores leyendo localStorage
  }
  return null;
}

/**
 * Ejecuta múltiples operaciones set/delete divididas en lotes seguros para Firestore.
 */
async function escribirEnLotes(
  ops: Array<
    | { tipo: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
    | { tipo: 'delete'; ref: ReturnType<typeof doc> }
  >
): Promise<void> {
  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      if (op.tipo === 'set') {
        batch.set(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

/**
 * Asegura que el perfil del coordinador/a exista en Firestore y si es cuenta nueva
 * siembra los datos iniciales (o migra datos locales previos si existían).
 */
export async function asegurarPerfilYEspacioCloud(
  user: User
): Promise<PerfilCoordinador> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    const datosLocales = leerDatosLocalesPrevios();
    const perfilNuevo: PerfilCoordinador = {
      uid: user.uid,
      nombre: (user.displayName || user.email?.split('@')[0] || 'Coordinador/a').slice(
        0,
        120
      ),
      email: (user.email || '').slice(0, 200),
      tourVisto: datosLocales?.tourVisto ?? false,
      miPresentadorId: '',
      inicializado: false,
    };

    try {
      await setDoc(userRef, {
        ...perfilNuevo,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    const semilla = datosLocales ?? {
      presentadores: PRESENTADORES_INICIALES,
      programas: PROGRAMAS_INICIALES,
      relevos: generarRelevosEjemplo(),
    };

    await reemplazarCatalogoYRelevosCloud(
      user.uid,
      semilla.presentadores,
      semilla.programas,
      semilla.relevos,
      false
    );

    try {
      await updateDoc(userRef, {
        inicializado: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }

    return { ...perfilNuevo, inicializado: true };
  }

  const data = snap.data() as Partial<PerfilCoordinador>;
  const perfil: PerfilCoordinador = {
    uid: user.uid,
    nombre: data.nombre || user.displayName || 'Coordinador/a',
    email: data.email || user.email || '',
    tourVisto: Boolean(data.tourVisto),
    miPresentadorId: data.miPresentadorId || '',
    inicializado: Boolean(data.inicializado),
  };

  if (!perfil.inicializado) {
    await reemplazarCatalogoYRelevosCloud(
      user.uid,
      PRESENTADORES_INICIALES,
      PROGRAMAS_INICIALES,
      generarRelevosEjemplo(),
      false
    );
    try {
      await updateDoc(userRef, {
        inicializado: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
    perfil.inicializado = true;
  }

  return perfil;
}

/** Actualiza preferencias del coordinador (nombre, si ya vio el tour o su perfil vinculado) */
export async function actualizarPreferenciasPerfilCloud(
  uid: string,
  cambios: Partial<Pick<PerfilCoordinador, 'nombre' | 'tourVisto' | 'miPresentadorId'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...cambios,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Suscribe en tiempo real las cuatro colecciones del coordinador en Firestore
 * (presentadores, programas, relevos y motivos personalizados) y devuelve una función para cancelar todas.
 */
export function suscribirEspacioCloud(
  uid: string,
  callbacks: {
    onPresentadores: (lista: Presentador[]) => void;
    onProgramas: (lista: Programa[]) => void;
    onRelevos: (lista: Relevo[]) => void;
    onMotivosPersonalizados?: (lista: MotivoPersonalizado[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const presPath = `users/${uid}/presentadores`;
  const progPath = `users/${uid}/programas`;
  const relPath = `users/${uid}/relevos`;
  const motPath = `users/${uid}/motivos`;

  const qPres = query(
    collection(db, 'users', uid, 'presentadores'),
    where('ownerId', '==', uid)
  );
  const qProg = query(
    collection(db, 'users', uid, 'programas'),
    where('ownerId', '==', uid)
  );
  const qRel = query(
    collection(db, 'users', uid, 'relevos'),
    where('ownerId', '==', uid)
  );
  const qMot = query(
    collection(db, 'users', uid, 'motivos'),
    where('ownerId', '==', uid)
  );

  const unsubPres = onSnapshot(
    qPres,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            nombre: String(data.nombre || ''),
            especialidad: String(data.especialidad || ''),
            activo: Boolean(data.activo),
            _orden: typeof data.orden === 'number' ? data.orden : 9999,
          };
        })
        .sort((a, b) => a._orden - b._orden || a.nombre.localeCompare(b.nombre))
        .map(({ _orden: _o, ...rest }) => rest);
      callbacks.onPresentadores(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, presPath);
      } catch (e) {
        callbacks.onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );

  const unsubProg = onSnapshot(
    qProg,
    (snapshot) => {
      const items: Programa[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            nombre: String(data.nombre || ''),
            horaInicio: String(data.horaInicio || '07:00'),
            horaFin: String(data.horaFin || '08:00'),
            dias: String(data.dias || ''),
            titularDefaultId: String(data.titularDefaultId || ''),
            titularSecundarioId: data.titularSecundarioId
              ? String(data.titularSecundarioId)
              : '',
            titularAlternoId: data.titularAlternoId
              ? String(data.titularAlternoId)
              : '',
            titularAlternoSecundarioId: data.titularAlternoSecundarioId
              ? String(data.titularAlternoSecundarioId)
              : '',
          };
        })
        .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
      callbacks.onProgramas(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, progPath);
      } catch (e) {
        callbacks.onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );

  const unsubRel = onSnapshot(
    qRel,
    (snapshot) => {
      const items: Relevo[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          fecha: String(data.fecha || ''),
          programaId: String(data.programaId || 'custom'),
          programaNombre: String(data.programaNombre || ''),
          horaInicio: String(data.horaInicio || '07:00'),
          horaFin: String(data.horaFin || '08:00'),
          titularId: String(data.titularId || ''),
          titularNombre: String(data.titularNombre || ''),
          relevoId: String(data.relevoId || ''),
          relevoNombre: String(data.relevoNombre || ''),
          motivo: normalizarMotivoPermiso(data.motivo),
          motivoCodigo: data.motivoCodigo ? String(data.motivoCodigo) : undefined,
          estadoSoporte:
            data.estadoSoporte === 'Si' ||
            data.estadoSoporte === 'No' ||
            data.estadoSoporte === 'Pendiente'
              ? (data.estadoSoporte as EstadoSoporte)
              : undefined,
          tipoRemuneracion: data.tipoRemuneracion as TipoRemuneracion | undefined,
          estado: (data.estado || 'Pendiente') as EstadoRelevo,
          observaciones: String(data.observaciones || ''),
          creadoEn: String(data.creadoEn || ''),
          creadoPor: data.creadoPor ? String(data.creadoPor) : undefined,
          actualizadoPor: data.actualizadoPor
            ? String(data.actualizadoPor)
            : undefined,
          actualizadoEn: data.actualizadoEn ? String(data.actualizadoEn) : undefined,
          historial: Array.isArray(data.historial)
            ? (data.historial as CambioHistorialRelevo[])
            : [],
        };
      });
      callbacks.onRelevos(ordenarRelevosRecientePrimero(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, relPath);
      } catch (e) {
        callbacks.onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );

  const unsubMot = onSnapshot(
    qMot,
    (snapshot) => {
      const items: MotivoPersonalizado[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            codigo: String(data.codigo || '').trim().toUpperCase(),
            motivo: String(data.motivo || '').trim(),
            categoria: normalizarCategoriaMotivo(data.categoria),
            cuandoUsarlo: String(data.cuandoUsarlo || '').trim(),
            soportePorDefecto: normalizarSoportePorDefecto(data.soportePorDefecto),
            esPersonalizado: true as const,
          };
        })
        .filter((item) => item.codigo && item.motivo)
        .sort((a, b) => a.codigo.localeCompare(b.codigo));
      callbacks.onMotivosPersonalizados?.(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, motPath);
      } catch (e) {
        callbacks.onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );

  return () => {
    unsubPres();
    unsubProg();
    unsubRel();
    unsubMot();
  };
}

/** Crea un nuevo código de motivo de ausencia personalizado en Firestore */
export async function crearMotivoPersonalizadoCloud(
  uid: string,
  datos: Omit<MotivoPersonalizado, 'id' | 'esPersonalizado'>
): Promise<string> {
  const id = sanitizarId(`mot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `users/${uid}/motivos/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'motivos', id),
      construirPayloadMotivoPersonalizado(uid, datos, true)
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** Elimina un código de motivo personalizado creado por coordinación */
export async function eliminarMotivoPersonalizadoCloud(
  uid: string,
  motivoId: string
): Promise<void> {
  const path = `users/${uid}/motivos/${motivoId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'motivos', motivoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Registra un nuevo relevo en la colección del coordinador y devuelve su ID */
export async function crearRelevoCloud(
  uid: string,
  datos: Omit<Relevo, 'id'>
): Promise<string> {
  const id = sanitizarId(`rel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `users/${uid}/relevos/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'relevos', id),
      construirPayloadRelevo(uid, datos, true)
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** Actualiza todos los campos editables de un relevo existente junto con su historial */

export async function actualizarRelevoCloud(
  uid: string,
  relevoId: string,
  cambios: {
    fecha: string;
    programaId: string;
    programaNombre: string;
    horaInicio: string;
    horaFin: string;
    titularId: string;
    titularNombre: string;
    relevoId: string;
    relevoNombre: string;
    motivo: MotivoRelevo;
    motivoCodigo?: string;
    estadoSoporte: EstadoSoporte;
    tipoRemuneracion: TipoRemuneracion;
    estado: EstadoRelevo;
    observaciones: string;
    actualizadoPor: string;
    actualizadoEn: string;
    historial: CambioHistorialRelevo[];
  }
): Promise<void> {
  const path = `users/${uid}/relevos/${relevoId}`;
  const motivoNorm = normalizarMotivoPermiso(cambios.motivo);
  const codigoFinal = obtenerCodigoMotivo(
    motivoNorm,
    [],
    cambios.motivoCodigo
  )
    .trim()
    .slice(0, 20);
  try {
    await updateDoc(doc(db, 'users', uid, 'relevos', relevoId), {
      fecha: sanitizarFecha(cambios.fecha),
      programaId: (cambios.programaId || 'custom').slice(0, 128),
      programaNombre: (cambios.programaNombre || 'Programa').trim().slice(0, 140),
      horaInicio: sanitizarHora(cambios.horaInicio, '07:00'),
      horaFin: sanitizarHora(cambios.horaFin, '08:00'),
      titularId: cambios.titularId.slice(0, 128),
      titularNombre: cambios.titularNombre.trim().slice(0, 120),
      relevoId: cambios.estado === 'Cubierto' ? cambios.relevoId.slice(0, 128) : '',
      relevoNombre:
        cambios.estado === 'Cubierto' ? cambios.relevoNombre.trim().slice(0, 120) : '',
      motivo: motivoNorm,
      motivoCodigo: codigoFinal,
      estadoSoporte: cambios.estadoSoporte,
      tipoRemuneracion: cambios.tipoRemuneracion,
      estado: cambios.estado,
      observaciones: cambios.observaciones.trim().slice(0, 1000),
      actualizadoPor: cambios.actualizadoPor.slice(0, 120),
      actualizadoEn: cambios.actualizadoEn.slice(0, 64),
      historial: sanitizarHistorial(cambios.historial),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Cambia rápidamente el estado de cobertura de un relevo (Pendiente / Cubierto / Sin cubrir) */
export async function cambiarEstadoRelevoCloud(
  uid: string,
  relevoId: string,
  cambios: {
    estado: EstadoRelevo;
    relevoId: string;
    relevoNombre: string;
    actualizadoPor: string;
    actualizadoEn: string;
    historial: CambioHistorialRelevo[];
  }
): Promise<void> {
  const path = `users/${uid}/relevos/${relevoId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'relevos', relevoId), {
      estado: cambios.estado,
      relevoId: cambios.estado === 'Cubierto' ? cambios.relevoId.slice(0, 128) : '',
      relevoNombre:
        cambios.estado === 'Cubierto' ? cambios.relevoNombre.trim().slice(0, 120) : '',
      actualizadoPor: cambios.actualizadoPor.slice(0, 120),
      actualizadoEn: cambios.actualizadoEn.slice(0, 64),
      historial: sanitizarHistorial(cambios.historial),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Elimina permanentemente un relevo de la bitácora en Firestore */
export async function eliminarRelevoCloud(
  uid: string,
  relevoId: string
): Promise<void> {
  const path = `users/${uid}/relevos/${relevoId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'relevos', relevoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Agrega un nuevo presentador al equipo en Firestore */
export async function crearPresentadorCloud(
  uid: string,
  datos: Omit<Presentador, 'id'>,
  orden: number
): Promise<void> {
  const id = sanitizarId(`p-${Date.now()}`);
  const path = `users/${uid}/presentadores/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'presentadores', id),
      construirPayloadPresentador(uid, datos, orden, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** Actualiza un presentador y propaga el cambio de nombre en sus relevos históricos */
export async function actualizarPresentadorCloud(
  uid: string,
  actualizado: Presentador,
  relevosAfectados: Relevo[],
  orden: number
): Promise<void> {
  const path = `users/${uid}/presentadores/${actualizado.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'presentadores', actualizado.id), {
      nombre: actualizado.nombre.trim().slice(0, 120),
      especialidad: actualizado.especialidad.trim().slice(0, 160),
      activo: Boolean(actualizado.activo),
      orden,
      updatedAt: serverTimestamp(),
    });
    for (const r of relevosAfectados) {
      batch.update(doc(db, 'users', uid, 'relevos', r.id), {
        titularNombre:
          r.titularId === actualizado.id
            ? actualizado.nombre.trim().slice(0, 120)
            : r.titularNombre,
        relevoNombre:
          r.relevoId === actualizado.id
            ? actualizado.nombre.trim().slice(0, 120)
            : r.relevoNombre,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Elimina un presentador y limpia sus referencias como titular en los programas afectados */
export async function eliminarPresentadorCloud(
  uid: string,
  presentadorId: string,
  programasAfectados: Programa[]
): Promise<void> {
  const path = `users/${uid}/presentadores/${presentadorId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'presentadores', presentadorId));
    for (const prog of programasAfectados) {
      batch.update(doc(db, 'users', uid, 'programas', prog.id), {
        titularDefaultId: prog.titularDefaultId === presentadorId ? '' : prog.titularDefaultId,
        titularSecundarioId:
          prog.titularSecundarioId === presentadorId ? '' : prog.titularSecundarioId || '',
        titularAlternoId:
          prog.titularAlternoId === presentadorId ? '' : prog.titularAlternoId || '',
        titularAlternoSecundarioId:
          prog.titularAlternoSecundarioId === presentadorId
            ? ''
            : prog.titularAlternoSecundarioId || '',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Agrega un nuevo programa a la parrilla en Firestore */
export async function crearProgramaCloud(
  uid: string,
  datos: Omit<Programa, 'id'>
): Promise<void> {
  const id = sanitizarId(`prog-${Date.now()}`);
  const path = `users/${uid}/programas/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'programas', id),
      construirPayloadPrograma(uid, datos, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** Actualiza un programa y sincroniza su nombre en los relevos existentes relacionados */
export async function actualizarProgramaCloud(
  uid: string,
  actualizado: Programa,
  relevosAfectados: Relevo[]
): Promise<void> {
  const path = `users/${uid}/programas/${actualizado.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'programas', actualizado.id), {
      nombre: actualizado.nombre.trim().slice(0, 140),
      horaInicio: sanitizarHora(actualizado.horaInicio, '07:00'),
      horaFin: sanitizarHora(actualizado.horaFin, '08:00'),
      dias: actualizado.dias.trim().slice(0, 120),
      titularDefaultId: (actualizado.titularDefaultId || '').slice(0, 128),
      titularSecundarioId: (actualizado.titularSecundarioId || '').slice(0, 128),
      titularAlternoId: (actualizado.titularAlternoId || '').slice(0, 128),
      titularAlternoSecundarioId: (actualizado.titularAlternoSecundarioId || '').slice(0, 128),
      updatedAt: serverTimestamp(),
    });
    for (const r of relevosAfectados) {
      batch.update(doc(db, 'users', uid, 'relevos', r.id), {
        programaNombre: actualizado.nombre.trim().slice(0, 140),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Elimina un programa de la parrilla en Firestore */
export async function eliminarProgramaCloud(
  uid: string,
  programaId: string
): Promise<void> {
  const path = `users/${uid}/programas/${programaId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'programas', programaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Borra todos los relevos de la bitácora del usuario manteniendo el equipo y la parrilla */
export async function borrarTodosRelevosCloud(uid: string): Promise<void> {
  const path = `users/${uid}/relevos`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'relevos'), where('ownerId', '==', uid))
    );
    const ops = snap.docs.map((d) => ({ tipo: 'delete' as const, ref: d.ref }));
    await escribirEnLotes(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Reemplaza por completo presentadores, programas, relevos y motivos en Firestore por lotes */
export async function reemplazarCatalogoYRelevosCloud(
  uid: string,
  presentadores: Presentador[],
  programas: Programa[],
  relevos: Relevo[],
  limpiarExistentes = true,
  motivosPersonalizados?: MotivoPersonalizado[]
): Promise<void> {
  const ops: Array<
    | { tipo: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
    | { tipo: 'delete'; ref: ReturnType<typeof doc> }
  > = [];

  if (limpiarExistentes) {
    try {
      const [sPres, sProg, sRel, sMot] = await Promise.all([
        getDocs(
          query(
            collection(db, 'users', uid, 'presentadores'),
            where('ownerId', '==', uid)
          )
        ),
        getDocs(
          query(collection(db, 'users', uid, 'programas'), where('ownerId', '==', uid))
        ),
        getDocs(
          query(collection(db, 'users', uid, 'relevos'), where('ownerId', '==', uid))
        ),
        motivosPersonalizados !== undefined
          ? getDocs(
              query(collection(db, 'users', uid, 'motivos'), where('ownerId', '==', uid))
            )
          : Promise.resolve(null),
      ]);
      sPres.docs.forEach((d) => ops.push({ tipo: 'delete', ref: d.ref }));
      sProg.docs.forEach((d) => ops.push({ tipo: 'delete', ref: d.ref }));
      sRel.docs.forEach((d) => ops.push({ tipo: 'delete', ref: d.ref }));
      sMot?.docs.forEach((d) => ops.push({ tipo: 'delete', ref: d.ref }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
    }
  }

  if (Array.isArray(motivosPersonalizados)) {
    motivosPersonalizados.forEach((m, idx) => {
      const id = sanitizarId(m.id || `mot-${idx}`, `mot-${idx}`);
      ops.push({
        tipo: 'set',
        ref: doc(db, 'users', uid, 'motivos', id),
        data: construirPayloadMotivoPersonalizado(uid, m, true),
      });
    });
  }

  const idMapPres = new Map<string, string>();
  presentadores.forEach((p, idx) => {
    const id = sanitizarId(p.id, `p-${idx}`);
    idMapPres.set(p.id, id);
    ops.push({
      tipo: 'set',
      ref: doc(db, 'users', uid, 'presentadores', id),
      data: construirPayloadPresentador(uid, p, idx, true),
    });
  });

  const idMapProg = new Map<string, string>();
  programas.forEach((prog, idx) => {
    const id = sanitizarId(prog.id, `prog-${idx}`);
    idMapProg.set(prog.id, id);
    ops.push({
      tipo: 'set',
      ref: doc(db, 'users', uid, 'programas', id),
      data: construirPayloadPrograma(
        uid,
        {
          ...prog,
          titularDefaultId:
            idMapPres.get(prog.titularDefaultId) || prog.titularDefaultId || '',
          titularSecundarioId: prog.titularSecundarioId
            ? idMapPres.get(prog.titularSecundarioId) || prog.titularSecundarioId
            : '',
          titularAlternoId: prog.titularAlternoId
            ? idMapPres.get(prog.titularAlternoId) || prog.titularAlternoId
            : '',
          titularAlternoSecundarioId: prog.titularAlternoSecundarioId
            ? idMapPres.get(prog.titularAlternoSecundarioId) ||
              prog.titularAlternoSecundarioId
            : '',
        },
        true
      ),
    });
  });

  relevos.forEach((r, idx) => {
    const id = sanitizarId(r.id, `rel-${idx}`);
    ops.push({
      tipo: 'set',
      ref: doc(db, 'users', uid, 'relevos', id),
      data: construirPayloadRelevo(
        uid,
        {
          ...r,
          programaId:
            r.programaId === 'custom'
              ? 'custom'
              : idMapProg.get(r.programaId) || r.programaId,
          titularId: idMapPres.get(r.titularId) || r.titularId,
          relevoId: r.relevoId ? idMapPres.get(r.relevoId) || r.relevoId : '',
        },
        true
      ),
    });
  });

  try {
    await escribirEnLotes(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

/** Restaura una copia de seguridad JSON completa en la nube del usuario */
export async function restaurarBackupCloud(
  uid: string,
  backup: BackupData
): Promise<void> {
  await reemplazarCatalogoYRelevosCloud(
    uid,
    backup.presentadores,
    backup.programas,
    backup.relevos,
    true,
    backup.motivosPersonalizados
  );
}

/**
 * Si una cuenta existente conserva la semilla antigua sin parejas (de 10 o de 34 programas),
 * la actualiza automáticamente a la parrilla oficial de 12 programas (individuales y en pareja)
 * manteniendo activos a los 34 presentadores sin dejar franjas en blanco.
 */
export async function sincronizarParrillaCompletaSiEsLegada(
  uid: string,
  programasActuales: Programa[]
): Promise<boolean> {
  const sinParejas = !programasActuales.some(
    (p) => Boolean(p.titularSecundarioId) || Boolean(p.titularAlternoId)
  );
  const esSemilla34Legada =
    sinParejas &&
    programasActuales.length === 34 &&
    programasActuales.every((p) => /^prog-(0[1-9]|[12]\d|3[0-4])$/.test(p.id));
  const esSemilla10Legada =
    sinParejas &&
    programasActuales.length > 0 &&
    programasActuales.length <= 10 &&
    programasActuales.every((p) => /^prog-(0[1-9]|10)$/.test(p.id));

  if (!esSemilla34Legada && !esSemilla10Legada) {
    return false;
  }

  const idsExistentes = new Set(programasActuales.map((p) => p.id));
  const idsNuevos = new Set(PROGRAMAS_INICIALES.map((p) => p.id));
  const path = `users/${uid}/programas`;

  try {
    const batch = writeBatch(db);
    for (const prog of PROGRAMAS_INICIALES) {
      const ref = doc(db, 'users', uid, 'programas', prog.id);
      if (idsExistentes.has(prog.id)) {
        batch.update(ref, {
          nombre: prog.nombre.trim().slice(0, 140),
          horaInicio: sanitizarHora(prog.horaInicio, '07:00'),
          horaFin: sanitizarHora(prog.horaFin, '08:00'),
          dias: prog.dias.trim().slice(0, 120),
          titularDefaultId: (prog.titularDefaultId || '').slice(0, 128),
          titularSecundarioId: (prog.titularSecundarioId || '').slice(0, 128),
          titularAlternoId: (prog.titularAlternoId || '').slice(0, 128),
          titularAlternoSecundarioId: (prog.titularAlternoSecundarioId || '').slice(0, 128),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, construirPayloadPrograma(uid, prog, true));
      }
    }
    for (const viejo of programasActuales) {
      if (!idsNuevos.has(viejo.id)) {
        batch.delete(doc(db, 'users', uid, 'programas', viejo.id));
      }
    }
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}
