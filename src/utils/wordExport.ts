import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { getCircularLogoPngBase64 } from './excelExport.ts';
import {
  formatKhmerDate,
  getAttendanceStatusBadge,
  getTodayLocalStr,
  KHMER_MONTHS,
  toKhmerNum,
} from './calculations.ts';
import { Student, SchoolClass, Subject } from '../types/index.ts';
import type { AnnualClassSummary, AnnualPrintHeaderConfig } from './annualReport.ts';
import {
  abbreviateSubjectName,
  formatAverageDisplay,
  formatScoreClean,
  getShortKhmerGender,
  getSixTierGradeLetter,
} from './examSheetConfig.ts';

const FONT_MOUL = 'Khmer OS Muol Light';
const FONT_BODY = 'Khmer OS Battambang';
const FONT_MONO = 'Consolas';
const FONT_SYMBOL = 'Segoe UI Symbol';

// A4 content width in DXA (Portrait: 11906 - 2*850 margins = 10206; Landscape: 16838 - 2*850 = 15138)
const A4_PORTRAIT_W = 11906;
const A4_PORTRAIT_H = 16838;
const PAGE_MARGIN = 850; // ~1.5 cm
const CONTENT_W_PORTRAIT = A4_PORTRAIT_W - PAGE_MARGIN * 2; // 10206 dxa
const CONTENT_W_LANDSCAPE = A4_PORTRAIT_H - PAGE_MARGIN * 2; // 15138 dxa

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'auto' };
const NO_TABLE_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

const DATA_CELL_BORDER = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
const DATA_TABLE_BORDERS = {
  top: DATA_CELL_BORDER,
  bottom: DATA_CELL_BORDER,
  left: DATA_CELL_BORDER,
  right: DATA_CELL_BORDER,
  insideHorizontal: DATA_CELL_BORDER,
  insideVertical: DATA_CELL_BORDER,
};

const META_CELL_BORDER = { style: BorderStyle.SINGLE, size: 6, color: 'E2E8F0' };

function makeFont(fontName: string) {
  return {
    ascii: fontName,
    hAnsi: fontName,
    cs: fontName,
    eastAsia: fontName,
  };
}

