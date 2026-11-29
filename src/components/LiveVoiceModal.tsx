import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Radio, Volume2, AlertCircle, RefreshCw, X } from 'lucide-react';
import { storage } from '../services/storage.ts';
import { User } from '../types/index.ts';
import { buildSchoolAiContext } from '../utils/schoolAiContext.ts';

interface LiveVoiceModalProps {
  currentUser: User;
  onClose: () => void;
  onRequireServerAuth?: () => void;
}

function floatTo16BitBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToFloat32Pcm(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export const LiveVoiceModal: React.FC<LiveVoiceModalProps> = ({
  currentUser,
  onClose,
  onRequireServerAuth,
}) => {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [muted, setMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [userTranscript, setUserTranscript] = useState('');
  const [aiTranscript, setAiTranscript] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const mutedRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const stopPlaybackQueue = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextPlayTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextPlayTimeRef.current = 0;
    }
  };

  const cleanupSession = () => {
    stopPlaybackQueue();
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanupSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const schedulePcmPlayback = (base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      outCtx.resume().catch(() => {});
    }
    const float32 = base64ToFloat32Pcm(base64Audio);
    if (float32.length === 0) return;

    const buffer = outCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(src);
    src.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
    };
  };

  const startLiveSession = async () => {
    setErrorMsg('');
    const token = storage.getServerAuthToken();
    if (!token) {
      setErrorMsg('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន');
      onRequireServerAuth?.();
      return;
    }

    cleanupSession();
    setStatus('connecting');
    setUserTranscript('');
    setAiTranscript('');

    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = micStream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextPlayTimeRef.current = outputCtx.currentTime;

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProto}//${window.location.host}/api/ai/live-voice?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        const { stats } = buildSchoolAiContext('', currentUser);
        ws.send(
          JSON.stringify({
            type: 'setup',
            schoolContext: JSON.stringify(stats),
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            setStatus('live');
            const source = inputCtx.createMediaStreamSource(micStream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            source.connect(processor);
            processor.connect(inputCtx.destination);
            processor.onaudioprocess = (e) => {
              if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
              const pcmBase64 = floatTo16BitBase64(e.inputBuffer.getChannelData(0));
              ws.send(JSON.stringify({ audio: pcmBase64 }));
            };
          } else if (msg.type === 'audio' && msg.audio) {
            schedulePcmPlayback(msg.audio);
          } else if (msg.type === 'interrupted') {
            stopPlaybackQueue();
          } else if (msg.type === 'input_transcript' && msg.text) {
            setUserTranscript((prev) => `${prev} ${msg.text}`.trim().slice(-600));
          } else if (msg.type === 'output_transcript' && msg.text) {
            setAiTranscript((prev) => `${prev} ${msg.text}`.trim().slice(-900));
          } else if (msg.type === 'error') {
            setStatus('error');
            setErrorMsg(msg.error || 'មានបញ្ហាតភ្ជាប់សំឡេងផ្ទាល់');
          } else if (msg.type === 'closed') {
            cleanupSession();
            setStatus('idle');
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setStatus('error');
        setErrorMsg('មិនអាចតភ្ជាប់ទៅកាន់សេវាកម្ម Live Voice WebSocket បានទេ');
      };

      ws.onclose = () => {
        setStatus((prev) => (prev === 'error' ? prev : 'idle'));
      };
    } catch (err: any) {
      cleanupSession();
      setStatus('error');
      const rawErr = String(err?.message || '');
      const isPermDenied =
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError' ||
        rawErr.toLowerCase().includes('permission') ||
        rawErr.toLowerCase().includes('denied');
      setErrorMsg(
        isPermDenied
          ? 'មិនទាន់មានសិទ្ធិប្រើ Microphone ទេ! សូមចុចរូបសោ (🔒) ឬការកំណត់នៅរបារអាសយដ្ឋានខាងលើ → អនុញ្ញាត (Allow) Microphone → រួចផ្ទុកទំព័រ (Refresh) ម្ដងទៀត។'
          : rawErr || 'មិនអាចបើក Microphone បានទេ (សូមពិនិត្យឧបករណ៍ Microphone របស់លោកអ្នក)'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 font-khmer">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl">
        <div className="px-5 py-4 bg-blue-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Radio
              className={`w-5 h-5 ${
                status === 'live' ? 'text-emerald-400 animate-pulse' : 'text-amber-400'
              }`}
            />
            <div>
              <h3 className="text-sm font-bold">សន្ទនាសំឡេងផ្ទាល់ជាមួយ AI (Live Voice)</h3>
              <p className="text-[11px] text-blue-200">និយាយសួរ-ឆ្លើយដោយផ្ទាល់រហ័សទាន់ចិត្ត</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              cleanupSession();
              onClose();
            }}
            className="p-1.5 rounded-lg hover:bg-blue-900 text-blue-100 cursor-pointer"
            aria-label="បិទ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center space-y-3">
            <div
              className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center transition-colors ${
                status === 'live'
                  ? 'bg-emerald-600 text-white'
                  : status === 'connecting'
                  ? 'bg-amber-500 text-white'
                  : 'bg-blue-950 text-amber-400'
              }`}
            >
              {status === 'connecting' ? (
                <RefreshCw className="w-7 h-7 animate-spin" />
              ) : status === 'live' ? (
                <Volume2 className="w-7 h-7 animate-pulse" />
              ) : (
                <Mic className="w-7 h-7" />
              )}
            </div>

            <div className="text-xs font-bold text-slate-900">
              {status === 'live'
                ? muted
                  ? 'បានបិទ Microphone បណ្ដោះអាសន្ន'
                  : 'កំពុងសន្ទនាផ្ទាល់ — សូមនិយាយជាមួយ AI...'
                : status === 'connecting'
                ? 'កំពុងភ្ជាប់សំឡេងផ្ទាល់ជាមួយ AI...'
                : 'ចុច «ចាប់ផ្ដើមនិយាយ» ដើម្បីសន្ទនាផ្ទាល់'}
            </div>
          </div>

          {(userTranscript || aiTranscript) && (
            <div className="space-y-2 max-h-44 overflow-y-auto text-xs bg-slate-50 border border-slate-200 rounded-xl p-3">
              {userTranscript && (
                <div>
                  <span className="font-bold text-blue-950">អ្នក៖ </span>
                  <span className="text-slate-700">{userTranscript}</span>
                </div>
              )}
              {aiTranscript && (
                <div>
                  <span className="font-bold text-emerald-700">AI៖ </span>
                  <span className="text-slate-800">{aiTranscript}</span>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-center gap-2.5 pt-1">
            {status === 'live' ? (
              <>
                <button
                  type="button"
                  onClick={() => setMuted((prev) => !prev)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                    muted
                      ? 'bg-amber-500 text-white hover:bg-amber-600'
                      : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span>{muted ? 'បើក Mic' : 'បិទ Mic'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cleanupSession();
                    setStatus('idle');
                  }}
                  className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>បញ្ចប់ការសន្ទនា</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={status === 'connecting'}
                onClick={startLiveSession}
                className="w-full py-2.5 px-4 bg-blue-950 hover:bg-blue-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {status === 'connecting' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Mic className="w-4 h-4 text-amber-400" />
                )}
                <span>{status === 'connecting' ? 'កំពុងភ្ជាប់...' : 'ចាប់ផ្ដើមនិយាយផ្ទាល់'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
