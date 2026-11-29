import React, { useMemo, useState } from 'react';
import {
  TrendingDown,
  TrendingUp,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Send,
  Megaphone,
  CheckCircle2,
  BookOpen,
  Users,
  ShieldAlert,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import { sendTelegramAlert } from '../services/telegram.ts';
import { User } from '../types/index.ts';
import { getTodayLocalStr } from '../utils/calculations.ts';
import { AiFormattedText } from './AiFormattedText.tsx';

interface TrendAnalyticsPanelProps {
  currentUser: User;
  onRequireServerAuth?: () => void;
}

interface TrendAiInsight {
  model: string;
  headlineKm: string;
  overallRiskLevel: 'low' | 'medium' | 'high';
  cohortForecastKm: string;
  criticalDropsInsightKm: string;
  classActionPlans: Array<{
    className: string;
    weakSubjects: string;
    priorityActionKm: string;
  }>;
  examReadinessPlanKm: string;
  telegramAlertDraftKm: string;
  noticeDraftKm: string;
}

export const TrendAnalyticsPanel: React.FC<TrendAnalyticsPanelProps> = ({
  currentUser,
  onRequireServerAuth,
}) => {
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [insight, setInsight] = useState<TrendAiInsight | null>(null);

  const students = storage.getStudents().filter((s) => s.status !== 'បោះបង់');
  const classes = storage.getClasses();
  const subjects = storage.getSubjects();
  const exams = [...storage.getExams()].sort((a, b) =>
    String(a.date || '').localeCompare(String(b.date || ''))
  );
  const examResults = exams.flatMap((ex) => storage.getExamResults(ex.id));
  const attendanceRecords = storage.getAttendanceRecords();

  const analyticsDigest = useMemo(() => {
    const classMap = new Map(classes.map((c) => [c.id, c]));
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const examMap = new Map(exams.map((e) => [e.id, e]));

    const scopedClasses =
      gradeFilter === 'all' ? classes : classes.filter((c) => c.gradeLevel === gradeFilter);
    const scopedClassIds = new Set(scopedClasses.map((c) => c.id));
    const scopedStudents = students.filter((s) => scopedClassIds.has(s.classId));
    const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));

    // Per-student chronological exam averages to detect sudden drops (>= 6%)
    const examAvgByStudent = new Map<
      string,
      Array<{ examId: string; examTitle: string; date: string; avgPercent: number }>
    >();

    for (const ex of exams) {
      const rowsByStu = new Map<string, { sumRatio: number; count: number }>();
      for (const er of examResults) {
        if (er.examId !== ex.id || !scopedStudentIds.has(er.studentId)) continue;
        for (const [sbjId, rawScore] of Object.entries(er.scores || {})) {
          const maxPt = Number(ex.subjectMaxScores?.[sbjId] || ex.maxScorePerSubject) || 100;
          const pct = maxPt > 0 ? Math.min(100, (Number(rawScore) / maxPt) * 100) : 0;
          const cur = rowsByStu.get(er.studentId) || { sumRatio: 0, count: 0 };
          cur.sumRatio += pct;
          cur.count += 1;
          rowsByStu.set(er.studentId, cur);
        }
      }
      for (const [stuId, stat] of rowsByStu.entries()) {
        const list = examAvgByStudent.get(stuId) || [];
        list.push({
          examId: ex.id,
          examTitle: ex.title,
          date: ex.date || '',
          avgPercent: Number((stat.sumRatio / stat.count).toFixed(1)),
        });
        examAvgByStudent.set(stuId, list);
      }
    }

    const suddenDrops: Array<{
      studentId: string;
      studentName: string;
      className: string;
      prevExam: string;
      latestExam: string;
      prevPercent: number;
      latestPercent: number;
      dropPercent: number;
    }> = [];

    for (const stu of scopedStudents) {
      const series = examAvgByStudent.get(stu.id);
      if (!series || series.length < 2) continue;
      const prev = series[series.length - 2];
      const latest = series[series.length - 1];
      const drop = Number((prev.avgPercent - latest.avgPercent).toFixed(1));
      if (drop >= 6) {
        suddenDrops.push({
          studentId: stu.id,
          studentName: stu.khmerName,
          className: classMap.get(stu.classId)?.name || '',
          prevExam: prev.examTitle,
          latestExam: latest.examTitle,
          prevPercent: prev.avgPercent,
          latestPercent: latest.avgPercent,
          dropPercent: drop,
        });
      }
    }
    suddenDrops.sort((a, b) => b.dropPercent - a.dropPercent);

    // Subject Mastery across scoped students
    const sbjAgg = new Map<string, { sumPct: number; count: number; passCount: number }>();
    for (const er of examResults) {
      if (!scopedStudentIds.has(er.studentId)) continue;
      const ex = examMap.get(er.examId);
      for (const [sbjId, rawScore] of Object.entries(er.scores || {})) {
        const maxPt = Number(ex?.subjectMaxScores?.[sbjId] || ex?.maxScorePerSubject) || 100;
        const pct = maxPt > 0 ? Math.min(100, (Number(rawScore) / maxPt) * 100) : 0;
        const cur = sbjAgg.get(sbjId) || { sumPct: 0, count: 0, passCount: 0 };
        cur.sumPct += pct;
        cur.count += 1;
        if (pct >= 50) cur.passCount += 1;
        sbjAgg.set(sbjId, cur);
      }
    }

    const subjectMastery = Array.from(sbjAgg.entries())
      .map(([sbjId, stat]) => ({
        subjectId: sbjId,
        subjectName: subjectMap.get(sbjId)?.nameKm || sbjId,
        avgPercent: Number((stat.sumPct / stat.count).toFixed(1)),
        passRatePercent: Math.round((stat.passCount / stat.count) * 100),
        entries: stat.count,
      }))
      .sort((a, b) => a.avgPercent - b.avgPercent);

    // Class Cohort Performance
    const classTrends = scopedClasses.map((cls) => {
      const clsStudents = scopedStudents.filter((s) => s.classId === cls.id);
      const clsIds = new Set(clsStudents.map((s) => s.id));
      const clsAtt = attendanceRecords.filter((r) => clsIds.has(r.studentId));
      const presentCnt = clsAtt.filter((r) => r.status === 'present' || r.status === 'late').length;
      const attendanceRate = clsAtt.length > 0 ? Math.round((presentCnt / clsAtt.length) * 100) : null;

      const clsScores = examResults.filter((er) => clsIds.has(er.studentId));
      let sumPct = 0;
      let scoreCount = 0;
      const weakMap = new Map<string, { sum: number; cnt: number }>();
      for (const er of clsScores) {
        const ex = examMap.get(er.examId);
        for (const [sbjId, rawScore] of Object.entries(er.scores || {})) {
          const maxPt = Number(ex?.subjectMaxScores?.[sbjId] || ex?.maxScorePerSubject) || 100;
          const pct = maxPt > 0 ? Math.min(100, (Number(rawScore) / maxPt) * 100) : 0;
          sumPct += pct;
          scoreCount += 1;
          const w = weakMap.get(sbjId) || { sum: 0, cnt: 0 };
          w.sum += pct;
          w.cnt += 1;
          weakMap.set(sbjId, w);
        }
      }
      const avgPercent =
        scoreCount > 0 ? Number((sumPct / scoreCount).toFixed(1)) : null;
      const weakestSbj = Array.from(weakMap.entries())
        .map(([sid, st]) => ({
          name: subjectMap.get(sid)?.nameKm || sid,
          avg: Number((st.sum / st.cnt).toFixed(1)),
        }))
        .sort((a, b) => a.avg - b.avg)[0];

      const dropsInClass = suddenDrops.filter((d) => d.className === cls.name).length;

      return {
        classId: cls.id,
        className: cls.name,
        gradeLevel: cls.gradeLevel,
        studentCount: clsStudents.length,
        attendanceRatePercent: attendanceRate,
        avgPercent,
        weakestSubject: weakestSbj ? `${weakestSbj.name} (${weakestSbj.avg}%)` : '—',
        suddenDropsCount: dropsInClass,
      };
    });

    return {
      gradeFilter,
      totalStudents: scopedStudents.length,
      totalExams: exams.length,
      totalScoreEntries: examResults.filter((er) => scopedStudentIds.has(er.studentId)).length,
      suddenDrops: suddenDrops.slice(0, 15),
      subjectMastery,
      classTrends,
    };
  }, [gradeFilter, classes, subjects, students, exams, examResults, attendanceRecords]);

  const gradeOptions = useMemo(() => {
    return Array.from(new Set(classes.map((c) => c.gradeLevel).filter(Boolean))).sort();
  }, [classes]);

  const runAiTrendForecast = async () => {
    setErrorMsg('');
    setStatusMsg('');
    if (!storage.hasServerAuth()) {
      setErrorMsg('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន');
      onRequireServerAuth?.();
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/ai/trend-analytics', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({ analyticsDigest }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        onRequireServerAuth?.();
        setErrorMsg(data?.error || 'សូមចូលគណនីឡើងវិញ');
        return;
      }
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || `កំហុស AI (${res.status})`);
        return;
      }
      setInsight(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចតភ្ជាប់ទៅ AI Server បានទេ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 font-khmer">
      {/* Control Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-900" />
            <span>វិភាគនិន្នាការពិន្ទុ និងព្យាករណ៍ហានិភ័យតាមកម្រិតថ្នាក់ (Predictive Cohort)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            ទិន្នន័យកំពុងវិភាគ៖ សិស្ស {analyticsDigest.totalStudents} នាក់ · សម័យប្រឡង {analyticsDigest.totalExams} · ពិន្ទុ {analyticsDigest.totalScoreEntries} កំណត់ត្រា
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold"
          >
            <option value="all">គ្រប់កម្រិតថ្នាក់ទាំងអស់</option>
            {gradeOptions.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={loading}
            onClick={runAiTrendForecast}
            className="px-4 py-2.5 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
            ) : (
              <Sparkles className="w-4 h-4 text-amber-400" />
            )}
            <span>{loading ? 'កំពុងព្យាករណ៍...' : 'វិភាគ & ព្យាករណ៍ដោយ AI'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Deterministic Cohort Metrics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Sudden Score Drops Table */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4 text-rose-600" />
              <span>សិស្សធ្លាក់ពិន្ទុគំហុករវាងការប្រឡង ២ លើកចុងក្រោយ ({analyticsDigest.suddenDrops.length})</span>
            </h3>
            <span className="text-[11px] text-slate-500">ធ្លាក់ ≥ ៦%</span>
          </div>

          {analyticsDigest.suddenDrops.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              មិនទាន់រកឃើញសិស្សធ្លាក់ពិន្ទុគំហុក (ឬត្រូវការលទ្ធផលប្រឡងយ៉ាងតិច ២ សម័យកាល)
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                    <th className="py-2 px-2.5">សិស្ស · ថ្នាក់</th>
                    <th className="py-2 px-2.5 text-right tabular-nums">មុន</th>
                    <th className="py-2 px-2.5 text-right tabular-nums">ថ្មីៗ</th>
                    <th className="py-2 px-2.5 text-right tabular-nums">ប្រែប្រួល</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analyticsDigest.suddenDrops.slice(0, 8).map((d) => (
                    <tr key={d.studentId}>
                      <td className="py-2 px-2.5">
                        <div className="font-bold text-slate-900">{d.studentName}</div>
                        <div className="text-[10px] text-slate-500">{d.className}</div>
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-600">
                        {d.prevPercent}%
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                        {d.latestPercent}%
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-rose-600">
                        -{d.dropPercent}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Weakest Subjects Leaderboard */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-blue-900" />
              <span>កម្រិតសម្រេចបានតាមមុខវិជ្ជា (រៀបពីខ្សោយទៅខ្លាំង)</span>
            </h3>
            <span className="text-[11px] text-slate-500">អត្រាជាប់ ≥ ៥០%</span>
          </div>

          {analyticsDigest.subjectMastery.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              មិនទាន់មានទិន្នន័យពិន្ទុតាមមុខវិជ្ជានៅឡើយទេ
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {analyticsDigest.subjectMastery.map((sbj) => (
                <div
                  key={sbj.subjectId}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900">{sbj.subjectName}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-700">
                      មធ្យម <strong>{sbj.avgPercent}%</strong> · ជាប់ {sbj.passRatePercent}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        sbj.avgPercent < 50
                          ? 'bg-rose-600'
                          : sbj.avgPercent < 65
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(4, sbj.avgPercent))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Class Cohort Summary Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
          <Users className="w-4 h-4 text-blue-900" />
          <span>សង្ខេបស្ថានភាពតាមថ្នាក់រៀន ({analyticsDigest.classTrends.length} ថ្នាក់)</span>
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                <th className="py-2.5 px-3">ថ្នាក់</th>
                <th className="py-2.5 px-3 text-right tabular-nums">សិស្ស</th>
                <th className="py-2.5 px-3 text-right tabular-nums">អត្រាវត្តមាន</th>
                <th className="py-2.5 px-3 text-right tabular-nums">មធ្យមភាគពិន្ទុ</th>
                <th className="py-2.5 px-3">មុខវិជ្ជាត្រូវពង្រឹង</th>
                <th className="py-2.5 px-3 text-right tabular-nums">ធ្លាក់គំហុក</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analyticsDigest.classTrends.map((cls) => (
                <tr key={cls.classId}>
                  <td className="py-2.5 px-3 font-bold text-slate-900">{cls.className}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{cls.studentCount}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {cls.attendanceRatePercent !== null ? `${cls.attendanceRatePercent}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-blue-900">
                    {cls.avgPercent !== null ? `${cls.avgPercent}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{cls.weakestSubject}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-600">
                    {cls.suddenDropsCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* AI Predictive Narrative & Action Dispatch */}
      {insight && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  កម្រិតហានិភ័យសិក្សា៖{' '}
                  <strong
                    className={
                      insight.overallRiskLevel === 'high'
                        ? 'text-rose-700'
                        : insight.overallRiskLevel === 'medium'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }
                  >
                    {insight.overallRiskLevel === 'high'
                      ? 'ខ្ពស់ (ត្រូវអន្តរាគមន៍បន្ទាន់)'
                      : insight.overallRiskLevel === 'medium'
                      ? 'មធ្យម (ត្រូវតាមដាន)'
                      : 'ទាប (ដំណើរការល្អ)'}
                  </strong>{' '}
                  · {insight.model}
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-1">{insight.headlineKm}</h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  storage.saveAnnouncement(
                    {
                      title: insight.headlineKm || 'ផែនការបំប៉នលទ្ធផលសិក្សា',
                      content: insight.noticeDraftKm || insight.examReadinessPlanKm,
                      category: 'exam',
                      audience: 'teachers',
                      isPinned: false,
                      publishDate: getTodayLocalStr(),
                      authorId: currentUser.id,
                      authorName: currentUser.name,
                      sentToTelegram: false,
                    },
                    currentUser.name
                  );
                  setStatusMsg('បានបង្ហោះផែនការបំប៉នទៅលើ «ក្ដារប្រកាស» ដោយជោគជ័យ');
                }}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>បង្ហោះលើក្ដារប្រកាស</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await sendTelegramAlert(
                    `📊 [${insight.headlineKm}]\n\n${insight.telegramAlertDraftKm}`
                  );
                  setStatusMsg(
                    res.ok
                      ? 'បានផ្ញើរបាយការណ៍ព្យាករណ៍ទៅកាន់ Telegram ដោយជោគជ័យ'
                      : res.description || 'មិនអាចផ្ញើ Telegram បានទេ'
                  );
                }}
                className="px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ផ្ញើ Telegram</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="font-bold text-blue-950">ការព្យាករណ៍លទ្ធផលទូទៅ</div>
              <AiFormattedText text={insight.cohortForecastKm} className="text-slate-700" />
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="font-bold text-rose-900">ការវិភាគសិស្សធ្លាក់ពិន្ទុគំហុក</div>
              <AiFormattedText text={insight.criticalDropsInsightKm} className="text-slate-700" />
            </div>
          </div>

          {insight.classActionPlans.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-900">ផែនការសកម្មភាពតាមថ្នាក់រៀន</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {insight.classActionPlans.map((plan, idx) => (
                  <div key={idx} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                    <div className="font-bold text-slate-900">
                      {plan.className} · <span className="text-amber-800">{plan.weakSubjects}</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{plan.priorityActionKm}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs space-y-1.5">
            <div className="font-bold text-blue-950">យុទ្ធសាស្ត្រត្រៀមប្រឡងបាក់ឌុប / ឌីប្លូម & ឆមាស</div>
            <AiFormattedText text={insight.examReadinessPlanKm} className="text-slate-800" />
          </div>
        </div>
      )}
    </div>
  );
};
