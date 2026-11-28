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

/** Vistas principales de la aplicación que el tour puede enfocar automáticamente */
export type VistaTour = 'bitacora' | 'parrilla' | 'equipo' | 'resumen';

/** Estados posibles del recorrido interactivo */
export type ModoTour = 'cerrado' | 'invitacion' | 'activo';

/** Elemento de la base de conocimiento integrada en el buscador de dudas del tour */
interface PreguntaFrecuente {
  id: string;
  tema: string;
  pregunta: string;
  respuesta: string;
  pasoRelacionado?: number;
  palabrasClave: string[];
}

/** Definición de cada paso guiado con su elemento objetivo en pantalla y explicación */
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

/** Catálogo completo de preguntas frecuentes consultables desde la pestaña "Preguntar una duda" */
const PREGUNTAS_FRECUENTES: PreguntaFrecuente[] = [
  {
    id: 'programas-en-pareja',
    tema: 'Programas en pareja',
    pregunta: '¿Cómo funcionan los 12 programas en pareja con los 34 presentadores?',
    respuesta:
      'La emisora tiene 12 programas en parrilla y los 34 presentadores activos trabajan al aire combinando programas en pareja (2 titulares juntos en cabina), rotaciones Lun/Mié/Vie vs Mar/Jue y espacios individuales. Si un programa es en pareja (ej. Laura Gómez y Andrés Pinto) y falta Laura, al elegir quién falta la app busca un reemplazo para hacer pareja con Andrés y excluye automáticamente a Andrés de las sugerencias.',
    pasoRelacionado: 3,
    palabrasClave: ['pareja', 'duo', 'compañero', 'companero', '12', '34', 'todos trabajan', 'titular secundario', 'rotacion'],
  },
  {
    id: 'que-es-parrilla',
    tema: 'Parrilla semanal',
    pregunta: '¿Para qué sirve la Parrilla Semanal y sus botones de navegación?',
    respuesta:
      'La parrilla muestra el horario completo de los 12 programas de lunes a sábado (7:00 a. m. a 5:00 p. m. entre semana y 7:00 a. m. a 12:00 p. m. el sábado). Arriba tienes "¿Quién puede cubrir?" para simular turnos, y las flechas "< Semana anterior", "Hoy" y "Semana siguiente >" para viajar entre semanas. Al hacer clic en cualquier cuadro se abre la ficha prellenada.',
    pasoRelacionado: 3,
    palabrasClave: ['parrilla', 'parila', 'horario', 'grilla', 'calendario', 'franja', 'semana', 'lunes', 'sabado', 'programacion', 'hoy', 'anterior', 'siguiente'],
  },
  {
    id: 'colores-parrilla',
    tema: 'Parrilla semanal',
    pregunta: '¿Qué significan los colores de los cuadros en la parrilla?',
    respuesta:
      'Blanco/gris ("Al aire" o "En pareja"): emisión normal sin novedades. Verde/oscuro ("Cubierto"): ya tiene relevo asignado (en pareja muestra "En pareja con [compañero]"). Ámbar/amarillo ("Pendiente"): falta un titular y está pendiente por cubrir ("Busca pareja para [compañero]"). Rojo ("Sin cubrir"): no logró cubrirse.',
    pasoRelacionado: 3,
    palabrasClave: ['color', 'colores', 'verde', 'amarillo', 'ambar', 'rojo', 'blanco', 'cuadro', 'estado', 'parrilla'],
  },
  {
    id: 'ficha-8-datos',
    tema: 'Registrar relevo',
    pregunta: '¿Qué botones hay dentro de "Registrar relevo" (ficha del 1 al 8)?',
    respuesta:
      'Al abrir "Registrar relevo" en pantalla completa encuentras: selector de pareja si el programa tiene 2 titulares, botón "Sugerir relevo disponible / Ocultar sugerencias" en el punto 5, las categorías y códigos visibles en el punto 6, botón "Añadir nuevo código" para que la coordinadora cree códigos nuevos, los 3 botones de información para el área de Recursos Humanos (nómina) ("Presenta soporte", "No presenta soporte", "Pendiente por entregar soporte"), los 3 botones de estado, "Guardar relevo" y "Salir" arriba o abajo.',
    pasoRelacionado: 0,
    palabrasClave: ['ficha', '8 datos', 'ocho', 'campos', 'formulario', 'registrar', 'nuevo', 'motivo', 'ausencia', 'observaciones', 'horario', 'tradicional', 'pantalla completa', 'salir', 'codigo', 'añadir'],
  },
  {
    id: 'remunerado-rrhh',
    tema: 'Soporte, Nómina y RR. HH.',
    pregunta: '¿Qué significan las opciones de soporte para Recursos Humanos (nómina)?',
    respuesta:
      'En el punto 6 del formulario eliges el estado del soporte para el área de Recursos Humanos (nómina): "Presenta soporte" (se paga normal), "No presenta soporte" (no se paga y pasa a evaluación de descuento en RR. HH.) o "Pendiente por entregar soporte" (pago en revisión).',
    pasoRelacionado: 5,
    palabrasClave: ['soporte', 'remunerado', 'no remunerado', 'pendiente', 'nomina', 'descuento', 'pago', 'recursos humanos', 'rrhh', 'sueldo'],
  },
  {
    id: 'regla-3-descanso',
    tema: 'Regla 3/3 y descanso',
    pregunta: '¿Por qué un presentador sale bloqueado o "En descanso"?',
    respuesta:
      'Para evitar sobrecarga, ningún presentador puede cubrir más de 3 relevos en una misma semana (lunes a domingo). Al llegar a 3/3 queda marcado como "En descanso · no disponible" y bloqueado en las listas hasta la semana siguiente.',
    pasoRelacionado: 4,
    palabrasClave: ['descanso', '3/3', 'tres', 'limite', 'bloqueado', 'no disponible', 'andres', 'pinto', 'sobrecarga', 'semana'],
  },
  {
    id: 'sugerencias-relevo',
    tema: 'Sugerencias inteligentes',
    pregunta: '¿Cómo elige la app a los presentadores sugeridos?',
    respuesta:
      'Analiza en vivo quién está activo, quién tiene menos de 3 relevos esa semana, quién no tiene choque con otro relevo ni programa propio en esa hora (ni es el compañero que ya conduce ese programa en pareja), y prioriza a quien tiene menor carga semanal y mejor saldo de equidad.',
    pasoRelacionado: 0,
    palabrasClave: ['sugerencia', 'sugiere', 'reemplazo', 'quien puede', 'disponible', 'elegir', 'recomendado'],
  },
  {
    id: 'monitor-en-vivo',
    tema: 'Monitor Al Aire Ahora',
    pregunta: '¿Para qué sirve la franja "Al aire ahora" y el botón "Gestionar turno en vivo"?',
    respuesta:
      'Es un monitor en tiempo real con el reloj de cabina: detecta qué programa está emitiéndose en ese instante, quién o qué pareja está en micrófono, cuánto falta para el cambio de turno y cuál programa sigue. Con el botón "Gestionar turno en vivo" o "Registrar relevo hoy" abres al instante la ficha de ese programa.',
    pasoRelacionado: 1,
    palabrasClave: ['monitor', 'al aire ahora', 'en vivo', 'reloj', 'gestionar turno', 'cabina en pausa', 'cambio en'],
  },
  {
    id: 'parte-whatsapp-chat',
    tema: 'Bitácora y avisos',
    pregunta: '¿Para qué sirven los botones "Parte WhatsApp" y "Copiar aviso para chat"?',
    respuesta:
      '"Parte WhatsApp" (botón verde en Bitácora) arma un resumen completo del día, de la semana o de los filtros activos para pegarlo con 1 clic en el grupo de dirección con el botón "Copiar parte". En cambio, dentro de cada fila el botón del ojo ("Ver ficha") trae "Copiar aviso para chat" para compartir un relevo puntual.',
    pasoRelacionado: 2,
    palabrasClave: ['parte whatsapp', 'whatsapp', 'copiar', 'aviso', 'chat', 'mensaje', 'compartir', 'ficha'],
  },
  {
    id: 'botones-bitacora-fila',
    tema: 'Bitácora y búsqueda',
    pregunta: '¿Qué hacen todos los botones de filtro y los iconos de cada fila en Bitácora?',
    respuesta:
      'Arriba tienes: pestañas "Todos / Pendiente / Cubierto / Sin cubrir", "Mis turnos", "¿Quién puede cubrir?", "Limpiar filtros", "Exportar CSV", "Parte WhatsApp" y "Gráficas y reporte PDF", además de buscador, selectores y fechas. En cada fila: "Sugerir relevo", botones rápidos "→ Cubierto / → Pendiente / → Sin cubrir", ojo ("Ver ficha" + auditoría), lápiz ("Editar") y papelera ("Eliminar").',
    pasoRelacionado: 2,
    palabrasClave: ['buscar', 'filtrar', 'filtro', 'ojo', 'lapiz', 'papelera', 'editar', 'eliminar', 'bitacora', 'limpiar', 'csv'],
  },
  {
    id: 'alertas-hoy-manana',
    tema: 'Alertas de cabina',
    pregunta: '¿Para qué sirven los botones "Asignar" y "Corregir cruce" de las alertas?',
    respuesta:
      'Si hay relevos pendientes para Hoy o Mañana, la alerta amarilla muestra el botón naranja "Asignar" para abrir directo esa ficha y elegir reemplazo. Si dos turnos se empalman a la misma hora para un presentador, la alerta roja muestra "Corregir cruce" para resolverlo de inmediato.',
    pasoRelacionado: 2,
    palabrasClave: ['alerta', 'amarilla', 'roja', 'pendiente', 'hoy', 'manana', 'asignar', 'corregir cruce', 'choque'],
  },
  {
    id: 'administrar-equipo-programas',
    tema: 'Equipo y Equidad',
    pregunta: '¿Qué puedo hacer en las 3 pestañas de "Equipo y Equidad"?',
    respuesta:
      '1) "Contadores y Equidad": filtra por "Todos", "Disponibles" o "En descanso (3/3)", ordena por carga o saldo y ve en qué programa/pareja trabaja cada uno de los 34 presentadores. 2) "Administrar Presentadores": agrega, edita (lápiz) o quita (papelera) integrantes. 3) "Administrar Programas": agrega, edita o quita programas, configurando si son individuales, en pareja o con rotación Lun/Mié/Vie y Mar/Jue.',
    pasoRelacionado: 4,
    palabrasClave: ['agregar', 'editar', 'quitar', 'eliminar', 'presentador', 'programa', 'catalogo', '34', '12', 'equidad', 'saldo'],
  },
  {
    id: 'reporte-pdf-graficas',
    tema: 'Gráficas, CSV, Reportes y RR. HH.',
    pregunta: '¿Para qué sirve cada botón en "Gráficas y PDF"?',
    respuesta:
      'Selector "Diario / Semanal / Mensual / Anual" cambia el rango de todas las gráficas y tablas. Arriba tienes "Exportar CSV" (Excel/Sheets), "Imprimir", "Descargar PDF" (informe operativo completo) y "PDF RR. HH." (evaluación de nómina). Abajo en Nómina tienes los filtros "Todos", "Evaluar descuento", "Soporte pendiente" y "Con pago".',
    pasoRelacionado: 5,
    palabrasClave: ['pdf', 'csv', 'excel', 'sheets', 'reporte', 'informe', 'descargar', 'imprimir', 'grafica', 'graficas', 'diario', 'semanal', 'mes', 'mensual', 'anual', 'rrhh', 'recursos humanos', 'nomina'],
  },
  {
    id: 'cabina-tema-backup',
    tema: 'Cabina, respaldo y sesión',
    pregunta: '¿Para qué sirven "Modo cabina oscuro", "Copia de seguridad", "Empezar de cero" y "Cerrar sesión"?',
    respuesta:
      '"Modo cabina oscuro / Modo claro" cambia la pantalla a tono oscuro para estudio con poca luz. "Tour y dudas" abre esta guía. "Copia de seguridad" permite "Descargar respaldo (.json)", "Seleccionar archivo .json" para restaurar, "Borrar todos los relevos" o "Restaurar datos de ejemplo". "Empezar de cero" limpia solo los relevos conservando los 34 presentadores y 12 programas. "Cerrar sesión" sale de tu cuenta de Google.',
    pasoRelacionado: 6,
    palabrasClave: ['empezar de cero', 'borrar', 'limpiar', 'copia', 'backup', 'seguridad', 'json', 'restaurar', 'ejemplo', 'modo oscuro', 'tema', 'cerrar sesion', 'sesion'],
  },
  {
    id: 'mis-turnos-vista',
    tema: 'Bitácora y filtros',
    pregunta: '¿Para qué sirve el botón "Mis turnos"?',
    respuesta:
      'Filtra la bitácora en 1 clic para ver únicamente los relevos donde apareces como titular o reemplazo. Si tu cuenta coincide con un presentador se activa directo; si no, te deja elegir tu nombre una sola vez.',
    pasoRelacionado: 2,
    palabrasClave: ['mis turnos', 'mi turno', 'presentador', 'mis relevos', 'solo los mios'],
  },
  {
    id: 'buscador-quien-cubre',
    tema: 'Disponibilidad',
    pregunta: '¿Cómo funciona el simulador "¿Quién puede cubrir?"?',
    respuesta:
      'Eliges fecha y programa (u horario libre). Si el programa es en pareja, te deja marcar cuál de los dos titulares falta para buscarle pareja al otro sin sugerir al compañero que sigue en cabina. Luego muestra quiénes están libres ordenados por carga y equidad, y cada tarjeta trae su botón "Asignar".',
    pasoRelacionado: 2,
    palabrasClave: ['quien puede cubrir', 'simulador', 'disponible', 'disponibilidad', 'buscar reemplazo', 'cubrir turno'],
  },
];

