import forge from 'node-forge';
import { Buffer } from 'buffer';
import { hexToBytes } from '../../utils/cryptoLite';

const BLOCK_SIZE = 16;

const PUBLIC_KEY_HEX =
  '2cb12bb2cbf7cec713c0fff7b59ae68a96784ae517f41d259a45d20556177c0ffe951ca60ec03a990c9412619d1bee30adc7773088c5721664cffcedacf6d251cb4b76e2fd7aef09b3ae9f9496ac8d94ed2b262eee37291c8b237e880cc7c021fb1be0881f3d0bffa4234d3b8e6a61530c00473ce169c025f47fcc001d9b8051';
const PRIVATE_KEY_HEX =
  '2fd6334713816fae018cdee4656c5033a8d6b00e8eaea07b3624999242e96247112dcd019c4191f4643c3ce1605002b2e506e7f1d1ef8d9b8044e46d37c0d5263216a87cd783aa185490436c4a0cb2c524e15bc1bfeae703bcbc4b74a0540202e8d79cadaae85c6f9c218bc1107d1f5b4b9bd87160e782f4e436eeb17485ab4d';
const WB_KEY_HEX = 'abbb120c09e7114243d1fa0102163b27';
const TRANS_KEY_HEX = '6c9474469ddf7578f3e5ad8a4c703d99';
const PRIME_HEX =
  'b361eb0ab01c3439f2c16ffda7b05e3e320701ebee3e249123c3586765fd5bf6c1dfa88bb6bb5da3fde74737cd88b6a26c5ca31d81d18e3515533d08df619317063224cf0943a2f29a5fe60c1c31ddf28334ed76a6478a1122fb24c4a94c8711617ddfe90cf02e643cd82d4748d6d4a7ca2f47d88563aa2baf6482e124acd7dd';

// Standard AES S-box and round constants for 3-round Rijndael transform
const AES_SBOX = new Uint8Array([
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16,
]);

const AES_RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function sha1Bytes(data: Uint8Array): Uint8Array {
  const md = forge.md.sha1.create();
  md.update(Buffer.from(data).toString('binary'), 'raw');
  return new Uint8Array(Buffer.from(md.digest().toHex(), 'hex'));
}

/**
 * AES-128-CBC encrypt/decrypt WITHOUT PKCS#7 padding on exact 16-byte blocks.
 * node-forge adds padding by default if `finish()` is called without disabling it,
 * so we manually disable padding (`cipher.mode.pad = () => true` is not enough; instead
 * calling `cipher.update` without relying on finish padding or using 1-block CBC with zero-IV
 * and taking the exact input length bytes gives exact cryptography-hazmat parity).
 */
function aesCbcNoPadEncrypt(key: Uint8Array, iv: Uint8Array, input: Uint8Array): Uint8Array {
  const cipher = forge.cipher.createCipher('AES-CBC', forge.util.createBuffer(Buffer.from(key).toString('binary')));
  cipher.start({ iv: forge.util.createBuffer(Buffer.from(iv).toString('binary')) });
  // Disable PKCS#7 padding by feeding exact blocks and reading cipher.output before finish()
  cipher.update(forge.util.createBuffer(Buffer.from(input).toString('binary')));
  const outHex = cipher.output.toHex();
  return new Uint8Array(Buffer.from(outHex, 'hex')).slice(0, input.length);
}

function aesCbcNoPadDecrypt(key: Uint8Array, iv: Uint8Array, input: Uint8Array): Uint8Array {
  // Append one dummy block encrypted with the last ciphertext block? Simpler:
  // Decrypt block-by-block with AES-ECB + CBC XOR so zero PKCS#7 unpad ever runs or truncates!
  const out = new Uint8Array(input.length);
  let prev = new Uint8Array(iv);
  for (let offset = 0; offset < input.length; offset += BLOCK_SIZE) {
    const block = input.slice(offset, offset + BLOCK_SIZE);
    const dec = aesEcbDecryptBlockNoPad(key, block);
    for (let i = 0; i < BLOCK_SIZE; i++) {
      out[offset + i] = dec[i] ^ prev[i];
    }
    prev = block;
  }
  return out;
}

