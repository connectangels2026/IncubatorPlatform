'use client';

import React, { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';

export interface PdfSummaryCard {
  label: string;
  value: string;
}

export interface ExportArba360PdfOptions {
  title: string;
  subtitle?: string;
  generatedAt?: string;
  filtersSummary?: string;
  summaryCards?: PdfSummaryCard[];
  columns: string[];
  rows: (string | number)[][];
  fileName: string;
  emptyMessage?: string;
  rightAlignColumns?: number[];
  statusColumns?: number[];
  footerLabel?: string;
}

export async function exportArba360Pdf({
  title,
  subtitle = 'Arba360 Platform',
  generatedAt,
  filtersSummary,
  summaryCards,
  columns,
  rows,
  fileName,
  emptyMessage = 'No records found for this report',
  rightAlignColumns = [],
  statusColumns = [],
  footerLabel,
}: ExportArba360PdfOptions) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const autoTable =
    (autoTableModule as any).default || (autoTableModule as any).autoTable;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const usableWidth = pageWidth - margin * 2;

  const drawWatermark = () => {
    doc.saveGraphicsState();
    if (typeof (doc as any).GState === 'function') {
      doc.setGState(new (doc as any).GState({ opacity: 0.15 }));
    }
    doc.setTextColor(203, 213, 225); // #cbd5e1
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(90);
    doc.text('ARBA360', pageWidth / 2, pageHeight / 2 + 28, {
      align: 'center',
      angle: 45,
    });
    doc.restoreGraphicsState();
  };

  drawWatermark();

  const headerTopY = margin;
  // Native Arba360 chevron logo + serif wordmark
  doc.saveGraphicsState();
  doc.setDrawColor(29, 111, 232); // #1D6FE8
  doc.setLineWidth(3.6);
  doc.setLineCap('round');
  doc.setLineJoin('round');
  doc.lines(
    [
      [9, -18],
      [9, 18],
    ],
    margin + 2,
    headerTopY + 21
  );
  doc.restoreGraphicsState();

  doc.setTextColor(11, 27, 51); // #0B1B33
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.text('Arba360', margin + 26, headerTopY + 21);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(subtitle, margin, headerTopY + 37);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title, pageWidth - margin, headerTopY + 15, { align: 'right' });

  const dateStr =
    generatedAt ||
    new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Generated: ${dateStr}`, pageWidth - margin, headerTopY + 29, { align: 'right' });

  if (filtersSummary) {
    doc.setFontSize(8.5);
    doc.setTextColor(37, 99, 235);
    doc.text(filtersSummary, pageWidth - margin, headerTopY + 42, { align: 'right' });
  }

  const dividerY = headerTopY + 52;
  doc.setDrawColor(37, 99, 235); // #2563EB
  doc.setLineWidth(1.5);
  doc.line(margin, dividerY, pageWidth - margin, dividerY);

  let tableStartY = dividerY + 16;

  if (summaryCards && summaryCards.length > 0) {
    const cardsY = dividerY + 16;
    const cardGap = 10;
    const count = summaryCards.length;
    const cardWidth = (usableWidth - cardGap * (count - 1)) / count;
    const cardHeight = 52;

    summaryCards.forEach((card, i) => {
      const x = margin + i * (cardWidth + cardGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.75);
      doc.roundedRect(x, cardsY, cardWidth, cardHeight, 6, 6, 'FD');

      doc.setFillColor(37, 99, 235);
      doc.roundedRect(x + 2, cardsY + 9, 3, cardHeight - 18, 1.5, 1.5, 'F');

      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(card.label, x + 12, cardsY + 19);

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text(card.value, x + 12, cardsY + 39);
    });

    tableStartY = cardsY + cardHeight + 18;
  }

  if (rows.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.75);
    doc.roundedRect(margin, tableStartY, usableWidth, 72, 8, 8, 'FD');
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.text(emptyMessage, pageWidth / 2, tableStartY + 40, { align: 'center' });
  } else {
    const columnStyles: Record<number, any> = {};
    rightAlignColumns.forEach((idx) => {
      columnStyles[idx] = { halign: 'right' };
    });

    autoTable(doc, {
      startY: tableStartY,
      margin: { left: margin, right: margin, bottom: 48 },
      head: [columns],
      body: rows,
      showHead: 'everyPage',
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: { top: 8, right: 10, bottom: 8, left: 10 },
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.5,
      },
      headStyles: {
        fillColor: [30, 58, 138], // #1e3a8a
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
        cellPadding: { top: 7, right: 10, bottom: 7, left: 10 },
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles,
      didParseCell: (data: any) => {
        if (data.section === 'head' && rightAlignColumns.includes(data.column.index)) {
          data.cell.styles.halign = 'right';
        }
        if (data.section === 'body' && statusColumns.includes(data.column.index)) {
          const val = String(data.cell.raw || '').toLowerCase();
          data.cell.styles.fontStyle = 'bold';
          if (val === 'active' || val === 'paid') {
            data.cell.styles.textColor = [22, 163, 74]; // green
          } else if (val === 'pending' || val === 'overdue') {
            data.cell.styles.textColor = [217, 119, 6]; // amber
          } else if (val === 'blocked' || val === 'suspended' || val === 'failed') {
            data.cell.styles.textColor = [225, 29, 72]; // rose
          } else if (val === 'graduated' || val === 'exited') {
            data.cell.styles.textColor = [29, 78, 216]; // blue
          } else {
            data.cell.styles.textColor = [100, 116, 139]; // gray
          }
        }
      },
      willDrawPage: (data: any) => {
        if (data.pageNumber > 1) {
          drawWatermark();
        }
      },
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.75);
    doc.line(margin, pageHeight - 34, pageWidth - margin, pageHeight - 34);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Arba360  •  ${footerLabel || subtitle}`, margin, pageHeight - 19);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 19, {
      align: 'right',
    });
  }

  doc.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}

