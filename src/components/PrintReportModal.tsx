import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Printer,
  X,
  Download,
  FileText,
  Type,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
} from 'lucide-react';
import {
  KHMER_MONTHS,
  formatKhmerDate,
  getAttendanceStatusBadge,
  getTodayLocalStr,
} from '../utils/calculations.ts';
import { SCHOOL_LOGO_URL } from '../utils/schoolLogo.ts';
import {
  exportAttendanceReportToExcel,
  exportExamReportToExcel,
} from '../utils/excelExport.ts';
import {
  exportAttendanceReportToWord,
  exportExamReportToWord,
} from '../utils/wordExport.ts';
import {
  DEFAULT_EXAM_PRINT_HEADER_CONFIG,
  ExamPrintHeaderConfig,
  abbreviateSubjectName,
  formatAverageDisplay,
  formatScoreClean,
  getShortKhmerGender,
  getSixTierGradeLetter,
  loadExamPrintHeaderConfig,
  saveExamPrintHeaderConfig,
} from '../utils/examSheetConfig.ts';
import { SchoolPrintLevelSelector } from './SchoolPrintLevelSelector.tsx';

interface PrintReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportType: 'attendance' | 'exam';
  data: any;
}

export const PrintReportModal: React.FC<PrintReportModalProps> = ({
  isOpen,
  onClose,
  reportType,
  data,
}) => {
  const [showHeaderEditor, setShowHeaderEditor] = useState<boolean>(false);
  const [examHeaderConfig, setExamHeaderConfig] = useState<ExamPrintHeaderConfig>(() =>
    loadExamPrintHeaderConfig(data?.academicYearName)
  );
  const [attendanceOrientation, setAttendanceOrientation] = useState<'portrait' | 'landscape'>(() =>
    data?.reportSubType === 'yearly_12months' ? 'landscape' : 'portrait'
  );

  React.useEffect(() => {
    if (isOpen && reportType === 'attendance') {
      setAttendanceOrientation(
        data?.reportSubType === 'yearly_12months' ? 'landscape' : 'portrait'
      );
    }
  }, [isOpen, reportType, data?.reportSubType]);

  const updateExamHeader = (patch: Partial<ExamPrintHeaderConfig>) => {
    setExamHeaderConfig((prev) => {
      const next = { ...prev, ...patch };
      saveExamPrintHeaderConfig(next);
      return next;
    });
  };

  const resetExamHeader = () => {
    const next: ExamPrintHeaderConfig = {
      ...DEFAULT_EXAM_PRINT_HEADER_CONFIG,
      academicYearText: data?.academicYearName
        ? `ឆ្នាំសិក្សា ${String(data.academicYearName).replace('-', ' - ')}`
        : DEFAULT_EXAM_PRINT_HEADER_CONFIG.academicYearText,
    };
    setExamHeaderConfig(next);
    saveExamPrintHeaderConfig(next);
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Manage print state on body so only the official document prints
  React.useEffect(() => {
    if (isOpen) {
      document.body.classList.add('modal-print-active');
    } else {
      document.body.classList.remove('modal-print-active');
    }
    return () => {
      document.body.classList.remove('modal-print-active');
    };
  }, [isOpen]);

  if (!isOpen || !data) return null;

  const todayStr = getTodayLocalStr();
  const khmerDateStr = formatKhmerDate(todayStr);

  const isMonthlySemesterMatrix =
    reportType === 'exam' &&
    !data.isIndividual &&
    Array.isArray(data.subjects) &&
    data.subjects.length > 0;

  const activeOrientation: 'portrait' | 'landscape' =
    reportType === 'attendance' ? attendanceOrientation : examHeaderConfig.orientation;

  const handlePrint = () => {
    document.body.classList.add('modal-print-active');
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const handleDownloadExcel = async () => {
    if (reportType === 'attendance') {
      await exportAttendanceReportToExcel({
        reportSubType: data.reportSubType || 'monthly',
        periodTitle: data.periodTitle || formatKhmerDate(data.date || todayStr),
        className: data.className || (data.classId === 'all' ? 'គ្រប់ថ្នាក់រៀនទាំងអស់' : data.classId),
        attendanceRate: data.stats?.attendanceRate ?? 100,
        selectedYear: data.year || '2026',
        customTitle: examHeaderConfig.attendanceCustomTitle,
        academicYearText: examHeaderConfig.academicYearText,
        kingdomTitle: examHeaderConfig.kingdomTitle,
        mottoTitle: examHeaderConfig.mottoTitle,
        departmentTitle: examHeaderConfig.departmentTitle,
        schoolTitle: examHeaderConfig.schoolTitle,
        directorTitle: examHeaderConfig.attendanceDirectorTitle,
        teacherTitle: examHeaderConfig.attendanceTeacherTitle,
        locationLabel: examHeaderConfig.locationLabel,
        studentSummaries: data.studentSummaries || [],
        records: data.records || [],
      });
    } else {
      await exportExamReportToExcel({
        examTitle: data.exam?.title || 'ការប្រឡងប្រចាំខែ',
        className: data.classInfo?.name || 'ថ្នាក់ទី ៧ ក',
        roomNumber: data.classInfo?.roomNumber || '១០១',
        results: data.results || [],
        subjects: isMonthlySemesterMatrix ? data.subjects : [],
        students: data.students || [],
        totalMaxPossibleScore: data.totalMaxPossibleScore,
        useShortSubjectNames: examHeaderConfig.useShortSubjectNames,
        useSixTierGrades: examHeaderConfig.useSixTierGrades,
        useCommaDecimal: examHeaderConfig.useCommaDecimal,
        customTitle: examHeaderConfig.customTitle,
        academicYearText: examHeaderConfig.academicYearText,
        kingdomTitle: examHeaderConfig.kingdomTitle,
        mottoTitle: examHeaderConfig.mottoTitle,
        departmentTitle: examHeaderConfig.departmentTitle,
        schoolTitle: examHeaderConfig.schoolTitle,
        directorTitle: examHeaderConfig.directorTitle,
        teacherTitle: examHeaderConfig.teacherTitle,
        locationLabel: examHeaderConfig.locationLabel,
      });
    }
  };

  const handleDownloadWord = async () => {
    if (reportType === 'attendance') {
      await exportAttendanceReportToWord({
        reportSubType: data.reportSubType || 'monthly',
        periodTitle: data.periodTitle || formatKhmerDate(data.date || todayStr),
        className: data.className || (data.classId === 'all' ? 'គ្រប់ថ្នាក់រៀនទាំងអស់' : data.classId),
        attendanceRate: data.stats?.attendanceRate ?? 100,
        selectedYear: data.year || '2026',
        customTitle: examHeaderConfig.attendanceCustomTitle,
        academicYearText: examHeaderConfig.academicYearText,
        kingdomTitle: examHeaderConfig.kingdomTitle,
        mottoTitle: examHeaderConfig.mottoTitle,
        departmentTitle: examHeaderConfig.departmentTitle,
        schoolTitle: examHeaderConfig.schoolTitle,
        directorTitle: examHeaderConfig.attendanceDirectorTitle,
        teacherTitle: examHeaderConfig.attendanceTeacherTitle,
        locationLabel: examHeaderConfig.locationLabel,
        studentSummaries: data.studentSummaries || [],
        records: data.records || [],
      });
    } else {
      await exportExamReportToWord({
        examTitle: data.exam?.title || 'ការប្រឡងប្រចាំខែ',
        className: data.classInfo?.name || 'ថ្នាក់ទី ៧ ក',
        roomNumber: data.classInfo?.roomNumber || '១០១',
        results: data.results || [],
        subjects: isMonthlySemesterMatrix ? data.subjects : [],
        students: data.students || [],
        totalMaxPossibleScore: data.totalMaxPossibleScore,
        useShortSubjectNames: examHeaderConfig.useShortSubjectNames,
        useSixTierGrades: examHeaderConfig.useSixTierGrades,
        useCommaDecimal: examHeaderConfig.useCommaDecimal,
        customTitle: examHeaderConfig.customTitle,
        academicYearText: examHeaderConfig.academicYearText,
        kingdomTitle: examHeaderConfig.kingdomTitle,
        mottoTitle: examHeaderConfig.mottoTitle,
        departmentTitle: examHeaderConfig.departmentTitle,
        schoolTitle: examHeaderConfig.schoolTitle,
        directorTitle: examHeaderConfig.directorTitle,
        teacherTitle: examHeaderConfig.teacherTitle,
        locationLabel: examHeaderConfig.locationLabel,
      });
    }
  };

  return createPortal(
    <div
      id="official-print-modal-overlay"
      className="fixed inset-0 bg-slate-900/70 z-50 flex items-start justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain touch-pan-y print:p-0 print:bg-white print:static"
    >
      <div
        id="official-print-modal-card"
        className="bg-white rounded-2xl max-w-4xl w-full p-3 sm:p-8 shadow-2xl my-2 sm:my-8 overflow-x-auto print:overflow-visible print:shadow-none print:p-0 print:my-0 print:max-w-none"
      >
        {/* Controls: hidden during print */}
        <div className="no-print flex items-center justify-between pb-4 mb-6 border-b border-slate-200 flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-blue-900" />
            <h3 className="text-sm font-bold font-moul text-slate-900">
              ទម្រង់បោះពុម្ពផ្លូវការ A4 (Official Print Preview)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowHeaderEditor((v) => !v)}
              className={`px-3.5 py-2 text-xs font-bold rounded-xl border flex items-center gap-1.5 cursor-pointer transition-colors ${
                showHeaderEditor
                  ? 'bg-amber-50 text-amber-950 border-amber-300'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Type className="w-4 h-4 text-amber-600" />
              <span>កែក្បាលទំព័រ & ទម្រង់</span>
              {showHeaderEditor ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="px-4 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>ទាញយកជា Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadWord}
              className="px-4 py-2 text-xs font-semibold bg-sky-700 text-white rounded-xl hover:bg-sky-800 flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>ទាញយកជា Word (.docx)</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 text-xs font-semibold bg-blue-900 text-white rounded-xl hover:bg-blue-800 flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>បោះពុម្ព (Print / Save as PDF)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* School Level Quick Selector for Print Header */}
        <SchoolPrintLevelSelector
          currentSchoolTitle={examHeaderConfig.schoolTitle}
          onSelectPreset={(preset) =>
            updateExamHeader({
              schoolTitle: preset.schoolTitle,
              departmentTitle: preset.departmentTitle,
              directorTitle: preset.directorTitle,
              attendanceDirectorTitle: preset.directorTitle,
            })
          }
          className="mb-4"
        />

        {/* Non-printing Editor Panel for Official Report Header & Layout */}
        {showHeaderEditor && (
          <div className="no-print mb-6 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
                <SlidersHorizontal className="w-4 h-4 text-amber-600" />
                <span>
                  {reportType === 'attendance'
                    ? 'កែសម្រួលអក្សរពុម្ពក្បាលទំព័រ និងទម្រង់របាយការណ៍អវត្តមាន'
                    : 'កែសម្រួលអក្សរពុម្ពក្បាលទំព័រ និងទម្រង់តារាងពិន្ទុប្រចាំខែ/ឆមាស'}
                </span>
              </div>
              <button
                type="button"
                onClick={resetExamHeader}
                className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>កំណត់ដើមវិញ</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ព្រះរាជាណាចក្រ (កណ្ដាលទី ១)
                </label>
                <input
                  type="text"
                  value={examHeaderConfig.kingdomTitle}
                  onChange={(e) => updateExamHeader({ kingdomTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  បាវចនា (កណ្ដាលទី ២)
                </label>
                <input
                  type="text"
                  value={examHeaderConfig.mottoTitle}
                  onChange={(e) => updateExamHeader({ mottoTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  មន្ទីរអប់រំ / ខេត្ត (ឆ្វេងទី ១)
                </label>
                <input
                  type="text"
                  value={examHeaderConfig.departmentTitle}
                  onChange={(e) => updateExamHeader({ departmentTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ឈ្មោះសាលា (ឆ្វេងទី ២)
                </label>
                <input
                  type="text"
                  value={examHeaderConfig.schoolTitle}
                  onChange={(e) => updateExamHeader({ schoolTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ចំណងជើងផ្ទាល់ខ្លួន ({reportType === 'attendance' ? 'អវត្តមាន' : 'ពិន្ទុ'} · ទុកទទេ=ស្វ័យប្រវត្តិ)
                </label>
                <input
                  type="text"
                  value={
                    reportType === 'attendance'
                      ? examHeaderConfig.attendanceCustomTitle
                      : examHeaderConfig.customTitle
                  }
                  onChange={(e) =>
                    reportType === 'attendance'
                      ? updateExamHeader({ attendanceCustomTitle: e.target.value })
                      : updateExamHeader({ customTitle: e.target.value })
                  }
                  placeholder={
                    reportType === 'attendance'
                      ? `របាយការណ៍វត្តមាន និងអវត្តមានសិស្ស`
                      : `តារាងពិន្ទុ ${data.exam?.title || ''} · ${data.classInfo?.name || ''}`
                  }
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ឆ្នាំសិក្សា
                </label>
                <input
                  type="text"
                  value={examHeaderConfig.academicYearText}
                  onChange={(e) => updateExamHeader({ academicYearText: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ហត្ថលេខាឆ្វេង ({reportType === 'attendance' ? 'អវត្តមាន' : 'ពិន្ទុ'})
                </label>
                <input
                  type="text"
                  value={
                    reportType === 'attendance'
                      ? examHeaderConfig.attendanceDirectorTitle
                      : examHeaderConfig.directorTitle
                  }
                  onChange={(e) =>
                    reportType === 'attendance'
                      ? updateExamHeader({ attendanceDirectorTitle: e.target.value })
                      : updateExamHeader({ directorTitle: e.target.value })
                  }
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ហត្ថលេខាស្ដាំ ({reportType === 'attendance' ? 'អវត្តមាន' : 'ពិន្ទុ'})
                </label>
                <input
                  type="text"
                  value={
                    reportType === 'attendance'
                      ? examHeaderConfig.attendanceTeacherTitle
                      : examHeaderConfig.teacherTitle
                  }
                  onChange={(e) =>
                    reportType === 'attendance'
                      ? updateExamHeader({ attendanceTeacherTitle: e.target.value })
                      : updateExamHeader({ teacherTitle: e.target.value })
                  }
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ទីកន្លែង (មុនកាលបរិច្ឆេទ)
                </label>
                <input
                  type="text"
                  value={examHeaderConfig.locationLabel}
                  onChange={(e) => updateExamHeader({ locationLabel: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-700">
              {isMonthlySemesterMatrix && (
                <>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={examHeaderConfig.useShortSubjectNames}
                      onChange={(e) =>
                        updateExamHeader({ useShortSubjectNames: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    <span className="font-semibold">ឈ្មោះមុខវិជ្ជាខ្លី (គណិត, គីមី, រូប, ខ្មែរ...)</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={examHeaderConfig.useSixTierGrades}
                      onChange={(e) =>
                        updateExamHeader({ useSixTierGrades: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    <span className="font-semibold">និទ្ទេស ៦ កម្រិត (A, B, C, D, E, F)</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={examHeaderConfig.verticalSubjectHeaders}
                      onChange={(e) =>
                        updateExamHeader({ verticalSubjectHeaders: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    <span className="font-semibold">អក្សរឈរមុខវិជ្ជា (A4 Portrait ១០+ មុខ)</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={examHeaderConfig.useCommaDecimal}
                      onChange={(e) =>
                        updateExamHeader({ useCommaDecimal: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    <span className="font-semibold">ក្បៀសទសភាគ (ឧ. 90,60)</span>
                  </label>
                </>
              )}

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={examHeaderConfig.showSignatures}
                  onChange={(e) =>
                    updateExamHeader({ showSignatures: e.target.checked })
                  }
                  className="rounded border-slate-300"
                />
                <span className="font-semibold">បង្ហាញហត្ថលេខាខាងក្រោម</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <span className="font-semibold">ទំហំតារាង៖</span>
                <select
                  value={examHeaderConfig.tableDensity}
                  onChange={(e) =>
                    updateExamHeader({
                      tableDensity: e.target.value as 'normal' | 'compact',
                    })
                  }
                  className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                >
                  <option value="normal">ធម្មតា (Normal)</option>
                  <option value="compact">បង្រួមសមនឹង A4 (Compact)</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <span className="font-semibold">ទិសក្រដាស៖</span>
                <select
                  value={activeOrientation}
                  onChange={(e) => {
                    const val = e.target.value as 'portrait' | 'landscape';
                    if (reportType === 'attendance') {
                      setAttendanceOrientation(val);
                    } else {
                      updateExamHeader({ orientation: val });
                    }
                  }}
                  className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                >
                  <option value="portrait">បញ្ឈរ (Portrait)</option>
                  <option value="landscape">ផ្ដេក (Landscape)</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {/* Printable Official Document Body */}
        {isMonthlySemesterMatrix ? (
          <div
            id="official-print-sheet"
            className={`print-sheet bg-white text-black mx-auto sm:p-6 print:max-w-none print:p-0 box-border ${
              examHeaderConfig.orientation === 'landscape'
                ? 'w-full max-w-[297mm]'
                : 'w-full max-w-[210mm]'
            }`}
          >
            <style>{`
              @page {
                size: A4 ${examHeaderConfig.orientation};
                margin: 8mm 10mm;
              }
              .monthly-semester-table {
                width: 100%;
                border-collapse: collapse;
                color: #000000;
                font-family: "Khmer OS Battambang", "Battambang", "Times New Roman", serif;
                font-size: ${examHeaderConfig.tableDensity === 'compact' ? '10.5px' : '12px'};
              }
              .monthly-semester-table th,
              .monthly-semester-table td {
                border: 1px solid #000000;
                line-height: 1.4 !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .monthly-semester-table.is-compact th,
              .monthly-semester-table.is-compact td {
                padding: 2px 4px !important;
              }
              .monthly-semester-table thead {
                display: table-header-group;
              }
              .monthly-semester-table tr {
                page-break-inside: avoid;
                break-inside: avoid;
              }
              .ms-yellow-th {
                background-color: #ffff00 !important;
                color: #000000 !important;
              }
              .ms-blue-th {
                background-color: #d9e1f2 !important;
                color: #000000 !important;
              }
              .ms-vertical-th {
                writing-mode: vertical-rl;
                transform: rotate(180deg);
                white-space: nowrap;
                padding: 6px 2px !important;
                height: 82px;
                vertical-align: middle;
              }
              @media print {
                .monthly-semester-table {
                  font-size: ${examHeaderConfig.tableDensity === 'compact' ? '8.8pt' : '10.5pt'} !important;
                }
                .monthly-semester-table th,
                .monthly-semester-table td {
                  border: 1px solid #000000 !important;
                  padding-top: ${examHeaderConfig.tableDensity === 'compact' ? '2px' : '3px'} !important;
                  padding-bottom: ${examHeaderConfig.tableDensity === 'compact' ? '2px' : '3px'} !important;
                }
              }
            `}</style>

            {/* Top Center Kingdom & Motto */}
            <div className="text-center">
              {examHeaderConfig.kingdomTitle.trim() && (
                <div className="font-moul text-[13.5px] text-black leading-[1.85]">
                  {examHeaderConfig.kingdomTitle}
                </div>
              )}
              {examHeaderConfig.mottoTitle.trim() && (
                <div className="font-moul text-[13px] text-black leading-[1.85]">
                  {examHeaderConfig.mottoTitle}
                </div>
              )}
              <div className="flex justify-center my-0.5 select-none pointer-events-none">
                <svg
                  viewBox="0 0 180 14"
                  className="w-32 h-3 text-black"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <line x1="8" y1="7" x2="72" y2="7" stroke="#000000" strokeWidth="1" />
                  <line x1="108" y1="7" x2="172" y2="7" stroke="#000000" strokeWidth="1" />
                  <circle cx="72" cy="7" r="1.5" fill="#000000" />
                  <circle cx="108" cy="7" r="1.5" fill="#000000" />
                  <polygon points="90,2 95,7 90,12 85,7" fill="#000000" />
                </svg>
              </div>
            </div>

            {/* Top Left Department & School */}
            <div className="text-left mt-1 mb-2 space-y-0.5">
              {examHeaderConfig.departmentTitle.trim() && (
                <div className="font-moul text-[12px] text-black leading-[1.85]">
                  {examHeaderConfig.departmentTitle}
                </div>
              )}
              {examHeaderConfig.schoolTitle.trim() && (
                <div className="font-moul text-[12px] text-black leading-[1.85]">
                  {examHeaderConfig.schoolTitle}
                </div>
              )}
            </div>

            {/* Document Title */}
            <div className="text-center mt-1 mb-3 space-y-0.5">
              <div className="font-moul text-[15px] sm:text-[16px] text-black leading-[1.9]">
                {examHeaderConfig.customTitle.trim()
                  ? examHeaderConfig.customTitle
                  : `តារាងពិន្ទុ និងចំណាត់ថ្នាក់សិស្ស ${data.exam?.title || ''} (${data.classInfo?.name || ''})`}
              </div>
              {examHeaderConfig.academicYearText.trim() && (
                <div className="font-moul text-[12.5px] text-black leading-[1.85]">
                  {examHeaderConfig.academicYearText}
                </div>
              )}
            </div>

            {/* Monthly / Semester Score Table matching uploaded template */}
            {(() => {
              const subjectsList: any[] = data.subjects || [];
              const studentsList: any[] = data.students || [];
              const resultsList: any[] = data.results || [];
              const avgSubjectMax =
                subjectsList.length > 0 && data.totalMaxPossibleScore
                  ? data.totalMaxPossibleScore / subjectsList.length
                  : data.exam?.maxScorePerSubject || 50;

              return (
                <table
                  className={`monthly-semester-table ${
                    examHeaderConfig.tableDensity === 'compact' ? 'is-compact' : ''
                  }`}
                >
                  <thead>
                    <tr>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[46px]">
                        ល.រ
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2.5 py-2 text-center font-bold min-w-[130px]">
                        ឈ្មោះសិស្ស
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[40px]">
                        ភេទ
                      </th>
                      <th
                        colSpan={subjectsList.length}
                        className="ms-yellow-th px-2 py-1.5 text-center font-bold"
                      >
                        មុខវិជ្ជា
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[68px] whitespace-nowrap">
                        ពិន្ទុសរុប
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[72px] whitespace-nowrap">
                        មធ្យមភាគ
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[52px] whitespace-nowrap">
                        និទ្ទេស
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[54px] whitespace-nowrap">
                        ចំ.ថ្នាក់
                      </th>
                    </tr>
                    <tr>
                      {subjectsList.map((sbj: any) => (
                        <th
                          key={sbj.id}
                          className={`ms-blue-th px-1.5 py-1.5 text-center font-bold ${
                            examHeaderConfig.verticalSubjectHeaders
                              ? 'ms-vertical-th'
                              : 'whitespace-nowrap'
                          }`}
                        >
                          {examHeaderConfig.useShortSubjectNames
                            ? abbreviateSubjectName(sbj.nameKm)
                            : sbj.nameKm}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {resultsList.length > 0 ? (
                      resultsList.map((res: any, idx: number) => {
                        const stu = studentsList.find((s: any) => s.id === res.studentId);
                        const avgNum =
                          typeof res.average === 'number'
                            ? res.average
                            : Number(res.average) || 0;
                        const gradeLetter = examHeaderConfig.useSixTierGrades
                          ? getSixTierGradeLetter(avgNum, avgSubjectMax)
                          : res.gradeLetter;

                        return (
                          <tr key={res.id || idx}>
                            <td className="px-2 py-1 text-center font-english tabular-nums">
                              {String(idx + 1).padStart(3, '0')}
                            </td>
                            <td className="px-2.5 py-1 text-center whitespace-nowrap font-medium">
                              {res.studentName || stu?.khmerName || ''}
                            </td>
                            <td className="px-2 py-1 text-center">
                              {getShortKhmerGender(stu?.gender || res.gender)}
                            </td>
                            {subjectsList.map((sbj: any) => (
                              <td
                                key={sbj.id}
                                className="px-1.5 py-1 text-center font-english tabular-nums"
                              >
                                {formatScoreClean(
                                  res.scores?.[sbj.id],
                                  examHeaderConfig.useCommaDecimal
                                )}
                              </td>
                            ))}
                            <td className="px-2 py-1 text-center font-english tabular-nums font-semibold">
                              {formatScoreClean(
                                res.totalScore,
                                examHeaderConfig.useCommaDecimal
                              )}
                            </td>
                            <td className="px-2 py-1 text-center font-english tabular-nums font-semibold">
                              {formatAverageDisplay(
                                avgNum,
                                examHeaderConfig.useCommaDecimal
                              )}
                            </td>
                            <td className="px-2 py-1 text-center font-english font-bold">
                              {gradeLetter}
                            </td>
                            <td className="px-2 py-1 text-center font-english font-bold">
                              {res.rank}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td
                          colSpan={7 + subjectsList.length}
                          className="py-6 text-center text-slate-500"
                        >
                          មិនទាន់មានទិន្នន័យសិស្សក្នុងថ្នាក់នេះនៅឡើយទេ
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              );
            })()}

            {examHeaderConfig.showSignatures && (
              <div className="signature-block mt-8 pt-2 grid grid-cols-2 text-center text-xs text-black">
                <div className="space-y-1">
                  <div className="font-semibold">បានឃើញ និងពិនិត្យត្រឹមត្រូវ</div>
                  <div className="font-moul text-[11px] leading-[1.9]">
                    {examHeaderConfig.directorTitle}
                  </div>
                  <div className="h-16" />
                </div>
                <div className="space-y-1">
                  <div>
                    {examHeaderConfig.locationLabel || 'ស្ទឹងត្រង់'}, {khmerDateStr}
                  </div>
                  <div className="font-moul text-[11px] leading-[1.9]">
                    {examHeaderConfig.teacherTitle}
                  </div>
                  <div className="h-16" />
                </div>
              </div>
            )}
          </div>
        ) : (
        <div
          id="official-print-sheet"
          className={`print-sheet bg-white text-black mx-auto sm:p-6 print:max-w-none print:p-0 box-border ${
            activeOrientation === 'landscape' ? 'w-full max-w-[297mm]' : 'w-full max-w-[210mm]'
          }`}
        >
          <style>{`
            @page {
              size: A4 ${activeOrientation};
              margin: 8mm 10mm;
            }
            .monthly-semester-table {
              width: 100%;
              border-collapse: collapse;
              color: #000000;
              font-family: "Khmer OS Battambang", "Battambang", "Times New Roman", serif;
              font-size: ${examHeaderConfig.tableDensity === 'compact' ? '10.2px' : '11.5px'};
            }
            .monthly-semester-table th,
            .monthly-semester-table td {
              border: 1px solid #000000;
              line-height: 1.4 !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .monthly-semester-table.is-compact th,
            .monthly-semester-table.is-compact td {
              padding: 2px 4px !important;
            }
            .monthly-semester-table thead {
              display: table-header-group;
            }
            .monthly-semester-table tr {
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .ms-yellow-th {
              background-color: #ffff00 !important;
              color: #000000 !important;
            }
            .ms-blue-th {
              background-color: #d9e1f2 !important;
              color: #000000 !important;
            }
            @media print {
              .monthly-semester-table {
                font-size: ${examHeaderConfig.tableDensity === 'compact' ? '8.5pt' : '9.8pt'} !important;
              }
              .monthly-semester-table th,
              .monthly-semester-table td {
                border: 1px solid #000000 !important;
                padding-top: ${examHeaderConfig.tableDensity === 'compact' ? '2px' : '3px'} !important;
                padding-bottom: ${examHeaderConfig.tableDensity === 'compact' ? '2px' : '3px'} !important;
              }
            }
          `}</style>

          {/* Top Center Kingdom & Motto */}
          <div className="text-center">
            {examHeaderConfig.kingdomTitle.trim() && (
              <div className="font-moul text-[13.5px] text-black leading-[1.85]">
                {examHeaderConfig.kingdomTitle}
              </div>
            )}
            {examHeaderConfig.mottoTitle.trim() && (
              <div className="font-moul text-[13px] text-black leading-[1.85]">
                {examHeaderConfig.mottoTitle}
              </div>
            )}
            <div className="flex justify-center my-0.5 select-none pointer-events-none">
              <svg
                viewBox="0 0 180 14"
                className="w-32 h-3 text-black"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <line x1="8" y1="7" x2="72" y2="7" stroke="#000000" strokeWidth="1" />
                <line x1="108" y1="7" x2="172" y2="7" stroke="#000000" strokeWidth="1" />
                <circle cx="72" cy="7" r="1.5" fill="#000000" />
                <circle cx="108" cy="7" r="1.5" fill="#000000" />
                <polygon points="90,2 95,7 90,12 85,7" fill="#000000" />
              </svg>
            </div>
          </div>

          {/* Top Left Department & School + Optional Seal */}
          <div className="flex items-start justify-between mt-1 mb-2 gap-3">
            <div className="text-left space-y-0.5">
              {examHeaderConfig.departmentTitle.trim() && (
                <div className="font-moul text-[12px] text-black leading-[1.85]">
                  {examHeaderConfig.departmentTitle}
                </div>
              )}
              {examHeaderConfig.schoolTitle.trim() && (
                <div className="font-moul text-[12px] text-black leading-[1.85]">
                  {examHeaderConfig.schoolTitle}
                </div>
              )}
            </div>
            <div className="w-12 h-12 aspect-square shrink-0 rounded-full bg-white overflow-hidden flex items-center justify-center">
              <img
                src={SCHOOL_LOGO_URL}
                alt="Logo វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់"
                className="w-full h-full object-contain rounded-full"
              />
            </div>
          </div>

          {/* Document Title */}
          <div className="text-center mt-1 mb-3 space-y-0.5">
            <div className="font-moul text-[15px] sm:text-[16px] text-black leading-[1.9]">
              {reportType === 'attendance'
                ? examHeaderConfig.attendanceCustomTitle.trim()
                  ? examHeaderConfig.attendanceCustomTitle
                  : data.reportSubType === 'yearly_12months'
                  ? `តារាងសរុបអវត្តមានសិស្សគ្រប់ខែទាំង ១២ (${data.className || 'គ្រប់ថ្នាក់'})`
                  : `របាយការណ៍វត្តមាន និងអវត្តមានសិស្ស (${data.className || 'គ្រប់ថ្នាក់'})`
                : examHeaderConfig.customTitle.trim()
                ? examHeaderConfig.customTitle
                : 'ព្រឹត្តិបត្រពិន្ទុ និងចំណាត់ថ្នាក់សិស្សផ្លូវការ'}
            </div>
            {examHeaderConfig.academicYearText.trim() && (
              <div className="font-moul text-[12px] text-black leading-[1.85]">
                {examHeaderConfig.academicYearText}
              </div>
            )}
          </div>

          {/* Report Type 1: Attendance Sheet (Unified Yellow/Blue Official Table Style) */}
          {reportType === 'attendance' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-1.5 border border-black bg-[#f8fafc]">
                <div>
                  រយៈពេល/កាលបរិច្ឆេទ៖{' '}
                  <strong>{data.periodTitle || formatKhmerDate(data.date || todayStr)}</strong>
                </div>
                <div>
                  ថ្នាក់រៀន៖{' '}
                  <strong>
                    {data.className || (data.classId === 'all' ? 'គ្រប់ថ្នាក់' : data.classId)}
                  </strong>
                </div>
                <div>
                  ភាគរយវត្តមាន៖ <strong>{data.stats?.attendanceRate ?? 100}%</strong>
                </div>
              </div>

              {data.reportSubType === 'yearly_12months' && Array.isArray(data.studentSummaries) ? (
                <table className="monthly-semester-table">
                  <thead>
                    <tr>
                      <th rowSpan={2} className="ms-yellow-th px-1.5 py-2 text-center font-bold w-[38px]">
                        ល.រ
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold min-w-[120px]">
                        ឈ្មោះសិស្ស
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-1.5 py-2 text-center font-bold w-[34px]">
                        ភេទ
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-1.5 py-2 text-center font-bold whitespace-nowrap">
                        ថ្នាក់
                      </th>
                      <th
                        colSpan={KHMER_MONTHS.length}
                        className="ms-yellow-th px-2 py-1.5 text-center font-bold"
                      >
                        ចំនួនអវត្តមានប្រចាំខែ (១២ ខែ)
                      </th>
                      <th colSpan={3} className="ms-yellow-th px-2 py-1.5 text-center font-bold">
                        សរុបប្រចាំឆ្នាំ
                      </th>
                    </tr>
                    <tr>
                      {KHMER_MONTHS.map((m) => (
                        <th
                          key={m.value}
                          className="ms-blue-th px-1 py-1.5 text-center font-bold whitespace-nowrap"
                        >
                          {m.name}
                        </th>
                      ))}
                      <th className="ms-blue-th px-1.5 py-1.5 text-center font-bold whitespace-nowrap">
                        ច្បាប់
                      </th>
                      <th className="ms-blue-th px-1.5 py-1.5 text-center font-bold whitespace-nowrap">
                        ឥតច្បាប់
                      </th>
                      <th className="ms-blue-th px-1.5 py-1.5 text-center font-bold whitespace-nowrap">
                        សរុប
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.studentSummaries.map((item: any, idx: number) => {
                      const excTotal = item.stats?.absentPermission ?? 0;
                      const unexcTotal = item.stats?.absentNoPermission ?? 0;
                      const yearTotal = excTotal + unexcTotal;
                      return (
                        <tr key={idx}>
                          <td className="px-1.5 py-1 text-center font-english tabular-nums">
                            {String(idx + 1).padStart(3, '0')}
                          </td>
                          <td className="px-2 py-1 text-center font-medium whitespace-nowrap">
                            {item.student?.khmerName || ''}
                          </td>
                          <td className="px-1.5 py-1 text-center">
                            {getShortKhmerGender(item.student?.gender)}
                          </td>
                          <td className="px-1.5 py-1 text-center whitespace-nowrap">
                            {item.className}
                          </td>
                          {KHMER_MONTHS.map((m) => {
                            const cell = item.monthlyAbsences?.[m.value] || { total: 0 };
                            return (
                              <td
                                key={m.value}
                                className="px-1 py-1 text-center font-english tabular-nums"
                              >
                                {cell.total === 0 ? '-' : cell.total}
                              </td>
                            );
                          })}
                          <td className="px-1.5 py-1 text-center font-english tabular-nums">
                            {excTotal}
                          </td>
                          <td className="px-1.5 py-1 text-center font-english tabular-nums font-bold">
                            {unexcTotal}
                          </td>
                          <td className="px-1.5 py-1 text-center font-english tabular-nums font-bold">
                            {yearTotal}
                          </td>
                        </tr>
                      );
                    })}
                    {data.studentSummaries.length === 0 && (
                      <tr>
                        <td colSpan={19} className="py-6 text-center text-slate-500">
                          មិនទាន់មានទិន្នន័យសិស្សនៅឡើយទេ
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (data.reportSubType === 'monthly' ||
                  !Array.isArray(data.records) ||
                  data.records.length === 0) &&
                Array.isArray(data.studentSummaries) ? (
                <table className="monthly-semester-table">
                  <thead>
                    <tr>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[44px]">
                        ល.រ
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[90px]">
                        អត្តលេខ
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2.5 py-2 text-center font-bold min-w-[130px]">
                        ឈ្មោះសិស្ស
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-1.5 py-2 text-center font-bold w-[38px]">
                        ភេទ
                      </th>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold whitespace-nowrap">
                        ថ្នាក់
                      </th>
                      <th colSpan={5} className="ms-yellow-th px-2 py-1.5 text-center font-bold">
                        ស្ថិតិវត្តមាន និងអវត្តមាន
                      </th>
                    </tr>
                    <tr>
                      <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                        មានវត្តមាន
                      </th>
                      <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                        មានច្បាប់
                      </th>
                      <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                        ឥតច្បាប់
                      </th>
                      <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                        មកយឺត
                      </th>
                      <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                        ភាគរយ (%)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.studentSummaries.map((item: any, idx: number) => (
                      <tr key={idx}>
                        <td className="px-2 py-1 text-center font-english tabular-nums">
                          {String(idx + 1).padStart(3, '0')}
                        </td>
                        <td className="px-2 py-1 text-center font-english">
                          {item.student?.studentId || '—'}
                        </td>
                        <td className="px-2.5 py-1 text-center font-medium whitespace-nowrap">
                          {item.student?.khmerName || ''}
                        </td>
                        <td className="px-1.5 py-1 text-center">
                          {getShortKhmerGender(item.student?.gender)}
                        </td>
                        <td className="px-2 py-1 text-center whitespace-nowrap">
                          {item.className}
                        </td>
                        <td className="px-2 py-1 text-center font-english tabular-nums">
                          {item.stats?.present ?? 0}
                        </td>
                        <td className="px-2 py-1 text-center font-english tabular-nums">
                          {item.stats?.absentPermission ?? 0}
                        </td>
                        <td className="px-2 py-1 text-center font-english tabular-nums font-bold">
                          {item.stats?.absentNoPermission ?? 0}
                        </td>
                        <td className="px-2 py-1 text-center font-english tabular-nums">
                          {item.stats?.late ?? 0}
                        </td>
                        <td className="px-2 py-1 text-center font-english tabular-nums font-bold">
                          {item.stats?.attendanceRate ?? 100}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="monthly-semester-table">
                  <thead>
                    <tr>
                      <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[44px]">
                        ល.រ
                      </th>
                      <th colSpan={4} className="ms-yellow-th px-2 py-1.5 text-center font-bold">
                        ព័ត៌មានសិស្ស
                      </th>
                      <th colSpan={3} className="ms-yellow-th px-2 py-1.5 text-center font-bold">
                        កំណត់ត្រាវត្តមាន
                      </th>
                    </tr>
                    <tr>
                      <th className="ms-blue-th px-2 py-1.5 text-center font-bold w-[86px] whitespace-nowrap">
                        អត្តលេខ
                      </th>
                      <th className="ms-blue-th px-2.5 py-1.5 text-center font-bold whitespace-nowrap">
                        ឈ្មោះសិស្ស
                      </th>
                      <th className="ms-blue-th px-1.5 py-1.5 text-center font-bold w-[38px] whitespace-nowrap">
                        ភេទ
                      </th>
                      <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                        ថ្នាក់
                      </th>
                      <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                        កាលបរិច្ឆេទ
                      </th>
                      <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                        ស្ថានភាពវត្តមាន
                      </th>
                      <th className="ms-blue-th px-2.5 py-1.5 text-center font-bold whitespace-nowrap">
                        មូលហេតុ
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.records?.map((r: any, idx: number) => {
                      const badge = getAttendanceStatusBadge(r.status);
                      return (
                        <tr key={idx}>
                          <td className="px-2 py-1 text-center font-english tabular-nums">
                            {String(idx + 1).padStart(3, '0')}
                          </td>
                          <td className="px-2 py-1 text-center font-english">
                            {r.studentCode || '—'}
                          </td>
                          <td className="px-2.5 py-1 text-center font-medium whitespace-nowrap">
                            {r.studentName}
                          </td>
                          <td className="px-1.5 py-1 text-center">
                            {getShortKhmerGender(r.gender)}
                          </td>
                          <td className="px-2 py-1 text-center whitespace-nowrap">
                            {r.className || '—'}
                          </td>
                          <td className="px-2 py-1 text-center whitespace-nowrap">
                            {formatKhmerDate(r.date)}
                          </td>
                          <td className="px-2 py-1 text-center font-semibold">
                            {badge.label}
                          </td>
                          <td className="px-2.5 py-1 text-left">
                            {r.reason || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Report Type 2: Individual / Summary Exam Report Card */}
          {reportType === 'exam' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-1.5 border border-black bg-[#f8fafc]">
                <div>
                  សម័យប្រឡង៖ <strong>{data.exam?.title || 'ការប្រឡងប្រចាំខែ'}</strong>
                </div>
                <div>
                  ថ្នាក់រៀន៖ <strong>{data.classInfo?.name || 'ថ្នាក់ទី ៧ ក'}</strong>
                </div>
                <div>
                  បន្ទប់៖ <strong>{data.classInfo?.roomNumber || '១០១'}</strong>
                </div>
              </div>

              <table className="monthly-semester-table">
                <thead>
                  <tr>
                    <th rowSpan={2} className="ms-yellow-th px-2 py-2 text-center font-bold w-[44px]">
                      ល.រ
                    </th>
                    <th colSpan={3} className="ms-yellow-th px-2 py-1.5 text-center font-bold">
                      ព័ត៌មានសិស្ស
                    </th>
                    <th colSpan={5} className="ms-yellow-th px-2 py-1.5 text-center font-bold">
                      លទ្ធផលប្រឡង
                    </th>
                  </tr>
                  <tr>
                    <th className="ms-blue-th px-2 py-1.5 text-center font-bold w-[86px] whitespace-nowrap">
                      អត្តលេខ
                    </th>
                    <th className="ms-blue-th px-2.5 py-1.5 text-center font-bold whitespace-nowrap">
                      ឈ្មោះសិស្ស
                    </th>
                    <th className="ms-blue-th px-1.5 py-1.5 text-center font-bold w-[38px] whitespace-nowrap">
                      ភេទ
                    </th>
                    <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                      ពិន្ទុសរុប
                    </th>
                    <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                      មធ្យមភាគ
                    </th>
                    <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                      និទ្ទេស
                    </th>
                    <th className="ms-blue-th px-2 py-1.5 text-center font-bold whitespace-nowrap">
                      ចំ.ថ្នាក់
                    </th>
                    <th className="ms-blue-th px-2.5 py-1.5 text-center font-bold whitespace-nowrap">
                      ការវាយតម្លៃ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.results && data.results.length > 0 ? (
                    data.results.map((res: any, idx: number) => (
                      <tr key={idx}>
                        <td className="px-2 py-1 text-center font-english tabular-nums">
                          {String(idx + 1).padStart(3, '0')}
                        </td>
                        <td className="px-2 py-1 text-center font-english whitespace-nowrap">
                          {res.studentCode || data.student?.studentId || res.studentId || '—'}
                        </td>
                        <td className="px-2.5 py-1 text-center font-medium whitespace-nowrap">
                          {res.studentName}
                        </td>
                        <td className="px-1.5 py-1 text-center">
                          {getShortKhmerGender(data.student?.gender || res.gender)}
                        </td>
                        <td className="px-2 py-1 text-center font-english tabular-nums font-semibold">
                          {formatScoreClean(res.totalScore)}
                        </td>
                        <td className="px-2 py-1 text-center font-english tabular-nums font-semibold">
                          {typeof res.average === 'number' ? res.average.toFixed(2) : res.average}
                        </td>
                        <td className="px-2 py-1 text-center font-english font-bold">
                          {res.gradeLetter}
                        </td>
                        <td className="px-2 py-1 text-center font-english font-bold whitespace-nowrap">
                          {res.rank}
                        </td>
                        <td className="px-2.5 py-1 text-left">
                          {res.remarks}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-400">
                        មិនទាន់មានទិន្នន័យសិស្សក្នុងថ្នាក់នេះនៅឡើយទេ
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Official Signatures Footer */}
          {examHeaderConfig.showSignatures && (
            <div className="signature-block mt-8 pt-2 grid grid-cols-2 text-center text-xs text-black">
              <div className="space-y-1">
                <div className="font-semibold">បានឃើញ និងពិនិត្យត្រឹមត្រូវ</div>
                <div className="font-moul text-[11px] leading-[1.9]">
                  {reportType === 'attendance'
                    ? examHeaderConfig.attendanceDirectorTitle
                    : examHeaderConfig.directorTitle}
                </div>
                <div className="h-16" />
              </div>
              <div className="space-y-1">
                <div>
                  {examHeaderConfig.locationLabel || 'ស្ទឹងត្រង់'}, {khmerDateStr}
                </div>
                <div className="font-moul text-[11px] leading-[1.9]">
                  {reportType === 'attendance'
                    ? examHeaderConfig.attendanceTeacherTitle
                    : examHeaderConfig.teacherTitle}
                </div>
                <div className="h-16" />
              </div>
            </div>
          )}
        </div>
        )}
      </div>
    </div>,
    document.body
  );
};
