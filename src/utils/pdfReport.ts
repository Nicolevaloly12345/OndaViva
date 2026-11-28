import { jsPDF } from 'jspdf';
import {
  EstadisticaPresentador,
  PeriodoReporte,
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
  obtenerTipoRemuneracion,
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

/** Totales operativos y de soporte salarial consolidados para un periodo */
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

/** Datos requeridos para generar el informe operativo general en PDF */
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
}

/** Etiqueta legible para el tipo de periodo mostrado en portadas y títulos */
const ETIQUETA_PERIODO: Record<PeriodoReporte, string> = {
  diario: 'Diario',
  semanal: 'Semanal',
  mensual: 'Mensual',
  anual: 'Anual',
};

/** Normaliza guiones y comillas tipográficas para compatibilidad con la fuente Helvetica de jsPDF */
function limpiarTextoPDF(texto: string): string {
  return String(texto || '')
    .replace(/[–—]/g, '-')
    .replace(/[«»]/g, '"')
    .trim();
}

/**
 * Genera y descarga el reporte operativo en PDF (Diario, Semanal, Mensual o Anual).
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

  // --- Encabezado institucional Onda Viva ---
  doc.setFillColor(11, 17, 32);
  doc.roundedRect(margin, y, contentWidth, 27, 2, 2, 'F');

  doc.setFillColor(240, 78, 42);
  doc.rect(margin, y + 25, contentWidth, 2, 'F');

  doc.setTextColor(251, 146, 60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ONDA VIVA  |  EMISORA DIGITAL JUVENIL', margin + 5, y + 7);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(
    limpiarTextoPDF(
      `Informe ${ETIQUETA_PERIODO[datos.periodoTipo]} de Relevos - ${datos.periodoTitulo}`
    ).slice(0, 62),
    margin + 5,
    y + 15
  );

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.text(
    limpiarTextoPDF(
      `Coordinador/a: ${datos.coordinadoraNombre}   |   Emitido: ${formatearFechaCorta(
        toISODateLocal(new Date())
      )}`
    ),
    margin + 5,
    y + 21.5
  );

  y += 33;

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

  // --- Sub-banda Nómina y Soporte (Sí se paga / No se paga / Pendiente) ---
  const thirdW = (contentWidth - 6) / 3;
  doc.setDrawColor(167, 243, 208);
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(margin, y, thirdW, 14, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(6, 95, 70);
  doc.text(
    `Con soporte (Se paga): ${datos.resumen.remunerados} (${formatearHoras(
      datos.resumen.horasRemuneradas
    )})`,
    margin + 2.5,
    y + 5.8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.7);
  doc.text('Pago normal sin descuento.', margin + 2.5, y + 11);

  doc.setDrawColor(254, 202, 202);
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(margin + thirdW + 3, y, thirdW, 14, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(153, 27, 27);
  doc.text(
    `Sin soporte (No paga): ${datos.resumen.noRemunerados} (${formatearHoras(
      datos.resumen.horasNoRemuneradas
    )})`,
    margin + thirdW + 5.5,
    y + 5.8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.7);
  doc.text('Evaluar descuento RR. HH.', margin + thirdW + 5.5, y + 11);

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
  doc.text('Pago pendiente por revisar.', margin + (thirdW + 3) * 2 + 2.5, y + 11);

  y += 20;

  // --- Bloque 2: Gráfica de barras del desglose del periodo ---
  if (datos.desgloseGrafica.length > 0) {
    asegurarEspacio(46);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(limpiarTextoPDF(datos.tituloDesglose), margin, y);
    y += 4;

    const maxBar = Math.max(1, ...datos.desgloseGrafica.map((s) => s.total));
    const chartH = 26;
    const count = datos.desgloseGrafica.length;
    const step = (contentWidth - 8) / count;
    const bw = Math.min(12, Math.max(5, step * 0.55));

    doc.setDrawColor(226, 232, 240);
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
    .slice(0, 5);
  if (topHoras.length > 0) {
    asegurarEspacio(topHoras.length * 7 + 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Presentadores con más horas cubiertas', margin, y);
    y += 5;

    const maxH = Math.max(1, ...topHoras.map((p) => p.horasCubiertas));
    topHoras.forEach((item) => {
      const barMaxW = 88;
      const bw = Math.max(4, (item.horasCubiertas / maxH) * barMaxW);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(item.presentador.nombre), margin, y + 3.5);

      doc.setFillColor(241, 245, 249);
      doc.roundedRect(margin + 50, y, barMaxW, 4.2, 1, 1, 'F');
      doc.setFillColor(240, 78, 42);
      doc.roundedRect(margin + 50, y, bw, 4.2, 1, 1, 'F');

      doc.setFont('helvetica', 'bold');
      doc.text(
        `${formatearHoras(item.horasCubiertas)} (${item.relevosHechos})`,
        margin + 142,
        y + 3.5
      );
      y += 6.5;
    });
    y += 5;
  }

  // --- Bloque 3: Tabla de equidad por presentador ---
  asegurarEspacio(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Horas cubiertas y saldo de equidad por presentador', margin, y);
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
    doc.text('Relevos hechos', margin + 88, y + 4.8, { align: 'right' });
    doc.text('Horas cubiertas', margin + 122, y + 4.8, { align: 'right' });
    doc.text('Veces relevado', margin + 152, y + 4.8, { align: 'right' });
    doc.text('Saldo equidad', margin + contentWidth - 2, y + 4.8, { align: 'right' });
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
      doc.text(String(st.relevosHechos), margin + 88, y + 4.5, { align: 'right' });
      doc.text(formatearHoras(st.horasCubiertas), margin + 122, y + 4.5, { align: 'right' });
      doc.text(String(st.vecesRelevado), margin + 152, y + 4.5, { align: 'right' });

      const saldoStr = st.saldoEquidad > 0 ? `+${st.saldoEquidad}` : String(st.saldoEquidad);
      doc.setFont('helvetica', 'bold');
      if (st.saldoEquidad > 0) doc.setTextColor(4, 120, 87);
      else if (st.saldoEquidad < 0) doc.setTextColor(234, 88, 12);
      else doc.setTextColor(100, 116, 139);
      doc.text(saldoStr, margin + contentWidth - 2, y + 4.5, { align: 'right' });

      y += 6.5;
    });
    y += 6;
  }

  // --- Bloque 4: Resumen Nómina para Recursos Humanos ---
  asegurarEspacio(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Resumen de ausencias para Recursos Humanos (Nómina)', margin, y);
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
    doc.text('Titular ausente', margin + 2, y + 4.8);
    doc.text('Ausencias', margin + 74, y + 4.8, { align: 'right' });
    doc.text('Remun. (Pago normal)', margin + 110, y + 4.8, { align: 'right' });
    doc.text('No remun.', margin + 140, y + 4.8, { align: 'right' });
    doc.text('Acción RR. HH.', margin + contentWidth - 2, y + 4.8, { align: 'right' });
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
      doc.text(String(row.totalAusencias), margin + 74, y + 4.5, { align: 'right' });
      doc.text(
        `${row.ausenciasRemuneradas} (${formatearHoras(row.horasRemuneradas)})`,
        margin + 110,
        y + 4.5,
        { align: 'right' }
      );
      doc.text(
        `${row.ausenciasNoRemuneradas} (${formatearHoras(row.horasNoRemuneradas)})`,
        margin + 140,
        y + 4.5,
        { align: 'right' }
      );
      doc.setFont('helvetica', 'bold');
      if (row.evaluarDescuento) {
        doc.setTextColor(185, 28, 28);
        doc.text('Evaluar descuento', margin + contentWidth - 2, y + 4.5, { align: 'right' });
      } else if (row.ausenciasPendientesSoporte > 0) {
        doc.setTextColor(180, 83, 9);
        doc.text('Pend. soporte', margin + contentWidth - 2, y + 4.5, { align: 'right' });
      } else {
        doc.setTextColor(4, 120, 87);
        doc.text('Pago normal', margin + contentWidth - 2, y + 4.5, { align: 'right' });
      }
      y += 6.5;
    });
    y += 6;
  }

  // --- Bloque 5: Programas pendientes o sin cubrir ---
  asegurarEspacio(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Programas pendientes o sin cubrir', margin, y);
  y += 5;

  if (datos.programasSinResolver.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(4, 120, 87);
    doc.text('Todos los programas registrados en este periodo quedaron cubiertos.', margin, y + 2);
    y += 8;
  } else {
    datos.programasSinResolver.forEach((r) => {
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

  if (datos.relevosPeriodo.length === 0) {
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
      doc.text('Nómina', margin + 144, y + 4.8);
      doc.text('Estado', margin + 165, y + 4.8);
      y += 7;
    };

    dibujarCabeceraDetalle();

    datos.relevosPeriodo.forEach((r, idx) => {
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

      const rem = obtenerTipoRemuneracion(r);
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

      if (rem === 'Remunerado') doc.setTextColor(4, 120, 87);
      else if (rem === 'No remunerado') doc.setTextColor(185, 28, 28);
      else doc.setTextColor(180, 83, 9);
      doc.text(
        rem === 'Remunerado' ? 'Si paga' : rem === 'No remunerado' ? 'No paga' : 'Pendiente',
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

  doc.save(`onda-viva-reporte-${datos.periodoTipo}-${datos.archivoSlug}.pdf`);
}

/**
 * Genera y descarga el Informe Exclusivo para Recursos Humanos (Evaluación de Nómina).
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

  // --- Encabezado RR. HH. ---
  doc.setFillColor(11, 17, 32);
  doc.roundedRect(margin, y, contentWidth, 28, 2, 2, 'F');
  doc.setFillColor(240, 78, 42);
  doc.rect(margin, y + 26, contentWidth, 2, 'F');

  doc.setTextColor(251, 146, 60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ONDA VIVA  |  INFORME PARA ÁREA DE RECURSOS HUMANOS', margin + 5, y + 7);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14.5);
  doc.text(
    limpiarTextoPDF(
      `Evaluación de Ausencias y Descuentos en Nómina (${ETIQUETA_PERIODO[datos.periodoTipo]})`
    ),
    margin + 5,
    y + 15
  );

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
    y + 22
  );

  y += 33;

  // --- Criterio de nómina ---
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentWidth, 14, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('Criterio de evaluación en nómina:', margin + 3.5, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(
    '• Con soporte (Sí): pago normal.  • Sin soporte (No): evaluar descuento.  • Pendiente: soporte por entregar.',
    margin + 3.5,
    y + 10.5
  );

  y += 19;

  // --- 4 KPIs RR. HH. ---
  const personasConDescuento = datos.resumenNomina.filter((r) => r.evaluarDescuento).length;
  const kpiW = (contentWidth - 9) / 4;
  const kpis = [
    {
      label: 'Titulares con novedades',
      val: String(datos.resumenNomina.length),
      color: [15, 23, 42] as const,
    },
    {
      label: 'Remuneradas (Pago normal)',
      val: `${datos.resumen.remunerados} (${formatearHoras(datos.resumen.horasRemuneradas)})`,
      color: [4, 120, 87] as const,
    },
    {
      label: 'No remuneradas (Evaluar)',
      val: `${datos.resumen.noRemunerados} (${formatearHoras(datos.resumen.horasNoRemuneradas)})`,
      color: [185, 28, 28] as const,
    },
    {
      label: 'Personas a evaluar descuento',
      val: String(personasConDescuento),
      color: [234, 88, 12] as const,
    },
  ];

  kpis.forEach((k, i) => {
    const x = margin + i * (kpiW + 3);
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, kpiW, 18, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 3, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(k.color[0], k.color[1], k.color[2]);
    doc.text(k.val, x + 3, y + 14);
  });

  y += 24;

  // --- Tabla 1: Consolidado por Presentador Titular ---
  asegurarEspacio(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Consolidado por presentador titular para nómina', margin, y);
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
    doc.setFontSize(7.3);
    doc.setTextColor(255, 255, 255);
    doc.text('Presentador titular', margin + 2, y + 4.8);
    doc.text('Total aus.', margin + 72, y + 4.8, { align: 'right' });
    doc.text('Remun. (Pago normal)', margin + 106, y + 4.8, { align: 'right' });
    doc.text('No remun. (Descuento)', margin + 142, y + 4.8, { align: 'right' });
    doc.text('Concepto RR. HH.', margin + contentWidth - 2, y + 4.8, { align: 'right' });
    y += 7;

    datos.resumenNomina.forEach((row, idx) => {
      asegurarEspacio(7);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 6.8, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.9);
      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(row.titularNombre), margin + 2, y + 4.6);
      doc.text(String(row.totalAusencias), margin + 72, y + 4.6, { align: 'right' });
      doc.text(
        `${row.ausenciasRemuneradas} (${formatearHoras(row.horasRemuneradas)})`,
        margin + 106,
        y + 4.6,
        { align: 'right' }
      );
      doc.text(
        `${row.ausenciasNoRemuneradas} (${formatearHoras(row.horasNoRemuneradas)})`,
        margin + 142,
        y + 4.6,
        { align: 'right' }
      );

      doc.setFont('helvetica', 'bold');
      if (row.evaluarDescuento) {
        doc.setTextColor(185, 28, 28);
        doc.text(
          `Evaluar descuento (${formatearHoras(row.horasNoRemuneradas)})`,
          margin + contentWidth - 2,
          y + 4.6,
          { align: 'right' }
        );
      } else {
        doc.setTextColor(4, 120, 87);
        doc.text('Pago normal', margin + contentWidth - 2, y + 4.6, { align: 'right' });
      }
      y += 6.8;
    });
    y += 7;
  }

  // --- Tabla 2: Detalle de Ausencias No Remuneradas (Para Descuento) ---
  const noRemunerados = datos.relevosPeriodo.filter(
    (r) => obtenerTipoRemuneracion(r) === 'No remunerado'
  );

  asegurarEspacio(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(153, 27, 27);
  doc.text(
    `2. Detalle de ausencias NO remuneradas - evaluar descuento en nómina (${noRemunerados.length})`,
    margin,
    y
  );
  y += 4;

  if (noRemunerados.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(4, 120, 87);
    doc.text(
      'No hay ausencias no remuneradas registradas en este periodo. No aplican descuentos.',
      margin,
      y + 4
    );
    y += 10;
  } else {
    const cabeceraNoRemun = () => {
      doc.setFillColor(153, 27, 27);
      doc.rect(margin, y, contentWidth, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(255, 255, 255);
      doc.text('Fecha', margin + 2, y + 4.8);
      doc.text('Titular ausente', margin + 24, y + 4.8);
      doc.text('Programa', margin + 58, y + 4.8);
      doc.text('Horario (Horas)', margin + 96, y + 4.8);
      doc.text('Motivo', margin + 134, y + 4.8);
      doc.text('Cobertura', margin + 162, y + 4.8);
      y += 7;
    };

    cabeceraNoRemun();
    noRemunerados.forEach((r, idx) => {
      if (y + 8 > pageHeight - 18) {
        doc.addPage();
        y = margin;
        cabeceraNoRemun();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(254, 242, 242);
        doc.rect(margin, y, contentWidth, 7, 'F');
      }
      const dur = formatearHoras(calcularDuracionHoras(r.horaInicio, r.horaFin));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(formatearFechaCorta(r.fecha)), margin + 2, y + 4.7);
      doc.text(limpiarTextoPDF(r.titularNombre).slice(0, 18), margin + 24, y + 4.7);
      doc.text(limpiarTextoPDF(r.programaNombre).slice(0, 20), margin + 58, y + 4.7);
      doc.text(
        limpiarTextoPDF(`${formatearRangoHorario(r.horaInicio, r.horaFin)} (${dur})`).slice(0, 22),
        margin + 96,
        y + 4.7
      );
      doc.text(
        limpiarTextoPDF(`${obtenerCodigoMotivo(r.motivo, [], r.motivoCodigo)} ${r.motivo}`).slice(0, 15),
        margin + 134,
        y + 4.7
      );
      doc.text(r.estado, margin + 162, y + 4.7);
      y += 7;
    });
    y += 7;
  }

  // --- Tabla 3: Detalle de Ausencias Remuneradas (Pago normal) ---
  const remunerados = datos.relevosPeriodo.filter(
    (r) => obtenerTipoRemuneracion(r) === 'Remunerado'
  );

  asegurarEspacio(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(6, 95, 70);
  doc.text(
    `3. Detalle de ausencias remuneradas - pago normal sin descuento (${remunerados.length})`,
    margin,
    y
  );
  y += 4;

  if (remunerados.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No hay ausencias remuneradas en este periodo.', margin, y + 4);
    y += 10;
  } else {
    const cabeceraRemun = () => {
      doc.setFillColor(6, 95, 70);
      doc.rect(margin, y, contentWidth, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(255, 255, 255);
      doc.text('Fecha', margin + 2, y + 4.8);
      doc.text('Titular ausente', margin + 24, y + 4.8);
      doc.text('Programa', margin + 58, y + 4.8);
      doc.text('Horario (Horas)', margin + 96, y + 4.8);
      doc.text('Motivo', margin + 134, y + 4.8);
      doc.text('Pago', margin + 162, y + 4.8);
      y += 7;
    };

    cabeceraRemun();
    remunerados.forEach((r, idx) => {
      if (y + 8 > pageHeight - 18) {
        doc.addPage();
        y = margin;
        cabeceraRemun();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(236, 253, 245);
        doc.rect(margin, y, contentWidth, 7, 'F');
      }
      const dur = formatearHoras(calcularDuracionHoras(r.horaInicio, r.horaFin));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(15, 23, 42);
      doc.text(limpiarTextoPDF(formatearFechaCorta(r.fecha)), margin + 2, y + 4.7);
      doc.text(limpiarTextoPDF(r.titularNombre).slice(0, 18), margin + 24, y + 4.7);
      doc.text(limpiarTextoPDF(r.programaNombre).slice(0, 20), margin + 58, y + 4.7);
      doc.text(
        limpiarTextoPDF(`${formatearRangoHorario(r.horaInicio, r.horaFin)} (${dur})`).slice(0, 22),
        margin + 96,
        y + 4.7
      );
      doc.text(
        limpiarTextoPDF(`${obtenerCodigoMotivo(r.motivo, [], r.motivoCodigo)} ${r.motivo}`).slice(0, 15),
        margin + 134,
        y + 4.7
      );
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(4, 120, 87);
      doc.text('Pago normal', margin + 162, y + 4.7);
      y += 7;
    });
  }

  // Espacio para firmas de validación
  asegurarEspacio(26);
  y += 10;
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
      `Onda Viva - Informe RR. HH. Nómina   |   Página ${p} de ${totalPaginas}`,
      pageWidth / 2,
      pageHeight - 7,
      { align: 'center' }
    );
  }

  doc.save(`onda-viva-rrhh-nomina-${datos.periodoTipo}-${datos.archivoSlug}.pdf`);
}
