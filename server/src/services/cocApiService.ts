import { COC_CATALOG } from '@coc-panel/shared';
import type { ClashAccount } from '@coc-panel/shared';
import { config } from '../config.js';

interface CocApiNamedItem {
  name: string;
  level: number;
  maxLevel: number;
  village?: string;
}

interface CocApiPlayerResponse {
  tag: string;
  name: string;
  townHallLevel: number;
  league?: {
    name: string;
    iconUrls?: { small?: string; tiny?: string; medium?: string };
  };
  heroes?: CocApiNamedItem[];
  troops?: CocApiNamedItem[];
  spells?: CocApiNamedItem[];
  heroEquipment?: CocApiNamedItem[];
}

const CATALOG_BY_EN_LOWER = new Map(
  COC_CATALOG.map((item) => [item.nameEn.toLowerCase(), item])
);

function mapLeagueNameToId(leagueName?: string): string | undefined {
  if (!leagueName) return undefined;
  const n = leagueName.toLowerCase();
  if (n.includes('legend') && n.includes('iii')) return 'legend_3';
  if (n.includes('legend') && n.includes('ii')) return 'legend_2';
  if (n.includes('legend')) return 'legend_1';
  if (n.includes('electro')) return 'electro';
  if (n.includes('dragon')) return 'dragon';
  if (n.includes('titan')) return 'titan';
  if (n.includes('pekka') || n.includes('p.e.k.k.a')) return 'pekka';
  if (n.includes('golem')) return 'golem';
  if (n.includes('witch')) return 'witch';
  if (n.includes('valkyrie')) return 'valkyrie';
  if (n.includes('wizard')) return 'wizard';
  if (n.includes('archer')) return 'archer';
  if (n.includes('barbarian')) return 'barbarian';
  if (n.includes('skeleton')) return 'skeleton';
  return undefined;
}

export interface CocApiSyncResult {
  updatedAccount: ClashAccount;
  syncedFields: number;
  playerName: string;
  townHallLevel: number;
}

/**
 * Consulta a API oficial do Clash of Clans exclusivamente pelo backend (usando COC_API_KEY do .env).
 * Sincroniza CV, Liga, Heróis, Tropas, Feitiços, Máquinas de Cerco, Pets e Equipamentos.
 * (Construções e Defesas não existem na API oficial — devem ser importadas pelo JSON oficial do jogo.)
 */
export async function syncAccountWithCocApi(account: ClashAccount): Promise<CocApiSyncResult> {
  if (!config.cocApiKey) {
    throw new Error(
      'COC_API_KEY não configurada no arquivo .env do servidor. Use a importação via JSON oficial do jogo ou configure a chave no backend.'
    );
  }

  const rawTag = account.tag?.trim();
  if (!rawTag) {
    throw new Error('Informe a #TAG do jogador na conta antes de sincronizar pela API oficial.');
  }

  const normalizedTag = rawTag.startsWith('#') ? rawTag.toUpperCase() : `#${rawTag.toUpperCase()}`;
  const url = `${config.cocApiBaseUrl}/players/${encodeURIComponent(normalizedTag)}`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${config.cocApiKey}`,
      Accept: 'application/json'
    },
    signal: AbortSignal.timeout(12_000)
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `API oficial do Clash of Clans retornou HTTP ${response.status}. Verifique a #TAG e se o IP do servidor está autorizado na sua COC_API_KEY. ${text.slice(0, 160)}`
    );
  }

  const data = (await response.json()) as CocApiPlayerResponse;
  const levels = { ...account.levels };
  let syncedFields = 0;

  const mergeList = (items?: CocApiNamedItem[]) => {
    if (!items) return;
    for (const item of items) {
      if (item.village && item.village !== 'home') continue;
      const cat = CATALOG_BY_EN_LOWER.get(item.name.toLowerCase());
      if (!cat) continue;
      levels[cat.id] = {
        ...(levels[cat.id] ?? { entityId: cat.id }),
        entityId: cat.id,
        level: item.level
      };
      syncedFields++;
    }
  };

  mergeList(data.heroes);
  mergeList(data.troops);
  mergeList(data.spells);
  mergeList(data.heroEquipment);

  const apiIconUrls = { ...(account.apiIconUrls ?? {}) };
  if (data.league?.iconUrls?.medium) {
    apiIconUrls['league_current'] = data.league.iconUrls.medium;
  }

  const nowIso = new Date().toISOString();
  const updatedAccount: ClashAccount = {
    ...account,
    tag: data.tag,
    townHall: data.townHallLevel || account.townHall,
    leagueId: mapLeagueNameToId(data.league?.name) ?? account.leagueId,
    levels,
    apiIconUrls,
    lastApiSyncAt: nowIso,
    updatedAt: nowIso
  };

  return {
    updatedAccount,
    syncedFields,
    playerName: data.name,
    townHallLevel: data.townHallLevel
  };
}
