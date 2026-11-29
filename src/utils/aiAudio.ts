import { storage } from '../services/storage.ts';

let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;

export function stopAiSpeechPlayback() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore audio stop errors
    }
    activeAudio = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // ignore revoke errors
    }
    activeObjectUrl = null;
  }
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export async function playAiTextToSpeech(
  text: string,
  options?: {
    onEnded?: () => void;
    onRequireServerAuth?: () => void;
  }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const cleanText = text.trim();
  if (!cleanText) {
    return { ok: false, error: 'គ្មានអត្ថបទសម្រាប់អានជាសំឡេងទេ' };
  }

  if (!storage.hasServerAuth()) {
    options?.onRequireServerAuth?.();
    return { ok: false, error: 'សូមផ្ទៀងផ្ទាត់ Server ជាមុនសិន ដើម្បីប្រើមុខងារអានសំឡេង AI' };
  }

  stopAiSpeechPlayback();

  try {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: storage.getAuthHeaders(),
      body: JSON.stringify({ text: cleanText }),
    });

    const contentType = res.headers.get('content-type') || '';
    const rawText = await res.text();
    let data: any = null;
    if (rawText && (contentType.includes('application/json') || rawText.trim().startsWith('{'))) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }
    }

    if (res.status === 401) {
      options?.onRequireServerAuth?.();
      return { ok: false, error: data?.error || 'សម័យប្រើប្រាស់អស់សុពលភាព។ សូមចូលគណនីឡើងវិញ។' };
    }

    if (!data || !res.ok || !data.ok || !data.audioBase64) {
      return {
        ok: false,
        error: data?.error || (res.ok ? 'Server កំពុងចាប់ផ្ដើមឡើងវិញ សូមសាកល្បងម្ដងទៀត' : `កំហុសពី Server (${res.status})`),
      };
    }

    const url = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
    activeObjectUrl = url;
    const audio = new Audio(url);
    activeAudio = audio;

    audio.onended = () => {
      stopAiSpeechPlayback();
      options?.onEnded?.();
    };
    audio.onerror = () => {
      stopAiSpeechPlayback();
      options?.onEnded?.();
    };

    await audio.play();
    return { ok: true };
  } catch (err: any) {
    stopAiSpeechPlayback();
    return { ok: false, error: err?.message || 'មិនអាចបើកសំឡេង AI បានទេ' };
  }
}
