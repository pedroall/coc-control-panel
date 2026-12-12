import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, renameSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { config, ROOT_DIR } from '../config.js';

export interface OtaVersionManifest {
  version: string;
  buildDate: string;
  bundleUrl: string;
  sha256?: string;
  releaseNotes?: string;
}

export interface LocalhostUpdateCheck {
  currentVersion: string;
  remoteVersion: string | null;
  hasUpdate: boolean;
  pagesUrl: string;
  manifest?: OtaVersionManifest;
  error?: string;
}

export function getLocalFrontendVersion(): string {
  const localManifestPath = resolve(ROOT_DIR, 'client/dist/ota/version.json');
  if (existsSync(localManifestPath)) {
    try {
      const m = JSON.parse(readFileSync(localManifestPath, 'utf8')) as Partial<OtaVersionManifest>;
      if (m.version) return m.version;
    } catch {
      // fallback
    }
  }
  try {
    const pkg = JSON.parse(readFileSync(resolve(ROOT_DIR, 'package.json'), 'utf8')) as {
      version?: string;
    };
    return pkg.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

export async function checkLocalhostUpdate(overridePagesUrl?: string): Promise<LocalhostUpdateCheck> {
  const pagesUrl = (overridePagesUrl || config.githubPagesUrl || '').trim().replace(/\/+$/, '');
  const currentVersion = getLocalFrontendVersion();

  if (!pagesUrl) {
    return {
      currentVersion,
      remoteVersion: null,
      hasUpdate: false,
      pagesUrl: '',
      error: 'URL do GitHub Pages não configurada (.env GITHUB_PAGES_URL ou informe na interface).'
    };
  }

  try {
    const manifestUrl = `${pagesUrl}/ota/version.json?t=${Date.now()}`;
    const res = await fetch(manifestUrl, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ao consultar ${manifestUrl}`);
    }
    const manifest = (await res.json()) as OtaVersionManifest;
    const hasUpdate = Boolean(manifest.version && manifest.version !== currentVersion);
    return {
      currentVersion,
      remoteVersion: manifest.version,
      hasUpdate,
      pagesUrl,
      manifest
    };
  } catch (err) {
    return {
      currentVersion,
      remoteVersion: null,
      hasUpdate: false,
      pagesUrl,
      error: err instanceof Error ? err.message : 'Falha ao consultar atualizações no GitHub.'
    };
  }
}

/**
 * Baixa o bundle.zip mais recente do GitHub Pages / GitHub Releases, valida SHA-256 (se presente)
 * e atualiza atomicamente o frontend estático servido pelo servidor desktop localhost (client/dist).
 */
export async function applyLocalhostFrontendUpdate(
  overridePagesUrl?: string
): Promise<{ ok: boolean; version: string; message: string }> {
  const check = await checkLocalhostUpdate(overridePagesUrl);
  if (check.error || !check.manifest) {
    throw new Error(check.error || 'Manifesto de atualização indisponível.');
  }

  const bundleUrl = check.manifest.bundleUrl.startsWith('http')
    ? check.manifest.bundleUrl
    : `${check.pagesUrl}/${check.manifest.bundleUrl.replace(/^\/+/, '')}`;

  const res = await fetch(bundleUrl, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) {
    throw new Error(`Falha ao baixar bundle OTA (HTTP ${res.status}).`);
  }

  const zipBuf = Buffer.from(await res.arrayBuffer());
  if (check.manifest.sha256) {
    const actualSha = createHash('sha256').update(zipBuf).digest('hex');
    if (actualSha.toLowerCase() !== check.manifest.sha256.toLowerCase()) {
      throw new Error('Falha na verificação de integridade SHA-256 do bundle baixado.');
    }
  }

  const tmpDir = resolve(ROOT_DIR, 'data/_ota_staging');
  const zipPath = resolve(tmpDir, 'bundle.zip');
  const extractDir = resolve(tmpDir, 'extracted');

  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(extractDir, { recursive: true });
  writeFileSync(zipPath, zipBuf);

  const hasUnzip = spawnSync('which', ['unzip']).status === 0;
  const ext = hasUnzip
    ? spawnSync('unzip', ['-q', '-o', zipPath, '-d', extractDir], { encoding: 'utf8' })
    : spawnSync('python3', ['-m', 'zipfile', '-e', zipPath, extractDir], { encoding: 'utf8' });

  if (ext.status !== 0 || !existsSync(resolve(extractDir, 'index.html'))) {
    rmSync(tmpDir, { recursive: true, force: true });
    throw new Error('Falha ao extrair bundle.zip (index.html não encontrado).');
  }

  // Salva o manifesto da versão dentro do dist atualizado
  mkdirSync(resolve(extractDir, 'ota'), { recursive: true });
  writeFileSync(resolve(extractDir, 'ota/version.json'), JSON.stringify(check.manifest, null, 2));

  const targetDist = resolve(ROOT_DIR, 'client/dist');
  const backupDist = resolve(ROOT_DIR, 'data/_ota_backup_dist');
  rmSync(backupDist, { recursive: true, force: true });

  if (existsSync(targetDist)) {
    renameSync(targetDist, backupDist);
  }
  try {
    renameSync(extractDir, targetDist);
    rmSync(backupDist, { recursive: true, force: true });
  } catch (err) {
    if (existsSync(backupDist)) renameSync(backupDist, targetDist);
    throw err;
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  return {
    ok: true,
    version: check.manifest.version,
    message: `Frontend do servidor localhost atualizado para v${check.manifest.version}! Recarregue a página.`
  };
}
