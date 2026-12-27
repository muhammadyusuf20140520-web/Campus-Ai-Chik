import React, { useState } from 'react';
import { Bell, Home, LogOut, Menu, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { useI18n } from '../../i18n/index.tsx';
import { LanguageSwitcher } from '../LanguageSwitcher.tsx';

export interface SidebarNavItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function DashboardShell({
  roleTitle,
  items,
  activeKey,
  onSelect,
  children,
}: {
  roleTitle: string;
  items: SidebarNavItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  children: React.ReactNode;
}) {
  const { user, logout, navigate, unreadCount } = useApp();
  const { t } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeItem = items.find((i) => i.key === activeKey);

  const handleSelect = (key: string) => {
    onSelect(key);
    setDrawerOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="font-display text-xl font-bold tracking-tight text-white cursor-pointer whitespace-nowrap hover:text-emerald-200 transition-colors"
        >
          AI PARK
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label={t('nav.close')}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-5 py-4 border-b border-slate-800/60">
        <div className="text-xs text-slate-400">{roleTitle}</div>
        <div className="mt-0.5 text-sm font-semibold text-white truncate">
          {user?.fullName || 'AI PARK'}
        </div>
        {user?.studentCode && (
          <div className="mt-0.5 font-mono text-xs text-amber-300 tabular-nums">
            {user.studentCode}
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.key === activeKey;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleSelect(item.key)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-emerald-500/24 via-teal-500/18 to-amber-500/12 text-white border border-emerald-400/35 shadow-inner'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="font-mono text-xs text-amber-300 tabular-nums shrink-0">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-800/80 space-y-1">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>{t('dash.mainSite')}</span>
        </button>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-rose-300 hover:text-rose-200 hover:bg-rose-500/10 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{t('dash.logout')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-transparent">
      <aside className="hidden lg:block w-64 shrink-0 border-e border-emerald-950/80 bg-[#050C0A]/88 backdrop-blur-2xl sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/75 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-[#06110E] border-e border-emerald-950"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-emerald-950/80 bg-[#040908]/82 backdrop-blur-2xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t('nav.menu')}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/5 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 truncate">{roleTitle}</div>
              <h1 className="font-display text-lg font-semibold text-white truncate">
                {activeItem?.label || t('nav.dashboard')}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={() => onSelect('notifications')}
              className="inline-flex items-center gap-2 rounded-xl bg-white/[0.04] border border-emerald-900/60 hover:border-emerald-400/50 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Bell className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">{t('dash.notifications')}</span>
              {unreadCount > 0 && (
                <span className="font-mono text-amber-300 tabular-nums">({unreadCount})</span>
              )}
            </button>
          </div>
        </header>

        <main key={activeKey} className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto page-enter">
          {children}
        </main>
      </div>
    </div>
  );
}
