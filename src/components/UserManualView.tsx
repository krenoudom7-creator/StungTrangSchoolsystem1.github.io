import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Search,
  Printer,
  CheckCircle2,
  Circle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Keyboard,
  HelpCircle,
  Lightbulb,
  X,
  RotateCcw,
} from 'lucide-react';
import { User, UserRole } from '../types/index.ts';
import { NavTab } from './Sidebar.tsx';
import { SCHOOL_LOGO_URL } from '../utils/schoolLogo.ts';
import { formatKhmerDate, getTodayLocalStr } from '../utils/calculations.ts';

interface UserManualViewProps {
  currentUser: User;
  onNavigate: (tab: NavTab) => void;
}

type AudienceFilter = 'all' | 'admin' | 'teacher' | 'student_parent';

interface ManualModuleGuide {
  id: string;
  title: string;
  targetTab?: NavTab;
  tabLabel: string;
  steps: string[];
  tip?: string;
}

interface ManualChapter {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  audience: AudienceFilter[];
  overview: string;
  modules: ManualModuleGuide[];
}

interface QuickStartStep {
  id: string;
  title: string;
  description: string;
  targetTab: NavTab;
  tabLabel: string;
  audience: AudienceFilter[];
}

const QUICK_START_STEPS: QuickStartStep[] = [
  {
    id: 'qs-1',
    title: '១. ពិនិត្យព័ត៌មានសាលា និងស្វែងរកម៉ឺនុយរហ័ស',
    description: 'ប្រើម៉ឺនុយខាងឆ្វេង ឬចុច Ctrl + K ដើម្បីស្វែងរកមុខងារ ឬឈ្មោះសិស្សភ្លាមៗ។',
    targetTab: 'dashboard',
    tabLabel: 'ផ្ទាំងគ្រប់គ្រង',
    audience: ['all', 'admin', 'teacher'],
  },
  {
    id: 'qs-2',
    title: '២. បង្កើតថ្នាក់រៀន មុខវិជ្ជា និងបញ្ចូលឈ្មោះសិស្ស-គ្រូ',
    description: 'រៀបចំថ្នាក់រៀន មុខវិជ្ជា រួចបញ្ចូលឈ្មោះសិស្ស (អាច Import ពី Excel បានភ្លាមៗ)។',
    targetTab: 'students',
    tabLabel: 'គ្រប់គ្រងសិស្ស',
    audience: ['admin', 'teacher'],
  },
  {
    id: 'qs-3',
    title: '៣. កត់ត្រាវត្តមានសិស្សប្រចាំថ្ងៃ',
    description: 'ជ្រើសរើសថ្នាក់រៀន រួចធីក មានវត្តមាន / មានច្បាប់ / ឥតច្បាប់ ឬស្កេន QR កាតសិស្ស។',
    targetTab: 'attendance',
    tabLabel: 'កត់ត្រាវត្តមាន',
    audience: ['admin', 'teacher'],
  },
  {
    id: 'qs-4',
    title: '៤. បញ្ចូលពិន្ទុប្រឡង និងបោះពុម្ពចំណាត់ថ្នាក់',
    description: 'បង្កើតការប្រឡង វាយបញ្ចូលពិន្ទុ (ឬប្រើ AI អានពីរូបថត/PDF) រួចបោះពុម្ពតារាង A4។',
    targetTab: 'grades',
    tabLabel: 'ពិន្ទុ និងការប្រឡង',
    audience: ['admin', 'teacher'],
  },
  {
    id: 'qs-5',
    title: '៥. រៀបចំកាលវិភាគ ឬបង្ហោះវិញ្ញាសាប្រឡង',
    description: 'ប្រើ AI រៀបកាលវិភាគកុំឱ្យជាន់ម៉ោង និងបង្ហោះឯកសារ ឬ Folder វិញ្ញាសាទុកបោះពុម្ព។',
    targetTab: 'exam_bank',
    tabLabel: 'ធនាគារវិញ្ញាសា',
    audience: ['admin', 'teacher'],
  },
  {
    id: 'qs-6',
    title: '៦. បើកផតថលពិនិត្យវត្តមាន ពិន្ទុ និងកាលវិភាគផ្ទាល់ខ្លួន',
    description: 'សិស្ស និងអាណាព្យាបាលអាចមើលវត្តមាន ពិន្ទុប្រឡង និងលទ្ធផលសិក្សាប្រចាំថ្ងៃបានភ្លាមៗ។',
    targetTab: 'portal',
    tabLabel: 'ផតថលសិស្ស & អាណាព្យាបាល',
    audience: ['all', 'student_parent'],
  },
  {
    id: 'qs-7',
    title: '៧. សុំច្បាប់អនឡាញ និងអនុវត្តតេស្តសាកល្បង',
    description: 'ផ្ញើពាក្យសុំច្បាប់ឈប់សម្រាកតាមអនឡាញ និងធ្វើតេស្តពហុចម្លើយ (MCQ) ក្នុងធនាគារវិញ្ញាសា។',
    targetTab: 'leaves_holidays',
    tabLabel: 'សុំច្បាប់អនឡាញ',
    audience: ['all', 'student_parent'],
  },
];

