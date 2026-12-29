import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  GraduationCap,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useI18n } from '../i18n/index.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  UZ_MONTHS,
  formatUzPhoneInput,
  isValidBirthDateClient,
  isValidUzPhoneClient,
} from '../lib/format.ts';
import type { SessionUser } from '../shared/types.ts';
import { CampusLogoMark } from '../components/CampusLogoMark.tsx';
import { SixDigitCodeInput } from '../components/SixDigitCodeInput.tsx';
import { Field, inputCls, primaryBtnCls, secondaryBtnCls, selectCls } from '../components/ui.tsx';

function getWelcomeLabel(role: SessionUser['role']): string {
  if (role === 'admin') return 'Administrator';
  if (role === 'super_teacher') return 'Kursning katta ustozi';
  if (role === 'teacher') return 'Ustoz';
  return "O'quvchi";
}

export function AccessCodeLoginPage() {
  const { setSession, navigate, showToast } = useApp();
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [configuredByEnv, setConfiguredByEnv] = useState(false);
  const [claimed, setClaimed] = useState(true);

  // Unified 6-digit login state
  const [accessCode, setAccessCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);

  // First-run setup state (only when no admin exists and ADMIN_ACCESS_CODE is unset)
  const [setupFullName, setSetupFullName] = useState('');
  const [setupCode, setSetupCode] = useState('');

  const loadSetupStatus = () => {
    setStatusLoading(true);
    setStatusError('');
    apiRequest<{ configuredByEnv: boolean; claimed: boolean }>('/api/auth/setup-status')
      .then((res) => {
        setConfiguredByEnv(res.configuredByEnv);
        setClaimed(res.claimed);
      })
      .catch(() => {
        // Default cleanly to normal login if status endpoint hiccups
        setClaimed(true);
        setStatusError('');
      })
      .finally(() => setStatusLoading(false));
  };

  useEffect(() => {
    loadSetupStatus();
  }, []);

  const needsFirstRunSetup = !statusLoading && !configuredByEnv && !claimed;

  const triggerError = (msg: string) => {
    setError(msg);
    setShakeKey((k) => k + 1);
  };

  const submitLoginCode = async (codeToSubmit: string) => {
    setError('');
    if (!/^\d{6}$/.test(codeToSubmit)) {
      triggerError("Olti xonali kodni to'liq kiriting.");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/code-login', {
        method: 'POST',
        body: { accessCode: codeToSubmit },
      });
      setSession(res.token, res.user);
      showToast(
        `Xush kelibsiz, ${res.user.fullName}! (${getWelcomeLabel(res.user.role)})`,
        'success',
      );
    } catch (err) {
      triggerError((err as Error).message);
      setAccessCode('');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLoginCode(accessCode);
  };

  const handleInitialAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (setupFullName.trim().length < 3) {
      triggerError("Ism va familiyangizni to'liq kiriting.");
      return;
    }
    if (!/^\d{6}$/.test(setupCode)) {
      triggerError("Kirish kodi aynan 6 ta raqamdan iborat bo'lishi kerak.");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SessionUser }>(
        '/api/auth/admin-setup-code',
        {
          method: 'POST',
          body: {
            fullName: setupFullName.trim(),
            username: 'admin',
            accessCode: setupCode,
          },
        },
      );
      setSession(res.token, res.user);
      showToast('Bosh administrator 6 xonali kodi yaratildi!', 'success');
    } catch (err) {
      triggerError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-5 py-16 sm:py-24">
      <div
        key={shakeKey > 0 ? `login-shake-${shakeKey}` : 'login-card'}
        className={`glass-login-card rounded-3xl p-7 sm:p-10 ${shakeKey > 0 && error ? 'shake-error' : 'page-enter'}`}
      >
        <div className="flex flex-col items-center text-center">
          <div className="mb-5">
            {needsFirstRunSetup ? (
              <div className="w-15 h-15 rounded-2xl theme-accent-soft border flex items-center justify-center float-slow">
                <ShieldCheck className="w-7 h-7 text-amber-500 dark:text-amber-300" />
              </div>
            ) : (
              <CampusLogoMark size={64} />
            )}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-gradient">
            Campus AI
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Tizimga xush kelibsiz!
          </p>
        </div>

        {statusLoading ? (
          <div className="py-12 text-center space-y-3">
            <div className="w-6 h-6 mx-auto rounded-full border-2 border-slate-300 dark:border-white/20 border-t-[var(--t-accent-1)] animate-spin" />
            <div className="text-xs text-slate-500 dark:text-slate-400">Yuklanmoqda...</div>
          </div>
        ) : statusError ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {statusError}
            </div>
            <button
              type="button"
              onClick={loadSetupStatus}
              className={`${secondaryBtnCls} w-full py-2.5`}
            >
              <RefreshCw className="w-4 h-4" />
              Qayta urinish
            </button>
          </div>
        ) : needsFirstRunSetup ? (
          <form onSubmit={handleInitialAdminSetup} className="mt-7 space-y-5">
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                Birinchi ishga tushirish: bosh administrator hisobi uchun o'zingizning 6 xonali
                kirish kodingizni yarating. Bu oyna bir marta ishlaydi.
              </span>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 text-center">
                {error}
              </div>
            )}

            <Field label="To'liq ism va familiya" required>
              <input
                type="text"
                value={setupFullName}
                onChange={(e) => setSetupFullName(e.target.value)}
                placeholder="Bosh Administrator"
                className={inputCls}
              />
            </Field>

            <div className="space-y-3">
              <div className="text-sm font-medium text-slate-700 dark:text-slate-200 text-center">
                Olti xonali kodni kiriting
              </div>
              <SixDigitCodeInput
                value={setupCode}
                onChange={setSetupCode}
                disabled={loading}
                autoFocus
                maskedByDefault={false}
                idPrefix="setup-code"
              />
            </div>

            <button
              type="submit"
              disabled={loading || setupCode.length !== 6}
              className={`${primaryBtnCls} accent-glow w-full py-3.5 text-sm`}
            >
              <Lock className="w-4 h-4" />
              {loading ? 'Saqlanmoqda...' : 'Kirish kodi yaratish'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLoginSubmit} className="mt-8 space-y-6">
            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 text-center">
                {error}
              </div>
            )}

            <div className="space-y-3.5">
              <label
                htmlFor="login-code-0"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 text-center"
              >
                Olti xonali kodni kiriting
              </label>
              <SixDigitCodeInput
                value={accessCode}
                onChange={(next) => {
                  setAccessCode(next);
                  if (error) setError('');
                }}
                disabled={loading}
                autoFocus
                maskedByDefault
                idPrefix="login-code"
              />
            </div>

            <button
              type="submit"
              disabled={loading || accessCode.length !== 6}
              className={`${primaryBtnCls} accent-glow w-full py-3.5 text-sm`}
            >
              {loading ? 'Tekshirilmoqda...' : 'Kirish'}
              {!loading && <ArrowRight className="w-4 h-4 rtl:rotate-180" />}
            </button>

            <p className="text-xs text-slate-500 dark:text-slate-400 text-center leading-relaxed">
              Tizim sizning rolingizni (Administrator, Kursning katta ustozi, Ustoz yoki O'quvchi)
              kod orqali avtomatik aniqlaydi.
            </p>
          </form>
        )}

        <div className="mt-7 pt-5 border-t border-slate-200/80 dark:border-white/10 text-center">
          <button
            type="button"
            onClick={() => navigate('student-register')}
            className="text-xs font-medium theme-accent-text hover:opacity-80 cursor-pointer transition-opacity"
          >
            O'quvchimisiz? Ro'yxatdan o'tish
          </button>
        </div>
      </div>
    </div>
  );
}

