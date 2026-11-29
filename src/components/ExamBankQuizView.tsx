import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpenCheck,
  FileText,
  Play,
  Plus,
  Trash2,
  Printer,
  Clock,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  Award,
  X,
  Sparkles,
  AlertCircle,
  RefreshCw,
  FolderOpen,
  Upload,
  Download,
  Paperclip,
  File as FileIcon,
  FolderPlus,
  Layers,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Target,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import { SCHOOL_LOGO_URL } from '../utils/schoolLogo.ts';
import { formatKhmerDate, getTodayLocalStr } from '../utils/calculations.ts';
import {
  ExamAttachmentFile,
  ExamPaperCategory,
  ExamPaperItem,
  OnlineQuiz,
  QuizAttempt,
  QuizQuestion,
  User,
} from '../types/index.ts';

interface ExamBankQuizViewProps {
  currentUser: User;
  onRequireServerAuth?: () => void;
}

const GRADE_OPTIONS = ['ថ្នាក់ទី ៧', 'ថ្នាក់ទី ៨', 'ថ្នាក់ទី ៩', 'ថ្នាក់ទី ១០', 'ថ្នាក់ទី ១១', 'ថ្នាក់ទី ១២'];

const CATEGORY_LABELS: Record<ExamPaperCategory, string> = {
  bacii: 'ត្រៀមបាក់ឌុប (BacII)',
  diploma_9: 'ត្រៀមឌីប្លូម (ទី ៩)',
  semester: 'ប្រឡងឆមាស',
  monthly: 'ប្រឡងប្រចាំខែ',
  practice: 'លំហាត់អនុវត្ត',
};

