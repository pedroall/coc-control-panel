import {
  CATALOG_BY_ID,
  COC_CATALOG,
  estimateUpgradeCost,
  estimateUpgradeHours,
  getMaxLevelForTh,
  MAX_TOWN_HALL
} from '../data/cocCatalog.js';
import type {
  CatalogEntity,
  ClashAccount,
  HammerType,
  LeagueMedalsPlan,
  LeagueShopOptionAnalysis,
  LeagueShopPurchaseStep,
  MagicItemRecommendation,
  MagicItemType,
  PriorityRecommendation
} from '../types.js';
import { computePriorities, isDateInCwl } from './priorityEngine.js';
import { buildConsolidatedSchedule, getEffectiveEndsAt } from './schedulePlanner.js';

export const LEAGUE_MEDALS_CAP = 2500;
export const HAMMER_COOLDOWN_DAYS = 7;

export const LEAGUE_SHOP_PRICES: Partial<Record<MagicItemType, { medals: number; cooldownDays: number }>> = {
  hammer_of_building: { medals: 120, cooldownDays: HAMMER_COOLDOWN_DAYS },
  hammer_of_fighting: { medals: 120, cooldownDays: HAMMER_COOLDOWN_DAYS },
  hammer_of_spells: { medals: 120, cooldownDays: HAMMER_COOLDOWN_DAYS },
  hammer_of_heroes: { medals: 165, cooldownDays: HAMMER_COOLDOWN_DAYS },
  builder_potion: { medals: 30, cooldownDays: 0 },
  research_potion: { medals: 20, cooldownDays: 0 }
};

export { MAGIC_ITEM_NAMES_PT };

/**
 * Retorna os Martelos e Livros elegíveis para upar ou finalizar instantaneamente uma entidade.
 * - `mode: 'active_timer'` retorna apenas Livros (Martelos não finalizam timers já iniciados no CoC).
 * - `mode: 'instant_upgrade'` retorna Martelos e Livros elegíveis.
 */
export function getEligibleMagicItemsForEntity(
  entityId: string,
  mode: 'instant_upgrade' | 'active_timer' = 'instant_upgrade'
): MagicItemType[] {
  const entity = CATALOG_BY_ID[entityId];
  if (!entity || entity.slotType === 'ores') return [];

  const isTimer = mode === 'active_timer';
  if (entity.category === 'hero') {
    return isTimer
      ? ['book_of_heroes', 'book_of_everything']
      : ['hammer_of_heroes', 'book_of_heroes', 'book_of_everything'];
  }
  if (entity.category === 'pet') {
    return ['book_of_heroes', 'book_of_everything'];
  }
  if (entity.category === 'troop' || entity.category === 'dark_troop' || entity.category === 'siege') {
    return isTimer
      ? ['book_of_fighting', 'book_of_everything']
      : ['hammer_of_fighting', 'book_of_fighting', 'book_of_everything'];
  }
  if (entity.category === 'spell' || entity.category === 'dark_spell') {
    return isTimer
      ? ['book_of_spells', 'book_of_everything']
      : ['hammer_of_spells', 'book_of_spells', 'book_of_everything'];
  }
  // Construções, defesas e armadilhas
  return isTimer
    ? ['book_of_building', 'book_of_everything']
    : ['hammer_of_building', 'book_of_building', 'book_of_everything'];
}

export interface ApplyMagicUpgradeInput {
  entityId: string;
  itemType: MagicItemType;
  upgradeId?: string;
  targetLevel?: number;
  /** Por padrão true: consome 1 unidade do estoque da conta */
  consumeFromInventory?: boolean;
}

/**
 * Aplica instantaneamente um Martelo ou Livro a uma melhoria (nova ou em andamento):
 * - Consome 1 unidade do estoque (se habilitado)
 * - Conclui o timer ativo correspondente (se existir)
 * - Atualiza imediatamente o nível da entidade para recalcular todas as sugestões em tempo real.
 */
export function applyMagicItemUpgrade(
  account: ClashAccount,
  input: ApplyMagicUpgradeInput,
  now: Date = new Date()
): ClashAccount {
  const entity = CATALOG_BY_ID[input.entityId];
  if (!entity || entity.slotType === 'ores') {
    throw new Error('Entidade inválida para melhoria com Martelo ou Livro.');
  }

  const mode = input.upgradeId ? 'active_timer' : 'instant_upgrade';
  const eligible = getEligibleMagicItemsForEntity(entity.id, mode);
  if (!eligible.includes(input.itemType)) {
    throw new Error(
      `${MAGIC_ITEM_NAMES_PT[input.itemType]} não pode ser usado em ${entity.namePt}${input.upgradeId ? ' (já em andamento)' : ''}.`
    );
  }

  const consume = input.consumeFromInventory !== false;
  const currentOwned = account.magicItems[input.itemType] ?? 0;
  if (consume && currentOwned <= 0) {
    throw new Error(`Você não possui ${MAGIC_ITEM_NAMES_PT[input.itemType]} no estoque.`);
  }

  const currentLevel = account.levels[entity.id]?.level ?? 0;
  const maxForTh = getMaxLevelForTh(entity, account.townHall);

  let activeUpgrades = [...account.activeUpgrades];
  let resolvedTargetLevel = input.targetLevel ?? currentLevel + 1;

  if (input.upgradeId) {
    const activeTimer = activeUpgrades.find((u) => u.id === input.upgradeId);
    if (activeTimer) {
      resolvedTargetLevel = Math.max(resolvedTargetLevel, activeTimer.toLevel);
      activeUpgrades = activeUpgrades.filter((u) => u.id !== input.upgradeId);
    }
  } else if (input.itemType.startsWith('book_')) {
    // Se já havia um timer rodando para esta entidade, o Livro finaliza esse timer
    const idx = activeUpgrades.findIndex((u) => u.entityId === entity.id);
    if (idx >= 0) {
      resolvedTargetLevel = Math.max(resolvedTargetLevel, activeUpgrades[idx].toLevel);
      activeUpgrades.splice(idx, 1);
    }
  }

  if (maxForTh > 0) {
    resolvedTargetLevel = Math.min(maxForTh, resolvedTargetLevel);
  }

  const updatedMagicItems = {
    ...account.magicItems,
    ...(consume ? { [input.itemType]: Math.max(0, currentOwned - 1) } : {})
  };

  const updatedLevels = {
    ...account.levels,
    [entity.id]: {
      ...(account.levels[entity.id] ?? { entityId: entity.id }),
      entityId: entity.id,
      level: Math.max(currentLevel, resolvedTargetLevel)
    }
  };

  return {
    ...account,
    magicItems: updatedMagicItems,
    levels: updatedLevels,
    activeUpgrades,
    updatedAt: now.toISOString()
  };
}

