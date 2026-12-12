import type {
  GlobalEquipmentQueueItem,
  HeroLoadoutRecommendation,
  OreInventory
} from '../types.js';

/**
 * 2 Setups (Loadouts) ideais por Herói — todos os 6 Heróis atualizados para o meta 2026 (CV9 a CV19).
 */
export const HERO_LOADOUT_RECOMMENDATIONS: HeroLoadoutRecommendation[] = [
  {
    heroId: 'barbarian_king',
    heroNamePt: 'Rei Bárbaro',
    loadouts: [
      {
        id: 'bk_spiky_eq',
        titlePt: 'Setup #1 — Explosão de Núcleo (Meta Geral)',
        styleTag: 'Meta Geral',
        equipmentIds: ['spiky_ball', 'earthquake_boots'],
        reasonPt: 'Botas Sísmicas abrem muros e tiram 50% da vida das defesas; a Bola Espinhosa limpa tudo instantaneamente.'
      },
      {
        id: 'bk_gauntlet_snake',
        titlePt: 'Setup #2 — Tanque & Distração (Terrestre)',
        styleTag: 'Terrestre',
        equipmentIds: ['giant_gauntlet', 'snake_bracelet'],
        reasonPt: 'Sobrevivência extrema dentro do núcleo enquanto as serpentes distraem Monólito, Torre Espinhosa e Torres Inferno.'
      }
    ]
  },
  {
    heroId: 'archer_queen',
    heroNamePt: 'Rainha Arqueira',
    loadouts: [
      {
        id: 'aq_mirror_action',
        titlePt: 'Setup #1 — Meta 2026 (DPS + Tanque)',
        styleTag: 'Meta Geral',
        equipmentIds: ['magic_mirror', 'action_figure'],
        reasonPt: 'Clones do Espelho Mágico protegidos pelo Gigante do Boneco de Ação formam o maior pico de dano da Rainha.'
      },
      {
        id: 'aq_arrow_healer',
        titlePt: 'Setup #2 — Snipe Aéreo (Dragões / Hydra)',
        styleTag: 'Aéreo',
        equipmentIds: ['giant_arrow', 'healer_puppet'],
        reasonPt: 'A Flecha Gigante elimina Defesas Aéreas e Dispersores logo no início enquanto 3 Curadoras sustentam a Rainha.'
      }
    ]
  },
  {
    heroId: 'grand_warden',
    heroNamePt: 'Grande Guardião',
    loadouts: [
      {
        id: 'gw_eternal_healing',
        titlePt: 'Setup #1 — Proteção Total (Meta Geral)',
        styleTag: 'Meta Geral',
        equipmentIds: ['eternal_tome', 'healing_tome'],
        reasonPt: 'Combo mais seguro do jogo: invulnerabilidade seguida de cura massiva em todo o exército.'
      },
      {
        id: 'gw_eternal_rage',
        titlePt: 'Setup #2 — Velocidade & Dano Aéreo/Smash',
        styleTag: 'Aéreo',
        equipmentIds: ['eternal_tome', 'rage_gem'],
        reasonPt: 'Aura permanente de Fúria faz Dragões, Golems Meteoro e Cavaleiras de Raiz derreterem defesas rapidamente.'
      }
    ]
  },
  {
    heroId: 'royal_champion',
    heroNamePt: 'Campeã Real',
    loadouts: [
      {
        id: 'rc_boots_spear',
        titlePt: 'Setup #1 — RC Charge & Controle (Meta Geral)',
        styleTag: 'Meta Geral',
        equipmentIds: ['electro_boots', 'rocket_spear'],
        reasonPt: 'Botas Elétricas limpam esqueletos e defesas em invisibilidade; Lança Foguete finaliza Monólito e Torre Espinhosa à distância.'
      },
      {
        id: 'rc_boots_haste',
        titlePt: 'Setup #2 — Aceleração Explosiva (Terrestre)',
        styleTag: 'Terrestre',
        equipmentIds: ['electro_boots', 'haste_vial'],
        reasonPt: 'DPS absurdo em curto espaço de tempo quando a Campeã entra acompanhada do exército principal.'
      }
    ]
  },
  {
    heroId: 'minion_prince',
    heroNamePt: 'Príncipe Servo',
    loadouts: [
      {
        id: 'mp_orb_henchmen',
        titlePt: 'Setup #1 — Domínio Aéreo (Meta Aéreo)',
        styleTag: 'Aéreo',
        equipmentIds: ['dark_orb', 'henchmen_puppet'],
        reasonPt: 'Orbe Sombrio desacelera metade do mapa aéreo enquanto os Capangas absorvem Minas Aéreas Guiadas.'
      },
      {
        id: 'mp_orb_crown',
        titlePt: 'Setup #2 — Escala de Fim de Ataque',
        styleTag: 'Meta Geral',
        equipmentIds: ['dark_orb', 'dark_crown'],
        reasonPt: 'A Coroa Sombria escala HP e dano do Príncipe conforme o ataque avança, encerrando vilas CV18–19.'
      }
    ]
  },
  {
    heroId: 'dragon_duke',
    heroNamePt: 'Duque Dragão',
    loadouts: [
      {
        id: 'dd_heart_stun',
        titlePt: 'Setup #1 — Guerra & Controle de Núcleo (Meta Geral)',
        styleTag: 'Meta Geral',
        equipmentIds: ['fire_heart', 'stun_blaster'],
        reasonPt: 'Coração de Fogo garante HP massivo e regeneração; Detonador Atordoante paralisa defesas agrupadas em 8 quadros.'
      },
      {
        id: 'dd_heart_blower',
        titlePt: 'Setup #2 — Funil Profundo & Flanco Aéreo',
        styleTag: 'Aéreo',
        equipmentIds: ['fire_heart', 'flame_blower'],
        reasonPt: 'Soprador de Chamas limpa um compartimento inteiro em cone sem gastar feitiços (ótimo com Fúria Real isolada).'
      }
    ]
  }
];

