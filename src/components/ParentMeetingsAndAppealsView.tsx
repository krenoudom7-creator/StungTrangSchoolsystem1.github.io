import React, { useState, useMemo } from 'react';
import {
  Users,
  CalendarClock,
  FileSearch,
  Plus,
  CheckCircle2,
  Trash2,
  X,
} from 'lucide-react';
import {
  ParentTeacherMeeting,
  MeetingStatus,
  GradeAppealRequest,
  GradeAppealStatus,
  Student,
  Teacher,
  SchoolClass,
  Subject,
  Exam,
  ExamResult,
  User,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { getTodayLocalStr } from '../utils/calculations.ts';

interface ParentMeetingsAndAppealsViewProps {
  meetings: ParentTeacherMeeting[];
  appeals: GradeAppealRequest[];
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  exams: Exam[];
  examResults: ExamResult[];
  currentUser: User;
  onRefresh: () => void;
}

const MEETING_STATUS_LABELS: Record<MeetingStatus, string> = {
  scheduled: 'បានណាត់ជួប',
  completed: 'បានពិភាក្សារួច',
  cancelled: 'បានលុបចោល',
};

const APPEAL_STATUS_LABELS: Record<GradeAppealStatus, string> = {
  pending: 'រង់ចាំពិនិត្យ',
  under_review: 'កំពុងត្រួតពិនិត្យ',
  approved: 'ឯកភាពកែពិន្ទុ',
  rejected: 'រក្សាពិន្ទុដើម',
};

export const ParentMeetingsAndAppealsView: React.FC<ParentMeetingsAndAppealsViewProps> = ({
  meetings,
  appeals,
  students,
  teachers,
  classes,
  subjects,
  exams,
  examResults,
  currentUser,
  onRefresh,
}) => {
  const isStaff =
    currentUser.role === 'admin' ||
    currentUser.role === 'director' ||
    currentUser.role === 'teacher';

  const isLockedStudentOrParent =
    (currentUser.role === 'student' || currentUser.role === 'parent') &&
    Boolean(currentUser.associatedId);

  const [activeSubTab, setActiveSubTab] = useState<'meetings' | 'appeals'>('meetings');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Meeting Form States
  const [showMeetingForm, setShowMeetingForm] = useState(false);
  const [mStudentId, setMStudentId] = useState(
    (isLockedStudentOrParent && currentUser.associatedId) || students[0]?.id || ''
  );
  const [mTeacherId, setMTeacherId] = useState(teachers[0]?.id || '');
  const [mParentName, setMParentName] = useState('');
  const [mDate, setMDate] = useState(() => getTodayLocalStr());
  const [mTime, setMTime] = useState('09:00');
  const [mTopic, setMTopic] = useState('');
  const [mSummaryNotes, setMSummaryNotes] = useState('');
  const [mActionItems, setMActionItems] = useState('');

  // Meeting Minutes Modal/Inline Editor
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);
  const [minutesNotes, setMinutesNotes] = useState('');
  const [minutesAction, setMinutesAction] = useState('');

  // Appeal Form States
  const [showAppealForm, setShowAppealForm] = useState(false);
  const [aStudentId, setAStudentId] = useState(
    (isLockedStudentOrParent && currentUser.associatedId) || students[0]?.id || ''
  );
  const [aExamId, setAExamId] = useState(exams[0]?.id || '');
  const [aSubjectId, setASubjectId] = useState(subjects[0]?.id || '');
  const [aExpectedScore, setAExpectedScore] = useState('');
  const [aReason, setAReason] = useState('');

  // Appeal Review Editor
  const [reviewingAppealId, setReviewingAppealId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewCorrectedScore, setReviewCorrectedScore] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const visibleMeetings = useMemo(() => {
    if (isLockedStudentOrParent && currentUser.associatedId) {
      return meetings.filter((m) => m.studentId === currentUser.associatedId);
    }
    return meetings;
  }, [meetings, isLockedStudentOrParent, currentUser.associatedId]);

  const visibleAppeals = useMemo(() => {
    if (isLockedStudentOrParent && currentUser.associatedId) {
      return appeals.filter((a) => a.studentId === currentUser.associatedId);
    }
    return appeals;
  }, [appeals, isLockedStudentOrParent, currentUser.associatedId]);

  const currentExamScoreForAppeal = useMemo(() => {
    const res = examResults.find((r) => r.examId === aExamId && r.studentId === aStudentId);
    if (!res || !res.scores) return 0;
    return Number(res.scores[aSubjectId] ?? 0);
  }, [examResults, aExamId, aStudentId, aSubjectId]);

  const handleSaveMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === mStudentId);
    if (!stu || !mTopic.trim()) return;
    const cls = classes.find((c) => c.id === stu.classId);
    const tch = teachers.find((t) => t.id === mTeacherId);

    storage.savePtMeeting(
      {
        studentId: stu.id,
        studentName: stu.khmerName,
        className: cls?.name || 'ថ្នាក់រៀន',
        parentName: mParentName.trim() || stu.parentName || 'អាណាព្យាបាលសិស្ស',
        teacherId: tch?.id,
        teacherName: tch?.name || cls?.homeroomTeacherName || 'គ្រូបន្ទុកថ្នាក់',
        meetingDate: mDate,
        meetingTime: mTime,
        topic: mTopic.trim(),
        summaryNotes: mSummaryNotes.trim() || undefined,
        actionItems: mActionItems.trim() || undefined,
        status: mSummaryNotes.trim() ? 'completed' : 'scheduled',
        createdBy: currentUser.name,
      },
      currentUser.name
    );

    onRefresh();
    setShowMeetingForm(false);
    setMParentName('');
    setMTopic('');
    setMSummaryNotes('');
    setMActionItems('');
    showToast('បានកត់ត្រាការណាត់ជួបគ្រូ-អាណាព្យាបាលរួចរាល់');
  };

  const handleSubmitAppeal = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === aStudentId);
    const exam = exams.find((ex) => ex.id === aExamId);
    const subj = subjects.find((sb) => sb.id === aSubjectId);
    if (!stu || !exam || !subj || !aReason.trim()) return;
    const cls = classes.find((c) => c.id === stu.classId);

    storage.submitGradeAppeal(
      {
        studentId: stu.id,
        studentCode: stu.studentId,
        studentName: stu.khmerName,
        className: cls?.name || 'ថ្នាក់រៀន',
        examId: exam.id,
        examTitle: exam.title,
        subjectId: subj.id,
        subjectName: subj.nameKm,
        currentScore: currentExamScoreForAppeal,
        expectedScore: aExpectedScore !== '' ? Number(aExpectedScore) : undefined,
        reason: aReason.trim(),
      },
      currentUser.name
    );

    onRefresh();
    setShowAppealForm(false);
    setAExpectedScore('');
    setAReason('');
    showToast('បានដាក់សំណើសុំពិនិត្យពិន្ទុឡើងវិញដោយជោគជ័យ');
  };

  return (
    <div className="space-y-6 font-khmer">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 text-white rounded-2xl p-5 sm:p-6 border border-amber-400/35 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-base sm:text-xl font-bold font-moul text-white flex items-center gap-2.5">
            <Users className="w-5 h-5 text-amber-400 shrink-0" />
            <span>សន្និសីទគ្រូ-អាណាព្យាបាល & សំណើពិនិត្យពិន្ទុ</span>
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            ណាត់ជួបពិភាក្សាការសិក្សាសិស្ស កត់ត្រាខ្លឹមសារកិច្ចប្រជុំ និងគ្រប់គ្រងសំណើតវ៉ាពិន្ទុប្រឡង
          </p>
        </div>

        {/* Sub-tab Segmented Control */}
        <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-700 rounded-xl self-start lg:self-center">
          <button
            type="button"
            onClick={() => setActiveSubTab('meetings')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeSubTab === 'meetings'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <CalendarClock className="w-4 h-4" />
            <span>ជំនួបអាណាព្យាបាល ({visibleMeetings.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('appeals')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeSubTab === 'appeals'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileSearch className="w-4 h-4" />
            <span>សុំពិនិត្យពិន្ទុឡើងវិញ ({visibleAppeals.length})</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* TAB 1: PARENT-TEACHER MEETINGS */}
      {activeSubTab === 'meetings' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-600 tabular-nums">
              សរុប <strong className="text-slate-900">{visibleMeetings.length}</strong> កំណត់ត្រាជំនួប
            </div>
            <button
              type="button"
              onClick={() => setShowMeetingForm(!showMeetingForm)}
              className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-amber-300" />
              <span>{showMeetingForm ? 'បិទទម្រង់' : 'ណាត់ជួបគ្រូ-អាណាព្យាបាល'}</span>
            </button>
          </div>

          {showMeetingForm && (
            <form
              onSubmit={handleSaveMeeting}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <h2 className="text-sm font-bold text-slate-900">ទម្រង់ណាត់ជួប និងកត់ត្រាជំនួបអាណាព្យាបាល</h2>
                <button
                  type="button"
                  onClick={() => setShowMeetingForm(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">សិស្ស *</label>
                  <select
                    value={mStudentId}
                    onChange={(e) => setMStudentId(e.target.value)}
                    disabled={isLockedStudentOrParent}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.khmerName} ({s.studentId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ឈ្មោះអាណាព្យាបាល</label>
                  <input
                    type="text"
                    value={mParentName}
                    onChange={(e) => setMParentName(e.target.value)}
                    placeholder="ឈ្មោះឪពុក/ម្ដាយ ឬអាណាព្យាបាល"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">គ្រូទទួលជួប</label>
                  <select
                    value={mTeacherId}
                    onChange={(e) => setMTeacherId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {teachers.length > 0 ? (
                      teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))
                    ) : (
                      <option value="">គ្រូបន្ទុកថ្នាក់</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ថ្ងៃណាត់ជួប *</label>
                  <input
                    type="date"
                    required
                    value={mDate}
                    onChange={(e) => setMDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ម៉ោង</label>
                  <input
                    type="time"
                    value={mTime}
                    onChange={(e) => setMTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ប្រធានបទពិភាក្សា *</label>
                  <input
                    type="text"
                    required
                    value={mTopic}
                    onChange={(e) => setMTopic(e.target.value)}
                    placeholder="ឧ. តាមដានវត្តមាន និងពិន្ទុគណិតវិទ្យា"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>

                {isStaff && (
                  <>
                    <div className="md:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">កំណត់ត្រាពិភាក្សា (ប្រសិនបើជួបរួច)</label>
                      <input
                        type="text"
                        value={mSummaryNotes}
                        onChange={(e) => setMSummaryNotes(e.target.value)}
                        placeholder="សង្ខេបលទ្ធផលនៃការពិភាក្សា..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">កិច្ចការបន្ត (Action Items)</label>
                      <input
                        type="text"
                        value={mActionItems}
                        onChange={(e) => setMActionItems(e.target.value)}
                        placeholder="ឧ. អាណាព្យាបាលជួយត្រួតពិនិត្យកិច្ចការផ្ទះ"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowMeetingForm(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white rounded-xl font-bold cursor-pointer"
                >
                  រក្សាទុកការណាត់ជួប
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {visibleMeetings.map((mtg) => (
              <div key={mtg.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{mtg.topic}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
                      <span className="font-semibold text-blue-950">{mtg.studentName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{mtg.className}</span>
                      <span aria-hidden="true">·</span>
                      <span>អាណាព្យាបាល៖ {mtg.parentName}</span>
                      <span aria-hidden="true">·</span>
                      <span>គ្រូ៖ {mtg.teacherName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{mtg.meetingDate} {mtg.meetingTime}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          mtg.status === 'completed'
                            ? 'text-emerald-700 font-bold'
                            : mtg.status === 'cancelled'
                            ? 'text-rose-700 font-bold'
                            : 'text-amber-700 font-bold'
                        }
                      >
                        {MEETING_STATUS_LABELS[mtg.status]}
                      </span>
                    </div>
                  </div>

                  {isStaff && (
                    <div className="flex items-center gap-1.5 shrink-0 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMeetingId(mtg.id);
                          setMinutesNotes(mtg.summaryNotes || '');
                          setMinutesAction(mtg.actionItems || '');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold cursor-pointer"
                      >
                        កត់ត្រាខ្លឹមសារ
                      </button>
                      {mtg.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() => {
                            storage.updatePtMeeting(mtg.id, { status: 'cancelled' }, currentUser.name);
                            onRefresh();
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                        >
                          បោះបង់
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          storage.deletePtMeeting(mtg.id, currentUser.name);
                          onRefresh();
                        }}
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                        title="លុប"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {(mtg.summaryNotes || mtg.actionItems) && (
                  <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1 border border-slate-200/80">
                    {mtg.summaryNotes && (
                      <p className="text-slate-800">
                        <strong className="text-slate-900">លទ្ធផលពិភាក្សា៖</strong> {mtg.summaryNotes}
                      </p>
                    )}
                    {mtg.actionItems && (
                      <p className="text-blue-950">
                        <strong>កិច្ចការបន្ត៖</strong> {mtg.actionItems}
                      </p>
                    )}
                  </div>
                )}

                {isStaff && editingMeetingId === mtg.id && (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 space-y-2.5 text-xs">
                    <div className="font-bold text-slate-900">បញ្ចូលកំណត់ត្រាកិច្ចប្រជុំ</div>
                    <textarea
                      rows={2}
                      value={minutesNotes}
                      onChange={(e) => setMinutesNotes(e.target.value)}
                      placeholder="ខ្លឹមសារសង្ខេបនៃការពិភាក្សា..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={minutesAction}
                      onChange={(e) => setMinutesAction(e.target.value)}
                      placeholder="វិធានការតាមដានបន្ត..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingMeetingId(null)}
                        className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg cursor-pointer"
                      >
                        បិទ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          storage.updatePtMeeting(
                            mtg.id,
                            {
                              status: 'completed',
                              summaryNotes: minutesNotes,
                              actionItems: minutesAction,
                            },
                            currentUser.name
                          );
                          setEditingMeetingId(null);
                          onRefresh();
                          showToast('បានរក្សាទុកកំណត់ត្រាសន្និសីទរួចរាល់');
                        }}
                        className="px-3 py-1.5 bg-blue-950 text-white font-bold rounded-lg cursor-pointer"
                      >
                        រក្សាទុក & បញ្ចប់ជំនួប
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {visibleMeetings.length === 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
                <CalendarClock className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-600">
                  មិនទាន់មានកំណត់ត្រាណាត់ជួបគ្រូ-អាណាព្យាបាលទេ
                </p>
                <button
                  type="button"
                  onClick={() => setShowMeetingForm(true)}
                  className="px-4 py-2 bg-blue-950 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  ណាត់ជួបលើកដំបូង
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GRADE APPEALS / REVIEW */}
      {activeSubTab === 'appeals' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-600 tabular-nums">
              សរុប <strong className="text-slate-900">{visibleAppeals.length}</strong> សំណើពិនិត្យពិន្ទុ
            </div>
            <button
              type="button"
              onClick={() => setShowAppealForm(!showAppealForm)}
              className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-amber-300" />
              <span>{showAppealForm ? 'បិទទម្រង់' : 'ដាក់សំណើពិនិត្យពិន្ទុឡើងវិញ'}</span>
            </button>
          </div>

          {showAppealForm && (
            <form
              onSubmit={handleSubmitAppeal}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <h2 className="text-sm font-bold text-slate-900">ទម្រង់សុំពិនិត្យពិន្ទុប្រឡងឡើងវិញ</h2>
                <button
                  type="button"
                  onClick={() => setShowAppealForm(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">សិស្ស *</label>
                  <select
                    value={aStudentId}
                    onChange={(e) => setAStudentId(e.target.value)}
                    disabled={isLockedStudentOrParent}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.khmerName} ({s.studentId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">សម័យប្រឡង *</label>
                  <select
                    value={aExamId}
                    onChange={(e) => setAExamId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title} ({ex.semester})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">មុខវិជ្ជា *</label>
                  <select
                    value={aSubjectId}
                    onChange={(e) => setASubjectId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {subjects.map((sb) => (
                      <option key={sb.id} value={sb.id}>
                        {sb.nameKm}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ពិន្ទុបច្ចុប្បន្នក្នុងប្រព័ន្ធ</label>
                  <input
                    type="text"
                    readOnly
                    value={currentExamScoreForAppeal}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-300 rounded-xl font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ពិន្ទុរំពឹងទុក (ស្រេចចិត្ត)</label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    step="0.5"
                    value={aExpectedScore}
                    onChange={(e) => setAExpectedScore(e.target.value)}
                    placeholder="ឧ. 45"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl tabular-nums"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">មូលហេតុស្នើសុំពិនិត្យឡើងវិញ *</label>
                  <textarea
                    rows={3}
                    required
                    value={aReason}
                    onChange={(e) => setAReason(e.target.value)}
                    placeholder="ពន្យល់មូលហេតុ (ឧ. សង្ស័យបូកពិន្ទុលើក្រដាសប្រឡងខុស ឬបញ្ចូលតួលេខច្រឡំ)..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAppealForm(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white rounded-xl font-bold cursor-pointer"
                >
                  បញ្ជូនសំណើ
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/80 text-slate-700 border-b border-slate-200">
                    <th className="py-3 px-3.5 font-bold">សិស្ស & ថ្នាក់</th>
                    <th className="py-3 px-3.5 font-bold">ការប្រឡង & មុខវិជ្ជា</th>
                    <th className="py-3 px-3.5 font-bold text-right">ពិន្ទុដើម / រំពឹងទុក</th>
                    <th className="py-3 px-3.5 font-bold">មូលហេតុ & ការឆ្លើយតប</th>
                    <th className="py-3 px-3.5 font-bold">ស្ថានភាព</th>
                    {isStaff && <th className="py-3 px-3.5 font-bold text-right">ពិនិត្យ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleAppeals.map((ap) => (
                    <React.Fragment key={ap.id}>
                      <tr className="hover:bg-slate-50">
                        <td className="py-3 px-3.5">
                          <div className="font-bold text-slate-900">{ap.studentName}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {ap.studentCode} · {ap.className}
                          </div>
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="font-semibold text-blue-950">{ap.subjectName}</div>
                          <div className="text-[11px] text-slate-500">{ap.examTitle}</div>
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono font-bold tabular-nums">
                          {ap.currentScore}
                          {ap.expectedScore !== undefined ? ` → ${ap.expectedScore}` : ''}
                        </td>
                        <td className="py-3 px-3.5 max-w-xs">
                          <div className="text-slate-800">{ap.reason}</div>
                          {ap.reviewNote && (
                            <div className="text-[11px] text-blue-900 mt-1">
                              ឆ្លើយតប ({ap.reviewedBy})៖ {ap.reviewNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap font-bold">
                          <span
                            className={
                              ap.status === 'approved'
                                ? 'text-emerald-700'
                                : ap.status === 'rejected'
                                ? 'text-rose-700'
                                : ap.status === 'under_review'
                                ? 'text-blue-700'
                                : 'text-amber-700'
                            }
                          >
                            {APPEAL_STATUS_LABELS[ap.status]}
                          </span>
                        </td>
                        {isStaff && (
                          <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingAppealId(ap.id);
                                setReviewNote(ap.reviewNote || '');
                                setReviewCorrectedScore(
                                  String(ap.expectedScore ?? ap.currentScore)
                                );
                              }}
                              className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold text-[11px] cursor-pointer"
                            >
                              ពិនិត្យ
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                storage.deleteGradeAppeal(ap.id, currentUser.name);
                                onRefresh();
                              }}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer align-middle"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>

                      {isStaff && reviewingAppealId === ap.id && (
                        <tr>
                          <td colSpan={6} className="bg-amber-50/70 p-4 border-b border-amber-200">
                            <div className="flex flex-col md:flex-row gap-3 items-end">
                              <div className="flex-1 w-full">
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                  កំណត់សម្គាល់ការត្រួតពិនិត្យក្រដាសប្រឡង
                                </label>
                                <input
                                  type="text"
                                  value={reviewNote}
                                  onChange={(e) => setReviewNote(e.target.value)}
                                  placeholder="ឧ. បានផ្ទៀងផ្ទាត់ក្រដាសប្រឡងរួចរាល់..."
                                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                                />
                              </div>
                              <div className="w-full md:w-40">
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                  ពិន្ទុថ្មី (បើឯកភាពកែ)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={200}
                                  step="0.5"
                                  value={reviewCorrectedScore}
                                  onChange={(e) => setReviewCorrectedScore(e.target.value)}
                                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs tabular-nums"
                                />
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    storage.reviewGradeAppeal(
                                      ap.id,
                                      'approved',
                                      reviewNote || 'បានកែតម្រូវពិន្ទុតាមការត្រួតពិនិត្យជាក់ស្ដែង',
                                      currentUser.name,
                                      Number(reviewCorrectedScore)
                                    );
                                    setReviewingAppealId(null);
                                    onRefresh();
                                    showToast('បានឯកភាព និងកែតម្រូវពិន្ទុរួចរាល់');
                                  }}
                                  className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl cursor-pointer"
                                >
                                  ឯកភាពកែពិន្ទុ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    storage.reviewGradeAppeal(
                                      ap.id,
                                      'rejected',
                                      reviewNote || 'ពិន្ទុដើមត្រឹមត្រូវតាមក្រដាសប្រឡង',
                                      currentUser.name
                                    );
                                    setReviewingAppealId(null);
                                    onRefresh();
                                    showToast('បានរក្សាពិន្ទុដើម');
                                  }}
                                  className="px-3 py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-xl cursor-pointer"
                                >
                                  រក្សាពិន្ទុដើម
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReviewingAppealId(null)}
                                  className="px-3 py-2 bg-white border border-slate-300 text-slate-700 rounded-xl cursor-pointer"
                                >
                                  បិទ
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}

                  {visibleAppeals.length === 0 && (
                    <tr>
                      <td colSpan={isStaff ? 6 : 5} className="py-10 text-center text-slate-400 text-xs">
                        មិនទាន់មានសំណើសុំពិនិត្យពិន្ទុឡើងវិញទេ
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