/**
 * Aplica 1 Poção (Construtor = -9h em todos os construtores ativos, Pesquisa = -23h no Lab, Animais = -23h nos Pets)
 * atualizando todos os timers em tempo real!
 */
export function applyMagicPotionToAccount(
  account: ClashAccount,
  potionType: 'builder_potion' | 'research_potion' | 'pet_potion',
  now: Date = new Date()
): ClashAccount {
  const owned = account.magicItems[potionType] ?? 0;
  if (owned <= 0) {
    throw new Error(`Você não possui ${MAGIC_ITEM_NAMES_PT[potionType]} no estoque.`);
  }

  const targetSlot =
    potionType === 'builder_potion'
      ? 'builder'
      : potionType === 'research_potion'
        ? 'lab'
        : 'pet_house';
  const hoursToSubtract = potionType === 'builder_potion' ? 9 : 23;
  const msToSubtract = hoursToSubtract * 3600_000;

  const updatedUpgrades = account.activeUpgrades.map((u) => {
    if (u.slotType !== targetSlot) return u;
    const endMs = new Date(u.endsAt).getTime();
    if (endMs <= now.getTime()) return u;
    const nextEnd = Math.max(now.getTime(), endMs - msToSubtract);
    return { ...u, endsAt: new Date(nextEnd).toISOString() };
  });

  return {
    ...account,
    magicItems: {
      ...account.magicItems,
      [potionType]: Math.max(0, owned - 1)
    },
    activeUpgrades: updatedUpgrades,
    updatedAt: now.toISOString()
  };
}

const MAGIC_ITEM_NAMES_PT: Record<MagicItemType, string> = {
  hammer_of_building: 'Martelo de Construção',
  hammer_of_fighting: 'Martelo de Luta',
  hammer_of_spells: 'Martelo de Feitiços',
  hammer_of_heroes: 'Martelo de Heróis',
  book_of_building: 'Livro de Construção',
  book_of_fighting: 'Livro de Luta',
  book_of_spells: 'Livro de Feitiços',
  book_of_heroes: 'Livro de Heróis',
  book_of_everything: 'Livro de Tudo',
  builder_potion: 'Poção do Construtor',
  research_potion: 'Poção de Pesquisa',
  pet_potion: 'Poção de Animais'
};

/** Converte custo em recurso para uma escala comparável de "horas equivalentes de farm" */
function resourceFarmValue(cost: number, resource: string): number {
  if (resource === 'dark_elixir') return cost / 45000;
  return cost / 3500000;
}

interface HorizonCandidate {
  entityId: string;
  namePt: string;
  category: CatalogEntity['category'];
  nextLevel: number;
  targetTownHall: number;
  durationHours: number;
  cost: number;
  resource: CatalogEntity['resource'];
  priorityScore: number;
}

/**
 * Gera candidatos para Martelos/Livros respeitando a regra de horizonte:
 * - Conta NORMAL: considera APENAS o nível máximo das defesas/construções/tropas do CV atual (`account.townHall`).
 * - Conta CORINGA: considera até o maior CV possível (`MAX_TOWN_HALL = 19`), avaliando o maior retorno de tempo/recurso em CVs futuros!
 */
