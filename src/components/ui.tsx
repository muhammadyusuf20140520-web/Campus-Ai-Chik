import React, { useState } from 'react';
import { X, AlertCircle, CheckCircle2, Info, Eye, EyeOff } from 'lucide-react';
import type { ToastMessage } from '../context/AppContext.tsx';

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <div
        className={`flex items-center justify-center glass-panel text-slate-800 dark:text-slate-100 ${className}`}
      >
        <span className="font-display text-sm font-medium tracking-wide px-4 text-center">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 dark:bg-black/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal-enter w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-3xl theme-modal border shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200/80 dark:border-white/10">
          <div>
            <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
        {label}
        {required && <span className="text-rose-500 dark:text-rose-400 ml-1">*</span>}
      </span>
      {children}
      {error && <span className="block text-xs text-rose-600 dark:text-rose-400">{error}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-xl theme-input border px-3.5 py-2.5 text-sm focus:outline-none transition-all duration-150';

export const selectCls =
  'w-full rounded-xl theme-input border px-3.5 py-2.5 text-sm focus:outline-none transition-all duration-150';

export function PasswordInput({
  value,
  onChange,
  placeholder,
  autoComplete,
  id,
  name,
  disabled,
  className = '',
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  autoComplete?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        className={`${inputCls} pe-11 ${className}`}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Parolni yashirish' : "Parolni ko'rsatish"}
        title={visible ? 'Parolni yashirish' : "Parolni ko'rsatish"}
        className="absolute end-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

export const primaryBtnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl primary-gradient px-5 py-2.5 text-sm font-semibold text-white transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0';

export const secondaryBtnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.06] border border-slate-300/80 dark:border-white/15 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.12] hover:border-slate-400/70 dark:hover:border-white/25 transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0';

export const dangerBtnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer whitespace-nowrap shrink-0';

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass-panel rounded-3xl border-dashed px-6 py-12 text-center">
      <h4 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        {title}
      </h4>
      <p className="mt-2 max-w-md mx-auto text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 max-w-sm w-[calc(100%-2.5rem)] pointer-events-none">
      {toasts.map((t) => {
        const Icon =
          t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? AlertCircle : Info;
        const tone =
          t.kind === 'success'
            ? 'border-emerald-500/45 bg-emerald-50/95 dark:bg-[#071813]/92 text-emerald-900 dark:text-emerald-100'
            : t.kind === 'error'
              ? 'border-rose-500/45 bg-rose-50/95 dark:bg-[#1B1014]/92 text-rose-900 dark:text-rose-100'
              : 'border-amber-500/45 bg-amber-50/95 dark:bg-[#181409]/92 text-amber-900 dark:text-amber-50';
        return (
          <div
            key={t.id}
            className={`modal-enter pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl ${tone}`}
          >
            <Icon className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-sm leading-snug flex-1">{t.text}</p>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Yopish"
              className="opacity-70 hover:opacity-100 cursor-pointer transition-opacity"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function MetricBlock({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="glass-panel glass-panel-hover rounded-2xl p-5">
      <div className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</div>
      <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
        {value}
      </div>
      {hint && (
        <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{hint}</div>
      )}
    </div>
  );
}
