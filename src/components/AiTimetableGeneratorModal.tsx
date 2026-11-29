import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  CalendarDays,
  Check,
  Clock,
  School,
} from 'lucide-react';
import { SchoolClass, Teacher, Subject, TimetableSlot } from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { toKhmerNum } from '../utils/calculations.ts';

type DayOfWeek = 'ច័ន្ទ' | 'អង្គារ' | 'ពុធ' | 'ព្រហស្បតិ៍' | 'សុក្រ' | 'សៅរ៍';

interface AiTimetableGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: SchoolClass[];
  teachers: Teacher[];
  subjects: Subject[];
  existingSlots: TimetableSlot[];
  defaultClassId?: string;
  onApplied: (scheduledClassIds: string[], summaryText: string) => void;
}

const ALL_DAYS: DayOfWeek[] = ['ច័ន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];
const ALL_PERIODS = [
  { num: 1, label: 'ម៉ោង ១ (០៧:០០)' },
  { num: 2, label: 'ម៉ោង ២ (០៧:៥៥)' },
  { num: 3, label: 'ម៉ោង ៣ (០៩:០០)' },
  { num: 4, label: 'ម៉ោង ៤ (០៩:៥៥)' },
  { num: 5, label: 'ម៉ោង ៥ (១៣:៣០)' },
  { num: 6, label: 'ម៉ោង ៦ (១៤:២៥)' },
];

export const AiTimetableGeneratorModal: React.FC<AiTimetableGeneratorModalProps> = ({
  isOpen,
  onClose,
  classes,
  teachers,
  subjects,
  existingSlots,
  defaultClassId,
  onApplied,
}) => {
  const [scopeMode, setScopeMode] = useState<'single' | 'multi'>('single');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>(() =>
    defaultClassId ? [defaultClassId] : classes[0]?.id ? [classes[0].id] : []
  );
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>([...ALL_DAYS]);
  const [selectedPeriods, setSelectedPeriods] = useState<number[]>([1, 2, 3, 4]);
  const [replaceExisting, setReplaceExisting] = useState<boolean>(false);
  const [extraInstructions, setExtraInstructions] = useState<string>('');

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [generatedSlots, setGeneratedSlots] = useState<Array<Omit<TimetableSlot, 'id'>>>([]);
  const [summaryKm, setSummaryKm] = useState<string>('');
  const [usedModel, setUsedModel] = useState<string>('');
  const [repairedCount, setRepairedCount] = useState<number>(0);
  const [previewClassFilter, setPreviewClassFilter] = useState<string>('all');

  const effectiveTargetIds = useMemo(() => {
    if (scopeMode === 'single') {
      const first = selectedClassIds[0] || defaultClassId || classes[0]?.id;
      return first ? [first] : [];
    }
    return selectedClassIds;
  }, [scopeMode, selectedClassIds, defaultClassId, classes]);

  const filteredPreviewSlots = useMemo(() => {
    if (previewClassFilter === 'all') return generatedSlots;
    return generatedSlots.filter((s) => s.classId === previewClassFilter);
  }, [generatedSlots, previewClassFilter]);

  if (!isOpen) return null;

  const toggleClassId = (id: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleDay = (d: DayOfWeek) => {
    setSelectedDays((prev) =>
      prev.includes(d)
        ? prev.length > 1
          ? prev.filter((x) => x !== d)
          : prev
        : [...prev, d]
    );
  };

  const togglePeriod = (p: number) => {
    setSelectedPeriods((prev) =>
      prev.includes(p)
        ? prev.length > 1
          ? prev.filter((x) => x !== p)
          : prev
        : [...prev, p].sort((a, b) => a - b)
    );
  };

  const handleGenerate = async () => {
    if (effectiveTargetIds.length === 0) {
      setErrorMsg('សូមជ្រើសរើសថ្នាក់រៀនយ៉ាងតិច ១!');
      return;
    }
    if (teachers.length === 0 || subjects.length === 0) {
      setErrorMsg('ត្រូវការទិន្នន័យគ្រូបង្រៀន និងមុខវិជ្ជាយ៉ាងតិច ១ នៅក្នុងប្រព័ន្ធ!');
      return;
    }

    setErrorMsg('');
    setIsGenerating(true);
    setGeneratedSlots([]);
    setSummaryKm('');

    try {
      const res = await fetch('/api/ai/generate-timetable', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          classes,
          teachers,
          subjects,
          existingSlots,
          targetClassIds: effectiveTargetIds,
          days: selectedDays,
          periods: selectedPeriods,
          replaceExisting,
          extraInstructions,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || 'មិនអាចបង្កើតកាលវិភាគ AI បានទេ។');
        return;
      }

      const slots = Array.isArray(data.slots) ? data.slots : [];
      setGeneratedSlots(slots);
      setSummaryKm(String(data.summaryKm || ''));
      setUsedModel(String(data.model || ''));
      setRepairedCount(Number(data.repairedCount || 0));
      setPreviewClassFilter(effectiveTargetIds.length === 1 ? effectiveTargetIds[0] : 'all');
    } catch (err: any) {
      setErrorMsg(err?.message || 'មានបញ្ហាតភ្ជាប់ទៅកាន់ Server។');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyAll = () => {
    if (generatedSlots.length === 0) return;
    const replaceIds = replaceExisting ? effectiveTargetIds : [];
    const result = storage.applyBulkTimetableSlots(generatedSlots, replaceIds, 'រដ្ឋបាលសាលា');
    onApplied(
      effectiveTargetIds,
      `បានអនុវត្តកាលវិភាគ AI ដោយជោគជ័យ៖ បន្ថែមថ្មី ${result.added} ម៉ោង (គ្មានការប៉ះទង្គិច)!`
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Modal Header */}
        <div className="p-5 bg-gradient-to-r from-blue-950 via-indigo-950 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-moul text-sm sm:text-base font-bold text-amber-300">
                រៀបចំកាលវិភាគស្វ័យប្រវត្តិដោយ AI (Conflict-Free Scheduler)
              </h3>
              <p className="text-[11px] text-slate-300">
                បែងចែកមុខវិជ្ជាតាមឯកទេសគ្រូ និងផ្ទៀងផ្ទាត់គ្មានការជាន់ម៉ោងគ្រូ ឬបន្ទប់រៀន
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 1: Scope & Schedule Parameters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <School className="w-4 h-4 text-blue-900" />
                  <span>វិសាលភាពថ្នាក់រៀន</span>
                </label>
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setScopeMode('single');
                      if (selectedClassIds.length === 0 && classes[0]) {
                        setSelectedClassIds([classes[0].id]);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      scopeMode === 'single' ? 'bg-blue-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    ថ្នាក់តែ ១
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScopeMode('multi');
                      setSelectedClassIds(classes.map((c) => c.id));
                    }}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      scopeMode === 'multi' ? 'bg-blue-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    ថ្នាក់ច្រើន / ទាំងអស់
                  </button>
                </div>
              </div>

              {scopeMode === 'single' ? (
                <select
                  value={selectedClassIds[0] || classes[0]?.id || ''}
                  onChange={(e) => setSelectedClassIds([e.target.value])}
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 font-bold text-slate-800"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.roomNumber})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="max-h-28 overflow-y-auto grid grid-cols-2 gap-1.5 bg-white p-2 rounded-xl border border-slate-200">
                  {classes.map((c) => {
                    const checked = selectedClassIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleClassId(c.id)}
                          className="rounded border-slate-300 text-blue-900"
                        />
                        <span className="truncate">{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="w-4 h-4 rounded border-amber-300 text-blue-900"
                />
                <span className="text-[11px] font-semibold text-amber-950">
                  ជំនួសកាលវិភាគចាស់របស់ថ្នាក់ដែលបានជ្រើសរើស (Replace Existing)
                </span>
              </label>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-blue-900" />
                  <span>ថ្ងៃសិក្សាអនុញ្ញាត</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_DAYS.map((d) => {
                    const active = selectedDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDay(d)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-blue-900" />
                    <span>ម៉ោងសិក្សា</span>
                  </label>
                  <div className="flex gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setSelectedPeriods([1, 2, 3, 4])}
                      className="text-blue-800 hover:underline font-semibold cursor-pointer"
                    >
                      ពេលព្រឹក (១-៤)
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedPeriods([1, 2, 3, 4, 5, 6])}
                      className="text-blue-800 hover:underline font-semibold cursor-pointer"
                    >
                      ពេញថ្ងៃ (១-៦)
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {ALL_PERIODS.map((p) => {
                    const active = selectedPeriods.includes(p.num);
                    return (
                      <button
                        key={p.num}
                        type="button"
                        onClick={() => togglePeriod(p.num)}
                        className={`px-2 py-1 text-[10px] font-semibold rounded-lg border cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        ម៉ោងទី {toKhmerNum(p.num)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Optional extra AI instructions */}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={extraInstructions}
              onChange={(e) => setExtraInstructions(e.target.value)}
              placeholder="លក្ខខណ្ឌបន្ថែមសម្រាប់ AI (ឧ. ដាក់គណិតវិទ្យា និងភាសាខ្មែរនៅម៉ោងព្រឹក ១-២, អប់រំកាយនៅម៉ោងចុង)..."
              className="flex-1 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 focus:outline-hidden focus:ring-2 focus:ring-indigo-600"
            />
            <button
              type="button"
              disabled={isGenerating || effectiveTargetIds.length === 0}
              onClick={handleGenerate}
              className="px-5 py-2.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>AI កំពុងរៀបចំ...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>បង្កើតកាលវិភាគ AI</span>
                </>
              )}
            </button>
          </div>

          {/* Generated Preview & Conflict Verification */}
          {generatedSlots.length > 0 && (
            <div className="border border-emerald-200 rounded-2xl overflow-hidden bg-white">
              <div className="p-3.5 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-emerald-950">
                      ផ្ទៀងផ្ទាត់រួចរាល់៖ ០ ការប៉ះទង្គិច (Conflict-Free · {toKhmerNum(generatedSlots.length)} ម៉ោង)
                    </div>
                    <div className="text-[11px] text-emerald-800">
                      {summaryKm}
                      {repairedCount > 0 && ` · បានកែសម្រួលទីតាំងស្វ័យប្រវត្តិ ${repairedCount} ម៉ោង`}
                      {usedModel && ` · ${usedModel}`}
                    </div>
                  </div>
                </div>

                {effectiveTargetIds.length > 1 && (
                  <select
                    value={previewClassFilter}
                    onChange={(e) => setPreviewClassFilter(e.target.value)}
                    className="text-xs bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-800"
                  >
                    <option value="all">គ្រប់ថ្នាក់ ({generatedSlots.length} ម៉ោង)</option>
                    {effectiveTargetIds.map((cid) => {
                      const cls = classes.find((c) => c.id === cid);
                      return (
                        <option key={cid} value={cid}>
                          {cls?.name || cid}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-semibold">ថ្នាក់រៀន</th>
                      <th className="py-2 px-3 font-semibold">ថ្ងៃ</th>
                      <th className="py-2 px-3 font-semibold">ម៉ោង</th>
                      <th className="py-2 px-3 font-semibold">មុខវិជ្ជា</th>
                      <th className="py-2 px-3 font-semibold">គ្រូបង្រៀន</th>
                      <th className="py-2 px-3 font-semibold">បន្ទប់</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPreviewSlots.map((slot, idx) => {
                      const cls = classes.find((c) => c.id === slot.classId);
                      return (
                        <tr key={`${slot.classId}-${slot.dayOfWeek}-${slot.period}-${idx}`} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-bold text-slate-800">{cls?.name || slot.classId}</td>
                          <td className="py-2 px-3 text-blue-900 font-semibold">ថ្ងៃ{slot.dayOfWeek}</td>
                          <td className="py-2 px-3 text-slate-600">
                            ម៉ោងទី {toKhmerNum(slot.period)} ({slot.startTime}-{slot.endTime})
                          </td>
                          <td className="py-2 px-3 font-bold text-slate-900">{slot.subjectName}</td>
                          <td className="py-2 px-3 text-slate-700">{slot.teacherName}</td>
                          <td className="py-2 px-3 text-slate-500">{slot.room}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>ពិនិត្យការជាន់ម៉ោងគ្រូ និងបន្ទប់រៀនជាមួយកាលវិភាគសាលាទាំងមូល</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              បិទ
            </button>
            <button
              type="button"
              disabled={generatedSlots.length === 0}
              onClick={handleApplyAll}
              className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>អនុវត្ត & រក្សាទុក ({toKhmerNum(generatedSlots.length)} ម៉ោង)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
