import React, { useState, useEffect } from 'react';
import {
  Award,
  Printer,
  Download,
  Save,
  Plus,
  Search,
  CheckCircle2,
  FileText,
  User,
  GraduationCap,
  Sliders,
  Trash2,
  X,
  AlertCircle,
  HelpCircle,
  Sparkles,
  ScanLine,
} from 'lucide-react';
import {
  Exam,
  ExamResult,
  Student,
  SchoolClass,
  Subject,
  AttendanceRecord,
  AcademicYear,
  User as UserType,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { calculateRankings } from '../utils/calculations.ts';
import { safeAvatar } from '../utils/avatar.ts';
import { exportExamReportToExcel } from '../utils/excelExport.ts';
import { exportExamReportToWord } from '../utils/wordExport.ts';
import { HonorCertificateModal } from './HonorCertificateModal.tsx';
import { AiOcrImportModal } from './AiOcrImportModal.tsx';
import { AnnualResultPrintModal } from './AnnualResultPrintModal.tsx';
import { computeAnnualClassResults } from '../utils/annualReport.ts';
import {
  ExamPrintHeaderConfig,
  abbreviateSubjectName,
  formatAverageDisplay,
  formatScoreClean,
  getShortKhmerGender,
  getSixTierGradeLetter,
  loadExamPrintHeaderConfig,
} from '../utils/examSheetConfig.ts';

interface GradeExamViewProps {
  students: Student[];
  classes: SchoolClass[];
  subjects: Subject[];
  exams: Exam[];
  examResults: ExamResult[];
  attendanceRecords?: AttendanceRecord[];
  academicYears?: AcademicYear[];
  currentUser?: UserType;
  onRefresh: () => void;
  onPrintOfficialReport: (type: 'attendance' | 'exam', payload: any) => void;
}

export const GradeExamView: React.FC<GradeExamViewProps> = ({
  students,
  classes,
  subjects,
  exams,
  examResults,
  attendanceRecords,
  academicYears,
  currentUser,
  onRefresh,
  onPrintOfficialReport,
}) => {
  const resolvedAttendanceRecords = attendanceRecords ?? storage.getDatabase().attendanceRecords;
  const resolvedAcademicYears = academicYears ?? storage.getDatabase().academicYears;
  const scopedClassIds = storage.getScopedClassIds(currentUser);
  const scopedSubjectIds = storage.getScopedSubjectIds(currentUser);
  const visibleClasses = scopedClassIds
    ? classes.filter((c) => scopedClassIds.includes(c.id))
    : classes;

  const [selectedExamId, setSelectedExamId] = useState<string>(
    () => exams.find((e) => e.id === 'ex-oct-2026')?.id || exams[0]?.id || ''
  );
  const [selectedClassId, setSelectedClassId] = useState<string>(visibleClasses[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'ranking' | 'input' | 'annual'>('ranking');
  const [isSavedSuccess, setIsSavedSuccess] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Modals for Subject Management within Exam
  const [isAddSubjectModalOpen, setIsAddSubjectModalOpen] = useState(false);
  const [subjectToRemove, setSubjectToRemove] = useState<Subject | null>(null);
  const [quickNewSubjectName, setQuickNewSubjectName] = useState('');
  const [isHonorCertModalOpen, setIsHonorCertModalOpen] = useState(false);
  const [honorCertStudentId, setHonorCertStudentId] = useState<string | undefined>(undefined);
  const [isGradeOcrOpen, setIsGradeOcrOpen] = useState(false);
  const [isAnnualPrintModalOpen, setIsAnnualPrintModalOpen] = useState(false);
  const [rankingViewMode, setRankingViewMode] = useState<'matrix' | 'summary'>('matrix');
  const [displayPrefs, setDisplayPrefs] = useState<ExamPrintHeaderConfig>(() =>
    loadExamPrintHeaderConfig()
  );

  useEffect(() => {
    const syncPrefs = () => setDisplayPrefs(loadExamPrintHeaderConfig());
    window.addEventListener('sths-exam-header-updated', syncPrefs);
    window.addEventListener('focus', syncPrefs);
    return () => {
      window.removeEventListener('sths-exam-header-updated', syncPrefs);
      window.removeEventListener('focus', syncPrefs);
    };
  }, []);

  // Max score configuration state
  const [isConfiguringMaxScore, setIsConfiguringMaxScore] = useState(false);
  const [maxScoreInput, setMaxScoreInput] = useState<number>(50);
  const [selectedSubjectForMax, setSelectedSubjectForMax] = useState<string>('');
  const [isSubjectMaxModalOpen, setIsSubjectMaxModalOpen] = useState(false);
  const [editingSubjectForMax, setEditingSubjectForMax] = useState<Subject | null>(null);
  const [singleSubjectMaxInput, setSingleSubjectMaxInput] = useState<number>(50);
  const [batchSubjectMaxes, setBatchSubjectMaxes] = useState<Record<string, number>>({});

  // Active exam and class
  const currentExam = exams.find((e) => e.id === selectedExamId) || exams[0];
  const currentClass = visibleClasses.find((c) => c.id === selectedClassId) || visibleClasses[0];
  const classStudents = students.filter((s) => s.classId === selectedClassId);

  useEffect(() => {
    if (visibleClasses.length > 0 && !visibleClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(visibleClasses[0].id);
    }
  }, [visibleClasses.map((c) => c.id).join(','), selectedClassId]);

  const monthlyExams = exams.filter((e) => e.type === 'monthly');
  const semesterExams = exams.filter((e) => e.type === 'semester');

  // Helper to get max score for an individual subject in current exam
  const getSubjectMax = (subjectId: string): number => {
    if (!currentExam) return 50;
    return storage.getExamSubjectMaxScore(currentExam, subjectId);
  };

  // Configured default max score for the current exam (capped at 150 max)
  const fallbackMaxScore = Math.min(
    150,
    Math.max(1, currentExam?.maxScorePerSubject || 50)
  );

  // Determine active subjects for this exam
  const examSubjectIds = currentExam?.subjectIds && currentExam.subjectIds.length > 0
    ? currentExam.subjectIds
    : subjects.slice(0, 6).map((s) => s.id);

  const examSubjects = examSubjectIds
    .map((id) => subjects.find((s) => s.id === id))
    .filter((s): s is Subject => s !== undefined);

  // Total possible max score is sum of each subject's individual max score
  const totalMaxPossibleScore = examSubjects.reduce(
    (acc, sbj) => acc + getSubjectMax(sbj.id),
    0
  );

  // Subjects not yet in this exam (available to add)
  const availableSubjectsToAdd = subjects.filter(
    (s) => !examSubjectIds.includes(s.id)
  );

  // Grade input state: studentId -> scores map
  const [draftScores, setDraftScores] = useState<Record<string, Record<string, number>>>({});

  // Sync draftScores whenever exam, class, or examResults change
  useEffect(() => {
    const newMap: Record<string, Record<string, number>> = {};
    classStudents.forEach((student) => {
      const match = examResults.find(
        (r) => r.examId === selectedExamId && r.studentId === student.id
      );
      if (match) {
        newMap[student.id] = { ...match.scores };
      } else {
        // Default template scores if none exist
        const defaultScores: Record<string, number> = {};
        examSubjects.forEach((sbj) => {
          const sMax = getSubjectMax(sbj.id);
          defaultScores[sbj.id] = Math.round(sMax * 0.7);
        });
        newMap[student.id] = defaultScores;
      }
    });
    setDraftScores(newMap);

    // Sync input field value and auto-select first subject by default
    const activeSubId = selectedSubjectForMax || examSubjects[0]?.id || 'all';
    if (!selectedSubjectForMax && examSubjects.length > 0) {
      setSelectedSubjectForMax(examSubjects[0].id);
    }
    if (activeSubId === 'all') {
      setMaxScoreInput(fallbackMaxScore);
    } else {
      setMaxScoreInput(getSubjectMax(activeSubId));
    }
  }, [selectedExamId, selectedClassId, examResults.length, examSubjectIds.join(','), selectedSubjectForMax]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // Open modal with all subjects and their current max scores
  const openBatchSubjectMaxModal = () => {
    const initialMap: Record<string, number> = {};
    examSubjects.forEach((s) => {
      initialMap[s.id] = getSubjectMax(s.id);
    });
    setBatchSubjectMaxes(initialMap);
    setIsSubjectMaxModalOpen(true);
  };

  const handleSaveBatchSubjectMaxes = () => {
    Object.entries(batchSubjectMaxes).forEach(([subId, maxVal]) => {
      const capped = Math.max(1, Math.min(150, maxVal || 50));
      storage.setExamSubjectMaxScore(selectedExamId, subId, capped);
    });
    showToast('បានរក្សាទុកពិន្ទុពេញសម្រាប់មុខវិជ្ជានីមួយៗដោយជោគជ័យ!');
    setIsSubjectMaxModalOpen(false);
    if (selectedSubjectForMax && selectedSubjectForMax !== 'all') {
      setMaxScoreInput(batchSubjectMaxes[selectedSubjectForMax] || 50);
    }
    onRefresh();
  };

  const handleOpenSingleSubjectModal = (sub: Subject) => {
    setEditingSubjectForMax(sub);
    setSingleSubjectMaxInput(getSubjectMax(sub.id));
  };

  const handleSaveSingleSubjectModal = (subjectId: string, val: number) => {
    const capped = Math.max(1, Math.min(150, val));
    storage.setExamSubjectMaxScore(selectedExamId, subjectId, capped);
    const sub = subjects.find((s) => s.id === subjectId);
    showToast(`បានកំណត់ពិន្ទុពេញ ${capped} សម្រាប់មុខវិជ្ជា «${sub?.nameKm || subjectId}» ដោយជោគជ័យ!`);
    setEditingSubjectForMax(null);
    if (selectedSubjectForMax === subjectId) {
      setMaxScoreInput(capped);
    }
    onRefresh();
  };

  // Handle score change with strict validation against each subject's specific max score (capped <= 150)
  const handleScoreChange = (studentId: string, subjectId: string, value: number) => {
    const num = isNaN(value) ? 0 : value;
    const maxAllowed = getSubjectMax(subjectId);
    const valid = Math.max(0, Math.min(maxAllowed, Math.min(150, num)));
    setDraftScores((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [subjectId]: valid,
      },
    }));
  };

  // Pre-set max score change handler (supports individual subject or all subjects, capped <= 150)
  const handleSaveMaxScore = (val: number, targetSubjectId: string = selectedSubjectForMax) => {
    const capped = Math.max(1, Math.min(150, val));
    if (targetSubjectId && targetSubjectId !== 'all') {
      storage.setExamSubjectMaxScore(selectedExamId, targetSubjectId, capped);
      const sub = subjects.find((s) => s.id === targetSubjectId);
      showToast(`បានកំណត់ពិន្ទុពេញ ${capped} សម្រាប់មុខវិជ្ជា «${sub?.nameKm || targetSubjectId}» ដោយជោគជ័យ!`);
    } else {
      storage.setExamMaxScore(selectedExamId, capped, 'all');
      showToast(`បានកំណត់ពិន្ទុពេញ ${capped} សម្រាប់គ្រប់មុខវិជ្ជាទាំងអស់ដោយជោគជ័យ!`);
    }
    setMaxScoreInput(capped);
    setIsConfiguringMaxScore(false);
    onRefresh();
  };

  // Save scores & recalculate rankings automatically
  const handleSaveScores = () => {
    if (!storage.canAccessClass(currentUser, selectedClassId)) {
      showToast('គណនីគ្រូបង្រៀនរបស់លោកអ្នកមិនមានសិទ្ធិបញ្ចូលពិន្ទុសម្រាប់ថ្នាក់នេះទេ!');
      return;
    }

    const rawData = classStudents.map((s) => ({
      studentId: s.id,
      studentName: s.khmerName,
      scores: draftScores[s.id] || {},
    }));

    // Create a subjectId -> maxScore map for precise weighted calculation
    const subjectMaxMap: Record<string, number> = {};
    examSubjects.forEach((s) => {
      subjectMaxMap[s.id] = getSubjectMax(s.id);
    });

    const calculated = calculateRankings(rawData, subjectMaxMap).map((item) => ({
      ...item,
      studentName: item.studentName || '',
    }));

    try {
      storage.saveExamResults(selectedExamId, selectedClassId, calculated, currentUser?.name || 'Teacher');
      setIsSavedSuccess(true);
      showToast('បានរក្សាទុកពិន្ទុ និងគណនាចំណាត់ថ្នាក់ឡើងវិញដោយជោគជ័យ!');
      onRefresh();
      setTimeout(() => setIsSavedSuccess(false), 3000);
    } catch (err: any) {
      showToast(err?.message || 'មិនអាចរក្សាទុកពិន្ទុបានទេ!');
    }
  };

  // Add an existing subject to this exam
  const handleAddSubjectToExam = (subjectId: string) => {
    storage.addSubjectToExam(selectedExamId, subjectId);
    setIsAddSubjectModalOpen(false);
    const addedSub = subjects.find((s) => s.id === subjectId);
    showToast(`បានបន្ថែមមុខវិជ្ជា «${addedSub?.nameKm || ''}» ក្នុងការប្រឡង!`);
    onRefresh();
  };

  // Create a brand new subject and add to exam immediately
  const handleCreateAndAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNewSubjectName.trim()) return;

    const newSub = storage.addSubject({
      code: `SUB-0${subjects.length + 1}`,
      nameKm: quickNewSubjectName.trim(),
      nameEn: quickNewSubjectName.trim(),
      gradeLevel: currentClass?.gradeLevel || 'ថ្នាក់ទី ៧',
      hoursPerWeek: 2,
      teacherName: 'គ្រូបង្រៀន',
    });

    storage.addSubjectToExam(selectedExamId, newSub.id);
    setQuickNewSubjectName('');
    setIsAddSubjectModalOpen(false);
    showToast(`បានបង្កើត និងបន្ថែមមុខវិជ្ជា «${newSub.nameKm}» ដោយជោគជ័យ!`);
    onRefresh();
  };

  // Confirm remove subject from exam
  const handleRemoveSubjectFromExam = () => {
    if (!subjectToRemove) return;
    const name = subjectToRemove.nameKm;
    storage.removeSubjectFromExam(selectedExamId, subjectToRemove.id);
    setSubjectToRemove(null);
    showToast(`បានដកមុខវិជ្ជា «${name}» ចេញពីការប្រឡងនេះរួចរាល់!`);
    onRefresh();
  };

  const savedResults = storage.getExamResults(selectedExamId, selectedClassId);

  const currentResults = React.useMemo(() => {
    if (savedResults.length > 0) {
      return savedResults.map((r) => {
        const s = students.find((item) => item.id === r.studentId);
        return {
          ...r,
          studentCode: s?.studentId || '',
          studentName: r.studentName || s?.khmerName || '',
        };
      });
    }
    if (classStudents.length === 0) return [];
    const subjectMaxMap: Record<string, number> = {};
    examSubjects.forEach((s) => {
      subjectMaxMap[s.id] = getSubjectMax(s.id);
    });
    const rawData = classStudents.map((s) => ({
      studentId: s.id,
      studentName: s.khmerName,
      scores: draftScores[s.id] || {},
    }));
    return calculateRankings(rawData, subjectMaxMap).map((item, idx) => {
      const stu = classStudents.find((s) => s.id === item.studentId);
      return {
        id: `live-${selectedExamId}-${item.studentId}-${idx}`,
        examId: selectedExamId,
        classId: selectedClassId,
        studentId: item.studentId,
        studentCode: stu?.studentId || '',
        studentName: item.studentName || stu?.khmerName || '',
        scores: item.scores,
        totalScore: item.totalScore,
        average: item.average,
        rank: item.rank,
        gradeLetter: item.gradeLetter,
        remarks: item.remarks,
      };
    });
  }, [
    savedResults,
    classStudents,
    draftScores,
    examSubjects,
    selectedExamId,
    selectedClassId,
    students,
  ]);

  const annualClassSummary = React.useMemo(
    () =>
      computeAnnualClassResults({
        classInfo: currentClass,
        students,
        exams,
        examResults,
        attendanceRecords: resolvedAttendanceRecords,
      }),
    [currentClass, students, exams, examResults, resolvedAttendanceRecords]
  );

  // Export to Official Excel (.xlsx)
  const handleExportCsv = async () => {
    const activeYearName =
      resolvedAcademicYears.find((y) => y.isCurrent)?.name ||
      resolvedAcademicYears[0]?.name ||
      '២០២៥-២០២៦';
    const hdrCfg = loadExamPrintHeaderConfig(activeYearName);

    const formattedResults = currentResults.map((r) => {
      const s = students.find((item) => item.id === r.studentId);
      return {
        rank: r.rank,
        studentCode: (r as any).studentCode || s?.studentId || '',
        studentName: r.studentName || s?.khmerName || '',
        gender: s?.gender || '',
        scores: r.scores || {},
        totalScore: r.totalScore,
        average: r.average,
        gradeLetter: r.gradeLetter,
        remarks: r.remarks || '',
      };
    });

    await exportExamReportToExcel({
      examTitle: currentExam?.title || 'ការប្រឡងប្រចាំខែ',
      className: currentClass?.name || 'គ្រប់ថ្នាក់រៀន',
      roomNumber: currentClass?.roomNumber || '១០១',
      results: formattedResults,
      subjects: rankingViewMode === 'matrix' ? examSubjects : [],
      students: classStudents,
      totalMaxPossibleScore,
      useShortSubjectNames: hdrCfg.useShortSubjectNames,
      useSixTierGrades: hdrCfg.useSixTierGrades,
      useCommaDecimal: hdrCfg.useCommaDecimal,
      customTitle: hdrCfg.customTitle,
      academicYearText: hdrCfg.academicYearText,
      kingdomTitle: hdrCfg.kingdomTitle,
      mottoTitle: hdrCfg.mottoTitle,
      departmentTitle: hdrCfg.departmentTitle,
      schoolTitle: hdrCfg.schoolTitle,
      directorTitle: hdrCfg.directorTitle,
      teacherTitle: hdrCfg.teacherTitle,
      locationLabel: hdrCfg.locationLabel,
      filename: `តារាងចំណាត់ថ្នាក់ពិន្ទុ_${currentExam?.title || 'សិស្ស'}.xlsx`,
    });
  };

  // Export to Official Word (.docx)
  const handleExportWord = async () => {
    const activeYearName =
      resolvedAcademicYears.find((y) => y.isCurrent)?.name ||
      resolvedAcademicYears[0]?.name ||
      '២០២៥-២០២៦';
    const hdrCfg = loadExamPrintHeaderConfig(activeYearName);

    const formattedResults = currentResults.map((r) => {
      const s = students.find((item) => item.id === r.studentId);
      return {
        rank: r.rank,
        studentCode: (r as any).studentCode || s?.studentId || '',
        studentName: r.studentName || s?.khmerName || '',
        gender: s?.gender || '',
        scores: r.scores || {},
        totalScore: r.totalScore,
        average: r.average,
        gradeLetter: r.gradeLetter,
        remarks: r.remarks || '',
      };
    });

    await exportExamReportToWord({
      examTitle: currentExam?.title || 'ការប្រឡងប្រចាំខែ',
      className: currentClass?.name || 'គ្រប់ថ្នាក់រៀន',
      roomNumber: currentClass?.roomNumber || '១០១',
      results: formattedResults,
      subjects: rankingViewMode === 'matrix' ? examSubjects : [],
      students: classStudents,
      totalMaxPossibleScore,
      useShortSubjectNames: hdrCfg.useShortSubjectNames,
      useSixTierGrades: hdrCfg.useSixTierGrades,
      useCommaDecimal: hdrCfg.useCommaDecimal,
      customTitle: hdrCfg.customTitle,
      academicYearText: hdrCfg.academicYearText,
      kingdomTitle: hdrCfg.kingdomTitle,
      mottoTitle: hdrCfg.mottoTitle,
      departmentTitle: hdrCfg.departmentTitle,
      schoolTitle: hdrCfg.schoolTitle,
      directorTitle: hdrCfg.directorTitle,
      teacherTitle: hdrCfg.teacherTitle,
      locationLabel: hdrCfg.locationLabel,
      filename: `តារាងចំណាត់ថ្នាក់ពិន្ទុ_${currentExam?.title || 'សិស្ស'}.docx`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span className="font-semibold">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage('')}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              <h2 className="text-xl font-bold font-moul text-slate-900">
                ការគ្រប់គ្រងពិន្ទុ និងការប្រឡង (Exams & Grades)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              គណនាពិន្ទុសរុប មធ្យមភាគ ចំណាត់ថ្នាក់សិស្ស កំណត់ពិន្ទុពេញ និងបោះពុម្ពព្រឹត្តិបត្រ A4
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsGradeOcrOpen(true)}
              className="px-4 py-2 text-xs font-bold bg-indigo-950 hover:bg-indigo-900 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer border border-indigo-900"
            >
              <ScanLine className="w-4 h-4 text-amber-400" />
              <span>ស្កេនតារាងពិន្ទុ AI</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHonorCertStudentId(undefined);
                setIsHonorCertModalOpen(true);
              }}
              className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer border border-amber-600/30"
            >
              <Award className="w-4 h-4 text-red-900" />
              <span>បោះពុម្ពប័ណ្ណសរសើរ (តាមស្តង់ដារសាលា)</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>ទាញយកជា Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handleExportWord}
              className="px-4 py-2 text-xs font-semibold bg-sky-700 hover:bg-sky-800 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>ទាញយកជា Word (.docx)</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onPrintOfficialReport('exam', {
                  exam: currentExam,
                  classInfo: currentClass,
                  results: currentResults,
                  subjects: examSubjects,
                  students: classStudents,
                  totalMaxPossibleScore,
                  academicYearName:
                    resolvedAcademicYears.find((y) => y.isCurrent)?.name ||
                    resolvedAcademicYears[0]?.name ||
                    '២០២៥-២០២៦',
                  isIndividual: false,
                })
              }
              className="px-4 py-2 text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>ព្រឹត្តិបត្រពិន្ទុ A4</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAnnualPrintModalOpen(true)}
              className="px-4 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-700"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>ព្រីនលទ្ធផលប្រចាំឆ្នាំ A4</span>
            </button>
          </div>
        </div>

        {/* Teacher Scope Notice */}
        {(scopedClassIds || scopedSubjectIds) && (
          <div className="mt-4 p-3 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center gap-2 text-xs text-indigo-950">
            <AlertCircle className="w-4 h-4 text-indigo-700 shrink-0" />
            <span>
              <strong>សិទ្ធិគ្រូបង្រៀនតាមថ្នាក់/មុខវិជ្ជា៖</strong> គណនីរបស់លោកអ្នកគ្រប់គ្រងតែ{' '}
              {scopedClassIds ? `${visibleClasses.length} ថ្នាក់` : 'គ្រប់ថ្នាក់'}{' '}
              {scopedSubjectIds ? `និងអាចបញ្ចូលពិន្ទុតែ ${scopedSubjectIds.length} មុខវិជ្ជាដែលបានចាត់តាំង` : ''} ប៉ុណ្ណោះ។
            </span>
          </div>
        )}

        {/* Quick Selector Bar: All 12 Months & Both Semesters */}
        <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
              <span>📅 ជ្រើសរើសរហ័ស៖ ខែទាំង ១២ និង ឆមាសទាំង ២</span>
              <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200 text-[10px]">
                កំពុងជ្រើសរើស៖ {currentExam?.title} ({currentExam?.semester})
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {monthlyExams.map((ex) => {
              const isSelected = ex.id === currentExam?.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setSelectedExamId(ex.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    isSelected
                      ? 'bg-blue-900 text-white border-blue-950 shadow-xs'
                      : 'bg-slate-50 hover:bg-blue-50 text-slate-700 border-slate-200'
                  }`}
                >
                  ខែ{ex.month || ex.title.replace('ការប្រឡងប្រចាំខែ ', '')}
                </button>
              );
            })}

            <span className="h-5 w-px bg-slate-200 mx-1 hidden sm:inline-block" />

            {semesterExams.map((ex) => {
              const isSelected = ex.id === currentExam?.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setSelectedExamId(ex.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border flex items-center gap-1 ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs'
                      : 'bg-amber-50/70 hover:bg-amber-100 text-amber-950 border-amber-300'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>{ex.semester}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setActiveTab('annual')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border flex items-center gap-1 ${
                activeTab === 'annual'
                  ? 'bg-slate-900 text-amber-300 border-slate-950 shadow-xs'
                  : 'bg-indigo-50/80 hover:bg-indigo-100 text-indigo-950 border-indigo-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>លទ្ធផលប្រចាំឆ្នាំ</span>
            </button>
          </div>
        </div>

        {/* Filters, Max Score Pre-config & Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100">
          <div className="space-y-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                សម័យប្រឡង (ខែទាំង ១២ និង ឆមាសទាំង ២)
              </label>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-900 focus:outline-hidden font-bold text-slate-900"
              >
                <optgroup label="📅 ការប្រឡងប្រចាំខែ (ទាំង ១២ ខែ)">
                  {monthlyExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.semester})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="🎓 ការប្រឡងឆមាស (ទាំង ២ ឆមាស)">
                  {semesterExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.semester})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                ឆមាស (Semester ១ ឬ ២)
              </label>
              <select
                value={currentExam?.semester || 'ឆមាសទី ១'}
                onChange={(e) => {
                  const newSem = e.target.value;
                  if (!currentExam) return;
                  if (currentExam.type === 'semester') {
                    const targetSemExam = semesterExams.find((se) => se.semester === newSem);
                    if (targetSemExam) {
                      setSelectedExamId(targetSemExam.id);
                    }
                  } else {
                    storage.updateExam(currentExam.id, { semester: newSem });
                    showToast(`បានកំណត់ «${currentExam.title}» ទៅក្នុង «${newSem}»!`);
                    onRefresh();
                  }
                }}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl p-2 focus:ring-2 focus:ring-blue-900 focus:outline-hidden font-semibold text-blue-950"
              >
                <option value="ឆមាសទី ១">ឆមាសទី ១ (Semester 1)</option>
                <option value="ឆមាសទី ២">ឆមាសទី ២ (Semester 2)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">ថ្នាក់រៀន</label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-900 focus:outline-hidden font-medium text-slate-900"
            >
              {visibleClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.roomNumber})
                </option>
              ))}
            </select>
          </div>

          {/* Pre-set Max Score Configuration Widget: Per-Subject Customization */}
          <div className="bg-amber-50/50 p-3 rounded-2xl border border-amber-200/90 shadow-2xs">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                <span>ពិន្ទុពេញកំណត់ទុកជាមុន</span>
                <span className="text-[9px] text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded-full font-bold border border-amber-300">
                  {selectedSubjectForMax && selectedSubjectForMax !== 'all'
                    ? `មុខវិជ្ជា៖ ${examSubjects.find((s) => s.id === selectedSubjectForMax)?.nameKm || ''}`
                    : 'កំណត់ស្មើគ្នា'}
                </span>
              </label>
              <button
                type="button"
                onClick={openBatchSubjectMaxModal}
                className="text-[10px] text-blue-900 bg-white hover:bg-amber-100 px-2 py-0.5 rounded-md font-bold border border-amber-300 transition-colors cursor-pointer flex items-center gap-1"
                title="បើកតារាងកំណត់ពិន្ទុពេញគ្រប់មុខវិជ្ជា"
              >
                <span>⚙️ តារាងគ្រប់មុខ</span>
              </button>
            </div>

            {/* Subject Selector Dropdown */}
            <div className="mb-2">
              <select
                value={selectedSubjectForMax || (examSubjects[0]?.id || 'all')}
                onChange={(e) => {
                  const sid = e.target.value;
                  setSelectedSubjectForMax(sid);
                  if (sid === 'all') {
                    setMaxScoreInput(fallbackMaxScore);
                  } else {
                    setMaxScoreInput(getSubjectMax(sid));
                  }
                }}
                className="w-full text-xs font-bold bg-white border border-amber-300 rounded-xl p-2 focus:ring-2 focus:ring-amber-500 focus:outline-hidden text-slate-900 shadow-2xs"
              >
                <optgroup label="👉 កំណត់ម្តងមួយមុខវិជ្ជា (តាមសំណូមពរ)៖">
                  {examSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      📖 {s.nameKm} — (ពិន្ទុពេញបច្ចុប្បន្ន: {getSubjectMax(s.id)})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="ជម្រើសកំណត់ស្មើគ្នា៖">
                  <option value="all">⚡ កំណត់ស្មើគ្នាសម្រាប់គ្រប់មុខវិជ្ជាទាំងអស់</option>
                </optgroup>
              </select>
            </div>

            {/* Quick Switch Subject Pills (Wrapped cleanly so all subjects are visible without horizontal sticking) */}
            <div className="flex flex-wrap items-center gap-1 pb-1.5 mb-1.5">
              {examSubjects.map((sbj) => {
                const isCur = selectedSubjectForMax === sbj.id;
                const sMax = getSubjectMax(sbj.id);
                return (
                  <button
                    key={sbj.id}
                    type="button"
                    onClick={() => {
                      setSelectedSubjectForMax(sbj.id);
                      setMaxScoreInput(sMax);
                    }}
                    className={`text-[10px] px-2 py-1 rounded-lg font-bold flex-shrink-0 transition-all cursor-pointer flex items-center gap-1 ${
                      isCur
                        ? 'bg-amber-500 text-slate-950 shadow-xs border border-amber-600 scale-102'
                        : 'bg-white text-slate-700 hover:bg-amber-100 border border-slate-200'
                    }`}
                  >
                    <span>{sbj.nameKm}</span>
                    <span className="font-mono text-[9px] bg-black/10 px-1 rounded">{sMax}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <input
                  type="number"
                  min={1}
                  max={150}
                  value={maxScoreInput}
                  onChange={(e) => setMaxScoreInput(Number(e.target.value))}
                  className="w-full text-xs font-mono font-bold bg-white border border-slate-300 rounded-xl p-2 text-center text-blue-950 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-bold">
                  {selectedSubjectForMax === 'all'
                    ? '/គ្រប់មុខ'
                    : `/${examSubjects.find((s) => s.id === selectedSubjectForMax)?.nameKm || 'មុខនេះ'}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleSaveMaxScore(maxScoreInput, selectedSubjectForMax)}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex-shrink-0"
                title="រក្សាទុកការកំណត់ពិន្ទុពេញ"
              >
                {selectedSubjectForMax === 'all'
                  ? 'កំណត់គ្រប់មុខ'
                  : `កំណត់ ${examSubjects.find((s) => s.id === selectedSubjectForMax)?.nameKm || 'មុខនេះ'}`}
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex items-center justify-between gap-1 mt-2 text-[10px]">
              <div className="flex items-center gap-1">
                <span className="text-slate-500 font-semibold">រហ័ស:</span>
                {[25, 50, 75, 100, 150].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSaveMaxScore(preset, selectedSubjectForMax)}
                    className={`px-1.5 py-0.5 rounded-md cursor-pointer font-mono font-bold transition-colors ${
                      maxScoreInput === preset
                        ? 'bg-blue-900 text-white shadow-2xs'
                        : 'bg-white text-slate-700 hover:bg-amber-100 border border-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-slate-500 font-medium">ត្រឹម ១៥០</span>
            </div>
          </div>

          {/* View Tab Selector */}
          <div className="flex items-end">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full">
              <button
                type="button"
                onClick={() => setActiveTab('ranking')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'ranking' ? 'bg-white text-blue-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                ចំណាត់ថ្នាក់
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('input')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'input' ? 'bg-white text-blue-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                បញ្ចូលពិន្ទុ
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('annual')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'annual' ? 'bg-white text-blue-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                ប្រចាំឆ្នាំ
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tab 1: Ranking Table (Monthly / Semester Score Sheet Matrix + Compact Summary) */}
      {activeTab === 'ranking' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                តារាងពិន្ទុ និងចំណាត់ថ្នាក់សិស្ស · {currentExam?.title} ({currentClass?.name})
              </h3>
              <p className="text-[10px] text-slate-400">
                គណនាលើ {examSubjects.length} មុខវិជ្ជា · ពិន្ទុសរុបពេញ: <strong className="text-slate-700">{totalMaxPossibleScore}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 text-[11px]">
                <button
                  type="button"
                  onClick={() => setRankingViewMode('matrix')}
                  className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                    rankingViewMode === 'matrix'
                      ? 'bg-amber-300 text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  គម្រូតារាងពិន្ទុមុខវិជ្ជា
                </button>
                <button
                  type="button"
                  onClick={() => setRankingViewMode('summary')}
                  className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                    rankingViewMode === 'summary'
                      ? 'bg-white text-blue-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ទម្រង់សង្ខេប
                </button>
              </div>
              <span className="text-xs font-bold text-blue-900 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100">
                សិស្សសរុប: {currentResults.length} នាក់
              </span>
              <button
                type="button"
                onClick={() =>
                  onPrintOfficialReport('exam', {
                    exam: currentExam,
                    classInfo: currentClass,
                    results: currentResults,
                    subjects: examSubjects,
                    students: classStudents,
                    totalMaxPossibleScore,
                    academicYearName:
                      resolvedAcademicYears.find((y) => y.isCurrent)?.name ||
                      resolvedAcademicYears[0]?.name ||
                      '២០២៥-២០២៦',
                    isIndividual: false,
                  })
                }
                className="px-3 py-1 text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded-lg transition-colors cursor-pointer flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5 text-amber-400" />
                <span>បោះពុម្ពតារាងនេះ A4</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('input')}
                className="px-3 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition-colors cursor-pointer"
              >
                + កែសម្រួល/បញ្ចូលពិន្ទុ
              </button>
            </div>
          </div>

          {rankingViewMode === 'matrix' ? (
            <div className="overflow-x-auto p-3">
              <table className="w-full border-collapse border border-black text-xs text-black bg-white">
                <thead>
                  <tr>
                    <th
                      rowSpan={2}
                      className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-12"
                    >
                      ល.រ
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold min-w-[140px]"
                    >
                      ឈ្មោះសិស្ស
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-11"
                    >
                      ភេទ
                    </th>
                    <th
                      colSpan={Math.max(1, examSubjects.length)}
                      className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold"
                    >
                      មុខវិជ្ជា
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold whitespace-nowrap"
                    >
                      ពិន្ទុសរុប
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold whitespace-nowrap"
                    >
                      មធ្យមភាគ
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold whitespace-nowrap"
                    >
                      និទ្ទេស
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold whitespace-nowrap"
                    >
                      ចំ.ថ្នាក់
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-black bg-slate-100 py-2 px-2 text-center font-bold whitespace-nowrap no-print"
                    >
                      សកម្មភាព
                    </th>
                  </tr>
                  <tr>
                    {examSubjects.map((sbj) => (
                      <th
                        key={sbj.id}
                        className="border border-black bg-[#d9e1f2] py-1.5 px-2 text-center font-bold whitespace-nowrap"
                        title={sbj.nameKm}
                      >
                        {displayPrefs.useShortSubjectNames
                          ? abbreviateSubjectName(sbj.nameKm)
                          : sbj.nameKm}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {currentResults.map((res, idx) => {
                    const s = students.find((item) => item.id === res.studentId);
                    const avgNum =
                      typeof res.average === 'number' ? res.average : Number(res.average) || 0;
                    const avgSubMax =
                      examSubjects.length > 0 && totalMaxPossibleScore > 0
                        ? totalMaxPossibleScore / examSubjects.length
                        : fallbackMaxScore;
                    const displayGrade = displayPrefs.useSixTierGrades
                      ? getSixTierGradeLetter(avgNum, avgSubMax)
                      : res.gradeLetter;

                    return (
                      <tr key={res.id} className="hover:bg-amber-50/40 transition-colors">
                        <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                          {String(idx + 1).padStart(3, '0')}
                        </td>
                        <td className="border border-black py-1.5 px-3 text-center font-medium whitespace-nowrap">
                          {res.studentName}
                        </td>
                        <td className="border border-black py-1.5 px-2 text-center">
                          {getShortKhmerGender(s?.gender)}
                        </td>
                        {examSubjects.map((sbj) => (
                          <td
                            key={sbj.id}
                            className="border border-black py-1.5 px-2 text-center font-english tabular-nums"
                          >
                            {formatScoreClean(res.scores?.[sbj.id], displayPrefs.useCommaDecimal)}
                          </td>
                        ))}
                        <td className="border border-black py-1.5 px-2 text-center font-english font-semibold tabular-nums">
                          {formatScoreClean(res.totalScore, displayPrefs.useCommaDecimal)}
                        </td>
                        <td className="border border-black py-1.5 px-2 text-center font-english font-semibold tabular-nums">
                          {formatAverageDisplay(avgNum, displayPrefs.useCommaDecimal, 2)}
                        </td>
                        <td className="border border-black py-1.5 px-2 text-center font-english font-bold">
                          {displayGrade}
                        </td>
                        <td className="border border-black py-1.5 px-2 text-center font-english font-bold">
                          {res.rank}
                        </td>
                        <td className="border border-black py-1 px-2 text-center no-print">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setHonorCertStudentId(res.studentId);
                                setIsHonorCertModalOpen(true);
                              }}
                              className="px-2 py-0.5 text-[10px] font-bold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded cursor-pointer"
                              title="ប័ណ្ណសរសើរ"
                            >
                              ប័ណ្ណសរសើរ
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onPrintOfficialReport('exam', {
                                  exam: currentExam,
                                  classInfo: currentClass,
                                  results: [res],
                                  student: s,
                                  isIndividual: true,
                                })
                              }
                              className="px-2 py-0.5 text-[10px] font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                            >
                              បុគ្គល
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {currentResults.length === 0 && (
                    <tr>
                      <td
                        colSpan={8 + examSubjects.length}
                        className="border border-black py-8 text-center text-xs text-slate-400"
                      >
                        មិនទាន់មានពិន្ទុសម្រាប់ថ្នាក់នេះនៅឡើយទេ សូមចុច «បញ្ចូលពិន្ទុ»
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto p-3">
              <table className="w-full border-collapse border border-black text-xs text-black bg-white">
                <thead>
                  <tr>
                    <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-12">
                      ល.រ
                    </th>
                    <th colSpan={3} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                      ព័ត៌មានសិស្ស
                    </th>
                    <th colSpan={5} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                      លទ្ធផលប្រឡង
                    </th>
                    <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2.5 text-center font-bold">
                      ព្រឹត្តិបត្រពិន្ទុ
                    </th>
                  </tr>
                  <tr>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold w-24">អត្តលេខ</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-3 text-center font-bold">ឈ្មោះសិស្ស</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2 text-center font-bold w-11">ភេទ</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">
                      ពិន្ទុសរុប ({totalMaxPossibleScore})
                    </th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">មធ្យមភាគ</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2 text-center font-bold">និទ្ទេស</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2 text-center font-bold">ចំ.ថ្នាក់</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-3 text-center font-bold">ការវាយតម្លៃ</th>
                  </tr>
                </thead>
                <tbody>
                  {currentResults.map((res, idx) => {
                    const s = students.find((item) => item.id === res.studentId);
                    const isTop3 = res.rank <= 3;

                    return (
                      <tr
                        key={res.id}
                        className={`hover:bg-amber-50/40 ${isTop3 ? 'bg-amber-50/20' : ''}`}
                      >
                        <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                          {String(idx + 1).padStart(3, '0')}
                        </td>
                        <td className="border border-black py-1.5 px-2.5 text-center font-english font-medium">
                          {s?.studentId || '—'}
                        </td>
                        <td className="border border-black py-1.5 px-3">
                          <div className="flex items-center gap-2">
                            <img
                              src={safeAvatar(s?.photo)}
                              alt={res.studentName}
                              className="w-6 h-6 rounded-full object-cover border border-slate-300 shrink-0"
                            />
                            <span className="font-semibold text-black whitespace-nowrap">{res.studentName}</span>
                          </div>
                        </td>
                        <td className="border border-black py-1.5 px-2 text-center">
                          {getShortKhmerGender(s?.gender)}
                        </td>
                        <td className="border border-black py-1.5 px-2.5 text-center font-bold font-english tabular-nums">
                          {formatScoreClean(res.totalScore, displayPrefs.useCommaDecimal)}
                        </td>
                        <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums font-bold text-blue-950">
                          {formatAverageDisplay(res.average, displayPrefs.useCommaDecimal, 2)}
                        </td>
                        <td className="border border-black py-1.5 px-2 text-center font-english font-bold">
                          {displayPrefs.useSixTierGrades
                            ? getSixTierGradeLetter(
                                typeof res.average === 'number' ? res.average : Number(res.average) || 0,
                                examSubjects.length > 0 && totalMaxPossibleScore > 0
                                  ? totalMaxPossibleScore / examSubjects.length
                                  : fallbackMaxScore
                              )
                            : res.gradeLetter}
                        </td>
                        <td className="border border-black py-1.5 px-2 text-center font-english font-bold">
                          {res.rank}
                        </td>
                        <td className="border border-black py-1.5 px-3 text-slate-700 font-medium">{res.remarks}</td>
                        <td className="border border-black py-1 px-2.5 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setHonorCertStudentId(res.studentId);
                                setIsHonorCertModalOpen(true);
                              }}
                              className="px-2 py-0.5 text-[10px] font-bold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded cursor-pointer flex items-center gap-1"
                              title="បង្កើត និងបោះពុម្ពប័ណ្ណសរសើរ"
                            >
                              <Award className="w-3 h-3 text-amber-700" />
                              <span>ប័ណ្ណសរសើរ</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onPrintOfficialReport('exam', {
                                  exam: currentExam,
                                  classInfo: currentClass,
                                  results: [res],
                                  student: s,
                                  isIndividual: true,
                                })
                              }
                              className="px-2 py-0.5 text-[10px] font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                            >
                              ព្រឹត្តិបត្របុគ្គល
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {currentResults.length === 0 && (
                    <tr>
                      <td colSpan={10} className="border border-black py-8 text-center text-xs text-slate-400">
                        មិនទាន់មានពិន្ទុសម្រាប់ថ្នាក់នេះនៅឡើយទេ សូមចុច «បញ្ចូលពិន្ទុតាមមុខវិជ្ជា»
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Score Input Matrix with Dynamic Add/Remove Subjects */}
      {activeTab === 'input' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Header Controls for Tab 2 */}
          <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-slate-900">
                  បញ្ចូលពិន្ទុតាមមុខវិជ្ជា · {currentExam?.title} ({currentClass?.name})
                </h3>
                <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200">
                  ពិន្ទុពេញសរុប: {totalMaxPossibleScore} (កំណត់តាមមុខវិជ្ជា)
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5">
                លោកអ្នកអាចកំណត់ពិន្ទុពេញម្តងមួយមុខវិជ្ជា ឬបន្ថែម/ដកមុខវិជ្ជាក្នុងការប្រឡងនេះបានយ៉ាងងាយស្រួល
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Button to Add Subject to Exam */}
              <button
                type="button"
                onClick={() => setIsAddSubjectModalOpen(true)}
                className="px-3.5 py-2 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-900 rounded-xl border border-blue-200 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-blue-700" />
                <span>បន្ថែមមុខវិជ្ជាក្នុងការប្រឡង</span>
              </button>

              {/* Save Button */}
              <button
                type="button"
                onClick={handleSaveScores}
                className="px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>រក្សាទុកពិន្ទុ និងគណនាចំណាត់ថ្នាក់</span>
              </button>
            </div>
          </div>

          {/* Score Input Matrix Table */}
          <div className="overflow-x-auto p-3">
            <table className="w-full border-collapse border border-black text-xs text-black bg-white">
              <thead>
                <tr>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-12 md:sticky md:left-0 z-10">
                    ល.រ
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2.5 text-center font-bold w-24">
                    អត្តលេខ
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold min-w-[140px] md:sticky md:left-12 z-10">
                    ឈ្មោះសិស្ស
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-11">
                    ភេទ
                  </th>
                  <th
                    colSpan={Math.max(1, examSubjects.length)}
                    className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold"
                  >
                    មុខវិជ្ជា (កំណត់ពិន្ទុពេញ និងបញ្ចូលពិន្ទុ)
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-24">
                    <button
                      type="button"
                      onClick={() => setIsAddSubjectModalOpen(true)}
                      className="text-[10px] text-blue-900 bg-white/90 hover:bg-white border border-black/30 px-2 py-1 rounded-md font-bold flex items-center justify-center gap-1 w-full cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>ថែមមុខវិជ្ជា</span>
                    </button>
                  </th>
                </tr>
                <tr>
                  {examSubjects.map((sbj) => {
                    const sbjMax = getSubjectMax(sbj.id);
                    const isSelected = selectedSubjectForMax === sbj.id;
                    return (
                      <th
                        key={sbj.id}
                        className={`border border-black bg-[#d9e1f2] py-1.5 px-2 text-center min-w-[105px] transition-colors ${
                          isSelected ? 'ring-2 ring-amber-500' : ''
                        }`}
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          <div className="flex items-center gap-1 justify-center w-full">
                            <span className="font-bold text-black truncate max-w-[90px]" title={sbj.nameKm}>
                              {sbj.nameKm}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSubjectToRemove(sbj)}
                              title={`ដកមុខវិជ្ជា «${sbj.nameKm}» ចេញពីការប្រឡងនេះ`}
                              className="text-slate-600 hover:text-rose-700 p-0.5 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenSingleSubjectModal(sbj)}
                            title={`ចុចដើម្បីកែប្រែពិន្ទុពេញសម្រាប់មុខវិជ្ជា «${sbj.nameKm}» (ម្តងមួយៗ)`}
                            className="text-[10px] text-amber-950 font-english font-bold bg-white/90 hover:bg-amber-100 px-2 py-0.5 rounded border border-black/30 transition-all cursor-pointer flex items-center gap-1"
                          >
                            <span>(ពេញ: {sbjMax})</span>
                            <span className="text-[10px] text-amber-800">✎ កែ</span>
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {classStudents.map((student, idx) => {
                  const studentScores = draftScores[student.id] || {};

                  return (
                    <tr key={student.id} className="hover:bg-amber-50/40 transition-colors">
                      <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums md:sticky md:left-0 bg-white">
                        {String(idx + 1).padStart(3, '0')}
                      </td>
                      <td className="border border-black py-1.5 px-2.5 text-center font-english font-medium bg-white">
                        {student.studentId}
                      </td>
                      <td className="border border-black py-1.5 px-3 font-bold text-black md:sticky md:left-12 bg-white whitespace-nowrap">
                        {student.khmerName}
                      </td>
                      <td className="border border-black py-1.5 px-2 text-center bg-white">
                        {getShortKhmerGender(student.gender)}
                      </td>

                      {/* Dynamic Score Inputs with per-subject max score validation and teacher subject scope */}
                      {examSubjects.map((sbj) => {
                        const val = studentScores[sbj.id] ?? 0;
                        const sbjMax = getSubjectMax(sbj.id);
                        const isOverMax = val > sbjMax || val > 150;
                        const canEditSubject = storage.canAccessSubject(currentUser, sbj.id);

                        return (
                          <td key={sbj.id} className="py-2 px-2 text-center border-l border-slate-100">
                            <input
                              type="number"
                              min={0}
                              max={sbjMax}
                              disabled={!canEditSubject}
                              title={
                                canEditSubject
                                  ? sbj.nameKm
                                  : `អ្នកមានសិទ្ធិកែពិន្ទុតែមុខវិជ្ជាដែលបានចាត់តាំងប៉ុណ្ណោះ`
                              }
                              value={val}
                              onChange={(e) =>
                                handleScoreChange(student.id, sbj.id, parseFloat(e.target.value))
                              }
                              className={`w-16 text-center text-xs font-mono font-bold p-1 rounded-lg border transition-all focus:outline-hidden ${
                                !canEditSubject
                                  ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                  : isOverMax
                                  ? 'bg-rose-50 border-rose-400 text-rose-700 focus:ring-2 focus:ring-rose-500'
                                  : 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-900'
                              }`}
                            />
                          </td>
                        );
                      })}

                      <td className="border-l border-slate-100"></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-slate-50/70 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
            <div>
              💡 <strong>ចំណាំ៖</strong> ពិន្ទុដែលបញ្ចូលមិនអាចលើសពីពិន្ទុពេញរបស់មុខវិជ្ជានីមួយៗបានឡើយ (កែប្រែពិន្ទុពេញតាមមុខវិជ្ជាក្នុងប្រអប់ «ពិន្ទុពេញកំណត់ទុកជាមុន» ខាងលើ ឬចុចលើផ្លាក ✎ លើក្បាលជួរឈរ)។
            </div>
            <button
              type="button"
              onClick={handleSaveScores}
              className="px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer w-full sm:w-fit justify-center"
            >
              <Save className="w-4 h-4" />
              <span>រក្សាទុកពិន្ទុ និងគណនាចំណាត់ថ្នាក់</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab 3: Annual Result Summary & Direct Print Preview Launch */}
      {activeTab === 'annual' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                តារាងលទ្ធផលពិន្ទុសិស្សប្រចាំឆ្នាំ · {currentClass?.name}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                បូកសរុបមធ្យមភាគឆមាសទី ១ និងឆមាសទី ២ ចំណាត់ថ្នាក់ និទ្ទេស លទ្ធផល (ជាប់/ធ្លាក់) និងអវត្តមានសិស្ស
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-blue-900 bg-blue-50 px-2.5 py-1.5 rounded-xl border border-blue-200">
                ជាប់៖ {annualClassSummary.passedCount}/{annualClassSummary.totalStudents} នាក់
              </span>
              <button
                type="button"
                onClick={() => setIsAnnualPrintModalOpen(true)}
                className="px-4 py-2 text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-amber-400" />
                <span>បោះពុម្ពគម្រូប្រចាំឆ្នាំ A4 (កែអក្សរក្បាលបាន)</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto p-3">
            <table className="w-full border-collapse border border-black text-xs text-black bg-white">
              <thead>
                <tr>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-12">
                    ល.រ
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold min-w-[140px]">
                    គោត្តនាម-នាម
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-11">
                    ភេទ
                  </th>
                  <th colSpan={3} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                    មធ្យមភាគប្រឡងប្រចាំឆ្នាំ
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2.5 text-center font-bold">
                    ចំណាត់ថ្នាក់
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2.5 text-center font-bold">
                    និទ្ទេស
                  </th>
                  <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2.5 text-center font-bold">
                    លទ្ធផល
                  </th>
                  <th colSpan={3} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                    ចំនួនអវត្តមាន
                  </th>
                </tr>
                <tr>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">ឆមាសទី ១</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">ឆមាសទី ២</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 text-center font-bold">មធ្យមប្រចាំឆ្នាំ</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2 text-center font-bold">ច្ប</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2 text-center font-bold">អ.ច្ប</th>
                  <th className="border border-black bg-[#d9e1f2] py-1.5 px-2 text-center font-bold">សរុប</th>
                </tr>
              </thead>
              <tbody>
                {annualClassSummary.rows.map((row, idx) => (
                  <tr key={row.studentId} className="hover:bg-amber-50/40">
                    <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                      {String(idx + 1).padStart(3, '0')}
                    </td>
                    <td className="border border-black py-1.5 px-3 text-center font-medium whitespace-nowrap">
                      {row.khmerName}
                    </td>
                    <td className="border border-black py-1.5 px-2 text-center">
                      {getShortKhmerGender(row.gender)}
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums">
                      {row.sem1Avg !== null
                        ? formatAverageDisplay(row.sem1Avg, displayPrefs.useCommaDecimal, 2)
                        : '—'}
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums">
                      {row.sem2Avg !== null
                        ? formatAverageDisplay(row.sem2Avg, displayPrefs.useCommaDecimal, 2)
                        : '—'}
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums font-bold text-blue-950">
                      {row.annualAvg !== null
                        ? formatAverageDisplay(row.annualAvg, displayPrefs.useCommaDecimal, 2)
                        : '—'}
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-center font-english font-bold text-red-600">
                      {row.rank !== null ? row.rank : '—'}
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-center font-english font-bold text-red-600">
                      {row.gradeLetter}
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          row.isPassed === true
                            ? 'bg-emerald-50 text-emerald-700'
                            : row.isPassed === false
                            ? 'bg-rose-50 text-rose-700'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.resultLabel}
                      </span>
                    </td>
                    <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                      {row.excusedAbsences}
                    </td>
                    <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                      {row.unexcusedAbsences}
                    </td>
                    <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums font-bold">
                      {row.totalAbsences}
                    </td>
                  </tr>
                ))}

                {annualClassSummary.rows.length === 0 && (
                  <tr>
                    <td colSpan={12} className="border border-black py-8 text-center text-xs text-slate-400">
                      មិនទាន់មានទិន្នន័យសិស្សក្នុងថ្នាក់នេះនៅឡើយទេ
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Add Subject to this Exam */}
      {isAddSubjectModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-blue-900" />
                <h3 className="text-sm font-bold font-moul text-slate-900">
                  បន្ថែមមុខវិជ្ជាក្នុងការប្រឡង
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSubjectModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 mt-4 text-xs">
              {/* Option 1: Choose from existing curriculum subjects */}
              <div>
                <label className="block text-slate-700 font-semibold mb-2">
                  ជ្រើសរើសមុខវិជ្ជាពីកម្មវិធីសិក្សា៖
                </label>
                {availableSubjectsToAdd.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2 bg-slate-50">
                    {availableSubjectsToAdd.map((sbj) => (
                      <div
                        key={sbj.id}
                        onClick={() => handleAddSubjectToExam(sbj.id)}
                        className="p-2.5 bg-white hover:bg-blue-50 rounded-lg border border-slate-200 hover:border-blue-300 flex items-center justify-between cursor-pointer transition-colors"
                      >
                        <div>
                          <div className="font-bold text-slate-900">{sbj.nameKm}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {sbj.code} · {sbj.gradeLevel} · {sbj.teacherName || 'គ្រូបង្រៀន'}
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-blue-900 bg-blue-50 px-2 py-1 rounded-md">
                          + បន្ថែម
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 bg-amber-50 text-amber-800 rounded-xl text-center text-xs">
                    គ្រប់មុខវិជ្ជានៅក្នុងកម្មវិធីសិក្សា ត្រូវបានបន្ថែមរួចរាល់ហើយ
                  </div>
                )}
              </div>

              {/* Option 2: Quick add a custom subject name */}
              <div className="pt-3 border-t border-slate-100">
                <label className="block text-slate-700 font-semibold mb-1">
                  ឬ បង្កើតមុខវិជ្ជាថ្មីភ្លាមៗ៖
                </label>
                <form onSubmit={handleCreateAndAddSubject} className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="វាយឈ្មោះមុខវិជ្ជាថ្មី..."
                    value={quickNewSubjectName}
                    onChange={(e) => setQuickNewSubjectName(e.target.value)}
                    className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:outline-hidden font-bold"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition-colors cursor-pointer flex-shrink-0"
                  >
                    បង្កើត & ថែម
                  </button>
                </form>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddSubjectModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  បិទ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Remove Subject from Exam */}
      {subjectToRemove && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center gap-3 text-rose-600 mb-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold font-moul text-slate-900">
                  ដកមុខវិជ្ជាចេញពីការប្រឡង
                </h3>
                <p className="text-[11px] text-slate-400">{currentExam?.title}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              តើអ្នកពិតជាចង់ដកមុខវិជ្ជា <strong className="text-slate-900 font-bold">«{subjectToRemove.nameKm}»</strong> ចេញពីការប្រឡងនេះមែនទេ? ពិន្ទុដែលបានបញ្ចូលសម្រាប់មុខវិជ្ជានេះក្នុងការប្រឡងនេះ នឹងត្រូវសម្អាតចេញពីតារាង។
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubjectToRemove(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                បោះបង់
              </button>
              <button
                type="button"
                onClick={handleRemoveSubjectFromExam}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs cursor-pointer flex items-center gap-1"
              >
                <Trash2 className="w-4 h-4" />
                <span>យល់ព្រមដក</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Max Score for a Single Subject (ម្តងមួយៗ) */}
      {editingSubjectForMax && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-lg">
                  📖
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    កំណត់ពិន្ទុពេញ៖ {editingSubjectForMax.nameKm}
                  </h3>
                  <p className="text-[11px] text-amber-800 font-medium">
                    {currentExam?.title} ({currentClass?.name})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingSubjectForMax(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="bg-amber-50/70 border border-amber-200/90 rounded-xl p-3 text-xs text-amber-900 leading-relaxed">
                <span className="font-bold">✨ កំណត់សម្រាប់តែមួយមុខវិជ្ជា៖</span> ការផ្លាស់ប្តូរពិន្ទុពេញនេះ នឹងមានសុពលភាពសម្រាប់តែមុខវិជ្ជា <strong className="font-bold underline">«{editingSubjectForMax.nameKm}»</strong> មួយប៉ុណ្ណោះ ដោយមិនប៉ះពាល់មុខវិជ្ជាផ្សេងទៀតឡើយ។
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  ពិន្ទុពេញថ្មី (ត្រឹម ១៥០ ចុះក្រោម)៖
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={150}
                    value={singleSubjectMaxInput}
                    onChange={(e) => setSingleSubjectMaxInput(Number(e.target.value))}
                    className="w-full text-2xl font-mono font-bold bg-slate-50 border-2 border-amber-300 focus:border-amber-500 rounded-xl p-3 text-center text-blue-950 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                    autoFocus
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">
                    ពិន្ទុពេញ
                  </span>
                </div>
              </div>

              {/* Quick Preset Buttons */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                  ជ្រើសរើសរហ័ស៖
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[25, 50, 75, 100, 150].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSingleSubjectMaxInput(preset)}
                      className={`py-2 text-xs font-mono font-bold rounded-xl border transition-all cursor-pointer ${
                        singleSubjectMaxInput === preset
                          ? 'bg-amber-500 border-amber-600 text-slate-950 shadow-xs scale-102 font-black'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-amber-50 hover:border-amber-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingSubjectForMax(null)}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSingleSubjectModal(editingSubjectForMax.id, singleSubjectMaxInput)}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>រក្សាទុក «{editingSubjectForMax.nameKm}»</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Full Batch Subject Max Score Matrix */}
      {isSubjectMaxModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 overflow-y-auto backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] flex flex-col my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center font-bold">
                  ⚙️
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    តារាងកំណត់ពិន្ទុពេញតាមមុខវិជ្ជា (ម្តងមួយៗ)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    កំណត់ពិន្ទុពេញសម្រាប់មុខវិជ្ជានីមួយៗដោយឡែកពីគ្នា ត្រឹម ១៥០ ចុះក្រោម
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSubjectMaxModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 space-y-3">
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                {examSubjects.map((sbj) => {
                  const currentVal = batchSubjectMaxes[sbj.id] ?? getSubjectMax(sbj.id);
                  return (
                    <div
                      key={sbj.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center text-sm font-bold border border-amber-200">
                          📖
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900">{sbj.nameKm}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {sbj.code} · បច្ចុប្បន្ន: {getSubjectMax(sbj.id)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Quick Presets */}
                        <div className="flex items-center gap-1">
                          {[25, 50, 75, 100, 150].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                setBatchSubjectMaxes((prev) => ({
                                  ...prev,
                                  [sbj.id]: preset,
                                }));
                              }}
                              className={`text-[10px] px-2 py-1 rounded-md font-mono font-bold transition-all cursor-pointer ${
                                currentVal === preset
                                  ? 'bg-blue-900 text-white shadow-2xs'
                                  : 'bg-slate-100 hover:bg-amber-100 text-slate-700'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>

                        {/* Direct input */}
                        <div className="w-20">
                          <input
                            type="number"
                            min={1}
                            max={150}
                            value={currentVal}
                            onChange={(e) => {
                              const val = Math.max(1, Math.min(150, Number(e.target.value)));
                              setBatchSubjectMaxes((prev) => ({
                                ...prev,
                                [sbj.id]: val,
                              }));
                            }}
                            className="w-full text-xs font-mono font-bold text-center bg-slate-50 border border-slate-300 rounded-lg py-1 px-2 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 mt-3 border-t border-slate-100 flex-shrink-0">
              <div className="text-xs text-slate-600 font-semibold">
                ពិន្ទុពេញសរុបរំពឹងទុក៖{' '}
                <span className="font-mono font-bold text-blue-900">
                  {examSubjects.reduce(
                    (acc, s) => acc + (batchSubjectMaxes[s.id] ?? getSubjectMax(s.id)),
                    0
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSubjectMaxModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="button"
                  onClick={handleSaveBatchSubjectMaxes}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>រក្សាទុកទាំងអស់</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Official School Standard Honor Certificate Modal */}
      <HonorCertificateModal
        isOpen={isHonorCertModalOpen}
        onClose={() => {
          setIsHonorCertModalOpen(false);
          setHonorCertStudentId(undefined);
        }}
        students={students}
        classes={classes}
        exams={exams}
        examResults={examResults}
        initialClassId={selectedClassId}
        initialExamId={selectedExamId}
        initialStudentId={honorCertStudentId}
        precomputedResults={currentResults}
      />

      {isGradeOcrOpen && (
        <AiOcrImportModal
          mode="grades"
          classNameLabel={currentClass?.name || 'ថ្នាក់រៀន'}
          students={classStudents}
          subjects={examSubjects}
          onApplyGrades={(rows) => {
            setDraftScores((prev) => {
              const next = { ...prev };
              rows.forEach((row) => {
                const clamped: Record<string, number> = { ...(next[row.studentId] || {}) };
                Object.entries(row.scores || {}).forEach(([subId, rawVal]) => {
                  const maxAllowed = getSubjectMax(subId);
                  const numVal = Number(rawVal);
                  if (!Number.isNaN(numVal)) {
                    clamped[subId] = Math.max(0, Math.min(maxAllowed, Math.min(150, numVal)));
                  }
                });
                next[row.studentId] = clamped;
              });
              return next;
            });
            setActiveTab('input');
            setIsGradeOcrOpen(false);
            showToast(
              `បានទាញបញ្ចូលពិន្ទុពីរូបភាព/PDF ចំនួន ${rows.length} នាក់រួចរាល់! សូមផ្ទៀងផ្ទាត់ និងចុច «រក្សាទុកពិន្ទុ»។`
            );
          }}
          onClose={() => setIsGradeOcrOpen(false)}
        />
      )}

      <AnnualResultPrintModal
        isOpen={isAnnualPrintModalOpen}
        onClose={() => setIsAnnualPrintModalOpen(false)}
        classes={visibleClasses}
        students={students}
        exams={exams}
        examResults={examResults}
        attendanceRecords={resolvedAttendanceRecords}
        academicYears={resolvedAcademicYears}
        initialClassId={selectedClassId}
      />
    </div>
  );
};
