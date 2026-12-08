import forge from 'node-forge';
import { sha256Bytes, hexToBytes } from '../../utils/cryptoLite';
import { ClientIdentity } from './types';

function seedForgePrng() {
  const seed = new Uint8Array(64);
  const gCrypto = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto;
  if (gCrypto && typeof gCrypto.getRandomValues === 'function') {
    gCrypto.getRandomValues(seed);
  } else {
    const now = Date.now();
    for (let i = 0; i < seed.length; i++) {
      seed[i] = ((Math.random() * 256) ^ (now >> ((i % 4) * 8))) & 0xff;
    }
  }
  let bin = '';
  for (let i = 0; i < seed.length; i++) {
    bin += String.fromCharCode(seed[i]);
  }
  (forge.random as any).collect?.(bin);
}

/** Converts a hex string (with optional 0x prefix) into unsigned big-endian bytes without leading zeros. */
export function hexToUnsignedBytes(hex: string): Uint8Array {
  let clean = hex.replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '');
  if (clean.length % 2 === 1) clean = '0' + clean;
  const raw = hexToBytes(clean);
  let start = 0;
  while (start < raw.length - 1 && raw[start] === 0) {
    start++;
  }
  return raw.slice(start);
}

/** Converts a node-forge BigInteger into unsigned big-endian bytes without leading zeros. */
function bigIntToUnsignedBytes(bi: { toString(radix: number): string }): Uint8Array {
  return hexToUnsignedBytes(bi.toString(16));
}

/**
 * Generates an RSA-2048 self-signed X.509 certificate and PKCS#8 private key PEM
 * compatible with react-native-tcp-socket's Android SSLCertificateHelper.
 */
export function generateClientIdentityAsync(): Promise<ClientIdentity> {
  return new Promise((resolve, reject) => {
    seedForgePrng();
    forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001, workers: -1 }, (err, keys) => {
      if (err || !keys) {
        reject(err || new Error('Failed to generate RSA keypair'));
        return;
      }
      try {
        const cert = forge.pki.createCertificate();
        cert.publicKey = keys.publicKey;
        cert.serialNumber = '01' + Math.floor(Math.random() * 1e9).toString(16);
        const now = new Date();
        cert.validity.notBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        cert.validity.notAfter = new Date(now.getTime() + 10 * 365 * 24 * 60 * 60 * 1000);

        const attrs = [
          { name: 'commonName', value: 'Teleremo' },
          { name: 'organizationName', value: 'Teleremo' },
        ];
        cert.setSubject(attrs);
        cert.setIssuer(attrs);
        cert.sign(keys.privateKey, forge.md.sha256.create());

        const certPem = forge.pki.certificateToPem(cert);
        // Java PKCS8EncodedKeySpec requires PKCS#8 ("BEGIN PRIVATE KEY"), not PKCS#1 ("BEGIN RSA PRIVATE KEY")
        const rsaAsn1 = forge.pki.privateKeyToAsn1(keys.privateKey);
        const pkcs8Asn1 = forge.pki.wrapRsaPrivateKey(rsaAsn1);
        const keyPem = forge.pki.privateKeyInfoToPem(pkcs8Asn1);

        resolve({ cert: certPem, key: keyPem });
      } catch (e) {
        reject(e);
      }
    });
  });
}

export function extractRsaParamsFromCertPem(certPem: string): { modulus: Uint8Array; exponent: Uint8Array } {
  const cert = forge.pki.certificateFromPem(certPem);
  const pub = cert.publicKey as forge.pki.rsa.PublicKey;
  return {
    modulus: bigIntToUnsignedBytes(pub.n),
    exponent: bigIntToUnsignedBytes(pub.e),
  };
}

export function extractRsaParamsFromPeerCert(peerCert: {
  modulus?: string;
  exponent?: string;
}): { modulus: Uint8Array; exponent: Uint8Array } {
  if (!peerCert?.modulus || !peerCert?.exponent) {
    throw new Error('Peer certificate missing RSA modulus or exponent');
  }
  return {
    modulus: hexToUnsignedBytes(peerCert.modulus),
    exponent: hexToUnsignedBytes(peerCert.exponent),
  };
}

/**
 * Computes the Android TV Remote v2 pairing challenge secret and validates the leading check byte.
 */
export function computeAndroidTvPairingSecret(
  clientCertPem: string,
  peerCert: { modulus?: string; exponent?: string },
  pinCode: string
): Uint8Array {
  const cleanPin = pinCode.trim().replace(/\s+/g, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleanPin)) {
    throw new Error('Invalid 6-character hex PIN');
  }

  const clientParams = extractRsaParamsFromCertPem(clientCertPem);
  const serverParams = extractRsaParamsFromPeerCert(peerCert);
  const pinBytes = hexToBytes(cleanPin);
  const nonce = pinBytes.slice(1); // last 2 bytes of the 3-byte hex PIN

  const preimage = new Uint8Array(
    clientParams.modulus.length +
      clientParams.exponent.length +
      serverParams.modulus.length +
      serverParams.exponent.length +
      nonce.length
  );
  let offset = 0;
  for (const part of [
    clientParams.modulus,
    clientParams.exponent,
    serverParams.modulus,
    serverParams.exponent,
    nonce,
  ]) {
    preimage.set(part, offset);
    offset += part.length;
  }

  const digest = sha256Bytes(preimage);
  if (digest[0] !== pinBytes[0]) {
    throw new Error('PIN check byte mismatch');
  }
  return digest;
}
