import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGameJsonPreviewToAccount,
  applyMagicItemUpgrade,
  applyMagicPotionToAccount,
  buildConsolidatedSchedule,
  CATALOG_BY_ID,
  computeLeagueMedalsPlan,
  computeMagicItemRecommendations,
  computeOreBottleneckReport,
  computePriorities,
  getDefaultWeights,
  getMaxLevelForTh,
  parseGameJsonAndDiff,
  type ClashAccount
} from './index.js';

function makeSampleAccount(overrides: Partial<ClashAccount> = {}): ClashAccount {
  const now = new Date('2026-12-11T12:00:00Z');
  return {
    id: 'acc_1',
    name: 'Conta Principal',
    tag: '#2PP',
    townHall: 19,
    buildersCount: 6,
    goldPassDiscount: 20,
    leagueId: 'electro',
    style: 'coringa',
    armyFocus: 'flying',
    priorityWeights: getDefaultWeights('coringa'),
    helpers: { buildersApprentice: 4, labAssistant: 4 },
    cwl: {
      enabled: true,
      startDayOfMonth: 1,
      endDayOfMonth: 8,
      regularWarDays: [1, 3, 5],
      warsPerWeek: 2.5,
      estimatedWinRate: 0.7
    },
    schedule: [
      { id: 'w1', dayOfWeek: 5, startTime: '20:00', endTime: '22:00', label: 'Noite Sexta' },
      { id: 'w2', dayOfWeek: 6, startTime: '14:00', endTime: '17:00', label: 'Tarde Sábado' }
    ],
    magicItems: {
      hammer_of_building: 1,
      hammer_of_fighting: 1,
      hammer_of_spells: 0,
      hammer_of_heroes: 1,
      book_of_building: 1,
      book_of_fighting: 0,
      book_of_spells: 1,
      book_of_heroes: 2,
      book_of_everything: 0,
      builder_potion: 3,
      research_potion: 2,
      pet_potion: 1
    },
    ores: { shiny: 2000, glowy: 250, starry: 20 },
    levels: {
      archer_queen: { entityId: 'archer_queen', level: 88 },
      cannon: { entityId: 'cannon', level: 12 },
      dragon: { entityId: 'dragon', level: 10 },
      root_rider: { entityId: 'root_rider', level: 1 },
      eternal_tome: { entityId: 'eternal_tome', level: 14 },
      electro_boots: { entityId: 'electro_boots', level: 12 }
    },
    activeUpgrades: [
      {
        id: 'up_1',
        accountId: 'acc_1',
        entityId: 'monolith',
        slotType: 'builder',
        fromLevel: 2,
        toLevel: 3,
        startedAt: now.toISOString(),
        endsAt: new Date(now.getTime() + 12 * 3600_000).toISOString(), // termina 00:00 (2h após bloco das 22h!)
        helperAssigned: true
      },
      {
        id: 'up_2',
        accountId: 'acc_1',
        entityId: 'scattershot',
        slotType: 'builder',
        fromLevel: 4,
        toLevel: 5,
        startedAt: now.toISOString(),
        endsAt: new Date(now.getTime() + 13 * 3600_000).toISOString()
      }
    ],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    ...overrides
  };
}

