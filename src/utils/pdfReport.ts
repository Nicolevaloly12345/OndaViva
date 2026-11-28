import { jsPDF } from 'jspdf';
import {
  EstadisticaPresentador,
  MotivoPersonalizado,
  PeriodoReporte,
  Presentador,
  Relevo,
} from '../types/bitacora';
import {
  calcularDuracionHoras,
  formatearFechaCorta,
  formatearHoras,
  formatearRangoHorario,
  toISODateLocal,
} from './dateUtils';
import {
  obtenerCodigoMotivo,
  obtenerEstadoSoporte,
  obtenerNumeroIdentificacionPresentador,
  ordenarRelevosCronologico,
  ResumenNominaPresentador,
} from './relevoLogic';

/** Barra apilada por periodo o día usada en el gráfico del reporte PDF */
export interface DesgloseBarraReporte {
  etiqueta: string;
  cubiertos: number;
  pendientes: number;
  sinCubrir: number;
  total: number;
}

/** Totales operativos y de soporte documental consolidados para un periodo */
export interface ResumenOperativoPeriodo {
  total: number;
  cubiertos: number;
  pendientes: number;
  sinCubrir: number;
  horasTotales: number;
  remunerados: number;
  noRemunerados: number;
  pendientesSoporte: number;
  horasRemuneradas: number;
  horasNoRemuneradas: number;
  horasPendientesSoporte: number;
}

/** Datos requeridos para generar el informe operativo general o individual en PDF */
export interface DatosReportePeriodoPDF {
  periodoTipo: PeriodoReporte;
  periodoTitulo: string;
  archivoSlug: string;
  coordinadoraNombre: string;
  resumen: ResumenOperativoPeriodo;
  tituloDesglose: string;
  desgloseGrafica: DesgloseBarraReporte[];
  resumenPresentadores: EstadisticaPresentador[];
  resumenNomina: ResumenNominaPresentador[];
  programasSinResolver: Relevo[];
  relevosPeriodo: Relevo[];
  presentadores?: Presentador[];
  presentadorFiltro?: Presentador | null;
  motivosPersonalizados?: MotivoPersonalizado[];
}

/** Datos requeridos para generar el informe exclusivo de Recursos Humanos en PDF */
export interface DatosReporteRRHHPDF {
  periodoTipo: PeriodoReporte;
  periodoTitulo: string;
  archivoSlug: string;
  coordinadoraNombre: string;
  resumen: ResumenOperativoPeriodo;
  resumenNomina: ResumenNominaPresentador[];
  relevosPeriodo: Relevo[];
  presentadores?: Presentador[];
  presentadorFiltro?: Presentador | null;
  motivosPersonalizados?: MotivoPersonalizado[];
}

/** Etiqueta legible para el tipo de periodo mostrado en portadas y títulos */
const ETIQUETA_PERIODO: Record<PeriodoReporte, string> = {
  diario: 'Diario',
  semanal: 'Semanal',
  mensual: 'Mensual',
  anual: 'Anual',
};

/** Segmento de color para barras proporcionales horizontales */
interface SegmentoBarra {
  etiqueta: string;
  valor: number;
  detalle?: string;
  color: readonly [number, number, number];
}

/** Normaliza guiones y comillas tipográficas para compatibilidad con la fuente Helvetica de jsPDF */
function limpiarTextoPDF(texto: string): string {
  return String(texto || '')
    .replace(/[–—]/g, '-')
    .replace(/[«»]/g, '"')
    .trim();
}

