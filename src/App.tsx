import { AppProvider, useApp } from './context/AppContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { I18nProvider } from './i18n/index.tsx';
import type { CampusTheme } from './lib/themeEngine.ts';
import { AmbientBackdrop } from './components/AmbientBackdrop.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { ToastStack } from './components/ui.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { AboutPage, ContactPage, CoursesPage } from './pages/PublicPages.tsx';
import { AccessCodeLoginPage, StudentRegisterPage } from './pages/AuthPages.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { TeacherDashboard } from './pages/TeacherDashboard.tsx';
import { StudentDashboard } from './pages/StudentDashboard.tsx';

function AppRouter() {
  const { page, user, toasts, dismissToast } = useApp();

  const isDashboard = page === 'dashboard' && Boolean(user);

  if (isDashboard && user) {
    return (
      <div className="relative min-h-screen page-enter">
        <AmbientBackdrop />
        {user.role === 'admin' && <AdminDashboard />}
        {(user.role === 'super_teacher' || user.role === 'teacher') && <TeacherDashboard />}
        {user.role === 'student' && <StudentDashboard />}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col">
      <AmbientBackdrop />
      <Navbar />
      <main key={page} className="flex-1 page-enter">
        {page === 'home' && <HomePage />}
        {page === 'about' && <AboutPage />}
        {page === 'courses' && <CoursesPage />}
        {page === 'contact' && <ContactPage />}
        {(page === 'login' || page === 'teacher-login' || page === 'admin-login') && (
          <AccessCodeLoginPage />
        )}
        {page === 'student-register' && <StudentRegisterPage />}
        {page === 'dashboard' && !user && <AccessCodeLoginPage />}
      </main>
      <Footer />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App({ initialTheme }: { initialTheme: CampusTheme }) {
  return (
    <ThemeProvider initialTheme={initialTheme}>
      <I18nProvider>
        <AppProvider>
          <AppRouter />
        </AppProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
