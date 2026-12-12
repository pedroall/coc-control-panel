import React, { useMemo, useState } from 'react';
import { Play, Sparkles } from 'lucide-react';
import {
  CATALOG_BY_ID,
  COC_CATALOG,
  estimateUpgradeCost,
  estimateUpgradeHours,
  getMaxLevelForTh,
  type ClashAccount
} from '@coc-panel/shared';
import { api, type AccountInsightsResponse } from '../../api/client';
import { GameIcon } from '../GameIcon';
import { ActionGuidanceBanner } from '../ActionGuidanceBanner';
import { MagicUpgradeButton } from '../MagicUpgradeButton';
import { NumberStepper } from '../NumberStepper';
import { normalizeSearch, UniversalFilterBar } from '../FilterableSelectors';

interface PetsTabProps {
  insights: AccountInsightsResponse;
  accounts: ClashAccount[];
  onSelectAccount: (accountId: string) => void;
  onRefresh: () => void;
}

export const PetsTab: React.FC<PetsTabProps> = ({
  insights,
  accounts,
  onSelectAccount,
  onRefresh
}) => {
  const { account, priorities, magicItems } = insights;
  const [typeFilter, setTypeFilter] = useState('all');
  const [nameQuery, setNameQuery] = useState('');
  const petPotion = magicItems.find((m) => m.itemType === 'pet_potion');
  const allPets = COC_CATALOG.filter((e) => e.category === 'pet');

  const priorityRankMap = new Map(
    priorities.pets.map((p, idx) => [p.entityId, { rank: idx + 1, rec: p }])
  );

  const sortedPets = useMemo(() => {
    const q = normalizeSearch(nameQuery);
    return [...allPets]
      .filter((pet) => {
        if (typeFilter !== 'all' && pet.recommendedHeroId !== typeFilter) return false;
        if (q && !normalizeSearch(pet.namePt).includes(q) && !normalizeSearch(pet.nameEn).includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ra = priorityRankMap.get(a.id)?.rank ?? 99;
        const rb = priorityRankMap.get(b.id)?.rank ?? 99;
        return ra - rb;
      });
  }, [allPets, typeFilter, nameQuery, priorityRankMap]);

  const handleSetLevel = async (petId: string, level: number, maxLevel: number) => {
    await api.updateLevels(account.id, { [petId]: Math.max(0, Math.min(maxLevel, level)) });
    onRefresh();
  };

  const handleStartPetTimer = async (petId: string, currentLevel: number) => {
    const pet = CATALOG_BY_ID[petId];
    if (!pet) return;
    const toLevel = currentLevel + 1;
    await api.addUpgrade(account.id, {
      entityId: petId,
      toLevel,
      durationHours: estimateUpgradeHours(pet, toLevel, account.goldPassDiscount)
    });
    onRefresh();
  };

  const topPetRec = priorities.pets[0];

  return (
    <div className="space-y-5">
      <ActionGuidanceBanner
        tone={account.townHall >= 14 && !insights.efficiency.petHouseBusy ? 'warning' : 'info'}
        title="Como priorizar seus Pets e a Casa de Animais"
        summary={
          account.townHall < 14
            ? 'A Casa de Animais desbloqueia no CV 14. Use esta lista para planejar quais Pets focar assim que avançar.'
            : !insights.efficiency.petHouseBusy && topPetRec
              ? `Sua Casa de Animais está livre! Recomendação #1 para o foco ${account.armyFocus === 'flying' ? 'Aéreo' : account.armyFocus === 'ground' ? 'Terrestre' : 'Misto'}: subir ${topPetRec.namePt} para o Nv.${topPetRec.nextLevel}.`
              : `Casa de Animais em andamento! Quando terminar, o próximo alvo da fila é ${topPetRec?.namePt ?? 'o próximo pet pendente'}.`
        }
        bullets={[
          'Cada Pet exibe o selo do Herói ideal no canto do ícone para facilitar a montagem do ataque.',
          'Evite gastar Elixir Negro em L.A.S.S.I antes de maximizar Raposa Espiritual, Fênix, Unicórnio e Corvo Ganancioso.'
        ]}
      />

      {account.townHall < 14 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-200">
          Os Pets (Casa de Animais) são desbloqueados no <strong>CV 14</strong>. Você já pode
          visualizar a ordem recomendada para quando subir de Centro de Vila!
        </div>
      )}

      {petPotion && (
        <div className="card-glass flex flex-wrap items-center justify-between gap-3 p-4 border-emerald-500/30">
          <div className="flex items-center gap-3">
            <GameIcon entityId="pet_potion" size={44} />
            <div>
              <h3 className="flex items-center gap-1.5 font-bold text-slate-100">
                <Sparkles className="h-4 w-4 text-emerald-400" />
                Recomendação de Poção de Animais ({petPotion.ownedCount} no estoque)
              </h3>
              <p className="text-xs text-slate-300">{petPotion.recommendationPt}</p>
            </div>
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
        namePlaceholder="Filtrar pet por nome (ex: Raposa, Corvo, Fênix...)"
        typeOptions={[
          { value: 'all', label: 'Todos os Heróis (Par Ideal)' },
          { value: 'barbarian_king', label: 'Par: Rei Bárbaro' },
          { value: 'archer_queen', label: 'Par: Rainha Arqueira' },
          { value: 'grand_warden', label: 'Par: Grande Guardião' },
          { value: 'royal_champion', label: 'Par: Campeã Real' },
          { value: 'minion_prince', label: 'Par: Príncipe Servo' },
          { value: 'dragon_duke', label: 'Par: Duque Dragão' }
        ]}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {sortedPets.map((pet) => {
          const maxForTh = getMaxLevelForTh(pet, account.townHall);
          const unlocked = maxForTh > 0;
          const level = account.levels[pet.id]?.level ?? 0;
          const rankInfo = priorityRankMap.get(pet.id);
          const isMax = unlocked && level >= maxForTh;
          const nextHours = unlocked && !isMax ? estimateUpgradeHours(pet, level + 1, account.goldPassDiscount) : 0;
          const nextCost = unlocked && !isMax ? estimateUpgradeCost(pet, level + 1, account.goldPassDiscount) : 0;
          const heroName = pet.recommendedHeroId ? CATALOG_BY_ID[pet.recommendedHeroId]?.namePt : undefined;

          return (
            <div
              key={pet.id}
              className={`card-glass flex flex-col justify-between gap-3 p-4 ${
                !unlocked ? 'opacity-55' : isMax ? 'border-emerald-500/35' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <GameIcon entityId={pet.id} size={48} heroBadgeId={pet.recommendedHeroId} />
                  <div>
                    <div className="flex items-center gap-2">
                      {rankInfo && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-black text-amber-300">
                          #{rankInfo.rank}
                        </span>
                      )}
                      <h4 className="font-bold text-slate-100">{pet.namePt}</h4>
                      <span className="text-[11px] text-slate-500">CV{pet.unlockTh}+</span>
                    </div>
                    {heroName && (
                      <div className="text-xs text-emerald-300">
                        Par ideal: <strong>{heroName}</strong>
                      </div>
                    )}
                    {pet.tipPt && <p className="mt-1 text-xs text-slate-400">{pet.tipPt}</p>}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                <NumberStepper
                  value={level}
                  onChange={(v) => handleSetLevel(pet.id, v, maxForTh || 15)}
                  min={0}
                  max={maxForTh || 15}
                  disabled={!unlocked}
                  size="sm"
                  suffix={`/${maxForTh || 10}`}
                  ariaLabel={`Nível de ${pet.namePt}`}
                  valueClassName="text-amber-300"
                  className="w-[126px]"
                />

                {unlocked && !isMax ? (
                  <div className="flex items-center gap-1.5">
                    <MagicUpgradeButton
                      account={account}
                      entityId={pet.id}
                      targetLevel={level + 1}
                      onApplied={onRefresh}
                    />
                    <button
                      type="button"
                      onClick={() => handleStartPetTimer(pet.id, level)}
                      className="btn-ghost py-1 text-xs"
                    >
                      <Play className="h-3.5 w-3.5 text-emerald-400" />
                      Upar Nv.{level + 1} ({Math.round(nextHours / 24)}d • {Math.round(nextCost / 1000)}k EN)
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-emerald-400">
                    {isMax ? 'Maximizado!' : `Libera CV${pet.unlockTh}`}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
