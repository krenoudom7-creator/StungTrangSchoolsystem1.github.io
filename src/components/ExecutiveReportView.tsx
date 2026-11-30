import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Download,
  Users,
  GraduationCap,
  Award,
  TrendingUp,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import {
  Student,
  Teacher,
  SchoolClass,
  Subject,
  Exam,
  ExamResult,
  AttendanceRecord,
  User,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import {
  calculateAttendanceStats,
  formatKhmerDate,
  getTodayLocalStr,
  toKhmerNum,
} from '../utils/calculations.ts';
import { SCHOOL_LOGO_URL } from '../utils/schoolLogo.ts';
import { exportExecutiveReportToExcel } from '../utils/excelExport.ts';
import { exportExecutiveReportToWord } from '../utils/wordExport.ts';
import {
  SCHOOL_PRINT_LEVEL_PRESETS,
  SchoolPrintLevelPreset,
} from '../utils/examSheetConfig.ts';
import { SchoolPrintLevelSelector } from './SchoolPrintLevelSelector.tsx';

interface ExecutiveReportViewProps {
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  exams: Exam[];
  examResults: ExamResult[];
  attendanceRecords: AttendanceRecord[];
  currentUser: User;
}

export const ExecutiveReportView: React.FC<ExecutiveReportViewProps> = ({
  students,
  teachers,
  classes,
  exams,
  examResults,
  attendanceRecords,
}) => {
  const today = getTodayLocalStr();
  const [periodMode, setPeriodMode] = useState<'monthly' | 'semester'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(today.slice(0, 7));
  const [selectedSemester, setSelectedSemester] = useState<'ឆមាសទី ១' | 'ឆមាសទី ២'>('ឆមាសទី ១');
  const [selectedExamId, setSelectedExamId] = useState<string>(() => {
    const withResults = exams.find((ex) => examResults.some((r) => r.examId === ex.id));
    return withResults?.id || exams[0]?.id || '';
  });
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [schoolLevelPreset, setSchoolLevelPreset] = useState<SchoolPrintLevelPreset>(
    SCHOOL_PRINT_LEVEL_PRESETS[3]
  );

  const periodLabel = useMemo(() => {
    if (periodMode === 'monthly') {
      const [y, m] = selectedMonth.split('-');
      return `ប្រចាំខែ ${toKhmerNum(m || '')}/${toKhmerNum(y || '')}`;
    }
    return `ប្រចាំ${selectedSemester} ឆ្នាំសិក្សា ២០២៥-២០២៦`;
  }, [periodMode, selectedMonth, selectedSemester]);

  // 1. Filtered Student Attendance
  const filteredStudentAtt = useMemo(() => {
    if (periodMode === 'monthly') {
      return attendanceRecords.filter((r) => (r.date || '').startsWith(selectedMonth));
    }
    // Semester heuristic: ឆមាសទី ១ (Oct-Mar), ឆមាសទី ២ (Apr-Sep)
    return attendanceRecords.filter((r) => {
      const m = Number((r.date || '').split('-')[1] || 0);
      if (selectedSemester === 'ឆមាសទី ១') return m >= 10 || (m >= 1 && m <= 3);
      return m >= 4 && m <= 9;
    });
  }, [attendanceRecords, periodMode, selectedMonth, selectedSemester]);

  const classAttendanceRows = useMemo(() => {
    return classes.map((cls) => {
      const clsStudents = students.filter((s) => s.classId === cls.id && s.status === 'កំពុងសិក្សា');
      const clsRecs = filteredStudentAtt.filter((r) => r.classId === cls.id);
      const stats = calculateAttendanceStats(clsRecs);
      return {
        classId: cls.id,
        className: cls.name,
        studentCount: clsStudents.length,
        ...stats,
      };
    });
  }, [classes, students, filteredStudentAtt]);

  const overallStudentAtt = useMemo(
    () => calculateAttendanceStats(filteredStudentAtt),
    [filteredStudentAtt]
  );

  // 2. Teacher Attendance & Teaching Hours
  const allTeacherAtt = storage.getTeacherAttendance();
  const filteredTeacherAtt = useMemo(() => {
    if (periodMode === 'monthly') {
      return allTeacherAtt.filter((r) => (r.date || '').startsWith(selectedMonth));
    }
    return allTeacherAtt.filter((r) => {
      const m = Number((r.date || '').split('-')[1] || 0);
      if (selectedSemester === 'ឆមាសទី ១') return m >= 10 || (m >= 1 && m <= 3);
      return m >= 4 && m <= 9;
    });
  }, [allTeacherAtt, periodMode, selectedMonth, selectedSemester]);

  const teacherSummaryRows = useMemo(() => {
    return teachers.map((t) => {
      const recs = filteredTeacherAtt.filter((r) => r.teacherId === t.id);
      const present = recs.filter((r) => r.status === 'present').length;
      const absent = recs.filter(
        (r) => r.status === 'absent_permission' || r.status === 'absent_no_permission'
      ).length;
      const mission = recs.filter((r) => r.status === 'mission').length;
      const hoursTaught = recs.reduce((sum, r) => sum + (Number(r.hoursTaught) || 0), 0);
      const subCount = filteredTeacherAtt.filter((r) => r.substituteTeacherId === t.id).length;
      return {
        teacherId: t.teacherId,
        name: t.name,
        present,
        absent,
        mission,
        hoursTaught,
        subCount,
      };
    });
  }, [teachers, filteredTeacherAtt]);

  const totalHoursTaught = teacherSummaryRows.reduce((s, r) => s + r.hoursTaught, 0);

  // 3. Exam Results & Grade A-F Distribution
  const selectedExam = exams.find((e) => e.id === selectedExamId);
  const selectedExamResults = useMemo(() => {
    return examResults
      .filter((r) => r.examId === selectedExamId)
      .sort((a, b) => b.average - a.average);
  }, [examResults, selectedExamId]);

  const examStats = useMemo(() => {
    const total = selectedExamResults.length;
    const passed = selectedExamResults.filter((r) => !String(r.gradeLetter || '').includes('F')).length;
    const passRate = total > 0 ? Number(((passed / total) * 100).toFixed(1)) : 0;
    const gradeCounts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    selectedExamResults.forEach((r) => {
      const letter = String(r.gradeLetter || '');
      if (letter.includes('A')) gradeCounts.A++;
      else if (letter.includes('B')) gradeCounts.B++;
      else if (letter.includes('C')) gradeCounts.C++;
      else if (letter.includes('D')) gradeCounts.D++;
      else gradeCounts.F++;
    });
    return { total, passed, passRate, gradeCounts };
  }, [selectedExamResults]);

  // 4. Student Movement / Enrollment History
  const enrollmentHistory = storage.getEnrollmentHistory();
  const movementSummary = useMemo(() => {
    return {
      promoted: enrollmentHistory.filter((h) => h.action === 'promoted').length,
      retained: enrollmentHistory.filter((h) => h.action === 'retained').length,
      graduated: enrollmentHistory.filter((h) => h.action === 'graduated').length,
      transferredOut: enrollmentHistory.filter((h) => h.action === 'transferred_out').length,
    };
  }, [enrollmentHistory]);

  const buildPackPayload = () => {
    const slug = periodMode === 'monthly' ? selectedMonth : selectedSemester;
    return {
      slug,
      periodLabel,
      examTitle: selectedExam?.title || 'ទាំងអស់',
      classAttendanceRows,
      teacherSummaryRows,
      examResultRows: selectedExamResults.map((res) => ({
        rank: res.rank,
        studentName: res.studentName || res.studentId,
        className: classes.find((c) => c.id === res.classId)?.name || res.classId,
        totalScore: res.totalScore,
        average: res.average,
        gradeLetter: res.gradeLetter,
        remarks: res.remarks || '',
      })),
      enrollmentHistory,
    };
  };

  const handleExportExcelPack = async () => {
    try {
      const payload = buildPackPayload();
      await exportExecutiveReportToExcel({
        ...payload,
        filename: `STHS_Executive_Report_${payload.slug}.xlsx`,
      });
      setExportStatus('បានទាញយកឯកសារ Excel ៤ ផ្ទាំង (.xlsx) តាមទម្រង់ផ្លូវការដោយជោគជ័យ!');
      setTimeout(() => setExportStatus(null), 4000);
    } catch (e) {
      console.error('Excel export failed:', e);
    }
  };

  const handleExportWordPack = async () => {
    try {
      const payload = buildPackPayload();
      await exportExecutiveReportToWord({
        ...payload,
        filename: `STHS_Executive_Report_${payload.slug}.docx`,
      });
      setExportStatus('បានទាញយកឯកសារ Word ផ្លូវការ (.docx) ដោយជោគជ័យ!');
      setTimeout(() => setExportStatus(null), 4000);
    } catch (e) {
      console.error('Word export failed:', e);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Toolbar (Hidden on Print) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold font-moul text-blue-950 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-amber-600" />
              <span>របាយការណ៍ផ្លូវការប្រចាំខែ / ឆមាស (១-ចុច)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              បូកសរុបវត្តមានសិស្ស វត្តមានគ្រូ លទ្ធផលប្រឡង និងចលនាសិស្សសម្រាប់គណៈគ្រប់គ្រង និងក្រសួងអប់រំ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>បោះពុម្ពរបាយការណ៍ផ្លូវការ (A4)</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcelPack}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>ទាញយក Excel ៤ ផ្ទាំង (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleExportWordPack}
              className="px-4 py-2.5 bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>ទាញយក Word (.docx)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">ប្រភេទរយៈពេល</label>
            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as 'monthly' | 'semester')}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
            >
              <option value="monthly">របាយការណ៍ប្រចាំខែ (Monthly)</option>
              <option value="semester">របាយការណ៍ប្រចាំឆមាស (Semester)</option>
            </select>
          </div>

          {periodMode === 'monthly' ? (
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">ជ្រើសរើសខែ</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">ជ្រើសរើសឆមាស</label>
              <select
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value as 'ឆមាសទី ១' | 'ឆមាសទី ២')}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              >
                <option value="ឆមាសទី ១">ឆមាសទី ១</option>
                <option value="ឆមាសទី ២">ឆមាសទី ២</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">សម័យប្រឡងយោង</label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <SchoolPrintLevelSelector
          currentSchoolTitle={schoolLevelPreset.schoolTitle}
          onSelectPreset={setSchoolLevelPreset}
        />

        {exportStatus && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{exportStatus}</span>
          </div>
        )}
      </div>

      {/* Printable Official A4 Report Document */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 shadow-xs space-y-6 print:border-none print:shadow-none print:p-2">
        {/* MoEYS Official Header */}
        <div className="flex items-start justify-between text-xs pb-4 border-b-2 border-slate-900">
          <div className="space-y-0.5">
            <div className="font-moul text-[11px]">ក្រសួងអប់រំ យុវជន និងកីឡា</div>
            <div>{schoolLevelPreset.departmentTitle}</div>
            <div>ការិយាល័យអប់រំ យុវជន និងកីឡា ស្រុកស្ទឹងត្រង់</div>
            <div className="font-moul text-[11px] text-blue-950">
              {schoolLevelPreset.schoolTitle}
            </div>
          </div>
          <img
            src={SCHOOL_LOGO_URL}
            alt="School Logo"
            className="w-16 h-16 object-contain rounded-full border border-amber-400"
          />
          <div className="text-center space-y-0.5">
            <div className="font-moul text-[11px]">ព្រះរាជាណាចក្រកម្ពុជា</div>
            <div className="font-moul text-[11px]">ជាតិ សាសនា ព្រះមហាក្សត្រ</div>
            <div className="text-amber-600 font-bold">❖ ❖ ❖</div>
          </div>
        </div>

        <div className="text-center space-y-1">
          <h3 className="font-moul text-base text-blue-950">
            របាយការណ៍បូកសរុបលទ្ធផលការងារអប់រំ ({periodLabel})
          </h3>
          <p className="text-xs text-slate-500">
            កាលបរិច្ឆេទបូកសរុប៖ {formatKhmerDate(today)}
          </p>
        </div>

        {/* Executive KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] text-slate-500 flex items-center justify-between">
              <span>អត្រាវត្តមានសិស្ស</span>
              <Users className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-xl font-bold text-emerald-700 mt-1">
              {overallStudentAtt.attendanceRate}%
            </div>
            <div className="text-[10px] text-slate-500">
              សិស្សសកម្ម {students.filter((s) => s.status === 'កំពុងសិក្សា').length} នាក់
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] text-slate-500 flex items-center justify-between">
              <span>ម៉ោងបង្រៀនគ្រូសរុប</span>
              <GraduationCap className="w-4 h-4 text-blue-800" />
            </div>
            <div className="text-xl font-bold text-blue-950 mt-1">{totalHoursTaught} ម៉ោង</div>
            <div className="text-[10px] text-slate-500">គ្រូសរុប {teachers.length} នាក់</div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] text-slate-500 flex items-center justify-between">
              <span>អត្រាជាប់ការប្រឡង</span>
              <Award className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-xl font-bold text-amber-700 mt-1">{examStats.passRate}%</div>
            <div className="text-[10px] text-slate-500">
              {selectedExam?.title || '—'} ({examStats.passed}/{examStats.total})
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] text-slate-500 flex items-center justify-between">
              <span>ចលនាសិស្សក្នុងឆ្នាំ</span>
              <TrendingUp className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-xl font-bold text-indigo-900 mt-1">
              {enrollmentHistory.length} ករណី
            </div>
            <div className="text-[10px] text-slate-500">
              ឡើងថ្នាក់ {movementSummary.promoted} · ផ្ទេរចេញ {movementSummary.transferredOut}
            </div>
          </div>
        </div>

        {/* Section 1: Student Attendance by Class */}
        <section className="space-y-2">
          <h4 className="text-xs font-bold font-moul text-blue-950 border-l-4 border-amber-500 pl-2.5">
            ១. ស្ថិតិវត្តមានសិស្សតាមថ្នាក់រៀន
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-black text-xs text-black bg-white">
              <thead>
                <tr>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-12">
                    ល.រ
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold">
                    ថ្នាក់រៀន
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold">
                    សិស្សសកម្ម
                  </th>
                  <th colSpan={5} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                    ស្ថិតិវត្តមាន និងអវត្តមាន
                  </th>
                </tr>
                <tr>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">មានវត្តមាន</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">មានច្បាប់</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">ឥតច្បាប់</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">មកយឺត</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">អត្រា (%)</th>
                </tr>
              </thead>
              <tbody>
                {classAttendanceRows.map((row, idx) => (
                  <tr key={row.classId}>
                    <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                      {String(idx + 1).padStart(3, '0')}
                    </td>
                    <td className="border border-black py-1.5 px-3 text-center font-semibold">{row.className}</td>
                    <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums">{row.studentCount}</td>
                    <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums text-emerald-700 font-bold">
                      {row.present}
                    </td>
                    <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums text-amber-800">
                      {row.absentPermission}
                    </td>
                    <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums text-rose-700 font-bold">
                      {row.absentNoPermission}
                    </td>
                    <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums">{row.late}</td>
                    <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums font-bold">
                      {row.attendanceRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 2: Teacher Attendance */}
        <section className="space-y-2">
          <h4 className="text-xs font-bold font-moul text-blue-950 border-l-4 border-amber-500 pl-2.5">
            ២. វត្តមានគ្រូបង្រៀន និងម៉ោងបង្រៀន
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-black text-xs text-black bg-white">
              <thead>
                <tr>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-12">
                    ល.រ
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold">
                    អត្តលេខ
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold">
                    ឈ្មោះគ្រូបង្រៀន
                  </th>
                  <th colSpan={5} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                    ស្ថិតិវត្តមាន និងម៉ោងបង្រៀន
                  </th>
                </tr>
                <tr>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">វត្តមាន</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">អវត្តមាន</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">បេសកកម្ម</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">ម៉ោងបង្រៀន</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">ជំនួសម៉ោង</th>
                </tr>
              </thead>
              <tbody>
                {teacherSummaryRows.length > 0 ? (
                  teacherSummaryRows.map((row, idx) => (
                    <tr key={row.teacherId}>
                      <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                        {String(idx + 1).padStart(3, '0')}
                      </td>
                      <td className="border border-black py-1.5 px-3 text-center font-english">{row.teacherId}</td>
                      <td className="border border-black py-1.5 px-3 font-semibold">{row.name}</td>
                      <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums">{row.present}</td>
                      <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums text-rose-700">
                        {row.absent}
                      </td>
                      <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums">{row.mission}</td>
                      <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums font-bold text-blue-950">
                        {row.hoursTaught}
                      </td>
                      <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums">{row.subCount}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="border border-black py-3 text-center text-slate-400">
                      មិនទាន់មានទិន្នន័យគ្រូបង្រៀនទេ
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 3: Academic Exam Results & Top 5 */}
        <section className="space-y-2">
          <h4 className="text-xs font-bold font-moul text-blue-950 border-l-4 border-amber-500 pl-2.5">
            ៣. លទ្ធផលប្រឡង ({selectedExam?.title || '—'}) និងចំណាត់ថ្នាក់និទ្ទេស A–F
          </h4>
          <div className="grid grid-cols-5 gap-2 text-center text-xs">
            {(['A', 'B', 'C', 'D', 'F'] as const).map((g) => (
              <div
                key={g}
                className={`p-2 rounded-xl border ${
                  g === 'F' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-blue-50 border-blue-200 text-blue-950'
                }`}
              >
                <div className="font-bold">និទ្ទេស {g}</div>
                <div className="text-base font-black">{examStats.gradeCounts[g]} នាក់</div>
              </div>
            ))}
          </div>

          {selectedExamResults.length > 0 && (
            <div className="overflow-x-auto pt-1">
              <table className="w-full border-collapse border border-black text-xs text-black bg-white">
                <thead>
                  <tr>
                    <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-12">
                      ល.រ
                    </th>
                    <th colSpan={2} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                      ព័ត៌មានសិស្សឆ្នើម (Top 5)
                    </th>
                    <th colSpan={3} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                      លទ្ធផលប្រឡង
                    </th>
                  </tr>
                  <tr>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-3 text-center font-bold">ឈ្មោះសិស្ស</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-3 text-center font-bold">ថ្នាក់</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-3 text-center font-bold">មធ្យមភាគ</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-3 text-center font-bold">និទ្ទេស</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-3 text-center font-bold">ចំ.ថ្នាក់</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedExamResults.slice(0, 5).map((res, idx) => {
                    const cName = classes.find((c) => c.id === res.classId)?.name || res.classId;
                    return (
                      <tr key={res.id}>
                        <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                          {String(idx + 1).padStart(3, '0')}
                        </td>
                        <td className="border border-black py-1.5 px-3 text-center font-semibold">
                          {res.studentName || res.studentId}
                        </td>
                        <td className="border border-black py-1.5 px-3 text-center">{cName}</td>
                        <td className="border border-black py-1.5 px-3 text-center font-english tabular-nums font-bold">
                          {typeof res.average === 'number' ? res.average.toFixed(2) : res.average}
                        </td>
                        <td className="border border-black py-1.5 px-3 text-center font-english font-bold">
                          {res.gradeLetter}
                        </td>
                        <td className="border border-black py-1.5 px-3 text-center font-english font-bold">
                          {idx + 1}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Section 4: Enrollment & Movement */}
        <section className="space-y-2">
          <h4 className="text-xs font-bold font-moul text-blue-950 border-l-4 border-amber-500 pl-2.5">
            ៤. សង្ខេបចលនាសិស្ស (ឡើងថ្នាក់ ត្រួតថ្នាក់ បញ្ចប់ការសិក្សា ផ្ទេរចេញ)
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-center">
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-emerald-700 font-semibold">ឡើងថ្នាក់</div>
              <div className="text-base font-black text-emerald-900">{movementSummary.promoted}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-amber-700 font-semibold">ត្រួតថ្នាក់</div>
              <div className="text-base font-black text-amber-900">{movementSummary.retained}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
              <div className="text-blue-700 font-semibold">បញ្ចប់ការសិក្សា</div>
              <div className="text-base font-black text-blue-900">{movementSummary.graduated}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-rose-700 font-semibold">ផ្ទេរចេញ</div>
              <div className="text-base font-black text-rose-900">{movementSummary.transferredOut}</div>
            </div>
          </div>
        </section>

        {/* Official MoEYS Footer Signatures */}
        <div className="pt-6 flex justify-between text-xs px-4 sm:px-10 signature-block">
          <div className="text-center space-y-12">
            <div>
              <div>បានឃើញ និងពិនិត្យត្រឹមត្រូវ</div>
              <div className="font-moul text-[11px] mt-1">ប្រធានការិយាល័យសិក្សា</div>
            </div>
            <div className="text-slate-400">........................................</div>
          </div>
          <div className="text-center space-y-12">
            <div>
              <div>ស្ទឹងត្រង់, {formatKhmerDate(today)}</div>
              <div className="font-moul text-[11px] text-blue-950 mt-1">
                {schoolLevelPreset.directorTitle}
              </div>
            </div>
            <div className="text-slate-400">........................................</div>
          </div>
        </div>
      </div>
    </div>
  );
};
