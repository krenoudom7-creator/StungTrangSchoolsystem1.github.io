import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  Student,
  Teacher,
  SchoolClass,
  AttendanceRecord,
  ExamResult,
  User,
  EnrollmentHistory,
  TeacherAttendanceRecord,
  SchoolHoliday,
  LeaveRequest,
  LibraryBook,
  BorrowRecord,
  ExamRoomPlan,
  VerificationRecord,
  Announcement,
  ScholarshipRecord,
  ParentTeacherMeeting,
  GradeAppealRequest,
  SchoolClub,
  ClubAchievement,
  GateScanLog,
  ExamPaperItem,
  OnlineQuiz,
  QuizAttempt,
} from '../types/index.ts';

// Isolated Firestore collections for Samdech Techo Hun Sen Stung Trang Primary & High School
// បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់ — completely separate from Toul Sambour & any other school
export const FIRESTORE_COLLECTIONS = {
  STUDENTS: 'stungtrang_pshs_students',
  TEACHERS: 'stungtrang_pshs_teachers',
  CLASSES: 'stungtrang_pshs_classes',
  ATTENDANCE: 'stungtrang_pshs_attendanceRecords',
  EXAM_RESULTS: 'stungtrang_pshs_examResults',
  USERS: 'stungtrang_pshs_users',
  ENROLLMENT_HISTORY: 'stungtrang_pshs_enrollmentHistory',
  TEACHER_ATTENDANCE: 'stungtrang_pshs_teacherAttendance',
  HOLIDAYS: 'stungtrang_pshs_holidays',
  LEAVE_REQUESTS: 'stungtrang_pshs_leaveRequests',
  LIBRARY_BOOKS: 'stungtrang_pshs_libraryBooks',
  BORROW_RECORDS: 'stungtrang_pshs_borrowRecords',
  EXAM_ROOMS: 'stungtrang_pshs_examRooms',
  VERIFICATIONS: 'stungtrang_pshs_verifications',
  ANNOUNCEMENTS: 'stungtrang_pshs_announcements',
  SCHOLARSHIPS: 'stungtrang_pshs_scholarships',
  PT_MEETINGS: 'stungtrang_pshs_ptMeetings',
  GRADE_APPEALS: 'stungtrang_pshs_gradeAppeals',
  CLUBS: 'stungtrang_pshs_clubs',
  CLUB_ACHIEVEMENTS: 'stungtrang_pshs_clubAchievements',
  GATE_LOGS: 'stungtrang_pshs_gateLogs',
  EXAM_PAPERS: 'stungtrang_pshs_examPapers',
  QUIZZES: 'stungtrang_pshs_quizzes',
  QUIZ_ATTEMPTS: 'stungtrang_pshs_quizAttempts',
} as const;

type SyncCallback = {
  onStudentsChange?: (students: Student[]) => void;
  onTeachersChange?: (teachers: Teacher[]) => void;
  onClassesChange?: (classes: SchoolClass[]) => void;
  onAttendanceChange?: (records: AttendanceRecord[]) => void;
  onExamResultsChange?: (results: ExamResult[]) => void;
  onUsersChange?: (users: User[]) => void;
  onEnrollmentHistoryChange?: (items: EnrollmentHistory[]) => void;
  onTeacherAttendanceChange?: (items: TeacherAttendanceRecord[]) => void;
  onHolidaysChange?: (items: SchoolHoliday[]) => void;
  onLeaveRequestsChange?: (items: LeaveRequest[]) => void;
  onLibraryBooksChange?: (items: LibraryBook[]) => void;
  onBorrowRecordsChange?: (items: BorrowRecord[]) => void;
  onExamRoomsChange?: (items: ExamRoomPlan[]) => void;
  onVerificationsChange?: (items: VerificationRecord[]) => void;
  onAnnouncementsChange?: (items: Announcement[]) => void;
  onScholarshipsChange?: (items: ScholarshipRecord[]) => void;
  onPtMeetingsChange?: (items: ParentTeacherMeeting[]) => void;
  onGradeAppealsChange?: (items: GradeAppealRequest[]) => void;
  onClubsChange?: (items: SchoolClub[]) => void;
  onClubAchievementsChange?: (items: ClubAchievement[]) => void;
  onGateLogsChange?: (items: GateScanLog[]) => void;
  onExamPapersChange?: (items: ExamPaperItem[]) => void;
  onQuizzesChange?: (items: OnlineQuiz[]) => void;
  onQuizAttemptsChange?: (items: QuizAttempt[]) => void;
};