function buildHorizonCandidates(
  account: ClashAccount,
  currentPriorities: PriorityRecommendation[],
  filterFn: (entity: CatalogEntity) => boolean
): { horizonTh: number; currentBest: HorizonCandidate[]; futurePeak: HorizonCandidate[] } {
  const horizonTh = account.style === 'coringa' ? MAX_TOWN_HALL : account.townHall;
  const prioMap = new Map(currentPriorities.map((p) => [p.entityId, p]));

  const currentBest: HorizonCandidate[] = [];
  const futurePeak: HorizonCandidate[] = [];

  for (const entity of COC_CATALOG) {
    if (entity.slotType === 'ores') continue;
    if (!filterFn(entity)) continue;

    const currentLevel = account.levels[entity.id]?.level ?? 0;
    const maxCurrentTh = getMaxLevelForTh(entity, account.townHall);
    const maxHorizonTh = getMaxLevelForTh(entity, horizonTh);

    // 1. Melhor upgrade elegível no CV ATUAL (até o teto do CV atual!)
    if (maxCurrentTh > 0 && currentLevel < maxCurrentTh) {
      // Para conta Normal, avalia o nível máximo do CV atual (ex: último nível mais demorado do CV atual para guardar o Martelo)
      const peakLevelCurrentTh = maxCurrentTh;
      const immediateNext = currentLevel + 1;
      // Para livros/martelos no CV atual: se o próximo nível já é o mais longo ou se vale esperar o último nível do CV atual
      const chosenLevel = account.style === 'normal' ? peakLevelCurrentTh : immediateNext;
      const hours = estimateUpgradeHours(entity, chosenLevel, account.goldPassDiscount);
      const cost = estimateUpgradeCost(entity, chosenLevel, account.goldPassDiscount);
      const prio = prioMap.get(entity.id);

      currentBest.push({
        entityId: entity.id,
        namePt: entity.namePt,
        category: entity.category,
        nextLevel: chosenLevel,
        targetTownHall: account.townHall,
        durationHours: hours,
        cost,
        resource: entity.resource,
        priorityScore: prio?.score ?? entity.stylePriority[account.style] * 8
      });
    }

    // 2. Para conta CORINGA, também avalia o pico estratégico no CV 19 (ou maior CV possível)
    if (account.style === 'coringa' && maxHorizonTh > 0 && currentLevel < maxHorizonTh) {
      const targetLv = maxHorizonTh;
      const hours = estimateUpgradeHours(entity, targetLv, account.goldPassDiscount);
      const cost = estimateUpgradeCost(entity, targetLv, account.goldPassDiscount);
      const armyBonus = entity.armyAffinity[account.armyFocus] * 4;
      const styleBonus = entity.stylePriority.coringa * 6;
      futurePeak.push({
        entityId: entity.id,
        namePt: entity.namePt,
        category: entity.category,
        nextLevel: targetLv,
        targetTownHall: horizonTh,
        durationHours: hours,
        cost,
        resource: entity.resource,
        priorityScore: styleBonus + armyBonus
      });
    }
  }

  return { horizonTh, currentBest, futurePeak };
}

function getCooldownInfo(account: ClashAccount, itemType: MagicItemType, now: Date) {
  const shop = LEAGUE_SHOP_PRICES[itemType];
  if (!shop || shop.cooldownDays === 0) {
    return { isOnCooldown: false, readyAtIso: undefined as string | undefined, remainingHours: 0 };
  }
  const raw = account.hammerCooldowns?.[itemType as HammerType];
  if (!raw) return { isOnCooldown: false, readyAtIso: undefined, remainingHours: 0 };
  const readyDate = new Date(raw);
  if (Number.isNaN(readyDate.getTime()) || readyDate <= now) {
    return { isOnCooldown: false, readyAtIso: undefined, remainingHours: 0 };
  }
  const remainingHours = Math.ceil((readyDate.getTime() - now.getTime()) / 3600_000);
  return { isOnCooldown: true, readyAtIso: readyDate.toISOString(), remainingHours };
}

/**
 * Algoritmo de otimização de Itens Mágicos com:
 * - Horizonte Normal (teto do CV atual) vs Coringa (horizonte CV 19)
 * - Cooldown de compra de 7 dias dos Martelos na Loja da Liga
 * - Simulador de Sincronização de Agenda para Poção do Construtor
 */
