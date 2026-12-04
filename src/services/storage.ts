import {
  Student,
  Teacher,
  SchoolClass,
  Subject,
  AttendanceRecord,
  AttendanceSession,
  TimetableSlot,
  Exam,
  ExamResult,
  AcademicYear,
  User,
  NotificationItem,
  AuditLogItem,
  AttendanceStatus,
  BannerSlide,
  StudentBehaviorRecord,
  EnrollmentHistory,
  TeacherAttendanceRecord,
  TeacherAttendanceStatus,
  SchoolHoliday,
  LeaveRequest,
  LeaveRequestStatus,
  LibraryBook,
  BorrowRecord,
  ExamRoomPlan,
  ExamRoomSeat,
  VerificationRecord,
  VerificationDocType,
  Announcement,
  ScholarshipRecord,
  ScholarshipStatus,
  ParentTeacherMeeting,
  MeetingStatus,
  GradeAppealRequest,
  GradeAppealStatus,
  SchoolClub,
  ClubAchievement,
  GateScanLog,
  GateScanDirection,
  GateScanMethod,
  ExamPaperItem,
  OnlineQuiz,
  QuizAttempt,
  YearEndRolloverSnapshot,
  TimetableConflictItem,
} from '../types/index.ts';
import {
  startFirestoreSync,
  syncStudentToCloud,
  removeStudentFromCloud,
  syncTeacherToCloud,
  removeTeacherFromCloud,
  syncClassToCloud,
  removeClassFromCloud,
  syncAttendanceRecordToCloud,
  removeAttendanceRecordFromCloud,
  syncExamResultToCloud,
  syncUserToCloud,
  syncEnrollmentHistoryToCloud,
  syncTeacherAttendanceToCloud,
  removeTeacherAttendanceFromCloud,
  syncHolidayToCloud,
  removeHolidayFromCloud,
  syncLeaveRequestToCloud,
  removeLeaveRequestFromCloud,
  syncLibraryBookToCloud,
  removeLibraryBookFromCloud,
  syncBorrowRecordToCloud,
  removeBorrowRecordFromCloud,
  syncExamRoomToCloud,
  removeExamRoomFromCloud,
  syncVerificationToCloud,
  removeVerificationFromCloud,
  syncAnnouncementToCloud,
  removeAnnouncementFromCloud,
  syncScholarshipToCloud,
  removeScholarshipFromCloud,
  syncPtMeetingToCloud,
  removePtMeetingFromCloud,
  syncGradeAppealToCloud,
  removeGradeAppealFromCloud,
  syncClubToCloud,
  removeClubFromCloud,
  syncClubAchievementToCloud,
  removeClubAchievementFromCloud,
  syncGateLogToCloud,
  removeGateLogFromCloud,
  syncExamPaperToCloud,
  removeExamPaperFromCloud,
  syncQuizToCloud,
  removeQuizFromCloud,
  syncQuizAttemptToCloud,
  toSafeFirestoreId,
} from './firebaseSync.ts';
import { parseVerificationInput, sanitizeCodeSegment } from '../utils/qrVerification.ts';

const DB_KEY = 'stungtrang_pshs_db_v1';
const AUTH_SESSION_KEY = 'stungtrang_pshs_auth_session';
const LOGGED_OUT_KEY = 'stungtrang_pshs_logged_out';

export interface SchoolDatabase {
  systemAccessCode: string; // The single universal login passcode for all users
  users: User[];
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  attendanceSessions: AttendanceSession[];
  attendanceRecords: AttendanceRecord[];
  exams: Exam[];
  examResults: ExamResult[];
  academicYears: AcademicYear[];
  notifications: NotificationItem[];
  auditLogs: AuditLogItem[];
  banners: BannerSlide[];
  behaviorRecords: StudentBehaviorRecord[];
  enrollmentHistory?: EnrollmentHistory[];
  teacherAttendance?: TeacherAttendanceRecord[];
  holidays?: SchoolHoliday[];
  leaveRequests?: LeaveRequest[];
  libraryBooks?: LibraryBook[];
  borrowRecords?: BorrowRecord[];
  examRooms?: ExamRoomPlan[];
  verificationRecords?: VerificationRecord[];
  announcements?: Announcement[];
  scholarships?: ScholarshipRecord[];
  ptMeetings?: ParentTeacherMeeting[];
  gradeAppeals?: GradeAppealRequest[];
  clubs?: SchoolClub[];
  clubAchievements?: ClubAchievement[];
  gateLogs?: GateScanLog[];
  examPapers?: ExamPaperItem[];
  quizzes?: OnlineQuiz[];
  quizAttempts?: QuizAttempt[];
  rolloverSnapshots?: YearEndRolloverSnapshot[];
  telegramSettings: {
    botUsername: string;
    botToken: string;
    chatId: string;
    isEnabled: boolean;
  };
  deletedIds?: string[];
}

const DEFAULT_SYSTEM_ACCESS_CODE = 'Udom26';

const INITIAL_EXAM_PAPERS: ExamPaperItem[] = [
  {
    id: 'exp-bacii-math-2025',
    title: 'វិញ្ញាសាត្រៀមប្រឡងបាក់ឌុប គណិតវិទ្យា (ថ្នាក់វិទ្យាសាស្ត្រ)',
    gradeLevel: 'ថ្នាក់ទី ១២',
    subjectId: 'sbj-math',
    subjectName: 'គណិតវិទ្យា',
    category: 'bacii',
    academicYear: '២០២៥-២០២៦',
    durationMinutes: 150,
    totalPoints: 125,
    contentMarkdown:
      'I. គណនាលីមីត និងដេរីវេនៃអនុគមន៍\n១) គណនា lim(x->0) (sin 3x) / x\n២) រកដេរីវេទី១ នៃអនុគមន៍ f(x) = x^3 - 3x^2 + 2x - 5\n\nII. ចំនួនកុំផ្លិច និងប្រូបាប៊ីលីតេ\n១) ដោះស្រាយសមីការ z^2 - 4z + 13 = 0 ក្នុងសំណុំចំនួនកុំផ្លិច C\n២) ប្រអប់មួយមានបាល់ក្រហម ៤ និងបាល់ខៀវ ៦។ គណនាប្រូបាបចាប់បានបាល់ក្រហម ២ ព្រមគ្នា។',
    answerKey:
      'I. ១) ចម្លើយ = 3  |  ២) f\'(x) = 3x^2 - 6x + 2\nII. ១) Δ\' = 4 - 13 = -9 = (3i)^2 => z1 = 2 + 3i, z2 = 2 - 3i  |  ២) P = C(4,2) / C(10,2) = 6 / 45 = 2/15',
    createdBy: 'រដ្ឋបាលវិទ្យាល័យ',
    createdAt: '2025-11-01T08:00:00.000Z',
  },
  {
    id: 'exp-diploma-khm-2025',
    title: 'វិញ្ញាសាត្រៀមឌីប្លូម ភាសាខ្មែរ (តែងសេចក្ដី និងវេយ្យាករណ៍)',
    gradeLevel: 'ថ្នាក់ទី ៩',
    subjectId: 'sbj-khmer',
    subjectName: 'ភាសាខ្មែរ',
    category: 'diploma_9',
    academicYear: '២០២៥-២០២៦',
    durationMinutes: 120,
    totalPoints: 100,
    contentMarkdown:
      'ផ្នែកទី ១៖ វេយ្យាករណ៍ និងសំណួរអក្សរសិល្ប៍\n១) ចូរពន្យល់ន័យពាក្យ "វប្បធម៌" និង "អរិយធម៌"។\n២) ចូរបែងចែកប្រភេទនៃនាមក្នុងភាសាខ្មែរព្រមទាំងលើកឧទាហរណ៍។\n\nផ្នែកទី ២៖ តែងសេចក្ដីពន្យល់\nប្រធាន៖ «ចំណេះវិជ្ជាគឺជាទ្រព្យដ៏ប្រសើរដែលគ្មានចោរណាលួចបានឡើយ»។ ចូរពន្យល់ដោយលើកឧទាហរណ៍មកបញ្ជាក់។',
    answerKey:
      'ផ្នែកទី ១៖ វប្បធម៌ (ការរីកចម្រើនផ្នែកចំណេះដឹង ប្រពៃណី សិល្បៈ) | អរិយធម៌ (ការរួមបញ្ចូលរវាងវប្បធម៌ និងសង្គមធម៌)។\nផ្នែកទី ២៖ គម្រោងតែងសេចក្ដី (សេចក្ដីផ្ដើម - តួសេចក្ដីពន្យល់គំនិតសំខាន់ និងអំណះអំណាង - សេចក្ដីបញ្ចប់)។',
    createdBy: 'រដ្ឋបាលវិទ្យាល័យ',
    createdAt: '2025-11-02T08:00:00.000Z',
  },
];

const INITIAL_ONLINE_QUIZZES: OnlineQuiz[] = [
  {
    id: 'qz-bacii-physics-01',
    title: 'តេស្តសាកល្បង រូបវិទ្យា ថ្នាក់ទី ១២ (ទែម៉ូឌីណាមិច & មេកានិច)',
    gradeLevel: 'ថ្នាក់ទី ១២',
    subjectId: 'sbj-phys',
    subjectName: 'រូបវិទ្យា',
    category: 'bacii',
    durationMinutes: 15,
    isPublished: true,
    createdBy: 'រដ្ឋបាលវិទ្យាល័យ',
    createdAt: '2025-11-05T08:00:00.000Z',
    questions: [
      {
        id: 'qq-1',
        prompt: 'តើខ្នាតអន្តរជាតិ (SI) នៃកម្លាំងគឺជាអ្វី?',
        options: ['ស៊ូល (Joule)', 'ញូតុន (Newton)', 'វ៉ាត់ (Watt)', 'ប៉ាស្កាល់ (Pascal)'],
        correctIndex: 1,
        explanation: 'កម្លាំងវាស់ជាញូតុន (N) ដោយ 1 N = 1 kg·m/s²។',
      },
      {
        id: 'qq-2',
        prompt: 'តាមច្បាប់ទី ១ នៃទែម៉ូឌីណាមិច បម្រែបម្រួលថាមពលក្នុង ΔU ស្មើនឹងអ្វី?',
        options: ['Q + W', 'Q × W', 'Q / W', 'Q - P'],
        correctIndex: 0,
        explanation: 'ΔU = Q + W (កំដៅបូកកម្មន្តមេកានិចដែលប្រព័ន្ធទទួល)។',
      },
      {
        id: 'qq-3',
        prompt: 'ល្បឿននៃពន្លឺក្នុងសុញ្ញាកាសមានតម្លៃប្រហែលប៉ុន្មាន?',
        options: ['3 × 10^6 m/s', '3 × 10^7 m/s', '3 × 10^8 m/s', '3 × 10^9 m/s'],
        correctIndex: 2,
        explanation: 'ល្បឿនពន្លឺក្នុងសុញ្ញាកាស c ≈ 3 × 10^8 m/s។',
      },
      {
        id: 'qq-4',
        prompt: 'នៅពេលវត្ថុធ្លាក់សេរីដោយគ្មានល្បឿនដើម សំទុះទំនាញផែនដីប្រហែលប៉ុន្មាន?',
        options: ['6.8 m/s²', '9.8 m/s²', '12.5 m/s²', '1.6 m/s²'],
        correctIndex: 1,
        explanation: 'តម្លៃស្តង់ដារនៃសំទុះទំនាញផែនដី g ≈ 9.8 m/s²។',
      },
    ],
  },
  {
    id: 'qz-grade7-math-01',
    title: 'តេស្តអនុវត្ត គណិតវិទ្យា ថ្នាក់ទី ៧ (សមីការ និងប្រភាគ)',
    gradeLevel: 'ថ្នាក់ទី ៧',
    subjectId: 'sbj-math',
    subjectName: 'គណិតវិទ្យា',
    category: 'practice',
    durationMinutes: 10,
    isPublished: true,
    createdBy: 'រដ្ឋបាលវិទ្យាល័យ',
    createdAt: '2025-11-06T08:00:00.000Z',
    questions: [
      {
        id: 'qq-7-1',
        prompt: 'ដោះស្រាយសមីការ៖ 2x + 6 = 14 តើ x ស្មើប៉ុន្មាន?',
        options: ['x = 3', 'x = 4', 'x = 5', 'x = 10'],
        correctIndex: 1,
        explanation: '2x = 14 - 6 = 8 => x = 4។',
      },
      {
        id: 'qq-7-2',
        prompt: 'គណនាផលបូកប្រភាគ៖ 1/2 + 1/4 = ?',
        options: ['2/6', '3/4', '2/4', '1/6'],
        correctIndex: 1,
        explanation: '1/2 = 2/4 ដូច្នេះ 2/4 + 1/4 = 3/4។',
      },
      {
        id: 'qq-7-3',
        prompt: 'ផលបូកមុំខាងក្នុងទាំង ៣ នៃត្រីកោណមួយស្មើនឹងប៉ុន្មានដឺក្រេ?',
        options: ['90°', '120°', '180°', '360°'],
        correctIndex: 2,
        explanation: 'ផលបូកមុំក្នុងត្រីកោណតែងស្មើ 180° ជានិច្ច។',
      },
    ],
  },
];

const INITIAL_USERS: User[] = [
  {
    id: 'usr-admin',
    username: 'admin',
    password: DEFAULT_SYSTEM_ACCESS_CODE,
    name: 'រដ្ឋបាល វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    role: 'admin',
    email: 'admin@stungtranghs.edu.kh',
    phone: '',
    status: 'active',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    createdAt: '2025-10-01',
  },
];

const INITIAL_ACADEMIC_YEARS: AcademicYear[] = [
  {
    id: 'sths-ay-2025-2026',
    name: '២០២៥-២០២៦',
    startDate: '2025-10-01',
    endDate: '2026-07-31',
    currentSemester: 'ឆមាសទី ១',
    isCurrent: true,
  },
];

const INITIAL_CLASSES: SchoolClass[] = [
  {
    id: 'sths-cls-7a',
    name: 'ថ្នាក់ទី ៧ ក',
    gradeLevel: 'ថ្នាក់ទី ៧',
    educationLevel: 'secondary',
    academicYearId: 'sths-ay-2025-2026',
    roomNumber: 'បន្ទប់ ១០១',
    maxCapacity: 45,
    currentStudentCount: 0,
  },
  {
    id: 'sths-cls-8a',
    name: 'ថ្នាក់ទី ៨ ក',
    gradeLevel: 'ថ្នាក់ទី ៨',
    educationLevel: 'secondary',
    academicYearId: 'sths-ay-2025-2026',
    roomNumber: 'បន្ទប់ ១០២',
    maxCapacity: 45,
    currentStudentCount: 0,
  },
  {
    id: 'sths-cls-9a',
    name: 'ថ្នាក់ទី ៩ ក',
    gradeLevel: 'ថ្នាក់ទី ៩',
    educationLevel: 'secondary',
    academicYearId: 'sths-ay-2025-2026',
    roomNumber: 'បន្ទប់ ១០៣',
    maxCapacity: 45,
    currentStudentCount: 0,
  },
  {
    id: 'sths-cls-10a',
    name: 'ថ្នាក់ទី ១០ ក',
    gradeLevel: 'ថ្នាក់ទី ១០',
    educationLevel: 'high_school',
    academicYearId: 'sths-ay-2025-2026',
    roomNumber: 'បន្ទប់ ២០១',
    maxCapacity: 45,
    currentStudentCount: 0,
  },
  {
    id: 'sths-cls-11a',
    name: 'ថ្នាក់ទី ១១ ក',
    gradeLevel: 'ថ្នាក់ទី ១១',
    educationLevel: 'high_school',
    academicYearId: 'sths-ay-2025-2026',
    roomNumber: 'បន្ទប់ ២០២',
    maxCapacity: 45,
    currentStudentCount: 0,
  },
  {
    id: 'sths-cls-12a',
    name: 'ថ្នាក់ទី ១២ ក',
    gradeLevel: 'ថ្នាក់ទី ១២',
    educationLevel: 'high_school',
    academicYearId: 'sths-ay-2025-2026',
    roomNumber: 'បន្ទប់ ២០៣',
    maxCapacity: 45,
    currentStudentCount: 0,
  },
];

const INITIAL_TEACHERS: Teacher[] = [];

const INITIAL_SUBJECTS: Subject[] = [
  { id: 'sbj-khmer', code: 'KHM-HS', nameKm: 'ភាសាខ្មែរ', nameEn: 'Khmer Language', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 6, teacherName: '' },
  { id: 'sbj-math', code: 'MTH-HS', nameKm: 'គណិតវិទ្យា', nameEn: 'Mathematics', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 6, teacherName: '' },
  { id: 'sbj-physics', code: 'PHY-HS', nameKm: 'រូបវិទ្យា', nameEn: 'Physics', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 3, teacherName: '' },
  { id: 'sbj-chem', code: 'CHM-HS', nameKm: 'គីមីវិទ្យា', nameEn: 'Chemistry', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 2, teacherName: '' },
  { id: 'sbj-bio', code: 'BIO-HS', nameKm: 'ជីវវិទ្យា', nameEn: 'Biology', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 3, teacherName: '' },
  { id: 'sbj-earth', code: 'EAR-HS', nameKm: 'ផែនដីវិទ្យា', nameEn: 'Earth Science', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 2, teacherName: '' },
  { id: 'sbj-history', code: 'HIS-HS', nameKm: 'ប្រវត្តិវិទ្យា', nameEn: 'History', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 2, teacherName: '' },
  { id: 'sbj-geo', code: 'GEO-HS', nameKm: 'ភូមិវិទ្យា', nameEn: 'Geography', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 2, teacherName: '' },
  { id: 'sbj-civics', code: 'CIV-HS', nameKm: 'សីលធម៌-ពលរដ្ឋវិទ្យា', nameEn: 'Civics & Morals', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 2, teacherName: '' },
  { id: 'sbj-eng', code: 'ENG-HS', nameKm: 'ភាសាអង់គ្លេស', nameEn: 'English Language', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 4, teacherName: '' },
  { id: 'sbj-ict', code: 'ICT-HS', nameKm: 'បច្ចេកវិទ្យា/ICT', nameEn: 'Information Tech', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 2, teacherName: '' },
  { id: 'sbj-pe', code: 'PE-HS', nameKm: 'អប់រំកាយ និងកីឡា', nameEn: 'Physical Education', gradeLevel: 'ថ្នាក់ទី ៧-១២', hoursPerWeek: 2, teacherName: '' },
];

const INITIAL_STUDENTS: Student[] = [];

const INITIAL_ATTENDANCE_SESSIONS: AttendanceSession[] = [];

const INITIAL_ATTENDANCE_RECORDS: AttendanceRecord[] = [];

const INITIAL_TIMETABLE: TimetableSlot[] = [];

const DEFAULT_EXAM_SUBJECT_IDS = [
  'sbj-khmer',
  'sbj-math',
  'sbj-physics',
  'sbj-chem',
  'sbj-bio',
  'sbj-eng',
];

const INITIAL_EXAMS: Exam[] = [
  {
    id: 'ex-jan-2026',
    title: 'ការប្រឡងប្រចាំខែ មករា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ១',
    month: 'មករា',
    date: '2026-01-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-feb-2026',
    title: 'ការប្រឡងប្រចាំខែ កុម្ភៈ',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ១',
    month: 'កុម្ភៈ',
    date: '2026-02-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-mar-2026',
    title: 'ការប្រឡងប្រចាំខែ មីនា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ១',
    month: 'មីនា',
    date: '2026-03-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-apr-2026',
    title: 'ការប្រឡងប្រចាំខែ មេសា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ២',
    month: 'មេសា',
    date: '2026-04-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-may-2026',
    title: 'ការប្រឡងប្រចាំខែ ឧសភា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ២',
    month: 'ឧសភា',
    date: '2026-05-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-jun-2026',
    title: 'ការប្រឡងប្រចាំខែ មិថុនា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ២',
    month: 'មិថុនា',
    date: '2026-06-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-jul-2026',
    title: 'ការប្រឡងប្រចាំខែ កក្កដា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ២',
    month: 'កក្កដា',
    date: '2026-07-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-aug-2026',
    title: 'ការប្រឡងប្រចាំខែ សីហា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ២',
    month: 'សីហា',
    date: '2026-08-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-sep-2026',
    title: 'ការប្រឡងប្រចាំខែ កញ្ញា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ២',
    month: 'កញ្ញា',
    date: '2026-09-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-oct-2026',
    title: 'ការប្រឡងប្រចាំខែ តុលា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ១',
    month: 'តុលា',
    date: '2026-10-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-nov-2026',
    title: 'ការប្រឡងប្រចាំខែ វិច្ឆិកា',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ១',
    month: 'វិច្ឆិកា',
    date: '2026-11-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-dec-2026',
    title: 'ការប្រឡងប្រចាំខែ ធ្នូ',
    type: 'monthly',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ១',
    month: 'ធ្នូ',
    date: '2026-12-25',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-sem1-2026',
    title: 'ការប្រឡងឆមាសទី ១',
    type: 'semester',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ១',
    date: '2026-03-30',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
  {
    id: 'ex-sem2-2026',
    title: 'ការប្រឡងឆមាសទី ២',
    type: 'semester',
    academicYearId: 'sths-ay-2025-2026',
    semester: 'ឆមាសទី ២',
    date: '2026-07-30',
    maxScorePerSubject: 50,
    subjectIds: [...DEFAULT_EXAM_SUBJECT_IDS],
  },
];

const INITIAL_EXAM_RESULTS: ExamResult[] = [];

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'sths-notif-1',
    type: 'system',
    recipientName: 'រដ្ឋបាលវិទ្យាល័យ (Admin)',
    recipientPhone: '-',
    studentName: 'ទូទៅ',
    title: 'ស្វាគមន៍មកកាន់ប្រព័ន្ធគ្រប់គ្រងសាលាថ្មី',
    message: 'ប្រព័ន្ធគ្រប់គ្រងសាលារៀន វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់ ត្រូវបានបង្កើតថ្មីដាច់ដោយឡែក និងដំណើរការប្រក្រតី ២៤/៧។',
    status: 'sent',
    sentAt: new Date().toISOString(),
  },
];

const INITIAL_AUDIT_LOGS: AuditLogItem[] = [
  {
    id: 'sths-log-1',
    userName: 'ប្រព័ន្ធ',
    role: 'admin',
    action: 'ចាប់ផ្ដើមប្រព័ន្ធថ្មី',
    details: 'ប្រព័ន្ធគ្រប់គ្រង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់ ត្រូវបានបង្កើតជាមួយមូលដ្ឋានទិន្នន័យថ្មីដាច់ដោយឡែក',
    timestamp: new Date().toISOString(),
  },
];

const INITIAL_BANNERS: BannerSlide[] = [
  {
    id: 'sths-banner-1',
    badge: 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
    location: 'ស្រុកស្ទឹងត្រង់ ខេត្តកំពង់ចាម',
    title: 'ផ្ទាំងគ្រប់គ្រងទូទៅរបស់វិទ្យាល័យ',
    subtitle: 'ប្រព័ន្ធគ្រប់គ្រងទិន្នន័យអប់រំ វត្តមានសិស្ស និងលទ្ធផលប្រឡងឌីជីថល ឆ្នាំសិក្សា ២០២៥-២០២៦',
    imageUrl: 'https://images.unsplash.com/photo-1580582932707-520aed937b7b?w=1200&auto=format&fit=crop&q=80',
    gradient: 'from-blue-950 via-indigo-950 to-slate-900',
    primaryButtonText: 'កត់ត្រាវត្តមានឥឡូវនេះ',
    primaryButtonAction: 'attendance',
    secondaryButtonText: 'របាយការណ៍វត្តមាន',
    secondaryButtonAction: 'attendance_reports',
    isActive: true,
    order: 1,
  },
  {
    id: 'sths-banner-2',
    badge: 'ការប្រឡង & ពិន្ទុសិស្ស',
    location: 'បន្ទប់ប្រឡង និងការិយាល័យសិក្សា',
    title: 'បញ្ចូលពិន្ទុ និងចំណាត់ថ្នាក់សិស្សឆមាស',
    subtitle: 'ប្រព័ន្ធគណនាពិន្ទុ មធ្យមភាគ និងចំណាត់ថ្នាក់សិស្សដោយស្វ័យប្រវត្តិតាមស្ដង់ដារក្រសួងអប់រំ',
    imageUrl: 'https://images.unsplash.com/photo-1427504494785-3a9ca7044f45?w=1200&auto=format&fit=crop&q=80',
    gradient: 'from-purple-950 via-indigo-950 to-blue-950',
    primaryButtonText: 'បញ្ចូលពិន្ទុប្រឡង',
    primaryButtonAction: 'exams',
    secondaryButtonText: 'កាលវិភាគសិក្សា',
    secondaryButtonAction: 'timetable',
    isActive: true,
    order: 2,
  },
  {
    id: 'sths-banner-3',
    badge: 'Telegram Bot & ជូនដំណឹង',
    location: 'ប្រព័ន្ធស្វ័យប្រវត្តិកម្ម ២៤/៧',
    title: 'ភ្ជាប់ទំនាក់ទំនងជាមួយអាណាព្យាបាលសិស្ស',
    subtitle: 'ផ្ញើសារជូនដំណឹងអវត្តមានសិស្ស និងដំណឹងបន្ទាន់សាលារៀនទៅកាន់ Telegram ភ្លាមៗ',
    imageUrl: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=1200&auto=format&fit=crop&q=80',
    gradient: 'from-slate-950 via-blue-950 to-emerald-950',
    primaryButtonText: 'ផ្ញើសារជូនដំណឹង',
    primaryButtonAction: 'telegram',
    secondaryButtonText: 'បញ្ជីឈ្មោះសិស្ស',
    secondaryButtonAction: 'students',
    isActive: true,
    order: 3,
  },
];

const INITIAL_BEHAVIOR_RECORDS: StudentBehaviorRecord[] = [];

const INITIAL_HOLIDAYS: SchoolHoliday[] = [
  {
    id: 'hol-indep-2025',
    title: 'បុណ្យឯករាជ្យជាតិ (Independence Day)',
    startDate: '2025-11-09',
    endDate: '2025-11-09',
    type: 'national',
    description: 'ទិវាបុណ្យឯករាជ្យជាតិ ៩ វិច្ឆិកា',
  },
  {
    id: 'hol-water-2025',
    title: 'ព្រះរាជពិធីបុណ្យអុំទូក (Water Festival)',
    startDate: '2025-11-04',
    endDate: '2025-11-06',
    type: 'national',
    description: 'ព្រះរាជពិធីបុណ្យអុំទូក បណ្ដែតប្រទីប និងសំពះព្រះខែ អកអំបុក',
  },
  {
    id: 'hol-kny-2026',
    title: 'ពិធីបុណ្យចូលឆ្នាំថ្មីប្រពៃណីជាតិ (Khmer New Year)',
    startDate: '2026-04-14',
    endDate: '2026-04-16',
    type: 'national',
    description: 'ឈប់សម្រាកប្រពៃណីជាតិខ្មែរ',
  },
  {
    id: 'hol-visak-2026',
    title: 'ពិធីបុណ្យវិសាខបូជា (Visak Bochea Day)',
    startDate: '2026-05-01',
    endDate: '2026-05-01',
    type: 'national',
    description: 'ទិវាបុណ្យវិសាខបូជា និងទិវាពលកម្មអន្តរជាតិ',
  },
  {
    id: 'hol-children-2026',
    title: 'ទិវាកុមារអន្តរជាតិ (International Children Day)',
    startDate: '2026-06-01',
    endDate: '2026-06-01',
    type: 'national',
    description: 'ទិវាសិទ្ធិកុមារអន្តរជាតិ ១ មិថុនា',
  },
  {
    id: 'hol-pchum-2026',
    title: 'ពិធីបុណ្យភ្ជុំបិណ្ឌ (Pchum Ben Festival)',
    startDate: '2026-10-09',
    endDate: '2026-10-11',
    type: 'national',
    description: 'ឈប់សម្រាកពិធីបុណ្យភ្ជុំបិណ្ឌប្រពៃណីជាតិ',
  },
];

