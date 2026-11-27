import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronRight,
  Compass,
  FileText,
  HelpCircle,
  MessageCircleQuestion,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { OndaSonoraSVG } from './OndaSonoraSVG';

export type VistaTour = 'bitacora' | 'parrilla' | 'equipo' | 'resumen';

export type ModoTour = 'cerrado' | 'invitacion' | 'activo';

interface PreguntaFrecuente {
  id: string;
  tema: string;
  pregunta: string;
  respuesta: string;
  pasoRelacionado?: number;
  palabrasClave: string[];
}

interface PasoTour {
  id: string;
  targetId: string;
  vista: VistaTour;
  etiqueta: string;
  titulo: string;
  descripcion: string;
  detalles: string[];
  preguntasIds: string[];
  icono: React.ReactNode;
}

const PREGUNTAS_FRECUENTES: PreguntaFrecuente[] = [
  {
    id: 'que-es-parrilla',
    tema: 'Parrilla semanal',
    pregunta: '¿Para qué sirve la Parrilla Semanal y qué significa?',
    respuesta:
      'En radio, la parrilla es el horario completo de los programas que salen al aire cada día (de lunes a sábado). Sirve para ver de un vistazo qué programa está en cada hora, quién es su titular y si esa emisión tuvo algún relevo. Si haces clic en cualquier cuadro de la parrilla, se abre el formulario ya prellenado con la fecha, el programa y el horario exactos.',
    pasoRelacionado: 2,
    palabrasClave: ['parrilla', 'parila', 'horario', 'grilla', 'calendario', 'franja', 'semana', 'lunes', 'sabado', 'programacion'],
  },
  {
    id: 'colores-parrilla',
    tema: 'Parrilla semanal',
    pregunta: '¿Qué significan los colores de los cuadros en la parrilla?',
    respuesta:
      'Blanco/gris: programa normal al aire sin novedades. Verde (Cubierto): hubo un relevo y ya tiene presentador asignado. Ámbar/amarillo (Pendiente): el titular avisó que falta, pero todavía no tiene reemplazo asignado. Rojo (Sin cubrir): el turno no se logró cubrir y el programa no salió al aire.',
    pasoRelacionado: 2,
    palabrasClave: ['color', 'colores', 'verde', 'amarillo', 'ambar', 'rojo', 'blanco', 'cuadro', 'estado', 'parrilla'],
  },
  {
    id: 'ficha-8-datos',
    tema: 'Registrar relevo',
    pregunta: '¿Qué son los 8 datos de la Ficha de relevo y qué horarios se permiten?',
    respuesta:
      'El formulario se abre en pantalla completa del 1 al 8: 1) Fecha, 2) Programa, 3) Horario tradicional (Lun–Vie 7:00 a. m.–5:00 p. m., Sáb 7:00 a. m.–12:00 m.), 4) Titular, 5) Relevo, 6) Motivo de ausencia (tabla oficial con código INC-V, INC-G, CIT-M, REM-E, etc. y si tiene soporte Sí/No/Pendiente), 7) Estado y 8) Observaciones. Al guardar vuelves a la bitácora, o puedes usar el botón "Salir".',
    pasoRelacionado: 0,
    palabrasClave: ['ficha', '8 datos', 'ocho', 'campos', 'formulario', 'registrar', 'nuevo', 'motivo', 'ausencia', 'observaciones', 'horario', 'tradicional', 'pantalla completa', 'salir'],
  },
  {
    id: 'remunerado-rrhh',
    tema: 'Soporte, Nómina y RR. HH.',
    pregunta: '¿Qué significan Sí, No y Pendiente en soporte y pago?',
    respuesta:
      'Debajo de la tabla "Motivo de ausencia" eliges si tiene soporte: "Sí" (con soporte, se paga normal), "No" (sin soporte, no se paga y pasa a evaluación de descuento en RR. HH.) o "Pendiente" (soporte por entregar, pago en revisión).',
    pasoRelacionado: 4,
    palabrasClave: ['soporte', 'remunerado', 'no remunerado', 'pendiente', 'nomina', 'descuento', 'pago', 'recursos humanos', 'rrhh', 'sueldo'],
  },
  {
    id: 'regla-3-descanso',
    tema: 'Regla 3/3 y descanso',
    pregunta: '¿Por qué un presentador sale bloqueado o "En descanso"?',
    respuesta:
      'Para cuidar al equipo, ningún presentador puede cubrir más de 3 relevos en una misma semana (contada de lunes a domingo). Apenas llega a 3 relevos en esa semana, el sistema lo marca como "En descanso · no disponible" y bloquea su selección hasta la semana siguiente para que descanse.',
    pasoRelacionado: 3,
    palabrasClave: ['descanso', '3/3', 'tres', 'limite', 'bloqueado', 'no disponible', 'andres', 'pinto', 'sobrecarga', 'semana'],
  },
  {
    id: 'sugerencias-relevo',
    tema: 'Sugerencias inteligentes',
    pregunta: '¿Cómo elige la app a los presentadores sugeridos?',
    respuesta:
      'Cuando abres "Registrar relevo" o alguien no puede cubrir, la app analiza automáticamente quién está activo, quién tiene menos de 3 relevos esa semana, quién no tiene choque de horario con otro relevo ni con su propio programa en esa hora, y ordena primero a quienes tienen menor carga semanal y mejor saldo de equidad.',
    pasoRelacionado: 0,
    palabrasClave: ['sugerencia', 'sugiere', 'reemplazo', 'quien puede', 'disponible', 'elegir', 'recomendado'],
  },
  {
    id: 'choque-horario',
    tema: 'Choques y cruces',
    pregunta: '¿Qué es un choque de horario o cruce con programa propio?',
    respuesta:
      'Un choque ocurre si intentas asignar a una misma persona a dos relevos que se cruzan en fecha y hora, o si ya tiene su propio programa habitual al aire en esa misma franja. La app detecta el cruce en vivo antes de guardar y también muestra una alerta roja en la parte superior si hay un conflicto por corregir.',
    pasoRelacionado: 0,
    palabrasClave: ['choque', 'cruce', 'misma hora', 'conflicto', 'alerta roja', 'programa propio', 'empalmado'],
  },
  {
    id: 'copiar-aviso-chat',
    tema: 'Bitácora y avisos',
    pregunta: '¿Cómo envío o copio el aviso de un relevo para el chat?',
    respuesta:
      'En la vista de Bitácora, haz clic en "Ver ficha" (o sobre la tarjeta del relevo). Dentro de la ficha verás el botón "Copiar aviso para chat": al presionarlo copia automáticamente un resumen ordenado con fecha, programa, horario, titular, reemplazo, motivo y estado, listo para pegar en WhatsApp o cualquier chat.',
    pasoRelacionado: 1,
    palabrasClave: ['copiar', 'aviso', 'chat', 'whatsapp', 'mensaje', 'compartir', 'ficha'],
  },
  {
    id: 'filtros-bitacora',
    tema: 'Bitácora y búsqueda',
    pregunta: '¿Cómo busco un relevo viejo o filtro por persona o programa?',
    respuesta:
      'En la pestaña Bitácora tienes una barra con buscador de texto libre (busca por programa, nombre u observaciones) y filtros por Presentador, Programa, Estado y rango de fechas (Desde / Hasta). La lista siempre se ordena del más reciente al más antiguo y puedes limpiar los filtros con un clic.',
    pasoRelacionado: 1,
    palabrasClave: ['buscar', 'filtrar', 'filtro', 'viejo', 'fecha', 'orden', 'historial', 'bitacora'],
  },
  {
    id: 'alertas-hoy-manana',
    tema: 'Alertas de cabina',
    pregunta: '¿Qué muestran las alertas amarillas arriba de la pantalla?',
    respuesta:
      'Si hay relevos en estado "Pendiente" para Hoy o Mañana, aparece automáticamente un recuadro amarillo en la parte superior con el botón "Asignar" en cada uno. Al hacer clic se abre directo ese relevo para elegir quién lo va a cubrir y pasarlo a "Cubierto".',
    pasoRelacionado: 1,
    palabrasClave: ['alerta', 'amarilla', 'pendiente', 'hoy', 'manana', 'asignar', 'recordatorio'],
  },
  {
    id: 'saldo-equidad',
    tema: 'Equipo y Equidad',
    pregunta: '¿Qué significa el "Saldo de equidad" en Equipo y Equidad?',
    respuesta:
      'Es la diferencia entre los relevos que una persona ha cubierto y las veces que la han cubierto (Hechos − Recibidos). Un saldo positivo (+2) indica que ha apoyado más al equipo; uno negativo (−2) indica que ha recibido más apoyo de sus compañeros. Así se reparte la carga de forma justa.',
    pasoRelacionado: 3,
    palabrasClave: ['equidad', 'saldo', 'justo', 'balance', 'hechos', 'recibidos', 'contador', 'contadores'],
  },
  {
    id: 'administrar-equipo-programas',
    tema: 'Equipo y Equidad',
    pregunta: '¿Puedo agregar, editar o quitar presentadores y programas?',
    respuesta:
      'Sí. En la pestaña "Equipo y Equidad" puedes filtrar quién está Disponible o En descanso (3/3), agregar nuevos presentadores o editar su nombre/especialidad, y cambiar a la subpestaña "Programas de la parrilla" para crear, modificar o eliminar programas y su titular habitual.',
    pasoRelacionado: 3,
    palabrasClave: ['agregar', 'editar', 'quitar', 'eliminar', 'presentador', 'programa', 'catalogo', '34', '10'],
  },
  {
    id: 'reporte-pdf-graficas',
    tema: 'Gráficas, CSV, Reportes y RR. HH.',
    pregunta: '¿Cómo funcionan los informes diarios, semanales, mensuales, anuales, el CSV y el PDF de RR. HH.?',
    respuesta:
      'En "Gráficas y PDF" puedes elegir la granularidad del informe: Diario, Semanal, Mensual o Anual. Tienes botones para "Exportar CSV" (listo para abrir en Excel o Google Sheets), "Descargar PDF" (reporte operativo completo) y "PDF RR. HH." (evaluación de descuentos en nómina). También puedes exportar CSV directo desde la Bitácora.',
    pasoRelacionado: 4,
    palabrasClave: ['pdf', 'csv', 'excel', 'sheets', 'reporte', 'informe', 'descargar', 'imprimir', 'grafica', 'graficas', 'diario', 'semanal', 'mes', 'mensual', 'anual', 'rrhh', 'recursos humanos', 'nomina'],
  },
  {
    id: 'empezar-cero-backup',
    tema: 'Respaldo y datos',
    pregunta: '¿Qué pasa si uso "Empezar de cero" o "Copia de seguridad"?',
    respuesta:
      '"Empezar de cero" borra únicamente los relevos de prueba (previa confirmación) para que anotes tus datos reales, pero conserva intactos tus presentadores y programas. En "Copia de seguridad" puedes descargar un archivo JSON con absolutamente todo y restaurarlo en cualquier momento o volver a cargar los datos de ejemplo.',
    pasoRelacionado: 5,
    palabrasClave: ['empezar de cero', 'borrar', 'limpiar', 'copia', 'backup', 'seguridad', 'json', 'restaurar', 'ejemplo'],
  },
  {
    id: 'sesion-guardado',
    tema: 'Sesión y guardado',
    pregunta: '¿Dónde se guardan mis datos y qué pasa si abro el enlace en otro lugar?',
    respuesta:
      'Cada cambio se guarda al instante en la nube (Firebase) bajo tu cuenta de Google de coordinador/a. Tu sesión permanece iniciada y tus relevos, equipo y parrilla estarán disponibles aunque abras el enlace en otra pestaña, navegador o dispositivo.',
    pasoRelacionado: 5,
    palabrasClave: ['sesion', 'guardar', 'guardado', 'cuenta', 'cerrar sesion', 'recargar', 'perder', 'nube', 'google', 'link', 'enlace'],
  },
  {
    id: 'mis-turnos-vista',
    tema: 'Bitácora y filtros',
    pregunta: '¿Para qué sirve el botón "Mis turnos"?',
    respuesta:
      'Filtra la bitácora en un clic para mostrarte únicamente los relevos donde tú apareces como titular o como reemplazo. Si tu usuario coincide con tu nombre de presentador se activa solo; si no, te deja elegir tu nombre una sola vez.',
    pasoRelacionado: 1,
    palabrasClave: ['mis turnos', 'mi turno', 'presentador', 'mis relevos', 'solo los mios'],
  },
  {
    id: 'buscador-quien-cubre',
    tema: 'Disponibilidad',
    pregunta: '¿Cómo funciona el buscador "¿Quién puede cubrir?"?',
    respuesta:
      'Es un simulador rápido: eliges una fecha y un programa (u horario libre) y ves al instante quién está disponible ordenado por menor carga semanal y mejor saldo de equidad, además de ver quién está en descanso 3/3 o con cruce. Con un clic en "Asignar" se abre el relevo ya prellenado.',
    pasoRelacionado: 1,
    palabrasClave: ['quien puede cubrir', 'simulador', 'disponible', 'disponibilidad', 'buscar reemplazo', 'cubrir turno'],
  },
  {
    id: 'cambio-estado-auditoria',
    tema: 'Bitácora y auditoría',
    pregunta: '¿Qué es el cambio rápido en 1 clic y el historial de cambios?',
    respuesta:
      'Debajo de cada etiqueta de estado en la bitácora verás botones cortos (como → Cubierto o → Sin cubrir) para actualizar el estado en 1 clic. Además, cada relevo guarda automáticamente una línea de tiempo (auditoría) con quién creó o editó la ficha y a qué hora, visible al abrir "Ver ficha".',
    pasoRelacionado: 1,
    palabrasClave: ['1 clic', 'estado rapido', 'auditoria', 'historial de cambios', 'quien edito', 'cambios'],
  },
];

