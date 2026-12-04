import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  CalendarCheck2,
  FileSpreadsheet,
  Users,
  GraduationCap,
  School,
  BookOpen,
  CalendarDays,
  Award,
  CalendarRange,
  Send,
  Database,
  ShieldCheck,
  Sparkles,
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
  ChevronDown,
  Search,
  X,
} from 'lucide-react';
import { UserRole } from '../types/index.ts';
import { SCHOOL_LOGO_URL } from '../utils/schoolLogo.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export type NavTab =
  | 'dashboard'
  | 'portal'
  | 'noticeboard'
  | 'analytics'
  | 'ai_advisor'
  | 'attendance'
  | 'gate_kiosk'
  | 'attendance_reports'
  | 'executive_report'
  | 'teacher_attendance'
  | 'leaves_holidays'
  | 'library'
  | 'scholarships'
  | 'grades'
  | 'exam_bank'
  | 'pt_meetings'
  | 'exam_rooms'
  | 'timetable'
  | 'students'
  | 'teachers'
  | 'classes'
  | 'subjects'
  | 'academic_year'
  | 'behavior'
  | 'clubs'
  | 'qr_verify'
  | 'telegram'
  | 'security_db'
  | 'users'
  | 'user_manual';

export type NavGroupId =
  | 'overview'
  | 'attendance'
  | 'academics'
  | 'reports'
  | 'people'
  | 'settings';

export interface NavGroupMeta {
  id: NavGroupId;
  label: string;
}

export interface NavItemConfig {
  id: NavTab;
  group: NavGroupId;
  label: string;
  description: string;
  keywords: string;
  icon: React.ElementType;
  allowedRoles: UserRole[];
  isHighlighted?: boolean;
}

export const NAV_GROUPS: NavGroupMeta[] = [
  { id: 'overview', label: 'ទិដ្ឋភាពទូទៅ & ទំនាក់ទំនង' },
  { id: 'attendance', label: 'វត្តមាន & វិន័យប្រចាំថ្ងៃ' },
  { id: 'academics', label: 'ការសិក្សា ពិន្ទុ & ប្រឡង' },
  { id: 'reports', label: 'របាយការណ៍ & ផ្ទៀងផ្ទាត់' },
  { id: 'people', label: 'សិស្ស គ្រូ & សេវាសាលា' },
  { id: 'settings', label: 'ការកំណត់ & ជំនួយប្រព័ន្ធ' },
];

