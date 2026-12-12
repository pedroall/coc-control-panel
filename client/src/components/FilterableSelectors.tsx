import React, { useMemo, useState } from 'react';
import { Filter, Search } from 'lucide-react';
import type { CatalogEntity, ClashAccount, EntityCategory } from '@coc-panel/shared';
import { GameIcon } from './GameIcon';

export const CATEGORY_LABELS_PT: Record<EntityCategory, string> = {
  building_offense: 'Ofensiva',
  building_resource: 'Recursos',
  defense_core: 'Defesa Core',
  defense_standard: 'Defesa Padrão',
  trap: 'Armadilha',
  hero: 'Herói',
  troop: 'Tropa',
  dark_troop: 'Tropa Sombria',
  spell: 'Feitiço',
  dark_spell: 'Feitiço Sombrio',
  siege: 'Máquina de Cerco',
  pet: 'Pet',
  equipment: 'Equipamento'
};

export function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

interface FilterableEntitySelectProps {
  entities: CatalogEntity[];
  value: string;
  onChange: (entityId: string) => void;
  accounts?: ClashAccount[];
  selectedAccountId?: string;
  onAccountChange?: (accountId: string) => void;
  label?: string;
}

/**
 * Seletor completo com filtros integrados por Conta (opcional), Tipo/Categoria e Nome.
 */
export const FilterableEntitySelect: React.FC<FilterableEntitySelectProps> = ({
  entities,
  value,
  onChange,
  accounts,
  selectedAccountId,
  onAccountChange,
  label = 'Item do Jogo'
}) => {
  const [typeFilter, setTypeFilter] = useState<'all' | EntityCategory>('all');
  const [nameQuery, setNameQuery] = useState('');

  const availableCategories = useMemo(() => {
    const set = new Set(entities.map((e) => e.category));
    return Array.from(set);
  }, [entities]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(nameQuery);
    return entities.filter((e) => {
      if (typeFilter !== 'all' && e.category !== typeFilter) return false;
      if (q) {
        const pt = normalizeSearch(e.namePt);
        const en = normalizeSearch(e.nameEn);
        if (!pt.includes(q) && !en.includes(q)) return false;
      }
      return true;
    });
  }, [entities, typeFilter, nameQuery]);

  // Se o item atual não estiver nos filtrados mas houver resultados, mantém selecionável na lista
  const selectedEntity = entities.find((e) => e.id === value);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {accounts && accounts.length > 0 && onAccountChange && (
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Filtrar / Selecionar Conta</label>
            <select
              value={selectedAccountId ?? ''}
              onChange={(e) => onAccountChange(e.target.value)}
              className="input-field py-1.5 text-xs"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} (CV{a.townHall})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Filtrar por Tipo</label>
          <select
            value={typeFilter}
            onChange={(e) => {
              const nextCat = e.target.value as 'all' | EntityCategory;
              setTypeFilter(nextCat);
              const q = normalizeSearch(nameQuery);
              const nextList = entities.filter((ent) => {
                if (nextCat !== 'all' && ent.category !== nextCat) return false;
                if (q && !normalizeSearch(ent.namePt).includes(q) && !normalizeSearch(ent.nameEn).includes(q)) {
                  return false;
                }
                return true;
              });
              if (nextList.length > 0 && !nextList.some((x) => x.id === value)) {
                onChange(nextList[0].id);
              }
            }}
            className="input-field py-1.5 text-xs"
          >
            <option value="all">Todos os Tipos ({entities.length})</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS_PT[cat]}
              </option>
            ))}
          </select>
        </div>

        <div className={accounts && accounts.length > 0 && onAccountChange ? '' : 'sm:col-span-2'}>
          <label className="mb-1 block text-[11px] text-slate-400">Filtrar por Nome</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={nameQuery}
              onChange={(e) => {
                const nextQ = e.target.value;
                setNameQuery(nextQ);
                const q = normalizeSearch(nextQ);
                const nextList = entities.filter((ent) => {
                  if (typeFilter !== 'all' && ent.category !== typeFilter) return false;
                  if (q && !normalizeSearch(ent.namePt).includes(q) && !normalizeSearch(ent.nameEn).includes(q)) {
                    return false;
                  }
                  return true;
                });
                if (nextList.length > 0 && !nextList.some((x) => x.id === value)) {
                  onChange(nextList[0].id);
                }
              }}
              placeholder="Buscar nome (ex: Canhão, Rainha, Totem...)"
              className="input-field py-1.5 pl-8 text-xs"
            />
          </div>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-[11px] text-slate-400">
          {label} ({filtered.length} encontrado{filtered.length === 1 ? '' : 's'})
        </label>
        <div className="flex items-center gap-2">
          {selectedEntity && (
            <GameIcon
              entityId={selectedEntity.id}
              size={38}
              heroBadgeId={selectedEntity.heroId}
            />
          )}
          <select
            className="input-field py-2 text-sm flex-1"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          >
            {filtered.length === 0 ? (
              <option value={value}>Nenhum item corresponde ao filtro</option>
            ) : (
              filtered.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.namePt} — {CATEGORY_LABELS_PT[e.category]}
                </option>
              ))
            )}
          </select>
        </div>
      </div>
    </div>
  );
};

interface UniversalFilterBarProps {
  accounts?: ClashAccount[];
  accountFilter?: string;
  onAccountFilterChange?: (val: string) => void;
  typeOptions: { value: string; label: string }[];
  typeFilter: string;
  onTypeFilterChange: (val: string) => void;
  nameQuery: string;
  onNameQueryChange: (val: string) => void;
  namePlaceholder?: string;
}

/**
 * Barra de filtros unificada (Conta + Tipo + Nome) para qualquer listagem ou seleção.
 */
export const UniversalFilterBar: React.FC<UniversalFilterBarProps> = ({
  accounts,
  accountFilter,
  onAccountFilterChange,
  typeOptions,
  typeFilter,
  onTypeFilterChange,
  nameQuery,
  onNameQueryChange,
  namePlaceholder = 'Filtrar por nome...'
}) => {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/90 bg-obsidian-950/70 p-2.5">
      <div className="flex items-center gap-1.5 px-1 text-xs font-semibold text-slate-400">
        <Filter className="h-3.5 w-3.5 text-amber-400" />
        <span className="hidden sm:inline">Filtros:</span>
      </div>

      {accounts && accounts.length > 0 && onAccountFilterChange && (
        <select
          value={accountFilter ?? 'all'}
          onChange={(e) => onAccountFilterChange(e.target.value)}
          className="input-field w-auto min-w-[150px] py-1.5 text-xs"
          aria-label="Filtrar por conta"
        >
          <option value="all">Todas as Contas ({accounts.length})</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} (CV{a.townHall})
            </option>
          ))}
        </select>
      )}

      <select
        value={typeFilter}
        onChange={(e) => onTypeFilterChange(e.target.value)}
        className="input-field w-auto min-w-[150px] py-1.5 text-xs"
        aria-label="Filtrar por tipo"
      >
        {typeOptions.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <div className="relative flex-1 min-w-[180px]">
        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
        <input
          type="text"
          value={nameQuery}
          onChange={(e) => onNameQueryChange(e.target.value)}
          placeholder={namePlaceholder}
          className="input-field py-1.5 pl-8 text-xs"
        />
      </div>
    </div>
  );
};
