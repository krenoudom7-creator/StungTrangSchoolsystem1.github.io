import React, { useState, useMemo } from 'react';
import {
  Megaphone,
  Plus,
  Pin,
  PinOff,
  Trash2,
  Edit3,
  Send,
  Search,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  Announcement,
  AnnouncementAudience,
  AnnouncementCategory,
  User,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { sendTelegramAlert } from '../services/telegram.ts';
import { formatKhmerDate, getTodayLocalStr } from '../utils/calculations.ts';

interface NoticeboardViewProps {
  announcements: Announcement[];
  currentUser: User;
  onRefresh: () => void;
}

const CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  general: 'ទូទៅ',
  exam: 'ការប្រឡង',
  meeting: 'ប្រជុំ',
  event: 'កម្មវិធីសាលា',
  urgent: 'បន្ទាន់',
};

const AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  all: 'គ្រប់គ្នា (សាធារណៈ)',
  teachers: 'សម្រាប់តែគ្រូ & បុគ្គលិក',
  students_parents: 'សិស្ស & អាណាព្យាបាល',
};

export const NoticeboardView: React.FC<NoticeboardViewProps> = ({
  announcements,
  currentUser,
  onRefresh,
}) => {
  const isStaff =
    currentUser.role === 'admin' ||
    currentUser.role === 'director' ||
    currentUser.role === 'teacher';

  const [categoryFilter, setCategoryFilter] = useState<AnnouncementCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [sendingTgId, setSendingTgId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [publishDate, setPublishDate] = useState(() => getTodayLocalStr());
  const [expiryDate, setExpiryDate] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [alsoSendTelegram, setAlsoSendTelegram] = useState(false);

  const visibleAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...announcements]
      .filter((item) => {
        if (!isStaff && item.audience === 'teachers') return false;
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.content.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return (
          (b.publishDate || '').localeCompare(a.publishDate || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
        );
      });
  }, [announcements, isStaff, categoryFilter, searchQuery]);

  const stats = useMemo(() => {
    const scopeList = isStaff
      ? announcements
      : announcements.filter((a) => a.audience !== 'teachers');
    return {
      total: scopeList.length,
      pinned: scopeList.filter((a) => a.isPinned).length,
      urgent: scopeList.filter((a) => a.category === 'urgent').length,
      telegramSent: scopeList.filter((a) => a.sentToTelegram).length,
    };
  }, [announcements, isStaff]);

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setCategory('general');
    setAudience('all');
    setPublishDate(getTodayLocalStr());
    setExpiryDate('');
    setIsPinned(false);
    setAlsoSendTelegram(false);
    setIsFormOpen(false);
  };

  const openEdit = (item: Announcement) => {
    setEditingId(item.id);
    setTitle(item.title);
    setContent(item.content);
    setCategory(item.category);
    setAudience(item.audience);
    setPublishDate(item.publishDate || getTodayLocalStr());
    setExpiryDate(item.expiryDate || '');
    setIsPinned(item.isPinned);
    setAlsoSendTelegram(false);
    setIsFormOpen(true);
  };

  const handleBroadcastTelegram = async (item: Announcement) => {
    setSendingTgId(item.id);
    const tgMessage = [
      `📢 <b>${item.title}</b>`,
      `ប្រភេទ៖ ${CATEGORY_LABELS[item.category]} · គោលដៅ៖ ${AUDIENCE_LABELS[item.audience]}`,
      `កាលបរិច្ឆេទ៖ ${formatKhmerDate(item.publishDate)}`,
      '',
      item.content,
      '',
      `— ${item.authorName} (វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់)`,
    ].join('\n');

    const res = await sendTelegramAlert(tgMessage, undefined, { parseMode: 'HTML' });
    storage.saveAnnouncement(
      {
        ...item,
        sentToTelegram: true,
      },
      currentUser.name
    );
    setSendingTgId(null);
    onRefresh();
    showToast(
      res.ok
        ? 'បានផ្សាយសេចក្ដីប្រកាសទៅកាន់ Telegram រួចរាល់!'
        : 'បានរក្សាទុកក្នុងប្រព័ន្ធ (Telegram Bot មិនទាន់បានតភ្ជាប់)'
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    const saved = storage.saveAnnouncement(
      {
        id: editingId || undefined,
        title: title.trim(),
        content: content.trim(),
        category,
        audience,
        isPinned,
        publishDate,
        expiryDate: expiryDate || undefined,
        authorId: currentUser.id,
        authorName: currentUser.name,
        sentToTelegram: alsoSendTelegram,
      },
      currentUser.name
    );

    if (alsoSendTelegram) {
      await handleBroadcastTelegram(saved);
    } else {
      showToast(editingId ? 'បានកែប្រែសេចក្ដីជូនដំណឹងរួចរាល់' : 'បានបង្ហោះសេចក្ដីជូនដំណឹងថ្មីរួចរាល់');
    }

    onRefresh();
    resetForm();
  };

  return (
    <div className="space-y-6 font-khmer">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 text-white rounded-2xl p-5 sm:p-6 border border-amber-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base sm:text-xl font-bold font-moul text-white flex items-center gap-2.5">
            <Megaphone className="w-5 h-5 text-amber-400 shrink-0" />
            <span>ក្ដារប្រកាសព័ត៌មាន & សេចក្ដីជូនដំណឹងផ្លូវការ</span>
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            សេចក្ដីជូនដំណឹងផ្លូវការ កាលវិភាគប្រឡង ការប្រជុំ និងព័ត៌មានបន្ទាន់សម្រាប់គ្រូ សិស្ស និងអាណាព្យាបាល
          </p>
        </div>

        {isStaff && (
          <button
            type="button"
            onClick={() => {
              if (isFormOpen) resetForm();
              else setIsFormOpen(true);
            }}
            className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <Plus className="w-4 h-4" />
            <span>{isFormOpen ? 'បិទទម្រង់បង្ហោះ' : 'បង្ហោះសេចក្ដីជូនដំណឹងថ្មី'}</span>
          </button>
        )}
      </div>

      {feedbackMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">សេចក្ដីប្រកាសសរុប</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.total}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">បានខ្ទាស់នៅខាងលើ</div>
          <div className="text-2xl font-bold text-blue-900 mt-1 tabular-nums">{stats.pinned}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">សេចក្ដីជូនដំណឹងបន្ទាន់</div>
          <div className="text-2xl font-bold text-rose-700 mt-1 tabular-nums">{stats.urgent}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">បានផ្សាយទៅ Telegram</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{stats.telegramSent}</div>
        </div>
      </div>

      {/* Create/Edit Form */}
      {isStaff && isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              {editingId ? 'កែប្រែសេចក្ដីជូនដំណឹង' : 'បង្កើតសេចក្ដីជូនដំណឹងថ្មី'}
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">ចំណងជើងសេចក្ដីជូនដំណឹង *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="ឧ. សេចក្ដីជូនដំណឹងស្ដីពីកាលវិភាគប្រឡងឆមាសទី ១"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-900"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">ប្រភេទព័ត៌មាន</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">អ្នកទទួល (Audience)</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              >
                {Object.entries(AUDIENCE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">កាលបរិច្ឆេទផ្សាយ</label>
              <input
                type="date"
                value={publishDate}
                onChange={(e) => setPublishDate(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl tabular-nums"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">ថ្ងៃផុតកំណត់ (ស្រេចចិត្ត)</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl tabular-nums"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">ខ្លឹមសារលម្អិត *</label>
              <textarea
                rows={4}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="សរសេរព័ត៌មានលម្អិត កាលបរិច្ឆេទ ទីកន្លែង និងសេចក្ដីណែនាំ..."
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                <span>ខ្ទាស់នៅផ្នែកខាងលើ</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-blue-900">
                <input
                  type="checkbox"
                  checked={alsoSendTelegram}
                  onChange={(e) => setAlsoSendTelegram(e.target.checked)}
                />
                <span>ផ្សាយទៅ Telegram Bot ភ្លាមៗ</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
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
                {editingId ? 'រក្សាទុកការកែប្រែ' : 'ផ្សាយសេចក្ដីប្រកាស'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {(['all', 'general', 'exam', 'meeting', 'event', 'urgent'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-white text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'all' ? 'ទាំងអស់' : CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ស្វែងរកសេចក្ដីជូនដំណឹង..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-900"
          />
        </div>
      </div>

      {/* Announcements List */}
      <div className="space-y-3.5">
        {visibleAnnouncements.map((item) => (
          <article
            key={item.id}
            className={`bg-white rounded-2xl border p-5 transition-colors ${
              item.category === 'urgent'
                ? 'border-rose-300'
                : item.isPinned
                ? 'border-amber-300'
                : 'border-slate-200'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0 flex-1">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                  {item.isPinned ? '📌 ' : ''}
                  {item.title}
                </h3>

                {/* Quiet unboxed metadata line */}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                  <span className={item.category === 'urgent' ? 'text-rose-700 font-bold' : 'font-semibold text-blue-900'}>
                    {CATEGORY_LABELS[item.category]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{AUDIENCE_LABELS[item.audience]}</span>
                  <span aria-hidden="true">·</span>
                  <span>ផ្សាយថ្ងៃ {formatKhmerDate(item.publishDate)}</span>
                  <span aria-hidden="true">·</span>
                  <span>ដោយ {item.authorName}</span>
                  {item.sentToTelegram && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 font-semibold">បានផ្ញើ Telegram</span>
                    </>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line pt-2">
                  {item.content}
                </p>
              </div>

              {isStaff && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleBroadcastTelegram(item)}
                    disabled={sendingTgId === item.id}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingTgId === item.id ? 'កំពុងផ្ញើ...' : 'Telegram'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      storage.togglePinAnnouncement(item.id);
                      onRefresh();
                    }}
                    title={item.isPinned ? 'ដកការខ្ទាស់' : 'ខ្ទាស់ខាងលើ'}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    {item.isPinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    title="កែប្រែ"
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      storage.deleteAnnouncement(item.id, currentUser.name);
                      onRefresh();
                      showToast('បានលុបសេចក្ដីប្រកាស');
                    }}
                    title="លុប"
                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </article>
        ))}

        {visibleAnnouncements.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <Megaphone className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              មិនទាន់មានសេចក្ដីជូនដំណឹងនៅក្នុងផ្នែកនេះទេ
            </p>
            {isStaff && (
              <button
                type="button"
                onClick={() => setIsFormOpen(true)}
                className="px-4 py-2 bg-blue-950 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                បង្ហោះសេចក្ដីប្រកាសដំបូង
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
