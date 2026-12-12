import {
  COC_CATALOG,
  estimateUpgradeCost,
  estimateUpgradeHours,
  getMaxLevelForTh,
  MAX_TOWN_HALL
} from '../data/cocCatalog.js';
import type {
  ClashAccount,
  EntityCategory,
  PlayWindow,
  PriorityRecommendation,
  PriorityWeights,
  UpgradeSlotType
} from '../types.js';

export function getDefaultWeights(style: 'normal' | 'coringa'): PriorityWeights {
  if (style === 'coringa') {
    return {
      offense: 10,
      heroes: 10,
      coreDefenses: 7,
      lightDefenses: 2,
      resources: 8,
      shortUpgrades: 6
    };
  }
  return {
    offense: 10,
    heroes: 9,
    coreDefenses: 9,
    lightDefenses: 6,
    resources: 7,
    shortUpgrades: 5
  };
}

/** Verifica se a data atual cai dentro da janela de CWL configurada pelo usuário */
export function isDateInCwl(account: ClashAccount, now: Date = new Date()): boolean {
  if (!account.cwl?.enabled) return false;
  const dom = now.getDate();
  return dom >= account.cwl.startDayOfMonth && dom <= account.cwl.endDayOfMonth;
}

/** Retorna a duração ajustada considerando Aprendiz de Construtor / Assistente de Lab se aplicável */
export function getHelperAdjustedHours(
  rawHours: number,
  slotType: UpgradeSlotType,
  account: ClashAccount,
  helperAssigned = false
): number {
  if (!helperAssigned) return rawHours;
  const helperLevel =
    slotType === 'builder'
      ? account.helpers.buildersApprentice
      : slotType === 'lab'
        ? account.helpers.labAssistant
        : 0;
  if (helperLevel <= 0) return rawHours;
  // Cada nível economiza 1h por dia (ciclo de 23h reais + 1h de trabalho acelerado)
  const effectiveSpeed = 1 + helperLevel / 24;
  return Math.max(0.5, Math.round((rawHours / effectiveSpeed) * 4) / 4);
}

/** Verifica se um upgrade iniciado agora terminaria bem próximo (<= 2h antes ou dentro) de uma janela livre do jogador */
export function checkFitsPlayWindow(
  durationHours: number,
  schedule: PlayWindow[],
  now: Date = new Date()
): { fits: boolean; label?: string } {
  if (!schedule || schedule.length === 0) return { fits: false };
  const finishTime = new Date(now.getTime() + durationHours * 3600_000);
  const finishDow = finishTime.getDay();
  const finishMins = finishTime.getHours() * 60 + finishTime.getMinutes();

  for (const w of schedule) {
    if (w.dayOfWeek !== finishDow) continue;
    const [sh, sm] = w.startTime.split(':').map(Number);
    const [eh, em] = w.endTime.split(':').map(Number);
    const startMins = sh * 60 + sm;
    const endMins = eh * 60 + em;
    // Ideal se termina até 90 min antes da janela começar ou dentro da janela
    if (finishMins >= startMins - 90 && finishMins <= endMins) {
      return {
        fits: true,
        label: `${w.label ?? 'Bloco'} (${w.startTime}–${w.endTime})`
      };
    }
  }
  return { fits: false };
}

function getCategoryWeight(category: EntityCategory, weights: PriorityWeights): number {
  switch (category) {
    case 'building_offense':
      return weights.offense;
    case 'hero':
      return weights.heroes;
    case 'defense_core':
      return weights.coreDefenses;
    case 'defense_standard':
    case 'trap':
      return weights.lightDefenses;
    case 'building_resource':
      return weights.resources;
    default:
      return weights.offense;
  }
}

/**
 * Identifica construções que são pré-requisito obrigatório para subir de Centro de Vila
 * (ex: fusões obrigatórias de defesas no CV16/17/18/19 e depósitos para comportar o custo do próximo CV).
 * Em contas Coringa, ficam abaixo de Exército/Heróis e acima das Defesas Core mais fortes.
 */