export function computeMagicItemRecommendations(
  account: ClashAccount,
  now: Date = new Date()
): MagicItemRecommendation[] {
  const allPriorities = computePriorities(account, { now });
  const inCwl = isDateInCwl(account, now);
  const horizonTh = account.style === 'coringa' ? MAX_TOWN_HALL : account.townHall;
  const builderPotionHours = Math.max(1, account.buildersCount) * 9;
  const builderPotionHpm = builderPotionHours / 30; // ex: 6 construtores = 1.80 h/medalha
  const hammerBreakevenHours = builderPotionHpm * 120; // ex: 6 construtores = 216h (9 dias)

  const results: MagicItemRecommendation[] = [];

  const isBuilding = (e: CatalogEntity) => e.slotType === 'builder' && e.category !== 'hero';
  const isHero = (e: CatalogEntity) => e.category === 'hero';
  const isTroopOrSiege = (e: CatalogEntity) =>
    e.category === 'troop' || e.category === 'dark_troop' || e.category === 'siege';
  const isSpell = (e: CatalogEntity) => e.category === 'spell' || e.category === 'dark_spell';
  const isPet = (e: CatalogEntity) => e.category === 'pet';

  const pickBestHammer = (
    filterFn: (e: CatalogEntity) => boolean,
    itemType: HammerType
  ): MagicItemRecommendation => {
    const owned = account.magicItems[itemType] ?? 0;
    const shop = LEAGUE_SHOP_PRICES[itemType]!;
    const cd = getCooldownInfo(account, itemType, now);
    const { currentBest, futurePeak } = buildHorizonCandidates(account, allPriorities, filterFn);

    const scoreCandidate = (c: HorizonCandidate) => {
      const farmBonus = resourceFarmValue(c.cost, c.resource) * 14;
      const strategicBonus =
        c.category === 'building_offense'
          ? 28
          : c.category === 'hero' && inCwl
            ? 45
            : c.priorityScore * 0.35;
      return c.durationHours * 1.15 + farmBonus + strategicBonus;
    };

    const bestCurrent = [...currentBest].sort((a, b) => scoreCandidate(b) - scoreCandidate(a))[0];
    const bestFuture = [...futurePeak].sort((a, b) => scoreCandidate(b) - scoreCandidate(a))[0];

    // Conta Coringa: se o CV atual tem upgrades muito curtos (< breakeven ou < 75% do pico CV19), mira no CV19!
    const shouldSaveForFutureTh =
      account.style === 'coringa' &&
      account.townHall < MAX_TOWN_HALL &&
      Boolean(bestFuture) &&
      (!bestCurrent || bestCurrent.durationHours < Math.max(hammerBreakevenHours * 0.85, bestFuture.durationHours * 0.65));

    const chosen = shouldSaveForFutureTh ? bestFuture! : (bestCurrent ?? bestFuture);

    if (!chosen) {
      return {
        itemType,
        itemNamePt: MAGIC_ITEM_NAMES_PT[itemType],
        ownedCount: owned,
        evaluationHorizonTh: horizonTh,
        hoursSaved: 0,
        resourceSaved: 0,
        idleHoursPrevented: 0,
        valueScore: 0,
        medalCost: shop.medals,
        hoursPerMedal: 0,
        cooldownReadyAt: cd.readyAtIso,
        recommendationPt: `Nenhum upgrade elegível disponível até o CV ${horizonTh}.`
      };
    }

    const hpm = Math.round((chosen.durationHours / shop.medals) * 100) / 100;
    const days = (chosen.durationHours / 24).toFixed(1);
    const costTxt =
      chosen.resource === 'dark_elixir'
        ? `${Math.round(chosen.cost / 1000)}k EN`
        : `${(chosen.cost / 1_000_000).toFixed(1)}M`;

    const cdNote = cd.isOnCooldown
      ? ` Cooldown de compra: libera em ${Math.ceil(cd.remainingHours / 24)}d (${cd.remainingHours}h).`
      : owned === 0
        ? ' Compra liberada na Loja da Liga (inicia cooldown de 7d).'
        : ' Você já tem 1 no estoque: use antes de comprar o próximo (combo duplo!).';

    let recommendationPt: string;
    if (shouldSaveForFutureTh) {
      recommendationPt =
        `Modo Coringa (horizonte CV${MAX_TOWN_HALL}): guarde para upgrades longos em CV superior como ${chosen.namePt} Nv.${chosen.nextLevel} (${days}d / ${costTxt} → ${hpm}h/medalha). ` +
        `No CV${account.townHall} atual, Poção do Construtor (${builderPotionHpm.toFixed(2)}h/medalha) rende mais.${cdNote}`;
    } else if (account.style === 'normal' && chosen.durationHours < hammerBreakevenHours && itemType !== 'hammer_of_heroes') {
      recommendationPt =
        `Modo Normal (teto CV${account.townHall}): melhor alvo do seu CV é ${chosen.namePt} Nv.${chosen.nextLevel} (${days}d / ${costTxt} → ${hpm}h/medalha). ` +
        `Atenção: como dura menos de ${(hammerBreakevenHours / 24).toFixed(1)}d, comprar Poção do Construtor (${builderPotionHpm.toFixed(2)}h/medalha) dá mais tempo por medalha.${cdNote}`;
    } else {
      recommendationPt =
        `Excelente eficiência (${hpm}h/medalha)! Economiza ${days}d + ${costTxt} em ${chosen.namePt} Nv.${chosen.nextLevel} (CV${chosen.targetTownHall}).${cdNote}`;
    }

    return {
      itemType,
      itemNamePt: MAGIC_ITEM_NAMES_PT[itemType],
      ownedCount: owned,
      targetEntityId: chosen.entityId,
      targetEntityNamePt: chosen.namePt,
      targetLevel: chosen.nextLevel,
      targetTownHall: chosen.targetTownHall,
      evaluationHorizonTh: horizonTh,
      hoursSaved: chosen.durationHours,
      resourceSaved: chosen.cost,
      resourceType: chosen.resource,
      idleHoursPrevented: 0,
      valueScore: Math.round(scoreCandidate(chosen)),
      medalCost: shop.medals,
      hoursPerMedal: hpm,
      cooldownReadyAt: cd.readyAtIso,
      saveForFutureTh: shouldSaveForFutureTh,
      recommendationPt
    };
  };

  const pickBestBook = (
    filterFn: (e: CatalogEntity) => boolean,
    itemType: MagicItemType
  ): MagicItemRecommendation => {
    const owned = account.magicItems[itemType] ?? 0;
    const { currentBest, futurePeak } = buildHorizonCandidates(account, allPriorities, filterFn);

    const scoreBook = (c: HorizonCandidate) => {
      let downtimeBonus = 0;
      if (c.entityId === 'spell_factory' || c.entityId === 'laboratory' || c.entityId === 'hero_hall') {
        downtimeBonus = 45;
      } else if (c.category === 'hero') {
        downtimeBonus = inCwl ? 65 : 30;
      }
      return c.durationHours * 1.25 + downtimeBonus + c.priorityScore * 0.35;
    };

    const bestCurr = [...currentBest].sort((a, b) => scoreBook(b) - scoreBook(a))[0];
    const bestFut = [...futurePeak].sort((a, b) => scoreBook(b) - scoreBook(a))[0];
    const saveFuture =
      account.style === 'coringa' &&
      account.townHall < MAX_TOWN_HALL &&
      Boolean(bestFut) &&
      (!bestCurr || bestCurr.durationHours < bestFut.durationHours * 0.6);

    const chosen = saveFuture ? bestFut! : (bestCurr ?? bestFut);
    if (!chosen) {
      return {
        itemType,
        itemNamePt: MAGIC_ITEM_NAMES_PT[itemType],
        ownedCount: owned,
        evaluationHorizonTh: horizonTh,
        hoursSaved: 0,
        resourceSaved: 0,
        idleHoursPrevented: 0,
        valueScore: 0,
        recommendationPt: `Nenhum upgrade elegível disponível até o CV ${horizonTh}.`
      };
    }

    const days = (chosen.durationHours / 24).toFixed(1);
    return {
      itemType,
      itemNamePt: MAGIC_ITEM_NAMES_PT[itemType],
      ownedCount: owned,
      targetEntityId: chosen.entityId,
      targetEntityNamePt: chosen.namePt,
      targetLevel: chosen.nextLevel,
      targetTownHall: chosen.targetTownHall,
      evaluationHorizonTh: horizonTh,
      hoursSaved: chosen.durationHours,
      resourceSaved: 0,
      resourceType: chosen.resource,
      idleHoursPrevented: 0,
      valueScore: Math.round(scoreBook(chosen)),
      saveForFutureTh: saveFuture,
      recommendationPt: saveFuture
        ? `Modo Coringa (horizonte CV${MAX_TOWN_HALL}): se não for estourar o estoque (1/1), guarde para ${chosen.namePt} Nv.${chosen.nextLevel} (${days}d) no próximo CV.`
        : `Economiza ${days} dias em ${chosen.namePt} Nv.${chosen.nextLevel} (teto CV${chosen.targetTownHall})${inCwl && chosen.category === 'hero' ? ' mantendo seu Herói livre na CWL!' : '.'}`
    };
  };

  results.push(pickBestHammer(isBuilding, 'hammer_of_building'));
  results.push(pickBestHammer(isTroopOrSiege, 'hammer_of_fighting'));
  results.push(pickBestHammer(isSpell, 'hammer_of_spells'));
  results.push(pickBestHammer(isHero, 'hammer_of_heroes'));

  results.push(pickBestBook(isBuilding, 'book_of_building'));
  results.push(pickBestBook(isTroopOrSiege, 'book_of_fighting'));
  results.push(pickBestBook(isSpell, 'book_of_spells'));
  results.push(pickBestBook(isHero, 'book_of_heroes'));
  results.push(
    pickBestBook((e) => isBuilding(e) || isTroopOrSiege(e) || isSpell(e) || isHero(e), 'book_of_everything')
  );

  // --- Poção do Construtor (com Simulador de Sincronização de Agenda!) ---
  const activeBuilders = account.activeUpgrades.filter(
    (u) => u.slotType === 'builder' && getEffectiveEndsAt(u, account, now) > now
  );
  const rawBuilderHoursSaved = Math.max(activeBuilders.length, account.buildersCount) * 9;
  const activeNowHours = activeBuilders.length * 9;

  const schedule = buildConsolidatedSchedule([account], 3, now);
  const nextBlock = schedule[0];
  let syncIdleSaved = 0;
  let syncNote = '';
  let recommendedUseAt: string | undefined;

  if (nextBlock) {
    const winEnd = new Date(nextBlock.windowEndIso);
    const pulled = activeBuilders.filter((u) => {
      const end = getEffectiveEndsAt(u, account, now);
      return end > winEnd && end.getTime() <= winEnd.getTime() + 9 * 3600_000;
    });
    if (pulled.length >= 1) {
      syncIdleSaved = pulled.length * 6;
      const names = pulled.map((p) => CATALOG_BY_ID[p.entityId]?.namePt ?? p.entityId).join(', ');
      recommendedUseAt = new Date(
        Math.max(now.getTime(), new Date(nextBlock.windowStartIso).getTime() - 3600_000)
      ).toISOString();
      syncNote = ` Bônus de Agenda: puxa ${pulled.length} construtor(es) (${names}) da madrugada para "${nextBlock.label}", evitando ~${syncIdleSaved}h paradas!`;
    }
  }

  results.push({
    itemType: 'builder_potion',
    itemNamePt: MAGIC_ITEM_NAMES_PT.builder_potion,
    ownedCount: account.magicItems.builder_potion ?? 0,
    evaluationHorizonTh: horizonTh,
    hoursSaved: activeNowHours > 0 ? activeNowHours : rawBuilderHoursSaved,
    resourceSaved: 0,
    idleHoursPrevented: syncIdleSaved,
    valueScore: Math.round(rawBuilderHoursSaved * 1.2 + syncIdleSaved * 1.8),
    medalCost: 30,
    hoursPerMedal: Math.round(((rawBuilderHoursSaved + syncIdleSaved * 0.5) / 30) * 100) / 100,
    recommendedUseAt,
    recommendationPt:
      activeBuilders.length >= account.buildersCount
        ? `Ótimo momento: ${activeBuilders.length}/${account.buildersCount} construtores ativos = ${activeNowHours}h em 1h (${builderPotionHpm.toFixed(2)}h/medalha na Loja da Liga).${syncNote}`
        : `Com todos os ${account.buildersCount} construtores ocupados rende ${rawBuilderHoursSaved}h (${builderPotionHpm.toFixed(2)}h/medalha). Atualmente ${activeBuilders.length} ativo(s).${syncNote}`
  });

  // --- Poção de Pesquisa ---
  const labActive = account.activeUpgrades.find(
    (u) => u.slotType === 'lab' && getEffectiveEndsAt(u, account, now) > now
  );
  const topLab = allPriorities.find((p) => p.slotType === 'lab');
  results.push({
    itemType: 'research_potion',
    itemNamePt: MAGIC_ITEM_NAMES_PT.research_potion,
    ownedCount: account.magicItems.research_potion ?? 0,
    targetEntityId: labActive?.entityId ?? topLab?.entityId,
    targetEntityNamePt: labActive ? CATALOG_BY_ID[labActive.entityId]?.namePt : topLab?.namePt,
    evaluationHorizonTh: horizonTh,
    hoursSaved: 23,
    resourceSaved: 0,
    idleHoursPrevented: 0,
    valueScore: labActive ? 35 : 15,
    medalCost: 20,
    hoursPerMedal: 1.15,
    recommendationPt: labActive
      ? `Laboratório ativo (${CATALOG_BY_ID[labActive.entityId]?.namePt}): economiza 23h reais (1.15h/medalha na Loja da Liga — vence Martelo de Lab em pesquisas < 5.8d).`
      : 'Inicie uma pesquisa no Laboratório antes de usar a Poção de Pesquisa (23h economizadas).'
  });

  // --- Poção de Animais (Pets) ---
  const petActive = account.activeUpgrades.find(
    (u) => u.slotType === 'pet_house' && getEffectiveEndsAt(u, account, now) > now
  );
  const topPet = allPriorities.find((p) => isPet(CATALOG_BY_ID[p.entityId]!));
  results.push({
    itemType: 'pet_potion',
    itemNamePt: MAGIC_ITEM_NAMES_PT.pet_potion,
    ownedCount: account.magicItems.pet_potion ?? 0,
    targetEntityId: petActive?.entityId ?? topPet?.entityId,
    targetEntityNamePt: petActive ? CATALOG_BY_ID[petActive.entityId]?.namePt : topPet?.namePt,
    evaluationHorizonTh: horizonTh,
    hoursSaved: account.townHall >= 14 ? 23 : 0,
    resourceSaved: 0,
    idleHoursPrevented: 0,
    valueScore: petActive ? 30 : account.townHall >= 14 ? 10 : 0,
    recommendationPt:
      account.townHall < 14
        ? 'Desbloqueia no CV14 (Casa de Animais).'
        : petActive
          ? `Casa de Animais ativa (${CATALOG_BY_ID[petActive.entityId]?.namePt}): cada Poção economiza 23h.`
          : 'Coloque um Pet prioritário (Raposa, Fênix, Corvo ou Unicórnio) para upar antes de usar.'
  });

  results.sort((a, b) => b.valueScore - a.valueScore);
  return results;
}

