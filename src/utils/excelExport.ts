import ExcelJS from 'exceljs';
import { SCHOOL_LOGO_URL } from './schoolLogo.ts';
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

/**
 * Renders the circular official school logo at an exact 1:1 aspect ratio
 * (preserving the full Khmer Kbach gold outer border) onto an offscreen square canvas
 * and returns a high-DPI PNG base64 string for Excel embedding.
 */
export async function getCircularLogoPngBase64(): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const size = 300;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }

          const center = size / 2;
          const radius = size / 2 - 2;

          // Circular clip preserving the logo's built-in gold-red circular border cleanly
          ctx.save();
          ctx.beginPath();
          ctx.arc(center, center, radius, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();

          const pad = 2;
          const drawSize = size - pad * 2;
          ctx.drawImage(img, pad, pad, drawSize, drawSize);
          ctx.restore();

          const dataUrl = canvas.toDataURL('image/png');
          resolve(dataUrl);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = SCHOOL_LOGO_URL;
    } catch {
      resolve(null);
    }
  });
}

/**
 * Computes the exact 0-based fractional column index so a square logo of `logoWidthPx`
 * sits at the true horizontal midpoint of the printable table (Columns B .. lastColIndex).
 */
function computeExactCenterColOffset(
  sheet: ExcelJS.Worksheet,
  lastColIndex: number,
  logoWidthPx = 82
): number {
  const PX_PER_WIDTH_UNIT = 7.5;
  const colWidthsPx: number[] = [];
  for (let c = 1; c <= lastColIndex; c++) {
    const w = sheet.getColumn(c).width || 10;
    colWidthsPx.push(w * PX_PER_WIDTH_UNIT);
  }

  // Printable content starts at Column B (1-based index 2 -> 0-based index 1)
  const leftMarginPx = colWidthsPx[0] || 0;
  let printableWidthPx = 0;
  for (let i = 1; i < colWidthsPx.length; i++) {
    printableWidthPx += colWidthsPx[i];
  }

  const targetLeftPx = leftMarginPx + (printableWidthPx - logoWidthPx) / 2;

  let accumPx = 0;
  for (let i = 0; i < colWidthsPx.length; i++) {
    const colW = colWidthsPx[i];
    if (accumPx + colW >= targetLeftPx) {
      const frac = colW > 0 ? (targetLeftPx - accumPx) / colW : 0;
      return i + Math.max(0, Math.min(0.99, frac));
    }
    accumPx += colW;
  }

  return 4.2;
}

/**
 * Triggers a browser download for an ExcelJS workbook.
 */
async function downloadWorkbook(workbook: ExcelJS.Workbook, filename: string): Promise<void> {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const cleanName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  link.setAttribute('download', cleanName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const THIN_BORDER_COLOR = { argb: 'FF000000' }; // crisp black matching official template
const CELL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: THIN_BORDER_COLOR },
  bottom: { style: 'thin', color: THIN_BORDER_COLOR },
  left: { style: 'thin', color: THIN_BORDER_COLOR },
  right: { style: 'thin', color: THIN_BORDER_COLOR },
};

const YELLOW_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFFF00' },
};

const BLUE_SUBHEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFD9E1F2' },
};

function colIndexToLetter(colIdx: number): string {
  let num = colIdx;
  let letter = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    num = Math.floor((num - 1) / 26);
  }
  return letter;
}

function applyHeaderCellStyle(
  cell: ExcelJS.Cell,
  variant: 'yellow' | 'blue' = 'yellow',
  horizontal: ExcelJS.Alignment['horizontal'] = 'center',
  fontSize = 10
) {
  cell.font = {
    name: 'Khmer OS Battambang',
    size: fontSize,
    bold: true,
    color: { argb: 'FF000000' },
  };
  cell.fill = variant === 'yellow' ? YELLOW_HEADER_FILL : BLUE_SUBHEADER_FILL;
  cell.border = CELL_BORDER;
  cell.alignment = {
    horizontal,
    vertical: 'middle',
    wrapText: true,
  };
}

/**
 * Applies the official MoEYS & Samdech Techo Hun Sen Stung Trang High School header,
 * centered school seal logo, horizontal divider, report title, and metadata bar
 * across columns B .. lastColLetter.
 */
async function applyOfficialHeaderAndMetadata(
  workbook: ExcelJS.Workbook,
  sheet: ExcelJS.Worksheet,
  options: {
    lastColIndex: number; // e.g. 9 for Col I (since Col A is margin, B..I = 8 columns)
    leftEndColLetter: string; // e.g. 'D'
    logoColOffset: number; // exact 0-based fractional column index for centered logo
    rightStartColLetter: string; // e.g. 'G'
    lastColLetter: string; // e.g. 'I'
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
    metaLeftEndCol: string;
    metaCenterStartCol: string;
    metaCenterEndCol: string;
    metaRightStartCol: string;
  }
) {
  const {
    lastColIndex,
    leftEndColLetter,
    logoColOffset,
    rightStartColLetter,
    lastColLetter,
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
    metaLeftEndCol,
    metaCenterStartCol,
    metaCenterEndCol,
    metaRightStartCol,
  } = options;

  // Hide default gridlines so it looks like a clean A4 official sheet
  sheet.views = [{ showGridLines: false }];

  // Ensure A4 paper sizing, horizontal centering, and proper margins for printing
  sheet.pageSetup = {
    ...sheet.pageSetup,
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };

  // Column A is a narrow left margin
  sheet.getColumn(1).width = 3;

  // Top spacer row
  sheet.getRow(1).height = 12;

  // Header rows 2..5
  sheet.getRow(2).height = 20;
  sheet.getRow(3).height = 19;
  sheet.getRow(4).height = 19;
  sheet.getRow(5).height = 21;

  // Left MoEYS block
  sheet.mergeCells(`B2:${leftEndColLetter}2`);
  sheet.mergeCells(`B3:${leftEndColLetter}3`);
  sheet.mergeCells(`B4:${leftEndColLetter}4`);
  sheet.mergeCells(`B5:${leftEndColLetter}5`);

  const b2 = sheet.getCell('B2');
  b2.value = 'ក្រសួងអប់រំ យុវជន និងកីឡា';
  b2.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
  b2.alignment = { horizontal: 'left', vertical: 'middle' };

  const b3 = sheet.getCell('B3');
  b3.value = departmentTitle;
  b3.font = { name: 'Khmer OS Battambang', size: 10, color: { argb: 'FF000000' } };
  b3.alignment = { horizontal: 'left', vertical: 'middle' };

  const b4 = sheet.getCell('B4');
  b4.value = 'ការិយាល័យអប់រំ ស្រុកស្ទឹងត្រង់';
  b4.font = { name: 'Khmer OS Battambang', size: 10, color: { argb: 'FF000000' } };
  b4.alignment = { horizontal: 'left', vertical: 'middle' };

  const b5 = sheet.getCell('B5');
  b5.value = schoolTitle;
  b5.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
  b5.alignment = { horizontal: 'left', vertical: 'middle' };

  // Right Kingdom of Cambodia motto block
  sheet.mergeCells(`${rightStartColLetter}2:${lastColLetter}2`);
  sheet.mergeCells(`${rightStartColLetter}3:${lastColLetter}3`);
  sheet.mergeCells(`${rightStartColLetter}4:${lastColLetter}4`);
  sheet.mergeCells(`${rightStartColLetter}5:${lastColLetter}5`);

  const r2 = sheet.getCell(`${rightStartColLetter}2`);
  r2.value = kingdomTitle;
  r2.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };

  const r3 = sheet.getCell(`${rightStartColLetter}3`);
  r3.value = mottoTitle;
  r3.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };

  const r4 = sheet.getCell(`${rightStartColLetter}4`);
  r4.value = '❖ ❖ ❖';
  r4.font = { name: 'Segoe UI Symbol', size: 10, bold: true, color: { argb: 'FF000000' } };
  r4.alignment = { horizontal: 'center', vertical: 'top' };

  // Embed Official Circular School Logo at the exact horizontal center with locked 1:1 pixel dimensions
  const logoPng = await getCircularLogoPngBase64();
  if (logoPng) {
    const logoSizePx = 82;
    const exactCenterCol = computeExactCenterColOffset(sheet, lastColIndex, logoSizePx) || logoColOffset;
    const imageId = workbook.addImage({
      base64: logoPng,
      extension: 'png',
    });
    sheet.addImage(imageId, {
      tl: { col: exactCenterCol, row: 1.15 } as any,
      ext: { width: logoSizePx, height: logoSizePx },
      editAs: 'absolute',
    });
  }

  // Row 6: Solid dark horizontal divider line
  sheet.getRow(6).height = 10;
  for (let c = 2; c <= lastColIndex; c++) {
    sheet.getRow(6).getCell(c).border = {
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
    };
  }

  // Row 7: Spacer
  sheet.getRow(7).height = 12;

  // Row 8: Main Document Title
  sheet.getRow(8).height = 28;
  sheet.mergeCells(`B8:${lastColLetter}8`);
  const titleCell = sheet.getCell('B8');
  titleCell.value = title;
  titleCell.font = {
    name: 'Khmer OS Muol Light',
    size: 13,
    bold: true,
    color: { argb: 'FF172554' },
  };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Row 9: Academic Year Subtitle
  sheet.getRow(9).height = 19;
  sheet.mergeCells(`B9:${lastColLetter}9`);
  const subCell = sheet.getCell('B9');
  subCell.value = subtitle;
  subCell.font = {
    name: 'Khmer OS Battambang',
    size: 10,
    color: { argb: 'FF475569' },
  };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Row 10: Spacer
  sheet.getRow(10).height = 10;

  // Row 11: Metadata Summary Box (Light gray fill + border)
  sheet.getRow(11).height = 28;
  sheet.mergeCells(`B11:${metaLeftEndCol}11`);
  sheet.mergeCells(`${metaCenterStartCol}11:${metaCenterEndCol}11`);
  sheet.mergeCells(`${metaRightStartCol}11:${lastColLetter}11`);

  const metaLeft = sheet.getCell('B11');
  metaLeft.value = {
    richText: [
      {
        text: `${metaLeftLabel} `,
        font: { name: 'Khmer OS Battambang', size: 10, color: { argb: 'FF334155' } },
      },
      {
        text: metaLeftValue,
        font: { name: 'Khmer OS Battambang', size: 10, bold: true, color: { argb: 'FF0F172A' } },
      },
    ],
  };
  metaLeft.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  const metaCenter = sheet.getCell(`${metaCenterStartCol}11`);
  metaCenter.value = {
    richText: [
      {
        text: `${metaCenterLabel} `,
        font: { name: 'Khmer OS Battambang', size: 10, color: { argb: 'FF334155' } },
      },
      {
        text: metaCenterValue,
        font: { name: 'Khmer OS Battambang', size: 10, bold: true, color: { argb: 'FF0F172A' } },
      },
    ],
  };
  metaCenter.alignment = { horizontal: 'center', vertical: 'middle' };

  const metaRight = sheet.getCell(`${metaRightStartCol}11`);
  metaRight.value = {
    richText: [
      {
        text: `${metaRightLabel} `,
        font: { name: 'Khmer OS Battambang', size: 10, color: { argb: 'FF334155' } },
      },
      {
        text: metaRightValue,
        font: { name: 'Khmer OS Battambang', size: 10, bold: true, color: { argb: 'FF0F172A' } },
      },
    ],
  };
  metaRight.alignment = { horizontal: 'right', vertical: 'middle' };

  for (let c = 2; c <= lastColIndex; c++) {
    const cell = sheet.getRow(11).getCell(c);
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF8FAFC' },
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      left: c === 2 ? { style: 'thin', color: { argb: 'FFE2E8F0' } } : undefined,
      right: c === lastColIndex ? { style: 'thin', color: { argb: 'FFE2E8F0' } } : undefined,
    };
  }

  // Row 12: Spacer before table
  sheet.getRow(12).height = 12;
}

