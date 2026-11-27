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
  EstadoRelevo,
  EstadoSoporte,
  MOTIVOS_AUSENCIA,
  MotivoRelevo,
  Presentador,
  Programa,
  Relevo,
  TipoRemuneracion,
} from '../types/bitacora';
import {
  obtenerEstadoSoporte,
  ordenarRelevosRecientePrimero,
  soporteATipoRemuneracion,
} from './relevoLogic';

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

/** Convierte un motivo antiguo o código al catálogo oficial de Onda Viva */
function normalizarMotivoPermiso(rawMotivo: unknown): MotivoRelevo {
  if (typeof rawMotivo !== 'string') return 'Permiso personal autorizado';
  if ((MOTIVOS_AUSENCIA as readonly string[]).includes(rawMotivo)) {
    return rawMotivo as MotivoRelevo;
  }
  const porCodigo = CATALOGO_MOTIVOS_AUSENCIA.find(
    (item) => item.codigo.toUpperCase() === rawMotivo.trim().toUpperCase()
  );
  if (porCodigo) return porCodigo.motivo;
  if (rawMotivo in MAPA_MOTIVOS_LEGADO) {
    return MAPA_MOTIVOS_LEGADO[rawMotivo];
  }
  return 'Permiso personal autorizado';
}

const ESTADOS_VALIDOS: EstadoRelevo[] = ['Pendiente', 'Cubierto', 'Sin cubrir'];

function sanitizarId(rawId: string, prefix = 'id'): string {
  const clean = String(rawId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return clean || `${prefix}-${Date.now()}`;
}

function sanitizarFecha(fecha: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : '2026-11-26';
}

function sanitizarHora(hora: string, fallback = '07:00'): string {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(hora) ? hora : fallback;
}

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
    updatedAt: serverTimestamp(),
  };
  return incluirCreatedAt ? { ...base, createdAt: serverTimestamp() } : base;
}

function construirPayloadRelevo(
  uid: string,
  r: Omit<Relevo, 'id'>,
  incluirCreatedAt: boolean
) {
  const motivo: MotivoRelevo = normalizarMotivoPermiso(r.motivo);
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

export function suscribirEspacioCloud(
  uid: string,
  callbacks: {
    onPresentadores: (lista: Presentador[]) => void;
    onProgramas: (lista: Programa[]) => void;
    onRelevos: (lista: Relevo[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const presPath = `users/${uid}/presentadores`;
  const progPath = `users/${uid}/programas`;
  const relPath = `users/${uid}/relevos`;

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

  return () => {
    unsubPres();
    unsubProg();
    unsubRel();
  };
}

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
      motivo: normalizarMotivoPermiso(cambios.motivo),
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
        titularDefaultId: '',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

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

export async function reemplazarCatalogoYRelevosCloud(
  uid: string,
  presentadores: Presentador[],
  programas: Programa[],
  relevos: Relevo[],
  limpiarExistentes = true
): Promise<void> {
  const ops: Array<
    | { tipo: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
    | { tipo: 'delete'; ref: ReturnType<typeof doc> }
  > = [];

  if (limpiarExistentes) {
    try {
      const [sPres, sProg, sRel] = await Promise.all([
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
      ]);
      sPres.docs.forEach((d) => ops.push({ tipo: 'delete', ref: d.ref }));
      sProg.docs.forEach((d) => ops.push({ tipo: 'delete', ref: d.ref }));
      sRel.docs.forEach((d) => ops.push({ tipo: 'delete', ref: d.ref }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
    }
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

export async function restaurarBackupCloud(
  uid: string,
  backup: BackupData
): Promise<void> {
  await reemplazarCatalogoYRelevosCloud(
    uid,
    backup.presentadores,
    backup.programas,
    backup.relevos,
    true
  );
}