const INITIAL_LIBRARY_BOOKS: LibraryBook[] = [
  {
    id: 'lib-khm-12',
    code: 'TXT-KHM-12',
    title: 'អក្សរសាស្ត្រខ្មែរ ថ្នាក់ទី ១២',
    author: 'ក្រសួងអប់រំ យុវជន និងកីឡា',
    category: 'textbook',
    gradeLevel: 'ថ្នាក់ទី ១២',
    totalCopies: 60,
    availableCopies: 60,
    shelfLocation: 'ទូ A1',
  },
  {
    id: 'lib-mth-12',
    code: 'TXT-MTH-12',
    title: 'គណិតវិទ្យា ថ្នាក់ទី ១២',
    author: 'ក្រសួងអប់រំ យុវជន និងកីឡា',
    category: 'textbook',
    gradeLevel: 'ថ្នាក់ទី ១២',
    totalCopies: 60,
    availableCopies: 60,
    shelfLocation: 'ទូ A2',
  },
  {
    id: 'lib-phy-11',
    code: 'TXT-PHY-11',
    title: 'រូបវិទ្យា ថ្នាក់ទី ១១',
    author: 'ក្រសួងអប់រំ យុវជន និងកីឡា',
    category: 'science',
    gradeLevel: 'ថ្នាក់ទី ១១',
    totalCopies: 50,
    availableCopies: 50,
    shelfLocation: 'ទូ B1',
  },
  {
    id: 'lib-eng-10',
    code: 'TXT-ENG-10',
    title: 'English Grade 10 (MoEYS)',
    author: 'ក្រសួងអប់រំ យុវជន និងកីឡា',
    category: 'textbook',
    gradeLevel: 'ថ្នាក់ទី ១០',
    totalCopies: 55,
    availableCopies: 55,
    shelfLocation: 'ទូ C1',
  },
  {
    id: 'lib-dict-khm',
    code: 'REF-DICT-01',
    title: 'វចនានុក្រមខ្មែរ សម្ដេចព្រះសង្ឃរាជ ជួន ណាត',
    author: 'ពុទ្ធសាសនបណ្ឌិត្យ',
    category: 'reference',
    gradeLevel: 'ទូទៅ',
    totalCopies: 15,
    availableCopies: 15,
    shelfLocation: 'ទូ R1',
  },
  {
    id: 'lib-eq-micro',
    code: 'EQP-LAB-01',
    title: 'មីក្រូទស្សន៍ពិសោធន៍ជីវវិទ្យា (Lab Microscope)',
    author: 'ឧបករណ៍វិទ្យាសាស្ត្រ',
    category: 'equipment',
    gradeLevel: 'ថ្នាក់ទី ១០-១២',
    totalCopies: 10,
    availableCopies: 10,
    shelfLocation: 'បន្ទប់ពិសោធន៍',
  },
];

class StorageService {
  private db: SchoolDatabase;
  private listeners: Array<() => void> = [];
  private offlineSyncListeners: Array<() => void> = [];
  private offlinePendingCount = 0;
  private offlineLastSyncedAt: string | null = null;
  private offlineSyncing = false;
  private knownRemoteStudentIds = new Set<string>();
  private knownRemoteClassIds = new Set<string>();
  private knownRemoteTeacherIds = new Set<string>();

