import type {
  AccountEfficiencyMetrics,
  ActiveUpgrade,
  ClashAccount,
  GameJsonImportPreview,
  HeroLoadoutRecommendation,
  LeagueMedalsPlan,
  MagicItemRecommendation,
  MagicItemType,
  OreBottleneckReport,
  PriorityRecommendation,
  ScheduledLoginBlock
} from '@coc-panel/shared';
import {
  hasSavedConnectionPreference,
  isCapacitorNative,
  loadConnectionSettings,
  saveConnectionSettings,
  type ConnectionSettings
} from './connectionConfig';
import { localProvider } from './localProvider';

export interface HealthInfo {
  ok: boolean;
  version: string;
  githubPagesUrl?: string;
  mode: string;
  tlsEnabled: boolean;
  dbEncrypted: boolean;
  cocApiConfigured: boolean;
  authRequired: boolean;
}

export interface ServerUpdateCheckResponse {
  currentVersion: string;
  remoteVersion: string | null;
  hasUpdate: boolean;
  pagesUrl: string;
  manifest?: {
    version: string;
    buildDate: string;
    bundleUrl: string;
    sha256?: string;
    releaseNotes?: string;
  };
  error?: string;
}

export interface OverviewResponse {
  accountsCount: number;
  scheduleBlocks: ScheduledLoginBlock[];
  efficiency: AccountEfficiencyMetrics[];
  accounts: ClashAccount[];
}

export interface AccountInsightsResponse {
  account: ClashAccount;
  efficiency: AccountEfficiencyMetrics;
  scheduleBlocks: ScheduledLoginBlock[];
  priorities: {
    builders: PriorityRecommendation[];
    lab: PriorityRecommendation[];
    pets: PriorityRecommendation[];
  };
  magicItems: MagicItemRecommendation[];
  leagueMedalsPlan: LeagueMedalsPlan;
  ores: OreBottleneckReport;
  heroLoadouts: HeroLoadoutRecommendation[];
}

// --- Barramento de eventos em tempo real ---
type ChangeListener = () => void;
const changeListeners = new Set<ChangeListener>();

export function subscribeDataChanges(listener: ChangeListener): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

