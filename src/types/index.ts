/**
 * Samdech Techo Hun Sen Stung Trang High School Management System Types
 * ប្រព័ន្ធគ្រប់គ្រងសាលារៀន វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
 */

export type UserRole = 'admin' | 'director' | 'teacher' | 'student' | 'parent';

export interface User {
  id: string;
  username: string;
  password?: string;
  name: string;
  role: UserRole;
  email: string;
  phone?: string;
  avatar?: string;
  status?: 'active' | 'inactive';
  associatedId?: string; // teacherId, studentId, or parentId
  assignedClassIds?: string[]; // Granular class scope for teachers
  assignedSubjectIds?: string[]; // Granular subject scope for teachers
  createdAt?: string;
}

export type Gender = 'ប្រុស' | 'ស្រី';

export type StudentStatus = 'កំពុងសិក្សា' | 'ផ្អាកការសិក្សា' | 'បោះបង់' | 'បញ្ចប់ការសិក្សា';

export interface Student {
  id: string;
  studentId: string; // e.g., 'STU-0701'
  photo: string;
  khmerName: string;
  latinName: string;
  gender: Gender;
  dob: string; // YYYY-MM-DD
  pob: string; // Place of birth
  address: string; // Current address
  phone: string;
  parentName: string;
  parentPhone: string;
  parentRelationship: string; // ឪពុក, ម្ដាយ, អាណាព្យាបាល
  classId: string;
  status: StudentStatus;
  enrollmentYear: string;
}

export type TeacherStatus = 'កំពុងបង្រៀន' | 'សម្រាកព្យាបាល' | 'ផ្ទេរចេញ' | 'ចូលនិវត្តន៍';

export interface Teacher {
  id: string;
  teacherId: string; // e.g., 'TCH-001'
  photo: string;
  name: string;
  gender: Gender;
  dob: string;
  phone: string;
  email: string;
  address: string;
  subjects: string[]; // Subject IDs or names
  assignedClassId?: string; // Homeroom class
  assignedClassIds?: string[]; // Teaching classes scope
  joinDate: string;
  status: TeacherStatus;
  degree: string;
}

export type EducationLevelType = 'kindergarten' | 'primary' | 'secondary' | 'high_school' | 'university';

export interface EducationLevel {
  id: string;
  nameKm: string;
  nameEn: string;
  type: EducationLevelType;
  gradeLevels: string[]; // e.g. ['ថ្នាក់ទី៧', 'ថ្នាក់ទី៨', 'ថ្នាក់ទី៩']
}

export interface SchoolClass {
  id: string;
  name: string; // e.g., 'ថ្នាក់ទី ៧ ក'
  gradeLevel: string; // 'ថ្នាក់ទី ៧'
  educationLevel: EducationLevelType;
  academicYearId: string;
  homeroomTeacherId?: string;
  homeroomTeacherName?: string;
  roomNumber: string;
  maxCapacity: number;
  currentStudentCount?: number;
}

export interface Subject {
  id: string;
  code: string; // e.g., 'KHM-07'
  nameKm: string;
  nameEn: string;
  gradeLevel: string;
  hoursPerWeek: number;
  teacherId?: string;
  teacherName?: string;
}

export type AttendanceStatus = 
  | 'present'               // មានវត្តមាន
  | 'absent_permission'     // អវត្តមានមានច្បាប់
  | 'absent_no_permission'  // អវត្តមានឥតច្បាប់
  | 'late'                  // មកយឺត
  | 'early_leave';          // ចេញមុនម៉ោង

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  studentName?: string;
  classId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  reason?: string;
  subjectId?: string;
  recordedBy: string;
  recordedByName?: string;
  createdAt: string;
}

export interface AttendanceSession {
  id: string;
  classId: string;
  date: string;
  period: string; // 'ព្រឹក ម៉ោងទី ១', 'ព្រឹក ម៉ោងទី ២', 'ពេញមួយថ្ងៃ'
  subjectId?: string;
  recordedBy: string;
  createdAt: string;
}