/**
 * Appends the official Teacher & Principal signature block at the bottom of a worksheet.
 */
function appendOfficialSignatures(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  leftEndColLetter: string,
  rightStartColLetter: string,
  lastColLetter: string,
  sigOptions?: {
    directorTitle?: string;
    teacherTitle?: string;
    locationLabel?: string;
  }
) {
  const khmerDateStr = formatKhmerDate(getTodayLocalStr());
  const directorTitle = sigOptions?.directorTitle || 'នាយកវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់';
  const teacherTitle = sigOptions?.teacherTitle || 'គ្រូទទួលបន្ទុកប្រចាំថ្នាក់';
  const locationLabel = sigOptions?.locationLabel || 'ស្ទឹងត្រង់';

  const r1 = startRow + 1;
  const r2 = startRow + 2;
  const r3 = startRow + 3;
  const r4 = startRow + 5;

  sheet.getRow(r1).height = 20;
  sheet.getRow(r2).height = 22;
  sheet.getRow(r3).height = 32;
  sheet.getRow(r4).height = 22;

  sheet.mergeCells(`B${r1}:${leftEndColLetter}${r1}`);
  sheet.mergeCells(`B${r2}:${leftEndColLetter}${r2}`);
  sheet.mergeCells(`B${r3}:${leftEndColLetter}${r3}`);
  sheet.mergeCells(`B${r4}:${leftEndColLetter}${r4}`);

  const left1 = sheet.getCell(`B${r1}`);
  left1.value = 'បានឃើញ និងពិនិត្យត្រឹមត្រូវ';
  left1.font = { name: 'Khmer OS Battambang', size: 10, bold: true, color: { argb: 'FF000000' } };
  left1.alignment = { horizontal: 'center', vertical: 'middle' };

  const left2 = sheet.getCell(`B${r2}`);
  left2.value = directorTitle;
  left2.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
  left2.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(`${rightStartColLetter}${r1}:${lastColLetter}${r1}`);
  sheet.mergeCells(`${rightStartColLetter}${r2}:${lastColLetter}${r2}`);
  sheet.mergeCells(`${rightStartColLetter}${r3}:${lastColLetter}${r3}`);
  sheet.mergeCells(`${rightStartColLetter}${r4}:${lastColLetter}${r4}`);

  const right1 = sheet.getCell(`${rightStartColLetter}${r1}`);
  right1.value = `${locationLabel}, ${khmerDateStr}`;
  right1.font = { name: 'Khmer OS Battambang', size: 10, color: { argb: 'FF000000' } };
  right1.alignment = { horizontal: 'center', vertical: 'middle' };

  const right2 = sheet.getCell(`${rightStartColLetter}${r2}`);
  right2.value = teacherTitle;
  right2.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
  right2.alignment = { horizontal: 'center', vertical: 'middle' };

  const right4 = sheet.getCell(`${rightStartColLetter}${r4}`);
  right4.value = '';
  right4.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
  right4.alignment = { horizontal: 'center', vertical: 'middle' };
}

/**
 * Exports the Official Attendance & Absence Report (.xlsx) matching the exact layout in PrintReportModal.
 */