export function getTownHallUpgradeRequirement(
  entityId: string,
  townHall: number,
  currentLevel: number,
  maxForTh: number
): { reasonPt: string } | null {
  if (townHall >= MAX_TOWN_HALL || currentLevel >= maxForTh) return null;

  switch (entityId) {
    case 'cannon':
      if (townHall >= 14 && townHall <= 17 && currentLevel < Math.min(21, maxForTh)) {
        return {
          reasonPt: 'Obrigatório p/ subir de CV (fusão Canhão Ricochete / Multi-Engrenagem)'
        };
      }
      return null;
    case 'archer_tower':
      if (townHall >= 14 && townHall <= 17 && currentLevel < Math.min(21, maxForTh)) {
        return {
          reasonPt: 'Obrigatório p/ subir de CV (fusão Torre Multi-Arqueira / Multi-Engrenagem)'
        };
      }
      return null;
    case 'eagle_artillery':
      if (townHall >= 15 && townHall <= 16 && currentLevel < Math.min(7, maxForTh)) {
        return {
          reasonPt: 'Obrigatório p/ subir ao CV17 (fusão da Artilharia Águia no CV)'
        };
      }
      return null;
    case 'wizard_tower':
      if (townHall >= 16 && townHall <= 18 && currentLevel < Math.min(17, maxForTh)) {
        return {
          reasonPt: 'Obrigatório p/ subir ao CV18 (fusão na Torre do Super Mago)'
        };
      }
      return null;
    case 'scattershot':
      if (townHall >= 17 && townHall <= 18) {
        return {
          reasonPt: 'Obrigatório p/ subir ao CV19 (fusão na Torre de Fogos)'
        };
      }
      return null;
    case 'multi_archer_tower':
      if (townHall === 18) {
        return {
          reasonPt: 'Obrigatório p/ subir ao CV19 (fusão na Torre de Fogos)'
        };
      }
      return null;
    case 'gold_storage':
    case 'elixir_storage':
      return {
        reasonPt: 'Obrigatório p/ subir de CV (capacidade de recursos para o próximo CV)'
      };
    default:
      return null;
  }
}

export interface PriorityOptions {
  slotFilter?: UpgradeSlotType;
  categoryFilter?: EntityCategory[];
  now?: Date;
  limit?: number;
}

/**
 * Gera a lista ordenada de prioridades de melhoria/pesquisa/pets para uma conta,
 * combinando: Estilo (Normal vs Coringa), Foco de Exército (Mixed/Flying/Ground),
 * Pesos customizados (Sliders), Trava de Heróis na CWL e Encaixe na Agenda (Anti-Idle).
 */
