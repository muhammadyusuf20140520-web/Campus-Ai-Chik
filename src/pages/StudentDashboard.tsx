import { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Clock,
  CreditCard,
  LayoutDashboard,
  LineChart as LineChartIcon,
  User,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext.tsx';
import {
  computeNextLessonCountdown,
  formatMoney,
  formatUzDate,
  getAttendanceLabel,
  getCourseCategoryLabel,
  getPaymentStatusLabel,
} from '../lib/format.ts';
import { DashboardShell, type SidebarNavItem } from '../components/dashboard/DashboardShell.tsx';
import { NotificationsSection } from '../components/dashboard/SharedSections.tsx';
import { EmptyState, MetricBlock } from '../components/ui.tsx';

export function StudentDashboard() {
  const { snapshot, unreadCount } = useApp();
  const [section, setSection] = useState('overview');

  const profile = snapshot?.students[0] || null;
  const courses = snapshot?.courses || [];
  const groups = snapshot?.groups || [];
  const teachers = snapshot?.teachers || [];
  const schedules = snapshot?.schedules || [];
  const lessons = snapshot?.lessons || [];
  const homework = snapshot?.homework || [];
  const attendance = snapshot?.attendance || [];
  const analyses = snapshot?.lesson_analysis || [];
  const payments = snapshot?.payments || [];

  const navItems: SidebarNavItem[] = [
    { key: 'overview', label: "Umumiy ko'rinish", icon: LayoutDashboard },
    { key: 'profile', label: 'Mening profilim', icon: User },
    { key: 'courses', label: 'Mening kurslarim', icon: BookOpen },
    { key: 'schedule', label: 'Dars jadvali', icon: Calendar },
    { key: 'lessons', label: 'Darslar va vazifalar', icon: ClipboardCheck },
    { key: 'progress', label: 'Mening natijalarim', icon: LineChartIcon },
    { key: 'payments', label: "Oylik to'lov", icon: CreditCard },
    { key: 'notifications', label: 'Bildirishnomalar', icon: Bell, badge: unreadCount },
  ];

  const nextLesson = useMemo(() => computeNextLessonCountdown(schedules), [schedules]);

  const attRate =
    attendance.length > 0
      ? Math.round(
          ((attendance.filter((a) => a.status === 'present').length +
            attendance.filter((a) => a.status === 'late').length * 0.75) /
            attendance.length) *
            100,
        )
      : null;

  const avgProgress =
    analyses.length > 0
      ? Math.round(analyses.reduce((sum, a) => sum + a.learningProgress, 0) / analyses.length)
      : null;

  const totalDue = payments.reduce((sum, p) => sum + p.amountDue, 0);
  const totalPaid = payments.reduce((sum, p) => sum + p.amountPaid, 0);
  const outstanding = Math.max(0, totalDue - totalPaid);

  const progressChartData = analyses
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((item) => ({
      date: item.date.slice(5),
      "O'zlashtirish": item.learningProgress,
      'Uyga vazifa': item.homeworkCompletion,
      Test: item.testScore,
    }));

  return (
    <DashboardShell
      roleTitle="O'quvchi kabineti"
      items={navItems}
      activeKey={section}
      onSelect={setSection}
    >
      {section === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock
              label="Talaba ID"
              value={profile?.studentCode || '—'}
              hint={profile?.fullName}
            />
            <MetricBlock
              label="Davomat"
              value={attRate !== null ? `${attRate}%` : '—'}
              hint={`${attendance.length} ta dars qaydi`}
            />
            <MetricBlock
              label="O'zlashtirish"
              value={avgProgress !== null ? `${avgProgress}%` : '—'}
              hint={`${analyses.length} ta tahlil`}
            />
            <MetricBlock
              label="Qoldiq to'lov"
              value={formatMoney(outstanding)}
              hint={payments.length > 0 ? `${payments.length} ta oylik yozuv` : "Hali belgilanmagan"}
            />
          </div>

          {nextLesson && (
            <div className="glass-panel rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-blue-500/30">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-blue-400 font-medium">
                  <Clock className="w-4 h-4" />
                  Keyingi dars
                </div>
                <div className="font-display text-2xl font-semibold text-white">
                  {nextLesson.dayName} · {nextLesson.schedule.startTime}–{nextLesson.schedule.endTime}
                </div>
                <div className="text-sm text-slate-300">
                  Xona: {nextLesson.schedule.room}
                </div>
              </div>
              <div className="font-mono text-lg font-semibold text-violet-300 tabular-nums">
                {nextLesson.countdownText}
              </div>
            </div>
          )}

          {groups.length === 0 && (
            <EmptyState
              title="Siz hali guruhga biriktirilmagansiz"
              description="Administrator sizni mos kurs va guruhga biriktirishi bilan dars jadvali, darslar va ustoz ma'lumotlari avtomatik ko'rinadi."
            />
          )}
        </div>
      )}

      {section === 'profile' && (
        <div className="max-w-2xl space-y-6">
          <div className="glass-panel rounded-2xl p-7 space-y-5">
            <h2 className="font-display text-2xl font-semibold text-white">Mening profilim</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
              <div>
                <div className="text-xs text-slate-400">To'liq ism</div>
                <div className="mt-1 font-semibold text-white">{profile?.fullName || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">O'quvchi ID</div>
                <div className="mt-1 font-mono text-blue-300 font-semibold tabular-nums">
                  {profile?.studentCode || '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Telefon raqami</div>
                <div className="mt-1 font-mono text-white">{profile?.phone || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Tug'ilgan sana</div>
                <div className="mt-1 font-mono text-white">
                  {formatUzDate(profile?.birthDate)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Biriktirilgan kurslar</div>
                <div className="mt-1 text-slate-200">
                  {courses.map((c) => c.name).join(', ') || 'Hali biriktirilmagan'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Biriktirilgan ustoz</div>
                <div className="mt-1 text-slate-200">
                  {teachers.map((t) => t.fullName).join(', ') || 'Hali biriktirilmagan'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'courses' && (
        <div className="space-y-6">
          <h2 className="font-display text-2xl font-semibold text-white">Mening kurslarim</h2>
          {courses.length === 0 ? (
            <EmptyState
              title="Biriktirilgan kurslar yo'q"
              description="Administrator sizni kursga biriktirganda bu yerda dastur tafsilotlari ko'rinadi."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {courses.map((course) => {
                const teacher = teachers.find((t) => t.id === course.teacherId);
                return (
                  <div key={course.id} className="glass-panel rounded-2xl p-6 space-y-3">
                    <div className="text-xs text-slate-400">
                      {getCourseCategoryLabel(course.category)} · {course.durationMonths} oy
                    </div>
                    <h3 className="font-display text-xl font-semibold text-white">
                      {course.name}
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {course.description || "Amaliy mashg'ulotlarga asoslangan kurs."}
                    </p>
                    {teacher && (
                      <div className="text-sm text-blue-300">
                        Ustoz: {teacher.fullName} ({teacher.specialty})
                      </div>
                    )}
                    {course.objectives.length > 0 && (
                      <div className="pt-3 border-t border-slate-800/70">
                        <div className="text-xs font-medium text-slate-400 mb-2">
                          O'quv maqsadlari
                        </div>
                        <ul className="space-y-1 text-sm text-slate-300 list-disc list-inside">
                          {course.objectives.map((obj, idx) => (
                            <li key={idx}>{obj}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'schedule' && (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-white">Mening dars jadvalim</h2>
            <p className="text-sm text-slate-400">
              Ustoz jadvalni o'zgartirsa, bu sahifa avtomatik yangilanadi.
            </p>
          </div>
          {nextLesson && (
            <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-slate-300">
                Keyingi dars: <span className="text-white font-semibold">{nextLesson.dayName}</span>{' '}
                · <span className="font-mono">{nextLesson.schedule.startTime}</span>
              </div>
              <div className="font-mono text-sm font-semibold text-blue-400 tabular-nums">
                {nextLesson.countdownText}
              </div>
            </div>
          )}
          {schedules.length === 0 ? (
            <EmptyState
              title="Dars jadvali hali kiritilmagan"
              description="Ustozingiz jadvalni yaratishi bilan barcha kunlar va vaqtlar shu yerda ko'rinadi."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {schedules.map((sch) => {
                const tch = teachers.find((t) => t.id === sch.teacherId);
                const grp = groups.find((g) => g.id === sch.groupId);
                return (
                  <div key={sch.id} className="glass-panel rounded-2xl p-6 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-lg font-semibold text-white">
                        {grp?.name || 'Guruh'}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          sch.status === 'active' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {sch.status === 'active' ? 'Faol' : 'Bekor qilingan'}
                      </span>
                    </div>
                    <div className="text-sm text-blue-300">{sch.days.join(', ')}</div>
                    <div className="font-mono text-lg text-white tabular-nums">
                      {sch.startTime} – {sch.endTime}
                    </div>
                    <div className="text-xs text-slate-400">
                      Xona: {sch.room} · Ustoz: {tch?.fullName || '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'lessons' && (
        <div className="space-y-6">
          <h2 className="font-display text-2xl font-semibold text-white">Darslar va vazifalar</h2>
          {lessons.length === 0 && homework.length === 0 ? (
            <EmptyState
              title="Darslar hali qo'shilmagan"
              description="Yaqinlashayotgan va yakunlangan darslar, uyga vazifalar hamda ustoz e'lonlari shu yerda ko'rinadi."
            />
          ) : (
            <div className="space-y-4">
              {lessons.map((l) => (
                <div key={l.id} className="glass-panel rounded-2xl p-6 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="font-mono tabular-nums">
                      {formatUzDate(l.date)} · {l.startTime}–{l.endTime} · {l.locationInfo}
                    </span>
                    <span
                      className={
                        l.status === 'completed'
                          ? 'text-emerald-400'
                          : l.status === 'cancelled'
                            ? 'text-rose-400'
                            : 'text-sky-400'
                      }
                    >
                      {l.status === 'completed'
                        ? 'Yakunlangan'
                        : l.status === 'cancelled'
                          ? 'Bekor qilingan'
                          : 'Yaqinlashayotgan'}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-white">{l.title}</h3>
                  {l.topic && <div className="text-sm text-blue-300">Mavzu: {l.topic}</div>}
                  {l.description && <p className="text-sm text-slate-300">{l.description}</p>}
                  {l.homeworkText && (
                    <div className="rounded-xl bg-[#070D1D] border border-slate-800 p-3.5 text-sm">
                      <span className="text-xs font-medium text-violet-300 block">Uyga vazifa</span>
                      <span className="text-slate-200">{l.homeworkText}</span>
                    </div>
                  )}
                  {l.announcement && (
                    <div className="rounded-xl bg-[#070D1D] border border-slate-800 p-3.5 text-sm">
                      <span className="text-xs font-medium text-blue-300 block">Ustoz e'loni</span>
                      <span className="text-slate-200">{l.announcement}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'progress' && (
        <div className="space-y-6">
          <h2 className="font-display text-2xl font-semibold text-white">Mening natijalarim</h2>

          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-white">O'zlashtirish grafigi</h3>
            {progressChartData.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">
                Ustozingiz dars tahlili kiritganda rivojlanish grafigi shu yerda paydo bo'ladi.
              </p>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={progressChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="date" stroke="#94A3B8" fontSize={12} />
                    <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1224',
                        border: '1px solid rgba(148,163,184,0.2)',
                        borderRadius: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="O'zlashtirish" stroke="#3B82F6" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="Uyga vazifa" stroke="#8B5CF6" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="Test" stroke="#10B981" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {analyses.map((a) => (
            <div key={a.id} className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                {formatUzDate(a.date)} · O'zlashtirish: {a.learningProgress}% · Uyga vazifa:{' '}
                {a.homeworkCompletion}% · Test: {a.testScore}%
              </div>
              {a.comment && <p className="text-sm text-slate-200">{a.comment}</p>}
              {a.recommendation && (
                <p className="text-xs text-blue-300">Tavsiya: {a.recommendation}</p>
              )}
            </div>
          ))}

          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800/80">
              <h3 className="font-display text-lg font-semibold text-white">Davomat tarixi</h3>
            </div>
            {attendance.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Hali davomat yozuvlari yo'q.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/60">
                {attendance.map((att) => {
                  const meta = getAttendanceLabel(att.status);
                  return (
                    <div
                      key={att.id}
                      className="px-5 py-3 flex items-center justify-between text-sm"
                    >
                      <span className="font-mono text-slate-300 tabular-nums">
                        {formatUzDate(att.date)}
                      </span>
                      <span className={`font-medium ${meta.colorClass}`}>{meta.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'payments' && (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-white">Oylik to'lovlar</h2>
            <p className="text-sm text-slate-400">
              To'lov miqdori va holati faqat administrator yoki vakolatli ustoz tomonidan
              belgilanadi.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <MetricBlock label="Jami hisoblangan" value={formatMoney(totalDue)} />
            <MetricBlock label="To'langan" value={formatMoney(totalPaid)} />
            <MetricBlock label="Qoldiq balans" value={formatMoney(outstanding)} />
          </div>
          {payments.length === 0 ? (
            <EmptyState
              title="To'lov yozuvlari hali kiritilmagan"
              description="Oylik kurs to'lovlari belgilanishi bilan ular shu yerda ko'rinadi."
            />
          ) : (
            <div className="glass-panel rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-slate-800/80 text-xs text-slate-400 bg-white/[0.02]">
                    <tr>
                      <th className="px-5 py-3.5 font-medium">Oy</th>
                      <th className="px-5 py-3.5 font-medium text-right">Summa</th>
                      <th className="px-5 py-3.5 font-medium text-right">To'langan</th>
                      <th className="px-5 py-3.5 font-medium">Muddat</th>
                      <th className="px-5 py-3.5 font-medium">Holat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {payments.map((p) => {
                      const meta = getPaymentStatusLabel(p.status);
                      return (
                        <tr key={p.id}>
                          <td className="px-5 py-3.5 font-mono text-white tabular-nums">
                            {p.monthLabel}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-right text-slate-200 tabular-nums">
                            {formatMoney(p.amountDue)}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-right text-emerald-400 tabular-nums">
                            {formatMoney(p.amountPaid)}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-slate-400 tabular-nums">
                            {formatUzDate(p.dueDate)}
                          </td>
                          <td className={`px-5 py-3.5 font-medium ${meta.colorClass}`}>
                            {meta.label}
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

      {section === 'notifications' && <NotificationsSection canSend={false} />}
    </DashboardShell>
  );
}