  constructor() {
    this.loadOfflineSyncMeta();
    this.db = this.loadDatabase();
    this.reconcileClassesAndStudents(true);
    this.initCloudSync();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.flushOfflineSyncQueue().catch(() => {});
      });
    }
  }

  private loadOfflineSyncMeta(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem('stungtrang_pshs_offline_sync_meta');
        if (raw) {
          const parsed = JSON.parse(raw);
          this.offlinePendingCount = Math.max(0, Number(parsed?.pendingCount) || 0);
          this.offlineLastSyncedAt = parsed?.lastSyncedAt || null;
        }
      }
    } catch {
      // ignore
    }
  }

  private saveOfflineSyncMeta(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          'stungtrang_pshs_offline_sync_meta',
          JSON.stringify({
            pendingCount: this.offlinePendingCount,
            lastSyncedAt: this.offlineLastSyncedAt,
          })
        );
      }
    } catch {
      // ignore
    }
    for (const cb of this.offlineSyncListeners) {
      try {
        cb();
      } catch {
        // ignore
      }
    }
  }

  public getOfflineSyncStatus() {
    return {
      pendingCount: this.offlinePendingCount,
      syncing: this.offlineSyncing,
      lastSyncedAt: this.offlineLastSyncedAt,
    };
  }

  public subscribeOfflineSync(listener: () => void): () => void {
    this.offlineSyncListeners.push(listener);
    return () => {
      this.offlineSyncListeners = this.offlineSyncListeners.filter((l) => l !== listener);
    };
  }

  public async flushOfflineSyncQueue(): Promise<boolean> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
    if (!this.isBackendAvailable() || !this.getServerAuthToken()) return false;
    if (this.offlineSyncing) return false;
    this.offlineSyncing = true;
    this.saveOfflineSyncMeta();
    try {
      const ok = await this.pushSharedStateToServer();
      if (ok) {
        this.offlinePendingCount = 0;
        this.offlineLastSyncedAt = new Date().toISOString();
      }
      return ok;
    } finally {
      this.offlineSyncing = false;
      this.saveOfflineSyncMeta();
    }
  }

  private getDeletedSet(): Set<string> {
    if (!Array.isArray(this.db.deletedIds)) {
      this.db.deletedIds = [];
    }
    return new Set(this.db.deletedIds);
  }

  private markDeleted(keys: Array<string | undefined | null>): void {
    const set = this.getDeletedSet();
    for (const k of keys) {
      if (k && String(k).trim()) {
        set.add(String(k).trim());
      }
    }
    this.db.deletedIds = Array.from(set);
  }

  private unmarkDeleted(keys: Array<string | undefined | null>): void {
    const set = this.getDeletedSet();
    for (const k of keys) {
      if (k && String(k).trim()) {
        set.delete(String(k).trim());
      }
    }
    this.db.deletedIds = Array.from(set);
  }

  private getStudentDeleteKeys(s: Partial<Student>): string[] {
    const keys: string[] = [];
    if (s.id) {
      keys.push(s.id);
      keys.push(toSafeFirestoreId(s.id, 'stu'));
    }
    const code = (s.studentId || '').trim();
    const name = (s.khmerName || '').trim();
    if (code || name) {
      keys.push(`stu_key:${code}_${name}`);
    }
    return keys;
  }

  private getClassDeleteKeys(c: Partial<SchoolClass>): string[] {
    const keys: string[] = [];
    if (c.id) {
      keys.push(c.id);
      keys.push(toSafeFirestoreId(c.id, 'cls'));
    }
    const normName = (c.name || '').trim().replace(/\s+/g, ' ');
    if (normName) {
      keys.push(`cls_name:${normName}`);
    }
    return keys;
  }

  private getTeacherDeleteKeys(t: Partial<Teacher>): string[] {
    const keys: string[] = [];
    if (t.id) {
      keys.push(t.id);
      keys.push(toSafeFirestoreId(t.id, 'tch'));
    }
    const code = (t.teacherId || '').trim();
    const name = (t.name || '').trim();
    if (code || name) {
      keys.push(`tch_key:${code}_${name}`);
    }
    return keys;
  }

  private isStudentDeleted(s: Partial<Student>): boolean {
    const set = this.getDeletedSet();
    return this.getStudentDeleteKeys(s).some((k) => set.has(k));
  }

  private isClassDeleted(c: Partial<SchoolClass>): boolean {
    const set = this.getDeletedSet();
    return this.getClassDeleteKeys(c).some((k) => set.has(k));
  }

  private isTeacherDeleted(t: Partial<Teacher>): boolean {
    const set = this.getDeletedSet();
    return this.getTeacherDeleteKeys(t).some((k) => set.has(k));
  }

  private reconcileClassesAndStudents(syncRepairsToCloud = false): void {
    if (!this.db.classes || !this.db.students) return;

    // 0. Strip any items that have been marked as deleted
    this.db.classes = this.db.classes.filter((c) => !this.isClassDeleted(c));
    this.db.students = this.db.students.filter((s) => !this.isStudentDeleted(s));
    if (this.db.teachers) {
      this.db.teachers = this.db.teachers.filter((t) => !this.isTeacherDeleted(t));
    }

    // Ensure every student has a non-empty unique id
    const seenStudentIds = new Set<string>();
    this.db.students.forEach((s, idx) => {
      if (!s.id || seenStudentIds.has(s.id)) {
        s.id = `stu-${Date.now()}-${idx}`;
      }
      seenStudentIds.add(s.id);
    });

    // 1. Merge duplicate classes that have the exact same normalized name (e.g. two "ថ្នាក់ទី ៧ គ" classes)
    const nameMap = new Map<string, SchoolClass>();
    const duplicateClasses: Array<{ dup: SchoolClass; primary: SchoolClass }> = [];
    const deduplicatedClasses: SchoolClass[] = [];

    for (const cls of this.db.classes) {
      const normName = (cls.name || '').trim().replace(/\s+/g, ' ');
      const existing = nameMap.get(normName);
      if (!existing) {
        nameMap.set(normName, cls);
        deduplicatedClasses.push(cls);
      } else {
        duplicateClasses.push({ dup: cls, primary: existing });
      }
    }

    if (duplicateClasses.length > 0) {
      this.db.classes = deduplicatedClasses;
      for (const { dup, primary } of duplicateClasses) {
        // Reassign students from duplicate class to primary class
        this.db.students.forEach((s) => {
          if (s.classId === dup.id) {
            s.classId = primary.id;
            syncStudentToCloud(s).catch(() => {});
          }
        });
        // Reassign attendance, sessions, exam results, timetable, behavior
        this.db.attendanceRecords?.forEach((r) => {
          if (r.classId === dup.id) r.classId = primary.id;
        });
        this.db.attendanceSessions?.forEach((sess) => {
          if (sess.classId === dup.id) sess.classId = primary.id;
        });
        this.db.examResults?.forEach((er) => {
          if (er.classId === dup.id) er.classId = primary.id;
        });
        this.db.timetable?.forEach((tt) => {
          if (tt.classId === dup.id) tt.classId = primary.id;
        });
        this.db.behaviorRecords?.forEach((br) => {
          if (br.classId === dup.id) br.classId = primary.id;
        });
        removeClassFromCloud(dup.id).catch(() => {});
      }
    }

    // 2. Repair any orphaned student.classId so no entered student is ever hidden
    if (this.db.classes.length > 0) {
      const validClassIds = new Set(this.db.classes.map((c) => c.id));
      const fallbackClass = this.db.classes[0];
      this.db.students.forEach((s) => {
        if (!s.classId || !validClassIds.has(s.classId)) {
          s.classId = fallbackClass.id;
          if (syncRepairsToCloud) {
            syncStudentToCloud(s).catch(() => {});
          }
        }
      });
    }

    // 3. Always compute live currentStudentCount from actual students array
    this.db.classes.forEach((c) => {
      const realCount = this.db.students.filter((s) => s.classId === c.id).length;
      if (c.currentStudentCount !== realCount) {
        c.currentStudentCount = realCount;
        if (syncRepairsToCloud) {
          syncClassToCloud(c).catch(() => {});
        }
      }
    });

    // 4. Reconcile attendanceRecords with canonical student IDs & class IDs, and reconstruct missing attendanceSessions
    if (this.db.attendanceRecords && this.db.attendanceRecords.length > 0) {
      if (!this.db.attendanceSessions) {
        this.db.attendanceSessions = [];
      }
      const existingSessionIds = new Set(this.db.attendanceSessions.map((s) => s.id));

      this.db.attendanceRecords.forEach((rec) => {
        // Match student by id, studentId, or khmerName so cross-account records always link to the student
        const matchedStudent = this.db.students.find(
          (s) =>
            s.id === rec.studentId ||
            s.studentId === rec.studentId ||
            (rec.studentName && s.khmerName.trim() === rec.studentName.trim())
        );
        if (matchedStudent) {
          if (rec.studentId !== matchedStudent.id || rec.classId !== matchedStudent.classId) {
            rec.studentId = matchedStudent.id;
            rec.classId = matchedStudent.classId;
            rec.studentName = matchedStudent.khmerName;
            if (syncRepairsToCloud) {
              syncAttendanceRecordToCloud(rec).catch(() => {});
            }
          }
        }

        // Reconstruct session if this record came from another User/device via Cloud Sync
        if (rec.sessionId && !existingSessionIds.has(rec.sessionId)) {
          existingSessionIds.add(rec.sessionId);
          this.db.attendanceSessions.push({
            id: rec.sessionId,
            classId: rec.classId,
            date: rec.date,
            period: this.inferPeriodFromSessionId(rec.sessionId),
            subjectId: rec.subjectId || 'sbj-math',
            recordedBy: rec.recordedBy || 'admin',
            createdAt: rec.createdAt || new Date().toISOString(),
          });
        }
      });
    }
  }

  private getPeriodSlug(period: string): string {
    const p = (period || '').trim();
    if (p.includes('ព្រឹក') && p.includes('១')) return 'am1';
    if (p.includes('ព្រឹក') && p.includes('២')) return 'am2';
    if (p.includes('ព្រឹក') && p.includes('៣')) return 'am3';
    if (p.includes('ព្រឹក') && p.includes('៤')) return 'am4';
    if (p.includes('រសៀល') && p.includes('១')) return 'pm1';
    if (p.includes('រសៀល') && p.includes('២')) return 'pm2';
    if (p.includes('ពេញមួយថ្ងៃ') || p.toLowerCase().includes('full')) return 'fullday';
    return 'am1';
  }

  private inferPeriodFromSessionId(sessionId: string): string {
    if (sessionId.endsWith('-am1')) return 'ព្រឹក ម៉ោងទី ១ (០៧:០០ - ០៧:៥០)';
    if (sessionId.endsWith('-am2')) return 'ព្រឹក ម៉ោងទី ២ (០៧:៥៥ - ០៨:៤៥)';
    if (sessionId.endsWith('-am3')) return 'ព្រឹក ម៉ោងទី ៣ (០៩:០០ - ០៩:៥០)';
    if (sessionId.endsWith('-am4')) return 'ព្រឹក ម៉ោងទី ៤ (០៩:៥៥ - ១០:៤៥)';
    if (sessionId.endsWith('-pm1')) return 'រសៀល ម៉ោងទី ១ (១៣:៣០ - ១៤:២០)';
    if (sessionId.endsWith('-pm2')) return 'រសៀល ម៉ោងទី ២ (១៤:២៥ - ១៥:១៥)';
    if (sessionId.endsWith('-fullday')) return 'វត្តមានពេញមួយថ្ងៃ (Full Day)';
    return 'ព្រឹក ម៉ោងទី ១ (០៧:០០ - ០៧:៥០)';
  }

  private backendApiAvailable: boolean | null = null;
  private serverAuthToken: string | null = null;
  private serverAuthExpiresAt: number = 0;

  public getServerAuthToken(): string | null {
    if (!this.serverAuthToken) return null;
    if (this.serverAuthExpiresAt && Date.now() > this.serverAuthExpiresAt) {
      this.serverAuthToken = null;
      this.serverAuthExpiresAt = 0;
      return null;
    }
    return this.serverAuthToken;
  }

  public hasServerAuth(): boolean {
    return Boolean(this.getServerAuthToken());
  }

  public getAuthHeaders(includeJson = true): Record<string, string> {
    const headers: Record<string, string> = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    const token = this.getServerAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  public isBackendAvailable(): boolean {
    if (this.backendApiAvailable !== null) return this.backendApiAvailable;
    if (typeof window === 'undefined' || !('fetch' in window)) return false;
    const host = window.location?.hostname || '';
    const proto = window.location?.protocol || '';
    if (host.endsWith('.github.io') || proto === 'file:') {
      this.backendApiAvailable = false;
      return false;
    }
    return true;
  }

  private async detectBackendApi(): Promise<boolean> {
    if (this.backendApiAvailable !== null) return this.backendApiAvailable;
    if (typeof window === 'undefined' || !('fetch' in window)) {
      this.backendApiAvailable = false;
      return false;
    }
    const host = window.location?.hostname || '';
    const proto = window.location?.protocol || '';
    if (host.endsWith('.github.io') || proto === 'file:') {
      this.backendApiAvailable = false;
      return false;
    }
    try {
      const res = await window.fetch('/api/health');
      const isJson = res.headers.get('content-type')?.includes('application/json');
      this.backendApiAvailable = Boolean(res.ok && isJson);
    } catch {
      this.backendApiAvailable = false;
    }
    return this.backendApiAvailable;
  }

  private async pushSharedStateToServer(): Promise<boolean> {
    if (!this.isBackendAvailable()) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.offlinePendingCount += 1;
      this.saveOfflineSyncMeta();
      return false;
    }
    const token = this.getServerAuthToken();
    if (!token) return false; // Never fire unauthenticated writes to protected /api/sync/state
    const scrubbedUsers = (this.db.users || []).map(({ password: _p, ...rest }) => rest);
    try {
      const res = await window.fetch('/api/sync/state', {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          attendanceRecords: this.db.attendanceRecords,
          attendanceSessions: this.db.attendanceSessions,
          students: this.db.students,
          classes: this.db.classes,
          teachers: this.db.teachers,
          examResults: this.db.examResults,
          academicYears: this.db.academicYears,
          users: scrubbedUsers,
          enrollmentHistory: this.db.enrollmentHistory || [],
          teacherAttendance: this.db.teacherAttendance || [],
          holidays: this.db.holidays || [],
          leaveRequests: this.db.leaveRequests || [],
          libraryBooks: this.db.libraryBooks || [],
          borrowRecords: this.db.borrowRecords || [],
          examRooms: this.db.examRooms || [],
          verificationRecords: this.db.verificationRecords || [],
          announcements: this.db.announcements || [],
          scholarships: this.db.scholarships || [],
          ptMeetings: this.db.ptMeetings || [],
          gradeAppeals: this.db.gradeAppeals || [],
          clubs: this.db.clubs || [],
          clubAchievements: this.db.clubAchievements || [],
          gateLogs: this.db.gateLogs || [],
          examPapers: this.db.examPapers || [],
          quizzes: this.db.quizzes || [],
          quizAttempts: this.db.quizAttempts || [],
          timetable: this.db.timetable || [],
          rolloverSnapshots: this.db.rolloverSnapshots || [],
          deletedIds: this.db.deletedIds || [],
        }),
      });
      if (res.status === 404 || res.status === 405) {
        this.backendApiAvailable = false;
        return false;
      }
      if (res.ok) {
        if (this.offlinePendingCount > 0) {
          this.offlinePendingCount = 0;
          this.offlineLastSyncedAt = new Date().toISOString();
          this.saveOfflineSyncMeta();
        }
        return true;
      }
      return false;
    } catch {
      this.offlinePendingCount += 1;
      this.saveOfflineSyncMeta();
      return false;
    }
  }

  private pullSharedStateFromServer(): void {
    if (!this.isBackendAvailable()) return;
    window
      .fetch('/api/sync/state')
      .then((res) => {
        if (res.status === 404 || res.status === 405) {
          this.backendApiAvailable = false;
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (!data || !data.state) return;
        const st = data.state;
        let changed = false;

        if (
          typeof st.systemAccessCode === 'string' &&
          st.systemAccessCode.trim().length >= 4 &&
          st.systemAccessCode.trim() !== 'admin123' &&
          st.systemAccessCode.trim() !== this.db.systemAccessCode
        ) {
          const syncedCode = st.systemAccessCode.trim();
          this.db.systemAccessCode = syncedCode;
          this.db.users = (this.db.users || []).map((u) => ({
            ...u,
            password: syncedCode,
          }));
          changed = true;
        }

        if (Array.isArray(st.deletedIds) && st.deletedIds.length > 0) {
          const prevCount = (this.db.deletedIds || []).length;
          this.markDeleted(st.deletedIds);
          if ((this.db.deletedIds || []).length !== prevCount) {
            this.reconcileClassesAndStudents(false);
            changed = true;
          }
        }

        if (Array.isArray(st.attendanceRecords) && st.attendanceRecords.length > 0) {
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, AttendanceRecord>();
          this.db.attendanceRecords.forEach((r) => {
            if (!deletedSet.has(r.id) && !deletedSet.has(r.studentId)) {
              map.set(r.id, r);
            }
          });
          let addedOrUpdated = false;
          st.attendanceRecords.forEach((r: AttendanceRecord) => {
            if (deletedSet.has(r.id) || deletedSet.has(r.studentId)) return;
            const existing = map.get(r.id);
            if (!existing || existing.status !== r.status || existing.reason !== r.reason) {
              map.set(r.id, r);
              addedOrUpdated = true;
            }
          });
          if (addedOrUpdated) {
            this.db.attendanceRecords = Array.from(map.values());
            changed = true;
          }
        }

        if (Array.isArray(st.attendanceSessions) && st.attendanceSessions.length > 0) {
          const sessMap = new Map<string, AttendanceSession>();
          this.db.attendanceSessions.forEach((s) => sessMap.set(s.id, s));
          st.attendanceSessions.forEach((s: AttendanceSession) => {
            if (!sessMap.has(s.id)) {
              sessMap.set(s.id, s);
              changed = true;
            }
          });
          this.db.attendanceSessions = Array.from(sessMap.values());
        }

        if (Array.isArray(st.academicYears) && st.academicYears.length > 0) {
          const deletedSet = this.getDeletedSet();
          const filteredRemote = st.academicYears.filter((ay: AcademicYear) => !deletedSet.has(ay.id));
          if (JSON.stringify(filteredRemote) !== JSON.stringify(this.db.academicYears)) {
            this.db.academicYears = filteredRemote;
            changed = true;
          }
        }

        const mergeArrayById = <T extends { id: string }>(
          localArr: T[] | undefined,
          remoteArr: T[] | undefined
        ): { next: T[]; updated: boolean } => {
          if (!Array.isArray(remoteArr) || remoteArr.length === 0) {
            return { next: localArr || [], updated: false };
          }
          const map = new Map<string, T>();
          (localArr || []).forEach((item) => map.set(item.id, item));
          let updated = false;
          remoteArr.forEach((item) => {
            const existing = map.get(item.id);
            if (!existing || JSON.stringify(existing) !== JSON.stringify(item)) {
              map.set(item.id, item);
              updated = true;
            }
          });
          return { next: Array.from(map.values()), updated };
        };

        const deletedSetForCore = this.getDeletedSet();
        if (Array.isArray(st.classes) && st.classes.length > 0) {
          const clsMap = new Map<string, SchoolClass>();
          this.db.classes.forEach((c) => {
            if (!this.isClassDeleted(c)) clsMap.set(c.id, c);
          });
          let clsUpdated = false;
          st.classes.forEach((c: SchoolClass) => {
            if (!c || !c.id || this.isClassDeleted(c)) return;
            const existing = clsMap.get(c.id);
            if (!existing || JSON.stringify(existing) !== JSON.stringify(c)) {
              clsMap.set(c.id, c);
              clsUpdated = true;
            }
          });
          if (clsUpdated) {
            this.db.classes = Array.from(clsMap.values());
            changed = true;
          }
        }

        if (Array.isArray(st.students) && st.students.length > 0) {
          const stuMap = new Map<string, Student>();
          this.db.students.forEach((s) => {
            if (!this.isStudentDeleted(s)) stuMap.set(s.id, s);
          });
          let stuUpdated = false;
          st.students.forEach((s: Student) => {
            if (!s || !s.id || this.isStudentDeleted(s)) return;
            const existing = stuMap.get(s.id);
            if (!existing || JSON.stringify(existing) !== JSON.stringify(s)) {
              stuMap.set(s.id, s);
              stuUpdated = true;
            }
          });
          if (stuUpdated) {
            this.db.students = Array.from(stuMap.values());
            this.reconcileClassesAndStudents(false);
            changed = true;
          }
        }

        if (Array.isArray(st.teachers) && st.teachers.length > 0) {
          const tchMap = new Map<string, Teacher>();
          this.db.teachers.forEach((t) => {
            if (!this.isTeacherDeleted(t)) tchMap.set(t.id, t);
          });
          let tchUpdated = false;
          st.teachers.forEach((t: Teacher) => {
            if (!t || !t.id || this.isTeacherDeleted(t)) return;
            const existing = tchMap.get(t.id);
            if (!existing || JSON.stringify(existing) !== JSON.stringify(t)) {
              tchMap.set(t.id, t);
              tchUpdated = true;
            }
          });
          if (tchUpdated) {
            this.db.teachers = Array.from(tchMap.values());
            changed = true;
          }
        }

        if (Array.isArray(st.examResults) && st.examResults.length > 0) {
          const exMap = new Map<string, ExamResult>();
          this.db.examResults.forEach((r) => {
            if (!deletedSetForCore.has(r.studentId)) exMap.set(r.id, r);
          });
          let exUpdated = false;
          st.examResults.forEach((r: ExamResult) => {
            if (!r || !r.id || deletedSetForCore.has(r.studentId)) return;
            const existing = exMap.get(r.id);
            if (!existing || JSON.stringify(existing) !== JSON.stringify(r)) {
              exMap.set(r.id, r);
              exUpdated = true;
            }
          });
          if (exUpdated) {
            this.db.examResults = Array.from(exMap.values());
            changed = true;
          }
        }

        const ehMerge = mergeArrayById(this.db.enrollmentHistory, st.enrollmentHistory);
        if (ehMerge.updated) {
          this.db.enrollmentHistory = ehMerge.next;
          changed = true;
        }
        const taMerge = mergeArrayById(this.db.teacherAttendance, st.teacherAttendance);
        if (taMerge.updated) {
          this.db.teacherAttendance = taMerge.next;
          changed = true;
        }
        const lrMerge = mergeArrayById(this.db.leaveRequests, st.leaveRequests);
        if (lrMerge.updated) {
          this.db.leaveRequests = lrMerge.next;
          changed = true;
        }
        const brMerge = mergeArrayById(this.db.borrowRecords, st.borrowRecords);
        if (brMerge.updated) {
          this.db.borrowRecords = brMerge.next;
          changed = true;
        }
        const holMerge = mergeArrayById(this.db.holidays, st.holidays);
        if (holMerge.updated) {
          this.db.holidays = holMerge.next;
          changed = true;
        }
        const libMerge = mergeArrayById(this.db.libraryBooks, st.libraryBooks);
        if (libMerge.updated) {
          this.db.libraryBooks = libMerge.next;
          changed = true;
        }
        const exrMerge = mergeArrayById(this.db.examRooms, st.examRooms);
        if (exrMerge.updated) {
          this.db.examRooms = exrMerge.next;
          changed = true;
        }
        const vrfMerge = mergeArrayById(this.db.verificationRecords, st.verificationRecords);
        if (vrfMerge.updated) {
          this.db.verificationRecords = vrfMerge.next;
          changed = true;
        }
        const annMerge = mergeArrayById(this.db.announcements, st.announcements);
        if (annMerge.updated) {
          this.db.announcements = annMerge.next;
          changed = true;
        }
        const schMerge = mergeArrayById(this.db.scholarships, st.scholarships);
        if (schMerge.updated) {
          this.db.scholarships = schMerge.next;
          changed = true;
        }
        const ptmMerge = mergeArrayById(this.db.ptMeetings, st.ptMeetings);
        if (ptmMerge.updated) {
          this.db.ptMeetings = ptmMerge.next;
          changed = true;
        }
        const gapMerge = mergeArrayById(this.db.gradeAppeals, st.gradeAppeals);
        if (gapMerge.updated) {
          this.db.gradeAppeals = gapMerge.next;
          changed = true;
        }
        const clbMerge = mergeArrayById(this.db.clubs, st.clubs);
        if (clbMerge.updated) {
          this.db.clubs = clbMerge.next;
          changed = true;
        }
        const claMerge = mergeArrayById(this.db.clubAchievements, st.clubAchievements);
        if (claMerge.updated) {
          this.db.clubAchievements = claMerge.next;
          changed = true;
        }
        const gateMerge = mergeArrayById(this.db.gateLogs, st.gateLogs);
        if (gateMerge.updated) {
          this.db.gateLogs = gateMerge.next;
          changed = true;
        }
        const expMerge = mergeArrayById(this.db.examPapers, st.examPapers);
        if (expMerge.updated) {
          this.db.examPapers = expMerge.next;
          changed = true;
        }
        const qzMerge = mergeArrayById(this.db.quizzes, st.quizzes);
        if (qzMerge.updated) {
          this.db.quizzes = qzMerge.next;
          changed = true;
        }
        const qzaMerge = mergeArrayById(this.db.quizAttempts, st.quizAttempts);
        if (qzaMerge.updated) {
          this.db.quizAttempts = qzaMerge.next;
          changed = true;
        }
        const ttMerge = mergeArrayById(this.db.timetable, st.timetable);
        if (ttMerge.updated) {
          this.db.timetable = ttMerge.next;
          changed = true;
        }
        const rosMerge = mergeArrayById(this.db.rolloverSnapshots, st.rolloverSnapshots);
        if (rosMerge.updated) {
          this.db.rolloverSnapshots = rosMerge.next;
          changed = true;
        }

        if (changed) {
          this.saveLocalOnly(this.db);
        }
      })
      .catch(() => {});
  }

  private initCloudSync(): void {
    if (typeof window === 'undefined') return;

    // 1. Push local records to Firestore and Central Server on boot
    setTimeout(() => {
      const deletedSet = this.getDeletedSet();
      this.db.attendanceRecords?.forEach((rec) => {
        syncAttendanceRecordToCloud(rec).catch(() => {});
      });
      this.db.students?.forEach((stu) => {
        if (!this.isStudentDeleted(stu)) {
          syncStudentToCloud(stu).catch(() => {});
        }
      });
      this.db.classes?.forEach((cls) => {
        if (!this.isClassDeleted(cls)) {
          syncClassToCloud(cls).catch(() => {});
        }
      });
      this.db.enrollmentHistory?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncEnrollmentHistoryToCloud(item).catch(() => {});
      });
      this.db.teacherAttendance?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncTeacherAttendanceToCloud(item).catch(() => {});
      });
      this.db.holidays?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncHolidayToCloud(item).catch(() => {});
      });
      this.db.leaveRequests?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncLeaveRequestToCloud(item).catch(() => {});
      });
      this.db.libraryBooks?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncLibraryBookToCloud(item).catch(() => {});
      });
      this.db.borrowRecords?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncBorrowRecordToCloud(item).catch(() => {});
      });
      this.db.examRooms?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncExamRoomToCloud(item).catch(() => {});
      });
      this.db.verificationRecords?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncVerificationToCloud(item).catch(() => {});
      });
      this.db.announcements?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncAnnouncementToCloud(item).catch(() => {});
      });
      this.db.scholarships?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncScholarshipToCloud(item).catch(() => {});
      });
      this.db.ptMeetings?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncPtMeetingToCloud(item).catch(() => {});
      });
      this.db.gradeAppeals?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncGradeAppealToCloud(item).catch(() => {});
      });
      this.db.clubs?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncClubToCloud(item).catch(() => {});
      });
      this.db.clubAchievements?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncClubAchievementToCloud(item).catch(() => {});
      });
      this.db.gateLogs?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncGateLogToCloud(item).catch(() => {});
      });
      this.db.examPapers?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncExamPaperToCloud(item).catch(() => {});
      });
      this.db.quizzes?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncQuizToCloud(item).catch(() => {});
      });
      this.db.quizAttempts?.forEach((item) => {
        if (!deletedSet.has(item.id)) syncQuizAttemptToCloud(item).catch(() => {});
      });
      this.detectBackendApi().then((available) => {
        if (available) {
          this.pushSharedStateToServer();
          this.pullSharedStateFromServer();
        }
      });
    }, 300);

    // 2. Listen to cross-tab localStorage updates and periodic central server sync
    window.addEventListener('storage', (event) => {
      if (event.key === DB_KEY && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue);
          if (parsed && parsed.attendanceRecords) {
            this.db = parsed;
            this.reconcileClassesAndStudents(false);
            this.notifyListeners();
          }
        } catch {
          // ignore
        }
      }
    });

    setInterval(() => {
      if (this.backendApiAvailable === true) {
        this.pullSharedStateFromServer();
      }
    }, 4000);

    // 3. Real-time Firestore listeners with tombstone enforcement (deleted items never resurrect)
    try {
      startFirestoreSync({
        onStudentsChange: (remote) => {
          if (remote && Array.isArray(remote)) {
            const validRemote: Student[] = [];
            const currentRemoteIds = new Set<string>();

            remote.forEach((s) => {
              if (this.isStudentDeleted(s)) {
                // Purge ghost deleted student from Firestore
                removeStudentFromCloud(s.id, s.studentId, s.khmerName).catch(() => {});
              } else {
                validRemote.push(s);
                currentRemoteIds.add(s.id);
              }
            });

            // Remove any local student that was previously in remote and has now been deleted remotely
            const map = new Map<string, Student>();
            this.db.students.forEach((s) => {
              if (!this.isStudentDeleted(s) && (!this.knownRemoteStudentIds.has(s.id) || currentRemoteIds.has(s.id))) {
                map.set(s.id, s);
              }
            });
            validRemote.forEach((s) => {
              map.set(s.id, s);
              this.knownRemoteStudentIds.add(s.id);
            });

            this.db.students = Array.from(map.values());
            this.reconcileClassesAndStudents(false);
            this.saveLocalOnly(this.db);
          }
        },
        onTeachersChange: (remote) => {
          if (remote && Array.isArray(remote)) {
            const validRemote: Teacher[] = [];
            const currentRemoteIds = new Set<string>();

            remote.forEach((t) => {
              if (this.isTeacherDeleted(t)) {
                removeTeacherFromCloud(t.id, t.teacherId).catch(() => {});
              } else {
                validRemote.push(t);
                currentRemoteIds.add(t.id);
              }
            });

            const map = new Map<string, Teacher>();
            this.db.teachers.forEach((t) => {
              if (!this.isTeacherDeleted(t) && (!this.knownRemoteTeacherIds.has(t.id) || currentRemoteIds.has(t.id))) {
                map.set(t.id, t);
              }
            });
            validRemote.forEach((t) => {
              map.set(t.id, t);
              this.knownRemoteTeacherIds.add(t.id);
            });

            if (map.size > 0 || remote.length === 0) {
              this.db.teachers = Array.from(map.values());
              this.saveLocalOnly(this.db);
            }
          }
        },
        onClassesChange: (remote) => {
          if (remote && Array.isArray(remote)) {
            const validRemote: SchoolClass[] = [];
            const currentRemoteIds = new Set<string>();

            remote.forEach((c) => {
              if (this.isClassDeleted(c)) {
                // Purge ghost deleted class from Firestore
                removeClassFromCloud(c.id, c.name).catch(() => {});
              } else {
                validRemote.push(c);
                currentRemoteIds.add(c.id);
              }
            });

            const map = new Map<string, SchoolClass>();
            this.db.classes.forEach((c) => {
              if (!this.isClassDeleted(c) && (!this.knownRemoteClassIds.has(c.id) || currentRemoteIds.has(c.id))) {
                map.set(c.id, c);
              }
            });
            validRemote.forEach((c) => {
              map.set(c.id, c);
              this.knownRemoteClassIds.add(c.id);
            });

            this.db.classes = Array.from(map.values());
            this.reconcileClassesAndStudents(false);
            this.saveLocalOnly(this.db);
          }
        },
        onAttendanceChange: (remote) => {
          if (remote && Array.isArray(remote)) {
            const deletedSet = this.getDeletedSet();
            const validRemote = remote.filter(
              (r) => !deletedSet.has(r.id) && !deletedSet.has(r.studentId)
            );
            const remoteIds = new Set(validRemote.map((r) => r.id));

            // Push any local attendance records that aren't in Firestore yet
            this.db.attendanceRecords.forEach((localRec) => {
              if (deletedSet.has(localRec.id) || deletedSet.has(localRec.studentId)) return;
              const safeId = toSafeFirestoreId(localRec.id, 'att');
              if (!remoteIds.has(localRec.id) && !remoteIds.has(safeId)) {
                syncAttendanceRecordToCloud(localRec).catch(() => {});
              }
            });

            // Merge remote + local attendance records (remote wins on matching ID/student+date+session)
            const mergedMap = new Map<string, AttendanceRecord>();
            this.db.attendanceRecords.forEach((r) => {
              if (deletedSet.has(r.id) || deletedSet.has(r.studentId)) return;
              const key = `${r.classId}_${r.date}_${r.sessionId}_${r.studentId}`;
              mergedMap.set(key, r);
            });
            validRemote.forEach((r) => {
              const key = `${r.classId}_${r.date}_${r.sessionId}_${r.studentId}`;
              mergedMap.set(key, r);
            });

            this.db.attendanceRecords = Array.from(mergedMap.values());
            this.reconcileClassesAndStudents(false);
            this.saveLocalOnly(this.db);
          }
        },
        onExamResultsChange: (remote) => {
          if (remote && Array.isArray(remote) && remote.length > 0) {
            const deletedSet = this.getDeletedSet();
            const map = new Map<string, ExamResult>();
            this.db.examResults.forEach((r) => {
              if (!deletedSet.has(r.studentId)) map.set(r.id, r);
            });
            remote.forEach((r) => {
              if (!deletedSet.has(r.studentId)) map.set(r.id, r);
            });
            this.db.examResults = Array.from(map.values());
            this.saveLocalOnly(this.db);
          }
        },
        onUsersChange: (remote) => {
          if (!remote || remote.length === 0) {
            // Firestore users collection is empty: seed our unified admin user & passcode to Cloud
            const localCode = this.db.systemAccessCode || DEFAULT_SYSTEM_ACCESS_CODE;
            this.db.users.forEach((u) => {
              syncUserToCloud({ ...u, password: localCode }).catch(() => {});
            });
            return;
          }

          const remoteAdmin =
            remote.find((u) => u.id === 'usr-admin' || u.username === 'admin') || remote[0];
          const remotePass = remoteAdmin?.password ? String(remoteAdmin.password).trim() : '';

          // If remote still had legacy un-synced 'admin123', upgrade remote to current shared passcode
          if (!remotePass || (remotePass === 'admin123' && this.db.systemAccessCode && this.db.systemAccessCode !== 'admin123')) {
            const targetCode =
              this.db.systemAccessCode && this.db.systemAccessCode !== 'admin123'
                ? this.db.systemAccessCode
                : DEFAULT_SYSTEM_ACCESS_CODE;
            this.db.systemAccessCode = targetCode;
            this.db.users = this.db.users.map((u) => ({ ...u, password: targetCode }));
            this.db.users.forEach((u) => {
              syncUserToCloud(u).catch(() => {});
            });
            this.saveLocalOnly(this.db);
            return;
          }

          // Adopt the shared passcode from Firestore so ALL devices and users always see the exact same code
          const canonicalCode = remotePass.length >= 4 ? remotePass : (this.db.systemAccessCode || DEFAULT_SYSTEM_ACCESS_CODE);
          this.db.systemAccessCode = canonicalCode;

          const admin = this.db.users.find((u) => u.username === 'admin') || INITIAL_USERS[0];
          const map = new Map<string, User>();
          this.db.users.forEach((u) => map.set(u.id, { ...u, password: canonicalCode }));
          remote.forEach((u) => map.set(u.id, { ...u, password: canonicalCode }));
          const merged = Array.from(map.values());
          if (admin && !merged.some((u) => u.username === 'admin')) {
            merged.unshift({ ...admin, password: canonicalCode });
          }
          this.db.users = merged;
          this.saveLocalOnly(this.db);
        },
        onEnrollmentHistoryChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, EnrollmentHistory>();
          (this.db.enrollmentHistory || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.enrollmentHistory = Array.from(map.values()).sort((a, b) =>
            b.date.localeCompare(a.date)
          );
          this.saveLocalOnly(this.db);
        },
        onTeacherAttendanceChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, TeacherAttendanceRecord>();
          (this.db.teacherAttendance || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.teacherAttendance = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onHolidaysChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, SchoolHoliday>();
          (this.db.holidays || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.holidays = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onLeaveRequestsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, LeaveRequest>();
          (this.db.leaveRequests || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.leaveRequests = Array.from(map.values()).sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || '')
          );
          this.saveLocalOnly(this.db);
        },
        onLibraryBooksChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, LibraryBook>();
          (this.db.libraryBooks || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.libraryBooks = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onBorrowRecordsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, BorrowRecord>();
          (this.db.borrowRecords || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.borrowRecords = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onExamRoomsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, ExamRoomPlan>();
          (this.db.examRooms || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.examRooms = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onVerificationsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, VerificationRecord>();
          (this.db.verificationRecords || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.verificationRecords = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onAnnouncementsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, Announcement>();
          (this.db.announcements || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.announcements = Array.from(map.values()).sort((a, b) =>
            (b.publishDate || '').localeCompare(a.publishDate || '')
          );
          this.saveLocalOnly(this.db);
        },
        onScholarshipsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, ScholarshipRecord>();
          (this.db.scholarships || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.scholarships = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onPtMeetingsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, ParentTeacherMeeting>();
          (this.db.ptMeetings || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.ptMeetings = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onGradeAppealsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, GradeAppealRequest>();
          (this.db.gradeAppeals || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.gradeAppeals = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onClubsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, SchoolClub>();
          (this.db.clubs || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.clubs = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onClubAchievementsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, ClubAchievement>();
          (this.db.clubAchievements || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.clubAchievements = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onGateLogsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, GateScanLog>();
          (this.db.gateLogs || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.gateLogs = Array.from(map.values()).sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || '')
          );
          this.saveLocalOnly(this.db);
        },
        onExamPapersChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, ExamPaperItem>();
          (this.db.examPapers || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.examPapers = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onQuizzesChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, OnlineQuiz>();
          (this.db.quizzes || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.quizzes = Array.from(map.values());
          this.saveLocalOnly(this.db);
        },
        onQuizAttemptsChange: (remote) => {
          if (!remote || remote.length === 0) return;
          const deletedSet = this.getDeletedSet();
          const map = new Map<string, QuizAttempt>();
          (this.db.quizAttempts || []).forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          remote.forEach((item) => {
            if (!deletedSet.has(item.id)) map.set(item.id, item);
          });
          this.db.quizAttempts = Array.from(map.values()).sort((a, b) =>
            (b.submittedAt || '').localeCompare(a.submittedAt || '')
          );
          this.saveLocalOnly(this.db);
        },
      });
    } catch (e) {
      console.warn('Could not initialize cloud sync:', e);
    }
  }

  private saveLocalOnly(data: SchoolDatabase): void {
    try {
      this.db = data;
      this.reconcileClassesAndStudents(false);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(DB_KEY, JSON.stringify(this.db));
      }
      this.notifyListeners();
    } catch (e) {
      console.error('Failed to save to localStorage', e);
    }
  }

  private loadDatabase(): SchoolDatabase {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(DB_KEY);
        if (stored) {
          const parsed: SchoolDatabase = JSON.parse(stored);
          const rawCode = (parsed.systemAccessCode || '').trim();
          const accessCode =
            !rawCode || rawCode === 'admin123' ? DEFAULT_SYSTEM_ACCESS_CODE : rawCode;
          parsed.systemAccessCode = accessCode;
          if (!Array.isArray(parsed.deletedIds)) {
            parsed.deletedIds = [];
          }
          if (parsed.users) {
            parsed.users = parsed.users.map((u) => ({
              ...u,
              password: accessCode, // Every user shares this exact code
              status: u.status || 'active',
            }));
          }
          parsed.banners = parsed.banners && parsed.banners.length > 0 ? parsed.banners : INITIAL_BANNERS;
          parsed.behaviorRecords = Array.isArray(parsed.behaviorRecords) ? parsed.behaviorRecords : [];
          parsed.teachers = Array.isArray(parsed.teachers) ? parsed.teachers : [];
          parsed.timetable = Array.isArray(parsed.timetable) ? parsed.timetable : [];
          parsed.enrollmentHistory = Array.isArray(parsed.enrollmentHistory) ? parsed.enrollmentHistory : [];
          parsed.teacherAttendance = Array.isArray(parsed.teacherAttendance) ? parsed.teacherAttendance : [];
          parsed.holidays = Array.isArray(parsed.holidays) && parsed.holidays.length > 0 ? parsed.holidays : INITIAL_HOLIDAYS;
          parsed.leaveRequests = Array.isArray(parsed.leaveRequests) ? parsed.leaveRequests : [];
          parsed.libraryBooks = Array.isArray(parsed.libraryBooks) && parsed.libraryBooks.length > 0 ? parsed.libraryBooks : INITIAL_LIBRARY_BOOKS;
          parsed.borrowRecords = Array.isArray(parsed.borrowRecords) ? parsed.borrowRecords : [];
          parsed.examRooms = Array.isArray(parsed.examRooms) ? parsed.examRooms : [];
          parsed.verificationRecords = Array.isArray(parsed.verificationRecords) ? parsed.verificationRecords : [];
          parsed.announcements = Array.isArray(parsed.announcements) ? parsed.announcements : [];
          parsed.scholarships = Array.isArray(parsed.scholarships) ? parsed.scholarships : [];
          parsed.ptMeetings = Array.isArray(parsed.ptMeetings) ? parsed.ptMeetings : [];
          parsed.gradeAppeals = Array.isArray(parsed.gradeAppeals) ? parsed.gradeAppeals : [];
          parsed.clubs = Array.isArray(parsed.clubs) ? parsed.clubs : [];
          parsed.clubAchievements = Array.isArray(parsed.clubAchievements) ? parsed.clubAchievements : [];
          parsed.gateLogs = Array.isArray(parsed.gateLogs) ? parsed.gateLogs : [];
          parsed.examPapers =
            Array.isArray(parsed.examPapers) && parsed.examPapers.length > 0
              ? parsed.examPapers
              : INITIAL_EXAM_PAPERS;
          parsed.quizzes =
            Array.isArray(parsed.quizzes) && parsed.quizzes.length > 0
              ? parsed.quizzes
              : INITIAL_ONLINE_QUIZZES;
          parsed.quizAttempts = Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [];
          // Ensure all 12 monthly exams and both semester exams exist while preserving existing exam configurations
          const existingExamsMap = new Map<string, Exam>();
          (parsed.exams || []).forEach((ex) => existingExamsMap.set(ex.id, ex));
          const mergedExams: Exam[] = INITIAL_EXAMS.map((initEx) => {
            const existing = existingExamsMap.get(initEx.id);
            if (existing) {
              existingExamsMap.delete(initEx.id);
              return existing;
            }
            return { ...initEx, subjectIds: [...(initEx.subjectIds || DEFAULT_EXAM_SUBJECT_IDS)] };
          });
          // Append any custom user-created exams
          existingExamsMap.forEach((customEx) => mergedExams.push(customEx));
          parsed.exams = mergedExams;
          if (!parsed.telegramSettings) {
            parsed.telegramSettings = {
              botUsername: '@stschoolsystem_bot',
              botToken: '',
              chatId: '8069577143',
              isEnabled: true,
            };
          } else {
            parsed.telegramSettings = {
              botUsername: parsed.telegramSettings.botUsername || '@stschoolsystem_bot',
              botToken: '',
              chatId: parsed.telegramSettings.chatId || '8069577143',
              isEnabled: true,
            };
          }
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to parse stored DB, resetting to defaults', e);
    }

    const initialDb: SchoolDatabase = {
      systemAccessCode: DEFAULT_SYSTEM_ACCESS_CODE,
      users: INITIAL_USERS,
      students: INITIAL_STUDENTS,
      teachers: INITIAL_TEACHERS,
      classes: INITIAL_CLASSES,
      subjects: INITIAL_SUBJECTS,
      timetable: INITIAL_TIMETABLE,
      attendanceSessions: INITIAL_ATTENDANCE_SESSIONS,
      attendanceRecords: INITIAL_ATTENDANCE_RECORDS,
      exams: INITIAL_EXAMS,
      examResults: INITIAL_EXAM_RESULTS,
      academicYears: INITIAL_ACADEMIC_YEARS,
      notifications: INITIAL_NOTIFICATIONS,
      auditLogs: INITIAL_AUDIT_LOGS,
      banners: INITIAL_BANNERS,
      behaviorRecords: INITIAL_BEHAVIOR_RECORDS,
      enrollmentHistory: [],
      teacherAttendance: [],
      holidays: INITIAL_HOLIDAYS,
      leaveRequests: [],
      libraryBooks: INITIAL_LIBRARY_BOOKS,
      borrowRecords: [],
      examRooms: [],
      verificationRecords: [],
      announcements: [],
      scholarships: [],
      ptMeetings: [],
      gradeAppeals: [],
      clubs: [],
      clubAchievements: [],
      gateLogs: [],
      examPapers: INITIAL_EXAM_PAPERS,
      quizzes: INITIAL_ONLINE_QUIZZES,
      quizAttempts: [],
      telegramSettings: {
        botUsername: '@stschoolsystem_bot',
        botToken: '',
        chatId: '8069577143',
        isEnabled: true,
      },
      deletedIds: [],
    };

    this.saveDatabase(initialDb);
    return initialDb;
  }

  private saveDatabase(data: SchoolDatabase): void {
    try {
      this.db = data;
      this.reconcileClassesAndStudents(true);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(DB_KEY, JSON.stringify(this.db));
      }
      void this.pushSharedStateToServer();
      this.notifyListeners();
    } catch (e) {
      console.error('Failed to save to localStorage', e);
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  // Database snapshot
  public getDatabase(): SchoolDatabase {
    return this.db;
  }

  // Reset to initial seed
  public resetToDefault(): void {
    localStorage.removeItem(DB_KEY);
    this.db = this.loadDatabase();
    this.logAudit('ប្រព័ន្ធ', 'admin', 'កំណត់ទិន្នន័យឡើងវិញ', 'កំណត់ប្រព័ន្ធទៅទិន្នន័យគំរូលំនាំដើម');
    this.notifyListeners();
  }

  // Backup & Restore
  public exportDatabaseJson(): string {
    return JSON.stringify(this.db, null, 2);
  }

  public importDatabaseJson(jsonString: string): boolean {
    try {
      const parsed = JSON.parse(jsonString);
      if (parsed.students && parsed.classes && parsed.attendanceRecords) {
        this.saveDatabase(parsed);
        this.logAudit('ប្រព័ន្ធ', 'admin', 'ស្ដារទិន្នន័យ', 'បានស្ដារ Backup ទិន្នន័យដោយជោគជ័យ');
        return true;
      }
      return false;
    } catch (e) {
      console.error('Import failed', e);
      return false;
    }
  }

  // Audit Log
  public logAudit(userName: string, role: string, action: string, details: string): void {
    const logItem: AuditLogItem = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userName,
      role,
      action,
      details,
      timestamp: new Date().toISOString(),
    };
    this.db.auditLogs.unshift(logItem);
    if (this.db.auditLogs.length > 200) {
      this.db.auditLogs.pop();
    }
    this.saveDatabase(this.db);
  }

  // Students
  public getStudents(classId?: string, query?: string): Student[] {
    let list = this.db.students.filter((s) => !this.isStudentDeleted(s));
    if (classId && classId !== 'all') {
      list = list.filter((s) => s.classId === classId);
    }
    if (query && query.trim() !== '') {
      const q = query.toLowerCase().trim();
      list = list.filter(
        (s) =>
          (s.khmerName || '').toLowerCase().includes(q) ||
          (s.latinName || '').toLowerCase().includes(q) ||
          (s.studentId || '').toLowerCase().includes(q) ||
          (s.parentName || '').toLowerCase().includes(q) ||
          (s.parentPhone || '').includes(q)
      );
    }
    return list;
  }

  public getStudentById(id: string): Student | undefined {
    return this.db.students.find((s) => s.id === id || s.studentId === id);
  }

  public addStudent(studentData: Omit<Student, 'id'>, actorName = 'Admin'): Student {
    const newStudent: Student = {
      ...studentData,
      id: `stu-${Date.now()}`,
    };
    this.unmarkDeleted(this.getStudentDeleteKeys(newStudent));
    this.db.students.push(newStudent);

    this.logAudit(actorName, 'admin', 'បន្ថែមសិស្សថ្មី', `បន្ថែមសិស្ស ${newStudent.khmerName} (${newStudent.studentId})`);
    this.saveDatabase(this.db);
    syncStudentToCloud(newStudent).catch((e) => console.warn('Cloud sync student error:', e));
    return newStudent;
  }

  public updateStudent(id: string, updates: Partial<Student>, actorName = 'Admin'): boolean {
    const index = this.db.students.findIndex((s) => s.id === id || s.studentId === id);
    if (index === -1) return false;

    this.db.students[index] = { ...this.db.students[index], ...updates };
    this.logAudit(actorName, 'admin', 'កែប្រែព័ត៌មានសិស្ស', `កែប្រែព័ត៌មានសិស្ស ${this.db.students[index].khmerName}`);
    this.saveDatabase(this.db);
    syncStudentToCloud(this.db.students[index]).catch((e) => console.warn('Cloud sync student error:', e));
    return true;
  }

  public deleteStudent(
    id: string,
    actorName = 'Admin',
    fallbackCode?: string,
    fallbackName?: string
  ): boolean {
    const codeNorm = (fallbackCode || '').trim();
    const nameNorm = (fallbackName || '').trim();
    const student = this.db.students.find(
      (s) =>
        s.id === id ||
        s.studentId === id ||
        (codeNorm && nameNorm && String(s.studentId || '').trim() === codeNorm && String(s.khmerName || '').trim() === nameNorm) ||
        (nameNorm && !codeNorm && String(s.khmerName || '').trim() === nameNorm)
    );

    const targetId = student?.id || id;
    const targetCode = (student?.studentId ?? fallbackCode ?? '').trim();
    const targetName = (student?.khmerName ?? fallbackName ?? '').trim();

    const deleteKeys = this.getStudentDeleteKeys({
      id: targetId,
      studentId: targetCode,
      khmerName: targetName,
    });
    if (id) deleteKeys.push(id);
    this.markDeleted(deleteKeys);
    this.knownRemoteStudentIds.delete(targetId);
    if (id) this.knownRemoteStudentIds.delete(id);

    const beforeLen = this.db.students.length;
    this.db.students = this.db.students.filter(
      (s) =>
        s.id !== targetId &&
        s.id !== id &&
        !this.isStudentDeleted(s) &&
        !(
          (targetCode || targetName) &&
          String(s.studentId || '').trim() === targetCode &&
          String(s.khmerName || '').trim() === targetName
        )
    );

    // Also remove attendance records & exam results belonging to this deleted student
    const attToRemove = (this.db.attendanceRecords || []).filter(
      (r) => r.studentId === targetId || r.studentId === id
    );
    this.db.attendanceRecords = (this.db.attendanceRecords || []).filter(
      (r) => r.studentId !== targetId && r.studentId !== id
    );
    attToRemove.forEach((r) => {
      this.markDeleted([r.id]);
      removeAttendanceRecordFromCloud(r.id).catch(() => {});
    });

    this.db.examResults = (this.db.examResults || []).filter(
      (r) => r.studentId !== targetId && r.studentId !== id
    );

    removeStudentFromCloud(targetId, targetCode, targetName).catch((e) =>
      console.warn('Cloud sync delete error:', e)
    );

    this.logAudit(actorName, 'admin', 'លុបសិស្ស', `លុបសិស្ស ${targetName || targetId} (${targetCode})`);
    this.saveDatabase(this.db);
    return this.db.students.length < beforeLen || Boolean(student);
  }

  public bulkDeleteStudents(ids: string[], actorName = 'Admin'): number {
    if (!this.db.students || ids.length === 0) return 0;
    const idsSet = new Set(ids);
    const toDelete = this.db.students.filter((s) => idsSet.has(s.id) || idsSet.has(s.studentId));
    if (toDelete.length === 0) return 0;

    toDelete.forEach((s) => {
      this.markDeleted(this.getStudentDeleteKeys(s));
      this.knownRemoteStudentIds.delete(s.id);
    });

    const deletedIdSet = new Set(toDelete.map((s) => s.id));
    this.db.students = this.db.students.filter((s) => !idsSet.has(s.id) && !idsSet.has(s.studentId) && !this.isStudentDeleted(s));

    // Clean up attendance records & exam results for bulk-deleted students
    const attToRemove = (this.db.attendanceRecords || []).filter((r) => deletedIdSet.has(r.studentId));
    this.db.attendanceRecords = (this.db.attendanceRecords || []).filter((r) => !deletedIdSet.has(r.studentId));
    attToRemove.forEach((r) => {
      this.markDeleted([r.id]);
      removeAttendanceRecordFromCloud(r.id).catch(() => {});
    });
    this.db.examResults = (this.db.examResults || []).filter((r) => !deletedIdSet.has(r.studentId));

    toDelete.forEach((s) => {
      removeStudentFromCloud(s.id, s.studentId, s.khmerName).catch((e) =>
        console.warn('Cloud sync bulk delete error:', e)
      );
    });

    this.logAudit(
      actorName,
      'admin',
      'លុបសិស្សជាបណ្តុំ',
      `បានលុបសិស្សចំនួន ${toDelete.length} នាក់ចេញពីប្រព័ន្ធ`
    );
    this.saveDatabase(this.db);

    return toDelete.length;
  }

  // Teachers
  public getTeachers(): Teacher[] {
    return (this.db.teachers || []).filter((t) => !this.isTeacherDeleted(t));
  }

  public addTeacher(teacherData: Omit<Teacher, 'id'>, actorName = 'Admin'): Teacher {
    const newTeacher: Teacher = {
      ...teacherData,
      id: `tch-${Date.now()}`,
    };
    this.unmarkDeleted(this.getTeacherDeleteKeys(newTeacher));
    this.db.teachers.push(newTeacher);
    this.logAudit(actorName, 'admin', 'បន្ថែមគ្រូបង្រៀន', `បន្ថែមគ្រូ ${newTeacher.name} (${newTeacher.teacherId})`);
    this.saveDatabase(this.db);
    syncTeacherToCloud(newTeacher).catch((e) => console.warn('Cloud sync teacher error:', e));
    return newTeacher;
  }

  public updateTeacher(id: string, updates: Partial<Teacher>, actorName = 'Admin'): boolean {
    const index = this.db.teachers.findIndex((t) => t.id === id || t.teacherId === id);
    if (index === -1) return false;

    this.db.teachers[index] = { ...this.db.teachers[index], ...updates };
    this.logAudit(actorName, 'admin', 'កែប្រែព័ត៌មានគ្រូ', `កែប្រែព័ត៌មានគ្រូ ${this.db.teachers[index].name}`);
    this.saveDatabase(this.db);
    syncTeacherToCloud(this.db.teachers[index]).catch((e) => console.warn('Cloud sync teacher error:', e));
    return true;
  }

  public deleteTeacher(id: string, actorName = 'Admin'): boolean {
    const teacher = this.db.teachers.find((t) => t.id === id || t.teacherId === id);
    if (!teacher) return false;

    this.markDeleted(this.getTeacherDeleteKeys(teacher));
    this.knownRemoteTeacherIds.delete(teacher.id);

    this.db.teachers = this.db.teachers.filter((t) => t.id !== id && t.teacherId !== id && !this.isTeacherDeleted(t));
    removeTeacherFromCloud(teacher.id, teacher.teacherId).catch((e) =>
      console.warn('Cloud sync delete teacher error:', e)
    );
    this.logAudit(actorName, 'admin', 'លុបគ្រូបង្រៀន', `លុបគ្រូ ${teacher.name}`);
    this.saveDatabase(this.db);
    return true;
  }

  // Classes
  public getClasses(): SchoolClass[] {
    return (this.db.classes || []).filter((c) => !this.isClassDeleted(c));
  }

  public addClass(classData: Omit<SchoolClass, 'id'>, actorName = 'Admin'): SchoolClass {
    const normName = (classData.name || '').trim().replace(/\s+/g, ' ');
    this.unmarkDeleted([`cls_name:${normName}`]);

    const existing = this.db.classes.find(
      (c) => (c.name || '').trim().replace(/\s+/g, ' ') === normName
    );
    if (existing) {
      // Update existing class instead of creating a duplicate with the same name
      this.unmarkDeleted(this.getClassDeleteKeys(existing));
      this.updateClass(existing.id, classData, actorName);
      return existing;
    }

    const newClass: SchoolClass = {
      ...classData,
      id: `cls-${Date.now()}`,
      currentStudentCount: 0,
    };
    this.unmarkDeleted(this.getClassDeleteKeys(newClass));
    this.db.classes.push(newClass);
    this.logAudit(actorName, 'admin', 'បន្ថែមថ្នាក់រៀន', `បង្កើតថ្នាក់ ${newClass.name}`);
    this.saveDatabase(this.db);
    syncClassToCloud(newClass).catch((e) => console.warn('Cloud sync class error:', e));
    return newClass;
  }

  public updateClass(id: string, updates: Partial<SchoolClass>, actorName = 'Admin'): boolean {
    const index = this.db.classes.findIndex((c) => c.id === id);
    if (index === -1) return false;

    this.db.classes[index] = { ...this.db.classes[index], ...updates };
    this.logAudit(actorName, 'admin', 'កែប្រែថ្នាក់រៀន', `កែប្រែថ្នាក់ ${this.db.classes[index].name}`);
    this.saveDatabase(this.db);
    syncClassToCloud(this.db.classes[index]).catch((e) => console.warn('Cloud sync class error:', e));
    return true;
  }

  public deleteClass(id: string, actorName = 'Admin', fallbackName?: string): boolean {
    const normFallback = (fallbackName || '').trim().replace(/\s+/g, ' ');
    const targetClass = this.db.classes.find(
      (c) =>
        c.id === id ||
        c.name === id ||
        (normFallback && (c.name || '').trim().replace(/\s+/g, ' ') === normFallback)
    );

    const targetId = targetClass?.id || id;
    const targetName = targetClass?.name || fallbackName || '';
    const normTargetName = targetName.trim().replace(/\s+/g, ' ');

    const deleteKeys = this.getClassDeleteKeys({ id: targetId, name: targetName });
    if (id) deleteKeys.push(id);
    this.markDeleted(deleteKeys);
    this.knownRemoteClassIds.delete(targetId);
    if (id) this.knownRemoteClassIds.delete(id);

    const beforeLen = this.db.classes.length;
    this.db.classes = this.db.classes.filter(
      (c) =>
        c.id !== targetId &&
        c.id !== id &&
        !this.isClassDeleted(c) &&
        (!normTargetName || (c.name || '').trim().replace(/\s+/g, ' ') !== normTargetName)
    );

    // Reassign any students in the deleted class to the first remaining class
    if (this.db.classes.length > 0) {
      const fallbackId = this.db.classes[0].id;
      this.db.students.forEach((s) => {
        if (s.classId === targetId || s.classId === id) {
          s.classId = fallbackId;
          syncStudentToCloud(s).catch(() => {});
        }
      });
    }

    removeClassFromCloud(targetId, targetName).catch((e) =>
      console.warn('Cloud sync delete class error:', e)
    );
    this.logAudit(actorName, 'admin', 'លុបថ្នាក់រៀន', `លុបថ្នាក់ ${targetName || targetId}`);
    this.saveDatabase(this.db);
    return this.db.classes.length < beforeLen || Boolean(targetClass);
  }

  // Subjects
  public getSubjects(): Subject[] {
    return this.db.subjects;
  }

  public addSubject(subjectData: Omit<Subject, 'id'>, actorName = 'Admin'): Subject {
    const newSubject: Subject = {
      ...subjectData,
      id: `sbj-${Date.now()}`,
    };
    this.db.subjects.push(newSubject);
    this.logAudit(actorName, 'admin', 'បន្ថែមមុខវិជ្ជា', `បន្ថែមមុខវិជ្ជា ${newSubject.nameKm}`);
    this.saveDatabase(this.db);
    return newSubject;
  }

  public updateSubject(id: string, updates: Partial<Subject>, actorName = 'Admin'): boolean {
    const index = this.db.subjects.findIndex((s) => s.id === id);
    if (index === -1) return false;

    this.db.subjects[index] = { ...this.db.subjects[index], ...updates };
    this.logAudit(actorName, 'admin', 'កែប្រែមុខវិជ្ជា', `កែប្រែព័ត៌មានមុខវិជ្ជា ${this.db.subjects[index].nameKm}`);
    this.saveDatabase(this.db);
    return true;
  }

  public deleteSubject(id: string, actorName = 'Admin'): boolean {
    const subject = this.db.subjects.find((s) => s.id === id);
    if (!subject) return false;

    this.db.subjects = this.db.subjects.filter((s) => s.id !== id);
    
    // Clean up subject reference from exams
    this.db.exams.forEach((ex) => {
      if (ex.subjectIds) {
        ex.subjectIds = ex.subjectIds.filter((sid) => sid !== id);
      }
    });

    // Clean up scores for this subject
    this.db.examResults.forEach((r) => {
      if (r.scores && r.scores[id] !== undefined) {
        delete r.scores[id];
      }
    });

    // Clean up timetable slots for this subject
    this.db.timetable = this.db.timetable.filter((t) => t.subjectId !== id);

    this.logAudit(actorName, 'admin', 'លុបមុខវិជ្ជា', `លុបមុខវិជ្ជា ${subject.nameKm}`);
    this.saveDatabase(this.db);
    return true;
  }

  // Timetable
  public getTimetable(classId?: string, teacherId?: string): TimetableSlot[] {
    if (!this.db.timetable) {
      this.db.timetable = [];
    }
    let slots = this.db.timetable;
    if (classId && classId !== 'all') {
      slots = slots.filter((t) => t.classId === classId);
    }
    if (teacherId && teacherId !== 'all') {
      slots = slots.filter((t) => t.teacherId === teacherId);
    }
    return slots;
  }

  public checkTimetableConflict(
    teacherId: string,
    dayOfWeek: string,
    period: number,
    excludeId?: string
  ): { hasConflict: boolean; conflictingSlot?: TimetableSlot; message?: string } {
    if (!this.db.timetable || !teacherId) return { hasConflict: false };
    const conflict = this.db.timetable.find(
      (t) =>
        t.teacherId === teacherId &&
        t.dayOfWeek === dayOfWeek &&
        t.period === period &&
        t.id !== excludeId
    );

    if (conflict) {
      const cls = this.db.classes.find((c) => c.id === conflict.classId);
      return {
        hasConflict: true,
        conflictingSlot: conflict,
        message: `លោកគ្រូ/អ្នកគ្រូមានម៉ោងបង្រៀនរួចហើយនៅថ្ងៃ${dayOfWeek} ម៉ោងទី ${period} នៅ ${cls?.name || 'ថ្នាក់ផ្សេង'} (${conflict.subjectName || ''})`,
      };
    }
    return { hasConflict: false };
  }

  public addTimetableSlot(slot: Omit<TimetableSlot, 'id'>, actorName = 'Admin'): TimetableSlot {
    const newSlot: TimetableSlot = {
      ...slot,
      id: `tt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    if (!this.db.timetable) {
      this.db.timetable = [];
    }
    this.db.timetable.push(newSlot);
    this.logAudit(
      actorName,
      'admin',
      'បន្ថែមកាលវិភាគ',
      `បន្ថែមកាលវិភាគ ${newSlot.subjectName || ''} ថ្ងៃ${newSlot.dayOfWeek} ម៉ោងទី ${newSlot.period} (គ្រូ៖ ${newSlot.teacherName || ''})`
    );
    this.saveDatabase(this.db);
    return newSlot;
  }

  public updateTimetableSlot(
    id: string,
    updates: Partial<TimetableSlot>,
    actorName = 'Admin'
  ): boolean {
    if (!this.db.timetable) return false;
    const index = this.db.timetable.findIndex((t) => t.id === id);
    if (index === -1) return false;
    this.db.timetable[index] = { ...this.db.timetable[index], ...updates };
    this.logAudit(
      actorName,
      'admin',
      'កែប្រែកាលវិភាគ',
      `កែប្រែកាលវិភាគ ${this.db.timetable[index].subjectName || ''} ថ្ងៃ${this.db.timetable[index].dayOfWeek} ម៉ោងទី ${this.db.timetable[index].period}`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public deleteTimetableSlot(id: string, actorName = 'Admin'): boolean {
    if (!this.db.timetable) return false;
    const slot = this.db.timetable.find((t) => t.id === id);
    if (!slot) return false;
    this.db.timetable = this.db.timetable.filter((t) => t.id !== id);
    this.logAudit(
      actorName,
      'admin',
      'លុបកាលវិភាគ',
      `លុបម៉ោងបង្រៀន ${slot.subjectName || ''} ថ្ងៃ${slot.dayOfWeek} ម៉ោងទី ${slot.period}`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public saveTimetableSlot(
    slotData: Omit<TimetableSlot, 'id'> & { id?: string },
    actorName = 'Admin'
  ): TimetableSlot {
    if (!this.db.timetable) this.db.timetable = [];

    if (slotData.id) {
      const idx = this.db.timetable.findIndex((t) => t.id === slotData.id);
      if (idx !== -1) {
        this.db.timetable[idx] = {
          ...this.db.timetable[idx],
          ...slotData,
          id: slotData.id,
        };
        this.saveDatabase(this.db);
        return this.db.timetable[idx];
      }
    }

    // Replace if exact slot exists for that class, day, and period
    const existingIndex = this.db.timetable.findIndex(
      (t) =>
        t.classId === slotData.classId &&
        t.dayOfWeek === slotData.dayOfWeek &&
        t.period === slotData.period
    );

    if (existingIndex !== -1) {
      const updated: TimetableSlot = {
        ...this.db.timetable[existingIndex],
        ...slotData,
        id: this.db.timetable[existingIndex].id,
      };
      this.db.timetable[existingIndex] = updated;
      this.saveDatabase(this.db);
      return updated;
    }

    return this.addTimetableSlot(slotData, actorName);
  }

  public scanTimetableConflicts(): TimetableConflictItem[] {
    const slots = this.db.timetable || [];
    const conflicts: TimetableConflictItem[] = [];

    const teacherBuckets = new Map<string, TimetableSlot[]>();
    const roomBuckets = new Map<string, TimetableSlot[]>();

    for (const slot of slots) {
      if (slot.teacherId) {
        const tKey = `${slot.teacherId}__${slot.dayOfWeek}__${slot.period}`;
        const list = teacherBuckets.get(tKey) || [];
        list.push(slot);
        teacherBuckets.set(tKey, list);
      }
      const normRoom = (slot.room || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (normRoom && normRoom !== '—' && normRoom !== '-') {
        const rKey = `${normRoom}__${slot.dayOfWeek}__${slot.period}`;
        const list = roomBuckets.get(rKey) || [];
        list.push(slot);
        roomBuckets.set(rKey, list);
      }
    }

    for (const [key, list] of teacherBuckets.entries()) {
      if (list.length > 1) {
        const first = list[0];
        const teacherObj = this.db.teachers.find((t) => t.id === first.teacherId);
        conflicts.push({
          id: `tconf-${key}`,
          type: 'teacher',
          dayOfWeek: first.dayOfWeek,
          period: first.period,
          entityId: first.teacherId,
          entityLabel: teacherObj?.name || first.teacherName || 'គ្រូបង្រៀន',
          slots: list,
        });
      }
    }

    for (const [key, list] of roomBuckets.entries()) {
      if (list.length > 1) {
        const first = list[0];
        conflicts.push({
          id: `rconf-${key}`,
          type: 'room',
          dayOfWeek: first.dayOfWeek,
          period: first.period,
          entityId: first.room,
          entityLabel: first.room,
          slots: list,
        });
      }
    }

    return conflicts;
  }

  public applyBulkTimetableSlots(
    newSlots: Array<Omit<TimetableSlot, 'id'>>,
    replaceClassIds: string[],
    actorName = 'Admin'
  ): { added: number; removed: number } {
    if (!Array.isArray(this.db.timetable)) {
      this.db.timetable = [];
    }
    const replaceSet = new Set(replaceClassIds);
    const beforeLen = this.db.timetable.length;
    const kept =
      replaceSet.size > 0
        ? this.db.timetable.filter((s) => !replaceSet.has(s.classId))
        : [...this.db.timetable];
    const removed = beforeLen - kept.length;

    const occupiedClassCell = new Set(
      kept.map((s) => `${s.classId}__${s.dayOfWeek}__${s.period}`)
    );

    const created: TimetableSlot[] = [];
    const now = Date.now();
    newSlots.forEach((slot, idx) => {
      const cellKey = `${slot.classId}__${slot.dayOfWeek}__${slot.period}`;
      if (occupiedClassCell.has(cellKey)) return;
      occupiedClassCell.add(cellKey);
      created.push({
        ...slot,
        id: `tt-${now}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
      });
    });

    this.db.timetable = [...kept, ...created];
    this.logAudit(
      actorName,
      'admin',
      'រៀបចំកាលវិភាគស្វ័យប្រវត្តិ AI',
      `បានរៀបចំកាលវិភាគថ្មី ${created.length} ម៉ោង (ជំនួសម៉ោងចាស់ ${removed} ម៉ោង)`
    );
    this.saveDatabase(this.db);
    return { added: created.length, removed };
  }

  // Attendance
  public getAttendanceRecords(filters?: {
    classId?: string;
    studentId?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    sessionId?: string;
  }): AttendanceRecord[] {
    let records = this.db.attendanceRecords;

    if (filters?.classId && filters.classId !== 'all') {
      records = records.filter((r) => r.classId === filters.classId);
    }
    if (filters?.studentId) {
      records = records.filter((r) => r.studentId === filters.studentId);
    }
    if (filters?.date) {
      records = records.filter((r) => r.date === filters.date);
    }
    if (filters?.sessionId) {
      records = records.filter((r) => r.sessionId === filters.sessionId);
    }
    if (filters?.startDate && filters?.endDate) {
      records = records.filter((r) => r.date >= filters.startDate! && r.date <= filters.endDate!);
    }

    return records;
  }

  public getAttendanceSession(classId: string, date: string, period: string): AttendanceSession | undefined {
    const periodSlug = this.getPeriodSlug(period);
    const deterministicId = toSafeFirestoreId(`sess-${classId}-${date}-${periodSlug}`, 'sess');
    return this.db.attendanceSessions.find(
      (s) =>
        s.id === deterministicId ||
        (s.classId === classId && s.date === date && s.period === period)
    );
  }

  /**
   * Save a complete attendance session for a class, preventing duplicates,
   * syncing every record to Firestore + Central Server for all Users,
   * and automatically queuing Telegram notifications for unexcused absences!
   */
  public saveAttendanceSession(
    classId: string,
    date: string,
    period: string,
    subjectId: string | undefined,
    records: Array<{
      studentId: string;
      studentName: string;
      status: AttendanceStatus;
      reason?: string;
    }>,
    recordedBy: string,
    recordedByName: string
  ): { sessionId: string; unexcusedAlertsSent: number } {
    const activeUser = this.getCurrentSession();
    if (!this.canAccessClass(activeUser, classId)) {
      throw new Error('គណនីគ្រូបង្រៀនរបស់លោកអ្នកមិនមានសិទ្ធិកត់ត្រាវត្តមានសម្រាប់ថ្នាក់នេះទេ');
    }
    const periodSlug = this.getPeriodSlug(period);
    const deterministicSessionId = toSafeFirestoreId(`sess-${classId}-${date}-${periodSlug}`, 'sess');

    // 1. Find or create session
    let session = this.getAttendanceSession(classId, date, period);
    const isNew = !session;

    if (!session) {
      session = {
        id: deterministicSessionId,
        classId,
        date,
        period,
        subjectId: subjectId || 'sbj-math',
        recordedBy,
        createdAt: new Date().toISOString(),
      };
      this.db.attendanceSessions.push(session);
    }

    // 2. Clear old records for this session (or same class+date+student in this session) to prevent duplicates
    const oldRecordsToRemove = this.db.attendanceRecords.filter(
      (r) => r.sessionId === session!.id || r.sessionId === deterministicSessionId
    );
    this.db.attendanceRecords = this.db.attendanceRecords.filter(
      (r) => r.sessionId !== session!.id && r.sessionId !== deterministicSessionId
    );

    let unexcusedCount = 0;
    const targetClass = this.db.classes.find((c) => c.id === classId);
    const className = targetClass ? targetClass.name : 'ថ្នាក់រៀន';
    const newRecordIds = new Set<string>();

    // 3. Save records and immediately sync to Cloud Database for all Users
    for (const item of records) {
      const recId = toSafeFirestoreId(
        `att-${classId}-${date}-${periodSlug}-${item.studentId}`,
        'att'
      );
      newRecordIds.add(recId);
      const rec: AttendanceRecord = {
        id: recId,
        sessionId: session.id,
        studentId: item.studentId,
        studentName: item.studentName,
        classId,
        date,
        status: item.status,
        reason: item.reason || '',
        subjectId: subjectId || 'sbj-math',
        recordedBy,
        recordedByName,
        createdAt: new Date().toISOString(),
      };
      this.db.attendanceRecords.push(rec);

      // Sync to Firestore Cloud so ALL Users see this attendance immediately
      syncAttendanceRecordToCloud(rec).catch((e) =>
        console.warn('Cloud sync attendance error:', e)
      );

      // 4. If absent without permission, trigger notification alert to parent!
      if (item.status === 'absent_no_permission') {
        unexcusedCount++;
        const student = this.db.students.find((s) => s.id === item.studentId);
        if (student) {
          const telegramMessage = `🔔 [វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់] ដំណឹងអវត្តមាន៖ សូមជម្រាបជូនលោក/លោកស្រី ${student.parentName} (${student.parentRelationship} របស់សិស្ស ${student.khmerName} ${className}) ថាកូនរបស់លោក/លោកស្រីបាន «អវត្តមានឥតច្បាប់» នៅថ្ងៃទី ${date} ក្នុងម៉ោង ${period}។ សូមមេត្តាទាក់ទងមកកាន់គ្រូប្រចាំថ្នាក់ ${recordedByName} តាមលេខទូរស័ព្ទដើម្បីបំភ្លឺ។ សូមអរគុណ!`;

          const notif: NotificationItem = {
            id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            type: 'telegram',
            recipientName: `${student.parentName} (${student.parentRelationship})`,
            recipientPhone: student.parentPhone,
            studentName: student.khmerName,
            title: `អវត្តមានឥតច្បាប់ - ${student.khmerName}`,
            message: telegramMessage,
            status: 'sent',
            sentAt: new Date().toISOString(),
          };
          this.db.notifications.unshift(notif);

          // Dispatch live Telegram alert through server-side proxy when backend is available
          if (typeof fetch === 'function' && this.isBackendAvailable() && this.hasServerAuth()) {
            const targetChatId = (this.db.telegramSettings?.chatId || '8069577143').trim();
            fetch('/api/telegram/send', {
              method: 'POST',
              headers: this.getAuthHeaders(),
              body: JSON.stringify({
                chatId: targetChatId,
                message: telegramMessage,
              }),
            }).catch(() => {});
          }
        }
      }
    }

    // Remove any obsolete record IDs from Firestore if they had old random IDs
    oldRecordsToRemove.forEach((oldRec) => {
      if (!newRecordIds.has(oldRec.id)) {
        removeAttendanceRecordFromCloud(oldRec.id).catch(() => {});
      }
    });

    const actionText = isNew ? 'កត់ត្រាវត្តមានថ្មី' : 'កែប្រែទិន្នន័យវត្តមាន';
    this.logAudit(
      recordedByName,
      'teacher',
      actionText,
      `បានរក្សាទុកវត្តមាន ${className} ថ្ងៃ ${date} ចំនួនសិស្ស ${records.length} នាក់ (អវត្តមានឥតច្បាប់: ${unexcusedCount})`
    );

    this.saveDatabase(this.db);
    return { sessionId: session.id, unexcusedAlertsSent: unexcusedCount };
  }

  // Exams & Grading
  public getExams(): Exam[] {
    if (!this.db.exams || this.db.exams.length < INITIAL_EXAMS.length) {
      const existingMap = new Map<string, Exam>();
      (this.db.exams || []).forEach((ex) => existingMap.set(ex.id, ex));
      const merged: Exam[] = INITIAL_EXAMS.map((initEx) => {
        const found = existingMap.get(initEx.id);
        if (found) {
          existingMap.delete(initEx.id);
          return found;
        }
        return { ...initEx, subjectIds: [...(initEx.subjectIds || DEFAULT_EXAM_SUBJECT_IDS)] };
      });
      existingMap.forEach((customEx) => merged.push(customEx));
      this.db.exams = merged;
    }
    return this.db.exams;
  }

  public addExam(examData: Omit<Exam, 'id'>, actorName = 'Admin'): Exam {
    const newExam: Exam = {
      ...examData,
      id: `ex-${Date.now()}`,
    };
    this.db.exams.push(newExam);
    this.logAudit(actorName, 'admin', 'បង្កើតការប្រឡង', `បង្កើត ${newExam.title}`);
    this.saveDatabase(this.db);
    return newExam;
  }

  public getExamResults(examId: string, classId?: string): ExamResult[] {
    let results = this.db.examResults.filter((r) => r.examId === examId);
    if (classId && classId !== 'all') {
      results = results.filter((r) => r.classId === classId);
    }
    return results;
  }

  public saveExamResults(
    examId: string,
    classId: string,
    results: Array<{
      studentId: string;
      studentName: string;
      scores: Record<string, number>;
      totalScore: number;
      average: number;
      rank: number;
      gradeLetter: string;
      remarks: string;
    }>,
    actorName = 'Teacher'
  ): void {
    const activeUser = this.getCurrentSession();
    if (!this.canAccessClass(activeUser, classId)) {
      throw new Error('គណនីគ្រូបង្រៀនរបស់លោកអ្នកមិនមានសិទ្ធិបញ្ចូលពិន្ទុសម្រាប់ថ្នាក់នេះទេ');
    }
    // Remove existing results for this exam & class
    this.db.examResults = this.db.examResults.filter(
      (r) => !(r.examId === examId && r.classId === classId)
    );

    for (const item of results) {
      const resId = toSafeFirestoreId(`res-${examId}-${classId}-${item.studentId}`, 'res');
      const examRes: ExamResult = {
        id: resId,
        examId,
        studentId: item.studentId,
        studentName: item.studentName,
        classId,
        scores: item.scores,
        totalScore: item.totalScore,
        average: item.average,
        rank: item.rank,
        gradeLetter: item.gradeLetter,
        remarks: item.remarks,
      };
      this.db.examResults.push(examRes);
      syncExamResultToCloud(examRes).catch((e) => console.warn('Cloud sync examResult error:', e));
    }

    const exam = this.db.exams.find((e) => e.id === examId);
    const targetClass = this.db.classes.find((c) => c.id === classId);
    this.logAudit(
      actorName,
      'teacher',
      'បញ្ចូលពិន្ទុប្រឡង',
      `បានរក្សាទុកពិន្ទុ ${exam?.title || ''} សម្រាប់ ${targetClass?.name || ''} ចំនួន ${results.length} នាក់`
    );

    this.saveDatabase(this.db);
  }

  public updateExam(id: string, updates: Partial<Exam>, actorName = 'Admin'): boolean {
    const index = this.db.exams.findIndex((e) => e.id === id);
    if (index === -1) return false;

    this.db.exams[index] = { ...this.db.exams[index], ...updates };
    this.logAudit(actorName, 'admin', 'កែប្រែសម័យប្រឡង', `កែប្រែព័ត៌មានសម័យប្រឡង ${this.db.exams[index].title}`);
    this.saveDatabase(this.db);
    return true;
  }

  public addSubjectToExam(examId: string, subjectId: string, actorName = 'Admin'): boolean {
    const exam = this.db.exams.find((e) => e.id === examId);
    if (!exam) return false;
    if (!exam.subjectIds) {
      exam.subjectIds = this.db.subjects.slice(0, 6).map((s) => s.id);
    }
    if (!exam.subjectIds.includes(subjectId)) {
      exam.subjectIds.push(subjectId);
      const subject = this.db.subjects.find((s) => s.id === subjectId);
      this.logAudit(actorName, 'admin', 'បន្ថែមមុខវិជ្ជាក្នុងការប្រឡង', `បន្ថែម ${subject?.nameKm || subjectId} ទៅ ${exam.title}`);
      this.saveDatabase(this.db);
    }
    return true;
  }

  public removeSubjectFromExam(examId: string, subjectId: string, actorName = 'Admin'): boolean {
    const exam = this.db.exams.find((e) => e.id === examId);
    if (!exam) return false;
    if (!exam.subjectIds) {
      exam.subjectIds = this.db.subjects.slice(0, 6).map((s) => s.id);
    }
    exam.subjectIds = exam.subjectIds.filter((sid) => sid !== subjectId);
    // Also remove from exam results scores
    this.db.examResults.forEach((r) => {
      if (r.examId === examId && r.scores && r.scores[subjectId] !== undefined) {
        delete r.scores[subjectId];
      }
    });
    const subject = this.db.subjects.find((s) => s.id === subjectId);
    this.logAudit(actorName, 'admin', 'ដកមុខវិជ្ជាចេញពីការប្រឡង', `ដក ${subject?.nameKm || subjectId} ចេញពី ${exam.title}`);
    this.saveDatabase(this.db);
    return true;
  }

  public setExamMaxScore(
    examId: string,
    maxScore: number,
    subjectId?: string,
    actorName = 'Admin'
  ): boolean {
    const exam = this.db.exams.find((e) => e.id === examId);
    if (!exam) return false;
    // Cap at 150 as requested by user
    const cappedScore = Math.max(1, Math.min(150, maxScore));

    if (subjectId && subjectId !== 'all') {
      if (!exam.subjectMaxScores) {
        exam.subjectMaxScores = {};
      }
      exam.subjectMaxScores[subjectId] = cappedScore;
      const subject = this.db.subjects.find((s) => s.id === subjectId);
      this.logAudit(
        actorName,
        'admin',
        'កំណត់ពិន្ទុពេញតាមមុខវិជ្ជា',
        `កំណត់ពិន្ទុពេញ ${cappedScore} សម្រាប់មុខវិជ្ជា ${subject?.nameKm || subjectId} ក្នុង ${exam.title}`
      );
    } else {
      exam.maxScorePerSubject = cappedScore;
      // If setting for all, also update all individual subjects in this exam
      if (!exam.subjectMaxScores) {
        exam.subjectMaxScores = {};
      }
      const activeIds = exam.subjectIds || this.db.subjects.slice(0, 6).map((s) => s.id);
      activeIds.forEach((sid) => {
        exam.subjectMaxScores![sid] = cappedScore;
      });
      this.logAudit(
        actorName,
        'admin',
        'កំណត់ពិន្ទុអតិបរមារួម',
        `កំណត់ពិន្ទុពេញ ${cappedScore} សម្រាប់គ្រប់មុខវិជ្ជាក្នុង ${exam.title}`
      );
    }

    this.saveDatabase(this.db);
    return true;
  }

  public setExamSubjectMaxScore(
    examId: string,
    subjectId: string,
    maxScore: number,
    actorName = 'Admin'
  ): boolean {
    return this.setExamMaxScore(examId, maxScore, subjectId, actorName);
  }

  public getExamSubjectMaxScore(exam: Exam, subjectId: string): number {
    if (exam.subjectMaxScores && exam.subjectMaxScores[subjectId] !== undefined) {
      return Math.min(150, Math.max(1, exam.subjectMaxScores[subjectId]));
    }
    return Math.min(150, Math.max(1, exam.maxScorePerSubject || 50));
  }

  // Academic Years
  public getAcademicYears(): AcademicYear[] {
    if (!Array.isArray(this.db.academicYears)) {
      this.db.academicYears = INITIAL_ACADEMIC_YEARS;
    }
    return this.db.academicYears;
  }

  public getCurrentAcademicYear(): AcademicYear | undefined {
    const years = this.getAcademicYears();
    return years.find((ay) => ay.isCurrent) || years[0];
  }

  public addAcademicYear(data: Omit<AcademicYear, 'id'>, actorName = 'Admin'): AcademicYear {
    if (!Array.isArray(this.db.academicYears)) {
      this.db.academicYears = [];
    }
    if (data.isCurrent || this.db.academicYears.length === 0) {
      this.db.academicYears.forEach((ay) => (ay.isCurrent = false));
    }
    const newAy: AcademicYear = {
      ...data,
      isCurrent: data.isCurrent || this.db.academicYears.length === 0,
      id: `ay-${Date.now()}`,
    };
    this.unmarkDeleted([newAy.id]);
    this.db.academicYears.unshift(newAy);
    this.logAudit(actorName, 'admin', 'បង្កើតឆ្នាំសិក្សា', `បង្កើតឆ្នាំសិក្សា ${newAy.name}`);
    this.saveDatabase(this.db);
    return newAy;
  }

  public updateAcademicYear(
    id: string,
    updates: Partial<Omit<AcademicYear, 'id'>>,
    actorName = 'Admin'
  ): boolean {
    if (!Array.isArray(this.db.academicYears)) return false;
    const index = this.db.academicYears.findIndex((ay) => ay.id === id);
    if (index === -1) return false;

    if (updates.isCurrent) {
      this.db.academicYears.forEach((ay) => {
        ay.isCurrent = ay.id === id;
      });
    }

    this.db.academicYears[index] = {
      ...this.db.academicYears[index],
      ...updates,
    };

    // Ensure at least one academic year remains current if any exist
    if (this.db.academicYears.length > 0 && !this.db.academicYears.some((ay) => ay.isCurrent)) {
      this.db.academicYears[0].isCurrent = true;
    }

    this.logAudit(
      actorName,
      'admin',
      'កែប្រែឆ្នាំសិក្សា',
      `កែប្រែឆ្នាំសិក្សា ${this.db.academicYears[index].name} (${this.db.academicYears[index].currentSemester})`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public setCurrentAcademicYear(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.academicYears)) return false;
    const target = this.db.academicYears.find((ay) => ay.id === id);
    if (!target) return false;

    this.db.academicYears.forEach((ay) => {
      ay.isCurrent = ay.id === id;
    });

    this.logAudit(
      actorName,
      'admin',
      'កំណត់ឆ្នាំសិក្សាបច្ចុប្បន្ន',
      `កំណត់ឆ្នាំសិក្សា ${target.name} ជាឆ្នាំសិក្សាបច្ចុប្បន្ន`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public deleteAcademicYear(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.academicYears)) return false;
    const target = this.db.academicYears.find((ay) => ay.id === id);
    if (!target) return false;

    this.markDeleted([id]);
    this.db.academicYears = this.db.academicYears.filter((ay) => ay.id !== id);

    // If the deleted academic year was the current one, promote the first remaining year to current
    if (target.isCurrent && this.db.academicYears.length > 0) {
      this.db.academicYears[0].isCurrent = true;
    }

    this.logAudit(actorName, 'admin', 'លុបឆ្នាំសិក្សា', `លុបឆ្នាំសិក្សា ${target.name}`);
    this.saveDatabase(this.db);
    return true;
  }

  // Notifications & Bell Alerts
  public getNotifications(): NotificationItem[] {
    return this.db.notifications;
  }

  public addNotification(
    data: Omit<NotificationItem, 'id' | 'sentAt'>,
    actorName = 'System'
  ): NotificationItem {
    const newNotif: NotificationItem = {
      ...data,
      id: `notif-${Date.now()}`,
      sentAt: new Date().toISOString(),
    };
    if (!this.db.notifications) this.db.notifications = [];
    this.db.notifications.unshift(newNotif);
    this.logAudit(actorName, 'system', 'បង្កើតសារជូនដំណឹង', `សារជូនដំណឹងថ្មី៖ ${newNotif.title}`);
    this.saveDatabase(this.db);
    return newNotif;
  }

  public markAllNotificationsAsRead(): void {
    if (!this.db.notifications) return;
    this.db.notifications = this.db.notifications.map((n) => ({
      ...n,
      status: 'read',
    }));
    this.saveDatabase(this.db);
  }

  public clearNotifications(): void {
    this.db.notifications = [];
    this.saveDatabase(this.db);
  }

  // Telegram Bot Settings Management (raw tokens stay server-side, never persisted in localStorage)
  public getTelegramSettings() {
    if (!this.db.telegramSettings) {
      this.db.telegramSettings = {
        botUsername: '@stschoolsystem_bot',
        botToken: '',
        chatId: '8069577143',
        isEnabled: true,
      };
      this.saveDatabase(this.db);
    }
    return this.db.telegramSettings;
  }

  public updateTelegramSettings(settings: Partial<SchoolDatabase['telegramSettings']>, actorName = 'Admin'): boolean {
    const merged = {
      ...this.getTelegramSettings(),
      ...settings,
      botToken: '',
    };
    this.db.telegramSettings = merged;
    this.logAudit(
      actorName,
      'admin',
      'កែប្រែការកំណត់ Telegram Bot',
      `បានកែប្រែ Bot: ${merged.botUsername || '@stschoolsystem_bot'} (Chat ID: ${merged.chatId || '8069577143'})`
    );
    this.saveDatabase(this.db);
    return true;
  }

  // Dynamic & Customizable Auto-Rotating Banners
  public getBanners(): BannerSlide[] {
    if (!this.db.banners || this.db.banners.length === 0) {
      this.db.banners = INITIAL_BANNERS;
      this.saveDatabase(this.db);
    }
    return this.db.banners.filter((b) => b.isActive).sort((a, b) => a.order - b.order);
  }

  public getAllBanners(): BannerSlide[] {
    if (!this.db.banners || this.db.banners.length === 0) {
      this.db.banners = INITIAL_BANNERS;
      this.saveDatabase(this.db);
    }
    return this.db.banners.sort((a, b) => a.order - b.order);
  }

  public saveBanners(banners: BannerSlide[], actorName = 'Admin'): void {
    this.db.banners = banners;
    this.logAudit(actorName, 'admin', 'កែសម្រួលផ្ទាំង Banner', `បានកែសម្រួលផ្ទាំង Banner វិល`);
    this.saveDatabase(this.db);
  }

  public addBanner(slideData: Omit<BannerSlide, 'id'>, actorName = 'Admin'): BannerSlide {
    if (!this.db.banners) this.db.banners = [];
    const newSlide: BannerSlide = {
      ...slideData,
      order: slideData.order ?? (this.db.banners.length + 1),
      id: `banner-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    this.db.banners.push(newSlide);
    this.logAudit(actorName, 'admin', 'បន្ថែមផ្ទាំង Banner ថ្មី', `បន្ថែមផ្ទាំង Banner៖ ${newSlide.title}`);
    this.saveDatabase(this.db);
    return newSlide;
  }

  public updateBanner(id: string, updates: Partial<BannerSlide>, actorName = 'Admin'): boolean {
    if (!this.db.banners) return false;
    const index = this.db.banners.findIndex((b) => b.id === id);
    if (index === -1) return false;
    this.db.banners[index] = { ...this.db.banners[index], ...updates };
    this.logAudit(actorName, 'admin', 'កែប្រែផ្ទាំង Banner', `កែប្រែផ្ទាំង Banner៖ ${this.db.banners[index].title}`);
    this.saveDatabase(this.db);
    return true;
  }

  public deleteBanner(id: string, actorName = 'Admin'): boolean {
    if (!this.db.banners) return false;
    const banner = this.db.banners.find((b) => b.id === id);
    if (!banner) return false;
    this.db.banners = this.db.banners.filter((b) => b.id !== id);
    this.logAudit(actorName, 'admin', 'លុបផ្ទាំង Banner', `លុបផ្ទាំង Banner៖ ${banner.title}`);
    this.saveDatabase(this.db);
    return true;
  }

  // Users
  public getSystemAccessCode(): string {
    return this.db.systemAccessCode || DEFAULT_SYSTEM_ACCESS_CODE;
  }

  public setSystemAccessCode(newCode: string, actorName = 'Admin'): boolean {
    const trimmed = newCode.trim();
    if (trimmed.length < 4) return false;
    this.db.systemAccessCode = trimmed;

    // Ensure root admin exists and every user uses this single shared passcode
    if (!this.db.users || this.db.users.length === 0) {
      this.db.users = [...INITIAL_USERS];
    }
    if (!this.db.users.some((u) => u.id === 'usr-admin' || u.username === 'admin')) {
      this.db.users.unshift({ ...INITIAL_USERS[0], password: trimmed });
    }
    this.db.users = this.db.users.map((u) => ({
      ...u,
      password: trimmed,
    }));

    // Sync updated shared passcode to Firestore Cloud Database so all devices/users receive it in real time
    this.db.users.forEach((u) => {
      syncUserToCloud(u).catch((e) => console.warn('Cloud sync user passcode error:', e));
    });

    this.logAudit(
      actorName,
      'admin',
      'កែប្រែលេខកូដសម្ងាត់ប្រព័ន្ធរួម',
      `បានកំណត់លេខកូដសម្ងាត់រួមថ្មី (${trimmed}) សម្រាប់គ្រប់គណនីទាំងអស់`
    );
    this.saveDatabase(this.db);

    // Sync to backend server API when authenticated
    if (typeof window !== 'undefined' && 'fetch' in window && this.isBackendAvailable() && this.hasServerAuth()) {
      window.fetch('/api/system/access-code', {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ accessCode: trimmed }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.token) {
            this.serverAuthToken = data.token;
            this.serverAuthExpiresAt = data.expiresAt || Date.now() + 12 * 3600 * 1000;
          }
        })
        .catch((e) => console.warn('Could not sync access-code to backend:', e));
    }
    return true;
  }

  public async updatePasscodeWithServer(
    newCode: string,
    actorName = 'Admin'
  ): Promise<{ ok: boolean; error?: string }> {
    const trimmed = newCode.trim();
    if (trimmed.length < 4 || trimmed.length > 64) {
      return { ok: false, error: 'លេខកូដសម្ងាត់ត្រូវមានចាប់ពី ៤ ដល់ ៦៤ តួអក្សរ' };
    }

    if (typeof window !== 'undefined' && this.isBackendAvailable()) {
      try {
        const res = await window.fetch('/api/auth/passcode', {
          method: 'PUT',
          headers: this.getAuthHeaders(),
          body: JSON.stringify({ newPasscode: trimmed }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          return {
            ok: false,
            error: data?.error || 'តម្រូវឱ្យផ្ទៀងផ្ទាត់សិទ្ធិ Server ជាមុនសិន',
          };
        }
        if (data.token) {
          this.serverAuthToken = data.token;
          this.serverAuthExpiresAt = data.expiresAt || Date.now() + 12 * 3600 * 1000;
        }
      } catch {
        return { ok: false, error: 'មិនអាចភ្ជាប់ទៅ Server ដើម្បីផ្លាស់ប្ដូរលេខកូដបានទេ' };
      }
    }

    this.setSystemAccessCode(trimmed, actorName);
    return { ok: true };
  }

  public getUsers(): User[] {
    return this.db.users;
  }

  public addUser(userData: Omit<User, 'id'>, actorName = 'Admin'): User {
    const newUser: User = {
      ...userData,
      password: this.getSystemAccessCode(), // All users share the single universal system code
      id: `usr-${Date.now()}`,
      status: userData.status || 'active',
      createdAt: new Date().toISOString().split('T')[0],
    };
    this.db.users.push(newUser);
    this.logAudit(actorName, 'admin', 'បន្ថែមអ្នកប្រើប្រាស់/Admin', `បន្ថែមគណនី ${newUser.name} (${newUser.username})`);
    this.saveDatabase(this.db);
    syncUserToCloud(newUser).catch((e) => console.warn('Cloud sync user error:', e));
    return newUser;
  }

  public updateUser(id: string, updates: Partial<User>, actorName = 'Admin'): boolean {
    const index = this.db.users.findIndex((u) => u.id === id);
    if (index === -1) return false;

    // If password is changed for any user, it changes the single shared system access code for all users!
    if (updates.password && updates.password.trim() !== this.getSystemAccessCode()) {
      this.setSystemAccessCode(updates.password.trim(), actorName);
    }

    this.db.users[index] = { ...this.db.users[index], ...updates, password: this.getSystemAccessCode() };
    this.logAudit(actorName, 'admin', 'កែប្រែគណនីអ្នកប្រើប្រាស់', `កែប្រែគណនី ${this.db.users[index].name}`);
    this.saveDatabase(this.db);
    syncUserToCloud(this.db.users[index]).catch((e) => console.warn('Cloud sync user error:', e));
    return true;
  }

  public deleteUser(id: string, actorName = 'Admin'): boolean {
    const user = this.db.users.find((u) => u.id === id);
    if (!user) return false;
    if (user.username === 'admin') return false; // Prevent deleting root admin

    this.db.users = this.db.users.filter((u) => u.id !== id);
    this.logAudit(actorName, 'admin', 'លុបគណនីអ្នកប្រើប្រាស់', `លុបគណនី ${user.name} (${user.username})`);
    this.saveDatabase(this.db);
    return true;
  }

  public authenticate(username: string, password: string): User | null {
    const universalCode = this.getSystemAccessCode();
    // Validate single universal passcode: ONLY the current system access code is accepted!
    if (password.trim() !== universalCode) {
      return null;
    }

    const trimmedUser = (username || '').trim().toLowerCase();
    const primaryAdmin = this.db.users.find((u) => u.username === 'admin') || this.db.users[0] || INITIAL_USERS[0];

    // If username is empty or 'admin', immediately authenticate into unified school administration
    if (!trimmedUser || trimmedUser === 'admin') {
      this.logAudit(primaryAdmin.name, 'admin', 'ចូលប្រើប្រព័ន្ធរួម', 'ចូលប្រើប្រព័ន្ធរួមដោយជោគជ័យ (Unified System Access)');
      return primaryAdmin;
    }

    // Otherwise find the specified user
    const user = this.db.users.find(
      (u) => u.username.toLowerCase() === trimmedUser
    );
    if (user && user.status !== 'inactive') {
      this.logAudit(user.name, user.role, 'ចូលប្រើប្រព័ន្ធរួម', `ចូលប្រើប្រព័ន្ធរួមដោយជោគជ័យ (${user.name})`);
      return user;
    }
    return null;
  }

  public authenticateStudentOrParent(
    studentCode: string,
    credential: string,
    role: 'student' | 'parent'
  ): User | null {
    const codeNorm = (studentCode || '').trim().toLowerCase();
    const credNorm = (credential || '').trim();
    if (!codeNorm || !credNorm) return null;

    const student = this.db.students.find(
      (s) =>
        !this.isStudentDeleted(s) &&
        ((s.studentId || '').trim().toLowerCase() === codeNorm ||
          (s.id || '').trim().toLowerCase() === codeNorm)
    );
    if (!student) return null;

    const digitsOnly = (val?: string) => (val || '').replace(/[^0-9]/g, '');
    const credDigits = digitsOnly(credNorm);
    const parentDigits = digitsOnly(student.parentPhone);
    const studentDigits = digitsOnly(student.phone);

    const matchesPhone =
      credDigits.length >= 6 &&
      ((parentDigits.length >= 6 && credDigits === parentDigits) ||
        (studentDigits.length >= 6 && credDigits === studentDigits));
    const matchesDob = Boolean(student.dob && credNorm === student.dob.trim());

    if (!matchesPhone && !matchesDob) {
      return null;
    }

    const portalUser: User = {
      id: `portal-${student.id}`,
      username: student.studentId,
      name:
        role === 'parent'
          ? `${student.parentName || 'អាណាព្យាបាល'} (${student.khmerName})`
          : student.khmerName,
      role,
      email: '',
      phone: student.parentPhone || student.phone || '',
      avatar: student.photo,
      status: 'active',
      associatedId: student.id,
      createdAt: new Date().toISOString().split('T')[0],
    };

    this.logAudit(
      portalUser.name,
      role,
      'ចូលប្រើផតថលផ្ទាល់ខ្លួន',
      `សិស្ស/អាណាព្យាបាល (${student.studentId}) បានផ្ទៀងផ្ទាត់ចូលផតថលដោយជោគជ័យ`
    );
    return portalUser;
  }

  public getCurrentSession(): User | null {
    if (typeof window === 'undefined') return null;
    try {
      // 1. Check if user explicitly logged out
      const hasExplicitlyLoggedOut = window.localStorage?.getItem(LOGGED_OUT_KEY) === 'true';
      if (hasExplicitlyLoggedOut) {
        return null;
      }

      // 2. Check saved session in localStorage or sessionStorage
      const sessionStr = window.localStorage?.getItem(AUTH_SESSION_KEY) ||
                         window.sessionStorage?.getItem(AUTH_SESSION_KEY);
      if (sessionStr) {
        const parsed = JSON.parse(sessionStr) as User;
        if (
          parsed?.id &&
          parsed.id.startsWith('portal-') &&
          (parsed.role === 'student' || parsed.role === 'parent') &&
          parsed.associatedId
        ) {
          const linkedStudent = this.db.students.find(
            (s) => !this.isStudentDeleted(s) && s.id === parsed.associatedId
          );
          if (linkedStudent) return parsed;
        }
        const liveUser = this.db.users.find((u) => u.id === parsed.id && u.status !== 'inactive');
        if (liveUser) return liveUser;
      }

      // 3. Default to active Admin account if not logged out (guarantees preview opens directly into the app)
      const defaultAdmin = this.db.users.find((u) => u.username === 'admin') || this.db.users[0];
      return defaultAdmin || null;
    } catch {
      return this.db.users[0] || null;
    }
  }

  public setSession(user: User): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage?.removeItem(LOGGED_OUT_KEY);
      window.localStorage?.setItem(AUTH_SESSION_KEY, JSON.stringify(user));
      window.sessionStorage?.setItem(AUTH_SESSION_KEY, JSON.stringify(user));
    } catch (e) {
      console.warn('Failed to set session:', e);
    }
  }

  public async loginWithServer(
    username: string,
    passcode: string
  ): Promise<{ ok: boolean; user?: User; error?: string }> {
    const cleanPass = passcode.trim();
    const cleanUser = (username || '').trim() || 'admin';
    if (!cleanPass) {
      return { ok: false, error: 'សូមបញ្ចូលលេខកូដសម្ងាត់ប្រព័ន្ធរួម!' };
    }

    if (typeof window !== 'undefined' && this.isBackendAvailable()) {
      try {
        const res = await window.fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanUser, passcode: cleanPass }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success || !data?.token || !data?.user) {
          return {
            ok: false,
            error: data?.error || 'លេខកូដសម្ងាត់ ឬឈ្មោះគណនីមិនត្រឹមត្រូវទេ!',
          };
        }

        this.serverAuthToken = data.token;
        this.serverAuthExpiresAt = data.expiresAt || Date.now() + 12 * 3600 * 1000;
        const authedUser: User = {
          ...data.user,
          password: cleanPass,
        };
        const existingIdx = (this.db.users || []).findIndex((u) => u.id === authedUser.id);
        if (existingIdx >= 0) {
          this.db.users[existingIdx] = { ...this.db.users[existingIdx], ...authedUser };
        }
        this.db.systemAccessCode = cleanPass;
        this.setSession(authedUser);
        this.logAudit(
          authedUser.name,
          authedUser.role,
          'ចូលប្រើប្រព័ន្ធរួម (Server Verified)',
          `ចូលប្រើដោយជោគជ័យជាមួយ HMAC Session Token`
        );
        this.pushSharedStateToServer();
        return { ok: true, user: authedUser };
      } catch {
        // Only fall back locally if backend is confirmed offline/unreachable
      }
    }

    const localUser = this.authenticate(cleanUser, cleanPass);
    if (!localUser) {
      return {
        ok: false,
        error: 'ឈ្មោះគណនី ឬលេខកូដសម្ងាត់មិនត្រឹមត្រូវទេ!',
      };
    }
    this.setSession(localUser);
    return { ok: true, user: localUser };
  }

  public async loginPortalWithServer(
    studentCode: string,
    credential: string,
    role: 'student' | 'parent'
  ): Promise<{ ok: boolean; user?: User; error?: string }> {
    const cleanCode = studentCode.trim();
    const cleanCred = credential.trim();
    if (!cleanCode || !cleanCred) {
      return {
        ok: false,
        error: 'សូមបញ្ចូលអត្តលេខសិស្ស និងលេខទូរស័ព្ទអាណាព្យាបាល ឬថ្ងៃខែឆ្នាំកំណើត!',
      };
    }

    if (typeof window !== 'undefined' && this.isBackendAvailable()) {
      try {
        const res = await window.fetch('/api/auth/portal-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentCode: cleanCode, credential: cleanCred, role }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success || !data?.token || !data?.user) {
          return {
            ok: false,
            error: data?.error || 'អត្តលេខសិស្ស ឬលេខទូរស័ព្ទ/ថ្ងៃកំណើតមិនត្រឹមត្រូវទេ!',
          };
        }
        this.serverAuthToken = data.token;
        this.serverAuthExpiresAt = data.expiresAt || Date.now() + 12 * 3600 * 1000;
        const portalUser = data.user as User;
        this.setSession(portalUser);
        this.logAudit(
          portalUser.name,
          role,
          'ចូលប្រើផតថលផ្ទាល់ខ្លួន (Server Verified)',
          `សិស្ស/អាណាព្យាបាល (${cleanCode}) បានផ្ទៀងផ្ទាត់ចូលផតថលដោយជោគជ័យ`
        );
        return { ok: true, user: portalUser };
      } catch {
        // Fallback locally only if backend is unreachable
      }
    }

    const localPortal = this.authenticateStudentOrParent(cleanCode, cleanCred, role);
    if (!localPortal) {
      return {
        ok: false,
        error: 'អត្តលេខសិស្ស ឬលេខទូរស័ព្ទ/ថ្ងៃកំណើតមិនត្រឹមត្រូវទេ!',
      };
    }
    this.setSession(localPortal);
    return { ok: true, user: localPortal };
  }

  public getScopedClassIds(user?: User | null): string[] | null {
    if (!user || user.role !== 'teacher') return null;
    if (Array.isArray(user.assignedClassIds) && user.assignedClassIds.length > 0) {
      return user.assignedClassIds;
    }
    return null;
  }

  public getScopedSubjectIds(user?: User | null): string[] | null {
    if (!user || user.role !== 'teacher') return null;
    if (Array.isArray(user.assignedSubjectIds) && user.assignedSubjectIds.length > 0) {
      return user.assignedSubjectIds;
    }
    return null;
  }

  public canAccessClass(user: User | null | undefined, classId: string): boolean {
    const scoped = this.getScopedClassIds(user);
    return !scoped || scoped.includes(classId);
  }

  public canAccessSubject(user: User | null | undefined, subjectId: string): boolean {
    const scoped = this.getScopedSubjectIds(user);
    return !scoped || scoped.includes(subjectId);
  }

  public clearSession(): void {
    const prevToken = this.getServerAuthToken();
    this.serverAuthToken = null;
    this.serverAuthExpiresAt = 0;
    if (typeof window === 'undefined') return;
    if (prevToken && this.isBackendAvailable()) {
      window
        .fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${prevToken}`,
          },
        })
        .catch(() => {});
    }
    try {
      window.localStorage?.setItem(LOGGED_OUT_KEY, 'true');
      window.localStorage?.removeItem(AUTH_SESSION_KEY);
      window.sessionStorage?.removeItem(AUTH_SESSION_KEY);
    } catch (e) {
      console.warn('Failed to clear session:', e);
    }
  }

  // Behavior & Merits Management
  public getBehaviorRecords(): StudentBehaviorRecord[] {
    return this.db.behaviorRecords || [];
  }

  public addBehaviorRecord(record: Omit<StudentBehaviorRecord, 'id'>, actorName = 'Admin'): StudentBehaviorRecord {
    const newRecord: StudentBehaviorRecord = {
      ...record,
      id: `beh-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    };
    if (!this.db.behaviorRecords) this.db.behaviorRecords = [];
    this.db.behaviorRecords.unshift(newRecord);
    this.logAudit(actorName, 'admin', 'កត់ត្រាវិន័យ/លើកទឹកចិត្ត', `${record.type === 'merit' ? 'លើកទឹកចិត្ត' : 'វិន័យ'} សិស្ស ${record.studentName}: ${record.title}`);
    this.saveDatabase(this.db);
    return newRecord;
  }

  public updateBehaviorRecord(id: string, updates: Partial<StudentBehaviorRecord>, actorName = 'Admin'): boolean {
    if (!this.db.behaviorRecords) return false;
    const idx = this.db.behaviorRecords.findIndex((b) => b.id === id);
    if (idx === -1) return false;
    this.db.behaviorRecords[idx] = { ...this.db.behaviorRecords[idx], ...updates };
    this.logAudit(actorName, 'admin', 'កែប្រែកំណត់ត្រាវិន័យ', `កែប្រែកំណត់ត្រារបស់សិស្ស ${this.db.behaviorRecords[idx].studentName}`);
    this.saveDatabase(this.db);
    return true;
  }

  public deleteBehaviorRecord(id: string, actorName = 'Admin'): boolean {
    if (!this.db.behaviorRecords) return false;
    const rec = this.db.behaviorRecords.find((b) => b.id === id);
    if (!rec) return false;
    this.db.behaviorRecords = this.db.behaviorRecords.filter((b) => b.id !== id);
    this.logAudit(actorName, 'admin', 'លុបកំណត់ត្រាវិន័យ', `លុបកំណត់ត្រារបស់សិស្ស ${rec.studentName}`);
    this.saveDatabase(this.db);
    return true;
  }

  // Bulk Student Import
  public bulkAddStudents(studentsList: Array<Omit<Student, 'id'>>, actorName = 'Admin'): Student[] {
    const added: Student[] = [];
    studentsList.forEach((s, idx) => {
      const studentId = s.studentId?.trim() || `STU-${Date.now().toString().slice(-4)}${idx + 1}`;
      const newStudent: Student = {
        ...s,
        id: `stu-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`,
        studentId,
        photo: s.photo || 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=150',
      };
      this.unmarkDeleted(this.getStudentDeleteKeys(newStudent));
      this.db.students.push(newStudent);
      added.push(newStudent);
      syncStudentToCloud(newStudent).catch(() => {});
    });

    this.logAudit(actorName, 'admin', 'នាំចូលសិស្សជាក្រុម (Excel Import)', `បាននាំចូលសិស្សចំនួន ${added.length} នាក់ដោយជោគជ័យ`);
    this.saveDatabase(this.db);
    return added;
  }

  // =========================================================================
  // 1. Student Promotion & Transfer History
  // =========================================================================
  public getEnrollmentHistory(): EnrollmentHistory[] {
    if (!Array.isArray(this.db.enrollmentHistory)) {
      this.db.enrollmentHistory = [];
    }
    return this.db.enrollmentHistory;
  }

  public promoteStudents(
    options: {
      sourceYearId: string;
      targetYearId: string;
      studentActions: Array<{
        studentId: string;
        fromClassId: string;
        toClassId: string; // or 'GRADUATE'
        action: 'promoted' | 'retained' | 'graduated';
        averageScore?: number;
        remarks?: string;
      }>;
    },
    actorName = 'Admin'
  ): { promoted: number; retained: number; graduated: number } {
    if (!Array.isArray(this.db.enrollmentHistory)) {
      this.db.enrollmentHistory = [];
    }
    const sourceYear = this.db.academicYears.find((y) => y.id === options.sourceYearId);
    const targetYear = this.db.academicYears.find((y) => y.id === options.targetYearId);
    const yearLabel = targetYear?.name || sourceYear?.name || '២០២៦-២០២៧';
    const today = new Date().toISOString().split('T')[0];

    let promoted = 0;
    let retained = 0;
    let graduated = 0;

    for (const item of options.studentActions) {
      const stuIdx = this.db.students.findIndex((s) => s.id === item.studentId);
      if (stuIdx === -1) continue;
      const stu = this.db.students[stuIdx];
      const fromCls = this.db.classes.find((c) => c.id === item.fromClassId);
      const toCls = this.db.classes.find((c) => c.id === item.toClassId);

      const hist: EnrollmentHistory = {
        id: `enh-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        studentId: stu.id,
        studentCode: stu.studentId,
        studentName: stu.khmerName,
        academicYearId: options.targetYearId || options.sourceYearId,
        academicYearName: yearLabel,
        fromClassId: item.fromClassId,
        fromClassName: fromCls?.name || item.fromClassId,
        toClassId: item.action === 'graduated' ? 'GRADUATE' : item.toClassId,
        toClassName:
          item.action === 'graduated'
            ? 'បញ្ចប់ការសិក្សា (Alumni)'
            : toCls?.name || fromCls?.name || item.toClassId,
        action: item.action,
        date: today,
        averageScore: item.averageScore,
        remarks: item.remarks || '',
        recordedBy: actorName,
      };
      this.db.enrollmentHistory.unshift(hist);
      syncEnrollmentHistoryToCloud(hist).catch(() => {});

      if (item.action === 'promoted' && toCls) {
        this.db.students[stuIdx] = {
          ...stu,
          classId: toCls.id,
          enrollmentYear: yearLabel,
        };
        promoted++;
        syncStudentToCloud(this.db.students[stuIdx]).catch(() => {});
      } else if (item.action === 'graduated') {
        this.db.students[stuIdx] = {
          ...stu,
          status: 'បញ្ចប់ការសិក្សា',
        };
        graduated++;
        syncStudentToCloud(this.db.students[stuIdx]).catch(() => {});
      } else {
        retained++;
      }
    }

    this.logAudit(
      actorName,
      'admin',
      'ផ្ទេរសិស្សឡើងថ្នាក់ប្រចាំឆ្នាំ',
      `ឡើងថ្នាក់: ${promoted} នាក់, បញ្ចប់ការសិក្សា: ${graduated} នាក់, ត្រួតថ្នាក់: ${retained} នាក់ (${yearLabel})`
    );
    this.saveDatabase(this.db);
    return { promoted, retained, graduated };
  }

  public getRolloverSnapshots(): YearEndRolloverSnapshot[] {
    if (!Array.isArray(this.db.rolloverSnapshots)) {
      this.db.rolloverSnapshots = [];
    }
    return this.db.rolloverSnapshots;
  }

  public saveRolloverSnapshot(
    data: Omit<YearEndRolloverSnapshot, 'id' | 'createdAt'>,
    actorName = 'Admin'
  ): YearEndRolloverSnapshot {
    if (!Array.isArray(this.db.rolloverSnapshots)) {
      this.db.rolloverSnapshots = [];
    }
    const snapshot: YearEndRolloverSnapshot = {
      ...data,
      id: `ros-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    this.db.rolloverSnapshots.unshift(snapshot);
    this.logAudit(
      actorName,
      'admin',
      'បិទបញ្ជីឆ្នាំសិក្សាប្រចាំឆ្នាំ',
      `បិទបញ្ជី ${snapshot.sourceYearName} → ${snapshot.targetYearName}: ឡើងថ្នាក់ ${snapshot.promotedCount}, ត្រួតថ្នាក់ ${snapshot.retainedCount}, បញ្ចប់ ${snapshot.graduatedCount}`
    );
    this.saveDatabase(this.db);
    return snapshot;
  }

  public autoCreateNextGradeClasses(
    sourceClassIds: string[],
    actorName = 'Admin'
  ): { createdClasses: SchoolClass[]; mapping: Record<string, string> } {
    const GRADE_NEXT: Record<string, string> = {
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
    };

    const createdClasses: SchoolClass[] = [];
    const mapping: Record<string, string> = {};

    for (const srcId of sourceClassIds) {
      const src = this.db.classes.find((c) => c.id === srcId && !this.isClassDeleted(c));
      if (!src) continue;
      const nextGrade = GRADE_NEXT[src.gradeLevel.trim()];
      if (!nextGrade) continue;

      const suffix = src.name.trim().slice(-1);
      const candidates = this.db.classes.filter(
        (c) =>
          !this.isClassDeleted(c) &&
          c.gradeLevel.replace(/\s+/g, '') === nextGrade.replace(/\s+/g, '')
      );
      const existingSameSection = candidates.find((c) => c.name.trim().endsWith(suffix));
      if (existingSameSection) {
        mapping[src.id] = existingSameSection.id;
        continue;
      }

      const newClassName = `${nextGrade} ${suffix}`.trim();
      const nextEduLevel =
        nextGrade.includes('១០') || nextGrade.includes('១១') || nextGrade.includes('១២')
          ? 'high_school'
          : src.educationLevel || 'secondary';
      const created = this.addClass(
        {
          name: newClassName,
          gradeLevel: nextGrade,
          educationLevel: nextEduLevel,
          academicYearId: src.academicYearId,
          homeroomTeacherId: '',
          roomNumber: src.roomNumber || 'បន្ទប់ថ្មី',
          maxCapacity: src.maxCapacity || 45,
          currentStudentCount: 0,
        },
        actorName
      );
      createdClasses.push(created);
      mapping[src.id] = created.id;
    }

    return { createdClasses, mapping };
  }

  public transferStudentOut(
    studentId: string,
    destinationSchool: string,
    reason: string,
    date: string,
    actorName = 'Admin'
  ): boolean {
    const idx = this.db.students.findIndex((s) => s.id === studentId);
    if (idx === -1) return false;
    const stu = this.db.students[idx];
    const fromCls = this.db.classes.find((c) => c.id === stu.classId);
    const currentYear = this.getCurrentAcademicYear();

    if (!Array.isArray(this.db.enrollmentHistory)) {
      this.db.enrollmentHistory = [];
    }

    const transferHist: EnrollmentHistory = {
      id: `enh-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      studentId: stu.id,
      studentCode: stu.studentId,
      studentName: stu.khmerName,
      academicYearId: currentYear?.id || '',
      academicYearName: currentYear?.name || '២០២៥-២០២៦',
      fromClassId: stu.classId,
      fromClassName: fromCls?.name || stu.classId,
      toClassId: 'TRANSFERRED_OUT',
      toClassName: destinationSchool || 'ផ្ទេរចេញទៅសាលាផ្សេង',
      action: 'transferred_out',
      date,
      destinationSchool,
      remarks: reason,
      recordedBy: actorName,
    };
    this.db.enrollmentHistory.unshift(transferHist);
    syncEnrollmentHistoryToCloud(transferHist).catch(() => {});

    this.db.students[idx] = {
      ...stu,
      status: 'ផ្អាកការសិក្សា',
    };
    syncStudentToCloud(this.db.students[idx]).catch(() => {});
    this.logAudit(
      actorName,
      'admin',
      'ផ្ទេរសិស្សចេញ',
      `សិស្ស ${stu.khmerName} ផ្ទេរទៅ ${destinationSchool || 'សាលាផ្សេង'} (${reason})`
    );
    this.saveDatabase(this.db);
    return true;
  }

  // =========================================================================
  // 2. Teacher Attendance & Substitutions
  // =========================================================================
  public getTeacherAttendance(filters?: { date?: string; teacherId?: string; monthPrefix?: string }): TeacherAttendanceRecord[] {
    if (!Array.isArray(this.db.teacherAttendance)) {
      this.db.teacherAttendance = [];
    }
    let list = this.db.teacherAttendance;
    if (filters?.date) {
      list = list.filter((r) => r.date === filters.date);
    }
    if (filters?.teacherId && filters.teacherId !== 'all') {
      list = list.filter((r) => r.teacherId === filters.teacherId);
    }
    if (filters?.monthPrefix) {
      list = list.filter((r) => r.date.startsWith(filters.monthPrefix!));
    }
    return list;
  }

  public saveTeacherAttendanceBatch(
    date: string,
    session: 'ព្រឹក' | 'រសៀល' | 'ពេញមួយថ្ងៃ',
    entries: Array<{
      teacherId: string;
      teacherName: string;
      status: TeacherAttendanceStatus;
      hoursTaught: number;
      substituteTeacherId?: string;
      substituteTeacherName?: string;
      classId?: string;
      className?: string;
      notes?: string;
    }>,
    recordedBy = 'Admin'
  ): number {
    if (!Array.isArray(this.db.teacherAttendance)) {
      this.db.teacherAttendance = [];
    }
    // Remove existing records for same date + session + teacherId to upsert cleanly
    const targetIds = new Set(entries.map((e) => e.teacherId));
    this.db.teacherAttendance = this.db.teacherAttendance.filter(
      (r) => !(r.date === date && r.session === session && targetIds.has(r.teacherId))
    );

    const now = new Date().toISOString();
    for (const item of entries) {
      const rec: TeacherAttendanceRecord = {
        id: `tatt-${date}-${session}-${item.teacherId}`,
        teacherId: item.teacherId,
        teacherName: item.teacherName,
        date,
        session,
        status: item.status,
        hoursTaught: Number(item.hoursTaught) || 0,
        substituteTeacherId: item.substituteTeacherId || undefined,
        substituteTeacherName: item.substituteTeacherName || undefined,
        classId: item.classId || undefined,
        className: item.className || undefined,
        notes: item.notes || '',
        recordedBy,
        createdAt: now,
      };
      this.db.teacherAttendance.push(rec);
      syncTeacherAttendanceToCloud(rec).catch(() => {});
    }

    this.logAudit(
      recordedBy,
      'admin',
      'កត់ត្រាវត្តមានគ្រូបង្រៀន',
      `បានកត់ត្រាវត្តមានគ្រូចំនួន ${entries.length} នាក់ ថ្ងៃ ${date} (${session})`
    );
    this.saveDatabase(this.db);
    return entries.length;
  }

  public deleteTeacherAttendance(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.teacherAttendance)) return false;
    const before = this.db.teacherAttendance.length;
    this.db.teacherAttendance = this.db.teacherAttendance.filter((r) => r.id !== id);
    if (this.db.teacherAttendance.length < before) {
      this.markDeleted([id]);
      removeTeacherAttendanceFromCloud(id).catch(() => {});
      this.logAudit(actorName, 'admin', 'លុបកំណត់ត្រាវត្តមានគ្រូ', `លុបកំណត់ត្រា ${id}`);
      this.saveDatabase(this.db);
      return true;
    }
    return false;
  }

  // =========================================================================
  // 3. School Holidays & Leave Requests
  // =========================================================================
  public getHolidays(): SchoolHoliday[] {
    if (!Array.isArray(this.db.holidays)) {
      this.db.holidays = INITIAL_HOLIDAYS;
    }
    return [...this.db.holidays].sort((a, b) => a.startDate.localeCompare(b.startDate));
  }

  public getHolidayForDate(dateStr: string): SchoolHoliday | undefined {
    return this.getHolidays().find((h) => dateStr >= h.startDate && dateStr <= h.endDate);
  }

  public addHoliday(data: Omit<SchoolHoliday, 'id'>, actorName = 'Admin'): SchoolHoliday {
    if (!Array.isArray(this.db.holidays)) this.db.holidays = [];
    const newHoliday: SchoolHoliday = {
      ...data,
      id: `hol-${Date.now()}`,
    };
    this.db.holidays.push(newHoliday);
    syncHolidayToCloud(newHoliday).catch(() => {});
    this.logAudit(actorName, 'admin', 'បន្ថែមថ្ងៃឈប់សម្រាក', `បន្ថែម៖ ${newHoliday.title} (${newHoliday.startDate})`);
    this.saveDatabase(this.db);
    return newHoliday;
  }

  public deleteHoliday(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.holidays)) return false;
    const target = this.db.holidays.find((h) => h.id === id);
    if (!target) return false;
    this.db.holidays = this.db.holidays.filter((h) => h.id !== id);
    this.markDeleted([id]);
    removeHolidayFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបថ្ងៃឈប់សម្រាក', `លុប៖ ${target.title}`);
    this.saveDatabase(this.db);
    return true;
  }

  public getLeaveRequests(): LeaveRequest[] {
    if (!Array.isArray(this.db.leaveRequests)) {
      this.db.leaveRequests = [];
    }
    return this.db.leaveRequests;
  }

  public addLeaveRequest(
    data: Omit<LeaveRequest, 'id' | 'status' | 'createdAt'>,
    actorName = 'System'
  ): LeaveRequest {
    if (!Array.isArray(this.db.leaveRequests)) this.db.leaveRequests = [];
    const req: LeaveRequest = {
      ...data,
      id: `lv-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.db.leaveRequests.unshift(req);
    syncLeaveRequestToCloud(req).catch(() => {});
    this.logAudit(
      actorName,
      data.requesterType,
      'ដាក់ពាក្យសុំច្បាប់អនឡាញ',
      `${data.requesterName} សុំច្បាប់ ${data.totalDays} ថ្ងៃ (${data.startDate} ដល់ ${data.endDate})`
    );
    this.saveDatabase(this.db);
    return req;
  }

  public reviewLeaveRequest(
    id: string,
    status: Extract<LeaveRequestStatus, 'approved' | 'rejected'>,
    reviewNote: string,
    reviewerName = 'Admin'
  ): boolean {
    if (!Array.isArray(this.db.leaveRequests)) return false;
    const idx = this.db.leaveRequests.findIndex((l) => l.id === id);
    if (idx === -1) return false;

    const req = this.db.leaveRequests[idx];
    const updatedReq: LeaveRequest = {
      ...req,
      status,
      reviewNote,
      reviewedBy: reviewerName,
      reviewedAt: new Date().toISOString(),
    };
    this.db.leaveRequests[idx] = updatedReq;
    syncLeaveRequestToCloud(updatedReq).catch(() => {});

    // When approving a student's leave request, automatically log an 'absent_permission' attendance entry for startDate
    if (status === 'approved' && req.requesterType === 'student') {
      const student = this.db.students.find((s) => s.id === req.requesterId || s.studentId === req.requesterId);
      if (student) {
        const periodSlug = 'am1';
        const sessionId = toSafeFirestoreId(`sess-${student.classId}-${req.startDate}-${periodSlug}`, 'sess');
        const recId = toSafeFirestoreId(`att-${student.classId}-${req.startDate}-${periodSlug}-${student.id}`, 'att');
        const existingIdx = this.db.attendanceRecords.findIndex((r) => r.id === recId);
        const attRec: AttendanceRecord = {
          id: recId,
          sessionId,
          studentId: student.id,
          studentName: student.khmerName,
          classId: student.classId,
          date: req.startDate,
          status: 'absent_permission',
          reason: `សុំច្បាប់អនឡាញ៖ ${req.reason}`,
          recordedBy: 'online-leave',
          recordedByName: reviewerName,
          createdAt: new Date().toISOString(),
        };
        if (existingIdx !== -1) {
          this.db.attendanceRecords[existingIdx] = attRec;
        } else {
          this.db.attendanceRecords.push(attRec);
        }
        syncAttendanceRecordToCloud(attRec).catch(() => {});
      }
    }

    this.logAudit(
      reviewerName,
      'admin',
      status === 'approved' ? 'អនុម័តពាក្យសុំច្បាប់' : 'បដិសេធពាក្យសុំច្បាប់',
      `${req.requesterName} (${req.startDate} - ${req.endDate}): ${reviewNote || status}`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public deleteLeaveRequest(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.leaveRequests)) return false;
    const before = this.db.leaveRequests.length;
    this.db.leaveRequests = this.db.leaveRequests.filter((l) => l.id !== id);
    if (this.db.leaveRequests.length < before) {
      this.markDeleted([id]);
      removeLeaveRequestFromCloud(id).catch(() => {});
      this.logAudit(actorName, 'admin', 'លុបពាក្យសុំច្បាប់', `លុបពាក្យសុំច្បាប់ ${id}`);
      this.saveDatabase(this.db);
      return true;
    }
    return false;
  }

  // =========================================================================
  // 4. Library & Textbook / Equipment Borrowing
  // =========================================================================
  public getLibraryBooks(): LibraryBook[] {
    if (!Array.isArray(this.db.libraryBooks)) {
      this.db.libraryBooks = INITIAL_LIBRARY_BOOKS;
    }
    return this.db.libraryBooks;
  }

  public addLibraryBook(data: Omit<LibraryBook, 'id'>, actorName = 'Admin'): LibraryBook {
    if (!Array.isArray(this.db.libraryBooks)) this.db.libraryBooks = [];
    const newBook: LibraryBook = {
      ...data,
      id: `lib-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
    };
    this.db.libraryBooks.unshift(newBook);
    syncLibraryBookToCloud(newBook).catch(() => {});
    this.logAudit(actorName, 'admin', 'បន្ថែមសៀវភៅ/សម្ភារៈបណ្ណាល័យ', `${newBook.title} (${newBook.totalCopies} ក្បាល/គ្រឿង)`);
    this.saveDatabase(this.db);
    return newBook;
  }

  public updateLibraryBook(id: string, updates: Partial<LibraryBook>, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.libraryBooks)) return false;
    const idx = this.db.libraryBooks.findIndex((b) => b.id === id);
    if (idx === -1) return false;
    this.db.libraryBooks[idx] = { ...this.db.libraryBooks[idx], ...updates };
    syncLibraryBookToCloud(this.db.libraryBooks[idx]).catch(() => {});
    this.logAudit(actorName, 'admin', 'កែប្រែសៀវភៅបណ្ណាល័យ', this.db.libraryBooks[idx].title);
    this.saveDatabase(this.db);
    return true;
  }

  public deleteLibraryBook(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.libraryBooks)) return false;
    const target = this.db.libraryBooks.find((b) => b.id === id);
    if (!target) return false;
    this.db.libraryBooks = this.db.libraryBooks.filter((b) => b.id !== id);
    this.markDeleted([id]);
    removeLibraryBookFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបសៀវភៅបណ្ណាល័យ', target.title);
    this.saveDatabase(this.db);
    return true;
  }

  public getBorrowRecords(): BorrowRecord[] {
    if (!Array.isArray(this.db.borrowRecords)) {
      this.db.borrowRecords = [];
    }
    return this.db.borrowRecords;
  }

  public issueBorrowRecord(
    data: Omit<BorrowRecord, 'id' | 'status'>,
    actorName = 'Admin'
  ): BorrowRecord | null {
    if (!Array.isArray(this.db.libraryBooks)) this.db.libraryBooks = [];
    if (!Array.isArray(this.db.borrowRecords)) this.db.borrowRecords = [];

    const bookIdx = this.db.libraryBooks.findIndex((b) => b.id === data.bookId);
    if (bookIdx === -1) return null;
    const book = this.db.libraryBooks[bookIdx];
    const qty = Math.max(1, Number(data.quantity) || 1);
    if (book.availableCopies < qty) return null;

    this.db.libraryBooks[bookIdx] = {
      ...book,
      availableCopies: book.availableCopies - qty,
    };
    syncLibraryBookToCloud(this.db.libraryBooks[bookIdx]).catch(() => {});

    const record: BorrowRecord = {
      ...data,
      quantity: qty,
      id: `brw-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      status: 'borrowed',
    };
    this.db.borrowRecords.unshift(record);
    syncBorrowRecordToCloud(record).catch(() => {});
    this.logAudit(
      actorName,
      'admin',
      'ខ្ចីសៀវភៅ/សម្ភារៈបណ្ណាល័យ',
      `${data.borrowerName} បានខ្ចី "${book.title}" ចំនួន ${qty}`
    );
    this.saveDatabase(this.db);
    return record;
  }

  public returnBorrowRecord(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.borrowRecords)) return false;
    const idx = this.db.borrowRecords.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    const rec = this.db.borrowRecords[idx];
    if (rec.status === 'returned') return true;

    const updatedRec: BorrowRecord = {
      ...rec,
      status: 'returned',
      returnDate: new Date().toISOString().split('T')[0],
    };
    this.db.borrowRecords[idx] = updatedRec;
    syncBorrowRecordToCloud(updatedRec).catch(() => {});

    const bookIdx = (this.db.libraryBooks || []).findIndex((b) => b.id === rec.bookId);
    if (bookIdx !== -1) {
      const book = this.db.libraryBooks![bookIdx];
      this.db.libraryBooks![bookIdx] = {
        ...book,
        availableCopies: Math.min(book.totalCopies, book.availableCopies + (rec.quantity || 1)),
      };
      syncLibraryBookToCloud(this.db.libraryBooks![bookIdx]).catch(() => {});
    }

    this.logAudit(actorName, 'admin', 'សងសៀវភៅបណ្ណាល័យ', `${rec.borrowerName} បានសង "${rec.bookTitle}"`);
    this.saveDatabase(this.db);
    return true;
  }

  public deleteBorrowRecord(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.borrowRecords)) return false;
    const rec = this.db.borrowRecords.find((r) => r.id === id);
    if (!rec) return false;
    if (rec.status === 'borrowed' || rec.status === 'overdue') {
      const bookIdx = (this.db.libraryBooks || []).findIndex((b) => b.id === rec.bookId);
      if (bookIdx !== -1) {
        const book = this.db.libraryBooks![bookIdx];
        this.db.libraryBooks![bookIdx] = {
          ...book,
          availableCopies: Math.min(book.totalCopies, book.availableCopies + (rec.quantity || 1)),
        };
        syncLibraryBookToCloud(this.db.libraryBooks![bookIdx]).catch(() => {});
      }
    }
    this.db.borrowRecords = this.db.borrowRecords.filter((r) => r.id !== id);
    this.markDeleted([id]);
    removeBorrowRecordFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបប្រវត្តិខ្ចីសៀវភៅ', `${rec.borrowerName} - ${rec.bookTitle}`);
    this.saveDatabase(this.db);
    return true;
  }

  // =========================================================================
  // 5. Exam Rooms & Candidate Seat Numbers
  // =========================================================================
  public getExamRooms(examId?: string): ExamRoomPlan[] {
    if (!Array.isArray(this.db.examRooms)) {
      this.db.examRooms = [];
    }
    const list = this.db.examRooms.filter((r) => !this.getDeletedSet().has(r.id));
    if (examId && examId !== 'all') {
      return list.filter((r) => r.examId === examId);
    }
    return list;
  }

  public generateExamRooms(
    options: {
      examId: string;
      gradeLevel: string;
      classIds: string[];
      seatsPerRoom: number;
      sortBy: 'name' | 'studentId' | 'class';
      proctorNamesByRoom?: Record<number, string[]>;
    },
    actorName = 'Admin'
  ): ExamRoomPlan[] {
    if (!Array.isArray(this.db.examRooms)) this.db.examRooms = [];

    const exam = this.db.exams.find((e) => e.id === options.examId);
    const examTitle = exam?.title || options.examId;
    const examDate = exam?.date || new Date().toISOString().split('T')[0];
    const seatsPerRoom = Math.max(5, Math.min(60, Number(options.seatsPerRoom) || 25));

    const classSet = new Set(options.classIds);
    const activeStudents = this.getStudents().filter(
      (s) =>
        s.status === 'កំពុងសិក្សា' &&
        (classSet.size === 0 || classSet.has(s.classId))
    );

    const classMap = new Map(this.getClasses().map((c) => [c.id, c.name]));

    const sortedStudents = [...activeStudents].sort((a, b) => {
      if (options.sortBy === 'studentId') {
        return (a.studentId || '').localeCompare(b.studentId || '');
      }
      if (options.sortBy === 'class') {
        const ca = classMap.get(a.classId) || a.classId;
        const cb = classMap.get(b.classId) || b.classId;
        const cmp = ca.localeCompare(cb, 'km');
        if (cmp !== 0) return cmp;
      }
      return (a.khmerName || '').localeCompare(b.khmerName || '', 'km');
    });

    // Remove previous room plans for the exact same examId + gradeLevel
    const toRemove = this.db.examRooms.filter(
      (r) => r.examId === options.examId && r.gradeLevel === options.gradeLevel
    );
    if (toRemove.length > 0) {
      const removeIds = toRemove.map((r) => r.id);
      this.markDeleted(removeIds);
      removeIds.forEach((id) => removeExamRoomFromCloud(id).catch(() => {}));
      this.db.examRooms = this.db.examRooms.filter((r) => !removeIds.includes(r.id));
    }

    const toKhmerTwoDigits = (n: number) => {
      const padded = String(n).padStart(2, '0');
      const digits = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
      return padded.replace(/\d/g, (d) => digits[Number(d)]);
    };

    const createdRooms: ExamRoomPlan[] = [];
    const totalRooms = Math.max(1, Math.ceil(sortedStudents.length / seatsPerRoom));
    let globalSeatSeq = 1;

    for (let rIdx = 0; rIdx < totalRooms; rIdx++) {
      const chunk = sortedStudents.slice(rIdx * seatsPerRoom, (rIdx + 1) * seatsPerRoom);
      if (chunk.length === 0) break;

      const seats: ExamRoomSeat[] = chunk.map((stu) => {
        const seatNo = globalSeatSeq++;
        return {
          seatNumber: seatNo,
          seatLabel: String(seatNo).padStart(3, '0'),
          studentId: stu.id,
          studentCode: stu.studentId,
          khmerName: stu.khmerName,
          gender: stu.gender,
          className: classMap.get(stu.classId) || stu.classId,
        };
      });

      const roomId = toSafeFirestoreId(
        `exr-${options.examId}-${options.gradeLevel}-r${rIdx + 1}-${Date.now()}`,
        'exr'
      );
      this.unmarkDeleted([roomId]);

      const plan: ExamRoomPlan = {
        id: roomId,
        examId: options.examId,
        examTitle,
        roomName: `បន្ទប់ទី ${toKhmerTwoDigits(rIdx + 1)}`,
        gradeLevel: options.gradeLevel,
        seatsPerRoom,
        proctorNames: options.proctorNamesByRoom?.[rIdx] || [],
        examDate,
        seats,
        createdAt: new Date().toISOString(),
      };
      createdRooms.push(plan);
      this.db.examRooms.push(plan);
      syncExamRoomToCloud(plan).catch(() => {});
    }

    this.logAudit(
      actorName,
      'admin',
      'រៀបចំបន្ទប់ប្រឡង និងលេខតុ',
      `${examTitle} (${options.gradeLevel}): ចំនួន ${createdRooms.length} បន្ទប់, បេក្ខជន ${sortedStudents.length} នាក់`
    );
    this.saveDatabase(this.db);
    return createdRooms;
  }

  public updateExamRoomProctors(
    roomId: string,
    proctorNames: string[],
    actorName = 'Admin'
  ): boolean {
    if (!Array.isArray(this.db.examRooms)) return false;
    const idx = this.db.examRooms.findIndex((r) => r.id === roomId);
    if (idx === -1) return false;
    const updated: ExamRoomPlan = {
      ...this.db.examRooms[idx],
      proctorNames: proctorNames.filter((p) => Boolean(p && p.trim())),
    };
    this.db.examRooms[idx] = updated;
    syncExamRoomToCloud(updated).catch(() => {});
    this.logAudit(
      actorName,
      'admin',
      'កែប្រែគ្រូអនុរក្សបន្ទប់ប្រឡង',
      `${updated.roomName} (${updated.examTitle})`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public deleteExamRoom(roomId: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.examRooms)) return false;
    const target = this.db.examRooms.find((r) => r.id === roomId);
    if (!target) return false;
    this.db.examRooms = this.db.examRooms.filter((r) => r.id !== roomId);
    this.markDeleted([roomId]);
    removeExamRoomFromCloud(roomId).catch(() => {});
    this.logAudit(
      actorName,
      'admin',
      'លុបបន្ទប់ប្រឡង',
      `លុប ${target.roomName} (${target.examTitle})`
    );
    this.saveDatabase(this.db);
    return true;
  }

  // =========================================================================
  // 6. Official Document & ID Card QR Verification Registry
  // =========================================================================
  public getVerificationRecords(): VerificationRecord[] {
    if (!Array.isArray(this.db.verificationRecords)) {
      this.db.verificationRecords = [];
    }
    const deletedSet = this.getDeletedSet();
    return this.db.verificationRecords
      .filter((r) => !deletedSet.has(r.id))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  public issueVerificationRecord(
    input: {
      verifyCode: string;
      docType: VerificationDocType;
      subjectId: string;
      subjectCode: string;
      subjectName: string;
      latinName?: string;
      gender?: string;
      classOrRole?: string;
      academicYear?: string;
      title: string;
      refNumber?: string;
      extraInfo?: string;
      issuedDate?: string;
      issuedBy?: string;
    },
    options?: { silent?: boolean; actorName?: string }
  ): VerificationRecord {
    if (!Array.isArray(this.db.verificationRecords)) {
      this.db.verificationRecords = [];
    }
    const cleanCode = sanitizeCodeSegment(input.verifyCode, 80);
    const id = toSafeFirestoreId(`vrf-${cleanCode}`, 'vrf');
    this.unmarkDeleted([id]);

    const existingIdx = this.db.verificationRecords.findIndex(
      (r) => r.verifyCode.toUpperCase() === cleanCode || r.id === id
    );
    const existing = existingIdx >= 0 ? this.db.verificationRecords[existingIdx] : undefined;

    // Never auto-reinstate an explicitly revoked credential unless restored manually
    const status = existing?.status === 'revoked' ? 'revoked' : 'valid';

    const record: VerificationRecord = {
      id,
      verifyCode: cleanCode,
      docType: input.docType,
      subjectId: String(input.subjectId || input.subjectCode || cleanCode).slice(0, 128),
      subjectCode: String(input.subjectCode || '').slice(0, 64),
      subjectName: String(input.subjectName || '').slice(0, 256),
      latinName: input.latinName ? String(input.latinName).slice(0, 256) : undefined,
      gender: input.gender ? String(input.gender).slice(0, 32) : undefined,
      classOrRole: input.classOrRole ? String(input.classOrRole).slice(0, 256) : undefined,
      academicYear: input.academicYear ? String(input.academicYear).slice(0, 64) : undefined,
      title: String(input.title || '').slice(0, 256),
      refNumber: input.refNumber ? String(input.refNumber).slice(0, 64) : undefined,
      extraInfo: input.extraInfo ? String(input.extraInfo).slice(0, 512) : undefined,
      issuedDate: input.issuedDate || existing?.issuedDate || new Date().toISOString().split('T')[0],
      issuedBy: input.issuedBy || existing?.issuedBy || 'រដ្ឋបាលវិទ្យាល័យ',
      signature: existing?.signature,
      status,
      createdAt: existing?.createdAt || new Date().toISOString(),
      revokedAt: existing?.revokedAt,
      revokedBy: existing?.revokedBy,
    };

    const changed = !existing || JSON.stringify(existing) !== JSON.stringify(record);
    if (existingIdx >= 0) {
      this.db.verificationRecords[existingIdx] = record;
    } else {
      this.db.verificationRecords.unshift(record);
    }

    if (changed) {
      syncVerificationToCloud(record).catch(() => {});
      if (typeof window !== 'undefined' && 'fetch' in window && this.isBackendAvailable() && this.hasServerAuth()) {
        window
          .fetch('/api/verifications/issue', {
            method: 'POST',
            headers: this.getAuthHeaders(),
            body: JSON.stringify(record),
          })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.record?.signature) {
              const targetIdx = (this.db.verificationRecords || []).findIndex(
                (v) => v.verifyCode === record.verifyCode
              );
              if (targetIdx !== -1 && this.db.verificationRecords![targetIdx].signature !== data.record.signature) {
                this.db.verificationRecords![targetIdx] = {
                  ...this.db.verificationRecords![targetIdx],
                  signature: data.record.signature,
                };
                this.saveLocalOnly(this.db);
              }
            }
          })
          .catch(() => {});
      }

      if (!options?.silent) {
        this.logAudit(
          options?.actorName || 'Admin',
          'admin',
          'ចុះបញ្ជី QR ផ្ទៀងផ្ទាត់ឯកសារ',
          `${record.title} - ${record.subjectName} (${record.verifyCode})`
        );
        this.saveDatabase(this.db);
      } else {
        this.saveLocalOnly(this.db);
      }
    }

    return record;
  }

  public revokeVerificationRecord(idOrCode: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.verificationRecords)) return false;
    const norm = idOrCode.trim().toUpperCase();
    const idx = this.db.verificationRecords.findIndex(
      (r) => r.id.toUpperCase() === norm || r.verifyCode.toUpperCase() === norm
    );
    if (idx === -1) return false;
    const updated: VerificationRecord = {
      ...this.db.verificationRecords[idx],
      status: 'revoked',
      revokedAt: new Date().toISOString(),
      revokedBy: actorName,
    };
    this.db.verificationRecords[idx] = updated;
    syncVerificationToCloud(updated).catch(() => {});
    if (typeof window !== 'undefined' && 'fetch' in window && this.isBackendAvailable() && this.hasServerAuth()) {
      window
        .fetch(`/api/verifications/${encodeURIComponent(updated.verifyCode)}/status`, {
          method: 'POST',
          headers: this.getAuthHeaders(),
          body: JSON.stringify({ status: 'revoked', actor: actorName }),
        })
        .catch(() => {});
    }
    this.logAudit(
      actorName,
      'admin',
      'ដកហូតសុពលភាព QR ឯកសារ',
      `ដកហូត ${updated.verifyCode} (${updated.subjectName})`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public restoreVerificationRecord(idOrCode: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.verificationRecords)) return false;
    const norm = idOrCode.trim().toUpperCase();
    const idx = this.db.verificationRecords.findIndex(
      (r) => r.id.toUpperCase() === norm || r.verifyCode.toUpperCase() === norm
    );
    if (idx === -1) return false;
    const updated: VerificationRecord = {
      ...this.db.verificationRecords[idx],
      status: 'valid',
      revokedAt: undefined,
      revokedBy: undefined,
    };
    this.db.verificationRecords[idx] = updated;
    syncVerificationToCloud(updated).catch(() => {});
    if (typeof window !== 'undefined' && 'fetch' in window && this.isBackendAvailable() && this.hasServerAuth()) {
      window
        .fetch(`/api/verifications/${encodeURIComponent(updated.verifyCode)}/status`, {
          method: 'POST',
          headers: this.getAuthHeaders(),
          body: JSON.stringify({ status: 'valid', actor: actorName }),
        })
        .catch(() => {});
    }
    this.logAudit(
      actorName,
      'admin',
      'ស្ដារសុពលភាព QR ឯកសារ',
      `ស្ដារ ${updated.verifyCode} (${updated.subjectName})`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public deleteVerificationRecord(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.verificationRecords)) return false;
    const target = this.db.verificationRecords.find((r) => r.id === id);
    if (!target) return false;
    this.db.verificationRecords = this.db.verificationRecords.filter((r) => r.id !== id);
    this.markDeleted([id]);
    removeVerificationFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបកំណត់ត្រា QR ផ្ទៀងផ្ទាត់', `${target.verifyCode} (${target.subjectName})`);
    this.saveDatabase(this.db);
    return true;
  }

  public verifyCredentialByCode(rawInput: string): {
    status: 'valid' | 'revoked' | 'not_found';
    record?: VerificationRecord;
    source: 'registry' | 'live_directory';
  } {
    const parsed = parseVerificationInput(rawInput);
    const codeUpper = (parsed.verifyCode || rawInput || '').trim().toUpperCase();
    if (!codeUpper) {
      return { status: 'not_found', source: 'registry' };
    }

    const records = this.getVerificationRecords();
    const matchInRegistry = records.find(
      (r) =>
        r.verifyCode.toUpperCase() === codeUpper ||
        r.id.toUpperCase() === codeUpper ||
        (r.refNumber && sanitizeCodeSegment(r.refNumber, 32) === codeUpper)
    );

    if (matchInRegistry) {
      return {
        status: matchInRegistry.status === 'revoked' ? 'revoked' : 'valid',
        record: matchInRegistry,
        source: 'registry',
      };
    }

    // Fallback check against active student/teacher directory for ID Cards
    const candidatesUpper = parsed.candidates.map((c) => c.trim().toUpperCase());
    const matchedStudent = this.getStudents().find((s) =>
      candidatesUpper.includes((s.studentId || '').trim().toUpperCase()) ||
      candidatesUpper.includes((s.id || '').trim().toUpperCase())
    );

    if (matchedStudent && (codeUpper.startsWith('STHS-ID-STU-') || parsed.candidates.includes(matchedStudent.studentId))) {
      const cls = this.getClasses().find((c) => c.id === matchedStudent.classId);
      const isActive = !matchedStudent.status || matchedStudent.status === 'កំពុងសិក្សា';
      return {
        status: isActive ? 'valid' : 'revoked',
        source: 'live_directory',
        record: {
          id: toSafeFirestoreId(`vrf-STHS-ID-STU-${matchedStudent.studentId}`, 'vrf'),
          verifyCode: `STHS-ID-STU-${sanitizeCodeSegment(matchedStudent.studentId, 32)}`,
          docType: 'student_id',
          subjectId: matchedStudent.id,
          subjectCode: matchedStudent.studentId,
          subjectName: matchedStudent.khmerName,
          latinName: matchedStudent.latinName,
          gender: matchedStudent.gender,
          classOrRole: cls?.name || 'ថ្នាក់រៀន',
          academicYear: matchedStudent.enrollmentYear || '២០២៥-២០២៦',
          title: 'កាតសម្គាល់ខ្លួនសិស្ស (Student ID Card)',
          extraInfo: `ស្ថានភាពសិក្សា៖ ${matchedStudent.status}`,
          issuedDate: new Date().toISOString().split('T')[0],
          issuedBy: 'រដ្ឋបាលវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
          status: isActive ? 'valid' : 'revoked',
          createdAt: new Date().toISOString(),
        },
      };
    }

    const matchedTeacher = this.getTeachers().find((t) =>
      candidatesUpper.includes((t.teacherId || '').trim().toUpperCase()) ||
      candidatesUpper.includes((t.id || '').trim().toUpperCase())
    );

    if (matchedTeacher && (codeUpper.startsWith('STHS-ID-TCH-') || parsed.candidates.includes(matchedTeacher.teacherId))) {
      const isActive = !matchedTeacher.status || matchedTeacher.status === 'កំពុងបង្រៀន';
      return {
        status: isActive ? 'valid' : 'revoked',
        source: 'live_directory',
        record: {
          id: toSafeFirestoreId(`vrf-STHS-ID-TCH-${matchedTeacher.teacherId}`, 'vrf'),
          verifyCode: `STHS-ID-TCH-${sanitizeCodeSegment(matchedTeacher.teacherId, 32)}`,
          docType: 'teacher_id',
          subjectId: matchedTeacher.id,
          subjectCode: matchedTeacher.teacherId,
          subjectName: matchedTeacher.name,
          gender: matchedTeacher.gender,
          classOrRole: `គ្រូបង្រៀន (${matchedTeacher.subjects?.join(', ') || 'គរុកោសល្យ'})`,
          academicYear: '២០២៥-២០២៦',
          title: 'កាតសម្គាល់ខ្លួនគ្រូបង្រៀន (Staff ID Card)',
          extraInfo: `ស្ថានភាព៖ ${matchedTeacher.status}`,
          issuedDate: matchedTeacher.joinDate || new Date().toISOString().split('T')[0],
          issuedBy: 'រដ្ឋបាលវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
          status: isActive ? 'valid' : 'revoked',
          createdAt: new Date().toISOString(),
        },
      };
    }

    return { status: 'not_found', source: 'registry' };
  }

  // =========================================================================
  // 1. School Noticeboard & Announcements
  // =========================================================================
  public getAnnouncements(): Announcement[] {
    return [...(this.db.announcements || [])].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return (b.publishDate || '').localeCompare(a.publishDate || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }

  public saveAnnouncement(
    payload: Omit<Announcement, 'id' | 'createdAt'> & { id?: string },
    actorName = 'Admin'
  ): Announcement {
    if (!Array.isArray(this.db.announcements)) this.db.announcements = [];
    const existingIdx = payload.id
      ? this.db.announcements.findIndex((a) => a.id === payload.id)
      : -1;
    const item: Announcement = {
      id: payload.id || `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: payload.title.trim().slice(0, 256),
      content: payload.content.trim().slice(0, 2048),
      category: payload.category,
      audience: payload.audience,
      isPinned: Boolean(payload.isPinned),
      publishDate: payload.publishDate.slice(0, 32),
      expiryDate: payload.expiryDate ? payload.expiryDate.slice(0, 32) : undefined,
      authorId: payload.authorId.slice(0, 128),
      authorName: payload.authorName.slice(0, 256),
      sentToTelegram: Boolean(payload.sentToTelegram),
      createdAt:
        existingIdx >= 0
          ? this.db.announcements[existingIdx].createdAt
          : new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      this.db.announcements[existingIdx] = item;
    } else {
      this.db.announcements.unshift(item);
    }
    syncAnnouncementToCloud(item).catch(() => {});
    this.logAudit(actorName, 'admin', 'ប្រកាសព័ត៌មានសាលា', item.title);
    this.saveDatabase(this.db);
    return item;
  }

  public togglePinAnnouncement(id: string): boolean {
    if (!Array.isArray(this.db.announcements)) return false;
    const idx = this.db.announcements.findIndex((a) => a.id === id);
    if (idx === -1) return false;
    const updated: Announcement = {
      ...this.db.announcements[idx],
      isPinned: !this.db.announcements[idx].isPinned,
    };
    this.db.announcements[idx] = updated;
    syncAnnouncementToCloud(updated).catch(() => {});
    this.saveDatabase(this.db);
    return true;
  }

  public deleteAnnouncement(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.announcements)) return false;
    const target = this.db.announcements.find((a) => a.id === id);
    if (!target) return false;
    this.db.announcements = this.db.announcements.filter((a) => a.id !== id);
    this.markDeleted([id]);
    removeAnnouncementFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបសេចក្ដីប្រកាស', target.title);
    this.saveDatabase(this.db);
    return true;
  }

  // =========================================================================
  // 4. Scholarships & Student Support
  // =========================================================================
  public getScholarships(): ScholarshipRecord[] {
    return [...(this.db.scholarships || [])].sort((a, b) =>
      (b.disbursedDate || '').localeCompare(a.disbursedDate || '')
    );
  }

  public saveScholarship(
    payload: Omit<ScholarshipRecord, 'id' | 'createdAt'> & { id?: string },
    actorName = 'Admin'
  ): ScholarshipRecord {
    if (!Array.isArray(this.db.scholarships)) this.db.scholarships = [];
    const existingIdx = payload.id
      ? this.db.scholarships.findIndex((s) => s.id === payload.id)
      : -1;
    const item: ScholarshipRecord = {
      id: payload.id || `sch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studentId: payload.studentId.slice(0, 128),
      studentCode: payload.studentCode.slice(0, 64),
      studentName: payload.studentName.slice(0, 256),
      className: payload.className.slice(0, 128),
      academicYear: payload.academicYear.slice(0, 64),
      scholarshipType: payload.scholarshipType,
      donorName: payload.donorName.trim().slice(0, 256),
      aidDetails: payload.aidDetails.trim().slice(0, 512),
      amountRiel:
        payload.amountRiel !== undefined && !Number.isNaN(Number(payload.amountRiel))
          ? Math.max(0, Math.min(100000000, Number(payload.amountRiel)))
          : 0,
      disbursedDate: payload.disbursedDate.slice(0, 32),
      status: payload.status,
      notes: payload.notes ? payload.notes.trim().slice(0, 512) : undefined,
      recordedBy: (payload.recordedBy || actorName).slice(0, 128),
      createdAt:
        existingIdx >= 0
          ? this.db.scholarships[existingIdx].createdAt
          : new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      this.db.scholarships[existingIdx] = item;
    } else {
      this.db.scholarships.unshift(item);
    }
    syncScholarshipToCloud(item).catch(() => {});
    this.logAudit(
      actorName,
      'admin',
      'កត់ត្រាអាហារូបករណ៍/ជំនួយ',
      `${item.studentName} - ${item.aidDetails}`
    );
    this.saveDatabase(this.db);
    return item;
  }

  public updateScholarshipStatus(
    id: string,
    status: ScholarshipStatus,
    actorName = 'Admin'
  ): boolean {
    if (!Array.isArray(this.db.scholarships)) return false;
    const idx = this.db.scholarships.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    const updated: ScholarshipRecord = {
      ...this.db.scholarships[idx],
      status,
    };
    this.db.scholarships[idx] = updated;
    syncScholarshipToCloud(updated).catch(() => {});
    this.logAudit(actorName, 'admin', 'កែប្រែស្ថានភាពអាហារូបករណ៍', `${updated.studentName} -> ${status}`);
    this.saveDatabase(this.db);
    return true;
  }

  public deleteScholarship(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.scholarships)) return false;
    const target = this.db.scholarships.find((s) => s.id === id);
    if (!target) return false;
    this.db.scholarships = this.db.scholarships.filter((s) => s.id !== id);
    this.markDeleted([id]);
    removeScholarshipFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបកំណត់ត្រាអាហារូបករណ៍', target.studentName);
    this.saveDatabase(this.db);
    return true;
  }

  // =========================================================================
  // 5. Parent-Teacher Meetings & Grade Appeals
  // =========================================================================
  public getPtMeetings(): ParentTeacherMeeting[] {
    return [...(this.db.ptMeetings || [])].sort((a, b) =>
      (b.meetingDate || '').localeCompare(a.meetingDate || '')
    );
  }

  public savePtMeeting(
    payload: Omit<ParentTeacherMeeting, 'id' | 'createdAt'> & { id?: string },
    actorName = 'Admin'
  ): ParentTeacherMeeting {
    if (!Array.isArray(this.db.ptMeetings)) this.db.ptMeetings = [];
    const existingIdx = payload.id
      ? this.db.ptMeetings.findIndex((m) => m.id === payload.id)
      : -1;
    const item: ParentTeacherMeeting = {
      id: payload.id || `ptm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studentId: payload.studentId.slice(0, 128),
      studentName: payload.studentName.slice(0, 256),
      className: payload.className.slice(0, 128),
      parentName: payload.parentName.trim().slice(0, 256),
      teacherId: payload.teacherId ? payload.teacherId.slice(0, 128) : undefined,
      teacherName: payload.teacherName.trim().slice(0, 256),
      meetingDate: payload.meetingDate.slice(0, 32),
      meetingTime: (payload.meetingTime || '09:00').slice(0, 32),
      topic: payload.topic.trim().slice(0, 256),
      summaryNotes: payload.summaryNotes ? payload.summaryNotes.trim().slice(0, 1024) : undefined,
      actionItems: payload.actionItems ? payload.actionItems.trim().slice(0, 512) : undefined,
      status: payload.status,
      createdBy: (payload.createdBy || actorName).slice(0, 128),
      createdAt:
        existingIdx >= 0
          ? this.db.ptMeetings[existingIdx].createdAt
          : new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      this.db.ptMeetings[existingIdx] = item;
    } else {
      this.db.ptMeetings.unshift(item);
    }
    syncPtMeetingToCloud(item).catch(() => {});
    this.logAudit(
      actorName,
      'admin',
      'កំណត់ត្រាជំនួបគ្រូ-អាណាព្យាបាល',
      `${item.studentName} (${item.meetingDate})`
    );
    this.saveDatabase(this.db);
    return item;
  }

  public updatePtMeeting(
    id: string,
    patch: { status: MeetingStatus; summaryNotes?: string; actionItems?: string },
    actorName = 'Admin'
  ): boolean {
    if (!Array.isArray(this.db.ptMeetings)) return false;
    const idx = this.db.ptMeetings.findIndex((m) => m.id === id);
    if (idx === -1) return false;
    const updated: ParentTeacherMeeting = {
      ...this.db.ptMeetings[idx],
      status: patch.status,
      summaryNotes:
        patch.summaryNotes !== undefined
          ? patch.summaryNotes.trim().slice(0, 1024)
          : this.db.ptMeetings[idx].summaryNotes,
      actionItems:
        patch.actionItems !== undefined
          ? patch.actionItems.trim().slice(0, 512)
          : this.db.ptMeetings[idx].actionItems,
    };
    this.db.ptMeetings[idx] = updated;
    syncPtMeetingToCloud(updated).catch(() => {});
    this.logAudit(actorName, 'admin', 'កែសម្រួលជំនួបអាណាព្យាបាល', `${updated.studentName} -> ${patch.status}`);
    this.saveDatabase(this.db);
    return true;
  }

  public deletePtMeeting(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.ptMeetings)) return false;
    const target = this.db.ptMeetings.find((m) => m.id === id);
    if (!target) return false;
    this.db.ptMeetings = this.db.ptMeetings.filter((m) => m.id !== id);
    this.markDeleted([id]);
    removePtMeetingFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបការណាត់ជួបអាណាព្យាបាល', target.studentName);
    this.saveDatabase(this.db);
    return true;
  }

  public getGradeAppeals(): GradeAppealRequest[] {
    return [...(this.db.gradeAppeals || [])].sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
  }

  public submitGradeAppeal(
    payload: Omit<GradeAppealRequest, 'id' | 'status' | 'createdAt'>,
    actorName = 'Student/Parent'
  ): GradeAppealRequest {
    if (!Array.isArray(this.db.gradeAppeals)) this.db.gradeAppeals = [];
    const item: GradeAppealRequest = {
      id: `gap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studentId: payload.studentId.slice(0, 128),
      studentCode: payload.studentCode.slice(0, 64),
      studentName: payload.studentName.slice(0, 256),
      className: payload.className.slice(0, 128),
      examId: payload.examId.slice(0, 128),
      examTitle: payload.examTitle.slice(0, 256),
      subjectId: payload.subjectId.slice(0, 128),
      subjectName: payload.subjectName.slice(0, 256),
      currentScore: Math.max(0, Math.min(200, Number(payload.currentScore) || 0)),
      expectedScore:
        payload.expectedScore !== undefined && !Number.isNaN(Number(payload.expectedScore))
          ? Math.max(0, Math.min(200, Number(payload.expectedScore)))
          : undefined,
      reason: payload.reason.trim().slice(0, 512),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.db.gradeAppeals.unshift(item);
    syncGradeAppealToCloud(item).catch(() => {});
    this.logAudit(
      actorName,
      'admin',
      'ស្នើសុំពិនិត្យពិន្ទុឡើងវិញ',
      `${item.studentName} - ${item.subjectName} (${item.examTitle})`
    );
    this.saveDatabase(this.db);
    return item;
  }

  public reviewGradeAppeal(
    id: string,
    status: GradeAppealStatus,
    reviewNote: string,
    actorName = 'Admin',
    updatedScore?: number
  ): boolean {
    if (!Array.isArray(this.db.gradeAppeals)) return false;
    const idx = this.db.gradeAppeals.findIndex((g) => g.id === id);
    if (idx === -1) return false;
    const current = this.db.gradeAppeals[idx];
    const updated: GradeAppealRequest = {
      ...current,
      status,
      reviewedBy: actorName.slice(0, 128),
      reviewNote: reviewNote.trim().slice(0, 512),
      reviewedAt: new Date().toISOString(),
    };
    this.db.gradeAppeals[idx] = updated;
    syncGradeAppealToCloud(updated).catch(() => {});

    // If approved with a corrected score, update the matching exam result record cleanly
    if (status === 'approved' && updatedScore !== undefined && !Number.isNaN(Number(updatedScore))) {
      const safeScore = Math.max(0, Math.min(200, Number(updatedScore)));
      const resIdx = (this.db.examResults || []).findIndex(
        (r) => r.examId === current.examId && r.studentId === current.studentId
      );
      if (resIdx !== -1) {
        const res = this.db.examResults[resIdx];
        const nextScores = { ...(res.scores || {}), [current.subjectId]: safeScore };
        const vals = Object.values(nextScores).map((v) => Number(v) || 0);
        const totalScore = vals.reduce((a, b) => a + b, 0);
        const average = vals.length > 0 ? Number((totalScore / vals.length).toFixed(2)) : res.average;
        const updatedResult: ExamResult = {
          ...res,
          scores: nextScores,
          totalScore,
          average,
        };
        this.db.examResults[resIdx] = updatedResult;
        syncExamResultToCloud(updatedResult).catch(() => {});
      }
    }

    this.logAudit(
      actorName,
      'admin',
      'ពិនិត្យសំណើតវ៉ាពិន្ទុ',
      `${updated.studentName} (${updated.subjectName}) -> ${status}`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public deleteGradeAppeal(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.gradeAppeals)) return false;
    const target = this.db.gradeAppeals.find((g) => g.id === id);
    if (!target) return false;
    this.db.gradeAppeals = this.db.gradeAppeals.filter((g) => g.id !== id);
    this.markDeleted([id]);
    removeGradeAppealFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបសំណើពិនិត្យពិន្ទុ', target.studentName);
    this.saveDatabase(this.db);
    return true;
  }

  // =========================================================================
  // 6. Extracurricular Clubs, STEM/Olympiad & Achievements
  // =========================================================================
  public getClubs(): SchoolClub[] {
    return [...(this.db.clubs || [])].sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
  }

  public saveClub(
    payload: Omit<SchoolClub, 'id' | 'createdAt'> & { id?: string },
    actorName = 'Admin'
  ): SchoolClub {
    if (!Array.isArray(this.db.clubs)) this.db.clubs = [];
    const existingIdx = payload.id
      ? this.db.clubs.findIndex((c) => c.id === payload.id)
      : -1;
    const item: SchoolClub = {
      id: payload.id || `clb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: payload.name.trim().slice(0, 256),
      category: payload.category,
      advisorTeacherId: payload.advisorTeacherId ? payload.advisorTeacherId.slice(0, 128) : undefined,
      advisorTeacherName: payload.advisorTeacherName.trim().slice(0, 256),
      scheduleText: payload.scheduleText.trim().slice(0, 256),
      roomOrLocation: payload.roomOrLocation ? payload.roomOrLocation.trim().slice(0, 128) : undefined,
      description: payload.description ? payload.description.trim().slice(0, 512) : undefined,
      memberStudentIds: Array.from(new Set(payload.memberStudentIds || [])).slice(0, 200),
      createdAt:
        existingIdx >= 0
          ? this.db.clubs[existingIdx].createdAt
          : new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      this.db.clubs[existingIdx] = item;
    } else {
      this.db.clubs.unshift(item);
    }
    syncClubToCloud(item).catch(() => {});
    this.logAudit(actorName, 'admin', 'គ្រប់គ្រងក្លឹបសិក្សា/សិស្សពូកែ', item.name);
    this.saveDatabase(this.db);
    return item;
  }

  public toggleClubMember(clubId: string, studentId: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.clubs)) return false;
    const idx = this.db.clubs.findIndex((c) => c.id === clubId);
    if (idx === -1) return false;
    const club = this.db.clubs[idx];
    const exists = club.memberStudentIds.includes(studentId);
    const nextMembers = exists
      ? club.memberStudentIds.filter((id) => id !== studentId)
      : [...club.memberStudentIds, studentId].slice(0, 200);
    const updated: SchoolClub = {
      ...club,
      memberStudentIds: nextMembers,
    };
    this.db.clubs[idx] = updated;
    syncClubToCloud(updated).catch(() => {});
    this.logAudit(
      actorName,
      'admin',
      exists ? 'ដកសមាជិកក្លឹប' : 'បន្ថែមសមាជិកក្លឹប',
      `${club.name} (${studentId})`
    );
    this.saveDatabase(this.db);
    return true;
  }

  public deleteClub(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.clubs)) return false;
    const target = this.db.clubs.find((c) => c.id === id);
    if (!target) return false;
    this.db.clubs = this.db.clubs.filter((c) => c.id !== id);
    this.markDeleted([id]);
    removeClubFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបក្លឹបសិក្សា', target.name);
    this.saveDatabase(this.db);
    return true;
  }

  public getClubAchievements(): ClubAchievement[] {
    return [...(this.db.clubAchievements || [])].sort((a, b) =>
      (b.date || '').localeCompare(a.date || '')
    );
  }

  public saveClubAchievement(
    payload: Omit<ClubAchievement, 'id' | 'createdAt'> & { id?: string },
    actorName = 'Admin'
  ): ClubAchievement {
    if (!Array.isArray(this.db.clubAchievements)) this.db.clubAchievements = [];
    const existingIdx = payload.id
      ? this.db.clubAchievements.findIndex((a) => a.id === payload.id)
      : -1;
    const item: ClubAchievement = {
      id: payload.id || `cla-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clubId: payload.clubId.slice(0, 128),
      clubName: payload.clubName.slice(0, 256),
      studentId: payload.studentId ? payload.studentId.slice(0, 128) : undefined,
      studentName: payload.studentName.trim().slice(0, 256),
      competitionName: payload.competitionName.trim().slice(0, 256),
      level: payload.level,
      awardRank: payload.awardRank.trim().slice(0, 128),
      date: payload.date.slice(0, 32),
      notes: payload.notes ? payload.notes.trim().slice(0, 512) : undefined,
      createdAt:
        existingIdx >= 0
          ? this.db.clubAchievements[existingIdx].createdAt
          : new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      this.db.clubAchievements[existingIdx] = item;
    } else {
      this.db.clubAchievements.unshift(item);
    }
    syncClubAchievementToCloud(item).catch(() => {});
    this.logAudit(
      actorName,
      'admin',
      'កត់ត្រាស្នាដៃ/មេដាយសិស្សពូកែ',
      `${item.studentName} - ${item.awardRank} (${item.competitionName})`
    );
    this.saveDatabase(this.db);
    return item;
  }

  public deleteClubAchievement(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.clubAchievements)) return false;
    const target = this.db.clubAchievements.find((a) => a.id === id);
    if (!target) return false;
    this.db.clubAchievements = this.db.clubAchievements.filter((a) => a.id !== id);
    this.markDeleted([id]);
    removeClubAchievementFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបកំណត់ត្រាស្នាដៃ', target.competitionName);
    this.saveDatabase(this.db);
    return true;
  }

  // =========================================================================
  // Feature 1: Smart Gate Check-In/Out Kiosk (ស្កេនកាតសិស្សចេញ-ចូលខ្លោងទ្វារ)
  // =========================================================================
  public getGateLogs(date?: string): GateScanLog[] {
    const list = [...(this.db.gateLogs || [])];
    const filtered = date ? list.filter((g) => g.date === date) : list;
    return filtered.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  public recordGateScan(params: {
    rawCode: string;
    direction: GateScanDirection;
    method: GateScanMethod;
    lateThresholdHHMM?: string;
    cooldownSeconds?: number;
    autoMarkAttendance?: boolean;
    sendTelegram?: boolean;
    actorName?: string;
  }): {
    ok: boolean;
    reason?: string;
    duplicate?: boolean;
    student?: Student;
    classObj?: SchoolClass;
    log?: GateScanLog;
  } {
    const parsedQr = parseVerificationInput(params.rawCode || '');
    const parsedCode = (parsedQr.verifyCode || parsedQr.displayCode || params.rawCode || '')
      .trim()
      .toUpperCase();
    if (!parsedCode) {
      return { ok: false, reason: 'លេខកូដកាតសិស្សទទេ ឬមិនត្រឹមត្រូវ!' };
    }

    const candidatesUpper = new Set<string>([
      parsedCode,
      ...parsedQr.candidates.map((c) => c.trim().toUpperCase()),
    ]);
    if (parsedCode.startsWith('STHS-ID-STU-')) {
      candidatesUpper.add(parsedCode.slice('STHS-ID-STU-'.length));
    }

    const regRec = (this.db.verificationRecords || []).find(
      (v) => v.verifyCode.toUpperCase() === parsedCode && v.docType === 'student_id'
    );
    if (regRec) {
      if (regRec.subjectCode) candidatesUpper.add(regRec.subjectCode.trim().toUpperCase());
      if (regRec.subjectId) candidatesUpper.add(regRec.subjectId.trim().toUpperCase());
    }

    const student = this.db.students.find(
      (s) =>
        !this.isStudentDeleted(s) &&
        (candidatesUpper.has(String(s.studentId || '').trim().toUpperCase()) ||
          candidatesUpper.has(String(s.id || '').trim().toUpperCase()))
    );

    if (!student) {
      return {
        ok: false,
        reason: `រកមិនឃើញព័ត៌មានសិស្សសម្រាប់កូដ "${parsedCode}" ក្នុងបញ្ជីសាលាទេ!`,
      };
    }

    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
      2,
      '0'
    )}:${String(now.getSeconds()).padStart(2, '0')}`;

    const cooldownSec = Math.max(5, params.cooldownSeconds ?? 60);
    const existingLogs = this.db.gateLogs || [];
    const recentSame = existingLogs.find(
      (g) =>
        g.studentId === student.id &&
        g.date === date &&
        g.direction === params.direction &&
        now.getTime() - new Date(g.createdAt).getTime() < cooldownSec * 1000
    );

    const classObj = this.db.classes.find((c) => c.id === student.classId);
    const className = classObj?.name || 'មិនទាន់កំណត់ថ្នាក់';

    if (recentSame) {
      return {
        ok: false,
        duplicate: true,
        student,
        classObj,
        log: recentSame,
        reason: `សិស្ស ${student.khmerName} ទើបតែស្កេនរួចហើយនៅម៉ោង ${recentSame.time} (Cooldown ${cooldownSec} វិនាទី)`,
      };
    }

    let status: GateScanLog['status'] = 'checked_out';
    if (params.direction === 'check_in') {
      const threshold = (params.lateThresholdHHMM || '07:15').trim();
      const [thH, thM] = threshold.split(':').map((n) => parseInt(n, 10) || 0);
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const thMins = thH * 60 + thM;
      status = nowMins > thMins ? 'late' : 'on_time';
    }

    let autoMarkedAttendance = false;
    if (params.direction === 'check_in' && params.autoMarkAttendance !== false) {
      const period = 'វត្តមានពេញមួយថ្ងៃ (Full Day)';
      const periodSlug = this.getPeriodSlug(period);
      const sessionId = toSafeFirestoreId(`sess-${student.classId}-${date}-${periodSlug}`, 'sess');
      if (!this.db.attendanceSessions.some((s) => s.id === sessionId)) {
        this.db.attendanceSessions.push({
          id: sessionId,
          classId: student.classId,
          date,
          period,
          subjectId: 'sbj-khmer',
          recordedBy: params.actorName || 'Gate Kiosk',
          createdAt: now.toISOString(),
        });
      }
      const attId = toSafeFirestoreId(`att-${student.classId}-${date}-${periodSlug}-${student.id}`, 'att');
      const attStatus: AttendanceStatus = status === 'late' ? 'late' : 'present';
      const newAtt: AttendanceRecord = {
        id: attId,
        sessionId,
        studentId: student.id,
        studentName: student.khmerName,
        classId: student.classId,
        date,
        status: attStatus,
        reason: status === 'late' ? `ស្កេនចូលខ្លោងទ្វារយឺត (${time})` : `ស្កេនចូលខ្លោងទ្វារ (${time})`,
        subjectId: 'sbj-khmer',
        recordedBy: 'gate-kiosk',
        recordedByName: params.actorName || 'ស្ថានីយខ្លោងទ្វារ',
        createdAt: now.toISOString(),
      };
      this.db.attendanceRecords = (this.db.attendanceRecords || []).filter((r) => r.id !== attId);
      this.db.attendanceRecords.push(newAtt);
      syncAttendanceRecordToCloud(newAtt).catch(() => {});
      autoMarkedAttendance = true;
    }

    let telegramSent = false;
    if (params.sendTelegram && typeof window !== 'undefined' && this.isBackendAvailable() && this.hasServerAuth()) {
      const actionLabel =
        params.direction === 'check_out'
          ? 'ចេញពីសាលា'
          : status === 'late'
          ? 'មកដល់សាលា (យឺតម៉ោង)'
          : 'មកដល់សាលាទាន់ពេល';
      const msg = `🏫 [ស្ថានីយខ្លោងទ្វារសាលា]\nសិស្ស៖ ${student.khmerName} (${student.studentId})\nថ្នាក់៖ ${className}\nស្ថានភាព៖ ${actionLabel}\nម៉ោង៖ ${time} (${date})`;
      const targetChatId = (this.db.telegramSettings?.chatId || '8069577143').trim();
      window
        .fetch('/api/telegram/send', {
          method: 'POST',
          headers: this.getAuthHeaders(),
          body: JSON.stringify({ chatId: targetChatId, message: msg }),
        })
        .catch(() => {});
      telegramSent = true;
    }

    const log: GateScanLog = {
      id: `gate-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
      studentId: student.id,
      studentCode: student.studentId,
      studentName: student.khmerName,
      classId: student.classId,
      className,
      direction: params.direction,
      date,
      time,
      status,
      method: params.method,
      autoMarkedAttendance,
      telegramSent,
      recordedBy: params.actorName || 'Gate Kiosk',
      createdAt: now.toISOString(),
    };

    if (!Array.isArray(this.db.gateLogs)) this.db.gateLogs = [];
    this.db.gateLogs.unshift(log);
    if (this.db.gateLogs.length > 1000) {
      this.db.gateLogs = this.db.gateLogs.slice(0, 1000);
    }
    syncGateLogToCloud(log).catch(() => {});
    this.saveDatabase(this.db);

    return { ok: true, student, classObj, log };
  }

  public deleteGateLog(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.gateLogs)) return false;
    const target = this.db.gateLogs.find((g) => g.id === id);
    if (!target) return false;
    this.db.gateLogs = this.db.gateLogs.filter((g) => g.id !== id);
    this.markDeleted([id]);
    removeGateLogFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'admin', 'លុបកំណត់ត្រាស្កេនខ្លោងទ្វារ', `${target.studentName} (${target.time})`);
    this.saveDatabase(this.db);
    return true;
  }

  // =========================================================================
  // Feature 4: Digital Exam Bank & Online MCQ Quiz
  // =========================================================================
  public getExamPapers(): ExamPaperItem[] {
    if (!Array.isArray(this.db.examPapers) || this.db.examPapers.length === 0) {
      return INITIAL_EXAM_PAPERS;
    }
    return [...this.db.examPapers].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  public saveExamPaper(
    payload: Omit<ExamPaperItem, 'id' | 'createdAt'> & { id?: string },
    actorName = 'Admin'
  ): ExamPaperItem {
    if (!Array.isArray(this.db.examPapers)) this.db.examPapers = [...INITIAL_EXAM_PAPERS];
    const existingIdx = payload.id ? this.db.examPapers.findIndex((p) => p.id === payload.id) : -1;
    const item: ExamPaperItem = {
      id: payload.id || `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: payload.title.trim().slice(0, 256),
      gradeLevel: payload.gradeLevel.slice(0, 64),
      subjectId: payload.subjectId.slice(0, 64),
      subjectName: payload.subjectName.slice(0, 128),
      category: payload.category,
      academicYear: (payload.academicYear || '២០២៥-២០២៦').slice(0, 64),
      durationMinutes: Math.max(5, Math.min(300, Number(payload.durationMinutes) || 60)),
      totalPoints: Math.max(1, Math.min(500, Number(payload.totalPoints) || 100)),
      contentMarkdown: (payload.contentMarkdown || '').trim().slice(0, 20000),
      answerKey: (payload.answerKey || '').trim().slice(0, 10000),
      folderName: payload.folderName ? payload.folderName.trim().slice(0, 160) : undefined,
      attachments: Array.isArray(payload.attachments) ? payload.attachments.slice(0, 100) : undefined,
      createdBy: payload.createdBy || actorName,
      createdAt:
        existingIdx >= 0 ? this.db.examPapers[existingIdx].createdAt : new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      this.db.examPapers[existingIdx] = item;
    } else {
      this.db.examPapers.unshift(item);
    }
    syncExamPaperToCloud(item).catch(() => {});
    this.logAudit(actorName, 'teacher', 'រក្សាទុកវិញ្ញាសាក្នុងធនាគារ', item.title);
    this.saveDatabase(this.db);
    return item;
  }

  public deleteExamPaper(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.examPapers)) return false;
    const target = this.db.examPapers.find((p) => p.id === id);
    if (!target) return false;
    if (Array.isArray(target.attachments) && this.hasServerAuth() && this.isBackendAvailable()) {
      for (const att of target.attachments) {
        if (att.storedName) {
          window
            .fetch(`/api/exam-files/${encodeURIComponent(att.storedName)}`, {
              method: 'DELETE',
              headers: this.getAuthHeaders(false),
            })
            .catch(() => {});
        }
      }
    }
    this.db.examPapers = this.db.examPapers.filter((p) => p.id !== id);
    this.markDeleted([id]);
    removeExamPaperFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'teacher', 'លុបវិញ្ញាសា', target.title);
    this.saveDatabase(this.db);
    return true;
  }

  public getOnlineQuizzes(): OnlineQuiz[] {
    if (!Array.isArray(this.db.quizzes) || this.db.quizzes.length === 0) {
      return INITIAL_ONLINE_QUIZZES;
    }
    return [...this.db.quizzes].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  public saveOnlineQuiz(
    payload: Omit<OnlineQuiz, 'id' | 'createdAt'> & { id?: string },
    actorName = 'Teacher'
  ): OnlineQuiz {
    if (!Array.isArray(this.db.quizzes)) this.db.quizzes = [...INITIAL_ONLINE_QUIZZES];
    const existingIdx = payload.id ? this.db.quizzes.findIndex((q) => q.id === payload.id) : -1;
    const item: OnlineQuiz = {
      id: payload.id || `qz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: payload.title.trim().slice(0, 256),
      gradeLevel: payload.gradeLevel.slice(0, 64),
      subjectId: payload.subjectId.slice(0, 64),
      subjectName: payload.subjectName.slice(0, 128),
      category: payload.category,
      durationMinutes: Math.max(1, Math.min(180, Number(payload.durationMinutes) || 15)),
      questions: payload.questions.slice(0, 100),
      isPublished: Boolean(payload.isPublished),
      createdBy: payload.createdBy || actorName,
      createdAt:
        existingIdx >= 0 ? this.db.quizzes[existingIdx].createdAt : new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      this.db.quizzes[existingIdx] = item;
    } else {
      this.db.quizzes.unshift(item);
    }
    syncQuizToCloud(item).catch(() => {});
    this.logAudit(actorName, 'teacher', 'រក្សាទុកតេស្តសាកល្បងអនឡាញ', item.title);
    this.saveDatabase(this.db);
    return item;
  }

  public deleteOnlineQuiz(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.db.quizzes)) return false;
    const target = this.db.quizzes.find((q) => q.id === id);
    if (!target) return false;
    this.db.quizzes = this.db.quizzes.filter((q) => q.id !== id);
    this.markDeleted([id]);
    removeQuizFromCloud(id).catch(() => {});
    this.logAudit(actorName, 'teacher', 'លុបតេស្តសាកល្បងអនឡាញ', target.title);
    this.saveDatabase(this.db);
    return true;
  }

  public getQuizAttempts(quizId?: string, studentId?: string): QuizAttempt[] {
    let list = [...(this.db.quizAttempts || [])];
    if (quizId) list = list.filter((a) => a.quizId === quizId);
    if (studentId) list = list.filter((a) => a.studentId === studentId);
    return list.sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
  }

  public submitQuizAttempt(params: {
    quiz: OnlineQuiz;
    studentId: string;
    studentName: string;
    className: string;
    answers: number[];
    durationSeconds: number;
  }): QuizAttempt {
    const total = Math.max(1, params.quiz.questions.length);
    let score = 0;
    params.quiz.questions.forEach((q, idx) => {
      if (params.answers[idx] === q.correctIndex) {
        score += 1;
      }
    });
    const percentage = Math.round((score / total) * 100);
    const attempt: QuizAttempt = {
      id: `qza-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      quizId: params.quiz.id,
      quizTitle: params.quiz.title,
      studentId: params.studentId,
      studentName: params.studentName,
      className: params.className,
      score,
      totalQuestions: total,
      percentage,
      answers: params.answers,
      durationSeconds: Math.max(0, Math.round(params.durationSeconds || 0)),
      submittedAt: new Date().toISOString(),
    };
    if (!Array.isArray(this.db.quizAttempts)) this.db.quizAttempts = [];
    this.db.quizAttempts.unshift(attempt);
    syncQuizAttemptToCloud(attempt).catch(() => {});
    this.saveDatabase(this.db);
    return attempt;
  }
}

export const storage = new StorageService();
