import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  QrCode,
  ShieldCheck,
  ShieldAlert,
  Search,
  Camera,
  CameraOff,
  Upload,
  Copy,
  Check,
  RotateCcw,
  Ban,
  LogIn,
  FileBadge2,
  UserCheck,
  Award,
  IdCard,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  User,
  Student,
  Teacher,
  SchoolClass,
  VerificationRecord,
  VerificationDocType,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { fetchVerificationFromCloud } from '../services/firebaseSync.ts';
import {
  parseVerificationInput,
  buildVerificationUrl,
  buildVerificationCode,
  getDocTypeLabelKm,
} from '../utils/qrVerification.ts';
import { SCHOOL_LOGO_URL } from '../utils/schoolLogo.ts';

interface QrVerificationViewProps {
  initialCode?: string;
  isPublicGate?: boolean;
  onExitPublic?: () => void;
  currentUser?: User | null;
  students?: Student[];
  teachers?: Teacher[];
  classes?: SchoolClass[];
  onRefresh?: () => void;
}

interface LookupResultState {
  queriedCode: string;
  status: 'idle' | 'loading' | 'valid' | 'revoked' | 'not_found';
  record?: VerificationRecord;
  signatureValid?: boolean;
  source?: 'registry' | 'live_directory' | 'cloud' | 'server';
}

