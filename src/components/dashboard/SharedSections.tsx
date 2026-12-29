import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Edit3,
  Plus,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useI18n } from '../../i18n/index.tsx';
import { apiRequest } from '../../lib/api.ts';
import {
  UZ_DAYS,
  formatMoney,
  formatUzDate,
  formatUzDateTime,
  getAttendanceLabel,
  getCourseCategoryLabel,
  getNotificationTypeLabel,
  getPaymentStatusLabel,
} from '../../lib/format.ts';
import type {
  AttendanceStatus,
  CourseRecord,
  DayOfWeek,
  PaymentRecord,
  PaymentStatus,
  ScheduleRecord,
} from '../../shared/types.ts';
import {
  EmptyState,
  Field,
  Modal,
  dangerBtnCls,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui.tsx';

// ==================== COURSES SECTION ====================

export function CoursesSection({ canManage }: { canManage: boolean }) {
  const { snapshot, token, refreshDashboard, refreshPublicOverview, showToast, user } = useApp();
  const { t } = useI18n();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CourseRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'ai' | 'robotics' | 'programming' | 'design' | 'other'>('ai');
  const [durationMonths, setDurationMonths] = useState('6');
  const [priceTotal, setPriceTotal] = useState('0');
  const [monthlyFee, setMonthlyFee] = useState('0');
  const [objectivesText, setObjectivesText] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [saving, setSaving] = useState(false);

  const courses = snapshot?.courses || [];
  const teachers = snapshot?.teachers || [];

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setCategory('ai');
    setDurationMonths('6');
    setPriceTotal('0');
    setMonthlyFee('0');
    setObjectivesText('');
    setTeacherId(user?.role === 'teacher' || user?.role === 'super_teacher' ? user.id : '');
    setModalOpen(true);
  };

  const openEdit = (course: CourseRecord) => {
    setEditing(course);
    setName(course.name);
    setDescription(course.description);
    setCategory(course.category);
    setDurationMonths(String(course.durationMonths));
    setPriceTotal(String(course.priceTotal));
    setMonthlyFee(String(course.monthlyFee));
    setObjectivesText(course.objectives.join('\n'));
    setTeacherId(course.teacherId || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) {
      showToast("Kurs nomi kamida 3 ta belgidan iborat bo'lsin.", 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category,
        durationMonths: Number(durationMonths) || 6,
        priceTotal: Number(priceTotal) || 0,
        monthlyFee: Number(monthlyFee) || 0,
        objectives: objectivesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        teacherId: teacherId || undefined,
      };
      if (editing) {
        await apiRequest(`/api/courses/${editing.id}`, { method: 'PATCH', body: payload, token });
        showToast('Kurs muvaffaqiyatli yangilandi.', 'success');
      } else {
        await apiRequest('/api/courses', { method: 'POST', body: payload, token });
        showToast('Yangi kurs yaratildi.', 'success');
      }
      setModalOpen(false);
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/courses/${id}`, { method: 'DELETE', token });
      showToast("Kurs o'chirildi.", 'info');
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.courses')}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Kurs narxlari, oylik to'lovlar va o'quv dasturlari boshqaruvi.
          </p>
        </div>
        {canManage && (
          <button type="button" onClick={openCreate} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            {t('btn.add')}
          </button>
        )}
      </div>

      {courses.length === 0 ? (
        <EmptyState
          title={t('common.noData')}
          description={
            canManage
              ? "Birinchi kursni qo'shing — u darhol barcha sahifalarda va guruh yaratishda ko'rinadi."
              : "Sizga hali kurs biriktirilmagan."
          }
          action={
            canManage ? (
              <button type="button" onClick={openCreate} className={primaryBtnCls}>
                <Plus className="w-4 h-4" />
                {t('btn.add')}
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {courses.map((c) => {
            const teacher = teachers.find((t) => t.id === c.teacherId);
            return (
              <div key={c.id} className="glass-panel rounded-2xl p-6 flex flex-col">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {getCourseCategoryLabel(c.category)} · {c.durationMonths} oy
                </div>
                <h3 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-white">{c.name}</h3>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 flex-1 leading-relaxed">
                  {c.description || 'Tavsif kiritilmagan.'}
                </p>
                {teacher && (
                  <div className="mt-3 text-xs text-slate-600 dark:text-slate-300">Ustoz: {teacher.fullName}</div>
                )}
                <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('common.monthlyFee')}</span>
                    <span className="font-mono text-slate-900 dark:text-white tabular-nums">
                      {formatMoney(c.monthlyFee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('common.totalPrice')}</span>
                    <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      {formatMoney(c.priceTotal)}
                    </span>
                  </div>
                </div>
                {canManage && (
                  <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800/60 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className={`${secondaryBtnCls} flex-1 py-2 text-xs`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {t('btn.edit')}
                    </button>
                    {user?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        className={dangerBtnCls}
                        aria-label="O'chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Kursni tahrirlash' : 'Yangi kurs yaratish'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Kurs nomi" required>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Masalan: Python va Sun'iy Intellekt"
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Yo'nalish">
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as 'ai' | 'robotics' | 'programming' | 'design' | 'other')
                }
                className={selectCls}
              >
                <option value="ai">Sun'iy intellekt</option>
                <option value="robotics">Robototexnika</option>
                <option value="programming">Dasturlash</option>
                <option value="design">Dizayn va 3D</option>
                <option value="other">Boshqa</option>
              </select>
            </Field>
            <Field label="Davomiyligi (oy)">
              <input
                type="number"
                min={1}
                max={36}
                value={durationMonths}
                onChange={(e) => setDurationMonths(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Oylik to'lov (so'm)">
              <input
                type="number"
                min={0}
                value={monthlyFee}
                onChange={(e) => setMonthlyFee(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Kurs umumiy narxi (so'm)">
              <input
                type="number"
                min={0}
                value={priceTotal}
                onChange={(e) => setPriceTotal(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>
          {(user?.role === 'admin' || user?.role === 'super_teacher') && (
            <Field label="Mas'ul ustoz">
              <select
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
                className={selectCls}
              >
                <option value="">Tanlanmagan</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Kurs tavsifi">
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Kurs mazmuni va natijalari haqida..."
              className={inputCls}
            />
          </Field>
          <Field label="O'quv maqsadlari (har bir qatorda bittadan)">
            <textarea
              rows={3}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              placeholder="Python asoslarini mukammal o'rganish&#10;Amaliy AI model yaratish"
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={saving} className={primaryBtnCls}>
              {saving ? t('common.loading') : t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==================== SCHEDULES SECTION ====================

export function SchedulesSection({ canManage }: { canManage: boolean }) {
  const { snapshot, token, refreshDashboard, showToast } = useApp();
  const { t } = useI18n();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRecord | null>(null);
  const [groupId, setGroupId] = useState('');
  const [days, setDays] = useState<DayOfWeek[]>(['Dushanba', 'Chorshanba', 'Juma']);
  const [startTime, setStartTime] = useState('15:00');
  const [endTime, setEndTime] = useState('17:00');
  const [room, setRoom] = useState('101-xona');
  const [format, setFormat] = useState<'offline' | 'online' | 'hybrid'>('offline');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const schedules = snapshot?.schedules || [];
  const groups = snapshot?.groups || [];
  const courses = snapshot?.courses || [];
  const teachers = snapshot?.teachers || [];

  const toggleDay = (day: DayOfWeek) => {
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const openCreate = () => {
    setEditing(null);
    setGroupId(groups[0]?.id || '');
    setDays(['Dushanba', 'Chorshanba', 'Juma']);
    setStartTime('15:00');
    setEndTime('17:00');
    setRoom(groups[0]?.room || '101-xona');
    setFormat('offline');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (sch: ScheduleRecord) => {
    setEditing(sch);
    setGroupId(sch.groupId);
    setDays(sch.days);
    setStartTime(sch.startTime);
    setEndTime(sch.endTime);
    setRoom(sch.room);
    setFormat(sch.format);
    setNotes(sch.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing && !groupId) {
      showToast('Guruhni tanlang.', 'error');
      return;
    }
    if (days.length === 0) {
      showToast('Kamida bitta dars kunini tanlang.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = { groupId, days, startTime, endTime, room, format, notes };
      if (editing) {
        await apiRequest(`/api/schedules/${editing.id}`, { method: 'PATCH', body: payload, token });
        showToast("Jadval yangilandi va o'quvchilarga xabar yuborildi.", 'success');
      } else {
        await apiRequest('/api/schedules', { method: 'POST', body: payload, token });
        showToast("Yangi jadval yaratildi va o'quvchilarga xabar yuborildi.", 'success');
      }
      setModalOpen(false);
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (sch: ScheduleRecord) => {
    try {
      await apiRequest(`/api/schedules/${sch.id}`, {
        method: 'PATCH',
        body: { status: sch.status === 'active' ? 'cancelled' : 'active' },
        token,
      });
      showToast(
        sch.status === 'active' ? 'Dars jadvali bekor qilindi.' : 'Dars jadvali tiklandi.',
        'info',
      );
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.schedules')}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Jadvalga kiritilgan har qanday o'zgarish o'quvchilar kabinetida darhol ko'rinadi.
          </p>
        </div>
        {canManage && groups.length > 0 && (
          <button type="button" onClick={openCreate} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            {t('btn.add')}
          </button>
        )}
      </div>

      {schedules.length === 0 ? (
        <EmptyState
          title={t('common.noData')}
          description={
            canManage && groups.length === 0
              ? "Jadval yaratish uchun avval guruh tuzilgan bo'lishi kerak."
              : "Yangi jadval yaratilganda dars kunlari, vaqti va xonasi shu yerda ko'rinadi."
          }
        />
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 bg-slate-900/[0.03] dark:bg-white/[0.02]">
                <tr>
                  <th className="px-5 py-3.5 font-medium">{t('dash.groups')}</th>
                  <th className="px-5 py-3.5 font-medium">Kunlar</th>
                  <th className="px-5 py-3.5 font-medium">Vaqt</th>
                  <th className="px-5 py-3.5 font-medium">Xona / Format</th>
                  <th className="px-5 py-3.5 font-medium">{t('role.teacher')}</th>
                  <th className="px-5 py-3.5 font-medium">Holat</th>
                  {canManage && <th className="px-5 py-3.5 font-medium text-end">Amallar</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {schedules.map((sch) => {
                  const grp = groups.find((g) => g.id === sch.groupId);
                  const crs = courses.find((c) => c.id === sch.courseId);
                  const tch = teachers.find((t) => t.id === sch.teacherId);
                  return (
                    <tr key={sch.id} className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.02]">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{grp?.name || '—'}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{crs?.name || '—'}</div>
                      </td>
                      <td className="px-5 py-4 text-slate-700 dark:text-slate-200">{sch.days.join(', ')}</td>
                      <td className="px-5 py-4 font-mono text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                        {sch.startTime} – {sch.endTime}
                        <div className="text-xs text-slate-500 dark:text-slate-400">{sch.durationMinutes} daqiqa</div>
                      </td>
                      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                        <div>{sch.room}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {sch.format === 'online'
                            ? 'Onlayn'
                            : sch.format === 'hybrid'
                              ? 'Gibrid'
                              : 'Oflayn'}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">{tch?.fullName || '—'}</td>
                      <td className="px-5 py-4">
                        <span
                          className={`text-xs font-medium ${
                            sch.status === 'active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {sch.status === 'active' ? t('status.active') : t('status.cancelled')}
                        </span>
                      </td>
                      {canManage && (
                        <td className="px-5 py-4 text-end whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => openEdit(sch)}
                            className="text-xs text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                          >
                            {t('btn.edit')}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleStatus(sch)}
                            className={`text-xs cursor-pointer ${
                              sch.status === 'active'
                                ? 'text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:text-rose-300'
                                : 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300'
                            }`}
                          >
                            {sch.status === 'active' ? t('status.cancelled') : t('status.active')}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Dars jadvalini tahrirlash' : 'Yangi dars jadvali'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <Field label="Guruh" required>
              <select
                value={groupId}
                onChange={(e) => {
                  setGroupId(e.target.value);
                  const found = groups.find((g) => g.id === e.target.value);
                  if (found) setRoom(found.room);
                }}
                className={selectCls}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Dars kunlari" required>
            <div className="flex flex-wrap gap-2 pt-1">
              {UZ_DAYS.map((d) => {
                const selected = days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDay(d)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'primary-gradient text-white shadow-sm border-emerald-400'
                        : 'bg-slate-900/[0.04] dark:bg-[#050D0B] text-slate-500 dark:text-slate-400 border-slate-300/80 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Boshlanish vaqti" required>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Tugash vaqti" required>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Xona yoki havola" required>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="204-xona / Zoom"
                className={inputCls}
              />
            </Field>
            <Field label="Format">
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'offline' | 'online' | 'hybrid')}
                className={selectCls}
              >
                <option value="offline">Oflayn</option>
                <option value="online">Onlayn</option>
                <option value="hybrid">Gibrid</option>
              </select>
            </Field>
          </div>
          <Field label="Qo'shimcha izoh">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Masalan: Noutbuk olib kelish tavsiya etiladi"
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={saving} className={primaryBtnCls}>
              {saving ? t('common.loading') : t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==================== LESSONS SECTION ====================

export function LessonsSection({ canManage }: { canManage: boolean }) {
  const { snapshot, token, refreshDashboard, showToast } = useApp();
  const { t } = useI18n();
  const [modalOpen, setModalOpen] = useState(false);
  const [groupId, setGroupId] = useState('');
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('15:00');
  const [endTime, setEndTime] = useState('17:00');
  const [locationInfo, setLocationInfo] = useState('');
  const [format, setFormat] = useState<'offline' | 'online' | 'hybrid'>('offline');
  const [description, setDescription] = useState('');
  const [homeworkText, setHomeworkText] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [saving, setSaving] = useState(false);

  const lessons = snapshot?.lessons || [];
  const groups = snapshot?.groups || [];
  const teachers = snapshot?.teachers || [];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupId || title.trim().length < 3) {
      showToast('Guruh va dars nomini kiriting.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/lessons', {
        method: 'POST',
        body: {
          groupId,
          title: title.trim(),
          topic: topic.trim(),
          date,
          startTime,
          endTime,
          locationInfo: locationInfo.trim(),
          format,
          description: description.trim(),
          homeworkText: homeworkText.trim(),
          announcement: announcement.trim(),
        },
        token,
      });
      setModalOpen(false);
      setTitle('');
      setTopic('');
      setDescription('');
      setHomeworkText('');
      setAnnouncement('');
      showToast('Dars saqlandi va guruhga bildirishnoma yuborildi.', 'success');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateLessonStatus = async (id: string, status: 'completed' | 'cancelled' | 'upcoming') => {
    try {
      await apiRequest(`/api/lessons/${id}`, { method: 'PATCH', body: { status }, token });
      showToast('Dars holati yangilandi.', 'info');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.lessons')}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Mavzular, uyga vazifalar, xona yoki onlayn dars ma'lumotlari va e'lonlar.
          </p>
        </div>
        {canManage && groups.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setGroupId(groups[0]?.id || '');
              setLocationInfo(groups[0]?.room || '101-xona');
              setModalOpen(true);
            }}
            className={primaryBtnCls}
          >
            <Plus className="w-4 h-4" />
            {t('btn.add')}
          </button>
        )}
      </div>

      {lessons.length === 0 ? (
        <EmptyState
          title={t('common.noData')}
          description="Yangi dars qo'shilganda mavzu, sana, uyga vazifa va ustoz e'loni shu yerda ko'rinadi."
        />
      ) : (
        <div className="space-y-4">
          {lessons.map((lesson) => {
            const grp = groups.find((g) => g.id === lesson.groupId);
            const tch = teachers.find((tr) => tr.id === lesson.teacherId);
            const statusText =
              lesson.status === 'completed'
                ? t('status.completed')
                : lesson.status === 'cancelled'
                  ? t('status.cancelled')
                  : t('status.upcoming');
            const statusColor =
              lesson.status === 'completed'
                ? 'text-emerald-600 dark:text-emerald-400'
                : lesson.status === 'cancelled'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-teal-600 dark:text-teal-400';

            return (
              <div key={lesson.id} className="glass-panel rounded-2xl p-6 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {formatUzDate(lesson.date)} · {lesson.startTime}–{lesson.endTime} ·{' '}
                      {grp?.name || '—'} · {lesson.locationInfo}
                    </div>
                    <h3 className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-white">
                      {lesson.title}
                    </h3>
                    {lesson.topic && lesson.topic !== lesson.title && (
                      <div className="text-sm text-emerald-700 dark:text-emerald-300 mt-0.5">Mavzu: {lesson.topic}</div>
                    )}
                  </div>
                  <span className={`text-xs font-medium ${statusColor}`}>{statusText}</span>
                </div>

                {lesson.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{lesson.description}</p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  {lesson.homeworkText && (
                    <div className="rounded-xl bg-slate-900/[0.04] dark:bg-[#050D0B] border border-slate-200/80 dark:border-slate-800 p-4">
                      <div className="text-xs font-medium text-amber-700 dark:text-amber-300">Uyga vazifa</div>
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{lesson.homeworkText}</p>
                    </div>
                  )}
                  {lesson.announcement && (
                    <div className="rounded-xl bg-slate-900/[0.04] dark:bg-[#050D0B] border border-slate-200/80 dark:border-slate-800 p-4">
                      <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Ustoz e'loni</div>
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{lesson.announcement}</p>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 dark:border-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Ustoz: {tch?.fullName || '—'} ·{' '}
                    {lesson.format === 'online'
                      ? 'Onlayn'
                      : lesson.format === 'hybrid'
                        ? 'Gibrid'
                        : 'Oflayn'}
                  </span>
                  {canManage && (
                    <div className="flex items-center gap-3">
                      {lesson.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => updateLessonStatus(lesson.id, 'completed')}
                          className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                        >
                          Yakunlandi deb belgilash
                        </button>
                      )}
                      {lesson.status === 'upcoming' && (
                        <button
                          type="button"
                          onClick={() => updateLessonStatus(lesson.id, 'cancelled')}
                          className="text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:text-rose-300 cursor-pointer"
                        >
                          Bekor qilish
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Yangi dars qo'shish">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Guruh" required>
              <select
                value={groupId}
                onChange={(e) => {
                  setGroupId(e.target.value);
                  const found = groups.find((g) => g.id === e.target.value);
                  if (found) setLocationInfo(found.room);
                }}
                className={selectCls}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Dars sanasi" required>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
          <Field label="Dars nomi" required>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Masalan: 4-dars. Neyron tarmoqlar arxitekturasi"
              className={inputCls}
            />
          </Field>
          <Field label="Mavzu">
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Asosiy o'quv mavzusi"
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Boshlanish">
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Tugash">
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Format">
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'offline' | 'online' | 'hybrid')}
                className={selectCls}
              >
                <option value="offline">Oflayn</option>
                <option value="online">Onlayn</option>
                <option value="hybrid">Gibrid</option>
              </select>
            </Field>
          </div>
          <Field label="Sinf xonasi yoki onlayn havola">
            <input
              type="text"
              value={locationInfo}
              onChange={(e) => setLocationInfo(e.target.value)}
              placeholder="202-xona yoki Meet havola"
              className={inputCls}
            />
          </Field>
          <Field label="Dars tavsifi">
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Uyga vazifa">
            <textarea
              rows={2}
              value={homeworkText}
              onChange={(e) => setHomeworkText(e.target.value)}
              placeholder="Topshiriq shartlari..."
              className={inputCls}
            />
          </Field>
          <Field label="Ustoz e'loni (ixtiyoriy)">
            <input
              type="text"
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={saving} className={primaryBtnCls}>
              {saving ? t('common.loading') : t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==================== ATTENDANCE SECTION ====================

export function AttendanceSection({ canManage }: { canManage: boolean }) {
  const { snapshot, token, refreshDashboard, showToast } = useApp();
  const { t } = useI18n();
  const groups = snapshot?.groups || [];
  const students = snapshot?.students || [];
  const attendance = snapshot?.attendance || [];

  const [selectedGroupId, setSelectedGroupId] = useState(groups[0]?.id || '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const activeGroup = groups.find((g) => g.id === selectedGroupId) || groups[0];
  const groupStudents = useMemo(
    () => (activeGroup ? students.filter((s) => activeGroup.studentIds.includes(s.id)) : []),
    [activeGroup, students],
  );

  const getCurrentStatus = (studentId: string): AttendanceStatus => {
    if (draftStatuses[studentId]) return draftStatuses[studentId];
    const existing = attendance.find(
      (a) => a.groupId === activeGroup?.id && a.studentId === studentId && a.date === date,
    );
    return existing?.status || 'present';
  };

  const getCurrentNote = (studentId: string): string => {
    if (draftNotes[studentId] !== undefined) return draftNotes[studentId];
    const existing = attendance.find(
      (a) => a.groupId === activeGroup?.id && a.studentId === studentId && a.date === date,
    );
    return existing?.note || '';
  };

  const handleSave = async () => {
    if (!activeGroup) return;
    setSaving(true);
    try {
      const entries = groupStudents.map((s) => ({
        studentId: s.id,
        status: getCurrentStatus(s.id),
        note: getCurrentNote(s.id),
      }));
      await apiRequest('/api/attendance/bulk', {
        method: 'POST',
        body: { groupId: activeGroup.id, date, entries },
        token,
      });
      setDraftStatuses({});
      setDraftNotes({});
      showToast(`${activeGroup.name} davomati saqlandi.`, 'success');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.attendance')}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          O'quvchilarning kelgan, kelmagan va kechikkan holatlarini belgilash hamda tarix.
        </p>
      </div>

      {canManage && groups.length > 0 && (
        <div className="glass-panel rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-full sm:w-64">
              <Field label="Guruhni tanlang">
                <select
                  value={activeGroup?.id || ''}
                  onChange={(e) => {
                    setSelectedGroupId(e.target.value);
                    setDraftStatuses({});
                    setDraftNotes({});
                  }}
                  className={selectCls}
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="w-full sm:w-48">
              <Field label="Sana">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setDraftStatuses({});
                    setDraftNotes({});
                  }}
                  className={`${inputCls} font-mono`}
                />
              </Field>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || groupStudents.length === 0}
              className={primaryBtnCls}
            >
              <Check className="w-4 h-4" />
              {saving ? t('common.loading') : t('btn.save')}
            </button>
          </div>

          {groupStudents.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Bu guruhda hali o'quvchilar biriktirilmagan.</p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {groupStudents.map((s) => {
                const st = getCurrentStatus(s.id);
                return (
                  <div
                    key={s.id}
                    className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">{s.fullName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">{s.studentCode}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(['present', 'late', 'absent'] as AttendanceStatus[]).map((option) => {
                        const meta = getAttendanceLabel(option);
                        const active = st === option;
                        const activeTone =
                          option === 'present'
                            ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-800 dark:text-emerald-200'
                            : option === 'late'
                              ? 'bg-amber-500/20 border-amber-500/60 text-amber-800 dark:text-amber-200'
                              : 'bg-rose-500/20 border-rose-500/60 text-rose-800 dark:text-rose-200';
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setDraftStatuses((p) => ({ ...p, [s.id]: option }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                              active
                                ? activeTone
                                : 'bg-slate-900/[0.04] dark:bg-[#050D0B] border-slate-300/80 dark:border-slate-700/70 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {t(`status.${option}`)}
                          </button>
                        );
                      })}
                      <input
                        type="text"
                        value={getCurrentNote(s.id)}
                        onChange={(e) =>
                          setDraftNotes((p) => ({ ...p, [s.id]: e.target.value }))
                        }
                        placeholder="Izoh (ixtiyoriy)"
                        className="rounded-lg bg-slate-900/[0.04] dark:bg-[#050D0B] border border-slate-300/80 dark:border-slate-700/70 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 dark:text-slate-400 w-44"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Attendance History */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Davomat tarixi</h3>
        </div>
        {attendance.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Hozircha davomat yozuvlari mavjud emas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 bg-slate-900/[0.03] dark:bg-white/[0.02]">
                <tr>
                  <th className="px-5 py-3 font-medium">Sana</th>
                  <th className="px-5 py-3 font-medium">{t('role.student')}</th>
                  <th className="px-5 py-3 font-medium">{t('dash.groups')}</th>
                  <th className="px-5 py-3 font-medium">Holat</th>
                  <th className="px-5 py-3 font-medium">Izoh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {attendance.slice(0, 60).map((a) => {
                  const stu = students.find((s) => s.id === a.studentId);
                  const grp = groups.find((g) => g.id === a.groupId);
                  const meta = getAttendanceLabel(a.status);
                  return (
                    <tr key={a.id} className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.02]">
                      <td className="px-5 py-3 font-mono text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatUzDate(a.date)}
                      </td>
                      <td className="px-5 py-3 text-slate-900 dark:text-white font-medium">{stu?.fullName || '—'}</td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{grp?.name || '—'}</td>
                      <td className={`px-5 py-3 font-medium ${meta.colorClass}`}>{t(`status.${a.status}`)}</td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{a.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== DARS TAHLILI (LESSON ANALYSIS) ====================

export function AnalysisSection({ canManage }: { canManage: boolean }) {
  const { snapshot, token, refreshDashboard, showToast } = useApp();
  const { theme, isLight } = useTheme();
  const { t } = useI18n();
  const groups = snapshot?.groups || [];
  const students = snapshot?.students || [];
  const analyses = snapshot?.lesson_analysis || [];
  const attendance = snapshot?.attendance || [];

  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id || '');
  const [modalOpen, setModalOpen] = useState(false);

  const [groupId, setGroupId] = useState(groups[0]?.id || '');
  const [studentId, setStudentId] = useState('');
  const [reportPeriod, setReportPeriod] = useState<'weekly' | 'monthly' | 'lesson'>('weekly');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [learningProgress, setLearningProgress] = useState('80');
  const [homeworkCompletion, setHomeworkCompletion] = useState('85');
  const [participation, setParticipation] = useState('80');
  const [testScore, setTestScore] = useState('78');
  const [strengths, setStrengths] = useState('');
  const [improvements, setImprovements] = useState('');
  const [comment, setComment] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [saving, setSaving] = useState(false);

  const activeStudentId = selectedStudentId || students[0]?.id || '';
  const studentAnalyses = useMemo(
    () =>
      analyses
        .filter((a) => !activeStudentId || a.studentId === activeStudentId)
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date)),
    [analyses, activeStudentId],
  );

  const chartData = studentAnalyses.map((item) => ({
    date: item.date.slice(5),
    "O'zlashtirish": item.learningProgress,
    'Uyga vazifa': item.homeworkCompletion,
    Faollik: item.participation,
    Test: item.testScore,
  }));

  const studentAtt = attendance.filter((a) => a.studentId === activeStudentId);
  const attRate =
    studentAtt.length > 0
      ? Math.round(
          ((studentAtt.filter((a) => a.status === 'present').length +
            studentAtt.filter((a) => a.status === 'late').length * 0.75) /
            studentAtt.length) *
            100,
        )
      : null;

  const openModal = () => {
    const defaultGrp = groups[0];
    setGroupId(defaultGrp?.id || '');
    setStudentId(defaultGrp?.studentIds[0] || students[0]?.id || '');
    setReportPeriod('weekly');
    setDate(new Date().toISOString().slice(0, 10));
    setStrengths('');
    setImprovements('');
    setComment('');
    setRecommendation('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupId || !studentId) {
      showToast("Guruh va o'quvchini tanlang.", 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/analysis', {
        method: 'POST',
        body: {
          groupId,
          studentId,
          reportPeriod,
          date,
          learningProgress: Number(learningProgress),
          homeworkCompletion: Number(homeworkCompletion),
          participation: Number(participation),
          testScore: Number(testScore),
          strengths: strengths.trim(),
          improvements: improvements.trim(),
          comment: comment.trim(),
          recommendation: recommendation.trim(),
        },
        token,
      });
      setModalOpen(false);
      setSelectedStudentId(studentId);
      showToast("Dars tahlili saqlandi va o'quvchiga xabar yuborildi.", 'success');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const modalGroup = groups.find((g) => g.id === groupId);
  const modalStudents = modalGroup
    ? students.filter((s) => modalGroup.studentIds.includes(s.id))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.analysis')}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Har bir o'quvchining o'zlashtirishi, uyga vazifalari, faolligi va test natijalari
            tahlili.
          </p>
        </div>
        {canManage && groups.length > 0 && (
          <button type="button" onClick={openModal} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            {t('btn.add')}
          </button>
        )}
      </div>

      {students.length === 0 ? (
        <EmptyState
          title={t('common.noData')}
          description="Guruhlarga o'quvchilar biriktirilgach, Dars tahlili bo'limida baholash va grafiklarni ko'rishingiz mumkin."
        />
      ) : (
        <>
          <div className="glass-panel rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="w-full sm:w-72">
                <Field label="O'quvchini tanlang">
                  <select
                    value={activeStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className={selectCls}
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.studentCode})
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {attRate !== null && (
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  Davomat ko'rsatkichi:{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {attRate}%
                  </span>
                </div>
              )}
            </div>

            {chartData.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Bu o'quvchi uchun hali dars tahlili kiritilmagan.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isLight ? 'rgba(15,23,42,0.10)' : 'rgba(148,163,184,0.14)'}
                    />
                    <XAxis dataKey="date" stroke={theme.textMuted} fontSize={12} />
                    <YAxis domain={[0, 100]} stroke={theme.textMuted} fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isLight ? '#FFFFFF' : theme.bgElevated,
                        border: `1px solid ${theme.surfaceBorderStrong}`,
                        borderRadius: '12px',
                        color: theme.textPrimary,
                      }}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="O'zlashtirish"
                      stroke={theme.accent1}
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Uyga vazifa"
                      stroke="#F59E0B"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Test"
                      stroke={theme.accent2}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="space-y-4">
            {studentAnalyses
              .slice()
              .reverse()
              .map((item) => (
                <div key={item.id} className="glass-panel rounded-2xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {formatUzDate(item.date)} ·{' '}
                      {item.reportPeriod === 'weekly'
                        ? 'Haftalik hisobot'
                        : item.reportPeriod === 'monthly'
                          ? 'Oylik hisobot'
                          : 'Dars tahlili'}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">O'zlashtirish</div>
                      <div className="font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {item.learningProgress}%
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Uyga vazifa</div>
                      <div className="font-mono text-xl font-semibold text-amber-400 tabular-nums">
                        {item.homeworkCompletion}%
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Dars faolligi</div>
                      <div className="font-mono text-xl font-semibold text-teal-600 dark:text-teal-400 tabular-nums">
                        {item.participation}%
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Test natijasi</div>
                      <div className="font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {item.testScore}%
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm pt-2 border-t border-slate-200/80 dark:border-slate-800/70">
                    {item.strengths && (
                      <div>
                        <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Kuchli tomonlar</div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">{item.strengths}</p>
                      </div>
                    )}
                    {item.improvements && (
                      <div>
                        <div className="text-xs font-medium text-amber-400">
                          Rivojlantirish kerak
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">{item.improvements}</p>
                      </div>
                    )}
                    {item.comment && (
                      <div>
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Ustoz izohi</div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">{item.comment}</p>
                      </div>
                    )}
                    {item.recommendation && (
                      <div>
                        <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Shaxsiy tavsiya</div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">{item.recommendation}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Yangi dars tahlili">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Guruh" required>
              <select
                value={groupId}
                onChange={(e) => {
                  setGroupId(e.target.value);
                  const found = groups.find((g) => g.id === e.target.value);
                  setStudentId(found?.studentIds[0] || '');
                }}
                className={selectCls}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="O'quvchi" required>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className={selectCls}
              >
                <option value="">Tanlang</option>
                {modalStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Hisobot davri">
              <select
                value={reportPeriod}
                onChange={(e) =>
                  setReportPeriod(e.target.value as 'weekly' | 'monthly' | 'lesson')
                }
                className={selectCls}
              >
                <option value="weekly">Haftalik hisobot</option>
                <option value="monthly">Oylik hisobot</option>
                <option value="lesson">Bitta dars tahlili</option>
              </select>
            </Field>
            <Field label="Sana">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="O'zlashtirish %">
              <input
                type="number"
                min={0}
                max={100}
                value={learningProgress}
                onChange={(e) => setLearningProgress(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Uyga vazifa %">
              <input
                type="number"
                min={0}
                max={100}
                value={homeworkCompletion}
                onChange={(e) => setHomeworkCompletion(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Faollik %">
              <input
                type="number"
                min={0}
                max={100}
                value={participation}
                onChange={(e) => setParticipation(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Test %">
              <input
                type="number"
                min={0}
                max={100}
                value={testScore}
                onChange={(e) => setTestScore(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
          <Field label="Kuchli tomonlar">
            <textarea
              rows={2}
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Rivojlantirish kerak bo'lgan jihatlar">
            <textarea
              rows={2}
              value={improvements}
              onChange={(e) => setImprovements(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Ustoz izohi">
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Shaxsiy tavsiya">
            <textarea
              rows={2}
              value={recommendation}
              onChange={(e) => setRecommendation(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={saving} className={primaryBtnCls}>
              {saving ? t('common.loading') : t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==================== PAYMENTS SECTION ====================

export function PaymentsSection({ canManage }: { canManage: boolean }) {
  const { snapshot, token, refreshDashboard, showToast } = useApp();
  const { theme, isLight } = useTheme();
  const { t } = useI18n();
  const payments = snapshot?.payments || [];
  const students = snapshot?.students || [];
  const courses = snapshot?.courses || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentRecord | null>(null);
  const [studentId, setStudentId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [monthLabel, setMonthLabel] = useState(new Date().toISOString().slice(0, 7));
  const [amountDue, setAmountDue] = useState('0');
  const [amountPaid, setAmountPaid] = useState('0');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<PaymentStatus>('pending');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const totalDue = payments.reduce((sum, p) => sum + p.amountDue, 0);
  const totalPaid = payments.reduce((sum, p) => sum + p.amountPaid, 0);
  const balance = Math.max(0, totalDue - totalPaid);

  const openCreate = () => {
    setEditing(null);
    const defaultCourse = courses[0];
    setStudentId(students[0]?.id || '');
    setCourseId(defaultCourse?.id || '');
    setMonthLabel(new Date().toISOString().slice(0, 7));
    setAmountDue(String(defaultCourse?.monthlyFee || 0));
    setAmountPaid('0');
    setDueDate(new Date().toISOString().slice(0, 10));
    setStatus('pending');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (p: PaymentRecord) => {
    setEditing(p);
    setStudentId(p.studentId);
    setCourseId(p.courseId);
    setMonthLabel(p.monthLabel);
    setAmountDue(String(p.amountDue));
    setAmountPaid(String(p.amountPaid));
    setDueDate(p.dueDate);
    setStatus(p.status);
    setNote(p.note);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        studentId,
        courseId,
        monthLabel,
        amountDue: Number(amountDue) || 0,
        amountPaid: Number(amountPaid) || 0,
        dueDate,
        status,
        note: note.trim(),
      };
      if (editing) {
        await apiRequest(`/api/payments/${editing.id}`, { method: 'PATCH', body: payload, token });
        showToast("To'lov yangilandi.", 'success');
      } else {
        await apiRequest('/api/payments', { method: 'POST', body: payload, token });
        showToast("Yangi to'lov yozuvi qo'shildi.", 'success');
      }
      setModalOpen(false);
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const statusChartData = [
    { name: "To'langan", summa: totalPaid },
    { name: 'Qoldiq qarz', summa: balance },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.payments')}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Oylik to'lov miqdori, muddati va to'lov holatlari (o'quvchilar o'zgartira olmaydi).
          </p>
        </div>
        {canManage && students.length > 0 && courses.length > 0 && (
          <button type="button" onClick={openCreate} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            {t('btn.add')}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Jami hisoblangan</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatMoney(totalDue)}
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">To'langan</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatMoney(totalPaid)}
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Qoldiq qarzdorlik</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-400 tabular-nums">
            {formatMoney(balance)}
          </div>
        </div>
      </div>

      {payments.length > 0 && (
        <div className="glass-panel rounded-2xl p-6 h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={statusChartData}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isLight ? 'rgba(15,23,42,0.10)' : 'rgba(148,163,184,0.14)'}
              />
              <XAxis dataKey="name" stroke={theme.textMuted} fontSize={12} />
              <YAxis stroke={theme.textMuted} fontSize={12} />
              <Tooltip
                formatter={(val) => formatMoney(Number(val))}
                contentStyle={{
                  backgroundColor: isLight ? '#FFFFFF' : theme.bgElevated,
                  border: `1px solid ${theme.surfaceBorderStrong}`,
                  borderRadius: '12px',
                  color: theme.textPrimary,
                }}
              />
              <Bar dataKey="summa" fill={theme.accent1} radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {payments.length === 0 ? (
        <EmptyState
          title="To'lov yozuvlari hali mavjud emas"
          description="Oylik to'lovlar belgilanishi bilan ular bu yerda va o'quvchi kabinetida ko'rinadi."
        />
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 bg-slate-900/[0.03] dark:bg-white/[0.02]">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Oy</th>
                  <th className="px-5 py-3.5 font-medium">{t('role.student')}</th>
                  <th className="px-5 py-3.5 font-medium">{t('dash.courses')}</th>
                  <th className="px-5 py-3.5 font-medium text-end">Summa</th>
                  <th className="px-5 py-3.5 font-medium text-end">{t('status.paid')}</th>
                  <th className="px-5 py-3.5 font-medium">Muddat</th>
                  <th className="px-5 py-3.5 font-medium">Holat</th>
                  {canManage && <th className="px-5 py-3.5 font-medium text-end">Amal</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {payments.map((p) => {
                  const stu = students.find((s) => s.id === p.studentId);
                  const crs = courses.find((c) => c.id === p.courseId);
                  const meta = getPaymentStatusLabel(p.status);
                  return (
                    <tr key={p.id} className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5 font-mono text-slate-900 dark:text-white tabular-nums">
                        {p.monthLabel}
                      </td>
                      <td className="px-5 py-3.5 text-slate-900 dark:text-white">{stu?.fullName || '—'}</td>
                      <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">{crs?.name || '—'}</td>
                      <td className="px-5 py-3.5 font-mono text-end text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {formatMoney(p.amountDue)}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-end text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatMoney(p.amountPaid)}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatUzDate(p.dueDate)}
                      </td>
                      <td className={`px-5 py-3.5 font-medium ${meta.colorClass}`}>{t(`status.${p.status}`)}</td>
                      {canManage && (
                        <td className="px-5 py-3.5 text-end">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="text-xs text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                          >
                            {t('btn.edit')}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "To'lovni yangilash" : "Yangi oylik to'lov"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <>
              <Field label="O'quvchi" required>
                <select
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className={selectCls}
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.studentCode})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Kurs" required>
                <select
                  value={courseId}
                  onChange={(e) => {
                    setCourseId(e.target.value);
                    const crs = courses.find((c) => c.id === e.target.value);
                    if (crs) setAmountDue(String(crs.monthlyFee));
                  }}
                  className={selectCls}
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Oy (YYYY-MM)">
              <input
                type="text"
                value={monthLabel}
                onChange={(e) => setMonthLabel(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="To'lov muddati">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Belgilanadigan summa (so'm)">
              <input
                type="number"
                min={0}
                value={amountDue}
                onChange={(e) => setAmountDue(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="To'langan summa (so'm)">
              <input
                type="number"
                min={0}
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>
          <Field label="Holat">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PaymentStatus)}
              className={selectCls}
            >
              <option value="pending">Kutilmoqda</option>
              <option value="partial">Qisman to'langan</option>
              <option value="paid">To'langan</option>
              <option value="overdue">Muddati o'tgan</option>
            </select>
          </Field>
          <Field label="Izoh">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={saving} className={primaryBtnCls}>
              {saving ? t('common.loading') : t('btn.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==================== NOTIFICATIONS SECTION ====================

export function NotificationsSection({ canSend }: { canSend: boolean }) {
  const { snapshot, user, token, refreshDashboard, showToast } = useApp();
  const { t } = useI18n();
  const notifications = snapshot?.notifications || [];
  const groups = snapshot?.groups || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [recipientRole, setRecipientRole] = useState<'all' | 'student' | 'teacher'>('all');
  const [groupId, setGroupId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const markRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'POST', token });
      await refreshDashboard();
    } catch {
      // Quiet
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST', token });
      showToast("Barcha bildirishnomalar o'qilgan deb belgilandi.", 'success');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || message.trim().length < 5) {
      showToast('Sarlavha va xabar matnini kiriting.', 'error');
      return;
    }
    setSending(true);
    try {
      await apiRequest('/api/notifications', {
        method: 'POST',
        body: {
          type: 'announcement',
          recipientRole: user?.role === 'teacher' ? 'student' : recipientRole,
          groupId: groupId || undefined,
          title: title.trim(),
          message: message.trim(),
        },
        token,
      });
      setModalOpen(false);
      setTitle('');
      setMessage('');
      showToast('E’lon yuborildi.', 'success');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{t('dash.notifications')}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Jadval o'zgarishlari, uyga vazifalar, to'lov eslatmalari va muhim e'lonlar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {notifications.length > 0 && (
            <button type="button" onClick={markAllRead} className={secondaryBtnCls}>
              <CheckCheck className="w-4 h-4" />
              {t('common.markAllRead')}
            </button>
          )}
          {canSend && (
            <button
              type="button"
              onClick={() => {
                setGroupId(user?.role === 'teacher' ? groups[0]?.id || '' : '');
                setModalOpen(true);
              }}
              className={primaryBtnCls}
            >
              <Send className="w-4 h-4" />
              {t('common.sendMsg')}
            </button>
          )}
        </div>
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          title={t('common.noData')}
          description="Yangi dars, uyga vazifa, to'lov yoki e'lon kelishi bilan shu yerda aks etadi."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => {
            const isRead = user ? n.isReadBy.includes(user.id) : true;
            return (
              <div
                key={n.id}
                onClick={() => {
                  if (!isRead) markRead(n.id);
                }}
                className={`glass-panel rounded-2xl p-5 transition-colors cursor-pointer ${
                  !isRead ? 'border-emerald-400/40 bg-emerald-950/25' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {getNotificationTypeLabel(n.type)} · {n.senderName}
                    {!isRead && <span className="ms-2 text-emerald-600 dark:text-emerald-400 font-medium">{t('common.newBadge')}</span>}
                  </span>
                  <span className="font-mono tabular-nums">{formatUzDateTime(n.createdAt)}</span>
                </div>
                <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-white">
                  {n.title}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                {n.meta?.senderPhone && (
                  <div className="mt-2 text-xs font-mono text-emerald-700 dark:text-emerald-300">
                    Telefon: {n.meta.senderPhone}
                  </div>
                )}
                {n.meta?.parentPhone && (
                  <div className="mt-2 text-xs font-mono text-amber-700 dark:text-amber-300">
                    Ota-ona telefoni: {n.meta.parentPhone}
                    {n.meta.followUpNote && ` · Qayd: ${n.meta.followUpNote}`}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="E'lon yoki xabar yuborish">
        <form onSubmit={handleSend} className="space-y-4">
          {user?.role === 'admin' || user?.role === 'super_teacher' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Kimga">
                <select
                  value={recipientRole}
                  onChange={(e) =>
                    setRecipientRole(e.target.value as 'all' | 'student' | 'teacher')
                  }
                  className={selectCls}
                >
                  <option value="all">Barcha foydalanuvchilarga</option>
                  <option value="student">O'quvchilarga</option>
                  <option value="teacher">Ustozlarga</option>
                </select>
              </Field>
              <Field label="Guruh (ixtiyoriy)">
                <select
                  value={groupId}
                  onChange={(e) => setGroupId(e.target.value)}
                  className={selectCls}
                >
                  <option value="">Barchasi</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          ) : (
            <Field label="Guruh" required>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className={selectCls}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Sarlavha" required>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Muhim e'lon sarlavhasi"
              className={inputCls}
            />
          </Field>
          <Field label="Xabar matni" required>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Hurmatli o'quvchilar..."
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              <XCircle className="w-4 h-4" />
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={sending} className={primaryBtnCls}>
              <Send className="w-4 h-4" />
              {sending ? t('common.loading') : t('btn.send')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