function aesEcbDecryptBlockNoPad(key: Uint8Array, block: Uint8Array): Uint8Array {
  const aesApi = (forge as any).aes;
  const keyWords = aesApi._expandKey(
    new Uint8Array(key).reduce((acc, b, i) => {
      if (i % 4 === 0) acc.push(0);
      acc[acc.length - 1] = (acc[acc.length - 1] << 8) | b;
      return acc;
    }, [] as number[]),
    true
  );
  const inputWords = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    inputWords[i] =
      ((block[i * 4] << 24) |
        (block[i * 4 + 1] << 16) |
        (block[i * 4 + 2] << 8) |
        block[i * 4 + 3]) >>>
      0;
  }
  const outputWords = [0, 0, 0, 0];
  aesApi._updateBlock(keyWords, inputWords, outputWords, true);
  const out = new Uint8Array(16);
  for (let i = 0; i < 4; i++) {
    out[i * 4] = (outputWords[i] >>> 24) & 0xff;
    out[i * 4 + 1] = (outputWords[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (outputWords[i] >>> 8) & 0xff;
    out[i * 4 + 3] = outputWords[i] & 0xff;
  }
  return out;
}

function encryptParameterDataWithAES(data: Uint8Array): Uint8Array {
  const wbKey = hexToBytes(WB_KEY_HEX);
  const iv = new Uint8Array(BLOCK_SIZE);
  const out = new Uint8Array(128);
  for (let num = 0; num < 128; num += 16) {
    const chunk = aesCbcNoPadEncrypt(wbKey, iv, data.slice(num, num + 16));
    out.set(chunk, num);
  }
  return out;
}

function decryptParameterDataWithAES(data: Uint8Array): Uint8Array {
  const wbKey = hexToBytes(WB_KEY_HEX);
  const iv = new Uint8Array(BLOCK_SIZE);
  const out = new Uint8Array(128);
  for (let num = 0; num < 128; num += 16) {
    const chunk = aesCbcNoPadDecrypt(wbKey, iv, data.slice(num, num + 16));
    out.set(chunk, num);
  }
  return out;
}

function xtime(a: number): number {
  return ((a << 1) ^ (a & 0x80 ? 0x1b : 0)) & 0xff;
}

/**
 * 3-round Rijndael-128 block encryption matching Samsung SmartCrypto `_CustomRijndael`.
 */
export function applySamyGOKeyTransform(input: Uint8Array): Uint8Array {
  const key = hexToBytes(TRANS_KEY_HEX);
  const rounds = 3;
  // Standard AES-128 key expansion for 4 round keys (rounds + 1 = 4)
  const rk = new Uint8Array((rounds + 1) * 16);
  rk.set(key, 0);
  for (let r = 1; r <= rounds; r++) {
    const prev = (r - 1) * 16;
    const curr = r * 16;
    rk[curr] = rk[prev] ^ AES_SBOX[rk[prev + 13]] ^ AES_RCON[r - 1];
    rk[curr + 1] = rk[prev + 1] ^ AES_SBOX[rk[prev + 14]];
    rk[curr + 2] = rk[prev + 2] ^ AES_SBOX[rk[prev + 15]];
    rk[curr + 3] = rk[prev + 3] ^ AES_SBOX[rk[prev + 12]];
    for (let i = 4; i < 16; i++) {
      rk[curr + i] = rk[prev + i] ^ rk[curr + i - 4];
    }
  }

  const state = new Uint8Array(input.slice(0, 16));
  // Initial AddRoundKey
  for (let i = 0; i < 16; i++) state[i] ^= rk[i];

  for (let r = 1; r <= rounds; r++) {
    // SubBytes
    for (let i = 0; i < 16; i++) state[i] = AES_SBOX[state[i]];

    // ShiftRows (column-major layout: col c, row r => index c*4 + r)
    const t1 = state[1];
    state[1] = state[5];
    state[5] = state[9];
    state[9] = state[13];
    state[13] = t1;

    const t2 = state[2];
    const t6 = state[6];
    state[2] = state[10];
    state[6] = state[14];
    state[10] = t2;
    state[14] = t6;

    const t15 = state[15];
    state[15] = state[11];
    state[11] = state[7];
    state[7] = state[3];
    state[3] = t15;

    // MixColumns (omitted in final round r === rounds)
    if (r < rounds) {
      for (let c = 0; c < 4; c++) {
        const idx = c * 4;
        const a0 = state[idx];
        const a1 = state[idx + 1];
        const a2 = state[idx + 2];
        const a3 = state[idx + 3];
        const t = a0 ^ a1 ^ a2 ^ a3;
        state[idx] ^= t ^ xtime(a0 ^ a1);
        state[idx + 1] ^= t ^ xtime(a1 ^ a2);
        state[idx + 2] ^= t ^ xtime(a2 ^ a3);
        state[idx + 3] ^= t ^ xtime(a3 ^ a0);
      }
    }

    // AddRoundKey
    const rOff = r * 16;
    for (let i = 0; i < 16; i++) state[i] ^= rk[rOff + i];
  }

  return state;
}

function uint32BE(val: number): Uint8Array {
  const b = new Uint8Array(4);
  b[0] = (val >>> 24) & 0xff;
  b[1] = (val >>> 16) & 0xff;
  b[2] = (val >>> 8) & 0xff;
  b[3] = val & 0xff;
  return b;
}

function readUInt32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] << 24) |
      (buf[offset + 1] << 16) |
      (buf[offset + 2] << 8) |
      buf[offset + 3]) >>>
    0
  );
}