export const NAV_ITEMS: NavItemConfig[] = [
  // 1. Overview & Communication
  {
    id: 'dashboard',
    group: 'overview',
    label: 'ផ្ទាំងគ្រប់គ្រង',
    description: 'ទិដ្ឋភាពសង្ខេបប្រចាំថ្ងៃ ស្ថិតិសិស្ស វត្តមាន និងផ្លូវកាត់ការងារ',
    keywords: 'dashboard home overview ផ្ទាំងគ្រប់គ្រង ដើម',
    icon: LayoutDashboard,
    allowedRoles: ['admin', 'director', 'teacher'],
  },
  {
    id: 'portal',
    group: 'overview',
    label: 'ផតថលអាណាព្យាបាល & សិស្ស',
    description: 'ពិនិត្យលទ្ធផលសិក្សា វត្តមាន កាលវិភាគ និងសុំច្បាប់ផ្ទាល់ខ្លួន',
    keywords: 'portal parent student អាណាព្យាបាល សិស្ស ផតថល',
    icon: UserCircle2,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'noticeboard',
    group: 'overview',
    label: 'ក្ដារប្រកាស & ជូនដំណឹង',
    description: 'សេចក្ដីប្រកាសផ្លូវការ និងព័ត៌មានសំខាន់ៗប្រចាំសាលា',
    keywords: 'noticeboard announcement ប្រកាស ជូនដំណឹង',
    icon: Megaphone,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'ai_advisor',
    group: 'overview',
    label: 'ជំនួយការ AI ប្រចាំសាលា',
    description: 'សួរឆ្លើយទិន្នន័យសាលា បង្កើតមតិយោបល់ និងវិភាគឯកសារ',
    keywords: 'ai advisor chat assistant ជំនួយការ សួរឆ្លើយ',
    icon: Bot,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },

  // 2. Daily Attendance & Discipline
  {
    id: 'attendance',
    group: 'attendance',
    label: 'កត់ត្រាវត្តមានសិស្ស',
    description: 'កត់ត្រាវត្តមានប្រចាំថ្ងៃ ស្កេនកាត QR និងផ្ញើដំណឹងទៅអាណាព្យាបាល',
    keywords: 'attendance daily វត្តមាន អវត្តមាន កត់ត្រា',
    icon: CalendarCheck2,
    isHighlighted: true,
    allowedRoles: ['admin', 'director', 'teacher'],
  },
  {
    id: 'gate_kiosk',
    group: 'attendance',
    label: 'ស្ថានីយស្កេនខ្លោងទ្វារ QR',
    description: 'ស្កេនកាតសិស្សចេញ-ចូលខ្លោងទ្វារ និងកត់ត្រាការមកយឺតស្វ័យប្រវត្តិ',
    keywords: 'gate kiosk qr scan ខ្លោងទ្វារ ស្កេន',
    icon: ScanLine,
    allowedRoles: ['admin', 'director', 'teacher'],
  },
  {
    id: 'teacher_attendance',
    group: 'attendance',
    label: 'វត្តមានគ្រូ & ជំនួសម៉ោង',
    description: 'តាមដានវត្តមានគ្រូបង្រៀន និងរៀបចំគ្រូជំនួសម៉ោង',
    keywords: 'teacher attendance substitute វត្តមានគ្រូ ជំនួសម៉ោង',
    icon: UserCheck,
    allowedRoles: ['admin', 'director', 'teacher'],
  },
  {
    id: 'leaves_holidays',
    group: 'attendance',
    label: 'សុំច្បាប់ & ថ្ងៃឈប់សម្រាក',
    description: 'ទទួល/អនុម័តសំណើសុំច្បាប់ និងគ្រប់គ្រងប្រតិទិនថ្ងៃឈប់សម្រាក',
    keywords: 'leave holiday សុំច្បាប់ ឈប់សម្រាក',
    icon: CalendarOff,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'behavior',
    group: 'attendance',
    label: 'វិន័យ & លើកទឹកចិត្ត',
    description: 'កត់ត្រាពិន្ទុវិន័យ មារយាទល្អ និងការសរសើរលើកទឹកចិត្តសិស្ស',
    keywords: 'behavior discipline merit វិន័យ មារយាទ',
    icon: Sparkles,
    allowedRoles: ['admin', 'director', 'teacher'],
  },

  // 3. Academics, Grades & Exams
  {
    id: 'grades',
    group: 'academics',
    label: 'ពិន្ទុ និងការប្រឡង',
    description: 'បញ្ចូលពិន្ទុប្រចាំខែ/ឆមាស ចំណាត់ថ្នាក់ តារាងលទ្ធផល និងប័ណ្ណសរសើរ',
    keywords: 'grades exam score rank ពិន្ទុ ប្រឡង ចំណាត់ថ្នាក់ ប័ណ្ណសរសើរ',
    icon: Award,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'timetable',
    group: 'academics',
    label: 'កាលវិភាគសិក្សា',
    description: 'គ្រប់គ្រង និងបោះពុម្ពកាលវិភាគសិក្សាប្រចាំសប្ដាហ៍',
    keywords: 'timetable schedule កាលវិភាគ',
    icon: CalendarDays,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'exam_bank',
    group: 'academics',
    label: 'ធនាគារវិញ្ញាសា & តេស្តអនឡាញ',
    description: 'រក្សាទុកវិញ្ញាសាប្រឡង និងធ្វើតេស្តអនឡាញត្រៀមបាក់ឌុប/ឌីប្លូម',
    keywords: 'exam bank quiz practice វិញ្ញាសា តេស្តអនឡាញ',
    icon: BookOpenCheck,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'exam_rooms',
    group: 'academics',
    label: 'បន្ទប់ប្រឡង & លេខតុ',
    description: 'រៀបចំបន្ទប់ប្រឡង បែងចែកលេខតុបេក្ខជន និងគ្រូអនុរក្ស',
    keywords: 'exam room seat បន្ទប់ប្រឡង លេខតុ',
    icon: DoorOpen,
    allowedRoles: ['admin', 'director', 'teacher'],
  },
  {
    id: 'analytics',
    group: 'academics',
    label: 'វិភាគលទ្ធផល & សិស្សប្រឈម',
    description: 'វិភាគអត្រាជាប់-ធ្លាក់ និងតាមដានសិស្សប្រឈមការសិក្សា',
    keywords: 'analytics warning at-risk វិភាគ សិស្សប្រឈម',
    icon: BarChart3,
    allowedRoles: ['admin', 'director', 'teacher'],
  },

  // 4. Reports & Verification
  {
    id: 'attendance_reports',
    group: 'reports',
    label: 'របាយការណ៍វត្តមាន',
    description: 'សង្ខេបស្ថិតិអវត្តមានប្រចាំខែ និងបោះពុម្ពរបាយការណ៍ A4 / Excel',
    keywords: 'attendance report excel print របាយការណ៍វត្តមាន',
    icon: FileSpreadsheet,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'executive_report',
    group: 'reports',
    label: 'របាយការណ៍ផ្លូវការ ១-ចុច',
    description: 'បូកសរុបរបាយការណ៍រួមប្រចាំខែ និងឆមាសសម្រាប់គណៈគ្រប់គ្រង',
    keywords: 'executive report summary របាយការណ៍ផ្លូវការ',
    icon: ClipboardCheck,
    allowedRoles: ['admin', 'director'],
  },
  {
    id: 'qr_verify',
    group: 'reports',
    label: 'ផ្ទៀងផ្ទាត់ QR ឯកសារ',
    description: 'ស្កេន និងគ្រប់គ្រងលេខកូដផ្ទៀងផ្ទាត់កាតសិស្ស និងឯកសារផ្លូវការ',
    keywords: 'qr verify ផ្ទៀងផ្ទាត់',
    icon: QrCode,
    allowedRoles: ['admin', 'director', 'teacher'],
  },

  // 5. People & School Services
  {
    id: 'students',
    group: 'people',
    label: 'គ្រប់គ្រងសិស្ស',
    description: 'បញ្ជីឈ្មោះសិស្ស បោះពុម្ពបញ្ជីរាយនាម កាតសិស្ស និងលិខិតបញ្ជាក់ការសិក្សា',
    keywords: 'students directory card certificate សិស្ស កាត លិខិតបញ្ជាក់',
    icon: Users,
    allowedRoles: ['admin', 'director', 'teacher'],
  },
  {
    id: 'teachers',
    group: 'people',
    label: 'គ្រប់គ្រងគ្រូបង្រៀន',
    description: 'បញ្ជីឈ្មោះគ្រូបង្រៀន បុគ្គលិកសិក្សា និងបន្ទុកថ្នាក់',
    keywords: 'teachers staff គ្រូបង្រៀន',
    icon: GraduationCap,
    allowedRoles: ['admin', 'director', 'teacher'],
  },
  {
    id: 'classes',
    group: 'people',
    label: 'ថ្នាក់ និងបន្ទប់រៀន',
    description: 'រៀបចំបន្ទប់រៀន កម្រិតថ្នាក់ទី ៧ ដល់ទី ១២ និងគ្រូបន្ទុកថ្នាក់',
    keywords: 'classes rooms ថ្នាក់ បន្ទប់រៀន',
    icon: School,
    allowedRoles: ['admin', 'director', 'teacher'],
  },
  {
    id: 'subjects',
    group: 'people',
    label: 'មុខវិជ្ជាសិក្សា',
    description: 'កំណត់មុខវិជ្ជាសិក្សា មេគុណ និងកម្មវិធីបង្រៀន',
    keywords: 'subjects curriculum មុខវិជ្ជា',
    icon: BookOpen,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'library',
    group: 'people',
    label: 'បណ្ណាល័យ & សៀវភៅពុម្ព',
    description: 'គ្រប់គ្រងសៀវភៅពុម្ពក្នុងបណ្ណាល័យ និងកំណត់ត្រាខ្ចី-សង',
    keywords: 'library book borrow បណ្ណាល័យ សៀវភៅ',
    icon: Library,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'scholarships',
    group: 'people',
    label: 'អាហារូបករណ៍ & ជំនួយ',
    description: 'តាមដានសិស្សទទួលអាហារូបករណ៍ និងជំនួយសិក្សាផ្សេងៗ',
    keywords: 'scholarship aid អាហារូបករណ៍ ជំនួយ',
    icon: HandHeart,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'pt_meetings',
    group: 'people',
    label: 'ជំនួបអាណាព្យាបាល & តវ៉ាពិន្ទុ',
    description: 'កាលវិភាគណាត់ជួបអាណាព្យាបាល កំណត់ហេតុ និងសំណើពិនិត្យពិន្ទុ',
    keywords: 'meetings parent appeal ជំនួប អាណាព្យាបាល តវ៉ាពិន្ទុ',
    icon: MessagesSquare,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
  {
    id: 'clubs',
    group: 'people',
    label: 'ក្លឹបសិក្សា & សិស្សពូកែ',
    description: 'គ្រប់គ្រងក្លឹប STEM កីឡា សកម្មភាពសិស្ស និងជ័យលាភីសិស្សពូកែ',
    keywords: 'clubs olympiad stem ក្លឹប សិស្សពូកែ',
    icon: Trophy,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },

  // 6. System & Settings
  {
    id: 'academic_year',
    group: 'settings',
    label: 'ឆ្នាំសិក្សា & ឡើងថ្នាក់',
    description: 'គ្រប់គ្រងឆ្នាំសិក្សា ឆមាស និងដំណើរការឡើងថ្នាក់សិស្ស',
    keywords: 'academic year promote ឆ្នាំសិក្សា ឡើងថ្នាក់',
    icon: CalendarRange,
    allowedRoles: ['admin', 'director'],
  },
  {
    id: 'telegram',
    group: 'settings',
    label: 'Telegram & ជូនដំណឹង',
    description: 'ភ្ជាប់ Telegram Bot សម្រាប់ផ្ញើដំណឹងវត្តមាន និងរបាយការណ៍ស្វ័យប្រវត្តិ',
    keywords: 'telegram bot notification ជូនដំណឹង',
    icon: Send,
    allowedRoles: ['admin', 'director', 'teacher'],
  },
  {
    id: 'security_db',
    group: 'settings',
    label: 'Database & សុវត្ថិភាព',
    description: 'បម្រុងទុកទិន្នន័យ (Backup/Restore) និងពិនិត្យកំណត់ហេតុប្រព័ន្ធ',
    keywords: 'database backup security ទិន្នន័យ សុវត្ថិភាព',
    icon: Database,
    allowedRoles: ['admin', 'director'],
  },
  {
    id: 'users',
    group: 'settings',
    label: 'គ្រប់គ្រង Admin & Users',
    description: 'គ្រប់គ្រងគណនីប្រើប្រាស់ សិទ្ធិតួនាទី និងលេខកូដសម្ងាត់រួម',
    keywords: 'users admin accounts អ្នកប្រើប្រាស់ គណនី',
    icon: ShieldCheck,
    allowedRoles: ['admin', 'director'],
  },
  {
    id: 'user_manual',
    group: 'settings',
    label: 'សៀវភៅណែនាំប្រើប្រាស់',
    description: 'មគ្គុទ្ទេសក៍ណែនាំជំហានម្ដងៗសម្រាប់គ្រូ និងគណៈគ្រប់គ្រង',
    keywords: 'manual guide help សៀវភៅណែនាំ ជំនួយ',
    icon: HelpCircle,
    allowedRoles: ['admin', 'director', 'teacher', 'student', 'parent'],
  },
];

export function getNavItemMeta(tab: NavTab): {
  item: NavItemConfig;
  group: NavGroupMeta;
} {
  const item = NAV_ITEMS.find((i) => i.id === tab) || NAV_ITEMS[0];
  const group = NAV_GROUPS.find((g) => g.id === item.group) || NAV_GROUPS[0];
  return { item, group };
}

const OPEN_GROUPS_KEY = 'stungtrang_pshs_sidebar_open_groups_v1';

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  userRole: UserRole;
  unexcusedCount: number;
  collapsed?: boolean;
  allowedTabsFilter?: NavTab[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  userRole,
  unexcusedCount,
  collapsed = false,
  allowedTabsFilter,
}) => {
  const [filterQuery, setFilterQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<NavGroupId, boolean>>(() => {
    try {
      const saved = localStorage.getItem(OPEN_GROUPS_KEY);
      if (saved) {
        return {
          overview: true,
          attendance: true,
          academics: true,
          reports: true,
          people: false,
          settings: false,
          ...JSON.parse(saved),
        };
      }
    } catch {
      // ignore
    }
    return {
      overview: true,
      attendance: true,
      academics: true,
      reports: true,
      people: true,
      settings: false,
    };
  });

  // Always ensure the group containing the currently active tab is expanded
  useEffect(() => {
    const activeItem = NAV_ITEMS.find((i) => i.id === currentTab);
    if (activeItem) {
      setOpenGroups((prev) => {
        if (prev[activeItem.group]) return prev;
        const next = { ...prev, [activeItem.group]: true };
        try {
          localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  }, [currentTab]);

  const toggleGroup = (groupId: NavGroupId) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try {
        localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Staff roles retain unified access; student/parent roles see portal-scoped modules;
  // Android phones can additionally scope down to core daily operations via allowedTabsFilter
  const isPortalRestrictedRole = userRole === 'student' || userRole === 'parent';
  const baseScopedItems = useMemo(() => {
    const roleFiltered = isPortalRestrictedRole
      ? NAV_ITEMS.filter((item) => item.allowedRoles.includes(userRole))
      : NAV_ITEMS;

    if (allowedTabsFilter && allowedTabsFilter.length > 0) {
      return roleFiltered.filter((item) => allowedTabsFilter.includes(item.id));
    }
    return roleFiltered;
  }, [isPortalRestrictedRole, userRole, allowedTabsFilter]);

  const visibleItems = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return baseScopedItems;
    return baseScopedItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [baseScopedItems, filterQuery]);

  const groupedSections = useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: visibleItems.filter((item) => item.group === group.id),
    })).filter((section) => section.items.length > 0);
  }, [visibleItems]);

  const isSearching = filterQuery.trim().length > 0;

  return (
    <aside
      className={`relative w-full ${
        collapsed ? 'md:w-[76px]' : 'md:w-[272px]'
      } transition-[width] duration-200 bg-slate-900 text-slate-100 flex-shrink-0 flex flex-col justify-between border-r border-slate-800 no-print md:sticky md:top-[68px] md:h-[calc(100vh-68px)] md:overflow-y-auto overscroll-contain touch-pan-y pb-20 md:pb-0`}
    >
      {/* Vertical RGB Neon Accent Strips on Both Sides of Menu */}
      <div
        className="hidden md:block absolute top-0 left-0 bottom-0 w-[2.5px] rgb-menu-edge pointer-events-none z-20"
        aria-hidden="true"
      />
      <div
        className="hidden md:block absolute top-0 right-0 bottom-0 w-[2.5px] rgb-menu-edge pointer-events-none z-20"
        aria-hidden="true"
      />

      <div className={collapsed ? 'p-2' : 'p-3'}>
        {/* School Identity Card with RGB Perimeter Frame */}
        <div className="mb-3 rgb-menu-frame">
          <div
            className={`${
              collapsed ? 'p-2 flex justify-center' : 'px-3 py-2.5'
            } bg-slate-900/95 rounded-[0.75rem]`}
          >
            <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
              <div
                className={`${
                  collapsed ? 'w-9 h-9' : 'w-10 h-10'
                } aspect-square shrink-0 rounded-full bg-white ring-2 ring-amber-400/80 flex items-center justify-center overflow-hidden transition-transform duration-200 hover:scale-105`}
              >
                <img
                  src={SCHOOL_LOGO_URL}
                  alt="Logo បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="font-moul text-[11px] text-amber-400 leading-[1.8] truncate">
                    បឋមសិក្សា និង វិទ្យាល័យ
                  </div>
                  <div className="text-[11px] text-slate-300 font-medium truncate">
                    សម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Inline Sidebar Search Filter */}
        {!collapsed && baseScopedItems.length > 3 && (
          <div className="relative mb-3">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="ស្វែងរកមុខងារក្នុងម៉ឺនុយ..."
              className="w-full pl-8 pr-7 py-2 text-xs bg-slate-800/90 border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-amber-400/70 focus:ring-1 focus:ring-amber-400/40 transition-colors"
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                aria-label="សម្អាតការស្វែងរក"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Categorized Navigation Sections */}
        <nav className="space-y-2.5" aria-label="ម៉ឺនុយចម្បង">
          {groupedSections.map((section, sectionIdx) => {
            const isExpanded = isSearching || openGroups[section.id];
            return (
              <div
                key={section.id}
                className={
                  collapsed && sectionIdx > 0 ? 'pt-2 border-t border-slate-800/90' : ''
                }
              >
                {!collapsed && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(section.id)}
                    aria-expanded={isExpanded}
                    className={`rgb-nav-item-glow is-rgb-always w-full flex items-center justify-between px-2.5 py-2 text-[11px] font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                      isExpanded
                        ? 'bg-slate-950/85 text-amber-300 shadow-xs'
                        : 'bg-slate-900/90 text-slate-200 hover:text-amber-300 hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="truncate">{section.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                        isExpanded ? 'rotate-0 text-amber-300' : '-rotate-90 text-slate-400'
                      }`}
                    />
                  </button>
                )}

                {(collapsed || isExpanded) && (
                  <div className="space-y-1 mt-1.5 pl-1 animate-menu-expand">
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = currentTab === item.id;
                      const badgeText =
                        item.id === 'attendance_reports' && unexcusedCount > 0
                          ? `${unexcusedCount}`
                          : undefined;

                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={collapsed ? item.label : undefined}
                          onClick={() => onSelectTab(item.id)}
                          className={`w-full group flex items-center ${
                            collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-2.5 py-2'
                          } text-xs rounded-lg font-medium transition-all duration-200 ${
                            !collapsed ? 'hover:translate-x-1' : 'hover:scale-105'
                          } active:scale-[0.98] text-left cursor-pointer min-h-[40px] ${
                            isActive
                              ? 'bg-amber-400 text-slate-950 font-bold shadow-xs'
                              : item.isHighlighted
                              ? 'bg-blue-900/55 text-blue-100 hover:bg-blue-800/80 border border-blue-700/50'
                              : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                          }`}
                        >
                          <div
                            className={`flex items-center ${
                              collapsed ? 'justify-center' : 'gap-2.5 min-w-0 flex-1'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                                isActive
                                  ? 'text-slate-950 scale-105'
                                  : item.isHighlighted
                                  ? 'text-amber-400'
                                  : 'text-slate-400 group-hover:text-amber-400'
                              }`}
                            />
                            {!collapsed && (
                              <span className="truncate leading-[1.6]">{item.label}</span>
                            )}
                          </div>

                          {!collapsed && badgeText && (
                            <span
                              className={`ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded tabular-nums shrink-0 ${
                                isActive
                                  ? 'bg-slate-900 text-amber-300'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {badgeText} ឥតច្បាប់
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {!collapsed && groupedSections.length === 0 && (
            <div className="px-3 py-6 text-center text-xs text-slate-400 bg-slate-800/40 rounded-lg border border-slate-800">
              មិនមានមុខងារត្រូវនឹង «{filterQuery}»
            </div>
          )}
        </nav>
      </div>

      {/* Footer & Desktop App Install */}
      {!collapsed && (
        <div className="p-3 border-t border-slate-800 bg-slate-950/60 space-y-2">
          <PWAInstallButton variant="sidebar" />
          <div className="px-2.5 py-1.5 text-[11px] text-slate-400 text-center leading-relaxed">
            ប្រព័ន្ធគ្រប់គ្រងសាលារៀន · ស្ទឹងត្រង់
          </div>
        </div>
      )}
    </aside>
  );
};