function khRun(
  text: string,
  options: {
    font?: string;
    sizePt?: number;
    bold?: boolean;
    color?: string;
  } = {}
): TextRun {
  const {
    font = FONT_BODY,
    sizePt = 10,
    bold = false,
    color = '0F172A',
  } = options;
  return new TextRun({
    text: text ?? '',
    font: makeFont(font),
    size: Math.round(sizePt * 2), // docx uses half-points
    bold,
    color,
  });
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function downloadWordDoc(doc: Document, filename: string): Promise<void> {
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const cleanName = filename.endsWith('.docx') ? filename : `${filename}.docx`;
  link.setAttribute('download', cleanName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Builds the exact official MoEYS header, centered circular school seal logo,
 * solid horizontal divider line, document title/subtitle, and metadata summary box
 * matching PrintReportModal and Excel exports.
 */
async function buildOfficialHeaderElements(options: {
  contentWidthDxa: number;
  title: string;
  subtitle?: string;
  kingdomTitle?: string;
  mottoTitle?: string;
  departmentTitle?: string;
  schoolTitle?: string;
  metaLeftLabel: string;
  metaLeftValue: string;
  metaCenterLabel: string;
  metaCenterValue: string;
  metaRightLabel: string;
  metaRightValue: string;
}): Promise<Array<Paragraph | Table>> {
  const {
    contentWidthDxa,
    title,
    subtitle = 'ឆ្នាំសិក្សា ២០២៥-២០២៦ · ឆមាសទី ១',
    kingdomTitle = 'ព្រះរាជាណាចក្រកម្ពុជា',
    mottoTitle = 'ជាតិ សាសនា ព្រះមហាក្សត្រ',
    departmentTitle = 'មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកំពង់ចាម',
    schoolTitle = 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    metaLeftLabel,
    metaLeftValue,
    metaCenterLabel,
    metaCenterValue,
    metaRightLabel,
    metaRightValue,
  } = options;

  const logoPng = await getCircularLogoPngBase64();
  const logoBytes = logoPng ? dataUrlToUint8Array(logoPng) : null;

  const leftW = Math.round(contentWidthDxa * 0.41);
  const centerW = Math.round(contentWidthDxa * 0.18);
  const rightW = contentWidthDxa - leftW - centerW;

  // 1. 3-Column Header Table (MoEYS Left | School Seal Center | Kingdom of Cambodia Right)
  const headerTable = new Table({
    width: { size: contentWidthDxa, type: WidthType.DXA },
    columnWidths: [leftW, centerW, rightW],
    borders: NO_TABLE_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: leftW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: NO_TABLE_BORDERS,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 40 },
                children: [khRun('ក្រសួងអប់រំ យុវជន និងកីឡា', { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
              }),
              new Paragraph({
                spacing: { before: 0, after: 30 },
                children: [khRun(departmentTitle, { font: FONT_BODY, sizePt: 9.5, color: '000000' })],
              }),
              new Paragraph({
                spacing: { before: 0, after: 30 },
                children: [khRun('ការិយាល័យអប់រំ ស្រុកស្ទឹងត្រង់', { font: FONT_BODY, sizePt: 9.5, color: '000000' })],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  khRun(schoolTitle, {
                    font: FONT_MOUL,
                    sizePt: 9.5,
                    bold: true,
                    color: '000000',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: centerW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: NO_TABLE_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: logoBytes
                  ? [
                      new ImageRun({
                        type: 'png',
                        data: logoBytes,
                        transformation: { width: 76, height: 76 },
                      }),
                    ]
                  : [],
              }),
            ],
          }),
          new TableCell({
            width: { size: rightW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: NO_TABLE_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40 },
                children: [khRun(kingdomTitle, { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40 },
                children: [khRun(mottoTitle, { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [khRun('❖ ❖ ❖', { font: FONT_SYMBOL, sizePt: 10, bold: true, color: '000000' })],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // 2. Solid Dark Horizontal Divider Line
  const dividerParagraph = new Paragraph({
    spacing: { before: 100, after: 140 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 12, color: '0F172A' },
    },
    children: [],
  });

  // 3. Centered Document Title + Subtitle
  const titleParagraph = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 40 },
    children: [khRun(title, { font: FONT_MOUL, sizePt: 13.5, bold: true, color: '172554' })],
  });

  const subtitleParagraph = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 180 },
    children: [khRun(subtitle, { font: FONT_BODY, sizePt: 10, color: '475569' })],
  });

  // 4. Light Gray Metadata Summary Box
  const mLeftW = Math.round(contentWidthDxa * 0.36);
  const mCenterW = Math.round(contentWidthDxa * 0.34);
  const mRightW = contentWidthDxa - mLeftW - mCenterW;

  const metaTable = new Table({
    width: { size: contentWidthDxa, type: WidthType.DXA },
    columnWidths: [mLeftW, mCenterW, mRightW],
    borders: {
      top: META_CELL_BORDER,
      bottom: META_CELL_BORDER,
      left: META_CELL_BORDER,
      right: META_CELL_BORDER,
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER,
    },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: mLeftW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC', color: 'auto' },
            margins: { top: 100, bottom: 100, left: 160, right: 80 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  khRun(`${metaLeftLabel} `, { font: FONT_BODY, sizePt: 9.5, color: '334155' }),
                  khRun(metaLeftValue, { font: FONT_BODY, sizePt: 9.5, bold: true, color: '0F172A' }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: mCenterW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC', color: 'auto' },
            margins: { top: 100, bottom: 100, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  khRun(`${metaCenterLabel} `, { font: FONT_BODY, sizePt: 9.5, color: '334155' }),
                  khRun(metaCenterValue, { font: FONT_BODY, sizePt: 9.5, bold: true, color: '0F172A' }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: mRightW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC', color: 'auto' },
            margins: { top: 100, bottom: 100, left: 80, right: 160 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 0, after: 0 },
                children: [
                  khRun(`${metaRightLabel} `, { font: FONT_BODY, sizePt: 9.5, color: '334155' }),
                  khRun(metaRightValue, { font: FONT_BODY, sizePt: 9.5, bold: true, color: '0F172A' }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const spacerAfterMeta = new Paragraph({
    spacing: { before: 0, after: 140 },
    children: [],
  });

  return [
    headerTable,
    dividerParagraph,
    titleParagraph,
    subtitleParagraph,
    metaTable,
    spacerAfterMeta,
  ];
}

function buildStyledDataTable(options: {
  contentWidthDxa: number;
  columnPercents: number[];
  headers: string[];
  rows: Array<
    Array<{
      text: string;
      align?: (typeof AlignmentType)[keyof typeof AlignmentType];
      bold?: boolean;
      mono?: boolean;
      color?: string;
    }>
  >;
  headerAligns?: Array<(typeof AlignmentType)[keyof typeof AlignmentType]>;
}): Table {
  const { contentWidthDxa, columnPercents, headers, rows, headerAligns } = options;

  const colWidths = columnPercents.map((pct) => Math.round((contentWidthDxa * pct) / 100));
  const sum = colWidths.reduce((a, b) => a + b, 0);
  if (colWidths.length > 0 && sum !== contentWidthDxa) {
    colWidths[colWidths.length - 1] += contentWidthDxa - sum;
  }

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: headers.map((h, idx) =>
      new TableCell({
        width: { size: colWidths[idx], type: WidthType.DXA },
        verticalAlign: VerticalAlign.CENTER,
        shading: { type: ShadingType.CLEAR, fill: 'FFFF00', color: 'auto' },
        margins: { top: 80, bottom: 80, left: 80, right: 80 },
        borders: DATA_TABLE_BORDERS,
        children: [
          new Paragraph({
            alignment: headerAligns?.[idx] ?? AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
            children: [khRun(h, { font: FONT_BODY, sizePt: 9.5, bold: true, color: '000000' })],
          }),
        ],
      })
    ),
  });

  const bodyRows = rows.map(
    (rowCells) =>
      new TableRow({
        cantSplit: true,
        children: rowCells.map((cellData, idx) =>
          new TableCell({
            width: { size: colWidths[idx], type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 70, bottom: 70, left: 80, right: 80 },
            borders: DATA_TABLE_BORDERS,
            children: [
              new Paragraph({
                alignment: cellData.align ?? AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  khRun(cellData.text, {
                    font: cellData.mono ? FONT_MONO : FONT_BODY,
                    sizePt: 9.5,
                    bold: Boolean(cellData.bold),
                    color: cellData.color || '000000',
                  }),
                ],
              }),
            ],
          })
        ),
      })
  );

  return new Table({
    width: { size: contentWidthDxa, type: WidthType.DXA },
    columnWidths: colWidths,
    borders: DATA_TABLE_BORDERS,
    rows: [headerRow, ...bodyRows],
  });
}

interface GroupedHeaderCellSpec {
  text: string;
  colSpan?: number;
  rowSpan?: number;
  variant?: 'yellow' | 'blue';
}

function buildGroupedDataTable(options: {
  contentWidthDxa: number;
  columnPercents: number[];
  headerRow1: GroupedHeaderCellSpec[];
  headerRow2: GroupedHeaderCellSpec[];
  rows: Array<
    Array<{
      text: string;
      align?: (typeof AlignmentType)[keyof typeof AlignmentType];
      bold?: boolean;
      mono?: boolean;
      color?: string;
    }>
  >;
  fontSizePt?: number;
}): Table {
  const {
    contentWidthDxa,
    columnPercents,
    headerRow1,
    headerRow2,
    rows,
    fontSizePt = 9,
  } = options;

  const totalPct = columnPercents.reduce((a, b) => a + b, 0) || 100;
  const colWidths = columnPercents.map((pct) => Math.round((contentWidthDxa * pct) / totalPct));
  const sum = colWidths.reduce((a, b) => a + b, 0);
  if (colWidths.length > 0 && sum !== contentWidthDxa) {
    colWidths[colWidths.length - 1] += contentWidthDxa - sum;
  }

  const occupiedRow2: boolean[] = Array(colWidths.length).fill(false);

  let c1 = 0;
  const r1Cells = headerRow1.map((spec) => {
    const span = spec.colSpan || 1;
    const cellW = colWidths.slice(c1, c1 + span).reduce((a, b) => a + b, 0);
    if (spec.rowSpan === 2) {
      for (let k = c1; k < c1 + span && k < occupiedRow2.length; k++) {
        occupiedRow2[k] = true;
      }
    }
    c1 += span;

    const fill = spec.variant === 'blue' ? 'D9E1F2' : 'FFFF00';
    return new TableCell({
      width: { size: cellW, type: WidthType.DXA },
      columnSpan: span > 1 ? span : undefined,
      rowSpan: spec.rowSpan === 2 ? 2 : undefined,
      verticalAlign: VerticalAlign.CENTER,
      shading: { type: ShadingType.CLEAR, fill, color: 'auto' },
      margins: { top: 65, bottom: 65, left: 60, right: 60 },
      borders: DATA_TABLE_BORDERS,
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
          children: [khRun(spec.text, { font: FONT_BODY, sizePt: fontSizePt, bold: true, color: '000000' })],
        }),
      ],
    });
  });

  let c2 = 0;
  const r2Cells = headerRow2.map((spec) => {
    while (c2 < occupiedRow2.length && occupiedRow2[c2]) {
      c2++;
    }
    const span = spec.colSpan || 1;
    const cellW = colWidths.slice(c2, c2 + span).reduce((a, b) => a + b, 0);
    c2 += span;

    const fill = spec.variant === 'yellow' ? 'FFFF00' : 'D9E1F2';
    return new TableCell({
      width: { size: cellW, type: WidthType.DXA },
      columnSpan: span > 1 ? span : undefined,
      verticalAlign: VerticalAlign.CENTER,
      shading: { type: ShadingType.CLEAR, fill, color: 'auto' },
      margins: { top: 60, bottom: 60, left: 50, right: 50 },
      borders: DATA_TABLE_BORDERS,
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
          children: [khRun(spec.text, { font: FONT_BODY, sizePt: Math.max(8, fontSizePt - 0.5), bold: true, color: '000000' })],
        }),
      ],
    });
  });

  const bodyRows = rows.map(
    (rowCells) =>
      new TableRow({
        cantSplit: true,
        children: rowCells.map((cellData, idx) =>
          new TableCell({
            width: { size: colWidths[idx], type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 55, bottom: 55, left: 60, right: 60 },
            borders: DATA_TABLE_BORDERS,
            children: [
              new Paragraph({
                alignment: cellData.align ?? AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  khRun(cellData.text, {
                    font: cellData.mono ? FONT_MONO : FONT_BODY,
                    sizePt: fontSizePt,
                    bold: Boolean(cellData.bold),
                    color: cellData.color || '000000',
                  }),
                ],
              }),
            ],
          })
        ),
      })
  );

  return new Table({
    width: { size: contentWidthDxa, type: WidthType.DXA },
    columnWidths: colWidths,
    borders: DATA_TABLE_BORDERS,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: r1Cells }),
      new TableRow({ tableHeader: true, cantSplit: true, children: r2Cells }),
      ...bodyRows,
    ],
  });
}