interface ExportPdfButtonProps {
  title: string;
  subtitle?: string;
  columns: string[];
  rows?: (string | number)[][];
  onFetchData?: () => Promise<{
    rows: (string | number)[][];
    filtersSummary?: string;
    subtitle?: string;
    generatedAt?: string;
    summaryCards?: PdfSummaryCard[];
  }>;
  summaryCards?: PdfSummaryCard[];
  filtersSummary?: string;
  fileName: string;
  label?: string;
  disabled?: boolean;
  className?: string;
  rightAlignColumns?: number[];
  statusColumns?: number[];
  onSuccess?: (msg: string) => void;
  onError?: (msg: string) => void;
}

export default function ExportPdfButton({
  title,
  subtitle,
  columns,
  rows = [],
  onFetchData,
  summaryCards,
  filtersSummary,
  fileName,
  label = 'Export PDF',
  disabled = false,
  className = '',
  rightAlignColumns,
  statusColumns,
  onSuccess,
  onError,
}: ExportPdfButtonProps) {
  const [exporting, setExporting] = useState(false);

  const handleClick = async () => {
    if (exporting || disabled) return;
    setExporting(true);
    try {
      const dynamicData = onFetchData ? await onFetchData() : null;
      await exportArba360Pdf({
        title,
        subtitle: dynamicData?.subtitle ?? subtitle,
        generatedAt: dynamicData?.generatedAt,
        filtersSummary: dynamicData?.filtersSummary ?? filtersSummary,
        summaryCards: dynamicData?.summaryCards ?? summaryCards,
        columns,
        rows: dynamicData ? dynamicData.rows : rows,
        fileName,
        rightAlignColumns,
        statusColumns,
      });
      onSuccess?.('PDF exported successfully!');
    } catch (err: any) {
      onError?.(err?.message || 'Failed to export PDF.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || exporting}
      className={
        className ||
        'flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer'
      }
    >
      {exporting ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <FileDown className="w-3.5 h-3.5" />
      )}
      <span>{exporting ? 'Exporting...' : label}</span>
    </button>
  );
}
