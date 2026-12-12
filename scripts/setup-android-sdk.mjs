#!/usr/bin/env node
/**
 * Instala automaticamente o Android SDK mínimo (sem precisar baixar o Android Studio inteiro!)
 * em ~/Android/Sdk: Command-Line Tools + platform-tools + platforms;android-35 + build-tools;35.0.0.
 * Usa JDK 21 automaticamente e grava client/android/local.properties.
 */
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync, chmodSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const androidProjectDir = resolve(rootDir, 'client/android');
const sdkRoot = process.env.ANDROID_HOME || join(homedir(), 'Android/Sdk');
const cmdlineLatestDir = join(sdkRoot, 'cmdline-tools', 'latest');
const sdkManagerBin = join(cmdlineLatestDir, 'bin', 'sdkmanager');

function findJdk21() {
  const candidates = [
    '/usr/lib/jvm/java-21-openjdk-amd64',
    '/usr/lib/jvm/java-1.21.0-openjdk-amd64',
    '/usr/lib/jvm/java-17-openjdk-amd64',
    process.env.JAVA_HOME
  ].filter(Boolean);

  for (const dir of candidates) {
    const javaBin = join(dir, 'bin', 'java');
    if (!existsSync(javaBin)) continue;
    const r = spawnSync(javaBin, ['-version'], { encoding: 'utf8' });
    const txt = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    const m = txt.match(/version\s+"(\d+)/);
    const major = m ? parseInt(m[1], 10) : 0;
    if (major >= 17 && major <= 23) return dir;
  }
  return null;
}

async function resolveCmdlineToolsUrl() {
  // Tenta extrair o link mais recente diretamente da página oficial developer.android.com/studio
  try {
    const resp = await fetch('https://developer.android.com/studio', {
      signal: AbortSignal.timeout(10_000)
    });
    if (resp.ok) {
      const html = await resp.text();
      const match = html.match(
        /https:\/\/dl\.google\.com\/android\/repository\/commandlinetools-linux-\d+_latest\.zip/
      );
      if (match) return match[0];
    }
  } catch {
    // fallback abaixo
  }

  const fallbacks = [
    'https://dl.google.com/android/repository/commandlinetools-linux-16111833_latest.zip',
    'https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip',
    'https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip'
  ];
  for (const url of fallbacks) {
    try {
      const head = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8_000) });
      if (head.ok) return url;
    } catch {
      // tenta próximo
    }
  }
  throw new Error('Não foi possível localizar o pacote oficial Android Command-Line Tools.');
}

async function main() {
  const jdk = findJdk21();
  if (!jdk) {
    console.error('[Android SDK] JDK 21 (ou 17) não encontrado. Instale com: sudo apt install -y openjdk-21-jdk');
    process.exit(1);
  }

  console.log(`[Android SDK] Usando JDK: ${jdk}`);
  console.log(`[Android SDK] Diretório do SDK: ${sdkRoot}`);
  mkdirSync(join(sdkRoot, 'cmdline-tools'), { recursive: true });

  if (!existsSync(sdkManagerBin)) {
    const url = await resolveCmdlineToolsUrl();
    const zipPath = join(sdkRoot, 'cmdline-tools.zip');
    console.log(`[Android SDK] Baixando ${url} ...`);

    const curl = spawnSync('curl', ['-fL', '--progress-bar', '-o', zipPath, url], {
      stdio: 'inherit'
    });
    if (curl.status !== 0) {
      console.error('[Android SDK] Falha ao baixar Android Command-Line Tools.');
      process.exit(1);
    }

    const tmpExtract = join(sdkRoot, 'cmdline-tools', '_extract');
    rmSync(tmpExtract, { recursive: true, force: true });
    mkdirSync(tmpExtract, { recursive: true });

    console.log('[Android SDK] Extraindo pacote...');
    // Usa unzip se existir, senão python3 zipfile (nativo no sistema)
    const hasUnzip = spawnSync('which', ['unzip']).status === 0;
    const ext = hasUnzip
      ? spawnSync('unzip', ['-q', '-o', zipPath, '-d', tmpExtract], { stdio: 'inherit' })
      : spawnSync('python3', ['-m', 'zipfile', '-e', zipPath, tmpExtract], { stdio: 'inherit' });

    if (ext.status !== 0) {
      console.error('[Android SDK] Falha ao extrair o ZIP.');
      process.exit(1);
    }

    const inner = join(tmpExtract, 'cmdline-tools');
    rmSync(cmdlineLatestDir, { recursive: true, force: true });
    renameSync(existsSync(inner) ? inner : tmpExtract, cmdlineLatestDir);
    rmSync(tmpExtract, { recursive: true, force: true });
    rmSync(zipPath, { force: true });

    // Garante permissão executável nos scripts bin/ (python zipfile não preserva bits +x)
    const binDir = join(cmdlineLatestDir, 'bin');
    if (existsSync(binDir)) {
      for (const f of readdirSync(binDir)) {
        chmodSync(join(binDir, f), 0o755);
      }
    }
  }

  const env = {
    ...process.env,
    JAVA_HOME: jdk,
    ANDROID_HOME: sdkRoot,
    ANDROID_SDK_ROOT: sdkRoot,
    PATH: `${join(jdk, 'bin')}:${join(cmdlineLatestDir, 'bin')}:${process.env.PATH || ''}`
  };

  console.log('[Android SDK] Aceitando licenças do Android SDK...');
  spawnSync(sdkManagerBin, [`--sdk_root=${sdkRoot}`, '--licenses'], {
    env,
    input: 'y\n'.repeat(30),
    stdio: ['pipe', 'inherit', 'inherit']
  });

  console.log('[Android SDK] Instalando platform-tools, platforms;android-35 e build-tools;35.0.0 ...');
  const install = spawnSync(
    sdkManagerBin,
    [`--sdk_root=${sdkRoot}`, 'platform-tools', 'platforms;android-35', 'build-tools;35.0.0'],
    { env, input: 'y\n'.repeat(10), stdio: ['pipe', 'inherit', 'inherit'] }
  );

  if (install.status !== 0) {
    console.error('[Android SDK] Erro ao instalar componentes do Android SDK.');
    process.exit(1);
  }

  // Grava client/android/local.properties automaticamente
  if (existsSync(androidProjectDir)) {
    const localPropsPath = join(androidProjectDir, 'local.properties');
    writeFileSync(localPropsPath, `sdk.dir=${sdkRoot.replace(/\\/g, '\\\\')}\n`, 'utf8');
    console.log(`[Android SDK] Gravado: ${localPropsPath}`);
  }

  console.log('\n===============================================================');
  console.log(' Android SDK configurado com sucesso!');
  console.log(' Agora rode: npm run android:apk');
  console.log('===============================================================\n');
}

main().catch((err) => {
  console.error('[Android SDK] Erro:', err instanceof Error ? err.message : err);
  process.exit(1);
});
