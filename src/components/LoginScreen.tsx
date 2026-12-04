import React, { useState } from 'react';
import {
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  LogIn,
  KeyRound,
  X,
  Sparkles,
  GraduationCap,
  ShieldCheck,
  Phone,
} from 'lucide-react';
import { storage } from '../services/storage.ts';
import { User } from '../types/index.ts';
import { SCHOOL_LOGO_URL } from '../utils/schoolLogo.ts';
import { safeAvatar, DEFAULT_ADMIN_AVATAR } from '../utils/avatar.ts';
import { KhmerFourCorners, KhmerDivider } from './KhmerOrnament.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface LoginScreenProps {
  onLoginSuccess: (user: User) => void;
}

interface RememberedUser {
  username: string;
  name: string;
  role?: string;
  avatar?: string;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [loginMode, setLoginMode] = useState<'staff' | 'portal'>('staff');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Student / Parent Portal login state
  const [portalRole, setPortalRole] = useState<'parent' | 'student'>('parent');
  const [studentCode, setStudentCode] = useState('');
  const [portalCredential, setPortalCredential] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Quick fill is ONLY available if a user has previously logged in on this browser
  const [rememberedUser, setRememberedUser] = useState<RememberedUser | null>(() => {
    try {
      const saved = localStorage.getItem('stungtrang_pshs_remembered_login');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!password.trim()) {
      setErrorMessage('សូមបញ្ចូលលេខកូដសម្ងាត់រួម (Passcode)!');
      return;
    }

    setIsLoading(true);
    const targetUsername = username.trim() || 'admin';
    const result = await storage.loginWithServer(targetUsername, password.trim());

    if (result.ok && result.user) {
      const authenticatedUser = result.user;
      setSuccessMessage(`សូមស្វាគមន៍ ${authenticatedUser.name}! កំពុងផ្ទៀងផ្ទាត់ចូលប្រព័ន្ធ...`);
      try {
        const toRemember: RememberedUser = {
          username: authenticatedUser.username,
          name: authenticatedUser.name,
          role: authenticatedUser.role,
          avatar: authenticatedUser.avatar,
        };
        localStorage.setItem('stungtrang_pshs_remembered_login', JSON.stringify(toRemember));
        setRememberedUser(toRemember);
      } catch (err) {
        console.warn('Could not save remembered login:', err);
      }

      setTimeout(() => {
        onLoginSuccess(authenticatedUser);
      }, 450);
    } else {
      setIsLoading(false);
      setErrorMessage(
        result.error ||
          'ឈ្មោះគណនី ឬលេខកូដសម្ងាត់មិនត្រឹមត្រូវទេ! (ចំណាំ៖ គ្រប់ User ទាំងអស់ប្រើលេខកូដសម្ងាត់រួមតែមួយប៉ុណ្ណោះ)'
      );
    }
  };

  const handlePortalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!studentCode.trim() || !portalCredential.trim()) {
      setErrorMessage('សូមបញ្ចូលអត្តលេខសិស្ស និងលេខទូរស័ព្ទអាណាព្យាបាល ឬថ្ងៃខែឆ្នាំកំណើត!');
      return;
    }

    setIsLoading(true);
    const result = await storage.loginPortalWithServer(
      studentCode.trim(),
      portalCredential.trim(),
      portalRole
    );

