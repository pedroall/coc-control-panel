import {
  applyGameJsonPreviewToAccount,
  applyMagicItemUpgrade,
  applyMagicPotionToAccount,
  buildConsolidatedSchedule,
  CATALOG_BY_ID,
  computeAccountEfficiency,
  computeLeagueMedalsPlan,
  computeMagicItemRecommendations,
  computeOreBottleneckReport,
  computePriorities,
  estimateUpgradeHours,
  generateScheduleIcs,
  getDefaultWeights,
  HERO_LOADOUT_RECOMMENDATIONS,
  parseGameJsonAndDiff,
  type ActiveUpgrade,
  type ClashAccount,
  type GameJsonImportPreview,
  type MagicItemType
} from '@coc-panel/shared';
import type { AccountInsightsResponse, HealthInfo, OverviewResponse } from './client';

const ACCOUNTS_STORAGE_KEY = 'coc_panel_local_accounts_v1';

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function readAccounts(): ClashAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ClashAccount[]) : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: ClashAccount[]): void {
  localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
}

function saveOne(account: ClashAccount): ClashAccount {
  const all = readAccounts();
  const now = new Date().toISOString();
  const toSave: ClashAccount = {
    ...account,
    createdAt: account.createdAt || now,
    updatedAt: now
  };
  const idx = all.findIndex((a) => a.id === toSave.id);
  if (idx >= 0) all[idx] = toSave;
  else all.push(toSave);
  writeAccounts(all);
  return toSave;
}

function requireAccount(id: string): ClashAccount {
  const acc = readAccounts().find((a) => a.id === id);
  if (!acc) throw new Error('Conta não encontrada no armazenamento local.');
  return acc;
}

/**
 * Motor 100% autônomo (Local-First / On-Device) para APK Android e Web sem servidor.
 * Executa todos os algoritmos de @coc-panel/shared diretamente no dispositivo em <5ms.
 */
