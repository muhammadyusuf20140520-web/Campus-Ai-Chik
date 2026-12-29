import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Unlink,
  Users,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatUzDateTime } from '../lib/format.ts';
import type { ConnectionCodeRecord, ConnectionCodeUsageType } from '../shared/types.ts';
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

function getDisplayStatus(code: ConnectionCodeRecord): 'active' | 'used' | 'expired' | 'revoked' {
  if (code.status === 'revoked') return 'revoked';
  if (code.status === 'used' || code.usedCount >= code.maxUses) return 'used';
  if (code.expiresAt && Date.parse(code.expiresAt) <= Date.now()) return 'expired';
  return 'active';
}

function statusMeta(status: 'active' | 'used' | 'expired' | 'revoked') {
  switch (status) {
    case 'active':
      return {
        label: 'Faol',
        cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
      };
    case 'used':
      return {
        label: 'Ishlatilgan',
        cls: 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300',
      };
    case 'expired':
      return {
        label: 'Muddati tugagan',
        cls: 'bg-amber-500/15 border-amber-500/35 text-amber-700 dark:text-amber-300',
      };
    case 'revoked':
      return {
        label: 'Bekor qilingan',
        cls: 'bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300',
      };
  }
}

export function ConnectionCodesSection({
  isAdmin = false,
  isSuperTeacher = false,
}: {
  isAdmin?: boolean;
  isSuperTeacher?: boolean;
}) {
  const { snapshot, user, token, refreshDashboard, showToast } = useApp();
  const canChooseTeacher = isAdmin || isSuperTeacher;

  const teachers = snapshot?.teachers || [];
  const activeTeachers = useMemo(
    () => teachers.filter((t) => t.status === 'active'),
    [teachers],
  );
  const students = snapshot?.students || [];
  const groups = snapshot?.groups || [];
  const connectionCodes = snapshot?.connection_codes || [];
  const connections = snapshot?.connections || [];

  const [teacherId, setTeacherId] = useState(
    canChooseTeacher ? activeTeachers[0]?.id || '' : user?.id || '',
  );
  const [groupId, setGroupId] = useState('');
  const [usageType, setUsageType] = useState<ConnectionCodeUsageType>('single');
  const [maxUses, setMaxUses] = useState('15');
  const [expiresInDays, setExpiresInDays] = useState('7');
  const [note, setNote] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [lastCreated, setLastCreated] = useState<ConnectionCodeRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'used' | 'expired' | 'revoked'>('all');
  const [revokeTarget, setRevokeTarget] = useState<ConnectionCodeRecord | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [disconnectId, setDisconnectId] = useState<string | null>(null);

  useEffect(() => {
    if (!canChooseTeacher && user?.id) {
      setTeacherId(user.id);
    } else if (canChooseTeacher && !teacherId && activeTeachers.length > 0) {
      setTeacherId(activeTeachers[0].id);
    }
  }, [canChooseTeacher, user?.id, teacherId, activeTeachers]);

  const effectiveTeacherId = canChooseTeacher ? teacherId : user?.id || '';
  const availableGroups = useMemo(
    () =>
      groups.filter(
        (g) => g.status === 'active' && g.teacherId === effectiveTeacherId,
      ),
    [groups, effectiveTeacherId],
  );

  useEffect(() => {
    if (groupId && !availableGroups.some((g) => g.id === groupId)) {
      setGroupId('');
    }
  }, [availableGroups, groupId]);

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      showToast(`Kod nusxalandi: ${code}`, 'success');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      showToast("Kodni nusxalab bo'lmadi. Qo'lda belgilab nusxalang.", 'error');
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!effectiveTeacherId) {
      setFormError('Ulanish kodi yaratish uchun avval ustozni tanlang.');
      return;
    }
    if (usageType === 'multi') {
      const parsed = Number(maxUses);
      if (!Number.isInteger(parsed) || parsed < 2 || parsed > 500) {
        setFormError("Ko'p martalik kod uchun foydalanish soni 2 dan 500 gacha bo'lishi kerak.");
        return;
      }
    }

    setCreating(true);
    try {
      const res = await apiRequest<{ connectionCode: ConnectionCodeRecord }>(
        '/api/connection-codes',
        {
          method: 'POST',
          body: {
            teacherId: effectiveTeacherId,
            groupId: groupId || undefined,
            usageType,
            maxUses: usageType === 'multi' ? Number(maxUses) : 1,
            expiresInDays: expiresInDays ? Number(expiresInDays) : undefined,
            note: note.trim(),
          },
          token,
        },
      );
      setLastCreated(res.connectionCode);
      setNote('');
      showToast(`Yangi ulanish kodi yaratildi: ${res.connectionCode.code}`, 'success');
      await refreshDashboard();
    } catch (err) {
      setFormError((err as Error).message || "Ulanish kodini yaratishda xatolik yuz berdi.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await apiRequest(`/api/connection-codes/${revokeTarget.id}/revoke`, {
        method: 'POST',
        token,
      });
      showToast(`Ulanish kodi bekor qilindi: ${revokeTarget.code}`, 'info');
      setRevokeTarget(null);
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setRevoking(false);
    }
  };

  const handleDisconnect = async (connId: string) => {
    setDisconnectId(connId);
    try {
      await apiRequest(`/api/connections/${connId}`, {
        method: 'DELETE',
        token,
      });
      showToast("O'quvchi-ustoz ulanishi uzildi.", 'info');
      await refreshDashboard();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setDisconnectId(null);
    }
  };

  const filteredCodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return connectionCodes
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((c) => {
        const st = getDisplayStatus(c);
        if (statusFilter !== 'all' && st !== statusFilter) return false;
        if (!q) return true;
        const tch = teachers.find((t) => t.id === c.teacherId);
        const grp = groups.find((g) => g.id === c.groupId);
        return (
          c.code.toLowerCase().includes(q) ||
          c.note.toLowerCase().includes(q) ||
          (tch?.fullName || '').toLowerCase().includes(q) ||
          (grp?.name || '').toLowerCase().includes(q)
        );
      });
  }, [connectionCodes, teachers, groups, search, statusFilter]);

  const activeCount = connectionCodes.filter((c) => getDisplayStatus(c) === 'active').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Link2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            Ustoz–o'quvchi ulanish kodlari
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Yangi unikal 6 belgili ulanish kodi yarating. O'quvchi ushbu kodni o'z kabinetida kiritib, ustozga (va ixtiyoriy guruhga) avtomatik ulanadi.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="glass-panel rounded-xl px-4 py-2.5">
            <span className="text-slate-500 dark:text-slate-400">Faol kodlar:</span>{' '}
            <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {activeCount}
            </span>
          </div>
          <div className="glass-panel rounded-xl px-4 py-2.5">
            <span className="text-slate-500 dark:text-slate-400">Ulanishlar:</span>{' '}
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {connections.length}
            </span>
          </div>
        </div>
      </div>

      {/* Generator Card */}
      <form onSubmit={handleGenerate} className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Yangi ulanish kodi yaratish
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Format: 6 ta harf/raqam (masalan: K7M4P9)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {canChooseTeacher && (
            <Field label="Ustoz" required>
              <select
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
                className={selectCls}
                disabled={activeTeachers.length === 0}
              >
                {activeTeachers.length === 0 ? (
                  <option value="">Faol ustoz mavjud emas</option>
                ) : (
                  activeTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.role === 'super_teacher' ? 'Katta ustoz' : 'Ustoz'})
                    </option>
                  ))
                )}
              </select>
            </Field>
          )}

          <Field label="Guruh (ixtiyoriy)">
            <select
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              className={selectCls}
            >
              <option value="">Guruhsiz (faqat ustozga ulash)</option>
              {availableGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.room})
                </option>
              ))}
            </select>
          </Field>

          <Field label="Foydalanish turi">
            <select
              value={usageType}
              onChange={(e) => setUsageType(e.target.value as ConnectionCodeUsageType)}
              className={selectCls}
            >
              <option value="single">Bir martalik (1 o'quvchi)</option>
              <option value="multi">Ko'p martalik (sinf/guruh uchun)</option>
            </select>
          </Field>

          {usageType === 'multi' && (
            <Field label="Maksimal foydalanish soni" required>
              <input
                type="number"
                min={2}
                max={500}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                className={inputCls}
                required
              />
            </Field>
          )}

          <Field label="Amal qilish muddati">
            <select
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              className={selectCls}
            >
              <option value="1">1 kun</option>
              <option value="7">7 kun</option>
              <option value="30">30 kun</option>
              <option value="90">90 kun</option>
              <option value="">Muddatsiz (bekor qilinguncha)</option>
            </select>
          </Field>

          <Field label="Izoh (ixtiyoriy)">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Masalan: Frontend kechki guruh"
              maxLength={160}
              className={inputCls}
            />
          </Field>
        </div>

        {formError && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 text-sm text-rose-700 dark:text-rose-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ulanish kodi 6 xonali kirish kodidan alohida saqlanadi va o'quvchi tizimga kirish ma'lumotlariga ta'sir qilmaydi.
          </p>
          <button
            type="submit"
            disabled={creating || (canChooseTeacher && activeTeachers.length === 0)}
            className={primaryBtnCls}
          >
            <Plus className="w-4 h-4" />
            {creating ? 'Yaratilmoqda...' : 'Kod yaratish'}
          </button>
        </div>
      </form>

      {/* Newly Created Code Highlight */}
      {lastCreated && (
        <div className="glass-panel rounded-2xl p-6 border-emerald-500/40 success-bloom flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
              Yangi ulanish kodi muvaffaqiyatli saqlandi
            </div>
            <div className="font-mono text-3xl font-bold tracking-[0.22em] text-slate-900 dark:text-white">
              {lastCreated.code}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Ustoz: {teachers.find((t) => t.id === lastCreated.teacherId)?.fullName || '—'}
              {lastCreated.groupId
                ? ` · Guruh: ${groups.find((g) => g.id === lastCreated.groupId)?.name || '—'}`
                : ' · Guruhsiz ulanish'}
              {' · '}
              {lastCreated.usageType === 'single'
                ? '1 martalik'
                : `${lastCreated.maxUses} nafargacha`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyCode(lastCreated.id, lastCreated.code)}
            className={secondaryBtnCls}
          >
            {copiedId === lastCreated.id ? (
              <>
                <Check className="w-4 h-4 text-emerald-500" />
                Nusxalandi
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Kodni nusxalash
              </>
            )}
          </button>
        </div>
      )}

      {/* Codes Table */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Yaratilgan kodlar ({filteredCodes.length})
          </h3>
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-60">
              <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Kod, ustoz yoki guruh..."
                className={`${inputCls} ps-9`}
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className={`${selectCls} w-auto`}
            >
              <option value="all">Barcha holatlar</option>
              <option value="active">Faol</option>
              <option value="used">Ishlatilgan</option>
              <option value="expired">Muddati tugagan</option>
              <option value="revoked">Bekor qilingan</option>
            </select>
          </div>
        </div>

        {filteredCodes.length === 0 ? (
          <EmptyState
            title="Ulanish kodlari mavjud emas"
            description="Yuqoridagi forma orqali birinchi ulanish kodini yarating va o'quvchilarga yuboring."
          />
        ) : (
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-start">
                <thead className="border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 bg-slate-900/[0.03] dark:bg-white/[0.02]">
                  <tr>
                    <th className="px-5 py-3.5 font-medium">Kod</th>
                    <th className="px-5 py-3.5 font-medium">Ustoz</th>
                    <th className="px-5 py-3.5 font-medium">Guruh</th>
                    <th className="px-5 py-3.5 font-medium">Foydalanish</th>
                    <th className="px-5 py-3.5 font-medium">Muddat</th>
                    <th className="px-5 py-3.5 font-medium">Holat</th>
                    <th className="px-5 py-3.5 font-medium text-end">Amal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                  {filteredCodes.map((c) => {
                    const st = getDisplayStatus(c);
                    const meta = statusMeta(st);
                    const tch = teachers.find((t) => t.id === c.teacherId);
                    const grp = groups.find((g) => g.id === c.groupId);
                    return (
                      <tr key={c.id} className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.02]">
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold tracking-[0.12em] text-slate-900 dark:text-white">
                              {c.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyCode(c.id, c.code)}
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                              title="Kodni nusxalash"
                            >
                              {copiedId === c.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          {c.note && (
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-[180px] truncate">
                              {c.note}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {tch?.fullName || '—'}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {grp?.name || <span className="text-slate-400">Guruhsiz</span>}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                          {c.usedCount} / {c.maxUses}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {c.expiresAt ? formatUzDateTime(c.expiresAt) : 'Muddatsiz'}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-medium border ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-end whitespace-nowrap">
                          {st === 'active' || st === 'expired' ? (
                            <button
                              type="button"
                              onClick={() => setRevokeTarget(c)}
                              className="inline-flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Bekor qilish
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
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

      {/* Connected Students List */}
      <div className="space-y-4">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          Kod orqali ulangan o'quvchilar ({connections.length})
        </h3>
        {connections.length === 0 ? (
          <EmptyState
            title="Hali kod orqali ulanish bo'lmagan"
            description="O'quvchilar yaratilgan ulanish kodini kiritganidan so'ng barcha bog'lanishlar shu yerda ko'rinadi."
          />
        ) : (
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-start">
                <thead className="border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 bg-slate-900/[0.03] dark:bg-white/[0.02]">
                  <tr>
                    <th className="px-5 py-3.5 font-medium">O'quvchi</th>
                    <th className="px-5 py-3.5 font-medium">Ustoz</th>
                    <th className="px-5 py-3.5 font-medium">Guruh</th>
                    <th className="px-5 py-3.5 font-medium">Kod</th>
                    <th className="px-5 py-3.5 font-medium">Ulangan vaqt</th>
                    <th className="px-5 py-3.5 font-medium text-end">Amal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                  {connections.map((conn) => {
                    const stu = students.find((s) => s.id === conn.studentId);
                    const tch = teachers.find((t) => t.id === conn.teacherId);
                    const grp = groups.find((g) => g.id === conn.groupId);
                    return (
                      <tr key={conn.id} className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.02]">
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {stu?.fullName || '—'}
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {stu?.studentCode || ''}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {tch?.fullName || '—'}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {grp?.name || <span className="text-slate-400">Guruhsiz</span>}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                          {conn.code}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {formatUzDateTime(conn.connectedAt)}
                        </td>
                        <td className="px-5 py-3.5 text-end whitespace-nowrap">
                          <button
                            type="button"
                            disabled={disconnectId === conn.id}
                            onClick={() => handleDisconnect(conn.id)}
                            className="inline-flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer disabled:opacity-50"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                            Uzish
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

      {/* Revoke Confirmation Modal */}
      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Ulanish kodini bekor qilish"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            <span className="font-mono font-semibold text-slate-900 dark:text-white">
              {revokeTarget?.code}
            </span>{' '}
            kodi bekor qilingach, yangi o'quvchilar undan foydalana olmaydi. Avval ulangan o'quvchilar o'z joyida qoladi.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRevokeTarget(null)}
              className={secondaryBtnCls}
            >
              Bekor
            </button>
            <button
              type="button"
              disabled={revoking}
              onClick={handleRevoke}
              className={dangerBtnCls}
            >
              <Trash2 className="w-4 h-4" />
              {revoking ? 'Bekor qilinmoqda...' : 'Tasdiqlash'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