describe('Clash of Clans Domain Algorithms', () => {
  it('prioritizes heroes/offense over light defenses in Coringa mode', () => {
    const acc = makeSampleAccount();
    const priorities = computePriorities(acc, {
      slotFilter: 'builder',
      now: new Date('2026-12-11T12:00:00Z') // fora da CWL (dias 1-8)
    });
    const queenIdx = priorities.findIndex((p) => p.entityId === 'archer_queen');
    const cannonIdx = priorities.findIndex((p) => p.entityId === 'cannon');
    assert.ok(queenIdx >= 0 && cannonIdx >= 0);
    assert.ok(queenIdx < cannonIdx, 'Rainha deve vir muito antes do Canhão em conta Coringa');
  });

  it('flags heroes as CWL blocked during CWL days', () => {
    const acc = makeSampleAccount();
    const priorities = computePriorities(acc, {
      slotFilter: 'builder',
      now: new Date('2026-12-03T12:00:00Z') // dia 3 -> dentro da CWL
    });
    const queen = priorities.find((p) => p.entityId === 'archer_queen');
    assert.equal(queen?.cwlBlocked, true);
  });

  it('prioritizes flying troops when armyFocus is flying', () => {
    const acc = makeSampleAccount({ armyFocus: 'flying' });
    const lab = computePriorities(acc, { slotFilter: 'lab' });
    const dragonIdx = lab.findIndex((p) => p.entityId === 'dragon');
    const rootIdx = lab.findIndex((p) => p.entityId === 'root_rider');
    assert.ok(dragonIdx < rootIdx, 'Dragão deve ter prioridade sobre Cavaleira de Raiz no foco Aéreo');
  });

  it('computes schedule blocks and builder potion sync recommendations', () => {
    const acc = makeSampleAccount();
    const now = new Date('2026-12-11T12:00:00Z');
    const blocks = buildConsolidatedSchedule([acc], 3, now);
    assert.ok(blocks.length >= 1);

    const magic = computeMagicItemRecommendations(acc, now);
    const builderPotion = magic.find((m) => m.itemType === 'builder_potion');
    assert.ok(builderPotion);
    assert.ok(builderPotion.hoursSaved > 0);
  });

  it('computes Ore bottleneck report using TH19 Star Bonus + Ranked League', () => {
    const acc = makeSampleAccount();
    const report = computeOreBottleneckReport(acc);
    assert.equal(report.townHallStarBonus.shiny, 1600);
    assert.equal(report.townHallStarBonus.starry, 3);
    assert.ok(report.dailyIncome.shiny >= 1600);
    assert.ok(report.queueEstimates.some((q) => q.heroId === 'dragon_duke'));
    assert.ok(report.nextEquipmentId);
  });

  it('parses official CoC JSON export, maps Gold/Elixir Storage correctly and preserves 2 simultaneous Cannons', () => {
    const acc = makeSampleAccount({ activeUpgrades: [] });
    const rawExport = JSON.stringify({
      tag: '#2PP',
      buildings: [
        { data: 1000001, lvl: 16 },
        { data: 1000005, lvl: 15, timer: 43200 }, // Gold Storage (1000005)
        { data: 1000003, lvl: 14, timer: 21600 }, // Elixir Storage (1000003)
        { data: 1000008, lvl: 15, timer: 3600 },  // Cannon #1
        { data: 1000008, lvl: 15, timer: 3610 },  // Cannon #2 (simultâneo mesmo nível!)
        { data: 1000021, lvl: 10, timer: 86400 }
      ],
      heroes: [{ data: 28000001, lvl: 92 }],
      pets: [
        { data: 73000001, lvl: 10 }, // Mighty Yak
        { data: 73000004, lvl: 9 }   // Phoenix
      ],
      equipment: [
        { data: 90000004, lvl: 18 }, // Eternal Tome
        { data: 90000040, lvl: 21 }, // Electro Boots
        { data: 90000014, lvl: 18 }, // Spiky Ball
        { data: 90000052, lvl: 15 }  // Fire Heart
      ],
      helpers: [
        { data: 93000000, lvl: 6 },
        { data: 93000001, lvl: 8 }
      ]
    });
    const preview = parseGameJsonAndDiff(rawExport, acc);
    assert.equal(preview.detectedTownHall, 16);
    assert.ok(preview.changes.some((c) => c.entityId === 'archer_queen' && c.newLevel === 92));
    assert.ok(preview.changes.some((c) => c.entityId === 'eternal_tome' && c.newLevel === 18));
    assert.ok(preview.changes.some((c) => c.entityId === 'electro_boots' && c.newLevel === 21));
    assert.ok(preview.changes.some((c) => c.entityId === 'spiky_ball' && c.newLevel === 18));
    assert.ok(preview.changes.some((c) => c.entityId === 'fire_heart' && c.newLevel === 15));
    assert.ok(preview.changes.some((c) => c.entityId === 'mighty_yak' && c.newLevel === 10));
    assert.ok(preview.changes.some((c) => c.entityId === 'phoenix' && c.newLevel === 9));
    assert.equal(preview.detectedHelpers?.buildersApprentice, 6);
    assert.equal(preview.detectedHelpers?.labAssistant, 8);

    const goldTimers = preview.detectedTimers.filter((t) => t.entityId === 'gold_storage');
    const elixirTimers = preview.detectedTimers.filter((t) => t.entityId === 'elixir_storage');
    const cannonTimers = preview.detectedTimers.filter((t) => t.entityId === 'cannon');
    assert.equal(goldTimers.length, 1, '1000005 deve ser Depósito de Ouro');
    assert.equal(elixirTimers.length, 1, '1000003 deve ser Depósito de Elixir');
    assert.equal(cannonTimers.length, 2, 'Devem existir 2 timers de Canhão no preview');

    const applied = applyGameJsonPreviewToAccount(acc, preview);
    const appliedCannons = applied.activeUpgrades.filter((u) => u.entityId === 'cannon');
    assert.equal(appliedCannons.length, 2, 'Ambos os Canhões simultâneos devem ser preservados após aplicar');
    assert.equal(applied.levels.eternal_tome?.level, 18);
    assert.equal(applied.levels.electro_boots?.level, 21);
    assert.equal(applied.helpers.buildersApprentice, 6);
  });

  it('computes League Medals plan with Normal current-TH vs Coringa TH19 horizon and 7d cooldowns', () => {
    const now = new Date('2026-12-11T12:00:00Z');
    const normalTh12 = makeSampleAccount({
      townHall: 12,
      style: 'normal',
      leagueMedals: 500,
      estimatedCwlMedals: 250
    });
    const planNormal = computeLeagueMedalsPlan(normalTh12, now);
    assert.equal(planNormal.evaluationMode, 'normal_current_th');
    assert.equal(planNormal.horizonTownHall, 12);
    assert.ok(planNormal.purchaseSteps.length >= 1);

    const coringaTh12 = makeSampleAccount({
      townHall: 12,
      style: 'coringa',
      leagueMedals: 2350,
      estimatedCwlMedals: 300,
      hammerCooldowns: {
        hammer_of_building: new Date(now.getTime() + 4 * 24 * 3600_000).toISOString()
      }
    });
    const planCoringa = computeLeagueMedalsPlan(coringaTh12, now);
    assert.equal(planCoringa.evaluationMode, 'coringa_max_th19');
    assert.equal(planCoringa.horizonTownHall, 19);
    assert.equal(planCoringa.overflowRisk, true, '2350 + 300 > 2500 deve alertar estouro de medalhas');
    const hob = planCoringa.options.find((o) => o.itemType === 'hammer_of_building');
    assert.equal(hob?.isOnCooldown, true);
    assert.equal(hob?.targetTownHall, 19);
  });

  it('applies Hammer/Book instant upgrades and Potion time reductions in real time', () => {
    const now = new Date('2026-12-11T12:00:00Z');
    const acc = makeSampleAccount();

    // 1. Upar instantaneamente com Martelo de Heróis (consome estoque e sobe nível)
    const afterHammer = applyMagicItemUpgrade(
      acc,
      { entityId: 'archer_queen', itemType: 'hammer_of_heroes', targetLevel: 89 },
      now
    );
    assert.equal(afterHammer.levels.archer_queen?.level, 89);
    assert.equal(afterHammer.magicItems.hammer_of_heroes, 0);

    // 2. Finalizar timer ativo com Livro de Construção
    const afterBook = applyMagicItemUpgrade(
      afterHammer,
      { entityId: 'monolith', itemType: 'book_of_building', upgradeId: 'up_1' },
      now
    );
    assert.equal(afterBook.levels.monolith?.level, 3);
    assert.equal(afterBook.magicItems.book_of_building, 0);
    assert.equal(afterBook.activeUpgrades.some((u) => u.id === 'up_1'), false);

    // 3. Usar Poção do Construtor reduz 9h dos construtores ativos restantes
    const beforeEnd = new Date(afterBook.activeUpgrades[0].endsAt).getTime();
    const afterPotion = applyMagicPotionToAccount(afterBook, 'builder_potion', now);
    const afterEnd = new Date(afterPotion.activeUpgrades[0].endsAt).getTime();
    assert.equal(Math.round((beforeEnd - afterEnd) / 3600_000), 9);
    assert.equal(afterPotion.magicItems.builder_potion, acc.magicItems.builder_potion - 1);
  });

  it('respects manual per-entity priority overrides over preset calculation', () => {
    const acc = makeSampleAccount({
      style: 'coringa',
      entityPriorityOverrides: {
        cannon: 10,
        clan_castle: 0,
        blizzard_axe: 10
      }
    });
    const builders = computePriorities(acc, {
      slotFilter: 'builder',
      now: new Date('2026-12-15T12:00:00Z')
    });
    assert.equal(builders[0]?.entityId, 'cannon', 'Canhão com prioridade manual 10/10 deve ir ao topo');
    assert.equal(builders[0]?.manualPriority, 10);
    const ccIdx = builders.findIndex((r) => r.entityId === 'clan_castle');
    assert.ok(ccIdx > builders.length - 5, 'Castelo do Clã adiado (0/10) deve ir para o fim da fila');

    const ores = computeOreBottleneckReport(acc);
    assert.equal(ores.queueEstimates[0]?.equipmentId, 'blizzard_axe', 'Equipamento manual 10/10 deve ir ao topo da fila de minérios');
  });

  it('ranks TH-upgrade merge prerequisites below army/offense and above strongest core defenses in Coringa mode', () => {
    const accTh16 = makeSampleAccount({
      townHall: 16,
      style: 'coringa',
      activeUpgrades: [],
      levels: {
        army_camp: { entityId: 'army_camp', level: 10 },
        barracks: { entityId: 'barracks', level: 15 },
        cannon: { entityId: 'cannon', level: 18 },
        archer_tower: { entityId: 'archer_tower', level: 18 },
        eagle_artillery: { entityId: 'eagle_artillery', level: 5 },
        wizard_tower: { entityId: 'wizard_tower', level: 13 },
        monolith: { entityId: 'monolith', level: 2 },
        inferno_tower: { entityId: 'inferno_tower', level: 8 },
        mortar: { entityId: 'mortar', level: 12 }
      }
    });
    const list = computePriorities(accTh16, {
      slotFilter: 'builder',
      now: new Date('2026-12-15T12:00:00Z')
    });
    const idxOf = (id: string) => list.findIndex((r) => r.entityId === id);

    // 1. Exército / Ofensiva acima dos pré-requisitos de CV
    assert.ok(idxOf('army_camp') < idxOf('cannon'), 'Acampamento deve ficar acima de Canhão (fusão)');
    assert.ok(idxOf('barracks') < idxOf('eagle_artillery'), 'Quartel deve ficar acima de Águia (fusão)');

    // 2. Pré-requisitos de fusão de CV acima das defesas core mais fortes
    assert.ok(idxOf('cannon') < idxOf('monolith'), 'Canhão p/ fusão deve ficar acima do Monólito');
    assert.ok(idxOf('archer_tower') < idxOf('monolith'), 'Torre Arqueira p/ fusão deve ficar acima do Monólito');
    assert.ok(idxOf('eagle_artillery') < idxOf('monolith'), 'Artilharia Águia p/ CV17 deve ficar acima do Monólito');
    assert.ok(idxOf('wizard_tower') < idxOf('monolith'), 'Torre do Mago p/ Super Mago deve ficar acima do Monólito');
    assert.equal(list[idxOf('cannon')]?.thUpgradePrereq, true);

    // 3. Defesas Core acima de defesas leves não obrigatórias
    assert.ok(idxOf('monolith') < idxOf('mortar'), 'Monólito deve ficar acima do Morteiro');
  });

  it('matches official per-TH max levels across buildings, defenses, traps, heroes, spells, sieges and pets', () => {
    const maxAt = (id: string, th: number) => getMaxLevelForTh(CATALOG_BY_ID[id], th);

    // Estruturas ofensivas & recursos
    assert.equal(maxAt('clan_castle', 4), 2);
    assert.equal(maxAt('clan_castle', 19), 15);
    assert.equal(maxAt('army_camp', 18), 14);
    assert.equal(maxAt('hero_hall', 4), 1);
    assert.equal(maxAt('squad_barracks', 19), 12);
    assert.equal(maxAt('spell_factory', 17), 10);
    assert.equal(maxAt('dark_spell_factory', 15), 8);
    assert.equal(maxAt('barracks', 17), 19);
    assert.equal(maxAt('dark_barracks', 16), 13);
    assert.equal(maxAt('workshop', 17), 9);
    assert.equal(maxAt('blacksmith', 17), 10);
    assert.equal(maxAt('gold_mine', 18), 18);
    assert.equal(maxAt('dark_elixir_drill', 18), 12);

    // Defesas & Armadilhas
    assert.equal(maxAt('eagle_artillery', 16), 7);
    assert.equal(maxAt('eagle_artillery', 17), 0); // fundida ao CV17+
    assert.equal(maxAt('cannon', 19), 21);
    assert.equal(maxAt('wizard_tower', 19), 17);
    assert.equal(maxAt('spell_tower', 17), 4);
    assert.equal(maxAt('guardian_shrine', 18), 0);
    assert.equal(maxAt('guardian_shrine', 19), 1);
    assert.equal(maxAt('spring_trap', 11), 6);
    assert.equal(maxAt('spring_trap', 19), 14);
    assert.equal(maxAt('skeleton_trap', 19), 6);

    // Heróis, Feitiços, Cerco e Pets
    assert.equal(maxAt('barbarian_king', 4), 1);
    assert.equal(maxAt('barbarian_king', 14), 85);
    assert.equal(maxAt('archer_queen', 8), 10);
    assert.equal(maxAt('archer_queen', 14), 85);
    assert.equal(maxAt('grand_warden', 14), 60);
    assert.equal(maxAt('totem_spell', 16), 2);
    assert.equal(maxAt('totem_spell', 19), 5);
    assert.equal(maxAt('earthquake_spell', 18), 8);
    assert.equal(maxAt('battle_blimp', 18), 6);
    assert.equal(maxAt('sky_wagon', 18), 4);
    assert.equal(maxAt('ruin_witch', 19), 5);
    assert.equal(maxAt('angry_jelly', 18), 15);
    assert.equal(maxAt('frosty', 17), 15);
  });
});
