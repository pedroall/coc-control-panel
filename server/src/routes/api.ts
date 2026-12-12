import { randomUUID, timingSafeEqual } from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import {
  applyGameJsonPreviewToAccount,
  applyMagicItemUpgrade,
  applyMagicPotionToAccount,
  buildConsolidatedSchedule,
  CATALOG_BY_ID,
  COC_CATALOG,
  computeAccountEfficiency,
  computeLeagueMedalsPlan,
  computeMagicItemRecommendations,
  computeOreBottleneckReport,
  computePriorities,
  estimateUpgradeHours,
  generateScheduleIcs,
  getDefaultWeights,
  GLOBAL_EQUIPMENT_UPGRADE_QUEUE,
  HERO_LOADOUT_RECOMMENDATIONS,
  LEAGUES,
  parseGameJsonAndDiff,
  type ActiveUpgrade,
  type ClashAccount
} from '@coc-panel/shared';
import { config } from '../config.js';
import type { DbCipher } from '../db/crypto.js';
import type { EncryptedAccountStore } from '../db/database.js';
import { syncAccountWithCocApi } from '../services/cocApiService.js';
import {
  applyLocalhostFrontendUpdate,
  checkLocalhostUpdate,
  getLocalFrontendVersion
} from '../services/selfUpdateService.js';

const AUTH_COOKIE = 'coc_panel_session';

const PlayWindowSchema = z.object({
  id: z.string().min(1),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  label: z.string().max(60).optional()
});

const CreateAccountSchema = z.object({
  name: z.string().min(1).max(60),
  tag: z.string().max(20).optional(),
  townHall: z.number().int().min(1).max(19).default(16),
  buildersCount: z.number().int().min(2).max(6).default(6),
  goldPassDiscount: z.union([z.literal(0), z.literal(10), z.literal(15), z.literal(20)]).default(0),
  leagueId: z.string().default('dragon'),
  style: z.enum(['normal', 'coringa']).default('normal'),
  armyFocus: z.enum(['mixed', 'flying', 'ground']).default('mixed'),
  priorityWeights: z
    .object({
      offense: z.number().min(1).max(10),
      heroes: z.number().min(1).max(10),
      coreDefenses: z.number().min(1).max(10),
      lightDefenses: z.number().min(1).max(10),
      resources: z.number().min(1).max(10),
      shortUpgrades: z.number().min(1).max(10)
    })
    .optional(),
  entityPriorityOverrides: z.record(z.string(), z.number().int().min(0).max(10)).optional(),
  helpers: z
    .object({
      buildersApprentice: z.number().int().min(0).max(8),
      labAssistant: z.number().int().min(0).max(12),
      alchemist: z.number().int().min(0).max(7).optional(),
      prospectorActive: z.boolean().optional()
    })
    .default({ buildersApprentice: 0, labAssistant: 0, alchemist: 0, prospectorActive: false }),
  cwl: z
    .object({
      enabled: z.boolean(),
      startDayOfMonth: z.number().int().min(1).max(28),
      endDayOfMonth: z.number().int().min(1).max(31),
      regularWarDays: z.array(z.number().int().min(0).max(6)),
      warsPerWeek: z.number().min(0).max(3.5),
      estimatedWinRate: z.number().min(0).max(1)
    })
    .default({
      enabled: true,
      startDayOfMonth: 1,
      endDayOfMonth: 8,
      regularWarDays: [1, 3, 5],
      warsPerWeek: 2,
      estimatedWinRate: 0.65
    }),
  schedule: z.array(PlayWindowSchema).default([]),
  magicItems: z
    .object({
      hammer_of_building: z.number().int().min(0).default(0),
      hammer_of_fighting: z.number().int().min(0).default(0),
      hammer_of_spells: z.number().int().min(0).default(0),
      hammer_of_heroes: z.number().int().min(0).default(0),
      book_of_building: z.number().int().min(0).default(0),
      book_of_fighting: z.number().int().min(0).default(0),
      book_of_spells: z.number().int().min(0).default(0),
      book_of_heroes: z.number().int().min(0).default(0),
      book_of_everything: z.number().int().min(0).default(0),
      builder_potion: z.number().int().min(0).default(0),
      research_potion: z.number().int().min(0).default(0),
      pet_potion: z.number().int().min(0).default(0)
    })
    .default({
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
    }),
  leagueMedals: z.number().int().min(0).max(2500).default(0),
  estimatedCwlMedals: z.number().int().min(0).max(1000).default(280),
  hammerCooldowns: z.record(z.string(), z.string()).default({}),
  ores: z
    .object({
      shiny: z.number().int().min(0).default(0),
      glowy: z.number().int().min(0).default(0),
      starry: z.number().int().min(0).default(0)
    })
    .default({ shiny: 0, glowy: 0, starry: 0 }),
  levels: z
    .record(
      z.string(),
      z.object({
        entityId: z.string(),
        level: z.number().int().min(0),
        instances: z.array(z.number().int().min(0)).optional()
      })
    )
    .default({}),
  activeUpgrades: z.array(z.any()).default([]),
  importRawJson: z.string().optional()
});

