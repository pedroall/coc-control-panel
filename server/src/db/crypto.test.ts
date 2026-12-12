import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DbCipher } from './crypto.js';
import { EncryptedAccountStore } from './database.js';
import { getDefaultWeights, type ClashAccount } from '@coc-panel/shared';

describe('Encrypted SQLite Storage & AES-256-GCM Cipher', () => {
  it('encrypts, decrypts and rejects tampered ciphertext', () => {
    const cipher = new DbCipher('super-secret-passphrase-for-unit-test-1234', 'test-salt');
    const secret = { name: 'Conta Secreta', tag: '#XYZ123', townHall: 17 };
    const encrypted = cipher.encryptJson(secret);

    assert.ok(encrypted.startsWith('enc:v1:'));
    assert.ok(!encrypted.includes('Conta Secreta'), 'Plaintext não pode vazar no payload');

    const restored = cipher.decryptJson<typeof secret>(encrypted);
    assert.deepEqual(restored, secret);

    // Adulteração de 1 byte deve falhar na autenticação GCM
    const tampered = encrypted.slice(0, -2) + (encrypted.endsWith('AA') ? 'BB' : 'AA');
    assert.throws(() => cipher.decryptJson(tampered));
  });

  it('persists and reads accounts transparently in encrypted SQLite', () => {
    const cipher = new DbCipher('unit-test-key-with-high-entropy-987654321', 'salt-db');
    const store = new EncryptedAccountStore(':memory:', cipher);

    const acc: ClashAccount = {
      id: 'acc_test',
      name: 'Teste Criptografado',
      townHall: 16,
      buildersCount: 6,
      goldPassDiscount: 20,
      leagueId: 'legend',
      style: 'coringa',
      armyFocus: 'flying',
      priorityWeights: getDefaultWeights('coringa'),
      helpers: { buildersApprentice: 3, labAssistant: 4 },
      cwl: {
        enabled: true,
        startDayOfMonth: 1,
        endDayOfMonth: 8,
        regularWarDays: [1, 4],
        warsPerWeek: 2,
        estimatedWinRate: 0.7
      },
      schedule: [],
      magicItems: {
        hammer_of_building: 1,
        hammer_of_fighting: 0,
        hammer_of_spells: 0,
        hammer_of_heroes: 0,
        book_of_building: 0,
        book_of_fighting: 0,
        book_of_spells: 0,
        book_of_heroes: 1,
        book_of_everything: 0,
        builder_potion: 2,
        research_potion: 0,
        pet_potion: 0
      },
      ores: { shiny: 1000, glowy: 100, starry: 10 },
      levels: {},
      activeUpgrades: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    store.saveAccount(acc);
    const loaded = store.getAccount('acc_test');
    assert.equal(loaded?.name, 'Teste Criptografado');
    assert.equal(store.listAccounts().length, 1);

    assert.equal(store.deleteAccount('acc_test'), true);
    assert.equal(store.listAccounts().length, 0);
    store.close();
  });
});