export interface TimetableSlot {
  id: string;
  classId: string;
  dayOfWeek: 'ច័ន្ទ' | 'អង្គារ' | 'ពុធ' | 'ព្រហស្បតិ៍' | 'សុក្រ' | 'សៅរ៍';
  period: number; // 1 to 6
  startTime: string; // e.g. '07:00'
  endTime: string;   // e.g. '07:50'
  subjectId: string;
  subjectName?: string;
  teacherId: string;
  teacherName?: string;
  room: string;
}

export type ExamType = 'monthly' | 'semester' | 'annual';

export interface Exam {
  id: string;
  title: string; // e.g. 'ការប្រឡងប្រចាំខែ តុលា', 'ការប្រឡងឆមាសទី ១'
  type: ExamType;
  academicYearId: string;
  semester: string; // 'ឆមាសទី ១' or 'ឆមាសទី ២'
  month?: string;
  date: string;
  maxScorePerSubject: number;
  subjectMaxScores?: Record<string, number>; // Per-subject max score (subjectId -> maxScore <= 150)
  subjectIds?: string[];
}

export interface ExamResult {
  id: string;
  examId: string;
  studentId: string;
  studentName?: string;
  classId: string;
  scores: Record<string, number>; // subjectId -> score
  totalScore: number;
  average: number;
  rank: number;
  gradeLetter: string; // 'ល្អប្រសើរ (A)', 'ល្អណាស់ (B)', 'ល្អ (C)', 'មធ្យម (D)', 'ខ្សោយ (F)'
  remarks?: string;
}

export interface AcademicYear {
  id: string;
  name: string; // e.g. '២០២៥-២០២៦'
  startDate: string;
  endDate: string;
  currentSemester: string; // 'ឆមាសទី ១' or 'ឆមាសទី ២'
  isCurrent: boolean;
}

export interface NotificationItem {
  id: string;
  type: 'telegram' | 'sms' | 'system';
  recipientName: string;
  recipientPhone: string;
  studentName: string;
  title: string;
  message: string;
  status: 'sent' | 'pending' | 'failed' | 'read';
  sentAt: string;
}

export interface AuditLogItem {
  id: string;
  userName: string;
  role: string;
  action: string;
  details: string;
  timestamp: string;
}

export interface BannerSlide {
  id: string;
  badge: string;
  location?: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  videoUrl?: string;
  mediaType?: 'image' | 'video';
  videoLayout?: 'background' | 'split'; // 'background' = full background video, 'split' = featured video player on right
  videoOpacity?: number; // 15 to 100
  isVideoMuted?: boolean;
  gradient: string; // e.g., 'from-blue-950 via-indigo-900 to-blue-900'
  primaryButtonText?: string;
  primaryButtonAction?: string; // Tab to navigate to
  secondaryButtonText?: string;
  secondaryButtonAction?: string;
  isActive: boolean;
  order: number;
}

export type BehaviorType = 'merit' | 'discipline';

export interface StudentBehaviorRecord {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  type: BehaviorType;
  category: string;
  title: string;
  description: string;
  points: number;
  actionTaken?: string;
  recordedBy: string;
  date: string;
  telegramSent?: boolean;
}

export type PromotionActionType =
  | 'promoted'
  | 'retained'
  | 'graduated'
  | 'transferred_out'
  | 'transferred_in';

export interface EnrollmentHistory {
  id: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  academicYearId: string;
  academicYearName: string;
  fromClassId: string;
  fromClassName: string;
  toClassId: string;
  toClassName: string;
  action: PromotionActionType;
  date: string;
  averageScore?: number;
  destinationSchool?: string;
  remarks?: string;
  recordedBy: string;
}

export interface YearEndRolloverSnapshot {
  id: string;
  sourceYearId: string;
  sourceYearName: string;
  targetYearId: string;
  targetYearName: string;
  passThresholdPct: number;
  totalProcessed: number;
  promotedCount: number;
  retainedCount: number;
  graduatedCount: number;
  totalAttendanceRecords: number;
  totalExamResults: number;
  switchedToTargetYear: boolean;
  autoCreatedClassesCount: number;
  createdAt: string;
  createdBy: string;
  notes?: string;
}

