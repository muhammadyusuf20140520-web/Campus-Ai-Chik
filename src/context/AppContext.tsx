import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { DashboardSnapshot, PublicCourseView, SessionUser } from '../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

export type AppPage =
  | 'home'
  | 'about'
  | 'courses'
  | 'contact'
  | 'login'
  | 'teacher-login'
  | 'student-register'
  | 'admin-login'
  | 'dashboard';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface PublicOverview {
  courses: PublicCourseView[];
  stats: {
    courseCount: number;
    teacherCount: number;
    studentCount: number;
    groupCount: number;
  };
}

interface AppContextValue {
  page: AppPage;
  navigate: (nextPage: AppPage) => void;
  token: string | null;
  user: SessionUser | null;
  snapshot: DashboardSnapshot | null;
  loadingSnapshot: boolean;
  publicOverview: PublicOverview;
  refreshPublicOverview: () => Promise<void>;
  refreshDashboard: () => Promise<void>;
  setSession: (token: string, user: SessionUser) => void;
  logout: () => void;
  toasts: ToastMessage[];
  showToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  unreadCount: number;
}

const AppContext = createContext<AppContextValue | null>(null);

const EMPTY_OVERVIEW: PublicOverview = {
  courses: [],
  stats: {
    courseCount: 0,
    teacherCount: 0,
    studentCount: 0,
    groupCount: 0,
  },
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [page, setPage] = useState<AppPage>('home');
  // Session token stays strictly in React memory (never persisted in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [publicOverview, setPublicOverview] = useState<PublicOverview>(EMPTY_OVERVIEW);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (text: string, kind: 'success' | 'error' | 'info' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  const navigate = useCallback((nextPage: AppPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const refreshPublicOverview = useCallback(async () => {
    try {
      const data = await apiRequest<PublicOverview>('/api/public/overview');
      setPublicOverview(data);
    } catch {
      // Quietly keep previous state on network hiccup
    }
  }, []);

  const refreshDashboard = useCallback(async () => {
    const activeToken = tokenRef.current;
    if (!activeToken) return;
    setLoadingSnapshot(true);
    try {
      const data = await apiRequest<DashboardSnapshot>('/api/dashboard', { token: activeToken });
      setSnapshot(data);
      setUser(data.user);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403) {
        setToken(null);
        setUser(null);
        setSnapshot(null);
        setPage('home');
        showToast("Sessiya yakunlandi. Iltimos, qaytadan kiring.", 'error');
      }
    } finally {
      setLoadingSnapshot(false);
    }
  }, [showToast]);

  const setSession = useCallback((nextToken: string, nextUser: SessionUser) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    setUser(nextUser);
    setPage('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setSnapshot(null);
    setPage('home');
    showToast('Tizimdan chiqdingiz.', 'info');
  }, [showToast]);

  useEffect(() => {
    refreshPublicOverview();
  }, [refreshPublicOverview]);

  useEffect(() => {
    if (!token) {
      setSnapshot(null);
      return;
    }
    refreshDashboard();

    // Authenticated SSE streaming via fetch so Bearer token stays out of URL query strings
    const controller = new AbortController();
    let active = true;

    async function connectStream() {
      try {
        const res = await fetch('/api/events', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (
          !res.ok ||
          !res.body ||
          !(res.headers.get('content-type') || '').includes('text/event-stream')
        ) {
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';
          for (const block of blocks) {
            if (block.includes('event: sync')) {
              refreshDashboard();
              refreshPublicOverview();
            }
          }
        }
      } catch {
        // Stream closed or aborted cleanly
      }
    }

    connectStream();
    return () => {
      active = false;
      controller.abort();
    };
  }, [token, refreshDashboard, refreshPublicOverview]);

  const unreadCount =
    snapshot && user
      ? snapshot.notifications.filter((n) => !n.isReadBy.includes(user.id)).length
      : 0;

  return (
    <AppContext.Provider
      value={{
        page,
        navigate,
        token,
        user,
        snapshot,
        loadingSnapshot,
        publicOverview,
        refreshPublicOverview,
        refreshDashboard,
        setSession,
        logout,
        toasts,
        showToast,
        dismissToast,
        unreadCount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
