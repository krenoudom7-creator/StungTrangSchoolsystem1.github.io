import React, { useState, useEffect, useCallback } from 'react';
import { storage } from './services/storage.ts';
import { User, Student, Teacher, SchoolClass, Subject, AttendanceRecord, Exam, ExamResult, AcademicYear, NotificationItem, AuditLogItem } from './types/index.ts';
import { Header } from './components/Header.tsx';
import { Sidebar, NavTab, getNavItemMeta } from './components/Sidebar.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { AttendanceView } from './components/AttendanceView.tsx';
import { AttendanceReportsView } from './components/AttendanceReportsView.tsx';
import { StudentView } from './components/StudentView.tsx';
import { TeacherView } from './components/TeacherView.tsx';
import { ClassView } from './components/ClassView.tsx';
import { SubjectView } from './components/SubjectView.tsx';
import { AcademicYearView } from './components/AcademicYearView.tsx';
import { TelegramNotificationView } from './components/TelegramNotificationView.tsx';
import { SecurityBackupView } from './components/SecurityBackupView.tsx';
import { GradeExamView } from './components/GradeExamView.tsx';
import { TimetableView } from './components/TimetableView.tsx';
import { BehaviorView } from './components/BehaviorView.tsx';
import { UsersManagementView } from './components/UsersManagementView.tsx';
import { ParentStudentPortalView } from './components/ParentStudentPortalView.tsx';
import { AcademicAnalyticsView } from './components/AcademicAnalyticsView.tsx';
import { TeacherAttendanceView } from './components/TeacherAttendanceView.tsx';
import { LeaveAndHolidaysView } from './components/LeaveAndHolidaysView.tsx';
import { LibraryView } from './components/LibraryView.tsx';
import { ExamRoomsView } from './components/ExamRoomsView.tsx';
import { ExecutiveReportView } from './components/ExecutiveReportView.tsx';
import { QrVerificationView } from './components/QrVerificationView.tsx';
import { NoticeboardView } from './components/NoticeboardView.tsx';
import { ScholarshipView } from './components/ScholarshipView.tsx';
import { ParentMeetingsAndAppealsView } from './components/ParentMeetingsAndAppealsView.tsx';
import { ClubsAndOlympiadView } from './components/ClubsAndOlympiadView.tsx';
import { GateKioskView } from './components/GateKioskView.tsx';
import { AiAdvisorView } from './components/AiAdvisorView.tsx';
import { FloatingAiAssistant } from './components/FloatingAiAssistant.tsx';
import { ExamBankQuizView } from './components/ExamBankQuizView.tsx';
import { UserManualView } from './components/UserManualView.tsx';
import { LoginModal } from './components/LoginModal.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { PrintReportModal } from './components/PrintReportModal.tsx';
import { BellNotificationToast, ToastData } from './components/BellNotificationToast.tsx';
import { DesktopCommandPalette } from './components/DesktopCommandPalette.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { ThemeSettingsModal } from './components/ThemeSettingsModal.tsx';
import {
  ThemeSettings,
  loadThemeSettings,
  saveThemeSettings,
  applyThemeSettings,
  resetThemeSettings,
} from './utils/themeSettings.ts';
import { checkAbsenceWarning } from './utils/calculations.ts';
import {
  useIsAndroidPhone,
  ANDROID_ALLOWED_TABS,
  checkIsAndroidPhone,
} from './utils/deviceMode.ts';
import {
  Menu,
  X,
  LayoutDashboard,
  CalendarCheck2,
  FileSpreadsheet,
  GraduationCap,
  Award,
  MoreHorizontal,
  ArrowLeft,
  Search,
  UserCircle2,
  CalendarDays,
  Megaphone,
} from 'lucide-react';

