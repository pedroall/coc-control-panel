import { CATALOG_BY_COC_DATA_ID, CATALOG_BY_ID } from '../data/cocCatalog.js';
import type {
  ActiveUpgrade,
  ClashAccount,
  GameJsonDiffEntry,
  GameJsonImportPreview,
  HelperLevels,
  UpgradeSlotType
} from '../types.js';

interface RawCocExportEntry {
  data?: number;
  dataId?: number;
  lvl?: number;
  level?: number;
  cnt?: number;
  timer?: number;
}

interface RawCocExportJson {
  tag?: string;
  timestamp?: number;
  buildings?: RawCocExportEntry[];
  traps?: RawCocExportEntry[];
  heroes?: RawCocExportEntry[];
  units?: RawCocExportEntry[];
  spells?: RawCocExportEntry[];
  siege_machines?: RawCocExportEntry[];
  pets?: RawCocExportEntry[];
  equipment?: RawCocExportEntry[];
  hero_equipment?: RawCocExportEntry[];
  helpers?: RawCocExportEntry[];
  // Alternativa de formato simplificado / backup próprio do portal
  townHall?: number;
  levels?: Record<string, { level: number } | number>;
}

const TOWN_HALL_DATA_ID = 1000001;
const HELPER_IDS = {
  buildersApprentice: 93000000,
  labAssistant: 93000001,
  alchemist: 93000002,
  prospector: 93000003
} as const;

/**
 * Analisa o JSON oficial exportado dentro do Clash of Clans (Configurações -> Mais Configurações -> Exportar)
 * com 100% dos IDs oficiais (buildings, traps, heroes, units, spells, siege_machines, pets, equipment, helpers)
 * e gera um Diff visual detalhado comparando com o estado atual da conta.
 */
export function parseGameJsonAndDiff(
  rawJsonInput: string | Record<string, unknown>,
  existingAccount?: Partial<ClashAccount>
): GameJsonImportPreview {
  let parsed: RawCocExportJson;
  if (typeof rawJsonInput === 'string') {
    try {
      parsed = JSON.parse(rawJsonInput) as RawCocExportJson;
    } catch {
      throw new Error('JSON inválido. Copie o JSON completo exportado nas configurações do Clash of Clans.');
    }
  } else {
    parsed = rawJsonInput as RawCocExportJson;
  }

  const detectedTag = typeof parsed.tag === 'string' ? parsed.tag.trim().toUpperCase() : undefined;
  let detectedTownHall = typeof parsed.townHall === 'number' ? parsed.townHall : undefined;
  const detectedHelpers: Partial<HelperLevels> = {};

  const detectedLevels: Record<string, number> = {};
  const detectedTimers: GameJsonImportPreview['detectedTimers'] = [];
  const unmatchedDataIds = new Set<number>();

  // 0. Helpers oficiais (93000000–93000003)
  if (Array.isArray(parsed.helpers)) {
    for (const h of parsed.helpers) {
      const id = typeof h.data === 'number' ? h.data : h.dataId;
      const lvl = typeof h.lvl === 'number' ? h.lvl : h.level;
      if (typeof id !== 'number' || typeof lvl !== 'number') continue;
      if (id === HELPER_IDS.buildersApprentice) detectedHelpers.buildersApprentice = lvl;
      else if (id === HELPER_IDS.labAssistant) detectedHelpers.labAssistant = lvl;
      else if (id === HELPER_IDS.alchemist) detectedHelpers.alchemist = lvl;
      else if (id === HELPER_IDS.prospector) detectedHelpers.prospectorActive = lvl > 0;
    }
  }

  // 1. Formato oficial da Supercell (arrays com { data, lvl, cnt?, timer? })
  // Nota: NÃO incluímos buildings2/traps2/heroes2/units2 (Base do Construtor) para não sobrescrever a Vila Principal!
  const allArrays: RawCocExportEntry[] = [
    ...(parsed.buildings ?? []),
    ...(parsed.traps ?? []),
    ...(parsed.heroes ?? []),
    ...(parsed.units ?? []),
    ...(parsed.spells ?? []),
    ...(parsed.siege_machines ?? []),
    ...(parsed.pets ?? []),
    ...(parsed.equipment ?? []),
    ...(parsed.hero_equipment ?? [])
  ];

  for (const entry of allArrays) {
    const dataId = typeof entry?.data === 'number' ? entry.data : entry?.dataId;
    const lvl = typeof entry?.lvl === 'number' ? entry.lvl : entry?.level;
    if (typeof dataId !== 'number' || typeof lvl !== 'number') continue;

    if (dataId === TOWN_HALL_DATA_ID) {
      detectedTownHall = lvl;
      continue;
    }

    const catalogItem = CATALOG_BY_COC_DATA_ID[dataId];
    if (!catalogItem) {
      unmatchedDataIds.add(dataId);
      continue;
    }

    // Para construções múltiplas, guardamos o menor nível ativo como prioridade; para equipamentos/heróis/tropas únicos é exato
    if (detectedLevels[catalogItem.id] === undefined) {
      detectedLevels[catalogItem.id] = lvl;
    } else if (catalogItem.category === 'equipment' || catalogItem.category === 'hero' || catalogItem.category === 'pet') {
      detectedLevels[catalogItem.id] = Math.max(detectedLevels[catalogItem.id], lvl);
    } else {
      detectedLevels[catalogItem.id] = Math.min(detectedLevels[catalogItem.id], lvl);
    }

    if (typeof entry.timer === 'number' && entry.timer > 0 && catalogItem.slotType !== 'ores') {
      // Se o JSON agrupar múltiplos upgrades idênticos simultâneos com `cnt > 1`, cria um timer para cada construtor!
      const repeatCount = typeof entry.cnt === 'number' && entry.cnt > 1 ? Math.min(entry.cnt, 6) : 1;
      for (let c = 0; c < repeatCount; c++) {
        detectedTimers.push({
          entityId: catalogItem.id,
          namePt: catalogItem.namePt,
          slotType: catalogItem.slotType as UpgradeSlotType,
          fromLevel: lvl,
          toLevel: lvl + 1,
          remainingSeconds: entry.timer
        });
      }
    }
  }

  // 2. Formato direto por entityId (backup / reimportação)
  if (parsed.levels && typeof parsed.levels === 'object') {
    for (const [id, val] of Object.entries(parsed.levels)) {
      if (!CATALOG_BY_ID[id]) continue;
      const lvl = typeof val === 'number' ? val : val?.level;
      if (typeof lvl === 'number' && lvl >= 0) {
        detectedLevels[id] = lvl;
      }
    }
  }

  // 3. Gera Diff comparando com existingAccount
  const prevLevels = existingAccount?.levels ?? {};
  const changes: GameJsonDiffEntry[] = [];

  for (const [entityId, newLevel] of Object.entries(detectedLevels)) {
    const entity = CATALOG_BY_ID[entityId];
    if (!entity) continue;
    const prevLevel = prevLevels[entityId]?.level ?? 0;

    if (prevLevel !== newLevel) {
      changes.push({
        entityId,
        namePt: entity.namePt,
        category: entity.category,
        previousLevel: prevLevel,
        newLevel,
        changeType: prevLevel === 0 ? 'new' : newLevel > prevLevel ? 'upgraded' : 'adjusted'
      });
    }
  }

  const order = { upgraded: 0, new: 1, adjusted: 2, timer_detected: 3 };
  changes.sort((a, b) => order[a.changeType] - order[b.changeType] || a.namePt.localeCompare(b.namePt));

  const upgradedCount = changes.filter((c) => c.changeType === 'upgraded').length;
  const newCount = changes.filter((c) => c.changeType === 'new').length;
  const equipCount = changes.filter((c) => c.category === 'equipment').length;
  const timerCount = detectedTimers.length;

  const summaryPt =
    changes.length === 0 && timerCount === 0 && Object.keys(detectedHelpers).length === 0
      ? 'Nenhuma diferença detectada em relação aos dados atuais da conta.'
      : `Detectado: ${upgradedCount} melhoria(s) concluída(s), ${newCount} item(ns) novo(s) (${equipCount} equipamento(s)) e ${timerCount} timer(s) ativo(s).`;

  return {
    detectedTag,
    detectedTownHall,
    detectedHelpers: Object.keys(detectedHelpers).length > 0 ? detectedHelpers : undefined,
    changes,
    detectedTimers,
    unmatchedDataIds: [...unmatchedDataIds],
    summaryPt
  };
}

