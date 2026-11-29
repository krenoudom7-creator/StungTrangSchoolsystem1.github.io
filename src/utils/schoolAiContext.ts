import { storage } from '../services/storage.ts';
import { Student, User } from '../types/index.ts';
import { getTodayLocalStr } from './calculations.ts';

export interface SchoolKnowledgeStats {
  totalStudents: number;
  activeStudents: number;
  totalTeachers: number;
  totalClasses: number;
  totalSubjects: number;
  totalTimetableSlots: number;
  totalHolidays: number;
  totalAnnouncements: number;
  totalLibraryBooks: number;
  totalClubs: number;
  totalExams: number;
  totalExamPapers: number;
  totalQuizzes: number;
  totalScholarships: number;
  totalGateLogs: number;
  attendancePresent: number;
  attendanceAbsentNoPerm: number;
}

export interface BuiltSchoolAiContext {
  stats: SchoolKnowledgeStats;
  payload: Record<string, unknown>;
}

const MAX_CONTEXT_JSON_CHARS = 12000;
const MAX_WEB_SEARCH_CONTEXT_JSON_CHARS = 7500;

function extractSearchTokens(question: string): string[] {
  const cleaned = question
    .toLowerCase()
    .replace(/[?!.,;:"'()[\]{}<>/\\|@#$%^&*+=~`៖។៕។ល។]/g, ' ')
    .trim();
  const rawTokens = cleaned.split(/\s+/).filter((t) => t.length >= 2);
  return Array.from(new Set(rawTokens)).slice(0, 14);
}

function matchesAnyToken(text: string | undefined | null, fullQueryLower: string, tokens: string[]): boolean {
  if (!text) return false;
  const target = text.toLowerCase();
  if (fullQueryLower.length >= 2 && target.includes(fullQueryLower)) return true;
  if (fullQueryLower.length >= 2 && fullQueryLower.includes(target) && target.length >= 2) return true;
  return tokens.some((tok) => target.includes(tok));
}

/**
 * Builds a comprehensive, factual, role-scoped knowledge pack from the live SchoolDatabase.
 * Never includes passwords, passcodes, Telegram bot tokens, or auth secrets.
 */
export function buildSchoolAiContext(
  question: string,
  currentUser: User,
  options?: { compactForWebSearch?: boolean }
): BuiltSchoolAiContext {
  const db = storage.getDatabase();
  const todayStr = getTodayLocalStr();
  const currentYear = storage.getCurrentAcademicYear();

  const isStaff = !['student', 'parent'].includes(currentUser.role);
  const scopedClassIds = isStaff ? storage.getScopedClassIds(currentUser) : null;

  const allStudents = db.students || [];
  const allTeachers = db.teachers || [];
  const allClasses = db.classes || [];
  const allSubjects = db.subjects || [];
  const allTimetable = db.timetable || [];
  const allAttendance = db.attendanceRecords || [];
  const allExams = db.exams || [];
  const allExamResults = db.examResults || [];
  const allAcademicYears = db.academicYears || [];
  const allBanners = (db.banners || []).filter((b) => b.isActive);
  const allBehavior = db.behaviorRecords || [];
  const allTeacherAttendance = db.teacherAttendance || [];
  const allHolidays = db.holidays || [];
  const allLeaveRequests = db.leaveRequests || [];
  const allLibraryBooks = db.libraryBooks || [];
  const allBorrowRecords = db.borrowRecords || [];
  const allExamRooms = db.examRooms || [];
  const allVerifications = db.verificationRecords || [];
  const allAnnouncements = db.announcements || [];
  const allScholarships = db.scholarships || [];
  const allPtMeetings = db.ptMeetings || [];
  const allGradeAppeals = db.gradeAppeals || [];
  const allClubs = db.clubs || [];
  const allClubAchievements = db.clubAchievements || [];
  const allGateLogs = db.gateLogs || [];
  const allExamPapers = db.examPapers || [];
  const allQuizzes = db.quizzes || [];
  const allQuizAttempts = db.quizAttempts || [];

  const classById = new Map(allClasses.map((c) => [c.id, c]));
  const subjectById = new Map(allSubjects.map((s) => [s.id, s]));
  const examById = new Map(allExams.map((e) => [e.id, e]));

  // Visible students according to role/scope
  const ownStudentId = !isStaff ? currentUser.associatedId || '' : '';
  const visibleStudents: Student[] = isStaff
    ? scopedClassIds
      ? allStudents.filter((s) => scopedClassIds.includes(s.classId))
      : allStudents
    : allStudents.filter((s) => s.id === ownStudentId || s.studentId === ownStudentId);

  const activeStudents = allStudents.filter((s) => s.status === 'កំពុងសិក្សា');
  const attPresent = allAttendance.filter((a) => a.status === 'present').length;
  const attPerm = allAttendance.filter((a) => a.status === 'absent_permission').length;
  const attNoPerm = allAttendance.filter((a) => a.status === 'absent_no_permission').length;
  const attLate = allAttendance.filter((a) => a.status === 'late').length;
  const attEarly = allAttendance.filter((a) => a.status === 'early_leave').length;

  const stats: SchoolKnowledgeStats = {
    totalStudents: allStudents.length,
    activeStudents: activeStudents.length,
    totalTeachers: allTeachers.length,
    totalClasses: allClasses.length,
    totalSubjects: allSubjects.length,
    totalTimetableSlots: allTimetable.length,
    totalHolidays: allHolidays.length,
    totalAnnouncements: allAnnouncements.length,
    totalLibraryBooks: allLibraryBooks.length,
    totalClubs: allClubs.length,
    totalExams: allExams.length,
    totalExamPapers: allExamPapers.length,
    totalQuizzes: allQuizzes.length,
    totalScholarships: allScholarships.length,
    totalGateLogs: allGateLogs.length,
    attendancePresent: attPresent,
    attendanceAbsentNoPerm: attNoPerm,
  };

  const fullQueryLower = question.toLowerCase().trim();
  const tokens = extractSearchTokens(question);

  // Class summary + student counts + exam average
  const classCatalog = allClasses.map((c) => {
    const clsStudents = allStudents.filter((s) => s.classId === c.id && s.status === 'កំពុងសិក្សា');
    const clsResults = allExamResults.filter((r) => r.classId === c.id);
    const avgScore =
      clsResults.length > 0
        ? Number((clsResults.reduce((acc, r) => acc + (r.average || 0), 0) / clsResults.length).toFixed(2))
        : null;
    return {
      id: c.id,
      name: c.name,
      gradeLevel: c.gradeLevel,
      roomNumber: c.roomNumber,
      homeroomTeacher: c.homeroomTeacherName || '',
      studentCount: clsStudents.length,
      maxCapacity: c.maxCapacity,
      averageExamScore: avgScore,
    };
  });

  // Teacher catalog (exclude personal address/dob; include phone/email only for staff)
  const teacherCatalog = allTeachers.map((t) => ({
    teacherId: t.teacherId,
    name: t.name,
    gender: t.gender,
    degree: t.degree,
    subjects: t.subjects,
    homeroomClass: t.assignedClassId ? classById.get(t.assignedClassId)?.name || t.assignedClassId : '',
    status: t.status,
    ...(isStaff ? { phone: t.phone, email: t.email } : {}),
  }));

  // Subject catalog
  const subjectCatalog = allSubjects.map((s) => ({
    code: s.code,
    nameKm: s.nameKm,
    nameEn: s.nameEn,
    gradeLevel: s.gradeLevel,
    hoursPerWeek: s.hoursPerWeek,
    teacherName: s.teacherName || '',
  }));

  // Timetable grouped concisely by class
  const timetableByClass: Record<string, string[]> = {};
  allTimetable.forEach((slot) => {
    const clsName = classById.get(slot.classId)?.name || slot.classId;
    const subjName = slot.subjectName || subjectById.get(slot.subjectId)?.nameKm || slot.subjectId;
    const entry = `${slot.dayOfWeek} ម៉ោង${slot.period}(${slot.startTime}-${slot.endTime}): ${subjName} [${slot.teacherName || '—'}, បន្ទប់ ${slot.room}]`;
    if (!timetableByClass[clsName]) timetableByClass[clsName] = [];
    timetableByClass[clsName].push(entry);
  });

  // Holidays
  const holidaysList = allHolidays.map((h) => ({
    title: h.title,
    startDate: h.startDate,
    endDate: h.endDate,
    type: h.type,
    description: h.description || '',
  }));

  // Announcements (respect audience for non-staff)
  const visibleAnnouncements = allAnnouncements
    .filter((a) => isStaff || a.audience === 'all' || a.audience === 'students_parents')
    .slice(0, 20)
    .map((a) => ({
      title: a.title,
      category: a.category,
      audience: a.audience,
      isPinned: a.isPinned,
      publishDate: a.publishDate,
      expiryDate: a.expiryDate || '',
      authorName: a.authorName,
      content: a.content,
    }));

  // Clubs & achievements
  const clubsList = allClubs.map((c) => ({
    name: c.name,
    category: c.category,
    advisorTeacher: c.advisorTeacherName,
    schedule: c.scheduleText,
    location: c.roomOrLocation || '',
    memberCount: c.memberStudentIds?.length || 0,
    description: c.description || '',
  }));

  const clubAchievementsList = allClubAchievements.slice(0, 25).map((a) => ({
    clubName: a.clubName,
    studentName: a.studentName,
    competitionName: a.competitionName,
    level: a.level,
    awardRank: a.awardRank,
    date: a.date,
  }));

  // Library catalog & borrow stats
  const libraryCatalog = allLibraryBooks.slice(0, 40).map((b) => ({
    code: b.code,
    title: b.title,
    author: b.author,
    category: b.category,
    gradeLevel: b.gradeLevel || '',
    availableCopies: b.availableCopies,
    totalCopies: b.totalCopies,
    shelfLocation: b.shelfLocation || '',
  }));

  const libraryBorrowSummary = {
    totalRecords: allBorrowRecords.length,
    currentlyBorrowed: allBorrowRecords.filter((b) => b.status === 'borrowed').length,
    overdueCount: allBorrowRecords.filter((b) => b.status === 'overdue').length,
    returnedCount: allBorrowRecords.filter((b) => b.status === 'returned').length,
    ...(isStaff
      ? {
          activeOrOverdueItems: allBorrowRecords
            .filter((b) => b.status === 'borrowed' || b.status === 'overdue')
            .slice(0, 15)
            .map((b) => ({
              bookTitle: b.bookTitle,
              borrowerName: b.borrowerName,
              className: b.className || '',
              dueDate: b.dueDate,
              status: b.status,
            })),
        }
      : {}),
  };

  // Exams, exam rooms, exam papers & online quizzes
  const examsList = allExams.map((e) => ({
    id: e.id,
    title: e.title,
    type: e.type,
    semester: e.semester,
    month: e.month || '',
    date: e.date,
    maxScorePerSubject: e.maxScorePerSubject,
  }));

  const examRoomsList = allExamRooms.slice(0, 25).map((r) => ({
    examTitle: r.examTitle,
    roomName: r.roomName,
    gradeLevel: r.gradeLevel,
    examDate: r.examDate,
    proctorNames: r.proctorNames,
    seatCount: r.seats?.length || 0,
    seatsPerRoom: r.seatsPerRoom,
  }));

  const examPapersList = allExamPapers.slice(0, 35).map((p) => ({
    id: p.id,
    title: p.title,
    gradeLevel: p.gradeLevel,
    subjectName: p.subjectName,
    category: p.category,
    academicYear: p.academicYear,
    folderName: p.folderName || '',
    durationMinutes: p.durationMinutes,
    totalPoints: p.totalPoints,
    attachments: Array.isArray(p.attachments)
      ? p.attachments.slice(0, 10).map((a) => ({
          name: a.name,
          relativePath: a.relativePath || '',
          mimeType: a.mimeType,
          storedName: a.storedName || '',
        }))
      : [],
  }));

  const quizzesList = allQuizzes
    .filter((q) => isStaff || q.isPublished)
    .slice(0, 25)
    .map((q) => ({
      title: q.title,
      gradeLevel: q.gradeLevel,
      subjectName: q.subjectName,
      category: q.category,
      durationMinutes: q.durationMinutes,
      questionCount: q.questions?.length || 0,
      isPublished: q.isPublished,
    }));

  // Today's gate & attendance overview
  const todayAtt = allAttendance.filter((a) => a.date === todayStr);
  const todayGate = allGateLogs.filter((g) => g.date === todayStr);

  // Staff-only student risk list & full attendance/gate/leave/scholarship/behavior details
  let staffOperationalDetails: Record<string, unknown> | undefined;
  if (isStaff) {
    const unexcusedByStu = new Map<string, number>();
    allAttendance.forEach((a) => {
      if (a.status === 'absent_no_permission') {
        unexcusedByStu.set(a.studentId, (unexcusedByStu.get(a.studentId) || 0) + 1);
      }
    });

    const atRiskStudents = Array.from(unexcusedByStu.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([stuId, count]) => {
        const stu = allStudents.find((s) => s.id === stuId);
        return {
          studentId: stu?.studentId || stuId,
          name: stu?.khmerName || stuId,
          className: stu ? classById.get(stu.classId)?.name || '' : '',
          unexcusedAbsences: count,
        };
      });

    // Top exam performers (latest exam)
    const latestExam = allExams[allExams.length - 1];
    const topPerformers = latestExam
      ? allExamResults
          .filter((r) => r.examId === latestExam.id)
          .sort((a, b) => b.average - a.average)
          .slice(0, 10)
          .map((r) => ({
            studentName: r.studentName || allStudents.find((s) => s.id === r.studentId)?.khmerName || r.studentId,
            className: classById.get(r.classId)?.name || '',
            average: r.average,
            rank: r.rank,
            gradeLetter: r.gradeLetter,
          }))
      : [];

    staffOperationalDetails = {
      atRiskUnexcusedStudents: atRiskStudents,
      latestExamTopPerformers: topPerformers,
      teacherAttendanceSummary: {
        totalRecords: allTeacherAttendance.length,
        todayCount: allTeacherAttendance.filter((t) => t.date === todayStr).length,
        substitutionsCount: allTeacherAttendance.filter((t) => Boolean(t.substituteTeacherName)).length,
      },
      leaveRequestsSummary: {
        total: allLeaveRequests.length,
        pending: allLeaveRequests.filter((l) => l.status === 'pending').length,
        approved: allLeaveRequests.filter((l) => l.status === 'approved').length,
        rejected: allLeaveRequests.filter((l) => l.status === 'rejected').length,
        recentPending: allLeaveRequests
          .filter((l) => l.status === 'pending')
          .slice(0, 10)
          .map((l) => ({
            id: l.id,
            requesterType: l.requesterType,
            requesterName: l.requesterName,
            classOrDept: l.classOrDept,
            startDate: l.startDate,
            endDate: l.endDate,
            reason: l.reason,
          })),
      },
      behaviorSummary: {
        totalRecords: allBehavior.length,
        merits: allBehavior.filter((b) => b.type === 'merit').length,
        disciplines: allBehavior.filter((b) => b.type === 'discipline').length,
        recent: allBehavior.slice(0, 10).map((b) => ({
          studentName: b.studentName,
          className: b.className,
          type: b.type,
          title: b.title,
          points: b.points,
          date: b.date,
        })),
      },
      scholarshipsSummary: {
        totalRecipients: allScholarships.length,
        totalAmountRiel: allScholarships.reduce((sum, s) => sum + (s.amountRiel || 0), 0),
        records: allScholarships.slice(0, 15).map((s) => ({
          studentName: s.studentName,
          className: s.className,
          type: s.scholarshipType,
          donorName: s.donorName,
          aidDetails: s.aidDetails,
          amountRiel: s.amountRiel || 0,
          status: s.status,
        })),
      },
      ptMeetingsSummary: {
        total: allPtMeetings.length,
        scheduled: allPtMeetings.filter((m) => m.status === 'scheduled').length,
        upcoming: allPtMeetings
          .filter((m) => m.status === 'scheduled')
          .slice(0, 10)
          .map((m) => ({
            studentName: m.studentName,
            className: m.className,
            parentName: m.parentName,
            teacherName: m.teacherName,
            meetingDate: m.meetingDate,
            meetingTime: m.meetingTime,
            topic: m.topic,
          })),
      },
      gradeAppealsSummary: {
        total: allGradeAppeals.length,
        pending: allGradeAppeals.filter((g) => g.status === 'pending' || g.status === 'under_review').length,
      },
      qrVerificationSummary: {
        totalIssued: allVerifications.length,
        validCount: allVerifications.filter((v) => v.status === 'valid').length,
        revokedCount: allVerifications.filter((v) => v.status === 'revoked').length,
      },
      quizAttemptsSummary: {
        totalAttempts: allQuizAttempts.length,
        averagePercentage:
          allQuizAttempts.length > 0
            ? Number(
                (allQuizAttempts.reduce((acc, a) => acc + a.percentage, 0) / allQuizAttempts.length).toFixed(1)
              )
            : null,
      },
    };
  }

  // Query-matched detailed records (students, teachers, classes, books, exam papers)
  const matchedStudents = visibleStudents
    .filter((s) => {
      if (!isStaff && (s.id === ownStudentId || s.studentId === ownStudentId)) return true;
      if (tokens.length === 0 && !fullQueryLower) return false;
      const clsName = classById.get(s.classId)?.name || '';
      return (
        matchesAnyToken(s.khmerName, fullQueryLower, tokens) ||
        matchesAnyToken(s.latinName, fullQueryLower, tokens) ||
        matchesAnyToken(s.studentId, fullQueryLower, tokens) ||
        matchesAnyToken(clsName, fullQueryLower, tokens)
      );
    })
    .slice(0, 10)
    .map((s) => {
      const clsName = classById.get(s.classId)?.name || '';
      const stuAtt = allAttendance.filter((a) => a.studentId === s.id);
      const stuRes = allExamResults
        .filter((r) => r.studentId === s.id)
        .map((r) => {
          const exam = examById.get(r.examId);
          const namedScores: Record<string, number> = {};
          Object.entries(r.scores || {}).forEach(([sbjId, val]) => {
            const sbjName = subjectById.get(sbjId)?.nameKm || sbjId;
            namedScores[sbjName] = val;
          });
          return {
            examTitle: exam?.title || r.examId,
            average: r.average,
            totalScore: r.totalScore,
            rank: r.rank,
            gradeLetter: r.gradeLetter,
            scores: namedScores,
          };
        });
      const stuGate = allGateLogs
        .filter((g) => g.studentId === s.id)
        .slice(0, 5)
        .map((g) => `${g.date} ${g.time} (${g.direction}, ${g.status})`);
      const stuBehavior = allBehavior
        .filter((b) => b.studentId === s.id)
        .slice(0, 5)
        .map((b) => `${b.date}: [${b.type}] ${b.title} (${b.points} pts)`);
      const stuScholarships = allScholarships
        .filter((sc) => sc.studentId === s.id)
        .map((sc) => `${sc.scholarshipType}: ${sc.aidDetails} (${sc.status})`);
      const stuBorrows = allBorrowRecords
        .filter((b) => b.borrowerId === s.id || b.borrowerName === s.khmerName)
        .map((b) => `${b.bookTitle} (${b.status}, due ${b.dueDate})`);

      return {
        studentId: s.studentId,
        khmerName: s.khmerName,
        latinName: s.latinName,
        gender: s.gender,
        dob: s.dob,
        className: clsName,
        status: s.status,
        parentName: s.parentName,
        parentRelationship: s.parentRelationship,
        ...(isStaff ? { phone: s.phone, parentPhone: s.parentPhone, address: s.address } : {}),
        attendanceCounts: {
          present: stuAtt.filter((a) => a.status === 'present').length,
          absentPermission: stuAtt.filter((a) => a.status === 'absent_permission').length,
          absentNoPermission: stuAtt.filter((a) => a.status === 'absent_no_permission').length,
          late: stuAtt.filter((a) => a.status === 'late').length,
        },
        examResults: stuRes,
        recentGateLogs: stuGate,
        behaviorRecords: stuBehavior,
        scholarships: stuScholarships,
        libraryBorrows: stuBorrows,
      };
    });

  // If staff asks general student list questions without matching a specific student, give compact roster sample
  const studentRosterHint =
    isStaff && matchedStudents.length === 0
      ? visibleStudents.slice(0, 15).map((s) => ({
          studentId: s.studentId,
          khmerName: s.khmerName,
          gender: s.gender,
          className: classById.get(s.classId)?.name || '',
          status: s.status,
        }))
      : undefined;

  const matchedExamPapers = allExamPapers
    .filter(
      (p) =>
        matchesAnyToken(p.title, fullQueryLower, tokens) ||
        matchesAnyToken(p.subjectName, fullQueryLower, tokens) ||
        matchesAnyToken(p.gradeLevel, fullQueryLower, tokens) ||
        matchesAnyToken(p.folderName, fullQueryLower, tokens) ||
        matchesAnyToken(p.contentMarkdown, fullQueryLower, tokens) ||
        (Array.isArray(p.attachments) &&
          p.attachments.some(
            (a) =>
              matchesAnyToken(a.name, fullQueryLower, tokens) ||
              matchesAnyToken(a.relativePath, fullQueryLower, tokens)
          ))
    )
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      title: p.title,
      gradeLevel: p.gradeLevel,
      subjectName: p.subjectName,
      folderName: p.folderName || '',
      attachments: Array.isArray(p.attachments)
        ? p.attachments.map((a) => ({
            name: a.name,
            relativePath: a.relativePath || '',
            mimeType: a.mimeType,
            storedName: a.storedName || '',
          }))
        : [],
      contentPreview: p.contentMarkdown.slice(0, 2200),
      answerKeyPreview: isStaff ? p.answerKey.slice(0, 900) : undefined,
    }));

  const matchedAnnouncements = visibleAnnouncements
    .filter(
      (a) =>
        matchesAnyToken(a.title, fullQueryLower, tokens) ||
        matchesAnyToken(a.content, fullQueryLower, tokens) ||
        matchesAnyToken(a.category, fullQueryLower, tokens)
    )
    .slice(0, 5);

  const matchedLibraryBooks = libraryCatalog
    .filter(
      (b) =>
        matchesAnyToken(b.title, fullQueryLower, tokens) ||
        matchesAnyToken(b.author, fullQueryLower, tokens) ||
        matchesAnyToken(b.code, fullQueryLower, tokens) ||
        matchesAnyToken(b.category, fullQueryLower, tokens)
    )
    .slice(0, 8);

  const payload: Record<string, unknown> = {
    todayDate: todayStr,
    callerRole: currentUser.role,
    callerName: currentUser.name,
    schoolProfile: {
      nameKm: 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
      nameEn: 'Samdech Techo Hun Sen Stung Trang High School',
      location: 'ស្រុកស្ទឹងត្រង់ ខេត្តកំពង់ចាម ព្រះរាជាណាចក្រកម្ពុជា',
      motto: 'សិក្សា · វិន័យ · សីលធម៌',
      currentAcademicYear: currentYear
        ? {
            name: currentYear.name,
            currentSemester: currentYear.currentSemester,
            startDate: currentYear.startDate,
            endDate: currentYear.endDate,
          }
        : null,
      allAcademicYears: allAcademicYears.map((y) => ({
        name: y.name,
        currentSemester: y.currentSemester,
        isCurrent: y.isCurrent,
      })),
      highlights: allBanners.map((b) => `${b.title}: ${b.subtitle}`),
      telegramBot: {
        username: db.telegramSettings?.botUsername || '@stschoolsystem_bot',
        isEnabled: Boolean(db.telegramSettings?.isEnabled),
      },
    },
    systemFeaturesMap: [
      'កត់ត្រាវត្តមាន ៥ កម្រិត & ស្ថានីយស្កេនកាត QR ខ្លោងទ្វារ (Gate Kiosk)',
      'របាយការណ៍វត្តមាន ប្រចាំថ្ងៃ/ខែ បោះពុម្ព A4 និងទាញយក Excel / Word',
      'គ្រប់គ្រងពិន្ទុ ការប្រឡង ចំណាត់ថ្នាក់ ព្រឹត្តិបត្រពិន្ទុ និងបន្ទប់ប្រឡង',
      'ធនាគារវិញ្ញាសា (បាក់ឌុប/ឌីប្លូម) & តេស្តសាកល្បង MCQ អនឡាញ',
      'កាលវិភាគសិក្សា វត្តមានគ្រូ & ជំនួសម៉ោង សុំច្បាប់ និងថ្ងៃឈប់សម្រាក',
      'បណ្ណាល័យ & សៀវភៅពុម្ព អាហារូបករណ៍ ក្លឹបសិក្សា STEM/សិស្សពូកែ',
      'ក្ដារប្រកាស ជំនួបអាណាព្យាបាល តវ៉ាពិន្ទុ ផ្ទៀងផ្ទាត់ QR ឯកសារ និង Telegram Bot',
    ],
    countsOverview: stats,
    attendanceOverview: {
      totalRecords: allAttendance.length,
      present: attPresent,
      absentPermission: attPerm,
      absentNoPermission: attNoPerm,
      late: attLate,
      earlyLeave: attEarly,
      todayRecordsCount: todayAtt.length,
      todayGateScansCount: todayGate.length,
      totalGateScansCount: allGateLogs.length,
    },
    classes: classCatalog,
    teachers: teacherCatalog,
    subjects: subjectCatalog,
    timetableByClass,
    holidays: holidaysList,
    announcements: visibleAnnouncements,
    clubs: clubsList,
    clubAchievements: clubAchievementsList,
    library: {
      books: libraryCatalog,
      borrowSummary: libraryBorrowSummary,
    },
    exams: examsList,
    examRooms: examRoomsList,
    examPapers: examPapersList,
    onlineQuizzes: quizzesList,
    ...(staffOperationalDetails ? { staffOperationalDetails } : {}),
    queryMatches: {
      matchedStudents,
      ...(studentRosterHint ? { sampleStudentRoster: studentRosterHint } : {}),
      matchedExamPapers,
      ...(matchedAnnouncements.length > 0 ? { matchedAnnouncements } : {}),
      ...(matchedLibraryBooks.length > 0 ? { matchedLibraryBooks } : {}),
    },
  };

  // Enforce safe character budget without dropping core school metadata or matched results
  const charBudget = options?.compactForWebSearch
    ? MAX_WEB_SEARCH_CONTEXT_JSON_CHARS
    : MAX_CONTEXT_JSON_CHARS;

  if (options?.compactForWebSearch) {
    // Keep school profile, counts, matched records & classes; trim bulky tables unless matched
    payload.library = { borrowSummary: libraryBorrowSummary };
    payload.examRooms = examRoomsList.slice(0, 5);
    payload.announcements = visibleAnnouncements.slice(0, 5);
    payload.clubAchievements = [];
    payload.onlineQuizzes = quizzesList.slice(0, 6);
    payload.timetableByClass = {};
  }

  let serialized = JSON.stringify(payload);
  if (serialized.length > charBudget) {
    // Trim lower-priority bulky lists progressively
    payload.library = {
      books: options?.compactForWebSearch ? [] : libraryCatalog.slice(0, 10),
      borrowSummary: libraryBorrowSummary,
    };
    payload.examRooms = examRoomsList.slice(0, 6);
    payload.announcements = visibleAnnouncements.slice(0, 5);
    payload.examPapers = examPapersList.slice(0, 8);
    payload.clubAchievements = clubAchievementsList.slice(0, 8);
    serialized = JSON.stringify(payload);
  }
  if (serialized.length > charBudget) {
    // Keep only timetable for classes mentioned in query or first 5 classes
    const filteredTimetable: Record<string, string[]> = {};
    const entries = Object.entries(timetableByClass);
    const matchingEntries = entries.filter(([clsName]) =>
      matchesAnyToken(clsName, fullQueryLower, tokens)
    );
    const chosen = matchingEntries.length > 0 ? matchingEntries : entries.slice(0, 5);
    chosen.forEach(([k, v]) => {
      filteredTimetable[k] = v;
    });
    payload.timetableByClass = filteredTimetable;
    serialized = JSON.stringify(payload);
  }
  if (serialized.length > charBudget) {
    payload.timetableByClass = {};
    payload.teachers = teacherCatalog.slice(0, 15).map((t) => ({
      name: t.name,
      subjects: t.subjects,
      homeroomClass: t.homeroomClass,
    }));
  }

  return { stats, payload };
}