/**
 * Planejador Algorítmico de Medalhas de Liga (Loja da CWL):
 * - Analisa todas as compras da Loja da Liga (Martelos 120/165, Poção Construtor 30, Poção Pesquisa 20)
 * - Respeita o cooldown de 7 dias por tipo de Martelo (`hammerCooldowns`) e limite de 1 Martelo no estoque
 * - Normal: avalia apenas até o nível máximo do CV atual
 * - Coringa: avalia visando upgrades máximos até o CV 19 (guardando/pré-comprando para maximizar horas/medalha)
 * - Protege contra estouro do teto de 2500 Medalhas de Liga!
 */
export function computeLeagueMedalsPlan(
  account: ClashAccount,
  now: Date = new Date()
): LeagueMedalsPlan {
  const currentMedals = Math.max(0, Math.min(LEAGUE_MEDALS_CAP, account.leagueMedals ?? 0));
  const estimatedMonthlyMedals = Math.max(0, account.estimatedCwlMedals ?? 280);
  const horizonTownHall = account.style === 'coringa' ? MAX_TOWN_HALL : account.townHall;
  const evaluationMode = account.style === 'coringa' ? 'coringa_max_th19' : 'normal_current_th';

  const magicRecs = computeMagicItemRecommendations(account, now);
  const builderPotionHours = Math.max(1, account.buildersCount) * 9;
  const builderPotionHpm = Math.round((builderPotionHours / 30) * 100) / 100;
  const builderPotionBreakevenDays = Math.round(((120 * builderPotionHpm) / 24) * 10) / 10;

  const shopItems: MagicItemType[] = [
    'hammer_of_building',
    'hammer_of_fighting',
    'hammer_of_spells',
    'hammer_of_heroes',
    'builder_potion',
    'research_potion'
  ];

  const optionsRaw: LeagueShopOptionAnalysis[] = shopItems.map((itemType) => {
    const shop = LEAGUE_SHOP_PRICES[itemType]!;
    const rec = magicRecs.find((r) => r.itemType === itemType);
    const cd = getCooldownInfo(account, itemType, now);
    const hours = rec?.hoursSaved ?? 0;
    const hpm = Math.round((hours / shop.medals) * 100) / 100;
    const canAffordCount = Math.floor(currentMedals / shop.medals);

    let verdict: LeagueShopOptionAnalysis['verdict'] = 'situational';
    let verdictLabelPt = 'Situacional';
    let reasonPt = rec?.recommendationPt ?? '';

    if (itemType === 'builder_potion') {
      const beatsHammers = !magicRecs.some(
        (r) =>
          (r.itemType === 'hammer_of_building' || r.itemType === 'hammer_of_fighting') &&
          (r.hoursPerMedal ?? 0) > builderPotionHpm * 1.05
      );
      if (beatsHammers) {
        verdict = 'best_buy';
        verdictLabelPt = 'Melhor Compra Agora';
        reasonPt = `Com ${account.buildersCount} construtores, rende ${builderPotionHours}h por 30 medalhas (${hpm}h/medalha) — supera Martelos abaixo de ${builderPotionBreakevenDays} dias e não tem cooldown!`;
      } else {
        verdict = 'good_buy';
        verdictLabelPt = 'Excelente (Sem Cooldown)';
        reasonPt = `Rende ${hpm}h/medalha sem cooldown de 7d; ideal para queimar excesso de medalhas ou acelerar Heróis juntos (Hammer Jam / sincronização de agenda).`;
      }
    } else if (itemType === 'research_potion') {
      const fightRec = magicRecs.find((r) => r.itemType === 'hammer_of_fighting');
      if (fightRec && fightRec.hoursSaved < 138) {
        verdict = 'good_buy';
        verdictLabelPt = 'Melhor para Lab Curto';
        reasonPt = `Rende 1.15h/medalha (23h por 20 medalhas), superando Martelos de Lab em pesquisas abaixo de 5.8 dias.`;
      } else {
        verdict = 'situational';
        verdictLabelPt = 'Abaixo dos Martelos Longos';
        reasonPt = `1.15h/medalha; no CV${horizonTownHall} Martelo de Luta/Feitiços e Poção do Construtor oferecem melhor retorno.`;
      }
    } else if (itemType === 'hammer_of_heroes') {
      verdict = isDateInCwl(account, now) ? 'situational' : 'avoid_now';
      verdictLabelPt = isDateInCwl(account, now) ? 'Apenas se precisar na CWL' : 'Menor Retorno (165 med.)';
      reasonPt = `Custa 165 medalhas (${hpm}h/medalha) — 5.5 Poções do Construtor (165 med.) economizam ${Math.round(5.5 * builderPotionHours)}h em TODOS os construtores simultaneamente! Só compre se precisar de Herói livre na CWL.`;
    } else {
      // Martelos de Construção, Luta ou Feitiços (120 medalhas)
      if (hpm >= builderPotionHpm * 1.1) {
        verdict = 'best_buy';
        verdictLabelPt = rec?.saveForFutureTh ? 'Comprar/Guardar p/ CV19' : 'Melhor Eficiência';
      } else if (hpm >= builderPotionHpm * 0.9) {
        verdict = 'good_buy';
        verdictLabelPt = 'Boa Compra (+Recursos)';
      } else {
        verdict = 'avoid_now';
        verdictLabelPt = 'Poção Rende Mais';
      }
    }

    return {
      itemType,
      itemNamePt: MAGIC_ITEM_NAMES_PT[itemType],
      medalCost: shop.medals,
      cooldownDays: shop.cooldownDays,
      cooldownReadyAt: cd.readyAtIso,
      isOnCooldown: cd.isOnCooldown,
      canAffordCount,
      hoursPerMedal: hpm,
      efficiencyRank: 0,
      bestTargetNamePt: rec?.targetEntityNamePt,
      bestTargetLevel: rec?.targetLevel,
      bestTargetHours: hours,
      targetTownHall: rec?.targetTownHall ?? horizonTownHall,
      verdict,
      verdictLabelPt,
      reasonPt
    };
  });

  // Ordena por eficiência (h/medalha + bônus leve de recurso economizado em Martelos longos)
  optionsRaw.sort((a, b) => {
    const scoreA = a.hoursPerMedal + (a.itemType.startsWith('hammer_') && a.itemType !== 'hammer_of_heroes' ? 0.15 : 0);
    const scoreB = b.hoursPerMedal + (b.itemType.startsWith('hammer_') && b.itemType !== 'hammer_of_heroes' ? 0.15 : 0);
    return scoreB - scoreA;
  });
  optionsRaw.forEach((opt, i) => (opt.efficiencyRank = i + 1));

  // Alerta de estouro do teto de 2500 medalhas
  const projectedAfterCwl = currentMedals + estimatedMonthlyMedals;
  const overflowRisk = projectedAfterCwl > LEAGUE_MEDALS_CAP;
  const overflowAmount = Math.max(0, projectedAfterCwl - LEAGUE_MEDALS_CAP);
  const overflowWarningPt = overflowRisk
    ? `Atenção: com +${estimatedMonthlyMedals} medalhas da próxima CWL você ultrapassará o limite de ${LEAGUE_MEDALS_CAP} em ${overflowAmount} medalhas! Gaste pelo menos ${overflowAmount} medalhas antes do pagamento da CWL.`
    : undefined;

  // --- Gera Cronograma Passo a Passo de Compras respeitando Cooldown de 7 dias e Estoque ---
  const purchaseSteps: LeagueShopPurchaseStep[] = [];
  let remainingMedals = currentMedals;
  const nextAvailableDate: Record<string, Date> = {};

  for (const opt of optionsRaw) {
    nextAvailableDate[opt.itemType] = opt.cooldownReadyAt ? new Date(opt.cooldownReadyAt) : new Date(now);
  }

  // Seleciona os melhores itens (vencedores acima de avoid_now)
  const topBuyables = optionsRaw.filter((o) => o.verdict === 'best_buy' || o.verdict === 'good_buy');
  const primaryChoice = topBuyables[0] ?? optionsRaw[0];

  // Se for conta Coringa em CV baixo (< 16) e sem risco de overflow, reserva parte das medalhas para saltos de CV (CV17–19)
  const coringaReserveFloor =
    account.style === 'coringa' && account.townHall < 16 && !overflowRisk
      ? Math.min(remainingMedals, Math.max(0, remainingMedals - 240))
      : 0;

  let spendableBudget = remainingMedals - coringaReserveFloor;
  let stepCounter = 1;

  // Simula até 6 passos de compra eficientes
  while (spendableBudget >= 20 && stepCounter <= 6) {
    // Escolhe a opção de maior eficiência que cabe no orçamento
    const candidate = topBuyables.find((o) => o.medalCost <= spendableBudget);
    if (!candidate) break;

    if (candidate.cooldownDays > 0) {
      // Martelo (1 por ciclo de 7 dias)
      const owned = account.magicItems[candidate.itemType] ?? 0;
      const buyDate = new Date(nextAvailableDate[candidate.itemType]);
      const diffDays = Math.max(0, Math.ceil((buyDate.getTime() - now.getTime()) / (24 * 3600_000)));
      const whenLabelPt =
        diffDays === 0
          ? owned > 0 && stepCounter === 1
            ? 'Hoje (após usar o do estoque)'
            : 'Imediato (Hoje)'
          : `Em +${diffDays} dia(s) (${buyDate.toLocaleDateString('pt-BR')})`;

      spendableBudget -= candidate.medalCost;
      remainingMedals -= candidate.medalCost;

      purchaseSteps.push({
        stepNumber: stepCounter++,
        whenLabelPt,
        scheduledAtIso: buyDate.toISOString(),
        itemType: candidate.itemType,
        itemNamePt: candidate.itemNamePt,
        quantity: 1,
        medalsSpent: candidate.medalCost,
        medalsRemaining: remainingMedals,
        targetSummaryPt: candidate.bestTargetNamePt
          ? `Alvo: ${candidate.bestTargetNamePt} Nv.${candidate.bestTargetLevel} (CV${candidate.targetTownHall}, ${(candidate.bestTargetHours / 24).toFixed(1)}d • ${candidate.hoursPerMedal}h/med.)`
          : `${candidate.hoursPerMedal}h/medalha`
      });

      // Avança o cooldown deste Martelo em +7 dias!
      nextAvailableDate[candidate.itemType] = new Date(
        buyDate.getTime() + HAMMER_COOLDOWN_DAYS * 24 * 3600_000
      );
    } else {
      // Poção (sem cooldown — pode comprar em lote até 5 por passo para organização)
      const maxQty = Math.min(5, Math.floor(spendableBudget / candidate.medalCost));
      if (maxQty <= 0) break;
      const spent = maxQty * candidate.medalCost;
      spendableBudget -= spent;
      remainingMedals -= spent;

      purchaseSteps.push({
        stepNumber: stepCounter++,
        whenLabelPt: 'Imediato (Sem cooldown)',
        scheduledAtIso: now.toISOString(),
        itemType: candidate.itemType,
        itemNamePt: candidate.itemNamePt,
        quantity: maxQty,
        medalsSpent: spent,
        medalsRemaining: remainingMedals,
        targetSummaryPt:
          candidate.itemType === 'builder_potion'
            ? `Economiza ${maxQty * builderPotionHours}h totais (${(maxQty * builderPotionHours / 24).toFixed(1)}d) usando com todos os ${account.buildersCount} construtores ocupados.`
            : `Economiza ${maxQty * 23}h no Laboratório.`
      });
    }
  }

  let topRecommendationPt: string;
  if (currentMedals < 20) {
    topRecommendationPt = `Você tem ${currentMedals} medalhas. Acumule para investir em ${primaryChoice.itemNamePt} (${primaryChoice.medalCost} med. • ${primaryChoice.hoursPerMedal}h/med., horizonte CV${horizonTownHall}).`;
  } else if (coringaReserveFloor > 0) {
    topRecommendationPt = `Modo Coringa (horizonte CV${MAX_TOWN_HALL}): pré-compre até 2 Martelos (${primaryChoice.itemNamePt}) respeitando o cooldown de 7d para usar ao subir de CV e guarde ~${coringaReserveFloor} medalhas para upgrades de 14–16 dias no CV17–CV19!`;
  } else {
    topRecommendationPt = `Melhor retorno algorítmico (${account.style === 'normal' ? `Normal — teto CV${account.townHall}` : `Coringa — horizonte CV${MAX_TOWN_HALL}`}): priorize ${primaryChoice.itemNamePt} (${primaryChoice.hoursPerMedal}h/medalha). Ponto de equilíbrio Poção vs Martelo (120 med.): ${builderPotionBreakevenDays} dias.`;
  }

  return {
    currentMedals,
    maxCap: LEAGUE_MEDALS_CAP,
    estimatedMonthlyMedals,
    overflowRisk,
    overflowWarningPt,
    evaluationMode,
    horizonTownHall,
    builderPotionBreakevenDays,
    topRecommendationPt,
    options: optionsRaw,
    purchaseSteps
  };
}