export const QrVerificationView: React.FC<QrVerificationViewProps> = ({
  initialCode,
  isPublicGate = false,
  onExitPublic,
  currentUser,
  students = [],
  teachers = [],
  classes = [],
  onRefresh,
}) => {
  const [queryInput, setQueryInput] = useState<string>(initialCode || '');
  const [lookup, setLookup] = useState<LookupResultState>({
    queriedCode: initialCode || '',
    status: initialCode ? 'loading' : 'idle',
  });

  // Registry table filters (Staff mode)
  const [registryFilterType, setRegistryFilterType] = useState<VerificationDocType | 'all'>('all');
  const [registryFilterStatus, setRegistryFilterStatus] = useState<'all' | 'valid' | 'revoked'>('all');
  const [registrySearch, setRegistrySearch] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [syncingDirectory, setSyncingDirectory] = useState<boolean>(false);

  // Camera & File QR Scanner
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [scannerError, setScannerError] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const performVerification = useCallback(async (rawInput: string) => {
    const trimmed = (rawInput || '').trim();
    if (!trimmed) {
      setLookup({ queriedCode: '', status: 'idle' });
      return;
    }

    const parsed = parseVerificationInput(trimmed);
    const resolvedCode = (parsed.verifyCode || parsed.displayCode || trimmed).trim().toUpperCase();
    setQueryInput(resolvedCode);
    setLookup({ queriedCode: resolvedCode, status: 'loading' });

    // 1. Check local storage / live directory immediately
    const localRes = storage.verifyCredentialByCode(trimmed);
    let bestRecord: VerificationRecord | undefined = localRes.record;
    let bestStatus: 'valid' | 'revoked' | 'not_found' = localRes.status;
    let bestSource: LookupResultState['source'] = localRes.source;
    let signatureValid = Boolean(localRes.record?.signature);

    // 2. Check Express Server verification endpoint (works across devices even without localStorage)
    try {
      const apiRes = await fetch(`/api/verifications/${encodeURIComponent(resolvedCode)}`);
      if (apiRes.ok) {
        const payload = await apiRes.json();
        if (payload?.record) {
          const srvRecord: VerificationRecord = payload.record;
          const srvStatus: 'valid' | 'revoked' =
            payload.status === 'revoked' || srvRecord.status === 'revoked' ? 'revoked' : 'valid';
          if (payload.signatureValid) signatureValid = true;
          // Prefer authoritative registry/server record or revoked status
          if (
            !bestRecord ||
            bestStatus === 'not_found' ||
            srvStatus === 'revoked' ||
            (payload.source === 'registry' && bestSource !== 'registry')
          ) {
            bestRecord = srvRecord;
            bestStatus = srvStatus;
            bestSource = payload.source === 'registry' ? 'server' : 'live_directory';
          }
        }
      }
    } catch {
      // Backend optional in static-only builds
    }

    // 3. Direct Firestore public verification lookup
    try {
      const cloudRec = await fetchVerificationFromCloud(resolvedCode);
      if (cloudRec) {
        const cloudStatus: 'valid' | 'revoked' =
          cloudRec.status === 'revoked' ? 'revoked' : 'valid';
        if (cloudRec.signature) signatureValid = true;
        if (!bestRecord || bestStatus === 'not_found' || cloudStatus === 'revoked') {
          bestRecord = cloudRec;
          bestStatus = cloudStatus;
          bestSource = 'cloud';
        }
      }
    } catch {
      // ignore Firestore lookup failure
    }

    setLookup({
      queriedCode: resolvedCode,
      status: bestStatus,
      record: bestRecord,
      signatureValid,
      source: bestSource,
    });
  }, []);

  useEffect(() => {
    if (initialCode && initialCode.trim()) {
      performVerification(initialCode);
    }
  }, [initialCode, performVerification]);

  const startCameraScan = async () => {
    setScannerError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setScannerError('ឧបករណ៍នេះមិនគាំទ្រការបើកកាមេរ៉ាទេ សូមវាយបញ្ចូលកូដ ឬបង្ហោះរូបភាព QR។');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setIsCameraOpen(true);

      requestAnimationFrame(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        videoRef.current.play().catch(() => {});

        const scanFrame = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;

          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded?.data) {
                stopCamera();
                performVerification(decoded.data);
                return;
              }
            }
          }
          animFrameRef.current = requestAnimationFrame(scanFrame);
        };

        animFrameRef.current = requestAnimationFrame(scanFrame);
      });
    } catch {
      setScannerError('មិនអាចបើកកាមេរ៉ាបានទេ សូមអនុញ្ញាតសិទ្ធិកាមេរ៉ា ឬបង្ហោះរូបភាព QR។');
      stopCamera();
    }
  };

  const handleImageUploadQr = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScannerError('');

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded?.data) {
          performVerification(decoded.data);
        } else {
          setScannerError('រកមិនឃើញកូដ QR នៅក្នុងរូបភាពដែលបានជ្រើសទេ។ សូមសាកល្បងរូបភាពច្បាស់ជាងនេះ។');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleCopyVerifyLink = async (verifyCode: string) => {
    const url = buildVerificationUrl(verifyCode);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(verifyCode);
      setTimeout(() => setCopiedCode((prev) => (prev === verifyCode ? null : prev)), 2200);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleSyncAllIdCards = async () => {
    setSyncingDirectory(true);
    const today = new Date().toISOString().split('T')[0];
    try {
      students.forEach((stu) => {
        const cls = classes.find((c) => c.id === stu.classId);
        const verifyCode = buildVerificationCode('student_id', stu.studentId || stu.id);
        storage.issueVerificationRecord(
          {
            verifyCode,
            docType: 'student_id',
            subjectId: stu.id,
            subjectCode: stu.studentId,
            subjectName: stu.khmerName,
            latinName: stu.latinName,
            gender: stu.gender,
            classOrRole: cls?.name || 'ថ្នាក់រៀន',
            academicYear: stu.enrollmentYear || '២០២៥-២០២៦',
            title: 'កាតសម្គាល់ខ្លួនសិស្ស (Student ID Card)',
            extraInfo: `ស្ថានភាពសិក្សា៖ ${stu.status}`,
            issuedDate: today,
            issuedBy: 'រដ្ឋបាលវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
          },
          { silent: true }
        );
      });

      teachers.forEach((tch) => {
        const verifyCode = buildVerificationCode('teacher_id', tch.teacherId || tch.id);
        storage.issueVerificationRecord(
          {
            verifyCode,
            docType: 'teacher_id',
            subjectId: tch.id,
            subjectCode: tch.teacherId,
            subjectName: tch.name,
            gender: tch.gender,
            classOrRole: `គ្រូបង្រៀន (${tch.subjects?.join(', ') || 'គរុកោសល្យ'})`,
            academicYear: '២០២៥-២០២៦',
            title: 'កាតសម្គាល់ខ្លួនគ្រូបង្រៀន (Staff ID Card)',
            extraInfo: `ស្ថានភាព៖ ${tch.status}`,
            issuedDate: tch.joinDate || today,
            issuedBy: 'រដ្ឋបាលវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
          },
          { silent: true }
        );
      });

      onRefresh?.();
    } finally {
      setTimeout(() => setSyncingDirectory(false), 350);
    }
  };

  const registryRecords = storage.getVerificationRecords();
  const filteredRegistry = useMemo(() => {
    const q = registrySearch.trim().toLowerCase();
    return registryRecords.filter((rec) => {
      if (registryFilterType !== 'all' && rec.docType !== registryFilterType) return false;
      if (registryFilterStatus !== 'all' && rec.status !== registryFilterStatus) return false;
      if (!q) return true;
      return (
        rec.verifyCode.toLowerCase().includes(q) ||
        rec.subjectName.toLowerCase().includes(q) ||
        (rec.latinName || '').toLowerCase().includes(q) ||
        rec.subjectCode.toLowerCase().includes(q) ||
        (rec.classOrRole || '').toLowerCase().includes(q) ||
        (rec.refNumber || '').toLowerCase().includes(q)
      );
    });
  }, [registryRecords, registryFilterType, registryFilterStatus, registrySearch]);

  const stats = useMemo(() => {
    const total = registryRecords.length;
    const valid = registryRecords.filter((r) => r.status === 'valid').length;
    const revoked = registryRecords.filter((r) => r.status === 'revoked').length;
    return { total, valid, revoked };
  }, [registryRecords]);

  const actorName = currentUser?.name || currentUser?.username || 'Admin';
  const canManageRegistry =
    !isPublicGate &&
    (currentUser?.role === 'admin' || currentUser?.role === 'director' || currentUser?.role === 'teacher');

  const renderDocIcon = (docType?: VerificationDocType) => {
    switch (docType) {
      case 'student_id':
      case 'teacher_id':
        return <IdCard className="w-5 h-5" />;
      case 'honor_certificate':
        return <Award className="w-5 h-5" />;
      default:
        return <FileBadge2 className="w-5 h-5" />;
    }
  };

  return (
    <div
      className={
        isPublicGate
          ? 'min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 py-6 sm:py-10 px-3 sm:px-6 font-khmer text-slate-800'
          : 'space-y-6 font-khmer'
      }
    >
      <div className={isPublicGate ? 'max-w-3xl mx-auto space-y-5' : 'space-y-6'}>
        {/* Official Verification Banner Header */}
        <div className="bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 text-white rounded-3xl p-5 sm:p-6 border border-amber-400/40 shadow-xl relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-full bg-white ring-2 ring-amber-400 p-0.5 flex items-center justify-center shrink-0 shadow-md overflow-hidden">
                <img
                  src={SCHOOL_LOGO_URL}
                  alt="STHS Logo"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
                  ប្រព័ន្ធផ្ទៀងផ្ទាត់ឯកសារផ្លូវការ · Official QR Verification
                </div>
                <h1 className="text-base sm:text-xl font-bold font-moul text-white leading-relaxed mt-0.5">
                  វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
                </h1>
                <p className="text-xs text-slate-300">
                  ផ្ទៀងផ្ទាត់ភាពត្រឹមត្រូវនៃកាតសិស្ស កាតគ្រូ លិខិតបញ្ជាក់ការសិក្សា និងប័ណ្ណសរសើរ
                </p>
              </div>
            </div>

            {isPublicGate && onExitPublic && (
              <button
                type="button"
                onClick={onExitPublic}
                className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>ចូលប្រើប្រព័ន្ធសាលា (Portal)</span>
              </button>
            )}
          </div>
        </div>

        {/* Search / Scanner Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              performVerification(queryInput);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="បញ្ចូលកូដផ្ទៀងផ្ទាត់ ឬ URL QR (ឧ. STHS-ID-STU-STU-1001, STHS-STUDY-...)"
                className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-900 font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="px-4 py-2.5 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>ផ្ទៀងផ្ទាត់ឥឡូវនេះ</span>
              </button>

              {!isCameraOpen ? (
                <button
                  type="button"
                  onClick={startCameraScan}
                  className="px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-amber-700" />
                  <span>ស្កេនកាមេរ៉ា</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>បិទកាមេរ៉ា</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUploadQr}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-slate-600" />
                <span>រូបភាព QR</span>
              </button>
            </div>
          </form>

          {scannerError && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2 font-medium">
              {scannerError}
            </div>
          )}

          {isCameraOpen && (
            <div className="rounded-2xl overflow-hidden bg-slate-950 border border-amber-400/40 relative max-w-md mx-auto">
              <video ref={videoRef} className="w-full h-64 object-cover" muted playsInline />
              <canvas ref={canvasRef} className="hidden" />
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-44 h-44 border-2 border-amber-400 rounded-2xl shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]" />
              </div>
              <div className="absolute bottom-2 inset-x-0 text-center text-[11px] font-bold text-amber-300">
                ដាក់ QR Code របស់កាតសិស្ស ឬវិញ្ញាបនបត្រចំប្រអប់
              </div>
            </div>
          )}
        </div>

        {/* Verification Result Card */}
        {lookup.status !== 'idle' && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
            {lookup.status === 'loading' && (
              <div className="p-10 text-center space-y-3">
                <Loader2 className="w-10 h-10 text-blue-900 animate-spin mx-auto" />
                <p className="text-sm font-bold text-slate-700">
                  កំពុងផ្ទៀងផ្ទាត់លេខកូដ <span className="font-mono">{lookup.queriedCode}</span> ...
                </p>
              </div>
            )}

            {lookup.status === 'valid' && lookup.record && (
              <div>
                <div className="bg-gradient-to-r from-emerald-700 to-teal-700 text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-7 h-7 text-amber-300" />
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                        OFFICIAL VERIFIED CREDENTIAL
                      </div>
                      <h2 className="text-base sm:text-lg font-bold font-moul mt-0.5">
                        ឯកសារត្រឹមត្រូវ និងមានសុពលភាពផ្លូវការ
                      </h2>
                    </div>
                  </div>
                  {lookup.signatureValid && (
                    <span className="px-3 py-1.5 bg-white/15 border border-white/30 rounded-xl text-[11px] font-bold flex items-center gap-1.5 self-start sm:self-center">
                      <UserCheck className="w-4 h-4 text-amber-300" />
                      <span>ហត្ថលេខាឌីជីថលត្រឹមត្រូវ (HMAC Verified)</span>
                    </span>
                  )}
                </div>

                <div className="p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                    <div className="flex items-center gap-2.5 text-blue-950">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center">
                        {renderDocIcon(lookup.record.docType)}
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 font-semibold">ប្រភេទឯកសារ</div>
                        <div className="text-sm font-bold">
                          {getDocTypeLabelKm(lookup.record.docType)}
                        </div>
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <div className="text-[11px] text-slate-500 font-semibold">លេខកូដផ្ទៀងផ្ទាត់</div>
                      <div className="font-mono text-xs sm:text-sm font-bold text-slate-900 bg-slate-100 px-3 py-1 rounded-lg inline-block mt-0.5">
                        {lookup.record.verifyCode}
                      </div>
                    </div>
                  </div>

                  {/* Strictly non-PII public verification metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                    <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-semibold">ឈ្មោះសាមីខ្លួន (Khmer / Latin)</div>
                      <div className="text-sm font-bold font-moul text-blue-950 mt-1">
                        {lookup.record.subjectName}
                      </div>
                      {lookup.record.latinName && (
                        <div className="text-xs font-semibold text-slate-600 uppercase mt-0.5">
                          {lookup.record.latinName}
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-semibold">អត្តលេខ / ភេទ</div>
                      <div className="text-sm font-bold text-slate-900 mt-1 font-mono">
                        {lookup.record.subjectCode || '—'}
                      </div>
                      {lookup.record.gender && (
                        <div className="text-xs text-slate-600 mt-0.5">ភេទ៖ {lookup.record.gender}</div>
                      )}
                    </div>

                    <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-semibold">ថ្នាក់រៀន ឬតួនាទី</div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        {lookup.record.classOrRole || '—'}
                      </div>
                    </div>

                    <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-semibold">ឆ្នាំសិក្សា / លេខយោង</div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        {lookup.record.academicYear || '២០២៥-២០២៦'}
                        {lookup.record.refNumber ? ` · លេខ ${lookup.record.refNumber}` : ''}
                      </div>
                    </div>

                    {lookup.record.extraInfo && (
                      <div className="sm:col-span-2 bg-emerald-50/70 rounded-2xl p-3.5 border border-emerald-200">
                        <div className="text-[11px] text-emerald-800 font-semibold">ព័ត៌មានបញ្ជាក់បន្ថែម</div>
                        <div className="text-xs sm:text-sm font-bold text-emerald-950 mt-0.5">
                          {lookup.record.extraInfo}
                        </div>
                      </div>
                    )}

                    <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-semibold">កាលបរិច្ឆេទចេញផ្សាយ</div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900 mt-1">
                        {lookup.record.issuedDate}
                      </div>
                    </div>

                    <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80">
                      <div className="text-[11px] text-slate-500 font-semibold">អាជ្ញាធរចេញផ្សាយ</div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900 mt-1">
                        {lookup.record.issuedBy}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {lookup.status === 'revoked' && (
              <div>
                <div className="bg-gradient-to-r from-rose-700 to-red-700 text-white p-5 sm:p-6 flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-7 h-7 text-amber-200" />
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-rose-100">
                      REVOKED / INACTIVE CREDENTIAL
                    </div>
                    <h2 className="text-base sm:text-lg font-bold font-moul mt-0.5">
                      ឯកសារនេះត្រូវបានដកហូត ឬលែងមានសុពលភាព
                    </h2>
                  </div>
                </div>
                {lookup.record && (
                  <div className="p-5 sm:p-6 space-y-2 text-xs text-slate-700">
                    <p>
                      លេខកូដ៖ <strong className="font-mono">{lookup.record.verifyCode}</strong> ·
                      ឈ្មោះ៖ <strong>{lookup.record.subjectName}</strong>
                    </p>
                    <p className="text-rose-700 font-semibold">
                      {lookup.record.revokedAt
                        ? `ត្រូវបានដកហូតនៅថ្ងៃ ${lookup.record.revokedAt.split('T')[0]}`
                        : 'ស្ថានភាពឯកសារ ឬបុគ្គលនេះត្រូវបានផ្អាក ឬបញ្ចប់ក្នុងប្រព័ន្ធសាលា។'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {lookup.status === 'not_found' && (
              <div className="p-6 sm:p-8 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-7 h-7" />
                </div>
                <h2 className="text-base font-bold font-moul text-rose-800">
                  រកមិនឃើញលេខកូដឯកសារនេះក្នុងប្រព័ន្ធទេ
                </h2>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  លេខកូដ <span className="font-mono font-bold text-slate-900">{lookup.queriedCode}</span>{' '}
                  មិនទាន់ត្រូវបានចុះបញ្ជី ឬអាចមានការកែប្រែ។ សូមទាក់ទងការិយាល័យរដ្ឋបាល វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់ ដើម្បីបញ្ជាក់ផ្ទាល់។
                </p>
              </div>
            )}
          </div>
        )}

        {/* Staff Registry Management Table (Authenticated Staff Only) */}
        {canManageRegistry && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/70">
              <div>
                <h3 className="text-sm sm:text-base font-bold font-moul text-slate-900 flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-blue-900" />
                  <span>បញ្ជីឯកសារចុះបញ្ជី QR ផ្លូវការ ({stats.total})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  មានសុពលភាព៖ <strong className="text-emerald-700">{stats.valid}</strong> · ត្រូវបានដកហូត៖{' '}
                  <strong className="text-rose-700">{stats.revoked}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncAllIdCards}
                  disabled={syncingDirectory}
                  className="px-3 py-2 bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-amber-300 ${syncingDirectory ? 'animate-spin' : ''}`} />
                  <span>ចុះបញ្ជីកាតសិស្ស & គ្រូទាំងអស់ ({students.length + teachers.length})</span>
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={registrySearch}
                  onChange={(e) => setRegistrySearch(e.target.value)}
                  placeholder="ស្វែងរកតាមឈ្មោះ លេខកូដ QR ឬលេខយោង..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <select
                value={registryFilterType}
                onChange={(e) => setRegistryFilterType(e.target.value as VerificationDocType | 'all')}
                className="text-xs bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-semibold"
              >
                <option value="all">គ្រប់ប្រភេទឯកសារ</option>
                <option value="student_id">កាតសិស្ស</option>
                <option value="teacher_id">កាតគ្រូបង្រៀន</option>
                <option value="study_certificate">លិខិតបញ្ជាក់ការសិក្សា</option>
                <option value="transfer_certificate">លិខិតផ្ទេរការសិក្សា</option>
                <option value="honor_certificate">ប័ណ្ណសរសើរ</option>
              </select>

              <select
                value={registryFilterStatus}
                onChange={(e) => setRegistryFilterStatus(e.target.value as 'all' | 'valid' | 'revoked')}
                className="text-xs bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-semibold"
              >
                <option value="all">គ្រប់ស្ថានភាព</option>
                <option value="valid">មានសុពលភាព</option>
                <option value="revoked">ដកហូត</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/80 text-slate-700 border-b border-slate-200">
                    <th className="py-2.5 px-3 font-bold">លេខកូដ QR</th>
                    <th className="py-2.5 px-3 font-bold">ប្រភេទឯកសារ</th>
                    <th className="py-2.5 px-3 font-bold">សាមីខ្លួន / ថ្នាក់</th>
                    <th className="py-2.5 px-3 font-bold">ថ្ងៃចេញផ្សាយ</th>
                    <th className="py-2.5 px-3 font-bold">ស្ថានភាព</th>
                    <th className="py-2.5 px-3 font-bold text-right">សកម្មភាព</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRegistry.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-950 whitespace-nowrap">
                        {rec.verifyCode}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">{getDocTypeLabelKm(rec.docType)}</div>
                        {rec.refNumber && (
                          <div className="text-[10px] text-slate-500">លេខ {rec.refNumber}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{rec.subjectName}</div>
                        <div className="text-[10px] text-slate-500">
                          {rec.subjectCode} · {rec.classOrRole || '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">{rec.issuedDate}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {rec.status === 'valid' ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                            មានសុពលភាព
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                            ដកហូត
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => performVerification(rec.verifyCode)}
                          className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold text-[11px] cursor-pointer"
                        >
                          មើល
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyVerifyLink(rec.verifyCode)}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedCode === rec.verifyCode ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>បានចម្លង</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Link</span>
                            </>
                          )}
                        </button>
                        {rec.status === 'valid' ? (
                          <button
                            type="button"
                            onClick={() => {
                              storage.revokeVerificationRecord(rec.verifyCode, actorName);
                              onRefresh?.();
                              if (lookup.queriedCode === rec.verifyCode) {
                                performVerification(rec.verifyCode);
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Ban className="w-3 h-3" />
                            <span>ដកហូត</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              storage.restoreVerificationRecord(rec.verifyCode, actorName);
                              onRefresh?.();
                              if (lookup.queriedCode === rec.verifyCode) {
                                performVerification(rec.verifyCode);
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>ស្ដារវិញ</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            storage.deleteVerificationRecord(rec.id, actorName);
                            onRefresh?.();
                          }}
                          title="លុបកំណត់ត្រា"
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer align-middle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredRegistry.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                        មិនទាន់មានកំណត់ត្រា QR ផ្ទៀងផ្ទាត់នៅឡើយទេ។ សូមបើកកាតសិស្ស លិខិតបញ្ជាក់ ឬប័ណ្ណសរសើរ ឬចុច «ចុះបញ្ជីកាតសិស្ស & គ្រូទាំងអស់»។
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
