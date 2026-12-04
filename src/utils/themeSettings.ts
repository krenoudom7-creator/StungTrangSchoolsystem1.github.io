export type ThemeId = 'light' | 'dark' | 'khmer_heritage' | 'custom_glass';
export type FontSizeLevel = 'small' | 'medium' | 'large';

export interface ThemeSettings {
  theme: ThemeId;
  fontSize: FontSizeLevel;
  customBgImage: string | null;
}

export const THEME_STORAGE_KEY = 'stungtrang_pshs_theme_settings_v1';

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  theme: 'light',
  fontSize: 'medium',
  customBgImage: null,
};

export function loadThemeSettings(): ThemeSettings {
  if (typeof window === 'undefined') return DEFAULT_THEME_SETTINGS;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ThemeSettings>;
    const validThemes: ThemeId[] = ['light', 'dark', 'khmer_heritage', 'custom_glass'];
    const validSizes: FontSizeLevel[] = ['small', 'medium', 'large'];
    return {
      theme: validThemes.includes(parsed.theme as ThemeId) ? (parsed.theme as ThemeId) : 'light',
      fontSize: validSizes.includes(parsed.fontSize as FontSizeLevel)
        ? (parsed.fontSize as FontSizeLevel)
        : 'medium',
      customBgImage:
        typeof parsed.customBgImage === 'string' && parsed.customBgImage.startsWith('data:image/')
          ? parsed.customBgImage
          : null,
    };
  } catch {
    return DEFAULT_THEME_SETTINGS;
  }
}

export function saveThemeSettings(settings: ThemeSettings): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function applyThemeSettings(settings: ThemeSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', settings.theme);
  root.setAttribute('data-font-size', settings.fontSize);
  if (settings.theme === 'custom_glass' && settings.customBgImage) {
    root.style.setProperty(
      '--custom-bg-image',
      `linear-gradient(135deg, rgba(15, 23, 42, 0.56), rgba(30, 58, 138, 0.44)), url("${settings.customBgImage}")`
    );
  } else {
    root.style.removeProperty('--custom-bg-image');
  }
}

export function resetThemeSettings(): ThemeSettings {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  applyThemeSettings(DEFAULT_THEME_SETTINGS);
  return DEFAULT_THEME_SETTINGS;
}

/**
 * Reads an uploaded image file and converts it to a compact Base64 Data URL
 * so it fits comfortably within browser localStorage limits without losing clarity.
 */
export function fileToCompressedBase64(file: File, maxDimension = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('មិនអាចអានឯកសាររូបភាពបានទេ។'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('ទិន្នន័យរូបភាពមិនត្រឹមត្រូវ។'));
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          const { width, height } = img;
          const scale = Math.min(1, maxDimension / Math.max(width, height));
          const targetW = Math.max(1, Math.round(width * scale));
          const targetH = Math.max(1, Math.round(height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
