import {
  AttendanceRecord,
  Exam,
  ExamResult,
  Gender,
  SchoolClass,
  Student,
} from '../types/index.ts';
import { classifyGrade } from './calculations.ts';

export interface AnnualPrintHeaderConfig {
  kingdomTitle: string;
  mottoTitle: string;
  departmentTitle: string;
  schoolTitle: string;
  officeTitle: string;
  reportTitle: string;
  classLabelOverride: string;
  academicYearText: string;
  showOrnamentDivider: boolean;
  showSummaryRow: boolean;
  showSignatures: boolean;
  directorTitle: string;
  teacherTitle: string;
  locationDateText: string;
}

export const ANNUAL_HEADER_STORAGE_KEY = 'stungtrang_pshs_annual_result_header_v1';
export const ANNUAL_REMARKS_STORAGE_KEY = 'stungtrang_pshs_annual_result_remarks_v1';

export const DEFAULT_ANNUAL_HEADER_CONFIG: AnnualPrintHeaderConfig = {
  kingdomTitle: 'ព្រះរាជាណាចក្រកម្ពុជា',
  mottoTitle: 'ជាតិ សាសនា ព្រះមហាក្សត្រ',
  departmentTitle: 'មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកំពង់ចាម',
  schoolTitle: 'បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
  officeTitle: '',
  reportTitle: 'តារាងលទ្ធផលពិន្ទុសិស្សប្រចាំឆ្នាំ',
  classLabelOverride: '',
  academicYearText: 'ឆ្នាំសិក្សា ២០២៥ - ២០២៦',
  showOrnamentDivider: true,
  showSummaryRow: false,
  showSignatures: false,
  directorTitle: 'នាយកបឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
  teacherTitle: 'គ្រូទទួលបន្ទុកប្រចាំថ្នាក់',
  locationDateText: 'ស្ទឹងត្រង់ ថ្ងៃទី...... ខែ............ ឆ្នាំ២០២៦',
};

export function loadAnnualHeaderConfig(defaultAcademicYear?: string): AnnualPrintHeaderConfig {
  const fallbackYearText = defaultAcademicYear
    ? `ឆ្នាំសិក្សា ${defaultAcademicYear.replace('-', ' - ')}`
    : DEFAULT_ANNUAL_HEADER_CONFIG.academicYearText;

  try {
    const raw = localStorage.getItem(ANNUAL_HEADER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_ANNUAL_HEADER_CONFIG,
        academicYearText: fallbackYearText,
        ...parsed,
      };
    }
  } catch {
    // ignore
  }
  return {
    ...DEFAULT_ANNUAL_HEADER_CONFIG,
    academicYearText: fallbackYearText,
  };
}

