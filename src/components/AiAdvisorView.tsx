import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Send,
  Copy,
  Check,
  AlertCircle,
  Lock,
  MessageSquareText,
  FileText,
  RefreshCw,
  Bot,
  Mic,
  Square,
  Upload,
  BrainCircuit,
  Plus,
  Trash2,
  Megaphone,
  FileCheck2,
  Palette,
  TrendingUp,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import { sendTelegramAlert } from '../services/telegram.ts';
import { User } from '../types/index.ts';
import { NavTab } from './Sidebar.tsx';
import { getTodayLocalStr } from '../utils/calculations.ts';
import { buildSchoolAiContext } from '../utils/schoolAiContext.ts';
import { SchoolAiChatPanel } from './SchoolAiChatPanel.tsx';
import { EssayRubricGraderPanel } from './EssayRubricGraderPanel.tsx';
import { PosterStudioPanel } from './PosterStudioPanel.tsx';
import { TrendAnalyticsPanel } from './TrendAnalyticsPanel.tsx';
import { AiFormattedText, cleanMarkdownSymbols } from './AiFormattedText.tsx';

interface AiAdvisorViewProps {
  currentUser: User;
  onRequireServerAuth?: () => void;
  onNavigate?: (tab: NavTab) => void;
}

type PromptCategoryId =
  | 'general'
  | 'deep_analysis'
  | 'teachers_schedule'
  | 'students_attendance'
  | 'exams_bank'
  | 'holidays_notices'
  | 'library_clubs'
  | 'world_news';

interface PromptCategory {
  id: PromptCategoryId;
  label: string;
  focus: string;
  staffPrompts: string[];
  portalPrompts: string[];
}