export async function exportAttendanceReportToExcel(params: {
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

  const workbook = new ExcelJS.Workbook();
  workbook.creator = schoolTitle || 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់';
  workbook.created = new Date();

  if (reportSubType === 'yearly_12months') {
    const matrixSheet = workbook.addWorksheet(`តារាងសរុបទាំង ១២ ខែ (${selectedYear})`, {
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
    });
    matrixSheet.views = [{ showGridLines: false }];
    matrixSheet.getColumn(1).width = 3;
    matrixSheet.getColumn(2).width = 7; // ល.រ
    matrixSheet.getColumn(3).width = 24; // ឈ្មោះសិស្ស
    matrixSheet.getColumn(4).width = 7; // ភេទ
    matrixSheet.getColumn(5).width = 13; // ថ្នាក់
    for (let m = 0; m < 12; m++) {
      matrixSheet.getColumn(6 + m).width = 9;
    }
    matrixSheet.getColumn(18).width = 10; // ច្បាប់
    matrixSheet.getColumn(19).width = 11; // ឥតច្បាប់
    matrixSheet.getColumn(20).width = 10; // សរុប

    await applyOfficialHeaderAndMetadata(workbook, matrixSheet, {
      lastColIndex: 20,
      leftEndColLetter: 'G',
      logoColOffset: 9.8,
      rightStartColLetter: 'O',
      lastColLetter: 'T',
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
      metaLeftEndCol: 'G',
      metaCenterStartCol: 'H',
      metaCenterEndCol: 'N',
      metaRightStartCol: 'O',
    });

    // 2-row grouped headers (#FFFF00 + #D9E1F2)
    const r1 = 13;
    const r2 = 14;
    matrixSheet.getRow(r1).height = 24;
    matrixSheet.getRow(r2).height = 24;

    ['B', 'C', 'D', 'E'].forEach((colLtr, i) => {
      const titles = ['ល.រ', 'ឈ្មោះសិស្ស', 'ភេទ', 'ថ្នាក់'];
      matrixSheet.mergeCells(`${colLtr}${r1}:${colLtr}${r2}`);
      const c = matrixSheet.getCell(`${colLtr}${r1}`);
      c.value = titles[i];
      applyHeaderCellStyle(c, 'yellow');
      applyHeaderCellStyle(matrixSheet.getCell(`${colLtr}${r2}`), 'yellow');
    });

    matrixSheet.mergeCells(`F${r1}:Q${r1}`);
    const monthsGroupCell = matrixSheet.getCell(`F${r1}`);
    monthsGroupCell.value = 'ចំនួនអវត្តមានប្រចាំខែ (១២ ខែ)';
    for (let c = 6; c <= 17; c++) {
      applyHeaderCellStyle(matrixSheet.getRow(r1).getCell(c), 'yellow');
    }

    matrixSheet.mergeCells(`R${r1}:T${r1}`);
    const totalGroupCell = matrixSheet.getCell(`R${r1}`);
    totalGroupCell.value = 'សរុបប្រចាំឆ្នាំ';
    for (let c = 18; c <= 20; c++) {
      applyHeaderCellStyle(matrixSheet.getRow(r1).getCell(c), 'yellow');
    }

    KHMER_MONTHS.forEach((m, idx) => {
      const cell = matrixSheet.getRow(r2).getCell(6 + idx);
      cell.value = m.name;
      applyHeaderCellStyle(cell, 'blue', 'center', 9.5);
    });
    ['ច្បាប់', 'ឥតច្បាប់', 'សរុប'].forEach((lbl, idx) => {
      const cell = matrixSheet.getRow(r2).getCell(18 + idx);
      cell.value = lbl;
      applyHeaderCellStyle(cell, 'blue', 'center', 9.5);
    });

    let rowIdx = 15;
    studentSummaries.forEach((item, idx) => {
      const r = matrixSheet.getRow(rowIdx);
      r.height = 24;
      const monthVals = KHMER_MONTHS.map((m) => {
        const v = item.monthlyAbsences?.[m.value]?.total ?? 0;
        return v === 0 ? '-' : v;
      });
      const excTotal = item.stats?.absentPermission ?? 0;
      const unexcTotal = item.stats?.absentNoPermission ?? 0;
      const totalAbs = excTotal + unexcTotal;

      const rowVals = [
        String(idx + 1).padStart(3, '0'),
        item.student?.khmerName || '',
        getShortKhmerGender(item.student?.gender),
        item.className || '',
        ...monthVals,
        excTotal,
        unexcTotal,
        totalAbs,
      ];

      rowVals.forEach((v, cIdx) => {
        const cell = r.getCell(cIdx + 2);
        cell.value = v;
        cell.border = CELL_BORDER;
        cell.font = {
          name: 'Khmer OS Battambang',
          size: 10,
          bold: cIdx === 1 || cIdx >= 17,
          color: { argb: 'FF000000' },
        };
        cell.alignment = {
          horizontal: cIdx === 1 ? 'left' : 'center',
          vertical: 'middle',
          indent: cIdx === 1 ? 1 : 0,
        };
      });
      rowIdx++;
    });

    appendOfficialSignatures(matrixSheet, rowIdx + 1, 'G', 'O', 'T', {
      directorTitle,
      teacherTitle,
      locationLabel,
    });

    await downloadWorkbook(
      workbook,
      filename || `របាយការណ៍វត្តមានសិស្ស_វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់_${selectedYear}.xlsx`
    );
    return;
  }

  const useSummaryTable = reportSubType === 'monthly' || records.length === 0;
  const sheet = workbook.addWorksheet('របាយការណ៍វត្តមានសិស្ស', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1 },
  });

  if (useSummaryTable) {
    // Columns B..K (10 data columns)
    const colWidths = [3, 7, 14, 24, 7, 13, 12, 12, 12, 11, 13];
    colWidths.forEach((w, idx) => {
      sheet.getColumn(idx + 1).width = w;
    });

    await applyOfficialHeaderAndMetadata(workbook, sheet, {
      lastColIndex: 11, // Col K
      leftEndColLetter: 'E',
      logoColOffset: 5.5,
      rightStartColLetter: 'H',
      lastColLetter: 'K',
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
      metaLeftEndCol: 'E',
      metaCenterStartCol: 'F',
      metaCenterEndCol: 'H',
      metaRightStartCol: 'I',
    });

    const r1 = 13;
    const r2 = 14;
    sheet.getRow(r1).height = 24;
    sheet.getRow(r2).height = 24;

    ['B', 'C', 'D', 'E', 'F'].forEach((colLtr, i) => {
      const titles = ['ល.រ', 'អត្តលេខ', 'ឈ្មោះសិស្ស', 'ភេទ', 'ថ្នាក់'];
      sheet.mergeCells(`${colLtr}${r1}:${colLtr}${r2}`);
      const c = sheet.getCell(`${colLtr}${r1}`);
      c.value = titles[i];
      applyHeaderCellStyle(c, 'yellow');
      applyHeaderCellStyle(sheet.getCell(`${colLtr}${r2}`), 'yellow');
    });

    sheet.mergeCells(`G${r1}:K${r1}`);
    sheet.getCell(`G${r1}`).value = 'ស្ថិតិវត្តមាន និងអវត្តមាន';
    for (let c = 7; c <= 11; c++) {
      applyHeaderCellStyle(sheet.getRow(r1).getCell(c), 'yellow');
    }

    ['មានវត្តមាន', 'មានច្បាប់', 'ឥតច្បាប់', 'មកយឺត', 'ភាគរយ (%)'].forEach((h, idx) => {
      const cell = sheet.getRow(r2).getCell(7 + idx);
      cell.value = h;
      applyHeaderCellStyle(cell, 'blue', 'center', 9.5);
    });

    let currentRow = 15;
    studentSummaries.forEach((item, idx) => {
      const row = sheet.getRow(currentRow);
      row.height = 25;

      const rateNum = (item.stats?.attendanceRate ?? 100) / 100;
      const values = [
        String(idx + 1).padStart(3, '0'),
        item.student?.studentId || '',
        item.student?.khmerName || '',
        getShortKhmerGender(item.student?.gender),
        item.className || '',
        item.stats?.present ?? 0,
        item.stats?.absentPermission ?? 0,
        item.stats?.absentNoPermission ?? 0,
        item.stats?.late ?? 0,
        rateNum,
      ];

      values.forEach((val, cIdx) => {
        const cell = row.getCell(cIdx + 2);
        cell.value = val;
        if (cIdx === 9) {
          cell.numFmt = '0%';
        }
        cell.border = CELL_BORDER;
        const isBoldCol = cIdx === 2 || cIdx === 7 || cIdx === 9;
        cell.font = {
          name: cIdx === 1 ? 'Consolas' : 'Khmer OS Battambang',
          size: 10,
          bold: isBoldCol,
          color: { argb: 'FF000000' },
        };
        cell.alignment = {
          horizontal: cIdx === 2 ? 'left' : 'center',
          vertical: 'middle',
          indent: cIdx === 2 ? 1 : 0,
        };
      });

      currentRow++;
    });

    appendOfficialSignatures(sheet, currentRow + 1, 'E', 'H', 'K', {
      directorTitle,
      teacherTitle,
      locationLabel,
    });
  } else {
    // Daily / Detailed attendance log table across B..I (8 data columns)
    const colWidths = [3, 7, 14, 24, 7, 13, 16, 15, 24];
    colWidths.forEach((w, idx) => {
      sheet.getColumn(idx + 1).width = w;
    });

    await applyOfficialHeaderAndMetadata(workbook, sheet, {
      lastColIndex: 9, // Column I
      leftEndColLetter: 'D',
      logoColOffset: 4.65,
      rightStartColLetter: 'G',
      lastColLetter: 'I',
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
      metaLeftEndCol: 'D',
      metaCenterStartCol: 'E',
      metaCenterEndCol: 'G',
      metaRightStartCol: 'H',
    });

    const r1 = 13;
    const r2 = 14;
    sheet.getRow(r1).height = 24;
    sheet.getRow(r2).height = 24;

    sheet.mergeCells(`B${r1}:B${r2}`);
    sheet.getCell(`B${r1}`).value = 'ល.រ';
    applyHeaderCellStyle(sheet.getCell(`B${r1}`), 'yellow');
    applyHeaderCellStyle(sheet.getCell(`B${r2}`), 'yellow');

    sheet.mergeCells(`C${r1}:F${r1}`);
    sheet.getCell(`C${r1}`).value = 'ព័ត៌មានសិស្ស';
    for (let c = 3; c <= 6; c++) {
      applyHeaderCellStyle(sheet.getRow(r1).getCell(c), 'yellow');
    }

    sheet.mergeCells(`G${r1}:I${r1}`);
    sheet.getCell(`G${r1}`).value = 'កំណត់ត្រាវត្តមាន';
    for (let c = 7; c <= 9; c++) {
      applyHeaderCellStyle(sheet.getRow(r1).getCell(c), 'yellow');
    }

    ['អត្តលេខ', 'ឈ្មោះសិស្ស', 'ភេទ', 'ថ្នាក់', 'កាលបរិច្ឆេទ', 'ស្ថានភាពវត្តមាន', 'មូលហេតុ'].forEach(
      (h, idx) => {
        const cell = sheet.getRow(r2).getCell(3 + idx);
        cell.value = h;
        applyHeaderCellStyle(cell, 'blue', 'center', 9.5);
      }
    );

    let currentRow = 15;
    records.forEach((r: any, idx: number) => {
      const row = sheet.getRow(currentRow);
      row.height = 25;
      const badge = getAttendanceStatusBadge(r.status);

      const values = [
        String(idx + 1).padStart(3, '0'),
        r.studentCode || r.studentId || '—',
        r.studentName || '',
        getShortKhmerGender(r.gender),
        r.className || className,
        r.date ? formatKhmerDate(r.date) : '',
        badge.label,
        r.reason || '—',
      ];

      values.forEach((val, cIdx) => {
        const cell = row.getCell(cIdx + 2);
        cell.value = val;
        cell.border = CELL_BORDER;
        cell.font = {
          name: cIdx === 1 ? 'Consolas' : 'Khmer OS Battambang',
          size: 10,
          bold: cIdx === 2 || cIdx === 6,
          color: { argb: 'FF000000' },
        };
        cell.alignment = {
          horizontal: cIdx === 2 || cIdx === 7 ? 'left' : 'center',
          vertical: 'middle',
          indent: cIdx === 2 || cIdx === 7 ? 1 : 0,
        };
      });

      currentRow++;
    });

    appendOfficialSignatures(sheet, currentRow + 1, 'D', 'G', 'I', {
      directorTitle,
      teacherTitle,
      locationLabel,
    });
  }

  await downloadWorkbook(
    workbook,
    filename || `របាយការណ៍វត្តមានសិស្ស_វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់_${selectedYear}.xlsx`
  );
}

