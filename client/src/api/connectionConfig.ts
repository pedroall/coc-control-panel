export type ExecutionMode = 'local' | 'remote';

export interface ConnectionSettings {
  mode: ExecutionMode;
  /** URL base opcional do servidor remoto (ex: https://10.234.116.108:8443). Vazio = mesma origem */
  remoteUrl: string;
  /** URL base do GitHub Pages (ex: https://usuario.github.io/clash_of_clans_control_panel) usada para OTA e updates */
  githubPagesUrl: string;
}

const STORAGE_KEY = 'coc_panel_connection_v1';

export function getDefaultGithubPagesUrl(): string {
  const buildDefault =
    typeof __DEFAULT_PAGES_URL__ !== 'undefined' ? __DEFAULT_PAGES_URL__.trim().replace(/\/+$/, '') : '';
  if (buildDefault) return buildDefault;

  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
    // Em GitHub Pages, o caminho base costuma ser /<repo>/ ou /
    const parts = window.location.pathname.split('/').filter(Boolean);
    const repoPrefix = parts.length > 0 ? `/${parts[0]}` : '';
    return `${window.location.origin}${repoPrefix}`;
  }
  return '';
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function loadConnectionSettings(): ConnectionSettings {
  const defaultPages = getDefaultGithubPagesUrl();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ConnectionSettings>;
      if (parsed.mode === 'local' || parsed.mode === 'remote') {
        const savedPages =
          typeof parsed.githubPagesUrl === 'string'
            ? parsed.githubPagesUrl.trim().replace(/\/+$/, '')
            : '';
        return {
          mode: parsed.mode,
          remoteUrl:
            typeof parsed.remoteUrl === 'string' ? parsed.remoteUrl.trim().replace(/\/+$/, '') : '',
          githubPagesUrl: savedPages || defaultPages
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  // No APK nativo (Capacitor), inicia sempre 100% autônomo sem depender de API externa!
  if (isCapacitorNative()) {
    return { mode: 'local', remoteUrl: '', githubPagesUrl: defaultPages };
  }

  // No navegador, inicia em modo autônomo até detectar servidor (ou escolha do usuário)
  return { mode: 'local', remoteUrl: '', githubPagesUrl: defaultPages };
}

export function saveConnectionSettings(settings: ConnectionSettings): ConnectionSettings {
  const clean: ConnectionSettings = {
    mode: settings.mode,
    remoteUrl: settings.remoteUrl.trim().replace(/\/+$/, ''),
    githubPagesUrl: (settings.githubPagesUrl || '').trim().replace(/\/+$/, '')
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
  return clean;
}

export function hasSavedConnectionPreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}
