export type AccountStyle = 'normal' | 'coringa';
export type ArmyFocus = 'mixed' | 'flying' | 'ground';
export type ResourceType = 'gold' | 'elixir' | 'dark_elixir' | 'ores';

export type EntityCategory =
  | 'building_offense'
  | 'building_resource'
  | 'defense_core'
  | 'defense_standard'
  | 'trap'
  | 'hero'
  | 'troop'
  | 'dark_troop'
  | 'spell'
  | 'dark_spell'
  | 'siege'
  | 'pet'
  | 'equipment';

export type UpgradeSlotType = 'builder' | 'lab' | 'pet_house';

export type HeroId =
  | 'barbarian_king'
  | 'archer_queen'
  | 'minion_prince'
  | 'grand_warden'
  | 'royal_champion'
  | 'dragon_duke';

export type EquipmentRarity = 'common' | 'epic';

export type HammerType =
  | 'hammer_of_building'
  | 'hammer_of_fighting'
  | 'hammer_of_spells'
  | 'hammer_of_heroes';

export type HammerCooldowns = Partial<Record<HammerType, string>>;

export type MagicItemType =
  | HammerType
  | 'book_of_building'
  | 'book_of_fighting'
  | 'book_of_spells'
  | 'book_of_heroes'
  | 'book_of_everything'
  | 'builder_potion'
  | 'research_potion'
  | 'pet_potion';

export interface PriorityWeights {
  offense: number;      // 1-10
  heroes: number;       // 1-10
  coreDefenses: number; // 1-10
  lightDefenses: number;// 1-10
  resources: number;    // 1-10
  shortUpgrades: number;// 1-10 (preferência por encaixe rápido)
}

export interface PlayWindow {
  id: string;
  /** 0 = Domingo, 1 = Segunda, ..., 6 = Sábado */
  dayOfWeek: number;
  /** HH:mm (ex: "20:00") */
  startTime: string;
  /** HH:mm (ex: "22:00") */
  endTime: string;
  label?: string;
}

export interface CwlSettings {
  enabled: boolean;
  /** Dias do mês reservados para CWL (padrão: 1 a 8) */
  startDayOfMonth: number;
  endDayOfMonth: number;
  /** Dias da semana com guerra regular (0-6) */
  regularWarDays: number[];
  warsPerWeek: number;
  estimatedWinRate: number; // 0 a 1
}

export interface HelperLevels {
  buildersApprentice: number; // 0 a 8 (economiza 1h por nível por dia em 1 construtor)
  labAssistant: number;       // 0 a 12 (economiza 1h por nível por dia no laboratório)
  alchemist?: number;         // 0 a 7 (CV11+, converte Ouro/Elixir/EN diariamente)
  prospectorActive?: boolean; // CV10+ via Passe Dourado (converte Minérios 1x/dia)
}

export interface MagicInventory {
  hammer_of_building: number;
  hammer_of_fighting: number;
  hammer_of_spells: number;
  hammer_of_heroes: number;
  book_of_building: number;
  book_of_fighting: number;
  book_of_spells: number;
  book_of_heroes: number;
  book_of_everything: number;
  builder_potion: number;
  research_potion: number;
  pet_potion: number;
}

export interface OreInventory {
  shiny: number;
  glowy: number;
  starry: number;
}

export interface EntityProgress {
  entityId: string;
  /** Nível atual (para itens múltiplos, representa o nível médio ou mínimo; instances guarda cada cópia) */
  level: number;
  /** Quantidade possuída / níveis individuais para construções múltiplas (ex: 4 Torres Arqueiras) */
  instances?: number[];
}

export interface ActiveUpgrade {
  id: string;
  accountId: string;
  entityId: string;
  slotType: UpgradeSlotType;
  fromLevel: number;
  toLevel: number;
  startedAt: string; // ISO
  endsAt: string;    // ISO
  /** Se o Aprendiz de Construtor ou Assistente de Lab está atribuído a este upgrade */
  helperAssigned?: boolean;
  /** Notas opcionais (ex: origem voz) */
  note?: string;
}

