import React, { useState, useMemo } from 'react';
import {
  UserCheck,
  Award,
  CalendarDays,
  Sparkles,
  BookOpen,
  CalendarOff,
  CheckCircle2,
  Phone,
  MapPin,
  Clock,
  Bot,
  Send,
  RefreshCw,
  AlertCircle,
  Volume2,
  Square,
} from 'lucide-react';
import {
  Student,
  SchoolClass,
  Subject,
  Exam,
  ExamResult,
  AttendanceRecord,
  TimetableSlot,
  StudentBehaviorRecord,
  BorrowRecord,
  LeaveRequest,
  User,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import {
  calculateAttendanceStats,
  formatKhmerDate,
  getAttendanceStatusBadge,
  getTodayLocalStr,
} from '../utils/calculations.ts';
import { safeAvatar } from '../utils/avatar.ts';
import { playAiTextToSpeech, stopAiSpeechPlayback } from '../utils/aiAudio.ts';

interface ParentStudentPortalViewProps {
  students: Student[];
  classes: SchoolClass[];
  subjects: Subject[];
  exams: Exam[];
  examResults: ExamResult[];
  attendanceRecords: AttendanceRecord[];
  timetable: TimetableSlot[];
  behaviorRecords: StudentBehaviorRecord[];
  borrowRecords: BorrowRecord[];
  leaveRequests: LeaveRequest[];
  currentUser: User;
  onRefresh: () => void;
  onRequireServerAuth?: () => void;
}

const DAYS_OF_WEEK: Array<TimetableSlot['dayOfWeek']> = [
  'ច័ន្ទ',
  'អង្គារ',
  'ពុធ',
  'ព្រហស្បតិ៍',
  'សុក្រ',
  'សៅរ៍',
];

export const ParentStudentPortalView: React.FC<ParentStudentPortalViewProps> = ({
  students,
  classes,
  subjects,
  exams,
  examResults,
  attendanceRecords,
  timetable,
  behaviorRecords,
  borrowRecords,
  leaveRequests,
  currentUser,
  onRefresh,
  onRequireServerAuth,
}) => {
  const isLockedPortalUser =
    (currentUser.role === 'student' || currentUser.role === 'parent') &&
    currentUser.id.startsWith('portal-') &&
    Boolean(currentUser.associatedId);

  const defaultStudentId = useMemo(() => {
    if (currentUser.associatedId && students.some((s) => s.id === currentUser.associatedId)) {
      return currentUser.associatedId;
    }
    return students[0]?.id || '';
  }, [currentUser.associatedId, students]);

  const [selectedStudentId, setSelectedStudentId] = useState<string>(defaultStudentId);
  const [leaveStart, setLeaveStart] = useState(() => getTodayLocalStr());
  const [leaveEnd, setLeaveEnd] = useState(() => getTodayLocalStr());
  const [leaveReason, setLeaveReason] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [tutorLoading, setTutorLoading] = useState<'plan' | 'ask' | null>(null);
  const [tutorError, setTutorError] = useState('');
  const [tutorResult, setTutorResult] = useState<{
    answer: string;
    model: string;
    mode: 'plan' | 'ask';
  } | null>(null);
  const [tutorTtsStatus, setTutorTtsStatus] = useState<'idle' | 'loading' | 'playing'>('idle');

  React.useEffect(() => {
    setTutorResult(null);
    setTutorError('');
    stopAiSpeechPlayback();
    setTutorTtsStatus('idle');
  }, [selectedStudentId]);

  React.useEffect(() => {
    return () => stopAiSpeechPlayback();
  }, []);

  const selectedStudent = useMemo(() => {
    if (isLockedPortalUser && currentUser.associatedId) {
      return students.find((s) => s.id === currentUser.associatedId) || null;
    }
    return students.find((s) => s.id === selectedStudentId) || students[0];
  }, [isLockedPortalUser, currentUser.associatedId, students, selectedStudentId]);
  const studentClass = classes.find((c) => c.id === selectedStudent?.classId);

  const studentAttRecords = useMemo(() => {
    if (!selectedStudent) return [];
    return attendanceRecords
      .filter((r) => r.studentId === selectedStudent.id || r.studentId === selectedStudent.studentId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceRecords, selectedStudent]);

  const attStats = useMemo(() => calculateAttendanceStats(studentAttRecords), [studentAttRecords]);

  const studentExamResults = useMemo(() => {
    if (!selectedStudent) return [];
    return examResults.filter((r) => r.studentId === selectedStudent.id);
  }, [examResults, selectedStudent]);

  const studentClassTimetable = useMemo(() => {
    if (!selectedStudent) return [];
    return timetable
      .filter((t) => t.classId === selectedStudent.classId)
      .sort((a, b) => a.period - b.period);
  }, [timetable, selectedStudent]);

  const studentBehaviors = useMemo(() => {
    if (!selectedStudent) return [];
    return behaviorRecords.filter((b) => b.studentId === selectedStudent.id);
  }, [behaviorRecords, selectedStudent]);

  const studentBorrows = useMemo(() => {
    if (!selectedStudent) return [];
    return borrowRecords.filter((b) => b.borrowerId === selectedStudent.id);
  }, [borrowRecords, selectedStudent]);

  const studentLeaves = useMemo(() => {
    if (!selectedStudent) return [];
    return leaveRequests.filter((l) => l.requesterId === selectedStudent.id);
  }, [leaveRequests, selectedStudent]);

  const handleQuickLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || !leaveReason.trim()) return;
    const s = new Date(leaveStart);
    const end = new Date(leaveEnd);
    const totalDays =
      !isNaN(s.getTime()) && !isNaN(end.getTime()) && end >= s
        ? Math.floor((end.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1
        : 1;

    storage.addLeaveRequest(
      {
        requesterType: 'student',
        requesterId: selectedStudent.id,
        requesterName: selectedStudent.khmerName,
        classOrDept: studentClass?.name || selectedStudent.classId,
        startDate: leaveStart,
        endDate: leaveEnd < leaveStart ? leaveStart : leaveEnd,
        totalDays,
        reason: leaveReason.trim(),
      },
      currentUser.name
    );

    setLeaveReason('');
    onRefresh();
    setToastMsg('បានផ្ញើពាក្យសុំច្បាប់ឈប់សម្រាកទៅកាន់គ្រូបន្ទុកថ្នាក់ និងរដ្ឋបាលសាលារួចរាល់!');
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleCallStudyTutor = async (mode: 'plan' | 'ask', customQuestion?: string) => {
    if (!selectedStudent || tutorLoading) return;
    const askText = (customQuestion ?? tutorQuestion).trim();
    if (mode === 'ask' && !askText) {
      setTutorError('សូមសរសេរសំណួរ ឬលំហាត់ដែលចង់ឱ្យគ្រូជំនួយ AI ពន្យល់ជាមុនសិន');
      return;
    }

    setTutorError('');
    if (!storage.hasServerAuth()) {
      setTutorError('សូមផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន ដើម្បីប្រើគ្រូជំនួយសិក្សា AI');
      onRequireServerAuth?.();
      return;
    }

    stopAiSpeechPlayback();
    setTutorTtsStatus('idle');
    setTutorLoading(mode);

    try {
      const latestResult = studentExamResults[0];
      const latestExam = latestResult ? exams.find((e) => e.id === latestResult.examId) : undefined;
      const maxPerSub = latestExam?.maxScorePerSubject || 50;
      const subjectPayload = latestResult
        ? Object.entries(latestResult.scores || {}).map(([subId, score]) => {
            const sub = subjects.find((s) => s.id === subId);
            return {
              name: sub?.nameKm || subId,
              score: Number(score) || 0,
              maxScore: latestExam?.subjectMaxScores?.[subId] || maxPerSub,
            };
          })
        : subjects.slice(0, 8).map((s) => ({
            name: s.nameKm,
            score: null,
            maxScore: 50,
          }));

      const res = await fetch('/api/ai/study-tutor', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          mode,
          studentRecordId: selectedStudent.id,
          studentName: selectedStudent.khmerName,
          className: studentClass?.name || selectedStudent.classId,
          gradeLevel: studentClass?.gradeLevel || '',
          question: askText,
          subjects: subjectPayload,
          attendanceSummary: {
            attendanceRate: attStats.attendanceRate,
            absentPermission: attStats.absentPermission,
            absentNoPermission: attStats.absentNoPermission,
          },
          timetableHints: studentClassTimetable.slice(0, 12).map((t) => ({
            day: t.dayOfWeek,
            subject: t.subjectName || '',
            time: t.startTime,
          })),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();
      let data: any = null;
      if (rawText && (contentType.includes('application/json') || rawText.trim().startsWith('{'))) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }

      if (res.status === 401) {
        setTutorError(data?.error || 'សម័យប្រើប្រាស់អស់សុពលភាព។ សូមចូលគណនីឡើងវិញ។');
        onRequireServerAuth?.();
        return;
      }

      if (!data || !res.ok || !data?.ok || !data?.answer) {
        setTutorError(data?.error || `កំហុសពី Server (${res.status})`);
        return;
      }

      setTutorResult({
        answer: data.answer,
        model: data.model || '',
        mode,
      });
      if (mode === 'ask' && !customQuestion) {
        setTutorQuestion('');
      }
    } catch (err: any) {
      setTutorError(err?.message || 'មិនអាចតភ្ជាប់ទៅកាន់ AI Server បានទេ');
    } finally {
      setTutorLoading(null);
    }
  };

  const handleToggleTutorSpeech = async () => {
    if (!tutorResult?.answer) return;
    if (tutorTtsStatus !== 'idle') {
      stopAiSpeechPlayback();
      setTutorTtsStatus('idle');
      return;
    }
    setTutorError('');
    setTutorTtsStatus('loading');
    const res = await playAiTextToSpeech(tutorResult.answer, {
      onEnded: () => setTutorTtsStatus('idle'),
      onRequireServerAuth,
    });
    if (res.ok) {
      setTutorTtsStatus('playing');
    } else {
      setTutorTtsStatus('idle');
      setTutorError(res.error);
    }
  };

  if (!selectedStudent) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
        មិនទាន់មានទិន្នន័យសិស្សនៅក្នុងប្រព័ន្ធទេ។
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Portal Banner + Student Picker */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-md border border-amber-400/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={safeAvatar(selectedStudent.photo, selectedStudent.khmerName)}
              alt={selectedStudent.khmerName}
              className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400 shadow-md shrink-0"
            />
            <div>
              <span className="inline-block px-2.5 py-0.5 text-[10px] font-bold bg-amber-400 text-slate-950 rounded-full mb-1">
                វិបផតថលអាណាព្យាបាល និងសិស្ស (Parent & Student Portal)
              </span>
              <h2 className="text-lg sm:text-xl font-bold font-moul text-white">
                {selectedStudent.khmerName}
              </h2>
              <div className="text-xs text-slate-300 flex flex-wrap items-center gap-3 mt-1">
                <span>អត្តលេខ៖ <strong className="text-amber-300">{selectedStudent.studentId}</strong></span>
                <span>ថ្នាក់៖ <strong className="text-amber-300">{studentClass?.name || selectedStudent.classId}</strong></span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-amber-300" /> {selectedStudent.parentName} ({selectedStudent.parentPhone || '—'})
                </span>
              </div>
            </div>
          </div>

          {!isLockedPortalUser ? (
            <div className="w-full md:w-72">
              <label className="block text-[11px] font-semibold text-amber-300 mb-1">
                ជ្រើសរើសឈ្មោះសិស្សដើម្បីពិនិត្យ៖
              </label>
              <select
                value={selectedStudent.id}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-slate-800 text-white border border-amber-400/40 rounded-xl font-semibold focus:outline-hidden"
              >
                {students.map((s) => {
                  const cName = classes.find((c) => c.id === s.classId)?.name || '';
                  return (
                    <option key={s.id} value={s.id}>
                      {s.khmerName} ({s.studentId}) — {cName}
                    </option>
                  );
                })}
              </select>
            </div>
          ) : (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold">
              គណនីផ្ទាល់ខ្លួន · បានផ្ទៀងផ្ទាត់សុវត្ថិភាព
            </div>
          )}
        </div>
      </div>

      {toastMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Quick KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>អត្រាវត្តមានសរុប</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{attStats.attendanceRate}%</div>
          <div className="text-[11px] text-slate-400 mt-1">
            មានច្បាប់ {attStats.absentPermission} · ឥតច្បាប់ {attStats.absentNoPermission}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>លទ្ធផលប្រឡងថ្មីបំផុត</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-blue-950 mt-1">
            {studentExamResults[0] ? `${studentExamResults[0].average}` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {studentExamResults[0]
              ? `ចំណាត់ថ្នាក់លេខ ${studentExamResults[0].rank} (${studentExamResults[0].gradeLetter})`
              : 'មិនទាន់មានពិន្ទុប្រឡង'}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>កំណត់ត្រាមារយាទ/វិន័យ</span>
            <Sparkles className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-indigo-800 mt-1">{studentBehaviors.length}</div>
          <div className="text-[11px] text-slate-400 mt-1">លើកសរសើរ & វិន័យ</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>សៀវភៅកំពុងខ្ចី</span>
            <BookOpen className="w-4 h-4 text-blue-700" />
          </div>
          <div className="text-2xl font-bold text-blue-900 mt-1">
            {studentBorrows.filter((b) => b.status === 'borrowed').length}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">សៀវភៅបណ្ណាល័យ</div>
        </div>
      </div>

      {/* Main 2-column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* 24/7 AI Study Tutor & Personalized Study Plan */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-950 text-amber-400 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    គ្រូជំនួយសិក្សា AI ២៤/៧ (AI Study Tutor)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    រៀបចំកាលវិភាគរំលឹកមេរៀនផ្ទាល់ខ្លួន និងពន្យល់លំហាត់គ្រប់មុខវិជ្ជាជាភាសាខ្មែរ
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={tutorLoading !== null}
                onClick={() => handleCallStudyTutor('plan')}
                className="px-3.5 py-2 bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tutorLoading === 'plan' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>
                  {tutorLoading === 'plan' ? 'កំពុងរៀបចំ...' : 'បង្កើតកាលវិភាគរំលឹកមេរៀន ៧ ថ្ងៃ'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'វិភាគមុខវិជ្ជាខ្សោយ និងវិធីពង្រឹងពិន្ទុបន្ថែម',
                'ពន្យល់តិចនិករៀនគណិតវិទ្យា និងរូបវិទ្យាឱ្យឆាប់យល់',
                'រៀបចំគន្លឹះត្រៀមប្រឡងប្រចាំខែឱ្យបាននិទ្ទេសល្អ',
              ].map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={tutorLoading !== null}
                  onClick={() => handleCallStudyTutor('ask', q)}
                  className="px-2.5 py-1.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-lg text-[11px] font-medium text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCallStudyTutor('ask');
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={tutorQuestion}
                onChange={(e) => setTutorQuestion(e.target.value)}
                placeholder="សរសេរសំណួរមេរៀន ឬលំហាត់ដែលចង់ឱ្យ AI ពន្យល់..."
                className="flex-1 text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-900"
              />
              <button
                type="submit"
                disabled={tutorLoading !== null || !tutorQuestion.trim()}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tutorLoading === 'ask' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{tutorLoading === 'ask' ? 'កំពុងពន្យល់...' : 'សួរគ្រូជំនួយ AI'}</span>
              </button>
            </form>

            {tutorError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{tutorError}</span>
              </div>
            )}

            {tutorResult && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <span className="text-xs font-bold text-blue-950">
                    {tutorResult.mode === 'plan'
                      ? `កាលវិភាគរំលឹកមេរៀនសម្រាប់ ${selectedStudent.khmerName}`
                      : 'ការពន្យល់ពីគ្រូជំនួយ AI'}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleTutorSpeech}
                    disabled={tutorTtsStatus === 'loading'}
                    className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-[11px] font-bold rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {tutorTtsStatus === 'loading' ? (
                      <RefreshCw className="w-3 h-3 animate-spin text-blue-900" />
                    ) : tutorTtsStatus === 'playing' ? (
                      <Square className="w-3 h-3 text-rose-600" />
                    ) : (
                      <Volume2 className="w-3 h-3 text-blue-900" />
                    )}
                    <span>
                      {tutorTtsStatus === 'loading'
                        ? 'កំពុងបង្កើត...'
                        : tutorTtsStatus === 'playing'
                        ? 'បញ្ឈប់'
                        : 'ស្ដាប់សំឡេង'}
                    </span>
                  </button>
                </div>
                <div className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {tutorResult.answer}
                </div>
                {tutorResult.model && (
                  <div className="text-[10px] font-mono text-slate-400">
                    Gemini ({tutorResult.model})
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Exam Scores */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <Award className="w-4 h-4 text-amber-500" />
              <span>តារាងពិន្ទុ និងចំណាត់ថ្នាក់ប្រឡង</span>
            </h3>
            {studentExamResults.length > 0 ? (
              <div className="space-y-3">
                {studentExamResults.map((res) => {
                  const ex = exams.find((e) => e.id === res.examId);
                  return (
                    <div key={res.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-blue-950">
                          {ex?.title || res.examId}
                        </span>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-900 font-bold">
                            មធ្យមភាគ៖ {res.average}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold">
                            ចំណាត់ថ្នាក់ #{res.rank}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-bold">
                            និទ្ទេស {res.gradeLetter}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(res.scores || {}).map(([subId, score]) => {
                          const sub = subjects.find((s) => s.id === subId);
                          return (
                            <span
                              key={subId}
                              className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-lg text-slate-700"
                            >
                              {sub?.nameKm || subId}: <strong>{score}</strong>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                មិនទាន់មានលទ្ធផលប្រឡងសម្រាប់សិស្សនេះទេ
              </div>
            )}
          </div>

          {/* Attendance History */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              <span>ប្រវត្តិវត្តមានថ្មីៗ ({studentAttRecords.length})</span>
            </h3>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
              {studentAttRecords.slice(0, 20).map((rec) => {
                const badge = getAttendanceStatusBadge(rec.status);
                return (
                  <div key={rec.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-slate-800">{formatKhmerDate(rec.date)}</div>
                      {rec.reason && <div className="text-[11px] text-slate-500">{rec.reason}</div>}
                    </div>
                    <span
                      className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${badge.bgClass} ${badge.borderClass}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                );
              })}
              {studentAttRecords.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-400">
                  មិនទាន់មានកំណត់ត្រាវត្តមានទេ
                </div>
              )}
            </div>
          </div>

          {/* Weekly Class Timetable */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <CalendarDays className="w-4 h-4 text-blue-900" />
              <span>កាលវិភាគសិក្សាថ្នាក់ {studentClass?.name || ''}</span>
            </h3>
            {studentClassTimetable.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {DAYS_OF_WEEK.map((day) => {
                  const slots = studentClassTimetable.filter((s) => s.dayOfWeek === day);
                  return (
                    <div key={day} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50">
                      <div className="text-xs font-bold text-blue-950 mb-1.5 pb-1 border-b border-slate-200">
                        ថ្ងៃ{day}
                      </div>
                      {slots.length > 0 ? (
                        <div className="space-y-1">
                          {slots.map((slot) => (
                            <div key={slot.id} className="text-[11px] flex justify-between gap-1">
                              <span className="font-semibold text-slate-800">{slot.subjectName}</span>
                              <span className="text-slate-500 shrink-0">{slot.startTime}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400">គ្មានម៉ោងសិក្សា</div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                មិនទាន់មានកាលវិភាគសម្រាប់ថ្នាក់នេះទេ
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Student Info + Quick Leave Submit + Library */}
        <div className="space-y-6">
          {/* Student Details */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              ព័ត៌មានលម្អិតសិស្ស
            </h3>
            <div className="flex justify-between">
              <span className="text-slate-500">ភេទ / ថ្ងៃកំណើត៖</span>
              <span className="font-semibold text-slate-800">{selectedStudent.gender} · {selectedStudent.dob}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">គ្រូបន្ទុកថ្នាក់៖</span>
              <span className="font-semibold text-blue-900">{studentClass?.homeroomTeacherName || '—'}</span>
            </div>
            <div className="flex items-start gap-1.5 text-slate-600 pt-1">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>{selectedStudent.address || 'ស្ទឹងត្រង់ ខេត្តកំពង់ចាម'}</span>
            </div>
          </div>

          {/* Quick Online Leave Request */}
          <form
            onSubmit={handleQuickLeaveSubmit}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <CalendarOff className="w-4 h-4 text-indigo-700" />
              <span>ដាក់ពាក្យសុំច្បាប់ឈប់សម្រាក</span>
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">ចាប់ពីថ្ងៃ</label>
                <input
                  type="date"
                  required
                  value={leaveStart}
                  onChange={(e) => setLeaveStart(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">ដល់ថ្ងៃ</label>
                <input
                  type="date"
                  required
                  value={leaveEnd}
                  onChange={(e) => setLeaveEnd(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">មូលហេតុសុំច្បាប់ *</label>
              <textarea
                rows={2}
                required
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="បញ្ជាក់មូលហេតុសុំច្បាប់..."
                className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl cursor-pointer"
            >
              ផ្ញើសំណើសុំច្បាប់
            </button>

            {studentLeaves.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-700">ប្រវត្តិសុំច្បាប់របស់សិស្ស៖</div>
                {studentLeaves.slice(0, 4).map((lv) => (
                  <div key={lv.id} className="text-[11px] flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                    <span className="truncate max-w-[160px]">
                      <Clock className="w-3 h-3 inline mr-1 text-slate-400" />
                      {lv.startDate}: {lv.reason}
                    </span>
                    <span
                      className={`font-bold shrink-0 ${
                        lv.status === 'approved'
                          ? 'text-emerald-700'
                          : lv.status === 'rejected'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {lv.status === 'approved' ? 'អនុម័ត' : lv.status === 'rejected' ? 'បដិសេធ' : 'រង់ចាំ'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Library Borrows & Behavior */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              សៀវភៅបណ្ណាល័យ & មារយាទ
            </h3>
            {studentBorrows.length > 0 ? (
              <div className="space-y-1.5">
                {studentBorrows.map((b) => (
                  <div key={b.id} className="text-xs flex justify-between bg-blue-50/60 px-2.5 py-1.5 rounded-lg">
                    <span className="font-semibold text-blue-950">{b.bookTitle}</span>
                    <span className="text-[11px] text-slate-600">
                      {b.status === 'returned' ? 'សងរួច' : `សង ${b.dueDate}`}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-400">មិនមានសៀវភៅកំពុងខ្ចីទេ</div>
            )}

            {studentBehaviors.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                {studentBehaviors.slice(0, 3).map((b) => (
                  <div key={b.id} className="text-[11px] bg-slate-50 px-2.5 py-1.5 rounded-lg">
                    <span className={b.type === 'merit' ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                      {b.type === 'merit' ? `+${b.points}` : `-${b.points}`} ពិន្ទុ
                    </span>{' '}
                    · {b.title}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
