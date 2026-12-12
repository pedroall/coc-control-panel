#!/usr/bin/env node
/**
 * Compila o APK Android (Release assinado por padrão, ou Debug com --debug)
 * selecionando automaticamente JDK 21 (ou 17) e Android SDK.
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const androidDir = resolve(rootDir, 'client/android');
const home = homedir();

const isDebug = process.argv.includes('--debug');
const gradleTask = isDebug ? 'assembleDebug' : 'assembleRelease';

function getJavaMajorVersion(javaHome) {
  const javaBin = join(javaHome, 'bin', 'java');
  if (!existsSync(javaBin)) return null;
  const res = spawnSync(javaBin, ['-version'], { encoding: 'utf8' });
  const combined = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
  return parseMajor(combined);
}

function parseMajor(text) {
  const m = text.match(/version\s+"(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  const first = parseInt(m[1], 10);
  return first === 1 && m[2] ? parseInt(m[2], 10) : first;
}

function listSubdirs(dir) {
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() || d.isSymbolicLink())
      .map((d) => join(dir, d.name));
  } catch {
    return [];
  }
}

function findCompatibleJdk() {
  const candidates = [
    process.env.JAVA_HOME,
    '/usr/lib/jvm/java-21-openjdk-amd64',
    '/usr/lib/jvm/java-1.21.0-openjdk-amd64',
    '/usr/lib/jvm/java-17-openjdk-amd64',
    '/usr/lib/jvm/java-1.17.0-openjdk-amd64',
    join(home, 'android-studio/jbr'),
    '/opt/android-studio/jbr',
    '/snap/android-studio/current/jbr',
    ...listSubdirs('/usr/lib/jvm'),
    ...listSubdirs(join(home, '.sdkman/candidates/java')),
    ...listSubdirs(join(home, '.jdks'))
  ].filter(Boolean);

  const seen = new Set();
  const valid = [];

  for (const dir of candidates) {
    if (seen.has(dir)) continue;
    seen.add(dir);
    const major = getJavaMajorVersion(dir);
    if (major && major >= 17 && major <= 23) {
      valid.push({ dir, major });
    }
  }

  valid.sort((a, b) => {
    const rank = (m) => (m === 21 ? 0 : m === 17 ? 1 : 2);
    return rank(a.major) - rank(b.major);
  });

  return valid[0] ?? null;
}

function findAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    join(home, 'Android/Sdk'),
    '/opt/android-sdk',
    '/usr/lib/android-sdk'
  ].filter(Boolean);

  for (const dir of candidates) {
    if (existsSync(dir)) return dir;
  }
  return null;
}

const jdk = findCompatibleJdk();
if (!jdk) {
  console.error('\n[Android APK] Erro: Java 25 (major version 69) não é suportado pelo Gradle 8.11.1 / AGP 8.7.');
  console.error('Nenhum JDK 21 ou 17 compatível foi encontrado automaticamente.');
  console.error('\nInstale o OpenJDK 21 LTS:');
  console.error('  sudo apt update && sudo apt install -y openjdk-21-jdk\n');
  process.exit(1);
}

const sdk = findAndroidSdk();
if (!sdk) {
  console.error('\n[Android APK] Erro: Android SDK (ANDROID_HOME) não encontrado na máquina.');
  console.error('Instale automaticamente o Android SDK mínimo rodando:');
  console.error('  npm run android:setup-sdk\n');
  process.exit(1);
}

// Em build Release, garante que exista uma keystore privada configurada
if (!isDebug) {
  const propsPath = join(androidDir, 'keystore.properties');
  const hasEnvSigning = Boolean(
    process.env.ANDROID_KEYSTORE_PATH &&
      process.env.ANDROID_KEYSTORE_PASSWORD &&
      process.env.ANDROID_KEY_ALIAS &&
      process.env.ANDROID_KEY_PASSWORD
  );
  if (!existsSync(propsPath) && !hasEnvSigning) {
    console.log('[Android APK] Keystore Release ainda não encontrada. Gerando chave privada RSA-4096...');
    const gen = spawnSync('node', [resolve(rootDir, 'scripts/generate-android-keystore.mjs')], {
      stdio: 'inherit'
    });
    if (gen.status !== 0) {
      process.exit(gen.status ?? 1);
    }
  }
}

const localPropsPath = join(androidDir, 'local.properties');
if (!existsSync(localPropsPath)) {
  writeFileSync(localPropsPath, `sdk.dir=${sdk.replace(/\\/g, '\\\\')}\n`, 'utf8');
}

const env = {
  ...process.env,
  JAVA_HOME: jdk.dir,
  ANDROID_HOME: sdk,
  ANDROID_SDK_ROOT: sdk,
  PATH: `${join(jdk.dir, 'bin')}:${process.env.PATH || ''}`
};

console.log(`[Android APK] Modo: ${isDebug ? 'DEBUG (somente testes)' : 'RELEASE ASSINADO (produção, debuggable=false, R8 minify)'}`);
console.log(`[Android APK] Usando JDK ${jdk.major}: ${jdk.dir}`);
console.log(`[Android APK] Usando Android SDK: ${sdk}`);

const gradlew = join(androidDir, 'gradlew');
const res = spawnSync(gradlew, [gradleTask], {
  cwd: androidDir,
  env,
  stdio: 'inherit'
});

if (res.status !== 0) {
  process.exit(res.status ?? 1);
}

const apkPath = isDebug
  ? join(androidDir, 'app/build/outputs/apk/debug/app-debug.apk')
  : join(androidDir, 'app/build/outputs/apk/release/app-release.apk');

if (existsSync(apkPath)) {
  console.log('\n===============================================================');
  console.log(` APK ${isDebug ? 'DEBUG' : 'RELEASE ASSINADO'} GERADO COM SUCESSO!`);
  console.log(` Arquivo: ${apkPath}`);
  console.log('===============================================================\n');
}
