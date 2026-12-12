import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const rootDir = resolve(__dirname, '..');
const certsDir = resolve(rootDir, 'certs');
const keyPath = resolve(certsDir, 'dev-key.pem');
const certPath = resolve(certsDir, 'dev-cert.pem');
const hasDevCerts = existsSync(keyPath) && existsSync(certPath);

function readRootEnvVar(name: string): string {
  const fromEnv = process.env[name]?.trim();
  if (fromEnv) return fromEnv;
  const envFile = resolve(rootDir, '.env');
  if (!existsSync(envFile)) return '';
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    if (trimmed.slice(0, eq).trim() === name) {
      return trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    }
  }
  return '';
}

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as {
  version?: string;
};
const appVersion = (process.env.VITE_APP_VERSION || pkg.version || '1.0.0').trim();
const defaultPagesUrl = (
  readRootEnvVar('VITE_PAGES_URL') || readRootEnvVar('GITHUB_PAGES_URL')
)
  .trim()
  .replace(/\/+$/, '');

export default defineConfig({
  // Caminhos relativos permitem rodar o mesmo build em GitHub Pages (/repo/), Localhost (/) e APK OTA!
  base: './',
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __DEFAULT_PAGES_URL__: JSON.stringify(defaultPagesUrl)
  },
  server: {
    host: true,
    port: 5173,
    https: hasDevCerts
      ? {
          key: readFileSync(keyPath),
          cert: readFileSync(certPath)
        }
      : undefined,
    proxy: {
      '/api': {
        target: 'https://127.0.0.1:8443',
        changeOrigin: true,
        secure: false // aceita certificado autoassinado apenas em dev local
      }
    }
  }
});
