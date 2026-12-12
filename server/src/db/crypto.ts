import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits padrão NIST para GCM
const VERSION_PREFIX = 'enc:v1:';

export class DbCipher {
  private readonly key: Buffer;

  constructor(passphrase: string, salt: string) {
    // Derivação resistente à força bruta (scrypt) a partir da senha no .env
    this.key = scryptSync(passphrase, salt, 32, { N: 16384, r: 8, p: 1 });
  }

  encryptString(plaintext: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${VERSION_PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
  }

  decryptString(payload: string): string {
    if (!payload.startsWith(VERSION_PREFIX)) {
      throw new Error('Formato de registro criptografado inválido.');
    }
    const parts = payload.slice(VERSION_PREFIX.length).split(':');
    if (parts.length !== 3) {
      throw new Error('Estrutura de bloco AES-256-GCM corrompida.');
    }
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(tagB64, 'base64');
    const ciphertext = Buffer.from(dataB64, 'base64');

    const decipher = createDecipheriv(ALGORITHM, this.key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  }

  encryptJson<T>(data: T): string {
    return this.encryptString(JSON.stringify(data));
  }

  decryptJson<T>(payload: string): T {
    return JSON.parse(this.decryptString(payload)) as T;
  }

  /** Gera token HMAC para sessões HTTP-Only seguras */
  signToken(value: string): string {
    const mac = createHmac('sha256', this.key).update(value).digest('base64url');
    return `${value}.${mac}`;
  }

  verifyToken(signed: string): string | null {
    const idx = signed.lastIndexOf('.');
    if (idx <= 0) return null;
    const value = signed.slice(0, idx);
    const expected = this.signToken(value);
    const a = Buffer.from(signed);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return null;
    return timingSafeEqual(a, b) ? value : null;
  }
}
