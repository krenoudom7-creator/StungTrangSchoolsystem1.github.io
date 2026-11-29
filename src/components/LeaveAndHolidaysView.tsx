import React, { useState, useMemo } from 'react';
import {
  CalendarOff,
  FileCheck2,
  Plus,
  Check,
  X,
  Trash2,
  Calendar,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import {
  Student,
  Teacher,
  SchoolClass,
  User,
  HolidayType,
  LeaveRequestStatus,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { formatKhmerDate, getTodayLocalStr } from '../utils/calculations.ts';

interface LeaveAndHolidaysViewProps {
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  currentUser: User;
  onRefresh: () => void;
}

export const LeaveAndHolidaysView: React.FC<LeaveAndHolidaysViewProps> = ({
  students,
  teachers,
  classes,
  currentUser,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<'leaves' | 'holidays'>('leaves');
  const [statusFilter, setStatusFilter] = useState<'all' | LeaveRequestStatus>('all');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Leave request form state
  const [requesterType, setRequesterType] = useState<'student' | 'teacher'>('student');
  const [requesterId, setRequesterId] = useState<string>(students[0]?.id || '');
  const [startDate, setStartDate] = useState<string>(() => getTodayLocalStr());
  const [endDate, setEndDate] = useState<string>(() => getTodayLocalStr());
  const [reason, setReason] = useState<string>('');

  // Holiday form state
  const [holidayTitle, setHolidayTitle] = useState('');
  const [holidayStart, setHolidayStart] = useState(() => getTodayLocalStr());
  const [holidayEnd, setHolidayEnd] = useState(() => getTodayLocalStr());
  const [holidayType, setHolidayType] = useState<HolidayType>('national');
  const [holidayDesc, setHolidayDesc] = useState('');

  const leaveRequests = storage.getLeaveRequests();
  const holidays = storage.getHolidays();
  const isStaff = ['admin', 'director', 'teacher'].includes(currentUser.role);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const calcTotalDays = (start: string, end: string) => {
    const s = new Date(start);
    const e = new Date(end);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 1;
    return Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  };

  const handleSubmitLeave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requesterId || !reason.trim()) return;

    let requesterName = '';
    let classOrDept = '';

    if (requesterType === 'student') {
      const stu = students.find((s) => s.id === requesterId);
      if (!stu) return;
      requesterName = stu.khmerName;
      classOrDept = classes.find((c) => c.id === stu.classId)?.name || stu.classId;
    } else {
      const tch = teachers.find((t) => t.id === requesterId);
      if (!tch) return;
      requesterName = tch.name;
      classOrDept = `គ្រូបង្រៀន (${tch.degree})`;
    }

    const totalDays = calcTotalDays(startDate, endDate);
    storage.addLeaveRequest(
      {
        requesterType,
        requesterId,
        requesterName,
        classOrDept,
        startDate,
        endDate: endDate < startDate ? startDate : endDate,
        totalDays,
        reason: reason.trim(),
      },
      currentUser.name
    );

    setReason('');
    onRefresh();
    showToast(`បានដាក់ពាក្យសុំច្បាប់សម្រាប់ ${requesterName} ចំនួន ${totalDays} ថ្ងៃរួចរាល់!`);
  };

  const handleReviewLeave = (id: string, decision: 'approved' | 'rejected') => {
    storage.reviewLeaveRequest(
      id,
      decision,
      decision === 'approved' ? 'អនុម័តដោយរដ្ឋបាលសាលា' : 'មិនអនុម័ត',
      currentUser.name
    );
    onRefresh();
    showToast(
      decision === 'approved'
        ? 'បានអនុម័តពាក្យសុំច្បាប់ និងកត់ត្រាវត្តមាន «អវត្តមានមានច្បាប់» ដោយស្វ័យប្រវត្តិ!'
        : 'បានបដិសេធពាក្យសុំច្បាប់រួចរាល់!'
    );
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayTitle.trim()) return;
    storage.addHoliday(
      {
        title: holidayTitle.trim(),
        startDate: holidayStart,
        endDate: holidayEnd < holidayStart ? holidayStart : holidayEnd,
        type: holidayType,
        description: holidayDesc.trim(),
      },
      currentUser.name
    );
    setHolidayTitle('');
    setHolidayDesc('');
    onRefresh();
    showToast('បានបន្ថែមថ្ងៃឈប់សម្រាកទៅក្នុងប្រតិទិនសាលារួចរាល់!');
  };

  const filteredLeaves = useMemo(() => {
    if (statusFilter === 'all') return leaveRequests;
    return leaveRequests.filter((l) => l.status === statusFilter);
  }, [leaveRequests, statusFilter]);

  const pendingCount = leaveRequests.filter((l) => l.status === 'pending').length;

  const getHolidayBadge = (type: HolidayType) => {
    switch (type) {
      case 'national':
        return { label: 'បុណ្យជាតិ', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
      case 'school':
        return { label: 'វិស្សមកាលសាលា', cls: 'bg-blue-100 text-blue-800 border-blue-200' };
      case 'exam_break':
        return { label: 'ថ្ងៃប្រឡង/សម្រាក', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <CalendarOff className="w-5 h-5 text-blue-900 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold font-moul text-slate-900">
                ការសុំច្បាប់អនឡាញ និងប្រតិទិនថ្ងៃឈប់សម្រាក (Leave & Holidays)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              ទទួលពាក្យសុំច្បាប់ឈប់សម្រាកពីសិស្ស/គ្រូ និងកំណត់ថ្ងៃឈប់សម្រាកបុណ្យជាតិរបស់សាលា
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('leaves')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'leaves' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>ពាក្យសុំច្បាប់ ({pendingCount} រង់ចាំ)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('holidays')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'holidays' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>ប្រតិទិនឈប់សម្រាក ({holidays.length})</span>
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

      {activeTab === 'leaves' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Submit Leave Request Form */}
          <form
            onSubmit={handleSubmitLeave}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5 h-fit"
          >
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <Plus className="w-4 h-4 text-blue-900" />
              <span>ដាក់ពាក្យសុំច្បាប់ឈប់សម្រាក</span>
            </h3>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">ប្រភេទអ្នកសុំច្បាប់</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRequesterType('student');
                    setRequesterId(students[0]?.id || '');
                  }}
                  className={`py-2 text-xs font-bold rounded-xl border cursor-pointer ${
                    requesterType === 'student'
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  សិស្សានុសិស្ស
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRequesterType('teacher');
                    setRequesterId(teachers[0]?.id || '');
                  }}
                  className={`py-2 text-xs font-bold rounded-xl border cursor-pointer ${
                    requesterType === 'teacher'
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  គ្រូបង្រៀន
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                {requesterType === 'student' ? 'ជ្រើសរើសឈ្មោះសិស្ស' : 'ជ្រើសរើសឈ្មោះគ្រូ'}
              </label>
              <select
                required
                value={requesterId}
                onChange={(e) => setRequesterId(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              >
                {requesterType === 'student'
                  ? students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.khmerName} ({s.studentId})
                      </option>
                    ))
                  : teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.teacherId})
                      </option>
                    ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">ចាប់ពីថ្ងៃ</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">រហូតដល់ថ្ងៃ</label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="text-[11px] font-semibold text-blue-800 bg-blue-50 px-3 py-1.5 rounded-lg">
              រយៈពេលសុំច្បាប់សរុប៖ {calcTotalDays(startDate, endDate)} ថ្ងៃ
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">មូលហេតុសុំច្បាប់ *</label>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="ឧ. ឈឺគ្រុនក្ដៅ ឬ មានធុរៈគ្រួសារ..."
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded-xl shadow-xs cursor-pointer"
            >
              ផ្ញើពាក្យសុំច្បាប់
            </button>
          </form>

          {/* Leave Requests List */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">បញ្ជីពាក្យសុំច្បាប់ ({filteredLeaves.length})</h3>
              <div className="flex gap-1.5">
                {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                      statusFilter === st
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {st === 'all'
                      ? 'ទាំងអស់'
                      : st === 'pending'
                      ? 'រង់ចាំអនុម័ត'
                      : st === 'approved'
                      ? 'បានអនុម័ត'
                      : 'បានបដិសេធ'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredLeaves.map((lv) => (
                <div
                  key={lv.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">{lv.requesterName}</span>
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-slate-200 text-slate-700">
                        {lv.requesterType === 'student' ? 'សិស្ស' : 'គ្រូបង្រៀន'} · {lv.classOrDept}
                      </span>
                      {lv.status === 'pending' && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-800 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> រង់ចាំអនុម័ត
                        </span>
                      )}
                      {lv.status === 'approved' && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> បានអនុម័ត
                        </span>
                      )}
                      {lv.status === 'rejected' && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-100 text-rose-800 flex items-center gap-1">
                          <XCircle className="w-3 h-3" /> បានបដិសេធ
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-700">
                      មូលហេតុ៖ <span className="font-medium">{lv.reason}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      ថ្ងៃឈប់សម្រាក៖ {formatKhmerDate(lv.startDate)} ដល់ {formatKhmerDate(lv.endDate)} ({lv.totalDays} ថ្ងៃ)
                    </div>
                  </div>

                  {isStaff && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {lv.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReviewLeave(lv.id, 'approved')}
                            className="px-3 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>អនុម័ត</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewLeave(lv.id, 'rejected')}
                            className="px-3 py-1.5 text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>បដិសេធ</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          storage.deleteLeaveRequest(lv.id, currentUser.name);
                          onRefresh();
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="លុប"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {filteredLeaves.length === 0 && (
                <div className="py-10 text-center text-xs text-slate-400">
                  មិនមានពាក្យសុំច្បាប់នៅក្នុងប្រភេទនេះទេ
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Add Holiday Form */}
          <form
            onSubmit={handleAddHoliday}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5 h-fit"
          >
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <Plus className="w-4 h-4 text-blue-900" />
              <span>បន្ថែមថ្ងៃឈប់សម្រាកថ្មី</span>
            </h3>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">ឈ្មោះបុណ្យ ឬថ្ងៃឈប់សម្រាក *</label>
              <input
                type="text"
                required
                value={holidayTitle}
                onChange={(e) => setHolidayTitle(e.target.value)}
                placeholder="ឧ. ទិវាសិទ្ធិនារីអន្តរជាតិ"
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">ប្រភេទ</label>
              <select
                value={holidayType}
                onChange={(e) => setHolidayType(e.target.value as HolidayType)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              >
                <option value="national">បុណ្យជាតិ (National Holiday)</option>
                <option value="school">វិស្សមកាល / ឈប់សម្រាកសាលា</option>
                <option value="exam_break">ថ្ងៃប្រឡង / សម្រាកពិសេស</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">ថ្ងៃចាប់ផ្ដើម</label>
                <input
                  type="date"
                  required
                  value={holidayStart}
                  onChange={(e) => setHolidayStart(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">ថ្ងៃបញ្ចប់</label>
                <input
                  type="date"
                  required
                  value={holidayEnd}
                  onChange={(e) => setHolidayEnd(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">បរិយាយបន្ថែម</label>
              <input
                type="text"
                value={holidayDesc}
                onChange={(e) => setHolidayDesc(e.target.value)}
                placeholder="កំណត់ចំណាំ..."
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded-xl shadow-xs cursor-pointer"
            >
              រក្សាទុកក្នុងប្រតិទិន
            </button>
          </form>

          {/* Holidays List */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              ប្រតិទិនថ្ងៃឈប់សម្រាកប្រចាំឆ្នាំសិក្សា
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {holidays.map((h) => {
                const badge = getHolidayBadge(h.type);
                return (
                  <div
                    key={h.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex items-start justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <span className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-full border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <div className="text-xs font-bold text-slate-900">{h.title}</div>
                      <div className="text-[11px] text-blue-900 font-medium">
                        {h.startDate === h.endDate
                          ? formatKhmerDate(h.startDate)
                          : `${formatKhmerDate(h.startDate)} — ${formatKhmerDate(h.endDate)}`}
                      </div>
                      {h.description && <p className="text-[11px] text-slate-500">{h.description}</p>}
                    </div>
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          storage.deleteHoliday(h.id, currentUser.name);
                          onRefresh();
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="លុបថ្ងៃឈប់សម្រាក"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
