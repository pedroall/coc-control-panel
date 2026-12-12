import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { resolve } from 'node:path';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { config, ROOT_DIR } from './config.js';
import { DbCipher } from './db/crypto.js';
import { EncryptedAccountStore } from './db/database.js';
import { createApiRouter } from './routes/api.js';

const app = express();

if (config.trustProxy) {
  app.set('trust proxy', 1);
}

// Headers de segurança modernos (HSTS, CSP, Permissions-Policy para microfone apenas self)
app.use(
  helmet({
    hsts: config.tlsEnabled
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https://api-assets.clashofclans.com'],
        connectSrc: ["'self'", 'https:', ...config.corsOrigins],
        workerSrc: ["'self'"]
      }
    }
  })
);

app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'microphone=(), camera=(), geolocation=()');
  next();
});

let configuredPagesOrigin: string | null = null;
if (config.githubPagesUrl) {
  try {
    const parsed = new URL(config.githubPagesUrl);
    if (parsed.protocol === 'https:') {
      configuredPagesOrigin = parsed.origin;
    }
  } catch {
    // ignora
  }
}

function isAllowedCorsOrigin(origin: string): boolean {
  if (config.corsOrigins.includes(origin)) return true;
  if (configuredPagesOrigin && origin === configuredPagesOrigin) return true;

  try {
    const parsed = new URL(origin);
    const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol === 'https:' && isLocalHost) return true;
    if (parsed.protocol === 'capacitor:' && parsed.hostname === 'localhost') return true;
  } catch {
    return false;
  }
  return false;
}

app.use(
  cors({
    origin: (origin, cb) => {
      // Permite chamadas sem Origin (mesma origem / apps nativos), localhost HTTPS,
      // a origem exata do seu GITHUB_PAGES_URL (nunca *.github.io genérico!) e CORS_ORIGIN do .env
      if (!origin || isAllowedCorsOrigin(origin)) {
        cb(null, true);
        return;
      }
      cb(null, false);
    },
    credentials: true
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '4mb' }));

// Banco de dados SQLite criptografado (AES-256-GCM com chave derivada do .env)
const cipher = new DbCipher(config.dbEncryptionKey, config.dbEncryptionSalt);
const store = new EncryptedAccountStore(config.dbPath, cipher);

app.use('/api', createApiRouter(store, cipher));

// Serve ícones locais opcionais de client/public/game-assets/official antes do client/dist,
// preservando os ícones do usuário mesmo após updates OTA vindos do GitHub Pages
const localOfficialAssets = resolve(ROOT_DIR, 'client/public/game-assets/official');
if (existsSync(localOfficialAssets)) {
  app.use('/game-assets/official', express.static(localOfficialAssets, { maxAge: '7d' }));
}

// Serve o frontend PWA compilado quando existir (client/dist)
const clientDist = resolve(ROOT_DIR, 'client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(resolve(clientDist, 'index.html'));
  });
}

let server: https.Server | http.Server;

if (config.tlsEnabled) {
  if (!existsSync(config.tlsKeyPath) || !existsSync(config.tlsCertPath)) {
    console.error(
      `[TLS] Certificados não encontrados em ${config.tlsKeyPath} / ${config.tlsCertPath}. Execute: npm run certs:dev`
    );
    process.exit(1);
  }

  server = https.createServer(
    {
      key: readFileSync(config.tlsKeyPath),
      cert: readFileSync(config.tlsCertPath),
      // TLS Moderno: TLS 1.2 (AEAD) + TLS 1.3 preferencial
      minVersion: 'TLSv1.2',
      maxVersion: 'TLSv1.3',
      ciphers: [
        'TLS_AES_256_GCM_SHA384',
        'TLS_CHACHA20_POLY1305_SHA256',
        'TLS_AES_128_GCM_SHA256',
        'ECDHE-ECDSA-AES256-GCM-SHA384',
        'ECDHE-RSA-AES256-GCM-SHA384',
        'ECDHE-ECDSA-CHACHA20-POLY1305',
        'ECDHE-ECDSA-AES128-GCM-SHA256'
      ].join(':')
    },
    app
  );
} else {
  server = http.createServer(app);
}

server.listen(config.port, config.host, () => {
  const proto = config.tlsEnabled ? 'https' : 'http';
  console.log('===============================================================');
  console.log(` Clash Control Panel Backend (${proto.toUpperCase()} / TLS 1.3)`);
  console.log(` URL: ${proto}://localhost:${config.port}`);
  console.log(` DB Criptografado: ${config.dbPath}`);
  console.log(
    ` Auto-Update GitHub Pages: ${config.githubPagesUrl || 'Configurável via UI ou .env (GITHUB_PAGES_URL)'}`
  );
  console.log('===============================================================');
});

const shutdown = () => {
  console.log('\n[Server] Encerrando com segurança...');
  server.close(() => {
    store.close();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
