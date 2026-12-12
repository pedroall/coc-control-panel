import { api, getConnectionSettings } from '../api/client';
import { getDefaultGithubPagesUrl, isCapacitorNative } from '../api/connectionConfig';

export type AppTarget = 'apk' | 'localhost' | 'github-pages' | 'pwa';

export interface OtaManifest {
  version: string;
  buildDate: string;
  bundleUrl: string;
  sha256?: string;
  releaseNotes?: string;
}

export interface UpdateCheckResult {
  target: AppTarget;
  available: boolean;
  currentVersion: string;
  remoteVersion: string | null;
  pagesUrl: string;
  manifest?: OtaManifest;
  swWaiting?: boolean;
  error?: string;
}

let swRegistration: ServiceWorkerRegistration | null = null;
let initialized = false;
let activeOtaVersion: string | null = null;

export function getAppTarget(): AppTarget {
  if (isCapacitorNative()) return 'apk';
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host.endsWith('.github.io')) return 'github-pages';
    if (getConnectionSettings().mode === 'remote') return 'localhost';
  }
  return 'pwa';
}

export function getTargetLabelPt(target: AppTarget): string {
  switch (target) {
    case 'apk':
      return 'APK Android (OTA via GitHub)';
    case 'localhost':
      return 'Servidor Localhost Desktop';
    case 'github-pages':
      return 'GitHub Pages + PWA';
    default:
      return 'Web App / PWA';
  }
}

export function getBuildVersion(): string {
  if (activeOtaVersion) return activeOtaVersion;
  return typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
}

export function resolveConfiguredPagesUrl(overridePagesUrl?: string): string {
  const fromOverride = (overridePagesUrl ?? '').trim().replace(/\/+$/, '');
  if (fromOverride) return fromOverride;
  const fromSettings = (getConnectionSettings().githubPagesUrl || '').trim().replace(/\/+$/, '');
  if (fromSettings) return fromSettings;
  return getDefaultGithubPagesUrl();
}

function resolveBundleUrl(manifest: OtaManifest, pagesUrl: string): string {
  if (manifest.bundleUrl.startsWith('http://') || manifest.bundleUrl.startsWith('https://')) {
    return manifest.bundleUrl;
  }
  const cleanBase = pagesUrl.replace(/\/+$/, '');
  const cleanRel = manifest.bundleUrl.replace(/^\/+/, '');
  return `${cleanBase}/${cleanRel}`;
}

/**
 * Inicializa o sistema de atualização automática para o alvo atual:
 * - APK Android: confirma boot saudável ao CapacitorUpdater (evita rollback) e verifica OTA no GitHub.
 * - PWA / GitHub Pages / Localhost: registra Service Worker e escuta novas versões em segundo plano.
 */
export async function initAutoUpdater(
  onUpdateDetected?: (result: UpdateCheckResult) => void
): Promise<void> {
  if (initialized) return;
  initialized = true;

  if (isCapacitorNative()) {
    try {
      const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
      await CapacitorUpdater.notifyAppReady();
      const cur = await CapacitorUpdater.current();
      if (cur?.bundle?.version && cur.bundle.version !== 'builtin') {
        activeOtaVersion = cur.bundle.version;
      }
    } catch {
      // ignora se plugin ainda não estiver sincronizado em ambiente web
    }
  } else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      swRegistration = reg;

      const notifySwReady = () => {
        if (reg.waiting && onUpdateDetected) {
          onUpdateDetected({
            target: getAppTarget(),
            available: true,
            currentVersion: getBuildVersion(),
            remoteVersion: 'nova versão PWA',
            pagesUrl: resolveConfiguredPagesUrl(),
            swWaiting: true
          });
        }
      };

      if (reg.waiting) notifySwReady();

      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            notifySwReady();
          }
        });
      });

      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
    } catch {
      // ignora falha de registro em ambientes sem suporte a SW
    }
  }

  // Checagem silenciosa em segundo plano após o carregamento inicial
  setTimeout(async () => {
    try {
      const result = await checkForAppUpdate();
      if (result.available && onUpdateDetected) {
        onUpdateDetected(result);
      }
    } catch {
      // checagem silenciosa não deve incomodar o usuário se estiver offline
    }
  }, 2500);
}

/**
 * Verifica se há uma nova versão publicada no GitHub Pages / Releases ou no Service Worker.
 */
