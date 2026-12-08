import { UniversalKey } from './types';

// Minimal Protobuf Wire Encoder / Decoder + Varint Framing for Android TV Remote v2

function utf8Encode(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) {
      out.push(c);
    } else if (c < 0x800) {
      out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const c2 = str.charCodeAt(++i);
      c = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
      out.push(
        0xf0 | (c >> 18),
        0x80 | ((c >> 12) & 0x3f),
        0x80 | ((c >> 6) & 0x3f),
        0x80 | (c & 0x3f)
      );
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return new Uint8Array(out);
}

export function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export function encodeVarint(value: number): Uint8Array {
  const bytes: number[] = [];
  let v = value >>> 0;
  while (v >= 0x80) {
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  bytes.push(v);
  return new Uint8Array(bytes);
}

export function decodeVarint(buf: Uint8Array, offset = 0): { value: number; nextOffset: number } | null {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length) {
    const b = buf[pos++];
    result |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return { value: result >>> 0, nextOffset: pos };
    }
    shift += 7;
    if (shift > 35) {
      throw new Error('Varint overflow');
    }
  }
  return null;
}

function encodeVarintField(fieldNumber: number, value: number): Uint8Array {
  return concatBytes(encodeVarint((fieldNumber << 3) | 0), encodeVarint(value));
}

function encodeBytesField(fieldNumber: number, payload: Uint8Array): Uint8Array {
  return concatBytes(encodeVarint((fieldNumber << 3) | 2), encodeVarint(payload.length), payload);
}

function encodeStringField(fieldNumber: number, text: string): Uint8Array {
  return encodeBytesField(fieldNumber, utf8Encode(text));
}

/** Wraps a protobuf message with its varint byte-length prefix. */
export function frameProtoMessage(payload: Uint8Array): Uint8Array {
  return concatBytes(encodeVarint(payload.length), payload);
}

/**
 * Buffers incoming TCP/TLS chunks and extracts length-delimited protobuf payloads.
 */
export class ProtobufStreamReader {
  private buffer: Uint8Array = new Uint8Array(0);

  push(chunk: Uint8Array): Uint8Array[] {
    this.buffer = concatBytes(this.buffer, chunk);
    const messages: Uint8Array[] = [];

    while (this.buffer.length > 0) {
      const lenInfo = decodeVarint(this.buffer, 0);
      if (!lenInfo) break;
      const totalNeeded = lenInfo.nextOffset + lenInfo.value;
      if (this.buffer.length < totalNeeded) break;
      messages.push(this.buffer.slice(lenInfo.nextOffset, totalNeeded));
      this.buffer = this.buffer.slice(totalNeeded);
    }

    return messages;
  }
}

export interface DecodedFields {
  varints: Record<number, number[]>;
  bytes: Record<number, Uint8Array[]>;
}

/** Decodes top-level protobuf fields into varint and length-delimited buckets. */
export function parseProtoFields(buf: Uint8Array): DecodedFields {
  const varints: Record<number, number[]> = {};
  const bytes: Record<number, Uint8Array[]> = {};
  let pos = 0;

  while (pos < buf.length) {
    const tag = decodeVarint(buf, pos);
    if (!tag) break;
    pos = tag.nextOffset;
    const fieldNumber = tag.value >>> 3;
    const wireType = tag.value & 0x7;

    if (wireType === 0) {
      const val = decodeVarint(buf, pos);
      if (!val) break;
      pos = val.nextOffset;
      (varints[fieldNumber] ??= []).push(val.value);
    } else if (wireType === 1) {
      pos += 8;
    } else if (wireType === 2) {
      const len = decodeVarint(buf, pos);
      if (!len) break;
      pos = len.nextOffset;
      const slice = buf.slice(pos, pos + len.value);
      pos += len.value;
      (bytes[fieldNumber] ??= []).push(slice);
    } else if (wireType === 5) {
      pos += 4;
    } else {
      break;
    }
  }

  return { varints, bytes };
}

// ─── Pairing Protocol (Port 6467) ─────────────────────────────────────────────

const STATUS_OK = 200;
const PROTOCOL_VERSION = 2;
const ENCODING_HEXADECIMAL = 3;
const ROLE_TYPE_INPUT = 1;

export function encodePairingRequest(clientName = 'Teleremo', serviceName = 'teleremo'): Uint8Array {
  const inner = concatBytes(encodeStringField(1, serviceName), encodeStringField(2, clientName));
  return frameProtoMessage(
    concatBytes(
      encodeVarintField(1, PROTOCOL_VERSION),
      encodeVarintField(2, STATUS_OK),
      encodeBytesField(10, inner)
    )
  );
}

export function encodePairingOption(): Uint8Array {
  const encoding = concatBytes(encodeVarintField(1, ENCODING_HEXADECIMAL), encodeVarintField(2, 6));
  const options = concatBytes(encodeBytesField(1, encoding), encodeVarintField(3, ROLE_TYPE_INPUT));
  return frameProtoMessage(
    concatBytes(
      encodeVarintField(1, PROTOCOL_VERSION),
      encodeVarintField(2, STATUS_OK),
      encodeBytesField(20, options)
    )
  );
}

