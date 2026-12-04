import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Send,
  Copy,
  Check,
  AlertCircle,
  Lock,
  RefreshCw,
  RotateCcw,
  User as UserIcon,
  Mic,
  MicOff,
  X,
  CheckCircle2,
  Sparkles,
  Megaphone,
  CalendarClock,
  Volume2,
  Square,
  Globe,
  ExternalLink,
  Brain,
  Radio,
  Paperclip,
  FileText,
  FileAudio,
  CheckSquare,
  FileSignature,
  BookOpenCheck,
  Compass,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import { sendTelegramAlert } from '../services/telegram.ts';
import { AnnouncementAudience, AnnouncementCategory, User } from '../types/index.ts';
import { NavTab } from './Sidebar.tsx';
import { buildSchoolAiContext } from '../utils/schoolAiContext.ts';
import { getTodayLocalStr } from '../utils/calculations.ts';
import { playAiTextToSpeech, stopAiSpeechPlayback } from '../utils/aiAudio.ts';
import { LiveVoiceModal } from './LiveVoiceModal.tsx';
import { AiFormattedText, cleanMarkdownSymbols } from './AiFormattedText.tsx';

export interface ProposedAiAction {
  id: string;
  type:
    | 'propose_navigate_module'
    | 'propose_announcement'
    | 'propose_telegram_alert'
    | 'propose_pt_meeting'
    | 'propose_leave_decision'
    | 'propose_official_letter'
    | 'propose_study_plan_or_remedial'
    | string;
  label: string;
  data: Record<string, any>;
}

export interface AiSourceLink {
  title: string;
  url: string;
}

export interface AiDocumentCitation {
  title: string;
  sourceType: string;
  detail?: string;
}

export interface SchoolAiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: string;
  cached?: boolean;
  usedWebSearch?: boolean;
  usedDeepThinking?: boolean;
  usedDbTools?: string[];
  documentCitations?: AiDocumentCitation[];
  sources?: AiSourceLink[];
  timestamp: string;
  imagePreviewUrl?: string;
  attachmentLabel?: string;
  proposedActions?: ProposedAiAction[];
}

interface AttachedFilePayload {
  kind: 'image' | 'pdf' | 'audio' | 'text';
  mimeType: string;
  data?: string;
  textContent?: string;
  previewUrl?: string;
  name: string;
}

interface SchoolAiChatPanelProps {
  currentUser: User;
  variant?: 'full' | 'drawer';
  selectedFocus?: string;
  externalPromptTrigger?: { id: number; prompt: string; focus?: string } | null;
  onRequireServerAuth?: () => void;
  onNavigate?: (tab: NavTab) => void;
}

const CHAT_STORAGE_PREFIX = 'stungtrang_pshs_ai_chat_v1_';

function readChatHistory(storageKey: string): SchoolAiChatMessage[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m) => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
      .slice(-30);
  } catch {
    return [];
  }
}

function saveChatHistory(storageKey: string, messages: SchoolAiChatMessage[]) {
  try {
    if (typeof window === 'undefined') return;
    // Strip large base64 preview URLs before saving to localStorage to stay lightweight
    const compact = messages.slice(-30).map(({ imagePreviewUrl: _img, ...rest }) => rest);
    window.localStorage.setItem(storageKey, JSON.stringify(compact));
  } catch {
    // ignore storage quota errors
  }
}

async function compressImageToPayload(file: File): Promise<AttachedFilePayload> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  const targetMime = allowed.includes(file.type) ? file.type : 'image/jpeg';

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('មិនអាចអានឯកសាររូបភាពបានទេ'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('ទម្រង់រូបភាពមិនត្រឹមត្រូវទេ'));
      img.onload = () => {
        const maxDim = 1280;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const base64 = dataUrl.split(',')[1] || '';
          resolve({ kind: 'image', mimeType: targetMime, data: base64, previewUrl: dataUrl, name: file.name });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outMime = targetMime === 'image/png' ? 'image/png' : 'image/jpeg';
        const outDataUrl = canvas.toDataURL(outMime, 0.85);
        const base64 = outDataUrl.split(',')[1] || '';
        resolve({
          kind: 'image',
          mimeType: outMime,
          data: base64,
          previewUrl: outDataUrl,
          name: file.name,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function readBinaryFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('មិនអាចអានឯកសារបានទេ'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      resolve(dataUrl.split(',')[1] || '');
    };
    reader.readAsDataURL(file);
  });
}

async function prepareAttachmentPayload(file: File): Promise<AttachedFilePayload> {
  const lowerName = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase().split(';')[0];

  if (mime.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lowerName)) {
    return compressImageToPayload(file);
  }

  if (
    mime === 'text/plain' ||
    mime === 'text/csv' ||
    mime === 'text/markdown' ||
    mime === 'application/json' ||
    /\.(csv|txt|md|json)$/i.test(lowerName)
  ) {
    if (file.size > 1_500_000) {
      throw new Error('ឯកសារអត្ថបទ/CSV ធំពេក (សូមប្រើតូចជាង 1.5MB)');
    }
    const textContent = await file.text();
    if (!textContent.trim()) {
      throw new Error('ឯកសារអត្ថបទទទេ គ្មានខ្លឹមសារទេ');
    }
    return {
      kind: 'text',
      mimeType: mime || 'text/plain',
      textContent: textContent.slice(0, 36000),
      name: file.name,
    };
  }

  if (file.size > 4_500_000) {
    throw new Error('ទំហំឯកសារធំពេក (សូមប្រើឯកសារតូចជាង 4.5MB)');
  }

  if (mime === 'application/pdf' || lowerName.endsWith('.pdf')) {
    const data = await readBinaryFileAsBase64(file);
    return { kind: 'pdf', mimeType: 'application/pdf', data, name: file.name };
  }

  if (mime.startsWith('audio/') || /\.(mp3|wav|webm|ogg|m4a|aac)$/i.test(lowerName)) {
    const resolvedMime = mime.startsWith('audio/')
      ? mime
      : lowerName.endsWith('.mp3')
      ? 'audio/mpeg'
      : lowerName.endsWith('.wav')
      ? 'audio/wav'
      : lowerName.endsWith('.ogg')
      ? 'audio/ogg'
      : lowerName.endsWith('.m4a') || lowerName.endsWith('.mp4')
      ? 'audio/mp4'
      : 'audio/webm';
    const data = await readBinaryFileAsBase64(file);
    return { kind: 'audio', mimeType: resolvedMime, data, name: file.name };
  }

  throw new Error('គាំទ្ររូបភាព (PNG/JPG/WebP), PDF, CSV/TXT/JSON និងឯកសារសំឡេង (MP3/WAV/WebM/OGG)');
}