/** Aplica um preview confirmado sobre os níveis, ajudantes e timers ativos da conta */
export function applyGameJsonPreviewToAccount(
  account: ClashAccount,
  preview: GameJsonImportPreview,
  now: Date = new Date()
): ClashAccount {
  const updatedLevels = { ...account.levels };
  for (const ch of preview.changes) {
    updatedLevels[ch.entityId] = {
      ...(updatedLevels[ch.entityId] ?? { entityId: ch.entityId }),
      entityId: ch.entityId,
      level: ch.newLevel
    };
  }

  const updatedTimers: ActiveUpgrade[] = [...account.activeUpgrades];
  const matchedExistingIndices = new Set<number>();

  for (let i = 0; i < preview.detectedTimers.length; i++) {
    const t = preview.detectedTimers[i];
    const endsAtIso = new Date(now.getTime() + t.remainingSeconds * 1000).toISOString();

    const existingIdx = account.activeUpgrades.findIndex(
      (u, idx) =>
        !matchedExistingIndices.has(idx) &&
        u.entityId === t.entityId &&
        u.toLevel === t.toLevel
    );

    if (existingIdx >= 0) {
      matchedExistingIndices.add(existingIdx);
      updatedTimers[existingIdx] = {
        ...updatedTimers[existingIdx],
        endsAt: endsAtIso
      };
    } else {
      updatedTimers.push({
        id: `imp_${t.entityId}_${Date.now()}_${i}_${Math.floor(Math.random() * 10000)}`,
        accountId: account.id,
        entityId: t.entityId,
        slotType: t.slotType,
        fromLevel: t.fromLevel,
        toLevel: t.toLevel,
        startedAt: now.toISOString(),
        endsAt: endsAtIso,
        note: 'Importado via JSON oficial do jogo'
      });
    }
  }

  const updatedHelpers: HelperLevels = {
    ...account.helpers,
    ...(preview.detectedHelpers ?? {})
  };

  return {
    ...account,
    tag: preview.detectedTag ?? account.tag,
    townHall: preview.detectedTownHall ?? account.townHall,
    helpers: updatedHelpers,
    levels: updatedLevels,
    activeUpgrades: updatedTimers,
    lastJsonImportAt: now.toISOString(),
    updatedAt: now.toISOString()
  };
}
