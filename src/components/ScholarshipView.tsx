import React, { useState, useMemo } from 'react';
import {
  HandHeart,
  Plus,
  Search,
  CheckCircle2,
  Trash2,
  Edit3,
  Download,
  X,
} from 'lucide-react';
import {
  ScholarshipRecord,
  ScholarshipStatus,
  ScholarshipType,
  Student,
  SchoolClass,
  AcademicYear,
  User,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { getTodayLocalStr } from '../utils/calculations.ts';

interface ScholarshipViewProps {
  scholarships: ScholarshipRecord[];
  students: Student[];
  classes: SchoolClass[];
  academicYears: AcademicYear[];
  currentUser: User;
  onRefresh: () => void;
}

const SCHOLARSHIP_TYPE_LABELS: Record<ScholarshipType, string> = {
  moeys_poor: 'អាហារូបករណ៍សិស្សក្រីក្រ (ក្រសួងអប់រំ)',
  donor_cash: 'ប្រាក់ឧបត្ថម្ភពីសប្បុរសជន',
  bicycle_kit: 'កង់ និងសម្ភារៈសិក្សា',
  uniform_books: 'ឯកសណ្ឋាន និងសៀវភៅពុម្ព',
  excellence_grant: 'រង្វាន់លើកទឹកចិត្តសិស្សពូកែ',
};

const SCHOLARSHIP_STATUS_LABELS: Record<ScholarshipStatus, string> = {
  active: 'កំពុងទទួលជំនួយ',
  disbursed: 'បានប្រគល់ជូនរួច',
  completed: 'បានបញ្ចប់វគ្គ',
  suspended: 'ផ្អាកជាបណ្ដោះអាសន្ន',
};

export const ScholarshipView: React.FC<ScholarshipViewProps> = ({
  scholarships,
  students,
  classes,
  academicYears,
  currentUser,
  onRefresh,
}) => {
  const canManage =
    currentUser.role === 'admin' ||
    currentUser.role === 'director' ||
    currentUser.role === 'teacher';

  const defaultAcademicYear =
    academicYears.find((a) => a.isCurrent)?.name || academicYears[0]?.name || '២០២៥-២០២៦';

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<ScholarshipType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ScholarshipStatus | 'all'>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Form states
  const [studentId, setStudentId] = useState(students[0]?.id || '');
  const [scholarshipType, setScholarshipType] = useState<ScholarshipType>('moeys_poor');
  const [donorName, setDonorName] = useState('ក្រសួងអប់រំ យុវជន និងកីឡា');
  const [aidDetails, setAidDetails] = useState('');
  const [amountRiel, setAmountRiel] = useState<string>('240000');
  const [disbursedDate, setDisbursedDate] = useState(() => getTodayLocalStr());
  const [status, setStatus] = useState<ScholarshipStatus>('active');
  const [notes, setNotes] = useState('');

  const visibleRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scholarships.filter((item) => {
      if (
        (currentUser.role === 'student' || currentUser.role === 'parent') &&
        currentUser.associatedId &&
        item.studentId !== currentUser.associatedId
      ) {
        return false;
      }
      if (typeFilter !== 'all' && item.scholarshipType !== typeFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.studentCode.toLowerCase().includes(q) ||
        item.className.toLowerCase().includes(q) ||
        item.donorName.toLowerCase().includes(q) ||
        item.aidDetails.toLowerCase().includes(q)
      );
    });
  }, [scholarships, currentUser, typeFilter, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    const uniqueStudents = new Set(visibleRecords.map((r) => r.studentId)).size;
    const disbursedCount = visibleRecords.filter(
      (r) => r.status === 'disbursed' || r.status === 'completed'
    ).length;
    const totalRiel = visibleRecords.reduce((sum, r) => sum + (Number(r.amountRiel) || 0), 0);
    return {
      total: visibleRecords.length,
      uniqueStudents,
      disbursedCount,
      totalRiel,
    };
  }, [visibleRecords]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const resetForm = () => {
    setEditingId(null);
    setStudentId(students[0]?.id || '');
    setScholarshipType('moeys_poor');
    setDonorName('ក្រសួងអប់រំ យុវជន និងកីឡា');
    setAidDetails('');
    setAmountRiel('240000');
    setDisbursedDate(getTodayLocalStr());
    setStatus('active');
    setNotes('');
    setIsFormOpen(false);
  };

  const handleEdit = (item: ScholarshipRecord) => {
    setEditingId(item.id);
    setStudentId(item.studentId);
    setScholarshipType(item.scholarshipType);
    setDonorName(item.donorName);
    setAidDetails(item.aidDetails);
    setAmountRiel(String(item.amountRiel || 0));
    setDisbursedDate(item.disbursedDate);
    setStatus(item.status);
    setNotes(item.notes || '');
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === studentId);
    if (!stu || !donorName.trim() || !aidDetails.trim()) return;
    const cls = classes.find((c) => c.id === stu.classId);

    storage.saveScholarship(
      {
        id: editingId || undefined,
        studentId: stu.id,
        studentCode: stu.studentId,
        studentName: stu.khmerName,
        className: cls?.name || 'ថ្នាក់រៀន',
        academicYear: defaultAcademicYear,
        scholarshipType,
        donorName: donorName.trim(),
        aidDetails: aidDetails.trim(),
        amountRiel: Number(amountRiel) || 0,
        disbursedDate,
        status,
        notes: notes.trim() || undefined,
        recordedBy: currentUser.name,
      },
      currentUser.name
    );

    onRefresh();
    showToast(editingId ? 'បានកែប្រែកំណត់ត្រាអាហារូបករណ៍រួចរាល់' : 'បានចុះបញ្ជីសិស្សអាហារូបករណ៍ថ្មីរួចរាល់');
    resetForm();
  };

  const handleExportCsv = () => {
    const headers = ['Student Code', 'Name', 'Class', 'Type', 'Donor', 'Aid Details', 'Amount (KHR)', 'Date', 'Status'];
    const rows = visibleRecords.map((r) => [
      r.studentCode,
      `"${r.studentName.replace(/"/g, '""')}"`,
      `"${r.className.replace(/"/g, '""')}"`,
      `"${SCHOLARSHIP_TYPE_LABELS[r.scholarshipType]}"`,
      `"${r.donorName.replace(/"/g, '""')}"`,
      `"${r.aidDetails.replace(/"/g, '""')}"`,
      String(r.amountRiel || 0),
      r.disbursedDate,
      SCHOLARSHIP_STATUS_LABELS[r.status],
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `scholarships-${getTodayLocalStr()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 font-khmer">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 text-white rounded-2xl p-5 sm:p-6 border border-amber-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base sm:text-xl font-bold font-moul text-white flex items-center gap-2.5">
            <HandHeart className="w-5 h-5 text-amber-400 shrink-0" />
            <span>ការគ្រប់គ្រងអាហារូបករណ៍ & ជំនួយសិក្សា</span>
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            តាមដានសិស្សទទួលអាហារូបករណ៍ កង់ សៀវភៅ និងជំនួយឧបត្ថម្ភប្រកបដោយតម្លាភាព
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={visibleRecords.length === 0}
            className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-amber-300" />
            <span>ទាញយក CSV</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => (isFormOpen ? resetForm() : setIsFormOpen(true))}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isFormOpen ? 'បិទទម្រង់' : 'បន្ថែមអ្នកទទួលជំនួយ'}</span>
            </button>
          )}
        </div>
      </div>

      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">កំណត់ត្រាជំនួយសរុប</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.total}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">សិស្សទទួលផលសរុប</div>
          <div className="text-2xl font-bold text-blue-900 mt-1 tabular-nums">{stats.uniqueStudents} នាក់</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">បានប្រគល់ជូនរួចរាល់</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{stats.disbursedCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">ថវិកាឧបត្ថម្ភសរុប</div>
          <div className="text-xl sm:text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {stats.totalRiel.toLocaleString('en-US')} ៛
          </div>
        </div>
      </div>

      {/* Add/Edit Form */}
      {canManage && isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              {editingId ? 'កែប្រែព័ត៌មានអាហារូបករណ៍' : 'ចុះបញ្ជីសិស្សទទួលអាហារូបករណ៍ ឬជំនួយ'}
            </h2>
            <button
              type="button"
              onClick={resetForm}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="បិទ"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">សិស្សទទួលជំនួយ *</label>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              >
                {students.map((s) => {
                  const cls = classes.find((c) => c.id === s.classId);
                  return (
                    <option key={s.id} value={s.id}>
                      {s.khmerName} ({s.studentId} · {cls?.name || ''})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">ប្រភេទជំនួយ *</label>
              <select
                value={scholarshipType}
                onChange={(e) => setScholarshipType(e.target.value as ScholarshipType)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              >
                {Object.entries(SCHOLARSHIP_TYPE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">ស្ថាប័ន / សប្បុរសជនឧបត្ថម្ភ *</label>
              <input
                type="text"
                required
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="ឧ. ក្រសួងអប់រំ ឬ សប្បុរសជន..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">បរិយាយជំនួយ / សម្ភារៈទទួលបាន *</label>
              <input
                type="text"
                required
                value={aidDetails}
                onChange={(e) => setAidDetails(e.target.value)}
                placeholder="ឧ. ប្រាក់ឧបត្ថម្ភប្រចាំឆ្នាំ ២៤០,០០០៛ + កង់ ១ គ្រឿង + សៀវភៅ ១០ ក្បាល"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">តម្លៃជាទឹកប្រាក់ (រៀល)</label>
              <input
                type="number"
                min={0}
                max={100000000}
                value={amountRiel}
                onChange={(e) => setAmountRiel(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl tabular-nums"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">កាលបរិច្ឆេទផ្ដល់ជំនួយ</label>
              <input
                type="date"
                required
                value={disbursedDate}
                onChange={(e) => setDisbursedDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl tabular-nums"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">ស្ថានភាព</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ScholarshipStatus)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              >
                {Object.entries(SCHOLARSHIP_STATUS_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">កំណត់សម្គាល់</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ព័ត៌មានបន្ថែម..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 text-xs">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
            >
              បោះបង់
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white rounded-xl font-bold cursor-pointer"
            >
              {editingId ? 'រក្សាទុកការកែប្រែ' : 'រក្សាទុកកំណត់ត្រា'}
            </button>
          </div>
        </form>
      )}

      {/* Filters & Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរកតាមឈ្មោះសិស្ស ថ្នាក់ ឬសប្បុរសជន..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as ScholarshipType | 'all')}
            className="text-xs bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold"
          >
            <option value="all">គ្រប់ប្រភេទជំនួយ</option>
            {Object.entries(SCHOLARSHIP_TYPE_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ScholarshipStatus | 'all')}
            className="text-xs bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold"
          >
            <option value="all">គ្រប់ស្ថានភាព</option>
            {Object.entries(SCHOLARSHIP_STATUS_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100/80 text-slate-700 border-b border-slate-200">
                <th className="py-3 px-3 font-bold text-center w-12">ល.រ</th>
                <th className="py-3 px-3.5 font-bold">សិស្ស & ថ្នាក់</th>
                <th className="py-3 px-3.5 font-bold">ប្រភេទ & ម្ចាស់ជំនួយ</th>
                <th className="py-3 px-3.5 font-bold">សម្ភារៈ / បរិយាយ</th>
                <th className="py-3 px-3.5 font-bold text-right">ទឹកប្រាក់ (រៀល)</th>
                <th className="py-3 px-3.5 font-bold">កាលបរិច្ឆេទ</th>
                <th className="py-3 px-3.5 font-bold">ស្ថានភាព</th>
                {canManage && <th className="py-3 px-3.5 font-bold text-right">សកម្មភាព</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRecords.map((rec, idx) => (
                <tr key={rec.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3 text-center font-english tabular-nums text-black">
                    {String(idx + 1).padStart(3, '0')}
                  </td>
                  <td className="py-3 px-3.5">
                    <div className="font-bold text-slate-900">{rec.studentName}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {rec.studentCode} · {rec.className}
                    </div>
                  </td>
                  <td className="py-3 px-3.5">
                    <div className="font-semibold text-blue-950">
                      {SCHOLARSHIP_TYPE_LABELS[rec.scholarshipType]}
                    </div>
                    <div className="text-[11px] text-slate-500">{rec.donorName}</div>
                  </td>
                  <td className="py-3 px-3.5 text-slate-700 max-w-xs">{rec.aidDetails}</td>
                  <td className="py-3 px-3.5 text-right font-mono font-bold tabular-nums text-slate-900">
                    {(rec.amountRiel || 0).toLocaleString('en-US')}
                  </td>
                  <td className="py-3 px-3.5 whitespace-nowrap tabular-nums text-slate-600">
                    {rec.disbursedDate}
                  </td>
                  <td className="py-3 px-3.5 whitespace-nowrap font-semibold">
                    <span
                      className={
                        rec.status === 'disbursed' || rec.status === 'completed'
                          ? 'text-emerald-700'
                          : rec.status === 'suspended'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }
                    >
                      {SCHOLARSHIP_STATUS_LABELS[rec.status]}
                    </span>
                  </td>
                  {canManage && (
                    <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-1.5">
                      {rec.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => {
                            storage.updateScholarshipStatus(rec.id, 'disbursed', currentUser.name);
                            onRefresh();
                            showToast('បានបញ្ជាក់ការប្រគល់ជំនួយរួចរាល់');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] cursor-pointer"
                        >
                          ប្រគល់រួច
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleEdit(rec)}
                        title="កែប្រែ"
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer align-middle"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          storage.deleteScholarship(rec.id, currentUser.name);
                          onRefresh();
                          showToast('បានលុបកំណត់ត្រា');
                        }}
                        title="លុប"
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer align-middle"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {visibleRecords.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="py-10 text-center text-slate-400">
                    <p className="text-xs font-semibold text-slate-600">
                      មិនទាន់មានទិន្នន័យសិស្សអាហារូបករណ៍ ឬជំនួយសិក្សាទេ
                    </p>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setIsFormOpen(true)}
                        className="mt-3 px-4 py-2 bg-blue-950 text-white text-xs font-bold rounded-xl cursor-pointer"
                      >
                        បន្ថែមអ្នកទទួលជំនួយដំបូង
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
