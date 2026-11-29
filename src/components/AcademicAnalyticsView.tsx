import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  AlertTriangle,
  Award,
  TrendingUp,
  Send,
  CheckCircle2,
  Users,
  BookOpen,
  ShieldAlert,
  Sparkles,
  Bot,
  RefreshCw,
  AlertCircle,
  CalendarClock,
} from 'lucide-react';
import {
  Student,
  SchoolClass,
  Subject,
  Exam,
  ExamResult,
  AttendanceRecord,
  StudentBehaviorRecord,
} from '../types/index.ts';
import { NavTab } from './Sidebar.tsx';
import { calculateAttendanceStats, checkAbsenceWarning, getTodayLocalStr } from '../utils/calculations.ts';
import { sendTelegramAlert } from '../services/telegram.ts';
import { storage } from '../services/storage.ts';
import { safeAvatar } from '../utils/avatar.ts';

interface AcademicAnalyticsViewProps {
  students: Student[];
  classes: SchoolClass[];
  subjects: Subject[];
  exams: Exam[];
  examResults: ExamResult[];
  attendanceRecords: AttendanceRecord[];
  behaviorRecords: StudentBehaviorRecord[];
  onRefresh: () => void;
  onNavigate: (tab: NavTab) => void;
  onRequireServerAuth?: () => void;
}