/**
 * Exports the Official Exam / Grade Ranking Report (.xlsx) with the same MoEYS header & logo.
 * Supports full subject-by-subject matrix matching image_e0253cd2.png when `subjects` is provided.
 */
export async function exportExamReportToExcel(params: {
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

  const workbook = new ExcelJS.Workbook();
  workbook.creator = schoolTitle || 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់';
  workbook.created = new Date();

  const isMatrix = Array.isArray(subjects) && subjects.length > 0;
  const orientation: 'portrait' | 'landscape' =
    isMatrix && subjects.length > 7 ? 'landscape' : 'portrait';

  const sheet = workbook.addWorksheet('ព្រឹត្តិបត្រពិន្ទុសិស្ស', {
    pageSetup: { paperSize: 9, orientation, fitToPage: true, fitToWidth: 1 },
  });

  if (isMatrix) {
    const totalDataCols = 7 + subjects.length; // ល.រ, ឈ្មោះ, ភេទ, [...subjects], ពិន្ទុសរុប, មធ្យមភាគ, និទ្ទេស, ចំ.ថ្នាក់
    const lastColIndex = 1 + totalDataCols;
    const lastColLetter = colIndexToLetter(lastColIndex);
    const subjStartColIdx = 5; // Col E
    const subjEndColIdx = subjStartColIdx + subjects.length - 1;
    const subjEndColLetter = colIndexToLetter(subjEndColIdx);
    const leftEndIdx = Math.max(3, Math.floor(lastColIndex * 0.42));
    const rightStartIdx = Math.min(lastColIndex - 1, Math.ceil(lastColIndex * 0.62));
    const leftEndColLetter = colIndexToLetter(leftEndIdx);
    const rightStartColLetter = colIndexToLetter(rightStartIdx);

    const subjColW = subjects.length > 9 ? 8.5 : 10;
    const colWidths = [
      3,
      7, // B: ល.រ
      23, // C: ឈ្មោះសិស្ស
      7, // D: ភេទ
      ...subjects.map(() => subjColW),
      11, // ពិន្ទុសរុប
      11, // មធ្យមភាគ
      9, // និទ្ទេស
      9, // ចំ.ថ្នាក់
    ];
    colWidths.forEach((w, idx) => {
      sheet.getColumn(idx + 1).width = w;
    });

    await applyOfficialHeaderAndMetadata(workbook, sheet, {
      lastColIndex,
      leftEndColLetter,
      logoColOffset: lastColIndex / 2,
      rightStartColLetter,
      lastColLetter,
      title:
        customTitle?.trim() ||
        `តារាងពិន្ទុ និងចំណាត់ថ្នាក់សិស្ស ${examTitle || ''} (${className || ''})`,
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
      metaLeftEndCol: leftEndColLetter,
      metaCenterStartCol: colIndexToLetter(leftEndIdx + 1),
      metaCenterEndCol: colIndexToLetter(Math.max(leftEndIdx + 1, rightStartIdx - 1)),
      metaRightStartCol: rightStartColLetter,
    });

    const r1 = 13;
    const r2 = 14;
    sheet.getRow(r1).height = 24;
    sheet.getRow(r2).height = 24;

    // ល.រ, ឈ្មោះសិស្ស, ភេទ
    [
      { col: 'B', label: 'ល.រ' },
      { col: 'C', label: 'ឈ្មោះសិស្ស' },
      { col: 'D', label: 'ភេទ' },
    ].forEach(({ col, label }) => {
      sheet.mergeCells(`${col}${r1}:${col}${r2}`);
      const c = sheet.getCell(`${col}${r1}`);
      c.value = label;
      applyHeaderCellStyle(c, 'yellow');
      applyHeaderCellStyle(sheet.getCell(`${col}${r2}`), 'yellow');
    });

    // មុខវិជ្ជា group header across subjects
    if (subjects.length > 1) {
      sheet.mergeCells(`E${r1}:${subjEndColLetter}${r1}`);
    }
    sheet.getCell(`E${r1}`).value = 'មុខវិជ្ជា';
    for (let c = subjStartColIdx; c <= subjEndColIdx; c++) {
      applyHeaderCellStyle(sheet.getRow(r1).getCell(c), 'yellow');
    }

    // Subject subheaders row 2 (#D9E1F2)
    subjects.forEach((sbj, idx) => {
      const cell = sheet.getRow(r2).getCell(subjStartColIdx + idx);
      cell.value = useShortSubjectNames ? abbreviateSubjectName(sbj.nameKm) : sbj.nameKm;
      applyHeaderCellStyle(cell, 'blue', 'center', 9.5);
    });

    // Summary tail columns (rowSpan 2)
    ['ពិន្ទុសរុប', 'មធ្យមភាគ', 'និទ្ទេស', 'ចំ.ថ្នាក់'].forEach((lbl, idx) => {
      const colLtr = colIndexToLetter(subjEndColIdx + 1 + idx);
      sheet.mergeCells(`${colLtr}${r1}:${colLtr}${r2}`);
      const c = sheet.getCell(`${colLtr}${r1}`);
      c.value = lbl;
      applyHeaderCellStyle(c, 'yellow');
      applyHeaderCellStyle(sheet.getCell(`${colLtr}${r2}`), 'yellow');
    });

    const avgSubjectMax =
      subjects.length > 0 && totalMaxPossibleScore
        ? totalMaxPossibleScore / subjects.length
        : 50;

    let currentRow = 15;
    results.forEach((res, idx) => {
      const row = sheet.getRow(currentRow);
      row.height = 24;
      const stu = students.find((s) => s.id === res.studentId);
      const avgNum = typeof res.average === 'number' ? res.average : Number(res.average) || 0;
      const gradeLetter = useSixTierGrades
        ? getSixTierGradeLetter(avgNum, avgSubjectMax)
        : res.gradeLetter;

      const values: Array<string | number> = [
        String(idx + 1).padStart(3, '0'),
        res.studentName || stu?.khmerName || '',
        getShortKhmerGender(stu?.gender || res.gender),
        ...subjects.map((sbj) =>
          useCommaDecimal
            ? formatScoreClean(res.scores?.[sbj.id], true)
            : Number(formatScoreClean(res.scores?.[sbj.id]))
        ),
        useCommaDecimal
          ? formatScoreClean(res.totalScore, true)
          : Number(formatScoreClean(res.totalScore)),
        useCommaDecimal ? formatAverageDisplay(avgNum, true) : Number(avgNum.toFixed(2)),
        gradeLetter,
        res.rank,
      ];

      const avgColOffset = 3 + subjects.length + 1;
      values.forEach((val, cIdx) => {
        const cell = row.getCell(cIdx + 2);
        cell.value = val;
        if (cIdx === avgColOffset && typeof val === 'number') {
          cell.numFmt = '0.00';
        }
        cell.border = CELL_BORDER;
        cell.font = {
          name: 'Khmer OS Battambang',
          size: 10,
          bold: cIdx === 1 || cIdx >= 3 + subjects.length,
          color: { argb: 'FF000000' },
        };
        cell.alignment = {
          horizontal: cIdx === 1 ? 'left' : 'center',
          vertical: 'middle',
          indent: cIdx === 1 ? 1 : 0,
        };
      });

      currentRow++;
    });

    appendOfficialSignatures(sheet, currentRow + 1, leftEndColLetter, rightStartColLetter, lastColLetter, {
      directorTitle,
      teacherTitle,
      locationLabel,
    });
  } else {
    // Summary Exam Table: B..J (9 data columns) with 2-row grouped headers
    const colWidths = [3, 7, 13, 24, 7, 12, 12, 10, 10, 26];
    colWidths.forEach((w, idx) => {
      sheet.getColumn(idx + 1).width = w;
    });

    await applyOfficialHeaderAndMetadata(workbook, sheet, {
      lastColIndex: 10, // Column J
      leftEndColLetter: 'D',
      logoColOffset: 5.0,
      rightStartColLetter: 'G',
      lastColLetter: 'J',
      title: customTitle?.trim() || 'ព្រឹត្តិបត្រពិន្ទុ និងចំណាត់ថ្នាក់សិស្សផ្លូវការ',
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
      metaLeftEndCol: 'D',
      metaCenterStartCol: 'E',
      metaCenterEndCol: 'G',
      metaRightStartCol: 'H',
    });

    const r1 = 13;
    const r2 = 14;
    sheet.getRow(r1).height = 24;
    sheet.getRow(r2).height = 24;

    sheet.mergeCells(`B${r1}:B${r2}`);
    sheet.getCell(`B${r1}`).value = 'ល.រ';
    applyHeaderCellStyle(sheet.getCell(`B${r1}`), 'yellow');
    applyHeaderCellStyle(sheet.getCell(`B${r2}`), 'yellow');

    sheet.mergeCells(`C${r1}:E${r1}`);
    sheet.getCell(`C${r1}`).value = 'ព័ត៌មានសិស្ស';
    for (let c = 3; c <= 5; c++) {
      applyHeaderCellStyle(sheet.getRow(r1).getCell(c), 'yellow');
    }

    sheet.mergeCells(`F${r1}:J${r1}`);
    sheet.getCell(`F${r1}`).value = 'លទ្ធផលប្រឡង';
    for (let c = 6; c <= 10; c++) {
      applyHeaderCellStyle(sheet.getRow(r1).getCell(c), 'yellow');
    }

    ['អត្តលេខ', 'ឈ្មោះសិស្ស', 'ភេទ', 'ពិន្ទុសរុប', 'មធ្យមភាគ', 'និទ្ទេស', 'ចំ.ថ្នាក់', 'ការវាយតម្លៃ'].forEach(
      (h, idx) => {
        const cell = sheet.getRow(r2).getCell(3 + idx);
        cell.value = h;
        applyHeaderCellStyle(cell, 'blue', 'center', 9.5);
      }
    );

    let currentRow = 15;
    results.forEach((res, idx) => {
      const row = sheet.getRow(currentRow);
      row.height = 25;

      const avgNum = typeof res.average === 'number' ? res.average : Number(res.average) || 0;
      const values = [
        String(idx + 1).padStart(3, '0'),
        res.studentCode || res.studentId || '—',
        res.studentName || '',
        getShortKhmerGender(res.gender),
        useCommaDecimal ? formatScoreClean(res.totalScore, true) : res.totalScore,
        useCommaDecimal ? formatAverageDisplay(avgNum, true) : avgNum,
        res.gradeLetter,
        res.rank,
        res.remarks || '',
      ];

      values.forEach((val, cIdx) => {
        const cell = row.getCell(cIdx + 2);
        cell.value = val;
        if (cIdx === 5 && typeof val === 'number') {
          cell.numFmt = '0.00';
        }
        cell.border = CELL_BORDER;
        cell.font = {
          name: cIdx === 1 ? 'Consolas' : 'Khmer OS Battambang',
          size: 10,
          bold: cIdx === 2 || cIdx >= 4 && cIdx <= 7,
          color: { argb: 'FF000000' },
        };
        cell.alignment = {
          horizontal: cIdx === 2 || cIdx === 8 ? 'left' : 'center',
          vertical: 'middle',
          indent: cIdx === 2 || cIdx === 8 ? 1 : 0,
        };
      });

      currentRow++;
    });

    appendOfficialSignatures(sheet, currentRow + 1, 'D', 'G', 'J', {
      directorTitle,
      teacherTitle,
      locationLabel,
    });
  }

  await downloadWorkbook(
    workbook,
    filename || `ព្រឹត្តិបត្រពិន្ទុ_${examTitle || 'សិស្ស'}.xlsx`
  );
}

/**
 * Exports the Official Student Roster (.xlsx) with the same MoEYS header & logo.
 */
export async function exportStudentListToExcel(params: {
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

  const workbook = new ExcelJS.Workbook();
  workbook.creator = schoolTitle || 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('បញ្ជីឈ្មោះសិស្ស', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  // Columns B..I (8 data columns)
  const colWidths = [3, 7, 14, 24, 7, 15, 14, 24, 16];
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  await applyOfficialHeaderAndMetadata(workbook, sheet, {
    lastColIndex: 9, // Column I
    leftEndColLetter: 'D',
    logoColOffset: 4.5,
    rightStartColLetter: 'G',
    lastColLetter: 'I',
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
    metaLeftEndCol: 'D',
    metaCenterStartCol: 'E',
    metaCenterEndCol: 'G',
    metaRightStartCol: 'H',
  });

  const r1 = 13;
  const r2 = 14;
  sheet.getRow(r1).height = 24;
  sheet.getRow(r2).height = 24;

  sheet.mergeCells(`B${r1}:B${r2}`);
  sheet.getCell(`B${r1}`).value = 'ល.រ';
  applyHeaderCellStyle(sheet.getCell(`B${r1}`), 'yellow');
  applyHeaderCellStyle(sheet.getCell(`B${r2}`), 'yellow');

  sheet.mergeCells(`C${r1}:F${r1}`);
  sheet.getCell(`C${r1}`).value = 'ព័ត៌មានសិស្ស';
  for (let c = 3; c <= 6; c++) {
    applyHeaderCellStyle(sheet.getRow(r1).getCell(c), 'yellow');
  }

  sheet.mergeCells(`G${r1}:I${r1}`);
  sheet.getCell(`G${r1}`).value = 'ព័ត៌មានសាលា និងអាណាព្យាបាល';
  for (let c = 7; c <= 9; c++) {
    applyHeaderCellStyle(sheet.getRow(r1).getCell(c), 'yellow');
  }

  ['អត្តលេខ', 'ឈ្មោះសិស្ស', 'ភេទ', 'ថ្ងៃខែឆ្នាំកំណើត', 'ថ្នាក់', 'អាណាព្យាបាល', 'លេខទូរស័ព្ទ'].forEach(
    (h, idx) => {
      const cell = sheet.getRow(r2).getCell(3 + idx);
      cell.value = h;
      applyHeaderCellStyle(cell, 'blue', 'center', 9.5);
    }
  );

  let currentRow = 15;

  students.forEach((s, idx) => {
    const row = sheet.getRow(currentRow);
    row.height = 25;
    const c = classes.find((item) => item.id === s.classId);

    const values = [
      String(idx + 1).padStart(3, '0'),
      s.studentId,
      s.khmerName,
      getShortKhmerGender(s.gender),
      s.dob,
      c?.name || '',
      s.parentName ? `${s.parentName} (${s.parentRelationship || ''})` : '—',
      s.parentPhone || s.phone || '—',
    ];

    values.forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 2);
      cell.value = val;
      cell.border = CELL_BORDER;
      cell.font = {
        name: cIdx === 1 ? 'Consolas' : 'Khmer OS Battambang',
        size: 10,
        bold: cIdx === 2,
        color: { argb: 'FF000000' },
      };
      cell.alignment = {
        horizontal: cIdx === 2 || cIdx === 6 ? 'left' : 'center',
        vertical: 'middle',
        indent: cIdx === 2 || cIdx === 6 ? 1 : 0,
      };
    });

    currentRow++;
  });

  appendOfficialSignatures(sheet, currentRow + 1, 'D', 'G', 'I', {
    directorTitle,
    teacherTitle,
    locationLabel,
  });

  await downloadWorkbook(
    workbook,
    filename || 'បញ្ជីឈ្មោះសិស្ស_វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់.xlsx'
  );
}