const PROMPT_CATEGORIES: PromptCategory[] = [
  {
    id: 'general',
    label: 'ទូទៅ & ថ្នាក់រៀន',
    focus: 'general',
    staffPrompts: [
      'សង្ខេបព័ត៌មានទូទៅរបស់វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់ និងស្ថិតិឆ្នាំសិក្សាបច្ចុប្បន្ន',
      'តើសាលាមានថ្នាក់រៀនអ្វីខ្លះ បន្ទប់លេខប៉ុន្មាន និងគ្រូបន្ទុកថ្នាក់ឈ្មោះអ្វីខ្លះ?',
      'ជួយណែនាំរបៀបបញ្ចូលពិន្ទុប្រឡង ឬបង្កើតតេស្តអនឡាញ ព្រមទាំងបើកផ្ទាំងនោះឱ្យខ្ញុំ',
    ],
    portalPrompts: [
      'សង្ខេបព័ត៌មានទូទៅរបស់វិទ្យាល័យ និងឆ្នាំសិក្សាបច្ចុប្បន្ន',
      'តើសាលាមានថ្នាក់រៀនណាខ្លះ និងគ្រូបន្ទុកថ្នាក់ឈ្មោះអ្វីខ្លះ?',
      'តើត្រូវចូលធនាគារវិញ្ញាសា ឬដាក់សំណើសុំច្បាប់តាមវិធីណា? សូមបើកផ្ទាំងនោះឱ្យខ្ញុំ',
    ],
  },
  {
    id: 'deep_analysis',
    label: 'វិភាគស៊ីជម្រៅ & គណិត/STEM',
    focus: 'deep_analysis',
    staffPrompts: [
      'វិភាគស៊ីជម្រៅគ្រប់ថ្នាក់៖ រកចំណុចខ្លាំង-ខ្សោយនៃពិន្ទុប្រឡង អវត្តមាន និងស្នើផែនការកែលម្អឆមាស',
      'ត្រួតពិនិត្យសំណើសុំច្បាប់ដែលកំពុងរង់ចាំ ហើយរៀបចំសំណើសម្រេច និងលិខិតរដ្ឋបាលសាលា',
      'ដោះស្រាយលំហាត់គណិតវិទ្យាបាក់ឌុប៖ គណនាអាំងតេក្រាល និងសមីការឌីផេរ៉ង់ស្យែលជាជំហានៗ',
    ],
    portalPrompts: [
      'ពន្យល់លំហាត់គណិតវិទ្យា រូបវិទ្យា ឬគីមីវិទ្យាថ្នាក់ទី១២ ជាជំហានៗឱ្យងាយយល់',
      'វិភាគពិន្ទុប្រឡង និងវត្តមានរបស់ខ្ញុំ ព្រមទាំងរៀបចំយុទ្ធសាស្ត្ររៀនត្រៀមប្រឡងបាក់ឌុប',
      'ជួយកែសម្រួល និងពង្រឹងគម្រោងតែងសេចក្ដីភាសាខ្មែរសម្រាប់ប្រឡងឌីប្លូម/បាក់ឌុប',
    ],
  },
  {
    id: 'teachers_schedule',
    label: 'គ្រូ & កាលវិភាគ',
    focus: 'timetable',
    staffPrompts: [
      'បង្ហាញបញ្ជីលោកគ្រូ អ្នកគ្រូ និងមុខវិជ្ជាដែលបង្រៀនទាំងអស់',
      'សង្ខេបកាលវិភាគសិក្សាប្រចាំសប្ដាហ៍តាមថ្នាក់នីមួយៗ',
      'តើស្ថានភាពវត្តមានគ្រូបង្រៀន និងការជំនួសម៉ោងបច្ចុប្បន្នមានដូចម្ដេច?',
    ],
    portalPrompts: [
      'បង្ហាញបញ្ជីលោកគ្រូ អ្នកគ្រូ និងមុខវិជ្ជាដែលបង្រៀននៅសាលា',
      'សង្ខេបកាលវិភាគសិក្សាប្រចាំសប្ដាហ៍របស់ថ្នាក់រៀន',
      'តើសាលាបង្រៀនមុខវិជ្ជាអ្វីខ្លះ និងប៉ុន្មានម៉ោងក្នុងមួយសប្ដាហ៍?',
    ],
  },
  {
    id: 'students_attendance',
    label: 'សិស្ស & វត្តមាន',
    focus: 'attendance',
    staffPrompts: [
      'វិភាគស្ថានភាពវត្តមានសិស្ស ខ្លោងទ្វារ QR និងសិស្សដែលអវត្តមានឥតច្បាប់ច្រើន',
      'តើមានសំណើសុំច្បាប់អនឡាញណាខ្លះដែលកំពុងរង់ចាំការអនុម័ត?',
      'សង្ខេបកំណត់ត្រាវិន័យ និងការលើកទឹកចិត្តសិស្សប្រចាំសាលា',
    ],
    portalPrompts: [
      'តើស្ថានភាពវត្តមាន និងលទ្ធផលសិក្សារបស់ខ្ញុំបច្ចុប្បន្នយ៉ាងណាដែរ?',
      'តើត្រូវធ្វើដូចម្ដេចដើម្បីដាក់ពាក្យសុំច្បាប់ឈប់សម្រាកអនឡាញ?',
      'តើការស្កេនកាត QR នៅខ្លោងទ្វារសាលាដំណើរការដូចម្ដេច?',
    ],
  },
  {
    id: 'exams_bank',
    label: 'ពិន្ទុ ប្រឡង & វិញ្ញាសា',
    focus: 'exams',
    staffPrompts: [
      'ប្រៀបធៀបលទ្ធផលពិន្ទុប្រឡងតាមថ្នាក់ និងសិស្សពូកែប្រចាំសម័យប្រឡងចុងក្រោយ',
      'បង្ហាញបញ្ជីវិញ្ញាសាក្នុងធនាគារវិញ្ញាសា តេស្តអនឡាញ និងការរៀបចំបន្ទប់ប្រឡង',
      'តើមានសំណើតវ៉ាពិន្ទុ និងកិច្ចប្រជុំអាណាព្យាបាលណាខ្លះ?',
    ],
    portalPrompts: [
      'បង្ហាញបញ្ជីវិញ្ញាសាត្រៀមបាក់ឌុប ឌីប្លូម និងតេស្តអនឡាញដែលមាននៅក្នុងសាលា',
      'តើកាលបរិច្ឆេទប្រឡងប្រចាំខែ និងប្រឡងឆមាសមានអ្វីខ្លះ?',
      'តើវិញ្ញាសាគណិតវិទ្យា ឬរូបវិទ្យាមានអ្វីខ្លះសម្រាប់ហាត់ធ្វើ?',
    ],
  },
  {
    id: 'holidays_notices',
    label: 'ឈប់សម្រាក & ប្រកាស',
    focus: 'notices',
    staffPrompts: [
      'តើសាលាមានថ្ងៃឈប់សម្រាកបុណ្យជាតិ និងថ្ងៃឈប់សម្រាកប្រចាំឆ្នាំថ្ងៃណាខ្លះ?',
      'ជួយព្រាងសេចក្ដីប្រកាសអំពីកាលវិភាគប្រឡងប្រចាំខែដើម្បីបង្ហោះលើក្ដារប្រកាស',
      'ជួយព្រាងសារ Telegram សម្រាប់ជូនដំណឹងអាណាព្យាបាលអំពីការតាមដានវត្តមានសិស្ស',
    ],
    portalPrompts: [
      'តើសាលាមានថ្ងៃឈប់សម្រាកថ្ងៃណាខ្លះក្នុងឆ្នាំសិក្សានេះ?',
      'តើមានសេចក្ដីជូនដំណឹងថ្មីៗអ្វីខ្លះនៅលើក្ដារប្រកាសសាលា?',
      'តើមានជំនួបអាណាព្យាបាល និងសកម្មភាពសំខាន់អ្វីខ្លះ?',
    ],
  },
  {
    id: 'library_clubs',
    label: 'បណ្ណាល័យ ក្លឹប & អាហារូបករណ៍',
    focus: 'programs',
    staffPrompts: [
      'បង្ហាញបញ្ជីសៀវភៅក្នុងបណ្ណាល័យ និងស្ថានភាពសៀវភៅដែលកំពុងខ្ចីឬហួសកំណត់',
      'តើសាលាមានក្លឹបសិក្សា STEM សិស្សពូកែ និងស្នាដៃមេដាយអ្វីខ្លះ?',
      'សង្ខេបកម្មវិធីអាហារូបករណ៍ និងជំនួយសិក្សារបស់សិស្ស',
    ],
    portalPrompts: [
      'តើបណ្ណាល័យសាលាមានសៀវភៅអ្វីខ្លះ និងនៅសល់ប៉ុន្មានក្បាល?',
      'តើសាលាមានក្លឹបសិក្សា និងសកម្មភាពក្រៅម៉ោងអ្វីខ្លះ?',
      'តើសាលាមានកម្មវិធីអាហារូបករណ៍ និងស្នាដៃសិស្សពូកែអ្វីខ្លះ?',
    ],
  },
  {
    id: 'world_news',
    label: 'ព័ត៌មានពិភពលោក & ថ្មីៗ',
    focus: 'world_news',
    staffPrompts: [
      'សង្ខេបព័ត៌មានសំខាន់ៗជុំវិញពិភពលោក និងវិស័យអប់រំថ្ងៃនេះ',
      'តើបច្ចេកវិទ្យា AI និងវិទ្យាសាស្ត្រក្នុងពិភពលោកមានអ្វីថ្មីៗគួរដឹង?',
      'ព័ត៌មានថ្មីៗអំពីការប្រកាសរបស់ក្រសួងអប់រំ និងអាកាសធាតុនៅកម្ពុជាថ្ងៃនេះ',
    ],
    portalPrompts: [
      'សង្ខេបព័ត៌មានសំខាន់ៗជុំវិញពិភពលោកថ្ងៃនេះជាភាសាខ្មែរ',
      'តើវិទ្យាសាស្ត្រ និងបច្ចេកវិទ្យាក្នុងពិភពលោកមានការវិវឌ្ឍអ្វីថ្មីៗខ្លះ?',
      'ព័ត៌មានថ្មីៗអំពីអាកាសធាតុ និងការអប់រំនៅប្រទេសកម្ពុជាថ្ងៃនេះ',
    ],
  },
];