export function notifyDataChanged(): void {
  for (const fn of changeListeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

let activeSettings: ConnectionSettings = loadConnectionSettings();

export function getConnectionSettings(): ConnectionSettings {
  return { ...activeSettings };
}

export function setConnectionSettings(next: ConnectionSettings): ConnectionSettings {
  activeSettings = saveConnectionSettings(next);
  notifyDataChanged();
  return activeSettings;
}

/**
 * Autodetecta no navegador (se o usuário ainda não escolheu manualmente) se existe um backend na mesma origem.
 * No APK nativo (Capacitor), permanece sempre em modo autônomo ('local') até o usuário adicionar uma API opcional!
 */
export async function initConnectionMode(): Promise<ConnectionSettings> {
  if (isCapacitorNative() || hasSavedConnectionPreference()) {
    return activeSettings;
  }
  try {
    const res = await fetch('/api/health', {
      credentials: 'include',
      signal: AbortSignal.timeout(1500)
    });
    if (res.ok) {
      const h = (await res.json().catch(() => null)) as Partial<HealthInfo> | null;
      activeSettings = {
        mode: 'remote',
        remoteUrl: '',
        githubPagesUrl: activeSettings.githubPagesUrl || h?.githubPagesUrl || ''
      };
    }
  } catch {
    activeSettings = {
      mode: 'local',
      remoteUrl: '',
      githubPagesUrl: activeSettings.githubPagesUrl
    };
  }
  return activeSettings;
}

function getApiBaseUrl(overrideUrl?: string): string {
  const base = (overrideUrl ?? activeSettings.remoteUrl).trim().replace(/\/+$/, '');
  if (!base) return '/api';
  let parsed: URL;
  try {
    parsed = new URL(base);
  } catch {
    throw new Error('URL da API remota inválida.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Segurança: apenas conexões HTTPS (https://) são permitidas para a API remota.');
  }
  return `${base}/api`;
}

async function remoteRequest<T>(path: string, init?: RequestInit, overrideUrl?: string): Promise<T> {
  const res = await fetch(`${getApiBaseUrl(overrideUrl)}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body instanceof ArrayBuffer || init?.body instanceof Blob
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {})
    }
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `Erro HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const isLocal = () => activeSettings.mode === 'local';

export const api = {
  /** Testa uma URL de servidor opcional antes de salvar */
  testRemoteServer: (remoteUrl: string) =>
    remoteRequest<HealthInfo>('/health', { signal: AbortSignal.timeout(5000) }, remoteUrl),

  health: () => (isLocal() ? localProvider.health() : remoteRequest<HealthInfo>('/health')),

  authStatus: () =>
    isLocal()
      ? localProvider.authStatus()
      : remoteRequest<{ authRequired: boolean; authenticated: boolean }>('/auth/status'),

  login: async (password: string) => {
    if (isLocal()) return { authenticated: true };
    const r = await remoteRequest<{ authenticated: boolean }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password })
    });
    notifyDataChanged();
    return r;
  },

  logout: async () => {
    if (isLocal()) return { ok: true };
    return remoteRequest<{ ok: boolean }>('/auth/logout', { method: 'POST' });
  },

  overview: (days = 7) =>
    isLocal() ? localProvider.overview(days) : remoteRequest<OverviewResponse>(`/overview?days=${days}`),

  listAccounts: () =>
    isLocal() ? localProvider.listAccounts() : remoteRequest<ClashAccount[]>('/accounts'),

  seedDemo: async () => {
    const r = isLocal()
      ? await localProvider.seedDemo()
      : await remoteRequest<ClashAccount[]>('/accounts/seed-demo', { method: 'POST' });
    notifyDataChanged();
    return r;
  },

  createAccount: async (payload: Record<string, unknown>) => {
    const r = isLocal()
      ? await localProvider.createAccount(payload)
      : await remoteRequest<ClashAccount>('/accounts', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
    notifyDataChanged();
    return r;
  },

  updateAccount: async (id: string, patch: Partial<ClashAccount>) => {
    const r = isLocal()
      ? await localProvider.updateAccount(id, patch)
      : await remoteRequest<ClashAccount>(`/accounts/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(patch)
        });
    notifyDataChanged();
    return r;
  },

  deleteAccount: async (id: string) => {
    const r = isLocal()
      ? await localProvider.deleteAccount(id)
      : await remoteRequest<{ ok: boolean }>(`/accounts/${id}`, { method: 'DELETE' });
    notifyDataChanged();
    return r;
  },

  getInsights: (id: string) =>
    isLocal()
      ? localProvider.getInsights(id)
      : remoteRequest<AccountInsightsResponse>(`/accounts/${id}/insights`),

  updateLevels: async (id: string, levels: Record<string, number>) => {
    const r = isLocal()
      ? await localProvider.updateLevels(id, levels)
      : await remoteRequest<ClashAccount>(`/accounts/${id}/levels`, {
          method: 'PATCH',
          body: JSON.stringify({ levels })
        });
    notifyDataChanged();
    return r;
  },

  addUpgrade: async (
    accountId: string,
    payload: {
      entityId: string;
      toLevel?: number;
      durationHours?: number;
      helperAssigned?: boolean;
      note?: string;
    }
  ) => {
    const r = isLocal()
      ? await localProvider.addUpgrade(accountId, payload)
      : await remoteRequest<{ upgrade: ActiveUpgrade; account: ClashAccount }>(
          `/accounts/${accountId}/upgrades`,
          { method: 'POST', body: JSON.stringify(payload) }
        );
    notifyDataChanged();
    return r;
  },

  updateUpgrade: async (accountId: string, upgradeId: string, patch: Partial<ActiveUpgrade>) => {
    const r = isLocal()
      ? await localProvider.updateUpgrade(accountId, upgradeId, patch)
      : await remoteRequest<ClashAccount>(`/accounts/${accountId}/upgrades/${upgradeId}`, {
          method: 'PATCH',
          body: JSON.stringify(patch)
        });
    notifyDataChanged();
    return r;
  },

  completeUpgrade: async (accountId: string, upgradeId: string) => {
    const r = isLocal()
      ? await localProvider.completeUpgrade(accountId, upgradeId)
      : await remoteRequest<ClashAccount>(
          `/accounts/${accountId}/upgrades/${upgradeId}/complete`,
          { method: 'POST' }
        );
    notifyDataChanged();
    return r;
  },

  deleteUpgrade: async (accountId: string, upgradeId: string) => {
    const r = isLocal()
      ? await localProvider.deleteUpgrade(accountId, upgradeId)
      : await remoteRequest<ClashAccount>(`/accounts/${accountId}/upgrades/${upgradeId}`, {
          method: 'DELETE'
        });
    notifyDataChanged();
    return r;
  },

  magicUpgrade: async (
    accountId: string,
    payload: {
      entityId: string;
      itemType: MagicItemType;
      upgradeId?: string;
      targetLevel?: number;
      consumeFromInventory?: boolean;
    }
  ) => {
    const r = isLocal()
      ? await localProvider.magicUpgrade(accountId, payload)
      : await remoteRequest<ClashAccount>(`/accounts/${accountId}/magic-upgrade`, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
    notifyDataChanged();
    return r;
  },

  magicPotion: async (
    accountId: string,
    potionType: 'builder_potion' | 'research_potion' | 'pet_potion'
  ) => {
    const r = isLocal()
      ? await localProvider.magicPotion(accountId, potionType)
      : await remoteRequest<ClashAccount>(`/accounts/${accountId}/magic-potion`, {
          method: 'POST',
          body: JSON.stringify({ potionType })
        });
    notifyDataChanged();
    return r;
  },

  previewJsonStandalone: (rawJson: string) =>
    isLocal()
      ? localProvider.previewJsonStandalone(rawJson)
      : remoteRequest<GameJsonImportPreview>('/import-json/preview', {
          method: 'POST',
          body: JSON.stringify({ rawJson })
        }),

  previewJsonAccount: (accountId: string, rawJson: string) =>
    isLocal()
      ? localProvider.previewJsonAccount(accountId, rawJson)
      : remoteRequest<GameJsonImportPreview>(`/accounts/${accountId}/import-json/preview`, {
          method: 'POST',
          body: JSON.stringify({ rawJson })
        }),

  applyJsonAccount: async (accountId: string, rawJson: string) => {
    const r = isLocal()
      ? await localProvider.applyJsonAccount(accountId, rawJson)
      : await remoteRequest<{ account: ClashAccount; preview: GameJsonImportPreview }>(
          `/accounts/${accountId}/import-json/apply`,
          { method: 'POST', body: JSON.stringify({ rawJson }) }
        );
    notifyDataChanged();
    return r;
  },

  syncCocApi: async (accountId: string) => {
    if (isLocal()) {
      throw new Error(
        'Modo Autônomo (sem servidor): use a Importação do JSON Oficial do jogo acima (100% local e mais completa), ou conecte um servidor opcional em "Conexão & API".'
      );
    }
    const r = await remoteRequest<{
      account: ClashAccount;
      syncedFields: number;
      playerName: string;
    }>(`/accounts/${accountId}/sync-coc-api`, { method: 'POST' });
    notifyDataChanged();
    return r;
  },

  checkServerUpdate: (pagesUrl?: string) => {
    const query = pagesUrl ? `?pagesUrl=${encodeURIComponent(pagesUrl)}` : '';
    return remoteRequest<ServerUpdateCheckResponse>(`/update/check${query}`);
  },

  applyServerUpdate: (pagesUrl?: string) =>
    remoteRequest<{ ok: boolean; version: string; message: string }>('/update/apply', {
      method: 'POST',
      body: JSON.stringify(pagesUrl ? { pagesUrl } : {})
    }),

  /** Baixa o arquivo .ics localmente ou via servidor */
  downloadScheduleIcs: (accountId?: string) => {
    if (!isLocal()) {
      const url = `${getApiBaseUrl()}/schedule.ics${accountId ? `?accountId=${encodeURIComponent(accountId)}` : ''}`;
      window.open(url, '_blank');
      return;
    }
    const ics = localProvider.generateIcsText(accountId);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clash-agenda.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  /** Backup/Restore completo local (útil no APK autônomo) */
  exportLocalBackup: () => localProvider.exportAllBackupJson(),
  importLocalBackup: (rawJson: string) => {
    const count = localProvider.importAllBackupJson(rawJson);
    notifyDataChanged();
    return count;
  },

  /** Copia todas as contas locais para o servidor remoto opcional */
  syncLocalToRemote: async (remoteUrl: string): Promise<number> => {
    const localAccs = await localProvider.listAccounts();
    let pushed = 0;
    for (const acc of localAccs) {
      await remoteRequest<ClashAccount>(
        '/accounts',
        { method: 'POST', body: JSON.stringify(acc) },
        remoteUrl
      );
      pushed++;
    }
    return pushed;
  }
};