/**
 * Exports the 4-Sheet Official Executive Report Pack (.xlsx) with MoEYS header, logo, metadata & signatures.
 */
export async function exportExecutiveReportToExcel(params: {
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

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់';
  workbook.created = new Date();

  const buildSheet = async (
    tabName: string,
    title: string,
    metaLeftLabel: string,
    metaLeftValue: string,
    metaCenterLabel: string,
    metaCenterValue: string,
    metaRightLabel: string,
    metaRightValue: string,
    groupHeader: {
      singleCols: Array<{ colIdx: number; label: string }>; // 0-based col offset from Col B
      groups: Array<{ startColIdx: number; endColIdx: number; label: string; subHeaders: string[] }>;
    },
    rows: Array<Array<string | number>>,
    colWidths: number[],
    leftAlignCols: number[]
  ) => {
    const sheet = workbook.addWorksheet(tabName, {
      pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1 },
    });
    colWidths.forEach((w, idx) => {
      sheet.getColumn(idx + 1).width = w;
    });

    const totalDataCols = colWidths.length - 1;
    const lastColIndex = 1 + totalDataCols;
    const lastColLetter = colIndexToLetter(lastColIndex);

    await applyOfficialHeaderAndMetadata(workbook, sheet, {
      lastColIndex,
      leftEndColLetter: 'D',
      logoColOffset: 4.5,
      rightStartColLetter: 'G',
      lastColLetter,
      title,
      metaLeftLabel,
      metaLeftValue,
      metaCenterLabel,
      metaCenterValue,
      metaRightLabel,
      metaRightValue,
      metaLeftEndCol: 'D',
      metaCenterStartCol: 'E',
      metaCenterEndCol: 'G',
      metaRightStartCol: 'H',
    });

    const r1 = 13;
    const r2 = 14;
    sheet.getRow(r1).height = 24;
    sheet.getRow(r2).height = 24;

    groupHeader.singleCols.forEach(({ colIdx, label }) => {
      const colLtr = colIndexToLetter(2 + colIdx);
      sheet.mergeCells(`${colLtr}${r1}:${colLtr}${r2}`);
      const c = sheet.getCell(`${colLtr}${r1}`);
      c.value = label;
      applyHeaderCellStyle(c, 'yellow');
      applyHeaderCellStyle(sheet.getCell(`${colLtr}${r2}`), 'yellow');
    });

    groupHeader.groups.forEach((grp) => {
      const startLtr = colIndexToLetter(2 + grp.startColIdx);
      const endLtr = colIndexToLetter(2 + grp.endColIdx);
      if (grp.endColIdx > grp.startColIdx) {
        sheet.mergeCells(`${startLtr}${r1}:${endLtr}${r1}`);
      }
      sheet.getCell(`${startLtr}${r1}`).value = grp.label;
      for (let c = grp.startColIdx; c <= grp.endColIdx; c++) {
        applyHeaderCellStyle(sheet.getRow(r1).getCell(2 + c), 'yellow');
      }
      grp.subHeaders.forEach((sub, sIdx) => {
        const subCell = sheet.getRow(r2).getCell(2 + grp.startColIdx + sIdx);
        subCell.value = sub;
        applyHeaderCellStyle(subCell, 'blue', 'center', 9.5);
      });
    });

    let currentRow = 15;
    rows.forEach((rowVals) => {
      const r = sheet.getRow(currentRow);
      r.height = 25;
      rowVals.forEach((val, cIdx) => {
        const cell = r.getCell(cIdx + 2);
        cell.value = val;
        cell.border = CELL_BORDER;
        cell.font = {
          name: 'Khmer OS Battambang',
          size: 10,
          bold: leftAlignCols.includes(cIdx) && cIdx <= 2,
          color: { argb: 'FF000000' },
        };
        cell.alignment = {
          horizontal: leftAlignCols.includes(cIdx) ? 'left' : 'center',
          vertical: 'middle',
          indent: leftAlignCols.includes(cIdx) ? 1 : 0,
        };
      });
      currentRow++;
    });

    appendOfficialSignatures(sheet, currentRow + 1, 'D', 'G', lastColLetter);
  };

  await buildSheet(
    '១-វត្តមានសិស្ស',
    'របាយការណ៍បូកសរុបវត្តមានសិស្សតាមថ្នាក់',
    'រយៈពេល៖',
    periodLabel,
    'ចំនួនថ្នាក់៖',
    `${classAttendanceRows.length} ថ្នាក់`,
    'ប្រភេទ៖',
    'វត្តមានសិស្ស',
    {
      singleCols: [
        { colIdx: 0, label: 'ល.រ' },
        { colIdx: 1, label: 'ថ្នាក់រៀន' },
        { colIdx: 2, label: 'សិស្សសរុប' },
      ],
      groups: [
        {
          startColIdx: 3,
          endColIdx: 7,
          label: 'ស្ថិតិវត្តមាន និងអវត្តមាន',
          subHeaders: ['មានវត្តមាន', 'មានច្បាប់', 'ឥតច្បាប់', 'មកយឺត', 'អត្រា (%)'],
        },
      ],
    },
    classAttendanceRows.map((r, idx) => [
      String(idx + 1).padStart(3, '0'),
      r.className,
      r.studentCount,
      r.present,
      r.absentPermission,
      r.absentNoPermission,
      r.late,
      `${r.attendanceRate}%`,
    ]),
    [3, 7, 16, 12, 13, 12, 12, 11, 14],
    [1]
  );

  await buildSheet(
    '២-វត្តមានគ្រូ',
    'របាយការណ៍វត្តមានគ្រូបង្រៀន និងម៉ោងបង្រៀន',
    'រយៈពេល៖',
    periodLabel,
    'ចំនួនគ្រូ៖',
    `${teacherSummaryRows.length} នាក់`,
    'ប្រភេទ៖',
    'វត្តមានគ្រូ',
    {
      singleCols: [{ colIdx: 0, label: 'ល.រ' }],
      groups: [
        {
          startColIdx: 1,
          endColIdx: 2,
          label: 'ព័ត៌មានគ្រូបង្រៀន',
          subHeaders: ['អត្តលេខគ្រូ', 'គោត្តនាម និងនាម'],
        },
        {
          startColIdx: 3,
          endColIdx: 7,
          label: 'ស្ថិតិវត្តមាន និងម៉ោងបង្រៀន',
          subHeaders: ['វត្តមាន', 'អវត្តមាន', 'បេសកកម្ម', 'ម៉ោងបង្រៀន', 'ជំនួសម៉ោង'],
        },
      ],
    },
    teacherSummaryRows.map((r, idx) => [
      String(idx + 1).padStart(3, '0'),
      r.teacherId,
      r.name,
      r.present,
      r.absent,
      r.mission,
      r.hoursTaught,
      r.subCount,
    ]),
    [3, 7, 14, 24, 12, 12, 12, 13, 13],
    [1, 2]
  );

  await buildSheet(
    '៣-លទ្ធផលប្រឡង',
    'របាយការណ៍លទ្ធផលប្រឡងផ្លូវការ',
    'សម័យប្រឡង៖',
    examTitle || 'ទាំងអស់',
    'រយៈពេល៖',
    periodLabel,
    'បេក្ខជន៖',
    `${examResultRows.length} នាក់`,
    {
      singleCols: [{ colIdx: 0, label: 'ល.រ' }],
      groups: [
        {
          startColIdx: 1,
          endColIdx: 2,
          label: 'ព័ត៌មានសិស្ស',
          subHeaders: ['ឈ្មោះសិស្ស', 'ថ្នាក់រៀន'],
        },
        {
          startColIdx: 3,
          endColIdx: 7,
          label: 'លទ្ធផលប្រឡង',
          subHeaders: ['ពិន្ទុសរុប', 'មធ្យមភាគ', 'និទ្ទេស', 'ចំ.ថ្នាក់', 'សេចក្តីវាយតម្លៃ'],
        },
      ],
    },
    examResultRows.map((r, idx) => [
      String(idx + 1).padStart(3, '0'),
      r.studentName,
      r.className,
      r.totalScore,
      typeof r.average === 'number' ? Number(r.average.toFixed(2)) : r.average,
      r.gradeLetter,
      r.rank,
      r.remarks || '',
    ]),
    [3, 7, 23, 14, 12, 12, 10, 10, 24],
    [1, 7]
  );

  await buildSheet(
    '៤-ចលនាសិស្ស',
    'របាយការណ៍ចលនាសិស្សប្រចាំសាលា',
    'រយៈពេល៖',
    periodLabel,
    'កំណត់ត្រា៖',
    `${enrollmentHistory.length} លើក`,
    'ប្រភេទ៖',
    'ចលនាសិស្ស',
    {
      singleCols: [{ colIdx: 0, label: 'ល.រ' }],
      groups: [
        {
          startColIdx: 1,
          endColIdx: 3,
          label: 'ព័ត៌មានសិស្ស',
          subHeaders: ['កាលបរិច្ឆេទ', 'អត្តលេខ', 'ឈ្មោះសិស្ស'],
        },
        {
          startColIdx: 4,
          endColIdx: 7,
          label: 'ព័ត៌មានចលនាថ្នាក់',
          subHeaders: ['ពីថ្នាក់', 'ទៅថ្នាក់', 'សកម្មភាព', 'កំណត់សម្គាល់'],
        },
      ],
    },
    enrollmentHistory.map((item, idx) => [
      String(idx + 1).padStart(3, '0'),
      item.date,
      item.studentCode,
      item.studentName,
      item.fromClassName,
      item.toClassName,
      item.action,
      item.remarks || '',
    ]),
    [3, 7, 13, 13, 21, 14, 14, 13, 21],
    [2, 3, 7]
  );

  await downloadWorkbook(
    workbook,
    filename || `របាយការណ៍ផ្លូវការ_វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់.xlsx`
  );
}