let unsubscribers: Unsubscribe[] = [];

/**
 * Start Real-Time Firestore Synchronization
 */
export function startFirestoreSync(callbacks: SyncCallback): () => void {
  // Clear any existing subscriptions
  stopFirestoreSync();

  try {
    // 1. Sync Students Collection
    const studentsUnsub = onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.STUDENTS),
      (snapshot) => {
        const remoteStudents: Student[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Student;
          remoteStudents.push({
            ...data,
            id: data.id || docSnap.id,
          });
        });
        callbacks.onStudentsChange?.(remoteStudents);
      },
      (error) => {
        console.warn('Students sync warning (continuing with local cache):', error.message);
      }
    );
    unsubscribers.push(studentsUnsub);

    // 2. Sync Teachers Collection
    const teachersUnsub = onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.TEACHERS),
      (snapshot) => {
        const remoteTeachers: Teacher[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Teacher;
          remoteTeachers.push({
            ...data,
            id: data.id || docSnap.id,
          });
        });
        callbacks.onTeachersChange?.(remoteTeachers);
      },
      (error) => {
        console.warn('Teachers sync warning (continuing with local cache):', error.message);
      }
    );
    unsubscribers.push(teachersUnsub);

    // 3. Sync Classes Collection
    const classesUnsub = onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.CLASSES),
      (snapshot) => {
        const remoteClasses: SchoolClass[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as SchoolClass;
          remoteClasses.push({
            ...data,
            id: data.id || docSnap.id,
          });
        });
        callbacks.onClassesChange?.(remoteClasses);
      },
      (error) => {
        console.warn('Classes sync warning (continuing with local cache):', error.message);
      }
    );
    unsubscribers.push(classesUnsub);

    // 4. Sync Attendance Records
    const attendanceUnsub = onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.ATTENDANCE),
      (snapshot) => {
        const records: AttendanceRecord[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as AttendanceRecord;
          records.push({
            ...data,
            id: data.id || docSnap.id,
          });
        });
        callbacks.onAttendanceChange?.(records);
      },
      (error) => {
        console.warn('Attendance sync warning (continuing with local cache):', error.message);
      }
    );
    unsubscribers.push(attendanceUnsub);

    // 5. Sync Exam Results
    const examResultsUnsub = onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.EXAM_RESULTS),
      (snapshot) => {
        const results: ExamResult[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as ExamResult;
          results.push({
            ...data,
            id: data.id || docSnap.id,
          });
        });
        callbacks.onExamResultsChange?.(results);
      },
      (error) => {
        console.warn('Exam results sync warning (continuing with local cache):', error.message);
      }
    );
    unsubscribers.push(examResultsUnsub);

    // 6. Sync Users
    const usersUnsub = onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.USERS),
      (snapshot) => {
        const users: User[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as User;
          users.push({
            ...data,
            id: data.id || docSnap.id,
          });
        });
        callbacks.onUsersChange?.(users);
      },
      (error) => {
        console.warn('Users sync warning (continuing with local cache):', error.message);
      }
    );
    unsubscribers.push(usersUnsub);

    const registerGenericListener = <T extends { id: string }>(
      collectionName: string,
      cb?: (items: T[]) => void
    ) => {
      if (!cb) return;
      const unsub = onSnapshot(
        collection(db, collectionName),
        (snapshot) => {
          const items: T[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as T;
            items.push({ ...data, id: data.id || docSnap.id });
          });
          cb(items);
        },
        (error) => {
          console.warn(`${collectionName} sync warning (continuing with local cache):`, error.message);
        }
      );
      unsubscribers.push(unsub);
    };

    registerGenericListener<EnrollmentHistory>(
      FIRESTORE_COLLECTIONS.ENROLLMENT_HISTORY,
      callbacks.onEnrollmentHistoryChange
    );
    registerGenericListener<TeacherAttendanceRecord>(
      FIRESTORE_COLLECTIONS.TEACHER_ATTENDANCE,
      callbacks.onTeacherAttendanceChange
    );
    registerGenericListener<SchoolHoliday>(
      FIRESTORE_COLLECTIONS.HOLIDAYS,
      callbacks.onHolidaysChange
    );
    registerGenericListener<LeaveRequest>(
      FIRESTORE_COLLECTIONS.LEAVE_REQUESTS,
      callbacks.onLeaveRequestsChange
    );
    registerGenericListener<LibraryBook>(
      FIRESTORE_COLLECTIONS.LIBRARY_BOOKS,
      callbacks.onLibraryBooksChange
    );
    registerGenericListener<BorrowRecord>(
      FIRESTORE_COLLECTIONS.BORROW_RECORDS,
      callbacks.onBorrowRecordsChange
    );
    registerGenericListener<ExamRoomPlan>(
      FIRESTORE_COLLECTIONS.EXAM_ROOMS,
      callbacks.onExamRoomsChange
    );
    registerGenericListener<VerificationRecord>(
      FIRESTORE_COLLECTIONS.VERIFICATIONS,
      callbacks.onVerificationsChange
    );
    registerGenericListener<Announcement>(
      FIRESTORE_COLLECTIONS.ANNOUNCEMENTS,
      callbacks.onAnnouncementsChange
    );
    registerGenericListener<ScholarshipRecord>(
      FIRESTORE_COLLECTIONS.SCHOLARSHIPS,
      callbacks.onScholarshipsChange
    );
    registerGenericListener<ParentTeacherMeeting>(
      FIRESTORE_COLLECTIONS.PT_MEETINGS,
      callbacks.onPtMeetingsChange
    );
    registerGenericListener<GradeAppealRequest>(
      FIRESTORE_COLLECTIONS.GRADE_APPEALS,
      callbacks.onGradeAppealsChange
    );
    registerGenericListener<SchoolClub>(
      FIRESTORE_COLLECTIONS.CLUBS,
      callbacks.onClubsChange
    );
    registerGenericListener<ClubAchievement>(
      FIRESTORE_COLLECTIONS.CLUB_ACHIEVEMENTS,
      callbacks.onClubAchievementsChange
    );
    registerGenericListener<GateScanLog>(
      FIRESTORE_COLLECTIONS.GATE_LOGS,
      callbacks.onGateLogsChange
    );
    registerGenericListener<ExamPaperItem>(
      FIRESTORE_COLLECTIONS.EXAM_PAPERS,
      callbacks.onExamPapersChange
    );
    registerGenericListener<OnlineQuiz>(
      FIRESTORE_COLLECTIONS.QUIZZES,
      callbacks.onQuizzesChange
    );
    registerGenericListener<QuizAttempt>(
      FIRESTORE_COLLECTIONS.QUIZ_ATTEMPTS,
      callbacks.onQuizAttemptsChange
    );
  } catch (err) {
    console.warn('Failed to initiate real-time Firestore listeners:', err);
  }

  return stopFirestoreSync;
}

