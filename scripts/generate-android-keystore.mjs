#!/usr/bin/env node
/**
 * Gera uma keystore privada RSA-4096 para assinatura de APKs Release (debuggable=false)
 * em certs/android-release.keystore (gitignored) e grava client/android/keystore.properties (gitignored).
 */
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const CERTS_DIR = resolve(ROOT_DIR, 'certs');
const KEYSTORE_PATH = resolve(CERTS_DIR, 'android-release.keystore');
const PROPS_PATH = resolve(ROOT_DIR, 'client/android/keystore.properties');

function findKeytool() {
  const candidates = [
    process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin/keytool') : null,
    '/usr/lib/jvm/java-21-openjdk-amd64/bin/keytool',
    '/usr/lib/jvm/java-17-openjdk-amd64/bin/keytool',
    'keytool'
  ].filter(Boolean);

  for (const bin of candidates) {
    if (bin === 'keytool' || existsSync(bin)) return bin;
  }
  return 'keytool';
}

mkdirSync(CERTS_DIR, { recursive: true });

if (existsSync(KEYSTORE_PATH) && existsSync(PROPS_PATH) && !process.argv.includes('--force')) {
  console.log(`[Android Keystore] Keystore release já existe em: ${KEYSTORE_PATH}`);
  console.log(`[Android Keystore] Propriedades já configuradas em: ${PROPS_PATH}`);
  console.log('Use --force somente se quiser substituir (Atenção: trocar a chave exige desinstalar o APK anterior).');
  process.exit(0);
}
if (existsSync(KEYSTORE_PATH)) {
  rmSync(KEYSTORE_PATH, { force: true });
}

// Hex garante senha forte 192-bit puramente alfanumérica (nunca começa com '-' no keytool)
const storePassword = process.env.ANDROID_KEYSTORE_PASSWORD || randomBytes(24).toString('hex');
const keyPassword = process.env.ANDROID_KEY_PASSWORD || storePassword;
const keyAlias = process.env.ANDROID_KEY_ALIAS || 'clash-panel-release';
const dname =
  process.env.ANDROID_KEY_DNAME || 'CN=Clash Control Panel, OU=Mobile, O=Personal, L=BR, ST=BR, C=BR';

const keytool = findKeytool();
const res = spawnSync(
  keytool,
  [
    '-genkeypair',
    '-v',
    '-storetype',
    'PKCS12',
    '-keystore',
    KEYSTORE_PATH,
    '-alias',
    keyAlias,
    '-keyalg',
    'RSA',
    '-keysize',
    '4096',
    '-validity',
    '10000',
    '-storepass',
    storePassword,
    '-keypass',
    keyPassword,
    '-dname',
    dname
  ],
  { encoding: 'utf8', stdio: 'inherit' }
);

if (res.status !== 0) {
  console.error('[Android Keystore] Falha ao gerar keystore com keytool.');
  process.exit(res.status ?? 1);
}

const propsContent = [
  '# Configuração privada de assinatura Release Android (NUNCA versionar no Git)',
  `storeFile=${KEYSTORE_PATH.replace(/\\/g, '\\\\')}`,
  `storePassword=${storePassword}`,
  `keyAlias=${keyAlias}`,
  `keyPassword=${keyPassword}`,
  ''
].join('\n');

writeFileSync(PROPS_PATH, propsContent, 'utf8');
try {
  chmodSync(KEYSTORE_PATH, 0o600);
  chmodSync(PROPS_PATH, 0o600);
} catch {
  // ignora em sistemas de arquivos que não suportam chmod
}

console.log('\n===============================================================');
console.log(' KEYSTORE RELEASE GERADA COM SUCESSO (RSA 4096 / PKCS12)');
console.log(` Keystore: ${KEYSTORE_PATH}`);
console.log(` Config:   ${PROPS_PATH}`);
console.log(' IMPORTANTE: Guarde um backup seguro dessa keystore fora do Git.');
console.log('===============================================================\n');
