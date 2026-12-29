import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Calendar,
  ClipboardCheck,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  LineChart,
  Link2,
  Phone,
  Search,
  Send,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useI18n } from '../i18n/index.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatUzDate, formatUzDateTime } from '../lib/format.ts';
import type { PublicStudent, StudentAlert } from '../shared/types.ts';
import { ConnectionCodesSection } from '../components/ConnectionCodesSection.tsx';
import { TeacherManagementSection } from '../components/TeacherManagementSection.tsx';
import { DashboardShell, type SidebarNavItem } from '../components/dashboard/DashboardShell.tsx';
import {
  AnalysisSection,
  AttendanceSection,
  CoursesSection,
  LessonsSection,
  NotificationsSection,
  PaymentsSection,
  SchedulesSection,
} from '../components/dashboard/SharedSections.tsx';
import {
  EmptyState,
  Field,
  MetricBlock,
  Modal,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../components/ui.tsx';

export function TeacherDashboard() {
  const { snapshot, user, token, refreshDashboard, showToast, unreadCount } = useApp();
  const { t } = useI18n();
  const [section, setSection] = useState('overview');
  const [search, setSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<PublicStudent | null>(null);

  // Parent contact modal
  const [contactAlert, setContactAlert] = useState<StudentAlert | null>(null);
  const [contactMessage, setContactMessage] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  const perms = user?.permissions || {
    canViewParents: false,
    canManageCourses: false,
    canManageSchedules: true,
    canManagePayments: false,
  };

  const isSuperTeacher = user?.role === 'super_teacher';
  const students = snapshot?.students || [];
  const parents = snapshot?.parents || [];
  const teachers = snapshot?.teachers || [];
  const groups = snapshot?.groups || [];
  const lessons = snapshot?.lessons || [];
  const alerts = snapshot?.alerts || [];
  const schedules = snapshot?.schedules || [];
  const notifications = snapshot?.notifications || [];
  const connectionCodes = snapshot?.connection_codes || [];
  const connections = snapshot?.connections || [];

  const navItems: SidebarNavItem[] = [
    { key: 'overview', label: t('dash.overview'), icon: LayoutDashboard },
    ...(isSuperTeacher
      ? [{ key: 'teachers', label: 'Ustozlar boshqaruvi', icon: UserCheck, badge: teachers.length }]
      : []),
    { key: 'students', label: isSuperTeacher ? "O'quvchilar" : t('dash.myStudents'), icon: GraduationCap, badge: students.length },
    { key: 'connection-codes', label: 'Ulanish kodlari', icon: Link2, badge: connectionCodes.length },
    { key: 'courses', label: t('dash.courses'), icon: BookOpen },
    { key: 'schedules', label: t('dash.schedules'), icon: Calendar },
    { key: 'lessons', label: t('dash.lessons'), icon: ClipboardCheck },
    { key: 'attendance', label: t('dash.attendance'), icon: Users },
    { key: 'analysis', label: t('dash.analysis'), icon: LineChart },
    { key: 'parents', label: t('dash.parents'), icon: Phone, badge: alerts.length },
    { key: 'payments', label: t('dash.payments'), icon: CreditCard },
    { key: 'notifications', label: t('dash.notifications'), icon: Bell, badge: unreadCount },
  ];

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q),
    );
  }, [students, search]);

  const openParentContact = (alert: StudentAlert) => {
    setContactAlert(alert);
    setContactMessage(
      `Assalomu alaykum! AI PARK o'quv markazidan ustoz ${user?.fullName || ''}. Farzandingiz ${alert.studentName}ning darslardagi ishtiroki va o'zlashtirishi bo'yicha iliq hamkorlik qilishni istardik (${alert.reason}). Birgalikda qo'llab-quvvatlasak, natijalari yanada yaxshilanadi. Qulay vaqtingizda suhbatlashishimiz mumkin.`,
    );
    setFollowUpNote('');
  };

  const submitParentContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactAlert) return;
    setSavingContact(true);
    try {
      await apiRequest('/api/notifications', {
        method: 'POST',
        body: {
          type: 'parent_contact',
          studentId: contactAlert.studentId,
          title: `Ota-ona bilan bog'lanish: ${contactAlert.studentName}`,
          message: contactMessage.trim(),
          followUpNote: followUpNote.trim(),
        },
        token,
      });
      setContactAlert(null);
      showToast("Ota-ona bilan bog'lanish qaydi saqlandi.", 'success');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSavingContact(false);
    }
  };

  const parentContactLogs = notifications.filter((n) => n.type === 'parent_contact');

  return (
    <DashboardShell
      roleTitle={isSuperTeacher ? 'Kursning katta ustozi' : t('role.teacher')}
      items={navItems}
      activeKey={section}
      onSelect={setSection}
    >
      {section === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock label={t('dash.groups')} value={groups.length} />
            <MetricBlock label={t('dash.myStudents')} value={students.length} />
            <MetricBlock label={t('dash.schedules')} value={schedules.filter((s) => s.status === 'active').length} />
            <MetricBlock label={t('dash.lessons')} value={lessons.length} />
          </div>

          {alerts.length > 0 && (
            <div className="glass-panel rounded-2xl p-6 space-y-4 border-amber-500/30">
              <div className="flex items-center gap-2.5 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  E'tibor talab qiluvchi o'quvchilar ({alerts.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {alerts.map((alert) => (
                  <div
                    key={`${alert.studentId}-${alert.groupId}`}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {alert.studentName}{' '}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          · {alert.groupName}
                        </span>
                      </div>
                      <div className="text-xs text-amber-900 dark:text-amber-200/90 mt-0.5">{alert.reason}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSection('parents')}
                      className={`${secondaryBtnCls} py-1.5 text-xs`}
                    >
                      Ota-ona bilan bog'lanish
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-panel rounded-2xl p-6 space-y-3">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Tezkor amallar</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSection('attendance')}
                  className={secondaryBtnCls}
                >
                  Davomat olish
                </button>
                <button
                  type="button"
                  onClick={() => setSection('analysis')}
                  className={secondaryBtnCls}
                >
                  Dars tahlili kiritish
                </button>
                <button
                  type="button"
                  onClick={() => setSection('lessons')}
                  className={secondaryBtnCls}
                >
                  Dars va vazifa qo'shish
                </button>
                <button
                  type="button"
                  onClick={() => setSection('schedules')}
                  className={secondaryBtnCls}
                >
                  Jadvalni ko'rish
                </button>
                <button
                  type="button"
                  onClick={() => setSection('connection-codes')}
                  className={secondaryBtnCls}
                >
                  <Link2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  O'quvchi kodi yaratish
                </button>
                {isSuperTeacher && (
                  <button
                    type="button"
                    onClick={() => setSection('teachers')}
                    className={secondaryBtnCls}
                  >
                    <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Ustozlar boshqaruvi
                  </button>
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-6 space-y-2">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Berilgan ruxsatlar</h3>
              <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1.5 pt-1">
                <div>Dars jadvalini boshqarish: {perms.canManageSchedules ? 'Ha' : "Yo'q"}</div>
                <div>Kurslarni boshqarish: {perms.canManageCourses ? 'Ha' : "Yo'q"}</div>
                <div>Ota-onalar kontaktini ko'rish: {perms.canViewParents ? 'Ha' : "Yo'q"}</div>
                <div>To'lovlarni boshqarish: {perms.canManagePayments ? 'Ha' : "Yo'q"}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {isSuperTeacher && section === 'teachers' && <TeacherManagementSection isAdmin={false} />}

      {section === 'connection-codes' && (
        <ConnectionCodesSection isSuperTeacher={isSuperTeacher} />
      )}

      {section === 'students' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.myStudents')}</h2>
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setSection('connection-codes')}
                className={secondaryBtnCls}
              >
                <Link2 className="w-4 h-4" />
                Ulanish kodi
              </button>
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('common.search')}
                  className={`${inputCls} ps-9`}
                />
              </div>
            </div>
          </div>

          {filteredStudents.length === 0 ? (
            <EmptyState
              title={t('common.noData')}
              description="Ulanish kodini yarating va o'quvchiga yuboring yoki administrator sizning guruhingizga o'quvchilarni biriktirsin."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredStudents.map((s) => {
                const studentGroups = groups.filter((g) => g.studentIds.includes(s.id));
                const viaCode = connections.some((c) => c.studentId === s.id);
                const sourceLabel =
                  viaCode && studentGroups.length > 0
                    ? 'Kod + Guruh'
                    : viaCode
                      ? 'Kod orqali'
                      : 'Guruh';
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedStudent(s)}
                    className="text-start glass-panel glass-panel-hover rounded-2xl p-5 cursor-pointer space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-mono text-xs text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {s.studentCode}
                      </div>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md border bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                        {sourceLabel}
                      </span>
                    </div>
                    <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {s.fullName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">{s.phone}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      Guruh: {studentGroups.map((g) => g.name).join(', ') || 'Guruhsiz'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'courses' && <CoursesSection canManage={perms.canManageCourses} />}
      {section === 'schedules' && <SchedulesSection canManage={perms.canManageSchedules} />}
      {section === 'lessons' && <LessonsSection canManage />}
      {section === 'attendance' && <AttendanceSection canManage />}
      {section === 'analysis' && <AnalysisSection canManage />}
      {section === 'payments' && <PaymentsSection canManage={perms.canManagePayments} />}
      {section === 'notifications' && <NotificationsSection canSend={isSuperTeacher || groups.length > 0} />}

      {section === 'parents' && (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              {t('dash.parents')}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Hurmatli va konstruktiv tarzda ota-onalar bilan bog'lanish va qaydlarni saqlash.
            </p>
          </div>

          {!perms.canViewParents && (
            <div className="glass-panel rounded-2xl p-5 text-sm text-amber-900 dark:text-amber-200 border-amber-500/30">
              Ota-onalarning telefon raqamlarini ko'rish uchun administrator ruxsati talab qilinadi.
              Ruxsat berilishi bilan raqamlar shu yerda ko'rinadi.
            </div>
          )}

          {alerts.length === 0 ? (
            <EmptyState
              title="Hozircha ogohlantirishlar yo'q"
              description="Agar o'quvchi muntazam dars qoldirsa yoki o'zlashtirish ko'rsatkichi pasaysa, tizim bu yerda ogohlantirish chiqaradi."
            />
          ) : (
            <div className="space-y-4">
              {alerts.map((alert) => (
                <div
                  key={`${alert.studentId}-${alert.groupId}`}
                  className="glass-panel rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {alert.studentName}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">· {alert.groupName}</span>
                    </div>
                    <div className="text-sm text-amber-700 dark:text-amber-300">{alert.reason}</div>
                    {perms.canViewParents && (
                      <div className="text-xs text-slate-600 dark:text-slate-300 font-mono pt-1">
                        {alert.parent
                          ? `Ota-ona: ${alert.parent.fullName} (${alert.parent.relationship}) · ${alert.parent.phone}`
                          : "Ota-ona telefon raqami hali admin tomonidan kiritilmagan."}
                      </div>
                    )}
                  </div>
                  {perms.canViewParents && (
                    <button
                      type="button"
                      onClick={() => openParentContact(alert)}
                      className={primaryBtnCls}
                    >
                      <Phone className="w-4 h-4" />
                      Xabar tayyorlash
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {parentContactLogs.length > 0 && (
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Bog'lanish qaydlari tarixi
              </h3>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {parentContactLogs.map((log) => (
                  <div key={log.id} className="py-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-900 dark:text-white">{log.title}</span>
                      <span className="font-mono">{formatUzDateTime(log.createdAt)}</span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{log.message}</p>
                    {log.meta?.followUpNote && (
                      <div className="text-xs text-emerald-700 dark:text-emerald-300">
                        Kuzatuv izohi: {log.meta.followUpNote}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Student Profile Modal */}
      <Modal
        open={Boolean(selectedStudent)}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent?.fullName || "O'quvchi profili"}
        subtitle={selectedStudent?.studentCode}
      >
        {selectedStudent && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Telefon raqami</div>
                <div className="font-mono text-slate-900 dark:text-white mt-0.5">{selectedStudent.phone}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Tug'ilgan sana</div>
                <div className="font-mono text-slate-900 dark:text-white mt-0.5">
                  {formatUzDate(selectedStudent.birthDate)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Ro'yxatdan o'tgan</div>
                <div className="font-mono text-slate-600 dark:text-slate-300 mt-0.5">
                  {formatUzDate(selectedStudent.createdAt)}
                </div>
              </div>
            </div>
            {perms.canViewParents && (
              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
                <div className="text-xs text-slate-500 dark:text-slate-400">Ota-ona aloqa ma'lumoti</div>
                {(() => {
                  const p = parents.find((item) => item.studentId === selectedStudent.id);
                  return p ? (
                    <div className="mt-1 text-slate-700 dark:text-slate-200">
                      {p.fullName} ({p.relationship}) ·{' '}
                      <span className="font-mono text-emerald-700 dark:text-emerald-300">{p.phone}</span>
                    </div>
                  ) : (
                    <div className="mt-1 text-slate-500 dark:text-slate-400">Kiritilmagan</div>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Parent Contact Composer Modal */}
      <Modal
        open={Boolean(contactAlert)}
        onClose={() => setContactAlert(null)}
        title="Ota-ona uchun hurmatli bildirishnoma"
        subtitle={contactAlert ? `${contactAlert.studentName} · ${contactAlert.groupName}` : ''}
      >
        <form onSubmit={submitParentContact} className="space-y-4">
          {contactAlert?.parent && (
            <div className="rounded-xl bg-slate-900/[0.04] dark:bg-[#050D0B] border border-slate-200/80 dark:border-slate-800 p-3 text-sm">
              <span className="text-slate-500 dark:text-slate-400">Ruxsat etilgan telefon: </span>
              <span className="font-mono text-emerald-700 dark:text-emerald-300">{contactAlert.parent.phone}</span>
            </div>
          )}
          <Field label="Xabar matni (hurmatli va konstruktiv)" required>
            <textarea
              rows={4}
              value={contactMessage}
              onChange={(e) => setContactMessage(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Suhbat natijasi va keyingi reja (qayd)">
            <textarea
              rows={2}
              value={followUpNote}
              onChange={(e) => setFollowUpNote(e.target.value)}
              placeholder="Masalan: Ota-ona bilan bog'lanildi, keyingi darsdan vazifalar birga nazorat qilinadi."
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setContactAlert(null)}
              className={secondaryBtnCls}
            >
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={savingContact} className={primaryBtnCls}>
              <Send className="w-4 h-4" />
              {savingContact ? t('common.loading') : t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