function buildOfficialSignatureBlock(
  contentWidthDxa: number,
  sigOptions?: {
    directorTitle?: string;
    teacherTitle?: string;
    locationLabel?: string;
  }
): Array<Paragraph | Table> {
  const khmerDateStr = formatKhmerDate(getTodayLocalStr());
  const directorTitle = sigOptions?.directorTitle || 'នាយកវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់';
  const teacherTitle = sigOptions?.teacherTitle || 'គ្រូទទួលបន្ទុកប្រចាំថ្នាក់';
  const locationLabel = sigOptions?.locationLabel || 'ស្ទឹងត្រង់';

  const halfW = Math.floor(contentWidthDxa / 2);
  const otherHalfW = contentWidthDxa - halfW;

  const spacer = new Paragraph({
    spacing: { before: 260, after: 0 },
    children: [],
  });

  const sigTable = new Table({
    width: { size: contentWidthDxa, type: WidthType.DXA },
    columnWidths: [halfW, otherHalfW],
    borders: NO_TABLE_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: halfW, type: WidthType.DXA },
            borders: NO_TABLE_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 50 },
                children: [khRun('បានឃើញ និងពិនិត្យត្រឹមត្រូវ', { font: FONT_BODY, sizePt: 9.5, bold: true, color: '000000' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 700 },
                children: [khRun(directorTitle, { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
              }),
            ],
          }),
          new TableCell({
            width: { size: otherHalfW, type: WidthType.DXA },
            borders: NO_TABLE_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 50 },
                children: [khRun(`${locationLabel}, ${khmerDateStr}`, { font: FONT_BODY, sizePt: 9.5, color: '000000' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 700 },
                children: [khRun(teacherTitle, { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  return [spacer, sigTable];
}

/**
 * Exports the Official Attendance & Absence Report (.docx) matching PrintReportModal and Excel.
 */
export async function exportAttendanceReportToWord(params: {
  reportSubType: 'daily' | 'monthly' | 'yearly_12months' | 'student_history';
  periodTitle: string;
  className: string;
  attendanceRate: number;
  selectedYear?: string;
  customTitle?: string;
  academicYearText?: string;
  kingdomTitle?: string;
  mottoTitle?: string;
  departmentTitle?: string;
  schoolTitle?: string;
  directorTitle?: string;
  teacherTitle?: string;
  locationLabel?: string;
  studentSummaries: Array<{
    student: Student;
    className: string;
    stats: {
      present: number;
      absentPermission: number;
      absentNoPermission: number;
      late: number;
      attendanceRate: number;
    };
    monthlyAbsences?: Record<string, { excused: number; unexcused: number; total: number }>;
  }>;
  records?: any[];
  filename?: string;
}): Promise<void> {
  const {
    reportSubType,
    periodTitle,
    className,
    attendanceRate,
    selectedYear = '2026',
    customTitle,
    academicYearText,
    kingdomTitle,
    mottoTitle,
    departmentTitle,
    schoolTitle,
    directorTitle,
    teacherTitle,
    locationLabel,
    studentSummaries,
    records = [],
    filename,
  } = params;

  let sections: any[];

  if (reportSubType === 'yearly_12months') {
    const matrixHeaderEls = await buildOfficialHeaderElements({
      contentWidthDxa: CONTENT_W_LANDSCAPE,
      title:
        customTitle?.trim() ||
        `តារាងសរុបអវត្តមានសិស្សគ្រប់ខែទាំង ១២ (ឆ្នាំ ${toKhmerNum(selectedYear)})`,
      subtitle: academicYearText,
      kingdomTitle,
      mottoTitle,
      departmentTitle,
      schoolTitle,
      metaLeftLabel: 'រយៈពេល៖',
      metaLeftValue: `មករា - ធ្នូ ${toKhmerNum(selectedYear)}`,
      metaCenterLabel: 'ថ្នាក់រៀន៖',
      metaCenterValue: className,
      metaRightLabel: 'ភាគរយវត្តមាន៖',
      metaRightValue: `${attendanceRate}%`,
    });

    const matrixTable = buildGroupedDataTable({
      contentWidthDxa: CONTENT_W_LANDSCAPE,
      columnPercents: [4, 15, 4, 8, ...Array(12).fill(4.4), 5.4, 5.4, 5.4],
      fontSizePt: 8.5,
      headerRow1: [
        { text: 'ល.រ', rowSpan: 2 },
        { text: 'ឈ្មោះសិស្ស', rowSpan: 2 },
        { text: 'ភេទ', rowSpan: 2 },
        { text: 'ថ្នាក់', rowSpan: 2 },
        { text: 'ចំនួនអវត្តមានប្រចាំខែ (១២ ខែ)', colSpan: KHMER_MONTHS.length },
        { text: 'សរុបប្រចាំឆ្នាំ', colSpan: 3 },
      ],
      headerRow2: [
        ...KHMER_MONTHS.map((m) => ({ text: m.name, variant: 'blue' as const })),
        { text: 'ច្បាប់', variant: 'blue' },
        { text: 'ឥតច្បាប់', variant: 'blue' },
        { text: 'សរុប', variant: 'blue' },
      ],
      rows: studentSummaries.map((item, idx) => {
        const monthVals = KHMER_MONTHS.map((m) => {
          const v = item.monthlyAbsences?.[m.value]?.total ?? 0;
          return v === 0 ? '-' : String(v);
        });
        const excTotal = item.stats?.absentPermission ?? 0;
        const unexcTotal = item.stats?.absentNoPermission ?? 0;
        const totalAbs = excTotal + unexcTotal;
        return [
          { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
          { text: item.student?.khmerName || '', align: AlignmentType.LEFT, bold: true },
          { text: getShortKhmerGender(item.student?.gender), align: AlignmentType.CENTER },
          { text: item.className || '', align: AlignmentType.CENTER },
          ...monthVals.map((v) => ({ text: v, align: AlignmentType.CENTER })),
          { text: String(excTotal), align: AlignmentType.CENTER },
          { text: String(unexcTotal), align: AlignmentType.CENTER, bold: true },
          { text: String(totalAbs), align: AlignmentType.CENTER, bold: true },
        ];
      }),
    });

    sections = [
      {
        properties: {
          page: {
            size: { width: A4_PORTRAIT_H, height: A4_PORTRAIT_W, orientation: PageOrientation.LANDSCAPE },
            margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN },
          },
        },
        children: [
          ...matrixHeaderEls,
          matrixTable,
          ...buildOfficialSignatureBlock(CONTENT_W_LANDSCAPE, {
            directorTitle,
            teacherTitle,
            locationLabel,
          }),
        ],
      },
    ];
  } else {
    const headerEls = await buildOfficialHeaderElements({
      contentWidthDxa: CONTENT_W_PORTRAIT,
      title: customTitle?.trim() || 'របាយការណ៍វត្តមាន និងអវត្តមានសិស្ស',
      subtitle: academicYearText,
      kingdomTitle,
      mottoTitle,
      departmentTitle,
      schoolTitle,
      metaLeftLabel: 'រយៈពេល/កាលបរិច្ឆេទ៖',
      metaLeftValue: periodTitle,
      metaCenterLabel: 'ថ្នាក់រៀន៖',
      metaCenterValue: className,
      metaRightLabel: 'ភាគរយវត្តមាន៖',
      metaRightValue: `${attendanceRate}%`,
    });

    const useSummaryTable = reportSubType === 'monthly' || records.length === 0;

    const dataTable = useSummaryTable
      ? buildGroupedDataTable({
          contentWidthDxa: CONTENT_W_PORTRAIT,
          columnPercents: [6, 11, 21, 6, 10, 10, 9, 9, 8, 10],
          headerRow1: [
            { text: 'ល.រ', rowSpan: 2 },
            { text: 'អត្តលេខ', rowSpan: 2 },
            { text: 'ឈ្មោះសិស្ស', rowSpan: 2 },
            { text: 'ភេទ', rowSpan: 2 },
            { text: 'ថ្នាក់', rowSpan: 2 },
            { text: 'ស្ថិតិវត្តមាន និងអវត្តមាន', colSpan: 5 },
          ],
          headerRow2: [
            { text: 'មានវត្តមាន', variant: 'blue' },
            { text: 'មានច្បាប់', variant: 'blue' },
            { text: 'ឥតច្បាប់', variant: 'blue' },
            { text: 'មកយឺត', variant: 'blue' },
            { text: 'ភាគរយ (%)', variant: 'blue' },
          ],
          rows: studentSummaries.map((item, idx) => [
            { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
            { text: item.student?.studentId || '—', align: AlignmentType.CENTER, mono: true },
            { text: item.student?.khmerName || '', align: AlignmentType.LEFT, bold: true },
            { text: getShortKhmerGender(item.student?.gender), align: AlignmentType.CENTER },
            { text: item.className || '', align: AlignmentType.CENTER },
            { text: String(item.stats?.present ?? 0), align: AlignmentType.CENTER },
            { text: String(item.stats?.absentPermission ?? 0), align: AlignmentType.CENTER },
            { text: String(item.stats?.absentNoPermission ?? 0), align: AlignmentType.CENTER, bold: true },
            { text: String(item.stats?.late ?? 0), align: AlignmentType.CENTER },
            { text: `${item.stats?.attendanceRate ?? 100}%`, align: AlignmentType.CENTER, bold: true },
          ]),
        })
      : buildGroupedDataTable({
          contentWidthDxa: CONTENT_W_PORTRAIT,
          columnPercents: [6, 11, 20, 6, 10, 13, 14, 20],
          headerRow1: [
            { text: 'ល.រ', rowSpan: 2 },
            { text: 'ព័ត៌មានសិស្ស', colSpan: 4 },
            { text: 'កំណត់ត្រាវត្តមាន', colSpan: 3 },
          ],
          headerRow2: [
            { text: 'អត្តលេខ', variant: 'blue' },
            { text: 'ឈ្មោះសិស្ស', variant: 'blue' },
            { text: 'ភេទ', variant: 'blue' },
            { text: 'ថ្នាក់', variant: 'blue' },
            { text: 'កាលបរិច្ឆេទ', variant: 'blue' },
            { text: 'ស្ថានភាពវត្តមាន', variant: 'blue' },
            { text: 'មូលហេតុ', variant: 'blue' },
          ],
          rows: records.map((r: any, idx: number) => {
            const badge = getAttendanceStatusBadge(r.status);
            return [
              { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
              { text: r.studentCode || r.studentId || '—', align: AlignmentType.CENTER, mono: true },
              { text: r.studentName || '', align: AlignmentType.LEFT, bold: true },
              { text: getShortKhmerGender(r.gender), align: AlignmentType.CENTER },
              { text: r.className || className, align: AlignmentType.CENTER },
              { text: r.date ? formatKhmerDate(r.date) : '', align: AlignmentType.CENTER },
              { text: badge.label, align: AlignmentType.CENTER, bold: true },
              { text: r.reason || '—', align: AlignmentType.LEFT },
            ];
          }),
        });

    sections = [
      {
        properties: {
          page: {
            size: { width: A4_PORTRAIT_W, height: A4_PORTRAIT_H, orientation: PageOrientation.PORTRAIT },
            margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN },
          },
        },
        children: [
          ...headerEls,
          dataTable,
          ...buildOfficialSignatureBlock(CONTENT_W_PORTRAIT, {
            directorTitle,
            teacherTitle,
            locationLabel,
          }),
        ],
      },
    ];
  }

  const doc = new Document({
    creator: schoolTitle || 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    title: 'របាយការណ៍វត្តមាន និងអវត្តមានសិស្ស',
    sections,
  });

  await downloadWordDoc(
    doc,
    filename || `របាយការណ៍វត្តមានសិស្ស_វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់_${selectedYear}.docx`
  );
}

/**
 * Exports the Official Exam / Grade Ranking Report (.docx) matching PrintReportModal & Excel.
 * Supports full subject-by-subject matrix matching image_e0253cd2.png when `subjects` is provided.
 */
export async function exportExamReportToWord(params: {
  examTitle: string;
  className: string;
  roomNumber: string;
  results: Array<{
    rank: number;
    studentId?: string;
    studentCode?: string;
    studentName: string;
    gender?: string;
    scores?: Record<string, number>;
    totalScore: number;
    average: number;
    gradeLetter: string;
    remarks: string;
  }>;
  subjects?: Subject[];
  students?: Student[];
  totalMaxPossibleScore?: number;
  useShortSubjectNames?: boolean;
  useSixTierGrades?: boolean;
  useCommaDecimal?: boolean;
  customTitle?: string;
  academicYearText?: string;
  kingdomTitle?: string;
  mottoTitle?: string;
  departmentTitle?: string;
  schoolTitle?: string;
  directorTitle?: string;
  teacherTitle?: string;
  locationLabel?: string;
  filename?: string;
}): Promise<void> {
  const {
    examTitle,
    className,
    roomNumber,
    results,
    subjects = [],
    students = [],
    totalMaxPossibleScore,
    useShortSubjectNames = true,
    useSixTierGrades = true,
    useCommaDecimal = false,
    customTitle,
    academicYearText,
    kingdomTitle,
    mottoTitle,
    departmentTitle,
    schoolTitle,
    directorTitle,
    teacherTitle,
    locationLabel,
    filename,
  } = params;

  const isMatrix = Array.isArray(subjects) && subjects.length > 0;
  const isLandscape = isMatrix && subjects.length > 7;
  const contentWidthDxa = isLandscape ? CONTENT_W_LANDSCAPE : CONTENT_W_PORTRAIT;

  const headerEls = await buildOfficialHeaderElements({
    contentWidthDxa,
    title: isMatrix
      ? customTitle?.trim() ||
        `តារាងពិន្ទុ និងចំណាត់ថ្នាក់សិស្ស ${examTitle || ''} (${className || ''})`
      : customTitle?.trim() || 'ព្រឹត្តិបត្រពិន្ទុ និងចំណាត់ថ្នាក់សិស្សផ្លូវការ',
    subtitle: academicYearText,
    kingdomTitle,
    mottoTitle,
    departmentTitle,
    schoolTitle,
    metaLeftLabel: 'សម័យប្រឡង៖',
    metaLeftValue: examTitle || 'ការប្រឡងប្រចាំខែ',
    metaCenterLabel: 'ថ្នាក់រៀន៖',
    metaCenterValue: className || 'គ្រប់ថ្នាក់រៀន',
    metaRightLabel: 'បន្ទប់៖',
    metaRightValue: roomNumber || '១០១',
  });

  const avgSubjectMax =
    subjects.length > 0 && totalMaxPossibleScore
      ? totalMaxPossibleScore / subjects.length
      : 50;

  let table: Table;
  if (isMatrix) {
    const fixedPct = 5 + 19 + 5 + 8 + 9 + 6 + 6; // 58%
    const perSubjectPct = (100 - fixedPct) / Math.max(1, subjects.length);
    const columnPercents = [
      5,
      19,
      5,
      ...subjects.map(() => perSubjectPct),
      8,
      9,
      6,
      6,
    ];

    table = buildGroupedDataTable({
      contentWidthDxa,
      columnPercents,
      fontSizePt: subjects.length > 9 ? 8 : 9,
      headerRow1: [
        { text: 'ល.រ', rowSpan: 2 },
        { text: 'ឈ្មោះសិស្ស', rowSpan: 2 },
        { text: 'ភេទ', rowSpan: 2 },
        { text: 'មុខវិជ្ជា', colSpan: subjects.length },
        { text: 'ពិន្ទុសរុប', rowSpan: 2 },
        { text: 'មធ្យមភាគ', rowSpan: 2 },
        { text: 'និទ្ទេស', rowSpan: 2 },
        { text: 'ចំ.ថ្នាក់', rowSpan: 2 },
      ],
      headerRow2: subjects.map((sbj) => ({
        text: useShortSubjectNames ? abbreviateSubjectName(sbj.nameKm) : sbj.nameKm,
        variant: 'blue' as const,
      })),
      rows:
        results.length > 0
          ? results.map((res, idx) => {
              const stu = students.find((s) => s.id === res.studentId);
              const avgNum = typeof res.average === 'number' ? res.average : Number(res.average) || 0;
              const gradeLetter = useSixTierGrades
                ? getSixTierGradeLetter(avgNum, avgSubjectMax)
                : res.gradeLetter;

              return [
                { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
                { text: res.studentName || stu?.khmerName || '', align: AlignmentType.LEFT, bold: true },
                { text: getShortKhmerGender(stu?.gender || res.gender), align: AlignmentType.CENTER },
                ...subjects.map((sbj) => ({
                  text: formatScoreClean(res.scores?.[sbj.id], useCommaDecimal),
                  align: AlignmentType.CENTER,
                })),
                { text: formatScoreClean(res.totalScore, useCommaDecimal), align: AlignmentType.CENTER, bold: true },
                { text: formatAverageDisplay(avgNum, useCommaDecimal), align: AlignmentType.CENTER, bold: true },
                { text: gradeLetter, align: AlignmentType.CENTER, bold: true },
                { text: String(res.rank), align: AlignmentType.CENTER, bold: true },
              ];
            })
          : [
              [
                { text: '—', align: AlignmentType.CENTER },
                { text: 'មិនទាន់មានទិន្នន័យសិស្ស', align: AlignmentType.LEFT },
                { text: '—', align: AlignmentType.CENTER },
                ...subjects.map(() => ({ text: '—', align: AlignmentType.CENTER })),
                { text: '—', align: AlignmentType.CENTER },
                { text: '—', align: AlignmentType.CENTER },
                { text: '—', align: AlignmentType.CENTER },
                { text: '—', align: AlignmentType.CENTER },
              ],
            ],
    });
  } else {
    table = buildGroupedDataTable({
      contentWidthDxa,
      columnPercents: [6, 11, 20, 6, 10, 10, 8, 8, 21],
      headerRow1: [
        { text: 'ល.រ', rowSpan: 2 },
        { text: 'ព័ត៌មានសិស្ស', colSpan: 3 },
        { text: 'លទ្ធផលប្រឡង', colSpan: 5 },
      ],
      headerRow2: [
        { text: 'អត្តលេខ', variant: 'blue' },
        { text: 'ឈ្មោះសិស្ស', variant: 'blue' },
        { text: 'ភេទ', variant: 'blue' },
        { text: 'ពិន្ទុសរុប', variant: 'blue' },
        { text: 'មធ្យមភាគ', variant: 'blue' },
        { text: 'និទ្ទេស', variant: 'blue' },
        { text: 'ចំ.ថ្នាក់', variant: 'blue' },
        { text: 'ការវាយតម្លៃ', variant: 'blue' },
      ],
      rows:
        results.length > 0
          ? results.map((res, idx) => {
              const avgNum = typeof res.average === 'number' ? res.average : Number(res.average) || 0;
              return [
                { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
                { text: res.studentCode || res.studentId || '—', align: AlignmentType.CENTER, mono: true },
                { text: res.studentName || '', align: AlignmentType.LEFT, bold: true },
                { text: getShortKhmerGender(res.gender), align: AlignmentType.CENTER },
                { text: formatScoreClean(res.totalScore, useCommaDecimal), align: AlignmentType.CENTER, bold: true },
                { text: formatAverageDisplay(avgNum, useCommaDecimal), align: AlignmentType.CENTER, bold: true },
                { text: res.gradeLetter || '', align: AlignmentType.CENTER, bold: true },
                { text: String(res.rank), align: AlignmentType.CENTER, bold: true },
                { text: res.remarks || '', align: AlignmentType.LEFT },
              ];
            })
          : [
              [
                { text: '—', align: AlignmentType.CENTER },
                { text: '—', align: AlignmentType.CENTER },
                { text: 'មិនទាន់មានទិន្នន័យសិស្ស', align: AlignmentType.LEFT },
                { text: '—', align: AlignmentType.CENTER },
                { text: '—', align: AlignmentType.CENTER },
                { text: '—', align: AlignmentType.CENTER },
                { text: '—', align: AlignmentType.CENTER },
                { text: '—', align: AlignmentType.CENTER },
                { text: '—', align: AlignmentType.LEFT },
              ],
            ],
    });
  }

  const sigEls = buildOfficialSignatureBlock(contentWidthDxa, {
    directorTitle,
    teacherTitle,
    locationLabel,
  });

  const doc = new Document({
    creator: schoolTitle || 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    title: 'ព្រឹត្តិបត្រពិន្ទុ និងចំណាត់ថ្នាក់សិស្សផ្លូវការ',
    sections: [
      {
        properties: {
          page: {
            size: isLandscape
              ? { width: A4_PORTRAIT_H, height: A4_PORTRAIT_W, orientation: PageOrientation.LANDSCAPE }
              : { width: A4_PORTRAIT_W, height: A4_PORTRAIT_H, orientation: PageOrientation.PORTRAIT },
            margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN },
          },
        },
        children: [...headerEls, table, ...sigEls],
      },
    ],
  });

  await downloadWordDoc(doc, filename || `ព្រឹត្តិបត្រពិន្ទុ_${examTitle || 'សិស្ស'}.docx`);
}

/**
 * Exports the Official Student Roster (.docx) matching MoEYS header, logo, metadata & signatures.
 */
export async function exportStudentListToWord(params: {
  students: Student[];
  classes: SchoolClass[];
  selectedClassName: string;
  customTitle?: string;
  academicYearText?: string;
  kingdomTitle?: string;
  mottoTitle?: string;
  departmentTitle?: string;
  schoolTitle?: string;
  directorTitle?: string;
  teacherTitle?: string;
  locationLabel?: string;
  filename?: string;
}): Promise<void> {
  const {
    students,
    classes,
    selectedClassName,
    customTitle,
    academicYearText,
    kingdomTitle,
    mottoTitle,
    departmentTitle,
    schoolTitle,
    directorTitle,
    teacherTitle,
    locationLabel,
    filename,
  } = params;

  const headerEls = await buildOfficialHeaderElements({
    contentWidthDxa: CONTENT_W_LANDSCAPE,
    title: customTitle?.trim() || 'បញ្ជីឈ្មោះសិស្សផ្លូវការ',
    subtitle: academicYearText,
    kingdomTitle,
    mottoTitle,
    departmentTitle,
    schoolTitle,
    metaLeftLabel: 'កាលបរិច្ឆេទ៖',
    metaLeftValue: formatKhmerDate(getTodayLocalStr()),
    metaCenterLabel: 'ថ្នាក់រៀន៖',
    metaCenterValue: selectedClassName,
    metaRightLabel: 'សិស្សសរុប៖',
    metaRightValue: `${students.length} នាក់`,
  });

  const table = buildGroupedDataTable({
    contentWidthDxa: CONTENT_W_LANDSCAPE,
    columnPercents: [6, 12, 21, 6, 13, 12, 18, 12],
    headerRow1: [
      { text: 'ល.រ', rowSpan: 2 },
      { text: 'ព័ត៌មានសិស្ស', colSpan: 4 },
      { text: 'ព័ត៌មានសាលា និងអាណាព្យាបាល', colSpan: 3 },
    ],
    headerRow2: [
      { text: 'អត្តលេខ', variant: 'blue' },
      { text: 'ឈ្មោះសិស្ស', variant: 'blue' },
      { text: 'ភេទ', variant: 'blue' },
      { text: 'ថ្ងៃខែឆ្នាំកំណើត', variant: 'blue' },
      { text: 'ថ្នាក់', variant: 'blue' },
      { text: 'អាណាព្យាបាល', variant: 'blue' },
      { text: 'លេខទូរស័ព្ទ', variant: 'blue' },
    ],
    rows: students.map((s, idx) => {
      const c = classes.find((item) => item.id === s.classId);
      return [
        { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
        { text: s.studentId, align: AlignmentType.CENTER, mono: true },
        { text: s.khmerName, align: AlignmentType.LEFT, bold: true },
        { text: getShortKhmerGender(s.gender), align: AlignmentType.CENTER },
        { text: s.dob, align: AlignmentType.CENTER },
        { text: c?.name || '', align: AlignmentType.CENTER },
        {
          text: s.parentName ? `${s.parentName} (${s.parentRelationship || ''})` : '—',
          align: AlignmentType.LEFT,
        },
        { text: s.parentPhone || s.phone || '—', align: AlignmentType.CENTER },
      ];
    }),
  });

  const sigEls = buildOfficialSignatureBlock(CONTENT_W_LANDSCAPE, {
    directorTitle,
    teacherTitle,
    locationLabel,
  });

  const doc = new Document({
    creator: schoolTitle || 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    title: 'បញ្ជីឈ្មោះសិស្សផ្លូវការ',
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_PORTRAIT_H, height: A4_PORTRAIT_W, orientation: PageOrientation.LANDSCAPE },
            margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN },
          },
        },
        children: [...headerEls, table, ...sigEls],
      },
    ],
  });

  await downloadWordDoc(
    doc,
    filename || 'បញ្ជីឈ្មោះសិស្ស_វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់.docx'
  );
}

/**
 * Exports the 4-Part Official Executive Report Pack (.docx) with MoEYS header, logo, metadata & signatures.
 */
export async function exportExecutiveReportToWord(params: {
  periodLabel: string;
  examTitle: string;
  classAttendanceRows: Array<{
    className: string;
    studentCount: number;
    present: number;
    absentPermission: number;
    absentNoPermission: number;
    late: number;
    attendanceRate: number;
  }>;
  teacherSummaryRows: Array<{
    teacherId: string;
    name: string;
    present: number;
    absent: number;
    mission: number;
    hoursTaught: number;
    subCount: number;
  }>;
  examResultRows: Array<{
    rank: number;
    studentName: string;
    className: string;
    totalScore: number;
    average: number;
    gradeLetter: string;
    remarks: string;
  }>;
  enrollmentHistory: Array<{
    date: string;
    studentCode: string;
    studentName: string;
    fromClassName: string;
    toClassName: string;
    action: string;
    remarks?: string;
  }>;
  filename?: string;
}): Promise<void> {
  const {
    periodLabel,
    examTitle,
    classAttendanceRows,
    teacherSummaryRows,
    examResultRows,
    enrollmentHistory,
    filename,
  } = params;

  const pageProps = {
    page: {
      size: { width: A4_PORTRAIT_W, height: A4_PORTRAIT_H, orientation: PageOrientation.PORTRAIT },
      margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN },
    },
  };

  const s1Header = await buildOfficialHeaderElements({
    contentWidthDxa: CONTENT_W_PORTRAIT,
    title: '១. របាយការណ៍បូកសរុបវត្តមានសិស្សតាមថ្នាក់',
    metaLeftLabel: 'រយៈពេល៖',
    metaLeftValue: periodLabel,
    metaCenterLabel: 'ចំនួនថ្នាក់៖',
    metaCenterValue: `${classAttendanceRows.length} ថ្នាក់`,
    metaRightLabel: 'ផ្នែក៖',
    metaRightValue: 'វត្តមានសិស្ស',
  });
  const s1Table = buildGroupedDataTable({
    contentWidthDxa: CONTENT_W_PORTRAIT,
    columnPercents: [6, 17, 11, 14, 13, 13, 12, 14],
    headerRow1: [
      { text: 'ល.រ', rowSpan: 2 },
      { text: 'ថ្នាក់រៀន', rowSpan: 2 },
      { text: 'សិស្សសរុប', rowSpan: 2 },
      { text: 'ស្ថិតិវត្តមាន និងអវត្តមាន', colSpan: 5 },
    ],
    headerRow2: [
      { text: 'មានវត្តមាន', variant: 'blue' },
      { text: 'មានច្បាប់', variant: 'blue' },
      { text: 'ឥតច្បាប់', variant: 'blue' },
      { text: 'មកយឺត', variant: 'blue' },
      { text: 'អត្រា (%)', variant: 'blue' },
    ],
    rows: classAttendanceRows.map((r, idx) => [
      { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
      { text: r.className, align: AlignmentType.LEFT, bold: true },
      { text: String(r.studentCount), align: AlignmentType.CENTER },
      { text: String(r.present), align: AlignmentType.CENTER },
      { text: String(r.absentPermission), align: AlignmentType.CENTER },
      { text: String(r.absentNoPermission), align: AlignmentType.CENTER, bold: true },
      { text: String(r.late), align: AlignmentType.CENTER },
      { text: `${r.attendanceRate}%`, align: AlignmentType.CENTER, bold: true },
    ]),
  });

  const s2Header = await buildOfficialHeaderElements({
    contentWidthDxa: CONTENT_W_PORTRAIT,
    title: '២. របាយការណ៍វត្តមានគ្រូបង្រៀន និងម៉ោងបង្រៀន',
    metaLeftLabel: 'រយៈពេល៖',
    metaLeftValue: periodLabel,
    metaCenterLabel: 'ចំនួនគ្រូ៖',
    metaCenterValue: `${teacherSummaryRows.length} នាក់`,
    metaRightLabel: 'ផ្នែក៖',
    metaRightValue: 'វត្តមានគ្រូ',
  });
  const s2Table = buildGroupedDataTable({
    contentWidthDxa: CONTENT_W_PORTRAIT,
    columnPercents: [6, 12, 22, 12, 12, 12, 12, 12],
    headerRow1: [
      { text: 'ល.រ', rowSpan: 2 },
      { text: 'ព័ត៌មានគ្រូបង្រៀន', colSpan: 2 },
      { text: 'ស្ថិតិវត្តមាន និងម៉ោងបង្រៀន', colSpan: 5 },
    ],
    headerRow2: [
      { text: 'អត្តលេខ', variant: 'blue' },
      { text: 'គោត្តនាម និងនាម', variant: 'blue' },
      { text: 'វត្តមាន', variant: 'blue' },
      { text: 'អវត្តមាន', variant: 'blue' },
      { text: 'បេសកកម្ម', variant: 'blue' },
      { text: 'ម៉ោងបង្រៀន', variant: 'blue' },
      { text: 'ជំនួសម៉ោង', variant: 'blue' },
    ],
    rows: teacherSummaryRows.map((r, idx) => [
      { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
      { text: r.teacherId, align: AlignmentType.CENTER, mono: true },
      { text: r.name, align: AlignmentType.LEFT, bold: true },
      { text: String(r.present), align: AlignmentType.CENTER },
      { text: String(r.absent), align: AlignmentType.CENTER },
      { text: String(r.mission), align: AlignmentType.CENTER },
      { text: String(r.hoursTaught), align: AlignmentType.CENTER, bold: true },
      { text: String(r.subCount), align: AlignmentType.CENTER },
    ]),
  });

  const s3Header = await buildOfficialHeaderElements({
    contentWidthDxa: CONTENT_W_PORTRAIT,
    title: '៣. របាយការណ៍លទ្ធផលប្រឡងផ្លូវការ',
    metaLeftLabel: 'សម័យប្រឡង៖',
    metaLeftValue: examTitle || 'ទាំងអស់',
    metaCenterLabel: 'រយៈពេល៖',
    metaCenterValue: periodLabel,
    metaRightLabel: 'បេក្ខជន៖',
    metaRightValue: `${examResultRows.length} នាក់`,
  });
  const s3Table = buildGroupedDataTable({
    contentWidthDxa: CONTENT_W_PORTRAIT,
    columnPercents: [6, 21, 13, 11, 11, 9, 9, 20],
    headerRow1: [
      { text: 'ល.រ', rowSpan: 2 },
      { text: 'ព័ត៌មានសិស្ស', colSpan: 2 },
      { text: 'លទ្ធផលប្រឡង', colSpan: 5 },
    ],
    headerRow2: [
      { text: 'ឈ្មោះសិស្ស', variant: 'blue' },
      { text: 'ថ្នាក់រៀន', variant: 'blue' },
      { text: 'ពិន្ទុសរុប', variant: 'blue' },
      { text: 'មធ្យមភាគ', variant: 'blue' },
      { text: 'និទ្ទេស', variant: 'blue' },
      { text: 'ចំ.ថ្នាក់', variant: 'blue' },
      { text: 'សេចក្តីវាយតម្លៃ', variant: 'blue' },
    ],
    rows: examResultRows.map((r, idx) => [
      { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
      { text: r.studentName, align: AlignmentType.LEFT, bold: true },
      { text: r.className, align: AlignmentType.CENTER },
      { text: String(r.totalScore), align: AlignmentType.CENTER },
      {
        text: typeof r.average === 'number' ? r.average.toFixed(2) : String(r.average),
        align: AlignmentType.CENTER,
        bold: true,
      },
      { text: r.gradeLetter, align: AlignmentType.CENTER, bold: true },
      { text: String(r.rank), align: AlignmentType.CENTER, bold: true },
      { text: r.remarks || '', align: AlignmentType.LEFT },
    ]),
  });

  const s4Header = await buildOfficialHeaderElements({
    contentWidthDxa: CONTENT_W_PORTRAIT,
    title: '៤. របាយការណ៍ចលនាសិស្សប្រចាំសាលា',
    metaLeftLabel: 'រយៈពេល៖',
    metaLeftValue: periodLabel,
    metaCenterLabel: 'កំណត់ត្រា៖',
    metaCenterValue: `${enrollmentHistory.length} លើក`,
    metaRightLabel: 'ផ្នែក៖',
    metaRightValue: 'ចលនាសិស្ស',
  });
  const s4Table = buildGroupedDataTable({
    contentWidthDxa: CONTENT_W_PORTRAIT,
    columnPercents: [6, 12, 11, 18, 12, 12, 12, 17],
    headerRow1: [
      { text: 'ល.រ', rowSpan: 2 },
      { text: 'ព័ត៌មានសិស្ស', colSpan: 3 },
      { text: 'ព័ត៌មានចលនាថ្នាក់', colSpan: 4 },
    ],
    headerRow2: [
      { text: 'កាលបរិច្ឆេទ', variant: 'blue' },
      { text: 'អត្តលេខ', variant: 'blue' },
      { text: 'ឈ្មោះសិស្ស', variant: 'blue' },
      { text: 'ពីថ្នាក់', variant: 'blue' },
      { text: 'ទៅថ្នាក់', variant: 'blue' },
      { text: 'សកម្មភាព', variant: 'blue' },
      { text: 'កំណត់សម្គាល់', variant: 'blue' },
    ],
    rows: enrollmentHistory.map((item, idx) => [
      { text: String(idx + 1).padStart(3, '0'), align: AlignmentType.CENTER },
      { text: item.date, align: AlignmentType.CENTER },
      { text: item.studentCode, align: AlignmentType.CENTER, mono: true },
      { text: item.studentName, align: AlignmentType.LEFT, bold: true },
      { text: item.fromClassName, align: AlignmentType.CENTER },
      { text: item.toClassName, align: AlignmentType.CENTER },
      { text: item.action, align: AlignmentType.CENTER, bold: true },
      { text: item.remarks || '', align: AlignmentType.LEFT },
    ]),
  });

  const doc = new Document({
    creator: 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    title: 'របាយការណ៍ផ្លូវការប្រចាំខែ និងឆមាស',
    sections: [
      { properties: pageProps, children: [...s1Header, s1Table, ...buildOfficialSignatureBlock(CONTENT_W_PORTRAIT)] },
      { properties: pageProps, children: [...s2Header, s2Table, ...buildOfficialSignatureBlock(CONTENT_W_PORTRAIT)] },
      { properties: pageProps, children: [...s3Header, s3Table, ...buildOfficialSignatureBlock(CONTENT_W_PORTRAIT)] },
      { properties: pageProps, children: [...s4Header, s4Table, ...buildOfficialSignatureBlock(CONTENT_W_PORTRAIT)] },
    ],
  });

  await downloadWordDoc(
    doc,
    filename || `របាយការណ៍ផ្លូវការ_វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់.docx`
  );
}

/**
 * Exports the Official Annual Class Result Table (.docx) matching AnnualResultPrintModal (white/black official form).
 */
export async function exportAnnualResultToWord(params: {
  summary: AnnualClassSummary;
  classLabel: string;
  headerConfig: AnnualPrintHeaderConfig;
  filename?: string;
}): Promise<void> {
  const { summary, classLabel, headerConfig, filename } = params;

  const children: Array<Paragraph | Table> = [];

  if (headerConfig.kingdomTitle.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 20 },
        children: [khRun(headerConfig.kingdomTitle, { font: FONT_MOUL, sizePt: 10.5, bold: true, color: '000000' })],
      })
    );
  }
  if (headerConfig.mottoTitle.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 40 },
        children: [khRun(headerConfig.mottoTitle, { font: FONT_MOUL, sizePt: 10, bold: true, color: '000000' })],
      })
    );
  }
  if (headerConfig.departmentTitle.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 20, after: 20 },
        children: [khRun(headerConfig.departmentTitle, { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
      })
    );
  }
  if (headerConfig.officeTitle.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 0, after: 20 },
        children: [khRun(headerConfig.officeTitle, { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
      })
    );
  }
  if (headerConfig.schoolTitle.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 0, after: 60 },
        children: [khRun(headerConfig.schoolTitle, { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 40, after: 20 },
      children: [
        khRun(`${headerConfig.reportTitle}${classLabel ? ` ${classLabel}` : ''}`, {
          font: FONT_MOUL,
          sizePt: 12,
          bold: true,
          color: '000000',
        }),
      ],
    })
  );

  if (headerConfig.academicYearText.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 120 },
        children: [khRun(headerConfig.academicYearText, { font: FONT_MOUL, sizePt: 10, bold: true, color: '000000' })],
      })
    );
  }

  const colPercents = [5, 20, 6, 8, 8, 8, 7, 6, 7, 5, 5, 5, 10];
  const colWidths = colPercents.map((p) => Math.round((CONTENT_W_PORTRAIT * p) / 100));
  const wSum = colWidths.reduce((a, b) => a + b, 0);
  if (wSum !== CONTENT_W_PORTRAIT) colWidths[colWidths.length - 1] += CONTENT_W_PORTRAIT - wSum;

  const makePureHeaderCell = (
    text: string,
    widthDxa: number,
    opts?: { rowSpan?: number; columnSpan?: number }
  ) =>
    new TableCell({
      width: { size: widthDxa, type: WidthType.DXA },
      rowSpan: opts?.rowSpan,
      columnSpan: opts?.columnSpan,
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 55, bottom: 55, left: 35, right: 35 },
      borders: DATA_TABLE_BORDERS,
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
          children: [khRun(text, { font: FONT_BODY, sizePt: 8.5, bold: true, color: '000000' })],
        }),
      ],
    });

  const absGroupW = colWidths[9] + colWidths[10] + colWidths[11];
  const r1 = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makePureHeaderCell('ល.រ', colWidths[0], { rowSpan: 2 }),
      makePureHeaderCell('គោត្តនាម-នាម', colWidths[1], { rowSpan: 2 }),
      makePureHeaderCell('ភេទ', colWidths[2], { rowSpan: 2 }),
      makePureHeaderCell('ឆមាសទី ១', colWidths[3], { rowSpan: 2 }),
      makePureHeaderCell('ឆមាសទី ២', colWidths[4], { rowSpan: 2 }),
      makePureHeaderCell('មធ្យម', colWidths[5], { rowSpan: 2 }),
      makePureHeaderCell('ចំណាត់ថ្នាក់', colWidths[6], { rowSpan: 2 }),
      makePureHeaderCell('និទ្ទេស', colWidths[7], { rowSpan: 2 }),
      makePureHeaderCell('លទ្ធផល', colWidths[8], { rowSpan: 2 }),
      makePureHeaderCell('ចំនួនអវត្តមាន', absGroupW, { columnSpan: 3 }),
      makePureHeaderCell('ផ្សេងៗ', colWidths[12], { rowSpan: 2 }),
    ],
  });

  const r2 = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makePureHeaderCell('ច្ប', colWidths[9]),
      makePureHeaderCell('អ.ច្ប', colWidths[10]),
      makePureHeaderCell('សរុប', colWidths[11]),
    ],
  });

  const bodyRows = summary.rows.map((row, idx) => {
    const vals: Array<{ text: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; color?: string; bold?: boolean }> = [
      { text: String(idx + 1) },
      { text: row.khmerName, align: AlignmentType.LEFT },
      { text: row.gender },
      { text: row.sem1Avg !== null ? row.sem1Avg.toFixed(2) : '—' },
      { text: row.sem2Avg !== null ? row.sem2Avg.toFixed(2) : '—' },
      { text: row.annualAvg !== null ? row.annualAvg.toFixed(2) : '—' },
      { text: row.rank !== null ? String(row.rank) : '—', color: 'DC2626', bold: true },
      { text: row.gradeLetter, color: 'DC2626', bold: true },
      { text: row.resultLabel, color: row.isPassed === false ? 'B91C1C' : '000000', bold: row.isPassed === false },
      { text: String(row.excusedAbsences) },
      { text: String(row.unexcusedAbsences) },
      { text: String(row.totalAbsences) },
      { text: row.remarks || '' },
    ];
    return new TableRow({
      cantSplit: true,
      children: vals.map((v, cIdx) =>
        new TableCell({
          width: { size: colWidths[cIdx], type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 45, bottom: 45, left: 40, right: 40 },
          borders: DATA_TABLE_BORDERS,
          children: [
            new Paragraph({
              alignment: v.align ?? AlignmentType.CENTER,
              spacing: { before: 0, after: 0 },
              children: [
                khRun(v.text, {
                  font: FONT_BODY,
                  sizePt: 8.5,
                  bold: Boolean(v.bold),
                  color: v.color || '000000',
                }),
              ],
            }),
          ],
        })
      ),
    });
  });

  children.push(
    new Table({
      width: { size: CONTENT_W_PORTRAIT, type: WidthType.DXA },
      columnWidths: colWidths,
      borders: DATA_TABLE_BORDERS,
      rows: [r1, r2, ...bodyRows],
    })
  );

  if (headerConfig.showSummaryRow && summary.totalStudents > 0) {
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 40 },
        children: [
          khRun(
            `សិស្សសរុប៖ ${summary.totalStudents} នាក់ (ស្រី ${summary.femaleCount} នាក់)   |   ជាប់៖ ${summary.passedCount} នាក់ (ស្រី ${summary.passedFemaleCount} នាក់) · ធ្លាក់៖ ${summary.failedCount} នាក់`,
            { font: FONT_BODY, sizePt: 9.5, bold: true, color: '000000' }
          ),
        ],
      })
    );
  }

  if (headerConfig.showSignatures) {
    const halfW = Math.round(CONTENT_W_PORTRAIT * 0.5);
    const otherW = CONTENT_W_PORTRAIT - halfW;
    children.push(new Paragraph({ spacing: { before: 180, after: 0 }, children: [] }));
    children.push(
      new Table({
        width: { size: CONTENT_W_PORTRAIT, type: WidthType.DXA },
        columnWidths: [halfW, otherW],
        borders: NO_TABLE_BORDERS,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: halfW, type: WidthType.DXA },
                borders: NO_TABLE_BORDERS,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 40 },
                    children: [khRun('បានឃើញ និងពិនិត្យត្រឹមត្រូវ', { font: FONT_BODY, sizePt: 9.5, bold: true, color: '000000' })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 650 },
                    children: [khRun(headerConfig.directorTitle, { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
                  }),
                ],
              }),
              new TableCell({
                width: { size: otherW, type: WidthType.DXA },
                borders: NO_TABLE_BORDERS,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 40 },
                    children: [khRun(headerConfig.locationDateText, { font: FONT_BODY, sizePt: 9.5, color: '000000' })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 650 },
                    children: [khRun(headerConfig.teacherTitle, { font: FONT_MOUL, sizePt: 9.5, bold: true, color: '000000' })],
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  }

  const doc = new Document({
    creator: headerConfig.schoolTitle || 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    title: 'តារាងលទ្ធផលពិន្ទុសិស្សប្រចាំឆ្នាំ',
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_PORTRAIT_W, height: A4_PORTRAIT_H, orientation: PageOrientation.PORTRAIT },
            margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN },
          },
        },
        children,
      },
    ],
  });

  await downloadWordDoc(
    doc,
    filename || `លទ្ធផលប្រចាំឆ្នាំ_${classLabel || 'ថ្នាក់រៀន'}.docx`
  );
}