const PASOS_TOUR: PasoTour[] = [
  {
    id: 'registrar',
    targetId: 'tour-registrar',
    vista: 'bitacora',
    etiqueta: 'Paso 1 · Acción principal',
    titulo: 'Registrar un nuevo relevo',
    descripcion:
      'Este botón naranja siempre está visible arriba para anotar cualquier ausencia o reemplazo en segundos sin perderte entre menús.',
    detalles: [
      'Al elegir un programa, la fecha, el horario habitual y el titular se rellenan solos respetando el horario tradicional (Lun–Vie 7:00 a. m.–5:00 p. m., Sáb 7:00 a. m.–12:00 m.).',
      'Se abre en pantalla completa del 1 al 8: en el punto 6 eliges el Motivo de ausencia en la tabla con código y criterio, y marcas si tiene soporte (Sí se paga / No se paga / Pendiente).',
      'Muestra sugerencias ordenadas de quién está libre y con menos carga esa semana.',
      'Al presionar "Guardar relevo" guarda y vuelve automático a la bitácora, o puedes salir en cualquier momento con el botón "Salir" abajo.',
    ],
    preguntasIds: ['ficha-8-datos', 'remunerado-rrhh', 'sugerencias-relevo', 'choque-horario'],
    icono: <Plus className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'bitacora',
    targetId: 'tour-vista-bitacora',
    vista: 'bitacora',
    etiqueta: 'Paso 2 · Bitácora',
    titulo: 'Historial, filtros, CSV, ficha y aviso para chat',
    descripcion:
      'Es la libreta principal de Onda Viva: aquí ves todos los relevos ordenados del más reciente al más antiguo, junto con las alertas superiores.',
    detalles: [
      'Usa "Mis turnos" para ver solo tus relevos en 1 clic, o "¿Quién puede cubrir?" para simular disponibilidad en cualquier fecha y hora.',
      'Exporta la bitácora filtrada a Excel o Google Sheets con el botón "Exportar CSV", o cambia estados en 1 clic desde cada fila.',
      'Haz clic en "Ver ficha" para revisar los 8 datos completos, ver el historial de cambios (auditoría) y copiar el aviso listo para chat.',
      'Si hay relevos pendientes para Hoy o Mañana, aparecerá una alerta amarilla arriba con botón directo "Asignar".',
    ],
    preguntasIds: ['mis-turnos-vista', 'buscador-quien-cubre', 'cambio-estado-auditoria', 'copiar-aviso-chat'],
    icono: <FileText className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'parrilla',
    targetId: 'tour-vista-parrilla',
    vista: 'parrilla',
    etiqueta: 'Paso 3 · Parrilla Semanal',
    titulo: '¿Para qué sirve la Parrilla Semanal?',
    descripcion:
      'En una emisora, la "parrilla" es la tabla con todos los programas que salen al aire de lunes a sábado según su hora. Aquí ves la semana completa en vivo.',
    detalles: [
      'Cada fila es un programa con su franja horaria y cada columna es un día de lunes a sábado.',
      'Haz clic en cualquier recuadro vacío para registrar un relevo ya prellenado con ese programa y fecha.',
      'Si el recuadro tiene color (Verde Cubierto, Ámbar Pendiente o Rojo Sin cubrir), al hacer clic entras directo a editar ese relevo.',
      'Usa las flechas "< Semana anterior" y "Semana siguiente >" para planificar turnos futuros o revisar semanas pasadas.',
    ],
    preguntasIds: ['que-es-parrilla', 'colores-parrilla'],
    icono: <CalendarDays className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'equipo',
    targetId: 'tour-vista-equipo',
    vista: 'equipo',
    etiqueta: 'Paso 4 · Equipo y Equidad',
    titulo: 'Contadores, descanso 3/3 y catálogo',
    descripcion:
      'Aquí controlas cuántas veces ha cubierto o sido cubierto cada uno de los 34 presentadores y administras el listado de equipo y programas.',
    detalles: [
      'Barra de progreso semanal (0/3 a 3/3): al llegar a 3 relevos en la semana actual, la persona pasa a "En descanso" y no puede recibir más turnos.',
      'Filtros rápidos: alterna entre "Todos", "Disponibles" o "En descanso (3/3)" para saber al instante a quién llamar.',
      'Columna Saldo de equidad: muestra (Hechos − Recibidos) para mantener el apoyo balanceado entre todo el equipo.',
      'Subpestañas "Presentadores" y "Programas": agrega nuevos integrantes, edita horarios o cambia titulares habituales.',
    ],
    preguntasIds: ['regla-3-descanso', 'saldo-equidad', 'administrar-equipo-programas'],
    icono: <Users className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'resumen',
    targetId: 'tour-vista-resumen',
    vista: 'resumen',
    etiqueta: 'Paso 5 · Gráficas, Reportes y RR. HH.',
    titulo: 'Informes por periodo y Nómina para RR. HH.',
    descripcion:
      'Tu centro de reportes detallados para coordinación y Recursos Humanos sin hacer cuentas manuales.',
    detalles: [
      'Elige el periodo que necesitas analizar: Diario, Semanal, Mensual o Anual.',
      'Visualiza métricas operativas, gráficas dinámicas por periodo, tipos de permiso y horas remuneradas vs no remuneradas.',
      'Consulta la sección "Informe para Recursos Humanos" para identificar quién mantiene pago normal y a quién evaluar descuento en nómina.',
      'Exporta los datos a CSV (Excel/Sheets), descarga el reporte general en PDF o genera el PDF exclusivo para Recursos Humanos.',
    ],
    preguntasIds: ['reporte-pdf-graficas', 'remunerado-rrhh'],
    icono: <BarChart3 className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'cabina',
    targetId: 'tour-cabina-acciones',
    vista: 'bitacora',
    etiqueta: 'Paso 6 · Cabina y Respaldo',
    titulo: 'Copia de seguridad, empezar de cero y dudas',
    descripcion:
      'Todos los botones de control de tu cuenta viven en la franja superior oscura de cabina.',
    detalles: [
      'Guardado en la nube: cada cambio queda sincronizado en tu cuenta de Google para abrirlo desde cualquier enlace, pestaña o dispositivo.',
      'Copia de seguridad: descarga un archivo JSON con todo tu historial o restaura una copia previa en segundos.',
      'Empezar de cero: limpia los relevos de prueba conservando los 34 presentadores y 10 programas listos para trabajar.',
      'Tour y dudas: vuelve a abrir este recorrido o busca respuestas sobre cualquier botón cuando lo necesites.',
    ],
    preguntasIds: ['empezar-cero-backup', 'sesion-guardado'],
    icono: <ShieldCheck className="h-4 w-4 text-[#F04E2A]" />,
  },
];

