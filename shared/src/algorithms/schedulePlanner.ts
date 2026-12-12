import { CATALOG_BY_ID, estimateUpgradeCost } from '../data/cocCatalog.js';
import type {
  AccountEfficiencyMetrics,
  ActiveUpgrade,
  ClashAccount,
  PlayWindow,
  ScheduledLoginBlock
} from '../types.js';
import { computePriorities, getHelperAdjustedHours } from './priorityEngine.js';

const DAY_NAMES_PT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** Calcula o timestamp efetivo de conclusão considerando Aprendiz de Construtor / Assistente de Lab */
export function getEffectiveEndsAt(upgrade: ActiveUpgrade, account: ClashAccount, now: Date = new Date()): Date {
  const rawEnd = new Date(upgrade.endsAt);
  if (!upgrade.helperAssigned) return rawEnd;
  const remainingMs = rawEnd.getTime() - now.getTime();
  if (remainingMs <= 0) return rawEnd;
  const remainingHours = remainingMs / 3600_000;
  const adjustedHours = getHelperAdjustedHours(remainingHours, upgrade.slotType, account, true);
  return new Date(now.getTime() + adjustedHours * 3600_000);
}

interface ConcreteWindow {
  dateIso: string;
  dayOfWeek: number;
  start: Date;
  end: Date;
  label: string;
}

/** Expande as janelas semanais configuradas para os próximos `daysAhead` dias */
function expandPlayWindows(windows: PlayWindow[], now: Date, daysAhead = 7): ConcreteWindow[] {
  const effectiveWindows: PlayWindow[] =
    windows.length > 0
      ? windows
      : [0, 1, 2, 3, 4, 5, 6].map((d) => ({
          id: `default_${d}`,
          dayOfWeek: d,
          startTime: '19:30',
          endTime: '22:00',
          label: 'Sessão Padrão'
        }));

  const out: ConcreteWindow[] = [];
  for (let offset = 0; offset < daysAhead; offset++) {
    const day = new Date(now);
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() + offset);
    const dow = day.getDay();
    const dateIso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;

    for (const w of effectiveWindows) {
      if (w.dayOfWeek !== dow) continue;
      const [sh, sm] = w.startTime.split(':').map(Number);
      const [eh, em] = w.endTime.split(':').map(Number);
      const start = new Date(day);
      start.setHours(sh, sm, 0, 0);
      const end = new Date(day);
      end.setHours(eh, em, 0, 0);
      if (end <= start) end.setDate(end.getDate() + 1);
      if (end <= now) continue;

      out.push({
        dateIso,
        dayOfWeek: dow,
        start,
        end,
        label: w.label ? `${DAY_NAMES_PT[dow]} • ${w.label}` : `${DAY_NAMES_PT[dow]} (${w.startTime}–${w.endTime})`
      });
    }
  }
  out.sort((a, b) => a.start.getTime() - b.start.getTime());
  return out;
}

/**
 * Gera a agenda consolidada multi-conta (ou individual) agrupada nos blocos de jogo do usuário,
 * indicando horário ideal para logar e farmar, recursos necessários, dicas Anti-Idle e Poção do Construtor.
 */
