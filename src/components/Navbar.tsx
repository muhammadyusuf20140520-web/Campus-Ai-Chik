import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useApp, type AppPage } from '../context/AppContext.tsx';
import { useI18n } from '../i18n/index.tsx';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';
import { primaryBtnCls } from './ui.tsx';

export function Navbar() {
  const { page, navigate, user } = useApp();
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { page: AppPage; label: string }[] = [
    { page: 'home', label: t('nav.home') },
    { page: 'courses', label: t('nav.courses') },
    { page: 'about', label: t('nav.about') },
    { page: 'contact', label: t('nav.contact') },
  ];

  const handleNav = (target: AppPage) => {
    navigate(target);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b theme-header transition-colors duration-200">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
        >
          AI PARK
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active = page === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNav(item.page)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[21px] h-[2px] theme-accent-line rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          <LanguageSwitcher compact />
          <button
            type="button"
            onClick={() => handleNav(user ? 'dashboard' : 'login')}
            className={`${primaryBtnCls} accent-glow`}
          >
            {user ? t('nav.dashboard') : 'Kirish'}
          </button>
        </div>

        <div className="md:hidden flex items-center gap-2 shrink-0">
          <LanguageSwitcher compact />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={t('nav.menu')}
            className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/5 cursor-pointer"
          >
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="dropdown-enter md:hidden border-t theme-sidebar px-5 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.page}
              type="button"
              onClick={() => handleNav(item.page)}
              className={`block w-full text-start px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                page === item.page
                  ? 'theme-nav-active border font-semibold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-200/80 dark:border-white/10 flex flex-col gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => handleNav('dashboard')}
                className={`${primaryBtnCls} w-full`}
              >
                {t('nav.dashboard')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('student-register')}
                  className={`${primaryBtnCls} w-full`}
                >
                  {t('hero.ctaStudent')}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('login')}
                  className="w-full rounded-xl border border-slate-300 dark:border-white/20 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/5 cursor-pointer"
                >
                  Kirish
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