export interface ServerHelloResult {
  serverHelloHex: string;
  hash: Uint8Array;
  aesKey: Uint8Array;
}

export function generateServerHello(userId: string, pin: string): ServerHelloResult {
  const pinBytes = Buffer.from(pin, 'utf8');
  const pinHash = sha1Bytes(new Uint8Array(pinBytes));
  const aesKey = pinHash.slice(0, 16);

  const iv = new Uint8Array(BLOCK_SIZE);
  const encrypted = aesCbcNoPadEncrypt(aesKey, iv, hexToBytes(PUBLIC_KEY_HEX));
  const swapped = encryptParameterDataWithAES(encrypted);

  const userIdBytes = Buffer.from(userId, 'utf8');
  const data = Buffer.concat([Buffer.from(uint32BE(userIdBytes.length)), userIdBytes, Buffer.from(swapped)]);
  const dataHash = sha1Bytes(new Uint8Array(data));

  const serverHello = Buffer.concat([
    Buffer.from([0x01, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00]),
    Buffer.from(uint32BE(userIdBytes.length + 132)),
    data,
    Buffer.alloc(5, 0),
  ]);

  return {
    serverHelloHex: serverHello.toString('hex').toUpperCase(),
    hash: dataHash,
    aesKey,
  };
}

export interface ClientHelloResult {
  tokenHex: string;
  skPrime: Uint8Array;
}

