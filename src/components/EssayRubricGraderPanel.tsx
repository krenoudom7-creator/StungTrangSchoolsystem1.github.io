import React, { useRef, useState } from 'react';
import {
  FileCheck2,
  Sparkles,
  Upload,
  RefreshCw,
  AlertCircle,
  Copy,
  Check,
  Send,
  X,
  Paperclip,
  Files,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import { sendTelegramAlert } from '../services/telegram.ts';
import { BatchSheetScannerPanel } from './BatchSheetScannerPanel.tsx';

interface EssayRubricGraderPanelProps {
  onRequireServerAuth?: () => void;
}

interface GradedEssayResult {
  totalScore: number;
  maxScore: number;
  gradeLetter: string;
  criteria: Array<{ nameKm: string; score: number; maxScore: number; feedbackKm: string }>;
  strengths: string[];
  improvements: string[];
  spellingAndGrammarNotes: string[];
  teacherComment: string;
}

export const EssayRubricGraderPanel: React.FC<EssayRubricGraderPanelProps> = ({
  onRequireServerAuth,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [studentName, setStudentName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('ថ្នាក់ទី ១២');
  const [maxScore, setMaxScore] = useState(100);
  const [promptTopic, setPromptTopic] = useState('តែងសេចក្ដីពន្យល់៖ តម្លៃនៃការអប់រំ និងវិន័យក្នុងសង្គម');
  const [essayText, setEssayText] = useState('');
  const [attachment, setAttachment] = useState<{
    name: string;
    mimeType: string;
    data: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<GradedEssayResult | null>(null);
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [copied, setCopied] = useState(false);
  const [tgStatus, setTgStatus] = useState('');

  const handleFilePick = async (file: File) => {
    setErrorMsg('');
    const mime = (file.type || '').toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(mime)) {
      setErrorMsg('គាំទ្រតែ PNG, JPG, WebP ឬ PDF ប៉ុណ្ណោះ');
      return;
    }
    if (file.size > 4_500_000) {
      setErrorMsg('ឯកសារធំពេក (តូចជាង 4.5MB)');
      return;
    }
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('មិនអាចអានឯកសារបានទេ'));
      reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
      reader.readAsDataURL(file);
    });
    setAttachment({ name: file.name, mimeType: mime, data: base64 });
  };

  const handleGrade = async () => {
    setErrorMsg('');
    setTgStatus('');
    if (!storage.hasServerAuth()) {
      setErrorMsg('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន');
      onRequireServerAuth?.();
      return;
    }
    if (!essayText.trim() && !attachment) {
      setErrorMsg('សូមបញ្ចូលអត្ថបទសំណេរ ឬភ្ជាប់រូបភាពកិច្ចការសិស្ស');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/ai/grade-essay', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          studentName: studentName.trim() || 'សិស្ស',
          gradeLevel,
          maxScore,
          promptTopic,
          essayText,
          attachment: attachment
            ? { mimeType: attachment.mimeType, data: attachment.data }
            : undefined,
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
      setResult(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចតភ្ជាប់ទៅ AI Server បានទេ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setMode('single')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            mode === 'single' ? 'bg-blue-950 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          <span>កែសំណេរ ១ សន្លឹក (Rubric)</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('batch')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            mode === 'batch' ? 'bg-blue-950 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Files className="w-3.5 h-3.5" />
          <span>ស្កេនច្រើនសន្លឹកព្រមគ្នា (Batch OCR)</span>
        </button>
      </div>

      {mode === 'batch' ? (
        <BatchSheetScannerPanel onRequireServerAuth={onRequireServerAuth} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <FileCheck2 className="w-4 h-4 text-blue-900" />
          <h2 className="text-sm font-bold text-slate-900">
            AI កែសំណេរ និងដាក់ពិន្ទុតាមក្រិត្យក្រម (Rubric Grader)
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">ឈ្មោះសិស្ស</label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="ឈ្មោះសិស្ស (ជម្រើស)"
              className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">កម្រិតថ្នាក់</label>
            <select
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            >
              {['ថ្នាក់ទី ៧', 'ថ្នាក់ទី ៨', 'ថ្នាក់ទី ៩', 'ថ្នាក់ទី ១០', 'ថ្នាក់ទី ១១', 'ថ្នាក់ទី ១២'].map(
                (g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              ប្រធានបទសំណេរ/តែងសេចក្ដី
            </label>
            <input
              type="text"
              value={promptTopic}
              onChange={(e) => setPromptTopic(e.target.value)}
              className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">ពិន្ទុពេញ</label>
            <input
              type="number"
              min={10}
              max={150}
              value={maxScore}
              onChange={(e) => setMaxScore(Number(e.target.value) || 100)}
              className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            អត្ថបទសំណេរសិស្ស (ឬភ្ជាប់រូបថតសន្លឹកកិច្ចការ)
          </label>
          <textarea
            rows={7}
            value={essayText}
            onChange={(e) => setEssayText(e.target.value)}
            placeholder="បិទភ្ជាប់សំណេរសិស្សនៅទីនេះ ឬថតរូបសន្លឹកកិច្ចការសរសេរដៃ..."
            className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl leading-relaxed"
          />
        </div>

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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>ភ្ជាប់រូបថត/PDF កិច្ចការ</span>
          </button>

          {attachment && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-lg text-[11px] text-blue-900">
              <Paperclip className="w-3 h-3" />
              <span className="truncate max-w-[140px]">{attachment.name}</span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGrade}
          className="w-full py-2.5 px-4 bg-blue-950 hover:bg-blue-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {loading ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4 text-amber-400" />
          )}
          <span>{loading ? 'AI កំពុងពិនិត្យ និងដាក់ពិន្ទុ...' : 'វាយតម្លៃ និងដាក់ពិន្ទុដោយ AI'}</span>
        </button>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">លទ្ធផលវាយតម្លៃតាមក្រិត្យក្រម</h2>
          {result && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const summary = `ពិន្ទុ៖ ${result.totalScore}/${result.maxScore} (${result.gradeLetter})\n\n${result.teacherComment}`;
                  navigator.clipboard?.writeText(summary).catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>ចម្លងមតិគ្រូ</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const msg = `✍️ [លទ្ធផលកែសំណេរ: ${studentName || 'សិស្ស'}]\nពិន្ទុ៖ ${result.totalScore}/${result.maxScore} (និទ្ទេស ${result.gradeLetter})\n\n${result.teacherComment}`;
                  const tg = await sendTelegramAlert(msg);
                  setTgStatus(tg.ok ? 'បានផ្ញើទៅ Telegram រួចរាល់' : tg.description || 'មិនអាចផ្ញើ Telegram');
                }}
                className="px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ផ្ញើ Telegram</span>
              </button>
            </div>
          )}
        </div>

        {tgStatus && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
            {tgStatus}
          </div>
        )}

        {!result ? (
          <div className="py-16 text-center text-xs text-slate-400">
            បញ្ចូលអត្ថបទ ឬរូបថតសំណេរសិស្ស រួចចុច «វាយតម្លៃ និងដាក់ពិន្ទុដោយ AI» ដើម្បីមើលពិន្ទុតាមផ្នែក និងមតិកែលម្អ។
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-blue-950 text-white rounded-xl flex items-center justify-between">
              <div>
                <div className="text-[11px] text-blue-200">ពិន្ទុសរុបតាមក្រិត្យក្រម</div>
                <div className="text-2xl font-bold text-amber-400">
                  {result.totalScore} / {result.maxScore}
                </div>
              </div>
              <div className="px-4 py-2 rounded-xl bg-amber-400 text-blue-950 font-bold text-lg">
                និទ្ទេស {result.gradeLetter}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {result.criteria.map((c, idx) => (
                <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>{c.nameKm}</span>
                    <span className="text-blue-900">
                      {c.score}/{c.maxScore}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{c.feedbackKm}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                <div className="font-bold text-emerald-900">ចំណុចខ្លាំង</div>
                <ul className="list-disc pl-4 space-y-1 text-emerald-800">
                  {result.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                <div className="font-bold text-amber-950">ចំណុចគួរកែលម្អ</div>
                <ul className="list-disc pl-4 space-y-1 text-amber-900">
                  {result.improvements.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>

            {result.spellingAndGrammarNotes.length > 0 && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div className="font-bold text-slate-900">កំណត់ចំណាំអក្ខរាវិរុទ្ធ និងឃ្លាប្រយោគ</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {result.spellingAndGrammarNotes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-1">
              <div className="font-bold text-blue-950">មតិយោបល់សរុបរបស់គ្រូ</div>
              <p className="text-slate-800 leading-relaxed">{result.teacherComment}</p>
            </div>
          </div>
        )}
      </div>
    </div>
      )}
    </div>
  );
};
