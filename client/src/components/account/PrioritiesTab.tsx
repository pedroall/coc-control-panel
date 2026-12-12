import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarCheck, Play, SlidersHorizontal } from 'lucide-react';
import type { ClashAccount, PriorityRecommendation, PriorityWeights } from '@coc-panel/shared';
import { api, type AccountInsightsResponse } from '../../api/client';
import { GameIcon } from '../GameIcon';
import { ActionGuidanceBanner } from '../ActionGuidanceBanner';
import { MagicUpgradeButton } from '../MagicUpgradeButton';
import { CATEGORY_LABELS_PT, normalizeSearch, UniversalFilterBar } from '../FilterableSelectors';

interface PrioritiesTabProps {
  insights: AccountInsightsResponse;
  accounts: ClashAccount[];
  onSelectAccount: (accountId: string) => void;
  onRefresh: () => void;
}

function fmtCost(cost: number, resource: string) {
  if (resource === 'dark_elixir') return `${Math.round(cost / 1000)}k EN`;
  if (cost >= 1_000_000) return `${(cost / 1_000_000).toFixed(1)}M`;
  return `${Math.round(cost / 1000)}k`;
}

function fmtHours(h: number) {
  if (h >= 24) {
    const d = Math.floor(h / 24);
    const rem = Math.round(h % 24);
    return rem > 0 ? `${d}d ${rem}h` : `${d}d`;
  }
  return `${h}h`;
}

