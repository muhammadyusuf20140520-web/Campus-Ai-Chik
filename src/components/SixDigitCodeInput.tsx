import React, { useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function SixDigitCodeInput({
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  maskedByDefault = true,
  idPrefix = 'code-digit',
  onComplete,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  maskedByDefault?: boolean;
  idPrefix?: string;
  onComplete?: (code: string) => void;
}) {
  const [masked, setMasked] = useState(maskedByDefault);
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const setCode = (raw: string, focusIndex?: number) => {
    const clean = raw.replace(/\D/g, '').slice(0, 6);
    onChange(clean);
    if (typeof focusIndex === 'number') {
      const clamped = Math.max(0, Math.min(5, focusIndex));
      refs.current[clamped]?.focus();
    }
    if (clean.length === 6 && onComplete) {
      onComplete(clean);
    }
  };

  const handleChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const onlyDigits = e.target.value.replace(/\D/g, '');
    if (!onlyDigits) {
      const next = digits.slice();
      next[index] = '';
      setCode(next.join(''));
      return;
    }

    if (onlyDigits.length > 1) {
      const next = digits.slice();
      for (let i = 0; i < onlyDigits.length && index + i < 6; i += 1) {
        next[index + i] = onlyDigits[i];
      }
      const joined = next.join('');
      const targetFocus = Math.min(5, index + onlyDigits.length);
      setCode(joined, joined.length === 6 ? 5 : targetFocus);
      return;
    }

    const next = digits.slice();
    next[index] = onlyDigits[0];
    const joined = next.join('');
    setCode(joined, index < 5 ? index + 1 : 5);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const next = digits.slice();
        next[index] = '';
        onChange(next.join(''));
      } else if (index > 0) {
        const next = digits.slice();
        next[index - 1] = '';
        onChange(next.join(''));
        refs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      refs.current[index - 1]?.focus();
      e.preventDefault();
    } else if (e.key === 'ArrowRight' && index < 5) {
      refs.current[index + 1]?.focus();
      e.preventDefault();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    setCode(pasted, Math.min(5, pasted.length - 1));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-center gap-2 sm:gap-2.5" dir="ltr">
        {digits.map((digit, index) => (
          <input
            key={index}
            id={`${idPrefix}-${index}`}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type={masked ? 'password' : 'text'}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            autoFocus={autoFocus && index === 0}
            disabled={disabled}
            value={digit}
            aria-label={`${index + 1}-raqam`}
            onChange={(e) => handleChange(index, e)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.currentTarget.select()}
            className={`theme-code-box w-11 h-14 sm:w-12 sm:h-15 rounded-2xl border text-center font-mono text-2xl font-bold focus:outline-none transition-all duration-150 disabled:opacity-50 ${
              digit ? 'theme-code-box-filled digit-pop' : ''
            }`}
          />
        ))}
      </div>
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setMasked((m) => !m)}
          className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          {masked ? (
            <>
              <Eye className="w-3.5 h-3.5" />
              Kodni ko'rsatish
            </>
          ) : (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              Kodni yashirish
            </>
          )}
        </button>
      </div>
    </div>
  );
}