export function buildConsolidatedSchedule(
  accounts: ClashAccount[],
  daysAhead = 7,
  now: Date = new Date()
): ScheduledLoginBlock[] {
  if (accounts.length === 0) return [];

  // Usa a união das janelas de jogo (ou as janelas da primeira conta que tiver agenda configurada)
  const primarySchedule =
    accounts.find((a) => a.schedule.length > 0)?.schedule ?? [];
  const concreteWindows = expandPlayWindows(primarySchedule, now, daysAhead);

  // Coleta todos os upgrades ativos com horário efetivo
  const allUpgrades = accounts.flatMap((acc) =>
    acc.activeUpgrades.map((up) => {
      const entity = CATALOG_BY_ID[up.entityId];
      const effectiveEnd = getEffectiveEndsAt(up, acc, now);
      return {
        account: acc,
        upgrade: up,
        entity,
        effectiveEnd
      };
    })
  );

  const blocks: ScheduledLoginBlock[] = [];

  for (let i = 0; i < concreteWindows.length; i++) {
    const win = concreteWindows[i];
    const prevEnd = i === 0 ? new Date(now.getTime() - 24 * 3600_000) : concreteWindows[i - 1].end;

    // Upgrades que terminam entre o fim do bloco anterior e o fim deste bloco
    const finishing = allUpgrades
      .filter((item) => item.effectiveEnd > prevEnd && item.effectiveEnd <= win.end)
      .map((item) => {
        const idleMs = Math.max(0, win.start.getTime() - item.effectiveEnd.getTime());
        return {
          accountId: item.account.id,
          accountName: item.account.name,
          upgradeId: item.upgrade.id,
          entityId: item.upgrade.entityId,
          entityNamePt: item.entity?.namePt ?? item.upgrade.entityId,
          slotType: item.upgrade.slotType,
          toLevel: item.upgrade.toLevel,
          endsAt: item.effectiveEnd.toISOString(),
          idleHoursBeforeWindow: Math.round((idleMs / 3600_000) * 10) / 10
        };
      })
      .sort((a, b) => new Date(a.endsAt).getTime() - new Date(b.endsAt).getTime());

    // Horário ideal de login: se há upgrades terminando DENTRO da janela, espera o último deles (até 30 min antes do fim)
    // para que o jogador entre quando tudo já liberou e faça o farm de uma só vez!
    let idealLogin = new Date(Math.max(now.getTime(), win.start.getTime()));
    const finishingInsideWindow = finishing.filter(
      (f) => new Date(f.endsAt) > win.start && new Date(f.endsAt) <= win.end
    );
    if (finishingInsideWindow.length > 0) {
      const latestInside = new Date(finishingInsideWindow[finishingInsideWindow.length - 1].endsAt);
      const safeCap = new Date(win.end.getTime() - 30 * 60_000);
      idealLogin = latestInside <= safeCap ? latestInside : safeCap;
    }

    // Estima o loot necessário para recolocar esses construtores/lab para trabalhar baseado na próxima prioridade
    const totalLootNeeded = { gold: 0, elixir: 0, dark_elixir: 0 };
    const antiIdleSuggestions: ScheduledLoginBlock['antiIdleSuggestions'] = [];

    const accountsInBlock = new Set(finishing.map((f) => f.accountId));
    for (const accId of accountsInBlock) {
      const acc = accounts.find((a) => a.id === accId);
      if (!acc) continue;
      const topNext = computePriorities(acc, { now: idealLogin, limit: 3 });
      for (const rec of topNext.slice(0, finishing.filter((f) => f.accountId === accId).length)) {
        if (rec.resource === 'gold') totalLootNeeded.gold += rec.cost;
        if (rec.resource === 'elixir') totalLootNeeded.elixir += rec.cost;
        if (rec.resource === 'dark_elixir') totalLootNeeded.dark_elixir += rec.cost;
      }

      // Sugestão Anti-Idle: encontra upgrade que termine no próximo bloco seguinte
      const nextWin = concreteWindows[i + 1];
      if (nextWin) {
        const hoursToNext = (nextWin.start.getTime() - idealLogin.getTime()) / 3600_000;
        const bestFit = computePriorities(acc, { now: idealLogin, limit: 25 }).find(
          (r) => Math.abs(r.durationHours - hoursToNext) <= 3
        );
        if (bestFit) {
          antiIdleSuggestions.push({
            accountId: acc.id,
            accountName: acc.name,
            entityId: bestFit.entityId,
            entityNamePt: bestFit.namePt,
            durationHours: bestFit.durationHours,
            messagePt: `Encaixe perfeito: iniciar ${bestFit.namePt} (${bestFit.durationHours}h) termina junto da próxima janela (${nextWin.label}).`
          });
        }
      }
    }

    // Dica de Poção do Construtor: se há 2+ construtores terminando APÓS a janela (nas próximas 9h de madrugada)
    const afterWindow9h = allUpgrades.filter(
      (item) =>
        item.upgrade.slotType === 'builder' &&
        item.effectiveEnd > win.end &&
        item.effectiveEnd.getTime() <= win.end.getTime() + 9 * 3600_000
    );
    let potionSyncTip: string | undefined;
    if (afterWindow9h.length >= 2) {
      const names = afterWindow9h.slice(0, 3).map((x) => x.entity?.namePt ?? x.upgrade.entityId).join(', ');
      potionSyncTip = `Dica Poção do Construtor: ${afterWindow9h.length} construções (${names}) terminam até 9h após este bloco. Usar 1 Poção do Construtor 1h antes sincroniza tudo dentro deste horário e evita horas de construtor parado!`;
    }

    blocks.push({
      dateIso: win.dateIso,
      dayOfWeek: win.dayOfWeek,
      windowStartIso: win.start.toISOString(),
      windowEndIso: win.end.toISOString(),
      idealLoginIso: idealLogin.toISOString(),
      label: win.label,
      finishingUpgrades: finishing,
      totalLootNeeded,
      antiIdleSuggestions,
      potionSyncTip
    });
  }

  return blocks;
}

