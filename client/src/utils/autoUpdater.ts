import { api, getConnectionSettings } from '../api/client';
import { getDefaultGithubPagesUrl, isCapacitorNative } from '../api/connectionConfig';

export type AppTarget = 'apk' | 'localhost' | 'github-pages' | 'pwa';

export interface OtaManifest {
  version: string;
  buildDate: string;
  bundleUrl: string;
  sha256?: string;
  signatureAlg?: string;
  signature?: string;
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

const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

export function getPinnedOtaHosts(): string[] {
  if (typeof __ALLOWED_OTA_HOSTS__ !== 'undefined' && Array.isArray(__ALLOWED_OTA_HOSTS__)) {
    return __ALLOWED_OTA_HOSTS__.map((h) => h.trim().toLowerCase()).filter(Boolean);
  }
  const def = getDefaultGithubPagesUrl();
  if (def) {
    try {
      const parsed = new URL(def);
      if (parsed.protocol === 'https:' && parsed.hostname) {
        return [parsed.hostname.toLowerCase()];
      }
    } catch {
      // ignora
    }
  }
  return [];
}

export function getEmbeddedOtaPublicKey(): string {
  return typeof __OTA_PUBLIC_KEY__ !== 'undefined' ? __OTA_PUBLIC_KEY__.trim() : '';
}

export function isOtaSignatureEnforced(): boolean {
  return getEmbeddedOtaPublicKey().length > 0;
}

/**
 * Valida estritamente URLs de atualização OTA:
 * 1) Exige protocolo https:// (bloqueia HTTP cleartext / MitM)
 * 2) Quando há host fixado no build (ex.: pedroall.github.io), bloqueia domínios não autorizados.
 */
export function validateOtaPagesUrl(rawUrl: string): { ok: true; normalized: string; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { ok: false, error: 'URL do GitHub Pages não configurada.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'URL do GitHub Pages inválida.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Segurança OTA: apenas URLs HTTPS (https://) são permitidas para atualizações.'
    };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Segurança OTA: credenciais embutidas na URL não são permitidas.' };
  }

  const allowedHosts = getPinnedOtaHosts();
  const host = parsed.hostname.toLowerCase();
  if (allowedHosts.length > 0 && !allowedHosts.includes(host)) {
    return {
      ok: false,
      error: `Segurança OTA: domínio "${host}" bloqueado. Este build aceita apenas: ${allowedHosts.join(', ')}.`
    };
  }

  return { ok: true, normalized: trimmed, url: parsed };
}

/**
 * Resolve e valida o bundleUrl do manifesto:
 * exige HTTPS e o mesmo host confiável do pagesUrl (ou lista de hosts permitidos).
 */
function resolveAndValidateBundleUrl(manifest: OtaManifest, pagesUrl: string): string {
  const baseCheck = validateOtaPagesUrl(pagesUrl);
  if (!baseCheck.ok) {
    throw new Error(baseCheck.error);
  }

  const rawBundle = (manifest.bundleUrl || '').trim();
  if (!rawBundle) {
    throw new Error('Manifesto OTA sem bundleUrl.');
  }

  let resolved: URL;
  if (/^https?:\/\//i.test(rawBundle)) {
    resolved = new URL(rawBundle);
  } else {
    const cleanRel = rawBundle.replace(/^\/+/, '');
    resolved = new URL(`${baseCheck.normalized}/${cleanRel}`);
  }

  if (resolved.protocol !== 'https:') {
    throw new Error('Segurança OTA: bundleUrl precisa usar obrigatoriamente HTTPS.');
  }

  const allowedHosts = getPinnedOtaHosts();
  const expectedHosts = allowedHosts.length > 0 ? allowedHosts : [baseCheck.url.hostname.toLowerCase()];
  const bundleHost = resolved.hostname.toLowerCase();
  if (!expectedHosts.includes(bundleHost)) {
    throw new Error(
      `Segurança OTA: bundleUrl aponta para domínio não autorizado (${bundleHost}). Esperado: ${expectedHosts.join(', ')}.`
    );
  }

  return resolved.toString();
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function base64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64.trim());
  const buf = new ArrayBuffer(bin.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Verifica assinatura criptográfica assimétrica ECDSA P-256 (SHA-256) sobre o manifesto OTA
 * quando uma chave pública foi embutida no build (__OTA_PUBLIC_KEY__).
 */
async function verifyManifestAsymmetricSignature(manifest: OtaManifest): Promise<void> {
  const publicKeyPem = getEmbeddedOtaPublicKey();
  if (!publicKeyPem) return;

  if (!manifest.signature || manifest.signatureAlg !== 'ECDSA-P256-SHA256') {
    throw new Error(
      'Segurança OTA: este build exige assinatura criptográfica ECDSA-P256-SHA256 válida no manifesto.'
    );
  }

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Segurança OTA: WebCrypto indisponível para validar assinatura digital.');
  }

  const key = await crypto.subtle.importKey(
    'spki',
    pemToArrayBuffer(publicKeyPem),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify']
  );

  const canonicalPayload = `coc-panel-ota-v1\n${manifest.version}\n${manifest.sha256}\n${manifest.bundleUrl}`;
  const payloadBytes = new TextEncoder().encode(canonicalPayload);
  const sigBytes = base64ToUint8Array(manifest.signature);

  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    sigBytes,
    payloadBytes
  );

