import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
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

function parseAllowedOtaHosts(pagesUrl: string): string[] {
  const explicit = (readRootEnvVar('VITE_ALLOWED_OTA_HOSTS') || readRootEnvVar('ALLOWED_OTA_HOSTS'))
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  if (explicit.length > 0) return Array.from(new Set(explicit));
  if (pagesUrl) {
    try {
      const parsed = new URL(pagesUrl);
      if (parsed.protocol === 'https:' && parsed.hostname) {
        return [parsed.hostname.toLowerCase()];
      }
    } catch {
      // ignora URL inválida
    }
  }
  return [];
}

const allowedOtaHosts = parseAllowedOtaHosts(defaultPagesUrl);
const otaPublicKey = (
  readRootEnvVar('VITE_OTA_PUBLIC_KEY') || readRootEnvVar('OTA_SIGNING_PUBLIC_KEY')
)
  .replace(/\\n/g, '\n')
  .trim();

/**
 * Em `npm run dev` (somente servidor local de desenvolvimento), relaxa a <meta> CSP apenas para
 * permitir o script inline do React Fast Refresh / HMR via WebSocket.
 * No `vite build` (APK, GitHub Pages, PWA e Localhost produção), a CSP estrita de index.html permanece intacta!
 */
const devRelaxCspPlugin = (): Plugin => ({
  name: 'dev-relax-csp-for-hmr',
  apply: 'serve',
  transformIndexHtml(html) {
    return html.replace(
      /<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i,
      `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://api-assets.clashofclans.com; font-src 'self' data:; connect-src 'self' https: wss:; worker-src 'self';" />`
    );
  }
});

export default defineConfig({
  // Caminhos relativos permitem rodar o mesmo build em GitHub Pages (/repo/), Localhost (/) e APK OTA!
  base: './',
  plugins: [react(), devRelaxCspPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __DEFAULT_PAGES_URL__: JSON.stringify(defaultPagesUrl),
    __ALLOWED_OTA_HOSTS__: JSON.stringify(allowedOtaHosts),
    __OTA_PUBLIC_KEY__: JSON.stringify(otaPublicKey)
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