export function stopFirestoreSync(): void {
  unsubscribers.forEach((unsub) => {
    try {
      unsub();
    } catch {
      // ignore
    }
  });
  unsubscribers = [];
}

/**
 * Helper to strip undefined fields recursively and ensure valid Firestore document payloads
 */
function sanitizeForFirestore<T>(obj: T): T {
  if (obj === null || obj === undefined || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj as Record<string, any>)) {
    if (value !== undefined) {
      cleaned[key] = sanitizeForFirestore(value);
    }
  }
  return cleaned as T;
}

export function toSafeFirestoreId(rawId: string, prefix = 'doc'): string {
  const cleaned = (rawId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${prefix}_${Date.now()}`;
}

/**
 * Firestore Mutations with Standard Error Handling
 */
export async function syncStudentToCloud(student: Student): Promise<void> {
  const safeId = toSafeFirestoreId(student.id, 'stu');
  const path = `${FIRESTORE_COLLECTIONS.STUDENTS}/${safeId}`;
  try {
    const payload = sanitizeForFirestore({ ...student, id: safeId });
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.STUDENTS, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeStudentFromCloud(
  studentId: string,
  studentCode?: string,
  khmerName?: string
): Promise<void> {
  const safeId = toSafeFirestoreId(studentId, 'stu');
  const path = `${FIRESTORE_COLLECTIONS.STUDENTS}/${safeId}`;
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.STUDENTS, safeId));
    if (studentId && studentId !== safeId) {
      await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.STUDENTS, studentId)).catch(() => {});
    }
    const snap = await getDocs(collection(db, FIRESTORE_COLLECTIONS.STUDENTS));
    const deletions: Promise<void>[] = [];
    snap.forEach((d) => {
      const data = d.data();
      const matchById =
        d.id === studentId ||
        d.id === safeId ||
        data?.id === studentId ||
        data?.id === safeId;
      const matchByCodeAndName =
        studentCode &&
        khmerName &&
        String(data?.studentId || '').trim() === studentCode.trim() &&
        String(data?.khmerName || '').trim() === khmerName.trim();
      if (matchById || matchByCodeAndName) {
        deletions.push(deleteDoc(doc(db, FIRESTORE_COLLECTIONS.STUDENTS, d.id)));
      }
    });
    if (deletions.length > 0) {
      await Promise.allSettled(deletions);
    }
  } catch (error: any) {
    if (error?.code === 'permission-denied' || error?.message?.includes('insufficient permissions')) {
      console.warn(`Cloud delete skipped for ${path} (unauthenticated session): local deletion persisted.`);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncTeacherToCloud(teacher: Teacher): Promise<void> {
  const safeId = toSafeFirestoreId(teacher.id, 'tch');
  const path = `${FIRESTORE_COLLECTIONS.TEACHERS}/${safeId}`;
  try {
    const payload = sanitizeForFirestore({ ...teacher, id: safeId });
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.TEACHERS, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeTeacherFromCloud(teacherId: string, teacherCode?: string): Promise<void> {
  const safeId = toSafeFirestoreId(teacherId, 'tch');
  const path = `${FIRESTORE_COLLECTIONS.TEACHERS}/${safeId}`;
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.TEACHERS, safeId));
    if (teacherId && teacherId !== safeId) {
      await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.TEACHERS, teacherId)).catch(() => {});
    }
    const snap = await getDocs(collection(db, FIRESTORE_COLLECTIONS.TEACHERS));
    const deletions: Promise<void>[] = [];
    snap.forEach((d) => {
      const data = d.data();
      if (
        d.id === teacherId ||
        d.id === safeId ||
        data?.id === teacherId ||
        data?.id === safeId ||
        (teacherCode && data?.teacherId === teacherCode)
      ) {
        deletions.push(deleteDoc(doc(db, FIRESTORE_COLLECTIONS.TEACHERS, d.id)));
      }
    });
    if (deletions.length > 0) {
      await Promise.allSettled(deletions);
    }
  } catch (error: any) {
    if (error?.code === 'permission-denied' || error?.message?.includes('insufficient permissions')) {
      console.warn(`Cloud delete skipped for ${path} (unauthenticated session): local deletion persisted.`);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncClassToCloud(cls: SchoolClass): Promise<void> {
  const safeId = toSafeFirestoreId(cls.id, 'cls');
  const path = `${FIRESTORE_COLLECTIONS.CLASSES}/${safeId}`;
  try {
    const payload = sanitizeForFirestore({ ...cls, id: safeId });
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.CLASSES, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeClassFromCloud(classId: string, className?: string): Promise<void> {
  const safeId = toSafeFirestoreId(classId, 'cls');
  const path = `${FIRESTORE_COLLECTIONS.CLASSES}/${safeId}`;
  const normTargetName = className ? className.trim().replace(/\s+/g, ' ') : '';
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.CLASSES, safeId));
    if (classId && classId !== safeId) {
      await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.CLASSES, classId)).catch(() => {});
    }
    const snap = await getDocs(collection(db, FIRESTORE_COLLECTIONS.CLASSES));
    const deletions: Promise<void>[] = [];
    snap.forEach((d) => {
      const data = d.data();
      const docNormName = String(data?.name || '').trim().replace(/\s+/g, ' ');
      if (
        d.id === classId ||
        d.id === safeId ||
        data?.id === classId ||
        data?.id === safeId ||
        (normTargetName && docNormName === normTargetName)
      ) {
        deletions.push(deleteDoc(doc(db, FIRESTORE_COLLECTIONS.CLASSES, d.id)));
      }
    });
    if (deletions.length > 0) {
      await Promise.allSettled(deletions);
    }
  } catch (error: any) {
    if (error?.code === 'permission-denied' || error?.message?.includes('insufficient permissions')) {
      console.warn(`Cloud delete skipped for ${path} (unauthenticated session): local deletion persisted.`);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncAttendanceRecordToCloud(record: AttendanceRecord): Promise<void> {
  const safeId = toSafeFirestoreId(record.id, 'att');
  const path = `${FIRESTORE_COLLECTIONS.ATTENDANCE}/${safeId}`;
  try {
    const payload: Record<string, any> = {
      id: safeId,
      sessionId: String(record.sessionId || `sess-${record.classId}-${record.date}`).slice(0, 128),
      studentId: String(record.studentId || '').slice(0, 128),
      classId: String(record.classId || '').slice(0, 64),
      date: String(record.date || '').slice(0, 32),
      status: record.status || 'present',
      recordedBy: String(record.recordedBy || 'admin').slice(0, 128),
    };
    if (record.studentName) payload.studentName = String(record.studentName).slice(0, 128);
    if (record.reason !== undefined && record.reason !== null) {
      payload.reason = String(record.reason).slice(0, 256);
    }
    if (record.recordedByName) payload.recordedByName = String(record.recordedByName).slice(0, 128);
    if (record.subjectId) payload.subjectId = String(record.subjectId).slice(0, 64);
    if (record.createdAt) payload.createdAt = String(record.createdAt).slice(0, 64);

    await setDoc(doc(db, FIRESTORE_COLLECTIONS.ATTENDANCE, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAttendanceRecordFromCloud(recordId: string): Promise<void> {
  const safeId = toSafeFirestoreId(recordId, 'att');
  const path = `${FIRESTORE_COLLECTIONS.ATTENDANCE}/${safeId}`;
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.ATTENDANCE, safeId));
  } catch (error: any) {
    if (error?.code === 'permission-denied' || error?.message?.includes('insufficient permissions')) {
      console.warn(`Cloud delete skipped for ${path}: local deletion persisted.`);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncExamResultToCloud(result: ExamResult): Promise<void> {
  const safeId = toSafeFirestoreId(result.id, 'res');
  const path = `${FIRESTORE_COLLECTIONS.EXAM_RESULTS}/${safeId}`;
  try {
    const payload = sanitizeForFirestore({
      ...result,
      id: safeId,
      totalScore: Number(result.totalScore) || 0,
      average: Number(result.average) || 0,
    });
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.EXAM_RESULTS, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncUserToCloud(user: User): Promise<void> {
  const safeId = toSafeFirestoreId(user.id, 'usr');
  const path = `${FIRESTORE_COLLECTIONS.USERS}/${safeId}`;
  try {
    const payload = sanitizeForFirestore({
      ...user,
      id: safeId,
      email: user.email || `${user.username || 'user'}@stungtranghs.edu.kh`,
    });
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.USERS, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function syncGenericDoc(collectionName: string, prefix: string, docObj: { id: string }): Promise<void> {
  const safeId = toSafeFirestoreId(docObj.id, prefix);
  const path = `${collectionName}/${safeId}`;
  try {
    const payload = sanitizeForFirestore({ ...docObj, id: safeId });
    await setDoc(doc(db, collectionName, safeId), payload);
  } catch (error: any) {
    if (error?.code === 'permission-denied' || error?.message?.includes('insufficient permissions')) {
      console.warn(`Cloud sync skipped for ${path}: continuing with local cache.`);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function removeGenericDoc(collectionName: string, prefix: string, rawId: string): Promise<void> {
  const safeId = toSafeFirestoreId(rawId, prefix);
  const path = `${collectionName}/${safeId}`;
  try {
    await deleteDoc(doc(db, collectionName, safeId));
    if (rawId && rawId !== safeId) {
      await deleteDoc(doc(db, collectionName, rawId)).catch(() => {});
    }
  } catch (error: any) {
    if (error?.code === 'permission-denied' || error?.message?.includes('insufficient permissions')) {
      console.warn(`Cloud delete skipped for ${path}: local deletion persisted.`);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const syncEnrollmentHistoryToCloud = (item: EnrollmentHistory) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.ENROLLMENT_HISTORY, 'enh', item);

export const syncTeacherAttendanceToCloud = (item: TeacherAttendanceRecord) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.TEACHER_ATTENDANCE, 'tatt', item);

export const removeTeacherAttendanceFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.TEACHER_ATTENDANCE, 'tatt', id);

export const syncHolidayToCloud = (item: SchoolHoliday) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.HOLIDAYS, 'hol', item);

export const removeHolidayFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.HOLIDAYS, 'hol', id);

export const syncLeaveRequestToCloud = (item: LeaveRequest) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.LEAVE_REQUESTS, 'lv', item);

export const removeLeaveRequestFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.LEAVE_REQUESTS, 'lv', id);

export const syncLibraryBookToCloud = (item: LibraryBook) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.LIBRARY_BOOKS, 'lib', item);

export const removeLibraryBookFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.LIBRARY_BOOKS, 'lib', id);

export const syncBorrowRecordToCloud = (item: BorrowRecord) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.BORROW_RECORDS, 'brw', item);

export const removeBorrowRecordFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.BORROW_RECORDS, 'brw', id);

export const syncExamRoomToCloud = (item: ExamRoomPlan) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.EXAM_ROOMS, 'exr', item);

export const removeExamRoomFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.EXAM_ROOMS, 'exr', id);

export const syncVerificationToCloud = (item: VerificationRecord) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.VERIFICATIONS, 'vrf', item);

export const removeVerificationFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.VERIFICATIONS, 'vrf', id);

export const syncAnnouncementToCloud = (item: Announcement) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.ANNOUNCEMENTS, 'ann', item);

export const removeAnnouncementFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.ANNOUNCEMENTS, 'ann', id);

export const syncScholarshipToCloud = (item: ScholarshipRecord) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.SCHOLARSHIPS, 'sch', item);

export const removeScholarshipFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.SCHOLARSHIPS, 'sch', id);

export const syncPtMeetingToCloud = (item: ParentTeacherMeeting) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.PT_MEETINGS, 'ptm', item);

export const removePtMeetingFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.PT_MEETINGS, 'ptm', id);

export const syncGradeAppealToCloud = (item: GradeAppealRequest) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.GRADE_APPEALS, 'gap', item);

export const removeGradeAppealFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.GRADE_APPEALS, 'gap', id);

export const syncClubToCloud = (item: SchoolClub) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.CLUBS, 'clb', item);

export const removeClubFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.CLUBS, 'clb', id);

export const syncClubAchievementToCloud = (item: ClubAchievement) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.CLUB_ACHIEVEMENTS, 'cla', item);

export const removeClubAchievementFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.CLUB_ACHIEVEMENTS, 'cla', id);

export const syncGateLogToCloud = (item: GateScanLog) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.GATE_LOGS, 'gate', item);

export const removeGateLogFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.GATE_LOGS, 'gate', id);

export const syncExamPaperToCloud = (item: ExamPaperItem) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.EXAM_PAPERS, 'exp', item);

export const removeExamPaperFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.EXAM_PAPERS, 'exp', id);

export const syncQuizToCloud = (item: OnlineQuiz) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.QUIZZES, 'qz', item);

export const removeQuizFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.QUIZZES, 'qz', id);

export const syncQuizAttemptToCloud = (item: QuizAttempt) =>
  syncGenericDoc(FIRESTORE_COLLECTIONS.QUIZ_ATTEMPTS, 'qza', item);

export const removeQuizAttemptFromCloud = (id: string) =>
  removeGenericDoc(FIRESTORE_COLLECTIONS.QUIZ_ATTEMPTS, 'qza', id);

export async function fetchVerificationFromCloud(verifyCode: string): Promise<VerificationRecord | null> {
  const cleanCode = (verifyCode || '').trim().toUpperCase();
  if (!cleanCode) return null;
  try {
    const safeDocId = toSafeFirestoreId(`vrf-${cleanCode}`, 'vrf');
    const directSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.VERIFICATIONS, safeDocId));
    if (directSnap.exists()) {
      return directSnap.data() as VerificationRecord;
    }
    const q = query(
      collection(db, FIRESTORE_COLLECTIONS.VERIFICATIONS),
      where('verifyCode', '==', cleanCode)
    );
    const qSnap = await getDocs(q);
    if (!qSnap.empty) {
      return qSnap.docs[0].data() as VerificationRecord;
    }
  } catch (err) {
    console.warn('Cloud verification lookup warning:', err);
  }
  return null;
}
