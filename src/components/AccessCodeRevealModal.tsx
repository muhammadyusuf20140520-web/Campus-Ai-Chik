import { useState } from 'react';
import { Check, Copy, KeyRound, ShieldAlert } from 'lucide-react';
import { Modal, primaryBtnCls, secondaryBtnCls } from './ui.tsx';

export function AccessCodeRevealModal({
  open,
  onClose,
  title,
  accountName,
  roleLabel,
  accessCode,
  note,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  accountName: string;
  roleLabel: string;
  accessCode: string;
  note?: string;
}) {
  const [copied, setCopied] = useState(false);

  const formatted =
    accessCode.length === 6 ? `${accessCode.slice(0, 3)} ${accessCode.slice(3)}` : accessCode;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(accessCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored cleanly if clipboard unavailable in sandbox
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <div className="space-y-5 success-bloom">
        <div className="rounded-2xl theme-input border p-4 text-center space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">{roleLabel}</div>
          <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {accountName}
          </div>
        </div>

        <div className="rounded-2xl theme-reveal-box p-6 text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium theme-accent-text">
            <KeyRound className="w-4 h-4" />
            Olti xonali kirish kodi
          </div>
          <div
            dir="ltr"
            className="font-mono text-4xl font-bold tracking-[0.22em] text-slate-900 dark:text-white tabular-nums select-all"
          >
            {formatted}
          </div>
          <button type="button" onClick={handleCopy} className={`${secondaryBtnCls} text-xs py-2`}>
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                Nusxa olindi
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Kodni nusxalash
              </>
            )}
          </button>
        </div>

        <div className="flex items-start gap-3 rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>
            {note ||
              "Ushbu 6 xonali kod xavfsizlik sababli faqat bir marta ko'rsatiladi. Uni nusxalab oling va egasiga xavfsiz yetkazing."}
          </span>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className={`${primaryBtnCls} accent-glow w-full py-2.5`}
          >
            Tushunarli, saqlab oldim
          </button>
        </div>
      </div>
    </Modal>
  );
}
