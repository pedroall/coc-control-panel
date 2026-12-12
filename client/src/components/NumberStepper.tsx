import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

export interface NumberStepperProps {
  value: number | null;
  onChange: (next: number) => void;
  /** Usado apenas quando allowEmpty=true (ex: campo opcional de horas) */
  onChangeNullable?: (next: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  allowEmpty?: boolean;
  placeholder?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  ariaLabel?: string;
  suffix?: string;
  valueClassName?: string;
  className?: string;
}

function roundStep(val: number, step: number): number {
  const decimals = String(step).includes('.') ? String(step).split('.')[1].length : 0;
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function clamp(val: number, min?: number, max?: number): number {
  let out = val;
  if (min !== undefined && out < min) out = min;
  if (max !== undefined && out > max) out = max;
  return out;
}

/**
 * Campo numérico ergonômico para PC e Mobile com botões [-] e [+] nas laterais
 * e correção definitiva do bug do "0" (digitar um número substitui o 0 ao invés de virar "05").
 */
export const NumberStepper: React.FC<NumberStepperProps> = ({
  value,
  onChange,
  onChangeNullable,
  min = 0,
  max,
  step = 1,
  allowEmpty = false,
  placeholder,
  size = 'md',
  disabled = false,
  ariaLabel,
  suffix,
  valueClassName = 'text-slate-100',
  className = ''
}) => {
  const allowDecimal = step < 1 || !Number.isInteger(step);
  const formatVal = (v: number | null) => (v === null || Number.isNaN(v) ? '' : String(v));

  const [draft, setDraft] = useState<string>(() => formatVal(value));
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focused) {
      setDraft(formatVal(value));
    }
  }, [value, focused]);

  const numericCurrent = value === null || Number.isNaN(value) ? null : value;

  const commitNumber = (nextVal: number) => {
    const clamped = clamp(roundStep(nextVal, step), min, max);
    setDraft(String(clamped));
    onChange(clamped);
    onChangeNullable?.(clamped);
  };

  const handleStep = (direction: -1 | 1) => {
    if (disabled) return;
    const base =
      numericCurrent !== null
        ? numericCurrent
        : direction > 0
          ? (min ?? 0)
          : (min ?? 0);
    const target =
      numericCurrent === null && direction > 0
        ? Math.max(min ?? 0, step)
        : base + direction * step;
    commitNumber(target);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;

    // Aceita vírgula como separador decimal no teclado mobile PT-BR
    if (allowDecimal) {
      raw = raw.replace(/,/g, '.');
      raw = raw.replace(/[^0-9.]/g, '');
      const firstDot = raw.indexOf('.');
      if (firstDot !== -1) {
        raw = raw.slice(0, firstDot + 1) + raw.slice(firstDot + 1).replace(/\./g, '');
      }
    } else {
      raw = raw.replace(/[^0-9]/g, '');
    }

    // Correção definitiva do bug do "0":
    // Se estava "0" e o usuário digitou "5" (mesmo com cursor à direita no mobile -> "05"),
    // remove os zeros à esquerda automaticamente para ficar "5" (preservando "0." em decimais).
    if (raw.length > 1 && raw.startsWith('0') && !raw.startsWith('0.')) {
      raw = raw.replace(/^0+/, '') || '0';
    }

    setDraft(raw);

    if (raw === '' || raw === '.') {
      if (allowEmpty) {
        onChangeNullable?.(null);
      }
      return;
    }

    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) {
      const bounded = max !== undefined && parsed > max ? max : parsed;
      if (max !== undefined && parsed > max) {
        setDraft(String(max));
      }
      onChange(bounded);
      onChangeNullable?.(bounded);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    // Ao focar num campo com "0", seleciona tudo para sobrescrever imediatamente no PC e mobile
    if (e.currentTarget.value === '0') {
      requestAnimationFrame(() => {
        e.currentTarget?.select();
      });
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (draft.trim() === '' || draft === '.') {
      if (allowEmpty) {
        setDraft('');
        onChangeNullable?.(null);
        return;
      }
      const fallback = min ?? 0;
      commitNumber(fallback);
      return;
    }

    const parsed = Number(draft);
    if (Number.isNaN(parsed)) {
      const fallback = numericCurrent ?? min ?? 0;
      commitNumber(fallback);
      return;
    }

    commitNumber(parsed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      handleStep(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      handleStep(-1);
    }
  };

  const atMin =
    disabled ||
    (numericCurrent !== null && min !== undefined && numericCurrent <= min) ||
    (numericCurrent === null && !allowEmpty && min !== undefined && min <= 0);
  const atMax = disabled || (numericCurrent !== null && max !== undefined && numericCurrent >= max);

  const isSm = size === 'sm';
  const heightCls = isSm ? 'h-[34px]' : 'h-10';
  const btnCls = isSm ? 'w-8 text-xs' : 'w-10 text-sm';
  const iconCls = isSm ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const inputTextCls = isSm ? 'text-xs px-1' : 'text-sm px-2';

  return (
    <div
      className={`inline-flex items-stretch overflow-hidden rounded-lg border border-slate-800 bg-[#0d1017] transition-colors focus-within:border-amber-500/70 focus-within:ring-2 focus-within:ring-amber-500/20 ${heightCls} ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
    >
      <button
        type="button"
        disabled={atMin}
        onClick={() => handleStep(-1)}
        aria-label={ariaLabel ? `Diminuir ${ariaLabel}` : 'Diminuir'}
        className={`flex shrink-0 items-center justify-center border-r border-slate-800/90 bg-[#141923] text-slate-300 transition-colors hover:bg-[#1c2331] hover:text-amber-300 active:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-35 ${btnCls}`}
      >
        <Minus className={iconCls} />
      </button>

      <div className="relative flex min-w-0 flex-1 items-center justify-center">
        <input
          ref={inputRef}
          type="text"
          inputMode={allowDecimal ? 'decimal' : 'numeric'}
          autoComplete="off"
          disabled={disabled}
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={draft}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className={`num-tabular h-full w-full min-w-[2.2rem] bg-transparent text-center font-semibold outline-none placeholder:font-normal placeholder:text-slate-500 ${inputTextCls} ${valueClassName}`}
        />
        {suffix && (
          <span className="pointer-events-none pr-1.5 text-[11px] font-medium text-slate-500 shrink-0">
            {suffix}
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={atMax}
        onClick={() => handleStep(1)}
        aria-label={ariaLabel ? `Aumentar ${ariaLabel}` : 'Aumentar'}
        className={`flex shrink-0 items-center justify-center border-l border-slate-800/90 bg-[#141923] text-slate-300 transition-colors hover:bg-[#1c2331] hover:text-amber-300 active:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-35 ${btnCls}`}
      >
        <Plus className={iconCls} />
      </button>
    </div>
  );
};
