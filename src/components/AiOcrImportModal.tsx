import React, { useRef, useState } from 'react';
import {
  ScanLine,
  Upload,
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  FileImage,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import { AttendanceStatus, Student, Subject } from '../types/index.ts';

interface AiOcrImportModalProps {
  mode: 'grades' | 'attendance';
  classNameLabel: string;
  students: Student[];
  subjects?: Subject[];
  onApplyGrades?: (rows: Array<{ studentId: string; scores: Record<string, number> }>) => void;
  onApplyAttendance?: (
    rows: Array<{ studentId: string; status: AttendanceStatus; reason: string }>
  ) => void;
  onClose: () => void;
}

const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: 'មានវត្តមាន',
  absent_permission: 'អវត្តមាន (មានច្បាប់)',
  absent_no_permission: 'អវត្តមាន (ឥតច្បាប់)',
  late: 'មកយឺត',
  early_leave: 'ចេញមុនម៉ោង',
};

export const AiOcrImportModal: React.FC<AiOcrImportModalProps> = ({
  mode,
  classNameLabel,
  students,
  subjects = [],
  onApplyGrades,
  onApplyAttendance,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileInfo, setFileInfo] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    previewUrl?: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [summaryKm, setSummaryKm] = useState('');

  const [gradeRows, setGradeRows] = useState<
    Array<{ matchedStudentId: string; studentNameFound: string; scores: Record<string, number> }>
  >([]);
  const [attendanceRows, setAttendanceRows] = useState<
    Array<{
      matchedStudentId: string;
      studentNameFound: string;
      status: AttendanceStatus;
      reason: string;
    }>
  >([]);

  const handleFilePick = async (file: File) => {
    setErrorMsg('');
    const mime = (file.type || '').toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(mime)) {
      setErrorMsg('គាំទ្រតែរូបភាព PNG, JPG, WebP ឬឯកសារ PDF ប៉ុណ្ណោះ');
      return;
    }
    if (file.size > 4_500_000) {
      setErrorMsg('ទំហំឯកសារធំពេក (សូមប្រើរូបភាពតូចជាង 4.5MB)');
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('មិនអាចអានឯកសារបានទេ'));
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(file);
    });
    const base64 = dataUrl.split(',')[1] || '';
    setFileInfo({
      name: file.name,
      mimeType: mime,
      base64,
      previewUrl: mime.startsWith('image/') ? dataUrl : undefined,
    });
    setGradeRows([]);
    setAttendanceRows([]);
    setSummaryKm('');
  };

  const handleScanWithAi = async () => {
    if (!fileInfo) return;
    if (!storage.hasServerAuth()) {
      setErrorMsg('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/ai/ocr-import', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          mode,
          imageBase64: fileInfo.base64,
          mimeType: fileInfo.mimeType,
          students: students.map((s) => ({
            id: s.id,
            studentId: s.studentId,
            khmerName: s.khmerName,
          })),
          subjects: subjects.map((sb) => ({
            id: sb.id,
            nameKm: sb.nameKm,
          })),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || `កំហុស AI OCR (${res.status})`);
        return;
      }
      setSummaryKm(data.summaryKm || '');
      if (mode === 'grades') {
        setGradeRows(Array.isArray(data.rows) ? data.rows : []);
      } else {
        setAttendanceRows(Array.isArray(data.rows) ? data.rows : []);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចតភ្ជាប់ទៅ AI Server បានទេ');
    } finally {
      setLoading(false);
    }
  };

  const hasResults = mode === 'grades' ? gradeRows.length > 0 : attendanceRows.length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 font-khmer">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 bg-blue-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ScanLine className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold">
                {mode === 'grades'
                  ? 'AI ស្កេនតារាងពិន្ទុពីរូបថត/PDF (Grade OCR Import)'
                  : 'AI ស្កេនសន្លឹកវត្តមានពីរូបថត/PDF (Attendance OCR Import)'}
              </h3>
              <p className="text-[11px] text-blue-200">
                ថ្នាក់៖ {classNameLabel} · សិស្សក្នុងថ្នាក់ {students.length} នាក់
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-blue-900 text-blue-100 cursor-pointer"
            aria-label="បិទ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) handleFilePick(f);
            }}
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>ជ្រើសរើសរូបថតតារាង ឬ PDF</span>
            </button>

            {fileInfo && (
              <button
                type="button"
                disabled={loading}
                onClick={handleScanWithAi}
                className="px-4 py-2.5 bg-blue-950 hover:bg-blue-900 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-400" />
                )}
                <span>{loading ? 'AI កំពុងអានតារាង...' : 'វិភាគ & ទាញទិន្នន័យដោយ AI'}</span>
              </button>
            )}
          </div>

          {fileInfo && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-3 text-xs">
              {fileInfo.previewUrl ? (
                <img
                  src={fileInfo.previewUrl}
                  alt={fileInfo.name}
                  className="w-16 h-16 object-cover rounded-lg border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-blue-100 text-blue-900 flex items-center justify-center shrink-0">
                  <FileImage className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="font-bold text-slate-900 truncate">{fileInfo.name}</div>
                <div className="text-[11px] text-slate-500">
                  រួចរាល់សម្រាប់ AI ស្កេនផ្គូផ្គងឈ្មោះសិស្សក្នុងថ្នាក់
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {summaryKm && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{summaryKm}</span>
            </div>
          )}

          {mode === 'attendance' && attendanceRows.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold">
                  <tr>
                    <th className="p-2.5 text-left">សិស្សក្នុងប្រព័ន្ធ</th>
                    <th className="p-2.5 text-left">ឈ្មោះលើក្រដាស</th>
                    <th className="p-2.5 text-left">ស្ថានភាពវត្តមាន</th>
                    <th className="p-2.5 text-left">មូលហេតុ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendanceRows.map((row, idx) => {
                    const stu = students.find((s) => s.id === row.matchedStudentId);
                    return (
                      <tr key={`${row.matchedStudentId}-${idx}`}>
                        <td className="p-2.5 font-semibold text-slate-900">
                          {stu?.khmerName || row.matchedStudentId}
                        </td>
                        <td className="p-2.5 text-slate-500">{row.studentNameFound}</td>
                        <td className="p-2.5">
                          <select
                            value={row.status}
                            onChange={(e) => {
                              const val = e.target.value as AttendanceStatus;
                              setAttendanceRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, status: val } : r))
                              );
                            }}
                            className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-xs"
                          >
                            {Object.entries(ATTENDANCE_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={row.reason}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAttendanceRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, reason: val } : r))
                              );
                            }}
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {mode === 'grades' && gradeRows.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold">
                  <tr>
                    <th className="p-2.5 text-left">សិស្សក្នុងប្រព័ន្ធ</th>
                    {subjects.map((sb) => (
                      <th key={sb.id} className="p-2.5 text-center">
                        {sb.nameKm}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {gradeRows.map((row, idx) => {
                    const stu = students.find((s) => s.id === row.matchedStudentId);
                    return (
                      <tr key={`${row.matchedStudentId}-${idx}`}>
                        <td className="p-2.5 font-semibold text-slate-900 whitespace-nowrap">
                          {stu?.khmerName || row.studentNameFound}
                        </td>
                        {subjects.map((sb) => (
                          <td key={sb.id} className="p-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={150}
                              value={row.scores[sb.id] ?? ''}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setGradeRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          scores: {
                                            ...r.scores,
                                            [sb.id]: Number.isNaN(val) ? 0 : val,
                                          },
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="w-16 px-2 py-1 text-center border border-slate-200 rounded-lg text-xs"
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
          >
            បិទ
          </button>
          {hasResults && (
            <button
              type="button"
              onClick={() => {
                if (mode === 'grades' && onApplyGrades) {
                  onApplyGrades(
                    gradeRows.map((r) => ({
                      studentId: r.matchedStudentId,
                      scores: r.scores,
                    }))
                  );
                } else if (mode === 'attendance' && onApplyAttendance) {
                  onApplyAttendance(
                    attendanceRows.map((r) => ({
                      studentId: r.matchedStudentId,
                      status: r.status,
                      reason: r.reason,
                    }))
                  );
                }
                onClose();
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>បញ្ចូលក្នុងតារាងឥឡូវ</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