const MANUAL_CHAPTERS: ManualChapter[] = [
  {
    id: 'ch-1',
    number: 'ជំពូក ១',
    title: 'ការចូលប្រព័ន្ធ តួនាទី និងការប្រើប្រាស់ម៉ឺនុយមូលដ្ឋាន',
    subtitle: 'Login, Access Roles, Quick Search (Ctrl+K) & Mobile/PC App',
    audience: ['all', 'admin', 'teacher', 'student_parent'],
    overview:
      'ជំពូកនេះណែនាំអ្នកចាប់ផ្ដើមដំបូងពីរបៀបចូលប្រើប្រាស់ប្រព័ន្ធ ការប្ដូរតួនាទីអ្នកប្រើ ការស្វែងរកមុខងាររហ័ស និងការដំឡើងកម្មវិធីលើកុំព្យូទ័រ ឬទូរស័ព្ទ។',
    modules: [
      {
        id: 'm-1-1',
        title: 'ការចូលប្រើប្រាស់ (Login) និងតួនាទីទាំង ៥ ក្នុងប្រព័ន្ធ',
        tabLabel: 'ផ្ទាំងគ្រប់គ្រង',
        targetTab: 'dashboard',
        steps: [
          'បើកកម្មវិធីប្រព័ន្ធសាលារៀន រួចបញ្ចូលឈ្មោះគណនី និងលេខសម្ងាត់ (ឬលេខកូដរួមរបស់សាលា)។',
          'ប្រព័ន្ធបែងចែកតួនាទីជា ៥ កម្រិត៖ អភិបាលប្រព័ន្ធ (Admin), នាយកសាលា (Director), គ្រូបង្រៀន (Teacher), សិស្ស (Student) និងអាណាព្យាបាល (Parent)។',
          'សម្រាប់អ្នកគ្រប់គ្រង អាចចុចលើឈ្មោះគណនីនៅជ្រុងខាងស្ដាំខាងលើដើម្បីមើលព័ត៌មានគណនី ប្ដូរលេខកូដរួម ឬចាកចេញ (Logout)។',
        ],
        tip: 'បើប្រព័ន្ធទាមទារឱ្យចូលគណនី Server ពេលរក្សាទុកទិន្នន័យសំខាន់ៗ សូមចុចចូលគណនី Admin/Teacher ជាមុនសិន។',
      },
      {
        id: 'm-1-2',
        title: 'របៀបរុករកម៉ឺនុយ និងប្រើប្រាស់ផ្លូវកាត់លើកុំព្យូទ័រ',
        tabLabel: 'ផ្ទាំងគ្រប់គ្រង',
        targetTab: 'dashboard',
        steps: [
          'នៅលើកុំព្យូទ័រ៖ ម៉ឺនុយទាំងអស់ស្ថិតនៅរបារខាងឆ្វេង។ ចុចប៊ូតុងបង្រួម/ពង្រីកនៅក្បែរ Logo ឬចុច Alt + B ដើម្បីទុកកន្លែងធំទូលាយសម្រាប់តារាង។',
          'ចុច Ctrl + K (ឬប៊ូតុង "ស្វែងរករហ័ស" នៅខាងលើ) ដើម្បីវាយស្វែងរកឈ្មោះមុខងារ ឬឈ្មោះសិស្សណាមួយបានភ្លាមៗដោយមិនចាំបាច់អូសរកយូរ។',
          'នៅលើទូរស័ព្ទ៖ ប្រើរបារម៉ឺនុយខាងក្រោមសម្រាប់ចូលរហ័ស ឬចុច "ម៉ឺនុយទាំងអស់" ដើម្បីបើកម៉ឺនុយពេញ។',
        ],
      },
    ],
  },
  {
    id: 'ch-2',
    number: 'ជំពូក ២',
    title: 'ការរៀបចំទិន្នន័យមូលដ្ឋាន និងការឡើងថ្នាក់ចុងឆ្នាំ',
    subtitle: 'Classes, Subjects, Students, Teachers & Year-End Rollover',
    audience: ['admin', 'teacher'],
    overview:
      'មុននឹងចាប់ផ្ដើមកត់វត្តមាន ឬបញ្ចូលពិន្ទុ អ្នកគួរមានទិន្នន័យថ្នាក់រៀន មុខវិជ្ជា គ្រូបង្រៀន និងបញ្ជីឈ្មោះសិស្សជាមុនសិន។',
    modules: [
      {
        id: 'm-2-1',
        title: 'បង្កើតថ្នាក់រៀន និងមុខវិជ្ជាសិក្សា',
        tabLabel: 'ថ្នាក់ និងបន្ទប់រៀន',
        targetTab: 'classes',
        steps: [
          'ចូលទៅ "ថ្នាក់ និងបន្ទប់រៀន" ចុច "+ បន្ថែមថ្នាក់" បំពេញឈ្មោះថ្នាក់ (ឧ. ១២ ក), កម្រិតថ្នាក់, ចំនួនកៅអីអតិបរមា និងគ្រូប្រចាំថ្នាក់។',
          'ចូលទៅ "មុខវិជ្ជាសិក្សា" ដើម្បីបន្ថែម ឬកែសម្រួលមុខវិជ្ជា មេគុណពិន្ទុ និងម៉ោងសិក្សាក្នុងមួយសប្ដាហ៍។',
        ],
      },
      {
        id: 'm-2-2',
        title: 'បញ្ចូលឈ្មោះសិស្ស និងគ្រូបង្រៀន (ដោយដៃ ឬ Excel)',
        tabLabel: 'គ្រប់គ្រងសិស្ស',
        targetTab: 'students',
        steps: [
          'ចូលទៅ "គ្រប់គ្រងសិស្ស" ចុច "+ បន្ថែមសិស្ស" ដើម្បីបញ្ចូលម្ដងម្នាក់ ឬចុច "នាំចូលពី Excel" ដើម្បីបង្ហោះឈ្មោះសិស្សរាប់រយនាក់ក្នុងពេលតែមួយ។',
          'នៅក្នុងផ្ទាំងសិស្ស អ្នកអាចចុចប៊ូតុង "កាតសិស្ស QR" ឬ "លិខិតបញ្ជាក់ការសិក្សា" ដើម្បីបោះពុម្ពជូនសិស្សភ្លាមៗ។',
          'ចូលទៅ "គ្រប់គ្រងគ្រូបង្រៀន" ដើម្បីបញ្ចូលបញ្ជីឈ្មោះគ្រូ មុខវិជ្ជាបង្រៀន និងលេខទូរស័ព្ទទំនាក់ទំនង។',
        ],
        tip: 'ការដាក់អត្តលេខសិស្ស (Student ID) ឱ្យត្រឹមត្រូវ ជួយឱ្យមុខងារស្កេន QR និងផតថលសិស្សដើរដោយស្វ័យប្រវត្តិ។',
      },
      {
        id: 'm-2-3',
        title: 'ការបិទឆ្នាំសិក្សា និងឡើងថ្នាក់ស្វ័យប្រវត្តិ (Year-End Rollover)',
        tabLabel: 'ឆ្នាំសិក្សា & ឡើងថ្នាក់',
        targetTab: 'academic_year',
        steps: [
          'ចូលទៅ "ឆ្នាំសិក្សា & ឡើងថ្នាក់" (សម្រាប់ Admin/នាយក)។',
          'ជ្រើសរើសកម្រិតពិន្ទុជាប់ (ឧ. មធ្យមភាគ >= ២៥ ឬ ៥.០) រួចពិនិត្យបញ្ជីសិស្សជាប់/ត្រួតថ្នាក់/បញ្ចប់ថ្នាក់ទី១២ ដែលប្រព័ន្ធគណនាដោយស្វ័យប្រវត្តិ។',
          'ចុច "ដំណើរការឡើងថ្នាក់ទៅឆ្នាំថ្មី" ដើម្បីបង្កើតថ្នាក់កម្រិតបន្ទាប់ ប្ដូរសិស្សទៅថ្នាក់ថ្មី និងប្ដូរឆ្នាំសិក្សាសកម្មដោយសុវត្ថិភាព។',
        ],
      },
    ],
  },
  {
    id: 'ch-3',
    number: 'ជំពូក ៣',
    title: 'ការកត់ត្រាវត្តមានប្រចាំថ្ងៃ ស្កេន QR និងរបាយការណ៍',
    subtitle: 'Daily Attendance, Gate QR Kiosk, Teacher Attendance & Reports',
    audience: ['admin', 'teacher'],
    overview:
      'តាមដានវត្តមានសិស្ស និងគ្រូបង្រៀនជារៀងរាល់ថ្ងៃ រកឃើញសិស្សអវត្តមានឥតច្បាប់ និងបោះពុម្ពរបាយការណ៍ផ្លូវការក្នុងមួយប៉ព្រិចភ្នែក។',
    modules: [
      {
        id: 'm-3-1',
        title: 'កត់ត្រាវត្តមានសិស្សតាមថ្នាក់រៀន',
        tabLabel: 'កត់ត្រាវត្តមាន',
        targetTab: 'attendance',
        steps: [
          'ចូលទៅ "កត់ត្រាវត្តមាន" រួចជ្រើសរើស កាលបរិច្ឆេទ ថ្នាក់រៀន និងវេនសិក្សា (ព្រឹក/រសៀល)។',
          'ចុចជ្រើសស្ថានភាពសិស្សម្នាក់ៗ៖ មានវត្តមាន, មានច្បាប់, ឬ អវត្តមានឥតច្បាប់ (ប្រព័ន្ធអាចជ្រើស "មានវត្តមានទាំងអស់" ជាមុន រួចកែតែសិស្សឈប់)។',
          'ចុច "រក្សាទុកវត្តមាន"។ អ្នកក៏អាចចុចប៊ូតុង "ស្កេន QR" ដើម្បីយកកាមេរ៉ាស្កេនកាតសិស្សបានដែរ។',
        ],
      },
      {
        id: 'm-3-2',
        title: 'ស្ថានីយស្កេនខ្លោងទ្វារ QR (Gate Kiosk) & វត្តមានគ្រូ',
        tabLabel: 'ស្ថានីយស្កេនខ្លោងទ្វារ QR',
        targetTab: 'gate_kiosk',
        steps: [
          'បើក "ស្ថានីយស្កេនខ្លោងទ្វារ QR" ដាក់លើ Tablet ឬកុំព្យូទ័រនៅខ្លោងទ្វារសាលា ដើម្បីឱ្យសិស្សស្កេនកាតពេលមកដល់ និងចេញទៅផ្ទះ។',
          'ចូលទៅ "វត្តមានគ្រូ & ការជំនួសម៉ោង" ដើម្បីកត់វត្តមានគ្រូបង្រៀន និងចាត់គ្រូផ្សេងបង្រៀនជំនួសពេលមានគ្រូសុំច្បាប់។',
        ],
      },
      {
        id: 'm-3-3',
        title: 'មើលរបាយការណ៍វត្តមាន និងបោះពុម្ពផ្លូវការ',
        tabLabel: 'របាយការណ៍វត្តមាន',
        targetTab: 'attendance_reports',
        steps: [
          'ចូលទៅ "របាយការណ៍វត្តមាន" ដើម្បីមើលស្ថិតិប្រចាំថ្ងៃ ខែ ឬពេញមួយឆ្នាំ។',
          'ចុច "បោះពុម្ពរបាយការណ៍ A4" ឬនាំចេញជាឯកសារ Excel (.xlsx) និង Word (.docx)។',
          'នាយកសាលា និង Admin ក៏អាចចូល "របាយការណ៍ផ្លូវការ ១-ចុច" ដើម្បីបូកសរុបរបាយការណ៍ប្រចាំខែ/ឆមាសទាំងសាលាតែម្ដង។',
        ],
      },
    ],
  },
  {
    id: 'ch-4',
    number: 'ជំពូក ៤',
    title: 'ពិន្ទុប្រឡង ប័ណ្ណសរសើរ ការវិភាគ និងបន្ទប់ប្រឡង',
    subtitle: 'Grades, AI OCR Import, Analytics & Exam Rooms',
    audience: ['admin', 'teacher'],
    overview:
      'គណនាពិន្ទុសរុប មធ្យមភាគ និទ្ទេស និងចំណាត់ថ្នាក់សិស្សដោយស្វ័យប្រវត្តិ ព្រមទាំងអាចបញ្ចូលពិន្ទុពីរូបថតតារាងពិន្ទុតាមរយៈ AI ផងដែរ។',
    modules: [
      {
        id: 'm-4-1',
        title: 'បញ្ចូលពិន្ទុប្រឡង (ដោយដៃ ឬ AI OCR ពីរូបថត/PDF)',
        tabLabel: 'ពិន្ទុ និងការប្រឡង',
        targetTab: 'grades',
        steps: [
          'ចូលទៅ "ពិន្ទុ និងការប្រឡង" ចុច "+ បង្កើតការប្រឡងថ្មី" (ឧ. ប្រឡងប្រចាំខែមីនា ឬឆមាសទី១)។',
          'ជ្រើសថ្នាក់រៀន រួចវាយពិន្ទុតាមមុខវិជ្ជានីមួយៗ — ឬចុច "AI អានពិន្ទុពីរូបភាព/PDF" ដើម្បីបង្ហោះរូបថតតារាងពិន្ទុឱ្យ AI ស្រង់លេខចូលតារាងស្វ័យប្រវត្តិ។',
          'ប្រព័ន្ធគណនា ពិន្ទុសរុប មធ្យមភាគ និទ្ទេស (A–F) និងចំណាត់ថ្នាក់ភ្លាមៗ រួចអាចបោះពុម្ពព្រឹត្តិបត្រពិន្ទុ ឬប័ណ្ណសរសើរ (Honor Certificate) សម្រាប់សិស្សពូកែ។',
        ],
      },
      {
        id: 'm-4-2',
        title: 'ការវិភាគលទ្ធផលសិក្សា និងបែងចែកបន្ទប់ប្រឡង',
        tabLabel: 'វិភាគលទ្ធផល & សិស្សប្រឈម',
        targetTab: 'analytics',
        steps: [
          'ចូល "វិភាគលទ្ធផល & សិស្សប្រឈម" ដើម្បីមើលអត្រាជាប់ ប្រៀបធៀបតាមថ្នាក់ និងបញ្ជីសិស្សប្រឈមការធ្លាក់/បោះបង់ការសិក្សា។',
          'ចូល "បន្ទប់ប្រឡង & លេខតុ" ដើម្បីរៀបចំបន្ទប់ប្រឡង បែងចែកលេខតុសិស្ស និងបោះពុម្ពបញ្ជីឈ្មោះបិទមុខបន្ទប់។',
        ],
      },
    ],
  },
  {
    id: 'ch-5',
    number: 'ជំពូក ៥',
    title: 'កាលវិភាគសិក្សា បណ្ណាល័យ វិន័យ និងសកម្មភាពសិស្ស',
    subtitle: 'AI Timetable Generator, Library, Behavior, Scholarships & Clubs',
    audience: ['admin', 'teacher', 'student_parent'],
    overview:
      'គ្រប់គ្រងកាលវិភាគប្រចាំសប្ដាហ៍កុំឱ្យជាន់ម៉ោងគ្រូ និងតាមដានសៀវភៅបណ្ណាល័យ វិន័យ អាហារូបករណ៍ និងក្លឹបសិក្សា។',
    modules: [
      {
        id: 'm-5-1',
        title: 'រៀបចំកាលវិភាគសិក្សា (ដោយដៃ ឬ AI បង្កើតកុំឱ្យជាន់ម៉ោង)',
        tabLabel: 'កាលវិភាគសិក្សា',
        targetTab: 'timetable',
        steps: [
          'ចូលទៅ "កាលវិភាគសិក្សា" រួចជ្រើសថ្នាក់រៀនដើម្បីមើល ឬកែម៉ោងបង្រៀនពីថ្ងៃចន្ទដល់សៅរ៍។',
          'សម្រាប់គ្រូ/Admin៖ ចុច "AI រៀបកាលវិភាគស្វ័យប្រវត្តិ" ជ្រើសថ្នាក់ និងគ្រូ នោះប្រព័ន្ធនឹងរៀបកាលវិភាគដោយធានាថាមិនជាន់ម៉ោងគ្រូ និងមិនជាន់បន្ទប់ឡើយ។',
          'បើមានម៉ោងជាន់គ្នា ផ្ទាំងជូនដំណឹងខាងលើនឹងបង្ហាញបញ្ជីម៉ោងជាន់គ្នាឱ្យអ្នកកែភ្លាមៗ រួចអាចបោះពុម្ពកាលវិភាគ A4 បាន។',
        ],
      },
      {
        id: 'm-5-2',
        title: 'បណ្ណាល័យ វិន័យ អាហារូបករណ៍ និងក្លឹបសិក្សា',
        tabLabel: 'បណ្ណាល័យ & សៀវភៅពុម្ព',
        targetTab: 'library',
        steps: [
          'ចូល "បណ្ណាល័យ & សៀវភៅពុម្ព" ដើម្បីចុះបញ្ជីសៀវភៅ កត់ត្រាការខ្ចី-សង និងតាមដានសៀវភៅផុតកំណត់។',
          'ចូល "វិន័យ & លើកទឹកចិត្ត" ដើម្បីកត់ត្រាពិន្ទុល្អ ឬបញ្ហាវិន័យរបស់សិស្ស។',
          'ចូល "អាហារូបករណ៍ & ជំនួយ" និង "ក្លឹបសិក្សា & សិស្សពូកែ" ដើម្បីតាមដានសិស្សទទួលអាហារូបករណ៍ និងសមាជិកក្លឹប STEM/អូឡាំព្យាដ។',
        ],
      },
    ],
  },
  {
    id: 'ch-6',
    number: 'ជំពូក ៦',
    title: 'ធនាគារវិញ្ញាសា ការប្រឡងអនឡាញ និងការបោះពុម្ព A4',
    subtitle: 'Exam Bank, File/Folder Upload, Online Quiz & Standard A4 Print',
    audience: ['all', 'admin', 'teacher', 'student_parent'],
    overview:
      'កន្លែងប្រមូលផ្ដុំវិញ្ញាសាត្រៀមបាក់ឌុប ឌីប្លូម ប្រចាំខែ ឯកសារ/Folder មេរៀន និងការប្រឡងសាកល្បងអនឡាញដែលដាក់ពិន្ទុដោយស្វ័យប្រវត្តិ។',
    modules: [
      {
        id: 'm-6-1',
        title: 'ដាក់ឯកសារ ឬ Folder វិញ្ញាសាចូលធនាគារ',
        tabLabel: 'ធនាគារវិញ្ញាសា & តេស្តអនឡាញ',
        targetTab: 'exam_bank',
        steps: [
          'ចូលទៅ "ធនាគារវិញ្ញាសា & តេស្តអនឡាញ" រួចចុច "+ បន្ថែមវិញ្ញាសា" (សម្រាប់គ្រូ/Admin)។',
          'អ្នកអាចអូសទម្លាក់ឯកសារ (Drag & Drop), ចុច "ជ្រើសរើសឯកសារ" (PDF, Word, Excel, រូបភាព) ឬចុច "ជ្រើសរើស Folder ទាំងមូល" ដើម្បីបង្ហោះឯកសារទាំងកញ្ចប់។',
          'បំពេញឈ្មោះវិញ្ញាសា ថ្នាក់ មុខវិជ្ជា រយៈពេល ពិន្ទុពេញ និងអត្រាកំណែ (បើមាន) រួចចុចរក្សាទុក។',
        ],
      },
      {
        id: 'm-6-2',
        title: 'បើកមើល និងបោះពុម្ពវិញ្ញាសាស្តង់ដា A4',
        tabLabel: 'ធនាគារវិញ្ញាសា & តេស្តអនឡាញ',
        targetTab: 'exam_bank',
        steps: [
          'ចុច "បើកមើលវិញ្ញាសា" លើវិញ្ញាសាណាមួយ។ ប្រសិនបើមានឯកសារភ្ជាប់ អ្នកអាចចុច "មើលផ្ទាល់" ឬ "ទាញយក"។',
          'មុនពេលបោះពុម្ព អ្នកអាចធីកបើក/បិទ "ប្រអប់ឈ្មោះសិស្សប្រឡង" និងចុច "ភ្ជាប់អត្រាកំណែ" (អត្រាកំណែនឹងបោះពុម្ពលើទំព័រថ្មីដាច់ដោយឡែក)។',
          'ចុច "បោះពុម្ពវិញ្ញាសា (Print / PDF)" ដើម្បីព្រីនចេញសន្លឹក A4 ផ្លូវការមានក្បាលទំព័រក្រសួងអប់រំ និងនិមិត្តសញ្ញាសាលា។',
        ],
      },
      {
        id: 'm-6-3',
        title: 'បង្កើត និងធ្វើតេស្តប្រឡងសាកល្បងអនឡាញ (MCQ)',
        tabLabel: 'ធនាគារវិញ្ញាសា & តេស្តអនឡាញ',
        targetTab: 'exam_bank',
        steps: [
          'ប្ដូរទៅផ្ទាំង "ប្រឡងសាកល្បង MCQ"។',
          'គ្រូអាចចុច "បង្កើតដោយ AI" ដើម្បីឱ្យ AI ជួយសរសេរសំណួរពហុចម្លើយ និងការពន្យល់ភ្លាមៗ។',
          'សិស្សចុច "ចាប់ផ្ដើមធ្វើតេស្ត" ជ្រើសរើសចម្លើយមុនអស់ម៉ោង រួចចុច "ប្រគល់ចម្លើយ" ដើម្បីឃើញពិន្ទុ និងចម្លើយត្រឹមត្រូវភ្លាមៗ។',
        ],
      },
    ],
  },
  {
    id: 'ch-7',
    number: 'ជំពូក ៧',
    title: 'ផតថលអាណាព្យាបាល សិស្ស ការសុំច្បាប់ និង Telegram',
    subtitle: 'Parent & Student Portal, Leaves, P-T Meetings, Noticeboard & QR Verify',
    audience: ['all', 'admin', 'teacher', 'student_parent'],
    overview:
      'ភ្ជាប់ទំនាក់ទំនងរវាងសាលារៀន គ្រូ អាណាព្យាបាល និងសិស្ស តាមរយៈផតថលផ្ទាល់ខ្លួន ក្ដារប្រកាស Telegram និងប្រព័ន្ធផ្ទៀងផ្ទាត់ QR។',
    modules: [
      {
        id: 'm-7-1',
        title: 'ផតថលអាណាព្យាបាល និងសិស្ស',
        tabLabel: 'ផតថលអាណាព្យាបាល & សិស្ស',
        targetTab: 'portal',
        steps: [
          'ចូល "ផតថលអាណាព្យាបាល & សិស្ស" ដើម្បីមើលវត្តមានប្រចាំថ្ងៃ ពិន្ទុប្រឡង ចំណាត់ថ្នាក់ កាលវិភាគរៀន និងសៀវភៅបណ្ណាល័យដែលបានខ្ចី។',
          'សិស្ស និងអាណាព្យាបាលអាចចុចសុំច្បាប់ឈប់សម្រាកអនឡាញនៅក្នុង "សុំច្បាប់ & ថ្ងៃឈប់សម្រាក" ហើយតាមដានថាគ្រូបានអនុម័តឬនៅ។',
          'អាចណាត់ជួបគ្រូ ឬដាក់សំណើពិនិត្យពិន្ទុឡើងវិញនៅក្នុង "ជំនួបអាណាព្យាបាល & តវ៉ាពិន្ទុ"។',
        ],
      },
      {
        id: 'm-7-2',
        title: 'ក្ដារប្រកាស Telegram Bot និងផ្ទៀងផ្ទាត់ QR ឯកសារ',
        tabLabel: 'ក្ដារប្រកាស & ជូនដំណឹង',
        targetTab: 'noticeboard',
        steps: [
          'ចូល "ក្ដារប្រកាស & ជូនដំណឹង" ដើម្បីអាន ឬបង្ហោះសេចក្ដីជូនដំណឹងផ្លូវការរបស់សាលា។',
          'គ្រូ/Admin អាចចូល "Telegram & ជូនដំណឹង" ដើម្បីផ្ញើដំណឹងវត្តមាន ឬសេចក្ដីជូនដំណឹងទៅកាន់ក្រុម Telegram របស់អាណាព្យាបាល។',
          'ចូល "ផ្ទៀងផ្ទាត់ QR ឯកសារ" ដើម្បីពិនិត្យភាពត្រឹមត្រូវនៃលិខិតបញ្ជាក់ការសិក្សា ឬប័ណ្ណសរសើរដែលចេញដោយសាលា។',
        ],
      },
    ],
  },
  {
    id: 'ch-8',
    number: 'ជំពូក ៨',
    title: 'ជំនួយការ AI ប្រចាំសាលា សុវត្ថិភាព និង Backup ទិន្នន័យ',
    subtitle: 'AI Advisor, Rubric Grader, Poster Studio, Users & Backup',
    audience: ['all', 'admin', 'teacher', 'student_parent'],
    overview:
      'ប្រើប្រាស់ជំនួយការ AI ដើម្បីសួរព័ត៌មានសាលា កែតែងសេចក្ដី ចេញផ្ទាំងប្រកាស ព្រមទាំងការគ្រប់គ្រងគណនី និងការថតចម្លងទិន្នន័យបម្រុង។',
    modules: [
      {
        id: 'm-8-1',
        title: 'ជំនួយការ AI ប្រចាំសាលា និងប៊ូតុង "សួរ AI សាលា"',
        tabLabel: 'ជំនួយការ AI ប្រចាំសាលា',
        targetTab: 'ai_advisor',
        steps: [
          'ចុចប៊ូតុងអណ្ដែត "សួរ AI សាលា" នៅជ្រុងខាងស្ដាំខាងក្រោម (ឬបើក "ជំនួយការ AI ប្រចាំសាលា") ដើម្បីសួរសំណួរជាភាសាខ្មែរអំពីទិន្នន័យសាលា ឬសុំឱ្យ AI ជួយព្រាងលិខិតរដ្ឋបាល។',
          'គ្រូអាចប្រើមុខងារកែតែងសេចក្ដី (Essay Rubric Grader) និងបង្កើតរូបភាពផ្ទាំងប្រកាស (Poster Studio) នៅក្នុងផ្ទាំង AI ផងដែរ។',
        ],
      },
      {
        id: 'm-8-2',
        title: 'គ្រប់គ្រងគណនី និងការថតចម្លងទិន្នន័យបម្រុង (Backup)',
        tabLabel: 'Database & សុវត្ថិភាព',
        targetTab: 'security_db',
        steps: [
          'ចូល "គ្រប់គ្រង Admin & Users" ដើម្បីបង្កើតគណនីគ្រូ សិស្ស ឬ Admin បន្ថែម និងកែលេខសម្ងាត់។',
          'ចូល "Database & សុវត្ថិភាព" ជារៀងរាល់សប្ដាហ៍ ឬចុងខែ រួចចុច "ទាញយក Backup (JSON)" រក្សាទុកក្នុងកុំព្យូទ័រ ឬ Google Drive ដើម្បីការពារការបាត់បង់ទិន្នន័យ។',
        ],
        tip: 'គួរទាញយក Backup JSON មុនពេលធ្វើការឡើងថ្នាក់ចុងឆ្នាំ ឬកែប្រែទិន្នន័យទ្រង់ទ្រាយធំ។',
      },
    ],
  },
];

