import React, { useState } from 'react';
import {
  Bell,
  Calendar,
  UserCheck,
  ChevronDown,
  AlertTriangle,
  ExternalLink,
  Key,
  Lock,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  HelpCircle,
  Palette,
} from 'lucide-react';
import { User, UserRole, NotificationItem } from '../types/index.ts';
import { formatKhmerDate, getTodayLocalStr } from '../utils/calculations.ts';
import { safeAvatar, DEFAULT_ADMIN_AVATAR, SCHOOL_LOGO_URL } from '../utils/avatar.ts';
import { storage } from '../services/storage.ts';
import { KhmerBorderStrip } from './KhmerOrnament.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface HeaderProps {
  currentUser: User;
  onSwitchUser: (user: User) => void;
  allUsers: User[];
  notifications: NotificationItem[];
  onOpenNotifications: () => void;
  onOpenTelegramModal: () => void;
  onOpenLoginModal: () => void;
  onLogout: () => void;
  onTriggerToast?: (toast: { title: string; message: string; type?: 'info' | 'warning' | 'alert' | 'success'; actionLabel?: string; actionTab?: any }) => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenManual?: () => void;
  onOpenThemeSettings?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  onSwitchUser,
  allUsers,
  notifications,
  onOpenNotifications,
  onOpenTelegramModal,
  onOpenLoginModal,
  onLogout,
  isSidebarCollapsed = false,
  onToggleSidebar,
  onOpenCommandPalette,
  onOpenManual,
  onOpenThemeSettings,
}) => {
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [isEditingPasscode, setIsEditingPasscode] = useState(false);
  const [newPasscodeInput, setNewPasscodeInput] = useState('');
  const [passcodeSavedMsg, setPasscodeSavedMsg] = useState('');

  const currentSharedCode = storage.getSystemAccessCode();

  const handleSaveInlinePasscode = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPasscodeInput.trim();
    if (trimmed.length < 4) return;
    storage.setSystemAccessCode(trimmed, currentUser.name);
    setIsEditingPasscode(false);
    setNewPasscodeInput('');
    setPasscodeSavedMsg(`បានធ្វើបច្ចុប្បន្នភាពលេខកូដរួម "${trimmed}" ទៅគ្រប់ឧបករណ៍!`);
    setTimeout(() => setPasscodeSavedMsg(''), 3500);
  };

  const todayStr = getTodayLocalStr();
  const khmerDateStr = formatKhmerDate(todayStr);

  const roleLabels: Record<UserRole, { label: string; badgeColor: string }> = {
    admin: { label: 'អភិបាលប្រព័ន្ធ (Admin)', badgeColor: 'bg-rose-100 text-rose-800' },
    director: { label: 'នាយកសាលា (Director)', badgeColor: 'bg-amber-100 text-amber-900' },
    teacher: { label: 'គ្រូបង្រៀន (Teacher)', badgeColor: 'bg-blue-100 text-blue-900' },
    student: { label: 'សិស្ស (Student)', badgeColor: 'bg-emerald-100 text-emerald-900' },
    parent: { label: 'អាណាព្យាបាល (Parent)', badgeColor: 'bg-purple-100 text-purple-900' },
  };

  const unreadAlerts = notifications.filter((n) => n.status === 'sent');

  return (
    <header className="app-header bg-white sticky top-0 z-30 border-b border-slate-200 no-print relative transition-colors duration-200">
      <div className="max-w-[1600px] mx-auto px-2.5 sm:px-5 lg:px-6">
        <div className="flex items-center justify-between min-h-[52px] sm:min-h-[66px] py-1.5 gap-2 sm:gap-4">
          {/* Brand & School Metadata */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            {onToggleSidebar && (
              <button
                type="button"
                onClick={onToggleSidebar}
                title={isSidebarCollapsed ? 'ពង្រីកម៉ឺនុយចំហៀង (Alt+B)' : 'បង្រួមម៉ឺនុយចំហៀង (Alt+B)'}
                className="hidden md:inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 hover:text-blue-950 transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            )}
            <div className="w-9 h-9 sm:w-10 sm:h-10 aspect-square shrink-0 rounded-full bg-white ring-1 ring-amber-300 flex items-center justify-center overflow-hidden">
              <img
                src={SCHOOL_LOGO_URL}
                alt="Logo បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់"
                className="w-full h-full object-contain rounded-full"
              />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-moul text-[11px] sm:text-sm text-blue-950 font-bold leading-[1.7] truncate">
                បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
              </h1>
              <p className="hidden sm:flex text-[11px] text-slate-500 font-medium items-center gap-1.5 truncate">
                <span>ឆ្នាំសិក្សា {storage.getCurrentAcademicYear()?.name || '២០២៥-២០២៦'}</span>
                <span aria-hidden="true">·</span>
                <span>ស្រុកស្ទឹងត្រង់ ខេត្តកំពង់ចាម</span>
              </p>
            </div>
          </div>

          {/* Right Actions: Search, Manual, Install, Date, Notifications, Account */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop Quick Command Palette Trigger (Ctrl+K) */}
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="ស្វែងរកម៉ឺនុយរហ័សលើកុំព្យូទ័រ (Ctrl+K)"
                className="hidden lg:inline-flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-600 bg-slate-100/90 hover:bg-slate-200/80 border border-slate-200 rounded-lg transition-all duration-150 active:scale-95 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-blue-900" />
                <span>ស្វែងរករហ័ស</span>
                <kbd className="px-1.5 py-0.2 text-[10px] font-mono font-bold bg-white border border-slate-300 rounded text-slate-700">
                  Ctrl+K
                </kbd>
              </button>
            )}

            {/* Desktop / Mobile PWA Install Button */}
            <PWAInstallButton variant="header" />

            {/* User Handbook / Help Guide Trigger */}
            {onOpenManual && (
              <button
                type="button"
                onClick={onOpenManual}
                title="សៀវភៅណែនាំការប្រើប្រាស់ប្រព័ន្ធ (User Manual)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-all duration-150 active:scale-95 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-blue-900" />
                <span className="hidden sm:inline">សៀវភៅណែនាំ</span>
              </button>
            )}

            {/* ABA-Style Theme Settings Trigger */}
            {onOpenThemeSettings && (
              <button
                type="button"
                onClick={onOpenThemeSettings}
                aria-label="កំណត់រចនាប័ទ្ម (Theme Settings)"
                title="កំណត់រចនាប័ទ្ម (Theme Settings)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-300/80 rounded-lg transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
              >
                <Palette className="w-4 h-4 text-amber-700" />
                <span className="hidden md:inline">រចនាប័ទ្ម</span>
              </button>
            )}

            {/* Date Display */}
            <div className="hidden xl:flex items-center gap-1.5 text-xs text-slate-600 px-2 py-1.5 whitespace-nowrap shrink-0">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span className="font-medium">{khmerDateStr}</span>
            </div>

            {/* Telegram Notification Center */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifMenu(!showNotifMenu);
                  setShowRoleMenu(false);
                }}
                aria-label="ការជូនដំណឹង"
                className={`relative p-2 rounded-lg transition-colors cursor-pointer ${
                  unreadAlerts.length > 0
                    ? 'text-amber-900 bg-amber-50 border border-amber-200'
                    : 'text-slate-600 hover:text-blue-900 hover:bg-slate-100'
                }`}
              >
                <Bell className={`w-4 h-4 sm:w-5 sm:h-5 ${unreadAlerts.length > 0 ? 'text-amber-600' : ''}`} />
                {unreadAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full bg-rose-600 text-[9px] sm:text-[10px] font-bold text-white border border-white tabular-nums">
                    {unreadAlerts.length}
                  </span>
                )}
              </button>

              {/* Notification Dropdown */}
              {showNotifMenu && (
                <div className="fixed sm:absolute right-2 sm:right-0 top-[54px] sm:top-auto sm:mt-2 w-[calc(100vw-1rem)] max-w-sm sm:w-96 max-h-[80dvh] overflow-y-auto overscroll-contain touch-pan-y bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-menu-expand">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 rounded-t-xl">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700">
                        <Bell className="w-4 h-4" />
                      </div>
                      <div>
                        <div>ការជូនដំណឹងប្រព័ន្ធ & Telegram</div>
                        <div className="text-[10px] text-slate-500 font-normal tabular-nums">
                          {unreadAlerts.length} សារមិនទាន់អាន · សរុប {notifications.length}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setShowNotifMenu(false);
                        onOpenTelegramModal();
                      }}
                      className="text-[11px] text-blue-700 hover:text-blue-900 font-medium hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>គ្រប់គ្រង Bot</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="max-h-64 overflow-y-auto overscroll-contain touch-pan-y divide-y divide-slate-100">
                    {notifications.slice(0, 5).map((n) => (
                      <div key={n.id} className="p-3 hover:bg-slate-50 transition-colors">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-rose-700 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {n.title}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(n.sentAt).toLocaleTimeString('km-KH', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{n.message}</p>
                        <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                          <span>ទៅកាន់: {n.recipientName}</span>
                          <span>·</span>
                          <span className="text-emerald-600 font-medium">ផ្ញើរួច (Telegram)</span>
                        </div>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <div className="p-6 text-center text-xs text-slate-400">
                        <Bell className="w-8 h-8 text-slate-300 mx-auto mb-1 stroke-1" />
                        មិនទាន់មានសារជូនដំណឹងថ្មីទេ
                      </div>
                    )}
                  </div>
                  <div className="p-2 border-t border-slate-100 text-center bg-slate-50/50">
                    <button
                      onClick={() => {
                        setShowNotifMenu(false);
                        onOpenNotifications();
                      }}
                      className="text-xs text-blue-800 font-bold hover:underline w-full py-1 cursor-pointer"
                    >
                      មើលប្រវត្តិសារទាំងអស់ ({notifications.length})
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Single Unified System Account Badge & Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowRoleMenu(!showRoleMenu);
                  setShowNotifMenu(false);
                }}
                className="flex items-center gap-1.5 sm:gap-2 px-1.5 py-1 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 transition-colors cursor-pointer"
                title="គណនីប្រព័ន្ធ & ចាកចេញ"
              >
                <img
                  src={safeAvatar(currentUser.avatar, DEFAULT_ADMIN_AVATAR)}
                  alt="គណនីរដ្ឋបាលរួម"
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover border border-amber-400"
                />
                <div className="text-left hidden md:block">
                  <div className="text-xs font-bold text-blue-950 leading-tight whitespace-nowrap">
                    {currentUser.role === 'student'
                      ? 'វិបផតថលសិស្ស'
                      : currentUser.role === 'parent'
                      ? 'វិបផតថលអាណាព្យាបាល'
                      : 'រដ្ឋបាលសាលារួម'}
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium whitespace-nowrap">
                    {currentUser.role === 'student'
                      ? 'សិស្ស'
                      : currentUser.role === 'parent'
                      ? 'អាណាព្យាបាល'
                      : 'ប្រព័ន្ធរួមតែមួយ'}
                  </div>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${showRoleMenu ? 'rotate-180' : ''}`} />
              </button>

              {/* Single Unified System Information Dropdown */}
              {showRoleMenu && (
                <div className="fixed sm:absolute right-2 sm:right-0 top-[54px] sm:top-auto sm:mt-2 w-[calc(100vw-1rem)] max-w-xs sm:w-72 max-h-[80dvh] overflow-y-auto overscroll-contain touch-pan-y bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-50 animate-menu-expand">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 mb-3">
                    <img
                      src={safeAvatar(currentUser.avatar, DEFAULT_ADMIN_AVATAR)}
                      alt={currentUser.name}
                      className="w-9 h-9 rounded-full object-cover border border-amber-300 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 leading-tight truncate">
                        គណនីរដ្ឋបាលសាលារួម
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">
                        {roleLabels[currentUser.role]?.label || 'Unified'}
                      </div>
                    </div>
                  </div>

                  {/* Role / Portal Mode Switcher */}
                  <div className="mb-3 p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-800 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-blue-800" />
                      <span>ទិដ្ឋភាពតួនាទី (Portal Preview)៖</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { role: 'admin', label: 'រដ្ឋបាល' },
                          { role: 'parent', label: 'អាណាព្យាបាល' },
                          { role: 'student', label: 'សិស្ស' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.role}
                          type="button"
                          onClick={() => {
                            onSwitchUser({
                              ...currentUser,
                              role: opt.role,
                            });
                            setShowRoleMenu(false);
                          }}
                          className={`py-1.5 px-1 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                            currentUser.role === opt.role
                              ? 'bg-blue-900 text-white border-blue-900 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-2.5 mb-3 text-xs text-amber-900 leading-relaxed">
                    <div className="font-bold flex items-center gap-1 text-amber-950 mb-1">
                      <Key className="w-3.5 h-3.5 text-amber-600" />
                      <span>លេខកូដសម្ងាត់រួមរបស់សាលា៖</span>
                    </div>
                    <div className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-amber-300 font-mono font-bold text-sm text-blue-950">
                      <span>{currentSharedCode}</span>
                      <span className="text-[10px] font-sans font-medium text-slate-400">ប្រើរួមគ្នាទាំងអស់</span>
                    </div>
                    {passcodeSavedMsg && (
                      <div className="mt-1.5 px-2 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-bold">
                        ✓ {passcodeSavedMsg}
                      </div>
                    )}
                    <p className="text-[10px] text-amber-800 mt-1.5">
                      គ្រប់លោកគ្រូ-អ្នកគ្រូ និងបុគ្គលិកទាំងអស់ប្រើប្រព័ន្ធរួមគ្នាតែមួយ ដោយប្រើលេខកូដនេះ និងមានសិទ្ធិពេញលេញដូចគ្នា។
                    </p>
                  </div>

                  {isEditingPasscode && (
                    <form onSubmit={handleSaveInlinePasscode} className="mb-3 p-2.5 bg-slate-50 border border-blue-200 rounded-xl space-y-2">
                      <label className="block text-[11px] font-bold text-blue-950">
                        បញ្ចូលលេខកូដសម្ងាត់រួមថ្មី (យ៉ាងតិច ៤ តួអក្សរ)៖
                      </label>
                      <input
                        type="text"
                        value={newPasscodeInput}
                        onChange={(e) => setNewPasscodeInput(e.target.value)}
                        placeholder={currentSharedCode}
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-900 text-slate-900"
                        autoFocus
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={newPasscodeInput.trim().length < 4}
                          className="flex-1 py-1.5 px-2.5 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                        >
                          រក្សាទុករួមគ្នា
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingPasscode(false);
                            setNewPasscodeInput('');
                          }}
                          className="py-1.5 px-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                        >
                          បោះបង់
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingPasscode(!isEditingPasscode);
                        if (!isEditingPasscode) {
                          setNewPasscodeInput(currentSharedCode);
                        }
                      }}
                      className="w-full text-left px-3 py-2 text-xs bg-slate-50 hover:bg-slate-100 text-slate-800 rounded-xl flex items-center gap-2 font-medium transition-colors cursor-pointer border border-slate-200"
                    >
                      <Lock className="w-3.5 h-3.5 text-blue-800" />
                      <span>ផ្ទៀងផ្ទាត់ / កែប្រែលេខកូដសម្ងាត់</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowRoleMenu(false);
                        onLogout();
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-rose-700 hover:bg-rose-50 rounded-xl flex items-center gap-2 font-medium transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>ចាកចេញពីប្រព័ន្ធ (Logout)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="hidden sm:block">
        <KhmerBorderStrip position="bottom" />
      </div>
    </header>
  );
};