/** Convierte un nombre en un sufijo seguro para nombres de archivo PDF */
function slugificarNombre(nombre: string): string {
  return limpiarTextoPDF(nombre)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

/**
 * Dibuja una tarjeta compacta con barra proporcional horizontal y leyenda de segmentos.
 */
function dibujarTarjetaBarraProporcional(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  titulo: string,
  subtituloDerecha: string,
  segmentos: SegmentoBarra[]
): number {
  const cardH = 26;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(x, y, width, cardH, 1.8, 1.8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(limpiarTextoPDF(titulo), x + 3.5, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(limpiarTextoPDF(subtituloDerecha), x + width - 3.5, y + 5.5, {
    align: 'right',
  });

  const barX = x + 3.5;
  const barY = y + 8.8;
  const barW = width - 7;
  const barH = 4.6;
  const total = segmentos.reduce((acc, s) => acc + s.valor, 0);

  doc.setFillColor(226, 232, 240);
  doc.roundedRect(barX, barY, barW, barH, 1, 1, 'F');

  if (total > 0) {
    let curX = barX;
    segmentos.forEach((seg, idx) => {
      if (seg.valor <= 0) return;
      const segW =
        idx === segmentos.length - 1
          ? Math.max(1.2, barX + barW - curX)
          : (seg.valor / total) * barW;
      doc.setFillColor(seg.color[0], seg.color[1], seg.color[2]);
      doc.rect(curX, barY, segW, barH, 'F');
      curX += segW;
    });
  }

  // Leyenda en columnas debajo de la barra
  const colW = barW / segmentos.length;
  segmentos.forEach((seg, idx) => {
    const lx = barX + idx * colW;
    const ly = y + 18.2;
    const pct = total > 0 ? Math.round((seg.valor / total) * 100) : 0;

    doc.setFillColor(seg.color[0], seg.color[1], seg.color[2]);
    doc.roundedRect(lx, ly - 2.3, 2.5, 2.5, 0.4, 0.4, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(15, 23, 42);
    doc.text(
      limpiarTextoPDF(`${seg.etiqueta}: ${seg.valor} (${pct}%)`),
      lx + 3.6,
      ly
    );

    if (seg.detalle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(100, 116, 139);
      doc.text(limpiarTextoPDF(seg.detalle), lx + 3.6, ly + 3.8);
    }
  });

  return cardH;
}

/**
 * Agrupa los relevos por código y motivo de ausencia para graficarlos en ambos PDF.
 */
function agruparMotivosParaGrafica(
  relevos: Relevo[],
  motivosPersonalizados: MotivoPersonalizado[] = []
) {
  const mapa = new Map<
    string,
    { codigo: string; motivo: string; cantidad: number; horas: number }
  >();

  for (const r of relevos) {
    const codigo = obtenerCodigoMotivo(r.motivo, motivosPersonalizados, r.motivoCodigo);
    const key = `${codigo}|${r.motivo}`;
    const dur = calcularDuracionHoras(r.horaInicio, r.horaFin);
    const actual = mapa.get(key) || {
      codigo,
      motivo: r.motivo,
      cantidad: 0,
      horas: 0,
    };
    actual.cantidad += 1;
    actual.horas = Math.round((actual.horas + dur) * 100) / 100;
    mapa.set(key, actual);
  }

  return Array.from(mapa.values()).sort((a, b) => {
    if (b.cantidad !== a.cantidad) return b.cantidad - a.cantidad;
    return b.horas - a.horas;
  });
}

/**
 * Dibuja la gráfica de barras horizontales de motivos de ausencia registrados.
 */
function dibujarGraficaMotivosPDF(
  doc: jsPDF,
  margin: number,
  contentWidth: number,
  yInicial: number,
  titulo: string,
  relevos: Relevo[],
  motivosPersonalizados: MotivoPersonalizado[],
  asegurarEspacio: (alturaNecesaria: number) => void,
  getY: () => number,
  setY: (nuevoY: number) => void
): void {
  const motivos = agruparMotivosParaGrafica(relevos, motivosPersonalizados);
  if (motivos.length === 0) return;

  setY(yInicial);
  asegurarEspacio(22);

  let y = getY();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(limpiarTextoPDF(titulo), margin, y);
  y += 4.5;

  const maxCant = Math.max(1, ...motivos.map((m) => m.cantidad));
  const labelW = 64;
  const barX = margin + labelW + 3;
  const barMaxW = contentWidth - labelW - 34;

  motivos.forEach((m, idx) => {
    setY(y);
    asegurarEspacio(7.5);
    y = getY();

    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(margin, y - 0.5, contentWidth, 6.2, 0.8, 0.8, 'F');
    }

    // Código corto destacado
    doc.setFillColor(255, 237, 213);
    doc.roundedRect(margin + 1.5, y + 0.6, 13.5, 4, 0.8, 0.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(194, 65, 12);
    doc.text(limpiarTextoPDF(m.codigo).slice(0, 7), margin + 8.25, y + 3.4, {
      align: 'center',
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(15, 23, 42);
    doc.text(limpiarTextoPDF(m.motivo).slice(0, 27), margin + 17, y + 3.6);

    // Pista de barra y barra proporcional
    doc.setFillColor(226, 232, 240);
    doc.roundedRect(barX, y + 0.8, barMaxW, 3.8, 0.9, 0.9, 'F');

    const bw = Math.max(3.5, (m.cantidad / maxCant) * barMaxW);
    if (idx === 0) doc.setFillColor(240, 78, 42);
    else doc.setFillColor(15, 23, 42);
    doc.roundedRect(barX, y + 0.8, bw, 3.8, 0.9, 0.9, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${m.cantidad} (${formatearHoras(m.horas)})`,
      margin + contentWidth - 2,
      y + 3.6,
      { align: 'right' }
    );

    y += 6.8;
  });

  setY(y + 3);
}

/**
 * Dibuja una gráfica de barras apiladas horizontales por presentador según la tabla de soportes.
 */
function dibujarGraficaBarrasSoportePresentadores(
  doc: jsPDF,
  margin: number,
  contentWidth: number,
  titulo: string,
  filas: ResumenNominaPresentador[],
  asegurarEspacio: (alturaNecesaria: number) => void,
  getY: () => number,
  setY: (nuevoY: number) => void
): void {
  if (filas.length === 0) return;

  asegurarEspacio(24);
  let y = getY();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(limpiarTextoPDF(titulo), margin, y);

  // Leyenda superior derecha
  const legendItems: { label: string; color: readonly [number, number, number] }[] = [
    { label: 'Con soporte', color: [5, 150, 105] },
    { label: 'Sin soporte', color: [220, 38, 38] },
    { label: 'Pendiente', color: [217, 119, 6] },
  ];
  let lx = margin + contentWidth;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  for (let i = legendItems.length - 1; i >= 0; i--) {
    const item = legendItems[i];
    const tw = doc.getTextWidth(item.label);
    lx -= tw;
    doc.setTextColor(71, 85, 105);
    doc.text(item.label, lx, y);
    lx -= 3.8;
    doc.setFillColor(item.color[0], item.color[1], item.color[2]);
    doc.roundedRect(lx, y - 2.4, 2.6, 2.6, 0.4, 0.4, 'F');
    lx -= 4.5;
  }

  y += 5;

  const maxAus = Math.max(1, ...filas.map((f) => f.totalAusencias));
  const nameW = 46;
  const barX = margin + nameW + 3;
  const barMaxW = contentWidth - nameW - 36;

  filas.forEach((row, idx) => {
    setY(y);
    asegurarEspacio(7.2);
    y = getY();

    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(margin, y - 0.5, contentWidth, 6, 0.8, 0.8, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(limpiarTextoPDF(row.titularNombre).slice(0, 24), margin + 1.5, y + 3.5);

    doc.setFillColor(226, 232, 240);
    doc.roundedRect(barX, y + 0.7, barMaxW, 3.8, 0.8, 0.8, 'F');

    const totalW = Math.max(3, (row.totalAusencias / maxAus) * barMaxW);
    let curX = barX;
    const wSi =
      row.totalAusencias > 0 ? (row.ausenciasRemuneradas / row.totalAusencias) * totalW : 0;
    const wNo =
      row.totalAusencias > 0 ? (row.ausenciasNoRemuneradas / row.totalAusencias) * totalW : 0;
    const wPen =
      row.totalAusencias > 0
        ? (row.ausenciasPendientesSoporte / row.totalAusencias) * totalW
        : 0;

    if (wSi > 0) {
      doc.setFillColor(5, 150, 105);
      doc.rect(curX, y + 0.7, wSi, 3.8, 'F');
      curX += wSi;
    }
    if (wNo > 0) {
      doc.setFillColor(220, 38, 38);
      doc.rect(curX, y + 0.7, wNo, 3.8, 'F');
      curX += wNo;
    }
    if (wPen > 0) {
      doc.setFillColor(217, 119, 6);
      doc.rect(curX, y + 0.7, wPen, 3.8, 'F');
    }

    const totalHoras =
      Math.round(
        (row.horasRemuneradas + row.horasNoRemuneradas + row.horasPendientesSoporte) * 100
      ) / 100;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${row.totalAusencias} aus. (${formatearHoras(totalHoras)})`,
      margin + contentWidth - 1.5,
      y + 3.5,
      { align: 'right' }
    );

    y += 6.6;
  });

  setY(y + 4);
}

/**
 * Genera y descarga el reporte operativo general o de un presentador específico en PDF.
 */
export function descargarReportePeriodoPDF(datos: DatosReportePeriodoPDF): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Crea un salto de página automático si la siguiente sección no cabe en el espacio restante
  const asegurarEspacio = (alturaNecesaria: number) => {
    if (y + alturaNecesaria > pageHeight - 16) {
      doc.addPage();
      y = margin;
    }
  };

  const filtro = datos.presentadorFiltro || null;
  const bannerH = filtro ? 32 : 27;

  // --- Encabezado institucional Onda Viva ---
  doc.setFillColor(11, 17, 32);
  doc.roundedRect(margin, y, contentWidth, bannerH, 2, 2, 'F');

  doc.setFillColor(240, 78, 42);
  doc.rect(margin, y + bannerH - 2, contentWidth, 2, 'F');

  doc.setTextColor(251, 146, 60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ONDA VIVA  |  EMISORA DIGITAL JUVENIL', margin + 5, y + 7);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14.5);
  doc.text(
    limpiarTextoPDF(
      `Informe ${ETIQUETA_PERIODO[datos.periodoTipo]} de Relevos - ${datos.periodoTitulo}`
    ).slice(0, 62),
    margin + 5,
    y + 14.5
  );

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    limpiarTextoPDF(
      `Coordinador/a: ${datos.coordinadoraNombre}   |   Emitido: ${formatearFechaCorta(
        toISODateLocal(new Date())
      )}`
    ),
    margin + 5,
    y + 20.8
  );

  if (filtro) {
    const idFiltro = obtenerNumeroIdentificacionPresentador(
      filtro.id,
      datos.presentadores,
      filtro.nombre
    );
    doc.setTextColor(253, 186, 116);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(
      limpiarTextoPDF(`Informe individual: ${filtro.nombre} (ID: ${idFiltro})`),
      margin + 5,
      y + 26.5
    );
  }

  y += bannerH + 6;

  // --- Bloque 1: KPIs operativos ---
  const kpiW = (contentWidth - 12) / 5;
  const kpis = [
    { label: 'Total relevos', val: String(datos.resumen.total), color: [15, 23, 42] as const },
    { label: 'Cubiertos', val: String(datos.resumen.cubiertos), color: [4, 120, 87] as const },
    { label: 'Pendientes', val: String(datos.resumen.pendientes), color: [180, 83, 9] as const },
    { label: 'Sin cubrir', val: String(datos.resumen.sinCubrir), color: [234, 88, 12] as const },
    {
      label: 'Horas cubiertas',
      val: formatearHoras(datos.resumen.horasTotales),
      color: [15, 23, 42] as const,
    },
  ];

  kpis.forEach((k, i) => {
    const x = margin + i * (kpiW + 3);
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, y, kpiW, 18, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 3, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(k.color[0], k.color[1], k.color[2]);
    doc.text(k.val, x + 3, y + 14);
  });

  y += 22;

  // --- Sub-banda de soporte documental registrado por coordinación ---
  const thirdW = (contentWidth - 6) / 3;
  doc.setDrawColor(167, 243, 208);
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(margin, y, thirdW, 14, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(6, 95, 70);
  doc.text(
    `Presenta soporte: ${datos.resumen.remunerados} (${formatearHoras(
      datos.resumen.horasRemuneradas
    )})`,
    margin + 2.5,
    y + 5.8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.7);
  doc.text('Soporte entregado y registrado.', margin + 2.5, y + 11);

  doc.setDrawColor(254, 202, 202);
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(margin + thirdW + 3, y, thirdW, 14, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(153, 27, 27);
  doc.text(
    `No presenta soporte: ${datos.resumen.noRemunerados} (${formatearHoras(
      datos.resumen.horasNoRemuneradas
    )})`,
    margin + thirdW + 5.5,
    y + 5.8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.7);
  doc.text('Ausencia sin documentación adjunta.', margin + thirdW + 5.5, y + 11);

  doc.setDrawColor(253, 230, 138);
  doc.setFillColor(255, 251, 235);
  doc.roundedRect(margin + (thirdW + 3) * 2, y, thirdW, 14, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(180, 83, 9);
  doc.text(
    `Pendiente soporte: ${datos.resumen.pendientesSoporte} (${formatearHoras(
      datos.resumen.horasPendientesSoporte
    )})`,
    margin + (thirdW + 3) * 2 + 2.5,
    y + 5.8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.7);
  doc.text('Documentación por entregar.', margin + (thirdW + 3) * 2 + 2.5, y + 11);

  y += 18;

  // --- Bloque 1b: Gráficas comparativas de Cobertura y Soportes ---
  if (datos.resumen.total > 0) {
    asegurarEspacio(30);
    const halfW = (contentWidth - 4) / 2;
    dibujarTarjetaBarraProporcional(
      doc,
      margin,
      y,
      halfW,
      'Estado de cobertura',
      `${datos.resumen.total} turno(s)`,
      [
        {
          etiqueta: 'Cubiertos',
          valor: datos.resumen.cubiertos,
          detalle: formatearHoras(datos.resumen.horasTotales),
          color: [5, 150, 105],
        },
        {
          etiqueta: 'Pend.',
          valor: datos.resumen.pendientes,
          color: [245, 158, 11],
        },
        {
          etiqueta: 'Sin cubrir',
          valor: datos.resumen.sinCubrir,
          color: [234, 88, 12],
        },
      ]
    );
    dibujarTarjetaBarraProporcional(
      doc,
      margin + halfW + 4,
      y,
      halfW,
      'Soporte documental',
      `${datos.resumen.total} registro(s)`,
      [
        {
          etiqueta: 'Sí',
          valor: datos.resumen.remunerados,
          detalle: formatearHoras(datos.resumen.horasRemuneradas),
          color: [5, 150, 105],
        },
        {
          etiqueta: 'No',
          valor: datos.resumen.noRemunerados,
          detalle: formatearHoras(datos.resumen.horasNoRemuneradas),
          color: [220, 38, 38],
        },
        {
          etiqueta: 'Pend.',
          valor: datos.resumen.pendientesSoporte,
          detalle: formatearHoras(datos.resumen.horasPendientesSoporte),
          color: [217, 119, 6],
        },
      ]
    );
    y += 31;
  }

  // --- Bloque 2: Gráfica de barras del desglose del periodo ---
  if (datos.desgloseGrafica.length > 0 && datos.resumen.total > 0) {
    asegurarEspacio(48);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(15, 23, 42);
    doc.text(limpiarTextoPDF(datos.tituloDesglose), margin, y);

    // Leyenda derecha
    const legendItems: { label: string; color: readonly [number, number, number] }[] = [
      { label: 'Cubiertos', color: [15, 23, 42] },
      { label: 'Pendientes', color: [251, 191, 36] },
      { label: 'Sin cubrir', color: [234, 88, 12] },
    ];
    let lx = margin + contentWidth;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    for (let i = legendItems.length - 1; i >= 0; i--) {
      const item = legendItems[i];
      lx -= doc.getTextWidth(item.label);
      doc.setTextColor(71, 85, 105);
      doc.text(item.label, lx, y);
      lx -= 3.6;
      doc.setFillColor(item.color[0], item.color[1], item.color[2]);
      doc.roundedRect(lx, y - 2.3, 2.5, 2.5, 0.4, 0.4, 'F');
      lx -= 4.5;
    }

    y += 4;

    const maxBar = Math.max(1, ...datos.desgloseGrafica.map((s) => s.total));
    const chartH = 26;
    const count = datos.desgloseGrafica.length;
    const step = (contentWidth - 8) / count;
    const bw = Math.min(12, Math.max(5, step * 0.55));

    // Líneas guía horizontales
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + chartH * 0.35, margin + contentWidth, y + chartH * 0.35);
    doc.line(margin, y + chartH * 0.68, margin + contentWidth, y + chartH * 0.68);
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y + chartH, margin + contentWidth, y + chartH);

    datos.desgloseGrafica.forEach((item, idx) => {
      const bx = margin + 4 + idx * step + (step - bw) / 2;
      const hTotal = (item.total / maxBar) * (chartH - 5);
      const hCub = item.total > 0 ? (item.cubiertos / item.total) * hTotal : 0;
      const hPen = item.total > 0 ? (item.pendientes / item.total) * hTotal : 0;
      const hSin = item.total > 0 ? (item.sinCubrir / item.total) * hTotal : 0;

      let curY = y + chartH;
      if (hCub > 0) {
        curY -= hCub;
        doc.setFillColor(15, 23, 42);
        doc.rect(bx, curY, bw, hCub, 'F');
      }
      if (hPen > 0) {
        curY -= hPen;
        doc.setFillColor(251, 191, 36);
        doc.rect(bx, curY, bw, hPen, 'F');
      }
      if (hSin > 0) {
        curY -= hSin;
        doc.setFillColor(234, 88, 12);
        doc.rect(bx, curY, bw, hSin, 'F');
      }

      if (item.total > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(15, 23, 42);
        doc.text(String(item.total), bx + bw / 2, curY - 1.2, { align: 'center' });
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(count > 8 ? 6.2 : 7);
      doc.setTextColor(100, 116, 139);
      doc.text(
        limpiarTextoPDF(item.etiqueta).slice(0, count > 8 ? 7 : 14),
        bx + bw / 2,
        y + chartH + 4.3,
        { align: 'center' }
      );
    });

    y += chartH + 10;
  }

  // --- Bloque 2b: Top presentadores con más horas cubiertas ---
  const topHoras = datos.resumenPresentadores
    .filter((p) => p.horasCubiertas > 0)
    .slice(0, 6);
  if (topHoras.length > 0) {
    asegurarEspacio(topHoras.length * 7 + 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(15, 23, 42);
    doc.text('Presentadores con más horas cubiertas', margin, y);
    y += 5;

    const maxH = Math.max(1, ...topHoras.map((p) => p.horasCubiertas));
    topHoras.forEach((item, idx) => {
      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(margin, y - 0.5, contentWidth, 5.8, 0.8, 0.8, 'F');
      }
      const barMaxW = 86;
      const bw = Math.max(4, (item.horasCubiertas / maxH) * barMaxW);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(item.presentador.nombre).slice(0, 26), margin + 1.5, y + 3.5);

      doc.setFillColor(226, 232, 240);
      doc.roundedRect(margin + 52, y + 0.5, barMaxW, 4, 1, 1, 'F');
      doc.setFillColor(240, 78, 42);
      doc.roundedRect(margin + 52, y + 0.5, bw, 4, 1, 1, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(
        `${formatearHoras(item.horasCubiertas)} (${item.relevosHechos} rel.)`,
        margin + contentWidth - 1.5,
        y + 3.5,
        { align: 'right' }
      );
      y += 6.5;
    });
    y += 4;
  }

  // --- Bloque 2c: Gráfica de motivos de ausencia ---
  dibujarGraficaMotivosPDF(
    doc,
    margin,
    contentWidth,
    y,
    'Gráfica: Motivos de ausencia registrados',
    datos.relevosPeriodo,
    datos.motivosPersonalizados || [],
    asegurarEspacio,
    () => y,
    (nuevoY) => {
      y = nuevoY;
    }
  );

  // --- Bloque 3: Tabla de horas cubiertas y relevos por presentador ---
  asegurarEspacio(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Horas cubiertas y relevos por presentador', margin, y);
  y += 4;

  if (datos.resumenPresentadores.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Sin movimientos registrados en este periodo.', margin, y + 4);
    y += 10;
  } else {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Presentador', margin + 2, y + 4.8);
    doc.text('Relevos hechos', margin + 104, y + 4.8, { align: 'right' });
    doc.text('Horas cubiertas', margin + 144, y + 4.8, { align: 'right' });
    doc.text('Veces relevado', margin + contentWidth - 2, y + 4.8, { align: 'right' });
    y += 7;

    datos.resumenPresentadores.forEach((st, idx) => {
      asegurarEspacio(7);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 6.5, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(st.presentador.nombre), margin + 2, y + 4.5);
      doc.text(String(st.relevosHechos), margin + 104, y + 4.5, { align: 'right' });
      doc.text(formatearHoras(st.horasCubiertas), margin + 144, y + 4.5, { align: 'right' });
      doc.text(String(st.vecesRelevado), margin + contentWidth - 2, y + 4.5, {
        align: 'right',
      });

      y += 6.5;
    });
    y += 6;
  }

  // --- Bloque 4: Consolidado de ausencias y soportes por presentador ---
  asegurarEspacio(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Consolidado de ausencias y soportes por presentador', margin, y);
  y += 4;

  if (datos.resumenNomina.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Sin novedades de ausencia en este periodo.', margin, y + 4);
    y += 10;
  } else {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    doc.text('Presentador titular', margin + 2, y + 4.8);
    doc.text('Número de aus.', margin + 88, y + 4.8, { align: 'right' });
    doc.text('Con soporte', margin + 122, y + 4.8, { align: 'right' });
    doc.text('Sin soporte', margin + 152, y + 4.8, { align: 'right' });
    doc.text('Pendiente', margin + contentWidth - 2, y + 4.8, { align: 'right' });
    y += 7;

    datos.resumenNomina.forEach((row, idx) => {
      asegurarEspacio(7);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 6.5, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(row.titularNombre), margin + 2, y + 4.5);
      doc.text(String(row.totalAusencias), margin + 88, y + 4.5, { align: 'right' });
      doc.setTextColor(4, 120, 87);
      doc.text(
        `${row.ausenciasRemuneradas} (${formatearHoras(row.horasRemuneradas)})`,
        margin + 122,
        y + 4.5,
        { align: 'right' }
      );
      doc.setTextColor(185, 28, 28);
      doc.text(
        `${row.ausenciasNoRemuneradas} (${formatearHoras(row.horasNoRemuneradas)})`,
        margin + 152,
        y + 4.5,
        { align: 'right' }
      );
      doc.setTextColor(180, 83, 9);
      doc.text(
        `${row.ausenciasPendientesSoporte} (${formatearHoras(row.horasPendientesSoporte)})`,
        margin + contentWidth - 2,
        y + 4.5,
        { align: 'right' }
      );
      y += 6.5;
    });
    y += 6;

    // Gráfica apilada que acompaña la tabla de Consolidado de ausencias y soportes
    if (datos.resumenNomina.length > 1 || (datos.resumenNomina[0]?.totalAusencias ?? 0) > 0) {
      dibujarGraficaBarrasSoportePresentadores(
        doc,
        margin,
        contentWidth,
        'Gráfica: Ausencias y soportes por presentador',
        datos.resumenNomina.slice(0, 12),
        asegurarEspacio,
        () => y,
        (nuevoY) => {
          y = nuevoY;
        }
      );
    }
  }

  const programasSinResolverOrdenados = ordenarRelevosCronologico(datos.programasSinResolver);
  const relevosDetalleOrdenados = ordenarRelevosCronologico(datos.relevosPeriodo);

  // --- Bloque 5: Programas pendientes o sin cubrir ---
  asegurarEspacio(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Programas pendientes o sin cubrir', margin, y);
  y += 5;

  if (programasSinResolverOrdenados.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(4, 120, 87);
    doc.text('Todos los programas registrados en este periodo quedaron cubiertos.', margin, y + 2);
    y += 8;
  } else {
    programasSinResolverOrdenados.forEach((r) => {
      asegurarEspacio(7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      const linea = limpiarTextoPDF(
        `- ${r.programaNombre} | ${formatearFechaCorta(r.fecha)} (${formatearRangoHorario(
          r.horaInicio,
          r.horaFin
        )}) | Titular: ${r.titularNombre} | ${r.estado}`
      );
      doc.text(linea.slice(0, 105), margin + 1, y + 3);
      y += 6;
    });
    y += 4;
  }

  // --- Bloque 6: Detalle cronológico de relevos ---
  asegurarEspacio(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    limpiarTextoPDF(`Detalle cronológico de relevos (${datos.relevosPeriodo.length})`),
    margin,
    y
  );
  y += 4;

  if (relevosDetalleOrdenados.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Sin registros en este periodo.', margin, y + 4);
  } else {
    const dibujarCabeceraDetalle = () => {
      doc.setFillColor(15, 23, 42);
      doc.rect(margin, y, contentWidth, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(255, 255, 255);
      doc.text('Fecha', margin + 2, y + 4.8);
      doc.text('Programa', margin + 23, y + 4.8);
      doc.text('Horario', margin + 58, y + 4.8);
      doc.text('Titular', margin + 88, y + 4.8);
      doc.text('Relevo', margin + 116, y + 4.8);
      doc.text('Soporte', margin + 144, y + 4.8);
      doc.text('Estado', margin + 165, y + 4.8);
      y += 7;
    };

    dibujarCabeceraDetalle();

    relevosDetalleOrdenados.forEach((r, idx) => {
      if (y + 8 > pageHeight - 16) {
        doc.addPage();
        y = margin;
        dibujarCabeceraDetalle();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 7, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(15, 23, 42);

      const estadoSoporte = obtenerEstadoSoporte(r);
      const dur =
        r.estado === 'Cubierto'
          ? ` (${formatearHoras(calcularDuracionHoras(r.horaInicio, r.horaFin))})`
          : '';

      doc.text(limpiarTextoPDF(formatearFechaCorta(r.fecha)), margin + 2, y + 4.7);
      doc.text(limpiarTextoPDF(r.programaNombre).slice(0, 19), margin + 23, y + 4.7);
      doc.text(
        limpiarTextoPDF(`${formatearRangoHorario(r.horaInicio, r.horaFin)}${dur}`).slice(0, 17),
        margin + 58,
        y + 4.7
      );
      doc.text(limpiarTextoPDF(r.titularNombre).slice(0, 15), margin + 88, y + 4.7);
      doc.text(
        limpiarTextoPDF(r.relevoNombre || '-').slice(0, 15),
        margin + 116,
        y + 4.7
      );

      if (estadoSoporte === 'Si') doc.setTextColor(4, 120, 87);
      else if (estadoSoporte === 'No') doc.setTextColor(185, 28, 28);
      else doc.setTextColor(180, 83, 9);
      doc.text(
        estadoSoporte === 'Si' ? 'Sí' : estadoSoporte === 'No' ? 'No' : 'Pendiente',
        margin + 144,
        y + 4.7
      );

      doc.setFont('helvetica', 'bold');
      if (r.estado === 'Cubierto') doc.setTextColor(4, 120, 87);
      else if (r.estado === 'Pendiente') doc.setTextColor(180, 83, 9);
      else doc.setTextColor(234, 88, 12);
      doc.text(r.estado, margin + 165, y + 4.7);

      y += 7;
    });
  }

  // Pie de página con numeración
  const totalPaginas = doc.getNumberOfPages();
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Onda Viva - Bitácora de Relevos   |   Página ${p} de ${totalPaginas}`,
      pageWidth / 2,
      pageHeight - 7,
      { align: 'center' }
    );
  }

  const sufijoArchivo = filtro ? `-${slugificarNombre(filtro.nombre)}` : '';
  doc.save(
    `onda-viva-reporte-${datos.periodoTipo}-${datos.archivoSlug}${sufijoArchivo}.pdf`
  );
}

/**
 * Genera y descarga el Informe Exclusivo para Recursos Humanos en PDF (general o de un presentador).
 */
export function descargarReporteRecursosHumanosPDF(datos: DatosReporteRRHHPDF): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Crea un salto de página automático dejando margen inferior para firmas y pie de página
  const asegurarEspacio = (alturaNecesaria: number) => {
    if (y + alturaNecesaria > pageHeight - 18) {
      doc.addPage();
      y = margin;
    }
  };

  const filtro = datos.presentadorFiltro || null;
  const bannerH = filtro ? 26.5 : 21;

  // --- Encabezado RR. HH. ---
  doc.setFillColor(11, 17, 32);
  doc.roundedRect(margin, y, contentWidth, bannerH, 2, 2, 'F');
  doc.setFillColor(240, 78, 42);
  doc.rect(margin, y + bannerH - 2, contentWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('ONDA VIVA  |  INFORME PARA ÁREA DE RECURSOS HUMANOS', margin + 5, y + 8);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    limpiarTextoPDF(
      `Periodo: ${datos.periodoTitulo}   |   Coordinador/a: ${
        datos.coordinadoraNombre
      }   |   Emitido: ${formatearFechaCorta(toISODateLocal(new Date()))}`
    ),
    margin + 5,
    y + 14.5
  );

  if (filtro) {
    const idFiltro = obtenerNumeroIdentificacionPresentador(
      filtro.id,
      datos.presentadores,
      filtro.nombre
    );
    doc.setTextColor(253, 186, 116);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(
      limpiarTextoPDF(`Presentador seleccionado: ${filtro.nombre} (ID: ${idFiltro})`),
      margin + 5,
      y + 20.5
    );
  }

  y += bannerH + 5;

  // --- Gráfica 1: Resumen visual de soportes documentales ---
  if (datos.relevosPeriodo.length > 0) {
    asegurarEspacio(29);
    const horasTotalesAusencias =
      Math.round(
        (datos.resumen.horasRemuneradas +
          datos.resumen.horasNoRemuneradas +
          datos.resumen.horasPendientesSoporte) *
          100
      ) / 100;

    dibujarTarjetaBarraProporcional(
      doc,
      margin,
      y,
      contentWidth,
      'Distribución documental de ausencias',
      `${datos.relevosPeriodo.length} ausencia(s) · ${formatearHoras(horasTotalesAusencias)}`,
      [
        {
          etiqueta: 'Con soporte (Sí)',
          valor: datos.resumen.remunerados,
          detalle: `${formatearHoras(datos.resumen.horasRemuneradas)}`,
          color: [5, 150, 105],
        },
        {
          etiqueta: 'Sin soporte (No)',
          valor: datos.resumen.noRemunerados,
          detalle: `${formatearHoras(datos.resumen.horasNoRemuneradas)}`,
          color: [220, 38, 38],
        },
        {
          etiqueta: 'Pendiente',
          valor: datos.resumen.pendientesSoporte,
          detalle: `${formatearHoras(datos.resumen.horasPendientesSoporte)}`,
          color: [217, 119, 6],
        },
      ]
    );
    y += 31;
  }

  // --- Tabla 1: Consolidado general ---
  asegurarEspacio(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Consolidado general', margin, y);
  y += 4;

  if (datos.resumenNomina.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No se registran ausencias en este periodo.', margin, y + 4);
    y += 10;
  } else {
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(255, 255, 255);
    doc.text('Número de identificación', margin + 2, y + 4.8);
    doc.text('Presentador titular', margin + 35, y + 4.8);
    doc.text('Número de aus.', margin + 100, y + 4.8, { align: 'right' });
    doc.text('Con soporte', margin + 128, y + 4.8, { align: 'right' });
    doc.text('Sin soporte', margin + 155, y + 4.8, { align: 'right' });
    doc.text('Pendiente', margin + contentWidth - 2, y + 4.8, { align: 'right' });
    y += 7;

    datos.resumenNomina.forEach((row, idx) => {
      asegurarEspacio(7);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 6.8, 'F');
      }
      const numIdent = obtenerNumeroIdentificacionPresentador(
        row.titularId,
        datos.presentadores,
        row.titularNombre
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(71, 85, 105);
      doc.text(numIdent, margin + 2, y + 4.6);

      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(row.titularNombre).slice(0, 22), margin + 35, y + 4.6);
      doc.text(String(row.totalAusencias), margin + 100, y + 4.6, { align: 'right' });

      doc.setTextColor(4, 120, 87);
      doc.text(
        `${row.ausenciasRemuneradas} (${formatearHoras(row.horasRemuneradas)})`,
        margin + 128,
        y + 4.6,
        { align: 'right' }
      );

      doc.setTextColor(185, 28, 28);
      doc.text(
        `${row.ausenciasNoRemuneradas} (${formatearHoras(row.horasNoRemuneradas)})`,
        margin + 155,
        y + 4.6,
        { align: 'right' }
      );

      doc.setTextColor(180, 83, 9);
      doc.text(
        `${row.ausenciasPendientesSoporte} (${formatearHoras(row.horasPendientesSoporte)})`,
        margin + contentWidth - 2,
        y + 4.6,
        { align: 'right' }
      );
      y += 6.8;
    });
    y += 7;

    // --- Gráfica 2: Consolidado general en barras apiladas ---
    dibujarGraficaBarrasSoportePresentadores(
      doc,
      margin,
      contentWidth,
      'Gráfica: Consolidado general de soportes por presentador',
      datos.resumenNomina,
      asegurarEspacio,
      () => y,
      (nuevoY) => {
        y = nuevoY;
      }
    );
  }

  // --- Tabla 2: Detalles de ausencia por presentador ---
  const ausenciasOrdenadas = ordenarRelevosCronologico(datos.relevosPeriodo);
  asegurarEspacio(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Detalles de ausencia por presentador', margin, y);
  y += 4;

  if (ausenciasOrdenadas.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No hay ausencias registradas en este periodo.', margin, y + 4);
    y += 10;
  } else {
    const cabeceraDetalle = () => {
      doc.setFillColor(15, 23, 42);
      doc.rect(margin, y, contentWidth, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(255, 255, 255);
      doc.text('Fecha', margin + 1.5, y + 4.8);
      doc.text('Número de identificación', margin + 19, y + 4.8);
      doc.text('Titular ausente', margin + 48, y + 4.8);
      doc.text('Programa', margin + 75, y + 4.8);
      doc.text('Horario (Horas)', margin + 102, y + 4.8);
      doc.text('Motivo', margin + 135, y + 4.8);
      doc.text('Soporte', margin + 165, y + 4.8);
      y += 7;
    };

    cabeceraDetalle();
    ausenciasOrdenadas.forEach((r, idx) => {
      if (y + 8 > pageHeight - 18) {
        doc.addPage();
        y = margin;
        cabeceraDetalle();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 7, 'F');
      }
      const dur = formatearHoras(calcularDuracionHoras(r.horaInicio, r.horaFin));
      const estadoSoporte = obtenerEstadoSoporte(r);
      const textoSoporte =
        estadoSoporte === 'Si'
          ? 'Sí'
          : estadoSoporte === 'No'
          ? 'No'
          : 'Pendiente';
      const numIdent = obtenerNumeroIdentificacionPresentador(
        r.titularId,
        datos.presentadores,
        r.titularNombre
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(formatearFechaCorta(r.fecha)), margin + 1.5, y + 4.7);
      doc.setTextColor(71, 85, 105);
      doc.text(numIdent, margin + 19, y + 4.7);
      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(r.titularNombre).slice(0, 17), margin + 48, y + 4.7);
      doc.text(limpiarTextoPDF(r.programaNombre).slice(0, 17), margin + 75, y + 4.7);
      doc.text(
        limpiarTextoPDF(`${formatearRangoHorario(r.horaInicio, r.horaFin)} (${dur})`).slice(0, 22),
        margin + 102,
        y + 4.7
      );
      doc.text(
        limpiarTextoPDF(
          `${obtenerCodigoMotivo(r.motivo, datos.motivosPersonalizados || [], r.motivoCodigo)} ${r.motivo}`
        ).slice(0, 17),
        margin + 135,
        y + 4.7
      );
      doc.setFont('helvetica', 'bold');
      if (estadoSoporte === 'Si') doc.setTextColor(4, 120, 87);
      else if (estadoSoporte === 'No') doc.setTextColor(185, 28, 28);
      else doc.setTextColor(180, 83, 9);
      doc.text(textoSoporte, margin + 165, y + 4.7);
      y += 7;
    });

    y += 7;

    // --- Gráfica 3: Motivos de ausencia registrados ---
    dibujarGraficaMotivosPDF(
      doc,
      margin,
      contentWidth,
      y,
      'Gráfica: Motivos de ausencia registrados',
      datos.relevosPeriodo,
      datos.motivosPersonalizados || [],
      asegurarEspacio,
      () => y,
      (nuevoY) => {
        y = nuevoY;
      }
    );
  }

  // Espacio para firmas de validación
  asegurarEspacio(26);
  y += 8;
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, y + 8, margin + 75, y + 8);
  doc.line(margin + 105, y + 8, margin + contentWidth, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Coordinación: ${limpiarTextoPDF(datos.coordinadoraNombre)}`, margin, y + 13);
  doc.text('Recibido Área de Recursos Humanos', margin + 105, y + 13);

  // Numera todas las páginas generadas antes de descargar el archivo PDF de RR. HH.
  const totalPaginas = doc.getNumberOfPages();
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Onda Viva - Informe RR. HH.   |   Página ${p} de ${totalPaginas}`,
      pageWidth / 2,
      pageHeight - 7,
      { align: 'center' }
    );
  }

  const sufijoArchivo = filtro ? `-${slugificarNombre(filtro.nombre)}` : '';
  doc.save(
    `onda-viva-rrhh-${datos.periodoTipo}-${datos.archivoSlug}${sufijoArchivo}.pdf`
  );
}
