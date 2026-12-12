import {
  CATALOG_BY_ID,
  getMaxLevelForTh,
  getStarBonusOresForTh,
  LEAGUES,
  normalizeLeagueId
} from '../data/cocCatalog.js';
import {
  getCumulativeOreCost,
  getEquipmentUpgradeOreCost,
  GLOBAL_EQUIPMENT_UPGRADE_QUEUE
} from '../data/equipmentGuides.js';
import type { ClashAccount, OreBottleneckReport, OreInventory } from '../types.js';

/**
 * Calcula a renda diária de Minérios seguindo a Reformulação do Bônus Estrela (2025/2026):
 * - Bônus Estrela diário (Brilhante, Reluzente e Estrelado) escala diretamente pelo nível do Centro de Vila (CV)
 * - Guerras de Clã + Liga Ranqueada + eventos/Prospector complementam a renda
 * e projeta o gargalo exato para a fila global de Equipamentos (todos os 6 Heróis).
 */
export function computeOreBottleneckReport(account: ClashAccount): OreBottleneckReport {
  const normalizedLeagueId = normalizeLeagueId(account.leagueId);
  const league = LEAGUES.find((l) => l.id === normalizedLeagueId) ?? LEAGUES[9]; // Liga Dragão default
  const townHallStarBonus = getStarBonusOresForTh(account.townHall);

  const warsPerWeek = Math.max(0, Math.min(3.5, account.cwl?.warsPerWeek ?? 2));
  const winRate = Math.max(0, Math.min(1, account.cwl?.estimatedWinRate ?? 0.6));

  // Em derrota na guerra ganha-se 50% dos minérios de guerra
  const warMultiplier = winRate * 1.0 + (1 - winRate) * 0.5;
  const warShinyPerWar = 1950;
  const warGlowyPerWar = 76;
  const warStarryPerWar = league.starryWarWin;

  // Bônus leve caso o jogador tenha Prospector (conversor diário de minérios do Passe Dourado)
  const prospectorStarryBonus = account.helpers?.prospectorActive ? 1.0 : 0;

  const dailyIncome: OreInventory = {
    shiny: Math.round(townHallStarBonus.shiny + (warsPerWeek / 7) * warShinyPerWar * warMultiplier),
    glowy: Math.round(townHallStarBonus.glowy + (warsPerWeek / 7) * warGlowyPerWar * warMultiplier),
    starry:
      Math.round(
        (townHallStarBonus.starry +
          (warsPerWeek / 7) * warStarryPerWar * warMultiplier +
          0.7 +
          prospectorStarryBonus) *
          10
      ) / 10
  };

  // Inclui equipamentos com sobrescrita manual >= 1 que não estejam na fila padrão
  const overrides = account.entityPriorityOverrides ?? {};
  const queueIds = new Set(GLOBAL_EQUIPMENT_UPGRADE_QUEUE.map((q) => q.equipmentId));
  const combinedQueue = [...GLOBAL_EQUIPMENT_UPGRADE_QUEUE];
  for (const [eqId, prio] of Object.entries(overrides)) {
    if (queueIds.has(eqId) || prio <= 0) continue;
    const ent = CATALOG_BY_ID[eqId];
    if (!ent || ent.category !== 'equipment' || !ent.heroId) continue;
    combinedQueue.push({
      rank: combinedQueue.length + 1,
      equipmentId: ent.id,
      heroId: ent.heroId,
      rarity: ent.rarity ?? 'common',
      targetMilestoneLevel: ent.rarity === 'epic' ? 18 : 15,
      reasonPt: `Prioridade manual (${prio}/10): ${ent.tipPt ?? ent.namePt}`,
      armyFocusBonus: ['mixed', 'flying', 'ground']
    });
  }

  // Reordena a fila global respeitando sobrescritas manuais (10 -> topo, 0 -> final) e o ArmyFocus como preset
  const sortedQueue = combinedQueue.sort((a, b) => {
    const aManual = overrides[a.equipmentId];
    const bManual = overrides[b.equipmentId];
    const aBase = a.rank + (a.armyFocusBonus.includes(account.armyFocus) ? -1.5 : 0);
    const bBase = b.rank + (b.armyFocusBonus.includes(account.armyFocus) ? -1.5 : 0);
    const aKey =
      typeof aManual === 'number'
        ? aManual === 0
          ? 1000 + aBase
          : (10 - aManual) * 10 - 200 + aBase * 0.1
        : aBase;
    const bKey =
      typeof bManual === 'number'
        ? bManual === 0
          ? 1000 + bBase
          : (10 - bManual) * 10 - 200 + bBase * 0.1
        : bBase;
    return aKey - bKey;
  });

  const queueEstimates: OreBottleneckReport['queueEstimates'] = [];

  for (const item of sortedQueue) {
    const entity = CATALOG_BY_ID[item.equipmentId];
    if (!entity) continue;
    const maxForTh = getMaxLevelForTh(entity, account.townHall);
    if (maxForTh <= 0) continue;

    const currentLevel = account.levels[item.equipmentId]?.level ?? 1;
    const effectiveTarget = Math.min(maxForTh, item.targetMilestoneLevel);
    const nextGoal = currentLevel < effectiveTarget ? effectiveTarget : Math.min(maxForTh, currentLevel + 1);
    const neededOres =
      currentLevel >= maxForTh
        ? { shiny: 0, glowy: 0, starry: 0 }
        : getCumulativeOreCost(item.rarity, currentLevel, nextGoal);

    const dShiny = neededOres.shiny / Math.max(1, dailyIncome.shiny);
    const dGlowy = neededOres.glowy / Math.max(1, dailyIncome.glowy);
    const dStarry = neededOres.starry / Math.max(0.1, dailyIncome.starry);

    const maxDays = Math.max(dShiny, dGlowy, dStarry);
    let bottleneck: 'shiny' | 'glowy' | 'starry' | 'none' = 'none';
    if (maxDays > 0) {
      if (dStarry >= dGlowy && dStarry >= dShiny && neededOres.starry > 0) bottleneck = 'starry';
      else if (dGlowy >= dShiny && neededOres.glowy > 0) bottleneck = 'glowy';
      else bottleneck = 'shiny';
    }

    queueEstimates.push({
      rank: queueEstimates.length + 1,
      equipmentId: item.equipmentId,
      equipmentNamePt: entity.namePt,
      heroId: item.heroId,
      rarity: item.rarity,
      currentLevel,
      targetLevel: nextGoal,
      maxLevel: maxForTh,
      neededOres,
      estimatedDays: Math.ceil(maxDays),
      bottleneck,
      reasonPt: item.reasonPt
    });
  }

  const nextPending = queueEstimates.find((q) => q.currentLevel < q.maxLevel);
  if (!nextPending) {
    return {
      leagueNamePt: league.namePt,
      townHallStarBonus,
      dailyIncome,
      requiredOres: { shiny: 0, glowy: 0, starry: 0 },
      missingOres: { shiny: 0, glowy: 0, starry: 0 },
      daysUntilNextUpgrade: 0,
      bottleneckOre: 'none',
      queueEstimates
    };
  }

  const nextLevel = nextPending.currentLevel + 1;
  const requiredOres = getEquipmentUpgradeOreCost(nextPending.rarity, nextLevel);
  const missingOres: OreInventory = {
    shiny: Math.max(0, requiredOres.shiny - (account.ores?.shiny ?? 0)),
    glowy: Math.max(0, requiredOres.glowy - (account.ores?.glowy ?? 0)),
    starry: Math.max(0, requiredOres.starry - (account.ores?.starry ?? 0))
  };

  const daysShiny = missingOres.shiny / Math.max(1, dailyIncome.shiny);
  const daysGlowy = missingOres.glowy / Math.max(1, dailyIncome.glowy);
  const daysStarry = missingOres.starry / Math.max(0.1, dailyIncome.starry);
  const maxMissingDays = Math.max(daysShiny, daysGlowy, daysStarry);

  let bottleneckOre: 'shiny' | 'glowy' | 'starry' | 'none' = 'none';
  if (maxMissingDays > 0) {
    if (daysStarry >= daysGlowy && daysStarry >= daysShiny && missingOres.starry > 0) bottleneckOre = 'starry';
    else if (daysGlowy >= daysShiny && missingOres.glowy > 0) bottleneckOre = 'glowy';
    else bottleneckOre = 'shiny';
  }

  return {
    leagueNamePt: league.namePt,
    townHallStarBonus,
    dailyIncome,
    nextEquipmentId: nextPending.equipmentId,
    nextEquipmentNamePt: nextPending.equipmentNamePt,
    heroId: nextPending.heroId,
    fromLevel: nextPending.currentLevel,
    toLevel: nextLevel,
    requiredOres,
    missingOres,
    daysUntilNextUpgrade: Math.ceil(maxMissingDays),
    bottleneckOre,
    queueEstimates
  };
}