export function encodePairingConfiguration(): Uint8Array {
  const encoding = concatBytes(encodeVarintField(1, ENCODING_HEXADECIMAL), encodeVarintField(2, 6));
  const config = concatBytes(encodeBytesField(1, encoding), encodeVarintField(2, ROLE_TYPE_INPUT));
  return frameProtoMessage(
    concatBytes(
      encodeVarintField(1, PROTOCOL_VERSION),
      encodeVarintField(2, STATUS_OK),
      encodeBytesField(30, config)
    )
  );
}

export function encodePairingSecret(secretBytes: Uint8Array): Uint8Array {
  const secretMsg = encodeBytesField(1, secretBytes);
  return frameProtoMessage(
    concatBytes(
      encodeVarintField(1, PROTOCOL_VERSION),
      encodeVarintField(2, STATUS_OK),
      encodeBytesField(40, secretMsg)
    )
  );
}

export interface ParsedPairingMessage {
  status: number;
  hasPairingRequestAck: boolean;
  hasOptions: boolean;
  hasConfigurationAck: boolean;
  hasSecretAck: boolean;
}

export function parsePairingMessage(buf: Uint8Array): ParsedPairingMessage {
  const fields = parseProtoFields(buf);
  return {
    status: fields.varints[2]?.[0] ?? 0,
    hasPairingRequestAck: Boolean(fields.bytes[11]?.length),
    hasOptions: Boolean(fields.bytes[20]?.length),
    hasConfigurationAck: Boolean(fields.bytes[31]?.length),
    hasSecretAck: Boolean(fields.bytes[41]?.length),
  };
}

// ─── Remote Control Protocol (Port 6466) ──────────────────────────────────────

export function encodeRemoteConfigure(
  model = 'Teleremo Mobile',
  vendor = 'Teleremo',
  packageName = 'com.jesuisapres.teleremo',
  appVersion = '26.1.0'
): Uint8Array {
  const deviceInfo = concatBytes(
    encodeStringField(1, model),
    encodeStringField(2, vendor),
    encodeVarintField(3, 1),
    encodeStringField(4, '1'),
    encodeStringField(5, packageName),
    encodeStringField(6, appVersion)
  );
  const configure = concatBytes(encodeVarintField(1, 622), encodeBytesField(2, deviceInfo));
  return frameProtoMessage(encodeBytesField(1, configure));
}

export function encodeRemoteSetActive(active = 622): Uint8Array {
  const setActive = encodeVarintField(1, active);
  return frameProtoMessage(encodeBytesField(2, setActive));
}

export function encodeRemotePingResponse(val1: number): Uint8Array {
  const pingResp = encodeVarintField(1, val1);
  return frameProtoMessage(encodeBytesField(9, pingResp));
}

export const ANDROID_TV_KEYCODES: Record<UniversalKey, number> = {
  POWER: 26,
  SOURCE: 178,
  NUM_0: 7,
  NUM_1: 8,
  NUM_2: 9,
  NUM_3: 10,
  NUM_4: 11,
  NUM_5: 12,
  NUM_6: 13,
  NUM_7: 14,
  NUM_8: 15,
  NUM_9: 16,
  MINUS: 69,
  PRECH: 229,
  VOL_UP: 24,
  VOL_DOWN: 25,
  MUTE: 164,
  CH_LIST: 172,
  CH_UP: 166,
  CH_DOWN: 167,
  MENU: 82,
  HOME: 3,
  GUIDE: 172,
  TOOLS: 82,
  INFO: 165,
  UP: 19,
  DOWN: 20,
  LEFT: 21,
  RIGHT: 22,
  OK: 23,
  BACK: 4,
  EXIT: 4,
  REWIND: 89,
  PAUSE: 127,
  FF: 90,
  PLAY: 126,
  STOP: 86,
};

export function encodeRemoteKeyInject(keyCode: number, direction = 3): Uint8Array {
  const inject = concatBytes(encodeVarintField(1, keyCode), encodeVarintField(2, direction));
  return frameProtoMessage(encodeBytesField(10, inject));
}

export interface ParsedRemoteMessage {
  hasRemoteConfigure: boolean;
  hasRemoteSetActive: boolean;
  pingVal1?: number;
}

export function parseRemoteMessage(buf: Uint8Array): ParsedRemoteMessage {
  const fields = parseProtoFields(buf);
  let pingVal1: number | undefined;
  if (fields.bytes[8]?.length) {
    const pingFields = parseProtoFields(fields.bytes[8][0]);
    pingVal1 = pingFields.varints[1]?.[0] ?? 0;
  }
  return {
    hasRemoteConfigure: Boolean(fields.bytes[1]?.length),
    hasRemoteSetActive: Boolean(fields.bytes[2]?.length),
    pingVal1,
  };
}
