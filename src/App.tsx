import { AppProvider, useApp } from './context/AppContext.tsx';
import { I18nProvider } from './i18n/index.tsx';
import { AmbientBackdrop } from './components/AmbientBackdrop.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { ToastStack } from './components/ui.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { AboutPage, ContactPage, CoursesPage } from './pages/PublicPages.tsx';
import { AdminLoginPage, StudentRegisterPage, TeacherLoginPage } from './pages/AuthPages.tsx';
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
        {user.role === 'teacher' && <TeacherDashboard />}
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
        {page === 'teacher-login' && <TeacherLoginPage />}
        {page === 'student-register' && <StudentRegisterPage />}
        {page === 'admin-login' && <AdminLoginPage />}
        {page === 'dashboard' && !user && <TeacherLoginPage />}
      </main>
      <Footer />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </I18nProvider>
  );
}
