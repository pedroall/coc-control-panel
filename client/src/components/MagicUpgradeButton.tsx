import React, { useState } from 'react';
import { BookOpen, Hammer, ChevronDown } from 'lucide-react';
import {
  getEligibleMagicItemsForEntity,
  MAGIC_ITEM_NAMES_PT,
  type ClashAccount,
  type MagicItemType
} from '@coc-panel/shared';
import { api } from '../api/client';
import { GameIcon } from './GameIcon';

interface MagicUpgradeButtonProps {
  account: ClashAccount;
  entityId: string;
  targetLevel?: number;
  /** Se informado, opera em modo 'active_timer' (apenas Livros para finalizar imediatamente) */
  upgradeId?: string;
  onApplied: () => void;
  compact?: boolean;
}

/**
 * Botão/menu compacto para upar instantaneamente com Martelo ou finalizar com Livro.
 * Mostra apenas itens elegíveis para a entidade e quantidade real no estoque;
 * ao clicar, atualiza nível + estoque + sugestões do app inteiro em tempo real!
 */
export const MagicUpgradeButton: React.FC<MagicUpgradeButtonProps> = ({
  account,
  entityId,
  targetLevel,
  upgradeId,
  onApplied,
  compact = false
}) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mode = upgradeId ? 'active_timer' : 'instant_upgrade';
  const eligible = getEligibleMagicItemsForEntity(entityId, mode);
  if (eligible.length === 0) return null;

  const ownedEligible = eligible.filter((t) => (account.magicItems[t] ?? 0) > 0);
  const totalOwned = ownedEligible.reduce((s, t) => s + (account.magicItems[t] ?? 0), 0);

  const handleUse = async (itemType: MagicItemType) => {
    setBusy(true);
    setError(null);
    try {
      await api.magicUpgrade(account.id, {
        entityId,
        itemType,
        upgradeId,
        targetLevel,
        consumeFromInventory: true
      });
      setOpen(false);
      onApplied();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao usar item mágico.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative inline-block">
      <button
        type="button"
        disabled={busy}
        onClick={() => setOpen((o) => !o)}
        title={
          upgradeId
            ? 'Finalizar imediatamente usando Livro'
            : 'Upar instantaneamente com Martelo ou Livro'
        }
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
          totalOwned > 0
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            : 'border-slate-800 bg-[#151a24] text-slate-500 hover:text-slate-300'
        }`}
      >
        {upgradeId ? (
          <BookOpen className="h-3.5 w-3.5" />
        ) : (
          <Hammer className="h-3.5 w-3.5" />
        )}
        {!compact && (
          <span>
            {upgradeId ? 'Livro' : 'Martelo/Livro'}
            {totalOwned > 0 ? ` (${totalOwned})` : ''}
          </span>
        )}
        <ChevronDown className="h-3 w-3" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-1.5 w-64 rounded-xl border border-slate-700 bg-[#141924] p-2 shadow-lg">
            <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">
              {upgradeId
                ? 'Finalizar timer com Livro:'
                : 'Upar instantaneamente com:'}
            </div>
            <div className="space-y-1">
              {eligible.map((itemType) => {
                const qty = account.magicItems[itemType] ?? 0;
                return (
                  <button
                    key={itemType}
                    type="button"
                    disabled={busy || qty <= 0}
                    onClick={() => handleUse(itemType)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-slate-800 disabled:opacity-40"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <GameIcon entityId={itemType} size={24} />
                      <span className="truncate text-slate-100">
                        {MAGIC_ITEM_NAMES_PT[itemType]}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-semibold num-tabular ${
                        qty > 0 ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    >
                      {qty}x
                    </span>
                  </button>
                );
              })}
            </div>
            {error && <p className="mt-1.5 px-2 text-[11px] text-rose-400">{error}</p>}
            {totalOwned === 0 && (
              <p className="mt-1 px-2 text-[10px] text-slate-500">
                Sem estoque elegível — atualize seu estoque na aba Itens Mágicos.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
};