export async function checkForAppUpdate(overridePagesUrl?: string): Promise<UpdateCheckResult> {
  const target = getAppTarget();
  const pagesUrl = resolveConfiguredPagesUrl(overridePagesUrl);
  const currentVersion = getBuildVersion();

  // 1) Localhost Desktop conectado ao servidor próprio
  if (target === 'localhost') {
    try {
      const serverCheck = await api.checkServerUpdate(pagesUrl || undefined);
      return {
        target,
        available: serverCheck.hasUpdate,
        currentVersion: serverCheck.currentVersion || currentVersion,
        remoteVersion: serverCheck.remoteVersion,
        pagesUrl: serverCheck.pagesUrl || pagesUrl,
        manifest: serverCheck.manifest,
        error: serverCheck.error
      };
    } catch (err) {
      return {
        target,
        available: false,
        currentVersion,
        remoteVersion: null,
        pagesUrl,
        error: err instanceof Error ? err.message : 'Falha ao consultar servidor localhost.'
      };
    }
  }

  // 2) APK Android (Capacitor) — lê o manifesto OTA hospedado no GitHub Pages
  if (target === 'apk') {
    if (!pagesUrl) {
      return {
        target,
        available: false,
        currentVersion,
        remoteVersion: null,
        pagesUrl: '',
        error:
          'Informe a URL do seu GitHub Pages abaixo para o APK baixar atualizações automaticamente.'
      };
    }

    try {
      const url = `${pagesUrl}/ota/version.json?t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ao acessar ${url}`);
      }
      const manifest = (await res.json()) as OtaManifest;
      const available = Boolean(manifest.version && manifest.version !== currentVersion);
      return {
        target,
        available,
        currentVersion,
        remoteVersion: manifest.version || null,
        pagesUrl,
        manifest
      };
    } catch (err) {
      return {
        target,
        available: false,
        currentVersion,
        remoteVersion: null,
        pagesUrl,
        error:
          err instanceof Error
            ? `Não foi possível verificar no GitHub: ${err.message}`
            : 'Sem conexão com o GitHub Pages.'
      };
    }
  }

  // 3) GitHub Pages & PWA — atualiza Service Worker e consulta ota/version.json
  try {
    if (swRegistration) {
      await swRegistration.update().catch(() => {});
      if (swRegistration.waiting) {
        return {
          target,
          available: true,
          currentVersion,
          remoteVersion: 'nova versão pronta',
          pagesUrl,
          swWaiting: true
        };
      }
    }

    const manifestUrl = pagesUrl
      ? `${pagesUrl}/ota/version.json?t=${Date.now()}`
      : `./ota/version.json?t=${Date.now()}`;
    const res = await fetch(manifestUrl, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
    if (!res.ok) {
      return {
        target,
        available: false,
        currentVersion,
        remoteVersion: currentVersion,
        pagesUrl
      };
    }
    const manifest = (await res.json()) as OtaManifest;
    const available = Boolean(manifest.version && manifest.version !== currentVersion);
    return {
      target,
      available,
      currentVersion,
      remoteVersion: manifest.version || null,
      pagesUrl,
      manifest
    };
  } catch {
    return {
      target,
      available: false,
      currentVersion,
      remoteVersion: null,
      pagesUrl
    };
  }
}

/**
 * Aplica a atualização automaticamente conforme a plataforma (APK OTA, Localhost, PWA ou GitHub Pages).
 */
export async function applyAppUpdate(
  check: UpdateCheckResult,
  onStatus?: (msg: string) => void
): Promise<void> {
  if (check.target === 'apk') {
    if (!check.manifest) {
      throw new Error('Manifesto OTA não encontrado. Clique em Verificar primeiro.');
    }
    if (!check.manifest.sha256) {
      throw new Error('Manifesto OTA sem hash SHA-256 (checksum obrigatório no Android).');
    }
    const bundleUrl = resolveBundleUrl(check.manifest, check.pagesUrl);
    onStatus?.(`Baixando v${check.manifest.version} do GitHub...`);
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    const downloaded = await CapacitorUpdater.download({
      url: bundleUrl,
      version: check.manifest.version,
      checksum: check.manifest.sha256
    });
    onStatus?.('Extraindo e aplicando atualização OTA...');
    await CapacitorUpdater.set(downloaded);
    return;
  }

  if (check.target === 'localhost') {
    onStatus?.('Baixando bundle do GitHub no servidor localhost...');
    await api.applyServerUpdate(check.pagesUrl || undefined);
    onStatus?.('Atualizado! Recarregando painel...');
    window.location.reload();
    return;
  }

  // PWA / GitHub Pages
  onStatus?.('Aplicando nova versão do PWA...');
  if (swRegistration?.waiting) {
    swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    return;
  }
  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  }
  window.location.reload();
}
