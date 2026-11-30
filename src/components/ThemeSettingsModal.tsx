import React, { useRef, useState } from 'react';
import {
  Palette,
  X,
  Sun,
  Moon,
  Crown,
  Sparkles,
  ImagePlus,
  RotateCcw,
  Check,
  Type,
  Trash2,
} from 'lucide-react';
import {
  ThemeSettings,
  ThemeId,
  FontSizeLevel,
  fileToCompressedBase64,
} from '../utils/themeSettings.ts';

interface ThemeSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ThemeSettings;
  onUpdateSettings: (next: ThemeSettings) => void;
  onReset: () => void;
}

interface ThemeCardOption {
  id: ThemeId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  previewBg: string;
  previewCard: string;
  previewAccent: string;
  previewText: string;
  isMoul?: boolean;
}

const THEME_OPTIONS: ThemeCardOption[] = [
  {
    id: 'light',
    title: 'ម៉ូដដើម (Default)',
    subtitle: 'ផ្ទៃភ្លឺស្អាត ងាយស្រួលមើល',
    icon: Sun,
    previewBg: 'bg-slate-100',
    previewCard: 'bg-white border-slate-200',
    previewAccent: 'bg-blue-900',
    previewText: 'text-slate-900',
  },
  {
    id: 'dark',
    title: 'ផ្ទៃងងឹត (Dark Mode)',
    subtitle: 'ផ្ទៃងងឹតទំនើប ការពារភ្នែក',
    icon: Moon,
    previewBg: 'bg-slate-950',
    previewCard: 'bg-slate-900 border-slate-700',
    previewAccent: 'bg-sky-400',
    previewText: 'text-slate-100',
  },
  {
    id: 'khmer_heritage',
    title: 'សុវណ្ណភូមិ (Khmer Heritage)',
    subtitle: 'ត្នោតចាស់លាយមាស & ពុម្ព Moul',
    icon: Crown,
    previewBg: 'bg-[#2c1810]',
    previewCard: 'bg-[#3b2116] border-[#6d4226]',
    previewAccent: 'bg-[#d97706]',
    previewText: 'text-amber-100',
    isMoul: true,
  },
  {
    id: 'custom_glass',
    title: 'ផ្ទាំងវិចិត្រ (Glassmorphism)',
    subtitle: 'កញ្ចក់ថ្លាព្រាល & រូបផ្ទាល់ខ្លួន',
    icon: Sparkles,
    previewBg: 'bg-gradient-to-br from-slate-900 via-blue-900 to-teal-800',
    previewCard: 'bg-white/20 border-white/35 backdrop-blur-md',
    previewAccent: 'bg-sky-400',
    previewText: 'text-white',
  },
];

const FONT_SIZE_OPTIONS: {
  id: FontSizeLevel;
  label: string;
  hint: string;
  sampleClass: string;
}[] = [
  { id: 'small', label: 'តូច', hint: 'សន្សំសំចៃផ្ទៃ', sampleClass: 'text-xs' },
  { id: 'medium', label: 'មធ្យម', hint: 'ស្តង់ដារទូទៅ', sampleClass: 'text-sm' },
  { id: 'large', label: 'ធំ', hint: 'ងាយស្រួលអាន', sampleClass: 'text-base' },
];