export const AiAdvisorView: React.FC<AiAdvisorViewProps> = ({
  currentUser,
  onRequireServerAuth,
  onNavigate,
}) => {
  const isStaff = !['student', 'parent'].includes(currentUser.role);
  const [subTab, setSubTab] = useState<
    'qa' | 'trend_analytics' | 'remarks' | 'rubric_grader' | 'poster_studio' | 'meeting_memory'
  >('qa');
  const [activeCategory, setActiveCategory] = useState<PromptCategoryId>('general');
  const [promptTrigger, setPromptTrigger] = useState<{
    id: number;
    prompt: string;
    focus?: string;
  } | null>(null);

  // Remark Generator state (staff only)
  const allClasses = storage.getClasses();
  const scopedClassIds = storage.getScopedClassIds(currentUser);
  const classes = useMemo(
    () => (scopedClassIds ? allClasses.filter((c) => scopedClassIds.includes(c.id)) : allClasses),
    [allClasses, scopedClassIds]
  );
  const allStudents = storage.getStudents();

  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '');
  const classStudents = useMemo(
    () => allStudents.filter((s) => !selectedClassId || s.classId === selectedClassId),
    [allStudents, selectedClassId]
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(classStudents[0]?.id || '');
  const [remarkTone, setRemarkTone] = useState<'formal_report' | 'parent_telegram' | 'encouragement'>(
    'formal_report'
  );
  const [generatedRemark, setGeneratedRemark] = useState('');
  const [remarkLoading, setRemarkLoading] = useState(false);
  const [remarkError, setRemarkError] = useState('');
  const [telegramStatus, setTelegramStatus] = useState('');
  const [copiedRemark, setCopiedRemark] = useState(false);

  // Audio Meeting Transcription & Cloud AI Memory state (staff only)
  const [meetingTitle, setMeetingTitle] = useState('កិច្ចប្រជុំគណៈគ្រប់គ្រង និងលោកគ្រូអ្នកគ្រូ');
  const [isRecordingMeeting, setIsRecordingMeeting] = useState(false);
  const [meetingLoading, setMeetingLoading] = useState(false);
  const [meetingError, setMeetingError] = useState('');
  const [meetingNoticeMsg, setMeetingNoticeMsg] = useState('');
  const [meetingResult, setMeetingResult] = useState<{
    transcript: string;
    summaryKm: string;
    keyDecisions: string[];
    actionItems: string[];
    noticeDraft: string;
  } | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const meetingAudioInputRef = React.useRef<HTMLInputElement | null>(null);

  const [policies, setPolicies] = useState<
    Array<{ id: string; title: string; content: string; updatedBy?: string; updatedAt?: string }>
  >([]);
  const [knowledgeDocs, setKnowledgeDocs] = useState<
    Array<{
      id: string;
      title: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      charCount: number;
      preview: string;
      visibility: 'all' | 'staff';
      uploadedBy?: string;
      uploadedAt?: string;
    }>
  >([]);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocVisibility, setNewDocVisibility] = useState<'all' | 'staff'>('all');
  const [docUploading, setDocUploading] = useState(false);
  const knowledgeDocInputRef = React.useRef<HTMLInputElement | null>(null);
  const [newPolicyTitle, setNewPolicyTitle] = useState('');
  const [newPolicyContent, setNewPolicyContent] = useState('');
  const [policySaving, setPolicySaving] = useState(false);
  const [policyStatus, setPolicyStatus] = useState('');

  const hasServerAuth = storage.hasServerAuth();

  React.useEffect(() => {
    if (!hasServerAuth) return;
    fetch('/api/ai/memory', { headers: storage.getAuthHeaders(false) })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.ok) {
          if (Array.isArray(data.policies)) setPolicies(data.policies);
          if (Array.isArray(data.documents)) setKnowledgeDocs(data.documents);
        }
      })
      .catch(() => {});
  }, [hasServerAuth]);

  const knowledgePreview = useMemo(() => buildSchoolAiContext('', currentUser), [currentUser]);
  const stats = knowledgePreview.stats;

  const selectedCategoryObj = useMemo(
    () => PROMPT_CATEGORIES.find((c) => c.id === activeCategory) || PROMPT_CATEGORIES[0],
    [activeCategory]
  );

  const submitMeetingAudioBlob = async (blob: Blob, mimeType: string) => {
    setMeetingError('');
    setMeetingNoticeMsg('');
    if (!storage.hasServerAuth()) {
      setMeetingError('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន');
      onRequireServerAuth?.();
      return;
    }
    if (blob.size > 4_500_000) {
      setMeetingError('ឯកសារសំឡេងធំពេក (សូមប្រើសំឡេងតូចជាង 4.5MB)');
      return;
    }
    setMeetingLoading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('មិនអាចអានទិន្នន័យសំឡេងបានទេ'));
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.readAsDataURL(blob);
      });
      const res = await fetch('/api/ai/transcribe-meeting', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          audioBase64: base64,
          mimeType,
          meetingTitle,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        setMeetingError(data?.error || 'សូមចូលគណនីឡើងវិញ');
        onRequireServerAuth?.();
        return;
      }
      if (!res.ok || !data?.ok) {
        setMeetingError(data?.error || `កំហុសពី AI Server (${res.status})`);
        return;
      }
      setMeetingResult({
        transcript: data.transcript || '',
        summaryKm: data.summaryKm || '',
        keyDecisions: Array.isArray(data.keyDecisions) ? data.keyDecisions : [],
        actionItems: Array.isArray(data.actionItems) ? data.actionItems : [],
        noticeDraft: data.noticeDraft || '',
      });
    } catch (err: any) {
      setMeetingError(err?.message || 'មិនអាចបំប្លែងសំឡេងប្រជុំបានទេ');
    } finally {
      setMeetingLoading(false);
    }
  };

  const toggleMeetingRecording = async () => {
    setMeetingError('');
    if (isRecordingMeeting) {
      try {
        mediaRecorderRef.current?.stop();
      } catch {
        // ignore
      }
      setIsRecordingMeeting(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const mime = rec.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mime });
        if (blob.size > 0) {
          submitMeetingAudioBlob(blob, mime);
        }
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setIsRecordingMeeting(true);
    } catch {
      setMeetingError('មិនអាចបើក Microphone សម្រាប់ថតសំឡេងប្រជុំបានទេ');
    }
  };

  const saveSchoolPolicies = async (
    nextPolicies: Array<{ id: string; title: string; content: string; updatedBy?: string; updatedAt?: string }>
  ) => {
    if (!storage.hasServerAuth()) {
      onRequireServerAuth?.();
      return;
    }
    setPolicySaving(true);
    setPolicyStatus('');
    try {
      const res = await fetch('/api/ai/memory', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({ policies: nextPolicies }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setPolicies(data.policies || nextPolicies);
        setPolicyStatus('បានរក្សាទុកចំណេះដឹងសាលាចូល Cloud AI Memory រួចរាល់');
      } else {
        setPolicyStatus(data?.error || 'មិនអាចរក្សាទុកបានទេ');
      }
    } catch {
      setPolicyStatus('មិនអាចភ្ជាប់ទៅកាន់ Server បានទេ');
    } finally {
      setPolicySaving(false);
    }
  };

  const handleUploadKnowledgeDoc = async (file: File) => {
    if (!storage.hasServerAuth()) {
      onRequireServerAuth?.();
      return;
    }
    setPolicyStatus('');
    const lowerName = file.name.toLowerCase();
    const mime = (file.type || '').toLowerCase().split(';')[0];
    const isTextDoc =
      mime.startsWith('text/') ||
      mime === 'application/json' ||
      /\.(txt|csv|md|json)$/i.test(lowerName);

    if (file.size > 4_500_000) {
      setPolicyStatus('ឯកសារមានទំហំធំជាង 4.5MB (សូមបង្រួមទំហំមុនផ្ទុកឡើង)');
      return;
    }

    setDocUploading(true);
    try {
      let bodyPayload: Record<string, any> = {
        title: newDocTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        mimeType: mime || (isTextDoc ? 'text/plain' : 'application/pdf'),
        visibility: newDocVisibility,
      };
      if (isTextDoc) {
        bodyPayload.textContent = (await file.text()).slice(0, 32000);
      } else {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('មិនអាចអានឯកសារបានទេ'));
          reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.readAsDataURL(file);
        });
        bodyPayload.data = base64;
      }

      const res = await fetch('/api/ai/knowledge-upload', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        onRequireServerAuth?.();
        setPolicyStatus(data?.error || 'សូមចូលគណនីឡើងវិញ');
        return;
      }
      if (!res.ok || !data?.ok || !data?.document) {
        setPolicyStatus(data?.error || 'មិនអាចបញ្ចូលឯកសារបានទេ');
        return;
      }
      setKnowledgeDocs((prev) => [data.document, ...prev]);
      setNewDocTitle('');
      setPolicyStatus(`បានបញ្ចូល និងដកស្រង់ខ្លឹមសារ "${data.document.title}" រួចរាល់`);
    } catch (err: any) {
      setPolicyStatus(err?.message || 'មិនអាចភ្ជាប់ទៅកាន់ Server បានទេ');
    } finally {
      setDocUploading(false);
    }
  };

  const handleDeleteKnowledgeDoc = async (docId: string) => {
    if (!storage.hasServerAuth()) {
      onRequireServerAuth?.();
      return;
    }
    try {
      const res = await fetch(`/api/ai/knowledge-documents/${encodeURIComponent(docId)}`, {
        method: 'DELETE',
        headers: storage.getAuthHeaders(false),
      });
      if (res.ok) {
        setKnowledgeDocs((prev) => prev.filter((d) => d.id !== docId));
        setPolicyStatus('បានលុបឯកសារចេញពីចំណេះដឹង AI រួចរាល់');
      }
    } catch {
      setPolicyStatus('មិនអាចលុបឯកសារបានទេ');
    }
  };

  const generateRemark = async () => {
    setRemarkError('');
    setTelegramStatus('');
    const targetStu =
      allStudents.find((s) => s.id === selectedStudentId) || classStudents[0];
    if (!targetStu) {
      setRemarkError('សូមជ្រើសរើសសិស្សជាមុនសិន');
      return;
    }

    if (!storage.hasServerAuth()) {
      setRemarkError('តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន');
      onRequireServerAuth?.();
      return;
    }

    setRemarkLoading(true);
    try {
      const db = storage.getDatabase();
      const cls = db.classes.find((c) => c.id === targetStu.classId);
      const stuAtt = (db.attendanceRecords || []).filter((r) => r.studentId === targetStu.id);
      const stuExams = (db.examResults || []).filter((r) => r.studentId === targetStu.id);
      const stuBeh = (db.behaviorRecords || []).filter((r) => r.studentId === targetStu.id);

      const res = await fetch('/api/ai/remark', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          studentName: targetStu.khmerName,
          className: cls?.name || '',
          academicTerm: storage.getCurrentAcademicYear()?.name || '២០២៥-២០២៦',
          tone: remarkTone,
          attendanceSummary: {
            present: stuAtt.filter((a) => a.status === 'present').length,
            absentPermission: stuAtt.filter((a) => a.status === 'absent_permission').length,
            absentNoPermission: stuAtt.filter((a) => a.status === 'absent_no_permission').length,
            late: stuAtt.filter((a) => a.status === 'late').length,
          },
          examSummary: stuExams.slice(0, 3).map((e) => ({
            average: e.average,
            rank: e.rank,
            grade: e.gradeLetter,
          })),
          behaviorSummary: {
            meritCount: stuBeh.filter((b) => b.type === 'merit').length,
            disciplineCount: stuBeh.filter((b) => b.type === 'discipline').length,
          },
        }),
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
        setRemarkError(data?.error || 'សូមចូលគណនីឡើងវិញ');
        onRequireServerAuth?.();
        return;
      }
      if (!data) {
        setRemarkError(
          res.ok
            ? 'Server កំពុងចាប់ផ្ដើមឡើងវិញ ឬមិនបានឆ្លើយតបជា JSON (HTTP 200)។ សូម Reload ទំព័រ រួចសាកល្បងម្ដងទៀត!'
            : `កំហុសពី AI Server (${res.status})`
        );
        return;
      }
      if (!res.ok || !data?.ok || !data?.remark) {
        setRemarkError(data?.error || `កំហុសពី AI Server (${res.status})`);
        return;
      }
      setGeneratedRemark(cleanMarkdownSymbols(data.remark));
    } catch (err: any) {
      setRemarkError(err?.message || 'មិនអាចភ្ជាប់ទៅ AI Server បានទេ');
    } finally {
      setRemarkLoading(false);
    }
  };

  const handleSendRemarkTelegram = async () => {
    if (!generatedRemark.trim()) return;
    const stu = allStudents.find((s) => s.id === selectedStudentId);
    const result = await sendTelegramAlert(
      `📝 [មតិយោបល់សិស្ស: ${stu?.khmerName || ''}]\n\n${generatedRemark}`
    );
    setTelegramStatus(
      result.ok
        ? 'បានផ្ញើទៅកាន់ Telegram ដោយជោគជ័យ'
        : result.description || 'មិនអាចផ្ញើទៅ Telegram បានទេ'
    );
  };

  const activePrompts = isStaff
    ? selectedCategoryObj.staffPrompts
    : selectedCategoryObj.portalPrompts;

  return (
    <div className="space-y-4 font-khmer">
      {/* Header & Workspace Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-950 text-amber-400 flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-moul text-base sm:text-lg text-slate-900">
                ជំនួយការ AI ប្រចាំវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                សួរជាអក្សរ សំឡេងខ្មែរ ភ្ជាប់រូបភាពលំហាត់/លិខិត ឬឱ្យ AI ជួយព្រាងប្រកាសនិងសារ Telegram បានគ្រប់ពេល
              </p>
            </div>
          </div>

          {isStaff && (
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start lg:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setSubTab('qa')}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  subTab === 'qa'
                    ? 'bg-blue-950 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                <span>សួរ-ឆ្លើយ AI</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('trend_analytics')}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  subTab === 'trend_analytics'
                    ? 'bg-blue-950 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>និន្នាការ & ព្យាករណ៍</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('remarks')}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  subTab === 'remarks'
                    ? 'bg-blue-950 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>មតិយោបល់សិស្ស</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('rubric_grader')}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  subTab === 'rubric_grader'
                    ? 'bg-blue-950 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>កែសំណេរ & ស្កេន AI</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('poster_studio')}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  subTab === 'poster_studio'
                    ? 'bg-blue-950 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>រចនាផ្ទាំងផ្សព្វផ្សាយ</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('meeting_memory')}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  subTab === 'meeting_memory'
                    ? 'bg-blue-950 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>កត់ត្រាប្រជុំ & ចងចាំសាលា</span>
              </button>
            </div>
          )}
        </div>

        {/* Clean Unboxed Live School Knowledge Index */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
          <span className="font-khmer font-bold text-slate-800">ទិន្នន័យសាលាដែល AI កំពុងភ្ជាប់៖</span>
          <span>ថ្នាក់ {stats.totalClasses}</span>
          <span aria-hidden="true">·</span>
          <span>គ្រូ {stats.totalTeachers}</span>
          <span aria-hidden="true">·</span>
          <span>សិស្សសកម្ម {stats.activeStudents}</span>
          <span aria-hidden="true">·</span>
          <span>មុខវិជ្ជា {stats.totalSubjects}</span>
          <span aria-hidden="true">·</span>
          <span>កាលវិភាគ {stats.totalTimetableSlots}</span>
          <span aria-hidden="true">·</span>
          <span>ថ្ងៃឈប់សម្រាក {stats.totalHolidays}</span>
          <span aria-hidden="true">·</span>
          <span>បណ្ណាល័យ {stats.totalLibraryBooks}</span>
          <span aria-hidden="true">·</span>
          <span>ក្លឹប {stats.totalClubs}</span>
          <span aria-hidden="true">·</span>
          <span>វិញ្ញាសា/តេស្ត {stats.totalExamPapers + stats.totalQuizzes}</span>
          <span aria-hidden="true">·</span>
          <span>ឯកសារ AI {knowledgeDocs.length}</span>
        </div>
      </div>

      {/* Server Auth Guard Notice */}
      {!hasServerAuth && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server៖</strong>{' '}
              ដើម្បីសួរជំនួយការ AI ប្រចាំសាលា សូមផ្ទៀងផ្ទាត់គណនីជាមុនសិន។
            </div>
          </div>
          {onRequireServerAuth && (
            <button
              type="button"
              onClick={onRequireServerAuth}
              className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              ផ្ទៀងផ្ទាត់ឥឡូវនេះ
            </button>
          )}
        </div>
      )}

      {subTab === 'qa' || !isStaff ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Panel: Topic Explorer & Ready-to-Ask Questions */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900">ប្រធានបទសួររហ័សគ្រប់ផ្នែក</h2>
              <span className="text-[11px] text-slate-500">ចុចដើម្បីសួរភ្លាមៗ</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {PROMPT_CATEGORIES.map((cat) => {
                const isSelected = cat.id === activeCategory;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`px-2.5 py-2 rounded-xl text-[11px] font-bold text-left transition-colors cursor-pointer whitespace-nowrap truncate ${
                      isSelected
                        ? 'bg-blue-950 text-white'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              {activePrompts.map((promptItem, idx) => (
                <button
                  key={`${activeCategory}-${idx}`}
                  type="button"
                  onClick={() =>
                    setPromptTrigger({
                      id: Date.now() + idx,
                      prompt: promptItem,
                      focus: selectedCategoryObj.focus,
                    })
                  }
                  className="w-full text-left px-3 py-2.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl text-xs font-medium text-slate-800 transition-colors cursor-pointer leading-relaxed"
                >
                  {promptItem}
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
              គន្លឹះ៖ លោកអ្នកអាចភ្ជាប់ PDF/រូបភាព/CSV/សំឡេង បើកមុខងារ «គិតស៊ីជម្រៅ» ឬ «សំឡេងផ្ទាល់» និងបញ្ជាឱ្យ AI រៀបចំប្រកាស លិខិតផ្លូវការ ឬអនុម័តច្បាប់។
            </div>
          </div>

          {/* Right Panel: Reusable Multi-Turn School AI Chat */}
          <div className="lg:col-span-8">
            <SchoolAiChatPanel
              currentUser={currentUser}
              variant="full"
              selectedFocus={selectedCategoryObj.focus}
              externalPromptTrigger={promptTrigger}
              onRequireServerAuth={onRequireServerAuth}
              onNavigate={onNavigate}
            />
          </div>
        </div>
      ) : subTab === 'trend_analytics' ? (
        <TrendAnalyticsPanel currentUser={currentUser} onRequireServerAuth={onRequireServerAuth} />
      ) : subTab === 'remarks' ? (
        /* Tab 2: AI Student Remark Generator (Staff Only) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">ជ្រើសរើសសិស្ស និងទម្រង់មតិយោបល់</h2>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ថ្នាក់រៀន</label>
              <select
                value={selectedClassId}
                onChange={(e) => {
                  const nextCls = e.target.value;
                  setSelectedClassId(nextCls);
                  const nextFirst = allStudents.find((s) => s.classId === nextCls);
                  if (nextFirst) setSelectedStudentId(nextFirst.id);
                }}
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ឈ្មោះសិស្ស</label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
              >
                {classStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.studentId} — {s.khmerName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ប្រភេទខ្លឹមសារ</label>
              <select
                value={remarkTone}
                onChange={(e) => setRemarkTone(e.target.value as any)}
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
              >
                <option value="formal_report">មតិគ្រូលើព្រឹត្តិបត្រពិន្ទុផ្លូវការ</option>
                <option value="parent_telegram">សារជូនដំណឹងអាណាព្យាបាល (Telegram)</option>
                <option value="encouragement">ពាក្យលើកទឹកចិត្ត និងណែនាំសិស្ស</option>
              </select>
            </div>

            <button
              type="button"
              disabled={remarkLoading}
              onClick={generateRemark}
              className="w-full py-2.5 px-4 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {remarkLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-amber-400" />
              )}
              <span>{remarkLoading ? 'កំពុងសរសេរមតិយោបល់...' : 'បង្កើតមតិយោបល់ដោយ AI'}</span>
            </button>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">លទ្ធផលមតិយោបល់</h2>
              {generatedRemark && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(generatedRemark).catch(() => {});
                      setCopiedRemark(true);
                      setTimeout(() => setCopiedRemark(false), 1800);
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    {copiedRemark ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>ចម្លងអត្ថបទ</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSendRemarkTelegram}
                    className="px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>ផ្ញើ Telegram</span>
                  </button>
                </div>
              )}
            </div>

            {remarkError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{remarkError}</span>
              </div>
            )}

            {telegramStatus && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
                {telegramStatus}
              </div>
            )}

            <textarea
              rows={9}
              value={generatedRemark}
              onChange={(e) => setGeneratedRemark(e.target.value)}
              placeholder="មតិយោបល់ដែលបង្កើតដោយ AI នឹងបង្ហាញនៅទីនេះ... លោកអ្នកអាចកែសម្រួលបន្ថែមមុនចម្លង ឬផ្ញើជូនអាណាព្យាបាល។"
              className="w-full text-xs p-4 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-900 focus:outline-hidden text-slate-900 leading-relaxed"
            />
          </div>
        </div>
      ) : subTab === 'rubric_grader' ? (
        <EssayRubricGraderPanel onRequireServerAuth={onRequireServerAuth} />
      ) : subTab === 'poster_studio' ? (
        <PosterStudioPanel currentUser={currentUser} onRequireServerAuth={onRequireServerAuth} />
      ) : (
        /* Tab 3: AI Audio Meeting Transcription + Custom School AI Memory (Staff Only) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Audio Meeting Transcription & Minutes */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Mic className="w-4 h-4 text-blue-900" />
                <span>កត់ត្រាសំឡេងប្រជុំ និងបង្កើតកំណត់ហេតុ AI</span>
              </h2>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ប្រធានបទកិច្ចប្រជុំ ឬមេរៀន
              </label>
              <input
                type="text"
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={meetingLoading}
                onClick={toggleMeetingRecording}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60 ${
                  isRecordingMeeting
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-blue-950 hover:bg-blue-900 text-white'
                }`}
              >
                {isRecordingMeeting ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>បញ្ឈប់ & បំប្លែងសំឡេងជាអត្ថបទ</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-amber-400" />
                    <span>ថតសំឡេងប្រជុំផ្ទាល់</span>
                  </>
                )}
              </button>

              <input
                ref={meetingAudioInputRef}
                type="file"
                accept="audio/mpeg,audio/mp3,audio/wav,audio/webm,audio/ogg,audio/mp4,audio/aac"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) {
                    submitMeetingAudioBlob(file, file.type || 'audio/mpeg');
                  }
                }}
              />
              <button
                type="button"
                disabled={meetingLoading || isRecordingMeeting}
                onClick={() => meetingAudioInputRef.current?.click()}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>បង្ហោះឯកសារសំឡេង (MP3/WAV)</span>
              </button>
            </div>

            {meetingLoading && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                <span>AI កំពុងស្តាប់ បំប្លែងជាអក្សរ និងសង្ខេបកំណត់ហេតុប្រជុំ...</span>
              </div>
            )}

            {meetingError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{meetingError}</span>
              </div>
            )}

            {meetingNoticeMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
                {meetingNoticeMsg}
              </div>
            )}

            {meetingResult && (
              <div className="space-y-3 pt-2 border-t border-slate-100 text-xs">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="font-bold text-blue-950">សេចក្ដីសង្ខេបកំណត់ហេតុ</div>
                  <AiFormattedText text={meetingResult.summaryKm} className="text-slate-700" />
                </div>

                {meetingResult.keyDecisions.length > 0 && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                    <div className="font-bold text-slate-900">ចំណុចសម្រេចសំខាន់ៗ</div>
                    <ul className="list-disc pl-5 space-y-1 text-slate-700">
                      {meetingResult.keyDecisions.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {meetingResult.actionItems.length > 0 && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                    <div className="font-bold text-slate-900">ការងារត្រូវអនុវត្តបន្ត</div>
                    <ul className="list-disc pl-5 space-y-1 text-slate-700">
                      {meetingResult.actionItems.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="font-bold text-slate-900">អត្ថបទដកស្រង់ពេញ (Transcript)</div>
                  <p className="text-slate-600 leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto">
                    {meetingResult.transcript}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const fullBody = `${meetingResult.summaryKm}\n\nចំណុចសម្រេច៖\n- ${meetingResult.keyDecisions.join('\n- ')}\n\nការងារបន្ត៖\n- ${meetingResult.actionItems.join('\n- ')}`;
                      storage.saveAnnouncement(
                        {
                          title: meetingTitle || 'កំណត់ហេតុប្រជុំសាលា',
                          content: fullBody,
                          category: 'meeting',
                          audience: 'teachers',
                          isPinned: false,
                          publishDate: getTodayLocalStr(),
                          authorId: currentUser.id,
                          authorName: currentUser.name,
                          sentToTelegram: false,
                        },
                        currentUser.name
                      );
                      setMeetingNoticeMsg('បានបង្ហោះកំណត់ហេតុប្រជុំលើក្ដារប្រកាសដោយជោគជ័យ');
                    }}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>បង្ហោះលើក្ដារប្រកាស</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const msg = `📋 [${meetingTitle}]\n\n${meetingResult.noticeDraft || meetingResult.summaryKm}`;
                      const res = await sendTelegramAlert(msg);
                      setMeetingNoticeMsg(
                        res.ok ? 'បានផ្ញើសង្ខេបប្រជុំទៅកាន់ Telegram ដោយជោគជ័យ' : res.description || 'មិនអាចផ្ញើ Telegram បានទេ'
                      );
                    }}
                    className="px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>ផ្ញើ Telegram</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: School AI Custom Memory & Policies */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-indigo-700" />
              <span>ចំណេះដឹងផ្ទាល់ខ្លួន និងគោលការណ៍សាលា (AI Memory)</span>
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              រក្សាទុកគោលការណ៍វិន័យ បទបញ្ជាផ្ទៃក្នុង ឬកំណត់ត្រាសំខាន់ៗរបស់សាលានៅទីនេះ ដើម្បីឱ្យ AI ចងចាំ និងប្រើប្រាស់ជានិច្ចពេលឆ្លើយសំណួរ។
            </p>

            <div className="space-y-2.5 p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl">
              <div className="text-xs font-bold text-blue-950">
                បង្ហោះឯកសារផ្លូវការសម្រាប់ AI អានផ្ទាល់ (PDF / រូបភាព / TXT / CSV)
              </div>
              <input
                type="text"
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
                placeholder="ឈ្មោះឯកសារ (ឧ. បទបញ្ជាផ្ទៃក្នុងសាលា ២០២៥-២០២៦)"
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={newDocVisibility}
                  onChange={(e) => setNewDocVisibility(e.target.value as 'all' | 'staff')}
                  className="text-xs px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-slate-800"
                >
                  <option value="all">សិទ្ធិអាន៖ គ្រប់គ្នា (សិស្ស/អាណាព្យាបាល/គ្រូ)</option>
                  <option value="staff">សិទ្ធិអាន៖ បុគ្គលិកសាលាប៉ុណ្ណោះ</option>
                </select>
                <input
                  ref={knowledgeDocInputRef}
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp,.txt,.csv,.md,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) handleUploadKnowledgeDoc(f);
                  }}
                />
                <button
                  type="button"
                  disabled={docUploading}
                  onClick={() => knowledgeDocInputRef.current?.click()}
                  className="flex-1 py-2 px-3 bg-blue-950 hover:bg-blue-900 text-amber-300 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {docUploading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{docUploading ? 'កំពុងអានឯកសារ...' : 'ជ្រើសឯកសារ PDF/រូបភាព/អត្ថបទ'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-xs font-bold text-slate-800">ឬ សរសេរកំណត់ត្រាគោលការណ៍ដោយផ្ទាល់</div>
              <input
                type="text"
                value={newPolicyTitle}
                onChange={(e) => setNewPolicyTitle(e.target.value)}
                placeholder="ចំណងជើង (ឧ. គោលការណ៍វត្តមាន & វិន័យ)"
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
              />
              <textarea
                rows={3}
                value={newPolicyContent}
                onChange={(e) => setNewPolicyContent(e.target.value)}
                placeholder="ខ្លឹមសារដែលចង់ឱ្យ AI ចងចាំ..."
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
              />
              <button
                type="button"
                disabled={policySaving || !newPolicyTitle.trim() || !newPolicyContent.trim()}
                onClick={() => {
                  const next = [
                    ...policies,
                    {
                      id: `pol-${Date.now()}`,
                      title: newPolicyTitle.trim(),
                      content: newPolicyContent.trim(),
                      updatedBy: currentUser.name,
                      updatedAt: new Date().toISOString(),
                    },
                  ];
                  setNewPolicyTitle('');
                  setNewPolicyContent('');
                  saveSchoolPolicies(next);
                }}
                className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{policySaving ? 'កំពុងរក្សាទុក...' : 'បន្ថែមចំណេះដឹងឱ្យ AI ចងចាំ'}</span>
              </button>
            </div>

            {policyStatus && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
                {policyStatus}
              </div>
            )}

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {knowledgeDocs.map((docItem) => (
                <div
                  key={docItem.id}
                  className="p-3 bg-blue-50/40 border border-blue-200 rounded-xl flex items-start justify-between gap-2 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-blue-950 truncate">{docItem.title}</div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {docItem.fileName} · {docItem.charCount} តួអក្សរ ·{' '}
                      {docItem.visibility === 'staff' ? 'បុគ្គលិកប៉ុណ្ណោះ' : 'ទូទៅ'}
                    </div>
                    {docItem.preview && (
                      <div className="text-[11px] text-slate-600 line-clamp-2">{docItem.preview}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteKnowledgeDoc(docItem.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    title="លុបឯកសារ"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {policies.length === 0 && knowledgeDocs.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-6">
                  មិនទាន់មានឯកសារ ឬកំណត់ត្រាផ្ទាល់ខ្លួនបន្ថែមនៅឡើយទេ
                </div>
              ) : (
                policies.map((pol) => (
                  <div
                    key={pol.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-bold text-slate-900">{pol.title}</div>
                      <div className="text-slate-600 whitespace-pre-wrap">{pol.content}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveSchoolPolicies(policies.filter((x) => x.id !== pol.id))}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      title="លុប"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
