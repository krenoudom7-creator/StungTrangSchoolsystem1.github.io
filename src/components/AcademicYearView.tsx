import React, { useState, useMemo } from 'react';
import {
  CalendarRange,
  Plus,
  CheckCircle2,
  ArrowRight,
  X,
  Edit3,
  Trash2,
  Star,
  AlertTriangle,
  UserMinus,
  History,
  GraduationCap,
  Search,
  Check,
  Download,
  RefreshCw,
  Archive,
  Layers,
  Award,
} from 'lucide-react';
import {
  AcademicYear,
  SchoolClass,
  Student,
  EnrollmentHistory,
  PromotionActionType,
  YearEndRolloverSnapshot,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { formatKhmerDate, getTodayLocalStr, toKhmerNum } from '../utils/calculations.ts';

interface AcademicYearViewProps {
  academicYears: AcademicYear[];
  classes: SchoolClass[];
  students: Student[];
  onRefresh: () => void;
}

const GRADE_PROGRESSION: Record<string, string> = {
  'ថ្នាក់ទី ៧': 'ថ្នាក់ទី ៨',
  'ថ្នាក់ទី៧': 'ថ្នាក់ទី ៨',
  'ថ្នាក់ទី ៨': 'ថ្នាក់ទី ៩',
  'ថ្នាក់ទី៨': 'ថ្នាក់ទី ៩',
  'ថ្នាក់ទី ៩': 'ថ្នាក់ទី ១០',
  'ថ្នាក់ទី៩': 'ថ្នាក់ទី ១០',
  'ថ្នាក់ទី ១០': 'ថ្នាក់ទី ១១',
  'ថ្នាក់ទី១០': 'ថ្នាក់ទី ១១',
  'ថ្នាក់ទី ១១': 'ថ្នាក់ទី ១២',
  'ថ្នាក់ទី១១': 'ថ្នាក់ទី ១២',
  'ថ្នាក់ទី ១២': 'GRADUATE',
  'ថ្នាក់ទី១២': 'GRADUATE',
};

function guessNextClassId(sourceCls: SchoolClass, allClasses: SchoolClass[]): string {
  const normalizedGrade = sourceCls.gradeLevel.trim();
  const nextGrade = GRADE_PROGRESSION[normalizedGrade];
  if (!nextGrade) return sourceCls.id;
  if (nextGrade === 'GRADUATE') return 'GRADUATE';

  const sectionSuffix = sourceCls.name.trim().slice(-1);
  const candidates = allClasses.filter(
    (c) => c.gradeLevel.replace(/\s+/g, '') === nextGrade.replace(/\s+/g, '')
  );
  if (candidates.length === 0) return sourceCls.id;
  const sameSection = candidates.find((c) => c.name.trim().endsWith(sectionSuffix));
  return (sameSection || candidates[0]).id;
}

export const AcademicYearView: React.FC<AcademicYearViewProps> = ({
  academicYears,
  classes,
  students,
  onRefresh,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingYear, setEditingYear] = useState<AcademicYear | null>(null);
  const [deletingYear, setDeletingYear] = useState<AcademicYear | null>(null);
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [promoteStatus, setPromoteStatus] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '២០២៦-២០២៧',
    startDate: '2026-10-01',
    endDate: '2027-07-31',
    currentSemester: 'ឆមាសទី ១',
    isCurrent: false,
  });

  // Batch promotion wizard state
  const currentYear = academicYears.find((y) => y.isCurrent) || academicYears[0];
  const nextYearCandidate = academicYears.find((y) => !y.isCurrent) || currentYear;
  const [sourceYearId, setSourceYearId] = useState<string>(currentYear?.id || '');
  const [targetYearId, setTargetYearId] = useState<string>(nextYearCandidate?.id || '');
  const [selectedSourceClassId, setSelectedSourceClassId] = useState<string>(classes[0]?.id || 'all');
  const [classMappings, setClassMappings] = useState<Record<string, string>>({});
  const [studentActionOverrides, setStudentActionOverrides] = useState<
    Record<string, 'promoted' | 'retained' | 'graduated'>
  >({});
  const [passThresholdPct, setPassThresholdPct] = useState<number>(50);
  const [switchToTargetYear, setSwitchToTargetYear] = useState<boolean>(true);
  const [rolloverNote, setRolloverNote] = useState<string>('');
  const [autoCreatedCount, setAutoCreatedCount] = useState<number>(0);

  // Transfer-out modal state
  const [transferStudentId, setTransferStudentId] = useState<string>('');
  const [transferDestSchool, setTransferDestSchool] = useState<string>('');
  const [transferReason, setTransferReason] = useState<string>('ផ្លាស់ប្តូរទីលំនៅគ្រួសារ');
  const [transferDate, setTransferDate] = useState<string>(() => getTodayLocalStr());
  const [historyFilter, setHistoryFilter] = useState<string>('');

  const dbSnapshot = storage.getDatabase();
  const enrollmentHistory = storage.getEnrollmentHistory();
  const rolloverSnapshots = storage.getRolloverSnapshots();

  // Latest exam average per student
  const studentLatestAverageMap = useMemo(() => {
    const map = new Map<string, { average: number; maxScore: number; pct: number }>();
    const examsMap = new Map(dbSnapshot.exams.map((e) => [e.id, e]));
    for (const res of dbSnapshot.examResults) {
      const ex = examsMap.get(res.examId);
      const maxScore = ex?.maxScorePerSubject || 50;
      const pct = maxScore > 0 ? Math.round((res.average / maxScore) * 1000) / 10 : 0;
      map.set(res.studentId, { average: res.average, maxScore, pct });
    }
    return map;
  }, [dbSnapshot.examResults, dbSnapshot.exams]);

  // Attendance absence summary per student
  const studentAbsenceMap = useMemo(() => {
    const map = new Map<string, { totalAbsent: number; unexcused: number }>();
    for (const rec of dbSnapshot.attendanceRecords) {
      if (rec.status === 'absent_no_permission' || rec.status === 'absent_permission') {
        const cur = map.get(rec.studentId) || { totalAbsent: 0, unexcused: 0 };
        cur.totalAbsent += 1;
        if (rec.status === 'absent_no_permission') cur.unexcused += 1;
        map.set(rec.studentId, cur);
      }
    }
    return map;
  }, [dbSnapshot.attendanceRecords]);

  const showToast = (msg: string) => {
    setPromoteStatus(msg);
    setTimeout(() => setPromoteStatus(null), 6000);
  };

  const handleOpenAddModal = () => {
    setEditingYear(null);
    setFormData({
      name: '២០២៦-២០២៧',
      startDate: '2026-10-01',
      endDate: '2027-07-31',
      currentSemester: 'ឆមាសទី ១',
      isCurrent: academicYears.length === 0,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (ay: AcademicYear) => {
    setEditingYear(ay);
    setFormData({
      name: ay.name,
      startDate: ay.startDate,
      endDate: ay.endDate,
      currentSemester: ay.currentSemester || 'ឆមាសទី ១',
      isCurrent: Boolean(ay.isCurrent),
    });
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formData.name.trim();
    if (!trimmedName) return;

    if (editingYear) {
      storage.updateAcademicYear(editingYear.id, {
        ...formData,
        name: trimmedName,
      });
      showToast(`បានកែប្រែឆ្នាំសិក្សា "${trimmedName}" ដោយជោគជ័យ!`);
    } else {
      storage.addAcademicYear({
        ...formData,
        name: trimmedName,
      });
      showToast(`បានបន្ថែមឆ្នាំសិក្សាថ្មី "${trimmedName}" ដោយជោគជ័យ!`);
    }

    setIsModalOpen(false);
    setEditingYear(null);
    onRefresh();
  };

  const handleSetCurrent = (ay: AcademicYear) => {
    storage.setCurrentAcademicYear(ay.id);
    showToast(`បានកំណត់ឆ្នាំសិក្សា "${ay.name}" ជាឆ្នាំសិក្សាបច្ចុប្បន្ន!`);
    onRefresh();
  };

  const handleConfirmDelete = () => {
    if (!deletingYear) return;
    const deletedName = deletingYear.name;
    storage.deleteAcademicYear(deletingYear.id);
    setDeletingYear(null);
    showToast(`បានលុបឆ្នាំសិក្សា "${deletedName}" ចេញពីប្រព័ន្ធរួចរាល់!`);
    onRefresh();
  };

  const computeDecisionsByThreshold = (
    thresholdPct: number,
    mappings: Record<string, string>
  ): Record<string, 'promoted' | 'retained' | 'graduated'> => {
    const next: Record<string, 'promoted' | 'retained' | 'graduated'> = {};
    students
      .filter((s) => s.status === 'កំពុងសិក្សា')
      .forEach((s) => {
        const mapped = mappings[s.classId];
        if (mapped === 'GRADUATE') {
          next[s.id] = 'graduated';
        } else {
          const avgInfo = studentLatestAverageMap.get(s.id);
          if (avgInfo && avgInfo.pct < thresholdPct) {
            next[s.id] = 'retained';
          } else {
            next[s.id] = 'promoted';
          }
        }
      });
    return next;
  };

  const openPromoteWizard = () => {
    const cur = academicYears.find((y) => y.isCurrent) || academicYears[0];
    const alt = academicYears.find((y) => y.id !== cur?.id) || cur;
    setSourceYearId(cur?.id || '');
    setTargetYearId(alt?.id || '');
    setSelectedSourceClassId('all');
    setPassThresholdPct(50);
    setSwitchToTargetYear(Boolean(alt && cur && alt.id !== cur.id));
    setRolloverNote('');
    setAutoCreatedCount(0);

    const initialMap: Record<string, string> = {};
    classes.forEach((cls) => {
      initialMap[cls.id] = guessNextClassId(cls, classes);
    });
    setClassMappings(initialMap);
    setStudentActionOverrides(computeDecisionsByThreshold(50, initialMap));
    setIsPromoteModalOpen(true);
  };

  const activeStudentsInWizard = useMemo(() => {
    return students.filter((s) => {
      if (s.status !== 'កំពុងសិក្សា') return false;
      if (selectedSourceClassId !== 'all' && s.classId !== selectedSourceClassId) return false;
      return true;
    });
  }, [students, selectedSourceClassId]);

  const wizardCounts = useMemo(() => {
    let promoted = 0;
    let retained = 0;
    let graduated = 0;
    for (const stu of activeStudentsInWizard) {
      const mappedId = classMappings[stu.classId] || stu.classId;
      const action =
        studentActionOverrides[stu.id] ||
        (mappedId === 'GRADUATE' ? 'graduated' : 'promoted');
      if (action === 'graduated') graduated++;
      else if (action === 'retained') retained++;
      else promoted++;
    }
    return { promoted, retained, graduated };
  }, [activeStudentsInWizard, classMappings, studentActionOverrides]);

  const missingNextClasses = useMemo(() => {
    return classes.filter((c) => {
      if (selectedSourceClassId !== 'all' && c.id !== selectedSourceClassId) return false;
      const nextGrade = GRADE_PROGRESSION[c.gradeLevel.trim()];
      if (!nextGrade || nextGrade === 'GRADUATE') return false;
      const mapped = classMappings[c.id];
      return !mapped || mapped === c.id;
    });
  }, [classes, classMappings, selectedSourceClassId]);

  const handleQuickCreateNextYear = () => {
    const src = academicYears.find((y) => y.id === sourceYearId) || currentYear;
    const khmerToAscii = (str: string) =>
      str.replace(/[០-៩]/g, (d) => String('០១២៣៤៥៦៧៨៩'.indexOf(d)));
    const asciiSrc = khmerToAscii(src?.name || '2025-2026');
    const match = asciiSrc.match(/(\d{4})\s*-\s*(\d{4})/);
    const nextStart = match ? Number(match[1]) + 1 : new Date().getFullYear();
    const nextEnd = match ? Number(match[2]) + 1 : nextStart + 1;
    const nextName = `${toKhmerNum(nextStart)}-${toKhmerNum(nextEnd)}`;
    const existing = academicYears.find((y) => y.name === nextName);
    if (existing) {
      setTargetYearId(existing.id);
      setSwitchToTargetYear(existing.id !== sourceYearId);
      return;
    }
    const created = storage.addAcademicYear(
      {
        name: nextName,
        startDate: `${nextStart}-10-01`,
        endDate: `${nextEnd}-07-31`,
        currentSemester: 'ឆមាសទី ១',
        isCurrent: false,
      },
      'រដ្ឋបាលសាលា'
    );
    setTargetYearId(created.id);
    setSwitchToTargetYear(true);
    onRefresh();
    showToast(`បានបង្កើតឆ្នាំសិក្សាថ្មី "${created.name}" ដោយស្វ័យប្រវត្តិ!`);
  };

  const handleAutoCreateMissingClasses = () => {
    const ids = missingNextClasses.map((c) => c.id);
    if (ids.length === 0) return;
    const res = storage.autoCreateNextGradeClasses(ids, 'រដ្ឋបាលសាលា');
    if (Object.keys(res.mapping).length > 0) {
      const updatedMap = { ...classMappings, ...res.mapping };
      setClassMappings(updatedMap);
      setAutoCreatedCount((prev) => prev + res.createdClasses.length);
      onRefresh();
      showToast(
        res.createdClasses.length > 0
          ? `បានបង្កើតថ្នាក់គោលដៅថ្មីចំនួន ${res.createdClasses.length} ថ្នាក់ និងផ្គូផ្គងស្វ័យប្រវត្តិ!`
          : 'បានផ្គូផ្គងថ្នាក់គោលដៅរួចរាល់!'
      );
    }
  };

  const handleExportHistoryCsv = (rows: EnrollmentHistory[]) => {
    const headers = [
      'កាលបរិច្ឆេទ',
      'លេខសម្គាល់សិស្ស',
      'ឈ្មោះសិស្ស',
      'ឆ្នាំសិក្សា',
      'ពីថ្នាក់',
      'ទៅថ្នាក់/គោលដៅ',
      'សកម្មភាព',
      'មធ្យមភាគ',
      'កំណត់ចំណាំ',
    ];
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const csvLines = [
      headers.map(escapeCsv).join(','),
      ...rows.map((h) =>
        [
          h.date,
          h.studentCode,
          h.studentName,
          h.academicYearName,
          h.fromClassName,
          h.toClassName,
          getActionLabel(h.action),
          h.averageScore ?? '',
          h.remarks || '',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `promotion_rollover_history_${getTodayLocalStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmPromotion = () => {
    if (activeStudentsInWizard.length === 0) return;
    const studentActions = activeStudentsInWizard.map((stu) => {
      const targetClassId = classMappings[stu.classId] || stu.classId;
      const chosenAction =
        studentActionOverrides[stu.id] ||
        (targetClassId === 'GRADUATE' ? 'graduated' : 'promoted');
      const avgInfo = studentLatestAverageMap.get(stu.id);

      return {
        studentId: stu.id,
        fromClassId: stu.classId,
        toClassId: chosenAction === 'retained' ? stu.classId : targetClassId,
        action: chosenAction,
        averageScore: avgInfo?.average,
        remarks:
          chosenAction === 'graduated'
            ? 'បញ្ចប់ការសិក្សាថ្នាក់ទី ១២'
            : chosenAction === 'retained'
            ? `រក្សាទុកថ្នាក់ដដែល (មធ្យមភាគ < ${passThresholdPct}%)`
            : 'ឡើងថ្នាក់ដោយជោគជ័យ',
      };
    });

    const summary = storage.promoteStudents(
      {
        sourceYearId,
        targetYearId,
        studentActions,
      },
      'រដ្ឋបាលសាលា'
    );

    const switched = Boolean(switchToTargetYear && targetYearId && targetYearId !== sourceYearId);
    if (switched) {
      storage.setCurrentAcademicYear(targetYearId, 'រដ្ឋបាលសាលា');
    }

    const srcYearObj = academicYears.find((y) => y.id === sourceYearId);
    const tgtYearObj = academicYears.find((y) => y.id === targetYearId);
    storage.saveRolloverSnapshot(
      {
        sourceYearId,
        sourceYearName: srcYearObj?.name || 'ឆ្នាំចាស់',
        targetYearId: targetYearId || sourceYearId,
        targetYearName: tgtYearObj?.name || srcYearObj?.name || 'ឆ្នាំថ្មី',
        passThresholdPct,
        totalProcessed: activeStudentsInWizard.length,
        promotedCount: summary.promoted,
        retainedCount: summary.retained,
        graduatedCount: summary.graduated,
        totalAttendanceRecords: dbSnapshot.attendanceRecords.length,
        totalExamResults: dbSnapshot.examResults.length,
        switchedToTargetYear: switched,
        autoCreatedClassesCount: autoCreatedCount,
        createdBy: 'រដ្ឋបាលសាលា',
        notes: rolloverNote.trim() || undefined,
      },
      'រដ្ឋបាលសាលា'
    );

    setIsPromoteModalOpen(false);
    onRefresh();
    showToast(
      `បានបិទបញ្ជី និងដំណើរការឡើងថ្នាក់រួចរាល់៖ ឡើងថ្នាក់ ${summary.promoted} នាក់, បញ្ចប់ការសិក្សា ${summary.graduated} នាក់, ត្រួតថ្នាក់ ${summary.retained} នាក់${
        switched ? ` · ប្ដូរទៅឆ្នាំ ${tgtYearObj?.name || ''}` : ''
      }!`
    );
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferStudentId) return;
    const ok = storage.transferStudentOut(
      transferStudentId,
      transferDestSchool.trim() || 'សាលារៀនផ្សេង',
      transferReason.trim() || 'ផ្ទេរចេញតាមសំណើអាណាព្យាបាល',
      transferDate,
      'រដ្ឋបាលសាលា'
    );
    if (ok) {
      setIsTransferModalOpen(false);
      setTransferStudentId('');
      setTransferDestSchool('');
      onRefresh();
      showToast('បានកត់ត្រាការផ្ទេរសិស្សចេញ និងរក្សាទុកក្នុងប្រវត្តិដោយជោគជ័យ!');
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    if (!q) return enrollmentHistory;
    return enrollmentHistory.filter(
      (h) =>
        h.studentName.toLowerCase().includes(q) ||
        h.studentCode.toLowerCase().includes(q) ||
        h.fromClassName.toLowerCase().includes(q) ||
        h.toClassName.toLowerCase().includes(q)
    );
  }, [enrollmentHistory, historyFilter]);

  const getActionBadge = (action: PromotionActionType) => {
    switch (action) {
      case 'promoted':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'graduated':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 'retained':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'transferred_out':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'transferred_in':
        return 'bg-sky-100 text-sky-800 border-sky-200';
    }
  };

  const getActionLabel = (action: PromotionActionType) => {
    switch (action) {
      case 'promoted':
        return 'ឡើងថ្នាក់';
      case 'graduated':
        return 'បញ្ចប់ការសិក្សា';
      case 'retained':
        return 'ត្រួតថ្នាក់';
      case 'transferred_out':
        return 'ផ្ទេរចេញ';
      case 'transferred_in':
        return 'ផ្ទេរចូល';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <CalendarRange className="w-5 h-5 text-blue-900 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold font-moul text-slate-900">
                ឆ្នាំសិក្សា ការឡើងថ្នាក់ និងផ្ទេរសិស្ស (Academic Years & Promotion)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              គ្រប់គ្រងឆ្នាំសិក្សា ឆមាសទី១-ទី២ ដំឡើងថ្នាក់សិស្សប្រចាំឆ្នាំ និងកត់ត្រាការផ្ទេរសិស្សចេញ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const active = students.filter((s) => s.status === 'កំពុងសិក្សា');
                setTransferStudentId(active[0]?.id || '');
                setIsTransferModalOpen(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <UserMinus className="w-4 h-4" />
              <span>ផ្ទេរសិស្សចេញ</span>
            </button>

            <button
              type="button"
              onClick={openPromoteWizard}
              className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>ឡើងថ្នាក់សិស្សប្រចាំឆ្នាំ</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>បន្ថែមឆ្នាំសិក្សាថ្មី</span>
            </button>
          </div>
        </div>
      </div>

      {promoteStatus && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{promoteStatus}</span>
        </div>
      )}

      {/* Academic Years List */}
      {academicYears.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
          <CalendarRange className="w-10 h-10 text-slate-400 mx-auto stroke-1" />
          <div className="text-sm font-bold text-slate-700">មិនទាន់មានទិន្នន័យឆ្នាំសិក្សាទេ</div>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white rounded-xl shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>បន្ថែមឆ្នាំសិក្សាថ្មី</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {academicYears.map((ay) => (
            <div
              key={ay.id}
              className={`p-5 sm:p-6 rounded-2xl border transition-all flex flex-col justify-between ${
                ay.isCurrent
                  ? 'bg-gradient-to-br from-blue-900/5 via-white to-amber-500/5 border-amber-300 shadow-md ring-1 ring-amber-300/60'
                  : 'bg-white border-slate-200 shadow-xs'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      ឆ្នាំសិក្សា
                    </span>
                    <h3 className="text-xl font-bold font-moul text-slate-900 mt-0.5">
                      {ay.name}
                    </h3>
                  </div>

                  {ay.isCurrent ? (
                    <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-amber-400 text-slate-950 shadow-xs shrink-0">
                      ★ ឆ្នាំសិក្សាបច្ចុប្បន្ន
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-slate-100 text-slate-600 shrink-0">
                      ប្រវត្តិឆ្នាំចាស់ (Archived)
                    </span>
                  )}
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 text-[11px]">ឆមាសបច្ចុប្បន្ន:</span>
                    <div className="font-bold text-blue-900 mt-0.5">{ay.currentSemester}</div>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px]">កាលបរិច្ឆេទ:</span>
                    <div className="font-medium text-slate-700 mt-0.5">
                      {ay.startDate} ដល់ {ay.endDate}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>សិស្សកំពុងសិក្សា: {students.filter((s) => s.status === 'កំពុងសិក្សា').length} នាក់</span>
                  <span>ថ្នាក់រៀន: {classes.length} ថ្នាក់</span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  {!ay.isCurrent ? (
                    <button
                      type="button"
                      onClick={() => handleSetCurrent(ay)}
                      className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-600" />
                      <span>ដាក់ជាឆ្នាំបច្ចុប្បន្ន</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>កំពុងប្រើប្រាស់បច្ចុប្បន្ន</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(ay)}
                    className="px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>កែប្រែ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeletingYear(ay)}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>លុប</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Enrollment / Promotion / Transfer History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-indigo-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                ប្រវត្តិការឡើងថ្នាក់ និងផ្ទេរសិស្ស (Enrollment History)
              </h3>
              <p className="text-[11px] text-slate-500">
                កំណត់ត្រាសរុប {enrollmentHistory.length} ប្រតិបត្តិការ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
                placeholder="ស្វែងរកឈ្មោះ ឬថ្នាក់..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-900"
              />
            </div>
            {filteredHistory.length > 0 && (
              <button
                type="button"
                onClick={() => handleExportHistoryCsv(filteredHistory)}
                className="px-3 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>នាំចេញ CSV</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-bold text-center w-12">ល.រ</th>
                <th className="py-2.5 px-3 font-semibold">កាលបរិច្ឆេទ</th>
                <th className="py-2.5 px-3 font-semibold">សិស្ស</th>
                <th className="py-2.5 px-3 font-semibold">ឆ្នាំសិក្សា</th>
                <th className="py-2.5 px-3 font-semibold">ពីថ្នាក់</th>
                <th className="py-2.5 px-3 font-semibold">ទៅថ្នាក់ / គោលដៅ</th>
                <th className="py-2.5 px-3 font-semibold">សកម្មភាព</th>
                <th className="py-2.5 px-3 font-semibold">មូលហេតុ / កំណត់ចំណាំ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredHistory.slice(0, 50).map((h: EnrollmentHistory, idx: number) => (
                <tr key={h.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 text-center font-english tabular-nums text-black">
                    {String(idx + 1).padStart(3, '0')}
                  </td>
                  <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{formatKhmerDate(h.date)}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-slate-900">{h.studentName}</div>
                    <div className="text-[10px] text-slate-400">{h.studentCode}</div>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-700">{h.academicYearName}</td>
                  <td className="py-2.5 px-3 text-slate-700">{h.fromClassName}</td>
                  <td className="py-2.5 px-3 font-semibold text-blue-900">{h.toClassName}</td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${getActionBadge(h.action)}`}>
                      {getActionLabel(h.action)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">{h.remarks || '—'}</td>
                </tr>
              ))}
              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                    មិនទាន់មានប្រវត្តិឡើងថ្នាក់ ឬផ្ទេរសិស្សនៅឡើយទេ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Year-End Rollover Snapshots Archive */}
      {rolloverSnapshots.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Archive className="w-5 h-5 text-blue-900" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                បណ្ណសារបិទបញ្ជីឆ្នាំសិក្សាប្រចាំឆ្នាំ (Year-End Rollover Snapshots)
              </h3>
              <p className="text-[11px] text-slate-500">
                កំណត់ត្រាសង្ខេបស្ថិតិវត្តមាន និងពិន្ទុប្រចាំឆ្នាំមុនពេលប្ដូរឆ្នាំសិក្សា
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rolloverSnapshots.map((snap: YearEndRolloverSnapshot) => (
              <div
                key={snap.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-xs text-blue-950">
                    {snap.sourceYearName} → {snap.targetYearName}
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {formatKhmerDate(snap.createdAt.split('T')[0])}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-1.5">
                    <div className="font-bold text-emerald-800">{toKhmerNum(snap.promotedCount)}</div>
                    <div className="text-[10px] text-emerald-700">ឡើងថ្នាក់</div>
                  </div>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-1.5">
                    <div className="font-bold text-amber-800">{toKhmerNum(snap.retainedCount)}</div>
                    <div className="text-[10px] text-amber-700">ត្រួតថ្នាក់</div>
                  </div>
                  <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-1.5">
                    <div className="font-bold text-indigo-800">{toKhmerNum(snap.graduatedCount)}</div>
                    <div className="text-[10px] text-indigo-700">បញ្ចប់ថ្នាក់ទី១២</div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 pt-1 border-t border-slate-200/70">
                  <span>
                    កម្រិតជាប់៖ {snap.passThresholdPct}% · វត្តមាន៖ {toKhmerNum(snap.totalAttendanceRecords)} · ពិន្ទុ៖ {toKhmerNum(snap.totalExamResults)}
                  </span>
                  {snap.switchedToTargetYear && (
                    <span className="text-emerald-700 font-bold">✓ បានប្ដូរឆ្នាំបច្ចុប្បន្ន</span>
                  )}
                </div>
                {snap.notes && <div className="text-[11px] text-slate-600 italic">{snap.notes}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add / Edit Academic Year Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold font-moul text-slate-900">
                {editingYear ? 'កែប្រែព័ត៌មានឆ្នាំសិក្សា' : 'បន្ថែមឆ្នាំសិក្សាថ្មី'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingYear(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 mt-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ឈ្មោះឆ្នាំសិក្សា (ឧ. ២០២៦-២០២៧) *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-hidden font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ថ្ងៃចាប់ផ្ដើម</label>
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ថ្ងៃបញ្ចប់</label>
                  <input
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ឆមាសបច្ចុប្បន្ន</label>
                <select
                  value={formData.currentSemester}
                  onChange={(e) => setFormData({ ...formData, currentSemester: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                >
                  <option value="ឆមាសទី ១">ឆមាសទី ១</option>
                  <option value="ឆមាសទី ២">ឆមាសទី ២</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isCurrent}
                  onChange={(e) => setFormData({ ...formData, isCurrent: e.target.checked })}
                  className="w-4 h-4 rounded border-amber-300 text-blue-900"
                />
                <span className="text-xs font-semibold text-amber-950">
                  កំណត់ជាឆ្នាំសិក្សាបច្ចុប្បន្ន
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingYear(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-xl shadow-xs cursor-pointer"
                >
                  {editingYear ? 'រក្សាទុកការកែប្រែ' : 'រក្សាទុក'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingYear && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold font-moul text-slate-900">បញ្ជាក់ការលុបឆ្នាំសិក្សា</h3>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  តើអ្នកពិតជាចង់លុបឆ្នាំសិក្សា <span className="font-bold text-rose-700">«{deletingYear.name}»</span> មែនទេ?
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingYear(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                បោះបង់
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>យល់ព្រមលុប</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Student Promotion Wizard Modal */}
      {isPromoteModalOpen && (
        <div className="fixed inset-0 bg-slate-900/65 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-100 text-indigo-800">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold font-moul text-slate-900">
                    ប្រព័ន្ធបិទបញ្ជីចុងឆ្នាំ និងដំឡើងថ្នាក់សិស្ស (End-of-Year Rollover Wizard)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    កំណត់លក្ខខណ្ឌពិន្ទុ បង្កើតថ្នាក់គោលដៅថ្មីស្វ័យប្រវត្តិ និងរក្សាទុកបណ្ណសារចុងឆ្នាំ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPromoteModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Year, Filter & Threshold Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-indigo-50/60 p-3.5 rounded-xl border border-indigo-100">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">ពីឆ្នាំសិក្សាចាស់</label>
                  <select
                    value={sourceYearId}
                    onChange={(e) => setSourceYearId(e.target.value)}
                    className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg font-semibold"
                  >
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700">ទៅឆ្នាំសិក្សាថ្មី</label>
                    <button
                      type="button"
                      onClick={handleQuickCreateNextYear}
                      className="text-[10px] font-bold text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
                    >
                      + បង្កើតឆ្នាំបន្ទាប់
                    </button>
                  </div>
                  <select
                    value={targetYearId}
                    onChange={(e) => {
                      setTargetYearId(e.target.value);
                      setSwitchToTargetYear(e.target.value !== sourceYearId);
                    }}
                    className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg font-semibold"
                  >
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">ត្រងតាមថ្នាក់</label>
                  <select
                    value={selectedSourceClassId}
                    onChange={(e) => setSelectedSourceClassId(e.target.value)}
                    className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg font-semibold"
                  >
                    <option value="all">គ្រប់ថ្នាក់ទាំងអស់ ({classes.length})</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    កម្រិតពិន្ទុជាប់ឡើងថ្នាក់ (%)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={passThresholdPct}
                      onChange={(e) => setPassThresholdPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                      className="w-20 text-xs p-2 bg-white border border-slate-200 rounded-lg font-bold text-center"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setStudentActionOverrides(computeDecisionsByThreshold(passThresholdPct, classMappings))
                      }
                      className="flex-1 text-[11px] font-bold px-2.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer flex items-center justify-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>គណនា</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Rollover Live KPI Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-emerald-800">ឡើងថ្នាក់ (Promoted)</span>
                  <span className="text-sm font-bold text-emerald-900">{toKhmerNum(wizardCounts.promoted)} នាក់</span>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-amber-800">ត្រួតថ្នាក់ (Retained)</span>
                  <span className="text-sm font-bold text-amber-900">{toKhmerNum(wizardCounts.retained)} នាក់</span>
                </div>
                <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-indigo-800">បញ្ចប់ថ្នាក់ទី១២ (Alumni)</span>
                  <span className="text-sm font-bold text-indigo-900">{toKhmerNum(wizardCounts.graduated)} នាក់</span>
                </div>
              </div>

              {/* Class mapping rules */}
              <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800">
                    ការផ្គូផ្គងថ្នាក់ឡើងថ្មី (Class Mapping)
                  </div>
                  {missingNextClasses.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAutoCreateMissingClasses}
                      className="px-2.5 py-1 text-[11px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>បង្កើតថ្នាក់បន្ទាប់ស្វ័យប្រវត្តិ ({missingNextClasses.length} ថ្នាក់)</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-40 overflow-y-auto pr-1">
                  {classes
                    .filter((c) => selectedSourceClassId === 'all' || c.id === selectedSourceClassId)
                    .map((cls) => (
                      <div key={cls.id} className="flex items-center gap-2 bg-slate-50 p-2 rounded-lg text-xs">
                        <span className="font-bold text-slate-800 min-w-[115px] truncate">{cls.name}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <select
                          value={classMappings[cls.id] || cls.id}
                          onChange={(e) => {
                            const val = e.target.value;
                            setClassMappings((prev) => ({ ...prev, [cls.id]: val }));
                            setStudentActionOverrides((prev) => {
                              const next = { ...prev };
                              students
                                .filter((s) => s.classId === cls.id)
                                .forEach((s) => {
                                  next[s.id] = val === 'GRADUATE' ? 'graduated' : 'promoted';
                                });
                              return next;
                            });
                          }}
                          className="flex-1 p-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                        >
                          {classes.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.name}
                            </option>
                          ))}
                          <option value="GRADUATE">🎓 បញ្ចប់ការសិក្សា (Alumni)</option>
                        </select>
                      </div>
                    ))}
                </div>
              </div>

              {/* Per-student decision list */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800">
                    បញ្ជីសិស្សសកម្ម ({activeStudentsInWizard.length} នាក់)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...studentActionOverrides };
                        activeStudentsInWizard.forEach((s) => {
                          next[s.id] = classMappings[s.classId] === 'GRADUATE' ? 'graduated' : 'promoted';
                        });
                        setStudentActionOverrides(next);
                      }}
                      className="px-2 py-1 text-[11px] font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-md cursor-pointer flex items-center gap-1"
                    >
                      <Award className="w-3 h-3" />
                      <span>ដំឡើងទាំងអស់</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setStudentActionOverrides(computeDecisionsByThreshold(passThresholdPct, classMappings))
                      }
                      className="px-2 py-1 text-[11px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-md cursor-pointer"
                    >
                      អនុវត្តតាមកម្រិត {passThresholdPct}%
                    </button>
                  </div>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {activeStudentsInWizard.map((stu) => {
                    const cls = classes.find((c) => c.id === stu.classId);
                    const mappedId = classMappings[stu.classId] || stu.classId;
                    const mappedCls = classes.find((c) => c.id === mappedId);
                    const avgInfo = studentLatestAverageMap.get(stu.id);
                    const absInfo = studentAbsenceMap.get(stu.id);
                    const action =
                      studentActionOverrides[stu.id] ||
                      (mappedId === 'GRADUATE' ? 'graduated' : 'promoted');

                    return (
                      <div key={stu.id} className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-900 truncate">
                            {stu.khmerName} <span className="text-slate-400 font-normal">({stu.studentId})</span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              {cls?.name || stu.classId} →{' '}
                              <span className="text-blue-800 font-semibold">
                                {action === 'retained'
                                  ? cls?.name
                                  : action === 'graduated'
                                  ? 'បញ្ចប់ការសិក្សា'
                                  : mappedCls?.name || 'ថ្នាក់ថ្មី'}
                              </span>
                            </span>
                            {avgInfo && (
                              <span className={avgInfo.pct < passThresholdPct ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                                · មធ្យមភាគ: {avgInfo.average}/{avgInfo.maxScore} ({avgInfo.pct}%)
                              </span>
                            )}
                            {absInfo && absInfo.totalAbsent > 0 && (
                              <span className="text-rose-600">
                                · អវត្តមាន: {absInfo.totalAbsent} ដង (ឥតច្បាប់ {absInfo.unexcused})
                              </span>
                            )}
                          </div>
                        </div>

                        <select
                          value={action}
                          onChange={(e) =>
                            setStudentActionOverrides((prev) => ({
                              ...prev,
                              [stu.id]: e.target.value as 'promoted' | 'retained' | 'graduated',
                            }))
                          }
                          className={`text-xs font-bold px-2.5 py-1.5 rounded-lg border ${
                            action === 'promoted'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : action === 'graduated'
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          <option value="promoted">ឡើងថ្នាក់</option>
                          <option value="retained">ត្រួតថ្នាក់ (រក្សាដដែល)</option>
                          <option value="graduated">បញ្ចប់ការសិក្សា</option>
                        </select>
                      </div>
                    );
                  })}
                  {activeStudentsInWizard.length === 0 && (
                    <div className="p-6 text-center text-xs text-slate-400">
                      មិនមានសិស្សកំពុងសិក្សានៅក្នុងថ្នាក់ដែលបានជ្រើសរើសទេ
                    </div>
                  )}
                </div>
              </div>

              {/* Rollover Final Options */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={switchToTargetYear}
                    disabled={!targetYearId || targetYearId === sourceYearId}
                    onChange={(e) => setSwitchToTargetYear(e.target.checked)}
                    className="w-4 h-4 rounded border-amber-300 text-blue-900"
                  />
                  <span className="text-xs font-semibold text-amber-950">
                    ប្ដូរទៅឆ្នាំសិក្សាថ្មីជាឆ្នាំបច្ចុប្បន្ន (Switch Active Year)
                  </span>
                </label>

                <input
                  type="text"
                  value={rolloverNote}
                  onChange={(e) => setRolloverNote(e.target.value)}
                  placeholder="កំណត់ចំណាំបិទបញ្ជីប្រចាំឆ្នាំ (ឧ. សម្រេចដោយក្រុមប្រឹក្សាសាលា)..."
                  className="text-xs px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-wrap justify-between items-center gap-2">
              <span className="text-[11px] text-slate-500">
                ប្រព័ន្ធនឹងកត់ត្រាប្រវត្តិ និងរក្សាទុកបណ្ណសារចុងឆ្នាំដោយស្វ័យប្រវត្តិ
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setIsPromoteModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="button"
                  disabled={activeStudentsInWizard.length === 0}
                  onClick={handleConfirmPromotion}
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>បិទបញ្ជី & អនុម័តឡើងថ្នាក់ ({activeStudentsInWizard.length} នាក់)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Student Out Modal */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold font-moul text-slate-900">
                កត់ត្រាការផ្ទេរសិស្សចេញ (Transfer Out)
              </h3>
              <button
                type="button"
                onClick={() => setIsTransferModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="space-y-3.5 mt-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ជ្រើសរើសសិស្ស *</label>
                <select
                  required
                  value={transferStudentId}
                  onChange={(e) => setTransferStudentId(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                >
                  {students
                    .filter((s) => s.status === 'កំពុងសិក្សា')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.khmerName} ({s.studentId})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ឈ្មោះសាលារៀនគោលដៅ *
                </label>
                <input
                  type="text"
                  required
                  value={transferDestSchool}
                  onChange={(e) => setTransferDestSchool(e.target.value)}
                  placeholder="ឧ. វិទ្យាល័យព្រះសីហនុ ខេត្តកំពង់ចាម"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">កាលបរិច្ឆេទផ្ទេរ</label>
                <input
                  type="date"
                  required
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">មូលហេតុផ្ទេរចេញ</label>
                <textarea
                  rows={2}
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs cursor-pointer"
                >
                  រក្សាទុកការផ្ទេរចេញ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