    if (result.ok && result.user) {
      const portalUser = result.user;
      setSuccessMessage(`សូមស្វាគមន៍ ${portalUser.name}! កំពុងបើកផតថលផ្ទាល់ខ្លួន...`);
      setTimeout(() => {
        onLoginSuccess(portalUser);
      }, 400);
    } else {
      setIsLoading(false);
      setErrorMessage(
        result.error ||
          'អត្តលេខសិស្ស ឬលេខទូរស័ព្ទ/ថ្ងៃកំណើតមិនត្រឹមត្រូវទេ! សូមពិនិត្យឡើងវិញ ឬទាក់ទងការិយាល័យសាលា។'
      );
    }
  };

  const handleQuickFill = (remembered: RememberedUser) => {
    setUsername(remembered.username);
    setErrorMessage('');
    const pwInput = document.getElementById('login-password-input');
    if (pwInput) pwInput.focus();
  };

  const handleClearRemembered = () => {
    localStorage.removeItem('stungtrang_pshs_remembered_login');
    setRememberedUser(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 flex flex-col justify-center items-center p-4 sm:p-6 font-khmer relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-gradient-to-b from-blue-600/20 to-amber-500/10 blur-3xl pointer-events-none rounded-full"></div>
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-amber-500/5 blur-3xl pointer-events-none rounded-full"></div>

      <div className="relative z-10 w-full max-w-md">
        {/* Main Card */}
        <div className="bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl border-2 border-amber-400/50 p-6 sm:p-8 relative overflow-hidden">
          <KhmerFourCorners size={44} variant="gold" />
          {/* Logo & School Header */}
          <div className="text-center pb-4 border-b border-amber-200/70 relative z-10">
            <div className="text-[11px] font-bold text-amber-800 tracking-wide mb-2">
              ព្រះរាជាណាចក្រកម្ពុជា · ជាតិ សាសនា ព្រះមហាក្សត្រ
            </div>
            <div className="w-24 h-24 aspect-square shrink-0 mx-auto mb-3 rounded-full bg-white shadow-xl ring-4 ring-amber-200/80 flex items-center justify-center overflow-hidden">
              <img
                src={SCHOOL_LOGO_URL}
                alt="Logo បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់"
                className="w-full h-full object-contain rounded-full"
              />
            </div>
            <div className="inline-block px-2.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-full mb-1">
              ❖ ឆ្នាំសិក្សា ២០២៥ - ២០២៦ ❖
            </div>
            <h1 className="font-moul text-sm sm:text-base text-blue-950 font-bold leading-[2] py-0.5">
              បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
            </h1>
            <KhmerDivider className="my-1.5" variant="gold" width="w-48" />
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Samdech Techo Hun Sen Stung Trang Primary & High School System
            </p>
          </div>

          {/* Mode Selector Tabs */}
          <div className="mt-4 grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setLoginMode('staff');
                setErrorMessage('');
              }}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                loginMode === 'staff'
                  ? 'bg-blue-950 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>បុគ្គលិក / រដ្ឋបាល</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode('portal');
                setErrorMessage('');
              }}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                loginMode === 'portal'
                  ? 'bg-blue-950 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>សិស្ស / អាណាព្យាបាល</span>
            </button>
          </div>

          {/* Feedback messages */}
          {errorMessage && (
            <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span className="font-medium">{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" />
              <span className="font-medium">{successMessage}</span>
            </div>
          )}

          {loginMode === 'staff' ? (
            <>
              {/* Single Unified System Banner */}
              <div className="mt-3 p-3 bg-amber-50/90 border border-amber-300/80 rounded-2xl text-xs text-amber-950 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5 text-blue-950 mb-1">
                  <Sparkles className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>ប្រព័ន្ធដំណើរការរួមតែមួយ (Single Unified System)</span>
                </div>
                <p className="text-[11px] text-amber-900">
                  លោកគ្រូ-អ្នកគ្រូ និងបុគ្គលិកទាំងអស់ប្រើប្រាស់ប្រព័ន្ធរួមគ្នាតែមួយ ដោយប្រើលេខកូដសម្ងាត់រួមតែមួយគត់។
                </p>
              </div>

              {/* Staff Login Form */}
              <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-800">
                      លេខកូដសម្ងាត់ប្រព័ន្ធរួម (System Passcode)
                    </label>
                    <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      លេខកូដរួមតែមួយគត់
                    </span>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      id="login-password-input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoFocus
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="បញ្ចូលលេខកូដសម្ងាត់ប្រព័ន្ធរួម..."
                      className="w-full text-xs pl-10 pr-10 py-2.5 bg-slate-50 border-2 border-amber-300 focus:border-amber-500 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-hidden transition-all text-slate-900 font-mono font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    ឈ្មោះគណនី (ស្រេចចិត្ត / Optional)
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="admin ឬ ឈ្មោះលោកអ្នក (ស្រេចចិត្ត)..."
                      className="w-full text-xs pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-900 focus:outline-hidden transition-all text-slate-700"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 px-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-blue-950 hover:from-blue-800 hover:to-indigo-800 text-white text-xs font-bold rounded-xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer mt-2 disabled:opacity-75"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <LogIn className="w-4 h-4 text-amber-400" />
                  )}
                  <span>ចូលប្រើប្រព័ន្ធរួម (Enter Unified System)</span>
                </button>

                {/* Quick-Entry for previously logged in account — verifies entered passcode on server */}
                {rememberedUser && (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={async () => {
                      const targetUser = rememberedUser.username || 'admin';
                      setUsername(targetUser);
                      if (!password.trim()) {
                        setErrorMessage('សូមបញ្ចូលលេខកូដសម្ងាត់រួម ដើម្បីផ្ទៀងផ្ទាត់សុវត្ថិភាពលើ Server');
                        const pwInput = document.getElementById('login-password-input');
                        if (pwInput) pwInput.focus();
                        return;
                      }
                      setErrorMessage('');
                      setIsLoading(true);
                      const result = await storage.loginWithServer(targetUser, password.trim());
                      if (result.ok && result.user) {
                        setSuccessMessage(`សូមស្វាគមន៍ ${result.user.name}! កំពុងចូលប្រព័ន្ធរហ័ស...`);
                        setTimeout(() => {
                          onLoginSuccess(result.user!);
                        }, 300);
                      } else {
                        setIsLoading(false);
                        setErrorMessage(
                          result.error || 'មិនអាចចូលប្រើរហ័សបានទេ! សូមពិនិត្យលេខកូដសម្ងាត់ឡើងវិញ។'
                        );
                      }
                    }}
                    className="w-full py-2 px-3 bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer border border-amber-300 shadow-2xs disabled:opacity-75"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span className="truncate">
                      ចូលប្រើរហ័ស ({rememberedUser.name} · @{rememberedUser.username})
                    </span>
                  </button>
                )}
              </form>
            </>
          ) : (
            /* Student / Parent Dedicated Portal Login Form */
            <form onSubmit={handlePortalSubmit} className="mt-4 space-y-3.5">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-2xl text-[11px] text-blue-950 leading-relaxed">
                <strong>ចូលមើលផតថលផ្ទាល់ខ្លួន៖</strong> អាណាព្យាបាល ឬសិស្សអាចពិនិត្យវត្តមាន ពិន្ទុប្រឡង កាលវិភាគ និងដាក់ពាក្យសុំច្បាប់អនឡាញដោយប្រើ <strong>អត្តលេខសិស្ស</strong> និង <strong>លេខទូរស័ព្ទអាណាព្យាបាល ឬ ថ្ងៃខែឆ្នាំកំណើត (YYYY-MM-DD)</strong>។
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPortalRole('parent')}
                  className={`py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                    portalRole === 'parent'
                      ? 'bg-amber-50 border-amber-400 text-amber-950'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  អាណាព្យាបាលសិស្ស
                </button>
                <button
                  type="button"
                  onClick={() => setPortalRole('student')}
                  className={`py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                    portalRole === 'student'
                      ? 'bg-amber-50 border-amber-400 text-amber-950'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  គណនីសិស្សផ្ទាល់
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  អត្តលេខសិស្ស (Student ID) *
                </label>
                <div className="relative">
                  <GraduationCap className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    placeholder="ឧ. STU-0701 ឬ អត្តលេខសិស្ស..."
                    className="w-full text-xs pl-10 pr-3 py-2.5 bg-slate-50 border-2 border-slate-200 focus:border-blue-900 rounded-xl focus:bg-white focus:outline-hidden font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  លេខទូរស័ព្ទអាណាព្យាបាល ឬ ថ្ងៃខែឆ្នាំកំណើត *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={portalCredential}
                    onChange={(e) => setPortalCredential(e.target.value)}
                    placeholder="ឧ. 012345678 ឬ 2010-05-15"
                    className="w-full text-xs pl-10 pr-3 py-2.5 bg-slate-50 border-2 border-slate-200 focus:border-blue-900 rounded-xl focus:bg-white focus:outline-hidden font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-blue-950 hover:from-blue-800 hover:to-indigo-800 text-white text-xs font-bold rounded-xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer mt-2 disabled:opacity-75"
              >
                {isLoading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <LogIn className="w-4 h-4 text-amber-400" />
                )}
                <span>ចូលផតថលសិស្ស / អាណាព្យាបាល</span>
              </button>
            </form>
          )}

          {/* Quick Fill / Remembered Account - ONLY VISIBLE IF PREVIOUSLY LOGGED IN */}
          {loginMode === 'staff' && rememberedUser && (
            <div className="mt-5 pt-4 border-t border-slate-100 animate-in fade-in">
              <div className="p-3 bg-slate-50 border border-slate-200/90 rounded-2xl flex items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={safeAvatar(rememberedUser.avatar, DEFAULT_ADMIN_AVATAR)}
                    alt={rememberedUser.name}
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 flex-shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-500 font-medium">គណនីធ្លាប់ចូលប្រើចុងក្រោយ</div>
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {rememberedUser.name} <span className="font-mono text-slate-500 font-normal">(@{rememberedUser.username})</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleQuickFill(rememberedUser)}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-blue-900 hover:bg-blue-800 text-white rounded-lg transition-colors cursor-pointer shadow-xs"
                  >
                    បំពេញរហ័ស
                  </button>
                  <button
                    type="button"
                    onClick={handleClearRemembered}
                    title="សម្អាតគណនីចាស់"
                    className="p-1 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* School location footer badge & Desktop Install Button */}
        <div className="text-center mt-5 text-slate-400 text-xs space-y-2.5">
          <div>
            <PWAInstallButton variant="login" />
          </div>
          <div>
            <p className="font-medium text-slate-300">
              បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់ · ស្រុកស្ទឹងត្រង់ ខេត្តកំពង់ចាម
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              ប្រព័ន្ធគ្រប់គ្រងទិន្នន័យអប់រំ និងវត្តមានសិស្ស (ដំណើរការលើកុំព្យូទ័រ និងទូរស័ព្ទ)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