const SHORTCUTS_LIST = [
  { keys: 'Ctrl + K', desc: 'បើកផ្ទាំងស្វែងរករហ័ស (ស្វែងរកម៉ឺនុយ ឬឈ្មោះសិស្ស)' },
  { keys: 'Alt + B', desc: 'បង្រួម ឬពង្រីកម៉ឺនុយចំហៀងខាងឆ្វេង' },
  { keys: 'Alt + 1', desc: 'បើកផ្ទាំងគ្រប់គ្រងដើម (Dashboard)' },
  { keys: 'Alt + 2', desc: 'បើកកត់ត្រាវត្តមានប្រចាំថ្ងៃ' },
  { keys: 'Alt + 3', desc: 'បើករបាយការណ៍វត្តមាន' },
  { keys: 'Alt + 4', desc: 'បើកពិន្ទុ និងការប្រឡង' },
  { keys: 'Alt + 5', desc: 'បើកកាលវិភាគសិក្សា' },
  { keys: 'Alt + 6', desc: 'បើកបញ្ជីគ្រប់គ្រងសិស្ស' },
  { keys: 'Esc', desc: 'បិទផ្ទាំង Popup / ផ្ទាំងបោះពុម្ពដែលកំពុងបើក' },
];

const FAQ_ITEMS = [
  {
    q: '១. តើអ្នកមិនចេះប្រើកុំព្យូទ័រច្បាស់ គួរចាប់ផ្ដើមពីកន្លែងណាមុនគេ?',
    a: 'សូមអនុវត្តតាម "ជំហានចាប់ផ្ដើមដំបូង ៥ នាទី" ខាងលើតាមលំដាប់ពីលេខ ១ ដល់ ៥ ដោយគ្រាន់តែចុចប៊ូតុង "ចូលទៅមុខងារនេះ"។ អ្នកក៏អាចចុច Ctrl + K ដើម្បីវាយស្វែងរកម៉ឺនុយណាមួយបានភ្លាមៗ។',
  },
  {
    q: '២. ចុចរក្សាទុកទិន្នន័យ ឬបង្ហោះឯកសារ ហើយប្រព័ន្ធប្រាប់ឱ្យ Login?',
    a: 'សម្រាប់សុវត្ថិភាព មុខងារកែប្រែទិន្នន័យសំខាន់ៗ ឬបង្ហោះឯកសារទៅ Server ទាមទារឱ្យចូលគណនីត្រឹមត្រូវជាមុនសិន។ សូមបញ្ចូលឈ្មោះគណនី និងលេខសម្ងាត់ (ឬលេខកូដរួមសាលា) ពេលផ្ទាំង Login លោតឡើង។',
  },
  {
    q: '៣. របៀបរក្សាទុកឯកសារបោះពុម្ព (របាយការណ៍ ឬវិញ្ញាសា) ជា PDF?',
    a: 'ពេលចុចប៊ូតុង "បោះពុម្ព (Print / PDF)" ក្នុងផ្ទាំង Print Preview សូមប្ដូរត្រង់ប្រអប់ Printer/Destination ទៅជា "Save as PDF" រួចចុច Save ជាការស្រេច។',
  },
  {
    q: '៤. តើប្រព័ន្ធនេះអាចប្រើលើទូរស័ព្ទដៃ និងពេលគ្មានអ៊ីនធឺណិតបានទេ?',
    a: 'បាន! អ្នកអាចបើកប្រើលើទូរស័ព្ទ Android/iOS និងអាចចុច "ដំឡើងកម្មវិធី" (PWA) ដាក់លើអេក្រង់ទូរស័ព្ទ ឬកុំព្យូទ័រ។ ទិន្នន័យដែលបានផ្ទុករួចអាចមើលបណ្ដោះអាសន្នពេលដាច់អ៊ីនធឺណិត ហើយនឹងធ្វើបច្ចុប្បន្នភាពពេលភ្ជាប់វិញ។',
  },
  {
    q: '៥. ធ្វើដូចម្ដេចដើម្បីកុំឱ្យបាត់បង់ទិន្នន័យសិស្ស និងពិន្ទុ?',
    a: 'Admin គួរចូលទៅ "Database & សុវត្ថិភាព" រួចចុច "ទាញយក Backup (JSON)" រក្សាទុកក្នុងកុំព្យូទ័រ ឬ USB ជាប្រចាំរៀងរាល់សប្ដាហ៍ ឬចុងខែ។',
  },
];

