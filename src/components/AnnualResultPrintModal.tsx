import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Printer,
  X,
  RotateCcw,
  Type,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Check,
  Download,
  FileText,
} from 'lucide-react';
import {
  AcademicYear,
  AttendanceRecord,
  Exam,
  ExamResult,
  SchoolClass,
  Student,
} from '../types/index.ts';
import {
  AnnualPrintHeaderConfig,
  DEFAULT_ANNUAL_HEADER_CONFIG,
  computeAnnualClassResults,
  loadAnnualHeaderConfig,
  loadAnnualRemarks,
  saveAnnualHeaderConfig,
  saveAnnualRemarks,
} from '../utils/annualReport.ts';
import { exportAnnualResultToExcel } from '../utils/excelExport.ts';
import { exportAnnualResultToWord } from '../utils/wordExport.ts';
import { SchoolPrintLevelSelector } from './SchoolPrintLevelSelector.tsx';

interface AnnualResultPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: SchoolClass[];
  students: Student[];
  exams: Exam[];
  examResults: ExamResult[];
  attendanceRecords: AttendanceRecord[];
  academicYears?: AcademicYear[];
  initialClassId?: string;
}

export const AnnualResultPrintModal: React.FC<AnnualResultPrintModalProps> = ({
  isOpen,
  onClose,
  classes,
  students,
  exams,
  examResults,
  attendanceRecords,
  academicYears = [],
  initialClassId,
}) => {
  const currentAcademicYearName =
    academicYears.find((y) => y.isCurrent)?.name ||
    academicYears[0]?.name ||
    '២០២៥-២០២៦';

  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialClassId || classes[0]?.id || ''
  );
  const [sem1ExamMode, setSem1ExamMode] = useState<string>('auto');
  const [sem2ExamMode, setSem2ExamMode] = useState<string>('auto');
  const [sortBy, setSortBy] = useState<'rank' | 'name'>('rank');
  const [showHeaderEditor, setShowHeaderEditor] = useState<boolean>(true);
  const [editingRemarkStudentId, setEditingRemarkStudentId] = useState<string | null>(null);

  const [headerConfig, setHeaderConfig] = useState<AnnualPrintHeaderConfig>(() =>
    loadAnnualHeaderConfig(currentAcademicYearName)
  );
  const [customRemarks, setCustomRemarks] = useState<Record<string, string>>(() =>
    loadAnnualRemarks()
  );

  const kingdomInputRef = useRef<HTMLInputElement>(null);
  const mottoInputRef = useRef<HTMLInputElement>(null);
  const departmentInputRef = useRef<HTMLInputElement>(null);
  const schoolInputRef = useRef<HTMLInputElement>(null);
  const officeInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const classOverrideInputRef = useRef<HTMLInputElement>(null);
  const yearInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && initialClassId) {
      setSelectedClassId(initialClassId);
    }
  }, [isOpen, initialClassId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingRemarkStudentId) {
          setEditingRemarkStudentId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, editingRemarkStudentId]);

  useEffect(() => {
    if (isOpen) {
      document.body.classList.add('modal-print-active');
    } else {
      document.body.classList.remove('modal-print-active');
    }
    return () => {
      document.body.classList.remove('modal-print-active');
    };
  }, [isOpen]);

  const currentClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0],
    [classes, selectedClassId]
  );

  const updateHeader = (patch: Partial<AnnualPrintHeaderConfig>) => {
    setHeaderConfig((prev) => {
      const next = { ...prev, ...patch };
      saveAnnualHeaderConfig(next);
      return next;
    });
  };

  const handleResetHeaders = () => {
    const resetConfig: AnnualPrintHeaderConfig = {
      ...DEFAULT_ANNUAL_HEADER_CONFIG,
      academicYearText: `ឆ្នាំសិក្សា ${currentAcademicYearName.replace('-', ' - ')}`,
    };
    setHeaderConfig(resetConfig);
    saveAnnualHeaderConfig(resetConfig);
  };

  const updateRemark = (studentId: string, text: string) => {
    setCustomRemarks((prev) => {
      const next = { ...prev };
      if (text.trim()) {
        next[studentId] = text;
      } else {
        delete next[studentId];
      }
      saveAnnualRemarks(next);
      return next;
    });
  };

  const annualSummary = useMemo(
    () =>
      computeAnnualClassResults({
        classInfo: currentClass,
        students,
        exams,
        examResults,
        attendanceRecords,
        sem1ExamMode,
        sem2ExamMode,
        sortBy,
        customRemarks,
      }),
    [
      currentClass,
      students,
      exams,
      examResults,
      attendanceRecords,
      sem1ExamMode,
      sem2ExamMode,
      sortBy,
      customRemarks,
    ]
  );

  if (!isOpen) return null;

  const displayedClassLabel = headerConfig.classLabelOverride.trim()
    ? headerConfig.classLabelOverride.trim()
    : currentClass?.name || '';

  const focusField = (ref: React.RefObject<HTMLInputElement | null>) => {
    setShowHeaderEditor(true);
    setTimeout(() => {
      ref.current?.focus();
      ref.current?.select();
    }, 40);
  };

  const handlePrint = () => {
    setEditingRemarkStudentId(null);
    document.body.classList.add('modal-print-active');
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const semester1Exams = exams.filter(
    (e) => e.semester === 'ឆមាសទី ១' || e.type === 'semester'
  );
  const semester2Exams = exams.filter(
    (e) => e.semester === 'ឆមាសទី ២' || e.type === 'semester'
  );

  return createPortal(
    <div
      id="official-print-modal-overlay"
      className="fixed inset-0 bg-slate-900/75 z-50 flex items-start justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain touch-pan-y print:p-0 print:bg-white print:static"
    >
      <div
        id="official-print-modal-card"
        className="bg-white rounded-2xl max-w-5xl w-full p-3 sm:p-6 shadow-2xl my-2 sm:my-6 overflow-x-auto print:overflow-visible print:shadow-none print:p-0 print:my-0 print:max-w-none"
      >
        {/* Top Action Bar (Non-printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-950 text-amber-400 flex items-center justify-center shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-moul text-slate-900">
                គម្រូព្រីនតារាងលទ្ធផលប្រចាំឆ្នាំ (A4)
              </h3>
              <p className="text-[11px] text-slate-500">
                ចុចលើអក្សរពុម្ពខាងលើ ឬប្រើប្រអប់ខាងក្រោមដើម្បីកែប្រែក្បាលទំព័រមុនពេលបោះពុម្ព
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHeaderEditor((v) => !v)}
              className={`px-3.5 py-2 text-xs font-bold rounded-xl border transition-colors flex items-center gap-1.5 cursor-pointer ${
                showHeaderEditor
                  ? 'bg-amber-50 text-amber-950 border-amber-300'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Type className="w-3.5 h-3.5 text-amber-600" />
              <span>កែអក្សរពុម្ពខាងលើ</span>
              {showHeaderEditor ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                exportAnnualResultToExcel({
                  summary: annualSummary,
                  classLabel: displayedClassLabel,
                  headerConfig,
                })
              }
              className="px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportAnnualResultToWord({
                  summary: annualSummary,
                  classLabel: displayedClassLabel,
                  headerConfig,
                })
              }
              className="px-3.5 py-2 text-xs font-bold bg-sky-700 hover:bg-sky-800 text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Word (.docx)</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>បោះពុម្ព (Print / Save PDF)</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="បិទ"
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* School Level Quick Selector */}
        <SchoolPrintLevelSelector
          currentSchoolTitle={headerConfig.schoolTitle}
          onSelectPreset={(preset) =>
            updateHeader({
              schoolTitle: preset.schoolTitle,
              departmentTitle: preset.departmentTitle,
              officeTitle: preset.officeTitle,
              directorTitle: preset.directorTitle,
            })
          }
          className="mt-3 mb-2"
        />

        {/* Non-Printing Controls & Editable Top Header Panel */}
        {showHeaderEditor && (
          <div className="no-print mt-4 mb-5 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
                <SlidersHorizontal className="w-4 h-4 text-amber-600" />
                <span>កែសម្រួលអក្សរពុម្ពក្បាលទំព័រខាងលើ និងការកំណត់តារាង</span>
              </div>
              <button
                type="button"
                onClick={handleResetHeaders}
                className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>កំណត់អក្សរដើមឡើងវិញ</span>
              </button>
            </div>

            {/* Editable Header Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  បន្ទាត់កណ្ដាលទី ១ (ប្រទេស)
                </label>
                <input
                  ref={kingdomInputRef}
                  type="text"
                  value={headerConfig.kingdomTitle}
                  onChange={(e) => updateHeader({ kingdomTitle: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  បន្ទាត់កណ្ដាលទី ២ (បាវចនា)
                </label>
                <input
                  ref={mottoInputRef}
                  type="text"
                  value={headerConfig.mottoTitle}
                  onChange={(e) => updateHeader({ mottoTitle: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  មន្ទីរអប់រំ / ខេត្ត (ឆ្វេងទី ១)
                </label>
                <input
                  ref={departmentInputRef}
                  type="text"
                  value={headerConfig.departmentTitle}
                  onChange={(e) => updateHeader({ departmentTitle: e.target.value })}
                  placeholder="មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្ត..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ឈ្មោះសាលា / វិទ្យាល័យ (ឆ្វេងទី ២)
                </label>
                <input
                  ref={schoolInputRef}
                  type="text"
                  value={headerConfig.schoolTitle}
                  onChange={(e) => updateHeader({ schoolTitle: e.target.value })}
                  placeholder="វិទ្យាល័យ..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ចំណងជើងតារាង
                </label>
                <input
                  ref={titleInputRef}
                  type="text"
                  value={headerConfig.reportTitle}
                  onChange={(e) => updateHeader({ reportTitle: e.target.value })}
                  placeholder="តារាងលទ្ធផលពិន្ទុសិស្សប្រចាំឆ្នាំ"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  អក្សរថ្នាក់លើចំណងជើង (ទុកទទេ=ស្វ័យប្រវត្តិ)
                </label>
                <input
                  ref={classOverrideInputRef}
                  type="text"
                  value={headerConfig.classLabelOverride}
                  onChange={(e) => updateHeader({ classLabelOverride: e.target.value })}
                  placeholder={currentClass?.name || 'ថ្នាក់ទី...'}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ឆ្នាំសិក្សា
                </label>
                <input
                  ref={yearInputRef}
                  type="text"
                  value={headerConfig.academicYearText}
                  onChange={(e) => updateHeader({ academicYearText: e.target.value })}
                  placeholder="ឆ្នាំសិក្សា ២០២៥ - ២០២៦"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ការិយាល័យអប់រំ (បន្ថែម - បើមាន)
                </label>
                <input
                  ref={officeInputRef}
                  type="text"
                  value={headerConfig.officeTitle}
                  onChange={(e) => updateHeader({ officeTitle: e.target.value })}
                  placeholder="ទុកទទេបើមិនប្រើ"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Data Source, Class Filter, and Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200/80 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ជ្រើសរើសថ្នាក់រៀន
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.roomNumber})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ប្រភពពិន្ទុឆមាសទី ១
                </label>
                <select
                  value={sem1ExamMode}
                  onChange={(e) => setSem1ExamMode(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                >
                  <option value="auto">ស្វ័យប្រវត្តិ (ប្រឡងឆមាស ១ ឬ មធ្យមខែ)</option>
                  {semester1Exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ប្រភពពិន្ទុឆមាសទី ២
                </label>
                <select
                  value={sem2ExamMode}
                  onChange={(e) => setSem2ExamMode(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                >
                  <option value="auto">ស្វ័យប្រវត្តិ (ប្រឡងឆមាស ២ ឬ មធ្យមខែ)</option>
                  {semester2Exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  តម្រៀបបញ្ជីសិស្ស
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'rank' | 'name')}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-900 focus:outline-hidden"
                >
                  <option value="rank">តាមចំណាត់ថ្នាក់ (លេខ ១ ដល់ចុងក្រោយ)</option>
                  <option value="name">តាមលំដាប់ឈ្មោះ (ក - អ)</option>
                </select>
              </div>
            </div>

            {/* Optional Toggles */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={headerConfig.showOrnamentDivider}
                  onChange={(e) =>
                    updateHeader({ showOrnamentDivider: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                />
                <span className="font-semibold">បង្ហាញក្បាច់ខណ្ឌក្រោមបាវចនា</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={headerConfig.showSummaryRow}
                  onChange={(e) =>
                    updateHeader({ showSummaryRow: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                />
                <span className="font-semibold">បង្ហាញជួរសរុបស្ថិតិសិស្ស (ជាប់/ធ្លាក់)</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={headerConfig.showSignatures}
                  onChange={(e) =>
                    updateHeader({ showSignatures: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                />
                <span className="font-semibold">បង្ហាញហត្ថលេខានាយក និងគ្រូបន្ទុកថ្នាក់</span>
              </label>

              {headerConfig.showSignatures && (
                <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                  <input
                    type="text"
                    value={headerConfig.teacherTitle}
                    onChange={(e) => updateHeader({ teacherTitle: e.target.value })}
                    placeholder="គ្រូទទួលបន្ទុកប្រចាំថ្នាក់"
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    value={headerConfig.locationDateText}
                    onChange={(e) => updateHeader({ locationDateText: e.target.value })}
                    placeholder="ថ្ងៃទី...... ខែ............ ឆ្នាំ២០២៦"
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    value={headerConfig.directorTitle}
                    onChange={(e) => updateHeader({ directorTitle: e.target.value })}
                    placeholder="នាយកវិទ្យាល័យ..."
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================================================================
            PRINTABLE OFFICIAL ANNUAL RESULT SHEET (Matches Cambodian A4 Form)
           =================================================================== */}
        <div
          id="official-print-sheet"
          className="print-sheet bg-white text-black w-full max-w-[210mm] mx-auto px-3 sm:px-8 py-4 sm:py-6 border border-slate-200 rounded-lg shadow-xs print:border-none print:rounded-none print:shadow-none print:max-w-none print:px-0 print:py-0 box-border"
        >
          {/* Scoped print & vertical table header styles */}
          <style>{`
            .annual-print-table {
              width: 100%;
              border-collapse: collapse;
              color: #000000;
              font-family: "Khmer OS Battambang", "Battambang", "Times New Roman", serif;
              font-size: 11.5px;
            }
            .annual-print-table th,
            .annual-print-table td {
              border: 1px solid #000000;
              line-height: 1.45 !important;
            }
            .annual-print-table thead {
              display: table-header-group;
            }
            .annual-print-table tr {
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .annual-vertical-th {
              height: 92px;
              vertical-align: middle;
              text-align: center;
              padding: 4px 2px !important;
            }
            .annual-vertical-label {
              display: inline-block;
              writing-mode: vertical-rl;
              transform: rotate(180deg);
              white-space: nowrap;
              line-height: 1.5 !important;
              font-weight: 700;
              letter-spacing: 0;
            }
            @media print {
              .annual-print-table {
                font-size: 10.5pt !important;
              }
              .annual-print-table th,
              .annual-print-table td {
                border: 1px solid #000000 !important;
                line-height: 1.4 !important;
                padding-top: 2px !important;
                padding-bottom: 2px !important;
              }
              .annual-vertical-th {
                height: 86px !important;
                padding: 4px 2px !important;
              }
            }
          `}</style>

          {/* 1. Top Center: Kingdom & Motto (Click-to-edit on screen) */}
          <div className="text-center">
            {headerConfig.kingdomTitle.trim() && (
              <div
                onClick={() => focusField(kingdomInputRef)}
                title="ចុចដើម្បីកែប្រែ"
                className="font-moul text-[13.5px] sm:text-[14.5px] text-black leading-[1.85] cursor-pointer hover:bg-amber-50/70 rounded px-2 inline-block print:hover:bg-transparent print:cursor-default"
              >
                {headerConfig.kingdomTitle}
              </div>
            )}
            <div />
            {headerConfig.mottoTitle.trim() && (
              <div
                onClick={() => focusField(mottoInputRef)}
                title="ចុចដើម្បីកែប្រែ"
                className="font-moul text-[13px] sm:text-[14px] text-black leading-[1.85] cursor-pointer hover:bg-amber-50/70 rounded px-2 inline-block print:hover:bg-transparent print:cursor-default"
              >
                {headerConfig.mottoTitle}
              </div>
            )}

            {/* Traditional Black Khmer Tacteing Ornamental Divider */}
            {headerConfig.showOrnamentDivider && (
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
                  <path
                    d="M76 7C80 3 84 3 88 7C84 11 80 11 76 7Z"
                    stroke="#000000"
                    strokeWidth="1"
                    fill="#000000"
                    fillOpacity="0.2"
                  />
                  <path
                    d="M92 7C96 3 100 3 104 7C100 11 96 11 92 7Z"
                    stroke="#000000"
                    strokeWidth="1"
                    fill="#000000"
                    fillOpacity="0.2"
                  />
                  <polygon points="90,2 95,7 90,12 85,7" fill="#000000" />
                </svg>
              </div>
            )}
          </div>

          {/* 2. Top Left: Department & School Name (Click-to-edit on screen) */}
          <div className="text-left mt-1 mb-2 space-y-0.5">
            {headerConfig.departmentTitle.trim() && (
              <div>
                <span
                  onClick={() => focusField(departmentInputRef)}
                  title="ចុចដើម្បីកែប្រែ"
                  className="font-moul text-[12px] sm:text-[13px] text-black leading-[1.85] cursor-pointer hover:bg-amber-50/70 rounded px-1 -mx-1 inline-block print:hover:bg-transparent print:cursor-default"
                >
                  {headerConfig.departmentTitle}
                </span>
              </div>
            )}
            {headerConfig.officeTitle.trim() && (
              <div>
                <span
                  onClick={() => focusField(officeInputRef)}
                  title="ចុចដើម្បីកែប្រែ"
                  className="font-moul text-[12px] sm:text-[13px] text-black leading-[1.85] cursor-pointer hover:bg-amber-50/70 rounded px-1 -mx-1 inline-block print:hover:bg-transparent print:cursor-default"
                >
                  {headerConfig.officeTitle}
                </span>
              </div>
            )}
            {headerConfig.schoolTitle.trim() && (
              <div>
                <span
                  onClick={() => focusField(schoolInputRef)}
                  title="ចុចដើម្បីកែប្រែ"
                  className="font-moul text-[12px] sm:text-[13px] text-black leading-[1.85] cursor-pointer hover:bg-amber-50/70 rounded px-1 -mx-1 inline-block print:hover:bg-transparent print:cursor-default"
                >
                  {headerConfig.schoolTitle}
                </span>
              </div>
            )}
          </div>

          {/* 3. Centered Table Title & Academic Year */}
          <div className="text-center mt-1 mb-3 space-y-0.5">
            <div>
              <span
                onClick={() => focusField(titleInputRef)}
                title="ចុចដើម្បីកែប្រែចំណងជើង"
                className="font-moul text-[15px] sm:text-[16.5px] text-black leading-[1.9] cursor-pointer hover:bg-amber-50/70 rounded px-1.5 inline-block print:hover:bg-transparent print:cursor-default"
              >
                {headerConfig.reportTitle}
              </span>
              {displayedClassLabel && (
                <span
                  onClick={() => focusField(classOverrideInputRef)}
                  title="ចុចដើម្បីកែប្រែឈ្មោះថ្នាក់"
                  className="font-moul text-[15px] sm:text-[16.5px] text-black leading-[1.9] ml-2 cursor-pointer hover:bg-amber-50/70 rounded px-1 inline-block print:hover:bg-transparent print:cursor-default"
                >
                  {displayedClassLabel}
                </span>
              )}
            </div>
            {headerConfig.academicYearText.trim() && (
              <div>
                <span
                  onClick={() => focusField(yearInputRef)}
                  title="ចុចដើម្បីកែប្រែឆ្នាំសិក្សា"
                  className="font-moul text-[12.5px] sm:text-[13.5px] text-black leading-[1.85] cursor-pointer hover:bg-amber-50/70 rounded px-1.5 inline-block print:hover:bg-transparent print:cursor-default"
                >
                  {headerConfig.academicYearText}
                </span>
              </div>
            )}
          </div>

          {/* 4. Official Annual Result Table */}
          <table className="annual-print-table">
            <thead>
              <tr>
                <th rowSpan={2} className="w-[30px] text-center font-bold px-1 py-1">
                  ល.រ
                </th>
                <th rowSpan={2} className="min-w-[130px] text-center font-bold px-2 py-1">
                  គោត្តនាម-នាម
                </th>
                <th rowSpan={2} className="w-[42px] text-center font-bold px-1 py-1">
                  ភេទ
                </th>
                <th rowSpan={2} className="annual-vertical-th w-[44px]">
                  <span className="annual-vertical-label">ប្រចាំឆមាសទី ១</span>
                </th>
                <th rowSpan={2} className="annual-vertical-th w-[44px]">
                  <span className="annual-vertical-label">ប្រចាំឆមាសទី ២</span>
                </th>
                <th rowSpan={2} className="annual-vertical-th w-[44px]">
                  <span className="annual-vertical-label">មធ្យម</span>
                </th>
                <th rowSpan={2} className="annual-vertical-th w-[40px]">
                  <span className="annual-vertical-label">ចំណាត់ថ្នាក់</span>
                </th>
                <th rowSpan={2} className="annual-vertical-th w-[36px]">
                  <span className="annual-vertical-label">និទ្ទេស</span>
                </th>
                <th rowSpan={2} className="annual-vertical-th w-[44px]">
                  <span className="annual-vertical-label">លទ្ធផល</span>
                </th>
                <th colSpan={3} className="text-center font-bold px-1 py-1">
                  ចំនួនអវត្តមាន
                </th>
                <th rowSpan={2} className="annual-vertical-th w-[56px]">
                  <span className="annual-vertical-label">ផ្សេងៗ</span>
                </th>
              </tr>
              <tr>
                <th className="w-[28px] text-center font-bold px-1 py-1">ច្ប</th>
                <th className="w-[36px] text-center font-bold px-1 py-1 whitespace-nowrap">
                  អ.ច្ប
                </th>
                <th className="w-[34px] text-center font-bold px-1 py-1">សរុប</th>
              </tr>
            </thead>
            <tbody>
              {annualSummary.rows.length > 0 ? (
                annualSummary.rows.map((row, idx) => {
                  const isEditingRemark = editingRemarkStudentId === row.studentId;
                  return (
                    <tr key={row.studentId}>
                      <td className="text-center px-1 py-[3px] font-english">
                        {idx + 1}
                      </td>
                      <td className="text-left px-2 py-[3px] whitespace-nowrap font-medium">
                        {row.khmerName}
                      </td>
                      <td className="text-center px-1 py-[3px] whitespace-nowrap">
                        {row.gender}
                      </td>
                      <td className="text-center px-1.5 py-[3px] font-english tabular-nums">
                        {row.sem1Avg !== null ? row.sem1Avg.toFixed(2) : '—'}
                      </td>
                      <td className="text-center px-1.5 py-[3px] font-english tabular-nums">
                        {row.sem2Avg !== null ? row.sem2Avg.toFixed(2) : '—'}
                      </td>
                      <td className="text-center px-1.5 py-[3px] font-english tabular-nums">
                        {row.annualAvg !== null ? row.annualAvg.toFixed(2) : '—'}
                      </td>
                      <td
                        className="text-center px-1 py-[3px] font-english font-semibold"
                        style={{ color: '#dc2626' }}
                      >
                        {row.rank !== null ? row.rank : '—'}
                      </td>
                      <td
                        className="text-center px-1 py-[3px] font-english font-semibold"
                        style={{ color: '#dc2626' }}
                      >
                        {row.gradeLetter}
                      </td>
                      <td
                        className={`text-center px-1 py-[3px] whitespace-nowrap ${
                          row.isPassed === false ? 'font-bold text-red-700' : ''
                        }`}
                      >
                        {row.resultLabel}
                      </td>
                      <td className="text-center px-1 py-[3px] font-english tabular-nums">
                        {row.excusedAbsences}
                      </td>
                      <td className="text-center px-1 py-[3px] font-english tabular-nums">
                        {row.unexcusedAbsences}
                      </td>
                      <td className="text-center px-1 py-[3px] font-english tabular-nums">
                        {row.totalAbsences}
                      </td>
                      <td
                        onClick={() => {
                          if (!isEditingRemark) setEditingRemarkStudentId(row.studentId);
                        }}
                        title="ចុចដើម្បីបញ្ចូលកំណត់ចំណាំ (ផ្សេងៗ)"
                        className="text-center px-1 py-[3px] cursor-pointer hover:bg-amber-50/70 print:cursor-default print:hover:bg-transparent"
                      >
                        {isEditingRemark ? (
                          <div className="no-print flex items-center gap-0.5">
                            <input
                              type="text"
                              autoFocus
                              value={row.remarks}
                              onChange={(e) =>
                                updateRemark(row.studentId, e.target.value)
                              }
                              onBlur={() => setEditingRemarkStudentId(null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') setEditingRemarkStudentId(null);
                              }}
                              className="w-16 px-1 py-0.5 text-[10px] border border-blue-500 rounded bg-white text-black focus:outline-hidden"
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingRemarkStudentId(null);
                              }}
                              className="p-0.5 text-emerald-700 hover:text-emerald-900"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <span>{row.remarks}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={13} className="text-center py-6 text-slate-500">
                    មិនទាន់មានទិន្នន័យសិស្សក្នុងថ្នាក់នេះនៅឡើយទេ
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* 5. Optional Summary Line */}
          {headerConfig.showSummaryRow && annualSummary.totalStudents > 0 && (
            <div className="mt-2.5 text-[11px] font-battambang text-black flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                សិស្សសរុប៖ <strong>{annualSummary.totalStudents} នាក់</strong> (ស្រី{' '}
                <strong>{annualSummary.femaleCount} នាក់</strong>)
              </div>
              <div>
                ជាប់៖ <strong>{annualSummary.passedCount} នាក់</strong> (ស្រី{' '}
                <strong>{annualSummary.passedFemaleCount} នាក់</strong>) · ធ្លាក់៖{' '}
                <strong>{annualSummary.failedCount} នាក់</strong>
              </div>
            </div>
          )}

          {/* 6. Optional Signature Block */}
          {headerConfig.showSignatures && (
            <div className="signature-block mt-6 pt-2 grid grid-cols-2 text-center text-[11.5px] text-black">
              <div className="space-y-0.5">
                <div className="font-semibold">បានឃើញ និងពិនិត្យត្រឹមត្រូវ</div>
                <div className="font-moul text-[11px] leading-[1.85]">
                  {headerConfig.directorTitle}
                </div>
                <div className="h-16" />
              </div>
              <div className="space-y-0.5">
                <div>{headerConfig.locationDateText}</div>
                <div className="font-moul text-[11px] leading-[1.85]">
                  {headerConfig.teacherTitle}
                </div>
                <div className="h-16" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
