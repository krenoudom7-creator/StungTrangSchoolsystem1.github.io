import React, { useEffect, useState } from 'react';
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
import { SchoolClass, Student } from '../types/index.ts';
import { SCHOOL_LOGO_URL } from '../utils/schoolLogo.ts';
import { formatKhmerDate, getTodayLocalStr } from '../utils/calculations.ts';
import {
  DEFAULT_EXAM_PRINT_HEADER_CONFIG,
  ExamPrintHeaderConfig,
  getShortKhmerGender,
  loadExamPrintHeaderConfig,
  saveExamPrintHeaderConfig,
} from '../utils/examSheetConfig.ts';
import { exportStudentListToExcel } from '../utils/excelExport.ts';
import { exportStudentListToWord } from '../utils/wordExport.ts';
import { SchoolPrintLevelSelector } from './SchoolPrintLevelSelector.tsx';

interface StudentRosterPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  classes: SchoolClass[];
  selectedClassName: string;
}

export const StudentRosterPrintModal: React.FC<StudentRosterPrintModalProps> = ({
  isOpen,
  onClose,
  students,
  classes,
  selectedClassName,
}) => {
  const [headerConfig, setHeaderConfig] = useState<ExamPrintHeaderConfig>(() =>
    loadExamPrintHeaderConfig()
  );
  const [rosterTitle, setRosterTitle] = useState<string>('បញ្ជីឈ្មោះសិស្សផ្លូវការ');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [showGuardianCols, setShowGuardianCols] = useState<boolean>(true);
  const [showHeaderEditor, setShowHeaderEditor] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setHeaderConfig(loadExamPrintHeaderConfig());
      document.body.classList.add('modal-print-active');
    } else {
      document.body.classList.remove('modal-print-active');
    }
    return () => {
      document.body.classList.remove('modal-print-active');
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateHeader = (patch: Partial<ExamPrintHeaderConfig>) => {
    setHeaderConfig((prev) => {
      const next = { ...prev, ...patch };
      saveExamPrintHeaderConfig(next);
      return next;
    });
  };

  const resetHeader = () => {
    const next = { ...DEFAULT_EXAM_PRINT_HEADER_CONFIG };
    setHeaderConfig(next);
    saveExamPrintHeaderConfig(next);
    setRosterTitle('បញ្ជីឈ្មោះសិស្សផ្លូវការ');
  };

  const handlePrint = () => {
    document.body.classList.add('modal-print-active');
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const femaleCount = students.filter((s) => getShortKhmerGender(s.gender) === 'ស').length;
  const maleCount = students.length - femaleCount;

  return createPortal(
    <div
      id="official-print-modal-overlay"
      className="fixed inset-0 bg-slate-900/75 z-50 flex items-start justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain touch-pan-y print:p-0 print:bg-white print:static"
    >
      <div
        id="official-print-modal-card"
        className={`bg-white rounded-2xl w-full p-3 sm:p-8 shadow-2xl my-2 sm:my-8 overflow-x-auto print:overflow-visible print:shadow-none print:p-0 print:my-0 print:max-w-none ${
          orientation === 'landscape' ? 'max-w-6xl' : 'max-w-4xl'
        }`}
      >
        <style>{`
          @media print {
            @page {
              size: A4 ${orientation};
              margin: 10mm;
            }
          }
          .roster-print-table {
            width: 100%;
            border-collapse: collapse;
            color: #000000;
            font-size: ${headerConfig.tableDensity === 'compact' ? '10.5px' : '11.5px'};
          }
          .roster-print-table th,
          .roster-print-table td {
            border: 1px solid #000000;
            padding: ${headerConfig.tableDensity === 'compact' ? '2px 5px' : '4px 7px'};
          }
          .roster-print-table thead th.roster-th-yellow {
            background-color: #ffff00 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .roster-print-table thead th.roster-th-blue {
            background-color: #d9e1f2 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        `}</style>

        {/* Action Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between pb-4 border-b border-slate-200 mb-4 gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-900 text-amber-400 flex items-center justify-center">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-moul text-slate-900">
                បោះពុម្ពបញ្ជីឈ្មោះសិស្សផ្លូវការ (A4)
              </h3>
              <p className="text-[11px] text-slate-500">
                {selectedClassName} · សិស្សសរុប {students.length} នាក់ (ស្រី {femaleCount} នាក់)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHeaderEditor((v) => !v)}
              className={`px-3 py-2 text-xs font-bold rounded-xl border transition-colors flex items-center gap-1.5 cursor-pointer ${
                showHeaderEditor
                  ? 'bg-amber-50 text-amber-950 border-amber-300'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Type className="w-3.5 h-3.5 text-amber-600" />
              <span>កែអក្សរក្បាល & ទម្រង់</span>
              {showHeaderEditor ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                exportStudentListToExcel({
                  students,
                  classes,
                  selectedClassName,
                  customTitle: rosterTitle,
                  academicYearText: headerConfig.academicYearText,
                  kingdomTitle: headerConfig.kingdomTitle,
                  mottoTitle: headerConfig.mottoTitle,
                  departmentTitle: headerConfig.departmentTitle,
                  schoolTitle: headerConfig.schoolTitle,
                  directorTitle: headerConfig.directorTitle,
                  teacherTitle: headerConfig.teacherTitle,
                  locationLabel: headerConfig.locationLabel,
                })
              }
              className="px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportStudentListToWord({
                  students,
                  classes,
                  selectedClassName,
                  customTitle: rosterTitle,
                  academicYearText: headerConfig.academicYearText,
                  kingdomTitle: headerConfig.kingdomTitle,
                  mottoTitle: headerConfig.mottoTitle,
                  departmentTitle: headerConfig.departmentTitle,
                  schoolTitle: headerConfig.schoolTitle,
                  directorTitle: headerConfig.directorTitle,
                  teacherTitle: headerConfig.teacherTitle,
                  locationLabel: headerConfig.locationLabel,
                })
              }
              className="px-3.5 py-2 text-xs font-semibold bg-sky-700 hover:bg-sky-800 text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Word (.docx)</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>បោះពុម្ព A4 (Print)</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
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
              directorTitle: preset.directorTitle,
            })
          }
          className="mb-4"
        />

        {/* Editable Header Panel */}
        {showHeaderEditor && (
          <div className="no-print mb-5 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-950">
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600" />
                <span>កែសម្រួលក្បាលបញ្ជីឈ្មោះសិស្ស និងការកំណត់ទំព័រ A4</span>
              </div>
              <button
                type="button"
                onClick={resetHeader}
                className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>កំណត់ដើមវិញ</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  បន្ទាត់កណ្ដាលទី ១
                </label>
                <input
                  type="text"
                  value={headerConfig.kingdomTitle}
                  onChange={(e) => updateHeader({ kingdomTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  បន្ទាត់កណ្ដាលទី ២
                </label>
                <input
                  type="text"
                  value={headerConfig.mottoTitle}
                  onChange={(e) => updateHeader({ mottoTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  មន្ទីរអប់រំ / ខេត្ត
                </label>
                <input
                  type="text"
                  value={headerConfig.departmentTitle}
                  onChange={(e) => updateHeader({ departmentTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ឈ្មោះសាលា / វិទ្យាល័យ
                </label>
                <input
                  type="text"
                  value={headerConfig.schoolTitle}
                  onChange={(e) => updateHeader({ schoolTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ចំណងជើងបញ្ជី
                </label>
                <input
                  type="text"
                  value={rosterTitle}
                  onChange={(e) => setRosterTitle(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ឆ្នាំសិក្សា
                </label>
                <input
                  type="text"
                  value={headerConfig.academicYearText}
                  onChange={(e) => updateHeader({ academicYearText: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ហត្ថលេខាឆ្វេង (នាយក)
                </label>
                <input
                  type="text"
                  value={headerConfig.directorTitle}
                  onChange={(e) => updateHeader({ directorTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ហត្ថលេខាស្ដាំ (គ្រូ)
                </label>
                <input
                  type="text"
                  value={headerConfig.teacherTitle}
                  onChange={(e) => updateHeader({ teacherTitle: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ទីតាំង (កាលបរិច្ឆេទ)
                </label>
                <input
                  type="text"
                  value={headerConfig.locationLabel}
                  onChange={(e) => updateHeader({ locationLabel: e.target.value })}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
              <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setOrientation('portrait')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    orientation === 'portrait' ? 'bg-blue-900 text-white' : 'text-slate-600'
                  }`}
                >
                  បញ្ឈរ (Portrait)
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation('landscape')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    orientation === 'landscape' ? 'bg-blue-900 text-white' : 'text-slate-600'
                  }`}
                >
                  ផ្ដេក (Landscape)
                </button>
              </div>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showGuardianCols}
                  onChange={(e) => setShowGuardianCols(e.target.checked)}
                  className="rounded border-slate-300 text-blue-900"
                />
                <span className="font-semibold">បង្ហាញជួរឈរអាណាព្យាបាល & ទូរស័ព្ទ</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={headerConfig.tableDensity === 'compact'}
                  onChange={(e) =>
                    updateHeader({ tableDensity: e.target.checked ? 'compact' : 'normal' })
                  }
                  className="rounded border-slate-300 text-blue-900"
                />
                <span className="font-semibold">បង្រួមគម្លាតជួរ (Compact)</span>
              </label>
            </div>
          </div>
        )}

        {/* Official Printable Sheet */}
        <div
          id="official-print-sheet"
          className="print-sheet space-y-5 font-khmer text-slate-900 text-xs"
        >
          {/* MoEYS Official Header */}
          <div className="flex flex-col sm:flex-row justify-between items-center sm:items-start gap-4 pb-4 border-b-2 border-slate-900 text-center sm:text-left">
            <div className="space-y-0.5 sm:flex-1">
              <div className="font-moul text-[11px] font-bold leading-[1.85] text-black">
                ក្រសួងអប់រំ យុវជន និងកីឡា
              </div>
              <div className="text-[11px] text-black leading-relaxed">
                {headerConfig.departmentTitle}
              </div>
              <div className="text-[11px] text-black leading-relaxed">
                ការិយាល័យអប់រំ ស្រុកស្ទឹងត្រង់
              </div>
              <div className="font-moul text-[11px] text-black font-bold leading-[1.85]">
                {headerConfig.schoolTitle}
              </div>
            </div>

            <div className="flex items-center justify-center">
              <div className="w-16 h-16 aspect-square shrink-0 rounded-full bg-white overflow-hidden flex items-center justify-center">
                <img
                  src={SCHOOL_LOGO_URL}
                  alt="School Logo"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
            </div>

            <div className="space-y-0.5 text-center sm:flex-1 flex flex-col items-center justify-center">
              <div className="font-moul text-[11px] font-bold leading-[1.85] text-black">
                {headerConfig.kingdomTitle}
              </div>
              <div className="font-moul text-[11px] font-bold leading-[1.85] text-black">
                {headerConfig.mottoTitle}
              </div>
              <div className="text-xs text-black font-bold tracking-widest mt-0.5">❖ ❖ ❖</div>
            </div>
          </div>

          <div className="text-center space-y-1">
            <h2 className="font-moul text-base font-bold text-black leading-[1.9]">
              {rosterTitle} — {selectedClassName}
            </h2>
            <p className="text-xs text-slate-700 font-semibold">{headerConfig.academicYearText}</p>
          </div>

          <div className="bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2 flex flex-wrap justify-between items-center text-[11px] gap-2">
            <div>
              ថ្នាក់រៀន៖ <strong>{selectedClassName}</strong>
            </div>
            <div>
              សិស្សសរុប៖ <strong>{students.length} នាក់</strong> (ប្រុស {maleCount} · ស្រី {femaleCount})
            </div>
            <div>
              កាលបរិច្ឆេទ៖ <strong>{formatKhmerDate(getTodayLocalStr())}</strong>
            </div>
          </div>

          <table className="roster-print-table">
            <thead>
              <tr>
                <th rowSpan={2} className="roster-th-yellow text-center font-bold w-10">
                  ល.រ
                </th>
                <th colSpan={4} className="roster-th-yellow text-center font-bold">
                  ព័ត៌មានសិស្ស
                </th>
                <th
                  colSpan={showGuardianCols ? 3 : 2}
                  className="roster-th-yellow text-center font-bold"
                >
                  {showGuardianCols ? 'ព័ត៌មានសាលា និងអាណាព្យាបាល' : 'ព័ត៌មានបន្ថែម'}
                </th>
              </tr>
              <tr>
                <th className="roster-th-blue text-center font-bold">អត្តលេខ</th>
                <th className="roster-th-blue text-center font-bold">គោត្តនាម និងនាម</th>
                <th className="roster-th-blue text-center font-bold w-10">ភេទ</th>
                <th className="roster-th-blue text-center font-bold">ថ្ងៃខែឆ្នាំកំណើត</th>
                <th className="roster-th-blue text-center font-bold">ថ្នាក់រៀន</th>
                {showGuardianCols ? (
                  <>
                    <th className="roster-th-blue text-center font-bold">អាណាព្យាបាល</th>
                    <th className="roster-th-blue text-center font-bold">លេខទូរស័ព្ទ</th>
                  </>
                ) : (
                  <th className="roster-th-blue text-center font-bold">ហត្ថលេខា / ផ្សេងៗ</th>
                )}
              </tr>
            </thead>
            <tbody>
              {students.map((s, idx) => {
                const cls = classes.find((c) => c.id === s.classId);
                return (
                  <tr key={s.id}>
                    <td className="text-center font-english tabular-nums">
                      {String(idx + 1).padStart(3, '0')}
                    </td>
                    <td className="text-center font-english">{s.studentId}</td>
                    <td className="text-left font-semibold whitespace-nowrap">{s.khmerName}</td>
                    <td className="text-center">{getShortKhmerGender(s.gender)}</td>
                    <td className="text-center font-english">{s.dob}</td>
                    <td className="text-center whitespace-nowrap">{cls?.name || ''}</td>
                    {showGuardianCols ? (
                      <>
                        <td className="text-left">
                          {s.parentName ? `${s.parentName} (${s.parentRelationship || ''})` : '—'}
                        </td>
                        <td className="text-center font-english whitespace-nowrap">
                          {s.parentPhone || s.phone || '—'}
                        </td>
                      </>
                    ) : (
                      <td />
                    )}
                  </tr>
                );
              })}
              {students.length === 0 && (
                <tr>
                  <td colSpan={showGuardianCols ? 8 : 7} className="text-center py-6 text-slate-400">
                    មិនទាន់មានទិន្នន័យសិស្សទេ
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="signature-block pt-4 grid grid-cols-2 text-center text-[11px] text-black">
            <div className="space-y-0.5">
              <div className="font-bold">បានឃើញ និងពិនិត្យត្រឹមត្រូវ</div>
              <div className="font-moul text-[10.5px] leading-[1.85]">
                {headerConfig.directorTitle}
              </div>
              <div className="h-14" />
            </div>
            <div className="space-y-0.5">
              <div>
                {headerConfig.locationLabel || 'ស្ទឹងត្រង់'}, {formatKhmerDate(getTodayLocalStr())}
              </div>
              <div className="font-moul text-[10.5px] leading-[1.85]">
                {headerConfig.teacherTitle}
              </div>
              <div className="h-14" />
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
