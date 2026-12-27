import React, { useMemo, useState } from 'react';
import { CheckCircle2, Mail, MapPin, Phone, Search } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useI18n } from '../i18n/index.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  ABOUT_IMAGE,
  COURSE_IMAGES,
  formatMoney,
  formatUzPhoneInput,
  getCourseCategoryLabel,
  isValidUzPhoneClient,
} from '../lib/format.ts';
import {
  EmptyState,
  Field,
  SafeImage,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../components/ui.tsx';

export function AboutPage() {
  const { navigate } = useApp();
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16">
      <div className="max-w-3xl">
        <p className="text-sm font-medium text-teal-300">{t('nav.about')}</p>
        <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold text-white leading-tight">
          {t('home.ecosystemTitle')}
        </h1>
        <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed">
          AI PARK — zamonaviy texnologiya markazlari, maktablar va akademiyalar uchun yaratilgan
          yagona boshqaruv platformasi. Bizning maqsadimiz o'quvchining o'sishini aniq raqamlar,
          ustoz va ota-ona hamkorligi orqali qo'llab-quvvatlashdir.
        </p>
      </div>

      <div className="mt-12 rounded-3xl overflow-hidden border border-slate-700/50 max-h-[460px]">
        <SafeImage
          src={ABOUT_IMAGE}
          alt="AI PARK akademiya muhiti"
          className="w-full h-full object-cover"
          fallbackTitle="AI PARK Laboratoriyasi"
        />
      </div>

      <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-panel rounded-2xl p-6">
          <div className="font-mono text-xs text-emerald-400">01</div>
          <h3 className="mt-2 font-display text-xl font-semibold text-white">Administrator</h3>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed">
            Ustoz va o'quvchi hisoblari, ruxsatlar, kurslar, guruhlar, to'lovlar, ota-onalar
            kontaktlari va tizim faoliyati jurnalini to'liq nazorat qiladi.
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-6">
          <div className="font-mono text-xs text-amber-400">02</div>
          <h3 className="mt-2 font-display text-xl font-semibold text-white">Ustoz</h3>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed">
            Biriktirilgan o'quvchilar ro'yxati, dars jadvali, uyga vazifa, davomat va Dars tahlili
            orqali har bir o'quvchining natijasini muntazam baholaydi.
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-6">
          <div className="font-mono text-xs text-teal-400">03</div>
          <h3 className="mt-2 font-display text-xl font-semibold text-white">O'quvchi</h3>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed">
            Shaxsiy profil, kurslar, real vaqtda yangilanadigan dars jadvali, vazifalar,
            o'zlashtirish grafiklari va oylik to'lov holatini kuzatib boradi.
          </p>
        </div>
      </div>

      <div className="mt-14 flex flex-wrap gap-4">
        <button
          type="button"
          onClick={() => navigate('student-register')}
          className={primaryBtnCls}
        >
          O'quvchi sifatida boshlash
        </button>
        <button
          type="button"
          onClick={() => navigate('contact')}
          className={secondaryBtnCls}
        >
          Biz bilan bog'lanish
        </button>
      </div>
    </div>
  );
}

