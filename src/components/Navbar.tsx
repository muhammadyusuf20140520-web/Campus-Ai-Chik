import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useApp, type AppPage } from '../context/AppContext.tsx';
import { primaryBtnCls } from './ui.tsx';

const NAV_ITEMS: { page: AppPage; label: string }[] = [
  { page: 'home', label: 'Bosh sahifa' },
  { page: 'courses', label: 'Kurslar' },
  { page: 'about', label: 'Biz haqimizda' },
  { page: 'contact', label: 'Aloqa' },
];

export function Navbar() {
  const { page, navigate, user } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (target: AppPage) => {
    navigate(target);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/70 bg-[#060B19]/80 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          AI PARK
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          {NAV_ITEMS.map((item) => {
            const active = page === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNav(item.page)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-gradient-to-r from-blue-500 to-violet-500" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center shrink-0">
          <button
            type="button"
            onClick={() => handleNav(user ? 'dashboard' : 'teacher-login')}
            className={primaryBtnCls}
          >
            {user ? 'Kabinetga kirish' : 'Kirish'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Menyuni ochish"
          className="md:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/5 cursor-pointer"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-800/80 bg-[#080F21]/95 backdrop-blur-xl px-5 py-4 space-y-2">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.page}
              type="button"
              onClick={() => handleNav(item.page)}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                page === item.page
                  ? 'bg-blue-600/20 text-white'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-800/80 flex flex-col gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => handleNav('dashboard')}
                className={`${primaryBtnCls} w-full`}
              >
                Kabinetga kirish
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('student-register')}
                  className={`${primaryBtnCls} w-full`}
                >
                  O'quvchilar uchun
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('teacher-login')}
                  className="w-full rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
                >
                  Ustozlar va Admin kirishi
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
