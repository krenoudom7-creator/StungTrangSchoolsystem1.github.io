import React, { useState } from 'react';
import {
  Palette,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Download,
  Megaphone,
  Send,
  Calendar,
  MapPin,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import { sendTelegramAlert } from '../services/telegram.ts';
import { User } from '../types/index.ts';
import { getTodayLocalStr } from '../utils/calculations.ts';
import { KhmerFourCorners } from './KhmerOrnament.tsx';

interface PosterStudioPanelProps {
  currentUser: User;
  onRequireServerAuth?: () => void;
}

interface PosterData {
  badgeLabel: string;
  headlineKm: string;
  subheadlineKm: string;
  eventDateLine: string;
  venueLine: string;
  highlights: string[];
  callToAction: string;
  footerNote: string;
  noticeTitle: string;
  noticeContent: string;
}

const PRESET_STYLES: Record<
  string,
  { label: string; bg: string; accent: string; border: string; hexBg: string; hexAccent: string }
> = {
  royal_gold: {
    label: 'ខៀវរាជវាំង & មាស',
    bg: 'from-blue-950 via-indigo-950 to-slate-900',
    accent: 'text-amber-400',
    border: 'border-amber-400',
    hexBg: '#0f2557',
    hexAccent: '#f59e0b',
  },
  emerald_khmer: {
    label: 'បៃតងមរកត & មាស',
    bg: 'from-emerald-950 via-teal-900 to-slate-900',
    accent: 'text-amber-300',
    border: 'border-emerald-400',
    hexBg: '#064e3b',
    hexAccent: '#fcd34d',
  },
  crimson_official: {
    label: 'ក្រហមកម្ពុជាផ្លូវការ',
    bg: 'from-rose-950 via-red-900 to-slate-900',
    accent: 'text-amber-300',
    border: 'border-amber-300',
    hexBg: '#7f1d1d',
    hexAccent: '#fde68a',
  },
};

export const PosterStudioPanel: React.FC<PosterStudioPanelProps> = ({
  currentUser,
  onRequireServerAuth,
}) => {
  const [topic, setTopic] = useState('ពិធីប្រគល់ប័ណ្ណសរសើរសិស្សពូកែ និងកិច្ចប្រជុំអាណាព្យាបាល');
  const [eventDate, setEventDate] = useState('ថ្ងៃសៅរ៍ ទី២៨ ខែវិច្ឆិកា ឆ្នាំ២០២៦ · ម៉ោង ០៨:០០ ព្រឹក');
  const [venue, setVenue] = useState('សាលប្រជុំវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់');
  const [audience, setAudience] = useState('សិស្សានុសិស្ស លោកគ្រូ អ្នកគ្រូ និងមាតាបិតាសិស្ស');
  const [accentPreset, setAccentPreset] = useState<'royal_gold' | 'emerald_khmer' | 'crimson_official'>(
    'royal_gold'
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [poster, setPoster] = useState<PosterData | null>(null);

  const handleGeneratePoster = async () => {
    setErrorMsg('');
    setStatusMsg('');
    if (!storage.hasServerAuth()) {
      setErrorMsg('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន');
      onRequireServerAuth?.();
      return;
    }
    if (!topic.trim()) {
      setErrorMsg('សូមបញ្ចូលប្រធានបទកម្មវិធីជាមុនសិន');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/ai/poster-design', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({ topic, eventDate, venue, audience, accentPreset }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        onRequireServerAuth?.();
        setErrorMsg(data?.error || 'សូមចូលគណនីឡើងវិញ');
        return;
      }
      if (!res.ok || !data?.ok || !data?.poster) {
        setErrorMsg(data?.error || `កំហុស AI (${res.status})`);
        return;
      }
      setPoster(data.poster);
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចតភ្ជាប់ទៅ AI Server បានទេ');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPng = () => {
    if (!poster) return;
    const theme = PRESET_STYLES[accentPreset] || PRESET_STYLES.royal_gold;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = theme.hexBg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = theme.hexAccent;
    ctx.lineWidth = 14;
    ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);
    ctx.lineWidth = 3;
    ctx.strokeRect(54, 54, canvas.width - 108, canvas.height - 108);

    ctx.fillStyle = theme.hexAccent;
    ctx.font = 'bold 28px "Battambang", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់', 540, 140);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Battambang", sans-serif';
    ctx.fillText(poster.badgeLabel, 540, 210);

    const wrapText = (text: string, x: number, y: number, maxWidth: number, lineHeight: number) => {
      const words = text.split(/\s+/);
      let line = '';
      let currY = y;
      for (const word of words) {
        const testLine = line ? `${line} ${word}` : word;
        if (ctx.measureText(testLine).width > maxWidth && line) {
          ctx.fillText(line, x, currY);
          line = word;
          currY += lineHeight;
        } else {
          line = testLine;
        }
      }
      if (line) ctx.fillText(line, x, currY);
      return currY + lineHeight;
    };

    ctx.fillStyle = theme.hexAccent;
    ctx.font = 'bold 46px "Moul", "Battambang", sans-serif';
    let nextY = wrapText(poster.headlineKm, 540, 320, 880, 68);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '28px "Battambang", sans-serif';
    nextY = wrapText(poster.subheadlineKm, 540, nextY + 20, 860, 44);

    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(100, nextY + 20, 880, 140);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Battambang", sans-serif';
    ctx.fillText(`📅 ${poster.eventDateLine}`, 540, nextY + 75);
    ctx.fillText(`📍 ${poster.venueLine}`, 540, nextY + 125);

    nextY += 210;
    ctx.textAlign = 'left';
    ctx.font = '26px "Battambang", sans-serif';
    for (const h of poster.highlights) {
      ctx.fillStyle = theme.hexAccent;
      ctx.fillText('✦', 120, nextY);
      ctx.fillStyle = '#f8fafc';
      nextY = wrapText(h, 165, nextY, 790, 40) + 8;
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = theme.hexAccent;
    ctx.font = 'bold 30px "Battambang", sans-serif';
    ctx.fillText(poster.callToAction, 540, 1180);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px "Battambang", sans-serif';
    ctx.fillText(poster.footerNote, 540, 1250);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `STHS-Poster-${Date.now()}.png`;
    a.click();
  };

  const styleObj = PRESET_STYLES[accentPreset] || PRESET_STYLES.royal_gold;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-blue-900" />
          <h2 className="text-sm font-bold text-slate-900">
            រចនាផ្ទាំងផ្សព្វផ្សាយសាលាដោយ AI (Poster Studio)
          </h2>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            ប្រធានបទកម្មវិធី ឬសេចក្ដីប្រកាស
          </label>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            កាលបរិច្ឆេទ និងម៉ោង
          </label>
          <input
            type="text"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">ទីកន្លែង</label>
          <input
            type="text"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">អ្នកចូលរួមគោលដៅ</label>
          <input
            type="text"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">រចនាបថពណ៌</label>
          <div className="grid grid-cols-3 gap-1.5">
            {Object.entries(PRESET_STYLES).map(([key, val]) => (
              <button
                key={key}
                type="button"
                onClick={() => setAccentPreset(key as any)}
                className={`px-2 py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                  accentPreset === key
                    ? 'bg-blue-950 text-white border-blue-950'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {val.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGeneratePoster}
          className="w-full py-2.5 px-4 bg-blue-950 hover:bg-blue-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {loading ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4 text-amber-400" />
          )}
          <span>{loading ? 'AI កំពុងរចនាផ្ទាំងផ្សព្វផ្សាយ...' : 'បង្កើតផ្ទាំងផ្សព្វផ្សាយដោយ AI'}</span>
        </button>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {statusMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
            {statusMsg}
          </div>
        )}
      </div>

      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">ទិដ្ឋភាពផ្ទាំងផ្សព្វផ្សាយ (Live Poster)</h2>
          {poster && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ទាញយក PNG</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  storage.saveAnnouncement(
                    {
                      title: poster.noticeTitle || poster.headlineKm,
                      content: poster.noticeContent || poster.subheadlineKm,
                      category: 'event',
                      audience: 'all',
                      isPinned: false,
                      publishDate: getTodayLocalStr(),
                      authorId: currentUser.id,
                      authorName: currentUser.name,
                      sentToTelegram: false,
                    },
                    currentUser.name
                  );
                  setStatusMsg('បានបង្ហោះលើក្ដារប្រកាសសាលាដោយជោគជ័យ');
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>បង្ហោះប្រកាស</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const msg = `📢 <b>${poster.headlineKm}</b>\n${poster.subheadlineKm}\n📅 ${poster.eventDateLine}\n📍 ${poster.venueLine}\n\n${poster.highlights.map((h) => `• ${h}`).join('\n')}`;
                  const res = await sendTelegramAlert(msg, undefined, { parseMode: 'HTML' });
                  setStatusMsg(res.ok ? 'បានផ្ញើទៅ Telegram រួចរាល់' : res.description || 'មិនអាចផ្ញើ Telegram');
                }}
                className="px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ផ្ញើ Telegram</span>
              </button>
            </div>
          )}
        </div>

        {!poster ? (
          <div className="py-16 text-center text-xs text-slate-400">
            បញ្ចូលប្រធានបទកម្មវិធី រួចចុច «បង្កើតផ្ទាំងផ្សព្វផ្សាយដោយ AI» ដើម្បីបង្កើតផ្ទាំងផ្សព្វផ្សាយផ្លូវការរបស់សាលា។
          </div>
        ) : (
          <div
            className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${styleObj.bg} text-white p-7 border-2 ${styleObj.border} shadow-xl`}
          >
            <KhmerFourCorners size={36} variant="gold" />
            <div className="relative z-10 text-center space-y-4">
              <div className="flex flex-col items-center gap-2">
                <img
                  src="./school-logo.png"
                  alt="School Logo"
                  className="w-14 h-14 object-contain rounded-full bg-white/95 p-1 shadow-md"
                />
                <div className={`text-xs font-bold ${styleObj.accent}`}>
                  វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
                </div>
                <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
                  {poster.badgeLabel}
                </span>
              </div>

              <h3 className={`font-moul text-lg sm:text-xl leading-relaxed ${styleObj.accent}`}>
                {poster.headlineKm}
              </h3>

              <p className="text-xs sm:text-sm text-slate-100 max-w-xl mx-auto leading-relaxed">
                {poster.subheadlineKm}
              </p>

              <div className="bg-white/10 border border-white/20 rounded-xl p-3.5 text-xs space-y-1.5 text-left max-w-lg mx-auto">
                <div className="flex items-center gap-2">
                  <Calendar className={`w-4 h-4 shrink-0 ${styleObj.accent}`} />
                  <span className="font-semibold">{poster.eventDateLine}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className={`w-4 h-4 shrink-0 ${styleObj.accent}`} />
                  <span className="font-semibold">{poster.venueLine}</span>
                </div>
              </div>

              {poster.highlights.length > 0 && (
                <ul className="text-xs text-left max-w-lg mx-auto space-y-1.5 bg-slate-950/35 rounded-xl p-3.5 border border-white/10">
                  {poster.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className={styleObj.accent}>✦</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className={`text-xs font-bold pt-2 ${styleObj.accent}`}>
                {poster.callToAction}
              </div>
              <div className="text-[11px] text-slate-300 border-t border-white/15 pt-2.5">
                {poster.footerNote}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