export default function App() {
  const isAndroidPhone = useIsAndroidPhone();
  const [dbState, setDbState] = useState(() => storage.getDatabase());
  const [currentUser, setCurrentUser] = useState<User | null>(() => storage.getCurrentSession());
  const [currentTab, setCurrentTab] = useState<NavTab>(() => {
    if (checkIsAndroidPhone()) return 'attendance';
    const initialUser = storage.getCurrentSession();
    return initialUser && (initialUser.role === 'student' || initialUser.role === 'parent')
      ? 'portal'
      : 'dashboard';
  });
  const [attendanceTargetClassId, setAttendanceTargetClassId] = useState<string | undefined>(undefined);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() => loadThemeSettings());
  const [publicVerifyCode, setPublicVerifyCode] = useState<string | null>(() => {
    try {
      if (typeof window === 'undefined') return null;
      const searchParams = new URLSearchParams(window.location.search);
      const fromSearch = searchParams.get('verify') || searchParams.get('doc');
      if (fromSearch && fromSearch.trim()) return fromSearch.trim();
      const hash = window.location.hash || '';
      const qIdx = hash.indexOf('?');
      if (qIdx >= 0) {
        const hashParams = new URLSearchParams(hash.slice(qIdx + 1));
        const fromHash = hashParams.get('verify') || hashParams.get('doc');
        if (fromHash && fromHash.trim()) return fromHash.trim();
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('stungtrang_pshs_desktop_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('stungtrang_pshs_desktop_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleCloseCommandPalette = useCallback(() => {
    setIsCommandPaletteOpen(false);
  }, []);

  useEffect(() => {
    applyThemeSettings(themeSettings);
  }, [themeSettings]);

  const handleUpdateThemeSettings = useCallback((next: ThemeSettings) => {
    setThemeSettings(next);
    applyThemeSettings(next);
    saveThemeSettings(next);
  }, []);

  const handleResetThemeSettings = useCallback(() => {
    const defaults = resetThemeSettings();
    setThemeSettings(defaults);
  }, []);

  useEffect(() => {
    if (isAndroidPhone && !ANDROID_ALLOWED_TABS.includes(currentTab)) {
      setCurrentTab('attendance');
    }
  }, [isAndroidPhone, currentTab]);

  // Desktop PC Keyboard Shortcuts (Ctrl+K Quick Search, Alt+B Sidebar, Alt+1..8 & Alt+T Tabs)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isAndroidPhone) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const key = e.key.toLowerCase();
      const tabShortcutMap: Record<string, NavTab> = {
        '1': 'dashboard',
        '2': 'attendance',
        '3': 'attendance_reports',
        '4': 'grades',
        '5': 'timetable',
        '6': 'students',
        '7': 'teachers',
        '8': 'classes',
        t: 'telegram',
      };

      if (key === 'b') {
        e.preventDefault();
        handleToggleSidebar();
      } else if (tabShortcutMap[key]) {
        e.preventDefault();
        setCurrentTab(tabShortcutMap[key]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleToggleSidebar, isAndroidPhone]);

  const handleOpenClassAttendance = useCallback((classId?: string) => {
    if (classId) {
      setAttendanceTargetClassId(classId);
    }
    setCurrentTab('attendance');
  }, []);

  // Floating Bell Notification Toast state
  const [activeToast, setActiveToast] = useState<ToastData | null>(null);

  const handleCloseToast = useCallback(() => {
    setActiveToast(null);
  }, []);

  const handleTriggerToast = useCallback((toast: ToastData) => {
    setActiveToast({
      id: `toast-${Date.now()}`,
      ...toast,
    });
  }, []);

  // Print modal state
  const [printModalInfo, setPrintModalInfo] = useState<{
    isOpen: boolean;
    reportType: 'attendance' | 'exam';
    data: any;
  }>({
    isOpen: false,
    reportType: 'attendance',
    data: null,
  });

  // Subscribe to storage changes
  useEffect(() => {
    const unsubscribe = storage.subscribe(() => {
      setDbState({ ...storage.getDatabase() });
    });
    return unsubscribe;
  }, []);

  // Universal PC Mouse Drag-to-Scroll & Wheel Horizontal Scroll for all .overflow-x-auto tables/bars
  useEffect(() => {
    let activeEl: HTMLElement | null = null;
    let startX = 0;
    let startScrollLeft = 0;
    let isDragging = false;

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return; // left click only
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Do not hijack clicks on interactive form controls
      if (target.closest('input, select, textarea, button, a, label, [role="button"]')) {
        return;
      }
      const scrollContainer = target.closest('.overflow-x-auto') as HTMLElement | null;
      if (!scrollContainer || scrollContainer.scrollWidth <= scrollContainer.clientWidth) {
        return;
      }
      activeEl = scrollContainer;
      startX = e.pageX;
      startScrollLeft = scrollContainer.scrollLeft;
      isDragging = false;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!activeEl) return;
      const dx = e.pageX - startX;
      if (!isDragging && Math.abs(dx) > 5) {
        isDragging = true;
        activeEl.classList.add('is-dragging-scroll');
      }
      if (isDragging) {
        e.preventDefault();
        activeEl.scrollLeft = startScrollLeft - dx * 1.25;
      }
    };

    const handleMouseUp = () => {
      if (activeEl) {
        activeEl.classList.remove('is-dragging-scroll');
        activeEl = null;
      }
      isDragging = false;
    };

    // Allow vertical mouse wheel on purely horizontal pill/button bars to scroll horizontally on PC
    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const scrollContainer = target.closest('.overflow-x-auto') as HTMLElement | null;
      if (!scrollContainer) return;
      const canScrollX = scrollContainer.scrollWidth > scrollContainer.clientWidth + 2;
      const canScrollY = scrollContainer.scrollHeight > scrollContainer.clientHeight + 8;
      // If it is a horizontal bar (or Shift key is held) and not a vertically scrolling box
      if (canScrollX && (!canScrollY && scrollContainer.clientHeight < 95)) {
        const atLeft = scrollContainer.scrollLeft <= 0 && e.deltaY < 0;
        const atRight =
          scrollContainer.scrollLeft + scrollContainer.clientWidth >= scrollContainer.scrollWidth - 1 &&
          e.deltaY > 0;
        if (!atLeft && !atRight) {
          e.preventDefault();
          scrollContainer.scrollLeft += e.deltaY;
        }
      }
    };

    window.addEventListener('mousedown', handleMouseDown, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: false });
    window.addEventListener('mouseup', handleMouseUp, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Show notification toast on load only when there is an active unread alert
  useEffect(() => {
    if (publicVerifyCode !== null) return;
    const timer = setTimeout(() => {
      const unreadAlert = dbState.notifications.find((n) => n.status === 'sent');
      if (unreadAlert) {
        handleTriggerToast({
          title: unreadAlert.title,
          message: unreadAlert.message,
          type: 'warning',
          actionLabel: 'ពិនិត្យមើលវត្តមាន',
          actionTab: 'attendance',
          duration: 6500,
        });
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [handleTriggerToast, publicVerifyCode]);

  const handleRefresh = () => {
    setDbState({ ...storage.getDatabase() });
  };

  const handleLogout = () => {
    storage.clearSession();
    setCurrentUser(null);
  };

  // Trigger official print modal
  const handleOpenPrintReport = (type: 'attendance' | 'exam', payload: any) => {
    setPrintModalInfo({
      isOpen: true,
      reportType: type,
      data: payload,
    });
  };

  // Public QR Verification Portal (accessible without login when scanning ?verify= or ?doc=)
  if (publicVerifyCode !== null) {
    return (
      <QrVerificationView
        initialCode={publicVerifyCode}
        isPublicGate
        students={dbState.students}
        teachers={dbState.teachers}
        classes={dbState.classes}
        onExitPublic={() => {
          try {
            window.history.replaceState({}, '', window.location.pathname);
          } catch {
            // ignore
          }
          setPublicVerifyCode(null);
        }}
      />
    );
  }

  // If user is not authenticated, render full-screen login gate
  if (!currentUser) {
    return (
      <LoginScreen
        onLoginSuccess={(authedUser) => {
          setCurrentUser(authedUser);
          setCurrentTab(
            checkIsAndroidPhone()
              ? 'attendance'
              : authedUser.role === 'student' || authedUser.role === 'parent'
              ? 'portal'
              : 'dashboard'
          );
          handleRefresh();
        }}
      />
    );
  }

  // Count unexcused absence warnings for sidebar badge
  const unexcusedCount = dbState.students.reduce((acc, student) => {
    const studentRecs = dbState.attendanceRecords.filter((r) => r.studentId === student.id);
    const warning = checkAbsenceWarning(studentRecs, 2);
    return warning.isWarned ? acc + 1 : acc;
  }, 0);

  const activeNavMeta = getNavItemMeta(currentTab);
  const isPortalUser = currentUser.role === 'student' || currentUser.role === 'parent';

  return (
    <div className="app-theme-shell min-h-screen bg-slate-50 flex flex-col font-khmer text-slate-800 antialiased">
      {/* App Shell Wrapper (Hidden completely when printing report) */}
      <div className="app-shell flex-1 flex flex-col">
        {/* Top Navigation Bar */}
        <Header
          currentUser={currentUser}
          onSwitchUser={(user) => {
            storage.setSession(user);
            setCurrentUser(user);
            if (isAndroidPhone) {
              setCurrentTab('attendance');
            } else if (user.role === 'student' || user.role === 'parent') {
              setCurrentTab('portal');
            } else if (currentTab === 'portal') {
              setCurrentTab('dashboard');
            }
          }}
          allUsers={dbState.users}
          notifications={dbState.notifications}
          onOpenNotifications={() => setCurrentTab(isAndroidPhone ? 'attendance' : 'telegram')}
          onOpenTelegramModal={() => setCurrentTab(isAndroidPhone ? 'attendance' : 'telegram')}
          onOpenLoginModal={() => setIsLoginModalOpen(true)}
          onLogout={handleLogout}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={handleToggleSidebar}
          onOpenCommandPalette={isAndroidPhone ? undefined : () => setIsCommandPaletteOpen(true)}
          onOpenManual={
            isAndroidPhone
              ? undefined
              : () => {
                  setCurrentTab('user_manual');
                  window.scrollTo(0, 0);
                }
          }
          onOpenThemeSettings={() => setIsThemeModalOpen(true)}
        />

      {/* Mobile Menu Bar Toggle (Compact & Clear with RGB Edge) */}
      <div className="md:hidden relative bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between no-print sticky top-[52px] sm:top-[66px] z-20 border-b border-slate-800">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <span className="text-xs font-semibold text-amber-300 truncate">
            {activeNavMeta.item.label}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="rgb-nav-item-glow is-rgb-always px-2.5 py-1 rounded-lg bg-slate-800 text-amber-300 hover:text-white flex items-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0 transition-transform duration-150 active:scale-95"
        >
          {isMobileMenuOpen ? <X className="w-3.5 h-3.5" /> : <Menu className="w-3.5 h-3.5" />}
          <span>ម៉ឺនុយទាំងអស់</span>
        </button>
        <div
          className="absolute bottom-0 left-0 right-0 h-[2px] rgb-menu-strip pointer-events-none"
          aria-hidden="true"
        />
      </div>

      <div className="flex-1 flex flex-col md:flex-row min-w-0">
        {/* Sidebar Desktop */}
        <div className="hidden md:block flex-shrink-0">
          <Sidebar
            currentTab={currentTab}
            onSelectTab={(tab) => setCurrentTab(tab)}
            userRole={currentUser.role}
            unexcusedCount={unexcusedCount}
            collapsed={isSidebarCollapsed}
            allowedTabsFilter={isAndroidPhone ? ANDROID_ALLOWED_TABS : undefined}
          />
        </div>

        {/* Mobile Sidebar Drawer (Scrollable on Android Touch Devices) */}
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/70 backdrop-blur-[1px] transition-opacity"
              onClick={() => setIsMobileMenuOpen(false)}
            ></div>
            <div className="relative flex-1 flex flex-col max-w-[82vw] sm:max-w-xs w-full h-full max-h-[100dvh] overflow-y-auto overscroll-contain bg-slate-900 z-50 shadow-xl animate-drawer-in">
              <div
                className="absolute top-0 left-0 bottom-0 w-[2.5px] rgb-menu-edge pointer-events-none z-30"
                aria-hidden="true"
              />
              <div
                className="absolute top-0 right-0 bottom-0 w-[2.5px] rgb-menu-edge pointer-events-none z-30"
                aria-hidden="true"
              />
              <div className="sticky top-0 z-20 flex items-center justify-between px-3 py-2 bg-slate-950 border-b border-amber-500/25">
                <span className="font-moul text-xs text-amber-400">ម៉ឺនុយប្រព័ន្ធសាលារៀន</span>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-1 rounded-lg bg-slate-800 text-slate-200 hover:text-white border border-slate-700 cursor-pointer flex items-center gap-1 text-xs transition-transform active:scale-95"
                  aria-label="បិទម៉ឺនុយ"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>បិទ</span>
                </button>
              </div>
              <Sidebar
                currentTab={currentTab}
                onSelectTab={(tab) => {
                  setCurrentTab(tab);
                  setIsMobileMenuOpen(false);
                  window.scrollTo(0, 0);
                }}
                userRole={currentUser.role}
                unexcusedCount={unexcusedCount}
                allowedTabsFilter={isAndroidPhone ? ANDROID_ALLOWED_TABS : undefined}
              />
            </div>
          </div>
        )}

        {/* Main Content Area (Wide Desktop Support up to 1600px) */}
        <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6 xl:p-7 max-w-[1600px] mx-auto w-full pb-24 md:pb-10 print:p-0 print:m-0 print:max-w-none print:overflow-visible">
          {/* Contextual Breadcrumb & Page Description Bar */}
          <div className="mb-4 sm:mb-5 pb-3 border-b border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 no-print">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium flex-wrap">
                {!isAndroidPhone && !isPortalUser && currentTab !== 'dashboard' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCurrentTab('dashboard')}
                      className="hover:text-blue-900 transition-colors cursor-pointer"
                    >
                      ផ្ទាំងគ្រប់គ្រង
                    </button>
                    <span aria-hidden="true">/</span>
                  </>
                )}
                <span>{activeNavMeta.group.label}</span>
                <span aria-hidden="true">/</span>
                <span className="text-blue-950 font-semibold">{activeNavMeta.item.label}</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {activeNavMeta.item.description}
              </p>
            </div>

            {!isAndroidPhone && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCommandPaletteOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5 text-blue-900" />
                  <span>ស្វែងរកមុខងារ</span>
                </button>

                {!isPortalUser && currentTab !== 'dashboard' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentTab('dashboard');
                      window.scrollTo(0, 0);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-950 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>ត្រឡប់ទៅផ្ទាំងដើម</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div key={currentTab} className="animate-tab-enter">
          {currentTab === 'dashboard' && (
            <DashboardView
              students={dbState.students}
              teachers={dbState.teachers}
              classes={dbState.classes}
              attendanceRecords={dbState.attendanceRecords}
              examResults={dbState.examResults}
              userRole={currentUser.role}
              onNavigate={(tab) => setCurrentTab(tab)}
              onOpenTelegramModal={() => setCurrentTab('telegram')}
              onTriggerToast={(toast) => setActiveToast(toast)}
              onRefresh={handleRefresh}
              onRequireServerAuth={() => setIsLoginModalOpen(true)}
            />
          )}

          {currentTab === 'attendance' && (
            <AttendanceView
              students={dbState.students}
              classes={dbState.classes}
              subjects={dbState.subjects}
              academicYears={dbState.academicYears}
              attendanceRecords={dbState.attendanceRecords}
              currentUser={currentUser}
              initialClassId={attendanceTargetClassId}
              onOpenTelegramModal={() => setCurrentTab('telegram')}
            />
          )}

          {currentTab === 'attendance_reports' && (
            <AttendanceReportsView
              students={dbState.students}
              classes={dbState.classes}
              attendanceRecords={dbState.attendanceRecords}
              onPrintOfficialReport={handleOpenPrintReport}
            />
          )}

          {currentTab === 'grades' && (
            <GradeExamView
              students={dbState.students}
              classes={dbState.classes}
              subjects={dbState.subjects}
              exams={dbState.exams}
              examResults={dbState.examResults}
              attendanceRecords={dbState.attendanceRecords}
              academicYears={dbState.academicYears}
              currentUser={currentUser}
              onRefresh={handleRefresh}
              onPrintOfficialReport={handleOpenPrintReport}
            />
          )}

          {currentTab === 'timetable' && (
            <TimetableView
              classes={dbState.classes}
              teachers={dbState.teachers}
              subjects={dbState.subjects}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'students' && (
            <StudentView
              students={dbState.students}
              classes={dbState.classes}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'teachers' && (
            <TeacherView
              teachers={dbState.teachers}
              classes={dbState.classes}
              onRefresh={handleRefresh}
              onTakeAttendance={handleOpenClassAttendance}
            />
          )}

          {currentTab === 'classes' && (
            <ClassView
              classes={dbState.classes}
              teachers={dbState.teachers}
              students={dbState.students}
              onRefresh={handleRefresh}
              onTakeAttendance={handleOpenClassAttendance}
            />
          )}

          {currentTab === 'subjects' && (
            <SubjectView
              subjects={dbState.subjects}
              teachers={dbState.teachers}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'academic_year' && (
            <AcademicYearView
              academicYears={dbState.academicYears}
              classes={dbState.classes}
              students={dbState.students}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'behavior' && (
            <BehaviorView
              students={dbState.students}
              classes={dbState.classes}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'telegram' && (
            <TelegramNotificationView
              notifications={dbState.notifications}
              students={dbState.students}
              classes={dbState.classes}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'security_db' && (
            <SecurityBackupView
              auditLogs={dbState.auditLogs}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'users' && (
            <UsersManagementView
              users={dbState.users}
              currentUser={currentUser}
              classes={dbState.classes}
              subjects={dbState.subjects}
              onRefresh={handleRefresh}
              onRequireServerAuth={() => setIsLoginModalOpen(true)}
            />
          )}

          {currentTab === 'portal' && (
            <ParentStudentPortalView
              students={dbState.students}
              classes={dbState.classes}
              subjects={dbState.subjects}
              exams={dbState.exams}
              examResults={dbState.examResults}
              attendanceRecords={dbState.attendanceRecords}
              timetable={dbState.timetable || []}
              behaviorRecords={dbState.behaviorRecords || []}
              borrowRecords={dbState.borrowRecords || []}
              leaveRequests={dbState.leaveRequests || []}
              currentUser={currentUser}
              onRefresh={handleRefresh}
              onRequireServerAuth={() => setIsLoginModalOpen(true)}
            />
          )}

          {currentTab === 'analytics' && (
            <AcademicAnalyticsView
              students={dbState.students}
              classes={dbState.classes}
              subjects={dbState.subjects}
              exams={dbState.exams}
              examResults={dbState.examResults}
              attendanceRecords={dbState.attendanceRecords}
              behaviorRecords={dbState.behaviorRecords || []}
              onRefresh={handleRefresh}
              onNavigate={(tab) => setCurrentTab(tab)}
              onRequireServerAuth={() => setIsLoginModalOpen(true)}
            />
          )}

          {currentTab === 'teacher_attendance' && (
            <TeacherAttendanceView
              teachers={dbState.teachers}
              classes={dbState.classes}
              currentUser={currentUser}
              onRefresh={handleRefresh}
              onRequireServerAuth={() => setIsLoginModalOpen(true)}
            />
          )}

          {currentTab === 'leaves_holidays' && (
            <LeaveAndHolidaysView
              students={dbState.students}
              teachers={dbState.teachers}
              classes={dbState.classes}
              currentUser={currentUser}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'library' && (
            <LibraryView
              students={dbState.students}
              teachers={dbState.teachers}
              classes={dbState.classes}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'exam_rooms' && (
            <ExamRoomsView
              exams={dbState.exams}
              classes={dbState.classes}
              students={dbState.students}
              teachers={dbState.teachers}
              currentUser={currentUser}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'executive_report' && (
            <ExecutiveReportView
              students={dbState.students}
              teachers={dbState.teachers}
              classes={dbState.classes}
              subjects={dbState.subjects}
              exams={dbState.exams}
              examResults={dbState.examResults}
              attendanceRecords={dbState.attendanceRecords}
              currentUser={currentUser}
            />
          )}

          {currentTab === 'qr_verify' && (
            <QrVerificationView
              currentUser={currentUser}
              students={dbState.students}
              teachers={dbState.teachers}
              classes={dbState.classes}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'noticeboard' && (
            <NoticeboardView
              announcements={dbState.announcements || []}
              currentUser={currentUser}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'scholarships' && (
            <ScholarshipView
              scholarships={dbState.scholarships || []}
              students={dbState.students}
              classes={dbState.classes}
              academicYears={dbState.academicYears}
              currentUser={currentUser}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'pt_meetings' && (
            <ParentMeetingsAndAppealsView
              meetings={dbState.ptMeetings || []}
              appeals={dbState.gradeAppeals || []}
              students={dbState.students}
              teachers={dbState.teachers}
              classes={dbState.classes}
              subjects={dbState.subjects}
              exams={dbState.exams}
              examResults={dbState.examResults}
              currentUser={currentUser}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'clubs' && (
            <ClubsAndOlympiadView
              clubs={dbState.clubs || []}
              achievements={dbState.clubAchievements || []}
              students={dbState.students}
              teachers={dbState.teachers}
              classes={dbState.classes}
              currentUser={currentUser}
              onRefresh={handleRefresh}
            />
          )}

          {currentTab === 'gate_kiosk' && (
            <GateKioskView
              currentUser={currentUser}
              onRequireServerAuth={() => setIsLoginModalOpen(true)}
            />
          )}

          {currentTab === 'ai_advisor' && (
            <AiAdvisorView
              currentUser={currentUser}
              onRequireServerAuth={() => setIsLoginModalOpen(true)}
              onNavigate={(tab) => setCurrentTab(tab)}
            />
          )}

          {currentTab === 'exam_bank' && (
            <ExamBankQuizView
              currentUser={currentUser}
              onRequireServerAuth={() => setIsLoginModalOpen(true)}
            />
          )}

          {currentTab === 'user_manual' && (
            <UserManualView
              currentUser={currentUser}
              onNavigate={(tab) => setCurrentTab(tab)}
            />
          )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar with RGB Top Strip */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 px-1.5 py-1 z-30 flex items-center justify-around no-print shadow-lg safe-area-bottom">
        <div
          className="absolute top-0 left-0 right-0 h-[2px] rgb-menu-strip pointer-events-none"
          aria-hidden="true"
        />
        {isAndroidPhone ? (
          <>
            <button
              type="button"
              onClick={() => {
                setCurrentTab('attendance');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'attendance'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CalendarCheck2 className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'attendance' ? 'scale-110' : ''}`} />
              <span>អវត្តមាន</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTab('attendance_reports');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'attendance_reports'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileSpreadsheet className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'attendance_reports' ? 'scale-110' : ''}`} />
              <span>របាយការណ៍</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTab('students');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'students'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GraduationCap className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'students' ? 'scale-110' : ''}`} />
              <span>បញ្ចូលសិស្ស</span>
            </button>
          </>
        ) : isPortalUser ? (
          <>
            <button
              type="button"
              onClick={() => {
                setCurrentTab('portal');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'portal'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserCircle2 className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'portal' ? 'scale-110' : ''}`} />
              <span>ផតថល</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTab('grades');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'grades'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Award className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'grades' ? 'scale-110' : ''}`} />
              <span>ពិន្ទុ</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTab('timetable');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'timetable'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CalendarDays className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'timetable' ? 'scale-110' : ''}`} />
              <span>កាលវិភាគ</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTab('noticeboard');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'noticeboard'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Megaphone className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'noticeboard' ? 'scale-110' : ''}`} />
              <span>ប្រកាស</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setCurrentTab('dashboard');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'dashboard'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutDashboard className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'dashboard' ? 'scale-110' : ''}`} />
              <span>ផ្ទាំងដើម</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTab('attendance');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'attendance'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CalendarCheck2 className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'attendance' ? 'scale-110' : ''}`} />
              <span>វត្តមាន</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTab('grades');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'grades'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Award className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'grades' ? 'scale-110' : ''}`} />
              <span>ពិន្ទុ</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTab('students');
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                currentTab === 'students'
                  ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GraduationCap className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${currentTab === 'students' ? 'scale-110' : ''}`} />
              <span>សិស្ស</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center min-h-[44px] px-2.5 rounded-lg text-[10px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
            isMobileMenuOpen
              ? 'rgb-nav-item-glow is-rgb-always text-amber-400 font-bold bg-slate-800/95'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MoreHorizontal className="w-4 h-4 mb-0.5" />
          <span>ម៉ឺនុយ</span>
        </button>
      </nav>
      </div>

      {/* Floating Bell Notification Toast with RGB Glow */}
      <BellNotificationToast
        toast={activeToast}
        onClose={handleCloseToast}
        onNavigate={(tab) => {
          const nextTab = tab as NavTab;
          if (isAndroidPhone && !ANDROID_ALLOWED_TABS.includes(nextTab)) {
            setCurrentTab('attendance');
          } else {
            setCurrentTab(nextTab);
          }
        }}
      />

      {/* Official A4 Print Modal */}
      <PrintReportModal
        isOpen={printModalInfo.isOpen}
        onClose={() => setPrintModalInfo({ ...printModalInfo, isOpen: false })}
        reportType={printModalInfo.reportType}
        data={printModalInfo.data}
      />

      {/* Desktop Quick Command Palette (Ctrl+K) */}
      <DesktopCommandPalette
        isOpen={!isAndroidPhone && isCommandPaletteOpen}
        onClose={handleCloseCommandPalette}
        onSelectTab={setCurrentTab}
        onToggleSidebar={handleToggleSidebar}
        students={dbState.students}
      />

      {/* Offline Mode Connectivity Indicator */}
      <OfflineIndicator />

      {/* Global Floating School AI Assistant Drawer */}
      <FloatingAiAssistant
        currentUser={currentUser}
        hidden={isAndroidPhone || currentTab === 'ai_advisor' || publicVerifyCode !== null}
        onRequireServerAuth={() => setIsLoginModalOpen(true)}
        onNavigate={(tab) => setCurrentTab(tab)}
      />

      {/* Login Authentication Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onLoginSuccess={(authedUser) => {
          storage.setSession(authedUser);
          setCurrentUser(authedUser);
          if (isAndroidPhone) {
            setCurrentTab('attendance');
          } else if (authedUser.role === 'student' || authedUser.role === 'parent') {
            setCurrentTab('portal');
          } else if (currentTab === 'portal') {
            setCurrentTab('dashboard');
          }
          handleRefresh();
        }}
      />

      {/* ABA Mobile-Style Theme Settings Modal */}
      <ThemeSettingsModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
        settings={themeSettings}
        onUpdateSettings={handleUpdateThemeSettings}
        onReset={handleResetThemeSettings}
      />
    </div>
  );
}
