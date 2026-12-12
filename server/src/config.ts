import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = resolve(__dirname, '../..');

dotenv.config({ path: resolve(ROOT_DIR, '.env') });

export interface AppConfig {
  nodeEnv: 'development' | 'production' | 'test';
  host: string;
  port: number;
  tlsEnabled: boolean;
  tlsKeyPath: string;
  tlsCertPath: string;
  trustProxy: boolean;
  corsOrigins: string[];
  dbPath: string;
  dbEncryptionKey: string;
  dbEncryptionSalt: string;
  appAccessPassword: string;
  sessionSecret: string;
  cocApiKey: string;
  cocApiBaseUrl: string;
  /** URL opcional do GitHub Pages (ex: https://pedroall.github.io/coc-control-panel) para auto-update do localhost */
  githubPagesUrl: string;
  /** Lista de hosts HTTPS autorizados para OTA (derivada automaticamente de GITHUB_PAGES_URL se omitida) */
  allowedOtaHosts: string[];
  /** Chave pública PEM ECDSA P-256 opcional para exigir assinatura digital nos manifestos OTA */
  otaPublicKey: string;
}

const nodeEnv = (process.env.NODE_ENV as AppConfig['nodeEnv']) || 'development';
const rawEncKey = process.env.DB_ENCRYPTION_KEY?.trim() || '';

if (nodeEnv === 'production' && rawEncKey.length < 24) {
  throw new Error(
    'DB_ENCRYPTION_KEY deve estar configurada no .env com pelo menos 24 caracteres em produção.'
  );
}

const dbEncryptionKey =
  rawEncKey || 'dev-only-insecure-fallback-key-configure-dot-env-now!';

const rawCors = process.env.CORS_ORIGIN || 'https://localhost:5173';
const corsOrigins = rawCors
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const githubPagesUrl = (process.env.GITHUB_PAGES_URL || '').trim().replace(/\/+$/, '');

const explicitAllowedHosts = (process.env.ALLOWED_OTA_HOSTS || '')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

let derivedAllowedHosts = explicitAllowedHosts;
if (derivedAllowedHosts.length === 0 && githubPagesUrl) {
  try {
    const parsed = new URL(githubPagesUrl);
    if (parsed.protocol === 'https:' && parsed.hostname) {
      derivedAllowedHosts = [parsed.hostname.toLowerCase()];
    }
  } catch {
    // ignora
  }
}

export const config: AppConfig = {
  nodeEnv,
  host: process.env.HOST || '0.0.0.0',
  port: parseInt(process.env.PORT || '8443', 10),
  tlsEnabled: (process.env.TLS_ENABLED ?? 'true').toLowerCase() === 'true',
  tlsKeyPath: resolve(ROOT_DIR, process.env.TLS_KEY_PATH || './certs/dev-key.pem'),
  tlsCertPath: resolve(ROOT_DIR, process.env.TLS_CERT_PATH || './certs/dev-cert.pem'),
  trustProxy: (process.env.TRUST_PROXY ?? 'false').toLowerCase() === 'true',
  corsOrigins,
  dbPath: resolve(ROOT_DIR, process.env.DB_PATH || './data/coc_panel.sqlite'),
  dbEncryptionKey,
  dbEncryptionSalt: process.env.DB_ENCRYPTION_SALT || 'coc-control-panel-v1-salt',
  appAccessPassword: process.env.APP_ACCESS_PASSWORD?.trim() || '',
  sessionSecret: process.env.SESSION_SECRET?.trim() || dbEncryptionKey,
  cocApiKey: process.env.COC_API_KEY?.trim() || '',
  cocApiBaseUrl: process.env.COC_API_BASE_URL || 'https://api.clashofclans.com/v1',
  githubPagesUrl,
  allowedOtaHosts: Array.from(new Set(derivedAllowedHosts)),
  otaPublicKey: (process.env.OTA_SIGNING_PUBLIC_KEY || '').replace(/\\n/g, '\n').trim()
};
