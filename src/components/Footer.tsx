import { useApp } from '../context/AppContext.tsx';
import { useI18n } from '../i18n/index.tsx';

export function Footer() {
  const { navigate } = useApp();
  const { t } = useI18n();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t theme-footer mt-24 transition-colors duration-200">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <div className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              AI PARK
            </div>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
              {t('hero.subtitle')}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <div className="font-semibold text-slate-900 dark:text-white mb-3">AI PARK</div>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="block text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {t('nav.home')}
            </button>
            <button
              type="button"
              onClick={() => navigate('courses')}
              className="block text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {t('nav.courses')}
            </button>
            <button
              type="button"
              onClick={() => navigate('about')}
              className="block text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {t('nav.about')}
            </button>
            <button
              type="button"
              onClick={() => navigate('contact')}
              className="block text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {t('nav.contact')}
            </button>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-sm">
            <div className="font-semibold text-slate-900 dark:text-white mb-3">Kirish</div>
            <button
              type="button"
              onClick={() => navigate('login')}
              className="block text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Olti xonali kod bilan kirish
            </button>
            <button
              type="button"
              onClick={() => navigate('student-register')}
              className="block text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {t('auth.studentRegTitle')}
            </button>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            © {year} AI PARK. {t('footer.rights')}
          </span>
          <span>{t('hero.kicker')}</span>
        </div>
      </div>
    </footer>
  );
}
