export interface ExamPrintHeaderConfig {
  kingdomTitle: string;
  mottoTitle: string;
  departmentTitle: string;
  schoolTitle: string;
  customTitle: string;
  attendanceCustomTitle: string;
  academicYearText: string;
  useShortSubjectNames: boolean;
  useSixTierGrades: boolean; // A, B, C, D, E, F
  verticalSubjectHeaders: boolean;
  tableDensity: 'normal' | 'compact';
  useCommaDecimal: boolean;
  orientation: 'portrait' | 'landscape';
  showSummaryRow: boolean;
  showSignatures: boolean;
  directorTitle: string;
  teacherTitle: string;
  attendanceDirectorTitle: string;
  attendanceTeacherTitle: string;
  locationLabel: string;
}

export const EXAM_PRINT_HEADER_KEY = 'stungtrang_pshs_monthly_semester_print_header_v1';

export interface SchoolPrintLevelPreset {
  id: 'primary' | 'lower_secondary' | 'high_school' | 'combined';
  label: string;
  schoolTitle: string;
  directorTitle: string;
  departmentTitle: string;
  officeTitle: string;
}

export const SCHOOL_PRINT_LEVEL_PRESETS: SchoolPrintLevelPreset[] = [
  {
    id: 'primary',
    label: 'បឋមសិក្សា',
    schoolTitle: 'បឋមសិក្សាសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    directorTitle: 'នាយកបឋមសិក្សាសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    departmentTitle: 'ការិយាល័យអប់រំ យុវជន និងកីឡា ស្រុកស្ទឹងត្រង់',
    officeTitle: 'ការិយាល័យអប់រំ យុវជន និងកីឡាស្រុកស្ទឹងត្រង់',
  },
  {
    id: 'lower_secondary',
    label: 'អនុវិទ្យាល័យ',
    schoolTitle: 'អនុវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    directorTitle: 'នាយកអនុវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    departmentTitle: 'ការិយាល័យអប់រំ យុវជន និងកីឡា ស្រុកស្ទឹងត្រង់',
    officeTitle: 'ការិយាល័យអប់រំ យុវជន និងកីឡាស្រុកស្ទឹងត្រង់',
  },
  {
    id: 'high_school',
    label: 'វិទ្យាល័យ',
    schoolTitle: 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    directorTitle: 'នាយកវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    departmentTitle: 'មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកំពង់ចាម',
    officeTitle: 'ការិយាល័យអប់រំ យុវជន និងកីឡាស្រុកស្ទឹងត្រង់',
  },
  {
    id: 'combined',
    label: 'បឋមសិក្សា និង វិទ្យាល័យ',
    schoolTitle: 'បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    directorTitle: 'នាយកបឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    departmentTitle: 'មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកំពង់ចាម',
    officeTitle: 'ការិយាល័យអប់រំ យុវជន និងកីឡាស្រុកស្ទឹងត្រង់',
  },
];

export const DEFAULT_EXAM_PRINT_HEADER_CONFIG: ExamPrintHeaderConfig = {
  kingdomTitle: 'ព្រះរាជាណាចក្រកម្ពុជា',
  mottoTitle: 'ជាតិ សាសនា ព្រះមហាក្សត្រ',
  departmentTitle: 'មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកំពង់ចាម',
  schoolTitle: 'បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
  customTitle: '',
  attendanceCustomTitle: '',
  academicYearText: 'ឆ្នាំសិក្សា ២០២៥ - ២០២៦',
  useShortSubjectNames: true,
  useSixTierGrades: true,
  verticalSubjectHeaders: false,
  tableDensity: 'normal',
  useCommaDecimal: false,
  orientation: 'portrait',
  showSummaryRow: false,
  showSignatures: true,
  directorTitle: 'នាយកបឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
  teacherTitle: 'គ្រូទទួលបន្ទុកប្រចាំថ្នាក់',
  attendanceDirectorTitle: 'នាយកបឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
  attendanceTeacherTitle: 'គ្រូទទួលបន្ទុកប្រចាំថ្នាក់',
  locationLabel: 'ស្ទឹងត្រង់',
};