export function StudentRegisterPage() {
  const { setSession, navigate, showToast } = useApp();
  const { t } = useI18n();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [birthDay, setBirthDay] = useState('');
  const [phone, setPhone] = useState('+998 ');

  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  // Success screen displaying the newly assigned unique 6-digit access code once
  const [createdSession, setCreatedSession] = useState<{
    token: string;
    user: SessionUser;
    accessCode: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const currentYear = new Date().getFullYear();

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (firstName.trim().length < 2) errs.firstName = "Ism kamida 2 ta harfdan iborat bo'lsin.";
    if (lastName.trim().length < 2) errs.lastName = "Familiya kamida 2 ta harfdan iborat bo'lsin.";

    const y = Number(birthYear);
    const m = Number(birthMonth);
    const d = Number(birthDay);
    if (!birthYear || !Number.isInteger(y) || y < 1945 || y > currentYear - 5) {
      errs.birthYear = `1945 – ${currentYear - 5} oralig'ida kiriting.`;
    }
    if (!birthMonth || !Number.isInteger(m) || m < 1 || m > 12) {
      errs.birthMonth = 'Oyni tanlang.';
    }
    if (!birthDay || !Number.isInteger(d) || d < 1 || d > 31) {
      errs.birthDay = 'Kunni kiriting (1–31).';
    }
    if (!errs.birthYear && !errs.birthMonth && !errs.birthDay && !isValidBirthDateClient(y, m, d)) {
      errs.birthDay = 'Bunday sana kalendarda mavjud emas.';
    }
    if (!isValidUzPhoneClient(phone)) {
      errs.phone = 'Telefon raqamini +998 XX XXX XX XX formatida kiriting.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: SessionUser;
        accessCode: string;
      }>('/api/auth/student-register', {
        method: 'POST',
        body: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          birthYear: Number(birthYear),
          birthMonth: Number(birthMonth),
          birthDay: Number(birthDay),
          phone,
        },
      });
      setCreatedSession(res);
      showToast(`Tabriklaymiz, ${res.user.fullName}! Shaxsiy kodingiz yaratildi.`, 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!createdSession) return;
    try {
      await navigator.clipboard.writeText(createdSession.accessCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore if clipboard unavailable
    }
  };

  if (createdSession) {
    const code = createdSession.accessCode;
    const formatted = `${code.slice(0, 3)} ${code.slice(3)}`;
    return (
      <div className="mx-auto max-w-md px-5 py-16 sm:py-24">
        <div className="glass-login-card rounded-3xl p-7 sm:p-10 space-y-6 text-center success-bloom">
          <div className="w-14 h-14 mx-auto rounded-2xl theme-accent-soft border flex items-center justify-center float-slow">
            <KeyRound className="w-7 h-7 theme-accent-text" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Ro'yxatdan o'tish yakunlandi!
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {createdSession.user.fullName} · ID:{' '}
              <span className="font-mono theme-accent-text">{createdSession.user.studentCode}</span>
            </p>
          </div>

          <div className="rounded-2xl theme-reveal-box p-6 space-y-3">
            <div className="text-xs font-medium theme-accent-text">
              Sizning 6 xonali kirish kodingiz
            </div>
            <div
              dir="ltr"
              className="font-mono text-4xl font-bold tracking-[0.22em] text-slate-900 dark:text-white tabular-nums select-all"
            >
              {formatted}
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className={`${secondaryBtnCls} text-xs py-2`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                  Nusxa olindi
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  Kodni nusxalash
                </>
              )}
            </button>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 text-start leading-relaxed">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              Bu kod xavfsizlik sababli faqat bir marta ko'rsatiladi. Keyingi safar tizimga kirish
              uchun ushbu 6 xonali kodni saqlab qo'ying.
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSession(createdSession.token, createdSession.user)}
            className={`${primaryBtnCls} accent-glow w-full py-3.5 text-sm`}
          >
            Kabinetga kirish
            <ArrowRight className="w-4 h-4 rtl:rotate-180" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-14 sm:py-20">
      <div className="glass-login-card rounded-3xl p-7 sm:p-10">
        <div className="flex items-center gap-3 theme-accent-text">
          <GraduationCap className="w-6 h-6" />
          <span className="text-sm font-medium">O'quvchilar bo'limi</span>
        </div>

        <h1 className="mt-4 font-display text-3xl font-bold text-slate-900 dark:text-white">
          {t('auth.studentRegTitle')}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Ma'lumotlaringizni kiriting. Tizim sizga avtomatik ravishda unikal 6 xonali kirish kodi
          yaratadi.
        </p>

        {error && (
          <div className="mt-5 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t('auth.firstName')} required error={fieldErrors.firstName}>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder={t('auth.firstName')}
                className={inputCls}
              />
            </Field>
            <Field label={t('auth.lastName')} required error={fieldErrors.lastName}>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder={t('auth.lastName')}
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field label={t('auth.birthYear')} required error={fieldErrors.birthYear}>
              <input
                type="number"
                min={1945}
                max={currentYear - 5}
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                placeholder="2008"
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label={t('auth.birthMonth')} required error={fieldErrors.birthMonth}>
              <select
                value={birthMonth}
                onChange={(e) => setBirthMonth(e.target.value)}
                className={selectCls}
              >
                <option value="">—</option>
                {UZ_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('auth.birthDay')} required error={fieldErrors.birthDay}>
              <input
                type="number"
                min={1}
                max={31}
                value={birthDay}
                onChange={(e) => setBirthDay(e.target.value)}
                placeholder="15"
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>

          <Field label={t('auth.phone')} required error={fieldErrors.phone}>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(formatUzPhoneInput(e.target.value))}
              placeholder="+998 90 123 45 67"
              className={`${inputCls} font-mono`}
            />
          </Field>

          <button
            type="submit"
            disabled={loading}
            className={`${primaryBtnCls} accent-glow w-full py-3.5 text-sm`}
          >
            <KeyRound className="w-4 h-4" />
            {loading ? t('common.loading') : 'Kirish kodi yaratish'}
          </button>
        </form>

        <div className="mt-8 pt-5 border-t border-slate-200/80 dark:border-white/10 text-center text-xs">
          <button
            type="button"
            onClick={() => navigate('login')}
            className="theme-accent-text hover:opacity-80 cursor-pointer transition-opacity font-medium"
          >
            Olti xonali kodingiz bormi? Kirish
          </button>
        </div>
      </div>
    </div>
  );
}

// Keep legacy exports pointing directly to the unified 6-digit login screen
export const TeacherLoginPage = AccessCodeLoginPage;
export const AdminLoginPage = AccessCodeLoginPage;
