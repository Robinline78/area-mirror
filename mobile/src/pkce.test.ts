import * as Crypto from 'expo-crypto';

import { createPkce } from './pkce';

// expo-crypto appelle Android : ici, des réponses fixes.
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { BASE64: 'base64' },
  getRandomBytes: jest.fn((size: number) => new Uint8Array(size).map((_, index) => index)),
  digestStringAsync: jest.fn(async () => 'ab+/cd+/efg='),
}));

test('la valeur secrète contient 32 octets tirés au hasard, en hexadécimal', async () => {
  const { verifier } = await createPkce();
  expect(Crypto.getRandomBytes).toHaveBeenCalledWith(32);
  expect(verifier).toBe('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f');
});

test("l'empreinte est le SHA-256 de la valeur secrète, en base64url", async () => {
  const { verifier, challenge } = await createPkce();
  expect(Crypto.digestStringAsync).toHaveBeenCalledWith('SHA-256', verifier, { encoding: 'base64' });
  expect(challenge).toBe('ab-_cd-_efg');
});
