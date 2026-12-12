import React, { useMemo, useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { COC_CATALOG, getMaxLevelForTh, type ClashAccount, type EntityCategory } from '@coc-panel/shared';
import { api, type AccountInsightsResponse } from '../../api/client';
import { GameIcon } from '../GameIcon';
import { ActionGuidanceBanner } from '../ActionGuidanceBanner';
import { NumberStepper } from '../NumberStepper';
import { normalizeSearch, UniversalFilterBar } from '../FilterableSelectors';

interface LevelsEditorTabProps {
  insights: AccountInsightsResponse;
  accounts: ClashAccount[];
  onSelectAccount: (accountId: string) => void;
  onRefresh: () => void;
}

const CATEGORY_FILTERS: { id: 'all' | EntityCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'building_offense', label: 'Ofensiva' },
  { id: 'building_resource', label: 'Recursos' },
  { id: 'defense_core', label: 'Defesas Core' },
  { id: 'defense_standard', label: 'Defesas Leves' },
  { id: 'trap', label: 'Armadilhas' },
  { id: 'hero', label: 'Heróis' },
  { id: 'troop', label: 'Tropas' },
  { id: 'dark_troop', label: 'Tropas Sombrias' },
  { id: 'spell', label: 'Feitiços' },
  { id: 'dark_spell', label: 'Feitiços Sombrios' },
  { id: 'siege', label: 'Cerco' },
  { id: 'pet', label: 'Pets' },
  { id: 'equipment', label: 'Equipamentos' }
];

export const LevelsEditorTab: React.FC<LevelsEditorTabProps> = ({
  insights,
  accounts,
  onSelectAccount,
  onRefresh
}) => {
  const { account } = insights;
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState<'all' | EntityCategory>('all');
  const [pending, setPending] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const items = useMemo(() => {
    const q = normalizeSearch(search);
    return COC_CATALOG.filter((e) => {
      if (getMaxLevelForTh(e, account.townHall) <= 0) return false;
      if (cat !== 'all' && e.category !== cat) return false;
      if (q && !normalizeSearch(e.namePt).includes(q) && !normalizeSearch(e.nameEn).includes(q)) {
        return false;
      }
      return true;
    });
  }, [account.townHall, cat, search]);

  const getLevel = (entityId: string) =>
    pending[entityId] ?? account.levels[entityId]?.level ?? 0;

  const setLocal = (entityId: string, val: number, max: number) => {
    const clean = Math.max(0, Math.min(max, val));
    setPending((p) => ({ ...p, [entityId]: clean }));
  };

  const pendingCount = Object.keys(pending).length;

  const handleSaveAll = async () => {
    if (pendingCount === 0) return;
    setSaving(true);
    try {
      await api.updateLevels(account.id, pending);
      setPending({});
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const belowMaxCount = useMemo(
    () =>
      items.filter((i) => (pending[i.id] ?? account.levels[i.id]?.level ?? 0) < getMaxLevelForTh(i, account.townHall))
        .length,
    [items, pending, account.levels, account.townHall]
  );

  return (
    <div className="space-y-4">
      <ActionGuidanceBanner
        tone={pendingCount > 0 ? 'warning' : 'info'}
        title="Quando usar o Editor Rápido de Níveis"
        summary={`Exibindo ${items.length} item(ns) no filtro atual (${belowMaxCount} ainda abaixo do máximo do CV ${account.townHall}). Use esta tela para ajustes rápidos após concluir upgrades no jogo sem precisar colar o JSON inteiro.`}
        bullets={[
          'Para atualizar tudo de uma vez (incluindo 43 equipamentos, 12 pets, ajudantes e timers), use a importação de JSON na aba "Perfil & JSON".',
          'Clique em "Máx" para marcar rapidamente itens já maximizados no seu CV e depois salve em lote.'
        ]}
      />

      <div className="card-glass p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[260px]">
            <UniversalFilterBar
              accounts={accounts}
              accountFilter={account.id}
              onAccountFilterChange={(id) => {
                if (id !== 'all' && id !== account.id) onSelectAccount(id);
              }}
              typeFilter={cat}
              onTypeFilterChange={(v) => setCat(v as 'all' | EntityCategory)}
              nameQuery={search}
              onNameQueryChange={setSearch}
              namePlaceholder="Buscar estrutura, defesa, tropa, herói, pet ou equipamento..."
              typeOptions={CATEGORY_FILTERS.map((f) => ({ value: f.id, label: f.label }))}
            />
          </div>

          <button
            onClick={handleSaveAll}
            disabled={pendingCount === 0 || saving}
            className="btn-gold text-xs py-2.5"
          >
            <CheckCheck className="h-4 w-4" />
            {saving
              ? 'Salvando...'
              : pendingCount > 0
                ? `Salvar ${pendingCount} alteração(ões)`
                : 'Tudo Salvo'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const max = getMaxLevelForTh(item, account.townHall);
          const lv = getLevel(item.id);
          const dirty = pending[item.id] !== undefined;

          return (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                dirty
                  ? 'border-amber-400 bg-amber-500/10'
                  : lv >= max
                    ? 'border-emerald-500/30 bg-emerald-950/15'
                    : 'border-slate-800 bg-obsidian-900/90'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <GameIcon entityId={item.id} size={38} heroBadgeId={item.heroId} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-slate-100">{item.namePt}</div>
                  <div className="text-[11px] text-slate-400">Máx CV{account.townHall}: {max}</div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <NumberStepper
                  value={lv}
                  onChange={(v) => setLocal(item.id, v, max)}
                  min={0}
                  max={max}
                  size="sm"
                  ariaLabel={`Nível de ${item.namePt}`}
                  valueClassName="text-amber-300"
                  className="w-[106px]"
                />
                <button
                  type="button"
                  onClick={() => setLocal(item.id, max, max)}
                  title="Definir no máximo do CV"
                  className="h-[34px] rounded-lg border border-emerald-600/40 bg-emerald-950/40 px-2 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/50"
                >
                  Máx
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
