import { ArrowRight, BookOpen, Calendar, LineChart, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useI18n } from '../i18n/index.tsx';
import {
  ABOUT_IMAGE,
  COURSE_IMAGES,
  HERO_IMAGE,
  formatMoney,
  getCourseCategoryLabel,
} from '../lib/format.ts';
import { SafeImage, primaryBtnCls, secondaryBtnCls } from '../components/ui.tsx';

const TRACKS = [
  {
    key: 'ai',
    title: "Sun'iy Intellekt va Mashinali O'qitish",
    subtitle: 'Python, neyron tarmoqlar va amaliy AI loyihalar yaratish.',
    image: COURSE_IMAGES.ai,
  },
  {
    key: 'robotics',
    title: 'Robototexnika va Avtomatlashtirish',
    subtitle: 'Sensorlar, mikrokontrollerlar va avtonom robot mexanizmlari.',
    image: COURSE_IMAGES.robotics,
  },
  {
    key: 'programming',
    title: 'Zamonaviy Dasturlash Injiniringi',
    subtitle: 'Veb, mobil va server arxitekturalarini noldan professional darajagacha.',
    image: COURSE_IMAGES.programming,
  },
];

export function HomePage() {
  const { navigate, publicOverview } = useApp();
  const { t } = useI18n();
  const { courses, stats } = publicOverview;

  const localizedTracks = [
    { ...TRACKS[0], title: t('track.ai') },
    { ...TRACKS[1], title: t('track.robotics') },
    { ...TRACKS[2], title: t('track.programming') },
  ];

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/70 dark:border-white/[0.07]">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 pt-14 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium theme-accent-text tracking-wide">
                {t('hero.kicker')}
              </p>
              <h1 className="mt-4 font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold leading-[1.08] tracking-tight text-gradient">
                {t('hero.title')}
              </h1>
              <p className="mt-5 text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {t('hero.subtitle')}
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate('login')}
                  className={`${primaryBtnCls} accent-glow px-6 py-3.5 text-sm`}
                >
                  Kirish
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('student-register')}
                  className={`${secondaryBtnCls} px-6 py-3.5 text-sm`}
                >
                  {t('hero.ctaStudent')}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] lg:min-h-[420px] rounded-3xl overflow-hidden border border-slate-200/80 dark:border-white/15 shadow-2xl">
                <SafeImage
                  src={HERO_IMAGE}
                  alt="AI PARK zamonaviy sun'iy intellekt va robototexnika ta'lim kampusi"
                  className="w-full h-full object-cover"
                  fallbackTitle="AI PARK Kampusi"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/15 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-100">
                  <span>{t('hero.caption')}</span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {stats.courseCount}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Real Database Summary Strip */}
          <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel glass-panel-hover rounded-2xl p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('stat.courses')}</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {stats.courseCount}
              </div>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('stat.teachers')}</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {stats.teacherCount}
              </div>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('stat.students')}</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {stats.studentCount}
              </div>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('stat.groups')}</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {stats.groupCount}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Educational Directions */}
      <section className="mx-auto max-w-7xl px-5 sm:px-8 pt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium theme-accent-text">{t('home.tracksKicker')}</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-slate-900 dark:text-white">
              {t('home.tracksTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('courses')}
            className="inline-flex items-center gap-2 text-sm font-medium theme-accent-text hover:opacity-80 cursor-pointer whitespace-nowrap transition-opacity"
          >
            {t('home.allCourses')}
            <ArrowRight className="w-4 h-4 rtl:rotate-180" />
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          {localizedTracks.map((track) => (
            <button
              key={track.key}
              type="button"
              onClick={() => navigate('courses')}
              className="group text-start glass-panel glass-panel-hover rounded-2xl overflow-hidden flex flex-col cursor-pointer"
            >
              <div className="aspect-[4/3] w-full overflow-hidden">
                <SafeImage
                  src={track.image}
                  alt={track.title}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  fallbackTitle={track.title}
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white leading-snug">
                  {track.title}
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed flex-1">
                  {track.subtitle}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Live Courses From Database */}
      {courses.length > 0 && (
        <section className="mx-auto max-w-7xl px-5 sm:px-8 pt-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium theme-accent-text">Ochiq qabul</p>
              <h2 className="mt-2 font-display text-3xl font-semibold text-slate-900 dark:text-white">
                Platformadagi mavjud kurslar
              </h2>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.slice(0, 6).map((course) => (
              <div key={course.id} className="glass-panel glass-panel-hover rounded-2xl p-6 flex flex-col">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {getCourseCategoryLabel(course.category)} · {course.durationMonths} oy
                </div>
                <h3 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-white">
                  {course.name}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3 flex-1">
                  {course.description || "Amaliy loyihalar va ustoz nazoratida chuqurlashtirilgan darslar."}
                </p>
                <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Oylik to'lov</div>
                    <div className="font-mono text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatMoney(course.monthlyFee)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('student-register')}
                    className={secondaryBtnCls}
                  >
                    Yozilish
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Platform Architecture Showcase */}
      <section className="mx-auto max-w-7xl px-5 sm:px-8 pt-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 rounded-3xl overflow-hidden border border-slate-200/80 dark:border-white/15 shadow-2xl">
            <SafeImage
              src={ABOUT_IMAGE}
              alt="AI PARK o'quv laboratoriyasi"
              className="w-full h-full object-cover min-h-[280px]"
              fallbackTitle="AI PARK Laboratoriyasi"
            />
          </div>
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium theme-accent-text">Yagona boshqaruv ekotizimi</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-slate-900 dark:text-white">
              {t('home.ecosystemTitle')}
            </h2>
            <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Ustoz dars jadvalini o'zgartirganda, uyga vazifa yoki dars tahlilini kiritganda,
              o'zgarishlar o'quvchi kabinetida darhol ko'rinadi.
            </p>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <Calendar className="w-5 h-5 theme-accent-text" />
                <h3 className="font-semibold text-slate-900 dark:text-white">Jonli dars jadvali</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Kunlar, vaqt, xona va keyingi darsgacha qolgan vaqt hisoblagichi.
                </p>
              </div>
              <div className="space-y-1.5">
                <LineChart className="w-5 h-5 theme-accent-text" />
                <h3 className="font-semibold text-slate-900 dark:text-white">Dars tahlili</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  O'zlashtirish, uyga vazifa, test va haftalik rivojlanish grafiklari.
                </p>
              </div>
              <div className="space-y-1.5">
                <BookOpen className="w-5 h-5 theme-accent-text" />
                <h3 className="font-semibold text-slate-900 dark:text-white">Aniq to'lov nazorati</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Oylik to'lov miqdori, muddati va tarixi shaffof tarzda saqlanadi.
                </p>
              </div>
              <div className="space-y-1.5">
                <ShieldCheck className="w-5 h-5 theme-accent-text" />
                <h3 className="font-semibold text-slate-900 dark:text-white">Yuqori xavfsizlik</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Rolga asoslangan kirish, shifrlangan kodlar va to'liq faoliyat jurnali.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