export interface ClashAccount {
  id: string;
  name: string;
  tag?: string;
  townHall: number;
  buildersCount: number; // 2 a 6
  goldPassDiscount: 0 | 10 | 15 | 20;
  leagueId: string;
  style: AccountStyle;
  armyFocus: ArmyFocus;
  priorityWeights: PriorityWeights;
  /** Sobrescritas manuais de prioridade por entidade (0 = Adiar/Último, 1..10 = prioridade individual; ausente = Auto/Preset) */
  entityPriorityOverrides?: Record<string, number>;
  helpers: HelperLevels;
  cwl: CwlSettings;
  schedule: PlayWindow[];
  magicItems: MagicInventory;
  /** Medalhas de Liga (CWL) atuais na conta (máximo do jogo: 2500) */
  leagueMedals?: number;
  /** Estimativa de medalhas ganhas por CWL mensal (padrão ~280) */
  estimatedCwlMedals?: number;
  /** ISO timestamp de quando o cooldown de 7 dias de compra de cada Martelo termina */
  hammerCooldowns?: HammerCooldowns;
  ores: OreInventory;
  /** Progresso de todas as entidades indexado por entityId */
  levels: Record<string, EntityProgress>;
  activeUpgrades: ActiveUpgrade[];
  /** URLs oficiais obtidas via CoC API (opcional, para ícones oficiais) */
  apiIconUrls?: Record<string, string>;
  lastApiSyncAt?: string;
  lastJsonImportAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogEntity {
  id: string;
  /** ID numérico usado no JSON oficial de exportação do Clash of Clans */
  cocDataId?: number;
  namePt: string;
  nameEn: string;
  category: EntityCategory;
  slotType: UpgradeSlotType | 'ores';
  resource: ResourceType;
  unlockTh: number;
  /** Nível máximo por Town Hall (chave = TH, valor = nível máximo) */
  maxLevelByTh: Record<number, number>;
  /** Quantidade máxima por Town Hall (para construções/defesas múltiplas) */
  maxCountByTh?: Record<number, number>;
  /** Tempo base no nível 1 em horas */
  baseHours: number;
  /** Tempo no nível máximo atual em horas (usado na interpolação precisa) */
  maxHours: number;
  /** Custo base no nível 1 */
  baseCost: number;
  /** Custo no nível máximo */
  maxCost: number;
  /** Relevância por estilo de exército */
  armyAffinity: {
    mixed: number;  // 0-10
    flying: number; // 0-10
    ground: number; // 0-10
  };
  /** Prioridade base para conta Normal vs Coringa */
  stylePriority: {
    normal: number;  // 1-10
    coringa: number; // 1-10
  };
  /** Para equipamentos: herói dono e raridade */
  heroId?: HeroId;
  rarity?: EquipmentRarity;
  /** Para pets: herói ideal */
  recommendedHeroId?: HeroId;
  /** Descrição curta / dica tática */
  tipPt?: string;
  /** Caminho relativo de ícone oficial (assets/official/...) */
  iconAssetPath: string;
}

export interface HeroLoadoutRecommendation {
  heroId: HeroId;
  heroNamePt: string;
  loadouts: {
    id: string;
    titlePt: string;
    styleTag: 'Meta Geral' | 'Aéreo' | 'Terrestre' | 'Estratégico / Farm';
    equipmentIds: [string, string];
    reasonPt: string;
  }[];
}

export interface GlobalEquipmentQueueItem {
  rank: number;
  equipmentId: string;
  heroId: HeroId;
  rarity: EquipmentRarity;
  targetMilestoneLevel: number;
  reasonPt: string;
  armyFocusBonus: ArmyFocus[];
}

export interface PriorityRecommendation {
  entityId: string;
  namePt: string;
  category: EntityCategory;
  slotType: UpgradeSlotType;
  currentLevel: number;
  nextLevel: number;
  maxLevelForTh: number;
  durationHours: number;
  cost: number;
  resource: ResourceType;
  score: number;
  reasons: string[];
  cwlBlocked?: boolean;
  fitsNextWindow?: boolean;
  fitsWindowLabel?: string;
  /** Quando definido (0..10), indica prioridade ajustada manualmente pelo usuário */
  manualPriority?: number;
  /** Em contas Coringa, indica construção obrigatória para subir de CV (ex: fusões ou depósitos) */
  thUpgradePrereq?: boolean;
}

export interface MagicItemRecommendation {
  itemType: MagicItemType;
  itemNamePt: string;
  ownedCount: number;
  targetEntityId?: string;
  targetEntityNamePt?: string;
  targetLevel?: number;
  targetTownHall?: number;
  evaluationHorizonTh: number;
  hoursSaved: number;
  resourceSaved: number;
  resourceType?: ResourceType;
  idleHoursPrevented: number;
  valueScore: number;
  /** Eficiência em horas economizadas por Medalha de Liga (quando comprável na Loja da Liga) */
  hoursPerMedal?: number;
  medalCost?: number;
  cooldownReadyAt?: string;
  saveForFutureTh?: boolean;
  recommendationPt: string;
  recommendedUseAt?: string;
}

export interface LeagueShopOptionAnalysis {
  itemType: MagicItemType;
  itemNamePt: string;
  medalCost: number;
  cooldownDays: number;
  cooldownReadyAt?: string;
  isOnCooldown: boolean;
  canAffordCount: number;
  hoursPerMedal: number;
  efficiencyRank: number;
  bestTargetNamePt?: string;
  bestTargetLevel?: number;
  bestTargetHours: number;
  targetTownHall: number;
  verdict: 'best_buy' | 'good_buy' | 'situational' | 'avoid_now';
  verdictLabelPt: string;
  reasonPt: string;
}

export interface LeagueShopPurchaseStep {
  stepNumber: number;
  whenLabelPt: string;
  scheduledAtIso: string;
  itemType: MagicItemType;
  itemNamePt: string;
  quantity: number;
  medalsSpent: number;
  medalsRemaining: number;
  targetSummaryPt: string;
}

export interface LeagueMedalsPlan {
  currentMedals: number;
  maxCap: number;
  estimatedMonthlyMedals: number;
  overflowRisk: boolean;
  overflowWarningPt?: string;
  evaluationMode: 'normal_current_th' | 'coringa_max_th19';
  horizonTownHall: number;
  builderPotionBreakevenDays: number;
  topRecommendationPt: string;
  options: LeagueShopOptionAnalysis[];
  purchaseSteps: LeagueShopPurchaseStep[];
}

export interface ScheduledLoginBlock {
  dateIso: string; // YYYY-MM-DD
  dayOfWeek: number;
  windowStartIso: string;
  windowEndIso: string;
  idealLoginIso: string;
  label: string;
  finishingUpgrades: {
    accountId: string;
    accountName: string;
    upgradeId: string;
    entityId: string;
    entityNamePt: string;
    slotType: UpgradeSlotType;
    toLevel: number;
    endsAt: string;
    idleHoursBeforeWindow: number;
  }[];
  totalLootNeeded: {
    gold: number;
    elixir: number;
    dark_elixir: number;
  };
  antiIdleSuggestions: {
    accountId: string;
    accountName: string;
    entityId: string;
    entityNamePt: string;
    durationHours: number;
    messagePt: string;
  }[];
  potionSyncTip?: string;
}

export interface AccountEfficiencyMetrics {
  accountId: string;
  accountName: string;
  efficiencyScore: number; // 0 a 100
  activeBuilders: number;
  totalBuilders: number;
  labBusy: boolean;
  petHouseBusy: boolean;
  projectedWeeklyIdleHours: number;
  nextFreeBuilderAt?: string;
}

export interface OreBottleneckReport {
  leagueNamePt: string;
  townHallStarBonus: OreInventory;
  dailyIncome: OreInventory;
  nextEquipmentId?: string;
  nextEquipmentNamePt?: string;
  heroId?: HeroId;
  fromLevel?: number;
  toLevel?: number;
  requiredOres: OreInventory;
  missingOres: OreInventory;
  daysUntilNextUpgrade: number;
  bottleneckOre: 'shiny' | 'glowy' | 'starry' | 'none';
  queueEstimates: {
    rank: number;
    equipmentId: string;
    equipmentNamePt: string;
    heroId: HeroId;
    rarity: EquipmentRarity;
    currentLevel: number;
    targetLevel: number;
    maxLevel: number;
    neededOres: OreInventory;
    estimatedDays: number;
    bottleneck: 'shiny' | 'glowy' | 'starry' | 'none';
    reasonPt: string;
  }[];
}

export interface GameJsonDiffEntry {
  entityId: string;
  namePt: string;
  category: EntityCategory;
  previousLevel: number;
  newLevel: number;
  changeType: 'upgraded' | 'new' | 'adjusted' | 'timer_detected';
  timerSeconds?: number;
}

export interface GameJsonImportPreview {
  detectedTag?: string;
  detectedTownHall?: number;
  detectedHelpers?: Partial<HelperLevels>;
  changes: GameJsonDiffEntry[];
  detectedTimers: {
    entityId: string;
    namePt: string;
    slotType: UpgradeSlotType;
    fromLevel: number;
    toLevel: number;
    remainingSeconds: number;
  }[];
  unmatchedDataIds: number[];
  summaryPt: string;
}