export function loadExamPrintHeaderConfig(
  defaultAcademicYear?: string
): ExamPrintHeaderConfig {
  const fallbackYear = defaultAcademicYear
    ? `ឆ្នាំសិក្សា ${defaultAcademicYear.replace('-', ' - ')}`
    : DEFAULT_EXAM_PRINT_HEADER_CONFIG.academicYearText;
  try {
    const raw = localStorage.getItem(EXAM_PRINT_HEADER_KEY);
    if (raw) {
      return {
        ...DEFAULT_EXAM_PRINT_HEADER_CONFIG,
        academicYearText: fallbackYear,
        ...JSON.parse(raw),
      };
    }
  } catch {
    // ignore
  }
  return {
    ...DEFAULT_EXAM_PRINT_HEADER_CONFIG,
    academicYearText: fallbackYear,
  };
}

export function saveExamPrintHeaderConfig(config: ExamPrintHeaderConfig): void {
  try {
    localStorage.setItem(EXAM_PRINT_HEADER_KEY, JSON.stringify(config));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('sths-exam-header-updated'));
    }
  } catch {
    // ignore
  }
}

export function getShortKhmerGender(gender?: string): string {
  const g = (gender || '').trim();
  if (g === 'ប្រុស' || g === 'ប' || g.toLowerCase() === 'm' || g.toLowerCase() === 'male') {
    return 'ប';
  }
  if (g === 'ស្រី' || g === 'ស' || g.toLowerCase() === 'f' || g.toLowerCase() === 'female') {
    return 'ស';
  }
  return g || 'ប';
}

export function formatScoreClean(
  val: number | undefined | null,
  useComma = false
): string {
  if (val === undefined || val === null || Number.isNaN(Number(val))) return '0';
  const num = Number(val);
  const str = Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
  return useComma ? str.replace('.', ',') : str;
}

export function formatAverageDisplay(
  val: number | string | undefined | null,
  useComma = false,
  decimals = 2
): string {
  const num = typeof val === 'number' ? val : Number(val);
  if (Number.isNaN(num)) return useComma ? '0,00' : '0.00';
  const str = num.toFixed(decimals);
  return useComma ? str.replace('.', ',') : str;
}

export function getSixTierGradeLetter(
  average: number,
  effectiveMax: number = 50
): string {
  const base = effectiveMax > 0 ? effectiveMax : 50;
  const ratio = average / base;
  if (ratio >= 0.9) return 'A';
  if (ratio >= 0.8) return 'B';
  if (ratio >= 0.7) return 'C';
  if (ratio >= 0.6) return 'D';
  if (ratio >= 0.5) return 'E';
  return 'F';
}

export function abbreviateSubjectName(nameKm: string): string {
  const name = (nameKm || '').trim();
  const map: Array<[string, string]> = [
    ['គណិតវិទ្យា', 'គណិត'],
    ['គីមីវិទ្យា', 'គីមី'],
    ['រូបវិទ្យា', 'រូប'],
    ['ភាសាខ្មែរ', 'ខ្មែរ'],
    ['អក្សរសាស្ត្រខ្មែរ', 'ខ្មែរ'],
    ['សីលធម៌-ពលរដ្ឋវិទ្យា', 'សីលធម៌'],
    ['សីលធម៌-ពលរដ្ឋ', 'សីលធម៌'],
    ['ជីវវិទ្យា', 'ជីវៈ'],
    ['ផែនដីវិទ្យា', 'ផែនដី'],
    ['ប្រវត្តិវិទ្យា', 'ប្រវត្តិ'],
    ['ភូមិវិទ្យា', 'ភូមិ'],
    ['ភាសាអង់គ្លេស', 'អង់គ្លេស'],
    ['បច្ចេកវិទ្យា/ICT', 'ICT'],
    ['អប់រំកាយ និងកីឡា', 'កីឡា'],
  ];

  for (const [full, short] of map) {
    if (name === full || name.includes(full)) {
      return short;
    }
  }
  return name;
}
