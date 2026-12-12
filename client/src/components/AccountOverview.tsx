import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Download,
  Flame,
  Hammer,
  Plus,
  Sparkles,
  Bell,
  ChevronRight,
  Zap
} from 'lucide-react';
import { CATALOG_BY_ID } from '@coc-panel/shared';
import { api, type OverviewResponse } from '../api/client';
import { scheduleFarmNotifications } from '../utils/mobileNative';
import { GameIcon } from './GameIcon';
import { CATEGORY_LABELS_PT, normalizeSearch, UniversalFilterBar } from './FilterableSelectors';

interface AccountOverviewProps {
  data: OverviewResponse | null;
  loading: boolean;
  onSelectAccount: (accountId: string) => void;
  onOpenNewAccount: () => void;
  onSeedDemo: () => void;
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit'
  });
}

function fmtResource(val: number) {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
  return String(val);
}

export const AccountOverview: React.FC<AccountOverviewProps> = ({
  data,
  loading,
  onSelectAccount,
  onOpenNewAccount,
  onSeedDemo
}) => {
  const [accountFilter, setAccountFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [nameQuery, setNameQuery] = useState('');

  const filteredAccounts = useMemo(() => {
    if (!data) return [];
    const q = normalizeSearch(nameQuery);
    return data.accounts.filter((acc) => {
      if (accountFilter !== 'all' && acc.id !== accountFilter) return false;
      if (typeFilter === 'normal' && acc.style !== 'normal') return false;
      if (typeFilter === 'coringa' && acc.style !== 'coringa') return false;
      if (q && !normalizeSearch(acc.name).includes(q) && !normalizeSearch(acc.tag ?? '').includes(q)) {
        // Também mantém a conta se algum timer ativo dela corresponder ao nome buscado
        const hasMatchingUpgrade = acc.activeUpgrades.some((u) => {
          const ent = CATALOG_BY_ID[u.entityId];
          return ent && normalizeSearch(ent.namePt).includes(q);
        });
        if (!hasMatchingUpgrade) return false;
      }
      return true;
    });
  }, [data, accountFilter, typeFilter, nameQuery]);

  const filteredBlocks = useMemo(() => {
    if (!data) return [];
    const q = normalizeSearch(nameQuery);
    return data.scheduleBlocks.map((block) => ({
      ...block,
      finishingUpgrades: block.finishingUpgrades.filter((u) => {
        if (accountFilter !== 'all' && u.accountId !== accountFilter) return false;
        const ent = CATALOG_BY_ID[u.entityId];
        if (typeFilter !== 'all' && typeFilter !== 'normal' && typeFilter !== 'coringa') {
          if (typeFilter === 'builder' || typeFilter === 'lab' || typeFilter === 'pet_house') {
            if (u.slotType !== typeFilter) return false;
          } else if (ent?.category !== typeFilter) {
            return false;
          }
        }
        if (
          q &&
          !normalizeSearch(u.entityNamePt).includes(q) &&
          !normalizeSearch(u.accountName).includes(q)
        ) {
          return false;
        }
        return true;
      })
    }));
  }, [data, accountFilter, typeFilter, nameQuery]);
  const [notifMsg, setNotifMsg] = useState<string | null>(null);

  const enableNotifications = async () => {
    try {
      const msg = await scheduleFarmNotifications(data?.scheduleBlocks ?? []);
      setNotifMsg(msg);
      setTimeout(() => setNotifMsg(null), 5000);
    } catch (err) {
      setNotifMsg(err instanceof Error ? err.message : 'Erro ao ativar alertas.');
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 text-center text-slate-400">Carregando Central de Comando...</div>
    );
  }

  if (!data || data.accounts.length === 0) {
    return (
      <div className="card-glass mx-auto max-w-2xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          <Sparkles className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-bold text-slate-100">
          Bem-vindo ao Clash Control Panel
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
          Cadastre suas contas, importe o JSON oficial do jogo, configure os dias e horários em que
          você pode jogar e deixe o painel calcular o momento exato de entrar para farmar sem perder
          horas de construtor.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button onClick={onOpenNewAccount} className="btn-gold">
            <Plus className="h-4 w-4" /> Cadastrar Primeira Conta
          </button>
          <button onClick={onSeedDemo} className="btn-ghost">
            <Flame className="h-4 w-4 text-fuchsia-400" /> Criar 2 Contas Demo para Explorar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Topo com ações rápidas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-100">
            Central de Comando Multi-Contas
          </h1>
          <p className="text-sm text-slate-400">
            Visão unificada de todas as vilas sincronizadas com seus blocos livres de jogo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => api.downloadScheduleIcs()} className="btn-ghost text-sm">
            <Download className="h-4 w-4" /> Exportar .ics
          </button>
          <button onClick={enableNotifications} className="btn-ghost text-sm">
            <Bell className="h-4 w-4" /> Alertas
          </button>
          <button onClick={onOpenNewAccount} className="btn-primary text-sm">
            <Plus className="h-4 w-4" /> Nova Conta
          </button>
        </div>
      </div>

      {notifMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-300">
          {notifMsg}
        </div>
      )}

      {/* Filtros globais por Conta, Tipo e Nome */}
      <UniversalFilterBar
        accounts={data.accounts}
        accountFilter={accountFilter}
        onAccountFilterChange={setAccountFilter}
        typeFilter={typeFilter}
        onTypeFilterChange={setTypeFilter}
        nameQuery={nameQuery}
        onNameQueryChange={setNameQuery}
        namePlaceholder="Buscar por nome da conta ou melhoria (ex: Canhão, Rainha...)"
        typeOptions={[
          { value: 'all', label: 'Todos os Tipos' },
          { value: 'builder', label: 'Slot: Construtores & Heróis' },
          { value: 'lab', label: 'Slot: Laboratório' },
          { value: 'pet_house', label: 'Slot: Casa de Animais' },
          { value: 'normal', label: 'Estilo: Conta Normal' },
          { value: 'coringa', label: 'Estilo: Conta Coringa' },
          ...Object.entries(CATEGORY_LABELS_PT).map(([value, label]) => ({ value, label: `Tipo: ${label}` }))
        ]}
      />

      {/* Cards de Eficiência de Cada Conta */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredAccounts.map((acc) => {
          const eff = data.efficiency.find((e) => e.accountId === acc.id);
          const score = eff?.efficiencyScore ?? 0;
          const scoreColor =
            score >= 80 ? 'text-emerald-400' : score >= 55 ? 'text-amber-400' : 'text-rose-400';

          return (
            <button
              key={acc.id}
              onClick={() => onSelectAccount(acc.id)}
              className="card-glass group flex flex-col justify-between p-5 text-left transition hover:border-amber-500/50 hover:bg-obsidian-850/90"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-300">
                        CV {acc.townHall}
                      </span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                          acc.style === 'coringa'
                            ? 'bg-fuchsia-500/20 text-fuchsia-300'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {acc.style === 'coringa' ? 'Coringa' : 'Normal'}
                      </span>
                      <span className="rounded-lg bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                        {acc.armyFocus === 'flying'
                          ? 'Aéreo'
                          : acc.armyFocus === 'ground'
                            ? 'Terrestre'
                            : 'Misto'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-slate-100 group-hover:text-amber-300">
                      {acc.name}
                    </h3>
                    {acc.tag && <p className="text-xs text-slate-500">{acc.tag}</p>}
                  </div>
                  <div className="text-right">
                    <div className={`text-2xl font-black ${scoreColor}`}>{score}%</div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Eficiência
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-obsidian-950/70 p-2 border border-slate-800/80">
                    <div className="font-bold text-amber-300">
                      {eff?.activeBuilders ?? 0}/{acc.buildersCount}
                    </div>
                    <div className="text-[10px] text-slate-400">Construtores</div>
                  </div>
                  <div className="rounded-xl bg-obsidian-950/70 p-2 border border-slate-800/80">
                    <div className={`font-bold ${eff?.labBusy ? 'text-cyan-400' : 'text-rose-400'}`}>
                      {eff?.labBusy ? 'Ativo' : 'Parado'}
                    </div>
                    <div className="text-[10px] text-slate-400">Laboratório</div>
                  </div>
                  <div className="rounded-xl bg-obsidian-950/70 p-2 border border-slate-800/80">
                    <div
                      className={`font-bold ${
                        acc.townHall < 14
                          ? 'text-slate-500'
                          : eff?.petHouseBusy
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {acc.townHall < 14 ? 'CV14' : eff?.petHouseBusy ? 'Ativo' : 'Parado'}
                    </div>
                    <div className="text-[10px] text-slate-400">Pets</div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                <span>
                  Ocioso proj./sem:{' '}
                  <strong className="text-slate-200">{eff?.projectedWeeklyIdleHours ?? 0}h</strong>
                </span>
                <span className="flex items-center gap-1 font-semibold text-amber-400">
                  Gerenciar <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Agenda Consolidada por Blocos de Jogo */}
      <div className="card-glass p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Calendar className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                Agenda Inteligente — Blocos Ideais para Entrar e Farmar
              </h2>
              <p className="text-xs text-slate-400">
                Agrupa automaticamente o término das melhorias de todas as contas nas janelas que você tem disponíveis.
              </p>
            </div>
          </div>
        </div>

        {data.scheduleBlocks.length === 0 ? (
          <p className="text-sm text-slate-400">
            Configure seus dias e horários de jogo no Perfil da conta para visualizar os blocos.
          </p>
        ) : (
          <div className="space-y-4">
            {filteredBlocks.map((block) => (
              <div
                key={`${block.dateIso}-${block.windowStartIso}`}
                className="rounded-2xl border border-slate-800 bg-obsidian-950/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {fmtDate(block.windowStartIso)}
                    </div>
                    <h3 className="text-base font-bold text-slate-100">{block.label}</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300">
                      <Clock className="h-3.5 w-3.5" />
                      Horário Ideal de Login: {fmtTime(block.idealLoginIso)}
                    </div>
                    {(block.totalLootNeeded.gold > 0 ||
                      block.totalLootNeeded.elixir > 0 ||
                      block.totalLootNeeded.dark_elixir > 0) && (
                      <div className="flex items-center gap-2 rounded-xl bg-obsidian-900 px-3 py-1.5 text-xs text-slate-300 border border-slate-800">
                        <span className="text-amber-400">
                          Ouro: {fmtResource(block.totalLootNeeded.gold)}
                        </span>
                        <span className="text-fuchsia-400">
                          Elixir: {fmtResource(block.totalLootNeeded.elixir)}
                        </span>
                        <span className="text-indigo-300">
                          EN: {fmtResource(block.totalLootNeeded.dark_elixir)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {block.finishingUpgrades.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Nenhuma melhoria prevista para terminar até este bloco — ótimo horário para farmar muros ou estocar recursos.
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {block.finishingUpgrades.map((u) => (
                      <button
                        key={u.upgradeId}
                        onClick={() => onSelectAccount(u.accountId)}
                        className="flex items-center gap-3 rounded-xl border border-slate-800 bg-obsidian-900/90 p-2.5 text-left transition hover:border-amber-500/40"
                      >
                        <GameIcon entityId={u.entityId} size={38} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-slate-100">
                            {u.entityNamePt} → Nv.{u.toLevel}
                          </div>
                          <div className="truncate text-xs text-slate-400">
                            {u.accountName} • termina {fmtTime(u.endsAt)}
                          </div>
                          {u.idleHoursBeforeWindow >= 3 && (
                            <div className="text-[11px] text-amber-400">
                              ⚠ {u.idleHoursBeforeWindow}h livre antes do seu horário
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {block.potionSyncTip && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    <Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>{block.potionSyncTip}</span>
                  </div>
                )}

                {block.antiIdleSuggestions.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {block.antiIdleSuggestions.map((s) => (
                      <div
                        key={`${s.accountId}-${s.entityId}`}
                        className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/30 px-3 py-1.5 text-xs text-emerald-200"
                      >
                        <Hammer className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>
                          <strong>[{s.accountName}]</strong> {s.messagePt}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
