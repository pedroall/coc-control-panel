#!/usr/bin/env node
/**
 * Gera um par de chaves assimétricas ECDSA P-256 (SHA-256) para assinar manifestos OTA (ota/version.json).
 * - Chave privada: certs/ota-signing-private.pem (NUNCA versionar no Git; cadastrar no GitHub Secret OTA_SIGNING_PRIVATE_KEY)
 * - Chave pública: certs/ota-signing-public.pem (pode ser embutida no APK/Servidor via OTA_SIGNING_PUBLIC_KEY / VITE_OTA_PUBLIC_KEY)
 */
import { generateKeyPairSync } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const CERTS_DIR = resolve(ROOT_DIR, 'certs');
const PRIV_PATH = resolve(CERTS_DIR, 'ota-signing-private.pem');
const PUB_PATH = resolve(CERTS_DIR, 'ota-signing-public.pem');

mkdirSync(CERTS_DIR, { recursive: true });

if (existsSync(PRIV_PATH) && existsSync(PUB_PATH) && !process.argv.includes('--force')) {
  console.log(`[OTA Keygen] Par de chaves já existe em:\n  Privada: ${PRIV_PATH}\n  Pública: ${PUB_PATH}`);
  console.log('Use --force para gerar novas chaves.');
  process.exit(0);
}

const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

writeFileSync(PRIV_PATH, privateKey, 'utf8');
writeFileSync(PUB_PATH, publicKey, 'utf8');
try {
  chmodSync(PRIV_PATH, 0o600);
} catch {
  // ignora
}

console.log('\n===============================================================');
console.log(' CHAVES ASSIMÉTRICAS OTA (ECDSA P-256) GERADAS COM SUCESSO');
console.log(` Privada (SECRETA): ${PRIV_PATH}`);
console.log(` Pública (EMBED):   ${PUB_PATH}`);
console.log('---------------------------------------------------------------');
console.log(' Para ativar assinatura obrigatória no GitHub Actions + APK:');
console.log(' 1) GitHub Repo → Settings → Secrets → Actions → New secret:');
console.log('    Nome:  OTA_SIGNING_PRIVATE_KEY');
console.log('    Valor: conteúdo de certs/ota-signing-private.pem');
console.log(' 2) GitHub Repo → Settings → Variables → Actions → New variable:');
console.log('    Nome:  OTA_SIGNING_PUBLIC_KEY');
console.log('    Valor: conteúdo de certs/ota-signing-public.pem');
console.log(' 3) No .env local, adicione OTA_SIGNING_PUBLIC_KEY (em 1 linha com \\n)');
console.log('    antes de compilar o APK Release (npm run android:apk).');
console.log('===============================================================\n');