  if (!valid) {
    throw new Error('Segurança OTA: assinatura digital ECDSA inválida! Atualização bloqueada.');
  }
}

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
 * Verifica se há uma nova versão publicada no GitHub Pages ou no Service Worker.
 */
export async function checkForAppUpdate(overridePagesUrl?: string): Promise<UpdateCheckResult> {
  const target = getAppTarget();
  const pagesUrl = resolveConfiguredPagesUrl(overridePagesUrl);
  const currentVersion = getBuildVersion();

  // 1) Localhost Desktop conectado ao servidor próprio
  if (target === 'localhost') {
    if (pagesUrl) {
      const checkUrl = validateOtaPagesUrl(pagesUrl);
      if (!checkUrl.ok) {
        return {
          target,
          available: false,
          currentVersion,
          remoteVersion: null,
          pagesUrl,
          error: checkUrl.error
        };
      }
    }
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

  // 2) APK Android (Capacitor) — lê o manifesto OTA hospedado em HTTPS no domínio autorizado
  if (target === 'apk') {
    if (!pagesUrl) {
      return {
        target,
        available: false,
        currentVersion,
        remoteVersion: null,
        pagesUrl: '',
        error:
          'Informe a URL HTTPS do seu GitHub Pages abaixo para o APK baixar atualizações automaticamente.'
      };
    }

    const urlCheck = validateOtaPagesUrl(pagesUrl);
    if (!urlCheck.ok) {
      return {
        target,
        available: false,
        currentVersion,
        remoteVersion: null,
        pagesUrl,
        error: urlCheck.error
      };
    }

    try {
      const url = `${urlCheck.normalized}/ota/version.json?t=${Date.now()}`;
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
        pagesUrl: urlCheck.normalized,
        manifest
      };
    } catch (err) {
      return {
        target,
        available: false,
        currentVersion,
        remoteVersion: null,
        pagesUrl: urlCheck.normalized,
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

    let manifestUrl = `./ota/version.json?t=${Date.now()}`;
    if (pagesUrl) {
      const urlCheck = validateOtaPagesUrl(pagesUrl);
      if (!urlCheck.ok) {
        return {
          target,
          available: false,
          currentVersion,
          remoteVersion: null,
          pagesUrl,
          error: urlCheck.error
        };
      }
      manifestUrl = `${urlCheck.normalized}/ota/version.json?t=${Date.now()}`;
    }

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
    if (!check.manifest.sha256 || !SHA256_HEX_RE.test(check.manifest.sha256)) {
      throw new Error('Manifesto OTA sem hash SHA-256 válido (64 caracteres hex obrigatórios no Android).');
    }

    const bundleUrl = resolveAndValidateBundleUrl(check.manifest, check.pagesUrl);

    onStatus?.('Validando integridade e assinatura do manifesto...');
    await verifyManifestAsymmetricSignature(check.manifest);

    onStatus?.(`Baixando v${check.manifest.version} via HTTPS...`);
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