/**
 * Exports the Official Annual Class Result Table (.xlsx) matching AnnualResultPrintModal (white/black official form).
 */
export async function exportAnnualResultToExcel(params: {
  summary: AnnualClassSummary;
  classLabel: string;
  headerConfig: AnnualPrintHeaderConfig;
  filename?: string;
}): Promise<void> {
  const { summary, classLabel, headerConfig, filename } = params;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = headerConfig.schoolTitle || 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('លទ្ធផលប្រចាំឆ្នាំ', {
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.35, right: 0.35, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });
  sheet.views = [{ showGridLines: false }];

  // Columns B..N (13 data columns)
  const colWidths = [3, 6, 22, 7, 10, 10, 10, 10, 8, 9, 6, 6, 6, 13];
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  // Top Kingdom & Motto centered across B..N
  sheet.getRow(1).height = 10;
  sheet.getRow(2).height = 20;
  sheet.mergeCells('B2:N2');
  const kCell = sheet.getCell('B2');
  kCell.value = headerConfig.kingdomTitle;
  kCell.font = { name: 'Khmer OS Muol Light', size: 11, bold: true, color: { argb: 'FF000000' } };
  kCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.getRow(3).height = 20;
  sheet.mergeCells('B3:N3');
  const mCell = sheet.getCell('B3');
  mCell.value = headerConfig.mottoTitle;
  mCell.font = { name: 'Khmer OS Muol Light', size: 10.5, bold: true, color: { argb: 'FF000000' } };
  mCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Left Department / Office / School
  let curRow = 4;
  if (headerConfig.departmentTitle.trim()) {
    sheet.getRow(curRow).height = 19;
    sheet.mergeCells(`B${curRow}:N${curRow}`);
    const c = sheet.getCell(`B${curRow}`);
    c.value = headerConfig.departmentTitle;
    c.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
    c.alignment = { horizontal: 'left', vertical: 'middle' };
    curRow++;
  }
  if (headerConfig.officeTitle.trim()) {
    sheet.getRow(curRow).height = 19;
    sheet.mergeCells(`B${curRow}:N${curRow}`);
    const c = sheet.getCell(`B${curRow}`);
    c.value = headerConfig.officeTitle;
    c.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
    c.alignment = { horizontal: 'left', vertical: 'middle' };
    curRow++;
  }
  if (headerConfig.schoolTitle.trim()) {
    sheet.getRow(curRow).height = 19;
    sheet.mergeCells(`B${curRow}:N${curRow}`);
    const c = sheet.getCell(`B${curRow}`);
    c.value = headerConfig.schoolTitle;
    c.font = { name: 'Khmer OS Muol Light', size: 10, bold: true, color: { argb: 'FF000000' } };
    c.alignment = { horizontal: 'left', vertical: 'middle' };
    curRow++;
  }

  // Centered Title + Academic Year
  sheet.getRow(curRow).height = 26;
  sheet.mergeCells(`B${curRow}:N${curRow}`);
  const tCell = sheet.getCell(`B${curRow}`);
  tCell.value = `${headerConfig.reportTitle}${classLabel ? ` ${classLabel}` : ''}`;
  tCell.font = { name: 'Khmer OS Muol Light', size: 12.5, bold: true, color: { argb: 'FF000000' } };
  tCell.alignment = { horizontal: 'center', vertical: 'middle' };
  curRow++;

  if (headerConfig.academicYearText.trim()) {
    sheet.getRow(curRow).height = 20;
    sheet.mergeCells(`B${curRow}:N${curRow}`);
    const yCell = sheet.getCell(`B${curRow}`);
    yCell.value = headerConfig.academicYearText;
    yCell.font = { name: 'Khmer OS Muol Light', size: 10.5, bold: true, color: { argb: 'FF000000' } };
    yCell.alignment = { horizontal: 'center', vertical: 'middle' };
    curRow++;
  }

  sheet.getRow(curRow).height = 8;
  curRow++;

  const r1 = curRow;
  const r2 = curRow + 1;
  sheet.getRow(r1).height = 24;
  sheet.getRow(r2).height = 22;

  const applyPureHeader = (cell: ExcelJS.Cell) => {
    cell.font = { name: 'Khmer OS Battambang', size: 9.5, bold: true, color: { argb: 'FF000000' } };
    cell.border = CELL_BORDER;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  };

  const singleHeaders: Array<{ col: string; label: string }> = [
    { col: 'B', label: 'ល.រ' },
    { col: 'C', label: 'គោត្តនាម-នាម' },
    { col: 'D', label: 'ភេទ' },
    { col: 'E', label: 'ឆមាសទី ១' },
    { col: 'F', label: 'ឆមាសទី ២' },
    { col: 'G', label: 'មធ្យម' },
    { col: 'H', label: 'ចំណាត់ថ្នាក់' },
    { col: 'I', label: 'និទ្ទេស' },
    { col: 'J', label: 'លទ្ធផល' },
    { col: 'N', label: 'ផ្សេងៗ' },
  ];

  singleHeaders.forEach(({ col, label }) => {
    sheet.mergeCells(`${col}${r1}:${col}${r2}`);
    const cell = sheet.getCell(`${col}${r1}`);
    cell.value = label;
    applyPureHeader(cell);
    applyPureHeader(sheet.getCell(`${col}${r2}`));
  });

  sheet.mergeCells(`K${r1}:M${r1}`);
  sheet.getCell(`K${r1}`).value = 'ចំនួនអវត្តមាន';
  ['K', 'L', 'M'].forEach((col) => applyPureHeader(sheet.getCell(`${col}${r1}`)));

  ['ច្ប', 'អ.ច្ប', 'សរុប'].forEach((sub, i) => {
    const cell = sheet.getRow(r2).getCell(11 + i);
    cell.value = sub;
    applyPureHeader(cell);
  });

  let dataRowIdx = r2 + 1;
  summary.rows.forEach((row, idx) => {
    const r = sheet.getRow(dataRowIdx);
    r.height = 22;
    const vals = [
      idx + 1,
      row.khmerName,
      row.gender,
      row.sem1Avg !== null ? row.sem1Avg.toFixed(2) : '—',
      row.sem2Avg !== null ? row.sem2Avg.toFixed(2) : '—',
      row.annualAvg !== null ? row.annualAvg.toFixed(2) : '—',
      row.rank !== null ? row.rank : '—',
      row.gradeLetter,
      row.resultLabel,
      row.excusedAbsences,
      row.unexcusedAbsences,
      row.totalAbsences,
      row.remarks || '',
    ];

    vals.forEach((val, cIdx) => {
      const cell = r.getCell(cIdx + 2);
      cell.value = val;
      cell.border = CELL_BORDER;
      const isRed = cIdx === 6 || cIdx === 7 || (cIdx === 8 && row.isPassed === false);
      cell.font = {
        name: 'Khmer OS Battambang',
        size: 10,
        bold: isRed,
        color: { argb: isRed ? 'FFDC2626' : 'FF000000' },
      };
      cell.alignment = {
        horizontal: cIdx === 1 ? 'left' : 'center',
        vertical: 'middle',
        indent: cIdx === 1 ? 1 : 0,
      };
    });

    dataRowIdx++;
  });

  if (headerConfig.showSummaryRow && summary.totalStudents > 0) {
    const sumRow = sheet.getRow(dataRowIdx + 1);
    sumRow.height = 20;
    sheet.mergeCells(`B${dataRowIdx + 1}:G${dataRowIdx + 1}`);
    const sLeft = sheet.getCell(`B${dataRowIdx + 1}`);
    sLeft.value = `សិស្សសរុប៖ ${summary.totalStudents} នាក់ (ស្រី ${summary.femaleCount} នាក់)`;
    sLeft.font = { name: 'Khmer OS Battambang', size: 10, bold: true, color: { argb: 'FF000000' } };

    sheet.mergeCells(`H${dataRowIdx + 1}:N${dataRowIdx + 1}`);
    const sRight = sheet.getCell(`H${dataRowIdx + 1}`);
    sRight.value = `ជាប់៖ ${summary.passedCount} នាក់ (ស្រី ${summary.passedFemaleCount} នាក់) · ធ្លាក់៖ ${summary.failedCount} នាក់`;
    sRight.font = { name: 'Khmer OS Battambang', size: 10, bold: true, color: { argb: 'FF000000' } };
    sRight.alignment = { horizontal: 'right', vertical: 'middle' };
    dataRowIdx += 2;
  }

  if (headerConfig.showSignatures) {
    const sigStart = dataRowIdx + 1;
    sheet.mergeCells(`B${sigStart}:G${sigStart}`);
    sheet.mergeCells(`B${sigStart + 1}:G${sigStart + 1}`);
    sheet.getCell(`B${sigStart}`).value = 'បានឃើញ និងពិនិត្យត្រឹមត្រូវ';
    sheet.getCell(`B${sigStart}`).font = { name: 'Khmer OS Battambang', size: 10, bold: true };
    sheet.getCell(`B${sigStart}`).alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getCell(`B${sigStart + 1}`).value = headerConfig.directorTitle;
    sheet.getCell(`B${sigStart + 1}`).font = { name: 'Khmer OS Muol Light', size: 10, bold: true };
    sheet.getCell(`B${sigStart + 1}`).alignment = { horizontal: 'center', vertical: 'middle' };

    sheet.mergeCells(`H${sigStart}:N${sigStart}`);
    sheet.mergeCells(`H${sigStart + 1}:N${sigStart + 1}`);
    sheet.getCell(`H${sigStart}`).value = headerConfig.locationDateText;
    sheet.getCell(`H${sigStart}`).font = { name: 'Khmer OS Battambang', size: 10 };
    sheet.getCell(`H${sigStart}`).alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getCell(`H${sigStart + 1}`).value = headerConfig.teacherTitle;
    sheet.getCell(`H${sigStart + 1}`).font = { name: 'Khmer OS Muol Light', size: 10, bold: true };
    sheet.getCell(`H${sigStart + 1}`).alignment = { horizontal: 'center', vertical: 'middle' };
  }

  await downloadWorkbook(
    workbook,
    filename || `លទ្ធផលប្រចាំឆ្នាំ_${classLabel || 'ថ្នាក់រៀន'}.xlsx`
  );
}

