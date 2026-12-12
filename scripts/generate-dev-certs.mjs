#!/usr/bin/env node
/**
 * Gera certificados TLS autoassinados locais (ECDSA P-256 + SAN para localhost/127.0.0.1)
 * para execução HTTPS/TLS 1.3 em ambiente de desenvolvimento.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const certsDir = resolve(rootDir, 'certs');
const keyPath = resolve(certsDir, 'dev-key.pem');
const certPath = resolve(certsDir, 'dev-cert.pem');

if (existsSync(keyPath) && existsSync(certPath)) {
  console.log('[TLS] Certificados de desenvolvimento já existem em ./certs');
  process.exit(0);
}

mkdirSync(certsDir, { recursive: true });

try {
  // ECDSA P-256 moderno, válido por 365 dias, compatível com TLS 1.3
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:prime256v1',
      '-keyout',
      keyPath,
      '-out',
      certPath,
      '-days',
      '365',
      '-nodes',
      '-subj',
      '/CN=localhost/O=Clash Control Panel Dev',
      '-addext',
      'subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1'
    ],
    { stdio: 'inherit' }
  );
  console.log('[TLS] Certificados ECDSA P-256 gerados com sucesso em ./certs/');
} catch (err) {
  console.error('[TLS] Erro ao gerar certificados com openssl:', err instanceof Error ? err.message : err);
  process.exit(1);
}
