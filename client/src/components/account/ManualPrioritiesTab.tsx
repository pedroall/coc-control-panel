import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Save, Search, SlidersHorizontal } from 'lucide-react';
import { COC_CATALOG, getMaxLevelForTh, type EntityCategory } from '@coc-panel/shared';
import { api, type AccountInsightsResponse } from '../../api/client';
import { GameIcon } from '../GameIcon';
import { NumberStepper } from '../NumberStepper';
import { CATEGORY_LABELS_PT, normalizeSearch } from '../FilterableSelectors';

interface ManualPrioritiesTabProps {
  insights: AccountInsightsResponse;
  onRefresh: () => void;
}

type CategoryGroupKey =
  | 'all'
  | 'buildings'
  | 'defenses'
  | 'traps'
  | 'heroes'
  | 'troops'
  | 'spells'
  | 'sieges'
  | 'pets'
  | 'equipment';

const CATEGORY_GROUPS: { key: CategoryGroupKey; label: string; match?: EntityCategory[] }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'buildings', label: 'Construções', match: ['building_offense', 'building_resource'] },
  { key: 'defenses', label: 'Defesas', match: ['defense_core', 'defense_standard'] },
  { key: 'traps', label: 'Armadilhas', match: ['trap'] },
  { key: 'heroes', label: 'Heróis', match: ['hero'] },
  { key: 'troops', label: 'Tropas', match: ['troop', 'dark_troop'] },
  { key: 'spells', label: 'Feitiços', match: ['spell', 'dark_spell'] },
  { key: 'sieges', label: 'Cercos', match: ['siege'] },
  { key: 'pets', label: 'Pets', match: ['pet'] },
  { key: 'equipment', label: 'Equipamentos', match: ['equipment'] }
];

const QUICK_LEVELS: { value: number; label: string; activeClass: string }[] = [
  {
    value: 0,
    label: 'Adiar',
    activeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40'
  },
  {
    value: 5,
    label: 'Média',
    activeClass: 'bg-slate-700 text-slate-100 border-slate-500'
  },
  {
    value: 8,
    label: 'Alta',
    activeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
  },
  {
    value: 10,
    label: 'Máx',
    activeClass: 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
  }
];

function areOverridesEqual(a: Record<string, number>, b: Record<string, number>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => a[k] === b[k]);
}