export const PrioritiesTab: React.FC<PrioritiesTabProps> = ({
  insights,
  accounts,
  onSelectAccount,
  onRefresh
}) => {
  const { account, priorities } = insights;
  const [subTab, setSubTab] = useState<'builders' | 'lab' | 'pets'>('builders');
  const [typeFilter, setTypeFilter] = useState('all');
  const [nameQuery, setNameQuery] = useState('');
  const [showSliders, setShowSliders] = useState(false);
  const [weights, setWeights] = useState<PriorityWeights>(account.priorityWeights);
  const [savingWeights, setSavingWeights] = useState(false);

  const list: PriorityRecommendation[] = useMemo(() => {
    const q = normalizeSearch(nameQuery);
    return priorities[subTab].filter((rec) => {
      if (typeFilter !== 'all' && rec.category !== typeFilter) return false;
      if (q && !normalizeSearch(rec.namePt).includes(q)) return false;
      return true;
    });
  }, [priorities, subTab, typeFilter, nameQuery]);

  const handleStartUpgrade = async (rec: PriorityRecommendation) => {
    await api.addUpgrade(account.id, {
      entityId: rec.entityId,
      toLevel: rec.nextLevel,
      durationHours: rec.durationHours
    });
    onRefresh();
  };

  const handleSaveWeights = async () => {
    setSavingWeights(true);
    try {
      await api.updateAccount(account.id, { priorityWeights: weights });
      onRefresh();
    } finally {
      setSavingWeights(false);
    }
  };

  const bestWindowFit = list.find((r) => r.fitsNextWindow);
  const topOne = list[0];

  return (
    <div className="space-y-4">
      <ActionGuidanceBanner
        tone={topOne?.cwlBlocked ? 'warning' : 'info'}
        title="Como usar esta fila de prioridades"
        summary={
          topOne
            ? `No modo ${account.style === 'coringa' ? 'Coringa' : 'Normal'} (${account.armyFocus === 'flying' ? 'Aéreo' : account.armyFocus === 'ground' ? 'Terrestre' : 'Misto'}), o melhor passo agora nesta aba é ${topOne.namePt} → Nv.${topOne.nextLevel} (${fmtHours(topOne.durationHours)}).${bestWindowFit && bestWindowFit.entityId !== topOne.entityId ? ` Se quiser evitar construtor parado fora de hora, "${bestWindowFit.namePt}" encaixa direto em ${bestWindowFit.fitsWindowLabel}.` : ''}`
            : 'Todas as melhorias desta categoria estão no nível máximo do seu Centro de Vila.'
        }
        bullets={[
          'Clique em "Iniciar" ao lado de qualquer item para abrir o timer imediatamente.',
          'Ajuste "Personalizar Pesos" se quiser priorizar mais Heróis, Ofensiva ou Encaixe na Agenda.'
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['builders', `Construtores & Heróis (${priorities.builders.length})`],
              ['lab', `Laboratório (${priorities.lab.length})`],
              ['pets', `Pets (${priorities.pets.length})`]
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSubTab(key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                subTab === key
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-obsidian-900 text-slate-300 border border-slate-800 hover:border-amber-500/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={() => setShowSliders((s) => !s)}
          className="btn-ghost text-xs"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Personalizar Pesos ({account.style === 'coringa' ? 'Coringa' : 'Normal'} •{' '}
          {account.armyFocus === 'flying'
            ? 'Aéreo'
            : account.armyFocus === 'ground'
              ? 'Terrestre'
              : 'Misto'}
          )
        </button>
      </div>

      {showSliders && (
        <div className="card-glass p-4 space-y-3 border-amber-500/30">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ['offense', 'Ofensiva'],
                ['heroes', 'Heróis'],
                ['coreDefenses', 'Defesas Core'],
                ['lightDefenses', 'Defesas Leves'],
                ['resources', 'Depósitos'],
                ['shortUpgrades', 'Encaixe na Agenda (Anti-Idle)']
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <div className="flex justify-between text-xs text-slate-300">
                  <span>{label}</span>
                  <strong className="text-amber-400">{weights[k]}/10</strong>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={weights[k]}
                  onChange={(e) => setWeights((prev) => ({ ...prev, [k]: Number(e.target.value) }))}
                  className="w-full accent-amber-500"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <button onClick={handleSaveWeights} disabled={savingWeights} className="btn-gold text-xs py-1.5">
              {savingWeights ? 'Recalculando...' : 'Aplicar Pesos'}
            </button>
          </div>
        </div>
      )}

      <UniversalFilterBar
        accounts={accounts}
        accountFilter={account.id}
        onAccountFilterChange={(id) => {
          if (id !== 'all' && id !== account.id) onSelectAccount(id);
        }}
        typeFilter={typeFilter}
        onTypeFilterChange={setTypeFilter}
        nameQuery={nameQuery}
        onNameQueryChange={setNameQuery}
        namePlaceholder="Filtrar prioridades por nome..."
        typeOptions={[
          { value: 'all', label: 'Todos os Tipos' },
          ...Object.entries(CATEGORY_LABELS_PT)
            .filter(([k]) => k !== 'equipment')
            .map(([value, label]) => ({ value, label }))
        ]}
      />

      {list.length === 0 ? (
        <div className="card-glass p-8 text-center text-sm text-slate-400">
          Tudo maximizado para o CV {account.townHall} nesta categoria (ou desbloqueia em CV superior)!
        </div>
      ) : (
        <div className="space-y-2.5">
          {list.map((rec, idx) => (
            <div
              key={rec.entityId}
              className={`card-glass flex flex-col gap-3 p-3.5 lg:flex-row lg:items-center lg:justify-between ${
                rec.cwlBlocked ? 'border-rose-500/40 bg-rose-950/15' : ''
              }`}
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-obsidian-950 text-xs font-black text-amber-400 border border-slate-800 num-tabular">
                  #{idx + 1}
                </div>
                <GameIcon entityId={rec.entityId} size={42} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-bold text-sm text-slate-100 leading-snug">{rec.namePt}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-amber-300 font-semibold whitespace-nowrap num-tabular">
                      Nv.{rec.currentLevel} → {rec.nextLevel} / {rec.maxLevelForTh}
                    </span>
                    {rec.thUpgradePrereq && (
                      <span className="rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 whitespace-nowrap">
                        Prereq. CV
                      </span>
                    )}
                    {rec.manualPriority !== undefined && (
                      <span className="rounded bg-cyan-500/15 border border-cyan-500/30 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300 whitespace-nowrap">
                        Manual {rec.manualPriority}/10
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 num-tabular">
                    <span>⏱ {fmtHours(rec.durationHours)}</span>
                    <span
                      className={
                        rec.resource === 'dark_elixir'
                          ? 'text-indigo-300 font-medium'
                          : rec.resource === 'elixir'
                            ? 'text-fuchsia-300 font-medium'
                            : 'text-amber-300 font-medium'
                      }
                    >
                      {fmtCost(rec.cost, rec.resource)}
                    </span>
                    {rec.fitsNextWindow && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] text-emerald-300">
                        <CalendarCheck className="h-3 w-3 shrink-0" /> Encaixa: {rec.fitsWindowLabel}
                      </span>
                    )}
                    {rec.cwlBlocked && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                        <AlertTriangle className="h-3 w-3 shrink-0" /> CWL Ativa
                      </span>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-slate-400">
                    {rec.reasons.slice(0, 2).join(' • ')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 lg:border-t-0 lg:pt-0 lg:justify-end lg:shrink-0">
                <div className="flex items-baseline gap-1.5 rounded-lg border border-slate-800 bg-obsidian-950/70 px-2.5 py-1 lg:flex-col lg:items-end lg:gap-0 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:mr-1">
                  <span className="text-sm font-black text-amber-400 num-tabular leading-tight">
                    {rec.score}
                  </span>
                  <span className="text-[10px] uppercase tracking-wide text-slate-500">Score</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MagicUpgradeButton
                    account={account}
                    entityId={rec.entityId}
                    targetLevel={rec.nextLevel}
                    onApplied={onRefresh}
                  />
                  <button
                    onClick={() => handleStartUpgrade(rec)}
                    className="btn-ghost py-1.5 text-xs whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5 text-emerald-400" /> Iniciar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
