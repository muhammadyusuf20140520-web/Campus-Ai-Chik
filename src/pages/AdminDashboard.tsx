import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  Calendar,
  CreditCard,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Layers,
  Link2,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useI18n } from '../i18n/index.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  UZ_MONTHS,
  formatMoney,
  formatUzDate,
  formatUzDateTime,
  formatUzPhoneInput,
} from '../lib/format.ts';
import type { AccessCodeSummary, GroupRecord } from '../shared/types.ts';
import { AccessCodeRevealModal } from '../components/AccessCodeRevealModal.tsx';
import { ConnectionCodesSection } from '../components/ConnectionCodesSection.tsx';
import { SixDigitCodeInput } from '../components/SixDigitCodeInput.tsx';
import { TeacherManagementSection } from '../components/TeacherManagementSection.tsx';
import { DashboardShell, type SidebarNavItem } from '../components/dashboard/DashboardShell.tsx';
import {
  AttendanceSection,
  CoursesSection,
  NotificationsSection,
  PaymentsSection,
  SchedulesSection,
} from '../components/dashboard/SharedSections.tsx';
import {
  EmptyState,
  Field,
  MetricBlock,
  Modal,
  dangerBtnCls,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../components/ui.tsx';

export function AdminDashboard() {
  const {
    user,
    setSession,
    snapshot,
    token,
    refreshDashboard,
    refreshPublicOverview,
    showToast,
    unreadCount,
  } = useApp();
  const { t } = useI18n();
  const { theme, isLight } = useTheme();
  const [section, setSection] = useState('overview');

  const teachers = snapshot?.teachers || [];
  const students = snapshot?.students || [];
  const parents = snapshot?.parents || [];
  const courses = snapshot?.courses || [];
  const groups = snapshot?.groups || [];
  const payments = snapshot?.payments || [];
  const logs = snapshot?.activity_logs || [];
  const attendance = snapshot?.attendance || [];
  const accessCodes = snapshot?.access_codes || [];
  const connectionCodes = snapshot?.connection_codes || [];

  const navItems: SidebarNavItem[] = [
    { key: 'overview', label: t('dash.overview'), icon: LayoutDashboard },
    { key: 'teachers', label: 'Ustozlar boshqaruvi', icon: UserCheck, badge: teachers.length },
    { key: 'students', label: "O'quvchilar", icon: GraduationCap, badge: students.length },
    { key: 'parents', label: t('dash.parents'), icon: Phone },
    { key: 'courses', label: t('dash.courses'), icon: BookOpen, badge: courses.length },
    { key: 'groups', label: t('dash.groups'), icon: Layers, badge: groups.length },
    { key: 'schedules', label: t('dash.schedules'), icon: Calendar },
    { key: 'attendance', label: t('dash.attendance'), icon: Users },
    { key: 'payments', label: t('dash.payments'), icon: CreditCard },
    { key: 'notifications', label: t('dash.notifications'), icon: Bell, badge: unreadCount },
    { key: 'connection-codes', label: 'Ulanish kodlari', icon: Link2, badge: connectionCodes.length },
    { key: 'access-codes', label: 'Kirish kodlari', icon: KeyRound, badge: accessCodes.length },
    { key: 'logs', label: t('dash.logs'), icon: Activity },
  ];

  // One-time access code reveal modal
  const [revealed, setRevealed] = useState<{
    title: string;
    accountName: string;
    roleLabel: string;
    code: string;
    note?: string;
  } | null>(null);

  // Access code list filters
  const [codeSearch, setCodeSearch] = useState('');
  const [codeRoleFilter, setCodeRoleFilter] = useState<'all' | 'admin' | 'super_teacher' | 'teacher' | 'student'>('all');

  // Reset code modal (student / teacher quick reset from Students or Access Codes tab)
  const [resetTarget, setResetTarget] = useState<{
    type: 'teacher' | 'student';
    id: string;
    name: string;
    roleLabel: string;
  } | null>(null);
  const [resetUseAuto, setResetUseAuto] = useState(true);
  const [resetCustomCode, setResetCustomCode] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSaving, setResetSaving] = useState(false);

  // Admin own 6-digit access code & profile state
  const [adminFullName, setAdminFullName] = useState(user?.fullName || '');
  const [adminUsername, setAdminUsername] = useState(user?.username || '');
  const [adminCurrentCode, setAdminCurrentCode] = useState('');
  const [adminUseAutoCode, setAdminUseAutoCode] = useState(false);
  const [adminNewCode, setAdminNewCode] = useState('');
  const [adminSecError, setAdminSecError] = useState('');
  const [adminSecSaving, setAdminSecSaving] = useState(false);

  useEffect(() => {
    setAdminFullName(user?.fullName || '');
    setAdminUsername(user?.username || '');
  }, [user?.fullName, user?.username]);

  // Student modal
  const [studentModal, setStudentModal] = useState(false);
  const [sFirstName, setSFirstName] = useState('');
  const [sLastName, setSLastName] = useState('');
  const [sYear, setSYear] = useState('2008');
  const [sMonth, setSMonth] = useState('1');
  const [sDay, setSDay] = useState('1');
  const [sPhone, setSPhone] = useState('+998 ');
  const [sUseAutoCode, setSUseAutoCode] = useState(true);
  const [sCustomCode, setSCustomCode] = useState('');
  const [studentSaving, setStudentSaving] = useState(false);
  const [studentError, setStudentError] = useState('');
  const [studentSearch, setStudentSearch] = useState('');

  // Parent modal
  const [parentModal, setParentModal] = useState(false);
  const [pStudentId, setPStudentId] = useState('');
  const [pFullName, setPFullName] = useState('');
  const [pRelation, setPRelation] = useState('Otasi');
  const [pPhone, setPPhone] = useState('+998 ');
  const [pNotes, setPNotes] = useState('');

  // Group modal
  const [groupModal, setGroupModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState<GroupRecord | null>(null);
  const [gName, setGName] = useState('');
  const [gCourseId, setGCourseId] = useState('');
  const [gTeacherId, setGTeacherId] = useState('');
  const [gRoom, setGRoom] = useState('101-xona');
  const [gStudentIds, setGStudentIds] = useState<string[]>([]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q),
    );
  }, [students, studentSearch]);

  const totalCollected = payments.reduce((sum, p) => sum + p.amountPaid, 0);
  const totalAttendance = attendance.length;
  const avgAttendance =
    totalAttendance > 0
      ? Math.round(
          ((attendance.filter((a) => a.status === 'present').length +
            attendance.filter((a) => a.status === 'late').length * 0.75) /
            totalAttendance) *
            100,
        )
      : 0;

  const overviewChart = [
    { name: t('dash.teachers'), soni: teachers.length },
    { name: t('dash.students'), soni: students.length },
    { name: t('dash.courses'), soni: courses.length },
    { name: t('dash.groups'), soni: groups.length },
  ];

  const roleLabelUz = (role: AccessCodeSummary['role']) => {
    if (role === 'admin') return 'Administrator';
    if (role === 'super_teacher') return 'Kursning katta ustozi';
    if (role === 'teacher') return 'Ustoz';
    return "O'quvchi";
  };

  const filteredAccessCodes = useMemo(() => {
    const q = codeSearch.trim().toLowerCase();
    return accessCodes.filter((item) => {
      if (codeRoleFilter !== 'all' && item.role !== codeRoleFilter) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.identifier.toLowerCase().includes(q) ||
        roleLabelUz(item.role).toLowerCase().includes(q)
      );
    });
  }, [accessCodes, codeSearch, codeRoleFilter]);

  const roleBadgeClass = (role: AccessCodeSummary['role']) => {
    if (role === 'admin') return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35';
    if (role === 'super_teacher') return 'bg-teal-500/15 text-teal-800 dark:text-teal-300 border-teal-500/35';
    if (role === 'teacher') return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35';
    return 'bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-400/40 dark:border-slate-500/30';
  };

  // Handlers: Reset 6-digit access code
  const handleResetAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');
    if (!resetUseAuto && !/^\d{6}$/.test(resetCustomCode)) {
      setResetError('6 xonali raqamli kod kiriting yoki avtomatik yaratishni tanlang.');
      return;
    }
    setResetSaving(true);
    try {
      const endpoint =
        resetTarget.type === 'teacher'
          ? `/api/teachers/${resetTarget.id}/reset-code`
          : `/api/students/${resetTarget.id}/reset-code`;
      const res = await apiRequest<{ ok: boolean; accessCode: string }>(endpoint, {
        method: 'POST',
        body: resetUseAuto ? { autoGenerate: true } : { accessCode: resetCustomCode },
        token,
      });
      const target = resetTarget;
      setResetTarget(null);
      setResetCustomCode('');
      setResetUseAuto(true);
      setRevealed({
        title: 'Kirish kodi yangilandi',
        accountName: target.name,
        roleLabel: target.roleLabel,
        code: res.accessCode,
      });
      showToast(`${target.name} uchun yangi 6 xonali kod yaratildi.`, 'success');
      await refreshDashboard();
    } catch (err) {
      setResetError((err as Error).message);
    } finally {
      setResetSaving(false);
    }
  };

  const handleAdminCodeChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminSecError('');
    const cleanUsername = adminUsername.trim().toLowerCase();
    const cleanFullName = adminFullName.trim();
    if (cleanFullName.length < 3) {
      setAdminSecError("To'liq ism va familiya kamida 3 ta belgidan iborat bo'lsin.");
      return;
    }
    if (!/^[a-z0-9._-]{3,40}$/.test(cleanUsername)) {
      setAdminSecError("Identifikator 3–40 ta lotin harfi, raqam yoki nuqta/chiziqchadan iborat bo'lsin.");
      return;
    }
    if (!/^\d{6}$/.test(adminCurrentCode)) {
      setAdminSecError('Joriy 6 xonali kirish kodingizni kiriting.');
      return;
    }
    if (!adminUseAutoCode) {
      if (!/^\d{6}$/.test(adminNewCode)) {
        setAdminSecError('Yangi 6 xonali kirish kodini kiriting yoki avtomatik yaratishni tanlang.');
        return;
      }
      if (adminNewCode === adminCurrentCode) {
        setAdminSecError('Yangi kod joriy koddan farq qilishi kerak.');
        return;
      }
    }
    setAdminSecSaving(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        token: string;
        user: NonNullable<typeof user>;
        accessCode: string;
      }>('/api/admin/change-code', {
        method: 'POST',
        body: {
          fullName: cleanFullName,
          username: cleanUsername,
          currentCode: adminCurrentCode,
          ...(adminUseAutoCode ? { autoGenerate: true } : { newCode: adminNewCode }),
        },
        token,
      });
      setSession(res.token, res.user);
      setAdminCurrentCode('');
      setAdminNewCode('');
      setAdminUseAutoCode(false);
      setRevealed({
        title: 'Administrator kirish kodi yangilandi',
        accountName: res.user.fullName,
        roleLabel: 'Administrator',
        code: res.accessCode,
        note: "Avvalgi barcha sessiyalar tugatildi. Yangi 6 xonali kod faqat bir marta ko'rsatilmoqda — uni xavfsiz joyda saqlang.",
      });
      showToast('Administrator kirish kodi muvaffaqiyatli yangilandi.', 'success');
    } catch (err) {
      setAdminSecError((err as Error).message);
    } finally {
      setAdminSecSaving(false);
    }
  };

  // Handlers: Student
  const saveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentError('');
    if (!sUseAutoCode && !/^\d{6}$/.test(sCustomCode)) {
      setStudentError('6 xonali kirish kodini kiriting yoki avtomatik yaratishni tanlang.');
      return;
    }
    setStudentSaving(true);
    try {
      const res = await apiRequest<{
        student: { fullName: string };
        accessCode: string;
      }>('/api/students', {
        method: 'POST',
        body: {
          firstName: sFirstName,
          lastName: sLastName,
          birthYear: Number(sYear),
          birthMonth: Number(sMonth),
          birthDay: Number(sDay),
          phone: sPhone,
          ...(sUseAutoCode ? {} : { accessCode: sCustomCode }),
        },
        token,
      });
      setStudentModal(false);
      setSFirstName('');
      setSLastName('');
      setSPhone('+998 ');
      setSUseAutoCode(true);
      setSCustomCode('');
      setRevealed({
        title: "O'quvchi hisobi yaratildi",
        accountName: res.student.fullName,
        roleLabel: "O'quvchi",
        code: res.accessCode,
      });
      showToast("O'quvchi qo'shildi va 6 xonali kirish kodi yaratildi.", 'success');
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      setStudentError((err as Error).message);
      showToast((err as Error).message, 'error');
    } finally {
      setStudentSaving(false);
    }
  };

  // Handlers: Parent
  const saveParent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/parents', {
        method: 'POST',
        body: {
          studentId: pStudentId,
          fullName: pFullName,
          relationship: pRelation,
          phone: pPhone,
          notes: pNotes,
        },
        token,
      });
      setParentModal(false);
      showToast("Ota-ona ma'lumoti saqlandi.", 'success');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  // Handlers: Group
  const saveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingGroup) {
        await apiRequest(`/api/groups/${editingGroup.id}`, {
          method: 'PATCH',
          body: {
            name: gName,
            courseId: gCourseId,
            teacherId: gTeacherId,
            room: gRoom,
            studentIds: gStudentIds,
          },
          token,
        });
        showToast('Guruh yangilandi.', 'success');
      } else {
        await apiRequest('/api/groups', {
          method: 'POST',
          body: {
            name: gName,
            courseId: gCourseId,
            teacherId: gTeacherId,
            room: gRoom,
            studentIds: gStudentIds,
          },
          token,
        });
        showToast('Yangi guruh yaratildi.', 'success');
      }
      setGroupModal(false);
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <DashboardShell
      roleTitle={t('role.admin')}
      items={navItems}
      activeKey={section}
      onSelect={setSection}
    >
      {section === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock label={t('dash.teachers')} value={teachers.length} hint={`${t('status.active')} / ${t('status.suspended')}`} />
            <MetricBlock label={t('dash.students')} value={students.length} />
            <MetricBlock
              label={t('dash.payments')}
              value={formatMoney(totalCollected)}
              hint={`${payments.length}`}
            />
            <MetricBlock
              label={t('dash.attendance')}
              value={totalAttendance > 0 ? `${avgAttendance}%` : '—'}
              hint={`${totalAttendance}`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 glass-panel rounded-2xl p-6">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Platforma ko'rsatkichlari
              </h3>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overviewChart}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isLight ? 'rgba(15,23,42,0.10)' : 'rgba(148,163,184,0.14)'}
                    />
                    <XAxis dataKey="name" stroke={theme.textMuted} fontSize={12} />
                    <YAxis allowDecimals={false} stroke={theme.textMuted} fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isLight ? '#FFFFFF' : theme.bgElevated,
                        border: `1px solid ${theme.surfaceBorderStrong}`,
                        borderRadius: '12px',
                        color: theme.textPrimary,
                      }}
                    />
                    <Bar dataKey="soni" fill={theme.accent1} radius={[10, 10, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 glass-panel rounded-2xl p-6">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Tezkor amallar</h3>
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setSection('teachers')}
                  className={`${secondaryBtnCls} w-full justify-start`}
                >
                  <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Ustozlar boshqaruvi va katta ustoz tayinlash
                </button>
                <button
                  type="button"
                  onClick={() => setSection('courses')}
                  className={`${secondaryBtnCls} w-full justify-start`}
                >
                  <BookOpen className="w-4 h-4 text-amber-400" />
                  Kurs va oylik narx belgilash
                </button>
                <button
                  type="button"
                  onClick={() => setSection('groups')}
                  className={`${secondaryBtnCls} w-full justify-start`}
                >
                  <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Guruh yaratish va o'quvchi biriktirish
                </button>
                <button
                  type="button"
                  onClick={() => setSection('payments')}
                  className={`${secondaryBtnCls} w-full justify-start`}
                >
                  <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  To'lovlarni boshqarish
                </button>
                <button
                  type="button"
                  onClick={() => setSection('connection-codes')}
                  className={`${secondaryBtnCls} w-full justify-start`}
                >
                  <Link2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Ustoz–o'quvchi ulanish kodlari
                </button>
                <button
                  type="button"
                  onClick={() => setSection('access-codes')}
                  className={`${secondaryBtnCls} w-full justify-start`}
                >
                  <KeyRound className="w-4 h-4 text-amber-400" />
                  Kirish kodlari boshqaruvi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'teachers' && <TeacherManagementSection isAdmin />}

      {section === 'students' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.students')}</h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder={t('common.search')}
                  className={`${inputCls} ps-9 w-60`}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setStudentError('');
                  setStudentModal(true);
                }}
                className={primaryBtnCls}
              >
                <Plus className="w-4 h-4" />
                {t('btn.add')}
              </button>
            </div>
          </div>

          {filteredStudents.length === 0 ? (
            <EmptyState
              title={t('common.noData')}
              description="O'quvchilar sayt orqali ro'yxatdan o'tishi yoki administrator tomonidan qo'shilishi mumkin."
            />
          ) : (
            <div className="glass-panel rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-start">
                  <thead className="border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 bg-slate-900/[0.03] dark:bg-white/[0.02]">
                    <tr>
                      <th className="px-5 py-3.5 font-medium">ID</th>
                      <th className="px-5 py-3.5 font-medium">{t('role.student')}</th>
                      <th className="px-5 py-3.5 font-medium">{t('auth.phone')}</th>
                      <th className="px-5 py-3.5 font-medium">Tug'ilgan sana</th>
                      <th className="px-5 py-3.5 font-medium">Holat</th>
                      <th className="px-5 py-3.5 font-medium text-end">Amallar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                    {filteredStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.02]">
                        <td className="px-5 py-3.5 font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
                          {s.studentCode}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">{s.fullName}</td>
                        <td className="px-5 py-3.5 font-mono text-slate-600 dark:text-slate-300">{s.phone}</td>
                        <td className="px-5 py-3.5 font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {s.birthDate}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`text-xs font-medium ${
                              s.status === 'active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {s.status === 'active' ? t('status.active') : t('status.suspended')}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-end whitespace-nowrap space-x-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget({
                                type: 'student',
                                id: s.id,
                                name: s.fullName,
                                roleLabel: "O'quvchi",
                              });
                              setResetUseAuto(true);
                              setResetCustomCode('');
                              setResetError('');
                            }}
                            className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Kod yangilash
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(`/api/students/${s.id}/status`, {
                                  method: 'PATCH',
                                  body: { status: s.status === 'active' ? 'suspended' : 'active' },
                                  token,
                                });
                                showToast(
                                  s.status === 'active'
                                    ? "O'quvchi hisobi bloklandi."
                                    : "O'quvchi hisobi faollashtirildi.",
                                  'info',
                                );
                                await refreshDashboard();
                              } catch (err) {
                                showToast((err as Error).message, 'error');
                              }
                            }}
                            className={`inline-flex items-center gap-1 cursor-pointer ${
                              s.status === 'active'
                                ? 'text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300'
                                : 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300'
                            }`}
                          >
                            <UserX className="w-3.5 h-3.5" />
                            {s.status === 'active' ? 'Hisobni bloklash' : 'Hisobni faollashtirish'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(`/api/students/${s.id}`, { method: 'DELETE', token });
                                showToast("O'quvchi o'chirildi.", 'info');
                                await refreshDashboard();
                                await refreshPublicOverview();
                              } catch (err) {
                                showToast((err as Error).message, 'error');
                              }
                            }}
                            className="text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:text-rose-300 cursor-pointer"
                          >
                            {t('btn.delete')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'parents' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                {t('dash.parents')}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Faqat ruxsat berilgan ustozlar bu telefon raqamlarini ko'rishi mumkin.
              </p>
            </div>
            {students.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPStudentId(students[0]?.id || '');
                  setPFullName('');
                  setPRelation('Otasi');
                  setPPhone('+998 ');
                  setPNotes('');
                  setParentModal(true);
                }}
                className={primaryBtnCls}
              >
                <Plus className="w-4 h-4" />
                {t('btn.add')}
              </button>
            )}
          </div>

          {parents.length === 0 ? (
            <EmptyState
              title={t('common.noData')}
              description="O'quvchi uchun ota-ona telefon raqamini kiriting."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {parents.map((p) => {
                const stu = students.find((s) => s.id === p.studentId);
                return (
                  <div key={p.id} className="glass-panel rounded-2xl p-5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{p.fullName}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {p.relationship} · O'quvchi: {stu?.fullName || '—'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/parents/${p.id}`, { method: 'DELETE', token });
                          await refreshDashboard();
                        }}
                        className={dangerBtnCls}
                        aria-label="O'chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="font-mono text-sm text-emerald-700 dark:text-emerald-300">{p.phone}</div>
                    {p.notes && <div className="text-xs text-slate-500 dark:text-slate-400">{p.notes}</div>}
                    {p.lastContactedAt && (
                      <div className="text-xs text-emerald-600 dark:text-emerald-400 font-mono">
                        So'nggi bog'lanish: {formatUzDateTime(p.lastContactedAt)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'courses' && <CoursesSection canManage />}

      {section === 'groups' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.groups')}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Kurs, ustoz va o'quvchilarni yagona guruhga biriktirish.
              </p>
            </div>
            {courses.length > 0 && teachers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingGroup(null);
                  setGName('');
                  setGCourseId(courses[0]?.id || '');
                  setGTeacherId(teachers[0]?.id || '');
                  setGRoom('101-xona');
                  setGStudentIds([]);
                  setGroupModal(true);
                }}
                className={primaryBtnCls}
              >
                <Plus className="w-4 h-4" />
                {t('btn.add')}
              </button>
            )}
          </div>

          {groups.length === 0 ? (
            <EmptyState
              title={t('common.noData')}
              description="Guruh yaratish uchun avval kamida bitta kurs va bitta ustoz bo'lishi kerak."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {groups.map((g) => {
                const crs = courses.find((c) => c.id === g.courseId);
                const tch = teachers.find((t) => t.id === g.teacherId);
                return (
                  <div key={g.id} className="glass-panel rounded-2xl p-6 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">{g.name}</h3>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{crs?.name || '—'}</div>
                      </div>
                      <span className="font-mono text-xs text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {g.studentIds.length} o'quvchi
                      </span>
                    </div>
                    <div className="text-sm text-slate-600 dark:text-slate-300">Ustoz: {tch?.fullName || '—'}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Xona: {g.room}</div>
                    <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/70 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroup(g);
                          setGName(g.name);
                          setGCourseId(g.courseId);
                          setGTeacherId(g.teacherId);
                          setGRoom(g.room);
                          setGStudentIds(g.studentIds);
                          setGroupModal(true);
                        }}
                        className={`${secondaryBtnCls} flex-1 py-2 text-xs`}
                      >
                        Tahrirlash / O'quvchilar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/groups/${g.id}`, { method: 'DELETE', token });
                          showToast("Guruh o'chirildi.", 'info');
                          await refreshDashboard();
                          await refreshPublicOverview();
                        }}
                        className={dangerBtnCls}
                        aria-label="O'chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'schedules' && <SchedulesSection canManage />}
      {section === 'attendance' && <AttendanceSection canManage />}
      {section === 'payments' && <PaymentsSection canManage />}
      {section === 'notifications' && <NotificationsSection canSend />}

      {section === 'connection-codes' && <ConnectionCodesSection isAdmin />}

      {section === 'access-codes' && (
        <div className="space-y-8">
          <div>
            <div className="flex items-center gap-2.5 text-amber-400 mb-1">
              <ShieldCheck className="w-5 h-5" />
              <span className="text-xs font-medium uppercase tracking-wider">Yagona kirish tizimi</span>
            </div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Kirish kodlari</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Barcha 6 xonali kirish kodlari xavfsiz shifrlangan holda saqlanadi. Ro'yxatda ochiq
              kodlar ko'rsatilmaydi — kerak bo'lsa yangi kod yarating.
            </p>
          </div>

          {/* Centralized metadata table */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5 p-1 rounded-xl glass-panel border border-slate-200/80 dark:border-slate-800/80">
                {(
                  [
                    ['all', 'Barchasi'],
                    ['admin', 'Administrator'],
                    ['super_teacher', 'Kursning katta ustozi'],
                    ['teacher', 'Ustoz'],
                    ['student', "O'quvchi"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCodeRoleFilter(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      codeRoleFilter === key
                        ? 'primary-gradient text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={codeSearch}
                  onChange={(e) => setCodeSearch(e.target.value)}
                  placeholder="Ism yoki ID bo'yicha qidirish..."
                  className={`${inputCls} ps-9`}
                />
              </div>
            </div>

            {filteredAccessCodes.length === 0 ? (
              <EmptyState
                title={t('common.noData')}
                description="Tanlangan filtr bo'yicha kirish hisoblari topilmadi."
              />
            ) : (
              <div className="glass-panel rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-start">
                    <thead className="border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 bg-slate-900/[0.03] dark:bg-white/[0.02]">
                      <tr>
                        <th className="px-5 py-3.5 font-medium">Foydalanuvchi</th>
                        <th className="px-5 py-3.5 font-medium">Rol</th>
                        <th className="px-5 py-3.5 font-medium">Identifikator</th>
                        <th className="px-5 py-3.5 font-medium">Holat</th>
                        <th className="px-5 py-3.5 font-medium">Yaratilgan sana</th>
                        <th className="px-5 py-3.5 font-medium">So'nggi kirish</th>
                        <th className="px-5 py-3.5 font-medium text-end">Amal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                      {filteredAccessCodes.map((entry) => (
                        <tr key={`${entry.role}-${entry.id}`} className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.02]">
                          <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">{entry.fullName}</td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border whitespace-nowrap ${roleBadgeClass(
                                entry.role,
                              )}`}
                            >
                              {roleLabelUz(entry.role)}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 font-mono text-xs text-emerald-700 dark:text-emerald-300">
                            {entry.identifier}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`text-xs font-medium ${
                                entry.status === 'active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {entry.status === 'active' ? 'Faol' : 'Bloklangan'}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {formatUzDate(entry.createdAt)}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {entry.lastLoginAt ? formatUzDateTime(entry.lastLoginAt) : '—'}
                          </td>
                          <td className="px-5 py-3.5 text-end whitespace-nowrap text-xs">
                            {entry.role === 'admin' ? (
                              <span className="text-slate-500 dark:text-slate-400">Quyida yangilang</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTarget({
                                    type: entry.role === 'student' ? 'student' : 'teacher',
                                    id: entry.id,
                                    name: entry.fullName,
                                    roleLabel: roleLabelUz(entry.role),
                                  });
                                  setResetUseAuto(true);
                                  setResetCustomCode('');
                                  setResetError('');
                                }}
                                className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-700 dark:text-amber-300 cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Kod yangilash
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Admin own 6-digit access code rotation */}
          <div className="max-w-2xl space-y-4 pt-2">
            <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Administrator 6 xonali kirish kodini yangilash
            </h3>
            {user?.id === 'env_admin' ? (
              <div className="glass-panel rounded-2xl p-6 space-y-3 border border-amber-500/30">
                <div className="flex items-start gap-3 text-amber-900 dark:text-amber-200">
                  <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
                  <div className="space-y-1.5 text-sm leading-relaxed">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Kirish kodi server muhiti orqali boshqarilmoqda
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">
                      Administrator 6 xonali kodi{' '}
                      <span className="font-mono text-amber-700 dark:text-amber-300">ADMIN_ACCESS_CODE</span> muhit
                      o'zgaruvchisida o'rnatilgan. Uni yangilash uchun{' '}
                      <span className="font-medium text-slate-900 dark:text-white">Settings → Secrets</span> bo'limidan
                      qiymatni o'zgartiring.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleAdminCodeChange}
                className="glass-panel rounded-2xl p-6 sm:p-7 space-y-5"
              >
                {adminSecError && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
                    {adminSecError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="To'liq ism va familiya" required>
                    <input
                      type="text"
                      value={adminFullName}
                      onChange={(e) => setAdminFullName(e.target.value)}
                      placeholder="Bosh Administrator"
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Identifikator" required>
                    <input
                      type="text"
                      autoComplete="username"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="admin"
                      className={`${inputCls} font-mono`}
                    />
                  </Field>
                </div>

                <div className="border-t border-slate-200/80 dark:border-slate-800/80 pt-5 space-y-5">
                  <div className="space-y-2 text-center">
                    <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Joriy 6 xonali kirish kodi
                    </div>
                    <SixDigitCodeInput
                      value={adminCurrentCode}
                      onChange={setAdminCurrentCode}
                      disabled={adminSecSaving}
                      idPrefix="admin-current-code"
                    />
                  </div>

                  <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800/60">
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setAdminUseAutoCode(false)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          !adminUseAutoCode
                            ? 'theme-nav-active border font-semibold'
                            : 'border-slate-300/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        O'zim kiritaman
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAdminUseAutoCode(true);
                          setAdminNewCode('');
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          adminUseAutoCode
                            ? 'theme-nav-active border font-semibold'
                            : 'border-slate-300/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Avtomatik yaratish
                      </button>
                    </div>

                    {!adminUseAutoCode && (
                      <div className="space-y-2 text-center pt-1">
                        <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                          Yangi 6 xonali kirish kodi
                        </div>
                        <SixDigitCodeInput
                          value={adminNewCode}
                          onChange={setAdminNewCode}
                          disabled={adminSecSaving}
                          idPrefix="admin-new-code"
                        />
                      </div>
                    )}
                    {adminUseAutoCode && (
                      <p className="text-xs text-center text-emerald-700 dark:text-emerald-300/90">
                        Tizim takrorlanmaydigan 6 xonali tasodifiy kod yaratadi va uni bir marta ko'rsatadi.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={adminSecSaving} className={primaryBtnCls}>
                    <KeyRound className="w-4 h-4" />
                    {adminSecSaving ? t('common.loading') : 'Kod yangilash'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {section === 'logs' && (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.logs')}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Tizimdagi muhim ma'muriy va foydalanuvchi amallarining xavfsiz qaydlari.
            </p>
          </div>
          {logs.length === 0 ? (
            <EmptyState
              title={t('common.noData')}
              description="Tizimdagi barcha muhim amallar avtomatik shu yerda yoziladi."
            />
          ) : (
            <div className="glass-panel rounded-2xl divide-y divide-slate-200/70 dark:divide-slate-800/60">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <div className="text-slate-900 dark:text-white">
                      <span className="font-medium">{log.actorName}</span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">({log.actorRole})</span> — {log.details}
                    </div>
                  </div>
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                    {formatUzDateTime(log.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Reset 6-digit Access Code Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => {
          setResetTarget(null);
          setResetCustomCode('');
          setResetUseAuto(true);
          setResetError('');
        }}
        title={`Kod yangilash: ${resetTarget?.name || ''}`}
      >
        <form onSubmit={handleResetAccessCode} className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Yangi 6 xonali kod shifrlangan holda saqlanadi. Eski kod va avvalgi sessiyalar
              avtomatik bekor qilinadi.
            </span>
          </div>
          {resetError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {resetError}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setResetUseAuto(true);
                setResetCustomCode('');
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                resetUseAuto
                  ? 'theme-nav-active border font-semibold'
                  : 'border-slate-300/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Avtomatik yaratish
            </button>
            <button
              type="button"
              onClick={() => setResetUseAuto(false)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                !resetUseAuto
                  ? 'theme-nav-active border font-semibold'
                  : 'border-slate-300/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              O'zim kiritaman
            </button>
          </div>
          {!resetUseAuto ? (
            <div className="space-y-2 text-center">
              <div className="text-xs text-slate-500 dark:text-slate-400">Olti xonali kodni kiriting</div>
              <SixDigitCodeInput
                value={resetCustomCode}
                onChange={setResetCustomCode}
                disabled={resetSaving}
                idPrefix="admin-reset-target"
                autoFocus
              />
            </div>
          ) : (
            <p className="text-xs text-center text-emerald-700 dark:text-emerald-300/90">
              Tizim noyob 6 xonali kod yaratadi va uni bir marta ekranda ko'rsatadi.
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setResetTarget(null);
                setResetCustomCode('');
                setResetUseAuto(true);
                setResetError('');
              }}
              disabled={resetSaving}
              className={secondaryBtnCls}
            >
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={resetSaving} className={primaryBtnCls}>
              <RefreshCw className="w-4 h-4" />
              {resetSaving ? t('common.loading') : 'Kod yangilash'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Student Modal */}
      <Modal
        open={studentModal}
        onClose={() => setStudentModal(false)}
        title="Yangi o'quvchi qo'shish"
      >
        <form onSubmit={saveStudent} className="space-y-4">
          {studentError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {studentError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Ism" required>
              <input
                type="text"
                value={sFirstName}
                onChange={(e) => setSFirstName(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Familiya" required>
              <input
                type="text"
                value={sLastName}
                onChange={(e) => setSLastName(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Tug'ilgan yil">
              <input
                type="number"
                value={sYear}
                onChange={(e) => setSYear(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Oy">
              <select
                value={sMonth}
                onChange={(e) => setSMonth(e.target.value)}
                className={selectCls}
              >
                {UZ_MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Kun">
              <input
                type="number"
                value={sDay}
                onChange={(e) => setSDay(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
          <Field label="Telefon" required>
            <input
              type="tel"
              value={sPhone}
              onChange={(e) => setSPhone(formatUzPhoneInput(e.target.value))}
              className={`${inputCls} font-mono`}
            />
          </Field>
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-900/[0.04] dark:bg-[#050D0B]/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Kirish kodi (6 xonali)</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSUseAutoCode(true);
                    setSCustomCode('');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs border cursor-pointer ${
                    sUseAutoCode
                      ? 'theme-nav-active border font-semibold'
                      : 'border-slate-300/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Avtomatik
                </button>
                <button
                  type="button"
                  onClick={() => setSUseAutoCode(false)}
                  className={`px-2.5 py-1 rounded-lg text-xs border cursor-pointer ${
                    !sUseAutoCode
                      ? 'theme-nav-active border font-semibold'
                      : 'border-slate-300/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Qo'lda kiritish
                </button>
              </div>
            </div>
            {sUseAutoCode ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-300/90">
                Saqlashdan so'ng o'quvchi uchun noyob 6 xonali kirish kodi yaratilib bir marta ko'rsatiladi.
              </p>
            ) : (
              <SixDigitCodeInput
                value={sCustomCode}
                onChange={setSCustomCode}
                disabled={studentSaving}
                idPrefix="admin-new-student-code"
              />
            )}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStudentModal(false)}
              disabled={studentSaving}
              className={secondaryBtnCls}
            >
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={studentSaving} className={primaryBtnCls}>
              {studentSaving ? t('common.loading') : t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Parent Contact Modal */}
      <Modal
        open={parentModal}
        onClose={() => setParentModal(false)}
        title="Ota-ona kontaktini saqlash"
      >
        <form onSubmit={saveParent} className="space-y-4">
          <Field label="O'quvchi" required>
            <select
              value={pStudentId}
              onChange={(e) => setPStudentId(e.target.value)}
              className={selectCls}
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.studentCode})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="F.I.Sh" required>
              <input
                type="text"
                value={pFullName}
                onChange={(e) => setPFullName(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Qarindoshligi">
              <select
                value={pRelation}
                onChange={(e) => setPRelation(e.target.value)}
                className={selectCls}
              >
                <option value="Otasi">Otasi</option>
                <option value="Onasi">Onasi</option>
                <option value="Vasiysi">Vasiysi</option>
              </select>
            </Field>
          </div>
          <Field label="Telefon raqami" required>
            <input
              type="tel"
              value={pPhone}
              onChange={(e) => setPPhone(formatUzPhoneInput(e.target.value))}
              className={`${inputCls} font-mono`}
            />
          </Field>
          <Field label="Izoh">
            <input
              type="text"
              value={pNotes}
              onChange={(e) => setPNotes(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setParentModal(false)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" className={primaryBtnCls}>
              {t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Group Modal */}
      <Modal
        open={groupModal}
        onClose={() => setGroupModal(false)}
        title={editingGroup ? 'Guruhni tahrirlash' : 'Yangi guruh yaratish'}
      >
        <form onSubmit={saveGroup} className="space-y-4">
          <Field label="Guruh nomi" required>
            <input
              type="text"
              value={gName}
              onChange={(e) => setGName(e.target.value)}
              placeholder="AI-101"
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Kurs" required>
              <select
                value={gCourseId}
                onChange={(e) => setGCourseId(e.target.value)}
                className={selectCls}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ustoz" required>
              <select
                value={gTeacherId}
                onChange={(e) => setGTeacherId(e.target.value)}
                className={selectCls}
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Xona">
            <input
              type="text"
              value={gRoom}
              onChange={(e) => setGRoom(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Guruhga biriktiriladigan o'quvchilar">
            <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-900/[0.04] dark:bg-[#050D0B] p-3 space-y-2">
              {students.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400">Hozircha o'quvchilar yo'q.</div>
              ) : (
                students.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={gStudentIds.includes(s.id)}
                      onChange={(e) =>
                        setGStudentIds((prev) =>
                          e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id),
                        )
                      }
                      className="w-4 h-4 rounded accent-emerald-500"
                    />
                    <span>
                      {s.fullName}{' '}
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{s.studentCode}</span>
                    </span>
                  </label>
                ))
              )}
            </div>
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setGroupModal(false)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" className={primaryBtnCls}>
              {t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>
      <AccessCodeRevealModal
        open={Boolean(revealed)}
        onClose={() => setRevealed(null)}
        title={revealed?.title || 'Kirish kodi'}
        accountName={revealed?.accountName || ''}
        roleLabel={revealed?.roleLabel || ''}
        accessCode={revealed?.code || ''}
        note={revealed?.note}
      />
    </DashboardShell>
  );
}
