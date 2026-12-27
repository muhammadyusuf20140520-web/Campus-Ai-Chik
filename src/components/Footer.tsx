import { useApp } from '../context/AppContext.tsx';
import { useI18n } from '../i18n/index.tsx';

export function Footer() {
  const { navigate } = useApp();
  const { t } = useI18n();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-emerald-950/80 bg-[#040908]/88 backdrop-blur-xl mt-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <div className="font-display text-2xl font-bold text-white tracking-tight">AI PARK</div>
            <p className="mt-3 text-sm text-slate-400 leading-relaxed max-w-sm">
              {t('hero.subtitle')}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <div className="font-semibold text-white mb-3">AI PARK</div>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {t('nav.home')}
            </button>
            <button
              type="button"
              onClick={() => navigate('courses')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {t('nav.courses')}
            </button>
            <button
              type="button"
              onClick={() => navigate('about')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {t('nav.about')}
            </button>
            <button
              type="button"
              onClick={() => navigate('contact')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {t('nav.contact')}
            </button>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-sm">
            <div className="font-semibold text-white mb-3">{t('nav.login')}</div>
            <button
              type="button"
              onClick={() => navigate('student-register')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {t('auth.studentRegTitle')}
            </button>
            <button
              type="button"
              onClick={() => navigate('teacher-login')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {t('auth.teacherTitle')}
            </button>
            <button
              type="button"
              onClick={() => navigate('admin-login')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {t('role.admin')}
            </button>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            © {year} AI PARK. {t('footer.rights')}
          </span>
          <span>{t('hero.kicker')}</span>
        </div>
      </div>
    </footer>
  );
}
