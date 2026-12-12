import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarClock,
  Clock,
  Coins,
  RotateCcw,
  Save,
  ShoppingBag,
  Sparkles,
  TrendingUp
} from 'lucide-react';
import {
  HAMMER_COOLDOWN_DAYS,
  LEAGUE_MEDALS_CAP,
  type ClashAccount,
  type HammerCooldowns,
  type HammerType,
  type MagicInventory,
  type MagicItemType
} from '@coc-panel/shared';
import { api, type AccountInsightsResponse } from '../../api/client';
import { GameIcon } from '../GameIcon';
import { ActionGuidanceBanner } from '../ActionGuidanceBanner';
import { NumberStepper } from '../NumberStepper';
import { normalizeSearch, UniversalFilterBar } from '../FilterableSelectors';

interface MagicItemsTabProps {
  insights: AccountInsightsResponse;
  accounts: ClashAccount[];
  onSelectAccount: (accountId: string) => void;
  onRefresh: () => void;
}

const VERDICT_STYLE = {
  best_buy: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  good_buy: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  situational: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  avoid_now: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
};

export const MagicItemsTab: React.FC<MagicItemsTabProps> = ({
  insights,
  accounts,
  onSelectAccount,
  onRefresh
}) => {
  const { account, magicItems, leagueMedalsPlan } = insights;
  const [inventory, setInventory] = useState<MagicInventory>(account.magicItems);
  const [leagueMedals, setLeagueMedals] = useState<number>(account.leagueMedals ?? 0);
  const [estimatedCwlMedals, setEstimatedCwlMedals] = useState<number>(
    account.estimatedCwlMedals ?? 280
  );
  const [hammerCooldowns, setHammerCooldowns] = useState<HammerCooldowns>(
    account.hammerCooldowns ?? {}
  );
  const [typeFilter, setTypeFilter] = useState('all');
  const [nameQuery, setNameQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setInventory(account.magicItems);
    setLeagueMedals(account.leagueMedals ?? 0);
    setEstimatedCwlMedals(account.estimatedCwlMedals ?? 280);
    setHammerCooldowns(account.hammerCooldowns ?? {});
  }, [account.id, account.updatedAt]);

  const filteredMagic = useMemo(() => {
    const q = normalizeSearch(nameQuery);
    return magicItems.filter((rec) => {
      if (typeFilter === 'hammer' && !rec.itemType.startsWith('hammer_')) return false;
      if (typeFilter === 'book' && !rec.itemType.startsWith('book_')) return false;
      if (typeFilter === 'potion' && !rec.itemType.endsWith('_potion')) return false;
      if (typeFilter === 'owned' && (inventory[rec.itemType as MagicItemType] ?? 0) <= 0) return false;
      if (
        q &&
        !normalizeSearch(rec.itemNamePt).includes(q) &&
        !normalizeSearch(rec.targetEntityNamePt ?? '').includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [magicItems, typeFilter, nameQuery, inventory]);

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await api.updateAccount(account.id, {
        magicItems: inventory,
        leagueMedals: Math.max(0, Math.min(LEAGUE_MEDALS_CAP, leagueMedals)),
        estimatedCwlMedals: Math.max(0, estimatedCwlMedals),
        hammerCooldowns
      });
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  /** Registra uma compra da Loja da Liga: desconta medalhas, soma +1 no estoque e inicia cooldown de 7 dias se for Martelo */
  const handleRegisterLeaguePurchase = async (
    itemType: MagicItemType,
    medalCost: number,
    cooldownDays: number
  ) => {
    if (leagueMedals < medalCost) return;
    const nextMedals = Math.max(0, leagueMedals - medalCost);
    const nextInv: MagicInventory = {
      ...inventory,
      [itemType]: (inventory[itemType] ?? 0) + 1
    };
    const nextCooldowns: HammerCooldowns = { ...hammerCooldowns };
    if (cooldownDays > 0) {
      nextCooldowns[itemType as HammerType] = new Date(
        Date.now() + cooldownDays * 24 * 3600_000
      ).toISOString();
    }
    setSaving(true);
    try {
      await api.updateAccount(account.id, {
        leagueMedals: nextMedals,
        magicItems: nextInv,
        hammerCooldowns: nextCooldowns
      });
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleClearCooldown = async (hammer: HammerType) => {
    const next = { ...hammerCooldowns };
    delete next[hammer];
    setHammerCooldowns(next);
    await api.updateAccount(account.id, { hammerCooldowns: next });
    onRefresh();
  };

  const handleSetCustomCooldownDays = (hammer: HammerType, daysLeft: number) => {
    const next = { ...hammerCooldowns };
    if (daysLeft <= 0) {
      delete next[hammer];
    } else {
      next[hammer] = new Date(Date.now() + daysLeft * 24 * 3600_000).toISOString();
    }
    setHammerCooldowns(next);
  };

  const firstOwned = magicItems.find((m) => m.ownedCount > 0);

  return (
    <div className="space-y-6">
      <ActionGuidanceBanner
        tone={leagueMedalsPlan.overflowRisk ? 'warning' : 'info'}
        title="O que fazer com seus Itens Mágicos e Medalhas de Liga"
        summary={
          leagueMedalsPlan.overflowRisk
            ? leagueMedalsPlan.overflowWarningPt ?? leagueMedalsPlan.topRecommendationPt
            : `${leagueMedalsPlan.topRecommendationPt}${firstOwned?.targetEntityNamePt ? ` Do seu estoque atual, o maior retorno é ${firstOwned.itemNamePt} em ${firstOwned.targetEntityNamePt} Nv.${firstOwned.targetLevel}.` : ''}`
        }
        bullets={[
          `Ponto de equilíbrio atual (${account.buildersCount} construtores): Martelos de 120 medalhas superam Poções do Construtor acima de ${leagueMedalsPlan.builderPotionBreakevenDays} dias.`,
          'Sempre que comprar um Martelo na Loja da Liga, clique em "Registrar Compra" para iniciar o cooldown automático de 7 dias.'
        ]}
      />

      {/* ==================== PLANEJADOR ALGORÍTMICO DE MEDALHAS DE LIGA ==================== */}
      <div className="card-glass p-5 space-y-5 border-amber-500/35">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2.5 text-base font-bold text-amber-300">
              <GameIcon entityId="war_medals" size={28} title="Medalhas de Liga (CWL)" />
              Medalhas de Liga (CWL) — Planejador Algorítmico de Compras
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Horizonte ativo:{' '}
              <strong className="text-slate-200">
                {leagueMedalsPlan.evaluationMode === 'coringa_max_th19'
                  ? `Conta Coringa → avaliando retorno máximo até o CV ${leagueMedalsPlan.horizonTownHall}`
                  : `Conta Normal → avaliando teto de defesas/upgrades do CV atual (CV ${leagueMedalsPlan.horizonTownHall})`}
              </strong>{' '}
              • Equilíbrio Poção Construtor vs Martelo (120 med.):{' '}
              <strong className="text-cyan-300">{leagueMedalsPlan.builderPotionBreakevenDays} dias</strong>
            </p>
          </div>

          <button onClick={handleSaveAll} disabled={saving} className="btn-gold py-1.5 text-xs">
            <Save className="h-3.5 w-3.5" /> {saving ? 'Salvando...' : 'Salvar Medalhas & Estoque'}
          </button>
        </div>

        {/* Inputs de Medalhas + Cooldowns */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
            <div className="rounded-xl border border-amber-500/30 bg-obsidian-950/80 p-3">
              <label className="mb-1.5 block text-xs text-amber-300 font-semibold">
                Medalhas de Liga Atuais (máx {LEAGUE_MEDALS_CAP})
              </label>
              <NumberStepper
                value={leagueMedals}
                onChange={setLeagueMedals}
                min={0}
                max={LEAGUE_MEDALS_CAP}
                step={10}
                ariaLabel="Medalhas de Liga Atuais"
                valueClassName="text-base font-black text-amber-300"
                className="w-full"
              />
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full ${leagueMedalsPlan.overflowRisk ? 'bg-rose-500' : 'bg-amber-400'}`}
                  style={{ width: `${Math.min(100, (leagueMedals / LEAGUE_MEDALS_CAP) * 100)}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-obsidian-950/80 p-3">
              <label className="mb-1.5 block text-xs text-slate-300 font-semibold">
                Estimativa / CWL mensal
              </label>
              <NumberStepper
                value={estimatedCwlMedals}
                onChange={setEstimatedCwlMedals}
                min={0}
                max={1000}
                step={10}
                ariaLabel="Estimativa mensal CWL"
                valueClassName="text-base font-bold text-slate-100"
                className="w-full"
              />
              <p className="mt-1.5 text-[11px] text-slate-500">
                Usado para prever estouro do teto de 2500.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4 lg:col-span-7 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <TrendingUp className="h-4 w-4" /> Recomendação Algorítmica Principal
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-100">
              {leagueMedalsPlan.topRecommendationPt}
            </p>
            {leagueMedalsPlan.overflowWarningPt && (
              <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{leagueMedalsPlan.overflowWarningPt}</span>
              </div>
            )}
          </div>
        </div>

        {/* Comparativo Algorítmico da Loja da Liga + Controle de Cooldown de 7d */}
        <div>
          <h4 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <ShoppingBag className="h-4 w-4 text-amber-400" />
            Análise de Eficiência da Loja da Liga (Horas Economizadas por Medalha + Timer de Compra)
          </h4>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {leagueMedalsPlan.options.map((opt) => {
              const isHammer = opt.cooldownDays > 0;
              const hammerKey = opt.itemType as HammerType;
              const cdRemainingDays = opt.cooldownReadyAt
                ? Math.max(
                    0,
                    Math.ceil((new Date(opt.cooldownReadyAt).getTime() - Date.now()) / (24 * 3600_000))
                  )
                : 0;

              return (
                <div
                  key={opt.itemType}
                  className="flex flex-col justify-between gap-2.5 rounded-2xl border border-slate-800 bg-obsidian-950/80 p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <GameIcon entityId={opt.itemType} size={40} />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-black text-amber-400">
                              #{opt.efficiencyRank}
                            </span>
                            <span className="text-sm font-bold text-slate-100">
                              {opt.itemNamePt}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400">
                            {opt.medalCost} medalhas •{' '}
                            <strong className="text-cyan-300">{opt.hoursPerMedal}h/med.</strong>
                          </div>
                        </div>
                      </div>
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${VERDICT_STYLE[opt.verdict]}`}
                      >
                        {opt.verdictLabelPt}
                      </span>
                    </div>

                    {opt.bestTargetNamePt && (
                      <div className="mt-2 rounded-lg bg-obsidian-900 px-2.5 py-1.5 text-[11px] text-slate-300 border border-slate-800/80">
                        Alvo: <strong className="text-slate-100">{opt.bestTargetNamePt}</strong>{' '}
                        Nv.{opt.bestTargetLevel} (CV{opt.targetTownHall} •{' '}
                        {(opt.bestTargetHours / 24).toFixed(1)}d)
                      </div>
                    )}

                    <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                      {opt.reasonPt}
                    </p>
                  </div>

                  {/* Cooldown & Botão Registrar Compra */}
                  <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
                    {isHammer && (
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="flex items-center gap-1 text-slate-400">
                          <CalendarClock className="h-3.5 w-3.5 text-amber-400" />
                          {opt.isOnCooldown
                            ? `Cooldown: ${cdRemainingDays}d restante(s)`
                            : 'Compra disponível (CD 7d)'}
                        </span>
                        <div className="flex items-center gap-1">
                          <NumberStepper
                            value={cdRemainingDays}
                            onChange={(v) => handleSetCustomCooldownDays(hammerKey, v)}
                            min={0}
                            max={HAMMER_COOLDOWN_DAYS}
                            size="sm"
                            suffix="d"
                            ariaLabel="Dias restantes de cooldown"
                            valueClassName="text-amber-300"
                            className="w-[106px]"
                          />
                          {opt.isOnCooldown && (
                            <button
                              type="button"
                              onClick={() => handleClearCooldown(hammerKey)}
                              title="Zerar cooldown"
                              className="rounded p-1 text-slate-400 hover:text-emerald-300"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={saving || leagueMedals < opt.medalCost || opt.isOnCooldown}
                      onClick={() =>
                        handleRegisterLeaguePurchase(opt.itemType, opt.medalCost, opt.cooldownDays)
                      }
                      className="btn-ghost w-full py-1.5 text-xs"
                    >
                      <ShoppingBag className="h-3.5 w-3.5 text-amber-400" />
                      {opt.isOnCooldown
                        ? `Em Cooldown (${cdRemainingDays}d)`
                        : leagueMedals < opt.medalCost
                          ? `Faltam ${opt.medalCost - leagueMedals} medalhas`
                          : `Registrar Compra (-${opt.medalCost} med.)`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cronograma de Compras Recomendado (respeitando Cooldown de 7 dias!) */}
        {leagueMedalsPlan.purchaseSteps.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-obsidian-950/75 p-4">
            <h4 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <CalendarClock className="h-4 w-4" />
              Planejamento de Compra Passo a Passo (com suas {leagueMedalsPlan.currentMedals} medalhas)
            </h4>
            <div className="space-y-2">
              {leagueMedalsPlan.purchaseSteps.map((step) => (
                <div
                  key={`${step.stepNumber}-${step.itemType}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-obsidian-900/80 p-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 font-black text-amber-300">
                      {step.stepNumber}
                    </span>
                    <GameIcon entityId={step.itemType} size={36} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-100">
                          {step.quantity}x {step.itemNamePt}
                        </span>
                        <span className="rounded bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                          {step.whenLabelPt}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-400">{step.targetSummaryPt}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-amber-300">-{step.medalsSpent} med.</div>
                    <div className="text-[11px] text-slate-500">
                      Saldo: {step.medalsRemaining} med.
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ==================== OTIMIZADOR DE ESTOQUE DE ITENS MÁGICOS ==================== */}
      <div className="card-glass p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 font-bold text-slate-100">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Otimizador de Estoque — Martelos, Livros e Poções
            </h3>
            <p className="text-xs text-slate-400">
              Calcula tempo real economizado (com Passe Dourado), valor de recurso, impacto de CWL,
              cooldown de compra e horizonte{' '}
              <strong>{account.style === 'coringa' ? 'CV 19 (Coringa)' : `CV ${account.townHall} (Normal)`}</strong>.
            </p>
          </div>
        </div>

        <div className="mb-3">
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
            namePlaceholder="Filtrar item mágico ou alvo (ex: Martelo, Rainha...)"
            typeOptions={[
              { value: 'all', label: 'Todos os Itens Mágicos' },
              { value: 'owned', label: 'Apenas no Estoque (>0)' },
              { value: 'hammer', label: 'Martelos' },
              { value: 'book', label: 'Livros' },
              { value: 'potion', label: 'Poções' }
            ]}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredMagic.map((rec) => {
            const key = rec.itemType as MagicItemType;
            const qty = inventory[key] ?? 0;
            return (
              <div
                key={rec.itemType}
                className={`rounded-2xl border p-4 transition ${
                  qty > 0
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-slate-800 bg-obsidian-950/60 opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <GameIcon entityId={rec.itemType} size={46} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-slate-100">{rec.itemNamePt}</h4>
                        {rec.saveForFutureTh && (
                          <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-300">
                            Guardar p/ CV{rec.targetTownHall}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="flex items-center gap-1 text-cyan-300">
                          <Clock className="h-3 w-3" /> {rec.hoursSaved}h ({(rec.hoursSaved / 24).toFixed(1)}d)
                        </span>
                        {rec.hoursPerMedal !== undefined && rec.hoursPerMedal > 0 && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-300">
                            {rec.hoursPerMedal}h/med.
                          </span>
                        )}
                        {rec.resourceSaved > 0 && (
                          <span className="flex items-center gap-1 text-amber-300">
                            <Coins className="h-3 w-3" />{' '}
                            {rec.resourceType === 'dark_elixir'
                              ? `${Math.round(rec.resourceSaved / 1000)}k EN`
                              : `${(rec.resourceSaved / 1_000_000).toFixed(1)}M`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <NumberStepper
                    value={qty}
                    onChange={(v) => setInventory((p) => ({ ...p, [key]: v }))}
                    min={0}
                    max={20}
                    size="sm"
                    ariaLabel={`Estoque de ${rec.itemNamePt}`}
                    valueClassName="text-amber-300 font-bold"
                    className="w-[106px] shrink-0"
                  />
                </div>

                {rec.targetEntityId && (
                  <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-slate-800 bg-obsidian-900/90 p-2.5">
                    <GameIcon entityId={rec.targetEntityId} size={34} />
                    <div className="text-xs">
                      <span className="text-slate-400">Alvo ideal (CV{rec.targetTownHall ?? account.townHall}): </span>
                      <strong className="text-slate-100">
                        {rec.targetEntityNamePt}
                        {rec.targetLevel ? ` (Nv.${rec.targetLevel})` : ''}
                      </strong>
                    </div>
                  </div>
                )}

                <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                  {rec.recommendationPt}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
