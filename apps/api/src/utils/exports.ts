import type { Response } from 'express';
import type { ZodSchema } from 'zod';
import PDFDocument from 'pdfkit';

export function parseBody<T>(schema: ZodSchema<T>, body: unknown, res: Response): T | null {
  const result = schema.safeParse(body);
  if (!result.success) {
    res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: result.error.flatten().fieldErrors,
    });
    return null;
  }
  return result.data;
}

export function sendCsv(
  res: Response,
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const escape = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(lines.join('\r\n'));
}

export function sendPdfTable(
  res: Response,
  options: {
    filename: string;
    title: string;
    subtitle?: string;
    institutionName?: string;
    headers: string[];
    rows: Array<Array<string | number | boolean | null | undefined>>;
  }
): void {
  const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${options.filename}"`);
  doc.pipe(res);

  // Heritage Academic Header
  doc.rect(0, 0, doc.page.width, 64).fill('#132238');
  doc
    .fillColor('#FAF8F3')
    .fontSize(15)
    .text(options.institutionName || 'Centre for Advanced Studies (CAS), AKTU, Lucknow', 40, 18);
  doc
    .fillColor('#C9B07A')
    .fontSize(9)
    .text(`CAS ERP Official Report  |  Generated: ${new Date().toLocaleString('en-IN')}`, 40, 40);

  doc.fillColor('#132238').fontSize(14).text(options.title, 40, 82);
  if (options.subtitle) {
    doc.fillColor('#5A5F6B').fontSize(9).text(options.subtitle, 40, 100);
  }

  let y = options.subtitle ? 124 : 110;
  const usableWidth = doc.page.width - 80;
  const colWidth = usableWidth / Math.max(options.headers.length, 1);

  const drawHeader = () => {
    doc.rect(40, y, usableWidth, 22).fill('#F2EFE9');
    doc.fillColor('#132238').fontSize(8.5);
    options.headers.forEach((h, idx) => {
      doc.text(h, 44 + idx * colWidth, y + 7, { width: colWidth - 8, ellipsis: true });
    });
    y += 22;
  };

  drawHeader();

  if (options.rows.length === 0) {
    doc.fillColor('#6B7280').fontSize(9).text('No records found for this report.', 44, y + 12);
  } else {
    options.rows.forEach((row, rIdx) => {
      if (y > doc.page.height - 55) {
        doc.addPage();
        y = 40;
        drawHeader();
      }
      if (rIdx % 2 === 1) {
        doc.rect(40, y, usableWidth, 19).fill('#FAF8F3');
      }
      doc.fillColor('#24292F').fontSize(8);
      row.forEach((cell, cIdx) => {
        const txt = cell === null || cell === undefined ? '' : String(cell);
        doc.text(txt, 44 + cIdx * colWidth, y + 5, { width: colWidth - 8, ellipsis: true });
      });
      doc
        .moveTo(40, y + 19)
        .lineTo(40 + usableWidth, y + 19)
        .lineWidth(0.4)
        .strokeColor('#E2DDD2')
        .stroke();
      y += 19;
    });
  }

  doc.end();
}
