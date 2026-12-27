import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, Lock, ShieldCheck, UserCheck } from 'lucide-react';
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
import { Field, inputCls, primaryBtnCls, secondaryBtnCls, selectCls } from '../components/ui.tsx';

export function TeacherLoginPage() {
  const { setSession, navigate, showToast } = useApp();
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Login va parolni kiriting.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/teacher-login', {
        method: 'POST',
        body: { username: username.trim().toLowerCase(), password },
      });
      setSession(res.token, res.user);
      showToast(`Xush kelibsiz, ${res.user.fullName}!`, 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-5 py-16 sm:py-24">
      <div className="glass-panel rounded-3xl p-7 sm:p-10">
        <div className="flex items-center gap-3 text-emerald-400">
          <UserCheck className="w-6 h-6" />
          <span className="text-sm font-medium">Xavfsiz kirish</span>
        </div>
        <h1 className="mt-3 font-display text-3xl font-bold text-white">{t('auth.teacherTitle')}</h1>
        <p className="mt-2 text-sm text-slate-400">
          Ustoz logini va paroli faqat AI PARK administratori tomonidan yaratiladi va beriladi.
        </p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
              {error}
            </div>
          )}
          <Field label={t('auth.username')} required>
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ustoz_login"
              className={inputCls}
            />
          </Field>
          <Field label={t('auth.password')} required>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('auth.password')}
              className={inputCls}
            />
          </Field>
          <button type="submit" disabled={loading} className={`${primaryBtnCls} w-full py-3`}>
            {loading ? t('common.loading') : t('auth.signIn')}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <button
            type="button"
            onClick={() => navigate('student-register')}
            className="text-emerald-400 hover:text-emerald-300 cursor-pointer"
          >
            O'quvchimisiz? Ro'yxatdan o'tish
          </button>
          <button
            type="button"
            onClick={() => navigate('admin-login')}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            Administrator kirishi
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminLoginPage() {
  const { setSession, navigate, showToast } = useApp();
  const { t } = useI18n();
  const [statusLoading, setStatusLoading] = useState(true);
  const [configuredByEnv, setConfiguredByEnv] = useState(false);
  const [claimed, setClaimed] = useState(false);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ configuredByEnv: boolean; claimed: boolean }>('/api/auth/admin-status')
      .then((res) => {
        setConfiguredByEnv(res.configuredByEnv);
        setClaimed(res.claimed);
      })
      .catch(() => {})
      .finally(() => setStatusLoading(false));
  }, []);

  const isSetupMode = !statusLoading && !configuredByEnv && !claimed;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isSetupMode) {
      if (fullName.trim().length < 3) {
        setError("Ism va familiyangizni to'liq kiriting.");
        return;
      }
      if (!/^[a-z0-9._-]{3,40}$/.test(username.trim().toLowerCase())) {
        setError("Login 3–40 ta lotin harfi, raqam yoki nuqta/chiziqchadan iborat bo'lsin.");
        return;
      }
      if (password.length < 8) {
        setError("Parol kamida 8 ta belgidan iborat bo'lishi kerak.");
        return;
      }
      if (password !== confirmPassword) {
        setError('Parollar bir xil emas.');
        return;
      }

      setLoading(true);
      try {
        const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/admin-setup', {
          method: 'POST',
          body: { fullName: fullName.trim(), username: username.trim().toLowerCase(), password },
        });
        setSession(res.token, res.user);
        showToast('Bosh administrator hisobi yaratildi!', 'success');
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!password) {
      setError('Parolni kiriting.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/admin-login', {
        method: 'POST',
        body: { username: username.trim().toLowerCase(), password },
      });
      setSession(res.token, res.user);
      showToast('Administrator paneliga xush kelibsiz!', 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-5 py-16 sm:py-24">
      <div className="glass-panel rounded-3xl p-7 sm:p-10">
        <div className="flex items-center gap-3 text-amber-400">
          <ShieldCheck className="w-6 h-6" />
          <span className="text-sm font-medium">
            {isSetupMode ? 'Birinchi ishga tushirish' : 'Boshqaruv kirishi'}
          </span>
        </div>
        <h1 className="mt-3 font-display text-3xl font-bold text-white">
          {isSetupMode ? t('auth.adminSetupTitle') : t('auth.adminTitle')}
        </h1>
        <p className="mt-2 text-sm text-slate-400 leading-relaxed">
          {isSetupMode
            ? "Tizim hali sozlanmagan. O'zingizning xavfsiz bosh administrator hisobingizni bir marta yarating. Parol shifrlangan holda saqlanadi va bu oyna qayta ochilmaydi."
            : 'AI PARK egasi va bosh administratori uchun himoyalangan kirish.'}
        </p>

        {statusLoading ? (
          <div className="py-10 text-center text-sm text-slate-400">Tekshirilmoqda...</div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
                {error}
              </div>
            )}
            {isSetupMode && (
              <Field label="To'liq ism va familiya" required>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Masalan: Muhammadyusuf Karimov"
                  className={inputCls}
                />
              </Field>
            )}
            <Field label={t('auth.username')} required={!configuredByEnv}>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className={inputCls}
              />
            </Field>
            <Field label={t('auth.password')} required>
              <input
                type="password"
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.password')}
                className={inputCls}
              />
            </Field>
            {isSetupMode && (
              <Field label={t('auth.confirmPassword')} required>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('auth.confirmPassword')}
                  className={inputCls}
                />
              </Field>
            )}
            <button type="submit" disabled={loading} className={`${primaryBtnCls} w-full py-3 mt-2`}>
              <Lock className="w-4 h-4" />
              {loading
                ? t('common.loading')
                : isSetupMode
                  ? t('auth.createAccount')
                  : t('auth.signIn')}
            </button>
          </form>
        )}

        <div className="mt-7 pt-5 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
          <button
            type="button"
            onClick={() => navigate('teacher-login')}
            className="hover:text-white cursor-pointer"
          >
            {t('auth.teacherTitle')}
          </button>
          <button
            type="button"
            onClick={() => navigate('student-register')}
            className="hover:text-white cursor-pointer"
          >
            {t('auth.studentLoginTitle')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function StudentRegisterPage() {
  const { setSession, navigate, showToast } = useApp();
  const { t } = useI18n();
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [step, setStep] = useState<1 | 2>(1);

  // Exact 6 required registration fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [birthDay, setBirthDay] = useState('');
  const [phone, setPhone] = useState('+998 ');

  // Step 2 security password
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Returning student login
  const [loginPhone, setLoginPhone] = useState('+998 ');
  const [loginPassword, setLoginPassword] = useState('');

  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const currentYear = new Date().getFullYear();

  const validateStep1 = (): boolean => {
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
      errs.birthDay = "Bunday sana kalendarda mavjud emas.";
    }
    if (!isValidUzPhoneClient(phone)) {
      errs.phone = "Telefon raqamini +998 XX XXX XX XX formatida kiriting.";
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (validateStep1()) {
      setStep(2);
    }
  };

  const handleRegisterFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError("Parol kamida 6 ta belgidan iborat bo'lishi kerak.");
      return;
    }
    if (password !== confirmPassword) {
      setError('Parollar bir xil emas.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SessionUser }>(
        '/api/auth/student-register',
        {
          method: 'POST',
          body: {
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            birthYear: Number(birthYear),
            birthMonth: Number(birthMonth),
            birthDay: Number(birthDay),
            phone,
            password,
          },
        },
      );
      setSession(res.token, res.user);
      showToast(`Tabriklaymiz, ${res.user.fullName}! ID: ${res.user.studentCode}`, 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidUzPhoneClient(loginPhone) || !loginPassword) {
      setError('Telefon raqami va parolni kiriting.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/student-login', {
        method: 'POST',
        body: { phone: loginPhone, password: loginPassword },
      });
      setSession(res.token, res.user);
      showToast(`Xush kelibsiz, ${res.user.fullName}!`, 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-5 py-14 sm:py-20">
      <div className="glass-panel rounded-3xl p-7 sm:p-10">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3 text-emerald-400">
            <GraduationCap className="w-6 h-6" />
            <span className="text-sm font-medium">O'quvchilar bo'limi</span>
          </div>
          <div className="flex p-1 rounded-xl bg-[#050D0B] border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                mode === 'register' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('auth.registerTab')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                mode === 'login' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('auth.loginTab')}
            </button>
          </div>
        </div>

        {mode === 'register' ? (
          <>
            <h1 className="mt-4 font-display text-3xl font-bold text-white">
              {t('auth.studentRegTitle')}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {step === 1
                ? "1-bosqich: Shaxsiy ma'lumotlaringizni kiriting. Ma'lumotlaringiz xavfsiz himoyalanadi."
                : "2-bosqich: Kabinetingizga qayta kirish uchun xavfsiz parol o'rnating."}
            </p>

            {error && (
              <div className="mt-5 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
                {error}
              </div>
            )}

            {step === 1 ? (
              <form onSubmit={handleNextStep} className="mt-7 space-y-5" noValidate>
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
                  className={`${primaryBtnCls} accent-glow w-full py-3.5 text-sm`}
                >
                  {t('auth.nextStep')}
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterFinish} className="mt-7 space-y-5">
                <div className="rounded-xl bg-[#050D0B] border border-slate-800 px-4 py-3 text-sm text-slate-300">
                  <div className="font-semibold text-white">
                    {firstName} {lastName}
                  </div>
                  <div className="text-xs text-slate-400 font-mono mt-0.5 tabular-nums">
                    {birthDay} {UZ_MONTHS[Number(birthMonth) - 1]} {birthYear} · {phone}
                  </div>
                </div>

                <Field label={t('auth.password')} required>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.password')}
                    className={inputCls}
                  />
                </Field>
                <Field label={t('auth.confirmPassword')} required>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t('auth.confirmPassword')}
                    className={inputCls}
                  />
                </Field>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className={secondaryBtnCls}
                  >
                    <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                    {t('btn.back')}
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className={`${primaryBtnCls} flex-1 py-3`}
                  >
                    {loading ? t('common.loading') : t('auth.createAccount')}
                  </button>
                </div>
              </form>
            )}
          </>
        ) : (
          <>
            <h1 className="mt-4 font-display text-3xl font-bold text-white">
              {t('auth.studentLoginTitle')}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Ro'yxatdan o'tgan telefon raqamingiz va parolingiz bilan kiring.
            </p>

            <form onSubmit={handleStudentLogin} className="mt-7 space-y-5">
              {error && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
                  {error}
                </div>
              )}
              <Field label={t('auth.phone')} required>
                <input
                  type="tel"
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(formatUzPhoneInput(e.target.value))}
                  placeholder="+998 90 123 45 67"
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <Field label={t('auth.password')} required>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder={t('auth.password')}
                  className={inputCls}
                />
              </Field>
              <button type="submit" disabled={loading} className={`${primaryBtnCls} w-full py-3`}>
                {loading ? t('common.loading') : t('auth.signIn')}
              </button>
            </form>
          </>
        )}

        <div className="mt-8 pt-5 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
          <button
            type="button"
            onClick={() => navigate('teacher-login')}
            className="hover:text-white cursor-pointer"
          >
            {t('auth.teacherTitle')}
          </button>
          <button
            type="button"
            onClick={() => navigate('admin-login')}
            className="hover:text-white cursor-pointer"
          >
            {t('role.admin')}
          </button>
        </div>
      </div>
    </div>
  );
}