export const ExamBankQuizView: React.FC<ExamBankQuizViewProps> = ({
  currentUser,
  onRequireServerAuth,
}) => {
  const isStaff = currentUser.role === 'admin' || currentUser.role === 'director' || currentUser.role === 'teacher';
  const subjects = storage.getSubjects();
  const classes = storage.getClasses();

  const [subTab, setSubTab] = useState<'papers' | 'quizzes'>('papers');
  const [papers, setPapers] = useState<ExamPaperItem[]>(() => storage.getExamPapers());
  const [quizzes, setQuizzes] = useState<OnlineQuiz[]>(() => storage.getOnlineQuizzes());
  const [attempts, setAttempts] = useState<QuizAttempt[]>(() => storage.getQuizAttempts());

  const [filterGrade, setFilterGrade] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterFolder, setFilterFolder] = useState<string>('all');

  // Paper viewer & modal
  const [viewingPaper, setViewingPaper] = useState<ExamPaperItem | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<ExamAttachmentFile | null>(null);
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [showCandidateBox, setShowCandidateBox] = useState(true);
  const [printImageAttachments, setPrintImageAttachments] = useState(true);
  const [isPaperModalOpen, setIsPaperModalOpen] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const filePickerRef = React.useRef<HTMLInputElement | null>(null);
  const folderPickerRef = React.useRef<HTMLInputElement | null>(null);
  const [paperForm, setPaperForm] = useState<{
    title: string;
    gradeLevel: string;
    subjectId: string;
    category: ExamPaperCategory;
    durationMinutes: number;
    totalPoints: number;
    contentMarkdown: string;
    answerKey: string;
    folderName: string;
    attachments: ExamAttachmentFile[];
  }>({
    title: '',
    gradeLevel: 'ថ្នាក់ទី ១២',
    subjectId: subjects[0]?.id || 'sbj-math',
    category: 'bacii',
    durationMinutes: 120,
    totalPoints: 100,
    contentMarkdown: '',
    answerKey: '',
    folderName: '',
    attachments: [],
  });

  // Quiz builder modal
  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);
  const [quizTitle, setQuizTitle] = useState('');
  const [quizGrade, setQuizGrade] = useState('ថ្នាក់ទី ១២');
  const [quizSubjectId, setQuizSubjectId] = useState(subjects[0]?.id || 'sbj-math');
  const [quizCategory, setQuizCategory] = useState<ExamPaperCategory>('bacii');
  const [quizDuration, setQuizDuration] = useState(15);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([
    {
      id: `qq-${Date.now()}`,
      prompt: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
    },
  ]);

  // Active Quiz Runner
  const [activeQuiz, setActiveQuiz] = useState<OnlineQuiz | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [quizStartTime, setQuizStartTime] = useState(0);
  const [lastAttempt, setLastAttempt] = useState<QuizAttempt | null>(null);

  // AI Exam & Quiz Generator Modal
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiGenMode, setAiGenMode] = useState<'paper' | 'quiz'>('paper');
  const [aiGradeLevel, setAiGradeLevel] = useState('ថ្នាក់ទី ១២');
  const [aiSubjectId, setAiSubjectId] = useState(subjects[0]?.id || 'sbj-math');
  const [aiCategory, setAiCategory] = useState<ExamPaperCategory>('bacii');
  const [aiTopic, setAiTopic] = useState('');
  const [aiCount, setAiCount] = useState(5);
  const [aiTotalPoints, setAiTotalPoints] = useState(100);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Exam Paper -> MCQ / Flashcards Conversion + Adaptive Weak-Subject Practice
  const [convertBusyKey, setConvertBusyKey] = useState<string | null>(null);
  const [convertError, setConvertError] = useState('');
  const [flashcardDeck, setFlashcardDeck] = useState<{
    title: string;
    summaryKm: string;
    keyFormulas: string[];
    flashcards: Array<{ frontKm: string; backKm: string; tipKm: string }>;
  } | null>(null);
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [flashcardFlipped, setFlashcardFlipped] = useState(false);

  const [isAdaptiveModalOpen, setIsAdaptiveModalOpen] = useState(false);
  const [adaptiveTargetSubject, setAdaptiveTargetSubject] = useState('');
  const [adaptiveCount, setAdaptiveCount] = useState(5);
  const [adaptiveLoading, setAdaptiveLoading] = useState(false);
  const [adaptiveError, setAdaptiveError] = useState('');
  const [activeFocusNoteKm, setActiveFocusNoteKm] = useState('');

  useEffect(() => {
    const refresh = () => {
      setPapers(storage.getExamPapers());
      setQuizzes(storage.getOnlineQuizzes());
      setAttempts(storage.getQuizAttempts());
    };
    return storage.subscribe(refresh);
  }, []);

  // Manage modal-print-active class & Escape key when Official Exam Paper Viewer is open
  useEffect(() => {
    if (!viewingPaper) {
      document.body.classList.remove('modal-print-active');
      return;
    }
    document.body.classList.add('modal-print-active');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewingPaper(null);
        setPreviewAttachment(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('modal-print-active');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [viewingPaper]);

  const handlePrintExamPaper = () => {
    document.body.classList.add('modal-print-active');
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const renderFormattedExamLines = (rawText: string) => {
    const lines = rawText.split(/\r?\n/);
    return lines.map((rawLine, idx) => {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        return <div key={idx} className="h-2.5" />;
      }
      const isMarkdownHeading = /^#{1,3}\s+/.test(trimmed);
      const cleanLine = trimmed.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '');
      const isSectionHeader =
        isMarkdownHeading ||
        /^(ផ្នែកទី|ផ្នែក\s*[I|V|X|១-៩]|វិញ្ញាសា|ប្រធាន\s*៖?|លំហាត់ទី|សំណួរ\s*៖?|[IVX]+\.\s+)/.test(cleanLine);
      const isSubQuestion =
        /^([១-៩០]+\)|[១-៩០]+\.|[០-៩]+\)|[០-៩]+\.|[កខគឃងចឆជឈញ]\.|[កខគឃងចឆជឈញ]\)|[a-dA-D]\)|[a-dA-D]\.|-\s+)/.test(
          cleanLine
        );

      if (isSectionHeader) {
        return (
          <div
            key={idx}
            className="font-bold text-slate-950 text-[13.5px] leading-[1.9] mt-3 first:mt-0 border-b border-slate-200/80 pb-0.5"
          >
            {cleanLine}
          </div>
        );
      }

      if (isSubQuestion) {
        return (
          <div key={idx} className="pl-5 text-slate-900 text-[13px] leading-[1.9]">
            {cleanLine}
          </div>
        );
      }

      return (
        <div key={idx} className="text-slate-900 text-[13px] leading-[1.9]">
          {cleanLine}
        </div>
      );
    });
  };

  // Countdown timer when taking quiz
  useEffect(() => {
    if (!activeQuiz || lastAttempt) return;
    if (secondsLeft <= 0) {
      handleSubmitQuiz();
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuiz, secondsLeft, lastAttempt]);

  const availableFolders = useMemo(() => {
    const set = new Set<string>();
    papers.forEach((p) => {
      if (p.folderName && p.folderName.trim()) set.add(p.folderName.trim());
    });
    return Array.from(set).sort();
  }, [papers]);

  const filteredPapers = useMemo(() => {
    return papers.filter((p) => {
      if (filterGrade !== 'all' && p.gradeLevel !== filterGrade) return false;
      if (filterCategory !== 'all' && p.category !== filterCategory) return false;
      if (filterFolder !== 'all' && (p.folderName || '') !== filterFolder) return false;
      return true;
    });
  }, [papers, filterGrade, filterCategory, filterFolder]);

  const visibleQuizzes = useMemo(() => {
    return quizzes.filter((q) => {
      if (!isStaff && !q.isPublished) return false;
      if (filterGrade !== 'all' && q.gradeLevel !== filterGrade) return false;
      if (filterCategory !== 'all' && q.category !== filterCategory) return false;
      return true;
    });
  }, [quizzes, isStaff, filterGrade, filterCategory]);

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const canPreviewInline = (mimeType: string, name: string) => {
    const m = (mimeType || '').toLowerCase();
    const ext = (name || '').toLowerCase();
    return (
      m.includes('pdf') ||
      m.startsWith('image/') ||
      m.startsWith('audio/') ||
      m.startsWith('video/') ||
      m === 'text/plain' ||
      ext.endsWith('.pdf') ||
      ext.endsWith('.txt')
    );
  };

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        resolve(res.includes(',') ? res.split(',')[1] : res);
      };
      reader.onerror = () => reject(new Error(`មិនអាចអានឯកសារ "${file.name}" បានទេ`));
      reader.readAsDataURL(file);
    });

  const handleUploadSelectedFiles = async (
    fileEntries: Array<{ file: File; relativePath?: string }>
  ) => {
    if (fileEntries.length === 0) return;
    if (!storage.hasServerAuth()) {
      setUploadError('សូមចូលគណនីជាមួយ Server ជាមុនសិន ដើម្បីផ្ទុកឯកសារ ឬ Folder!');
      onRequireServerAuth?.();
      return;
    }

    setUploadError('');
    setUploadingFiles(true);

    try {
      const validEntries = fileEntries.filter(
        ({ file }) => file && !file.name.startsWith('.') && file.size > 0
      );
      if (validEntries.length === 0) {
        setUploadError('មិនមានឯកសារត្រឹមត្រូវក្នុងជម្រើសនេះទេ!');
        return;
      }

      // Detect root folder name from webkitRelativePath / drag-drop relativePath
      let detectedFolder = '';
      for (const entry of validEntries) {
        const rel = entry.relativePath || (entry.file as any).webkitRelativePath || '';
        if (rel && rel.includes('/')) {
          detectedFolder = rel.split('/')[0].trim();
          break;
        }
      }

      const uploadedAll: ExamAttachmentFile[] = [];
      // Upload in batches up to 4 files (<= 15MB each) to keep payload well under server limit
      for (let i = 0; i < validEntries.length; i += 4) {
        const chunk = validEntries.slice(i, i + 4);
        const filesPayload = await Promise.all(
          chunk.map(async ({ file, relativePath }) => ({
            name: file.name,
            relativePath: relativePath || (file as any).webkitRelativePath || undefined,
            mimeType: file.type || 'application/octet-stream',
            base64Data: await readFileAsBase64(file),
          }))
        );

        const res = await fetch('/api/exam-files/upload', {
          method: 'POST',
          headers: storage.getAuthHeaders(),
          body: JSON.stringify({ files: filesPayload }),
        });
        const data = await res.json();
        if (res.status === 401) {
          setUploadError(data?.error || 'សម័យប្រើប្រាស់អស់សុពលភាព។ សូមចូលគណនីឡើងវិញ។');
          onRequireServerAuth?.();
          return;
        }
        if (!res.ok || !data?.ok) {
          setUploadError(data?.error || `បរាជ័យក្នុងការផ្ទុកឯកសារ (${res.status})`);
          return;
        }
        if (Array.isArray(data.files)) {
          uploadedAll.push(...data.files);
        }
      }

      setPaperForm((prev) => {
        const nextAttachments = [...prev.attachments, ...uploadedAll];
        const nextFolder = prev.folderName || detectedFolder;
        const autoTitle =
          prev.title.trim() ||
          detectedFolder ||
          (uploadedAll.length === 1
            ? uploadedAll[0].name.replace(/\.[^/.]+$/, '')
            : `ឯកសារវិញ្ញាសា (${uploadedAll.length} ឯកសារ)`);
        return {
          ...prev,
          title: autoTitle,
          folderName: nextFolder,
          attachments: nextAttachments,
        };
      });
    } catch (err: any) {
      setUploadError(err?.message || 'មានបញ្ហាក្នុងការផ្ទុកឯកសារ');
    } finally {
      setUploadingFiles(false);
    }
  };

  const collectDroppedEntries = async (
    items: DataTransferItemList
  ): Promise<Array<{ file: File; relativePath?: string }>> => {
    const results: Array<{ file: File; relativePath?: string }> = [];

    const traverseEntry = async (entry: any, prefix = ''): Promise<void> => {
      if (!entry) return;
      if (entry.isFile) {
        await new Promise<void>((resolve) => {
          entry.file(
            (file: File) => {
              results.push({
                file,
                relativePath: prefix ? `${prefix}/${file.name}` : file.name,
              });
              resolve();
            },
            () => resolve()
          );
        });
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        const dirPath = prefix ? `${prefix}/${entry.name}` : entry.name;
        const readAllBatch = async (): Promise<any[]> =>
          new Promise((resolve) => {
            reader.readEntries(
              (entries: any[]) => resolve(entries || []),
              () => resolve([])
            );
          });
        let batch = await readAllBatch();
        while (batch.length > 0) {
          for (const child of batch) {
            await traverseEntry(child, dirPath);
          }
          batch = await readAllBatch();
        }
      }
    };

    const entries: any[] = [];
    for (let i = 0; i < items.length; i++) {
      const webkitEntry = (items[i] as any).webkitGetAsEntry?.();
      if (webkitEntry) {
        entries.push(webkitEntry);
      } else {
        const f = items[i].getAsFile();
        if (f) results.push({ file: f });
      }
    }
    for (const ent of entries) {
      await traverseEntry(ent, '');
    }
    return results;
  };

  const openNewPaperModal = () => {
    setUploadError('');
    setPaperForm({
      title: '',
      gradeLevel: 'ថ្នាក់ទី ១២',
      subjectId: subjects[0]?.id || 'sbj-math',
      category: 'bacii',
      durationMinutes: 120,
      totalPoints: 100,
      contentMarkdown: '',
      answerKey: '',
      folderName: '',
      attachments: [],
    });
    setIsPaperModalOpen(true);
  };

  const handleSavePaper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paperForm.title.trim()) return;
    if (!paperForm.contentMarkdown.trim() && paperForm.attachments.length === 0) {
      setUploadError('សូមបញ្ចូលខ្លឹមសារវិញ្ញាសា ឬភ្ជាប់ឯកសារ / Folder យ៉ាងតិច ១!');
      return;
    }
    const sbj = subjects.find((s) => s.id === paperForm.subjectId);
    storage.saveExamPaper(
      {
        ...paperForm,
        contentMarkdown:
          paperForm.contentMarkdown.trim() ||
          (paperForm.folderName
            ? `បណ្ដុំឯកសារក្នុង Folder "${paperForm.folderName}" (${paperForm.attachments.length} ឯកសារ)`
            : `ឯកសារភ្ជាប់ (${paperForm.attachments.length} ឯកសារ)`),
        subjectName: sbj?.nameKm || 'មុខវិជ្ជាទូទៅ',
        academicYear: storage.getCurrentAcademicYear()?.name || '២០២៥-២០២៦',
        createdBy: currentUser.name,
      },
      currentUser.name
    );
    setIsPaperModalOpen(false);
    setSubTab('papers');
    setUploadError('');
    setPaperForm({
      title: '',
      gradeLevel: 'ថ្នាក់ទី ១២',
      subjectId: subjects[0]?.id || 'sbj-math',
      category: 'bacii',
      durationMinutes: 120,
      totalPoints: 100,
      contentMarkdown: '',
      answerKey: '',
      folderName: '',
      attachments: [],
    });
  };

  const handleStartQuiz = (quiz: OnlineQuiz, focusNoteKm = '') => {
    setActiveQuiz(quiz);
    setActiveFocusNoteKm(focusNoteKm);
    setAnswers(new Array(quiz.questions.length).fill(-1));
    setSecondsLeft(quiz.durationMinutes * 60);
    setQuizStartTime(Date.now());
    setLastAttempt(null);
  };

  const handleSubmitQuiz = () => {
    if (!activeQuiz || lastAttempt) return;
    const elapsedSec = Math.max(1, Math.round((Date.now() - quizStartTime) / 1000));
    const linkedStudent = currentUser.associatedId
      ? storage.getStudentById(currentUser.associatedId)
      : undefined;
    const clsName = linkedStudent
      ? classes.find((c) => c.id === linkedStudent.classId)?.name || 'ថ្នាក់រៀន'
      : currentUser.role === 'teacher'
      ? 'គ្រូបង្រៀន'
      : 'រដ្ឋបាល';

    const attempt = storage.submitQuizAttempt({
      quiz: activeQuiz,
      studentId: linkedStudent?.id || currentUser.id,
      studentName: linkedStudent?.khmerName || currentUser.name,
      className: clsName,
      answers,
      durationSeconds: elapsedSec,
    });
    setLastAttempt(attempt);
  };

  const handleSaveQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    const validQs = quizQuestions.filter(
      (q) => q.prompt.trim() && q.options.every((opt) => opt.trim().length > 0)
    );
    if (!quizTitle.trim() || validQs.length === 0) return;
    const sbj = subjects.find((s) => s.id === quizSubjectId);
    storage.saveOnlineQuiz(
      {
        title: quizTitle.trim(),
        gradeLevel: quizGrade,
        subjectId: quizSubjectId,
        subjectName: sbj?.nameKm || 'មុខវិជ្ជាទូទៅ',
        category: quizCategory,
        durationMinutes: quizDuration,
        questions: validQs,
        isPublished: true,
        createdBy: currentUser.name,
      },
      currentUser.name
    );
    setIsQuizModalOpen(false);
    setQuizTitle('');
    setQuizQuestions([
      { id: `qq-${Date.now()}`, prompt: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' },
    ]);
  };

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(Math.max(0, totalSec) / 60);
    const secs = Math.max(0, totalSec) % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const openAiGenerator = () => {
    setAiError('');
    setAiGenMode(subTab === 'quizzes' ? 'quiz' : 'paper');
    setIsAiModalOpen(true);
  };

  const handleGenerateWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = aiTopic.trim();
    if (!cleanTopic || aiLoading) return;

    if (!storage.hasServerAuth()) {
      setAiError('សូមចូលគណនីជាមួយ Server ជាមុនសិន ដើម្បីប្រើប្រាស់មុខងារ AI បង្កើតវិញ្ញាសា');
      onRequireServerAuth?.();
      return;
    }

    const targetSubject = subjects.find((s) => s.id === aiSubjectId);
    setAiLoading(true);
    setAiError('');

    try {
      const res = await fetch('/api/ai/generate-exam', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          mode: aiGenMode,
          gradeLevel: aiGradeLevel,
          subjectName: targetSubject?.nameKm || 'គណិតវិទ្យា',
          topic: cleanTopic,
          category: CATEGORY_LABELS[aiCategory] || aiCategory,
          count: aiCount,
          totalPoints: aiTotalPoints,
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
        setAiError(data?.error || 'សម័យប្រើប្រាស់អស់សុពលភាព។ សូមចូលគណនីឡើងវិញ។');
        onRequireServerAuth?.();
        return;
      }

      if (!data) {
        setAiError(
          res.ok
            ? 'Server កំពុងចាប់ផ្ដើមឡើងវិញ (HTTP 200 HTML)។ សូម Reload ទំព័រ រួចសាកល្បងម្ដងទៀត!'
            : `កំហុសពី Server (${res.status})`
        );
        return;
      }

      if (!res.ok || !data?.ok) {
        setAiError(data?.error || `កំហុសពី Server (${res.status})`);
        return;
      }

      if (aiGenMode === 'paper') {
        setPaperForm({
          title: String(data.title || `${targetSubject?.nameKm || ''} - ${cleanTopic}`),
          gradeLevel: aiGradeLevel,
          subjectId: aiSubjectId,
          category: aiCategory,
          durationMinutes: aiCategory === 'bacii' ? 120 : 60,
          totalPoints: aiTotalPoints,
          contentMarkdown: String(data.contentMarkdown || ''),
          answerKey: String(data.answerKey || ''),
          folderName: '',
          attachments: [],
        });
        setSubTab('papers');
        setIsAiModalOpen(false);
        setIsPaperModalOpen(true);
      } else {
        const qs: QuizQuestion[] = Array.isArray(data.questions) ? data.questions : [];
        if (qs.length === 0) {
          setAiError('AI មិនបានបង្កើតសំណួរ MCQ ត្រឡប់មកវិញទេ');
          return;
        }
        setQuizTitle(String(data.title || `តេស្ត ${targetSubject?.nameKm || ''} (${cleanTopic})`));
        setQuizGrade(aiGradeLevel);
        setQuizSubjectId(aiSubjectId);
        setQuizCategory(aiCategory);
        setQuizDuration(Math.max(10, qs.length * 3));
        setQuizQuestions(qs);
        setSubTab('quizzes');
        setActiveQuiz(null);
        setIsAiModalOpen(false);
        setIsQuizModalOpen(true);
      }
    } catch (err: any) {
      setAiError(err?.message || 'មិនអាចតភ្ជាប់ទៅកាន់ AI Server បានទេ');
    } finally {
      setAiLoading(false);
    }
  };

  // Compute deterministic weak subjects from real examResults & quizAttempts
  const weakSubjectsSummary = useMemo(() => {
    const examsList = storage.getExams();
    const examMap = new Map(examsList.map((e) => [e.id, e]));
    const allResults = examsList.flatMap((e) => storage.getExamResults(e.id));
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const scopedStudentId = !isStaff && currentUser.associatedId ? currentUser.associatedId : '';
    const agg = new Map<string, { subjectName: string; sumPct: number; count: number }>();

    for (const er of allResults) {
      if (scopedStudentId && er.studentId !== scopedStudentId) continue;
      const ex = examMap.get(er.examId);
      for (const [sbjId, rawScore] of Object.entries(er.scores || {})) {
        const sbj = subjectMap.get(sbjId);
        const maxPt = Number(ex?.subjectMaxScores?.[sbjId] || ex?.maxScorePerSubject) || 100;
        const pct = maxPt > 0 ? Math.min(100, (Number(rawScore) / maxPt) * 100) : 0;
        const name = sbj?.nameKm || sbjId;
        const cur = agg.get(name) || { subjectName: name, sumPct: 0, count: 0 };
        cur.sumPct += pct;
        cur.count += 1;
        agg.set(name, cur);
      }
    }

    for (const att of attempts) {
      if (scopedStudentId && att.studentId !== scopedStudentId) continue;
      const qz = quizzes.find((q) => q.id === att.quizId);
      const name = qz?.subjectName || 'មុខវិជ្ជាទូទៅ';
      const cur = agg.get(name) || { subjectName: name, sumPct: 0, count: 0 };
      cur.sumPct += Number(att.percentage) || 0;
      cur.count += 1;
      agg.set(name, cur);
    }

    return Array.from(agg.values())
      .map((item) => ({
        subjectName: item.subjectName,
        avgPercent: Math.round(item.sumPct / item.count),
        entries: item.count,
      }))
      .sort((a, b) => a.avgPercent - b.avgPercent);
  }, [subjects, attempts, quizzes, isStaff, currentUser.associatedId]);

  const handleConvertExamPaper = async (paper: ExamPaperItem, mode: 'quiz' | 'flashcards') => {
    if (convertBusyKey) return;
    setConvertError('');
    if (!storage.hasServerAuth()) {
      setConvertError('សូមចូលគណនីជាមួយ Server ជាមុនសិន ដើម្បីប្រើប្រាស់មុខងារ AI');
      onRequireServerAuth?.();
      return;
    }

    const busyId = `${paper.id}-${mode}`;
    setConvertBusyKey(busyId);
    try {
      const attachmentsPayload = (paper.attachments || []).map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        fileUrl: a.fileUrl,
        storedName:
          (a as any).storedName ||
          decodeURIComponent(String(a.fileUrl || '').split('/').pop()?.split('?')[0] || ''),
      }));

      const res = await fetch('/api/ai/convert-exam-paper', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          mode,
          paperId: paper.id,
          title: paper.title,
          gradeLevel: paper.gradeLevel,
          subjectName: paper.subjectName,
          category: paper.category,
          contentMarkdown: paper.contentMarkdown,
          answerKey: paper.answerKey || '',
          attachments: attachmentsPayload,
          count: 6,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        onRequireServerAuth?.();
        setConvertError(data?.error || 'សម័យប្រើប្រាស់អស់សុពលភាព។ សូមចូលគណនីឡើងវិញ។');
        return;
      }
      if (!res.ok || !data?.ok) {
        setConvertError(data?.error || `កំហុស AI (${res.status})`);
        return;
      }

      if (mode === 'quiz') {
        const qs: QuizQuestion[] = Array.isArray(data.questions) ? data.questions : [];
        if (qs.length === 0) {
          setConvertError('AI មិនបានបង្កើតសំណួរ MCQ ត្រឡប់មកវិញទេ');
          return;
        }
        setViewingPaper(null);
        setPreviewAttachment(null);
        setQuizTitle(String(data.title || `តេស្ត MCQ៖ ${paper.title}`));
        setQuizGrade(paper.gradeLevel);
        setQuizSubjectId(paper.subjectId || subjects[0]?.id || 'sbj-math');
        setQuizCategory(paper.category);
        setQuizDuration(Math.max(10, qs.length * 3));
        setQuizQuestions(qs);
        setSubTab('quizzes');
        setActiveQuiz(null);
        setIsQuizModalOpen(true);
      } else {
        const cards = Array.isArray(data.flashcards) ? data.flashcards : [];
        if (cards.length === 0) {
          setConvertError('AI មិនបានបង្កើត Flashcards ត្រឡប់មកវិញទេ');
          return;
        }
        setFlashcardDeck({
          title: paper.title,
          summaryKm: String(data.summaryKm || ''),
          keyFormulas: Array.isArray(data.keyFormulas) ? data.keyFormulas : [],
          flashcards: cards,
        });
        setFlashcardIndex(0);
        setFlashcardFlipped(false);
      }
    } catch (err: any) {
      setConvertError(err?.message || 'មិនអាចតភ្ជាប់ទៅ AI Server បានទេ');
    } finally {
      setConvertBusyKey(null);
    }
  };

  const handleGenerateAdaptivePractice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adaptiveLoading) return;
    setAdaptiveError('');
    if (!storage.hasServerAuth()) {
      setAdaptiveError('សូមចូលគណនីជាមួយ Server ជាមុនសិន');
      onRequireServerAuth?.();
      return;
    }

    const linkedStudent = currentUser.associatedId
      ? storage.getStudentById(currentUser.associatedId)
      : undefined;
    const studentClass = linkedStudent
      ? classes.find((c) => c.id === linkedStudent.classId)
      : undefined;
    const targetSubject =
      adaptiveTargetSubject ||
      weakSubjectsSummary[0]?.subjectName ||
      subjects[0]?.nameKm ||
      'គណិតវិទ្យា';

    setAdaptiveLoading(true);
    try {
      const res = await fetch('/api/ai/adaptive-practice', {
        method: 'POST',
        headers: storage.getAuthHeaders(),
        body: JSON.stringify({
          studentName: linkedStudent?.khmerName || currentUser.name,
          gradeLevel: studentClass?.gradeLevel || (filterGrade !== 'all' ? filterGrade : 'ថ្នាក់ទី ១២'),
          targetSubjectName: targetSubject,
          weakSubjects: weakSubjectsSummary.slice(0, 5),
          count: adaptiveCount,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        onRequireServerAuth?.();
        setAdaptiveError(data?.error || 'សូមចូលគណនីឡើងវិញ');
        return;
      }
      if (!res.ok || !data?.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        setAdaptiveError(data?.error || 'AI មិនអាចបង្កើតតេស្តបំប៉នបានទេ');
        return;
      }

      const matchedSbj = subjects.find((s) => s.nameKm === data.subjectName) || subjects[0];
      const adaptiveQuiz: OnlineQuiz = {
        id: `qz-adp-${Date.now()}`,
        title: String(data.title || `តេស្តបំប៉ន៖ ${targetSubject}`),
        gradeLevel: studentClass?.gradeLevel || (filterGrade !== 'all' ? filterGrade : 'ថ្នាក់ទី ១២'),
        subjectId: matchedSbj?.id || 'sbj-math',
        subjectName: String(data.subjectName || targetSubject),
        category: 'practice',
        durationMinutes: Math.max(10, data.questions.length * 3),
        questions: data.questions,
        isPublished: true,
        createdBy: 'AI Adaptive Tutor',
        createdAt: new Date().toISOString(),
      };
      setIsAdaptiveModalOpen(false);
      setSubTab('quizzes');
      handleStartQuiz(adaptiveQuiz, String(data.focusNoteKm || ''));
    } catch (err: any) {
      setAdaptiveError(err?.message || 'មិនអាចតភ្ជាប់ទៅ AI Server បានទេ');
    } finally {
      setAdaptiveLoading(false);
    }
  };

  return (
    <div className="space-y-5 font-khmer">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-950 text-amber-400 flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-moul text-base sm:text-lg text-slate-900">
              ធនាគារវិញ្ញាសា និងប្រឡងសាកល្បងអនឡាញ
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              បណ្ណាល័យវិញ្ញាសាបាក់ឌុប ឌីប្លូម អត្រាកំណែ និងតេស្ត MCQ ដាក់ពិន្ទុដោយស្វ័យប្រវត្តិ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setSubTab('papers');
                setActiveQuiz(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                subTab === 'papers' ? 'bg-blue-950 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ធនាគារវិញ្ញាសា ({papers.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('quizzes')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                subTab === 'quizzes' ? 'bg-blue-950 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ប្រឡងសាកល្បង MCQ ({visibleQuizzes.length})
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setAdaptiveError('');
                setAdaptiveTargetSubject(weakSubjectsSummary[0]?.subjectName || subjects[0]?.nameKm || '');
                setIsAdaptiveModalOpen(true);
              }}
              className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Target className="w-4 h-4 text-amber-700" />
              <span>តេស្តបំប៉នតាមចំណុចខ្សោយ (AI)</span>
            </button>

            {isStaff && (
              <>
                <button
                  type="button"
                  onClick={openAiGenerator}
                  className="px-3.5 py-2 bg-blue-950 hover:bg-blue-900 text-amber-300 text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>បង្កើតដោយ AI</span>
                </button>
                <button
                  type="button"
                  onClick={openNewPaperModal}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>បញ្ចូលឯកសារ / Folder</span>
                </button>
                <button
                  type="button"
                  onClick={() => (subTab === 'papers' ? openNewPaperModal() : setIsQuizModalOpen(true))}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{subTab === 'papers' ? 'បន្ថែមវិញ្ញាសា' : 'បង្កើតតេស្ត MCQ'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {convertError && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{convertError}</span>
          </div>
          <button type="button" onClick={() => setConvertError('')} className="text-rose-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      {!activeQuiz && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
          <select
            value={filterGrade}
            onChange={(e) => setFilterGrade(e.target.value)}
            className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold"
          >
            <option value="all">គ្រប់កម្រិតថ្នាក់ទាំងអស់</option>
            {GRADE_OPTIONS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold"
          >
            <option value="all">គ្រប់ប្រភេទវិញ្ញាសា</option>
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          {subTab === 'papers' && availableFolders.length > 0 && (
            <select
              value={filterFolder}
              onChange={(e) => setFilterFolder(e.target.value)}
              className="text-xs px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-xl text-indigo-900 font-semibold"
            >
              <option value="all">គ្រប់ Folder ទាំងអស់ ({availableFolders.length})</option>
              {availableFolders.map((fn) => (
                <option key={fn} value={fn}>
                  📁 {fn}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* TAB 1: Exam Papers */}
      {subTab === 'papers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPapers.length === 0 ? (
            <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              មិនមានវិញ្ញាសាត្រូវនឹងលក្ខខណ្ឌស្វែងរកទេ
            </div>
          ) : (
            filteredPapers.map((paper) => {
              const attCount = Array.isArray(paper.attachments) ? paper.attachments.length : 0;
              return (
                <div key={paper.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-block px-2.5 py-0.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-md text-[11px] font-bold">
                          {CATEGORY_LABELS[paper.category]}
                        </span>
                        {paper.folderName && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-md text-[11px] font-bold">
                            <FolderOpen className="w-3 h-3" />
                            <span>{paper.folderName}</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {paper.gradeLevel} · {paper.subjectName}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 mt-2.5 leading-snug">{paper.title}</h3>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>រយៈពេល៖ {paper.durationMinutes} នាទី</span>
                      <span>ពិន្ទុពេញ៖ {paper.totalPoints}</span>
                      {attCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-blue-800 font-sans font-bold">
                          <Paperclip className="w-3 h-3" />
                          <span>{attCount} ឯកសារភ្ជាប់</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setViewingPaper(paper);
                          setShowAnswerKey(false);
                          const firstPreview = (paper.attachments || []).find((a) =>
                            canPreviewInline(a.mimeType, a.name)
                          );
                          setPreviewAttachment(firstPreview || null);
                        }}
                        className="px-3 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-400" />
                        <span>បើកមើល{attCount > 0 ? ` (${attCount})` : ''}</span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(convertBusyKey)}
                        onClick={() => handleConvertExamPaper(paper, 'flashcards')}
                        className="px-2.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200 text-[11px] font-bold rounded-xl flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {convertBusyKey === `${paper.id}-flashcards` ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Layers className="w-3.5 h-3.5 text-amber-700" />
                        )}
                        <span>Flashcards</span>
                      </button>
                      {isStaff && (
                        <button
                          type="button"
                          disabled={Boolean(convertBusyKey)}
                          onClick={() => handleConvertExamPaper(paper, 'quiz')}
                          className="px-2.5 py-2 bg-slate-50 hover:bg-blue-50 text-blue-950 border border-slate-200 text-[11px] font-bold rounded-xl flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          {convertBusyKey === `${paper.id}-quiz` ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-blue-800" />
                          )}
                          <span>បំប្លែង MCQ</span>
                        </button>
                      )}
                    </div>
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => storage.deleteExamPaper(paper.id, currentUser.name)}
                        className="p-2 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                        title="លុបវិញ្ញាសា"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: Online MCQ Quizzes */}
      {subTab === 'quizzes' && (
        <>
          {activeQuiz ? (
            /* Quiz Runner & Result View */
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <div className="text-xs text-blue-800 font-bold">
                    {activeQuiz.gradeLevel} · {activeQuiz.subjectName}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 mt-0.5">{activeQuiz.title}</h2>
                </div>
                <div className="flex items-center gap-3">
                  {!lastAttempt && (
                    <div className="px-3.5 py-1.5 bg-slate-900 text-amber-300 rounded-xl font-mono text-sm font-bold tabular-nums flex items-center gap-1.5">
                      <Clock className="w-4 h-4" />
                      <span>{formatTimer(secondsLeft)}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveQuiz(null);
                      setActiveFocusNoteKm('');
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    ត្រឡប់ក្រោយ
                  </button>
                </div>
              </div>

              {activeFocusNoteKm && (
                <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-950 leading-relaxed">
                  <strong>គន្លឹះតេស្តបំប៉ន AI៖</strong> {activeFocusNoteKm}
                </div>
              )}

              {lastAttempt && (
                <div className="p-5 bg-emerald-50 border border-emerald-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Award className="w-8 h-8 text-emerald-700 shrink-0" />
                    <div>
                      <div className="text-sm font-bold text-emerald-950">
                        លទ្ធផលប្រឡងសាកល្បង៖ {lastAttempt.score} / {lastAttempt.totalQuestions} ({lastAttempt.percentage}%)
                      </div>
                      <div className="text-xs text-emerald-800 font-mono mt-0.5 tabular-nums">
                        រយៈពេលធ្វើតេស្ត៖ {lastAttempt.durationSeconds} វិនាទី
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStartQuiz(activeQuiz)}
                    className="px-4 py-2 bg-blue-950 text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    ប្រឡងម្ដងទៀត
                  </button>
                </div>
              )}

              <div className="space-y-4">
                {activeQuiz.questions.map((q, qIdx) => {
                  const chosen = answers[qIdx];
                  return (
                    <div key={q.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                      <div className="text-xs sm:text-sm font-bold text-slate-900">
                        សំណួរទី {qIdx + 1}៖ {q.prompt}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => {
                          const isSelected = chosen === oIdx;
                          const isCorrect = q.correctIndex === oIdx;
                          let style = 'bg-white border-slate-200 text-slate-800 hover:border-blue-400';
                          if (lastAttempt) {
                            if (isCorrect) style = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold';
                            else if (isSelected && !isCorrect) style = 'bg-rose-50 border-rose-400 text-rose-800';
                          } else if (isSelected) {
                            style = 'bg-blue-950 border-blue-950 text-white font-bold';
                          }
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={Boolean(lastAttempt)}
                              onClick={() => {
                                const next = [...answers];
                                next[qIdx] = oIdx;
                                setAnswers(next);
                              }}
                              className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${style}`}
                            >
                              <span>
                                {String.fromCharCode(65 + oIdx)}. {opt}
                              </span>
                              {lastAttempt && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                              {lastAttempt && isSelected && !isCorrect && (
                                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {lastAttempt && q.explanation && (
                        <div className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5">
                          <strong>ពន្យល់៖</strong> {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!lastAttempt && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    ប្រគល់ចម្លើយ និងគណនាពិន្ទុ
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Quizzes Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleQuizzes.map((qz) => (
                  <div key={qz.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-md text-[11px] font-bold">
                          {CATEGORY_LABELS[qz.category]}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {qz.gradeLevel} · {qz.subjectName}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-2.5">{qz.title}</h3>
                      <div className="mt-2 flex items-center gap-4 text-[11px] text-slate-500 font-mono tabular-nums">
                        <span>{qz.questions.length} សំណួរ</span>
                        <span>រយៈពេល៖ {qz.durationMinutes} នាទី</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => handleStartQuiz(qz)}
                        className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 text-amber-400" />
                        <span>ចាប់ផ្ដើមធ្វើតេស្ត</span>
                      </button>
                      {isStaff && (
                        <button
                          type="button"
                          onClick={() => storage.deleteOnlineQuiz(qz.id, currentUser.name)}
                          className="p-2 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Recent Quiz Attempts */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">ប្រវត្តិពិន្ទុប្រឡងសាកល្បង ({attempts.length})</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500 font-bold">
                        <th className="py-2.5 px-3">សិស្ស</th>
                        <th className="py-2.5 px-3">វិញ្ញាសាតេស្ត</th>
                        <th className="py-2.5 px-3">ពិន្ទុ</th>
                        <th className="py-2.5 px-3">ភាគរយ</th>
                        <th className="py-2.5 px-3">កាលបរិច្ឆេទ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {attempts.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">
                            មិនទាន់មានលទ្ធផលប្រឡងសាកល្បងនៅឡើយទេ
                          </td>
                        </tr>
                      ) : (
                        attempts.slice(0, 20).map((att) => (
                          <tr key={att.id}>
                            <td className="py-2.5 px-3 font-bold text-slate-900">
                              {att.studentName}{' '}
                              <span className="text-[11px] font-normal text-slate-500">({att.className})</span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">{att.quizTitle}</td>
                            <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-blue-900">
                              {att.score}/{att.totalQuestions}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-emerald-700">
                              {att.percentage}%
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 tabular-nums">
                              {att.submittedAt.split('T')[0]}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal: Official Standardized Exam Paper Viewer & A4 Print Preview */}
      {viewingPaper &&
        createPortal(
          <div
            id="official-print-modal-overlay"
            className="fixed inset-0 bg-slate-900/70 z-50 flex items-start justify-center p-2 sm:p-5 overflow-y-auto overscroll-contain print:p-0 print:bg-white print:static"
          >
            <div
              id="official-print-modal-card"
              className="bg-slate-100 rounded-2xl max-w-4xl w-full p-3 sm:p-6 shadow-2xl my-2 sm:my-6 border border-slate-200 space-y-4 print:bg-white print:shadow-none print:border-none print:p-0 print:my-0 print:max-w-none"
            >
              {/* Interactive Screen Toolbar (Hidden completely when printing) */}
              <div className="no-print bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-950 font-moul">
                        <Printer className="w-4 h-4 text-blue-900" />
                        <span>ទម្រង់បោះពុម្ពវិញ្ញាសាស្តង់ដា A4</span>
                      </span>
                      {viewingPaper.folderName && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-md text-[11px] font-bold">
                          <FolderOpen className="w-3 h-3" />
                          <span>{viewingPaper.folderName}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {viewingPaper.gradeLevel} · {viewingPaper.subjectName} · {CATEGORY_LABELS[viewingPaper.category]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setViewingPaper(null);
                      setPreviewAttachment(null);
                    }}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                    title="បិទផ្ទាំង"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Print Options & Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={showCandidateBox}
                        onChange={(e) => setShowCandidateBox(e.target.checked)}
                        className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                      />
                      <span className="font-medium">ប្រអប់ឈ្មោះសិស្សប្រឡង</span>
                    </label>

                    {Array.isArray(viewingPaper.attachments) &&
                      viewingPaper.attachments.some((a) => a.mimeType?.startsWith('image/')) && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={printImageAttachments}
                            onChange={(e) => setPrintImageAttachments(e.target.checked)}
                            className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                          />
                          <span className="font-medium">បោះពុម្ពរូបភាពវិញ្ញាសាភ្ជាប់</span>
                        </label>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(convertBusyKey)}
                      onClick={() => handleConvertExamPaper(viewingPaper, 'flashcards')}
                      className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <Layers className="w-3.5 h-3.5 text-amber-700" />
                      <span>បង្កើត Flashcards (AI)</span>
                    </button>

                    {isStaff && (
                      <button
                        type="button"
                        disabled={Boolean(convertBusyKey)}
                        onClick={() => handleConvertExamPaper(viewingPaper, 'quiz')}
                        className="px-3 py-2 bg-slate-100 hover:bg-blue-50 text-blue-950 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-blue-800" />
                        <span>បំប្លែងជា MCQ (AI)</span>
                      </button>
                    )}

                    {viewingPaper.answerKey && (
                      <button
                        type="button"
                        onClick={() => setShowAnswerKey(!showAnswerKey)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                          showAnswerKey
                            ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-200'
                        }`}
                      >
                        {showAnswerKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        <span>
                          {showAnswerKey ? 'លាក់អត្រាកំណែ (មិនបោះពុម្ព)' : 'ភ្ជាប់អត្រាកំណែ (Answer Key)'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handlePrintExamPaper}
                      className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>បោះពុម្ពវិញ្ញាសា (Print / PDF)</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Interactive Attached Files & Folder Explorer (Hidden on Print) */}
              {Array.isArray(viewingPaper.attachments) && viewingPaper.attachments.length > 0 && (
                <div className="no-print border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="px-3.5 py-2.5 bg-indigo-50/70 border-b border-indigo-100 flex items-center justify-between text-xs">
                    <span className="font-bold text-indigo-950 flex items-center gap-1.5">
                      <FolderOpen className="w-4 h-4 text-indigo-700" />
                      <span>
                        ឯកសារភ្ជាប់ ({viewingPaper.attachments.length} ឯកសារ)
                        {viewingPaper.folderName ? ` · Folder: ${viewingPaper.folderName}` : ''}
                      </span>
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                    {viewingPaper.attachments.map((att) => {
                      const previewable = canPreviewInline(att.mimeType, att.name);
                      const isActive = previewAttachment?.id === att.id;
                      return (
                        <div
                          key={att.id}
                          className={`px-3.5 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs ${
                            isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <FileIcon className="w-4 h-4 text-blue-800 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{att.name}</div>
                              <div className="text-[10px] text-slate-500 truncate font-mono">
                                {att.relativePath && att.relativePath !== att.name
                                  ? `${att.relativePath} · `
                                  : ''}
                                {formatFileSize(att.sizeBytes)}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {previewable && (
                              <button
                                type="button"
                                onClick={() => setPreviewAttachment(isActive ? null : att)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer flex items-center gap-1 ${
                                  isActive
                                    ? 'bg-blue-950 text-white'
                                    : 'bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200'
                                }`}
                              >
                                <Eye className="w-3 h-3" />
                                <span>{isActive ? 'បិទមើល' : 'មើលផ្ទាល់'}</span>
                              </button>
                            )}
                            <a
                              href={`${att.fileUrl}?download=1`}
                              download={att.name}
                              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold flex items-center gap-1"
                            >
                              <Download className="w-3 h-3" />
                              <span>ទាញយក</span>
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {previewAttachment && (
                    <div className="border-t border-slate-200 p-3 bg-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                        <span>កំពុងបង្ហាញ៖ {previewAttachment.name}</span>
                        <button
                          type="button"
                          onClick={() => setPreviewAttachment(null)}
                          className="text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          បិទផ្ទាំងមើល
                        </button>
                      </div>
                      {previewAttachment.mimeType.startsWith('image/') ? (
                        <img
                          src={previewAttachment.fileUrl}
                          alt={previewAttachment.name}
                          className="max-h-96 mx-auto rounded-lg border border-slate-200 bg-white object-contain"
                        />
                      ) : previewAttachment.mimeType.startsWith('audio/') ? (
                        <audio controls src={previewAttachment.fileUrl} className="w-full" />
                      ) : previewAttachment.mimeType.startsWith('video/') ? (
                        <video controls src={previewAttachment.fileUrl} className="w-full max-h-96 rounded-lg" />
                      ) : (
                        <iframe
                          src={previewAttachment.fileUrl}
                          title={previewAttachment.name}
                          className="w-full h-96 rounded-lg border border-slate-300 bg-white"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* OFFICIAL PRINTABLE A4 EXAM PAPER SHEET */}
              <div
                id="official-print-sheet"
                className="print-sheet font-khmer text-slate-950 bg-white w-full max-w-[210mm] mx-auto p-5 sm:p-10 rounded-xl border border-slate-300 shadow-xs print:rounded-none print:border-none print:shadow-none print:p-0 print:max-w-none box-border"
              >
                {/* 1. Standard MoEYS Header (3-Column Grid) */}
                <div className="grid grid-cols-3 items-start gap-2 pb-3">
                  {/* Left: Ministry & School */}
                  <div className="text-left space-y-0.5">
                    <div className="font-moul text-[10.5px] sm:text-xs font-bold text-slate-950 leading-[1.85]">
                      ក្រសួងអប់រំ យុវជន និងកីឡា
                    </div>
                    <div className="text-[11px] sm:text-xs text-slate-800 leading-relaxed">
                      មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកំពង់ចាម
                    </div>
                    <div className="text-[11px] sm:text-xs text-slate-800 leading-relaxed">
                      ការិយាល័យអប់រំ ស្រុកស្ទឹងត្រង់
                    </div>
                    <div className="font-moul text-[10.5px] sm:text-xs font-bold text-blue-950 leading-[1.85]">
                      វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
                    </div>
                  </div>

                  {/* Center: Official School Logo */}
                  <div className="flex items-center justify-center pt-1">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 aspect-square shrink-0 rounded-full bg-white overflow-hidden flex items-center justify-center">
                      <img
                        src={SCHOOL_LOGO_URL}
                        alt="Logo វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់"
                        className="w-full h-full object-contain rounded-full"
                      />
                    </div>
                  </div>

                  {/* Right: Kingdom Motto */}
                  <div className="text-center space-y-0.5 flex flex-col items-center">
                    <div className="font-moul text-[10.5px] sm:text-xs font-bold text-slate-950 leading-[1.85]">
                      ព្រះរាជាណាចក្រកម្ពុជា
                    </div>
                    <div className="font-moul text-[10.5px] sm:text-xs text-slate-950 leading-[1.85]">
                      ជាតិ សាសនា ព្រះមហាក្សត្រ
                    </div>
                    <div className="text-xs text-slate-800 tracking-widest leading-none pt-0.5">
                      ❖ ❖ ❖
                    </div>
                  </div>
                </div>

                {/* Double Official Rule */}
                <div className="border-t-2 border-b border-slate-900 h-1 mb-4"></div>

                {/* 2. Exam Paper Title & Metadata Banner */}
                <div className="text-center space-y-1 mb-4">
                  <div className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                    {CATEGORY_LABELS[viewingPaper.category]} · ឆ្នាំសិក្សា {viewingPaper.academicYear || '២០២៥-២០២៦'}
                  </div>
                  <h2 className="font-moul text-sm sm:text-base font-bold text-slate-950 leading-[1.95]">
                    {viewingPaper.title}
                  </h2>
                </div>

                {/* 3. Standard Exam Specification Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-800 text-xs mb-3 bg-slate-50/60 print:bg-white">
                  <div className="px-3 py-1.5 border-b sm:border-b-0 border-r border-slate-400">
                    <span className="text-slate-600">កម្រិត៖ </span>
                    <strong className="text-slate-950">{viewingPaper.gradeLevel}</strong>
                  </div>
                  <div className="px-3 py-1.5 border-b sm:border-b-0 sm:border-r border-slate-400">
                    <span className="text-slate-600">មុខវិជ្ជា៖ </span>
                    <strong className="text-slate-950">{viewingPaper.subjectName}</strong>
                  </div>
                  <div className="px-3 py-1.5 border-r border-slate-400">
                    <span className="text-slate-600">រយៈពេល៖ </span>
                    <strong className="text-slate-950 font-mono tabular-nums">{viewingPaper.durationMinutes} នាទី</strong>
                  </div>
                  <div className="px-3 py-1.5">
                    <span className="text-slate-600">ពិន្ទុពេញ៖ </span>
                    <strong className="text-slate-950 font-mono tabular-nums">{viewingPaper.totalPoints} ពិន្ទុ</strong>
                  </div>
                </div>

                {/* 4. Candidate Fill-In Box (Optional Toggle, Default ON) */}
                {showCandidateBox && (
                  <div className="border border-slate-800 px-3.5 py-2.5 text-xs mb-5 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-x-4 gap-y-2">
                      <div className="sm:col-span-2">
                        នាមត្រកូល និងនាមខ្លួន៖ ..............................................................
                      </div>
                      <div>ថ្នាក់ទី៖ ........................</div>
                      <div>លេខបន្ទប់៖ ......... លេខតុ៖ .........</div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-dashed border-slate-300 text-[11px] text-slate-700">
                      <span>សេចក្ដីណែនាំ៖ សិស្សមិនត្រូវគូសសញ្ញាសម្គាល់ផ្សេងៗលើសន្លឹកវិញ្ញាសាឡើយ។</span>
                      <span className="font-bold text-slate-900">ពិន្ទុទទួលបាន៖ ............... / {viewingPaper.totalPoints}</span>
                    </div>
                  </div>
                )}

                {/* 5. Main Exam Questions / Content */}
                {viewingPaper.contentMarkdown ? (
                  <div className="py-1 space-y-1">
                    {renderFormattedExamLines(viewingPaper.contentMarkdown)}
                  </div>
                ) : (
                  !printImageAttachments && (
                    <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg">
                      វិញ្ញាសានេះប្រើឯកសារភ្ជាប់ ({viewingPaper.attachments?.length || 0} ឯកសារ)
                    </div>
                  )
                )}

                {/* Print Uploaded Image Pages Cleanly When Enabled */}
                {printImageAttachments &&
                  Array.isArray(viewingPaper.attachments) &&
                  viewingPaper.attachments.filter((a) => a.mimeType?.startsWith('image/')).length > 0 && (
                    <div className="mt-4 space-y-4">
                      {viewingPaper.attachments
                        .filter((a) => a.mimeType?.startsWith('image/'))
                        .map((imgAtt) => (
                          <div key={imgAtt.id} className="break-inside-avoid text-center">
                            <img
                              src={imgAtt.fileUrl}
                              alt={imgAtt.name}
                              className="max-w-full max-h-[245mm] mx-auto object-contain border border-slate-200 print:border-none"
                            />
                          </div>
                        ))}
                    </div>
                  )}

                {/* 6. Official End Marker & Signature Block */}
                <div className="mt-8 pt-2">
                  <div className="text-center text-xs font-bold tracking-wider text-slate-700 mb-6">
                    —————— ចប់វិញ្ញាសា ——————
                  </div>

                  <div className="signature-block grid grid-cols-2 text-center text-xs pt-2">
                    <div className="space-y-1">
                      <div className="text-slate-700">បានឃើញ និងឯកភាព</div>
                      <div className="font-moul text-[11px] font-bold text-slate-950 leading-[1.85]">
                        នាយកវិទ្យាល័យ / ប្រធានក្រុមបច្ចេកទេស
                      </div>
                      <div className="h-16"></div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-slate-700">
                        ស្ទឹងត្រង់, {formatKhmerDate(getTodayLocalStr())}
                      </div>
                      <div className="font-moul text-[11px] font-bold text-slate-950 leading-[1.85]">
                        សាស្ត្រាចារ្យរៀបចំវិញ្ញាសា
                      </div>
                      <div className="h-14"></div>
                      {viewingPaper.createdBy && (
                        <div className="font-bold text-slate-900">{viewingPaper.createdBy}</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 7. Answer Key Section (Starts cleanly on a new page on print when enabled) */}
                {showAnswerKey && viewingPaper.answerKey && (
                  <div className="print-page-break mt-10 pt-6 border-t-2 border-dashed border-slate-400 print:border-none print:mt-0 print:pt-2">
                    <div className="text-center space-y-1 pb-3 mb-4 border-b-2 border-slate-900">
                      <div className="font-moul text-xs sm:text-sm font-bold text-blue-950 leading-[1.9]">
                        អត្រាកំណែវិញ្ញាសាផ្លូវការ (ANSWER KEY)
                      </div>
                      <div className="text-xs font-bold text-slate-800">
                        {viewingPaper.title} · {viewingPaper.gradeLevel} · {viewingPaper.subjectName} (ពិន្ទុពេញ៖ {viewingPaper.totalPoints})
                      </div>
                    </div>
                    <div className="space-y-1 bg-emerald-50/40 p-4 rounded-xl border border-emerald-200 print:bg-white print:p-0 print:border-none">
                      {renderFormattedExamLines(viewingPaper.answerKey)}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Add Exam Paper / Upload Files & Folders */}
      {isPaperModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSavePaper}
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 border border-slate-200 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  បន្ថែមវិញ្ញាសា និងឯកសារ / Folder ក្នុងធនាគារ
                </h3>
                <p className="text-[11px] text-slate-500">
                  ជ្រើសរើសឯកសារ (PDF, Word, Excel, PowerPoint, រូបភាព...) ឬជ្រើសរើស Folder ទាំងមូល
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPaperModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            {/* Drag & Drop + File/Folder Picker Area */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setIsDraggingOver(false);
                if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
                  const entries = await collectDroppedEntries(e.dataTransfer.items);
                  await handleUploadSelectedFiles(entries);
                } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  const list = Array.from(e.dataTransfer.files).map((file) => ({ file }));
                  await handleUploadSelectedFiles(list);
                }
              }}
              className={`rounded-2xl border-2 border-dashed p-4 transition-colors space-y-3 ${
                isDraggingOver
                  ? 'border-indigo-500 bg-indigo-50/70'
                  : 'border-slate-300 bg-slate-50/80'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center shrink-0">
                    {uploadingFiles ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <Upload className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {uploadingFiles
                        ? 'កំពុងផ្ទុកឯកសារឡើង Server...'
                        : 'អូសទម្លាក់ឯកសារ ឬ Folder មកទីនេះ'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      គាំទ្រ PDF, Word, Excel, PowerPoint, រូបភាព, ZIP, Text (ទំហំអតិបរមា 15MB/ឯកសារ)
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <input
                    ref={filePickerRef}
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.zip,.rar,image/*,audio/*,video/*"
                    className="hidden"
                    onChange={(e) => {
                      const list = Array.from(e.target.files || []).map((file) => ({ file }));
                      e.target.value = '';
                      handleUploadSelectedFiles(list);
                    }}
                  />
                  <input
                    ref={folderPickerRef}
                    type="file"
                    multiple
                    {...({ webkitdirectory: '', directory: '' } as any)}
                    className="hidden"
                    onChange={(e) => {
                      const list = Array.from(e.target.files || []).map((file) => ({
                        file,
                        relativePath: (file as any).webkitRelativePath || file.name,
                      }));
                      e.target.value = '';
                      handleUploadSelectedFiles(list);
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingFiles}
                    onClick={() => filePickerRef.current?.click()}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-blue-800" />
                    <span>ជ្រើសឯកសារ</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingFiles}
                    onClick={() => folderPickerRef.current?.click()}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>ជ្រើស Folder</span>
                  </button>
                </div>
              </div>

              {paperForm.attachments.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-40 overflow-y-auto">
                  {paperForm.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileIcon className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                        <span className="font-semibold text-slate-800 truncate">
                          {att.relativePath || att.name}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0">
                          ({formatFileSize(att.sizeBytes)})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPaperForm((prev) => ({
                            ...prev,
                            attachments: prev.attachments.filter((x) => x.id !== att.id),
                          }))
                        }
                        className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        title="ដកឯកសារចេញ"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ចំណងជើងវិញ្ញាសា / ឯកសារ *
                  </label>
                  <input
                    required
                    type="text"
                    value={paperForm.title}
                    onChange={(e) => setPaperForm({ ...paperForm, title: e.target.value })}
                    placeholder="ឧ. វិញ្ញាសាត្រៀមបាក់ឌុប រូបវិទ្យា..."
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ឈ្មោះ Folder (បើមាន)
                  </label>
                  <input
                    type="text"
                    value={paperForm.folderName}
                    onChange={(e) => setPaperForm({ ...paperForm, folderName: e.target.value })}
                    placeholder="ឧ. វិញ្ញាសាទី ១២..."
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ថ្នាក់</label>
                  <select
                    value={paperForm.gradeLevel}
                    onChange={(e) => setPaperForm({ ...paperForm, gradeLevel: e.target.value })}
                    className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {GRADE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">មុខវិជ្ជា</label>
                  <select
                    value={paperForm.subjectId}
                    onChange={(e) => setPaperForm({ ...paperForm, subjectId: e.target.value })}
                    className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nameKm}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ប្រភេទ</label>
                  <select
                    value={paperForm.category}
                    onChange={(e) => setPaperForm({ ...paperForm, category: e.target.value as ExamPaperCategory })}
                    className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">រយៈពេល (នាទី)</label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={paperForm.durationMinutes}
                    onChange={(e) => setPaperForm({ ...paperForm, durationMinutes: Number(e.target.value) || 60 })}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ពិន្ទុពេញ</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={paperForm.totalPoints}
                    onChange={(e) => setPaperForm({ ...paperForm, totalPoints: Number(e.target.value) || 100 })}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ខ្លឹមសារវិញ្ញាសា / កំណត់ចំណាំ {paperForm.attachments.length === 0 ? '*' : '(ស្រេចចិត្ត)'}
                </label>
                <textarea
                  required={paperForm.attachments.length === 0}
                  rows={4}
                  value={paperForm.contentMarkdown}
                  onChange={(e) => setPaperForm({ ...paperForm, contentMarkdown: e.target.value })}
                  placeholder="បញ្ចូលប្រធានបទ លំហាត់ ឬការណែនាំសម្រាប់ឯកសារ..."
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">អត្រាកំណែ / ចម្លើយគំរូ</label>
                <textarea
                  rows={2}
                  value={paperForm.answerKey}
                  onChange={(e) => setPaperForm({ ...paperForm, answerKey: e.target.value })}
                  placeholder="បញ្ចូលចម្លើយសង្ខេប..."
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsPaperModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                បោះបង់
              </button>
              <button
                type="submit"
                disabled={uploadingFiles}
                className="px-4 py-2 bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                រក្សាទុកក្នុងធនាគារ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Create Online MCQ Quiz */}
      {isQuizModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveQuiz}
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 border border-slate-200 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">បង្កើតតេស្តសាកល្បងអនឡាញ MCQ</h3>
              <button type="button" onClick={() => setIsQuizModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">ចំណងជើងតេស្ត *</label>
                <input
                  required
                  type="text"
                  value={quizTitle}
                  onChange={(e) => setQuizTitle(e.target.value)}
                  placeholder="ឧ. តេស្តគីមីវិទ្យា ថ្នាក់ទី ១២..."
                  className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ថ្នាក់</label>
                <select
                  value={quizGrade}
                  onChange={(e) => setQuizGrade(e.target.value)}
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">មុខវិជ្ជា</label>
                <select
                  value={quizSubjectId}
                  onChange={(e) => setQuizSubjectId(e.target.value)}
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameKm}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ប្រភេទ</label>
                <select
                  value={quizCategory}
                  onChange={(e) => setQuizCategory(e.target.value as ExamPaperCategory)}
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">រយៈពេល (នាទី)</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={quizDuration}
                  onChange={(e) => setQuizDuration(Number(e.target.value) || 15)}
                  className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              {quizQuestions.map((q, qIdx) => (
                <div key={q.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-950">សំណួរទី {qIdx + 1}</span>
                    {quizQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setQuizQuestions(quizQuestions.filter((_, i) => i !== qIdx))}
                        className="text-rose-600 text-[11px] font-bold cursor-pointer"
                      >
                        លុប
                      </button>
                    )}
                  </div>
                  <input
                    required
                    type="text"
                    value={q.prompt}
                    onChange={(e) => {
                      const next = [...quizQuestions];
                      next[qIdx] = { ...next[qIdx], prompt: e.target.value };
                      setQuizQuestions(next);
                    }}
                    placeholder="សរសេរសំណួរ..."
                    className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => (
                      <div key={oIdx} className="flex items-center gap-1.5">
                        <input
                          type="radio"
                          name={`correct-${q.id}`}
                          checked={q.correctIndex === oIdx}
                          onChange={() => {
                            const next = [...quizQuestions];
                            next[qIdx] = { ...next[qIdx], correctIndex: oIdx };
                            setQuizQuestions(next);
                          }}
                          title="ជ្រើសជាចម្លើយត្រឹមត្រូវ"
                        />
                        <input
                          required
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const next = [...quizQuestions];
                            const opts = [...next[qIdx].options] as [string, string, string, string];
                            opts[oIdx] = e.target.value;
                            next[qIdx] = { ...next[qIdx], options: opts };
                            setQuizQuestions(next);
                          }}
                          placeholder={`ជម្រើស ${String.fromCharCode(65 + oIdx)}`}
                          className="flex-1 text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setQuizQuestions([
                    ...quizQuestions,
                    {
                      id: `qq-${Date.now()}-${quizQuestions.length}`,
                      prompt: '',
                      options: ['', '', '', ''],
                      correctIndex: 0,
                      explanation: '',
                    },
                  ])
                }
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg cursor-pointer"
              >
                + បន្ថែមសំណួរថ្មី
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsQuizModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                បោះបង់
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-950 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                បោះពុម្ពផ្សាយតេស្ត MCQ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: AI Exam & Quiz Generator */}
      {isAiModalOpen && isStaff && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <form
            onSubmit={handleGenerateWithAi}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 border border-slate-200 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-950 text-amber-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">បង្កើតវិញ្ញាសា ឬតេស្ត MCQ ដោយ AI</h3>
                  <p className="text-[11px] text-slate-500">
                    បង្កើតខ្លឹមសារសំណួរ និងអត្រាកំណែជាភាសាខ្មែរ រួចបញ្ជូនទៅទម្រង់កែសម្រួលមុនរក្សាទុក
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAiModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {aiError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setAiGenMode('paper')}
                className={`py-2 px-3 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  aiGenMode === 'paper' ? 'bg-blue-950 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                វិញ្ញាសាប្រឡង + អត្រាកំណែ
              </button>
              <button
                type="button"
                onClick={() => setAiGenMode('quiz')}
                className={`py-2 px-3 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  aiGenMode === 'quiz' ? 'bg-blue-950 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                តេស្ត MCQ អនឡាញ
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">កម្រិតថ្នាក់</label>
                <select
                  value={aiGradeLevel}
                  onChange={(e) => setAiGradeLevel(e.target.value)}
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">មុខវិជ្ជា</label>
                <select
                  value={aiSubjectId}
                  onChange={(e) => setAiSubjectId(e.target.value)}
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameKm}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ប្រភេទវិញ្ញាសា</label>
                <select
                  value={aiCategory}
                  onChange={(e) => setAiCategory(e.target.value as ExamPaperCategory)}
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ប្រធានបទ ឬជំពូកមេរៀន *
              </label>
              <input
                required
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="ឧ. អាំងតេក្រាល និងប្រូបាប៊ីលីតេ ឬ ចលនារង្វិល និងអគ្គិសនី..."
                className="w-full text-xs px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>

            {aiGenMode === 'quiz' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ចំនួនសំណួរពហុជ្រើសរើស (3 – 10 សំណួរ)
                </label>
                <input
                  type="number"
                  min={3}
                  max={10}
                  value={aiCount}
                  onChange={(e) => setAiCount(Math.min(10, Math.max(3, Number(e.target.value) || 5)))}
                  className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono tabular-nums"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ពិន្ទុពេញសរុប (10 – 200)
                </label>
                <input
                  type="number"
                  min={10}
                  max={200}
                  value={aiTotalPoints}
                  onChange={(e) =>
                    setAiTotalPoints(Math.min(200, Math.max(10, Number(e.target.value) || 100)))
                  }
                  className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono tabular-nums"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsAiModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl whitespace-nowrap cursor-pointer"
              >
                បោះបង់
              </button>
              <button
                type="submit"
                disabled={aiLoading || !aiTopic.trim()}
                className="px-4 py-2 bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {aiLoading ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-400" />
                )}
                <span>{aiLoading ? 'AI កំពុងរៀបចំ...' : 'បង្កើតឥឡូវនេះ'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Study Flashcards & Key Formulas Deck */}
      {flashcardDeck && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 border border-slate-200 shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-600" />
                  <span>បណ្ណរំលឹកមេរៀន (Study Flashcards)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{flashcardDeck.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setFlashcardDeck(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {flashcardDeck.summaryKm && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed">
                {flashcardDeck.summaryKm}
              </div>
            )}

            {flashcardDeck.flashcards[flashcardIndex] && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setFlashcardFlipped((prev) => !prev)}
                  className={`w-full min-h-[170px] p-5 rounded-2xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                    flashcardFlipped
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-blue-950 border-blue-950 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums opacity-80">
                    <span>
                      {flashcardFlipped ? 'ចម្លើយ & រូបមន្ត' : 'សំណួរ / គំនិតស្នូល'}
                    </span>
                    <span>
                      {flashcardIndex + 1} / {flashcardDeck.flashcards.length}
                    </span>
                  </div>
                  <div className="text-sm font-bold leading-relaxed">
                    {flashcardFlipped
                      ? flashcardDeck.flashcards[flashcardIndex].backKm
                      : flashcardDeck.flashcards[flashcardIndex].frontKm}
                  </div>
                  <div className="flex items-center justify-between text-[11px] opacity-80">
                    <span>
                      {flashcardFlipped && flashcardDeck.flashcards[flashcardIndex].tipKm
                        ? `គន្លឹះប្រឡង៖ ${flashcardDeck.flashcards[flashcardIndex].tipKm}`
                        : 'ចុចលើបណ្ណដើម្បីបង្វិលមើលចម្លើយ'}
                    </span>
                    <RotateCw className="w-3.5 h-3.5 shrink-0" />
                  </div>
                </button>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={flashcardIndex === 0}
                    onClick={() => {
                      setFlashcardIndex((i) => Math.max(0, i - 1));
                      setFlashcardFlipped(false);
                    }}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>មុន</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlashcardFlipped((prev) => !prev)}
                    className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    បង្វិលបណ្ណ
                  </button>
                  <button
                    type="button"
                    disabled={flashcardIndex >= flashcardDeck.flashcards.length - 1}
                    onClick={() => {
                      setFlashcardIndex((i) => Math.min(flashcardDeck.flashcards.length - 1, i + 1));
                      setFlashcardFlipped(false);
                    }}
                    className="px-3.5 py-2 bg-blue-950 hover:bg-blue-900 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <span>បន្ទាប់</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {flashcardDeck.keyFormulas.length > 0 && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs">
                <div className="font-bold text-slate-900">រូបមន្ត និងចំណុចគន្លឹះត្រូវចាំ</div>
                <ul className="list-disc pl-5 space-y-1 text-slate-700">
                  {flashcardDeck.keyFormulas.map((kf, idx) => (
                    <li key={idx}>{kf}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Adaptive Weak-Subject Practice Quiz */}
      {isAdaptiveModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <form
            onSubmit={handleGenerateAdaptivePractice}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Target className="w-4 h-4 text-amber-600" />
                  <span>តេស្តបំប៉នតាមចំណុចខ្សោយ (Adaptive AI)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  វិភាគពិន្ទុប្រឡង & តេស្តអនឡាញកន្លងមក ដើម្បីបង្កើតលំហាត់ពង្រឹងចំមុខវិជ្ជាខ្សោយ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAdaptiveModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {weakSubjectsSummary.length > 0 && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs">
                <div className="font-bold text-slate-800">មុខវិជ្ជាគួរពង្រឹងបន្ថែម (ពីទិន្នន័យពិត)</div>
                <div className="space-y-1">
                  {weakSubjectsSummary.slice(0, 4).map((w) => (
                    <div key={w.subjectName} className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-700">{w.subjectName}</span>
                      <span className="font-mono tabular-nums font-bold text-rose-700">
                        មធ្យម {w.avgPercent}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ជ្រើសរើសមុខវិជ្ជាចង់បំប៉ន
              </label>
              <select
                value={adaptiveTargetSubject}
                onChange={(e) => setAdaptiveTargetSubject(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.nameKm}>
                    {s.nameKm}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ចំនួនសំណួរអនុវត្ត (4 – 8 សំណួរ)
              </label>
              <input
                type="number"
                min={4}
                max={8}
                value={adaptiveCount}
                onChange={(e) => setAdaptiveCount(Math.min(8, Math.max(4, Number(e.target.value) || 5)))}
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono tabular-nums"
              />
            </div>

            {adaptiveError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{adaptiveError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsAdaptiveModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                បោះបង់
              </button>
              <button
                type="submit"
                disabled={adaptiveLoading}
                className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {adaptiveLoading ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-400" />
                )}
                <span>{adaptiveLoading ? 'AI កំពុងរៀបចំ...' : 'ចាប់ផ្ដើមតេស្តបំប៉ន AI'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