const AddUpgradeSchema = z.object({
  entityId: z.string().min(1),
  slotType: z.enum(['builder', 'lab', 'pet_house']).optional(),
  fromLevel: z.number().int().min(0).optional(),
  toLevel: z.number().int().min(1).optional(),
  durationHours: z.number().positive().max(720).optional(),
  endsAt: z.string().datetime().optional(),
  helperAssigned: z.boolean().optional(),
  note: z.string().max(180).optional()
});

export function createApiRouter(store: EncryptedAccountStore, cipher: DbCipher): express.Router {
  const router = express.Router();

  // --- Autenticação opcional via APP_ACCESS_PASSWORD no .env ---
  const isAuthenticated = (req: Request): boolean => {
    if (!config.appAccessPassword) return true;
    const token = req.cookies?.[AUTH_COOKIE];
    if (typeof token !== 'string') return false;
    return cipher.verifyToken(token) === 'authorized';
  };

  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    if (isAuthenticated(req)) {
      next();
      return;
    }
    res.status(401).json({ error: 'Autenticação necessária.' });
  };

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      mode: 'localhost-server',
      version: getLocalFrontendVersion(),
      tlsEnabled: config.tlsEnabled,
      dbEncrypted: true,
      cocApiConfigured: Boolean(config.cocApiKey),
      authRequired: Boolean(config.appAccessPassword),
      githubPagesUrl: config.githubPagesUrl
    });
  });

  router.get('/auth/status', (req, res) => {
    res.json({
      authRequired: Boolean(config.appAccessPassword),
      authenticated: isAuthenticated(req)
    });
  });

  router.post('/auth/login', (req, res) => {
    if (!config.appAccessPassword) {
      res.json({ authenticated: true });
      return;
    }
    const password = String(req.body?.password ?? '');
    const a = Buffer.from(password);
    const b = Buffer.from(config.appAccessPassword);
    const match = a.length === b.length && timingSafeEqual(a, b);
    if (!match) {
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }
    const signed = cipher.signToken('authorized');
    res.cookie(AUTH_COOKIE, signed, {
      httpOnly: true,
      secure: config.tlsEnabled || config.trustProxy,
      sameSite: 'strict',
      maxAge: 7 * 24 * 3600 * 1000
    });
    res.json({ authenticated: true });
  });

  router.post('/auth/logout', (_req, res) => {
    res.clearCookie(AUTH_COOKIE);
    res.json({ ok: true });
  });

  // Protege todas as rotas abaixo se APP_ACCESS_PASSWORD estiver definida
  router.use(requireAuth);

  // --- Catálogo & Referência do Jogo ---
  router.get('/catalog', (_req, res) => {
    res.json({
      entities: COC_CATALOG,
      leagues: LEAGUES,
      heroLoadouts: HERO_LOADOUT_RECOMMENDATIONS,
      globalEquipmentQueue: GLOBAL_EQUIPMENT_UPGRADE_QUEUE
    });
  });

  // --- Visão Consolidada Multi-Conta ---
  router.get('/overview', (req, res) => {
    const days = Math.min(14, Math.max(1, parseInt(String(req.query.days ?? '7'), 10) || 7));
    const accounts = store.listAccounts();
    const scheduleBlocks = buildConsolidatedSchedule(accounts, days);
    const efficiency = accounts.map((a) => computeAccountEfficiency(a));
    res.json({
      accountsCount: accounts.length,
      scheduleBlocks,
      efficiency,
      accounts
    });
  });

  router.get('/schedule.ics', (req, res) => {
    const accountId = typeof req.query.accountId === 'string' ? req.query.accountId : undefined;
    const accounts = accountId
      ? [store.getAccount(accountId)].filter((a): a is ClashAccount => a !== null)
      : store.listAccounts();
    const blocks = buildConsolidatedSchedule(accounts, 14);
    const ics = generateScheduleIcs(blocks);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="clash-agenda.ics"');
    res.send(ics);
  });

  // --- Contas CRUD ---
  router.get('/accounts', (_req, res) => {
    res.json(store.listAccounts());
  });

  router.post('/accounts/seed-demo', (_req, res) => {
    const now = new Date();
    const demo1: ClashAccount = {
      id: `acc_${randomUUID().slice(0, 8)}`,
      name: 'Vila Principal (Coringa Aéreo CV19)',
      tag: '#2PP9Q0demo',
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
        book_of_everything: 0,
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
        guardian_shrine: { entityId: 'guardian_shrine', level: 6 },
        squad_barracks: { entityId: 'squad_barracks', level: 6 },
        spiky_tower: { entityId: 'spiky_tower', level: 1 },
        revenge_tower: { entityId: 'revenge_tower', level: 2 },
        super_wizard_tower: { entityId: 'super_wizard_tower', level: 2 },
        monolith: { entityId: 'monolith', level: 5 },
        scattershot: { entityId: 'scattershot', level: 7 },
        inferno_tower: { entityId: 'inferno_tower', level: 12 },
        x_bow: { entityId: 'x_bow', level: 12 },
        cannon: { entityId: 'cannon', level: 15 },
        archer_tower: { entityId: 'archer_tower', level: 16 },
        archer_queen: { entityId: 'archer_queen', level: 110 },
        grand_warden: { entityId: 'grand_warden', level: 85 },
        royal_champion: { entityId: 'royal_champion', level: 55 },
        barbarian_king: { entityId: 'barbarian_king', level: 105 },
        minion_prince: { entityId: 'minion_prince', level: 92 },
        dragon_duke: { entityId: 'dragon_duke', level: 24 },
        dragon: { entityId: 'dragon', level: 13 },
        balloon: { entityId: 'balloon', level: 13 },
        meteor_golem: { entityId: 'meteor_golem', level: 3 },
        totem_spell: { entityId: 'totem_spell', level: 2 },
        heroic_spell: { entityId: 'heroic_spell', level: 3 },
        rage_spell: { entityId: 'rage_spell', level: 7 },
        freeze_spell: { entityId: 'freeze_spell', level: 8 },
        spirit_fox: { entityId: 'spirit_fox', level: 10 },
        greedy_raven: { entityId: 'greedy_raven', level: 7 },
        phoenix: { entityId: 'phoenix', level: 10 },
        unicorn: { entityId: 'unicorn', level: 13 },
        eternal_tome: { entityId: 'eternal_tome', level: 18 },
        electro_boots: { entityId: 'electro_boots', level: 21 },
        action_figure: { entityId: 'action_figure', level: 18 },
        spiky_ball: { entityId: 'spiky_ball', level: 18 },
        fire_heart: { entityId: 'fire_heart', level: 16 },
        stun_blaster: { entityId: 'stun_blaster', level: 14 },
        dark_orb: { entityId: 'dark_orb', level: 15 },
        magic_mirror: { entityId: 'magic_mirror', level: 18 }
      },
      activeUpgrades: [
        {
          id: `up_${randomUUID().slice(0, 8)}`,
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
          id: `up_${randomUUID().slice(0, 8)}`,
          accountId: '',
          entityId: 'dragon_duke',
          slotType: 'builder',
          fromLevel: 24,
          toLevel: 25,
          startedAt: now.toISOString(),
          endsAt: new Date(now.getTime() + 30 * 3600_000).toISOString()
        },
        {
          id: `up_${randomUUID().slice(0, 8)}`,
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
          id: `up_${randomUUID().slice(0, 8)}`,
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
      id: `acc_${randomUUID().slice(0, 8)}`,
      name: 'Secundária (Normal Terrestre CV18)',
      tag: '#9Q8L2demo',
      townHall: 18,
      buildersCount: 6,
      goldPassDiscount: 10,
      leagueId: 'dragon',
      style: 'normal',
      armyFocus: 'ground',
      priorityWeights: getDefaultWeights('normal'),
      helpers: { buildersApprentice: 3, labAssistant: 4, alchemist: 3, prospectorActive: false },
      cwl: {
        enabled: true,
        startDayOfMonth: 1,
        endDayOfMonth: 8,
        regularWarDays: [2, 5],
        warsPerWeek: 2,
        estimatedWinRate: 0.6
      },
      schedule: demo1.schedule,
      magicItems: {
        hammer_of_building: 0,
        hammer_of_fighting: 1,
        hammer_of_spells: 1,
        hammer_of_heroes: 0,
        book_of_building: 1,
        book_of_fighting: 0,
        book_of_spells: 0,
        book_of_heroes: 1,
        book_of_everything: 1,
        builder_potion: 2,
        research_potion: 1,
        pet_potion: 1
      },
      leagueMedals: 420,
      estimatedCwlMedals: 260,
      hammerCooldowns: {},
      ores: { shiny: 1800, glowy: 190, starry: 15 },
      levels: {
        clan_castle: { entityId: 'clan_castle', level: 11 },
        laboratory: { entityId: 'laboratory', level: 13 },
        eagle_artillery: { entityId: 'eagle_artillery', level: 5 },
        inferno_tower: { entityId: 'inferno_tower', level: 8 },
        x_bow: { entityId: 'x_bow', level: 9 },
        archer_queen: { entityId: 'archer_queen', level: 84 },
        barbarian_king: { entityId: 'barbarian_king', level: 80 },
        grand_warden: { entityId: 'grand_warden', level: 58 },
        royal_champion: { entityId: 'royal_champion', level: 34 },
        root_rider: { entityId: 'root_rider', level: 1 },
        valkyrie: { entityId: 'valkyrie', level: 9 },
        healer: { entityId: 'healer', level: 7 },
        overgrowth_spell: { entityId: 'overgrowth_spell', level: 2 },
        phoenix: { entityId: 'phoenix', level: 5 },
        diggy: { entityId: 'diggy', level: 6 },
        eternal_tome: { entityId: 'eternal_tome', level: 15 },
        healing_tome: { entityId: 'healing_tome', level: 12 },
        spiky_ball: { entityId: 'spiky_ball', level: 12 },
        earthquake_boots: { entityId: 'earthquake_boots', level: 12 },
        electro_boots: { entityId: 'electro_boots', level: 12 }
      },
      activeUpgrades: [
        {
          id: `up_${randomUUID().slice(0, 8)}`,
          accountId: '',
          entityId: 'eagle_artillery',
          slotType: 'builder',
          fromLevel: 5,
          toLevel: 6,
          startedAt: now.toISOString(),
          endsAt: new Date(now.getTime() + 18 * 3600_000).toISOString()
        },
        {
          id: `up_${randomUUID().slice(0, 8)}`,
          accountId: '',
          entityId: 'root_rider',
          slotType: 'lab',
          fromLevel: 1,
          toLevel: 2,
          startedAt: now.toISOString(),
          endsAt: new Date(now.getTime() + 36 * 3600_000).toISOString()
        }
      ],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    demo2.activeUpgrades.forEach((u) => (u.accountId = demo2.id));

    store.saveAccount(demo1);
    store.saveAccount(demo2);
    store.logAudit('seed_demo', { ids: [demo1.id, demo2.id] });
    res.status(201).json([demo1, demo2]);
  });

  router.post('/accounts', (req, res) => {
    const parsed = CreateAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados inválidos.', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    let account: ClashAccount = {
      id: `acc_${randomUUID().slice(0, 8)}`,
      name: d.name,
      tag: d.tag,
      townHall: d.townHall,
      buildersCount: d.buildersCount,
      goldPassDiscount: d.goldPassDiscount,
      leagueId: d.leagueId,
      style: d.style,
      armyFocus: d.armyFocus,
      priorityWeights: d.priorityWeights ?? getDefaultWeights(d.style),
      entityPriorityOverrides: d.entityPriorityOverrides ?? {},
      helpers: d.helpers,
      cwl: d.cwl,
      schedule: d.schedule,
      magicItems: d.magicItems,
      leagueMedals: d.leagueMedals,
      estimatedCwlMedals: d.estimatedCwlMedals,
      hammerCooldowns: d.hammerCooldowns,
      ores: d.ores,
      levels: d.levels,
      activeUpgrades: [],
      createdAt: now,
      updatedAt: now
    };

    if (d.importRawJson && d.importRawJson.trim().length > 2) {
      try {
        const preview = parseGameJsonAndDiff(d.importRawJson, account);
        account = applyGameJsonPreviewToAccount(account, preview);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Erro ao processar JSON oficial do jogo.'
        });
        return;
      }
    }

    const saved = store.saveAccount(account);
    store.logAudit('create_account', { id: saved.id, name: saved.name });
    res.status(201).json(saved);
  });

  router.get('/accounts/:id', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    res.json(acc);
  });

  router.patch('/accounts/:id', (req, res) => {
    const existing = store.getAccount(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    const patch = req.body as Partial<ClashAccount>;
    const updated: ClashAccount = {
      ...existing,
      ...patch,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString()
    };
    const saved = store.saveAccount(updated);
    res.json(saved);
  });

  router.delete('/accounts/:id', (req, res) => {
    const ok = store.deleteAccount(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    store.logAudit('delete_account', { id: req.params.id });
    res.json({ ok: true });
  });

  // --- Insights & Algoritmos da Conta ---
  router.get('/accounts/:id/insights', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }

    res.json({
      account: acc,
      efficiency: computeAccountEfficiency(acc),
      scheduleBlocks: buildConsolidatedSchedule([acc], 7),
      priorities: {
        builders: computePriorities(acc, { slotFilter: 'builder', limit: 30 }),
        lab: computePriorities(acc, { slotFilter: 'lab', limit: 30 }),
        pets: computePriorities(acc, { slotFilter: 'pet_house', limit: 15 })
      },
      magicItems: computeMagicItemRecommendations(acc),
      leagueMedalsPlan: computeLeagueMedalsPlan(acc),
      ores: computeOreBottleneckReport(acc),
      heroLoadouts: HERO_LOADOUT_RECOMMENDATIONS
    });
  });

  // --- Edição Rápida de Níveis ---
  router.patch('/accounts/:id/levels', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    const updates = req.body?.levels as Record<string, number> | undefined;
    if (!updates || typeof updates !== 'object') {
      res.status(400).json({ error: 'Envie { levels: { entityId: level } }.' });
      return;
    }

    const levels = { ...acc.levels };
    for (const [entityId, level] of Object.entries(updates)) {
      if (!CATALOG_BY_ID[entityId]) continue;
      const cleanLevel = Math.max(0, Math.min(120, Math.floor(Number(level))));
      levels[entityId] = {
        ...(levels[entityId] ?? { entityId }),
        entityId,
        level: cleanLevel
      };
    }

    const saved = store.saveAccount({ ...acc, levels });
    res.json(saved);
  });

  // --- Timers / Upgrades Ativos ---
  router.post('/accounts/:id/upgrades', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    const parsed = AddUpgradeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Upgrade inválido.', details: parsed.error.flatten() });
      return;
    }

    const data = parsed.data;
    const entity = CATALOG_BY_ID[data.entityId];
    if (!entity || entity.slotType === 'ores') {
      res.status(400).json({ error: 'Entidade inválida ou não utiliza timer (equipamentos usam minérios).' });
      return;
    }

    const currentLevel = data.fromLevel ?? acc.levels[entity.id]?.level ?? 0;
    const toLevel = data.toLevel ?? currentLevel + 1;
    const durationHours =
      data.durationHours ?? estimateUpgradeHours(entity, toLevel, acc.goldPassDiscount);
    const now = new Date();
    const endsAt = data.endsAt ?? new Date(now.getTime() + durationHours * 3600_000).toISOString();

    const newUpgrade: ActiveUpgrade = {
      id: `up_${randomUUID().slice(0, 8)}`,
      accountId: acc.id,
      entityId: entity.id,
      slotType: data.slotType ?? entity.slotType,
      fromLevel: currentLevel,
      toLevel,
      startedAt: now.toISOString(),
      endsAt,
      helperAssigned: Boolean(data.helperAssigned),
      note: data.note
    };

    const saved = store.saveAccount({
      ...acc,
      activeUpgrades: [...acc.activeUpgrades, newUpgrade]
    });
    res.status(201).json({ upgrade: newUpgrade, account: saved });
  });

  router.patch('/accounts/:id/upgrades/:upgradeId', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    const idx = acc.activeUpgrades.findIndex((u) => u.id === req.params.upgradeId);
    if (idx < 0) {
      res.status(404).json({ error: 'Timer não encontrado.' });
      return;
    }

    const patch = req.body as Partial<ActiveUpgrade>;
    const updatedList = [...acc.activeUpgrades];
    // Se marcar helperAssigned = true, desmarca outros do mesmo slotType (só existe 1 Aprendiz e 1 Assistente)
    if (patch.helperAssigned) {
      const slot = updatedList[idx].slotType;
      for (let i = 0; i < updatedList.length; i++) {
        if (updatedList[i].slotType === slot) {
          updatedList[i] = { ...updatedList[i], helperAssigned: false };
        }
      }
    }
    updatedList[idx] = { ...updatedList[idx], ...patch, id: updatedList[idx].id };
    const saved = store.saveAccount({ ...acc, activeUpgrades: updatedList });
    res.json(saved);
  });

  router.post('/accounts/:id/upgrades/:upgradeId/complete', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    const target = acc.activeUpgrades.find((u) => u.id === req.params.upgradeId);
    if (!target) {
      res.status(404).json({ error: 'Timer não encontrado.' });
      return;
    }

    const levels = {
      ...acc.levels,
      [target.entityId]: {
        ...(acc.levels[target.entityId] ?? { entityId: target.entityId }),
        entityId: target.entityId,
        level: Math.max(acc.levels[target.entityId]?.level ?? 0, target.toLevel)
      }
    };

    const saved = store.saveAccount({
      ...acc,
      levels,
      activeUpgrades: acc.activeUpgrades.filter((u) => u.id !== target.id)
    });
    res.json(saved);
  });

  router.delete('/accounts/:id/upgrades/:upgradeId', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    const saved = store.saveAccount({
      ...acc,
      activeUpgrades: acc.activeUpgrades.filter((u) => u.id !== req.params.upgradeId)
    });
    res.json(saved);
  });

  // --- Melhoria Instantânea com Martelo ou Livro + Aplicação de Poção ---
  router.post('/accounts/:id/magic-upgrade', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    try {
      const updated = applyMagicItemUpgrade(acc, {
        entityId: String(req.body?.entityId ?? ''),
        itemType: req.body?.itemType,
        upgradeId: req.body?.upgradeId,
        targetLevel: typeof req.body?.targetLevel === 'number' ? req.body.targetLevel : undefined,
        consumeFromInventory: req.body?.consumeFromInventory !== false
      });
      const saved = store.saveAccount(updated);
      res.json(saved);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao aplicar item mágico.' });
    }
  });

  router.post('/accounts/:id/magic-potion', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    try {
      const updated = applyMagicPotionToAccount(acc, req.body?.potionType);
      const saved = store.saveAccount(updated);
      res.json(saved);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao aplicar poção.' });
    }
  });

  // --- Importação de JSON Oficial do Jogo + Visual Diff (Cadastro e Perfil) ---
  router.post('/import-json/preview', (req, res) => {
    try {
      const rawJson = req.body?.rawJson;
      if (!rawJson) {
        res.status(400).json({ error: 'Cole o JSON oficial exportado do Clash of Clans.' });
        return;
      }
      const preview = parseGameJsonAndDiff(rawJson);
      res.json(preview);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao analisar JSON.' });
    }
  });

  router.post('/accounts/:id/import-json/preview', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    try {
      const preview = parseGameJsonAndDiff(req.body?.rawJson, acc);
      res.json(preview);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao analisar JSON.' });
    }
  });

  router.post('/accounts/:id/import-json/apply', (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    try {
      const preview = parseGameJsonAndDiff(req.body?.rawJson, acc);
      const updated = applyGameJsonPreviewToAccount(acc, preview);
      const saved = store.saveAccount(updated);
      store.logAudit('import_game_json', { accountId: acc.id, changes: preview.changes.length });
      res.json({ account: saved, preview });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao aplicar JSON.' });
    }
  });

  // --- Sincronização via API Oficial do Clash of Clans (somente Backend) ---
  router.post('/accounts/:id/sync-coc-api', async (req, res) => {
    const acc = store.getAccount(req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    try {
      const result = await syncAccountWithCocApi(acc);
      const saved = store.saveAccount(result.updatedAccount);
      res.json({
        account: saved,
        syncedFields: result.syncedFields,
        playerName: result.playerName
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha na API do CoC.' });
    }
  });

  // --- Auto-Update do Servidor Desktop Localhost via GitHub Pages / OTA ---
  router.get('/update/check', async (req, res) => {
    const pagesUrl = typeof req.query.pagesUrl === 'string' ? req.query.pagesUrl : undefined;
    const result = await checkLocalhostUpdate(pagesUrl);
    res.json(result);
  });

  router.post('/update/apply', async (req, res) => {
    try {
      const pagesUrl = typeof req.body?.pagesUrl === 'string' ? req.body.pagesUrl : undefined;
      const result = await applyLocalhostFrontendUpdate(pagesUrl);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao aplicar atualização no servidor.'
      });
    }
  });

  return router;
}
