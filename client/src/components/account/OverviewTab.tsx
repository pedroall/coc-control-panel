import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FlaskConical,
  Gem,
  Hammer,
  PawPrint,
  Play,
  Sparkles,
  Zap
} from 'lucide-react';
import {
  CATALOG_BY_ID,
  getEffectiveEndsAt,
  isDateInCwl,
  type PriorityRecommendation
} from '@coc-panel/shared';
import { api, type AccountInsightsResponse } from '../../api/client';
import { GameIcon } from '../GameIcon';
import { MagicUpgradeButton } from '../MagicUpgradeButton';

type AccountTabKey =
  | 'overview'
  | 'timers'
  | 'priorities'
  | 'manual_priorities'
  | 'magic'
  | 'equipment'
  | 'pets'
  | 'levels'
  | 'profile';

interface OverviewTabProps {
  insights: AccountInsightsResponse;
  onNavigateTab: (tab: AccountTabKey) => void;
  onRefresh: () => void;
}

type AnalysisLens =
  | 'balanced'
  | 'offense_heroes'
  | 'schedule_fit'
  | 'quick_fill'
  | 'core_defenses'
  | 'magic_value';

function fmtHours(h: number): string {
  if (h >= 24) {
    const d = Math.floor(h / 24);
    const rem = Math.round(h % 24);
    return rem > 0 ? `${d}d ${rem}h` : `${d}d`;
  }
  return `${h}h`;
}