export function parseClientHello(
  clientHelloHex: string,
  aesKey: Uint8Array,
  serverUserId: string
): ClientHelloResult | null {
  const USER_ID_LEN_POS = 11;
  const USER_ID_POS = 15;
  const GX_SIZE = 0x80;
  const SHA_DIGEST_LENGTH = 20;

  const data = hexToBytes(clientHelloHex);
  if (data.length < USER_ID_POS + GX_SIZE + SHA_DIGEST_LENGTH + 5) {
    return null;
  }

  const userIdLen = readUInt32BE(data, USER_ID_LEN_POS);
  if (USER_ID_POS + userIdLen + GX_SIZE + SHA_DIGEST_LENGTH + 5 > data.length) {
    return null;
  }

  const clientUserId = data.slice(USER_ID_POS, USER_ID_POS + userIdLen);
  const pEncWBGx = data.slice(USER_ID_POS + userIdLen, USER_ID_POS + userIdLen + GX_SIZE);

  const pEncGx = decryptParameterDataWithAES(pEncWBGx);
  const iv = new Uint8Array(BLOCK_SIZE);
  const pGx = aesCbcNoPadDecrypt(aesKey, iv, pEncGx);

  const BigIntCls = forge.jsbn.BigInteger;
  const bnPGx = new BigIntCls(Buffer.from(pGx).toString('hex') || '0', 16);
  const bnPrime = new BigIntCls(PRIME_HEX, 16);
  const bnPrivate = new BigIntCls(PRIVATE_KEY_HEX, 16);
  let secretHex = bnPGx.modPow(bnPrivate, bnPrime).toString(16);
  if (secretHex.length % 2 === 1) secretHex = '0' + secretHex;
  const secret = hexToBytes(secretHex);

  const hashOffset = USER_ID_POS + userIdLen + GX_SIZE;
  const dataHash2 = data.slice(hashOffset, hashOffset + SHA_DIGEST_LENGTH);
  const secret2 = Buffer.concat([Buffer.from(clientUserId), Buffer.from(secret)]);
  const dataHash3 = sha1Bytes(new Uint8Array(secret2));

  for (let i = 0; i < SHA_DIGEST_LENGTH; i++) {
    if (dataHash2[i] !== dataHash3[i]) {
      return null;
    }
  }

  const flagPos = hashOffset + SHA_DIGEST_LENGTH;
  if (data[flagPos] !== 0 || readUInt32BE(data, flagPos + 1) !== 0) {
    return null;
  }

  const finalBuffer = Buffer.concat([
    Buffer.from(clientUserId),
    Buffer.from(serverUserId, 'utf8'),
    Buffer.from(pGx),
    Buffer.from(hexToBytes(PUBLIC_KEY_HEX)),
    Buffer.from(secret),
  ]);
  const skPrime = sha1Bytes(new Uint8Array(finalBuffer));
  const skPrimeHash = sha1Bytes(Buffer.concat([Buffer.from(skPrime), Buffer.from([0x00])]));
  const ctx = applySamyGOKeyTransform(skPrimeHash.slice(0, 16));

  return {
    tokenHex: Buffer.from(ctx).toString('hex'),
    skPrime,
  };
}

export function generateServerAcknowledge(skPrime: Uint8Array): string {
  const hash = sha1Bytes(Buffer.concat([Buffer.from(skPrime), Buffer.from([0x01])]));
  return '0103000000000000000014' + Buffer.from(hash).toString('hex').toUpperCase() + '0000000000';
}

export function parseClientAcknowledge(clientAck: string, skPrime: Uint8Array): boolean {
  const hash = sha1Bytes(Buffer.concat([Buffer.from(skPrime), Buffer.from([0x02])]));
  const expected = '0104000000000000000014' + Buffer.from(hash).toString('hex').toUpperCase() + '0000000000';
  return clientAck.toUpperCase() === expected;
}

export function encryptCompanionCommand(tokenHex: string, sessionId: string, commandJson: string): string {
  const key = hexToBytes(tokenHex);
  const cipher = forge.cipher.createCipher('AES-ECB', forge.util.createBuffer(Buffer.from(key).toString('binary')));
  cipher.start();
  cipher.update(forge.util.createBuffer(commandJson, 'utf8'));
  cipher.finish();
  const encryptedBytes = new Uint8Array(Buffer.from(cipher.output.toHex(), 'hex'));
  const intArray = Array.from(encryptedBytes).join(',');

  return (
    '5::/com.samsung.companion:{"name":"callCommon","args":[{"Session_Id":' +
    sessionId +
    ',"body":"[' +
    intArray +
    ']"}]}'
  );
}