/** Calcula o Score de Eficiência e projeção de horas ociosas por conta */
export function computeAccountEfficiency(
  account: ClashAccount,
  now: Date = new Date()
): AccountEfficiencyMetrics {
  const activeBuildersList = account.activeUpgrades.filter(
    (u) => u.slotType === 'builder' && getEffectiveEndsAt(u, account, now) > now
  );
  const labBusy = account.activeUpgrades.some(
    (u) => u.slotType === 'lab' && getEffectiveEndsAt(u, account, now) > now
  );
  const petHouseBusy = account.activeUpgrades.some(
    (u) => u.slotType === 'pet_house' && getEffectiveEndsAt(u, account, now) > now
  );

  const builderUtilization = Math.min(1, activeBuildersList.length / Math.max(1, account.buildersCount));
  const labScore = labBusy ? 1 : 0;
  const petUnlocked = account.townHall >= 14;
  const petScore = petUnlocked ? (petHouseBusy ? 1 : 0) : 1;

  // Calcula horas ociosas projetadas nos blocos dos próximos 7 dias
  const scheduleBlocks = buildConsolidatedSchedule([account], 7, now);
  const idleFromSchedule = scheduleBlocks.reduce(
    (sum, b) => sum + b.finishingUpgrades.reduce((s, f) => s + f.idleHoursBeforeWindow, 0),
    0
  );
  const freeBuildersNow = Math.max(0, account.buildersCount - activeBuildersList.length);
  const projectedWeeklyIdleHours = Math.round((idleFromSchedule + freeBuildersNow * 12) * 10) / 10;

  const baseEfficiency = builderUtilization * 65 + labScore * 20 + petScore * 15;
  const idlePenalty = Math.min(25, projectedWeeklyIdleHours * 0.4);
  const efficiencyScore = Math.max(0, Math.min(100, Math.round(baseEfficiency - idlePenalty)));

  const sortedEnds = activeBuildersList
    .map((u) => getEffectiveEndsAt(u, account, now))
    .sort((a, b) => a.getTime() - b.getTime());

  return {
    accountId: account.id,
    accountName: account.name,
    efficiencyScore,
    activeBuilders: activeBuildersList.length,
    totalBuilders: account.buildersCount,
    labBusy,
    petHouseBusy,
    projectedWeeklyIdleHours,
    nextFreeBuilderAt: sortedEnds[0]?.toISOString()
  };
}

/** Exporta os blocos ideais de login e farm como arquivo iCalendar (.ics) */
export function generateScheduleIcs(blocks: ScheduledLoginBlock[], calendarName = 'Clash Control Panel'): string {
  const formatIcsDate = (iso: string) =>
    new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clash Control Panel//Agenda Inteligente//PT-BR',
    `X-WR-CALNAME:${calendarName}`,
    'CALSCALE:GREGORIAN'
  ];

  for (const block of blocks) {
    if (block.finishingUpgrades.length === 0 && !block.potionSyncTip) continue;
    const summary = `CoC Farm: ${block.finishingUpgrades.length} melhoria(s) pronta(s)`;
    const descParts = block.finishingUpgrades.map(
      (u) => `- [${u.accountName}] ${u.entityNamePt} Nv.${u.toLevel}`
    );
    if (block.potionSyncTip) descParts.push(block.potionSyncTip);

    lines.push(
      'BEGIN:VEVENT',
      `UID:coc-${block.dateIso}-${block.windowStartIso.replace(/[^0-9]/g, '')}@cocpanel`,
      `DTSTAMP:${formatIcsDate(new Date().toISOString())}`,
      `DTSTART:${formatIcsDate(block.idealLoginIso)}`,
      `DTEND:${formatIcsDate(block.windowEndIso)}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${descParts.join('\\n')}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** Helper para estimar custo de um item específico */
export function getNextUpgradeCost(entityId: string, toLevel: number, discount: 0 | 10 | 15 | 20): number {
  const entity = CATALOG_BY_ID[entityId];
  if (!entity) return 0;
  return estimateUpgradeCost(entity, toLevel, discount);
}