/** Los 7 pasos guiados que recorren todos los botones y pantallas de Onda Viva */
const PASOS_TOUR: PasoTour[] = [
  {
    id: 'registrar',
    targetId: 'tour-registrar',
    vista: 'bitacora',
    etiqueta: 'Paso 1 · Botón principal y Formulario (1 al 8)',
    titulo: 'Botón "Registrar relevo" y botones internos del formulario',
    descripcion:
      'Desde la barra superior navegas entre "Bitácora", "Parrilla", "Equipo y Catálogo" y "Gráficas y PDF" (o vuelves al inicio tocando el logo "Onda Viva"), y con el botón naranja "Registrar relevo" abres la ficha completa.',
    detalles: [
      'Botón naranja "Registrar relevo": abre la ficha en pantalla completa del 1 al 8. Al elegir un programa se rellenan horario y titular (o los 2 botones de pareja si conducen en dúo).',
      'Botones de pareja y "Sugerir relevo disponible": si falta uno de una pareja, eliges quién faltó y la app excluye automáticamente a su compañero de cabina al sugerir reemplazos.',
      'Catálogo visible de códigos (INC-G, CIT-M, etc.) y botón "+ Añadir nuevo código": permite seleccionar la categoría o crear códigos personalizados en la nube.',
      'Botones de soporte ("Presenta soporte / No presenta soporte / Pendiente por entregar soporte"), estado ("Pendiente / Cubierto / Sin cubrir"), "Guardar relevo" y "Salir".',
    ],
    preguntasIds: ['ficha-8-datos', 'sugerencias-relevo', 'remunerado-rrhh'],
    icono: <Plus className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'monitor',
    targetId: 'tour-monitor-vivo',
    vista: 'bitacora',
    etiqueta: 'Paso 2 · Monitor en tiempo real',
    titulo: 'Franja "Al aire ahora" y botón de acción en vivo',
    descripcion:
      'Esta barra sigue el reloj real de cabina para que sepas al instante qué programa está sonando, quién conduce (individual o en pareja) y cuánto falta para el siguiente cambio.',
    detalles: [
      'Indicador "Al aire ahora" / "Cabina en pausa": detecta automáticamente el programa según el día y la hora local (Lun–Vie 7:00 a. m.–5:00 p. m., Sáb 7:00 a. m.–12:00 p. m.).',
      'Etiqueta de micrófono: muestra si conduce el titular o la pareja habitual, o si hay un relevo cubriendo, pendiente o sin cubrir en ese instante.',
      'Barra de progreso y "Cambio en X min": calcula los minutos restantes y anuncia cuál es el "Siguiente" programa.',
      'Botón "Gestionar turno en vivo" / "Registrar relevo hoy": abre directo la ficha del programa que está al aire para asignar o editar su relevo.',
    ],
    preguntasIds: ['monitor-en-vivo', 'programas-en-pareja'],
    icono: <Radio className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'bitacora',
    targetId: 'tour-vista-bitacora',
    vista: 'bitacora',
    etiqueta: 'Paso 3 · Bitácora y Botones de gestión',
    titulo: 'Filtros, Parte WhatsApp, CSV y acciones de cada fila',
    descripcion:
      'Aquí administras todo el historial ordenado del más reciente al más antiguo y resuelves pendientes o cruces con botones de acceso rápido.',
    detalles: [
      'Barra superior: pestañas "Todos / Pendiente / Cubierto / Sin cubrir", "Mis turnos" (filtra tus relevos), "¿Quién puede cubrir?" (simulador), "Limpiar filtros", "Exportar CSV" (Excel/Sheets), "Parte WhatsApp" (resumen Hoy/Semana/Filtros con botón "Copiar parte") y "Gráficas y reporte PDF".',
      'Alertas superiores: si hay pendientes para Hoy o Mañana aparece "Asignar"; si hay empalmes aparece "Corregir cruce".',
      'Botones por fila: "Sugerir relevo" (cuando falta asignar), botones rápidos "→ Cubierto / → Pendiente / → Sin cubrir" para cambiar estado en 1 clic.',
      'Iconos a la derecha de cada fila: el Ojo ("Ver ficha" completa con historial de auditoría y botón "Copiar aviso para chat"), el Lápiz ("Editar") y la Papelera ("Eliminar").',
    ],
    preguntasIds: ['botones-bitacora-fila', 'parte-whatsapp-chat', 'mis-turnos-vista', 'alertas-hoy-manana'],
    icono: <FileText className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'parrilla',
    targetId: 'tour-vista-parrilla',
    vista: 'parrilla',
    etiqueta: 'Paso 4 · Parrilla Semanal',
    titulo: '12 programas en vivo, parejas y botones de semana',
    descripcion:
      'Muestra de lunes a sábado las franjas completas (sin espacios vacíos) con los 12 programas y los 34 presentadores activos trabajando al aire.',
    detalles: [
      'Botones de cabecera: "¿Quién puede cubrir?" abre el simulador sin salir de la parrilla, y "< Anterior", "Hoy" y "Siguiente >" navegan entre semanas.',
      'Tarjetas blancas ("Al aire" o "En pareja"): muestran al titular o a la pareja habitual (incluyendo rotaciones Lun/Mié/Vie y Mar/Jue). Al hacer clic se abre el formulario prellenado.',
      'Tarjetas con estado: Verde/oscura ("Cubierto" — en dúos dice "En pareja con..."), Ámbar ("Pendiente" — dice "Busca pareja para...") y Roja ("Sin cubrir"); al hacer clic se editan directo.',
    ],
    preguntasIds: ['programas-en-pareja', 'que-es-parrilla', 'colores-parrilla'],
    icono: <CalendarDays className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'equipo',
    targetId: 'tour-vista-equipo',
    vista: 'equipo',
    etiqueta: 'Paso 5 · Equipo y Catálogo',
    titulo: 'Contadores 3/3 y catálogo de Presentadores y Programas',
    descripcion:
      'Controla la regla de descanso (máximo 3 relevos por semana) y el catálogo completo de 34 presentadores con su número de identificación y 12 programas.',
    detalles: [
      'Subpestaña "Contadores del Equipo": buscador por nombre o ID, botones "Todos", "Disponibles" y "En descanso (3/3)", selector de orden ("Más relevos", "Más horas", "A–Z") y columna con el programa o pareja de cada presentador.',
      'Subpestaña "Administrar Presentadores": muestra el número de identificación de 10 dígitos de cada integrante, formulario para agregar o editar y botones Lápiz y Papelera.',
      'Subpestaña "Administrar Programas": permite crear, editar o quitar programas configurando horario, días, titular principal, segundo titular (en pareja) y equipo alterno Mar/Jue.',
    ],
    preguntasIds: ['administrar-equipo-programas', 'regla-3-descanso'],
    icono: <Users className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'resumen',
    targetId: 'tour-vista-resumen',
    vista: 'resumen',
    etiqueta: 'Paso 6 · Gráficas, PDF y RR. HH.',
    titulo: 'Botones de periodo, alcance PDF y soportes RR. HH.',
    descripcion:
      'Genera informes estadísticos generales o por presentador específico listos para coordinación y para el área de Recursos Humanos.',
    detalles: [
      'Botones "Diario / Semanal / Mensual / Anual" y selector de fecha/mes/año: actualizan al instante las métricas y gráficas, con opción de generar PDF "General (todos)" o de un "Presentador específico".',
      'Botones de exportación arriba a la derecha: "Exportar CSV" (abre en Excel/Sheets), "Imprimir", "Descargar PDF" (reporte operativo con gráficas) y "PDF RR. HH." (consolidado general y detalles de ausencia).',
      'Botones de filtro en RR. HH.: "Todos", "Sin soporte", "Pendiente" y "Con soporte".',
    ],
    preguntasIds: ['reporte-pdf-graficas', 'remunerado-rrhh'],
    icono: <BarChart3 className="h-4 w-4 text-[#F04E2A]" />,
  },
  {
    id: 'cabina',
    targetId: 'tour-cabina-acciones',
    vista: 'bitacora',
    etiqueta: 'Paso 7 · Botones de Cabina y Respaldo',
    titulo: 'Tema oscuro, Tour, Copia de seguridad, Reinicio y Sesión',
    descripcion:
      'En la franja superior derecha tienes los botones de control general de cabina y tu cuenta en la nube.',
    detalles: [
      'Botón "Modo cabina oscuro" / "Modo claro": adapta toda la interfaz a un tema oscuro de estudio o vuelve al modo claro.',
      'Botón "Tour y dudas": vuelve a abrir esta guía interactiva o el buscador de preguntas en cualquier momento.',
      'Botón "Copia de seguridad": abre la ventana con "Descargar respaldo (.json)", "Seleccionar archivo .json" para restaurar, "Borrar todos los relevos (empezar de cero)" y "Restaurar datos de ejemplo".',
      'Botones "Empezar de cero" (limpia solo los relevos conservando los 34 presentadores y 12 programas) y "Cerrar sesión" (cierra tu sesión de Google de forma segura).',
    ],
    preguntasIds: ['cabina-tema-backup', 'buscador-quien-cubre'],
    icono: <ShieldCheck className="h-4 w-4 text-[#F04E2A]" />,
  },
];

