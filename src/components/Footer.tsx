import { useApp } from '../context/AppContext.tsx';

export function Footer() {
  const { navigate } = useApp();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-800/70 bg-[#050914]/90 mt-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <div className="font-display text-2xl font-bold text-white tracking-tight">AI PARK</div>
            <p className="mt-3 text-sm text-slate-400 leading-relaxed max-w-sm">
              Zamonaviy bilimlar, kuchli ustozlar va cheksiz imkoniyatlar. Sun'iy intellekt,
              robototexnika va dasturlash bo'yicha yagona ta'lim boshqaruv platformasi.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <div className="font-semibold text-white mb-3">Platforma</div>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Bosh sahifa
            </button>
            <button
              type="button"
              onClick={() => navigate('courses')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Kurslar
            </button>
            <button
              type="button"
              onClick={() => navigate('about')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              AI PARK haqida
            </button>
            <button
              type="button"
              onClick={() => navigate('contact')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Aloqa
            </button>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-sm">
            <div className="font-semibold text-white mb-3">Kirish bo'limlari</div>
            <button
              type="button"
              onClick={() => navigate('student-register')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              O'quvchilar uchun ro'yxatdan o'tish
            </button>
            <button
              type="button"
              onClick={() => navigate('teacher-login')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Ustozlar kabinetiga kirish
            </button>
            <button
              type="button"
              onClick={() => navigate('admin-login')}
              className="block text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Administrator paneli
            </button>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <span>© {year} AI PARK. Barcha huquqlar himoyalangan.</span>
          <span>O'zbek tilidagi zamonaviy ta'lim boshqaruv tizimi</span>
        </div>
      </div>
    </footer>
  );
}