export const SchoolAiChatPanel: React.FC<SchoolAiChatPanelProps> = ({
  currentUser,
  variant = 'full',
  selectedFocus = 'general',
  externalPromptTrigger = null,
  onRequireServerAuth,
  onNavigate,
}) => {
  const isStaff = !['student', 'parent'].includes(currentUser.role);
  const storageKey = `${CHAT_STORAGE_PREFIX}${currentUser.id}_${currentUser.role}`;

  const [messages, setMessages] = useState<SchoolAiChatMessage[]>(() => readChatHistory(storageKey));
  const [question, setQuestion] = useState('');
  const [attachedFile, setAttachedFile] = useState<AttachedFilePayload | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [retryNotice, setRetryNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lastErrorStatus, setLastErrorStatus] = useState<number | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<{ prompt: string; focus?: string } | null>(null);
  const [needsReload, setNeedsReload] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const [executedActions, setExecutedActions] = useState<Record<string, string>>({});
  const [executingActionId, setExecutingActionId] = useState<string | null>(null);
  const [ttsState, setTtsState] = useState<{ msgId: string; status: 'loading' | 'playing' } | null>(null);
  const [webSearchMode, setWebSearchMode] = useState<'auto' | 'on' | 'off'>(
    selectedFocus === 'world_news' ? 'on' : 'auto'
  );
  const [deepThinkingEnabled, setDeepThinkingEnabled] = useState<boolean>(selectedFocus === 'deep_analysis');
  const [showLiveVoice, setShowLiveVoice] = useState(false);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const lastTriggerIdRef = useRef<number>(0);

  const hasServerAuth = storage.hasServerAuth();

  const syncMessagesToCloud = (msgsToSync: SchoolAiChatMessage[]) => {
    if (!storage.hasServerAuth()) return;
    const compact = msgsToSync.slice(-30).map(({ imagePreviewUrl: _img, ...rest }) => rest);
    fetch('/api/ai/memory', {
      method: 'POST',
      headers: storage.getAuthHeaders(),
      body: JSON.stringify({ messages: compact }),
    }).catch(() => {});
  };

  // Reload chat history when user changes + hydrate from Server Cloud AI Memory if local is empty
  useEffect(() => {
    const localMsgs = readChatHistory(storageKey);
    setMessages(localMsgs);
    if (storage.hasServerAuth() && localMsgs.length === 0) {
      fetch('/api/ai/memory', {
        headers: storage.getAuthHeaders(false),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.ok && Array.isArray(data.messages) && data.messages.length > 0) {
            setMessages(data.messages.slice(-30));
          }
        })
        .catch(() => {});
    }
  }, [storageKey, hasServerAuth]);

  // Persist chat history locally
  useEffect(() => {
    saveChatHistory(storageKey, messages);
  }, [storageKey, messages]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  useEffect(() => {
    return () => {
      stopAiSpeechPlayback();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const askSchoolAi = async (
    promptText: string,
    focusOverride?: string,
    options?: { disableWebSearch?: boolean }
  ) => {
    const cleanPrompt = promptText.trim();
    if ((!cleanPrompt && !attachedFile) || isLoading) return;
    setErrorMsg('');
    setLastErrorStatus(null);
    setLastFailedPrompt(null);
    setRetryNotice('');
    setNeedsReload(false);
    setVoiceNote('');

    if (!storage.hasServerAuth()) {
      setErrorMsg('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន ដើម្បីការពារសុវត្ថិភាព API');
      onRequireServerAuth?.();
      return;
    }

    const displayPrompt = cleanPrompt || `វិភាគឯកសារភ្ជាប់៖ ${attachedFile?.name || 'ឯកសារ'}`;
    const currentFile = attachedFile;

    const userMessage: SchoolAiChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: displayPrompt,
      imagePreviewUrl: currentFile?.previewUrl,
      attachmentLabel: currentFile && !currentFile.previewUrl ? currentFile.name : undefined,
      timestamp: new Date().toLocaleTimeString('en-GB', { hour12: false }),
    };

    const streamingAiId = `ai-${Date.now() + 1}`;
    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      text: m.text.slice(0, 1200),
    }));

    setMessages((prev) => [...prev, userMessage]);
    setQuestion('');
    setAttachedFile(null);
    setIsLoading(true);

    const rollbackPrompt = (statusCode?: number) => {
      setMessages((prev) => prev.filter((m) => m.id !== userMessage.id && m.id !== streamingAiId));
      setQuestion(cleanPrompt);
      if (currentFile) setAttachedFile(currentFile);
      setLastFailedPrompt({ prompt: cleanPrompt, focus: focusOverride });
      if (statusCode) setLastErrorStatus(statusCode);
    };

    try {
      const effectiveFocus =
        options?.disableWebSearch && focusOverride === 'world_news'
          ? 'general'
          : focusOverride || selectedFocus;
      const effectiveSearchMode: 'auto' | 'on' | 'off' = options?.disableWebSearch
        ? 'off'
        : effectiveFocus === 'world_news'
        ? 'on'
        : webSearchMode;
      const useDeepThinking = deepThinkingEnabled || effectiveFocus === 'deep_analysis';
      const { payload: schoolContext } = buildSchoolAiContext(displayPrompt, currentUser, {
        compactForWebSearch: effectiveSearchMode === 'on',
      });
      const requestBody = JSON.stringify({
        question: cleanPrompt,
        focus: effectiveFocus,
        webSearchMode: effectiveSearchMode,
        enableWebSearch: effectiveSearchMode === 'on',
        deepThinking: useDeepThinking,
        schoolContext,
        conversationHistory: historyPayload,
        ...(currentFile
          ? {
              attachment: {
                name: currentFile.name,
                mimeType: currentFile.mimeType,
                ...(currentFile.data ? { data: currentFile.data } : {}),
                ...(currentFile.textContent ? { textContent: currentFile.textContent } : {}),
              },
            }
          : {}),
      });

      const openStreamOnce = () =>
        fetch('/api/ai/advisor/stream', {
          method: 'POST',
          headers: storage.getAuthHeaders(),
          body: requestBody,
        });

      for (let attempt = 0; attempt < 2; attempt++) {
        let res = await openStreamOnce();
        let contentType = (res.headers.get('content-type') || '').toLowerCase();

        // Retry once if proxy served transient HTML 200 during server restart
        if (res.ok && contentType.includes('text/html')) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          res = await openStreamOnce();
          contentType = (res.headers.get('content-type') || '').toLowerCase();
        }

        if (res.status === 401) {
          const data = await res.json().catch(() => null);
          setErrorMsg(data?.error || 'សម័យប្រើប្រាស់អស់សុពលភាព។ សូមចូលគណនីឡើងវិញ។');
          rollbackPrompt(401);
          onRequireServerAuth?.();
          return;
        }

        if (!res.ok) {
          const rawText = await res.text().catch(() => '');
          let data: any = null;
          try {
            data = rawText ? JSON.parse(rawText) : null;
          } catch {
            data = null;
          }
          if ((res.status === 429 || res.status === 503) && attempt === 0) {
            setRetryNotice('កូតា AI មមាញឹកបណ្ដោះអាសន្ន កំពុងរង់ចាំ ៣ វិនាទី ដើម្បីភ្ជាប់ម្ដងទៀត...');
            await new Promise((resolve) => setTimeout(resolve, 3200));
            setRetryNotice('');
            continue;
          }
          setErrorMsg(data?.error || `កំហុសពី Server (${res.status})`);
          rollbackPrompt(res.status);
          return;
        }

        if (contentType.includes('text/html')) {
          setNeedsReload(true);
          setErrorMsg(
            'តំណភ្ជាប់ API Backend កំពុងចាប់ផ្ដើមឡើងវិញ ឬទំព័របច្ចុប្បន្នកំពុងបើកជាទម្រង់ Static (មិនទាន់ភ្ជាប់ Server)។ សូមចុច Reload ទំព័រ រួចសាកល្បងម្ដងទៀត!'
          );
          rollbackPrompt();
          return;
        }

        // Fallback if response came back as JSON instead of SSE
        if (contentType.includes('application/json') || !res.body) {
          const data = await res.json().catch(() => null);
          if (!data?.ok || !data?.answer) {
            setErrorMsg(data?.error || 'AI មិនបានផ្ដល់លទ្ធផលត្រឡប់មកវិញទេ');
            rollbackPrompt();
            return;
          }
          const nextMsg: SchoolAiChatMessage = {
            id: streamingAiId,
            role: 'model',
            text: data.answer,
            model: data.model,
            cached: Boolean(data.cached),
            usedWebSearch: Boolean(data.usedWebSearch),
            usedDeepThinking: Boolean(data.usedDeepThinking),
            usedDbTools: Array.isArray(data.usedDbTools) ? data.usedDbTools : undefined,
            documentCitations: Array.isArray(data.documentCitations) ? data.documentCitations : undefined,
            sources: Array.isArray(data.sources) ? data.sources : undefined,
            proposedActions: Array.isArray(data.proposedActions) ? data.proposedActions : undefined,
            timestamp: new Date().toLocaleTimeString('en-GB', { hour12: false }),
          };
          setMessages((prev) => {
            const updated = [...prev, nextMsg];
            syncMessagesToCloud(updated);
            return updated;
          });
          return;
        }

        // Parse real-time SSE stream chunks
        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let accumulatedText = '';
        let streamStarted = false;
        let streamErrorMsg = '';
        let streamErrorCode: number | undefined;

        const ensurePlaceholderInserted = (initialText: string) => {
          if (!streamStarted) {
            streamStarted = true;
            const ts = new Date().toLocaleTimeString('en-GB', { hour12: false });
            setMessages((prev) => [
              ...prev,
              {
                id: streamingAiId,
                role: 'model',
                text: initialText,
                timestamp: ts,
              },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) => (m.id === streamingAiId ? { ...m, text: initialText } : m))
            );
          }
        };

        const handleSseBlock = (block: string) => {
          const lines = block.split(/\r?\n/);
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const payloadStr = line.slice(5).trim();
            if (!payloadStr) continue;
            let evt: any = null;
            try {
              evt = JSON.parse(payloadStr);
            } catch {
              continue;
            }
            if (evt.type === 'chunk' && typeof evt.text === 'string') {
              accumulatedText += evt.text;
              ensurePlaceholderInserted(accumulatedText);
            } else if (evt.type === 'done') {
              const finalActions = Array.isArray(evt.proposedActions) ? evt.proposedActions : undefined;
              const finalCitations =
                Array.isArray(evt.documentCitations) && evt.documentCitations.length > 0
                  ? evt.documentCitations
                  : undefined;
              const finalSources =
                Array.isArray(evt.sources) && evt.sources.length > 0 ? evt.sources : undefined;
              if (!streamStarted && accumulatedText.trim()) {
                ensurePlaceholderInserted(accumulatedText);
              }
              setMessages((prev) => {
                const updated = prev.map((m) =>
                  m.id === streamingAiId
                    ? {
                        ...m,
                        model: evt.model,
                        cached: Boolean(evt.cached),
                        usedWebSearch: Boolean(evt.usedWebSearch),
                        usedDeepThinking: Boolean(evt.usedDeepThinking),
                        usedDbTools: Array.isArray(evt.usedDbTools) ? evt.usedDbTools : undefined,
                        documentCitations: finalCitations,
                        sources: finalSources,
                        proposedActions: finalActions,
                      }
                    : m
                );
                syncMessagesToCloud(updated);
                return updated;
              });
            } else if (evt.type === 'error') {
              streamErrorMsg = evt.error || 'មានបញ្ហាក្នុងការបញ្ជូនទិន្នន័យ AI';
              streamErrorCode = Number(evt.statusCode) || undefined;
            }
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || '';
          for (const block of blocks) {
            if (block.trim()) handleSseBlock(block);
          }
        }
        if (buffer.trim()) {
          handleSseBlock(buffer);
        }

        if (streamErrorMsg && !accumulatedText.trim()) {
          if ((streamErrorCode === 429 || streamErrorCode === 503) && attempt === 0) {
            setRetryNotice('កូតា AI មមាញឹកបណ្ដោះអាសន្ន កំពុងរង់ចាំ ៣ វិនាទី ដើម្បីភ្ជាប់ម្ដងទៀត...');
            await new Promise((resolve) => setTimeout(resolve, 3200));
            setRetryNotice('');
            continue;
          }
          setErrorMsg(streamErrorMsg);
          rollbackPrompt(streamErrorCode);
          return;
        }
        if (!accumulatedText.trim()) {
          setErrorMsg('AI មិនបានផ្ដល់លទ្ធផលត្រឡប់មកវិញទេ (Empty stream)');
          rollbackPrompt();
          return;
        }
        if (streamErrorMsg) {
          setErrorMsg(streamErrorMsg);
        }
        return;
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចតភ្ជាប់ទៅកាន់ AI Server បានទេ');
      rollbackPrompt();
    } finally {
      setRetryNotice('');
      setIsLoading(false);
    }
  };

  // Trigger quick prompt when parent passes an external click
  useEffect(() => {
    if (externalPromptTrigger && externalPromptTrigger.id !== lastTriggerIdRef.current) {
      lastTriggerIdRef.current = externalPromptTrigger.id;
      if (externalPromptTrigger.focus === 'world_news') {
        setWebSearchMode('on');
      }
      if (externalPromptTrigger.focus === 'deep_analysis') {
        setDeepThinkingEnabled(true);
      }
      askSchoolAi(externalPromptTrigger.prompt, externalPromptTrigger.focus);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPromptTrigger]);

  const handleAttachmentSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const payload = await prepareAttachmentPayload(file);
      setAttachedFile(payload);
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចភ្ជាប់ឯកសារបានទេ');
    }
  };

  const toggleVoiceInput = () => {
    setVoiceNote('');
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote(
        'កម្មវិធីរុករកនេះមិនទាន់គាំទ្រការនិយាយសំឡេងដោយផ្ទាល់ទេ (សូមប្រើ Chrome/Edge ឬវាយអក្សរ)។'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'km-KH';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          setQuestion((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
        }
      };
      rec.onerror = () => {
        setVoiceNote('មិនអាចទទួលសំឡេងបានទេ (សូមពិនិត្យសិទ្ធិ Microphone ឬនិយាយម្ដងទៀត)។');
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setVoiceNote('មិនអាចបើក Microphone បានទេ');
      setIsListening(false);
    }
  };

  const executeProposedAction = async (action: ProposedAiAction) => {
    if (action.type === 'propose_navigate_module') {
      const targetTab = String(action.data?.tabId || '').trim() as NavTab;
      if (targetTab && onNavigate) {
        onNavigate(targetTab);
        setExecutedActions((prev) => ({
          ...prev,
          [action.id]: `បានបើកមុខងារ "${String(action.data?.label || targetTab)}" រួចរាល់`,
        }));
      }
      return;
    }
    if (!isStaff || executingActionId || executedActions[action.id]) return;
    setExecutingActionId(action.id);
    setErrorMsg('');

    try {
      if (action.type === 'propose_announcement') {
        const validCats: AnnouncementCategory[] = ['general', 'exam', 'meeting', 'event', 'urgent'];
        const validAuds: AnnouncementAudience[] = ['all', 'teachers', 'students_parents'];
        const cat = validCats.includes(action.data.category) ? action.data.category : 'general';
        const aud = validAuds.includes(action.data.audience) ? action.data.audience : 'all';

        storage.saveAnnouncement(
          {
            title: String(action.data.title || 'សេចក្ដីប្រកាសសាលា'),
            content: String(action.data.content || ''),
            category: cat,
            audience: aud,
            isPinned: Boolean(action.data.isPinned),
            publishDate: getTodayLocalStr(),
            authorId: currentUser.id,
            authorName: currentUser.name,
            sentToTelegram: false,
          },
          currentUser.name
        );
        setExecutedActions((prev) => ({
          ...prev,
          [action.id]: 'បានបង្ហោះទៅលើ «ក្ដារប្រកាស & ជូនដំណឹង» ដោយជោគជ័យ',
        }));
      } else if (action.type === 'propose_telegram_alert') {
        const msg = String(action.data.message || '').trim();
        if (!msg) throw new Error('គ្មានខ្លឹមសារសម្រាប់ផ្ញើ Telegram');
        const res = await sendTelegramAlert(msg);
        if (!res.ok) {
          throw new Error(res.description || 'មិនអាចផ្ញើទៅ Telegram Bot បានទេ');
        }
        setExecutedActions((prev) => ({
          ...prev,
          [action.id]: 'បានផ្ញើសារជូនដំណឹងទៅកាន់ Telegram ដោយជោគជ័យ',
        }));
      } else if (action.type === 'propose_pt_meeting') {
        const allStudents = storage.getStudents();
        const allClasses = storage.getClasses();
        const stuNameQuery = String(action.data.studentName || '').trim().toLowerCase();
        const matchedStu = allStudents.find(
          (s) =>
            s.khmerName.toLowerCase().includes(stuNameQuery) ||
            s.studentId.toLowerCase() === stuNameQuery
        );
        const clsName = matchedStu
          ? allClasses.find((c) => c.id === matchedStu.classId)?.name || ''
          : String(action.data.className || 'ថ្នាក់រៀន');

        storage.savePtMeeting(
          {
            studentId: matchedStu?.id || `custom-${Date.now()}`,
            studentName: matchedStu?.khmerName || String(action.data.studentName || 'សិស្ស'),
            className: clsName,
            parentName: String(action.data.parentName || matchedStu?.parentName || 'អាណាព្យាបាល'),
            teacherName: String(action.data.teacherName || currentUser.name),
            meetingDate: String(action.data.meetingDate || getTodayLocalStr()),
            meetingTime: String(action.data.meetingTime || '09:00'),
            topic: String(action.data.topic || 'ពិភាក្សាការសិក្សាសិស្ស'),
            status: 'scheduled',
            createdBy: currentUser.name,
          },
          currentUser.name
        );
        setExecutedActions((prev) => ({
          ...prev,
          [action.id]: 'បានកត់ត្រា «ជំនួបអាណាព្យាបាល» ចូលក្នុងប្រព័ន្ធរួចរាល់',
        }));
      } else if (action.type === 'propose_leave_decision') {
        const reqId = String(action.data.leaveRequestId || '').trim();
        const decision = action.data.decision === 'approved' ? 'approved' : 'rejected';
        const reviewNote = String(action.data.reviewNote || '').trim();
        const ok = storage.reviewLeaveRequest(reqId, decision, reviewNote, currentUser.name);
        if (!ok) {
          throw new Error('រកមិនឃើញសំណើសុំច្បាប់នេះក្នុងប្រព័ន្ធទេ (សូមពិនិត្យ ID សំណើ)');
        }
        setExecutedActions((prev) => ({
          ...prev,
          [action.id]:
            decision === 'approved'
              ? 'បានអនុម័តសំណើសុំច្បាប់ និងកត់ត្រាវត្តមានរួចរាល់'
              : 'បានបដិសេធសំណើសុំច្បាប់រួចរាល់',
        }));
      } else if (action.type === 'propose_official_letter') {
        storage.saveAnnouncement(
          {
            title: String(action.data.title || 'លិខិតរដ្ឋបាលសាលា'),
            content: `${action.data.refHint ? `លេខយោង៖ ${action.data.refHint}\n` : ''}${action.data.recipient ? `ជូនចំពោះ៖ ${action.data.recipient}\n\n` : ''}${String(action.data.bodyKm || '')}`,
            category: 'general',
            audience: 'all',
            isPinned: false,
            publishDate: getTodayLocalStr(),
            authorId: currentUser.id,
            authorName: currentUser.name,
            sentToTelegram: false,
          },
          currentUser.name
        );
        setExecutedActions((prev) => ({
          ...prev,
          [action.id]: 'បានរក្សាទុកលិខិតផ្លូវការលើ «ក្ដារប្រកាស» ដោយជោគជ័យ',
        }));
      } else if (action.type === 'propose_study_plan_or_remedial') {
        storage.saveAnnouncement(
          {
            title: String(action.data.title || 'ផែនការបង្រៀនបំប៉នសិស្ស'),
            content: `ក្រុមគោលដៅ៖ ${String(action.data.targetGroup || '')}\nកាលវិភាគ៖ ${String(action.data.scheduleText || '')}\n\n${String(action.data.actionSteps || '')}`,
            category: 'exam',
            audience: 'all',
            isPinned: false,
            publishDate: getTodayLocalStr(),
            authorId: currentUser.id,
            authorName: currentUser.name,
            sentToTelegram: false,
          },
          currentUser.name
        );
        setExecutedActions((prev) => ({
          ...prev,
          [action.id]: 'បានផ្សព្វផ្សាយ «ផែនការសិក្សាបំប៉ន» លើក្ដារប្រកាសរួចរាល់',
        }));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចអនុវត្តសកម្មភាព AI បានទេ');
    } finally {
      setExecutingActionId(null);
    }
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(cleanMarkdownSymbols(text)).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleToggleTts = async (msgId: string, text: string) => {
    if (ttsState?.msgId === msgId) {
      stopAiSpeechPlayback();
      setTtsState(null);
      return;
    }
    setErrorMsg('');
    setTtsState({ msgId, status: 'loading' });
    const result = await playAiTextToSpeech(cleanMarkdownSymbols(text), {
      onEnded: () => setTtsState((prev) => (prev?.msgId === msgId ? null : prev)),
      onRequireServerAuth,
    });
    if (result.ok) {
      setTtsState({ msgId, status: 'playing' });
    } else {
      setTtsState(null);
      setErrorMsg(result.error);
    }
  };

  const quickDrawerPrompts = useMemo(
    () =>
      isStaff
        ? [
            'សង្ខេបស្ថានភាពសាលាថ្ងៃនេះ',
            'តើសាលាមានថ្ងៃឈប់សម្រាកថ្ងៃណាខ្លះ?',
            'បង្ហាញបញ្ជីគ្រូ និងថ្នាក់បន្ទុក',
          ]
        : [
            'សង្ខេបកាលវិភាគ និងថ្នាក់រៀនសាលា',
            'តើសាលាមានថ្ងៃឈប់សម្រាកថ្ងៃណាខ្លះ?',
            'តើបណ្ណាល័យមានសៀវភៅអ្វីខ្លះ?',
          ],
    [isStaff]
  );

  return (
    <div
      className={`bg-white ${
        variant === 'full' ? 'rounded-2xl border border-slate-200' : ''
      } flex flex-col overflow-hidden h-full`}
    >
      {/* Top Chat Header */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="text-xs font-bold text-slate-900 truncate font-mono tabular-nums">
            បន្ទប់សន្ទនា AI សាលារៀន ({messages.length} សារ)
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setDeepThinkingEnabled((prev) => !prev)}
            title="បើក/បិទមុខងារគិតវិភាគស៊ីជម្រៅ (Deep Thinking)"
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
              deepThinkingEnabled
                ? 'bg-indigo-950 text-amber-300 border-indigo-950'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            <Brain className="w-3.5 h-3.5 shrink-0" />
            <span>{deepThinkingEnabled ? 'គិតស៊ីជម្រៅ៖ បើក' : 'គិតស៊ីជម្រៅ'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setWebSearchMode((prev) =>
                prev === 'auto' ? 'on' : prev === 'on' ? 'off' : 'auto'
              )
            }
            title="ស្វ័យប្រវត្តិ៖ ទាញឯកសារសាលាសម្រាប់សំណួរសាលា និងស្វែងរក Google សម្រាប់សំណួរទូទៅ/ពិភពលោក"
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
              webSearchMode === 'on'
                ? 'bg-blue-950 text-amber-300 border-blue-950'
                : webSearchMode === 'auto'
                ? 'bg-blue-50 hover:bg-blue-100 text-blue-950 border-blue-200'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>
              {webSearchMode === 'on'
                ? 'ស្វែងរកសកល៖ បើកជានិច្ច'
                : webSearchMode === 'auto'
                ? 'ស្វែងរកសកល៖ ស្វ័យប្រវត្តិ'
                : 'ស្វែងរកសកល៖ បិទ'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!storage.hasServerAuth()) {
                setErrorMsg('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន');
                onRequireServerAuth?.();
                return;
              }
              setShowLiveVoice(true);
            }}
            title="និយាយសន្ទនាសំឡេងផ្ទាល់ជាមួយ AI (Live Voice)"
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200 transition-colors"
          >
            <Radio className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
            <span>សំឡេងផ្ទាល់</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopAiSpeechPlayback();
                setTtsState(null);
                setMessages([]);
                syncMessagesToCloud([]);
                setErrorMsg('');
                setExecutedActions({});
              }}
              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>សន្ទនាថ្មី</span>
            </button>
          )}
        </div>
      </div>

      {/* Auth Warning inside Drawer */}
      {!hasServerAuth && variant === 'drawer' && (
        <div className="mx-4 mt-3 p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>សូមផ្ទៀងផ្ទាត់ Server ជាមុនសិន</span>
          </div>
          {onRequireServerAuth && (
            <button
              type="button"
              onClick={onRequireServerAuth}
              className="px-3 py-1.5 bg-blue-950 text-white text-[11px] font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              ផ្ទៀងផ្ទាត់
            </button>
          )}
        </div>
      )}

      {/* Error Alert */}
      {errorMsg && (
        <div className="mx-4 sm:mx-5 mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 space-y-2 shrink-0">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
          {(needsReload || lastFailedPrompt) && (
            <div className="flex flex-wrap items-center gap-2 pl-6">
              {needsReload ? (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-2.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Reload ទំព័រ
                </button>
              ) : (
                lastFailedPrompt && (
                  <>
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() =>
                        askSchoolAi(lastFailedPrompt.prompt, lastFailedPrompt.focus)
                      }
                      className="px-2.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>សាកល្បងម្ដងទៀត</span>
                    </button>
                    {webSearchMode !== 'off' && lastErrorStatus === 429 && (
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => {
                          setWebSearchMode('off');
                          askSchoolAi(lastFailedPrompt.prompt, lastFailedPrompt.focus, {
                            disableWebSearch: true,
                          });
                        }}
                        className="px-2.5 py-1.5 bg-white hover:bg-rose-100 text-rose-900 border border-rose-300 text-[11px] font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        បិទស្វែងរកពិភពលោក រួចសួរម្ដងទៀត
                      </button>
                    )}
                  </>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Voice Notice */}
      {voiceNote && (
        <div className="mx-4 sm:mx-5 mt-2 p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-[11px] text-slate-700 shrink-0">
          {voiceNote}
        </div>
      )}

      {/* Chat Messages Stream */}
      <div
        ref={chatScrollRef}
        className={`p-4 sm:p-5 space-y-4 overflow-y-auto overscroll-contain flex-1 ${
          variant === 'full' ? 'min-h-[380px] max-h-[540px]' : 'min-h-[260px]'
        }`}
      >
        {messages.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <Bot className="w-9 h-9 text-blue-950 mx-auto" />
            <div className="text-sm font-bold text-slate-900">
              សួរអ្វីក៏បានអំពីវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              អាចសួរជាអក្សរ និយាយសំឡេងខ្មែរ ភ្ជាប់រូបភាពលំហាត់/លិខិតសុំច្បាប់ ឬបញ្ជាឱ្យ AI ជួយព្រាងប្រកាសនិងសារ Telegram។
            </p>
            {variant === 'drawer' && (
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                {quickDrawerPrompts.map((qp, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => askSchoolAi(qp)}
                    className="px-3 py-1.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl text-[11px] font-semibold text-slate-800 cursor-pointer"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.role === 'model' && (
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-blue-950 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs leading-relaxed space-y-2.5 ${
                  msg.role === 'user'
                    ? 'bg-blue-950 text-white'
                    : 'bg-slate-50 text-slate-800 border border-slate-200'
                }`}
              >
                {msg.imagePreviewUrl && (
                  <img
                    src={msg.imagePreviewUrl}
                    alt="រូបភាពភ្ជាប់"
                    className="max-h-44 rounded-xl object-contain bg-white/10"
                  />
                )}

                {msg.attachmentLabel && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-medium">
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate max-w-[220px]">{msg.attachmentLabel}</span>
                  </div>
                )}

                <AiFormattedText
                  text={msg.text}
                  inverted={msg.role === 'user'}
                  className="text-xs sm:text-[13px]"
                />

                {/* Human-in-the-loop AI Smart Action & Navigation Cards */}
                {msg.role === 'model' &&
                  msg.proposedActions &&
                  msg.proposedActions.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      {msg.proposedActions
                        .filter((act) => isStaff || act.type === 'propose_navigate_module')
                        .map((act) => {
                          const doneMsg = executedActions[act.id];
                          const isBusy = executingActionId === act.id;
                          const isNav = act.type === 'propose_navigate_module';
                          const actionBody = isNav
                            ? String(act.data.reasonKm || '')
                            : act.type === 'propose_announcement'
                            ? String(act.data.content || '')
                            : act.type === 'propose_telegram_alert'
                            ? String(act.data.message || '')
                            : act.type === 'propose_pt_meeting'
                            ? `កាលបរិច្ឆេទ៖ ${act.data.meetingDate || ''} ${act.data.meetingTime || ''} · ប្រធានបទ៖ ${act.data.topic || ''}`
                            : act.type === 'propose_leave_decision'
                            ? `សំណើ៖ ${act.data.requesterName || ''} · ការសម្រេច៖ ${act.data.decision === 'approved' ? 'អនុម័ត' : 'បដិសេធ'} · កំណត់ចំណាំ៖ ${act.data.reviewNote || ''}`
                            : act.type === 'propose_official_letter'
                            ? `${act.data.recipient ? `ជូនចំពោះ៖ ${act.data.recipient}\n` : ''}${String(act.data.bodyKm || '')}`
                            : act.type === 'propose_study_plan_or_remedial'
                            ? `ក្រុមគោលដៅ៖ ${act.data.targetGroup || ''} · កាលវិភាគ៖ ${act.data.scheduleText || ''}\n${act.data.actionSteps || ''}`
                            : '';
                          return (
                            <div
                              key={act.id}
                              className="bg-white rounded-xl border border-slate-200 p-3 space-y-2"
                            >
                              <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-950">
                                {isNav ? (
                                  <Compass className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                                ) : act.type === 'propose_announcement' ? (
                                  <Megaphone className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                ) : act.type === 'propose_pt_meeting' ? (
                                  <CalendarClock className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                                ) : act.type === 'propose_leave_decision' ? (
                                  <CheckSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                ) : act.type === 'propose_official_letter' ? (
                                  <FileSignature className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                                ) : act.type === 'propose_study_plan_or_remedial' ? (
                                  <BookOpenCheck className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                ) : (
                                  <Send className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                                )}
                                <span>{act.label}</span>
                              </div>

                              {actionBody && (
                                <div className="text-[11px] text-slate-600">
                                  <AiFormattedText text={actionBody} />
                                </div>
                              )}

                              {isNav ? (
                                <button
                                  type="button"
                                  disabled={!onNavigate}
                                  onClick={() => executeProposedAction(act)}
                                  className="px-3 py-1.5 bg-blue-950 hover:bg-blue-900 text-amber-300 text-[11px] font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                  <Compass className="w-3.5 h-3.5" />
                                  <span>បើកផ្ទាំងនេះឥឡូវនេះ</span>
                                </button>
                              ) : doneMsg ? (
                                <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>{doneMsg}</span>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => executeProposedAction(act)}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-60"
                                >
                                  {isBusy ? 'កំពុងអនុវត្ត...' : 'យល់ព្រម & អនុវត្ត'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}

                {msg.role === 'model' &&
                  msg.documentCitations &&
                  msg.documentCitations.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                      <div className="text-[10px] font-bold text-emerald-900 flex items-center gap-1">
                        <FileText className="w-3 h-3 text-emerald-700 shrink-0" />
                        <span>ឯកសារ & ទិន្នន័យយោងពិតក្នុងប្រព័ន្ធ៖</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.documentCitations.map((cit, cIdx) => (
                          <span
                            key={`${msg.id}-cit-${cIdx}`}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-emerald-200 rounded-lg text-[10px] font-medium text-slate-800 max-w-[260px]"
                            title={cit.detail || cit.title}
                          >
                            <span className="truncate">{cit.title}</span>
                            {cit.detail && (
                              <span className="text-slate-400 truncate">({cit.detail})</span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                {msg.role === 'model' && msg.sources && msg.sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-1.5">
                    <div className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                      <Globe className="w-3 h-3 text-blue-800 shrink-0" />
                      <span>ប្រភពព័ត៌មានយោង (Google Search)៖</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.sources.map((src, sIdx) => (
                        <a
                          key={`${msg.id}-src-${sIdx}`}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-lg text-[10px] font-medium text-blue-900 max-w-[230px]"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0 text-slate-400" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                <div
                  className={`pt-2 border-t flex items-center justify-between gap-3 text-[10px] font-mono tabular-nums ${
                    msg.role === 'user'
                      ? 'border-blue-900 text-blue-200'
                      : 'border-slate-200 text-slate-500'
                  }`}
                >
                  <span>
                    {msg.timestamp}
                    {msg.model ? ` · ${msg.model}` : ''}
                    {msg.usedDbTools && msg.usedDbTools.length > 0 ? ' · DB Lookup' : ''}
                    {msg.usedDeepThinking ? ' · Deep Thinking' : ''}
                    {msg.usedWebSearch ? ' · Web Search' : ''}
                    {msg.cached ? ' · Cache' : ''}
                  </span>
                  {msg.role === 'model' && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleTts(msg.id, msg.text)}
                        disabled={ttsState?.msgId === msg.id && ttsState.status === 'loading'}
                        className="font-khmer font-semibold text-slate-700 hover:text-blue-950 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="ស្ដាប់ចម្លើយជាសំឡេងខ្មែរ (Gemini TTS)"
                      >
                        {ttsState?.msgId === msg.id && ttsState.status === 'loading' ? (
                          <RefreshCw className="w-3 h-3 animate-spin text-blue-900" />
                        ) : ttsState?.msgId === msg.id && ttsState.status === 'playing' ? (
                          <Square className="w-3 h-3 text-rose-600" />
                        ) : (
                          <Volume2 className="w-3 h-3 text-blue-800" />
                        )}
                        <span>
                          {ttsState?.msgId === msg.id && ttsState.status === 'loading'
                            ? 'កំពុងបង្កើត...'
                            : ttsState?.msgId === msg.id && ttsState.status === 'playing'
                            ? 'បញ្ឈប់'
                            : 'ស្ដាប់'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => copyText(msg.id, msg.text)}
                        className="font-khmer font-semibold text-slate-700 hover:text-blue-950 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === msg.id ? 'បានចម្លង' : 'ចម្លង'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {msg.role === 'user' && (
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                  <UserIcon className="w-4 h-4" />
                </div>
              )}
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-blue-950 text-amber-400 flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4 animate-spin" />
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs text-slate-600">
              {retryNotice || 'AI កំពុងស្វែងរក និងវិភាគទិន្នន័យសាលា...'}
            </div>
          </div>
        )}
      </div>

      {/* Composer Input with Multimodal Docs/Images/Audio + Khmer Voice Mic */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askSchoolAi(question);
        }}
        className="p-3.5 sm:p-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5 shrink-0"
      >
        {attachedFile && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-xl">
            <div className="flex items-center gap-2.5 min-w-0">
              {attachedFile.previewUrl ? (
                <img
                  src={attachedFile.previewUrl}
                  alt={attachedFile.name}
                  className="w-9 h-9 rounded-lg object-cover shrink-0"
                />
              ) : attachedFile.kind === 'audio' ? (
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <FileAudio className="w-5 h-5" />
                </div>
              ) : (
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-slate-800 truncate">
                  {attachedFile.name}
                </div>
                <div className="text-[10px] text-slate-500 uppercase">
                  {attachedFile.kind === 'pdf'
                    ? 'PDF Document'
                    : attachedFile.kind === 'audio'
                    ? 'Audio File'
                    : attachedFile.kind === 'text'
                    ? 'Text / CSV Data'
                    : 'Image'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAttachedFile(null)}
              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
              aria-label="ដកឯកសារចេញ"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,application/pdf,.csv,.txt,.md,.json,audio/mpeg,audio/mp3,audio/wav,audio/webm,audio/ogg,audio/mp4,audio/aac"
          onChange={handleAttachmentSelect}
          className="hidden"
        />

        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
          <div className="flex-1 flex items-end gap-1.5 bg-white border border-slate-200 rounded-xl p-1.5 focus-within:border-blue-900">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="ភ្ជាប់រូបភាព, PDF, តារាង CSV/TXT ឬឯកសារសំឡេង"
              className="p-2 text-slate-500 hover:text-blue-950 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleVoiceInput}
              title={isListening ? 'បញ្ឈប់ការស្តាប់សំឡេង' : 'និយាយសំឡេងខ្មែរ (Voice)'}
              className={`p-2 rounded-lg cursor-pointer shrink-0 transition-colors ${
                isListening
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-500 hover:text-blue-950 hover:bg-slate-100'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <textarea
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if ((question.trim() || attachedFile) && !isLoading) {
                    askSchoolAi(question);
                  }
                }
              }}
              placeholder={
                isListening
                  ? 'កំពុងស្តាប់សំឡេងជាភាសាខ្មែរ...'
                  : 'សួរអំពីសាលា ភ្ជាប់ PDF/រូបភាព/CSV/សំឡេង ឬបញ្ជា AI... (Enter)'
              }
              className="flex-1 text-xs p-1.5 bg-transparent focus:outline-hidden text-slate-900 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || (!question.trim() && !attachedFile)}
            className="py-2.5 px-4 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 h-[44px]"
          >
            {isLoading ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4 text-amber-400" />
            )}
            <span>{isLoading ? 'កំពុងឆ្លើយ...' : 'សួរ AI'}</span>
          </button>
        </div>
      </form>

      {showLiveVoice && (
        <LiveVoiceModal
          currentUser={currentUser}
          onClose={() => setShowLiveVoice(false)}
          onRequireServerAuth={onRequireServerAuth}
        />
      )}
    </div>
  );
};