export function CoursesPage() {
  const { publicOverview, navigate } = useApp();
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publicOverview.courses.filter((c) => {
      if (category !== 'all' && c.category !== category) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [publicOverview.courses, search, category]);

  const categories = [
    { key: 'all', label: t('track.all') },
    { key: 'ai', label: t('track.ai') },
    { key: 'robotics', label: t('track.robotics') },
    { key: 'programming', label: t('track.programming') },
    { key: 'design', label: t('track.design') },
  ];

  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <p className="text-sm font-medium text-teal-300">{t('home.tracksKicker')}</p>
          <h1 className="mt-2 font-display text-4xl font-bold text-white">{t('nav.courses')}</h1>
          <p className="mt-2 text-sm text-slate-400">
            Barcha kurs ma'lumotlari va narxlari to'g'ridan-to'g'ri ma'lumotlar bazasidan olinadi.
          </p>
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('common.search')}
            className={`${inputCls} ps-10`}
          />
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-[#071210] border border-slate-800/80 w-fit">
        {categories.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setCategory(cat.key)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              category === cat.key
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="mt-10">
        {filtered.length === 0 ? (
          <EmptyState
            title="Hozircha kurslar topilmadi"
            description="Administrator yoki ruxsat berilgan ustoz yangi kurs qo'shishi bilan ular shu yerda avtomatik ko'rinadi."
            action={
              <button
                type="button"
                onClick={() => navigate('admin-login')}
                className={secondaryBtnCls}
              >
                Administrator paneliga o'tish
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((course) => (
              <div
                key={course.id}
                className="glass-panel glass-panel-hover rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <SafeImage
                    src={COURSE_IMAGES[course.category] || COURSE_IMAGES.ai}
                    alt={course.name}
                    className="w-full h-full object-cover"
                    fallbackTitle={course.name}
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col">
                  <div className="text-xs text-slate-400">
                    {getCourseCategoryLabel(course.category)} · {course.durationMonths} oy ·{' '}
                    {course.teacherName}
                  </div>
                  <h3 className="mt-2 font-display text-xl font-semibold text-white">
                    {course.name}
                  </h3>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed flex-1">
                    {course.description || 'Amaliy mashg‘ulotlar va loyihalarga asoslangan zamonaviy kurs.'}
                  </p>
                  {course.objectives.length > 0 && (
                    <ul className="mt-4 space-y-1.5 text-xs text-slate-300">
                      {course.objectives.slice(0, 3).map((obj, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{obj}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-400">Oylik to'lov</div>
                      <div className="font-mono text-base font-semibold text-white tabular-nums">
                        {formatMoney(course.monthlyFee)}
                      </div>
                      {course.priceTotal > 0 && (
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Jami: {formatMoney(course.priceTotal)}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('student-register')}
                      className={primaryBtnCls}
                    >
                      Ro'yxatdan o'tish
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ContactPage() {
  const { showToast } = useApp();
  const { t } = useI18n();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError("Ismingizni to'liq kiriting.");
      return;
    }
    if (!isValidUzPhoneClient(phone)) {
      setError("Telefon raqamini to'g'ri formatda kiriting (+998 XX XXX XX XX).");
      return;
    }
    if (message.trim().length < 5) {
      setError('Xabar kamida 5 ta belgidan iborat bo‘lishi kerak.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/public/contact', {
        method: 'POST',
        body: { fullName: fullName.trim(), phone, message: message.trim() },
      });
      setSent(true);
      setFullName('');
      setPhone('+998 ');
      setMessage('');
      showToast('Murojaatingiz administratorga yuborildi!', 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-sm font-medium text-teal-300">{t('nav.contact')}</p>
            <h1 className="mt-2 font-display text-4xl font-bold text-white">
              {t('common.sendMsg')}
            </h1>
            <p className="mt-3 text-sm text-slate-400 leading-relaxed">
              Xabaringiz to'g'ridan-to'g'ri AI PARK ma'muriyatining bildirishnomalar markaziga
              tushadi va tez orada siz bilan bog'lanishadi.
            </p>
          </div>

          <div className="glass-panel rounded-2xl p-6 space-y-5 text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">Manzil</div>
                <div className="text-slate-400">Toshkent shahri, IT innovatsiyalar hududi</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">Ish vaqti</div>
                <div className="text-slate-400">Dushanba – Shanba, 09:00 – 19:00</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">Elektron pochta</div>
                <div className="text-slate-400">info@aipark.uz</div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="glass-panel rounded-3xl p-7 sm:p-9">
            {sent ? (
              <div className="py-8 text-center space-y-4">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <h2 className="font-display text-2xl font-semibold text-white">
                  Murojaatingiz qabul qilindi
                </h2>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  Administratorimiz xabaringizni ko'rib chiqib, ko'rsatilgan telefon raqami orqali
                  siz bilan bog'lanadi.
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className={secondaryBtnCls}
                >
                  Yangi xabar yuborish
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <h2 className="font-display text-2xl font-semibold text-white">Xabar qoldirish</h2>
                {error && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
                    {error}
                  </div>
                )}
                <Field label={t('common.fullName')} required>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t('common.fullName')}
                    className={inputCls}
                  />
                </Field>
                <Field label={t('auth.phone')} required>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(formatUzPhoneInput(e.target.value))}
                    placeholder="+998 90 123 45 67"
                    className={`${inputCls} font-mono`}
                  />
                </Field>
                <Field label={t('common.message')} required>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={t('common.message')}
                    className={inputCls}
                  />
                </Field>
                <button type="submit" disabled={submitting} className={`${primaryBtnCls} w-full`}>
                  {submitting ? t('common.loading') : t('common.sendMsg')}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