/**
 * Fila global unificada de upgrades de equipamentos (todos os 6 Heróis)
 * em ordem recomendada de retorno por Minério gasto (meta 2026).
 */
export const GLOBAL_EQUIPMENT_UPGRADE_QUEUE: GlobalEquipmentQueueItem[] = [
  {
    rank: 1,
    equipmentId: 'eternal_tome',
    heroId: 'grand_warden',
    rarity: 'common',
    targetMilestoneLevel: 18,
    reasonPt: 'Maior retorno por minério do jogo; essencial em 100% dos ataques.',
    armyFocusBonus: ['mixed', 'flying', 'ground']
  },
  {
    rank: 2,
    equipmentId: 'electro_boots',
    heroId: 'royal_champion',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Viabiliza RC Charge e elimina esqueletos automaticamente já no nível 15–18.',
    armyFocusBonus: ['mixed', 'flying', 'ground']
  },
  {
    rank: 3,
    equipmentId: 'action_figure',
    heroId: 'archer_queen',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Top meta 2026: o Gigante tanque dá sobrevivência e valor absurdos à Rainha.',
    armyFocusBonus: ['mixed', 'ground']
  },
  {
    rank: 4,
    equipmentId: 'spiky_ball',
    heroId: 'barbarian_king',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Nível 18 já atinge 7 alvos com dano massivo; ótimo custo-benefício.',
    armyFocusBonus: ['mixed', 'ground']
  },
  {
    rank: 5,
    equipmentId: 'fire_heart',
    heroId: 'dragon_duke',
    rarity: 'common',
    targetMilestoneLevel: 18,
    reasonPt: 'Equipamento comum obrigatório do Duque Dragão (HP massivo + regeneração sem gastar Estrelado).',
    armyFocusBonus: ['flying', 'mixed']
  },
  {
    rank: 6,
    equipmentId: 'dark_orb',
    heroId: 'minion_prince',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'Equipamento comum baratíssimo em Estrelado e dominante em ataques aéreos.',
    armyFocusBonus: ['flying', 'mixed']
  },
  {
    rank: 7,
    equipmentId: 'healer_puppet',
    heroId: 'archer_queen',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'No nível 15 libera 3 Curadoras completas sem gastar Minério Estrelado.',
    armyFocusBonus: ['mixed', 'flying', 'ground']
  },
  {
    rank: 8,
    equipmentId: 'magic_mirror',
    heroId: 'archer_queen',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Pico gigante de poder no nível 18 (passa de 1 clone para 2 clones da Rainha!).',
    armyFocusBonus: ['mixed', 'ground']
  },
  {
    rank: 9,
    equipmentId: 'stun_blaster',
    heroId: 'dragon_duke',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'Atordoamento em área gigante para o Duque Dragão sem gastar Minério Estrelado.',
    armyFocusBonus: ['flying', 'mixed']
  },
  {
    rank: 10,
    equipmentId: 'healing_tome',
    heroId: 'grand_warden',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'Cura em área poderosa para ataques híbridos e terrestres.',
    armyFocusBonus: ['mixed', 'ground']
  },
  {
    rank: 11,
    equipmentId: 'giant_arrow',
    heroId: 'archer_queen',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'Nível 12–15 derruba Defesas Aéreas e Dispersores em um disparo (crucial p/ Aéreo).',
    armyFocusBonus: ['flying']
  },
  {
    rank: 12,
    equipmentId: 'earthquake_boots',
    heroId: 'barbarian_king',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'Completa o combo mortal com Bola Espinhosa no Rei Bárbaro.',
    armyFocusBonus: ['mixed', 'ground']
  },
  {
    rank: 13,
    equipmentId: 'rage_gem',
    heroId: 'grand_warden',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'Aura de Fúria excelente para Dragões, Golems Meteoro e Smash.',
    armyFocusBonus: ['flying', 'mixed']
  },
  {
    rank: 14,
    equipmentId: 'rocket_spear',
    heroId: 'royal_champion',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Excelente par com Botas Elétricas; nível 18 libera tiros extras de alto dano.',
    armyFocusBonus: ['mixed', 'flying', 'ground']
  },
  {
    rank: 15,
    equipmentId: 'flame_blower',
    heroId: 'dragon_duke',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'Cone flamejante excelente para funis rápidos com o Duque Dragão.',
    armyFocusBonus: ['flying', 'mixed']
  },
  {
    rank: 16,
    equipmentId: 'haste_vial',
    heroId: 'royal_champion',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'Alternativa comum super eficiente para derreter o centro da base.',
    armyFocusBonus: ['ground', 'mixed']
  },
  {
    rank: 17,
    equipmentId: 'fireball',
    heroId: 'grand_warden',
    rarity: 'epic',
    targetMilestoneLevel: 21,
    reasonPt: 'Equipamento de nicho altíssimo impacto para Warden Walk (requer nível 18–24).',
    armyFocusBonus: ['ground', 'mixed']
  },
  {
    rank: 18,
    equipmentId: 'snake_bracelet',
    heroId: 'barbarian_king',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Excelente contra defesas single-target e Torre Espinhosa no CV19.',
    armyFocusBonus: ['ground', 'mixed']
  },
  {
    rank: 19,
    equipmentId: 'rocket_backpack',
    heroId: 'dragon_duke',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Mobilidade aérea épica para mergulhos táticos do Duque Dragão.',
    armyFocusBonus: ['flying']
  },
  {
    rank: 20,
    equipmentId: 'giant_gauntlet',
    heroId: 'barbarian_king',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Setup secundário de tanque para ataques terrestres pesados.',
    armyFocusBonus: ['ground']
  },
  {
    rank: 21,
    equipmentId: 'henchmen_puppet',
    heroId: 'minion_prince',
    rarity: 'common',
    targetMilestoneLevel: 15,
    reasonPt: 'Ótima sinergia com Orbe Sombrio para ataques aéreos.',
    armyFocusBonus: ['flying']
  },
  {
    rank: 22,
    equipmentId: 'heroic_torch',
    heroId: 'grand_warden',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Aura épica versátil para composições terrestres pesadas.',
    armyFocusBonus: ['ground', 'mixed']
  },
  {
    rank: 23,
    equipmentId: 'blizzard_axe',
    heroId: 'barbarian_king',
    rarity: 'epic',
    targetMilestoneLevel: 18,
    reasonPt: 'Equipamento épico glacial do Rei Bárbaro com alto impacto em área.',
    armyFocusBonus: ['ground', 'mixed']
  }
];

