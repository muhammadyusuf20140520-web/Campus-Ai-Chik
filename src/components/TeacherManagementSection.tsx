import React, { useMemo, useState } from 'react';
import {
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useI18n } from '../i18n/index.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatUzDate, formatUzPhoneInput } from '../lib/format.ts';
import type { PublicTeacher, TeacherPermissions } from '../shared/types.ts';
import { AccessCodeRevealModal } from './AccessCodeRevealModal.tsx';
import { SixDigitCodeInput } from './SixDigitCodeInput.tsx';
import {
  EmptyState,
  Field,
  Modal,
  dangerBtnCls,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from './ui.tsx';

export function TeacherManagementSection({
  isAdmin = false,
}: {
  isAdmin?: boolean;
}) {
  const { snapshot, user, token, refreshDashboard, refreshPublicOverview, showToast } = useApp();
  const { t } = useI18n();

  const [search, setSearch] = useState('');
  const [teacherModal, setTeacherModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<PublicTeacher | null>(null);
  const [tFullName, setTFullName] = useState('');
  const [tSpecialty, setTSpecialty] = useState('');
  const [tPhone, setTPhone] = useState('+998 ');
  const [tRole, setTRole] = useState<'teacher' | 'super_teacher'>('teacher');
  const [useAutoCode, setUseAutoCode] = useState(true);
  const [tCustomCode, setTCustomCode] = useState('');
  const [tPerms, setTPerms] = useState<TeacherPermissions>({
    canViewParents: false,
    canManageCourses: false,
    canManageSchedules: true,
    canManagePayments: false,
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Reset code modal
  const [resetTarget, setResetTarget] = useState<PublicTeacher | null>(null);
  const [resetAuto, setResetAuto] = useState(true);
  const [resetCustomCode, setResetCustomCode] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSaving, setResetSaving] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<PublicTeacher | null>(null);
  const [deleting, setDeleting] = useState(false);

  // One-time code reveal modal
  const [revealed, setRevealed] = useState<{
    name: string;
    roleLabel: string;
    code: string;
    title: string;
  } | null>(null);

  const allTeachers = snapshot?.teachers || [];
  const visibleTeachers = useMemo(() => {
    const base = isAdmin
      ? allTeachers
      : allTeachers.filter((tr) => tr.role !== 'super_teacher' && tr.id !== user?.id);
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (tr) =>
        tr.fullName.toLowerCase().includes(q) ||
        tr.specialty.toLowerCase().includes(q) ||
        tr.phone.toLowerCase().includes(q),
    );
  }, [allTeachers, isAdmin, user?.id, search]);

  const openCreateModal = () => {
    setEditingTeacher(null);
    setTFullName('');
    setTSpecialty('');
    setTPhone('+998 ');
    setTRole('teacher');
    setUseAutoCode(true);
    setTCustomCode('');
    setTPerms({
      canViewParents: false,
      canManageCourses: false,
      canManageSchedules: true,
      canManagePayments: false,
    });
    setFormError('');
    setTeacherModal(true);
  };

  const openEditModal = (tr: PublicTeacher) => {
    setEditingTeacher(tr);
    setTFullName(tr.fullName);
    setTSpecialty(tr.specialty);
    setTPhone(tr.phone || '+998 ');
    setTRole(tr.role === 'super_teacher' ? 'super_teacher' : 'teacher');
    setTPerms(tr.permissions);
    setFormError('');
    setTeacherModal(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (tFullName.trim().length < 3) {
      setFormError("Ustozning to'liq ism va familiyasini kiriting.");
      return;
    }
    if (!editingTeacher && !useAutoCode && !/^\d{6}$/.test(tCustomCode)) {
      setFormError("Kirish kodi aynan 6 ta raqamdan iborat bo'lishi kerak.");
      return;
    }

    setSaving(true);
    try {
      if (editingTeacher) {
        await apiRequest(`/api/teachers/${editingTeacher.id}`, {
          method: 'PATCH',
          body: {
            fullName: tFullName.trim(),
            specialty: tSpecialty.trim(),
            phone: tPhone.trim() === '+998' ? '' : tPhone,
            ...(isAdmin ? { role: tRole } : {}),
            permissions: tPerms,
          },
          token,
        });
        setTeacherModal(false);
        showToast("Ustoz ma'lumotlari yangilandi.", 'success');
      } else {
        const res = await apiRequest<{ teacher: PublicTeacher; accessCode: string }>(
          '/api/teachers',
          {
            method: 'POST',
            body: {
              fullName: tFullName.trim(),
              specialty: tSpecialty.trim(),
              phone: tPhone.trim() === '+998' ? '' : tPhone,
              role: isAdmin ? tRole : 'teacher',
              accessCode: useAutoCode ? undefined : tCustomCode,
              permissions: tPerms,
            },
            token,
          },
        );
        setTeacherModal(false);
        setRevealed({
          title: 'Kirish kodi yaratildi',
          name: res.teacher.fullName,
          roleLabel:
            res.teacher.role === 'super_teacher' ? 'Kursning katta ustozi' : 'Ustoz',
          code: res.accessCode,
        });
        showToast('Yangi ustoz hisobi va 6 xonali kod yaratildi.', 'success');
      }
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');
    if (!resetAuto && !/^\d{6}$/.test(resetCustomCode)) {
      setResetError("Yangi kirish kodi aynan 6 ta raqamdan iborat bo'lishi kerak.");
      return;
    }
    setResetSaving(true);
    try {
      const res = await apiRequest<{ ok: boolean; accessCode: string }>(
        `/api/teachers/${resetTarget.id}/reset-code`,
        {
          method: 'POST',
          body: { accessCode: resetAuto ? undefined : resetCustomCode },
          token,
        },
      );
      const target = resetTarget;
      setResetTarget(null);
      setResetCustomCode('');
      setRevealed({
        title: 'Kirish kodi yangilandi',
        name: target.fullName,
        roleLabel: target.role === 'super_teacher' ? 'Kursning katta ustozi' : 'Ustoz',
        code: res.accessCode,
      });
      showToast(`${target.fullName} kirish kodi yangilandi.`, 'success');
      await refreshDashboard();
    } catch (err) {
      setResetError((err as Error).message);
    } finally {
      setResetSaving(false);
    }
  };

  const handleToggleStatus = async (tr: PublicTeacher) => {
    const nextStatus = tr.status === 'active' ? 'suspended' : 'active';
    try {
      await apiRequest(`/api/teachers/${tr.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
        token,
      });
      showToast(
        nextStatus === 'suspended' ? 'Hisob bloklandi.' : 'Hisob faollashtirildi.',
        'info',
      );
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/teachers/${deleteTarget.id}`, { method: 'DELETE', token });
      setDeleteTarget(null);
      showToast("Ustoz hisobi o'chirildi.", 'info');
      await refreshDashboard();
      await refreshPublicOverview();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Ustozlar boshqaruvi
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isAdmin
              ? "Kursning katta ustozi va barcha ustozlar uchun unikal 6 xonali kirish kodlarini yarating va boshqaring."
              : "Yangi ustoz qo'shing, ular uchun unikal 6 xonali kirish kodi yarating va hisob holatini boshqaring."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('common.search')}
              className={`${inputCls} ps-9 w-56`}
            />
          </div>
          <button type="button" onClick={openCreateModal} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            Yangi ustoz qo'shish
          </button>
        </div>
      </div>

      {visibleTeachers.length === 0 ? (
        <EmptyState
          title={t('common.noData')}
          description="Birinchi ustoz hisobini qo'shing va unga unikal 6 xonali kirish kodi yarating."
          action={
            <button type="button" onClick={openCreateModal} className={primaryBtnCls}>
              <Plus className="w-4 h-4" />
              Yangi ustoz qo'shish
            </button>
          }
        />
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 bg-slate-900/[0.03] dark:bg-white/[0.02]">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Ustoz</th>
                  <th className="px-5 py-3.5 font-medium">Rol</th>
                  <th className="px-5 py-3.5 font-medium">Fan / Yo'nalish</th>
                  <th className="px-5 py-3.5 font-medium">Yaratilgan sana</th>
                  <th className="px-5 py-3.5 font-medium">Holat</th>
                  <th className="px-5 py-3.5 font-medium text-end">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {visibleTeachers.map((tr) => {
                  const isSuper = tr.role === 'super_teacher';
                  return (
                    <tr key={tr.id} className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.02]">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{tr.fullName}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">{tr.phone || '—'}</div>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-lg border ${
                            isSuper
                              ? 'bg-amber-500/12 border-amber-400/35 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {isSuper ? (
                            <ShieldCheck className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          {isSuper ? 'Kursning katta ustozi' : 'Ustoz'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">{tr.specialty}</td>
                      <td className="px-5 py-4 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatUzDate(tr.createdAt)}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            tr.status === 'active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {tr.status === 'active' ? 'Faol' : 'Bloklangan'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-end whitespace-nowrap space-x-3 text-xs">
                        <button
                          type="button"
                          onClick={() => openEditModal(tr)}
                          className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                        >
                          {t('btn.edit')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(tr);
                            setResetAuto(true);
                            setResetCustomCode('');
                            setResetError('');
                          }}
                          className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-700 dark:text-amber-300 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Kod yangilash
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(tr)}
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          {tr.status === 'active' ? (
                            <>
                              <UserX className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                              Hisobni bloklash
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              Hisobni faollashtirish
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(tr)}
                          className="text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:text-rose-300 cursor-pointer"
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

      {/* Create / Edit Teacher Modal */}
      <Modal
        open={teacherModal}
        onClose={() => setTeacherModal(false)}
        title={editingTeacher ? "Ustoz ma'lumotlarini tahrirlash" : "Yangi ustoz qo'shish"}
      >
        <form onSubmit={handleSaveTeacher} className="space-y-4">
          {formError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <Field label="To'liq ism va familiya" required>
            <input
              type="text"
              value={tFullName}
              onChange={(e) => setTFullName(e.target.value)}
              placeholder="Masalan: Sardorbek Aliyev"
              className={inputCls}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Kurs / Fan yo'nalishi" required>
              <input
                type="text"
                value={tSpecialty}
                onChange={(e) => setTSpecialty(e.target.value)}
                placeholder="Sun'iy intellekt / Python"
                className={inputCls}
              />
            </Field>
            <Field label="Telefon raqami">
              <input
                type="tel"
                value={tPhone}
                onChange={(e) => setTPhone(formatUzPhoneInput(e.target.value))}
                placeholder="+998 90 123 45 67"
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>

          {isAdmin && (
            <Field label="Hisob roli">
              <select
                value={tRole}
                onChange={(e) =>
                  setTRole(e.target.value === 'super_teacher' ? 'super_teacher' : 'teacher')
                }
                className={selectCls}
              >
                <option value="teacher">Ustoz</option>
                <option value="super_teacher">Kursning katta ustozi</option>
              </select>
            </Field>
          )}

          {!editingTeacher && (
            <div className="rounded-2xl bg-slate-900/[0.04] dark:bg-[#050D0B] border border-emerald-900/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-900 dark:text-white">Kirish kodi yaratish</span>
                <div className="flex p-0.5 rounded-lg glass-panel border border-slate-200/80 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setUseAutoCode(true)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      useAutoCode ? 'primary-gradient text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Avtomatik
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseAutoCode(false)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      !useAutoCode ? 'primary-gradient text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Qo'lda kiritish
                  </button>
                </div>
              </div>
              {useAutoCode ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Server avtomatik ravishda takrorlanmaydigan unikal 6 xonali kirish kodi yaratadi
                  va saqlangandan so'ng bir marta ko'rsatadi.
                </p>
              ) : (
                <SixDigitCodeInput
                  value={tCustomCode}
                  onChange={setTCustomCode}
                  maskedByDefault={false}
                  idPrefix="create-teacher-code"
                />
              )}
            </div>
          )}

          {tRole !== 'super_teacher' && (
            <div className="pt-1 space-y-2.5">
              <div className="text-sm font-medium text-slate-700 dark:text-slate-200">Ruxsatlar</div>
              {(
                [
                  ['canManageSchedules', 'Dars jadvalini yaratish va tahrirlash'],
                  ['canManageCourses', 'Kurslarni yaratish va tahrirlash'],
                  ['canViewParents', "Ota-ona telefon raqamlarini ko'rish"],
                  ['canManagePayments', "Oylik to'lovlarni boshqarish"],
                ] as [keyof TeacherPermissions, string][]
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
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
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setTeacherModal(false)}
              disabled={saving}
              className={secondaryBtnCls}
            >
              {t('btn.cancel')}
            </button>
            <button type="submit" disabled={saving} className={primaryBtnCls}>
              <KeyRound className="w-4 h-4" />
              {saving
                ? t('common.loading')
                : editingTeacher
                  ? t('btn.save')
                  : 'Kirish kodi yaratish'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Teacher Access Code Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Kod yangilash: ${resetTarget?.fullName || ''}`}
      >
        <form onSubmit={handleResetCode} className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Yangi 6 xonali kod saqlanishi bilan eski kod bekor qilinadi va avvalgi sessiyalar
              avtomatik tugatiladi.
            </span>
          </div>

          {resetError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {resetError}
            </div>
          )}

          <div className="flex p-1 rounded-xl bg-slate-900/[0.04] dark:bg-[#050D0B] border border-slate-200/80 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setResetAuto(true)}
              className={`flex-1 py-2 rounded-lg cursor-pointer transition-colors ${
                resetAuto ? 'primary-gradient text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              Yangi unikal kod yaratish
            </button>
            <button
              type="button"
              onClick={() => setResetAuto(false)}
              className={`flex-1 py-2 rounded-lg cursor-pointer transition-colors ${
                !resetAuto ? 'primary-gradient text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              Qo'lda kiritish
            </button>
          </div>

          {!resetAuto && (
            <div className="py-2">
              <SixDigitCodeInput
                value={resetCustomCode}
                onChange={setResetCustomCode}
                maskedByDefault={false}
                idPrefix="reset-teacher-code"
              />
            </div>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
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

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Ustoz hisobini o'chirish"
        maxWidth="max-w-md"
      >
        <div className="space-y-5">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <span className="font-semibold text-slate-900 dark:text-white">{deleteTarget?.fullName}</span> hisobini
            o'chirishni tasdiqlaysizmi? Uning 6 xonali kirish kodi darhol bekor qilinadi.
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
              className={secondaryBtnCls}
            >
              {t('btn.cancel')}
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className={dangerBtnCls}
            >
              <Trash2 className="w-4 h-4" />
              {deleting ? t('common.loading') : t('btn.delete')}
            </button>
          </div>
        </div>
      </Modal>

      {/* One-Time Access Code Reveal */}
      <AccessCodeRevealModal
        open={Boolean(revealed)}
        onClose={() => setRevealed(null)}
        title={revealed?.title || 'Kirish kodi'}
        accountName={revealed?.name || ''}
        roleLabel={revealed?.roleLabel || 'Ustoz'}
        accessCode={revealed?.code || ''}
      />
    </div>
  );
}
