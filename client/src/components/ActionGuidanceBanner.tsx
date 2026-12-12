import React from 'react';
import { ArrowRight, CheckCircle2, AlertTriangle, Info } from 'lucide-react';

export interface GuidanceAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
}

interface ActionGuidanceBannerProps {
  tone?: 'info' | 'warning' | 'success';
  title: string;
  summary: string;
  bullets?: string[];
  actions?: GuidanceAction[];
}

const TONE_STYLES = {
  info: {
    wrapper: 'border-slate-800 bg-[#12161f] border-l-amber-500',
    iconColor: 'text-amber-400',
    Icon: Info
  },
  warning: {
    wrapper: 'border-amber-500/30 bg-[#171510] border-l-amber-400',
    iconColor: 'text-amber-400',
    Icon: AlertTriangle
  },
  success: {
    wrapper: 'border-emerald-500/30 bg-[#0f1714] border-l-emerald-400',
    iconColor: 'text-emerald-400',
    Icon: CheckCircle2
  }
};

/**
 * Faixa sóbria de orientação contextual ("O que fazer com estas informações")
 * seguindo as diretrizes de design funcional (sem cards aninhados excessivos ou decoração supérflua).
 */
export const ActionGuidanceBanner: React.FC<ActionGuidanceBannerProps> = ({
  tone = 'info',
  title,
  summary,
  bullets,
  actions
}) => {
  const { wrapper, iconColor, Icon } = TONE_STYLES[tone];

  return (
    <section
      className={`rounded-xl border border-l-[3px] px-4 py-3.5 ${wrapper}`}
      aria-label={title}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
          <div className="min-w-0 space-y-1">
            <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
            <p className="text-xs leading-relaxed text-slate-300">{summary}</p>
            {bullets && bullets.length > 0 && (
              <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
                {bullets.map((b, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    <span className="h-1 w-1 rounded-full bg-amber-400/80" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {actions && actions.length > 0 && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions.map((act) => (
              <button
                key={act.label}
                type="button"
                onClick={act.onClick}
                className={
                  act.variant === 'primary'
                    ? 'btn-primary py-1.5 text-xs'
                    : 'btn-ghost py-1.5 text-xs'
                }
              >
                {act.label}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
