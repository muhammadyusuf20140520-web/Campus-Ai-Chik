import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import { useI18n } from '../i18n/index.tsx';

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { lang, languageMeta, languages, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (item) =>
        item.nativeName.toLowerCase().includes(q) ||
        item.englishName.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q),
    );
  }, [languages, query]);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('lang.select')}
        className="inline-flex items-center gap-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-emerald-900/60 hover:border-emerald-400/50 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Globe className="w-4 h-4 text-emerald-400 shrink-0" />
        <span className={compact ? 'hidden sm:inline max-w-[100px] truncate' : 'max-w-[130px] truncate'}>
          {languageMeta.nativeName}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('lang.select')}
          className="dropdown-enter absolute end-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-[#06110E]/95 backdrop-blur-2xl border border-emerald-800/60 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.85)] z-50 overflow-hidden"
        >
          <div className="p-3 border-b border-emerald-950/80">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('lang.search')}
                className="w-full rounded-xl bg-[#040908] border border-emerald-900/60 ps-9 pe-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div className="mt-2 px-1 flex items-center justify-between text-[11px] text-slate-500">
              <span>{languages.length}</span>
              <span className="font-mono">{languageMeta.code}</span>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
            {filtered.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-400">
                {t('lang.empty')}
              </div>
            ) : (
              filtered.map((item) => {
                const selected = item.code === lang;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    dir={item.dir}
                    onClick={() => {
                      setLang(item.code);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-start transition-colors cursor-pointer ${
                      selected
                        ? 'bg-gradient-to-r from-emerald-500/22 to-amber-500/18 text-white border border-emerald-400/35'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{item.nativeName}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {item.englishName}
                        {item.dir === 'rtl' ? ' · RTL' : ''}
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
