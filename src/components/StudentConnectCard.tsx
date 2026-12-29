import React, { useState } from 'react';
import { CheckCircle2, Link2, ShieldAlert, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { GroupRecord, PublicTeacher } from '../shared/types.ts';
import { inputCls, primaryBtnCls } from './ui.tsx';

export function StudentConnectCard() {
  const { snapshot, token, refreshDashboard, showToast } = useApp();
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const teachers = snapshot?.teachers || [];
  const groups = snapshot?.groups || [];
  const connections = snapshot?.connections || [];

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    const normalized = code.replace(/\s|-/g, '').trim().toUpperCase();
    if (!normalized) {
      setError('Ulanish kodini kiriting.');
      return;
    }
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(normalized)) {
      setError(
        "Ulanish kodi noto'g'ri formatda. Kod 6 ta harf va raqamdan iborat bo'lishi kerak (masalan: K7M4P9).",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        teacher: PublicTeacher;
        group: GroupRecord | null;
      }>('/api/connections/redeem', {
        method: 'POST',
        body: { code: normalized },
        token,
      });
      const msg = res.group
        ? `Siz ustoz ${res.teacher.fullName}ga va "${res.group.name}" guruhiga muvaffaqiyatli ulandingiz!`
        : `Siz ustoz ${res.teacher.fullName}ga muvaffaqiyatli ulandingiz!`;
      setSuccessMsg(msg);
      setCode('');
      showToast(msg, 'success');
      await refreshDashboard();
    } catch (err) {
      setError((err as Error).message || "Ulanishda xatolik yuz berdi. Qayta urinib ko'ring.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Link2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Ustozga ulanish
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Ustozingiz bergan 6 belgili ulanish kodini kiriting va hisobingizni bog'lang.
          </p>
        </div>
      </div>

      <form onSubmit={handleConnect} className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8));
            if (error) setError('');
          }}
          placeholder="Masalan: K7M4P9"
          autoComplete="off"
          spellCheck={false}
          className={`${inputCls} font-mono uppercase tracking-[0.2em] text-base sm:max-w-xs`}
        />
        <button type="submit" disabled={submitting} className={primaryBtnCls}>
          <Link2 className="w-4 h-4" />
          {submitting ? 'Tekshirilmoqda...' : 'Ulanish'}
        </button>
      </form>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 text-sm text-rose-700 dark:text-rose-200 flex items-start gap-2.5 shake-error">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/35 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5 success-bloom">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {teachers.length > 0 && (
        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 space-y-3">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Biriktirilgan ustozlar ({teachers.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {teachers.map((teacher) => {
              const viaCode = connections.some((c) => c.teacherId === teacher.id);
              const viaGroups = groups.filter((g) => g.teacherId === teacher.id);
              return (
                <div
                  key={teacher.id}
                  className="rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      {teacher.fullName}
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md border bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                      {viaCode && viaGroups.length > 0
                        ? 'Kod + Guruh'
                        : viaCode
                          ? 'Kod orqali'
                          : 'Guruh'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {teacher.specialty}
                  </div>
                  {viaGroups.length > 0 && (
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      Guruh: {viaGroups.map((g) => g.name).join(', ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