function fmtCost(cost: number, resource: string): string {
  if (resource === 'dark_elixir') return `${Math.round(cost / 1000)}k EN`;
  if (cost >= 1_000_000) return `${(cost / 1_000_000).toFixed(1)}M`;
  return `${Math.round(cost / 1000)}k`;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  insights,
  onNavigateTab,
  onRefresh
}) => {
  const { account, efficiency, priorities, magicItems, leagueMedalsPlan, ores, scheduleBlocks } =
    insights;
  const [lens, setLens] = useState<AnalysisLens>('balanced');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandBuilderList, setExpandBuilderList] = useState(false);
  const [expandLabList, setExpandLabList] = useState(false);
  const [expandPetList, setExpandPetList] = useState(false);

  const now = new Date();
  const inCwl = isDateInCwl(account, now);

  // Upgrades já finalizados aguardando clique em "Concluir"
  const finishedUpgrades = useMemo(
    () => account.activeUpgrades.filter((u) => getEffectiveEndsAt(u, account, now) <= now),
    [account]
  );

  const freeBuilders = Math.max(0, account.buildersCount - efficiency.activeBuilders);
  const nextBlock = scheduleBlocks[0];
  const syncBlock = scheduleBlocks.find((b) => Boolean(b.potionSyncTip));

  // Verifica se Aprendiz de Construtor / Assistente de Lab estão disponíveis mas sem atribuição
  const apprenticeUnassigned =
    account.helpers.buildersApprentice > 0 &&
    efficiency.activeBuilders > 0 &&
    !account.activeUpgrades.some((u) => u.slotType === 'builder' && u.helperAssigned);
  const labAssistantUnassigned =
    account.helpers.labAssistant > 0 &&
    efficiency.labBusy &&
    !account.activeUpgrades.some((u) => u.slotType === 'lab' && u.helperAssigned);

  const topBuilder = priorities.builders[0];
  const topLab = priorities.lab[0];
  const topPet = priorities.pets[0];

  // Autoanálise: variedade de opções reordenadas pela lente escolhida pelo usuário
  const selfAnalysisAll = useMemo<PriorityRecommendation[]>(() => {
    const base = [...priorities.builders];
    switch (lens) {
      case 'offense_heroes':
        return base.filter((p) => p.category === 'building_offense' || p.category === 'hero');
      case 'schedule_fit':
        return base.sort(
          (a, b) => Number(Boolean(b.fitsNextWindow)) - Number(Boolean(a.fitsNextWindow)) || b.score - a.score
        );
      case 'quick_fill':
        return base.sort((a, b) => a.durationHours - b.durationHours);
      case 'core_defenses':
        return base.filter((p) => p.category === 'defense_core');
      case 'magic_value':
        return base.sort((a, b) => b.durationHours - a.durationHours);
      case 'balanced':
      default:
        return base;
    }
  }, [priorities.builders, lens]);

  const selfAnalysisList = useMemo(
    () => (expandBuilderList ? selfAnalysisAll : selfAnalysisAll.slice(0, 6)),
    [expandBuilderList, selfAnalysisAll]
  );

  const handleStartUpgrade = async (rec: PriorityRecommendation) => {
    setBusyId(rec.entityId);
    try {
      await api.addUpgrade(account.id, {
        entityId: rec.entityId,
        toLevel: rec.nextLevel,
        durationHours: rec.durationHours
      });
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteUpgrade = async (upgradeId: string) => {
    setBusyId(upgradeId);
    try {
      await api.completeUpgrade(account.id, upgradeId);
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  // Monta a fila de ações imediatas ("O que fazer neste momento")
  interface ImmediateAction {
    id: string;
    severity: 'urgent' | 'recommended' | 'tip';
    title: string;
    detail: string;
    entityId?: string;
    ctaLabel: string;
    onAction: () => void;
  }

  const immediateActions: ImmediateAction[] = [];

  for (const fin of finishedUpgrades) {
    const ent = CATALOG_BY_ID[fin.entityId];
    immediateActions.push({
      id: `fin_${fin.id}`,
      severity: 'urgent',
      entityId: fin.entityId,
      title: `Concluir ${ent?.namePt ?? fin.entityId} → Nv.${fin.toLevel}`,
      detail: 'Este timer já terminou. Conclua para atualizar o nível e liberar o slot na agenda.',
      ctaLabel: 'Concluir agora',
      onAction: () => handleCompleteUpgrade(fin.id)
    });
  }

  if (freeBuilders > 0 && topBuilder) {
    immediateActions.push({
      id: 'free_builder',
      severity: 'urgent',
      entityId: topBuilder.entityId,
      title: `${freeBuilders} construtor(es) parado(s) — inicie ${topBuilder.namePt} Nv.${topBuilder.nextLevel}`,
      detail: `${fmtHours(topBuilder.durationHours)} · ${fmtCost(topBuilder.cost, topBuilder.resource)}. ${topBuilder.reasons[0] ?? ''}`,
      ctaLabel: 'Iniciar agora',
      onAction: () => handleStartUpgrade(topBuilder)
    });
  }

  if (!efficiency.labBusy && topLab) {
    immediateActions.push({
      id: 'free_lab',
      severity: 'urgent',
      entityId: topLab.entityId,
      title: `Laboratório parado — pesquise ${topLab.namePt} Nv.${topLab.nextLevel}`,
      detail: `${fmtHours(topLab.durationHours)} · ${fmtCost(topLab.cost, topLab.resource)} (foco ${account.armyFocus === 'flying' ? 'Aéreo' : account.armyFocus === 'ground' ? 'Terrestre' : 'Misto'}).`,
      ctaLabel: 'Iniciar pesquisa',
      onAction: () => handleStartUpgrade(topLab)
    });
  }

  if (account.townHall >= 14 && !efficiency.petHouseBusy && topPet) {
    immediateActions.push({
      id: 'free_pet',
      severity: 'recommended',
      entityId: topPet.entityId,
      title: `Casa de Animais livre — suba ${topPet.namePt} Nv.${topPet.nextLevel}`,
      detail: `${fmtHours(topPet.durationHours)} · ${fmtCost(topPet.cost, topPet.resource)}.`,
      ctaLabel: 'Iniciar Pet',
      onAction: () => handleStartUpgrade(topPet)
    });
  }

  if (apprenticeUnassigned || labAssistantUnassigned) {
    immediateActions.push({
      id: 'helpers_idle',
      severity: 'recommended',
      title: 'Atribua seus Ajudantes Diários para acelerar timers ativos',
      detail: `${apprenticeUnassigned ? `Aprendiz de Construtor (Nv.${account.helpers.buildersApprentice}) sem uso` : ''}${apprenticeUnassigned && labAssistantUnassigned ? ' e ' : ''}${labAssistantUnassigned ? `Assistente de Lab (Nv.${account.helpers.labAssistant}) sem uso` : ''}.`,
      ctaLabel: 'Ir para Timers',
      onAction: () => onNavigateTab('timers')
    });
  }

  if (leagueMedalsPlan.overflowRisk) {
    immediateActions.push({
      id: 'medal_overflow',
      severity: 'urgent',
      title: 'Risco de estouro do limite de 2500 Medalhas de Liga',
      detail: leagueMedalsPlan.overflowWarningPt ?? '',
      ctaLabel: 'Planejar compras',
      onAction: () => onNavigateTab('magic')
    });
  }

  if (syncBlock?.potionSyncTip) {
    immediateActions.push({
      id: 'potion_sync',
      severity: 'tip',
      entityId: 'builder_potion',
      title: 'Oportunidade de Poção do Construtor para eliminar tempo ocioso',
      detail: syncBlock.potionSyncTip,
      ctaLabel: 'Ver Itens Mágicos',
      onAction: () => onNavigateTab('magic')
    });
  }

  if (inCwl) {
    immediateActions.push({
      id: 'cwl_active',
      severity: 'tip',
      title: 'Modo CWL ativo — evite colocar Heróis para dormir sem Livro/Martelo',
      detail: `Janela CWL configurada para dias ${account.cwl.startDayOfMonth} a ${account.cwl.endDayOfMonth}. Priorize defesas e laboratório ou use Livro de Heróis.`,
      ctaLabel: 'Ver Prioridades',
      onAction: () => onNavigateTab('priorities')
    });
  }

  const bestOwnedMagic = magicItems.find((m) => m.ownedCount > 0) ?? magicItems[0];
  const nextPurchaseStep = leagueMedalsPlan.purchaseSteps[0];

  const lensButtons: { id: AnalysisLens; label: string; hint: string }[] = [
    { id: 'balanced', label: 'Recomendado', hint: 'Ranking geral conforme seu perfil' },
    { id: 'offense_heroes', label: 'Ofensiva & Heróis', hint: 'Máximo poder de ataque primeiro' },
    { id: 'schedule_fit', label: 'Encaixe na Agenda', hint: 'Terminam dentro do seu horário livre' },
    { id: 'quick_fill', label: 'Mais Rápidos', hint: 'Curtos para encaixar antes de dormir' },
    { id: 'core_defenses', label: 'Defesas Core', hint: 'Maior impacto defensivo do CV' },
    { id: 'magic_value', label: 'Alvos p/ Martelo/Livro', hint: 'Upgrades mais longos e caros' }
  ];

  const activeLensMeta = lensButtons.find((l) => l.id === lens)!;

  return (
    <div className="space-y-6">
      {/* 1. FAIXA DE KPIs — Limpa, objetiva e proporcional */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="surface-panel p-4">
          <div className="text-xs font-medium text-slate-400">Eficiência Semanal</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold num-tabular ${
                efficiency.efficiencyScore >= 80
                  ? 'text-emerald-400'
                  : efficiency.efficiencyScore >= 55
                    ? 'text-amber-400'
                    : 'text-rose-400'
              }`}
            >
              {efficiency.efficiencyScore}%
            </span>
            <span className="text-xs text-slate-500 num-tabular">
              {efficiency.projectedWeeklyIdleHours}h ocioso/sem
            </span>
          </div>
        </div>

        <div className="surface-panel p-4">
          <div className="text-xs font-medium text-slate-400">Slots Ocupados Agora</div>
          <div className="mt-1 flex items-baseline gap-3 text-sm font-semibold num-tabular">
            <span className={freeBuilders > 0 ? 'text-amber-400' : 'text-emerald-400'}>
              {efficiency.activeBuilders}/{account.buildersCount} Const.
            </span>
            <span className={efficiency.labBusy ? 'text-slate-200' : 'text-rose-400'}>
              Lab {efficiency.labBusy ? 'ON' : 'LIVRE'}
            </span>
            {account.townHall >= 14 && (
              <span className={efficiency.petHouseBusy ? 'text-slate-200' : 'text-amber-400'}>
                Pet {efficiency.petHouseBusy ? 'ON' : 'LIVRE'}
              </span>
            )}
          </div>
        </div>

        <div className="surface-panel p-4">
          <div className="text-xs font-medium text-slate-400">Próximo Horário Ideal de Login</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-bold text-slate-100 num-tabular">
              {nextBlock
                ? new Date(nextBlock.idealLoginIso).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit'
                  })
                : '—'}
            </span>
            <span className="truncate text-xs text-slate-400">
              {nextBlock
                ? `${nextBlock.finishingUpgrades.length} melhoria(s) pronta(s)`
                : 'Configure sua agenda'}
            </span>
          </div>
        </div>

        <div className="surface-panel p-4">
          <div className="text-xs font-medium text-slate-400">Medalhas & Próx. Equipamento</div>
          <div className="mt-1 flex items-center gap-2">
            <GameIcon entityId="war_medals" size={24} title="Medalhas de Liga (CWL)" />
            <span className="text-xl font-bold text-amber-400 num-tabular">
              {leagueMedalsPlan.currentMedals}
            </span>
            <span className="text-xs text-slate-400 truncate">
              med. ·{' '}
              {ores.nextEquipmentNamePt
                ? `${ores.daysUntilNextUpgrade === 0 ? 'Equip. pronto!' : `${ores.daysUntilNextUpgrade}d p/ ${ores.nextEquipmentNamePt}`}`
                : 'Equips. no máx.'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. O QUE FAZER NESTE MOMENTO (Checklist Prioritário Acionável) */}
      <section className="surface-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              O que fazer neste momento
            </h2>
            <p className="text-xs text-slate-400">
              Ações ordenadas por urgência com base nos seus slots livres, timers, ajudantes, CWL e medalhas.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-400 num-tabular">
            {immediateActions.length} ação(ões) detectada(s)
          </span>
        </div>

        {immediateActions.length === 0 ? (
          <div className="flex items-center gap-3 px-5 py-5 text-sm text-emerald-300">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <div>
              <strong>Tudo em ordem nesta vila!</strong> Todos os construtores, laboratório e pets
              estão ocupados e sincronizados com sua agenda.
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {immediateActions.map((act) => (
              <div
                key={act.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-800/20"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {act.entityId ? (
                    <GameIcon entityId={act.entityId} size={38} />
                  ) : (
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                        act.severity === 'urgent'
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                          : 'border-slate-700 bg-[#151a24] text-slate-300'
                      }`}
                    >
                      {act.severity === 'urgent' ? (
                        <AlertTriangle className="h-4 w-4" />
                      ) : (
                        <Zap className="h-4 w-4 text-amber-400" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          act.severity === 'urgent'
                            ? 'bg-amber-400'
                            : act.severity === 'recommended'
                              ? 'bg-sky-400'
                              : 'bg-emerald-400'
                        }`}
                      />
                      <span className="text-sm font-semibold text-slate-100">{act.title}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{act.detail}</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={act.onAction}
                  className={
                    act.severity === 'urgent'
                      ? 'btn-primary py-1.5 text-xs shrink-0'
                      : 'btn-ghost py-1.5 text-xs shrink-0'
                  }
                >
                  {act.ctaLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. PAINEL DE AUTOANÁLISE INTERATIVO (Múltiplas Lentes de Decisão) */}
      <section className="surface-panel overflow-hidden">
        <div className="border-b border-slate-800/80 px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Autoanálise — Compare Opções de Upgrade Agora
              </h2>
              <p className="text-xs text-slate-400">
                Alterne o critério abaixo para avaliar diferentes caminhos antes de alocar um construtor.{' '}
                <span className="text-slate-300">Critério ativo: {activeLensMeta.hint}.</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('manual_priorities')}
                className="btn-ghost py-1.5 text-xs"
              >
                Ajuste manual
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('priorities')}
                className="btn-ghost py-1.5 text-xs"
              >
                Ver fila completa <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {lensButtons.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setLens(b.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  lens === b.id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'border border-slate-800 bg-[#0d1017] text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {selfAnalysisList.length === 0 ? (
          <div className="px-5 py-6 text-center text-xs text-slate-400">
            Nenhum upgrade pendente para este critério no CV {account.townHall}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 bg-[#0e121a] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Melhoria</th>
                  <th className="px-3 py-2.5 font-medium">Nível</th>
                  <th className="px-3 py-2.5 font-medium">Duração</th>
                  <th className="px-3 py-2.5 font-medium">Custo</th>
                  <th className="px-3 py-2.5 font-medium hidden md:table-cell">Análise / Agenda</th>
                  <th className="px-5 py-2.5 text-right font-medium">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {selfAnalysisList.map((rec, idx) => (
                  <tr key={rec.entityId} className="transition-colors hover:bg-slate-800/20">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 text-[11px] font-semibold text-slate-500 num-tabular">
                          #{idx + 1}
                        </span>
                        <GameIcon entityId={rec.entityId} size={34} />
                        <div>
                          <div className="font-semibold text-slate-100">{rec.namePt}</div>
                          <div className="text-[11px] text-slate-500 md:hidden">
                            {rec.fitsNextWindow ? `Encaixa: ${rec.fitsWindowLabel}` : rec.reasons[0]}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-medium text-slate-200 num-tabular whitespace-nowrap">
                      {rec.currentLevel} → <strong className="text-amber-400">{rec.nextLevel}</strong>
                      <span className="text-slate-500">/{rec.maxLevelForTh}</span>
                    </td>
                    <td className="px-3 py-3 text-slate-200 num-tabular whitespace-nowrap">
                      {fmtHours(rec.durationHours)}
                    </td>
                    <td className="px-3 py-3 font-medium num-tabular whitespace-nowrap">
                      <span
                        className={
                          rec.resource === 'dark_elixir'
                            ? 'text-indigo-300'
                            : rec.resource === 'elixir'
                              ? 'text-fuchsia-300'
                              : 'text-amber-300'
                        }
                      >
                        {fmtCost(rec.cost, rec.resource)}
                      </span>
                    </td>
                    <td className="px-3 py-3 hidden md:table-cell max-w-xs">
                      <div className="truncate text-slate-300">
                        {rec.cwlBlocked
                          ? 'Bloqueado na CWL — use Livro/Martelo'
                          : rec.fitsNextWindow
                            ? `Encaixa no bloco: ${rec.fitsWindowLabel}`
                            : rec.reasons[0] ?? 'Alta prioridade no perfil'}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <MagicUpgradeButton
                          account={account}
                          entityId={rec.entityId}
                          targetLevel={rec.nextLevel}
                          onApplied={onRefresh}
                          compact
                        />
                        <button
                          type="button"
                          disabled={busyId === rec.entityId}
                          onClick={() => handleStartUpgrade(rec)}
                          className="btn-ghost py-1 px-2.5 text-xs"
                        >
                          <Play className="h-3 w-3 text-emerald-400" /> Iniciar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {selfAnalysisAll.length > 6 && (
              <div className="border-t border-slate-800/70 bg-[#0e121a]/60 px-5 py-2.5 flex justify-center">
                <button
                  type="button"
                  onClick={() => setExpandBuilderList((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-amber-400 transition-colors hover:bg-slate-800/60 hover:text-amber-300"
                >
                  {expandBuilderList ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" /> Mostrar menos (top 6)
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" /> Expandir sugestões (+
                      {selfAnalysisAll.length - 6} opções)
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. DECISÕES RÁPIDAS POR ÁREA (Grid 2x2 limpo sem excesso de bordas) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Laboratório & Pets */}
        <section className="surface-panel p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <FlaskConical className="h-4 w-4 text-amber-400" />
              Próximas Pesquisas (Lab) & Pets
            </h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('priorities')}
                className="text-xs font-medium text-amber-400 hover:text-amber-300"
              >
                Lab →
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('pets')}
                className="text-xs font-medium text-slate-400 hover:text-slate-200"
              >
                Pets →
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-800/60">
            {(expandLabList ? priorities.lab : priorities.lab.slice(0, 3)).map((rec) => (
              <div key={rec.entityId} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <GameIcon entityId={rec.entityId} size={34} />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-100">
                      {rec.namePt} ({rec.currentLevel} → {rec.nextLevel})
                    </div>
                    <div className="text-[11px] text-slate-400 num-tabular">
                      Lab · {fmtHours(rec.durationHours)} · {fmtCost(rec.cost, rec.resource)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === rec.entityId}
                  onClick={() => handleStartUpgrade(rec)}
                  className="btn-ghost py-1 px-2 text-xs shrink-0"
                >
                  <Play className="h-3 w-3 text-emerald-400" />
                </button>
              </div>
            ))}

            {priorities.lab.length > 3 && (
              <div className="py-2 text-center">
                <button
                  type="button"
                  onClick={() => setExpandLabList((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
                >
                  {expandLabList ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" /> Recolher pesquisas
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" /> Mais pesquisas (+
                      {priorities.lab.length - 3})
                    </>
                  )}
                </button>
              </div>
            )}

            {(expandPetList ? priorities.pets : priorities.pets.slice(0, 2)).map((rec) => (
              <div key={rec.entityId} className="flex items-center justify-between gap-3 py-2.5 last:pb-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <GameIcon entityId={rec.entityId} size={34} />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                      <PawPrint className="h-3 w-3 text-emerald-400 shrink-0" />
                      {rec.namePt} ({rec.currentLevel} → {rec.nextLevel})
                    </div>
                    <div className="text-[11px] text-slate-400 num-tabular">
                      Pet · {fmtHours(rec.durationHours)} · {fmtCost(rec.cost, rec.resource)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === rec.entityId}
                  onClick={() => handleStartUpgrade(rec)}
                  className="btn-ghost py-1 px-2 text-xs shrink-0"
                >
                  <Play className="h-3 w-3 text-emerald-400" />
                </button>
              </div>
            ))}

            {priorities.pets.length > 2 && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setExpandPetList((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                >
                  {expandPetList ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" /> Recolher pets
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" /> Mais pets (+
                      {priorities.pets.length - 2})
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Equipamentos, Itens Mágicos & Medalhas */}
        <section className="surface-panel p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Resumo Estratégico — Equipamentos & Loja da Liga
            </h3>
          </div>

          <div className="divide-y divide-slate-800/60 text-xs">
            {/* Equipamento */}
            <div className="flex items-center justify-between gap-3 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                {ores.nextEquipmentId ? (
                  <GameIcon entityId={ores.nextEquipmentId} size={38} heroBadgeId={ores.heroId} />
                ) : (
                  <Gem className="h-5 w-5 text-emerald-400" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-slate-100">
                    {ores.nextEquipmentNamePt
                      ? `Equipamento #1: ${ores.nextEquipmentNamePt} (Nv.${ores.fromLevel} → ${ores.toLevel})`
                      : 'Todos os equipamentos prioritários no máximo'}
                  </div>
                  <div className="text-slate-400">
                    {ores.nextEquipmentId
                      ? `Estimativa: ${ores.daysUntilNextUpgrade === 0 ? 'Pronto hoje!' : `${ores.daysUntilNextUpgrade} dias`} · Gargalo: ${ores.bottleneckOre === 'starry' ? 'Estrelado' : ores.bottleneckOre === 'glowy' ? 'Reluzente' : ores.bottleneckOre === 'shiny' ? 'Brilhante' : 'Nenhum'}`
                      : 'Excelente progresso de minérios!'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('equipment')}
                className="btn-ghost py-1 px-2.5 text-xs shrink-0"
              >
                Abrir
              </button>
            </div>

            {/* Melhor Item Mágico */}
            {bestOwnedMagic && (
              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <GameIcon entityId={bestOwnedMagic.itemType} size={38} />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100">
                      Item Mágico: {bestOwnedMagic.itemNamePt} ({bestOwnedMagic.ownedCount}x)
                    </div>
                    <div className="truncate text-slate-400">
                      {bestOwnedMagic.targetEntityNamePt
                        ? `Melhor alvo: ${bestOwnedMagic.targetEntityNamePt} Nv.${bestOwnedMagic.targetLevel} (${(bestOwnedMagic.hoursSaved / 24).toFixed(1)}d)`
                        : bestOwnedMagic.recommendationPt}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('magic')}
                  className="btn-ghost py-1 px-2.5 text-xs shrink-0"
                >
                  Otimizar
                </button>
              </div>
            )}

            {/* Medalhas de Liga */}
            <div className="flex items-center justify-between gap-3 pt-3">
              <div className="flex items-center gap-3 min-w-0">
                <GameIcon entityId="war_medals" size={38} title="Medalhas de Liga (CWL)" />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-100">
                    Medalhas de Liga: {leagueMedalsPlan.currentMedals} / {leagueMedalsPlan.maxCap}
                  </div>
                  <div className="truncate text-slate-400">
                    {nextPurchaseStep
                      ? `Próx. compra: ${nextPurchaseStep.quantity}x ${nextPurchaseStep.itemNamePt} (${nextPurchaseStep.whenLabelPt})`
                      : leagueMedalsPlan.topRecommendationPt}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('magic')}
                className="btn-ghost py-1 px-2.5 text-xs shrink-0"
              >
                Plano
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* 5. PRÓXIMOS BLOCOS DA AGENDA DESTA CONTA */}
      <section className="surface-panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Calendar className="h-4 w-4 text-amber-400" />
            Próximos Blocos Ideais para Entrar e Farmar
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab('profile')}
            className="text-xs font-medium text-slate-400 hover:text-amber-300"
          >
            Ajustar horários →
          </button>
        </div>

        {scheduleBlocks.length === 0 ? (
          <p className="text-xs text-slate-400">
            Configure os dias e horários que você joga na aba Perfil & JSON para ativar os blocos inteligentes.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {scheduleBlocks.slice(0, 3).map((block) => (
              <div
                key={`${block.dateIso}-${block.windowStartIso}`}
                className="surface-subtle p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-slate-100">
                    {block.label}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 num-tabular shrink-0">
                    <Clock className="h-3 w-3" />
                    {new Date(block.idealLoginIso).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>

                {block.finishingUpgrades.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Nenhum timer termina até aqui — bom bloco para farmar muros/recursos.
                  </p>
                ) : (
                  <ul className="space-y-1 text-[11px] text-slate-300">
                    {block.finishingUpgrades.slice(0, 3).map((u) => (
                      <li key={u.upgradeId} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {u.entityNamePt} Nv.{u.toLevel}
                        </span>
                        <span className="text-slate-500 num-tabular shrink-0">
                          {new Date(u.endsAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {block.antiIdleSuggestions[0] && (
                  <div className="flex items-start gap-1.5 border-t border-slate-800/80 pt-2 text-[11px] text-emerald-300">
                    <Hammer className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{block.antiIdleSuggestions[0].messagePt}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