/**
 * Exports the Weekly Timetable (.xlsx) with #FFFF00 header row, #D9E1F2 left period column & crisp black borders.
 */
export async function exportTimetableToExcel(params: {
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

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('កាលវិភាគសិក្សា', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  // Col B: ម៉ោងសិក្សា, Cols C..H: 6 days => lastColIndex = 8 (Col H)
  const colWidths = [3, 18, ...days.map(() => 20)];
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  await applyOfficialHeaderAndMetadata(workbook, sheet, {
    lastColIndex: 2 + days.length,
    leftEndColLetter: 'D',
    logoColOffset: 4.2,
    rightStartColLetter: 'F',
    lastColLetter: colIndexToLetter(2 + days.length),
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
    metaLeftEndCol: 'D',
    metaCenterStartCol: 'E',
    metaCenterEndCol: 'F',
    metaRightStartCol: 'G',
  });

  const headerRow = sheet.getRow(13);
  headerRow.height = 28;
  const hPeriod = headerRow.getCell(2);
  hPeriod.value = 'ម៉ោងសិក្សា';
  applyHeaderCellStyle(hPeriod, 'yellow');

  days.forEach((day, idx) => {
    const cell = headerRow.getCell(3 + idx);
    cell.value = day;
    applyHeaderCellStyle(cell, 'yellow');
  });

  let curRow = 14;
  periods.forEach((p) => {
    const r = sheet.getRow(curRow);
    r.height = 46;

    const pCell = r.getCell(2);
    pCell.value = `ម៉ោងទី ${toKhmerNum(p.num)}\n${p.time}`;
    applyHeaderCellStyle(pCell, 'blue', 'center', 9.5);

    days.forEach((day, idx) => {
      const cell = r.getCell(3 + idx);
      cell.value = getCellLines(day, p.num) || '—';
      cell.border = CELL_BORDER;
      cell.font = {
        name: 'Khmer OS Battambang',
        size: 9.5,
        bold: Boolean(getCellLines(day, p.num)),
        color: { argb: 'FF000000' },
      };
      cell.alignment = {
        horizontal: 'center',
        vertical: 'middle',
        wrapText: true,
      };
    });
    curRow++;
  });

  appendOfficialSignatures(sheet, curRow + 1, 'D', 'F', colIndexToLetter(2 + days.length));

  await downloadWorkbook(
    workbook,
    filename || `កាលវិភាគ_${entityTitle || 'សាលា'}.xlsx`
  );
}