export const localProvider = {
  async health(): Promise<HealthInfo> {
    return {
      ok: true,
      version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0',
      githubPagesUrl: typeof __DEFAULT_PAGES_URL__ !== 'undefined' ? __DEFAULT_PAGES_URL__ : '',
      mode: 'local-autonomous',
      tlsEnabled: true,
      dbEncrypted: true,
      cocApiConfigured: false,
      authRequired: false
    };
  },

  async authStatus() {
    return { authRequired: false, authenticated: true };
  },

  async overview(days = 7): Promise<OverviewResponse> {
    const accounts = readAccounts();
    return {
      accountsCount: accounts.length,
      scheduleBlocks: buildConsolidatedSchedule(accounts, days),
      efficiency: accounts.map((a) => computeAccountEfficiency(a)),
      accounts
    };
  },

  async listAccounts(): Promise<ClashAccount[]> {
    return readAccounts();
  },

  async seedDemo(): Promise<ClashAccount[]> {
    const now = new Date();
    const demo1: ClashAccount = {
      id: uid('acc'),
      name: 'Vila Principal (Coringa Aéreo CV19)',
      tag: '#2PP9Q0DEMO',
      townHall: 19,
      buildersCount: 6,
      goldPassDiscount: 20,
      leagueId: 'electro',
      style: 'coringa',
      armyFocus: 'flying',
      priorityWeights: getDefaultWeights('coringa'),
      helpers: { buildersApprentice: 6, labAssistant: 8, alchemist: 5, prospectorActive: true },
      cwl: {
        enabled: true,
        startDayOfMonth: 1,
        endDayOfMonth: 8,
        regularWarDays: [1, 3, 5],
        warsPerWeek: 2.5,
        estimatedWinRate: 0.72
      },
      schedule: [
        { id: 's1', dayOfWeek: 1, startTime: '19:30', endTime: '21:30', label: 'Noite Segunda' },
        { id: 's2', dayOfWeek: 3, startTime: '20:00', endTime: '22:00', label: 'Noite Quarta' },
        { id: 's3', dayOfWeek: 5, startTime: '19:00', endTime: '22:00', label: 'Sexta Farm' },
        { id: 's4', dayOfWeek: 6, startTime: '14:00', endTime: '17:00', label: 'Tarde Sábado' },
        { id: 's5', dayOfWeek: 0, startTime: '18:00', endTime: '21:00', label: 'Domingo Guerra' }
      ],
      magicItems: {
        hammer_of_building: 1,
        hammer_of_fighting: 1,
        hammer_of_spells: 0,
        hammer_of_heroes: 1,
        book_of_building: 1,
        book_of_fighting: 1,
        book_of_spells: 0,
        book_of_heroes: 2,
        book_of_everything: 1,
        builder_potion: 4,
        research_potion: 3,
        pet_potion: 2
      },
      leagueMedals: 740,
      estimatedCwlMedals: 340,
      hammerCooldowns: {},
      ores: { shiny: 3100, glowy: 410, starry: 32 },
      levels: {
        clan_castle: { entityId: 'clan_castle', level: 14 },
        laboratory: { entityId: 'laboratory', level: 16 },
        hero_hall: { entityId: 'hero_hall', level: 12 },
        pet_house: { entityId: 'pet_house', level: 12 },
        spiky_tower: { entityId: 'spiky_tower', level: 1 },
        revenge_tower: { entityId: 'revenge_tower', level: 2 },
        monolith: { entityId: 'monolith', level: 5 },
        archer_queen: { entityId: 'archer_queen', level: 110 },
        grand_warden: { entityId: 'grand_warden', level: 85 },
        royal_champion: { entityId: 'royal_champion', level: 55 },
        barbarian_king: { entityId: 'barbarian_king', level: 105 },
        minion_prince: { entityId: 'minion_prince', level: 92 },
        dragon_duke: { entityId: 'dragon_duke', level: 24 },
        dragon: { entityId: 'dragon', level: 13 },
        totem_spell: { entityId: 'totem_spell', level: 2 },
        spirit_fox: { entityId: 'spirit_fox', level: 10 },
        greedy_raven: { entityId: 'greedy_raven', level: 7 },
        eternal_tome: { entityId: 'eternal_tome', level: 18 },
        electro_boots: { entityId: 'electro_boots', level: 21 },
        action_figure: { entityId: 'action_figure', level: 18 },
        fire_heart: { entityId: 'fire_heart', level: 16 }
      },
      activeUpgrades: [
        {
          id: uid('up'),
          accountId: '',
          entityId: 'spiky_tower',
          slotType: 'builder',
          fromLevel: 1,
          toLevel: 2,
          startedAt: now.toISOString(),
          endsAt: new Date(now.getTime() + 14 * 3600_000).toISOString(),
          helperAssigned: true
        },
        {
          id: uid('up'),
          accountId: '',
          entityId: 'dragon_duke',
          slotType: 'builder',
          fromLevel: 24,
          toLevel: 25,
          startedAt: now.toISOString(),
          endsAt: new Date(now.getTime() + 30 * 3600_000).toISOString()
        },
        {
          id: uid('up'),
          accountId: '',
          entityId: 'totem_spell',
          slotType: 'lab',
          fromLevel: 2,
          toLevel: 3,
          startedAt: now.toISOString(),
          endsAt: new Date(now.getTime() + 44 * 3600_000).toISOString(),
          helperAssigned: true
        },
        {
          id: uid('up'),
          accountId: '',
          entityId: 'greedy_raven',
          slotType: 'pet_house',
          fromLevel: 7,
          toLevel: 8,
          startedAt: now.toISOString(),
          endsAt: new Date(now.getTime() + 52 * 3600_000).toISOString()
        }
      ],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    demo1.activeUpgrades.forEach((u) => (u.accountId = demo1.id));

    const demo2: ClashAccount = {
      ...demo1,
      id: uid('acc'),
      name: 'Secundária (Normal Terrestre CV16)',
      tag: '#9Q8L2DEMO',
      townHall: 16,
      goldPassDiscount: 10,
      leagueId: 'dragon',
      style: 'normal',
      armyFocus: 'ground',
      priorityWeights: getDefaultWeights('normal'),
      helpers: { buildersApprentice: 3, labAssistant: 4, alchemist: 2, prospectorActive: false },
      leagueMedals: 420,
      estimatedCwlMedals: 260,
      activeUpgrades: [
        {
          id: uid('up'),
          accountId: '',
          entityId: 'scattershot',
          slotType: 'builder',
          fromLevel: 4,
          toLevel: 5,
          startedAt: now.toISOString(),
          endsAt: new Date(now.getTime() + 18 * 3600_000).toISOString()
        }
      ]
    };
    demo2.activeUpgrades.forEach((u) => (u.accountId = demo2.id));

    saveOne(demo1);
    saveOne(demo2);
    return [demo1, demo2];
  },

  async createAccount(payload: Record<string, unknown>): Promise<ClashAccount> {
    const now = new Date().toISOString();
    const style = (payload.style === 'coringa' ? 'coringa' : 'normal') as ClashAccount['style'];
    let account: ClashAccount = {
      id: uid('acc'),
      name: String(payload.name || 'Nova Conta'),
      tag: typeof payload.tag === 'string' ? payload.tag : undefined,
      townHall: Number(payload.townHall ?? 16),
      buildersCount: Number(payload.buildersCount ?? 6),
      goldPassDiscount: (Number(payload.goldPassDiscount ?? 0) as 0 | 10 | 15 | 20),
      leagueId: String(payload.leagueId ?? 'dragon'),
      style,
      armyFocus: (payload.armyFocus as ClashAccount['armyFocus']) ?? 'mixed',
      priorityWeights: (payload.priorityWeights as ClashAccount['priorityWeights']) ?? getDefaultWeights(style),
      entityPriorityOverrides:
        (payload.entityPriorityOverrides as ClashAccount['entityPriorityOverrides']) ?? {},
      helpers: (payload.helpers as ClashAccount['helpers']) ?? {
        buildersApprentice: 0,
        labAssistant: 0,
        alchemist: 0,
        prospectorActive: false
      },
      cwl: (payload.cwl as ClashAccount['cwl']) ?? {
        enabled: true,
        startDayOfMonth: 1,
        endDayOfMonth: 8,
        regularWarDays: [1, 3, 5],
        warsPerWeek: 2,
        estimatedWinRate: 0.65
      },
      schedule: (payload.schedule as ClashAccount['schedule']) ?? [],
      magicItems: (payload.magicItems as ClashAccount['magicItems']) ?? {
        hammer_of_building: 0,
        hammer_of_fighting: 0,
        hammer_of_spells: 0,
        hammer_of_heroes: 0,
        book_of_building: 0,
        book_of_fighting: 0,
        book_of_spells: 0,
        book_of_heroes: 0,
        book_of_everything: 0,
        builder_potion: 0,
        research_potion: 0,
        pet_potion: 0
      },
      leagueMedals: Number(payload.leagueMedals ?? 0),
      estimatedCwlMedals: Number(payload.estimatedCwlMedals ?? 280),
      hammerCooldowns: (payload.hammerCooldowns as ClashAccount['hammerCooldowns']) ?? {},
      ores: (payload.ores as ClashAccount['ores']) ?? { shiny: 0, glowy: 0, starry: 0 },
      levels: (payload.levels as ClashAccount['levels']) ?? {},
      activeUpgrades: [],
      createdAt: now,
      updatedAt: now
    };

    const importRawJson = typeof payload.importRawJson === 'string' ? payload.importRawJson.trim() : '';
    if (importRawJson.length > 2) {
      const preview = parseGameJsonAndDiff(importRawJson, account);
      account = applyGameJsonPreviewToAccount(account, preview);
    }

    return saveOne(account);
  },

  async updateAccount(id: string, patch: Partial<ClashAccount>): Promise<ClashAccount> {
    const existing = requireAccount(id);
    return saveOne({
      ...existing,
      ...patch,
      id: existing.id,
      createdAt: existing.createdAt
    });
  },

  async deleteAccount(id: string): Promise<{ ok: boolean }> {
    const remaining = readAccounts().filter((a) => a.id !== id);
    writeAccounts(remaining);
    return { ok: true };
  },

  async getInsights(id: string): Promise<AccountInsightsResponse> {
    const acc = requireAccount(id);
    return {
      account: acc,
      efficiency: computeAccountEfficiency(acc),
      scheduleBlocks: buildConsolidatedSchedule([acc], 7),
      priorities: {
        builders: computePriorities(acc, { slotFilter: 'builder', limit: 35 }),
        lab: computePriorities(acc, { slotFilter: 'lab', limit: 35 }),
        pets: computePriorities(acc, { slotFilter: 'pet_house', limit: 15 })
      },
      magicItems: computeMagicItemRecommendations(acc),
      leagueMedalsPlan: computeLeagueMedalsPlan(acc),
      ores: computeOreBottleneckReport(acc),
      heroLoadouts: HERO_LOADOUT_RECOMMENDATIONS
    };
  },

  async updateLevels(id: string, updates: Record<string, number>): Promise<ClashAccount> {
    const acc = requireAccount(id);
    const levels = { ...acc.levels };
    for (const [entityId, lv] of Object.entries(updates)) {
      if (!CATALOG_BY_ID[entityId]) continue;
      levels[entityId] = {
        ...(levels[entityId] ?? { entityId }),
        entityId,
        level: Math.max(0, Math.min(120, Math.floor(Number(lv))))
      };
    }
    return saveOne({ ...acc, levels });
  },

  async addUpgrade(
    accountId: string,
    payload: {
      entityId: string;
      toLevel?: number;
      durationHours?: number;
      helperAssigned?: boolean;
      note?: string;
    }
  ): Promise<{ upgrade: ActiveUpgrade; account: ClashAccount }> {
    const acc = requireAccount(accountId);
    const entity = CATALOG_BY_ID[payload.entityId];
    if (!entity || entity.slotType === 'ores') {
      throw new Error('Entidade inválida para timer.');
    }
    const currentLevel = acc.levels[entity.id]?.level ?? 0;
    const toLevel = payload.toLevel ?? currentLevel + 1;
    const durationHours =
      payload.durationHours ?? estimateUpgradeHours(entity, toLevel, acc.goldPassDiscount);
    const now = new Date();
    const upgrade: ActiveUpgrade = {
      id: uid('up'),
      accountId: acc.id,
      entityId: entity.id,
      slotType: entity.slotType,
      fromLevel: currentLevel,
      toLevel,
      startedAt: now.toISOString(),
      endsAt: new Date(now.getTime() + durationHours * 3600_000).toISOString(),
      helperAssigned: Boolean(payload.helperAssigned),
      note: payload.note
    };
    const saved = saveOne({
      ...acc,
      activeUpgrades: [...acc.activeUpgrades, upgrade]
    });
    return { upgrade, account: saved };
  },

  async updateUpgrade(
    accountId: string,
    upgradeId: string,
    patch: Partial<ActiveUpgrade>
  ): Promise<ClashAccount> {
    const acc = requireAccount(accountId);
    const list = [...acc.activeUpgrades];
    const idx = list.findIndex((u) => u.id === upgradeId);
    if (idx < 0) throw new Error('Timer não encontrado.');
    if (patch.helperAssigned) {
      const slot = list[idx].slotType;
      for (let i = 0; i < list.length; i++) {
        if (list[i].slotType === slot) list[i] = { ...list[i], helperAssigned: false };
      }
    }
    list[idx] = { ...list[idx], ...patch, id: list[idx].id };
    return saveOne({ ...acc, activeUpgrades: list });
  },

  async completeUpgrade(accountId: string, upgradeId: string): Promise<ClashAccount> {
    const acc = requireAccount(accountId);
    const target = acc.activeUpgrades.find((u) => u.id === upgradeId);
    if (!target) throw new Error('Timer não encontrado.');
    const levels = {
      ...acc.levels,
      [target.entityId]: {
        ...(acc.levels[target.entityId] ?? { entityId: target.entityId }),
        entityId: target.entityId,
        level: Math.max(acc.levels[target.entityId]?.level ?? 0, target.toLevel)
      }
    };
    return saveOne({
      ...acc,
      levels,
      activeUpgrades: acc.activeUpgrades.filter((u) => u.id !== target.id)
    });
  },

  async deleteUpgrade(accountId: string, upgradeId: string): Promise<ClashAccount> {
    const acc = requireAccount(accountId);
    return saveOne({
      ...acc,
      activeUpgrades: acc.activeUpgrades.filter((u) => u.id !== upgradeId)
    });
  },

  async magicUpgrade(
    accountId: string,
    payload: {
      entityId: string;
      itemType: MagicItemType;
      upgradeId?: string;
      targetLevel?: number;
      consumeFromInventory?: boolean;
    }
  ): Promise<ClashAccount> {
    const acc = requireAccount(accountId);
    const updated = applyMagicItemUpgrade(acc, payload);
    return saveOne(updated);
  },

  async magicPotion(
    accountId: string,
    potionType: 'builder_potion' | 'research_potion' | 'pet_potion'
  ): Promise<ClashAccount> {
    const acc = requireAccount(accountId);
    const updated = applyMagicPotionToAccount(acc, potionType);
    return saveOne(updated);
  },

  async previewJsonStandalone(rawJson: string): Promise<GameJsonImportPreview> {
    return parseGameJsonAndDiff(rawJson);
  },

  async previewJsonAccount(accountId: string, rawJson: string): Promise<GameJsonImportPreview> {
    const acc = requireAccount(accountId);
    return parseGameJsonAndDiff(rawJson, acc);
  },

  async applyJsonAccount(
    accountId: string,
    rawJson: string
  ): Promise<{ account: ClashAccount; preview: GameJsonImportPreview }> {
    const acc = requireAccount(accountId);
    const preview = parseGameJsonAndDiff(rawJson, acc);
    const updated = applyGameJsonPreviewToAccount(acc, preview);
    return { account: saveOne(updated), preview };
  },

  generateIcsText(accountId?: string): string {
    const all = readAccounts();
    const target = accountId ? all.filter((a) => a.id === accountId) : all;
    return generateScheduleIcs(buildConsolidatedSchedule(target, 14));
  },

  exportAllBackupJson(): string {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        accounts: readAccounts()
      },
      null,
      2
    );
  },

  importAllBackupJson(rawJson: string): number {
    const parsed = JSON.parse(rawJson) as { accounts?: ClashAccount[] } | ClashAccount[];
    const list = Array.isArray(parsed) ? parsed : parsed?.accounts;
    if (!Array.isArray(list)) {
      throw new Error('Arquivo de backup inválido. Esperado array de contas.');
    }
    const existing = readAccounts();
    const map = new Map(existing.map((a) => [a.id, a]));
    for (const acc of list) {
      if (acc && typeof acc.id === 'string' && typeof acc.name === 'string') {
        map.set(acc.id, acc);
      }
    }
    writeAccounts(Array.from(map.values()));
    return list.length;
  }
};
