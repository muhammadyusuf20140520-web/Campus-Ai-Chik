import { AppProvider, useApp } from './context/AppContext.tsx';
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
      <>
        {user.role === 'admin' && <AdminDashboard />}
        {user.role === 'teacher' && <TeacherDashboard />}
        {user.role === 'student' && <StudentDashboard />}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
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
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