export interface TimetableConflictItem {
  id: string;
  type: 'teacher' | 'room';
  dayOfWeek: 'ច័ន្ទ' | 'អង្គារ' | 'ពុធ' | 'ព្រហស្បតិ៍' | 'សុក្រ' | 'សៅរ៍';
  period: number;
  entityId: string;
  entityLabel: string;
  slots: TimetableSlot[];
}

export type TeacherAttendanceStatus =
  | 'present'
  | 'late'
  | 'absent_permission'
  | 'absent_no_permission'
  | 'mission';

export interface TeacherAttendanceRecord {
  id: string;
  teacherId: string;
  teacherName: string;
  date: string; // YYYY-MM-DD
  session: 'ព្រឹក' | 'រសៀល' | 'ពេញមួយថ្ងៃ';
  status: TeacherAttendanceStatus;
  hoursTaught: number;
  substituteTeacherId?: string;
  substituteTeacherName?: string;
  classId?: string;
  className?: string;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export type HolidayType = 'national' | 'school' | 'exam_break';

export interface SchoolHoliday {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  type: HolidayType;
  description?: string;
}

export type LeaveRequestStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequest {
  id: string;
  requesterType: 'student' | 'teacher';
  requesterId: string;
  requesterName: string;
  classOrDept: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: LeaveRequestStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
}

export type LibraryItemCategory =
  | 'textbook'
  | 'reference'
  | 'literature'
  | 'science'
  | 'equipment';

export interface LibraryBook {
  id: string;
  code: string;
  title: string;
  author: string;
  category: LibraryItemCategory;
  gradeLevel?: string;
  totalCopies: number;
  availableCopies: number;
  shelfLocation?: string;
}

export type BorrowStatus = 'borrowed' | 'returned' | 'overdue' | 'lost';

export interface BorrowRecord {
  id: string;
  bookId: string;
  bookTitle: string;
  borrowerType: 'student' | 'teacher';
  borrowerId: string;
  borrowerName: string;
  className?: string;
  borrowDate: string;
  dueDate: string;
  returnDate?: string;
  quantity: number;
  status: BorrowStatus;
  notes?: string;
}

export interface ExamRoomSeat {
  seatNumber: number;
  seatLabel: string;
  studentId: string;
  studentCode: string;
  khmerName: string;
  gender: Gender;
  className: string;
}

export interface ExamRoomPlan {
  id: string;
  examId: string;
  examTitle: string;
  roomName: string;
  gradeLevel: string;
  seatsPerRoom: number;
  proctorNames: string[];
  examDate: string;
  seats: ExamRoomSeat[];
  createdAt: string;
}

export type VerificationDocType =
  | 'student_id'
  | 'teacher_id'
  | 'study_certificate'
  | 'transfer_certificate'
  | 'honor_certificate';

export type VerificationStatus = 'valid' | 'revoked';

export interface VerificationRecord {
  id: string;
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
  issuedDate: string;
  issuedBy?: string;
  signature?: string;
  status: VerificationStatus;
  createdAt: string;
  revokedAt?: string;
  revokedBy?: string;
}

// 1. School Noticeboard & Announcements
export type AnnouncementCategory = 'general' | 'exam' | 'meeting' | 'event' | 'urgent';
export type AnnouncementAudience = 'all' | 'teachers' | 'students_parents';

export interface Announcement {
  id: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  audience: AnnouncementAudience;
  isPinned: boolean;
  publishDate: string; // YYYY-MM-DD
  expiryDate?: string;
  authorId: string;
  authorName: string;
  sentToTelegram?: boolean;
  createdAt: string;
}

// 4. Scholarships & Student Support
export type ScholarshipType =
  | 'moeys_poor'
  | 'donor_cash'
  | 'bicycle_kit'
  | 'uniform_books'
  | 'excellence_grant';

export type ScholarshipStatus = 'active' | 'disbursed' | 'completed' | 'suspended';

export interface ScholarshipRecord {
  id: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  className: string;
  academicYear: string;
  scholarshipType: ScholarshipType;
  donorName: string;
  aidDetails: string;
  amountRiel?: number;
  disbursedDate: string;
  status: ScholarshipStatus;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

// 5. Parent-Teacher Meetings & Grade Appeals
export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled';

export interface ParentTeacherMeeting {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  parentName: string;
  teacherId?: string;
  teacherName: string;
  meetingDate: string; // YYYY-MM-DD
  meetingTime: string;
  topic: string;
  summaryNotes?: string;
  actionItems?: string;
  status: MeetingStatus;
  createdBy: string;
  createdAt: string;
}

export type GradeAppealStatus = 'pending' | 'under_review' | 'approved' | 'rejected';

export interface GradeAppealRequest {
  id: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  className: string;
  examId: string;
  examTitle: string;
  subjectId: string;
  subjectName: string;
  currentScore: number;
  expectedScore?: number;
  reason: string;
  status: GradeAppealStatus;
  reviewedBy?: string;
  reviewNote?: string;
  reviewedAt?: string;
  createdAt: string;
}

// 6. Extracurricular Clubs, STEM/Olympiad & Achievements
export type ClubCategory =
  | 'stem_olympiad'
  | 'khmer_literature'
  | 'sports'
  | 'arts_culture'
  | 'youth_volunteer';

export interface SchoolClub {
  id: string;
  name: string;
  category: ClubCategory;
  advisorTeacherId?: string;
  advisorTeacherName: string;
  scheduleText: string;
  roomOrLocation?: string;
  description?: string;
  memberStudentIds: string[];
  createdAt: string;
}

export type CompetitionLevel = 'school' | 'district' | 'province' | 'national';

export interface ClubAchievement {
  id: string;
  clubId: string;
  clubName: string;
  studentId?: string;
  studentName: string;
  competitionName: string;
  level: CompetitionLevel;
  awardRank: string;
  date: string;
  notes?: string;
  createdAt: string;
}

// Feature 1: Smart Gate Check-In/Out Kiosk
export type GateScanDirection = 'check_in' | 'check_out';
export type GateScanStatus = 'on_time' | 'late' | 'checked_out';
export type GateScanMethod = 'qr_camera' | 'barcode_manual';

export interface GateScanLog {
  id: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  classId: string;
  className: string;
  direction: GateScanDirection;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM:SS
  status: GateScanStatus;
  method: GateScanMethod;
  autoMarkedAttendance: boolean;
  telegramSent: boolean;
  recordedBy: string;
  createdAt: string;
}

// Feature 4: Digital Exam Bank & Online MCQ Quiz
export type ExamPaperCategory = 'bacii' | 'diploma_9' | 'semester' | 'monthly' | 'practice';

export interface ExamAttachmentFile {
  id: string;
  name: string;
  relativePath?: string;
  mimeType: string;
  sizeBytes: number;
  fileUrl: string;
  storedName?: string;
  uploadedAt: string;
}

export interface ExamPaperItem {
  id: string;
  title: string;
  gradeLevel: string;
  subjectId: string;
  subjectName: string;
  category: ExamPaperCategory;
  academicYear: string;
  durationMinutes: number;
  totalPoints: number;
  contentMarkdown: string;
  answerKey: string;
  folderName?: string;
  attachments?: ExamAttachmentFile[];
  createdBy: string;
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number; // 0..3
  explanation?: string;
}

export interface OnlineQuiz {
  id: string;
  title: string;
  gradeLevel: string;
  subjectId: string;
  subjectName: string;
  category: ExamPaperCategory;
  durationMinutes: number;
  questions: QuizQuestion[];
  isPublished: boolean;
  createdBy: string;
  createdAt: string;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  studentId: string;
  studentName: string;
  className: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  answers: number[];
  durationSeconds: number;
  submittedAt: string;
}