/**
 * Exports the Weekly Timetable (.docx) with #FFFF00 day header row, #D9E1F2 left period column & crisp black borders.
 */
export async function exportTimetableToWord(params: {
  mode: 'teacher' | 'class';
  entityTitle: string;
  weeklyHours: number;
  days: string[];
  periods: Array<{ num: number; time: string }>;
  getCellLines: (day: string, periodNum: number) => string;
  academicYearText?: string;
  filename?: string;
}): Promise<void> {
  const {
    mode,
    entityTitle,
    weeklyHours,
    days,
    periods,
    getCellLines,
    academicYearText = 'ឆ្នាំសិក្សា ២០២៥ - ២០២៦',
    filename,
  } = params;

  const headerEls = await buildOfficialHeaderElements({
    contentWidthDxa: CONTENT_W_LANDSCAPE,
    title:
      mode === 'teacher'
        ? `កាលវិភាគបង្រៀនប្រចាំសប្ដាហ៍របស់៖ ${entityTitle}`
        : `កាលវិភាគសិក្សាប្រចាំសប្ដាហ៍របស់៖ ${entityTitle}`,
    subtitle: academicYearText,
    metaLeftLabel: mode === 'teacher' ? 'គ្រូបង្រៀន៖' : 'ថ្នាក់រៀន៖',
    metaLeftValue: entityTitle,
    metaCenterLabel: 'បន្ទុកម៉ោង៖',
    metaCenterValue: `${toKhmerNum(weeklyHours)} ម៉ោង/សប្ដាហ៍`,
    metaRightLabel: 'កាលបរិច្ឆេទ៖',
    metaRightValue: formatKhmerDate(getTodayLocalStr()),
  });

  const periodW = Math.round(CONTENT_W_LANDSCAPE * 0.16);
  const dayW = Math.floor((CONTENT_W_LANDSCAPE - periodW) / Math.max(1, days.length));
  const colWidths = [periodW, ...days.map(() => dayW)];
  const sumW = colWidths.reduce((a, b) => a + b, 0);
  if (sumW !== CONTENT_W_LANDSCAPE) colWidths[colWidths.length - 1] += CONTENT_W_LANDSCAPE - sumW;

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: ['ម៉ោងសិក្សា', ...days].map((label, idx) =>
      new TableCell({
        width: { size: colWidths[idx], type: WidthType.DXA },
        verticalAlign: VerticalAlign.CENTER,
        shading: { type: ShadingType.CLEAR, fill: 'FFFF00', color: 'auto' },
        margins: { top: 80, bottom: 80, left: 60, right: 60 },
        borders: DATA_TABLE_BORDERS,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
            children: [khRun(label, { font: FONT_BODY, sizePt: 9.5, bold: true, color: '000000' })],
          }),
        ],
      })
    ),
  });

  const bodyRows = periods.map((p) => {
    const periodCell = new TableCell({
      width: { size: colWidths[0], type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      shading: { type: ShadingType.CLEAR, fill: 'D9E1F2', color: 'auto' },
      margins: { top: 75, bottom: 75, left: 50, right: 50 },
      borders: DATA_TABLE_BORDERS,
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 20 },
          children: [khRun(`ម៉ោងទី ${toKhmerNum(p.num)}`, { font: FONT_BODY, sizePt: 9, bold: true, color: '000000' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
          children: [khRun(p.time, { font: FONT_BODY, sizePt: 8, color: '000000' })],
        }),
      ],
    });

    const dayCells = days.map((day, idx) => {
      const txt = getCellLines(day, p.num);
      const lines = txt ? txt.split('\n').filter(Boolean) : ['—'];
      return new TableCell({
        width: { size: colWidths[idx + 1], type: WidthType.DXA },
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 70, bottom: 70, left: 60, right: 60 },
        borders: DATA_TABLE_BORDERS,
        children: lines.map((line, lIdx) =>
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: lIdx < lines.length - 1 ? 20 : 0 },
            children: [
              khRun(line, {
                font: FONT_BODY,
                sizePt: lIdx === 0 ? 9 : 8.5,
                bold: lIdx === 0 && txt !== '',
                color: '000000',
              }),
            ],
          })
        ),
      });
    });

    return new TableRow({
      cantSplit: true,
      children: [periodCell, ...dayCells],
    });
  });

  const ttTable = new Table({
    width: { size: CONTENT_W_LANDSCAPE, type: WidthType.DXA },
    columnWidths: colWidths,
    borders: DATA_TABLE_BORDERS,
    rows: [headerRow, ...bodyRows],
  });

  const doc = new Document({
    creator: 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    title: 'កាលវិភាគសិក្សា និងបង្រៀន',
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_PORTRAIT_H, height: A4_PORTRAIT_W, orientation: PageOrientation.LANDSCAPE },
            margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN },
          },
        },
        children: [...headerEls, ttTable, ...buildOfficialSignatureBlock(CONTENT_W_LANDSCAPE)],
      },
    ],
  });

  await downloadWordDoc(doc, filename || `កាលវិភាគ_${entityTitle || 'សាលា'}.docx`);
}

