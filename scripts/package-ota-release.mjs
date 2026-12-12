#!/usr/bin/env node
/**
 * Empacota client/dist em client/dist/ota/bundle.zip e gera client/dist/ota/version.json
 * com hash SHA-256 (e assinatura assimétrica ECDSA P-256 quando OTA_SIGNING_PRIVATE_KEY estiver configurada)
 * para atualização automática em:
 *   - APK Android (@capgo/capacitor-updater)
 *   - Servidor Desktop Localhost (server/src/services/selfUpdateService.ts)
 *   - GitHub Pages & PWA
 */
import { createHash, sign } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const DIST_DIR = resolve(ROOT_DIR, 'client/dist');
const OTA_DIR = resolve(DIST_DIR, 'ota');
const BUNDLE_ZIP = resolve(OTA_DIR, 'bundle.zip');
const MANIFEST_PATH = resolve(OTA_DIR, 'version.json');

if (!existsSync(resolve(DIST_DIR, 'index.html'))) {
  console.error('[OTA Pack] Erro: client/dist/index.html não encontrado. Rode o build do client primeiro.');
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(resolve(ROOT_DIR, 'client/package.json'), 'utf8'));
const version = (process.env.OTA_VERSION || process.env.VITE_APP_VERSION || pkg.version || '1.0.0').trim();
const bundleUrl = (process.env.OTA_BUNDLE_URL || 'ota/bundle.zip').trim();
const releaseNotes = (
  process.env.OTA_RELEASE_NOTES || `Atualização automática v${version} publicada via GitHub.`
).trim();

// Garante arquivo .nojekyll para o GitHub Pages servir todos os assets sem filtro Jekyll
writeFileSync(resolve(DIST_DIR, '.nojekyll'), '');

rmSync(OTA_DIR, { recursive: true, force: true });
mkdirSync(OTA_DIR, { recursive: true });

// Usa python3 (zipfile nativo) para garantir que index.html fique na raiz do bundle.zip (sem pasta ota/)
const pyZipScript = `
import os, sys, zipfile
dist_dir, out_zip = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out_zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for root, dirs, files in os.walk(dist_dir):
        rel_root = os.path.relpath(root, dist_dir)
        if rel_root == 'ota' or rel_root.startswith('ota' + os.sep):
            continue
        dirs[:] = [d for d in dirs if not (rel_root == '.' and d == 'ota')]
        for f in sorted(files):
            if f == '.nojekyll':
                continue
            full = os.path.join(root, f)
            arc = f if rel_root == '.' else os.path.join(rel_root, f)
            zf.write(full, arc)
`;

const py = spawnSync('python3', ['-c', pyZipScript, DIST_DIR, BUNDLE_ZIP], {
  encoding: 'utf8'
});

if (py.status !== 0) {
  const z = spawnSync('zip', ['-r', '-q', BUNDLE_ZIP, '.', '-x', 'ota/*', '.nojekyll'], {
    cwd: DIST_DIR,
    encoding: 'utf8'
  });
  if (z.status !== 0) {
    console.error('[OTA Pack] Falha ao gerar bundle.zip:', py.stderr || z.stderr);
    process.exit(1);
  }
}

const zipBytes = readFileSync(BUNDLE_ZIP);
const sha256 = createHash('sha256').update(zipBytes).digest('hex');
const sizeKb = (statSync(BUNDLE_ZIP).size / 1024).toFixed(1);

// Assinatura assimétrica ECDSA P-256 (SHA-256 / IEEE-P1363 compatível com WebCrypto e Node)
function loadPrivateSigningKey() {
  const envKey = (process.env.OTA_SIGNING_PRIVATE_KEY || '').trim();
  if (envKey) {
    return envKey.replace(/\\n/g, '\n');
  }
  const localKeyPath = resolve(ROOT_DIR, 'certs/ota-signing-private.pem');
  if (existsSync(localKeyPath)) {
    return readFileSync(localKeyPath, 'utf8').trim();
  }
  return '';
}

const manifest = {
  version,
  buildDate: new Date().toISOString(),
  bundleUrl,
  sha256,
  releaseNotes
};

const privateKeyPem = loadPrivateSigningKey();
if (privateKeyPem) {
  const canonicalPayload = `coc-panel-ota-v1\n${version}\n${sha256}\n${bundleUrl}`;
  const sigBuf = sign('sha256', Buffer.from(canonicalPayload, 'utf8'), {
    key: privateKeyPem,
    dsaEncoding: 'ieee-p1363'
  });
  manifest.signatureAlg = 'ECDSA-P256-SHA256';
  manifest.signature = sigBuf.toString('base64');
} else if ((process.env.OTA_REQUIRE_SIGNATURE || '').toLowerCase() === 'true') {
  console.error('[OTA Pack] Erro: OTA_REQUIRE_SIGNATURE=true mas OTA_SIGNING_PRIVATE_KEY não foi encontrada.');
  process.exit(1);
}

writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');

console.log(`[OTA Pack] Bundle gerado com sucesso!`);
console.log(`  Versão:     v${version}`);
console.log(`  Arquivo:    ${BUNDLE_ZIP} (${sizeKb} KB)`);
console.log(`  SHA-256:    ${sha256}`);
console.log(`  Assinatura: ${manifest.signature ? 'ECDSA-P256-SHA256 (assinado)' : 'Não configurada (opcional: npm run ota:keygen)'}`);
console.log(`  Manifest:   ${MANIFEST_PATH}`);
