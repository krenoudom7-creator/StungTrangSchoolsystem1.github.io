import React from 'react';
import {
  Users,
  GraduationCap,
  School,
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  AlertTriangle,
  Send,
  CalendarCheck2,
  CalendarDays,
  CalendarOff,
  Award,
  ChevronRight,
  ClipboardCheck,
  Sparkles,
  Bot,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  Volume2,
  Square,
} from 'lucide-react';
import {
  Student,
  Teacher,
  SchoolClass,
  AttendanceRecord,
  ExamResult,
  UserRole,
} from '../types/index.ts';
import { calculateAttendanceStats, checkAbsenceWarning, formatKhmerDate, getTodayLocalStr } from '../utils/calculations.ts';
import { safeAvatar } from '../utils/avatar.ts';
import { NavTab } from './Sidebar.tsx';
import { HeroBannerCarousel } from './HeroBannerCarousel.tsx';
import { storage } from '../services/storage.ts';
import { sendTelegramAlert } from '../services/telegram.ts';
import { playAiTextToSpeech, stopAiSpeechPlayback } from '../utils/aiAudio.ts';
import { AiFormattedText, cleanMarkdownSymbols } from './AiFormattedText.tsx';

interface DashboardViewProps {
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  attendanceRecords: AttendanceRecord[];
  examResults: ExamResult[];
  userRole: UserRole;
  onNavigate: (tab: NavTab) => void;
  onOpenTelegramModal: () => void;
  onTriggerToast?: (toast: any) => void;
  onRefresh?: () => void;
  onRequireServerAuth?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  students,
  teachers,
  classes,
  attendanceRecords,
  examResults,
  userRole,
  onNavigate,
  onOpenTelegramModal,
  onTriggerToast,
  onRefresh,
  onRequireServerAuth,
}) => {
  const isStaff = userRole === 'admin' || userRole === 'director' || userRole === 'teacher';
  const [briefText, setBriefText] = React.useState('');
  const [briefModel, setBriefModel] = React.useState('');
  const [briefLoading, setBriefLoading] = React.useState(false);
  const [briefError, setBriefError] = React.useState('');
  const [briefCopied, setBriefCopied] = React.useState(false);
  const [briefTtsStatus, setBriefTtsStatus] = React.useState<'idle' | 'loading' | 'playing'>('idle');
  const [telegramSending, setTelegramSending] = React.useState(false);
  const [telegramSentMsg, setTelegramSentMsg] = React.useState('');

  React.useEffect(() => {
    return () => stopAiSpeechPlayback();
  }, []);

  // Today's date filter (follows current real date)
  const todayStr = getTodayLocalStr();
  const todayRecords = attendanceRecords.filter((r) => r.date === todayStr);
  const todayStats = calculateAttendanceStats(todayRecords);

  const dbSnapshot = storage.getDatabase();
  const todayGateScans = (dbSnapshot.gateLogs || []).filter((g) => g.date === todayStr);
  const pendingLeaves = (dbSnapshot.leaveRequests || []).filter((l) => l.status === 'pending');
  const todayTeacherAbsences = (dbSnapshot.teacherAttendance || []).filter(
    (t) => t.date === todayStr && t.status !== 'present'
  );
  const todayHolidays = (dbSnapshot.holidays || []).filter(
    (h) => todayStr >= h.startDate && todayStr <= h.endDate
  );

  // Warning students with >= 2 unexcused absences
  const studentsWithWarnings = students
    .map((student) => {
      const studentRecs = attendanceRecords.filter((r) => r.studentId === student.id);
      const warningInfo = checkAbsenceWarning(studentRecs, 2);
      return {
        student,
        warningInfo,
      };
    })
    .filter((item) => item.warningInfo.isWarned);

  const handleGenerateDailyBrief = async () => {
    if (!isStaff || briefLoading) return;
    if (!storage.hasServerAuth()) {
      setBriefError('សូមចូលគណនីជាមួយ Server ជាមុនសិន ដើម្បីឱ្យ AI សង្ខេបទិន្នន័យប្រចាំថ្ងៃ');
      onRequireServerAuth?.();
      return;
    }

    setBriefLoading(true);
    setBriefError('');
    setTelegramSentMsg('');

    try {
      const briefData = {
        schoolName: 'បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
        totalStudents: students.length,
        totalTeachers: teachers.length,
        totalClasses: classes.length,
        todayAttendance: todayStats,
        todayGateCheckIns: todayGateScans.filter((g) => g.direction === 'check_in').length,
        todayGateLate: todayGateScans.filter((g) => g.status === 'late').length,
        unexcusedWarningStudents: studentsWithWarnings.slice(0, 12).map((w) => ({
          name: w.student.khmerName,
          className: classes.find((c) => c.id === w.student.classId)?.name || '',
          unexcusedCount: w.warningInfo.unexcusedCount,
        })),
        pendingLeaveRequestsCount: pendingLeaves.length,
        pendingLeaveNames: pendingLeaves.slice(0, 6).map((l) => l.requesterName),
        teacherAbsencesToday: todayTeacherAbsences.map((t) => ({
          teacherName: t.teacherName,
          status: t.status,
          substituteTeacherName: t.substituteTeacherName || '',
        })),
        holidaysToday: todayHolidays.map((h) => h.title),
        pinnedAnnouncements: (dbSnapshot.announcements || [])
          .filter((a) => a.isPinned)
          .slice(0, 3)
          .map((a) => a.title),
      };

      const res = await fetch('/api/ai/daily-brief', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          todayDate: todayStr,
          briefData,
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
        setBriefError(data?.error || 'សម័យប្រើប្រាស់អស់សុពលភាព។ សូមចូលគណនីឡើងវិញ។');
        onRequireServerAuth?.();
        return;
      }

      if (!data) {
        setBriefError(
          res.ok
            ? 'Server កំពុងចាប់ផ្ដើមឡើងវិញ (HTTP 200 HTML)។ សូម Reload ទំព័រ រួចសាកល្បងម្ដងទៀត!'
            : `កំហុសពី Server (${res.status})`
        );
        return;
      }

      if (!res.ok || !data?.ok || !data?.brief) {
        setBriefError(data?.error || `កំហុសពី Server (${res.status})`);
        return;
      }

      setBriefText(data.brief);
      setBriefModel(data.model || '');
    } catch (err: any) {
      setBriefError(err?.message || 'មិនអាចតភ្ជាប់ទៅកាន់ AI Server បានទេ');
    } finally {
      setBriefLoading(false);
    }
  };

  const handleCopyBrief = async () => {
    if (!briefText) return;
    try {
      await navigator.clipboard.writeText(cleanMarkdownSymbols(briefText));
      setBriefCopied(true);
      setTimeout(() => setBriefCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSendBriefToTelegram = async () => {
    if (!briefText || telegramSending) return;
    setTelegramSending(true);
    setBriefError('');
    setTelegramSentMsg('');
    try {
      const formattedMessage = `សង្ខេបស្ថានភាពសាលាប្រចាំថ្ងៃ (${formatKhmerDate(todayStr)})\nបឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់\n\n${cleanMarkdownSymbols(briefText)}`;
      const res = await sendTelegramAlert(formattedMessage);
      if (!res.ok) {
        setBriefError(res.description || 'មិនអាចផ្ញើទៅ Telegram Bot បានទេ');
      } else {
        setTelegramSentMsg('បានផ្ញើរបាយការណ៍សង្ខេបទៅកាន់ Telegram រួចរាល់');
        onTriggerToast?.({
          title: 'ផ្ញើរបាយការណ៍ប្រចាំថ្ងៃជោគជ័យ',
          message: 'សង្ខេបស្ថានភាពប្រចាំថ្ងៃត្រូវបានបញ្ជូនទៅ Telegram Bot រួចរាល់!',
          type: 'success',
        });
      }
    } catch (err: any) {
      setBriefError(err?.message || 'មិនអាចផ្ញើទៅ Telegram បានទេ');
    } finally {
      setTelegramSending(false);
    }
  };

  const handleToggleBriefSpeech = async () => {
    if (!briefText) return;
    if (briefTtsStatus !== 'idle') {
      stopAiSpeechPlayback();
      setBriefTtsStatus('idle');
      return;
    }
    setBriefError('');
    setBriefTtsStatus('loading');
    const result = await playAiTextToSpeech(cleanMarkdownSymbols(briefText), {
      onEnded: () => setBriefTtsStatus('idle'),
      onRequireServerAuth,
    });
    if (result.ok) {
      setBriefTtsStatus('playing');
    } else {
      setBriefTtsStatus('idle');
      setBriefError(result.error);
    }
  };

  // Top performing students from exam results
  const topStudents = [...examResults]
    .sort((a, b) => b.average - a.average)
    .slice(0, 4);

  // Weekly attendance simulation data
  const weeklyTrend = [
    { day: 'ច័ន្ទ', rate: 96.5, present: 96, absent: 4 },
    { day: 'អង្គារ', rate: 94.2, present: 94, absent: 6 },
    { day: 'ពុធ', rate: 97.0, present: 97, absent: 3 },
    { day: 'ព្រហស្បតិ៍', rate: 92.5, present: 92, absent: 8 },
    { day: 'សុក្រ (ថ្ងៃនេះ)', rate: todayStats.attendanceRate, present: todayStats.present, absent: todayStats.absentNoPermission + todayStats.absentPermission },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Top KPI Summary Cards (Clickable Drill-Downs) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="group bg-white p-4 rounded-xl border border-slate-200 hover:border-blue-300 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200 active:scale-[0.99] text-left cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">សិស្សសរុប</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-800 flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-bold text-blue-950">{students.length}</span>
            <span className="text-xs text-slate-500">នាក់</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between tabular-nums">
            <span>ស្រី {students.filter((s) => s.gender === 'ស្រី').length} នាក់</span>
            <span className="text-blue-800 font-semibold group-hover:translate-x-0.5 transition-transform">បញ្ជីសិស្ស →</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('teachers')}
          className="group bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-300 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200 active:scale-[0.99] text-left cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">គ្រូបង្រៀនសរុប</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-800 flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-bold text-blue-950">{teachers.length}</span>
            <span className="text-xs text-slate-500">រូប</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between tabular-nums">
            <span>ស្រី {teachers.filter((t) => t.gender === 'ស្រី').length} រូប</span>
            <span className="text-indigo-800 font-semibold group-hover:translate-x-0.5 transition-transform">បញ្ជីគ្រូ →</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('classes')}
          className="group bg-white p-4 rounded-xl border border-slate-200 hover:border-emerald-300 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200 active:scale-[0.99] text-left cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">ថ្នាក់រៀនសរុប</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
              <School className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-bold text-blue-950">{classes.length}</span>
            <span className="text-xs text-slate-500">ថ្នាក់</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>ថ្នាក់ទី ៧ ដល់ទី ១២</span>
            <span className="text-emerald-700 font-semibold group-hover:translate-x-0.5 transition-transform">គ្រប់គ្រងថ្នាក់ →</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance_reports')}
          className="group bg-white p-4 rounded-xl border border-slate-200 hover:border-amber-300 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200 active:scale-[0.99] text-left cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">ភាគរយវត្តមានថ្ងៃនេះ</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-bold text-blue-950">{todayStats.attendanceRate}%</span>
            <span className="text-xs text-emerald-700 font-semibold">ថ្ងៃនេះ</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between tabular-nums">
            <span>វត្តមាន {todayStats.present} នាក់</span>
            <span>មកយឺត {todayStats.late} នាក់</span>
          </div>
        </button>
      </div>

      {/* 2. Quick Workflows Bar (6 Distinct Daily Actions Right at Top) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs sm:text-sm font-bold text-slate-900">
            ផ្លូវកាត់ការងារសំខាន់ៗប្រចាំថ្ងៃ
          </h3>
          <span className="text-[11px] text-slate-500">ចុចដើម្បីចូលប្រើភ្លាមៗ</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="group p-3 text-left bg-blue-50/60 hover:bg-blue-50 border border-blue-200/80 hover:-translate-y-0.5 hover:shadow-sm rounded-xl transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            <CalendarCheck2 className="w-4 h-4 text-blue-900 mb-1.5 transition-transform duration-200 group-hover:scale-110" />
            <div className="text-xs font-bold text-slate-900 truncate">កត់ត្រាវត្តមាន</div>
            <div className="text-[11px] text-slate-500 truncate">ប្រចាំថ្ងៃ & QR</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('grades')}
            className="group p-3 text-left bg-slate-50 hover:bg-amber-50/70 border border-slate-200 hover:border-amber-200 hover:-translate-y-0.5 hover:shadow-sm rounded-xl transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            <Award className="w-4 h-4 text-amber-700 mb-1.5 transition-transform duration-200 group-hover:scale-110" />
            <div className="text-xs font-bold text-slate-900 truncate">ពិន្ទុ & ប្រឡង</div>
            <div className="text-[11px] text-slate-500 truncate">តារាងពិន្ទុ & ប័ណ្ណ</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="group p-3 text-left bg-slate-50 hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-200 hover:-translate-y-0.5 hover:shadow-sm rounded-xl transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            <Users className="w-4 h-4 text-emerald-700 mb-1.5 transition-transform duration-200 group-hover:scale-110" />
            <div className="text-xs font-bold text-slate-900 truncate">គ្រប់គ្រងសិស្ស</div>
            <div className="text-[11px] text-slate-500 truncate">បញ្ជី កាត & លិខិត</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('timetable')}
            className="group p-3 text-left bg-slate-50 hover:bg-indigo-50/70 border border-slate-200 hover:border-indigo-200 hover:-translate-y-0.5 hover:shadow-sm rounded-xl transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            <CalendarDays className="w-4 h-4 text-indigo-700 mb-1.5 transition-transform duration-200 group-hover:scale-110" />
            <div className="text-xs font-bold text-slate-900 truncate">កាលវិភាគសិក្សា</div>
            <div className="text-[11px] text-slate-500 truncate">ប្រចាំសប្ដាហ៍</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('leaves_holidays')}
            className="group p-3 text-left bg-slate-50 hover:bg-rose-50/70 border border-slate-200 hover:border-rose-200 hover:-translate-y-0.5 hover:shadow-sm rounded-xl transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            <CalendarOff className="w-4 h-4 text-rose-700 mb-1.5 transition-transform duration-200 group-hover:scale-110" />
            <div className="text-xs font-bold text-slate-900 truncate">សុំច្បាប់ & ថ្ងៃឈប់</div>
            <div className="text-[11px] text-slate-500 truncate tabular-nums">
              រង់ចាំអនុម័ត {pendingLeaves.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('executive_report')}
            className="group p-3 text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 hover:-translate-y-0.5 hover:shadow-sm rounded-xl transition-all duration-200 active:scale-[0.98] cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4 text-slate-800 mb-1.5 transition-transform duration-200 group-hover:scale-110" />
            <div className="text-xs font-bold text-slate-900 truncate">របាយការណ៍ផ្លូវការ</div>
            <div className="text-[11px] text-slate-500 truncate">Excel & A4 Print</div>
          </button>
        </div>
      </div>

      {/* 3. Dynamic School Carousel Banner */}
      <HeroBannerCarousel
        banners={storage.getBanners()}
        onNavigate={(tab) => onNavigate(tab as any)}
        isAdmin={userRole === 'admin' || userRole === 'director'}
        onBannersChange={() => {
          if (onRefresh) onRefresh();
          if (onTriggerToast) {
            onTriggerToast({
              title: 'ផ្ទាំង Banner ត្រូវបានកែប្រែ',
              message: 'ការកំណត់ផ្ទាំងបដាផ្សាយត្រូវបានរក្សាទុកជោគជ័យ!',
              type: 'success',
            });
          }
        }}
      />

      {/* 4. Attendance Detail Strip Today */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-3">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              សង្ខេបវត្តមានសិស្សថ្ងៃនេះ ({formatKhmerDate(todayStr)})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance_reports')}
            className="text-xs text-blue-800 hover:text-blue-950 font-medium flex items-center gap-1 cursor-pointer"
          >
            <span>មើលរបាយការណ៍លម្អិត</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center tabular-nums">
          <div className="bg-emerald-50/70 p-3 rounded-xl border border-emerald-100">
            <div className="text-[11px] font-medium text-emerald-800 flex items-center justify-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>មានវត្តមាន</span>
            </div>
            <div className="text-xl font-bold text-emerald-700 mt-1">{todayStats.present}</div>
          </div>

          <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-100">
            <div className="text-[11px] font-medium text-amber-800">
              <span>អវត្តមានមានច្បាប់</span>
            </div>
            <div className="text-xl font-bold text-amber-700 mt-1">{todayStats.absentPermission}</div>
          </div>

          <div className="bg-rose-50/70 p-3 rounded-xl border border-rose-100">
            <div className="text-[11px] font-medium text-rose-800 flex items-center justify-center gap-1">
              <XCircle className="w-3.5 h-3.5" />
              <span>អវត្តមានឥតច្បាប់</span>
            </div>
            <div className="text-xl font-bold text-rose-700 mt-1">{todayStats.absentNoPermission}</div>
          </div>

          <div className="bg-orange-50/70 p-3 rounded-xl border border-orange-100">
            <div className="text-[11px] font-medium text-orange-800 flex items-center justify-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>មកយឺត</span>
            </div>
            <div className="text-xl font-bold text-orange-700 mt-1">{todayStats.late}</div>
          </div>

          <div className="bg-purple-50/70 p-3 rounded-xl border border-purple-100">
            <div className="text-[11px] font-medium text-purple-800">
              <span>ចេញមុនម៉ោង</span>
            </div>
            <div className="text-xl font-bold text-purple-700 mt-1">{todayStats.earlyLeave}</div>
          </div>
        </div>
      </div>

      {/* Staff-Only AI Daily Morning Briefing Card */}
      {isStaff && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-950 text-amber-400 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  សង្ខេបស្ថានភាពសាលាប្រចាំថ្ងៃដោយ AI (Morning Briefing)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                  ស្កេនខ្លោងទ្វារថ្ងៃនេះ {todayGateScans.length} · ដាស់តឿនអវត្តមាន {studentsWithWarnings.length} · សុំច្បាប់រង់ចាំ{' '}
                  {pendingLeaves.length} · គ្រូអវត្តមាន/ជំនួស {todayTeacherAbsences.length}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleGenerateDailyBrief}
                disabled={briefLoading}
                className="px-3.5 py-2 bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {briefLoading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>{briefLoading ? 'កំពុងសង្ខេប...' : 'សង្ខេបស្ថានភាពថ្ងៃនេះដោយ AI'}</span>
              </button>

              {briefText && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleBriefSpeech}
                    disabled={briefTtsStatus === 'loading'}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {briefTtsStatus === 'loading' ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-900" />
                    ) : briefTtsStatus === 'playing' ? (
                      <Square className="w-3.5 h-3.5 text-rose-600" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-blue-900" />
                    )}
                    <span>
                      {briefTtsStatus === 'loading'
                        ? 'កំពុងបង្កើតសំឡេង...'
                        : briefTtsStatus === 'playing'
                        ? 'បញ្ឈប់សំឡេង'
                        : 'ស្ដាប់សំឡេង'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyBrief}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {briefCopied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{briefCopied ? 'បានចម្លង' : 'ចម្លង'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSendBriefToTelegram}
                    disabled={telegramSending}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{telegramSending ? 'កំពុងផ្ញើ...' : 'ផ្ញើ Telegram នាយកសាលា'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {briefError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{briefError}</span>
            </div>
          )}

          {telegramSentMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{telegramSentMsg}</span>
            </div>
          )}

          {briefText && (
            <div className="p-4 sm:p-5 rounded-xl bg-slate-50/80 border border-slate-200 text-xs sm:text-[13px] text-slate-800 leading-relaxed">
              <AiFormattedText text={briefText} />
              {briefModel && (
                <div className="mt-3 pt-2 border-t border-slate-200 text-[10px] text-slate-400 font-mono">
                  Gemini ({briefModel})
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Charts & Side Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Weekly Chart */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                ក្រាហ្វស្ថិតិវត្តមានប្រចាំសប្ដាហ៍ (Weekly Attendance Statistics)
              </h3>
              <p className="text-[11px] text-slate-500">ភាគរយសិស្សមានវត្តមានតាមថ្ងៃនីមួយៗ</p>
            </div>
            <span className="text-xs font-semibold text-blue-900 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-100">
              មធ្យមភាគសប្ដាហ៍: 95.8%
            </span>
          </div>

          {/* SVG Custom Bar & Trend Chart */}
          <div className="h-56 w-full flex items-end justify-between gap-4 pt-6 pb-2 px-2 border-b border-slate-100">
            {weeklyTrend.map((item, idx) => {
              const heightPercent = Math.max(20, Math.min(100, item.rate));
              return (
                <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group">
                  <div className="text-[11px] font-bold text-slate-700 mb-1.5 group-hover:text-blue-900 transition-colors">
                    {item.rate}%
                  </div>
                  <div className="w-full max-w-[52px] bg-slate-100 rounded-t-lg h-full flex items-end overflow-hidden">
                    <div
                      style={{ height: `${heightPercent}%` }}
                      className={`w-full rounded-t-lg transition-all duration-500 ${
                        idx === 4
                          ? 'bg-gradient-to-t from-blue-900 to-amber-500'
                          : 'bg-gradient-to-t from-blue-900/80 to-blue-700'
                      }`}
                    ></div>
                  </div>
                  <div className="text-xs font-medium text-slate-600 mt-2 text-center truncate max-w-full">
                    {item.day}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-blue-900"></span>
                <span>វត្តមានធម្មតា</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-amber-500"></span>
                <span>ថ្ងៃនេះ</span>
              </div>
            </div>
            <span className="text-[11px] text-slate-400">គោលដៅសាលា: &gt; ៩៥%</span>
          </div>
        </div>

        {/* Absence Warning Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-rose-50 text-rose-600 rounded-lg">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-rose-900">
                    សិស្សត្រូវដាស់តឿនអវត្តមាន
                  </h3>
                  <span className="text-[10px] text-slate-400">លើសពី ២ លើក</span>
                </div>
              </div>
              <span className="px-2 py-0.5 text-xs font-bold bg-rose-100 text-rose-800 rounded-full">
                {studentsWithWarnings.length} នាក់
              </span>
            </div>

            <div className="space-y-3">
              {studentsWithWarnings.map(({ student, warningInfo }) => {
                const targetClass = classes.find((c) => c.id === student.classId);
                return (
                  <div
                    key={student.id}
                    className="p-3 rounded-xl bg-rose-50/50 border border-rose-100 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={safeAvatar(student.photo)}
                        alt={student.khmerName}
                        className="w-9 h-9 rounded-full object-cover border border-rose-200"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {student.khmerName}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {targetClass?.name} · ឥតច្បាប់ {warningInfo.unexcusedCount} លើក
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={onOpenTelegramModal}
                      title="ផ្ញើសារដាស់តឿនតាម Telegram"
                      className="p-1.5 bg-blue-900 text-white hover:bg-blue-800 rounded-lg text-xs flex items-center gap-1 flex-shrink-0 cursor-pointer shadow-xs"
                    >
                      <Send className="w-3 h-3" />
                      <span className="hidden sm:inline text-[10px]">ផ្ញើសារ</span>
                    </button>
                  </div>
                );
              })}

              {studentsWithWarnings.length === 0 && (
                <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                  មិនមានសិស្សដែលមានអវត្តមានលើសកម្រិតទេ
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <button
              onClick={onOpenTelegramModal}
              className="w-full py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>មើលប្រព័ន្ធស្វ័យប្រវត្តិ Telegram Bot</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6. Top Performing Students */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              សិស្សឆ្នើមប្រចាំសាលា (Top Ranking Students)
            </h3>
            <p className="text-[11px] text-slate-500">លទ្ធផលពិន្ទុ និងចំណាត់ថ្នាក់ខ្ពស់ជាងគេ</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('grades')}
            className="text-xs text-blue-800 hover:text-blue-950 font-medium flex items-center gap-1 cursor-pointer"
          >
            <span>មើលតារាងចំណាត់ថ្នាក់ពេញលេញ</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {topStudents.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {topStudents.map((res, idx) => {
              const student = students.find((s) => s.id === res.studentId);
              const targetClass = classes.find((c) => c.id === res.classId);
              const rankLabels = ['លេខ ១', 'លេខ ២', 'លេខ ៣', 'លេខ ៤'];

              return (
                <div
                  key={res.id}
                  className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      <img
                        src={safeAvatar(student?.photo)}
                        alt={res.studentName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200"
                      />
                      <span className="absolute -bottom-1 -right-1 text-[10px] font-bold px-1 rounded-sm bg-amber-400 text-slate-950 tabular-nums">
                        {idx + 1}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{res.studentName}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {targetClass?.name} · {student?.studentId}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-xs font-bold text-blue-950">{res.average} ពិន្ទុ</div>
                    <div className="text-[10px] text-emerald-700 font-semibold">{rankLabels[idx]}</div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-8 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
            <Award className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="text-xs font-medium text-slate-600">មិនទាន់មានលទ្ធផលប្រឡងនៅឡើយទេ</p>
            <p className="text-[11px] text-slate-400 mt-0.5">លទ្ធផលសិស្សឆ្នើមនឹងបង្ហាញនៅទីនេះពេលមានការបញ្ចូលពិន្ទុ</p>
          </div>
        )}
      </div>
    </div>
  );
};