export const AcademicAnalyticsView: React.FC<AcademicAnalyticsViewProps> = ({
  students,
  classes,
  subjects,
  exams,
  examResults,
  attendanceRecords,
  behaviorRecords,
  onRefresh,
  onNavigate,
  onRequireServerAuth,
}) => {
  const defaultExamId = useMemo(() => {
    const withResults = exams.find((ex) => examResults.some((r) => r.examId === ex.id));
    return withResults?.id || exams[0]?.id || '';
  }, [exams, examResults]);

  const [selectedExamId, setSelectedExamId] = useState<string>(defaultExamId);
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [sendingStudentId, setSendingStudentId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [coachLoadingTarget, setCoachLoadingTarget] = useState<string | null>(null);
  const [coachError, setCoachError] = useState<string>('');
  const [coachPlan, setCoachPlan] = useState<{
    targetLabel: string;
    targetStudent?: (typeof atRiskStudents)[number];
    model: string;
    riskAnalysis: string;
    interventionSteps: string[];
    parentTelegramDraft: string;
    suggestedMeetingTopic: string;
  } | null>(null);
  const [coachSendingTelegram, setCoachSendingTelegram] = useState(false);

  const selectedExam = exams.find((e) => e.id === selectedExamId) || exams[0];
  const maxScorePerSub = selectedExam?.maxScorePerSubject || 50;

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (s.status !== 'កំពុងសិក្សា') return false;
      if (selectedClassFilter !== 'all' && s.classId !== selectedClassFilter) return false;
      return true;
    });
  }, [students, selectedClassFilter]);

  const examResultsForSelected = useMemo(() => {
    const studentIdSet = new Set(filteredStudents.map((s) => s.id));
    return examResults.filter(
      (r) =>
        (!selectedExamId || r.examId === selectedExamId) &&
        (selectedClassFilter === 'all' || studentIdSet.has(r.studentId))
    );
  }, [examResults, selectedExamId, selectedClassFilter, filteredStudents]);

  // Overall KPIs
  const kpis = useMemo(() => {
    const count = examResultsForSelected.length;
    if (count === 0) {
      return {
        avgScore: 0,
        passRate: 0,
        gradeABCount: 0,
        evaluatedCount: 0,
      };
    }
    const sumAvg = examResultsForSelected.reduce((acc, r) => acc + (r.average || 0), 0);
    const passed = examResultsForSelected.filter((r) => r.average >= maxScorePerSub * 0.5).length;
    const gradeAB = examResultsForSelected.filter(
      (r) => r.gradeLetter === 'A' || r.gradeLetter === 'B'
    ).length;

    return {
      avgScore: Number((sumAvg / count).toFixed(2)),
      passRate: Number(((passed / count) * 100).toFixed(1)),
      gradeABCount: gradeAB,
      evaluatedCount: count,
    };
  }, [examResultsForSelected, maxScorePerSub]);

  // Subject Difficulty Breakdown
  const subjectStats = useMemo(() => {
    return subjects
      .map((sub) => {
        const scores: number[] = [];
        const maxSub = selectedExam?.subjectMaxScores?.[sub.id] || maxScorePerSub;
        examResultsForSelected.forEach((r) => {
          if (r.scores && r.scores[sub.id] !== undefined) {
            scores.push(Number(r.scores[sub.id]) || 0);
          }
        });
        if (scores.length === 0) return null;
        const avg = Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2));
        const pct = Math.min(100, Number(((avg / maxSub) * 100).toFixed(1)));
        const passCount = scores.filter((s) => s >= maxSub * 0.5).length;
        const passRate = Number(((passCount / scores.length) * 100).toFixed(1));
        return {
          subject: sub,
          avg,
          maxSub,
          pct,
          passRate,
          samples: scores.length,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => a.pct - b.pct);
  }, [subjects, examResultsForSelected, selectedExam, maxScorePerSub]);

  // Class Leaderboard
  const classLeaderboard = useMemo(() => {
    return classes
      .map((cls) => {
        const clsStudents = students.filter((s) => s.classId === cls.id && s.status === 'កំពុងសិក្សា');
        const clsStudentIds = new Set(clsStudents.map((s) => s.id));
        const clsAtt = attendanceRecords.filter((r) => clsStudentIds.has(r.studentId));
        const attStats = calculateAttendanceStats(clsAtt);
        const clsResults = examResultsForSelected.filter((r) => clsStudentIds.has(r.studentId));
        const avgScore =
          clsResults.length > 0
            ? Number(
                (clsResults.reduce((acc, r) => acc + r.average, 0) / clsResults.length).toFixed(2)
              )
            : 0;
        const passRate =
          clsResults.length > 0
            ? Number(
                (
                  (clsResults.filter((r) => r.average >= maxScorePerSub * 0.5).length /
                    clsResults.length) *
                  100
                ).toFixed(1)
              )
            : 0;

        return {
          cls,
          studentCount: clsStudents.length,
          attendanceRate: attStats.attendanceRate,
          unexcused: attStats.absentNoPermission,
          avgScore,
          passRate,
        };
      })
      .sort((a, b) => b.avgScore - a.avgScore || b.attendanceRate - a.attendanceRate);
  }, [classes, students, attendanceRecords, examResultsForSelected, maxScorePerSub]);

  // At-Risk Early Warning Radar (Deterministic evaluation)
  const atRiskStudents = useMemo(() => {
    return filteredStudents
      .map((stu) => {
        const stuAtt = attendanceRecords.filter((r) => r.studentId === stu.id);
        const absenceWarning = checkAbsenceWarning(stuAtt, 2);
        const stuRes = examResultsForSelected.find((r) => r.studentId === stu.id);
        const stuBehaviors = behaviorRecords.filter((b) => b.studentId === stu.id);
        const disciplineScore = stuBehaviors.reduce(
          (acc, b) => acc + (b.type === 'merit' ? b.points : -b.points),
          0
        );

        const reasons: string[] = [];
        let riskScore = 0;

        if (absenceWarning.unexcusedCount >= 2) {
          reasons.push(`អវត្តមានឥតច្បាប់ ${absenceWarning.unexcusedCount} លើក`);
          riskScore += absenceWarning.unexcusedCount * 2;
        }
        if (stuRes && stuRes.average < maxScorePerSub * 0.5) {
          reasons.push(`មធ្យមភាគទាប (${stuRes.average}/${maxScorePerSub})`);
          riskScore += 3;
        }
        if (disciplineScore < 0) {
          reasons.push(`ពិន្ទុវិន័យដក (${disciplineScore})`);
          riskScore += 2;
        }

        if (reasons.length === 0) return null;

        const severity: 'high' | 'medium' = riskScore >= 5 || reasons.length >= 2 ? 'high' : 'medium';
        const clsName = classes.find((c) => c.id === stu.classId)?.name || stu.classId;
        const summary = `សិស្ស ${stu.khmerName} (${clsName}) ត្រូវការការយកចិត្តទុកដាក់បន្ថែម ដោយសារ ${reasons.join(' និង ')}។ គួរទាក់ទងអាណាព្យាបាល (${stu.parentPhone || 'គ្មានលេខ'}) ដើម្បីតាមដានរួមគ្នា។`;

        return {
          student: stu,
          className: clsName,
          reasons,
          severity,
          riskScore,
          average: stuRes?.average,
          unexcusedCount: absenceWarning.unexcusedCount,
          disciplineScore,
          summary,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.riskScore - a.riskScore);
  }, [filteredStudents, attendanceRecords, examResultsForSelected, behaviorRecords, classes, maxScorePerSub]);

  const handleDispatchWarning = async (item: (typeof atRiskStudents)[number]) => {
    setSendingStudentId(item.student.id);
    const msg = `⚠️ <b>ដំណឹងតាមដានការសិក្សា (Early Warning)</b>\nសិស្ស៖ <b>${item.student.khmerName}</b> (${item.className})\nមូលហេតុ៖ ${item.reasons.join(', ')}\nសេចក្ដីសង្ខេប៖ ${item.summary}`;
    const res = await sendTelegramAlert(msg);
    setSendingStudentId(null);
    onRefresh();
    setToastMsg(
      res.ok
        ? `បានផ្ញើសារជូនដំណឹងអំពីសិស្ស ${item.student.khmerName} ទៅ Telegram & ប្រវត្តិជូនដំណឹងរួចរាល់!`
        : `បានកត់ត្រាសារក្នុងប្រព័ន្ធសម្រាប់ ${item.student.khmerName} (${res.description || 'Offline'})`
    );
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleAnalyzeAtRiskWithAi = async (targetItems: (typeof atRiskStudents), singleItem?: (typeof atRiskStudents)[number]) => {
    if (targetItems.length === 0 || coachLoadingTarget) return;
    setCoachError('');
    if (!storage.hasServerAuth()) {
      setCoachError('សូមផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន ដើម្បីឱ្យ AI វិភាគសិស្សប្រឈម');
      onRequireServerAuth?.();
      return;
    }

    const targetKey = singleItem ? singleItem.student.id : 'batch';
    setCoachLoadingTarget(targetKey);

    try {
      const res = await fetch('/api/ai/early-warning', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          examTitle: selectedExam?.title || 'ការវាយតម្លៃសិក្សា',
          students: targetItems.slice(0, 5).map((item) => ({
            name: item.student.khmerName,
            studentId: item.student.studentId,
            className: item.className,
            average: item.average ?? null,
            maxScore: maxScorePerSub,
            unexcusedCount: item.unexcusedCount,
            disciplineScore: item.disciplineScore,
            reasons: item.reasons,
            parentName: item.student.parentName,
            parentPhone: item.student.parentPhone,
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
        setCoachError(data?.error || 'សម័យប្រើប្រាស់អស់សុពលភាព។ សូមចូលគណនីឡើងវិញ។');
        onRequireServerAuth?.();
        return;
      }

      if (!data || !res.ok || !data?.ok) {
        setCoachError(data?.error || `កំហុសពី Server (${res.status})`);
        return;
      }

      setCoachPlan({
        targetLabel: singleItem
          ? `${singleItem.student.khmerName} (${singleItem.className})`
          : `សិស្សប្រឈមកំពូល ${Math.min(5, targetItems.length)} នាក់`,
        targetStudent: singleItem,
        model: data.model || '',
        riskAnalysis: data.riskAnalysis,
        interventionSteps: data.interventionSteps || [],
        parentTelegramDraft: data.parentTelegramDraft || '',
        suggestedMeetingTopic: data.suggestedMeetingTopic || '',
      });
    } catch (err: any) {
      setCoachError(err?.message || 'មិនអាចតភ្ជាប់ទៅកាន់ AI Server បានទេ');
    } finally {
      setCoachLoadingTarget(null);
    }
  };

  const handleSendCoachTelegram = async () => {
    if (!coachPlan?.parentTelegramDraft || coachSendingTelegram) return;
    setCoachSendingTelegram(true);
    const res = await sendTelegramAlert(coachPlan.parentTelegramDraft);
    setCoachSendingTelegram(false);
    onRefresh();
    setToastMsg(
      res.ok
        ? `បានផ្ញើសារអន្តរាគមន៍ AI ទៅកាន់ Telegram រួចរាល់!`
        : `បានកត់ត្រាសារក្នុងប្រព័ន្ធ (${res.description || 'Offline'})`
    );
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleScheduleCoachMeeting = () => {
    if (!coachPlan?.targetStudent) return;
    const target = coachPlan.targetStudent;
    const currentUser = storage.getCurrentSession();
    storage.savePtMeeting(
      {
        studentId: target.student.id,
        studentName: target.student.khmerName,
        className: target.className,
        parentName: target.student.parentName || 'អាណាព្យាបាល',
        teacherName: currentUser?.name || 'គ្រូបន្ទុកថ្នាក់',
        meetingDate: getTodayLocalStr(),
        meetingTime: '09:00',
        topic: coachPlan.suggestedMeetingTopic || 'ពិភាក្សាជួយសង្គ្រោះការសិក្សាសិស្ស',
        status: 'scheduled',
        createdBy: currentUser?.name || 'AI Intervention Coach',
      },
      currentUser?.name || 'រដ្ឋបាល'
    );
    onRefresh();
    setToastMsg(`បានកត់ត្រា «ជំនួបអាណាព្យាបាល» សម្រាប់ ${target.student.khmerName} រួចរាល់!`);
    setTimeout(() => setToastMsg(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-blue-900 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold font-moul text-slate-900">
                ការវិភាគលទ្ធផលសិក្សា និងប្រព័ន្ធប្រកាសអាសន្នសិស្សប្រឈម (Academic Analytics)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              វិភាគអត្រាជាប់-ធ្លាក់ ពិន្ទុមុខវិជ្ជា តារាងប្រៀបធៀបថ្នាក់ និងស្វែងរកសិស្សប្រឈមការបោះបង់ការសិក្សា
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>

            <select
              value={selectedClassFilter}
              onChange={(e) => setSelectedClassFilter(e.target.value)}
              className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
            >
              <option value="all">គ្រប់ថ្នាក់ទាំងអស់</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>អត្រាជាប់ការប្រឡង</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1.5">{kpis.passRate}%</div>
          <div className="text-[11px] text-slate-400 mt-1">
            សិស្សបានវាយតម្លៃ {kpis.evaluatedCount} នាក់
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>មធ្យមភាគរួមសាលា</span>
            <BookOpen className="w-4 h-4 text-blue-800" />
          </div>
          <div className="text-2xl font-bold text-blue-950 mt-1.5">
            {kpis.avgScore} <span className="text-xs text-slate-400">/ {maxScorePerSub}</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">ផ្អែកលើលទ្ធផលប្រឡងជ្រើសរើស</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>សិស្សនិទ្ទេស A & B</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1.5">{kpis.gradeABCount} នាក់</div>
          <div className="text-[11px] text-slate-400 mt-1">លទ្ធផលល្អប្រសើរ និងល្អណាស់</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-rose-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-rose-700 font-semibold">
            <span>សិស្សប្រឈម (At-Risk)</span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-700 mt-1.5">{atRiskStudents.length} នាក់</div>
          <div className="text-[11px] text-rose-500 mt-1">អវត្តមាន ឬពិន្ទុទាប / វិន័យ</div>
        </div>
      </div>

      {/* Subject Performance + Class Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">ការវិភាគពិន្ទុតាមមុខវិជ្ជា</h3>
            <span className="text-[11px] text-slate-500">រៀបពីមុខវិជ្ជាពិន្ទុទាបទៅខ្ពស់</span>
          </div>

          <div className="space-y-3">
            {subjectStats.map((st) => (
              <div key={st.subject.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">{st.subject.nameKm}</span>
                  <span className="text-slate-600">
                    មធ្យមភាគ <strong>{st.avg}</strong>/{st.maxSub} · ជាប់ {st.passRate}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      st.pct >= 75
                        ? 'bg-emerald-500'
                        : st.pct >= 50
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${st.pct}%` }}
                  />
                </div>
              </div>
            ))}
            {subjectStats.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                មិនទាន់មានទិន្នន័យពិន្ទុសម្រាប់ការប្រឡងនេះទេ
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">តារាងប្រៀបធៀបលទ្ធផលតាមថ្នាក់</h3>
            <button
              type="button"
              onClick={() => onNavigate('grades')}
              className="text-[11px] text-blue-800 font-semibold hover:underline cursor-pointer"
            >
              ទៅកាន់ពិន្ទុ →
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-black text-black bg-white">
              <thead className="bg-[#ffff00] text-black">
                <tr>
                  <th className="border border-black py-2 px-2 font-bold text-center w-12">ល.រ</th>
                  <th className="border border-black py-2 px-3 font-bold">ថ្នាក់</th>
                  <th className="border border-black py-2 px-2 font-bold text-center">សិស្ស</th>
                  <th className="border border-black py-2 px-2 font-bold text-center">វត្តមាន</th>
                  <th className="border border-black py-2 px-2 font-bold text-center">មធ្យមភាគ</th>
                  <th className="border border-black py-2 px-2 font-bold text-center">អត្រាជាប់</th>
                </tr>
              </thead>
              <tbody>
                {classLeaderboard.map((row, idx) => (
                  <tr key={row.cls.id} className="hover:bg-amber-50/40">
                    <td className="border border-black py-2 px-2 text-center font-english tabular-nums">
                      {String(idx + 1).padStart(3, '0')}
                    </td>
                    <td className="border border-black py-2 px-3 font-bold text-black">{row.cls.name}</td>
                    <td className="border border-black py-2 px-2 text-center text-black font-english tabular-nums">{row.studentCount}</td>
                    <td className="border border-black py-2 px-2 text-center font-semibold text-emerald-700 font-english tabular-nums">
                      {row.attendanceRate}%
                    </td>
                    <td className="border border-black py-2 px-2 text-center font-bold text-blue-900 font-english tabular-nums">{row.avgScore}</td>
                    <td className="border border-black py-2 px-2 text-center font-semibold text-black font-english tabular-nums">{row.passRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* At-Risk Early Warning Radar */}
      <div className="bg-white rounded-2xl border border-rose-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-rose-100">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                ប្រព័ន្ធប្រកាសអាសន្នសិស្សប្រឈម (Early Warning Radar)
              </h3>
              <p className="text-[11px] text-slate-500">
                រកឃើញសិស្សមានអវត្តមានឥតច្បាប់ ≥ ២ លើក មធ្យមភាគក្រោម ៥០% ឬពិន្ទុវិន័យអវិជ្ជមាន
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {atRiskStudents.length > 0 && (
              <button
                type="button"
                disabled={coachLoadingTarget !== null}
                onClick={() => handleAnalyzeAtRiskWithAi(atRiskStudents)}
                className="px-3.5 py-1.5 bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {coachLoadingTarget === 'batch' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>
                  {coachLoadingTarget === 'batch' ? 'AI កំពុងវិភាគ...' : 'វិភាគផែនការជួយសង្គ្រោះ AI'}
                </span>
              </button>
            )}
            <span className="px-3 py-1 text-xs font-bold rounded-full bg-rose-100 text-rose-800 w-fit">
              រកឃើញ {atRiskStudents.length} នាក់
            </span>
          </div>
        </div>

        {coachError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{coachError}</span>
          </div>
        )}

        {coachPlan && (
          <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-blue-950 shrink-0" />
                <span className="text-xs font-bold text-slate-900">
                  ផែនការអន្តរាគមន៍ AI (Intervention Coach) — {coachPlan.targetLabel}
                </span>
              </div>
              {coachPlan.model && (
                <span className="text-[10px] font-mono text-slate-400">Gemini ({coachPlan.model})</span>
              )}
            </div>

            <div className="text-xs text-slate-800 leading-relaxed">
              <strong className="text-blue-950">ការវិភាគមូលហេតុ៖ </strong>
              {coachPlan.riskAnalysis}
            </div>

            {coachPlan.interventionSteps.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-800">ជំហានអនុវត្ត ៧ ថ្ងៃខាងមុខ៖</div>
                <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
                  {coachPlan.interventionSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
              </div>
            )}

            {coachPlan.parentTelegramDraft && (
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-[11px] font-bold text-slate-700">ព្រាងសារជូនអាណាព្យាបាល៖</div>
                <textarea
                  rows={3}
                  value={coachPlan.parentTelegramDraft}
                  onChange={(e) =>
                    setCoachPlan((prev) =>
                      prev ? { ...prev, parentTelegramDraft: e.target.value } : prev
                    )
                  }
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800"
                />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {coachPlan.targetStudent && (
                    <button
                      type="button"
                      onClick={handleScheduleCoachMeeting}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-[11px] font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5 text-blue-900" />
                      <span>ណាត់ជួបអាណាព្យាបាល</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={coachSendingTelegram}
                    onClick={handleSendCoachTelegram}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{coachSendingTelegram ? 'កំពុងផ្ញើ...' : 'ផ្ញើ Telegram តាមព្រាង AI'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {atRiskStudents.map((item) => (
            <div
              key={item.student.id}
              className={`p-4 rounded-xl border space-y-2.5 ${
                item.severity === 'high'
                  ? 'bg-rose-50/70 border-rose-200'
                  : 'bg-amber-50/60 border-amber-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src={safeAvatar(item.student.photo, item.student.khmerName)}
                    alt={item.student.khmerName}
                    className="w-10 h-10 rounded-full object-cover border border-white shadow-xs"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {item.student.khmerName} ({item.student.studentId})
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {item.className} · អាណាព្យាបាល៖ {item.student.parentName} ({item.student.parentPhone || '—'})
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full shrink-0 ${
                    item.severity === 'high'
                      ? 'bg-rose-600 text-white'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {item.severity === 'high' ? 'កម្រិតខ្ពស់' : 'គួរតាមដាន'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {item.reasons.map((r, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 text-[10px] font-semibold bg-white border border-slate-200 rounded-md text-slate-700"
                  >
                    • {r}
                  </span>
                ))}
              </div>

              <p className="text-[11px] text-slate-700 bg-white/80 p-2.5 rounded-lg border border-slate-200/70 leading-relaxed">
                {item.summary}
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={coachLoadingTarget !== null}
                  onClick={() => handleAnalyzeAtRiskWithAi([item], item)}
                  className="px-3 py-1.5 text-[11px] font-bold bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 text-blue-950 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {coachLoadingTarget === item.student.id ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-900" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  )}
                  <span>
                    {coachLoadingTarget === item.student.id ? 'កំពុងវិភាគ...' : 'វិភាគផែនការ AI'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={sendingStudentId === item.student.id}
                  onClick={() => handleDispatchWarning(item)}
                  className="px-3 py-1.5 text-[11px] font-bold bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {sendingStudentId === item.student.id
                      ? 'កំពុងផ្ញើ...'
                      : 'ផ្ញើដំណឹងជូនអាណាព្យាបាល (Telegram)'}
                  </span>
                </button>
              </div>
            </div>
          ))}

          {atRiskStudents.length === 0 && (
            <div className="col-span-2 py-10 text-center text-xs text-emerald-700 bg-emerald-50/50 rounded-xl border border-emerald-100">
              <Users className="w-8 h-8 mx-auto text-emerald-500 mb-1" />
              ល្អណាស់! មិនមានសិស្សស្ថិតក្នុងកម្រិតប្រឈមនៅក្នុងថ្នាក់ដែលបានជ្រើសរើសទេ។
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