/**
 * Custo real aproximado de Minérios para subir um equipamento do nível `fromLevel` para `fromLevel + 1`.
 */
export function getEquipmentUpgradeOreCost(
  rarity: 'common' | 'epic',
  targetLevel: number
): OreInventory {
  if (targetLevel <= 1) return { shiny: 0, glowy: 0, starry: 0 };
  const shiny = Math.min(3600, Math.round((120 + (targetLevel - 2) * 140) / 10) * 10);
  const isMilestone = targetLevel % 3 === 0;
  let glowy = 0;
  let starry = 0;

  if (isMilestone) {
    const milestoneTableGlowy: Record<number, number> = {
      3: 20,
      6: 120,
      9: 240,
      12: 400,
      15: 600,
      18: 600,
      21: 600,
      24: 600,
      27: 600
    };
    glowy = milestoneTableGlowy[targetLevel] ?? 600;

    if (rarity === 'epic' && targetLevel >= 9) {
      const milestoneTableStarry: Record<number, number> = {
        9: 10,
        12: 20,
        15: 30,
        18: 50,
        21: 100,
        24: 120,
        27: 150
      };
      starry = milestoneTableStarry[targetLevel] ?? 150;
    }
  }

  return { shiny, glowy, starry };
}

/** Soma o custo acumulado de Minérios entre `currentLevel` e `targetLevel` */
export function getCumulativeOreCost(
  rarity: 'common' | 'epic',
  currentLevel: number,
  targetLevel: number
): OreInventory {
  const total: OreInventory = { shiny: 0, glowy: 0, starry: 0 };
  for (let lv = Math.max(2, currentLevel + 1); lv <= targetLevel; lv++) {
    const step = getEquipmentUpgradeOreCost(rarity, lv);
    total.shiny += step.shiny;
    total.glowy += step.glowy;
    total.starry += step.starry;
  }
  return total;
}
