import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  LayoutDashboard,
  CalendarCheck2,
  FileSpreadsheet,
  Award,
  CalendarDays,
  Users,
  GraduationCap,
  School,
  BookOpen,
  CalendarRange,
  Sparkles,
  Send,
  Database,
  ShieldCheck,
  X,
  CornerDownLeft,
  PanelLeft,
  UserCircle2,
  BarChart3,
  UserCheck,
  CalendarOff,
  Library,
  DoorOpen,
  ClipboardCheck,
  QrCode,
  Megaphone,
  HandHeart,
  MessagesSquare,
  Trophy,
  ScanLine,
  BookOpenCheck,
  Bot,
  HelpCircle,
} from 'lucide-react';
import { NavTab } from './Sidebar.tsx';
import { Student } from '../types/index.ts';

interface DesktopCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (tab: NavTab) => void;
  onToggleSidebar: () => void;
  students: Student[];
}

interface CommandItem {
  id: string;
  label: string;
  sublabel: string;
  shortcut?: string;
  icon: React.ElementType;
  action: () => void;
  keywords: string;
}

export const DesktopCommandPalette: React.FC<DesktopCommandPaletteProps> = ({
  isOpen,
  onClose,
  onSelectTab,
  onToggleSidebar,
  students,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const commands: CommandItem[] = useMemo(
    () => [
      {
        id: 'tab-dashboard',
        label: 'ផ្ទាំងគ្រប់គ្រង (Dashboard)',
        sublabel: 'ទិដ្ឋភាពទូទៅ និងស្ថិតិប្រចាំថ្ងៃ',
        shortcut: 'Alt+1',
        icon: LayoutDashboard,
        action: () => onSelectTab('dashboard'),
        keywords: 'dashboard home overview ផ្ទាំងគ្រប់គ្រង ដើម',
      },
      {
        id: 'tab-portal',
        label: 'ផតថលអាណាព្យាបាល & សិស្ស (Parent & Student Portal)',
        sublabel: 'ពិនិត្យវត្តមាន ពិន្ទុ កាលវិភាគ និងសុំច្បាប់ផ្ទាល់ខ្លួន',
        icon: UserCircle2,
        action: () => onSelectTab('portal'),
        keywords: 'portal parent student អាណាព្យាបាល សិស្ស ផតថល',
      },
      {
        id: 'tab-user-manual',
        label: 'សៀវភៅណែនាំការប្រើប្រាស់ប្រព័ន្ធ (User Handbook)',
        sublabel: 'មគ្គុទ្ទេសក៍សម្រាប់អ្នកចាប់ផ្ដើមដំបូង ផ្លូវកាត់ និងបោះពុម្ព A4',
        icon: HelpCircle,
        action: () => onSelectTab('user_manual'),
        keywords: 'manual handbook guide help tutorial beginner សៀវភៅណែនាំ របៀបប្រើ ជំនួយ',
      },
      {
        id: 'tab-noticeboard',
        label: 'ក្ដារប្រកាស & សេចក្ដីជូនដំណឹង (Noticeboard)',
        sublabel: 'សេចក្ដីប្រកាសផ្លូវការ ខ្ទាស់ព័ត៌មាន និងផ្សព្វផ្សាយ Telegram',
        icon: Megaphone,
        action: () => onSelectTab('noticeboard'),
        keywords: 'noticeboard announcement bulletin ប្រកាស ជូនដំណឹង ព័ត៌មាន',
      },
      {
        id: 'tab-analytics',
        label: 'ការវិភាគលទ្ធផល & សិស្សប្រឈម (Academic Analytics)',
        sublabel: 'អត្រាជាប់ ប្រៀបធៀបថ្នាក់ និងប្រកាសអាសន្នសិស្សប្រឈម',
        icon: BarChart3,
        action: () => onSelectTab('analytics'),
        keywords: 'analytics warning at-risk វិភាគ សិស្សប្រឈម',
      },
      {
        id: 'tab-teacher-att',
        label: 'វត្តមានគ្រូបង្រៀន & ជំនួសម៉ោង (Teacher Attendance)',
        sublabel: 'វត្តមានគ្រូ ម៉ោងបង្រៀន និងការជំនួសម៉ោង',
        icon: UserCheck,
        action: () => onSelectTab('teacher_attendance'),
        keywords: 'teacher attendance substitute វត្តមានគ្រូ ជំនួសម៉ោង',
      },
      {
        id: 'tab-leaves',
        label: 'ការសុំច្បាប់អនឡាញ & ថ្ងៃឈប់សម្រាក (Leaves & Holidays)',
        sublabel: 'ទទួល/អនុម័តច្បាប់ និងប្រតិទិនឈប់សម្រាក',
        icon: CalendarOff,
        action: () => onSelectTab('leaves_holidays'),
        keywords: 'leave holiday calendar សុំច្បាប់ ឈប់សម្រាក បុណ្យជាតិ',
      },
      {
        id: 'tab-library',
        label: 'បណ្ណាល័យ & សៀវភៅពុម្ព (Library & Lending)',
        sublabel: 'គ្រប់គ្រងស្ដុកសៀវភៅ និងការខ្ចី-សង',
        icon: Library,
        action: () => onSelectTab('library'),
        keywords: 'library textbook borrow បណ្ណាល័យ សៀវភៅ ខ្ចីសង',
      },
      {
        id: 'tab-scholarships',
        label: 'អាហារូបករណ៍ & ជំនួយសិក្សា (Scholarships & Aid)',
        sublabel: 'តាមដានសិស្សទទួលអាហារូបករណ៍ ប្រាក់ឧបត្ថម្ភ កង់ និងឯកសណ្ឋាន',
        icon: HandHeart,
        action: () => onSelectTab('scholarships'),
        keywords: 'scholarship aid poor student grant អាហារូបករណ៍ ជំនួយ ក្រីក្រ',
      },
      {
        id: 'tab-ai-advisor',
        label: 'ជំនួយការ AI ប្រចាំសាលារៀន (School-Wide AI)',
        sublabel: 'សួរគ្រប់ព័ត៌មានអំពីសាលា ថ្នាក់ គ្រូ សិស្ស កាលវិភាគ បណ្ណាល័យ ប្រឡង និងមតិយោបល់',
        icon: Bot,
        action: () => onSelectTab('ai_advisor'),
        keywords: 'ai advisor gemini school q&a assistant ជំនួយការ សួរ ឆ្លើយ សាលា មតិយោបល់',
      },
      {
        id: 'tab-attendance',
        label: 'កត់ត្រាវត្តមានសិស្ស (Daily Attendance)',
        sublabel: 'កត់ត្រាវត្តមាន ៥ កម្រិត និងស្កេន QR',
        shortcut: 'Alt+2',
        icon: CalendarCheck2,
        action: () => onSelectTab('attendance'),
        keywords: 'attendance qr វត្តមាន អវត្តមាន',
      },
      {
        id: 'tab-gate-kiosk',
        label: 'ស្ថានីយស្កេនកាតខ្លោងទ្វារ (Gate QR Kiosk)',
        sublabel: 'ស្កេនកាតសិស្សចេញ-ចូលខ្លោងទ្វារ កំណត់ម៉ោងយឺត និងផ្ញើដំណឹង',
        icon: ScanLine,
        action: () => onSelectTab('gate_kiosk'),
        keywords: 'gate kiosk qr barcode check in out ខ្លោងទ្វារ ស្កេនកាត',
      },
      {
        id: 'tab-reports',
        label: 'របាយការណ៍វត្តមាន (Attendance Reports)',
        sublabel: 'របាយការណ៍ប្រចាំខែ បោះពុម្ព A4 & Excel',
        shortcut: 'Alt+3',
        icon: FileSpreadsheet,
        action: () => onSelectTab('attendance_reports'),
        keywords: 'reports excel print របាយការណ៍ បោះពុម្ព',
      },
      {
        id: 'tab-executive-report',
        label: 'របាយការណ៍ផ្លូវការ ១-ចុច (Executive Report Pack)',
        sublabel: 'បូកសរុបប្រចាំខែ/ឆមាស ៤ ផ្ទាំង Excel និង A4 Print',
        icon: ClipboardCheck,
        action: () => onSelectTab('executive_report'),
        keywords: 'executive monthly semester report pack របាយការណ៍ផ្លូវការ',
      },
      {
        id: 'tab-grades',
        label: 'ពិន្ទុ និងការប្រឡង (Grades & Exams)',
        sublabel: 'បញ្ចូលពិន្ទុ ចំណាត់ថ្នាក់ និងប័ណ្ណសរសើរ',
        shortcut: 'Alt+4',
        icon: Award,
        action: () => onSelectTab('grades'),
        keywords: 'grades exam score rank ពិន្ទុ ប្រឡង ចំណាត់ថ្នាក់',
      },
      {
        id: 'tab-exam-bank',
        label: 'ធនាគារវិញ្ញាសា & ប្រឡងសាកល្បងអនឡាញ (Exam Bank & Quiz)',
        sublabel: 'ទាញយក/បោះពុម្ពវិញ្ញាសា បាក់ឌុប ឌីប្លូម និងធ្វើតេស្ត MCQ លើប្រព័ន្ធ',
        icon: BookOpenCheck,
        action: () => onSelectTab('exam_bank'),
        keywords: 'exam bank quiz practice bacii diploma វិញ្ញាសា តេស្តអនឡាញ ប្រឡងសាកល្បង',
      },
      {
        id: 'tab-pt-meetings',
        label: 'ជំនួបអាណាព្យាបាល & សំណើតវ៉ាពិន្ទុ (Meetings & Appeals)',
        sublabel: 'ណាត់ជួបគ្រូ-អាណាព្យាបាល កំណត់ហេតុប្រជុំ និងពិនិត្យពិន្ទុឡើងវិញ',
        icon: MessagesSquare,
        action: () => onSelectTab('pt_meetings'),
        keywords: 'meeting parent appeal grade score ណាត់ជួប អាណាព្យាបាល តវ៉ាពិន្ទុ',
      },
      {
        id: 'tab-exam-rooms',
        label: 'បន្ទប់ប្រឡង & លេខតុបេក្ខជន (Exam Rooms)',
        sublabel: 'រៀបចំបន្ទប់ប្រឡង លេខតុ គ្រូអនុរក្ស និងស្លាកលេខតុ',
        icon: DoorOpen,
        action: () => onSelectTab('exam_rooms'),
        keywords: 'exam room seat number proctor បន្ទប់ប្រឡង លេខតុ អនុរក្ស',
      },
      {
        id: 'tab-timetable',
        label: 'កាលវិភាគសិក្សា (Weekly Timetable)',
        sublabel: 'កាលវិភាគបង្រៀនប្រចាំសប្តាហ៍',
        shortcut: 'Alt+5',
        icon: CalendarDays,
        action: () => onSelectTab('timetable'),
        keywords: 'timetable schedule កាលវិភាគ',
      },
      {
        id: 'tab-students',
        label: 'គ្រប់គ្រងសិស្ស (Student Directory)',
        sublabel: `បញ្ជីឈ្មោះសិស្សសរុប (${students.length} នាក់) · កាតសិស្ស · វិញ្ញាបនបត្រ`,
        shortcut: 'Alt+6',
        icon: Users,
        action: () => onSelectTab('students'),
        keywords: 'students directory id card សិស្ស កាត',
      },
      {
        id: 'tab-teachers',
        label: 'គ្រប់គ្រងគ្រូបង្រៀន (Teachers)',
        sublabel: 'បញ្ជីគ្រូបង្រៀន និងបុគ្គលិកសិក្សា',
        shortcut: 'Alt+7',
        icon: GraduationCap,
        action: () => onSelectTab('teachers'),
        keywords: 'teachers staff គ្រូបង្រៀន',
      },
      {
        id: 'tab-classes',
        label: 'ថ្នាក់ និងបន្ទប់រៀន (Classes)',
        sublabel: 'គ្រប់គ្រងថ្នាក់ទី ៧ ដល់ទី ១២',
        shortcut: 'Alt+8',
        icon: School,
        action: () => onSelectTab('classes'),
        keywords: 'classes room ថ្នាក់រៀន បន្ទប់',
      },
      {
        id: 'tab-subjects',
        label: 'មុខវិជ្ជាសិក្សា (Subjects)',
        sublabel: 'កម្មវិធីសិក្សា និងម៉ោងបង្រៀន',
        icon: BookOpen,
        action: () => onSelectTab('subjects'),
        keywords: 'subjects curriculum មុខវិជ្ជា',
      },
      {
        id: 'tab-academic-year',
        label: 'ឆ្នាំសិក្សា (Academic Years)',
        sublabel: 'គ្រប់គ្រងឆ្នាំសិក្សា និងឆមាស',
        icon: CalendarRange,
        action: () => onSelectTab('academic_year'),
        keywords: 'academic year term ឆ្នាំសិក្សា',
      },
      {
        id: 'tab-behavior',
        label: 'វិន័យ & លើកទឹកចិត្ត (Behavior)',
        sublabel: 'កំណត់ត្រាមារយាទ និងការសរសើរសិស្ស',
        icon: Sparkles,
        action: () => onSelectTab('behavior'),
        keywords: 'behavior discipline merits វិន័យ មារយាទ',
      },
      {
        id: 'tab-clubs',
        label: 'ក្លឹបសិក្សា សិស្សពូកែ & សកម្មភាព (Clubs & Olympiad)',
        sublabel: 'ក្លឹប STEM កីឡា អក្សរសាស្ត្រ សមាជិក និងកំណត់ត្រាមេដាយ',
        icon: Trophy,
        action: () => onSelectTab('clubs'),
        keywords: 'club olympiad stem medal sports award ក្លឹប សិស្សពូកែ មេដាយ',
      },
      {
        id: 'tab-qr-verify',
        label: 'ផ្ទៀងផ្ទាត់ QR ឯកសារផ្លូវការ (QR Verification)',
        sublabel: 'ស្កេនកាមេរ៉ា ផ្ទៀងផ្ទាត់កាតសិស្ស វិញ្ញាបនបត្រ និងគ្រប់គ្រងបញ្ជី QR',
        icon: QrCode,
        action: () => onSelectTab('qr_verify'),
        keywords: 'qr verify certificate card ផ្ទៀងផ្ទាត់ កាត វិញ្ញាបនបត្រ',
      },
      {
        id: 'tab-telegram',
        label: 'Telegram Bot & ជូនដំណឹង (@stschoolsystem_bot)',
        sublabel: 'កំណត់ Telegram Bot ផ្ញើសារសាកល្បង និងប្រវត្តិជូនដំណឹង',
        shortcut: 'Alt+T',
        icon: Send,
        action: () => onSelectTab('telegram'),
        keywords: 'telegram bot alert notification ជូនដំណឹង សារ',
      },
      {
        id: 'tab-security',
        label: 'Database & សុវត្ថិភាព (Backup)',
        sublabel: 'បម្រុងទុកទិន្នន័យ និងកំណត់ហេតុប្រព័ន្ធ',
        icon: Database,
        action: () => onSelectTab('security_db'),
        keywords: 'database backup security audit ទិន្នន័យ',
      },
      {
        id: 'tab-users',
        label: 'គ្រប់គ្រង Admin & Users',
        sublabel: 'គណនីប្រើប្រាស់ និងលេខកូដសម្ងាត់រួម',
        icon: ShieldCheck,
        action: () => onSelectTab('users'),
        keywords: 'users admin password អ្នកប្រើប្រាស់',
      },
      {
        id: 'action-sidebar',
        label: 'បង្រួម ឬពង្រីកម៉ឺនុយចំហៀង (Toggle Sidebar)',
        sublabel: 'ពង្រីកផ្ទៃការងារលើអេក្រង់កុំព្យូទ័រឱ្យកាន់តែទូលាយ',
        shortcut: 'Alt+B',
        icon: PanelLeft,
        action: onToggleSidebar,
        keywords: 'sidebar collapse expand desktop ម៉ឺនុយ ពង្រីក',
      },
    ],
    [onSelectTab, onToggleSidebar, students.length]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.sublabel.toLowerCase().includes(q) ||
        c.keywords.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.max(filtered.length, 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + Math.max(filtered.length, 1)) % Math.max(filtered.length, 1));
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].action();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 pt-16 sm:pt-24 px-4 font-khmer no-print"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-amber-300/60 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
          <Search className="w-4 h-4 text-blue-900 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ស្វែងរកម៉ឺនុយ ឬមុខងារលើកុំព្យូទ័រ... (ឧ. វត្តមាន, ពិន្ទុ, Telegram)"
            className="flex-1 bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
            aria-label="បិទ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 p-1.5">
          {filtered.map((item, idx) => {
            const Icon = item.icon;
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => {
                  item.action();
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-950 text-white'
                    : 'text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 text-blue-900'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{item.label}</div>
                    <div
                      className={`text-[10px] truncate ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {item.sublabel}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.shortcut && (
                    <kbd
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded ${
                        isSelected
                          ? 'bg-slate-800 text-amber-300 border border-slate-700'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {item.shortcut}
                    </kbd>
                  )}
                  {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-amber-300" />}
                </div>
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400">
              មិនមានមុខងារដែលត្រូវនឹង «{query}» ទេ
            </div>
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
          <span>ប្រើ ↑ ↓ ដើម្បីជ្រើស · Enter ដើម្បីបើក</span>
          <span>ESC ដើម្បីបិទ</span>
        </div>
      </div>
    </div>
  );
};
