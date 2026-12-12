import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Clock,
  ListOrdered,
  Sparkles,
  Shield,
  PawPrint,
  Sliders,
  SlidersHorizontal,
  UserCog,
  Download
} from 'lucide-react';
import type { ClashAccount } from '@coc-panel/shared';
import { api, subscribeDataChanges, type AccountInsightsResponse } from '../api/client';
import { OverviewTab } from './account/OverviewTab';
import { TimersTab } from './account/TimersTab';
import { PrioritiesTab } from './account/PrioritiesTab';
import { ManualPrioritiesTab } from './account/ManualPrioritiesTab';
import { MagicItemsTab } from './account/MagicItemsTab';
import { EquipmentTab } from './account/EquipmentTab';
import { PetsTab } from './account/PetsTab';
import { LevelsEditorTab } from './account/LevelsEditorTab';
import { ProfileImportTab } from './account/ProfileImportTab';

interface AccountDetailProps {
  accountId: string;
  accounts: ClashAccount[];
  onSelectAccount: (accountId: string) => void;
  onBack: () => void;
  onChanged: () => void;
}

type TabKey =
  | 'overview'
  | 'timers'
  | 'priorities'
  | 'manual_priorities'
  | 'magic'
  | 'equipment'
  | 'pets'
  | 'levels'
  | 'profile';

export const AccountDetail: React.FC<AccountDetailProps> = ({
  accountId,
  accounts,
  onSelectAccount,
  onBack,
  onChanged
}) => {
  const [insights, setInsights] = useState<AccountInsightsResponse | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.getInsights(accountId);
      setInsights(res);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    load(false);
  }, [load]);

  // Atualização em tempo real: sempre que qualquer alteração ocorrer (timer, martelo, livro, nível, medalha)
  // ou a cada 30s (para timers expirando ao vivo), recalcula todas as sugestões silenciosamente sem piscar a tela!
  useEffect(() => {
    const unsub = subscribeDataChanges(() => {
      load(true);
    });
    const tick = setInterval(() => {
      load(true);
    }, 30_000);
    return () => {
      unsub();
      clearInterval(tick);
    };
  }, [load]);

  const handleRefresh = () => {
    load(true);
    onChanged();
  };

  if (loading && !insights) {
    return <div className="py-16 text-center text-slate-400">Carregando vila...</div>;
  }

  if (!insights) {
    return (
      <div className="card-glass p-8 text-center">
        <p className="text-slate-300">Conta não encontrada.</p>
        <button onClick={onBack} className="btn-ghost mt-4">
          Voltar
        </button>
      </div>
    );
  }

  const { account, efficiency } = insights;

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: 'Visão Geral', icon: <Compass className="h-4 w-4" /> },
    { key: 'timers', label: 'Timers & Slots', icon: <Clock className="h-4 w-4" /> },
    { key: 'priorities', label: 'Prioridades', icon: <ListOrdered className="h-4 w-4" /> },
    { key: 'manual_priorities', label: 'Ajuste Manual', icon: <SlidersHorizontal className="h-4 w-4" /> },
    { key: 'magic', label: 'Itens Mágicos', icon: <Sparkles className="h-4 w-4" /> },
    { key: 'equipment', label: 'Equipamentos', icon: <Shield className="h-4 w-4" /> },
    { key: 'pets', label: 'Pets', icon: <PawPrint className="h-4 w-4" /> },
    { key: 'levels', label: 'Editar Níveis', icon: <Sliders className="h-4 w-4" /> },
    { key: 'profile', label: 'Perfil & JSON', icon: <UserCog className="h-4 w-4" /> }
  ];

  return (
    <div className="space-y-5">
      {/* Cabeçalho da Conta — limpo, hierarquia clara, sem excesso de pills */}
      <div className="surface-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="btn-ghost p-2" title="Voltar para todas as contas">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-slate-100">{account.name}</h1>
                <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-300">
                  CV {account.townHall}
                </span>
                <span className="text-xs text-slate-400">
                  {account.style === 'coringa' ? 'Coringa' : 'Normal'} ·{' '}
                  {account.armyFocus === 'flying'
                    ? 'Aéreo'
                    : account.armyFocus === 'ground'
                      ? 'Terrestre'
                      : 'Misto'}
                  {account.goldPassDiscount > 0 ? ` · Passe -${account.goldPassDiscount}%` : ''}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400 num-tabular">
                Eficiência: <strong className="text-emerald-400">{efficiency.efficiencyScore}%</strong>{' '}
                · Construtores {efficiency.activeBuilders}/{account.buildersCount} · Aprendiz Nv.
                {account.helpers.buildersApprentice} · Assistente Lab Nv.
                {account.helpers.labAssistant}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {accounts.length > 1 && (
              <select
                value={account.id}
                onChange={(e) => onSelectAccount(e.target.value)}
                aria-label="Trocar de conta"
                className="input-field w-auto py-1.5 text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    Conta: {a.name} (CV{a.townHall})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => api.downloadScheduleIcs(account.id)}
              className="btn-ghost py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Agenda .ics
            </button>
          </div>
        </div>

        {/* Navegação de Abas com indicador inferior sóbrio */}
        <div className="flex gap-1 overflow-x-auto border-t border-slate-800/80 bg-[#0e121a] px-3 pt-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${
                tab === t.key
                  ? 'border-amber-400 text-amber-300 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Conteúdo da Aba */}
      {tab === 'overview' && (
        <OverviewTab
          insights={insights}
          onNavigateTab={setTab}
          onRefresh={handleRefresh}
        />
      )}
      {tab === 'timers' && (
        <TimersTab
          insights={insights}
          accounts={accounts}
          onSelectAccount={onSelectAccount}
          onRefresh={handleRefresh}
        />
      )}
      {tab === 'priorities' && (
        <PrioritiesTab
          insights={insights}
          accounts={accounts}
          onSelectAccount={onSelectAccount}
          onRefresh={handleRefresh}
        />
      )}
      {tab === 'manual_priorities' && (
        <ManualPrioritiesTab insights={insights} onRefresh={handleRefresh} />
      )}
      {tab === 'magic' && (
        <MagicItemsTab
          insights={insights}
          accounts={accounts}
          onSelectAccount={onSelectAccount}
          onRefresh={handleRefresh}
        />
      )}
      {tab === 'equipment' && (
        <EquipmentTab
          insights={insights}
          accounts={accounts}
          onSelectAccount={onSelectAccount}
          onRefresh={handleRefresh}
        />
      )}
      {tab === 'pets' && (
        <PetsTab
          insights={insights}
          accounts={accounts}
          onSelectAccount={onSelectAccount}
          onRefresh={handleRefresh}
        />
      )}
      {tab === 'levels' && (
        <LevelsEditorTab
          insights={insights}
          accounts={accounts}
          onSelectAccount={onSelectAccount}
          onRefresh={handleRefresh}
        />
      )}
      {tab === 'profile' && (
        <ProfileImportTab
          insights={insights}
          onRefresh={handleRefresh}
          onDeleted={() => {
            onChanged();
            onBack();
          }}
        />
      )}
    </div>
  );
};