export function computePriorities(
  account: ClashAccount,
  options: PriorityOptions = {}
): PriorityRecommendation[] {
  const now = options.now ?? new Date();
  const inCwl = isDateInCwl(account, now);
  const activeEntityIds = new Set(account.activeUpgrades.map((u) => u.entityId));
  const weights = account.priorityWeights ?? getDefaultWeights(account.style);

  const recommendations: PriorityRecommendation[] = [];

  for (const entity of COC_CATALOG) {
    if (entity.slotType === 'ores') continue; // Equipamentos têm fila própria com minérios
    if (options.slotFilter && entity.slotType !== options.slotFilter) continue;
    if (options.categoryFilter && !options.categoryFilter.includes(entity.category)) continue;

    const maxForTh = getMaxLevelForTh(entity, account.townHall);
    if (maxForTh <= 0) continue;

    const currentProgress = account.levels[entity.id];
    const currentLevel = currentProgress?.level ?? 0;
    if (currentLevel >= maxForTh) continue;

    const nextLevel = currentLevel + 1;
    const durationHours = estimateUpgradeHours(entity, nextLevel, account.goldPassDiscount);
    const cost = estimateUpgradeCost(entity, nextLevel, account.goldPassDiscount);

    const reasons: string[] = [];

    // 1. Base pelo estilo da conta (Normal vs Coringa)
    const styleBase = entity.stylePriority[account.style];
    // 2. Afinidade com estilo de ataque (Mixed / Flying / Ground)
    const armyBase = entity.armyAffinity[account.armyFocus];
    // 3. Peso dos sliders do usuário
    const sliderWeight = getCategoryWeight(entity.category, weights);

    let score = styleBase * 5.2 + armyBase * 3.8 + sliderWeight * 3.2;
    let thUpgradePrereq = false;

    if (account.style === 'coringa') {
      const thReq = getTownHallUpgradeRequirement(
        entity.id,
        account.townHall,
        currentLevel,
        maxForTh
      );
      if (entity.category === 'hero' || entity.category === 'building_offense') {
        score += 14;
        reasons.push('Prioridade Coringa (Ofensiva/Heróis)');
      } else if (thReq) {
        thUpgradePrereq = true;
        reasons.unshift(thReq.reasonPt);
      } else if (entity.category === 'defense_standard' || entity.category === 'trap') {
        score -= 18;
        reasons.push('Defesa leve adiada no modo Coringa');
      }
    } else if (entity.category === 'defense_core') {
      score += 6;
      reasons.push('Defesa principal do CV');
    }

    if (entity.slotType === 'lab' || entity.slotType === 'pet_house') {
      if (armyBase >= 9) {
        score += 12;
        const focusLabel =
          account.armyFocus === 'flying'
            ? 'Aéreo'
            : account.armyFocus === 'ground'
              ? 'Terrestre'
              : 'Misto';
        reasons.push(`Meta forte para exército ${focusLabel}`);
      } else if (armyBase <= 3) {
        score -= 15;
      }
    }

    // Penalização se já está em andamento (exceto construções múltiplas que podem ter outro construtor)
    const maxCount = entity.maxCountByTh?.[account.townHall] ?? 1;
    if (activeEntityIds.has(entity.id) && maxCount <= 1) {
      score -= 40;
      reasons.push('Já está em melhoria agora');
    }

    // Bônus para itens muito atrasados em relação ao CV (evita gargalo extremo)
    const lagRatio = (maxForTh - currentLevel) / maxForTh;
    score += lagRatio * 10;

    // Bônus de encaixe na agenda (Anti-Idle)
    const fit = checkFitsPlayWindow(durationHours, account.schedule, now);
    if (fit.fits) {
      score += (weights.shortUpgrades / 10) * 14;
      reasons.push(`Encaixa no seu horário: ${fit.label}`);
    }

    // Bônus para upgrades curtos se o usuário preferir encaixe rápido
    if (durationHours <= 24 && weights.shortUpgrades >= 7) {
      score += 5;
    }

    // Em contas Coringa, ancora pré-requisitos de CV estritamente entre Exército/Heróis (128+)
    // e as Defesas Core mais fortes (~108–117)
    if (thUpgradePrereq) {
      const activePenalty = activeEntityIds.has(entity.id) && maxCount <= 1 ? -40 : 0;
      const fitBonus = fit.fits ? 1.5 : 0;
      const isMergeDefense = entity.category !== 'building_resource';
      // Fusões obrigatórias ficam ligeiramente acima dos depósitos (ambos entre 120 e 125.5)
      score = (isMergeDefense ? 121.5 : 120) + lagRatio * 2.5 + fitBonus + activePenalty;
    }

    // Regra de CWL: bloqueia / penaliza heróis durante CWL (mas sinaliza uso de Livro de Heróis)
    let cwlBlocked = false;
    if (inCwl && entity.category === 'hero') {
      cwlBlocked = true;
      score -= 60;
      reasons.unshift('CWL ativa: evite colocar Herói para dormir (use Livro/Martelo se disponível)');
    }

    // Sobrescrita manual individual (0 = Adiar, 1..10 = prioridade definida pelo usuário)
    const manualRaw = account.entityPriorityOverrides?.[entity.id];
    const manualPriority =
      typeof manualRaw === 'number' && Number.isFinite(manualRaw)
        ? Math.max(0, Math.min(10, Math.round(manualRaw)))
        : undefined;

    if (manualPriority !== undefined) {
      if (manualPriority === 0) {
        score = Math.max(1, Math.round(score * 0.15 * 10) / 10);
        reasons.unshift('Prioridade manual: Adiar (0/10)');
      } else {
        const tieBreaker =
          lagRatio * 4 +
          (fit.fits ? 3 : 0) +
          (activeEntityIds.has(entity.id) && maxCount <= 1 ? -12 : 0) +
          (cwlBlocked ? -40 : 0);
        score = manualPriority * 18 + tieBreaker;
        reasons.unshift(`Prioridade manual: ${manualPriority}/10`);
      }
    }

    if (entity.tipPt && reasons.length < 3) {
      reasons.push(entity.tipPt);
    }

    recommendations.push({
      entityId: entity.id,
      namePt: entity.namePt,
      category: entity.category,
      slotType: entity.slotType,
      currentLevel,
      nextLevel,
      maxLevelForTh: maxForTh,
      durationHours,
      cost,
      resource: entity.resource,
      score: Math.round(score * 10) / 10,
      reasons,
      cwlBlocked,
      fitsNextWindow: fit.fits,
      fitsWindowLabel: fit.label,
      manualPriority,
      thUpgradePrereq: thUpgradePrereq || undefined
    });
  }

  recommendations.sort((a, b) => b.score - a.score);
  return options.limit ? recommendations.slice(0, options.limit) : recommendations;
}
