import { createHash, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, renameSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { config, ROOT_DIR } from '../config.js';

export interface OtaVersionManifest {
  version: string;
  buildDate: string;
  bundleUrl: string;
  sha256?: string;
  signatureAlg?: string;
  signature?: string;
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

const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

function validateHttpsOtaUrl(rawUrl: string): { normalized: string; url: URL } {
  const normalized = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('URL do GitHub Pages inválida.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Segurança OTA: apenas URLs HTTPS (https://) são permitidas no auto-update.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Segurança OTA: URLs com credenciais embutidas não são permitidas.');
  }

  const host = parsed.hostname.toLowerCase();
  if (config.allowedOtaHosts.length > 0 && !config.allowedOtaHosts.includes(host)) {
    throw new Error(
      `Segurança OTA: domínio "${host}" não autorizado. Permitidos: ${config.allowedOtaHosts.join(', ')}.`
    );
  }

  return { normalized, url: parsed };
}

function resolveAndValidateBundleUrl(manifest: OtaVersionManifest, base: { normalized: string; url: URL }): string {
  const rawBundle = (manifest.bundleUrl || '').trim();
  if (!rawBundle) {
    throw new Error('Manifesto OTA sem bundleUrl.');
  }

  const resolved = /^https?:\/\//i.test(rawBundle)
    ? new URL(rawBundle)
    : new URL(`${base.normalized}/${rawBundle.replace(/^\/+/, '')}`);

  if (resolved.protocol !== 'https:') {
    throw new Error('Segurança OTA: bundleUrl precisa usar obrigatoriamente HTTPS.');
  }

  const allowedHosts =
    config.allowedOtaHosts.length > 0
      ? config.allowedOtaHosts
      : [base.url.hostname.toLowerCase()];
  const bundleHost = resolved.hostname.toLowerCase();
  if (!allowedHosts.includes(bundleHost)) {
    throw new Error(
      `Segurança OTA: bundleUrl aponta para domínio não autorizado (${bundleHost}). Esperado: ${allowedHosts.join(', ')}.`
    );
  }

  return resolved.toString();
}

function verifyManifestSignatureIfConfigured(manifest: OtaVersionManifest): void {
  if (!config.otaPublicKey) return;

  if (!manifest.signature || manifest.signatureAlg !== 'ECDSA-P256-SHA256') {
    throw new Error(
      'Segurança OTA: servidor configurado com OTA_SIGNING_PUBLIC_KEY exige assinatura ECDSA-P256-SHA256 válida.'
    );
  }

  const canonicalPayload = `coc-panel-ota-v1\n${manifest.version}\n${manifest.sha256}\n${manifest.bundleUrl}`;
  const valid = verify(
    'sha256',
    Buffer.from(canonicalPayload, 'utf8'),
    { key: config.otaPublicKey, dsaEncoding: 'ieee-p1363' },
    Buffer.from(manifest.signature, 'base64')
  );

  if (!valid) {
    throw new Error('Segurança OTA: assinatura digital ECDSA inválida! Atualização bloqueada.');
  }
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
  const rawPagesUrl = (overridePagesUrl || config.githubPagesUrl || '').trim().replace(/\/+$/, '');
  const currentVersion = getLocalFrontendVersion();

  if (!rawPagesUrl) {
    return {
      currentVersion,
      remoteVersion: null,
      hasUpdate: false,
      pagesUrl: '',
      error: 'URL HTTPS do GitHub Pages não configurada (.env GITHUB_PAGES_URL ou informe na interface).'
    };
  }

  let validated: { normalized: string; url: URL };
  try {
    validated = validateHttpsOtaUrl(rawPagesUrl);
  } catch (err) {
    return {
      currentVersion,
      remoteVersion: null,
      hasUpdate: false,
      pagesUrl: rawPagesUrl,
      error: err instanceof Error ? err.message : 'URL OTA rejeitada pela política de segurança.'
    };
  }

  try {
    const manifestUrl = `${validated.normalized}/ota/version.json?t=${Date.now()}`;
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
      pagesUrl: validated.normalized,
      manifest
    };
  } catch (err) {
    return {
      currentVersion,
      remoteVersion: null,
      hasUpdate: false,
      pagesUrl: validated.normalized,
      error: err instanceof Error ? err.message : 'Falha ao consultar atualizações no GitHub.'
    };
  }
}

/**
 * Baixa o bundle.zip mais recente via HTTPS no domínio autorizado, EXIGE SHA-256 válido
 * (e assinatura ECDSA se OTA_SIGNING_PUBLIC_KEY estiver configurada), protege contra Zip-Slip
 * e atualiza atomicamente o frontend estático servido pelo servidor desktop localhost (client/dist).
 */
export async function applyLocalhostFrontendUpdate(
  overridePagesUrl?: string
): Promise<{ ok: boolean; version: string; message: string }> {
  const check = await checkLocalhostUpdate(overridePagesUrl);
  if (check.error || !check.manifest) {
    throw new Error(check.error || 'Manifesto de atualização indisponível.');
  }

  if (!check.manifest.sha256 || !SHA256_HEX_RE.test(check.manifest.sha256)) {
    throw new Error('Segurança OTA: manifesto sem hash SHA-256 válido (obrigatório).');
  }

  const base = validateHttpsOtaUrl(check.pagesUrl);
  const bundleUrl = resolveAndValidateBundleUrl(check.manifest, base);

  // Valida assinatura assimétrica ECDSA P-256 (quando configurada) antes mesmo de baixar o ZIP
  verifyManifestSignatureIfConfigured(check.manifest);

  const res = await fetch(bundleUrl, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) {
    throw new Error(`Falha ao baixar bundle OTA (HTTP ${res.status}).`);
  }

  const zipBuf = Buffer.from(await res.arrayBuffer());
  const actualSha = createHash('sha256').update(zipBuf).digest('hex');
  if (actualSha.toLowerCase() !== check.manifest.sha256.toLowerCase()) {
    throw new Error('Falha na verificação de integridade SHA-256 do bundle baixado.');
  }

  const tmpDir = resolve(ROOT_DIR, 'data/_ota_staging');
  const zipPath = resolve(tmpDir, 'bundle.zip');
  const extractDir = resolve(tmpDir, 'extracted');

  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(extractDir, { recursive: true });
  writeFileSync(zipPath, zipBuf);

  // Extração segura contra Zip-Slip (valida caminho canônico de cada entrada antes de gravar)
  const safeExtractPy = `
import os, sys, zipfile
zip_path, dest_dir = sys.argv[1], os.path.realpath(sys.argv[2])
with zipfile.ZipFile(zip_path, 'r') as zf:
    for info in zf.infolist():
        if info.is_dir():
            continue
        target = os.path.realpath(os.path.join(dest_dir, info.filename))
        if not (target == dest_dir or target.startswith(dest_dir + os.sep)):
            raise RuntimeError(f"Zip-Slip bloqueado: {info.filename}")
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with zf.open(info, 'r') as src, open(target, 'wb') as dst:
            dst.write(src.read())
`;

  const ext = spawnSync('python3', ['-c', safeExtractPy, zipPath, extractDir], { encoding: 'utf8' });

  if (ext.status !== 0 || !existsSync(resolve(extractDir, 'index.html'))) {
    rmSync(tmpDir, { recursive: true, force: true });
    throw new Error(
      `Falha ao extrair bundle.zip com segurança: ${(ext.stderr || '').trim() || 'index.html não encontrado'}`
    );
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