export function saveAnnualHeaderConfig(config: AnnualPrintHeaderConfig): void {
  try {
    localStorage.setItem(ANNUAL_HEADER_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function loadAnnualRemarks(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ANNUAL_REMARKS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

export function saveAnnualRemarks(remarks: Record<string, string>): void {
  try {
    localStorage.setItem(ANNUAL_REMARKS_STORAGE_KEY, JSON.stringify(remarks));
  } catch {
    // ignore
  }
}

export interface AnnualStudentRow {
  studentId: string;
  studentCode: string;
  khmerName: string;
  gender: Gender;
  sem1Avg: number | null;
  sem2Avg: number | null;
  annualAvg: number | null;
  rank: number | null;
  gradeLetter: string;
  resultLabel: 'ជាប់' | 'ធ្លាក់' | '—';
  isPassed: boolean | null;
  excusedAbsences: number;
  unexcusedAbsences: number;
  totalAbsences: number;
  remarks: string;
}

export interface AnnualClassSummary {
  rows: AnnualStudentRow[];
  totalStudents: number;
  femaleCount: number;
  gradedCount: number;
  passedCount: number;
  passedFemaleCount: number;
  failedCount: number;
  effectiveMaxScore: number;
  sem1SourceLabel: string;
  sem2SourceLabel: string;
}

function getExamEffectiveSubjectMax(exam?: Exam): number {
  if (!exam) return 50;
  const subIds = exam.subjectIds || [];
  if (subIds.length > 0 && exam.subjectMaxScores) {
    let sum = 0;
    let count = 0;
    for (const sid of subIds) {
      const val = exam.subjectMaxScores[sid];
      sum += typeof val === 'number' && val > 0 ? val : exam.maxScorePerSubject || 50;
      count++;
    }
    if (count > 0) return Number((sum / count).toFixed(2));
  }
  return exam.maxScorePerSubject > 0 ? exam.maxScorePerSubject : 50;
}

function resolveStudentSemesterAverage(
  studentId: string,
  classId: string,
  semesterLabel: 'ឆមាសទី ១' | 'ឆមាសទី ២',
  mode: string, // 'auto' | specific examId
  exams: Exam[],
  examResults: ExamResult[]
): { avg: number | null; usedMonthlyFallback: boolean } {
  if (mode !== 'auto') {
    const match = examResults.find(
      (r) => r.examId === mode && r.studentId === studentId && r.classId === classId
    ) || examResults.find((r) => r.examId === mode && r.studentId === studentId);
    return {
      avg: match ? Number(match.average) : null,
      usedMonthlyFallback: false,
    };
  }

  // 1. Prefer saved Semester Exam for this semester
  const semesterExam = exams.find(
    (e) => e.type === 'semester' && e.semester === semesterLabel
  );
  if (semesterExam) {
    const semMatch =
      examResults.find(
        (r) =>
          r.examId === semesterExam.id &&
          r.studentId === studentId &&
          r.classId === classId
      ) ||
      examResults.find(
        (r) => r.examId === semesterExam.id && r.studentId === studentId
      );
    if (semMatch) {
      return { avg: Number(semMatch.average), usedMonthlyFallback: false };
    }
  }

  // 2. Fallback: average of saved monthly exams in that semester
  const monthlyExamsInSem = exams.filter(
    (e) => e.type === 'monthly' && e.semester === semesterLabel
  );
  const monthlyAverages: number[] = [];
  for (const mEx of monthlyExamsInSem) {
    const mMatch =
      examResults.find(
        (r) =>
          r.examId === mEx.id &&
          r.studentId === studentId &&
          r.classId === classId
      ) ||
      examResults.find((r) => r.examId === mEx.id && r.studentId === studentId);
    if (mMatch && typeof mMatch.average === 'number' && !Number.isNaN(mMatch.average)) {
      monthlyAverages.push(Number(mMatch.average));
    }
  }

  if (monthlyAverages.length > 0) {
    const mean =
      monthlyAverages.reduce((acc, v) => acc + v, 0) / monthlyAverages.length;
    return { avg: Number(mean.toFixed(2)), usedMonthlyFallback: true };
  }

  return { avg: null, usedMonthlyFallback: false };
}

export function computeAnnualClassResults(params: {
  classInfo?: SchoolClass;
  students: Student[];
  exams: Exam[];
  examResults: ExamResult[];
  attendanceRecords: AttendanceRecord[];
  sem1ExamMode?: string; // 'auto' or examId
  sem2ExamMode?: string; // 'auto' or examId
  sortBy?: 'rank' | 'name';
  customRemarks?: Record<string, string>;
  maxScoreOverride?: number;
}): AnnualClassSummary {
  const {
    classInfo,
    students,
    exams,
    examResults,
    attendanceRecords,
    sem1ExamMode = 'auto',
    sem2ExamMode = 'auto',
    sortBy = 'rank',
    customRemarks = {},
    maxScoreOverride,
  } = params;

  const classId = classInfo?.id || '';
  const classStudents = classId
    ? students.filter((s) => s.classId === classId)
    : students;

  const sem1ExamObj =
    sem1ExamMode !== 'auto'
      ? exams.find((e) => e.id === sem1ExamMode)
      : exams.find((e) => e.type === 'semester' && e.semester === 'ឆមាសទី ១');
  const sem2ExamObj =
    sem2ExamMode !== 'auto'
      ? exams.find((e) => e.id === sem2ExamMode)
      : exams.find((e) => e.type === 'semester' && e.semester === 'ឆមាសទី ២');

  const detectedMax = Number(
    (
      (getExamEffectiveSubjectMax(sem1ExamObj) +
        getExamEffectiveSubjectMax(sem2ExamObj)) /
      2
    ).toFixed(2)
  );
  const effectiveMaxScore =
    maxScoreOverride && maxScoreOverride > 0 ? maxScoreOverride : detectedMax || 50;

  let usedSem1Monthly = false;
  let usedSem2Monthly = false;

  const rawRows: AnnualStudentRow[] = classStudents.map((stu) => {
    const sem1Res = resolveStudentSemesterAverage(
      stu.id,
      stu.classId,
      'ឆមាសទី ១',
      sem1ExamMode,
      exams,
      examResults
    );
    const sem2Res = resolveStudentSemesterAverage(
      stu.id,
      stu.classId,
      'ឆមាសទី ២',
      sem2ExamMode,
      exams,
      examResults
    );

    if (sem1Res.usedMonthlyFallback) usedSem1Monthly = true;
    if (sem2Res.usedMonthlyFallback) usedSem2Monthly = true;

    const sem1Avg =
      sem1Res.avg !== null ? Number(sem1Res.avg.toFixed(2)) : null;
    const sem2Avg =
      sem2Res.avg !== null ? Number(sem2Res.avg.toFixed(2)) : null;

    let annualAvg: number | null = null;
    if (sem1Avg !== null && sem2Avg !== null) {
      annualAvg = Number(((sem1Avg + sem2Avg) / 2).toFixed(2));
    } else if (sem1Avg !== null) {
      annualAvg = sem1Avg;
    } else if (sem2Avg !== null) {
      annualAvg = sem2Avg;
    }

    let gradeLetter = '—';
    let resultLabel: 'ជាប់' | 'ធ្លាក់' | '—' = '—';
    let isPassed: boolean | null = null;

    if (annualAvg !== null) {
      const cls = classifyGrade(annualAvg, effectiveMaxScore);
      gradeLetter = cls.gradeLetter;
      isPassed = cls.isPassed;
      resultLabel = cls.isPassed ? 'ជាប់' : 'ធ្លាក់';
    }

    const stuAtt = attendanceRecords.filter((r) => r.studentId === stu.id);
    const excusedAbsences = stuAtt.filter(
      (r) => r.status === 'absent_permission'
    ).length;
    const unexcusedAbsences = stuAtt.filter(
      (r) => r.status === 'absent_no_permission'
    ).length;

    return {
      studentId: stu.id,
      studentCode: stu.studentId,
      khmerName: stu.khmerName,
      gender: stu.gender,
      sem1Avg,
      sem2Avg,
      annualAvg,
      rank: null,
      gradeLetter,
      resultLabel,
      isPassed,
      excusedAbsences,
      unexcusedAbsences,
      totalAbsences: excusedAbsences + unexcusedAbsences,
      remarks: customRemarks[stu.id] || '',
    };
  });

  // Compute tie-aware ranks sorted descending by annualAvg
  const rankedOrder = [...rawRows].sort((a, b) => {
    if (a.annualAvg === null && b.annualAvg === null) {
      return a.khmerName.localeCompare(b.khmerName, 'km');
    }
    if (a.annualAvg === null) return 1;
    if (b.annualAvg === null) return -1;
    if (b.annualAvg !== a.annualAvg) return b.annualAvg - a.annualAvg;
    return a.khmerName.localeCompare(b.khmerName, 'km');
  });

  let currentRank = 1;
  let gradedPos = 0;
  let prevScore: number | null = null;
  const rankById = new Map<string, number | null>();

  for (const row of rankedOrder) {
    if (row.annualAvg === null) {
      rankById.set(row.studentId, null);
      continue;
    }
    gradedPos++;
    if (prevScore !== null && row.annualAvg < prevScore) {
      currentRank = gradedPos;
    }
    prevScore = row.annualAvg;
    rankById.set(row.studentId, currentRank);
  }

  rawRows.forEach((r) => {
    r.rank = rankById.get(r.studentId) ?? null;
  });

  const sortedRows =
    sortBy === 'rank'
      ? rankedOrder
      : [...rawRows].sort((a, b) => a.khmerName.localeCompare(b.khmerName, 'km'));

  const totalStudents = sortedRows.length;
  const femaleCount = sortedRows.filter((r) => r.gender === 'ស្រី').length;
  const gradedCount = sortedRows.filter((r) => r.annualAvg !== null).length;
  const passedCount = sortedRows.filter((r) => r.isPassed === true).length;
  const passedFemaleCount = sortedRows.filter(
    (r) => r.isPassed === true && r.gender === 'ស្រី'
  ).length;
  const failedCount = sortedRows.filter((r) => r.isPassed === false).length;

  const sem1SourceLabel =
    sem1ExamMode !== 'auto'
      ? sem1ExamObj?.title || 'ការប្រឡងឆមាសទី ១'
      : usedSem1Monthly
      ? 'ឆមាសទី ១ + មធ្យមខែ'
      : sem1ExamObj?.title || 'ការប្រឡងឆមាសទី ១';

  const sem2SourceLabel =
    sem2ExamMode !== 'auto'
      ? sem2ExamObj?.title || 'ការប្រឡងឆមាសទី ២'
      : usedSem2Monthly
      ? 'ឆមាសទី ២ + មធ្យមខែ'
      : sem2ExamObj?.title || 'ការប្រឡងឆមាសទី ២';

  return {
    rows: sortedRows,
    totalStudents,
    femaleCount,
    gradedCount,
    passedCount,
    passedFemaleCount,
    failedCount,
    effectiveMaxScore,
    sem1SourceLabel,
    sem2SourceLabel,
  };
}
