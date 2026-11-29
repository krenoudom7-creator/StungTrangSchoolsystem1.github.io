import React, { useState, useEffect, useMemo } from 'react';
import {
  UserCheck,
  Calendar,
  Clock,
  Save,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  Trash2,
  Sparkles,
  Bot,
  AlertCircle,
  UserPlus,
} from 'lucide-react';
import {
  Teacher,
  SchoolClass,
  User,
  TeacherAttendanceStatus,
  TeacherAttendanceRecord,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { formatKhmerDate, getTodayLocalStr } from '../utils/calculations.ts';
import { safeAvatar } from '../utils/avatar.ts';

interface TeacherAttendanceViewProps {
  teachers: Teacher[];
  classes: SchoolClass[];
  currentUser: User;
  onRefresh: () => void;
  onRequireServerAuth?: () => void;
}

interface DraftEntry {
  status: TeacherAttendanceStatus;
  hoursTaught: number;
  substituteTeacherId: string;
  classId: string;
  notes: string;
}

const STATUS_OPTIONS: Array<{ value: TeacherAttendanceStatus; label: string; badge: string }> = [
  { value: 'present', label: 'មានវត្តមាន', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { value: 'late', label: 'មកយឺត', badge: 'bg-orange-100 text-orange-800 border-orange-200' },
  { value: 'absent_permission', label: 'ច្បាប់សម្រាក', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'absent_no_permission', label: 'អវត្តមានឥតច្បាប់', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  { value: 'mission', label: 'បេសកកម្ម', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
];

export const TeacherAttendanceView: React.FC<TeacherAttendanceViewProps> = ({
  teachers,
  classes,
  currentUser,
  onRefresh,
  onRequireServerAuth,
}) => {
  const [activeTab, setActiveTab] = useState<'daily' | 'monthly'>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayLocalStr());
  const [session, setSession] = useState<'ព្រឹក' | 'រសៀល' | 'ពេញមួយថ្ងៃ'>('ព្រឹក');
  const [monthPrefix, setMonthPrefix] = useState<string>(() => getTodayLocalStr().slice(0, 7));
  const [drafts, setDrafts] = useState<Record<string, DraftEntry>>({});
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [subAiLoading, setSubAiLoading] = useState(false);
  const [subAiError, setSubAiError] = useState('');
  const [subAiResult, setSubAiResult] = useState<{
    summaryKm: string;
    model: string;
    recommendations: Array<{
      absentTeacherId: string;
      absentTeacherName: string;
      recommendedTeacherId: string;
      recommendedTeacherName: string;
      targetClassId?: string;
      targetClassName?: string;
      matchScoreLabel?: string;
      reasonKm: string;
    }>;
  } | null>(null);

  const allRecords = storage.getTeacherAttendance();

  useEffect(() => {
    const existingForDate = storage.getTeacherAttendance({ date: selectedDate }).filter(
      (r) => r.session === session
    );
    const nextDrafts: Record<string, DraftEntry> = {};
    teachers.forEach((t) => {
      const found = existingForDate.find((r) => r.teacherId === t.id);
      if (found) {
        nextDrafts[t.id] = {
          status: found.status,
          hoursTaught: found.hoursTaught,
          substituteTeacherId: found.substituteTeacherId || '',
          classId: found.classId || '',
          notes: found.notes || '',
        };
      } else {
        nextDrafts[t.id] = {
          status: 'present',
          hoursTaught: session === 'ពេញមួយថ្ងៃ' ? 6 : 4,
          substituteTeacherId: '',
          classId: t.assignedClassId || '',
          notes: '',
        };
      }
    });
    setDrafts(nextDrafts);
  }, [selectedDate, session, teachers, allRecords.length]);

  const updateDraft = (teacherId: string, patch: Partial<DraftEntry>) => {
    setDrafts((prev) => ({
      ...prev,
      [teacherId]: {
        ...(prev[teacherId] || {
          status: 'present',
          hoursTaught: 4,
          substituteTeacherId: '',
          classId: '',
          notes: '',
        }),
        ...patch,
      },
    }));
  };

  const handleSaveBatch = () => {
    const entries = teachers.map((t) => {
      const d = drafts[t.id] || {
        status: 'present' as TeacherAttendanceStatus,
        hoursTaught: 4,
        substituteTeacherId: '',
        classId: '',
        notes: '',
      };
      const subTeacher = teachers.find((x) => x.id === d.substituteTeacherId);
      const cls = classes.find((c) => c.id === d.classId);
      return {
        teacherId: t.id,
        teacherName: t.name,
        status: d.status,
        hoursTaught: d.status === 'present' || d.status === 'late' ? Number(d.hoursTaught) || 0 : 0,
        substituteTeacherId: d.status !== 'present' && d.substituteTeacherId ? d.substituteTeacherId : undefined,
        substituteTeacherName: d.status !== 'present' && subTeacher ? subTeacher.name : undefined,
        classId: d.classId || undefined,
        className: cls?.name || undefined,
        notes: d.notes,
      };
    });

    const count = storage.saveTeacherAttendanceBatch(selectedDate, session, entries, currentUser.name);
    onRefresh();
    setToastMsg(`បានរក្សាទុកវត្តមានគ្រូបង្រៀន ${count} រូប សម្រាប់ថ្ងៃ ${formatKhmerDate(selectedDate)} (${session})`);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleMarkAllPresent = () => {
    const next: Record<string, DraftEntry> = {};
    teachers.forEach((t) => {
      next[t.id] = {
        status: 'present',
        hoursTaught: session === 'ពេញមួយថ្ងៃ' ? 6 : 4,
        substituteTeacherId: '',
        classId: t.assignedClassId || '',
        notes: '',
      };
    });
    setDrafts(next);
  };

  // Monthly statistics
  const monthlyRecords = useMemo(
    () => allRecords.filter((r) => r.date.startsWith(monthPrefix)),
    [allRecords, monthPrefix]
  );

  const monthlyTeacherSummary = useMemo(() => {
    return teachers.map((t) => {
      const recs = monthlyRecords.filter((r) => r.teacherId === t.id);
      const present = recs.filter((r) => r.status === 'present').length;
      const late = recs.filter((r) => r.status === 'late').length;
      const permission = recs.filter((r) => r.status === 'absent_permission').length;
      const unexcused = recs.filter((r) => r.status === 'absent_no_permission').length;
      const mission = recs.filter((r) => r.status === 'mission').length;
      const totalHours = recs.reduce((acc, r) => acc + (r.hoursTaught || 0), 0);
      const subCount = monthlyRecords.filter((r) => r.substituteTeacherId === t.id).length;
      return {
        teacher: t,
        present,
        late,
        permission,
        unexcused,
        mission,
        totalHours,
        subCount,
      };
    });
  }, [teachers, monthlyRecords]);

  const activeSubsToday = useMemo(
    () =>
      allRecords.filter(
        (r) => r.date === selectedDate && r.substituteTeacherName && r.status !== 'present'
      ),
    [allRecords, selectedDate]
  );

  const absentDraftCount = useMemo(
    () =>
      teachers.filter((t) => {
        const d = drafts[t.id];
        return d && d.status !== 'present';
      }).length,
    [teachers, drafts]
  );

  const handleFindSubstituteWithAi = async () => {
    if (subAiLoading) return;
    setSubAiError('');

    const absentList = teachers
      .filter((t) => (drafts[t.id]?.status || 'present') !== 'present')
      .map((t) => {
        const d = drafts[t.id];
        const clsName = classes.find((c) => c.id === (d?.classId || t.assignedClassId))?.name || '';
        return {
          teacherId: t.id,
          teacherName: t.name,
          subjects: t.subjects || [],
          assignedClassId: d?.classId || t.assignedClassId || '',
          assignedClassName: clsName,
          status: d?.status || 'absent_permission',
          notes: d?.notes || '',
        };
      });

    if (absentList.length === 0) {
      setSubAiError(
        'សូមជ្រើសរើសស្ថានភាពគ្រូអវត្តមាន ច្បាប់ ឬបេសកកម្មយ៉ាងតិច ១ រូបជាមុនសិន ដើម្បីឱ្យ AI ស្វែងរកគ្រូជំនួស។'
      );
      return;
    }

    if (!storage.hasServerAuth()) {
      setSubAiError('សូមផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន ដើម្បីប្រើ AI ស្វែងរកគ្រូជំនួស');
      onRequireServerAuth?.();
      return;
    }

    const dayMap = ['អាទិត្យ', 'ច័ន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];
    const parsedDate = new Date(selectedDate);
    const khmerDay = !isNaN(parsedDate.getTime()) ? dayMap[parsedDate.getDay()] : '';
    const timetable = storage.getTimetable();
    const subjectsList = storage.getSubjects();
    const resolveSubjectNames = (rawSubs: string[]) =>
      rawSubs.map((sid) => subjectsList.find((s) => s.id === sid)?.nameKm || sid);

    const candidateList = teachers
      .filter((t) => (drafts[t.id]?.status || 'present') === 'present')
      .map((t) => {
        const summary = monthlyTeacherSummary.find((m) => m.teacher.id === t.id);
        const busySlots = timetable.filter(
          (slot) => slot.teacherId === t.id && (!khmerDay || slot.dayOfWeek === khmerDay)
        ).length;
        return {
          teacherId: t.id,
          teacherName: t.name,
          degree: t.degree,
          subjects: resolveSubjectNames(t.subjects || []),
          busySlotsInDay: busySlots,
          alreadySubCountThisMonth: summary?.subCount || 0,
        };
      });

    if (candidateList.length === 0) {
      setSubAiError('មិនមានគ្រូដែលមានវត្តមានគ្រប់គ្រាន់សម្រាប់ជំនួសទេ។');
      return;
    }

    const absentIds = new Set(absentList.map((a) => a.teacherId));
    const timetableHints = timetable
      .filter((slot) => absentIds.has(slot.teacherId) && (!khmerDay || slot.dayOfWeek === khmerDay))
      .slice(0, 25)
      .map((slot) => ({
        teacherId: slot.teacherId,
        classId: slot.classId,
        className: classes.find((c) => c.id === slot.classId)?.name || slot.classId,
        subjectName: slot.subjectName || '',
        startTime: slot.startTime,
        endTime: slot.endTime,
      }));

    setSubAiLoading(true);
    try {
      const res = await fetch('/api/ai/substitute-finder', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          date: selectedDate,
          session,
          absentTeachers: absentList.map((a) => ({
            ...a,
            subjects: resolveSubjectNames(a.subjects),
          })),
          candidateTeachers: candidateList,
          timetableHints,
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
        setSubAiError(data?.error || 'សម័យប្រើប្រាស់អស់សុពលភាព។ សូមចូលគណនីឡើងវិញ។');
        onRequireServerAuth?.();
        return;
      }

      if (!data || !res.ok || !data?.ok) {
        setSubAiError(data?.error || `កំហុសពី Server (${res.status})`);
        return;
      }

      setSubAiResult({
        summaryKm: data.summaryKm || '',
        model: data.model || '',
        recommendations: data.recommendations || [],
      });
    } catch (err: any) {
      setSubAiError(err?.message || 'មិនអាចតភ្ជាប់ទៅកាន់ AI Server បានទេ');
    } finally {
      setSubAiLoading(false);
    }
  };

  const applySingleSubstituteRecommendation = (rec: {
    absentTeacherId: string;
    recommendedTeacherId: string;
    recommendedTeacherName: string;
    absentTeacherName: string;
    targetClassId?: string;
  }) => {
    updateDraft(rec.absentTeacherId, {
      substituteTeacherId: rec.recommendedTeacherId,
      ...(rec.targetClassId ? { classId: rec.targetClassId } : {}),
    });
    setToastMsg(
      `បានកំណត់ ${rec.recommendedTeacherName} ជំនួស ${rec.absentTeacherName} (សូមចុច «រក្សាទុកវត្តមានគ្រូ» ដើម្បីរក្សាទុកជាផ្លូវការ)`
    );
    setTimeout(() => setToastMsg(null), 4000);
  };

  const applyAllSubstituteRecommendations = () => {
    if (!subAiResult?.recommendations?.length) return;
    subAiResult.recommendations.forEach((rec) => {
      updateDraft(rec.absentTeacherId, {
        substituteTeacherId: rec.recommendedTeacherId,
        ...(rec.targetClassId ? { classId: rec.targetClassId } : {}),
      });
    });
    setToastMsg(
      `បានបំពេញគ្រូជំនួស ${subAiResult.recommendations.length} រូបចូលតារាង (សូមចុច «រក្សាទុកវត្តមានគ្រូ» ដើម្បីរក្សាទុកជាផ្លូវការ)`
    );
    setTimeout(() => setToastMsg(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-blue-900 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold font-moul text-slate-900">
                វត្តមានគ្រូបង្រៀន និងការជំនួសម៉ោង (Teacher Attendance & Substitutions)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              កត់ត្រាវត្តមានគ្រូប្រចាំថ្ងៃ ម៉ោងបង្រៀន ចាត់តាំងគ្រូបង្រៀនជំនួស និងរបាយការណ៍ប្រចាំខែ
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('daily')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'daily' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              កត់ត្រាប្រចាំថ្ងៃ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('monthly')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1 ${
                activeTab === 'monthly' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>របាយការណ៍ប្រចាំខែ</span>
            </button>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {activeTab === 'daily' ? (
        <div className="space-y-4">
          {/* Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  <Calendar className="w-3.5 h-3.5 inline mr-1" />
                  កាលបរិច្ឆេទ
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  <Clock className="w-3.5 h-3.5 inline mr-1" />
                  វេនបង្រៀន
                </label>
                <select
                  value={session}
                  onChange={(e) => setSession(e.target.value as 'ព្រឹក' | 'រសៀល' | 'ពេញមួយថ្ងៃ')}
                  className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="ព្រឹក">វេនព្រឹក</option>
                  <option value="រសៀល">វេនរសៀល</option>
                  <option value="ពេញមួយថ្ងៃ">ពេញមួយថ្ងៃ</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleFindSubstituteWithAi}
                disabled={subAiLoading}
                className="px-3.5 py-2 text-xs font-bold bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-white rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {subAiLoading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>
                  {subAiLoading
                    ? 'AI កំពុងផ្គូផ្គង...'
                    : `AI រកគ្រូជំនួសឆ្លាតវៃ${absentDraftCount > 0 ? ` (${absentDraftCount})` : ''}`}
                </span>
              </button>
              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>កំណត់គ្រប់រូប «មានវត្តមាន»</span>
              </button>
              <button
                type="button"
                onClick={handleSaveBatch}
                className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>រក្សាទុកវត្តមានគ្រូ</span>
              </button>
            </div>
          </div>

          {subAiError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{subAiError}</span>
            </div>
          )}

          {subAiResult && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-blue-950 shrink-0" />
                  <span className="text-xs font-bold text-slate-900">
                    ការណែនាំគ្រូជំនួសឆ្លាតវៃដោយ AI (Smart Substitute Finder)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {subAiResult.model && (
                    <span className="text-[10px] font-mono text-slate-400">
                      Gemini ({subAiResult.model})
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={applyAllSubstituteRecommendations}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>អនុវត្តទាំងអស់ចូលតារាង</span>
                  </button>
                </div>
              </div>

              {subAiResult.summaryKm && (
                <p className="text-xs text-slate-700 leading-relaxed">{subAiResult.summaryKm}</p>
              )}

              <div className="divide-y divide-slate-100">
                {subAiResult.recommendations.map((rec, idx) => (
                  <div
                    key={`${rec.absentTeacherId}-${idx}`}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900">
                        {rec.absentTeacherName} →{' '}
                        <span className="text-blue-900">{rec.recommendedTeacherName}</span>
                        {rec.targetClassName ? ` (${rec.targetClassName})` : ''}
                        {rec.matchScoreLabel && (
                          <span className="ml-2 px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded-md">
                            {rec.matchScoreLabel}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600">{rec.reasonKm}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => applySingleSubstituteRecommendation(rec)}
                      className="px-3 py-1.5 bg-blue-950 hover:bg-blue-900 text-white text-[11px] font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer w-fit"
                    >
                      ជ្រើសជំនួស
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active substitutions alert strip */}
          {activeSubsToday.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-1.5">
              <div className="text-xs font-bold text-amber-900">
                បញ្ជីការជំនួសម៉ោងបង្រៀនថ្ងៃ {formatKhmerDate(selectedDate)} ({activeSubsToday.length})៖
              </div>
              <div className="flex flex-wrap gap-2">
                {activeSubsToday.map((s) => (
                  <span
                    key={s.id}
                    className="px-2.5 py-1 bg-white border border-amber-300 rounded-lg text-[11px] font-medium text-slate-800"
                  >
                    <strong>{s.teacherName}</strong> → ជំនួសដោយ{' '}
                    <strong className="text-blue-900">{s.substituteTeacherName}</strong>
                    {s.className ? ` (${s.className})` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Teachers Attendance Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden p-3">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-black text-xs text-black bg-white">
                <thead>
                  <tr>
                    <th className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-12">ល.រ</th>
                    <th className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold">គ្រូបង្រៀន</th>
                    <th className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold">ស្ថានភាពវត្តមាន</th>
                    <th className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold w-24">ម៉ោងបង្រៀន</th>
                    <th className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold">គ្រូជំនួស & ថ្នាក់ (បើអវត្តមាន)</th>
                    <th className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold">កំណត់ចំណាំ</th>
                  </tr>
                </thead>
                <tbody>
                  {teachers.map((t, idx) => {
                    const d = drafts[t.id] || {
                      status: 'present' as TeacherAttendanceStatus,
                      hoursTaught: 4,
                      substituteTeacherId: '',
                      classId: '',
                      notes: '',
                    };
                    const needsSub = d.status !== 'present';

                    return (
                      <tr key={t.id} className="hover:bg-amber-50/40">
                        <td className="border border-black py-2 px-2 text-center font-english tabular-nums">
                          {String(idx + 1).padStart(3, '0')}
                        </td>
                        <td className="border border-black py-2 px-3">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={safeAvatar(t.photo, t.name)}
                              alt={t.name}
                              className="w-7 h-7 rounded-full object-cover border border-slate-300 shrink-0"
                            />
                            <div>
                              <div className="font-bold text-black">{t.name}</div>
                              <div className="text-[10px] text-slate-500">
                                {t.teacherId} · {t.degree}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1">
                            {STATUS_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => updateDraft(t.id, { status: opt.value })}
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                                  d.status === opt.value
                                    ? `${opt.badge} ring-1 ring-offset-1 ring-slate-300`
                                    : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <input
                            type="number"
                            min={0}
                            max={12}
                            value={d.hoursTaught}
                            onChange={(e) =>
                              updateDraft(t.id, { hoursTaught: Number(e.target.value) || 0 })
                            }
                            disabled={d.status !== 'present' && d.status !== 'late'}
                            className="w-16 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-center font-bold disabled:opacity-40"
                          />
                        </td>

                        <td className="py-3 px-4">
                          {needsSub ? (
                            <div className="flex flex-col sm:flex-row gap-1.5">
                              <select
                                value={d.substituteTeacherId}
                                onChange={(e) =>
                                  updateDraft(t.id, { substituteTeacherId: e.target.value })
                                }
                                className="text-xs px-2 py-1.5 bg-amber-50 border border-amber-200 rounded-lg font-medium"
                              >
                                <option value="">-- ជ្រើសគ្រូជំនួស --</option>
                                {teachers
                                  .filter((other) => other.id !== t.id)
                                  .map((other) => (
                                    <option key={other.id} value={other.id}>
                                      {other.name}
                                    </option>
                                  ))}
                              </select>
                              <select
                                value={d.classId}
                                onChange={(e) => updateDraft(t.id, { classId: e.target.value })}
                                className="text-xs px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                              >
                                <option value="">-- ថ្នាក់ --</option>
                                {classes.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">មិនចាំបាច់ជំនួស</span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={d.notes}
                            onChange={(e) => updateDraft(t.id, { notes: e.target.value })}
                            placeholder="មូលហេតុ/ចំណាំ..."
                            className="w-full min-w-[130px] px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Monthly Filter */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-700">ជ្រើសរើសខែ៖</label>
              <input
                type="month"
                value={monthPrefix}
                onChange={(e) => setMonthPrefix(e.target.value)}
                className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              />
            </div>
            <div className="text-xs text-slate-500">
              កំណត់ត្រាសរុបក្នុងខែនេះ៖ <strong>{monthlyRecords.length}</strong> វេន
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden p-3">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-black text-xs text-black bg-white">
                <thead>
                  <tr>
                    <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-2 text-center font-bold w-12">
                      ល.រ
                    </th>
                    <th rowSpan={2} className="border border-black bg-[#ffff00] py-2 px-3 text-center font-bold">
                      គ្រូបង្រៀន
                    </th>
                    <th colSpan={5} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                      ស្ថិតិវត្តមាន និងអវត្តមាន
                    </th>
                    <th colSpan={2} className="border border-black bg-[#ffff00] py-1.5 px-2 text-center font-bold">
                      ម៉ោងបង្រៀន
                    </th>
                  </tr>
                  <tr>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 font-bold text-center">វត្តមាន</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 font-bold text-center">មកយឺត</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 font-bold text-center">ច្បាប់</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 font-bold text-center">ឥតច្បាប់</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 font-bold text-center">បេសកកម្ម</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 font-bold text-center">ម៉ោងបង្រៀនសរុប</th>
                    <th className="border border-black bg-[#d9e1f2] py-1.5 px-2.5 font-bold text-center">ជំនួសម៉ោងគេ</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyTeacherSummary.map((row, idx) => (
                    <tr key={row.teacher.id} className="hover:bg-amber-50/40">
                      <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                        {String(idx + 1).padStart(3, '0')}
                      </td>
                      <td className="border border-black py-1.5 px-3 font-bold text-black">{row.teacher.name}</td>
                      <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums font-bold text-emerald-700">{row.present}</td>
                      <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums font-bold text-orange-700">{row.late}</td>
                      <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums font-bold text-amber-800">{row.permission}</td>
                      <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums font-bold text-rose-700">{row.unexcused}</td>
                      <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums font-bold text-indigo-700">{row.mission}</td>
                      <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums font-bold text-blue-950">{row.totalHours} ម៉ោង</td>
                      <td className="border border-black py-1.5 px-2.5 text-center font-english tabular-nums font-semibold">{row.subCount} ដង</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {monthlyRecords.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
              <div className="text-xs font-bold text-slate-800">ប្រវត្តិលម្អិតក្នុងខែ {monthPrefix}</div>
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {monthlyRecords.map((rec: TeacherAttendanceRecord) => (
                  <div key={rec.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{rec.teacherName}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600">{rec.date} ({rec.session})</span>
                      {rec.substituteTeacherName && (
                        <span className="ml-2 text-amber-800 font-medium">
                          → ជំនួសដោយ {rec.substituteTeacherName}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        storage.deleteTeacherAttendance(rec.id, currentUser.name);
                        onRefresh();
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="លុបកំណត់ត្រា"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