/** Normaliza acentos y mayúsculas para mejorar las coincidencias en el buscador de dudas */
function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/** Propiedades del modal de bienvenida, tour paso a paso y centro de preguntas */
interface TourGuiadoModalProps {
  modo: ModoTour;
  nombreUsuario: string;
  onCambiarVista: (vista: VistaTour) => void;
  onAceptarTour: () => void;
  onRechazarTour: () => void;
  onFinalizarTour: () => void;
}

/** Coordenadas en píxeles del recuadro iluminado (spotlight) sobre la interfaz */
interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Guía interactiva con pantalla de bienvenida, recorrido de 7 pasos con foco visual
 * y buscador de dudas frecuentes para coordinadores nuevos o habituales.
 */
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

  // Preguntas frecuentes contextuales asociadas al paso actual
  const preguntasDelPaso = useMemo(() => {
    if (!pasoActual) return [];
    return PREGUNTAS_FRECUENTES.filter((q) =>
      pasoActual.preguntasIds.includes(q.id)
    );
  }, [pasoActual]);

  // Motor de búsqueda ponderada por frase exacta, palabras clave y términos individuales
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
                    { texto: 'Programas en pareja', q: 'pareja' },
                    { texto: '¿Qué es la parrilla?', q: 'parrilla' },
                    { texto: 'Parte WhatsApp', q: 'parte whatsapp' },
                    { texto: 'Soporte y nómina RR. HH.', q: 'remunerado' },
                    { texto: 'Regla 3/3 descanso', q: 'descanso' },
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