export const UserManualView: React.FC<UserManualViewProps> = ({
  currentUser,
  onNavigate,
}) => {
  const defaultFilter: AudienceFilter =
    currentUser.role === 'student' || currentUser.role === 'parent'
      ? 'student_parent'
      : currentUser.role === 'teacher'
      ? 'teacher'
      : 'all';

  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>(defaultFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedChapterIds, setExpandedChapterIds] = useState<Record<string, boolean>>(() => ({
    'ch-1': true,
    'ch-2': true,
    'ch-3': true,
    'ch-4': true,
    'ch-5': true,
    'ch-6': true,
    'ch-7': true,
    'ch-8': true,
  }));

  const checklistStorageKey = `stungtrang_pshs_manual_checklist_${currentUser.role}`;
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(checklistStorageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);

  const toggleStepDone = (stepId: string) => {
    setCompletedSteps((prev) => {
      const next = { ...prev, [stepId]: !prev[stepId] };
      try {
        localStorage.setItem(checklistStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const resetChecklist = () => {
    setCompletedSteps({});
    try {
      localStorage.removeItem(checklistStorageKey);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!isPrintPreviewOpen) {
      document.body.classList.remove('modal-print-active');
      return;
    }
    document.body.classList.add('modal-print-active');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPrintPreviewOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('modal-print-active');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPrintPreviewOpen]);

  const handlePrintHandbook = () => {
    document.body.classList.add('modal-print-active');
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const visibleQuickStartSteps = useMemo(() => {
    if (audienceFilter === 'all') return QUICK_START_STEPS;
    return QUICK_START_STEPS.filter((s) => s.audience.includes(audienceFilter));
  }, [audienceFilter]);

  const completedCount = visibleQuickStartSteps.filter((s) => completedSteps[s.id]).length;

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MANUAL_CHAPTERS.filter((ch) => {
      if (audienceFilter !== 'all' && !ch.audience.includes(audienceFilter)) {
        return false;
      }
      if (!q) return true;
      const inChapter =
        ch.title.toLowerCase().includes(q) ||
        ch.subtitle.toLowerCase().includes(q) ||
        ch.overview.toLowerCase().includes(q);
      const inModules = ch.modules.some(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.tabLabel.toLowerCase().includes(q) ||
          m.steps.some((st) => st.toLowerCase().includes(q)) ||
          (m.tip && m.tip.toLowerCase().includes(q))
      );
      return inChapter || inModules;
    });
  }, [audienceFilter, searchQuery]);

  const toggleChapter = (id: string) => {
    setExpandedChapterIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const roleLabels: Record<UserRole, string> = {
    admin: 'អភិបាលប្រព័ន្ធ (Admin)',
    director: 'នាយកសាលា (Director)',
    teacher: 'គ្រូបង្រៀន (Teacher)',
    student: 'សិស្ស (Student)',
    parent: 'អាណាព្យាបាល (Parent)',
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <BookOpen className="w-4 h-4 text-blue-900" />
            <span>សៀវភៅណែនាំផ្លូវការ</span>
            <span aria-hidden="true">·</span>
            <span>តួនាទីបច្ចុប្បន្ន៖ {roleLabels[currentUser.role]}</span>
          </div>
          <h2 className="font-moul text-lg sm:text-xl font-bold text-blue-950 leading-[1.9]">
            សៀវភៅណែនាំការប្រើប្រាស់ប្រព័ន្ធគ្រប់គ្រងសាលារៀន
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            មគ្គុទ្ទេសក៍ងាយយល់មួយជំហានម្ដងៗ សម្រាប់អ្នកចាប់ផ្ដើមប្រើប្រាស់ដំបូង — ចាប់ពីការបញ្ចូលសិស្ស កត់វត្តមាន ដាក់ពិន្ទុ រៀបកាលវិភាគ រហូតដល់ការបោះពុម្ពវិញ្ញាសា និងផតថលអាណាព្យាបាល។
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsPrintPreviewOpen(true)}
            className="px-4 py-2.5 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4 text-amber-300" />
            <span>បោះពុម្ពសៀវភៅណែនាំ (A4 / Save PDF)</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {(
            [
              { id: 'all', label: 'ទាំងអស់ (All)' },
              { id: 'admin', label: 'នាយក / Admin' },
              { id: 'teacher', label: 'គ្រូបង្រៀន' },
              { id: 'student_parent', label: 'សិស្ស & អាណាព្យាបាល' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAudienceFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                audienceFilter === tab.id
                  ? 'bg-white text-blue-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ស្វែងរក... ឧ. វត្តមាន, ពិន្ទុ, វិញ្ញាសា, QR, AI"
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-800 focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="សម្អាត"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Quick-Start Checklist (5-Minute Onboarding) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-950">
              ជំហានចាប់ផ្ដើមដំបូង ៥ នាទី (Quick-Start Checklist)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              អនុវត្តតាមលំដាប់ខាងក្រោម ហើយធីកសម្គាល់ពេលអ្នកបានសាកល្បងរួច — ឬចុចប៊ូតុងដើម្បីបើកមុខងារភ្លាមៗ
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono font-bold tabular-nums text-blue-950">
              {completedCount} / {visibleQuickStartSteps.length} ជំហាន
            </span>
            {completedCount > 0 && (
              <button
                type="button"
                onClick={resetChecklist}
                className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                title="កំណត់ឡើងវិញ"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>កំណត់ឡើងវិញ</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 transition-all duration-300"
            style={{
              width: `${
                visibleQuickStartSteps.length > 0
                  ? Math.round((completedCount / visibleQuickStartSteps.length) * 100)
                  : 0
              }%`,
            }}
          />
        </div>

        <div className="divide-y divide-slate-100">
          {visibleQuickStartSteps.map((step) => {
            const isDone = Boolean(completedSteps[step.id]);
            return (
              <div
                key={step.id}
                className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => toggleStepDone(step.id)}
                  className="flex items-start gap-3 text-left flex-1 cursor-pointer group"
                >
                  {isDone ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300 group-hover:text-blue-800 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div
                      className={`text-xs sm:text-sm font-bold ${
                        isDone ? 'text-slate-400 line-through' : 'text-slate-900'
                      }`}
                    >
                      {step.title}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      {step.description}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate(step.targetTab);
                    window.scrollTo(0, 0);
                  }}
                  className="px-3.5 py-2 bg-slate-50 hover:bg-blue-950 text-blue-950 hover:text-white border border-slate-200 hover:border-blue-950 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 self-start sm:self-center transition-colors cursor-pointer"
                >
                  <span>បើក {step.tabLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main Chapters List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm sm:text-base font-bold text-slate-950">
            ខ្លឹមសារសៀវភៅណែនាំលម្អិត ({filteredChapters.length} ជំពូក)
          </h3>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                const allOpen: Record<string, boolean> = {};
                MANUAL_CHAPTERS.forEach((c) => {
                  allOpen[c.id] = true;
                });
                setExpandedChapterIds(allOpen);
              }}
              className="text-blue-900 hover:underline font-semibold cursor-pointer"
            >
              បើកទាំងអស់
            </button>
            <span className="text-slate-300">|</span>
            <button
              type="button"
              onClick={() => setExpandedChapterIds({})}
              className="text-slate-600 hover:underline font-semibold cursor-pointer"
            >
              បង្រួមទាំងអស់
            </button>
          </div>
        </div>

        {filteredChapters.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">
              មិនមានជំពូកត្រូវនឹងពាក្យស្វែងរក "{searchQuery}" ទេ
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setAudienceFilter('all');
              }}
              className="text-xs font-bold text-blue-900 hover:underline cursor-pointer"
            >
              បង្ហាញជំពូកទាំងអស់វិញ
            </button>
          </div>
        ) : (
          filteredChapters.map((chapter) => {
            const isExpanded = searchQuery.trim().length > 0 || Boolean(expandedChapterIds[chapter.id]);
            return (
              <article
                key={chapter.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleChapter(chapter.id)}
                  className="w-full p-5 sm:p-6 flex items-start justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-semibold">
                      <span className="text-blue-900 font-bold">{chapter.number}</span>
                      <span aria-hidden="true">·</span>
                      <span>{chapter.subtitle}</span>
                    </div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-950 leading-snug">
                      {chapter.title}
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed pt-0.5">
                      {chapter.overview}
                    </p>
                  </div>
                  <div className="p-1.5 text-slate-400 shrink-0">
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5" />
                    ) : (
                      <ChevronDown className="w-5 h-5" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-100 divide-y divide-slate-100 px-5 sm:px-6 pb-5">
                    {chapter.modules.map((mod) => (
                      <div key={mod.id} className="py-5 first:pt-4 last:pb-1 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <h5 className="text-xs sm:text-sm font-bold text-blue-950">
                            {mod.title}
                          </h5>
                          {mod.targetTab && (
                            <button
                              type="button"
                              onClick={() => {
                                onNavigate(mod.targetTab!);
                                window.scrollTo(0, 0);
                              }}
                              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-950 text-blue-900 hover:text-white border border-blue-200 hover:border-blue-950 rounded-lg text-[11px] font-bold flex items-center gap-1.5 self-start sm:self-center shrink-0 transition-colors cursor-pointer"
                            >
                              <span>ចូលទៅ "{mod.tabLabel}"</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        <ol className="space-y-2 pl-1">
                          {mod.steps.map((stepText, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2.5 text-xs text-slate-800 leading-relaxed"
                            >
                              <span className="font-mono font-bold text-blue-900 shrink-0 w-5 text-right tabular-nums">
                                {idx + 1}.
                              </span>
                              <span>{stepText}</span>
                            </li>
                          ))}
                        </ol>

                        {mod.tip && (
                          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-start gap-2 leading-relaxed">
                            <Lightbulb className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <div>
                              <strong>គន្លឹះសំខាន់៖ </strong>
                              {mod.tip}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* Bottom Grid: Keyboard Shortcuts + Frequently Asked Questions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Keyboard Shortcuts */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Keyboard className="w-4 h-4 text-blue-900" />
            <h3 className="text-sm font-bold text-slate-950">
              ផ្លូវកាត់ក្ដារចុចលើកុំព្យូទ័រ (Keyboard Shortcuts)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr>
                  <th className="py-2 px-3 font-semibold w-28">គ្រាប់ចុច</th>
                  <th className="py-2 px-3 font-semibold">មុខងារ</th>
                </tr>
              </thead>
              <tbody>
                {SHORTCUTS_LIST.map((sc) => (
                  <tr key={sc.keys}>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <kbd className="px-2 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px] font-mono font-bold text-slate-900">
                        {sc.keys}
                      </kbd>
                    </td>
                    <td className="py-2 px-3 text-slate-700">{sc.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* FAQ */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <HelpCircle className="w-4 h-4 text-blue-900" />
            <h3 className="text-sm font-bold text-slate-950">
              សំណួរញឹកញាប់ និងដំណោះស្រាយបញ្ហា (FAQ)
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {FAQ_ITEMS.map((item, idx) => (
              <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="text-xs font-bold text-slate-900">{item.q}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Printable Official A4 User Handbook Portal */}
      {isPrintPreviewOpen &&
        createPortal(
          <div
            id="official-print-modal-overlay"
            className="fixed inset-0 bg-slate-900/70 z-50 flex items-start justify-center p-2 sm:p-5 overflow-y-auto overscroll-contain print:p-0 print:bg-white print:static"
          >
            <div
              id="official-print-modal-card"
              className="bg-slate-100 rounded-2xl max-w-4xl w-full p-3 sm:p-6 shadow-2xl my-2 sm:my-6 border border-slate-200 space-y-4 print:bg-white print:shadow-none print:border-none print:p-0 print:my-0 print:max-w-none"
            >
              {/* Screen Toolbar */}
              <div className="no-print bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-900" />
                  <span className="font-moul text-xs sm:text-sm font-bold text-blue-950">
                    ទម្រង់បោះពុម្ពសៀវភៅណែនាំផ្លូវការ A4
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintHandbook}
                    className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>បោះពុម្ព / Save as PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPrintPreviewOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                    aria-label="បិទ"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* A4 Printable Document */}
              <div
                id="official-print-sheet"
                className="print-sheet font-khmer text-slate-950 bg-white w-full max-w-[210mm] mx-auto p-6 sm:p-10 rounded-xl border border-slate-300 shadow-xs print:rounded-none print:border-none print:shadow-none print:p-0 print:max-w-none box-border"
              >
                {/* MoEYS Official Header */}
                <div className="grid grid-cols-3 items-start gap-2 pb-3">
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
                  <div className="flex items-center justify-center pt-1">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 aspect-square shrink-0 rounded-full bg-white overflow-hidden flex items-center justify-center">
                      <img
                        src={SCHOOL_LOGO_URL}
                        alt="Logo វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់"
                        className="w-full h-full object-contain rounded-full"
                      />
                    </div>
                  </div>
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

                <div className="border-t-2 border-b border-slate-900 h-1 mb-5"></div>

                {/* Handbook Title */}
                <div className="text-center space-y-1.5 mb-6">
                  <h1 className="font-moul text-base sm:text-lg font-bold text-blue-950 leading-[1.95]">
                    សៀវភៅណែនាំការប្រើប្រាស់ប្រព័ន្ធគ្រប់គ្រងសាលារៀន
                  </h1>
                  <p className="text-xs text-slate-700">
                    សម្រាប់នាយកសាលា គ្រូបង្រៀន សិស្សានុសិស្ស និងអាណាព្យាបាល · បោះពុម្ពថ្ងៃទី {formatKhmerDate(getTodayLocalStr())}
                  </p>
                </div>

                {/* Quick Table of Contents */}
                <div className="border border-slate-400 p-4 mb-6 text-xs">
                  <div className="font-bold text-slate-950 mb-2 border-b border-slate-300 pb-1">
                    មាតិកាសង្ខេប (Table of Contents)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                    {MANUAL_CHAPTERS.map((c) => (
                      <div key={c.id} className="text-slate-800">
                        <strong>{c.number}៖</strong> {c.title}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Printable Chapters */}
                <div className="space-y-6">
                  {MANUAL_CHAPTERS.map((chapter) => (
                    <div key={chapter.id} className="space-y-3">
                      <div className="border-b-2 border-slate-800 pb-1">
                        <h2 className="font-moul text-xs sm:text-sm font-bold text-blue-950 leading-[1.9]">
                          {chapter.number}៖ {chapter.title}
                        </h2>
                        <p className="text-[11px] text-slate-700">{chapter.overview}</p>
                      </div>

                      <div className="space-y-3 pl-1">
                        {chapter.modules.map((mod) => (
                          <div key={mod.id} className="break-inside-avoid space-y-1">
                            <div className="text-xs font-bold text-slate-950">
                              • {mod.title} <span className="font-normal text-slate-600">(ម៉ឺនុយ៖ {mod.tabLabel})</span>
                            </div>
                            <ol className="space-y-1 pl-4 text-xs text-slate-900">
                              {mod.steps.map((st, idx) => (
                                <li key={idx} className="leading-relaxed">
                                  {idx + 1}. {st}
                                </li>
                              ))}
                            </ol>
                            {mod.tip && (
                              <div className="pl-4 text-[11px] text-slate-700 italic">
                                គន្លឹះ៖ {mod.tip}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Printable Shortcuts & FAQ */}
                <div className="print-page-break mt-8 pt-4 space-y-6">
                  <div className="break-inside-avoid">
                    <h2 className="font-moul text-xs sm:text-sm font-bold text-blue-950 border-b-2 border-slate-800 pb-1 mb-3 leading-[1.9]">
                      ឧបសម្ព័ន្ធ ក៖ ផ្លូវកាត់ក្ដារចុចលើកុំព្យូទ័រ (Keyboard Shortcuts)
                    </h2>
                    <table className="w-full border-collapse border border-slate-400 text-xs">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-400 py-1.5 px-3 text-left w-32">គ្រាប់ចុច</th>
                          <th className="border border-slate-400 py-1.5 px-3 text-left">មុខងារប្រើប្រាស់</th>
                        </tr>
                      </thead>
                      <tbody>
                        {SHORTCUTS_LIST.map((sc) => (
                          <tr key={sc.keys}>
                            <td className="border border-slate-400 py-1.5 px-3 font-mono font-bold">
                              {sc.keys}
                            </td>
                            <td className="border border-slate-400 py-1.5 px-3">{sc.desc}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="break-inside-avoid space-y-2">
                    <h2 className="font-moul text-xs sm:text-sm font-bold text-blue-950 border-b-2 border-slate-800 pb-1 mb-2 leading-[1.9]">
                      ឧបសម្ព័ន្ធ ខ៖ សំណួរញឹកញាប់ និងដំណោះស្រាយបញ្ហា (FAQ)
                    </h2>
                    {FAQ_ITEMS.map((item, idx) => (
                      <div key={idx} className="text-xs space-y-0.5 pb-1">
                        <div className="font-bold text-slate-950">{item.q}</div>
                        <div className="text-slate-800 leading-relaxed pl-3">{item.a}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