export const ThemeSettingsModal: React.FC<ThemeSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onReset,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);

  if (!isOpen) return null;

  const activeThemeMeta =
    THEME_OPTIONS.find((item) => item.id === settings.theme) || THEME_OPTIONS[0];

  const handleSelectTheme = (themeId: ThemeId) => {
    setUploadError(null);
    onUpdateSettings({ ...settings, theme: themeId });
  };

  const handleSelectFontSize = (fontSize: FontSizeLevel) => {
    onUpdateSettings({ ...settings, fontSize });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('សូមជ្រើសរើសឯកសាររូបភាព (JPG, PNG, WebP) ប៉ុណ្ណោះ។');
      return;
    }

    setUploadError(null);
    setIsProcessingPhoto(true);
    try {
      const base64 = await fileToCompressedBase64(file, 1600);
      onUpdateSettings({
        ...settings,
        theme: 'custom_glass',
        customBgImage: base64,
      });
    } catch {
      setUploadError('មិនអាចផ្ទុករូបភាពបានទេ សូមសាកល្បងរូបភាពតូចជាងនេះ។');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleRemoveCustomPhoto = () => {
    onUpdateSettings({
      ...settings,
      customBgImage: null,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4 no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-settings-title"
    >
      <div
        className="no-theme-override w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-menu-expand"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header (ABA Mobile Style) */}
        <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-900 text-amber-300 flex items-center justify-center shrink-0 shadow-xs">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="theme-settings-title"
                className="font-moul text-sm sm:text-base text-blue-950 truncate"
              >
                កំណត់រចនាប័ទ្ម (Theme Settings)
              </h2>
              <p className="text-xs text-slate-500 truncate">
                ជ្រើសរើសផ្ទាំងរចនាបទ និងទំហំអក្សរដូច ABA Mobile
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="បិទផ្ទាំងកំណត់រចនាប័ទ្ម"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-5">
          {/* Live ABA-style Preview Banner */}
          <div
            className={`relative rounded-2xl p-4 border overflow-hidden transition-all duration-300 ${
              settings.theme === 'custom_glass'
                ? 'border-white/30 text-white'
                : settings.theme === 'khmer_heritage'
                ? 'bg-[#2c1810] border-[#6d4226] text-amber-100'
                : settings.theme === 'dark'
                ? 'bg-slate-950 border-slate-800 text-slate-100'
                : 'bg-slate-100 border-slate-200 text-slate-900'
            }`}
            style={
              settings.theme === 'custom_glass'
                ? {
                    backgroundImage: settings.customBgImage
                      ? `linear-gradient(135deg, rgba(15, 23, 42, 0.45), rgba(30, 58, 138, 0.4)), url("${settings.customBgImage}")`
                      : 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #0f766e 100%)',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : undefined
            }
          >
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-semibold opacity-80">
                ទិដ្ឋភាពសាកល្បងផ្ទាល់
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  settings.theme === 'khmer_heritage'
                    ? 'bg-[#d97706] text-white'
                    : settings.theme === 'dark'
                    ? 'bg-sky-500/20 text-sky-300'
                    : settings.theme === 'custom_glass'
                    ? 'bg-white/20 text-white backdrop-blur-md'
                    : 'bg-blue-900 text-white'
                }`}
              >
                {activeThemeMeta.title}
              </span>
            </div>

            <div
              className={`rounded-xl p-3 border transition-all ${
                settings.theme === 'custom_glass'
                  ? 'bg-white/15 border-white/30 backdrop-blur-md text-white'
                  : settings.theme === 'khmer_heritage'
                  ? 'bg-[#3b2116] border-[#6d4226] text-amber-100'
                  : settings.theme === 'dark'
                  ? 'bg-slate-900 border-slate-700 text-slate-100'
                  : 'bg-white border-slate-200 text-slate-900 shadow-xs'
              }`}
            >
              <div
                className={`font-bold mb-1 ${
                  settings.theme === 'khmer_heritage' ? 'font-moul text-[#fbbf24]' : ''
                } ${
                  settings.fontSize === 'small'
                    ? 'text-xs'
                    : settings.fontSize === 'large'
                    ? 'text-base'
                    : 'text-sm'
                }`}
              >
                បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
              </div>
              <p
                className={`opacity-85 ${
                  settings.fontSize === 'small'
                    ? 'text-[11px]'
                    : settings.fontSize === 'large'
                    ? 'text-sm'
                    : 'text-xs'
                }`}
              >
                ប្រព័ន្ធគ្រប់គ្រងវត្តមាន ពិន្ទុ និងកិច្ចការសាលារៀនប្រចាំថ្ងៃ។
              </p>
            </div>
          </div>

          {/* 4 Built-in Themes Grid */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                ១. ជ្រើសរើសម៉ូដរចនាប័ទ្ម (៤ ម៉ូដ)
              </h3>
              <span className="text-[11px] text-slate-500">រក្សាទុកដោយស្វ័យប្រវត្តិ</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {THEME_OPTIONS.map((option) => {
                const Icon = option.icon;
                const isSelected = settings.theme === option.id;
                const hasPhoto = option.id === 'custom_glass' && Boolean(settings.customBgImage);

                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleSelectTheme(option.id)}
                    className={`group relative flex flex-col text-left p-3 rounded-2xl border-2 transition-all duration-200 cursor-pointer active:scale-[0.98] ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {/* Miniature Theme Card Swatch */}
                    <div
                      className={`relative w-full h-16 rounded-xl p-2 mb-2.5 overflow-hidden border border-black/10 ${option.previewBg}`}
                      style={
                        hasPhoto
                          ? {
                              backgroundImage: `linear-gradient(135deg, rgba(15, 23, 42, 0.35), rgba(30, 58, 138, 0.35)), url("${settings.customBgImage}")`,
                              backgroundSize: 'cover',
                              backgroundPosition: 'center',
                            }
                          : undefined
                      }
                    >
                      <div
                        className={`w-full h-full rounded-lg border p-1.5 flex items-center justify-between ${option.previewCard}`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div
                            className={`text-[10px] font-bold truncate ${
                              option.isMoul ? 'font-moul text-[#fbbf24]' : option.previewText
                            }`}
                          >
                            {option.id === 'khmer_heritage' ? 'សុវណ្ណភូមិ' : 'គំរូផ្ទាំង'}
                          </div>
                          <div className={`w-12 h-1.5 rounded-full opacity-55 ${option.previewAccent}`} />
                        </div>
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center ${option.previewAccent} text-white shrink-0`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                      </div>

                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-blue-700 text-white flex items-center justify-center shadow-sm">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-bold text-slate-900">{option.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{option.subtitle}</div>
                  </button>
                );
              })}
            </div>

            {/* Custom Photo Upload Bar (+ ផ្ទាំងវិចិត្រ) */}
            <div className="mt-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    រូបភាពផ្ទៃខាងក្រោយផ្ទាល់ខ្លួន (ផ្ទាំងវិចិត្រ)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    បន្ថែមរូបភាពពីទូរស័ព្ទ ឬកុំព្យូទ័រ សម្រាប់ម៉ូដកញ្ចក់ថ្លាព្រាល
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {settings.customBgImage && (
                    <button
                      type="button"
                      onClick={handleRemoveCustomPhoto}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>លុបរូប</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isProcessingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 transition-all active:scale-95 cursor-pointer shadow-xs"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>{isProcessingPhoto ? 'កំពុងផ្ទុក...' : '+ ផ្ទាំងវិចិត្រ'}</span>
                  </button>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />

              {uploadError && (
                <p className="text-xs text-rose-600 font-medium">{uploadError}</p>
              )}
            </div>
          </div>

          {/* 3-Level Font Size Control */}
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <Type className="w-4 h-4 text-blue-900" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                ២. ទំហំអក្សរ (Font Size)
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-2.5 p-1.5 rounded-2xl bg-slate-100 border border-slate-200">
              {FONT_SIZE_OPTIONS.map((opt) => {
                const isActive = settings.fontSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectFontSize(opt.id)}
                    className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-xl transition-all duration-150 cursor-pointer active:scale-95 ${
                      isActive
                        ? 'bg-white text-blue-950 shadow-sm border border-blue-200 font-bold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    <span className={`${opt.sampleClass} font-bold leading-tight`}>
                      ក / Aa
                    </span>
                    <span className="text-xs mt-1">{opt.label}</span>
                    <span className="text-[10px] text-slate-500">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions: Reset & Done */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 transition-all active:scale-95 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>កំណត់ឡើងវិញ (Reset)</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 transition-all active:scale-95 cursor-pointer shadow-xs"
          >
            <Check className="w-4 h-4" />
            <span>រួចរាល់</span>
          </button>
        </div>
      </div>
    </div>
  );
};