function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

interface TourGuiadoModalProps {
  modo: ModoTour;
  nombreUsuario: string;
  onCambiarVista: (vista: VistaTour) => void;
  onAceptarTour: () => void;
  onRechazarTour: () => void;
  onFinalizarTour: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const TourGuiadoModal: React.FC<TourGuiadoModalProps> = ({
  modo,
  nombreUsuario,
  onCambiarVista,
  onAceptarTour,
  onRechazarTour,
  onFinalizarTour,
}) => {
  const [pasoIndice, setPasoIndice] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [pestanaCard, setPestanaCard] = useState<'paso' | 'preguntar'>('paso');
  const [consulta, setConsulta] = useState('');
  const [preguntaAbiertaId, setPreguntaAbiertaId] = useState<string | null>(null);

  const pasoActual = PASOS_TOUR[pasoIndice];

  useEffect(() => {
    if (modo === 'activo') {
      setPasoIndice(0);
      setPestanaCard('paso');
      setConsulta('');
      setPreguntaAbiertaId(null);
    } else {
      setRect(null);
    }
  }, [modo]);

  // Limpiar pregunta abierta al cambiar de paso
  useEffect(() => {
    setPreguntaAbiertaId(null);
  }, [pasoIndice]);

  // Sincronizar vista activa y medir elemento destacado
  useEffect(() => {
    if (modo !== 'activo' || !pasoActual) return;

    onCambiarVista(pasoActual.vista);

    let cancelado = false;
    const medir = () => {
      if (cancelado) return;
      const el = document.querySelector<HTMLElement>(
        `[data-tour-id="${pasoActual.targetId}"]`
      );
      if (!el) {
        setRect(null);
        return;
      }
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) {
        setRect(null);
        return;
      }
      const padding = 8;
      setRect({
        top: Math.max(8, box.top - padding),
        left: Math.max(8, box.left - padding),
        width: Math.min(window.innerWidth - 16, box.width + padding * 2),
        height: box.height + padding * 2,
      });
    };

    const timerScroll = setTimeout(() => {
      if (cancelado) return;
      const el = document.querySelector<HTMLElement>(
        `[data-tour-id="${pasoActual.targetId}"]`
      );
      if (el) {
        const box = el.getBoundingClientRect();
        const estaFuera =
          box.top < 16 || box.bottom > window.innerHeight - 16;
        if (estaFuera) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
      medir();
    }, 90);

    const timerReajuste = setTimeout(medir, 320);

    window.addEventListener('resize', medir);
    window.addEventListener('scroll', medir, true);

    return () => {
      cancelado = true;
      clearTimeout(timerScroll);
      clearTimeout(timerReajuste);
      window.removeEventListener('resize', medir);
      window.removeEventListener('scroll', medir, true);
    };
  }, [modo, pasoIndice, pasoActual, onCambiarVista]);

  // Atajos de teclado
  useEffect(() => {
    if (modo === 'cerrado') return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const escribiendo =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (e.key === 'Escape') {
        if (modo === 'invitacion') {
          onRechazarTour();
        } else {
          onFinalizarTour();
        }
      } else if (
        modo === 'activo' &&
        !escribiendo &&
        pestanaCard === 'paso' &&
        e.key === 'ArrowRight'
      ) {
        if (pasoIndice < PASOS_TOUR.length - 1) {
          setPasoIndice((prev) => prev + 1);
        } else {
          onFinalizarTour();
        }
      } else if (
        modo === 'activo' &&
        !escribiendo &&
        pestanaCard === 'paso' &&
        e.key === 'ArrowLeft'
      ) {
        if (pasoIndice > 0) {
          setPasoIndice((prev) => prev - 1);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modo, pasoIndice, pestanaCard, onRechazarTour, onFinalizarTour]);

  const preguntasDelPaso = useMemo(() => {
    if (!pasoActual) return [];
    return PREGUNTAS_FRECUENTES.filter((q) =>
      pasoActual.preguntasIds.includes(q.id)
    );
  }, [pasoActual]);

  const resultadosConsulta = useMemo(() => {
    const qNorm = normalizarTexto(consulta);
    if (!qNorm) return PREGUNTAS_FRECUENTES;

    const tokens = qNorm
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !['para', 'que', 'como', 'sirve', 'esta', 'esto', 'donde', 'cual', 'cuando', 'por'].includes(t));

    const puntajes = PREGUNTAS_FRECUENTES.map((item) => {
      const textoCompleto = normalizarTexto(
        `${item.tema} ${item.pregunta} ${item.respuesta} ${item.palabrasClave.join(' ')}`
      );
      let score = 0;
      if (textoCompleto.includes(qNorm)) score += 10;
      for (const kw of item.palabrasClave) {
        const kwNorm = normalizarTexto(kw);
        if (qNorm.includes(kwNorm)) score += 6;
      }
      for (const tk of tokens) {
        if (textoCompleto.includes(tk)) score += 3;
      }
      return { item, score };
    })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);

    return puntajes;
  }, [consulta]);

  const preguntaActiva = useMemo(
    () => PREGUNTAS_FRECUENTES.find((p) => p.id === preguntaAbiertaId) ?? null,
    [preguntaAbiertaId]
  );

  if (modo === 'cerrado') return null;

  // FASE 1: Aviso de bienvenida preguntando si desea hacer el tour
  if (modo === 'invitacion') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-invitacion-titulo"
      >
        <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="bg-[#0B1120] onda-studio-grid px-6 py-5 text-white">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#F04E2A]">
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  Bienvenido/a coordinador/a
                </p>
                <h2
                  id="tour-invitacion-titulo"
                  className="mt-1 font-display text-3xl font-bold tracking-tight text-white"
                >
                  ¡Hola, {nombreUsuario}!
                </h2>
              </div>
              <button
                type="button"
                onClick={onRechazarTour}
                aria-label="Cerrar bienvenida"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 opacity-85">
              <OndaSonoraSVG variante="banner" className="h-7" />
            </div>
          </div>

          <div className="p-6 space-y-4">
            <p className="text-sm font-semibold text-slate-900">
              ¿Quieres hacer un tour guiado para explicarte al detalle para qué
              sirve cada sección y resolver cualquier duda?
            </p>
            <p className="text-xs leading-relaxed text-slate-600">
              Recorreremos paso a paso cada botón y función (desde registrar un
              relevo hasta la parrilla en vivo, descanso 3/3 y PDF). Además,
              podrás preguntar cualquier duda dentro del tour si algo no te
              queda claro.
            </p>

            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <Plus className="h-3.5 w-3.5 shrink-0 text-[#F04E2A]" />
                <span>Registrar y sugerencias</span>
              </div>
              <div className="flex items-center gap-2">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#F04E2A]" />
                <span>Parrilla semanal</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 shrink-0 text-[#F04E2A]" />
                <span>Equipo y descanso 3/3</span>
              </div>
              <div className="flex items-center gap-2">
                <MessageCircleQuestion className="h-3.5 w-3.5 shrink-0 text-[#F04E2A]" />
                <span>Preguntar dudas en vivo</span>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-end">
              <button
                type="button"
                onClick={onRechazarTour}
                className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Ahora no, ir directo
              </button>
              <button
                type="button"
                onClick={onAceptarTour}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#F04E2A] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#d93e1b]"
              >
                <Compass className="h-4 w-4" />
                Sí, empezar tour
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // FASE 2: Tour guiado interactivo detallado + buscador de preguntas
  const esUltimo = pasoIndice === PASOS_TOUR.length - 1;
  const esPrimero = pasoIndice === 0;
  const progreso = Math.round(((pasoIndice + 1) / PASOS_TOUR.length) * 100);

  const ubicarArriba =
    rect !== null &&
    rect.top >= window.innerHeight * 0.45 &&
    rect.height < window.innerHeight * 0.5;

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-paso-titulo"
    >
      {/* Fondo oscuro con recorte nítido sobre el área destacada */}
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-xl border-2 border-[#F04E2A] transition-all duration-300"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: '0 0 0 9999px rgba(11, 17, 32, 0.68)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-slate-950/65" />
      )}

      {/* Tarjeta explicativa + Centro de preguntas */}
      <div
        className={`fixed left-3 right-3 sm:left-auto sm:right-6 sm:w-[480px] max-h-[85vh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl transition-all duration-300 ${
          ubicarArriba ? 'top-3 sm:top-6' : 'bottom-3 sm:bottom-6'
        }`}
      >
        {/* Cabecera del tour */}
        <div className="bg-[#0B1120] px-5 py-3.5 text-white shrink-0">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#F04E2A]">
              {pasoActual.icono}
              {pasoActual.etiqueta}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[11px] font-semibold text-slate-300">
                Paso {pasoIndice + 1} de {PASOS_TOUR.length}
              </span>
              <button
                type="button"
                onClick={onFinalizarTour}
                aria-label="Cerrar tour"
                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-[#F04E2A] transition-all duration-300"
              style={{ width: `${progreso}%` }}
            />
          </div>

          {/* Selector: Explicación del paso vs Preguntar una duda */}
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setPestanaCard('paso')}
              className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                pestanaCard === 'paso'
                  ? 'bg-[#F04E2A] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              Explicación detallada
            </button>
            <button
              type="button"
              onClick={() => setPestanaCard('preguntar')}
              className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                pestanaCard === 'preguntar'
                  ? 'bg-[#F04E2A] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <MessageCircleQuestion className="h-3.5 w-3.5" />
              Preguntar una duda
            </button>
          </div>
        </div>

        {/* Cuerpo con scroll interno si es necesario */}
        <div className="overflow-y-auto p-5 space-y-4">
          {pestanaCard === 'paso' ? (
            <>
              <div className="space-y-1.5">
                <h3
                  id="tour-paso-titulo"
                  className="font-display text-2xl font-bold text-slate-900"
                >
                  {pasoActual.titulo}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed text-slate-600">
                  {pasoActual.descripcion}
                </p>
              </div>

              {/* Qué puedes hacer aquí al mínimo detalle */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  Qué puedes hacer aquí al detalle
                </p>
                <ul className="space-y-2">
                  {pasoActual.detalles.map((detalle, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                    >
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#F04E2A]/15 text-[10px] font-bold text-[#F04E2A]">
                        {idx + 1}
                      </span>
                      <span>{detalle}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Dudas rápidas específicas de este paso */}
              {preguntasDelPaso.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      <HelpCircle className="h-3.5 w-3.5 text-[#F04E2A]" />
                      ¿Tienes dudas sobre esto? Haz clic para preguntar
                    </p>
                    <button
                      type="button"
                      onClick={() => setPestanaCard('preguntar')}
                      className="text-[11px] font-semibold text-[#F04E2A] hover:underline"
                    >
                      Escribir otra pregunta
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {preguntasDelPaso.map((item) => {
                      const abierta = preguntaAbiertaId === item.id;
                      return (
                        <div
                          key={item.id}
                          className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setPreguntaAbiertaId(abierta ? null : item.id)
                            }
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            <span>{item.pregunta}</span>
                            <ChevronRight
                              className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                                abierta ? 'rotate-90 text-[#F04E2A]' : ''
                              }`}
                            />
                          </button>
                          {abierta && (
                            <div className="border-t border-slate-100 bg-orange-50/40 px-3 py-2.5 text-xs leading-relaxed text-slate-700">
                              {item.respuesta}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {preguntaActiva &&
                !preguntasDelPaso.some((q) => q.id === preguntaActiva.id) && (
                  <div className="rounded-lg border border-orange-200 bg-orange-50/60 p-3 text-xs text-slate-800">
                    <p className="font-bold text-slate-900">
                      {preguntaActiva.pregunta}
                    </p>
                    <p className="mt-1 leading-relaxed">
                      {preguntaActiva.respuesta}
                    </p>
                  </div>
                )}
            </>
          ) : (
            /* PESTAÑA PREGUNTAR UNA DUDA */
            <div className="space-y-3.5">
              <div>
                <h3
                  id="tour-paso-titulo"
                  className="font-display text-2xl font-bold text-slate-900"
                >
                  Pregunta cualquier duda sobre Onda Viva
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Escribe qué no entiendes (ej. &quot;¿qué es la parrilla?&quot;,
                  &quot;descanso&quot;, &quot;pdf&quot;, &quot;borrar&quot;) o
                  toca una pregunta frecuente.
                </p>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={consulta}
                  onChange={(e) => setConsulta(e.target.value)}
                  placeholder="Escribe tu pregunta... ej. ¿Para qué sirve la parrilla?"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 pl-9 pr-8 py-2 text-xs sm:text-sm text-slate-900 focus:border-[#F04E2A] focus:outline-none focus:ring-2 focus:ring-[#F04E2A]/20"
                />
                {consulta && (
                  <button
                    type="button"
                    onClick={() => setConsulta('')}
                    aria-label="Limpiar pregunta"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Chips rápidos cuando no hay búsqueda */}
              {!consulta && (
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { texto: '¿Qué es la parrilla?', q: 'parrilla' },
                    { texto: 'Remunerado vs No remunerado', q: 'remunerado' },
                    { texto: 'Regla 3/3 descanso', q: 'descanso' },
                    { texto: 'Informes y PDF RR. HH.', q: 'rrhh' },
                    { texto: 'Copiar aviso al chat', q: 'chat' },
                    { texto: 'Empezar de cero', q: 'empezar de cero' },
                  ].map((chip) => (
                    <button
                      key={chip.texto}
                      type="button"
                      onClick={() => setConsulta(chip.q)}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#F04E2A]/50 hover:bg-orange-50/50 hover:text-[#F04E2A]"
                    >
                      {chip.texto}
                    </button>
                  ))}
                </div>
              )}

              {/* Lista de respuestas */}
              {resultadosConsulta.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center space-y-2">
                  <p className="text-xs font-semibold text-slate-800">
                    No encontramos una coincidencia exacta para &quot;{consulta}&quot;.
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Prueba palabras como: <strong>parrilla</strong>,{' '}
                    <strong>descanso</strong>, <strong>ficha</strong>,{' '}
                    <strong>choque</strong>, <strong>chat</strong>,{' '}
                    <strong>equidad</strong>, <strong>pdf</strong> o{' '}
                    <strong>copia de seguridad</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setConsulta('')}
                    className="text-xs font-semibold text-[#F04E2A] hover:underline"
                  >
                    Ver todas las preguntas ({PREGUNTAS_FRECUENTES.length})
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                  {resultadosConsulta.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#F04E2A]">
                          {item.tema}
                        </span>
                        {typeof item.pasoRelacionado === 'number' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPasoIndice(item.pasoRelacionado!);
                              setPestanaCard('paso');
                            }}
                            className="text-[11px] font-semibold text-slate-700 underline-offset-2 hover:text-[#F04E2A] hover:underline shrink-0"
                          >
                            Ver en pantalla →
                          </button>
                        )}
                      </div>
                      <p className="text-xs font-bold text-slate-900">
                        {item.pregunta}
                      </p>
                      <p className="text-xs leading-relaxed text-slate-700">
                        {item.respuesta}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pie fijo con controles del tour */}
        <div className="border-t border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onFinalizarTour}
            className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
          >
            Saltar tour
          </button>

          <div className="flex items-center gap-2">
            {!esPrimero && (
              <button
                type="button"
                onClick={() => {
                  setPestanaCard('paso');
                  setPasoIndice((prev) => prev - 1);
                }}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Anterior
              </button>
            )}

            {esUltimo ? (
              <button
                type="button"
                onClick={onFinalizarTour}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F04E2A] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#d93e1b]"
              >
                <Check className="h-3.5 w-3.5" />
                Finalizar tour
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPestanaCard('paso');
                  setPasoIndice((prev) => prev + 1);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0B1120] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Siguiente
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
