import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Plus,
  Sparkles,
  Trash2,
  Wrench
} from 'lucide-react';
import {
  CATALOG_BY_ID,
  COC_CATALOG,
  estimateUpgradeHours,
  getEffectiveEndsAt,
  getMaxLevelForTh,
  type ClashAccount
} from '@coc-panel/shared';
import { api, type AccountInsightsResponse } from '../../api/client';
import { GameIcon } from '../GameIcon';
import { ActionGuidanceBanner } from '../ActionGuidanceBanner';
import { MagicUpgradeButton } from '../MagicUpgradeButton';
import { NumberStepper } from '../NumberStepper';
import {
  CATEGORY_LABELS_PT,
  FilterableEntitySelect,
  normalizeSearch,
  UniversalFilterBar
} from '../FilterableSelectors';

interface TimersTabProps {
  insights: AccountInsightsResponse;
  accounts: ClashAccount[];
  onSelectAccount: (accountId: string) => void;
  onRefresh: () => void;
}

function formatCountdown(targetDate: Date, nowMs: number): string {
  const diff = targetDate.getTime() - nowMs;
  if (diff <= 0) return 'Pronto!';
  const totalMins = Math.floor(diff / 60_000);
  const d = Math.floor(totalMins / (60 * 24));
  const h = Math.floor((totalMins % (60 * 24)) / 60);
  const m = totalMins % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export const TimersTab: React.FC<TimersTabProps> = ({
  insights,
  accounts,
  onSelectAccount,
  onRefresh
}) => {
  const { account, efficiency } = insights;
  const [nowMs, setNowMs] = useState(Date.now());
  const [targetAccountId, setTargetAccountId] = useState(account.id);
  const [entityId, setEntityId] = useState('archer_queen');
  const [toLevel, setToLevel] = useState(1);
  const [customHours, setCustomHours] = useState<number | null>(null);
  const [assignHelper, setAssignHelper] = useState(false);
  const [busy, setBusy] = useState(false);

  // Filtros dos timers ativos
  const [timerTypeFilter, setTimerTypeFilter] = useState('all');
  const [timerNameQuery, setTimerNameQuery] = useState('');

  useEffect(() => {
    setTargetAccountId(account.id);
  }, [account.id]);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const targetAccount = accounts.find((a) => a.id === targetAccountId) ?? account;
  const selectableEntities = useMemo(
    () =>
      COC_CATALOG.filter(
        (e) => e.slotType !== 'ores' && getMaxLevelForTh(e, targetAccount.townHall) > 0
      ),
    [targetAccount.townHall]
  );

  const selectedEntity = CATALOG_BY_ID[entityId];

  useEffect(() => {
    if (!selectedEntity) return;
    const curr = targetAccount.levels[selectedEntity.id]?.level ?? 0;
    const max = getMaxLevelForTh(selectedEntity, targetAccount.townHall);
    setToLevel(Math.min(max || 1, curr + 1));
    setCustomHours(null);
  }, [entityId, targetAccount.id, targetAccount.townHall]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntity) return;
    setBusy(true);
    try {
      await api.addUpgrade(targetAccount.id, {
        entityId: selectedEntity.id,
        toLevel,
        durationHours: customHours !== null && customHours > 0 ? customHours : undefined,
        helperAssigned: assignHelper
      });
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleComplete = async (upgradeId: string) => {
    await api.completeUpgrade(account.id, upgradeId);
    onRefresh();
  };

  const handleDelete = async (upgradeId: string) => {
    await api.deleteUpgrade(account.id, upgradeId);
    onRefresh();
  };

  const handleToggleHelper = async (upgradeId: string, current: boolean) => {
    await api.updateUpgrade(account.id, upgradeId, { helperAssigned: !current });
    onRefresh();
  };

  const handleUsePotion = async (
    potionType: 'builder_potion' | 'research_potion' | 'pet_potion'
  ) => {
    setBusy(true);
    try {
      await api.magicPotion(account.id, potionType);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const renderSlotSection = (
    title: string,
    slot: 'builder' | 'lab' | 'pet_house',
    capacityText: string
  ) => {
    const q = normalizeSearch(timerNameQuery);
    const items = account.activeUpgrades.filter((u) => {
      if (u.slotType !== slot) return false;
      const ent = CATALOG_BY_ID[u.entityId];
      if (timerTypeFilter !== 'all' && ent?.category !== timerTypeFilter) return false;
      if (q && ent && !normalizeSearch(ent.namePt).includes(q) && !normalizeSearch(ent.nameEn).includes(q)) {
        return false;
      }
      return true;
    });
    const potionKey: 'builder_potion' | 'research_potion' | 'pet_potion' =
      slot === 'builder' ? 'builder_potion' : slot === 'lab' ? 'research_potion' : 'pet_potion';
    const potionOwned = account.magicItems[potionKey] ?? 0;

    return (
      <div className="card-glass p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-slate-100">{title}</h3>
          <div className="flex items-center gap-2">
            {items.length > 0 && potionOwned > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleUsePotion(potionKey)}
                title={
                  slot === 'builder'
                    ? 'Consome 1 Poção do Construtor e reduz 9h de todos os construtores ativos'
                    : 'Consome 1 Poção e reduz 23h do timer ativo'
                }
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
              >
                Usar Poção ({potionOwned}x) · -{slot === 'builder' ? '9h' : '23h'}
              </button>
            )}
            <span className="rounded-lg bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
              {capacityText}
            </span>
          </div>
        </div>

        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            Nenhum upgrade ativo neste slot. Adicione manualmente ou pela fila de prioridades!
          </p>
        ) : (
          <div className="space-y-2.5">
            {items.map((up) => {
              const ent = CATALOG_BY_ID[up.entityId];
              const effectiveEnd = getEffectiveEndsAt(up, account, new Date(nowMs));
              const countdown = formatCountdown(effectiveEnd, nowMs);
              const isDone = effectiveEnd.getTime() <= nowMs;
              const helperAvailable =
                (slot === 'builder' && account.helpers.buildersApprentice > 0) ||
                (slot === 'lab' && account.helpers.labAssistant > 0);

              return (
                <div
                  key={up.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
                    isDone
                      ? 'border-emerald-500/50 bg-emerald-950/30'
                      : 'border-slate-800 bg-obsidian-950/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GameIcon entityId={up.entityId} size={44} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-bold text-slate-100">
                          {ent?.namePt ?? up.entityId}
                        </span>
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-semibold text-amber-300">
                          Nv.{up.fromLevel} → {up.toLevel}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="flex items-center gap-1 font-semibold text-cyan-300">
                          <Clock className="h-3.5 w-3.5" /> {countdown}
                        </span>
                        <span>
                          • Termina{' '}
                          {effectiveEnd.toLocaleString('pt-BR', {
                            weekday: 'short',
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      {up.note && <p className="text-[11px] italic text-slate-500">{up.note}</p>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {helperAvailable && (
                      <button
                        type="button"
                        onClick={() => handleToggleHelper(up.id, Boolean(up.helperAssigned))}
                        title={
                          slot === 'builder'
                            ? `Atribuir Aprendiz de Construtor Nv.${account.helpers.buildersApprentice}`
                            : `Atribuir Assistente de Lab Nv.${account.helpers.labAssistant}`
                        }
                        className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                          up.helperAssigned
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-slate-700 bg-obsidian-900 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Sparkles className="inline h-3.5 w-3.5 mr-1" />
                        {slot === 'builder' ? 'Aprendiz' : 'Assistente'}
                      </button>
                    )}
                    {!isDone && (
                      <MagicUpgradeButton
                        account={account}
                        entityId={up.entityId}
                        targetLevel={up.toLevel}
                        upgradeId={up.id}
                        onApplied={onRefresh}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => handleComplete(up.id)}
                      className="rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30"
                    >
                      <CheckCircle2 className="inline h-3.5 w-3.5 mr-1" />
                      Concluir
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(up.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-950/60 hover:text-rose-400"
                      title="Cancelar timer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const freeBuilders = Math.max(0, account.buildersCount - efficiency.activeBuilders);
  const topBuilder = insights.priorities.builders[0];
  const topLab = insights.priorities.lab[0];
  const apprenticeUnassigned =
    account.helpers.buildersApprentice > 0 &&
    efficiency.activeBuilders > 0 &&
    !account.activeUpgrades.some((u) => u.slotType === 'builder' && u.helperAssigned);

  return (
    <div className="space-y-5">
      <ActionGuidanceBanner
        tone={freeBuilders > 0 || !efficiency.labBusy ? 'warning' : 'success'}
        title={
          freeBuilders > 0 || !efficiency.labBusy
            ? 'O que fazer agora nos seus Timers'
            : 'Todos os slots principais estão trabalhando'
        }
        summary={
          freeBuilders > 0
            ? `Você tem ${freeBuilders} construtor(es) parado(s). Sugestão #1: iniciar ${topBuilder?.namePt ?? 'a próxima prioridade'} Nv.${topBuilder?.nextLevel ?? ''} abaixo.`
            : !efficiency.labBusy
              ? `Seus construtores estão cheios, mas o Laboratório está livre! Inicie ${topLab?.namePt ?? 'uma pesquisa'} para não perder horas de pesquisa.`
              : `Próximo construtor libera ${efficiency.nextFreeBuilderAt ? new Date(efficiency.nextFreeBuilderAt).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'em breve'}. Use o botão "Concluir" quando um timer finalizar para atualizar o nível automaticamente.`
        }
        bullets={[
          apprenticeUnassigned
            ? `Marque o Aprendiz de Construtor (Nv.${account.helpers.buildersApprentice}) no upgrade mais demorado para recalcular a data real.`
            : 'Ative o selo Aprendiz/Assistente em 1 timer por slot para projetar o horário real de término.',
          'Use o botão "Item Mágico" ao lado de qualquer timer para aplicar Martelo, Livro ou Poção em tempo real.'
        ]}
      />

      {/* Formulário rápido para iniciar timer */}
      <form onSubmit={handleAdd} className="card-glass p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Wrench className="h-4 w-4 text-amber-400" />
            Adicionar Timer de Construção, Pesquisa ou Pet
          </h3>
        </div>

        <FilterableEntitySelect
          entities={selectableEntities}
          value={entityId}
          onChange={setEntityId}
          accounts={accounts}
          selectedAccountId={targetAccountId}
          onAccountChange={(nextAccId) => setTargetAccountId(nextAccId)}
          label="Item do Jogo para iniciar timer"
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs text-slate-400">Nível Alvo</label>
            <NumberStepper
              value={toLevel}
              onChange={setToLevel}
              min={1}
              max={120}
              ariaLabel="Nível Alvo"
              className="w-full"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="mb-1 block text-xs text-slate-400">
              Horas (auto:{' '}
              {selectedEntity
                ? `${estimateUpgradeHours(selectedEntity, toLevel, targetAccount.goldPassDiscount)}h`
                : '-'}
              )
            </label>
            <NumberStepper
              value={customHours}
              onChange={(v) => setCustomHours(v)}
              onChangeNullable={setCustomHours}
              allowEmpty
              min={0.5}
              step={0.5}
              placeholder="Automático"
              suffix="h"
              ariaLabel="Duração em horas"
              className="w-full"
            />
          </div>
          <div className="sm:col-span-4 flex items-center gap-2">
            <button type="submit" disabled={busy} className="btn-primary flex-1 py-2 text-sm">
              <Plus className="h-4 w-4" /> Iniciar Timer
            </button>
            {selectedEntity && (
              <MagicUpgradeButton
                account={targetAccount}
                entityId={selectedEntity.id}
                targetLevel={toLevel}
                onApplied={onRefresh}
              />
            )}
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={assignHelper}
            onChange={(e) => setAssignHelper(e.target.checked)}
            className="accent-cyan-400"
          />
          Atribuir Aprendiz de Construtor (Nv.{account.helpers.buildersApprentice}) / Assistente de Lab (Nv.{account.helpers.labAssistant})
        </label>
      </form>

      <UniversalFilterBar
        accounts={accounts}
        accountFilter={account.id}
        onAccountFilterChange={(id) => {
          if (id !== 'all' && id !== account.id) onSelectAccount(id);
        }}
        typeFilter={timerTypeFilter}
        onTypeFilterChange={setTimerTypeFilter}
        nameQuery={timerNameQuery}
        onNameQueryChange={setTimerNameQuery}
        namePlaceholder="Filtrar timers ativos por nome..."
        typeOptions={[
          { value: 'all', label: 'Todos os Tipos' },
          ...Object.entries(CATEGORY_LABELS_PT)
            .filter(([k]) => k !== 'equipment')
            .map(([value, label]) => ({ value, label }))
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {renderSlotSection(
          'Construtores & Heróis',
          'builder',
          `${efficiency.activeBuilders}/${account.buildersCount} ativos`
        )}
        <div className="space-y-4">
          {renderSlotSection(
            'Laboratório (Tropas, Feitiços e Cerco)',
            'lab',
            efficiency.labBusy ? '1/1 ativo' : 'Livre!'
          )}
          {account.townHall >= 14 &&
            renderSlotSection(
              'Casa de Animais (Pets)',
              'pet_house',
              efficiency.petHouseBusy ? '1/1 ativo' : 'Livre!'
            )}
        </div>
      </div>
    </div>
  );
};
