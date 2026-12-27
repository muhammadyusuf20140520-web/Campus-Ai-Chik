import React, { useMemo, useState } from 'react';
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
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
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
import { useI18n } from '../i18n/index.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  UZ_MONTHS,
  formatMoney,
  formatUzDateTime,
  formatUzPhoneInput,
} from '../lib/format.ts';
import type { GroupRecord, PublicTeacher, TeacherPermissions } from '../shared/types.ts';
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
  const { snapshot, token, refreshDashboard, refreshPublicOverview, showToast, unreadCount } =
    useApp();
  const { t } = useI18n();
  const [section, setSection] = useState('overview');

  const teachers = snapshot?.teachers || [];
  const students = snapshot?.students || [];
  const parents = snapshot?.parents || [];
  const courses = snapshot?.courses || [];
  const groups = snapshot?.groups || [];
  const payments = snapshot?.payments || [];
  const logs = snapshot?.activity_logs || [];
  const attendance = snapshot?.attendance || [];

  const navItems: SidebarNavItem[] = [
    { key: 'overview', label: t('dash.overview'), icon: LayoutDashboard },
    { key: 'teachers', label: t('dash.teachers'), icon: UserCheck, badge: teachers.length },
    { key: 'students', label: t('dash.students'), icon: GraduationCap, badge: students.length },
    { key: 'parents', label: t('dash.parents'), icon: Phone },
    { key: 'courses', label: t('dash.courses'), icon: BookOpen, badge: courses.length },
    { key: 'groups', label: t('dash.groups'), icon: Layers, badge: groups.length },
    { key: 'schedules', label: t('dash.schedules'), icon: Calendar },
    { key: 'attendance', label: t('dash.attendance'), icon: Users },
    { key: 'payments', label: t('dash.payments'), icon: CreditCard },
    { key: 'notifications', label: t('dash.notifications'), icon: Bell, badge: unreadCount },
    { key: 'logs', label: t('dash.logs'), icon: Activity },
  ];

  // Teacher modal state
  const [teacherModal, setTeacherModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<PublicTeacher | null>(null);
  const [tFullName, setTFullName] = useState('');
  const [tUsername, setTUsername] = useState('');
  const [tPhone, setTPhone] = useState('+998 ');
  const [tSpecialty, setTSpecialty] = useState('');
  const [tPassword, setTPassword] = useState('');
  const [tPerms, setTPerms] = useState<TeacherPermissions>({
    canViewParents: false,
    canManageCourses: false,
    canManageSchedules: true,
    canManagePayments: false,
  });

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<{ type: 'teacher' | 'student'; id: string; name: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Student modal
  const [studentModal, setStudentModal] = useState(false);
  const [sFirstName, setSFirstName] = useState('');
  const [sLastName, setSLastName] = useState('');
  const [sYear, setSYear] = useState('2008');
  const [sMonth, setSMonth] = useState('1');
  const [sDay, setSDay] = useState('1');
  const [sPhone, setSPhone] = useState('+998 ');
  const [sPassword, setSPassword] = useState('');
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

  // Handlers: Teacher
  const saveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTeacher) {
        await apiRequest(`/api/teachers/${editingTeacher.id}`, {
          method: 'PATCH',
          body: { fullName: tFullName, phone: tPhone, specialty: tSpecialty, permissions: tPerms },
          token,
        });
        showToast('Ustoz ma’lumotlari yangilandi.', 'success');
      } else {
        await apiRequest('/api/teachers', {
          method: 'POST',
          body: {
            fullName: tFullName,
            username: tUsername,
            phone: tPhone,
            specialty: tSpecialty,
            password: tPassword,
            permissions: tPerms,
          },
          token,
        });
        showToast('Yangi ustoz hisobi yaratildi.', 'success');
      }
      setTeacherModal(false);
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const toggleTeacherStatus = async (t: PublicTeacher) => {
    try {
      await apiRequest(`/api/teachers/${t.id}/status`, {
        method: 'PATCH',
        body: { status: t.status === 'active' ? 'suspended' : 'active' },
        token,
      });
      showToast(t.status === 'active' ? "Ustoz hisobi to'xtatildi." : 'Ustoz faollashtirildi.', 'info');
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      const endpoint =
        resetTarget.type === 'teacher'
          ? `/api/teachers/${resetTarget.id}/reset-password`
          : `/api/students/${resetTarget.id}/reset-password`;
      await apiRequest(endpoint, { method: 'POST', body: { password: newPassword }, token });
      setResetTarget(null);
      setNewPassword('');
      showToast(`${resetTarget.name} paroli yangilandi.`, 'success');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  // Handlers: Student
  const saveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/students', {
        method: 'POST',
        body: {
          firstName: sFirstName,
          lastName: sLastName,
          birthYear: Number(sYear),
          birthMonth: Number(sMonth),
          birthDay: Number(sDay),
          phone: sPhone,
          password: sPassword,
        },
        token,
      });
      setStudentModal(false);
      setSFirstName('');
      setSLastName('');
      setSPhone('+998 ');
      setSPassword('');
      showToast("O'quvchi qo'shildi.", 'success');
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      showToast((err as Error).message, 'error');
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
              <h3 className="font-display text-lg font-semibold text-white">
                Platforma ko'rsatkichlari
              </h3>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overviewChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                    <YAxis allowDecimals={false} stroke="#94A3B8" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#071210',
                        border: '1px solid rgba(148,163,184,0.2)',
                        borderRadius: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Bar dataKey="soni" fill="#14B8A6" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 glass-panel rounded-2xl p-6">
              <h3 className="font-display text-lg font-semibold text-white">Tezkor amallar</h3>
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setSection('teachers')}
                  className={`${secondaryBtnCls} w-full justify-start`}
                >
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  Ustoz qo'shish va ruxsatlarni sozlash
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
                  <Layers className="w-4 h-4 text-teal-400" />
                  Guruh yaratish va o'quvchi biriktirish
                </button>
                <button
                  type="button"
                  onClick={() => setSection('payments')}
                  className={`${secondaryBtnCls} w-full justify-start`}
                >
                  <CreditCard className="w-4 h-4 text-emerald-400" />
                  To'lovlarni boshqarish
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'teachers' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-white">{t('dash.teachers')}</h2>
              <p className="text-sm text-slate-400">
                Ustoz login va parollarini faqat administrator yaratadi va o'zgartiradi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingTeacher(null);
                setTFullName('');
                setTUsername('');
                setTPhone('+998 ');
                setTSpecialty('');
                setTPassword('');
                setTPerms({
                  canViewParents: false,
                  canManageCourses: false,
                  canManageSchedules: true,
                  canManagePayments: false,
                });
                setTeacherModal(true);
              }}
              className={primaryBtnCls}
            >
              <Plus className="w-4 h-4" />
              {t('btn.add')}
            </button>
          </div>

          {teachers.length === 0 ? (
            <EmptyState
              title={t('common.noData')}
              description="Birinchi ustoz hisobini yarating va unga login, parol hamda kerakli ruxsatlarni bering."
            />
          ) : (
            <div className="glass-panel rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-start">
                  <thead className="border-b border-slate-800/80 text-xs text-slate-400 bg-white/[0.02]">
                    <tr>
                      <th className="px-5 py-3.5 font-medium">{t('role.teacher')}</th>
                      <th className="px-5 py-3.5 font-medium">{t('auth.username')}</th>
                      <th className="px-5 py-3.5 font-medium">Yo'nalish</th>
                      <th className="px-5 py-3.5 font-medium">Ruxsatlar</th>
                      <th className="px-5 py-3.5 font-medium">Holat</th>
                      <th className="px-5 py-3.5 font-medium text-end">Amallar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {teachers.map((tr) => {
                      const permsList = [
                        tr.permissions.canManageSchedules ? t('dash.schedules') : null,
                        tr.permissions.canManageCourses ? t('dash.courses') : null,
                        tr.permissions.canViewParents ? t('dash.parents') : null,
                        tr.permissions.canManagePayments ? t('dash.payments') : null,
                      ]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <tr key={tr.id} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-4">
                            <div className="font-semibold text-white">{tr.fullName}</div>
                            <div className="text-xs text-slate-400 font-mono">{tr.phone || '—'}</div>
                          </td>
                          <td className="px-5 py-4 font-mono text-emerald-300">@{tr.username}</td>
                          <td className="px-5 py-4 text-slate-300">{tr.specialty}</td>
                          <td className="px-5 py-4 text-xs text-slate-300">
                            {permsList || 'Faqat darslar'}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`text-xs font-medium ${
                                tr.status === 'active' ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {tr.status === 'active' ? t('status.active') : t('status.suspended')}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-end whitespace-nowrap space-x-3 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTeacher(tr);
                                setTFullName(tr.fullName);
                                setTUsername(tr.username);
                                setTPhone(tr.phone || '+998 ');
                                setTSpecialty(tr.specialty);
                                setTPerms(tr.permissions);
                                setTeacherModal(true);
                              }}
                              className="text-emerald-400 hover:text-emerald-300 cursor-pointer"
                            >
                              {t('btn.edit')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget({ type: 'teacher', id: tr.id, name: tr.fullName });
                                setNewPassword('');
                              }}
                              className="text-amber-400 hover:text-amber-300 cursor-pointer"
                            >
                              {t('auth.password')}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleTeacherStatus(tr)}
                              className="text-amber-400 hover:text-amber-300 cursor-pointer"
                            >
                              {tr.status === 'active' ? t('status.suspended') : t('status.active')}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/teachers/${tr.id}`, { method: 'DELETE', token });
                                showToast("Ustoz o'chirildi.", 'info');
                                await refreshDashboard();
                                await refreshPublicOverview();
                              }}
                              className="text-rose-400 hover:text-rose-300 cursor-pointer"
                            >
                              {t('btn.delete')}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'students' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-white">{t('dash.students')}</h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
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
                onClick={() => setStudentModal(true)}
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
                  <thead className="border-b border-slate-800/80 text-xs text-slate-400 bg-white/[0.02]">
                    <tr>
                      <th className="px-5 py-3.5 font-medium">ID</th>
                      <th className="px-5 py-3.5 font-medium">{t('role.student')}</th>
                      <th className="px-5 py-3.5 font-medium">{t('auth.phone')}</th>
                      <th className="px-5 py-3.5 font-medium">Tug'ilgan sana</th>
                      <th className="px-5 py-3.5 font-medium">Holat</th>
                      <th className="px-5 py-3.5 font-medium text-end">Amallar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-3.5 font-mono text-emerald-300 tabular-nums">
                          {s.studentCode}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-white">{s.fullName}</td>
                        <td className="px-5 py-3.5 font-mono text-slate-300">{s.phone}</td>
                        <td className="px-5 py-3.5 font-mono text-slate-400 tabular-nums">
                          {s.birthDate}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`text-xs font-medium ${
                              s.status === 'active' ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {s.status === 'active' ? t('status.active') : t('status.suspended')}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-end whitespace-nowrap space-x-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget({ type: 'student', id: s.id, name: s.fullName });
                              setNewPassword('');
                            }}
                            className="text-amber-400 hover:text-amber-300 cursor-pointer"
                          >
                            {t('auth.password')}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/students/${s.id}/status`, {
                                method: 'PATCH',
                                body: { status: s.status === 'active' ? 'suspended' : 'active' },
                                token,
                              });
                              await refreshDashboard();
                            }}
                            className="text-amber-400 hover:text-amber-300 cursor-pointer"
                          >
                            {s.status === 'active' ? t('status.suspended') : t('status.active')}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/students/${s.id}`, { method: 'DELETE', token });
                              showToast("O'quvchi o'chirildi.", 'info');
                              await refreshDashboard();
                              await refreshPublicOverview();
                            }}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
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
              <h2 className="font-display text-2xl font-semibold text-white">
                {t('dash.parents')}
              </h2>
              <p className="text-sm text-slate-400">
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
                        <div className="font-semibold text-white">{p.fullName}</div>
                        <div className="text-xs text-slate-400">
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
                    <div className="font-mono text-sm text-emerald-300">{p.phone}</div>
                    {p.notes && <div className="text-xs text-slate-400">{p.notes}</div>}
                    {p.lastContactedAt && (
                      <div className="text-xs text-emerald-400 font-mono">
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
              <h2 className="font-display text-2xl font-semibold text-white">{t('dash.groups')}</h2>
              <p className="text-sm text-slate-400">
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
                        <h3 className="font-display text-xl font-semibold text-white">{g.name}</h3>
                        <div className="text-xs text-slate-400">{crs?.name || '—'}</div>
                      </div>
                      <span className="font-mono text-xs text-emerald-300 tabular-nums">
                        {g.studentIds.length} o'quvchi
                      </span>
                    </div>
                    <div className="text-sm text-slate-300">Ustoz: {tch?.fullName || '—'}</div>
                    <div className="text-xs text-slate-400">Xona: {g.room}</div>
                    <div className="pt-3 border-t border-slate-800/70 flex gap-2">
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

      {section === 'logs' && (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-white">{t('dash.logs')}</h2>
            <p className="text-sm text-slate-400">
              Tizimdagi muhim ma'muriy va foydalanuvchi amallarining xavfsiz qaydlari.
            </p>
          </div>
          {logs.length === 0 ? (
            <EmptyState
              title={t('common.noData')}
              description="Tizimdagi barcha muhim amallar avtomatik shu yerda yoziladi."
            />
          ) : (
            <div className="glass-panel rounded-2xl divide-y divide-slate-800/60">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <div className="text-white">
                      <span className="font-medium">{log.actorName}</span>{' '}
                      <span className="text-slate-400">({log.actorRole})</span> — {log.details}
                    </div>
                  </div>
                  <div className="font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                    {formatUzDateTime(log.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Teacher Modal */}
      <Modal
        open={teacherModal}
        onClose={() => setTeacherModal(false)}
        title={editingTeacher ? 'Ustoz ruxsatlarini tahrirlash' : 'Yangi ustoz yaratish'}
      >
        <form onSubmit={saveTeacher} className="space-y-4">
          <Field label="To'liq ism va familiya" required>
            <input
              type="text"
              value={tFullName}
              onChange={(e) => setTFullName(e.target.value)}
              className={inputCls}
            />
          </Field>
          {!editingTeacher && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Login (lotin harflar)" required>
                <input
                  type="text"
                  value={tUsername}
                  onChange={(e) => setTUsername(e.target.value)}
                  placeholder="ustoz_ali"
                  className={inputCls}
                />
              </Field>
              <Field label="Boshlang'ich parol" required>
                <input
                  type="password"
                  value={tPassword}
                  onChange={(e) => setTPassword(e.target.value)}
                  placeholder="Kamida 6 ta belgi"
                  className={inputCls}
                />
              </Field>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Telefon">
              <input
                type="tel"
                value={tPhone}
                onChange={(e) => setTPhone(formatUzPhoneInput(e.target.value))}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Mutaxassisligi">
              <input
                type="text"
                value={tSpecialty}
                onChange={(e) => setTSpecialty(e.target.value)}
                placeholder="Sun'iy intellekt / Robototexnika"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="pt-2 space-y-2.5">
            <div className="text-sm font-medium text-slate-200">Ruxsatlar</div>
            {(
              [
                ['canManageSchedules', 'Dars jadvalini yaratish va tahrirlash'],
                ['canManageCourses', 'Kurslarni yaratish va tahrirlash'],
                ['canViewParents', "Ota-ona telefon raqamlarini ko'rish va aloqa qaydi"],
                ['canManagePayments', "Oylik to'lovlarni belgilash va yangilash"],
              ] as [keyof TeacherPermissions, string][]
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-3 text-sm text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tPerms[key]}
                  onChange={(e) => setTPerms((p) => ({ ...p, [key]: e.target.checked }))}
                  className="w-4 h-4 rounded accent-emerald-500"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setTeacherModal(false)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" className={primaryBtnCls}>
              {t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Parolni yangilash: ${resetTarget?.name || ''}`}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Parol shifrlangan holda saqlanadi. Avvalgi sessiyalar xavfsizlik uchun avtomatik
              tugatiladi.
            </span>
          </div>
          <Field label="Yangi parol" required>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Kamida 6 ta belgi"
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setResetTarget(null)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" className={primaryBtnCls}>
              <KeyRound className="w-4 h-4" />
              {t('btn.save')}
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
          <Field label="Kirish paroli" required>
            <input
              type="password"
              value={sPassword}
              onChange={(e) => setSPassword(e.target.value)}
              placeholder="Kamida 6 ta belgi"
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setStudentModal(false)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" className={primaryBtnCls}>
              {t('btn.save')}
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
            <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-800 bg-[#050D0B] p-3 space-y-2">
              {students.length === 0 ? (
                <div className="text-xs text-slate-500">Hozircha o'quvchilar yo'q.</div>
              ) : (
                students.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center gap-3 text-sm text-slate-200 cursor-pointer"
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
                      <span className="font-mono text-xs text-slate-400">{s.studentCode}</span>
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
    </DashboardShell>
  );
}
