import React, { useMemo, useRef, useState } from 'react';
import {
  Files,
  Upload,
  Sparkles,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Download,
  CalendarCheck2,
  X,
  FileText,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import { AttendanceStatus } from '../types/index.ts';
import { getTodayLocalStr } from '../utils/calculations.ts';

interface BatchSheetScannerPanelProps {
  onRequireServerAuth?: () => void;
}

interface SheetItem {
  id: string;
  name: string;
  mimeType: string;
  data: string;
  previewUrl?: string;
}

interface ScannedRow {
  sheetName: string;
  detectedName: string;
  matchedStudentId: string;
  matchedStudentName: string;
  score: number;
  maxScore: number;
  status: 'present' | 'absent' | 'excused' | 'late' | 'graded';
  feedbackOrNoteKm: string;
  confidence: 'high' | 'medium' | 'low';
}

export const BatchSheetScannerPanel: React.FC<BatchSheetScannerPanelProps> = ({
  onRequireServerAuth,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const classes = storage.getClasses();
  const allStudents = storage.getStudents().filter((s) => s.status !== 'បោះបង់');

  const [mode, setMode] = useState<'grading' | 'attendance'>('grading');
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '');
  const [topicOrDate, setTopicOrDate] = useState<string>(
    mode === 'attendance' ? getTodayLocalStr() : 'កិច្ចការសិស្ស / លំហាត់ប្រចាំសប្ដាហ៍'
  );
  const [maxScore, setMaxScore] = useState<number>(100);
  const [sheets, setSheets] = useState<SheetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [summaryKm, setSummaryKm] = useState('');
  const [rows, setRows] = useState<ScannedRow[]>([]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId),
    [classes, selectedClassId]
  );

  const classRoster = useMemo(
    () => allStudents.filter((s) => !selectedClassId || s.classId === selectedClassId),
    [allStudents, selectedClassId]
  );

  const handleModeSwitch = (nextMode: 'grading' | 'attendance') => {
    setMode(nextMode);
    setRows([]);
    setSummaryKm('');
    setErrorMsg('');
    setSuccessMsg('');
    setTopicOrDate(
      nextMode === 'attendance' ? getTodayLocalStr() : 'កិច្ចការសិស្ស / លំហាត់ប្រចាំសប្ដាហ៍'
    );
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg('');
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
    const picked = Array.from(fileList).slice(0, 6 - sheets.length);
    const nextItems: SheetItem[] = [];

    for (const file of picked) {
      const mime = (file.type || '').toLowerCase();
      if (!allowed.includes(mime)) {
        setErrorMsg(`ឯកសារ "${file.name}" ត្រូវតែជា PNG, JPG, WebP ឬ PDF ប៉ុណ្ណោះ`);
        continue;
      }
      if (file.size > 4_500_000) {
        setErrorMsg(`ឯកសារ "${file.name}" ធំជាង 4.5MB`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('មិនអាចអានឯកសារបានទេ'));
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });
      const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      nextItems.push({
        id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: mime,
        data: b64,
        previewUrl: mime.startsWith('image/') ? dataUrl : undefined,
      });
    }
    if (nextItems.length > 0) {
      setSheets((prev) => [...prev, ...nextItems].slice(0, 6));
    }
  };

  const runBatchScan = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    if (!storage.hasServerAuth()) {
      setErrorMsg('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន');
      onRequireServerAuth?.();
      return;
    }
    if (sheets.length === 0) {
      setErrorMsg('សូមជ្រើសរើសរូបភាព ឬ PDF យ៉ាងតិច ១ សន្លឹកជាមុនសិន');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/ai/batch-scan-sheets', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          mode,
          className: selectedClass?.name || 'ថ្នាក់រៀន',
          topicOrDate,
          maxScore,
          rosterHints: classRoster.map((s) => ({
            studentId: s.id,
            studentCode: s.studentId,
            khmerName: s.khmerName,
          })),
          sheets: sheets.map((s) => ({
            name: s.name,
            mimeType: s.mimeType,
            data: s.data,
          })),
        }),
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
      setSummaryKm(String(data.summaryKm || ''));
      setRows(Array.isArray(data.rows) ? data.rows : []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចតភ្ជាប់ទៅ AI Server បានទេ');
    } finally {
      setLoading(false);
    }
  };

  const mapScannedStatusToAttendance = (status: string): AttendanceStatus => {
    if (status === 'absent') return 'absent_no_permission';
    if (status === 'excused') return 'absent_permission';
    if (status === 'late') return 'late';
    return 'present';
  };

  const handleSaveAttendanceFromScan = () => {
    if (!selectedClassId || rows.length === 0) return;
    const validRows = rows.filter((r) => r.matchedStudentId);
    if (validRows.length === 0) {
      setErrorMsg('សូមជ្រើសរើសឈ្មោះសិស្សផ្គូផ្គងឱ្យបានយ៉ាងតិច ១ នាក់មុនរក្សាទុកវត្តមាន');
      return;
    }
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(topicOrDate.trim())
      ? topicOrDate.trim()
      : getTodayLocalStr();

    const entries = classRoster.map((stu) => {
      const found = validRows.find((r) => r.matchedStudentId === stu.id);
      const st: AttendanceStatus = found ? mapScannedStatusToAttendance(found.status) : 'present';
      return {
        studentId: stu.id,
        studentName: stu.khmerName,
        status: st,
        reason: found?.feedbackOrNoteKm || 'ស្កេនបញ្ជីវត្តមានដោយ AI',
      };
    });

    const activeUser = storage.getCurrentSession();
    const res = storage.saveAttendanceSession(
      selectedClassId,
      targetDate,
      'ពេញមួយថ្ងៃ',
      undefined,
      entries,
      activeUser?.id || 'system',
      activeUser?.name || 'Teacher'
    );
    setSuccessMsg(
      `បានរក្សាទុកវត្តមានថ្នាក់ ${selectedClass?.name || ''} ថ្ងៃទី ${targetDate} (${entries.length} នាក់)${res.unexcusedAlertsSent > 0 ? ` និងផ្ញើដំណឹងអវត្តមានឥតច្បាប់ ${res.unexcusedAlertsSent} ករណី` : ''}។`
    );
  };

  const handleExportCsv = () => {
    if (rows.length === 0) return;
    const header = ['Sheet', 'DetectedName', 'MatchedStudent', 'Score', 'MaxScore', 'Status', 'Note'];
    const lines = rows.map((r) =>
      [
        r.sheetName,
        r.detectedName,
        r.matchedStudentName,
        String(r.score),
        String(r.maxScore),
        r.status,
        r.feedbackOrNoteKm,
      ]
        .map((v) => `"${String(v || '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = '\uFEFF' + [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `batch-scan-${mode}-${getTodayLocalStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 font-khmer">
      {/* Left: Upload & Configuration */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Files className="w-4 h-4 text-blue-900" />
          <h2 className="text-sm font-bold text-slate-900">
            ស្កេនច្រើនសន្លឹកព្រមគ្នា (Batch Homework & Attendance OCR)
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => handleModeSwitch('grading')}
            className={`py-2 px-2.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
              mode === 'grading' ? 'bg-blue-950 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            កែកិច្ចការច្រើនសន្លឹក
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('attendance')}
            className={`py-2 px-2.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
              mode === 'attendance' ? 'bg-blue-950 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ស្កេនសន្លឹកវត្តមាន OCR
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              ជ្រើសរើសថ្នាក់ ({classRoster.length} សិស្ស)
            </label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.gradeLevel})
                </option>
              ))}
            </select>
          </div>
          {mode === 'grading' ? (
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">ពិន្ទុពេញ</label>
              <input
                type="number"
                min={10}
                max={200}
                value={maxScore}
                onChange={(e) => setMaxScore(Number(e.target.value) || 100)}
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono tabular-nums"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                កាលបរិច្ឆេទវត្តមាន
              </label>
              <input
                type="date"
                value={/^\d{4}-\d{2}-\d{2}$/.test(topicOrDate) ? topicOrDate : getTodayLocalStr()}
                onChange={(e) => setTopicOrDate(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
              />
            </div>
          )}
        </div>

        {mode === 'grading' && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              ប្រធានបទកិច្ចការ / វិញ្ញាសា
            </label>
            <input
              type="text"
              value={topicOrDate}
              onChange={(e) => setTopicOrDate(e.target.value)}
              className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,application/pdf"
          className="hidden"
          onChange={(e) => {
            handleFilesSelected(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={sheets.length >= 6}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-3 px-4 border-2 border-dashed border-slate-300 hover:border-blue-800 rounded-xl bg-slate-50 hover:bg-blue-50/40 text-xs font-bold text-slate-700 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-4 h-4 text-blue-900" />
            <span>ជ្រើសរើសរូបភាព ឬ PDF ច្រើនសន្លឹក ({sheets.length}/6)</span>
          </button>

          {sheets.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {sheets.map((s) => (
                <div
                  key={s.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {s.previewUrl ? (
                      <img
                        src={s.previewUrl}
                        alt={s.name}
                        className="w-8 h-8 rounded object-cover shrink-0 border border-slate-200"
                      />
                    ) : (
                      <FileText className="w-4 h-4 text-blue-800 shrink-0" />
                    )}
                    <span className="truncate font-semibold text-slate-800">{s.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheets((prev) => prev.filter((x) => x.id !== s.id))}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={loading || sheets.length === 0}
          onClick={runBatchScan}
          className="w-full py-2.5 px-4 bg-blue-950 hover:bg-blue-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
          ) : (
            <Sparkles className="w-4 h-4 text-amber-400" />
          )}
          <span>
            {loading
              ? 'AI កំពុងស្កេន & ផ្គូផ្គងឈ្មោះ...'
              : mode === 'attendance'
              ? `ស្កេនបញ្ជីវត្តមាន (${sheets.length} សន្លឹក)`
              : `កែកិច្ចការព្រមគ្នា (${sheets.length} សន្លឹក)`}
          </span>
        </button>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Right: Editable Extracted Results Table */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            លទ្ធផលស្កេន និងផ្គូផ្គងសិស្ស ({rows.length} ជួរ)
          </h2>
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ទាញយក CSV</span>
              </button>
              {mode === 'attendance' && (
                <button
                  type="button"
                  onClick={handleSaveAttendanceFromScan}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <CalendarCheck2 className="w-3.5 h-3.5" />
                  <span>រក្សាទុកចូលវត្តមានប្រចាំថ្ងៃ</span>
                </button>
              )}
            </div>
          )}
        </div>

        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {summaryKm && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed">
            {summaryKm}
          </div>
        )}

        {rows.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400">
            ភ្ជាប់រូបភាព ឬ PDF សន្លឹកកិច្ចការ / បញ្ជីវត្តមាន រួចចុចប៊ូតុងស្កេនដើម្បីឱ្យ AI ដកស្រង់ និងផ្គូផ្គងឈ្មោះសិស្សដោយស្វ័យប្រវត្តិ។
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                  <th className="py-2.5 px-2.5">ឈ្មោះលើសន្លឹក</th>
                  <th className="py-2.5 px-2.5">ផ្គូផ្គងសិស្សក្នុងប្រព័ន្ធ</th>
                  <th className="py-2.5 px-2.5">{mode === 'attendance' ? 'ស្ថានភាព' : 'ពិន្ទុ'}</th>
                  <th className="py-2.5 px-2.5">មតិ / កំណត់ចំណាំ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-2.5">
                      <div className="font-bold text-slate-900">{row.detectedName || '—'}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {row.sheetName} · {row.confidence}
                      </div>
                    </td>
                    <td className="py-2 px-2.5">
                      <select
                        value={row.matchedStudentId}
                        onChange={(e) => {
                          const sid = e.target.value;
                          const stu = classRoster.find((s) => s.id === sid);
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    matchedStudentId: sid,
                                    matchedStudentName: stu?.khmerName || '',
                                  }
                                : item
                            )
                          );
                        }}
                        className="text-xs px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg max-w-[170px]"
                      >
                        <option value="">-- មិនទាន់ផ្គូផ្គង --</option>
                        {classRoster.map((stu) => (
                          <option key={stu.id} value={stu.id}>
                            {stu.khmerName} ({stu.studentId})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-2.5">
                      {mode === 'attendance' ? (
                        <select
                          value={row.status}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, status: e.target.value as any } : item
                              )
                            )
                          }
                          className="text-xs px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        >
                          <option value="present">មករៀន</option>
                          <option value="absent">ឥតច្បាប់</option>
                          <option value="excused">មានច្បាប់</option>
                          <option value="late">យឺត</option>
                        </select>
                      ) : (
                        <input
                          type="number"
                          value={row.score}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, score: Number(e.target.value) || 0 } : item
                              )
                            )
                          }
                          className="w-16 text-xs px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums font-bold text-blue-950"
                        />
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-slate-700">{row.feedbackOrNoteKm}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
