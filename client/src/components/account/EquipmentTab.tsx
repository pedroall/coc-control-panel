import React, { useMemo, useState } from 'react';
import { Gem, Shield, Save, AlertCircle } from 'lucide-react';
import { CATALOG_BY_ID, type ClashAccount } from '@coc-panel/shared';
import { api, type AccountInsightsResponse } from '../../api/client';
import { GameIcon } from '../GameIcon';
import { ActionGuidanceBanner } from '../ActionGuidanceBanner';
import { NumberStepper } from '../NumberStepper';
import { normalizeSearch, UniversalFilterBar } from '../FilterableSelectors';

interface EquipmentTabProps {
  insights: AccountInsightsResponse;
  accounts: ClashAccount[];
  onSelectAccount: (accountId: string) => void;
  onRefresh: () => void;
}

const ORE_LABEL = {
  shiny: 'Minério Brilhante',
  glowy: 'Minério Reluzente',
  starry: 'Minério Estrelado',
  none: 'Sem gargalo (pronto para upar!)'
};

export const EquipmentTab: React.FC<EquipmentTabProps> = ({
  insights,
  accounts,
  onSelectAccount,
  onRefresh
}) => {
  const { account, ores, heroLoadouts } = insights;
  const [oreStock, setOreStock] = useState(account.ores);
  const [savingOres, setSavingOres] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');
  const [nameQuery, setNameQuery] = useState('');

  const filteredQueue = useMemo(() => {
    const q = normalizeSearch(nameQuery);
    return ores.queueEstimates.filter((item) => {
      if (typeFilter === 'epic' && item.rarity !== 'epic') return false;
      if (typeFilter === 'common' && item.rarity !== 'common') return false;
      if (
        typeFilter !== 'all' &&
        typeFilter !== 'epic' &&
        typeFilter !== 'common' &&
        item.heroId !== typeFilter
      ) {
        return false;
      }
      if (
        q &&
        !normalizeSearch(item.equipmentNamePt).includes(q) &&
        !normalizeSearch(CATALOG_BY_ID[item.heroId]?.namePt ?? '').includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [ores.queueEstimates, typeFilter, nameQuery]);

  const handleSaveOres = async () => {
    setSavingOres(true);
    try {
      await api.updateAccount(account.id, { ores: oreStock });
      onRefresh();
    } finally {
      setSavingOres(false);
    }
  };

  const bumpEquipmentLevel = async (equipmentId: string, nextLevel: number) => {
    await api.updateLevels(account.id, { [equipmentId]: Math.max(0, nextLevel) });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <ActionGuidanceBanner
        tone={ores.daysUntilNextUpgrade === 0 && ores.nextEquipmentId ? 'success' : 'info'}
        title="O que fazer agora com seus Equipamentos e Minérios"
        summary={
          ores.nextEquipmentId
            ? ores.daysUntilNextUpgrade === 0
              ? `Você já tem minérios suficientes para subir ${ores.nextEquipmentNamePt} para o Nv.${ores.toLevel}! Faça o upgrade no jogo e clique no "+" na fila abaixo.`
              : `Foque seus minérios em ${ores.nextEquipmentNamePt} (Nv.${ores.fromLevel} → ${ores.toLevel}). Previsão de ${ores.daysUntilNextUpgrade} dia(s) com gargalo em ${ORE_LABEL[ores.bottleneckOre]}.`
            : 'Todos os equipamentos prioritários já atingiram o máximo do seu CV!'
        }
        bullets={[
          ores.bottleneckOre === 'starry'
            ? 'Gargalo em Estrelado: enquanto acumula em Guerras/Bônus Estrela, você pode upar equipamentos Comuns (como Tomo Eterno, Orbe Sombrio ou Coração de Fogo) sem gastar Estrelado.'
            : 'Mantenha seus Minérios atualizados abaixo para recalcular exatamente quantos dias faltam para o próximo marco.',
          'Consulte os 2 setups recomendados por Herói antes de investir em equipamentos secundários.'
        ]}
      />

      {/* Calculadora de Gargalo de Minérios */}
      <div className="card-glass p-5 border-fuchsia-500/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-100">
              <Gem className="h-5 w-5 text-fuchsia-400" />
              Calculadora de Gargalo de Minérios (CV {account.townHall} • {ores.leagueNamePt})
            </h3>
            <p className="text-xs text-slate-400">
              Bônus Estrela diário do CV{account.townHall}:{' '}
              <span className="text-slate-200">
                {ores.townHallStarBonus.shiny} Bri / {ores.townHallStarBonus.glowy} Rel /{' '}
                {ores.townHallStarBonus.starry} Est
              </span>{' '}
              • Total c/ {account.cwl.warsPerWeek} guerras/sem:{' '}
              <strong className="text-sky-300">{ores.dailyIncome.shiny} Brilhante</strong> •{' '}
              <strong className="text-fuchsia-300">{ores.dailyIncome.glowy} Reluzente</strong> •{' '}
              <strong className="text-amber-300">{ores.dailyIncome.starry} Estrelado/dia</strong>
            </p>
          </div>
          <button onClick={handleSaveOres} disabled={savingOres} className="btn-gold py-1.5 text-xs">
            <Save className="h-3.5 w-3.5" /> {savingOres ? 'Salvando...' : 'Atualizar Minérios'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:col-span-6">
            {(
              [
                ['shiny', 'Brilhante', 'ore_shiny', 'text-sky-300', 100],
                ['glowy', 'Reluzente', 'ore_glowy', 'text-fuchsia-300', 10],
                ['starry', 'Estrelado', 'ore_starry', 'text-amber-300', 5]
              ] as const
            ).map(([k, label, iconId, color, oreStep]) => (
              <div key={k} className="rounded-xl border border-slate-800 bg-obsidian-950/70 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <GameIcon entityId={iconId} size={26} />
                  <span className={`text-xs font-semibold ${color}`}>{label}</span>
                </div>
                <NumberStepper
                  value={oreStock[k]}
                  onChange={(v) => setOreStock((p) => ({ ...p, [k]: v }))}
                  min={0}
                  step={oreStep}
                  size="sm"
                  ariaLabel={`Minério ${label}`}
                  className="w-full"
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 lg:col-span-6">
            {ores.nextEquipmentId ? (
              <>
                <div className="flex items-center gap-3">
                  <GameIcon
                    entityId={ores.nextEquipmentId}
                    size={50}
                    heroBadgeId={ores.heroId}
                  />
                  <div>
                    <div className="text-xs uppercase tracking-wider text-amber-300 font-semibold">
                      Próximo Upgrade Recomendado
                    </div>
                    <div className="font-bold text-slate-100">
                      {ores.nextEquipmentNamePt} (Nv.{ores.fromLevel} → {ores.toLevel})
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                      <AlertCircle className="h-3.5 w-3.5 text-fuchsia-400" />
                      Gargalo: <strong>{ORE_LABEL[ores.bottleneckOre]}</strong>
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-black text-amber-300">
                    {ores.daysUntilNextUpgrade === 0 ? 'Hoje!' : `${ores.daysUntilNextUpgrade}d`}
                  </div>
                  <div className="text-[10px] uppercase text-slate-400">Estimativa</div>
                </div>
              </>
            ) : (
              <div className="text-sm text-emerald-300 font-semibold">
                Todos os equipamentos prioritários estão no máximo do seu CV!
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2 Setups Ideais por Herói */}
      <div className="space-y-3">
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-100">
          <Shield className="h-5 w-5 text-amber-400" />
          2 Setups Ideais Recomendados por Herói
        </h3>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {heroLoadouts.map((hero) => (
            <div key={hero.heroId} className="card-glass p-4 space-y-3">
              <div className="flex items-center gap-3 border-b border-slate-800 pb-2.5">
                <GameIcon entityId={hero.heroId} size={42} />
                <div>
                  <h4 className="font-bold text-slate-100">{hero.heroNamePt}</h4>
                  <p className="text-xs text-slate-400">
                    Nível atual do herói: Nv.{account.levels[hero.heroId]?.level ?? 0}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {hero.loadouts.map((l) => (
                  <div
                    key={l.id}
                    className="min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-obsidian-950/75 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="truncate text-xs font-bold text-amber-300" title={l.titlePt}>
                        {l.titlePt}
                      </span>
                      <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {l.styleTag}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {l.equipmentIds.map((eqId) => {
                        const eq = CATALOG_BY_ID[eqId];
                        const lv = account.levels[eqId]?.level ?? 1;
                        return (
                          <div
                            key={eqId}
                            className="flex min-w-0 items-center gap-2 rounded-lg border border-slate-800 bg-obsidian-900 p-1.5"
                          >
                            <GameIcon entityId={eqId} size={32} />
                            <div className="min-w-0 flex-1">
                              <div
                                className="truncate text-[11px] font-semibold text-slate-100"
                                title={eq?.namePt ?? eqId}
                              >
                                {eq?.namePt ?? eqId}
                              </div>
                              <div className="text-[10px] text-amber-400">Nv.{lv}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-400">{l.reasonPt}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fila Global Unificada de Upgrades de Equipamentos (Todos os Heróis juntos com ícone do Herói ao lado!) */}
      <div className="card-glass p-5">
        <div className="mb-4">
          <h3 className="text-base font-bold text-slate-100">
            Fila Global de Upgrade de Equipamentos (Todos os Heróis)
          </h3>
          <p className="text-xs text-slate-400">
            Ordem recomendada considerando retorno por minério e seu foco ({account.armyFocus}). Cada item exibe o ícone do Equipamento + ícone do Herói dono.
          </p>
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
            namePlaceholder="Filtrar equipamento ou herói por nome..."
            typeOptions={[
              { value: 'all', label: 'Todos os Equipamentos' },
              { value: 'epic', label: 'Raridade: Épicos' },
              { value: 'common', label: 'Raridade: Comuns' },
              { value: 'barbarian_king', label: 'Herói: Rei Bárbaro' },
              { value: 'archer_queen', label: 'Herói: Rainha Arqueira' },
              { value: 'grand_warden', label: 'Herói: Grande Guardião' },
              { value: 'royal_champion', label: 'Herói: Campeã Real' },
              { value: 'minion_prince', label: 'Herói: Príncipe Servo' },
              { value: 'dragon_duke', label: 'Herói: Duque Dragão' }
            ]}
          />
        </div>

        <div className="space-y-2">
          {filteredQueue.map((item) => {
            const isMax = item.currentLevel >= item.maxLevel;
            return (
              <div
                key={item.equipmentId}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
                  isMax
                    ? 'border-emerald-500/30 bg-emerald-950/15 opacity-75'
                    : 'border-slate-800 bg-obsidian-950/75'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-obsidian-900 text-xs font-black text-amber-400 border border-slate-800">
                    #{item.rank}
                  </span>
                  {/* Ícone do equipamento com selo do herói + ícone do herói ao lado */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <GameIcon
                      entityId={item.equipmentId}
                      size={44}
                      heroBadgeId={item.heroId}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-100">{item.equipmentNamePt}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          item.rarity === 'epic'
                            ? 'bg-fuchsia-500/20 text-fuchsia-300'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {item.rarity === 'epic' ? 'Épico' : 'Comum'}
                      </span>
                      <span className="text-xs text-slate-400">
                        {CATALOG_BY_ID[item.heroId]?.namePt}
                      </span>
                      {!isMax && (
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-amber-300">
                          Meta: Nv.{item.targetLevel} (~{item.estimatedDays}d)
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{item.reasonPt}</p>
                  </div>
                </div>

                {/* Controle rápido de nível */}
                <NumberStepper
                  value={item.currentLevel}
                  onChange={(v) => bumpEquipmentLevel(item.equipmentId, v)}
                  min={0}
                  max={item.maxLevel}
                  size="sm"
                  suffix={`/${item.maxLevel}`}
                  ariaLabel={`Nível de ${item.equipmentNamePt}`}
                  valueClassName="text-amber-300"
                  className="w-[128px] shrink-0"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
