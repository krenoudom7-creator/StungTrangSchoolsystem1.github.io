import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  ScanLine,
  Camera,
  CameraOff,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Volume2,
  VolumeX,
  Trash2,
  Send,
  UserCheck,
  Search,
  Keyboard,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import {
  GateScanDirection,
  GateScanLog,
  SchoolClass,
  Student,
  User,
} from '../types/index.ts';
import { safeAvatar, DEFAULT_STUDENT_AVATAR } from '../utils/avatar.ts';

interface GateKioskViewProps {
  currentUser: User;
  onRequireServerAuth?: () => void;
}

interface LastScanFeedback {
  ok: boolean;
  duplicate?: boolean;
  message: string;
  student?: Student;
  classObj?: SchoolClass;
  log?: GateScanLog;
  timestamp: number;
}

function playBeepSound(type: 'success' | 'warning' | 'error') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.22);
    } else if (type === 'warning') {
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.2);
    } else {
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.28);
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export const GateKioskView: React.FC<GateKioskViewProps> = ({
  currentUser,
  onRequireServerAuth,
}) => {
  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const [direction, setDirection] = useState<GateScanDirection>('check_in');
  const [lateThreshold, setLateThreshold] = useState('07:15');
  const [cooldownSeconds, setCooldownSeconds] = useState(60);
  const [autoMarkAttendance, setAutoMarkAttendance] = useState(true);
  const [sendTelegram, setSendTelegram] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [manualInput, setManualInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [logs, setLogs] = useState<GateScanLog[]>(() => storage.getGateLogs(todayStr));
  const [students, setStudents] = useState<Student[]>(() => storage.getStudents());
  const [feedback, setFeedback] = useState<LastScanFeedback | null>(null);

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastCameraPayloadRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  // Live digital clock
  const [clockText, setClockText] = useState(() => new Date().toLocaleTimeString('en-GB', { hour12: false }));

  useEffect(() => {
    const timer = setInterval(() => {
      setClockText(new Date().toLocaleTimeString('en-GB', { hour12: false }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const refresh = () => {
      setLogs(storage.getGateLogs(selectedDate || undefined));
      setStudents(storage.getStudents());
    };
    refresh();
    return storage.subscribe(refresh);
  }, [selectedDate]);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const processScannedCode = (rawCode: string, method: 'qr_camera' | 'barcode_manual') => {
    if (sendTelegram && !storage.hasServerAuth() && onRequireServerAuth) {
      onRequireServerAuth();
    }
    const result = storage.recordGateScan({
      rawCode,
      direction,
      method,
      lateThresholdHHMM: lateThreshold,
      cooldownSeconds,
      autoMarkAttendance,
      sendTelegram,
      actorName: currentUser.name,
    });

    if (result.ok && result.log) {
      if (soundEnabled) playBeepSound('success');
      setFeedback({
        ok: true,
        message:
          result.log.direction === 'check_out'
            ? 'បានកត់ត្រាការចាកចេញពីសាលាដោយជោគជ័យ'
            : result.log.status === 'late'
            ? 'បានកត់ត្រាចូលរៀន (មកយឺតម៉ោង)'
            : 'បានកត់ត្រាចូលរៀនទាន់ពេលវេលា',
        student: result.student,
        classObj: result.classObj,
        log: result.log,
        timestamp: Date.now(),
      });
    } else if (result.duplicate) {
      if (soundEnabled) playBeepSound('warning');
      setFeedback({
        ok: false,
        duplicate: true,
        message: result.reason || 'ស្កេនស្ទួនក្នុងរយៈពេលរង់ចាំ',
        student: result.student,
        classObj: result.classObj,
        log: result.log,
        timestamp: Date.now(),
      });
    } else {
      if (soundEnabled) playBeepSound('error');
      setFeedback({
        ok: false,
        message: result.reason || 'មិនស្គាល់កាតសិស្សនេះទេ',
        timestamp: Date.now(),
      });
    }
  };

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('ឧបករណ៍ ឬកម្មវិធីរុករកនេះមិនគាំទ្រការបើកកាមេរ៉ាទេ (សូមប្រើម៉ាស៊ីនស្កេន USB ឬវាយអត្តលេខ)');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
          scanFrameLoop();
        }
      });
    } catch {
      setCameraError('មិនអាចបើកកាមេរ៉ាបានទេ (សូមអនុញ្ញាតសិទ្ធិកាមេរ៉ា ឬប្រើម៉ាស៊ីនស្កេន USB)');
    }
  };

  const scanFrameLoop = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });
        if (qr && qr.data) {
          const now = Date.now();
          if (
            qr.data !== lastCameraPayloadRef.current.code ||
            now - lastCameraPayloadRef.current.at > 2500
          ) {
            lastCameraPayloadRef.current = { code: qr.data, at: now };
            processScannedCode(qr.data, 'qr_camera');
          }
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanFrameLoop);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualInput.trim();
    if (!cleaned) return;
    processScannedCode(cleaned, 'barcode_manual');
    setManualInput('');
    manualInputRef.current?.focus();
  };

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (g) =>
        g.studentName.toLowerCase().includes(q) ||
        g.studentCode.toLowerCase().includes(q) ||
        g.className.toLowerCase().includes(q)
    );
  }, [logs, searchQuery]);

  const stats = useMemo(() => {
    const checkIns = logs.filter((l) => l.direction === 'check_in');
    const onTime = checkIns.filter((l) => l.status === 'on_time').length;
    const late = checkIns.filter((l) => l.status === 'late').length;
    const checkOuts = logs.filter((l) => l.direction === 'check_out').length;
    return { total: logs.length, onTime, late, checkOuts };
  }, [logs]);

  return (
    <div className="space-y-5 font-khmer">
      {/* Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-950 text-amber-400 flex items-center justify-center shrink-0">
            <ScanLine className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-moul text-base sm:text-lg text-slate-900">
              ស្ថានីយស្កេនកាតសិស្សចេញ-ចូលខ្លោងទ្វារ
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              ស្កេន QR កាតសិស្សដោយកាមេរ៉ា ឬម៉ាស៊ីនស្កេន USB · កត់ត្រាវត្តមានស្វ័យប្រវត្តិ និងជូនដំណឹង Telegram
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="px-4 py-2 bg-slate-900 text-amber-300 rounded-xl font-mono text-base font-bold tabular-nums tracking-wider">
            {clockText}
          </div>
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              soundEnabled
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-50 border-slate-200 text-slate-500'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{soundEnabled ? 'បើកសំឡេង' : 'បិទសំឡេង'}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">ស្កេនសរុប ({selectedDate || 'ទាំងអស់'})</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">{stats.total}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">ចូលទាន់ពេល</div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-700 font-mono tabular-nums">{stats.onTime}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">មកយឺតម៉ោង</div>
          <div className="mt-1.5 text-2xl font-bold text-amber-600 font-mono tabular-nums">{stats.late}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">ស្កេនចេញពីសាលា</div>
          <div className="mt-1.5 text-2xl font-bold text-blue-800 font-mono tabular-nums">{stats.checkOuts}</div>
        </div>
      </div>

      {/* Main Scanner & Live Confirmation Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Controls + Scanner */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setDirection('check_in')}
              className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                direction === 'check_in'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>ស្កេនចូលសាលា (Check-In)</span>
            </button>
            <button
              type="button"
              onClick={() => setDirection('check_out')}
              className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                direction === 'check_out'
                  ? 'bg-blue-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogOut className="w-4 h-4" />
              <span>ស្កេនចេញពីសាលា (Check-Out)</span>
            </button>
          </div>

          {/* Kiosk Rules Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ម៉ោងកំណត់យឺត (Cut-off)
              </label>
              <input
                type="time"
                value={lateThreshold}
                onChange={(e) => setLateThreshold(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ការពារស្កេនស្ទួន (វិនាទី)
              </label>
              <input
                type="number"
                min={5}
                max={600}
                value={cooldownSeconds}
                onChange={(e) => setCooldownSeconds(Number(e.target.value) || 60)}
                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-800"
              />
            </div>
            <div className="flex flex-col justify-center gap-1.5 text-[11px]">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={autoMarkAttendance}
                  onChange={(e) => setAutoMarkAttendance(e.target.checked)}
                  className="rounded border-slate-300 text-blue-900"
                />
                <span>កត់វត្តមានស្វ័យប្រវត្តិ</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={sendTelegram}
                  onChange={(e) => setSendTelegram(e.target.checked)}
                  className="rounded border-slate-300 text-blue-900"
                />
                <span>ផ្ញើដំណឹង Telegram</span>
              </label>
            </div>
          </div>

          {/* USB Barcode / Manual Input */}
          <form onSubmit={handleManualSubmit} className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Keyboard className="w-4 h-4 text-blue-900" />
              <span>បញ្ចូលកូដ ឬស្កេនដោយម៉ាស៊ីន USB Scanner (ចុច Enter)</span>
            </label>
            <div className="flex gap-2">
              <input
                ref={manualInputRef}
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="ឧ. STHS-ID-STU-0701 ឬ STU-0701..."
                className="flex-1 text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-blue-900 focus:bg-white rounded-xl font-mono font-bold text-slate-900 focus:outline-hidden"
              />
              <button
                type="submit"
                className="px-4 py-2.5 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors shrink-0"
              >
                កត់ត្រាស្កេន
              </button>
            </div>
          </form>

          {/* Quick Demo Buttons for active students */}
          {students.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span className="text-[11px] text-slate-500 font-medium">សាកល្បងស្កេនរហ័ស៖</span>
              {students.slice(0, 4).map((stu) => (
                <button
                  key={stu.id}
                  type="button"
                  onClick={() => processScannedCode(`STHS-ID-${stu.studentId}`, 'barcode_manual')}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-950 rounded-lg border border-slate-200 cursor-pointer transition-colors font-mono"
                >
                  {stu.studentId} ({stu.khmerName})
                </button>
              ))}
            </div>
          )}

          {/* Camera QR Scanner Box */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-blue-900" />
                <span>កាមេរ៉ាស្កេន QR កាតសិស្សបន្តផ្ទាល់</span>
              </span>
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <CameraOff className="w-3.5 h-3.5" />
                  <span>បិទកាមេរ៉ា</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>បើកកាមេរ៉ាស្កេន</span>
                </button>
              )}
            </div>

            {cameraError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl mb-2">
                {cameraError}
              </div>
            )}

            {cameraActive ? (
              <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video max-h-64 flex items-center justify-center">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                <canvas ref={canvasRef} className="hidden" />
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-44 h-44 border-2 border-amber-400 rounded-2xl shadow-lg" />
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 py-7 text-center text-xs text-slate-500">
                ចុច «បើកកាមេរ៉ាស្កេន» ដើម្បីស្កេន QR Code លើកាតសិស្សជាបន្តបន្ទាប់ដោយស្វ័យប្រវត្តិ
              </div>
            )}
          </div>
        </div>

        {/* Right: Visual Confirmation Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-900" />
              <span>លទ្ធផលផ្ទៀងផ្ទាត់ស្កេនចុងក្រោយ</span>
            </h2>

            {feedback ? (
              <div
                className={`mt-4 rounded-2xl border p-5 ${
                  feedback.ok
                    ? feedback.log?.status === 'late'
                      ? 'bg-amber-50 border-amber-300'
                      : 'bg-emerald-50 border-emerald-300'
                    : feedback.duplicate
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-rose-50 border-rose-200'
                }`}
              >
                <div className="flex items-center gap-2.5 mb-3">
                  {feedback.ok ? (
                    <CheckCircle2
                      className={`w-6 h-6 shrink-0 ${
                        feedback.log?.status === 'late' ? 'text-amber-600' : 'text-emerald-600'
                      }`}
                    />
                  ) : (
                    <AlertTriangle className="w-6 h-6 shrink-0 text-rose-600" />
                  )}
                  <div className="text-sm font-bold text-slate-900">{feedback.message}</div>
                </div>

                {feedback.student && (
                  <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex items-center gap-3.5">
                    <img
                      src={safeAvatar(feedback.student.photo, DEFAULT_STUDENT_AVATAR)}
                      alt={feedback.student.khmerName}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {feedback.student.khmerName}
                      </div>
                      <div className="text-xs font-mono font-semibold text-blue-900">
                        {feedback.student.studentId} · {feedback.classObj?.name || feedback.log?.className}
                      </div>
                      {feedback.log && (
                        <div className="text-[11px] text-slate-600 flex items-center gap-3 font-mono tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> {feedback.log.time}
                          </span>
                          {feedback.log.autoMarkedAttendance && (
                            <span className="text-emerald-700 font-khmer font-semibold">
                              ✓ បានកត់វត្តមាន
                            </span>
                          )}
                          {feedback.log.telegramSent && (
                            <span className="text-blue-700 font-khmer font-semibold inline-flex items-center gap-1">
                              <Send className="w-3 h-3" /> Telegram
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-8 py-12 text-center text-xs text-slate-400">
                មិនទាន់មានទិន្នន័យស្កេនថ្មីនៅឡើយទេ។ សូមស្កេនកាតសិស្ស ឬសាកល្បងចុចប៊ូតុងសិស្សគំរូខាងឆ្វេង។
              </div>
            )}
          </div>

          <div className="mt-5 pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
            រាល់ការស្កេនចូលនឹងកត់ត្រាស្ថានភាព <strong>ទាន់ពេល</strong> ឬ <strong>មកយឺត</strong> ដោយស្វ័យប្រវត្តិផ្អែកលើម៉ោងកំណត់ ({lateThreshold}) ហើយធ្វើបច្ចុប្បន្នភាពវត្តមានប្រចាំថ្ងៃភ្លាមៗ។
          </div>
        </div>
      </div>

      {/* Daily Scan Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">កំណត់ត្រាស្កេនខ្លោងទ្វារ ({filteredLogs.length})</h2>
          <div className="flex items-center gap-2.5 flex-wrap">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-xs px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-800"
            />
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ស្វែងរកឈ្មោះ ឬអត្តលេខ..."
                className="text-xs pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 w-52"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500 font-bold bg-slate-50">
                <th className="py-2.5 px-3">ម៉ោង / ថ្ងៃ</th>
                <th className="py-2.5 px-3">អត្តលេខ</th>
                <th className="py-2.5 px-3">ឈ្មោះសិស្ស</th>
                <th className="py-2.5 px-3">ថ្នាក់រៀន</th>
                <th className="py-2.5 px-3">ប្រភេទ</th>
                <th className="py-2.5 px-3">ស្ថានភាព</th>
                <th className="py-2.5 px-3">វត្តមាន</th>
                <th className="py-2.5 px-3 text-right">សកម្មភាព</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    មិនមានកំណត់ត្រាស្កេនសម្រាប់ថ្ងៃនេះទេ
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                      <div className="font-bold text-slate-900">{log.time}</div>
                      <div className="text-[10px] text-slate-400">{log.date}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-blue-900">{log.studentCode}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{log.studentName}</td>
                    <td className="py-2.5 px-3 text-slate-700">{log.className}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          log.direction === 'check_in'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-blue-50 text-blue-800 border border-blue-200'
                        }`}
                      >
                        {log.direction === 'check_in' ? 'ចូលសាលា' : 'ចេញពីសាលា'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          log.status === 'on_time'
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.status === 'late'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {log.status === 'on_time'
                          ? 'ទាន់ពេល'
                          : log.status === 'late'
                          ? 'មកយឺត'
                          : 'បានចេញ'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {log.autoMarkedAttendance ? '✓ បានកត់' : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => storage.deleteGateLog(log.id, currentUser.name)}
                        title="លុបកំណត់ត្រា"
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