export const ManualPrioritiesTab: React.FC<ManualPrioritiesTabProps> = ({
  insights,
  onRefresh
}) => {
  const { account } = insights;
  const savedOverrides = useMemo<Record<string, number>>(
    () => ({ ...(account.entityPriorityOverrides ?? {}) }),
    [account.entityPriorityOverrides]
  );

  const [draft, setDraft] = useState<Record<string, number>>(savedOverrides);
  const [group, setGroup] = useState<CategoryGroupKey>('all');
  const [query, setQuery] = useState('');
  const [onlyOverridden, setOnlyOverridden] = useState(false);
  const [hideMaxed, setHideMaxed] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDraft({ ...(account.entityPriorityOverrides ?? {}) });
  }, [account.id, account.entityPriorityOverrides]);

  const dirty = useMemo(() => !areOverridesEqual(draft, savedOverrides), [draft, savedOverrides]);
  const overrideCount = Object.keys(draft).length;

  const items = useMemo(() => {
    const q = normalizeSearch(query);
    const activeGroup = CATEGORY_GROUPS.find((g) => g.key === group);

    return COC_CATALOG.filter((entity) => {
      const maxForTh = getMaxLevelForTh(entity, account.townHall);
      if (maxForTh <= 0) return false;
      const curLv = account.levels[entity.id]?.level ?? 0;
      if (hideMaxed && curLv >= maxForTh) return false;
      if (activeGroup?.match && !activeGroup.match.includes(entity.category)) return false;
      if (onlyOverridden && draft[entity.id] === undefined) return false;
      if (q && !normalizeSearch(entity.namePt).includes(q) && !normalizeSearch(entity.nameEn).includes(q)) {
        return false;
      }
      return true;
    }).sort((a, b) => {
      const aMan = draft[a.id];
      const bMan = draft[b.id];
      const aHas = aMan !== undefined ? 1 : 0;
      const bHas = bMan !== undefined ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      if (aMan !== undefined && bMan !== undefined && aMan !== bMan) return bMan - aMan;
      return b.stylePriority[account.style] - a.stylePriority[account.style] || a.namePt.localeCompare(b.namePt);
    });
  }, [account.levels, account.style, account.townHall, draft, group, hideMaxed, onlyOverridden, query]);

  const setEntityPriority = (entityId: string, val: number | undefined) => {
    setFeedback(null);
    setDraft((prev) => {
      const next = { ...prev };
      if (val === undefined) {
        delete next[entityId];
      } else {
        next[entityId] = Math.max(0, Math.min(10, Math.round(val)));
      }
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await api.updateAccount(account.id, { entityPriorityOverrides: draft });
      setFeedback('Prioridades manuais salvas e recalculadas em todo o painel.');
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleResetAll = () => {
    setFeedback(null);
    setDraft({});
  };

  const styleLabel = account.style === 'coringa' ? 'Coringa' : 'Normal';
  const armyLabel =
    account.armyFocus === 'flying'
      ? 'Aéreo'
      : account.armyFocus === 'ground'
        ? 'Terrestre'
        : 'Misto';

  return (
    <div className="space-y-4">
      {/* Cabeçalho contextual + barra de salvamento */}
      <div className="surface-panel p-4 sm:p-5 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-100">
              <SlidersHorizontal className="h-4 w-4 text-amber-400" />
              Ajuste Manual de Prioridades (Individual)
            </h2>
            <p className="text-xs leading-relaxed text-slate-400 max-w-3xl">
              As configurações iniciais da conta (<strong className="text-slate-200">{styleLabel}</strong> ·{' '}
              <strong className="text-slate-200">{armyLabel}</strong>) funcionam como{' '}
              <strong className="text-slate-200">preset / base de cálculo</strong> dos algoritmos.
              Defina abaixo uma nota manual (<strong className="text-amber-300">0 = Adiar</strong> até{' '}
              <strong className="text-amber-300">10 = Máxima</strong>) para qualquer construção, defesa,
              tropa, feitiço, pet ou equipamento — ou deixe em <strong className="text-slate-200">Auto</strong>{' '}
              para seguir o preset.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="rounded-lg border border-slate-800 bg-obsidian-950 px-2.5 py-1.5 text-xs text-slate-300 num-tabular">
              <strong className="text-amber-400">{overrideCount}</strong> ajuste(s) manual(is)
            </span>
            {overrideCount > 0 && (
              <button
                type="button"
                onClick={handleResetAll}
                className="btn-ghost py-1.5 text-xs"
                title="Voltar todos os itens para Auto (Preset)"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restaurar Preset
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !dirty}
              className="btn-gold py-1.5 text-xs disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Salvando...' : dirty ? 'Salvar Alterações' : 'Salvo'}
            </button>
          </div>
        </div>

        {feedback && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {feedback}
          </div>
        )}
      </div>

      {/* Filtros de categoria + busca */}
      <div className="surface-panel p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_GROUPS.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setGroup(g.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                group === g.key
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'border border-slate-800 bg-[#0d1017] text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar melhoria, tropa, feitiço, pet ou equipamento..."
              className="input-field pl-8 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyOverridden}
                onChange={(e) => setOnlyOverridden(e.target.checked)}
                className="accent-amber-500 rounded"
              />
              <span>Apenas alterados manualmente</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideMaxed}
                onChange={(e) => setHideMaxed(e.target.checked)}
                className="accent-amber-500 rounded"
              />
              <span>Ocultar já maximizados no CV {account.townHall}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Lista responsiva de itens */}
      <div className="surface-panel overflow-hidden">
        {items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Nenhum item encontrado com os filtros atuais.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {items.map((entity) => {
              const curLv = account.levels[entity.id]?.level ?? 0;
              const maxForTh = getMaxLevelForTh(entity, account.townHall);
              const manualVal = draft[entity.id];
              const isManual = manualVal !== undefined;
              const presetBase = entity.stylePriority[account.style];

              return (
                <div
                  key={entity.id}
                  className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                    isManual ? 'bg-amber-500/[0.04]' : 'hover:bg-slate-800/20'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <GameIcon entityId={entity.id} size={38} heroBadgeId={entity.heroId} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-100 truncate">
                          {entity.namePt}
                        </span>
                        <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                          {CATEGORY_LABELS_PT[entity.category] ?? entity.category}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400 num-tabular">
                        <span>
                          Nv.{curLv}/{maxForTh}
                        </span>
                        <span>·</span>
                        <span>Preset ({styleLabel}): {presetBase}/10</span>
                        {isManual && (
                          <span className="font-semibold text-cyan-300">
                            · Manual: {manualVal === 0 ? 'Adiar (0)' : `${manualVal}/10`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Controles ergonômicos: Auto + atalhos + Stepper 0..10 */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    <button
                      type="button"
                      onClick={() => setEntityPriority(entity.id, undefined)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        !isManual
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 font-semibold'
                          : 'border-slate-800 bg-obsidian-950 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}
                    >
                      Auto
                    </button>

                    {QUICK_LEVELS.map((qBtn) => (
                      <button
                        key={qBtn.value}
                        type="button"
                        onClick={() => setEntityPriority(entity.id, qBtn.value)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                          manualVal === qBtn.value
                            ? qBtn.activeClass
                            : 'border-slate-800 bg-obsidian-950 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                        }`}
                      >
                        {qBtn.label}
                      </button>
                    ))}

                    <div className="w-24 ml-0.5">
                      <NumberStepper
                        value={manualVal ?? presetBase}
                        onChange={(v) => setEntityPriority(entity.id, v)}
                        min={0}
                        max={10}
                        size="sm"
                        ariaLabel={`Prioridade manual de ${entity.namePt}`}
                        valueClassName={isManual ? 'text-amber-300 font-bold' : 'text-slate-400'}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
