// PKCE (RFC 7636) : une valeur secrète tirée au hasard, et son empreinte SHA-256 en base64url.
import * as Crypto from 'expo-crypto';

import type { Pkce } from './api/google';

export async function createPkce(): Promise<Pkce> {
  const bytes = Crypto.getRandomBytes(32);
  const verifier = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  const challenge = digest.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  return { verifier, challenge };
}
