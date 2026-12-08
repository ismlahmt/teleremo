import TcpSocket from 'react-native-tcp-socket';
import { Buffer } from 'buffer';
import { encode as btoa } from 'base-64';

export interface TlsWebSocketOptions {
  host: string;
  port: number;
  path: string;
  secure: boolean;
  connectTimeoutMs?: number;
  onOpen?: () => void;
  onMessage?: (text: string) => void;
  onClose?: () => void;
  onError?: (err: Error) => void;
}

/**
 * Lightweight RFC 6455 WebSocket client backed by react-native-tcp-socket.
 * Enables wss:// connections to local Smart TVs using self-signed TLS certificates
 * (Samsung Tizen :8002, LG webOS :3001) without Android OkHttp certificate rejection.
 */
export class TlsWebSocket {
  private socket: any = null;
  private handshakeDone = false;
  private rawBuffer = Buffer.alloc(0);
  private fragmentChunks: Buffer[] = [];
  private fragmentOpcode = 0;
  private closed = false;
  private opened = false;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly opts: TlsWebSocketOptions) {}

  connect() {
    const timeoutMs = this.opts.connectTimeoutMs ?? 4500;
    const onTcpConnected = () => {
      if (this.closed) return;
      this.sendUpgradeRequest();
    };

    try {
      this.socket = this.opts.secure
        ? TcpSocket.connectTLS(
            {
              host: this.opts.host,
              port: this.opts.port,
              rejectUnauthorized: false,
            } as any,
            onTcpConnected
          )
        : TcpSocket.createConnection(
            {
              host: this.opts.host,
              port: this.opts.port,
            },
            onTcpConnected
          );
    } catch (err: any) {
      this.fail(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    this.connectTimer = setTimeout(() => {
      if (!this.opened && !this.closed) {
        this.fail(new Error('WebSocket connection timeout'));
      }
    }, timeoutMs);

    this.socket.on('data', (chunk: Buffer | string) => {
      if (this.closed) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      this.rawBuffer = Buffer.concat([this.rawBuffer, buf]);

      if (!this.handshakeDone) {
        this.tryConsumeHandshake();
      } else {
        this.consumeFrames();
      }
    });

    this.socket.on('error', (err: any) => {
      this.fail(err instanceof Error ? err : new Error(String(err)));
    });

    this.socket.on('close', () => {
      this.clearTimer();
      const wasOpened = this.opened;
      this.opened = false;
      if (!this.closed) {
        this.closed = true;
        if (!wasOpened) {
          this.opts.onError?.(new Error('WebSocket closed before handshake'));
        } else {
          this.opts.onClose?.();
        }
      }
    });
  }

  private clearTimer() {
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private fail(err: Error) {
    this.clearTimer();
    if (this.closed) return;
    this.closed = true;
    this.opened = false;
    try {
      this.socket?.destroy();
    } catch {}
    this.socket = null;
    this.opts.onError?.(err);
  }

  private sendUpgradeRequest() {
    const keyBytes = new Uint8Array(16);
    for (let i = 0; i < 16; i++) {
      keyBytes[i] = Math.floor(Math.random() * 256);
    }
    let keyBin = '';
    for (let i = 0; i < 16; i++) keyBin += String.fromCharCode(keyBytes[i]);
    const secKey = btoa(keyBin);

    const request =
      `GET ${this.opts.path} HTTP/1.1\r\n` +
      `Host: ${this.opts.host}:${this.opts.port}\r\n` +
      `Upgrade: websocket\r\n` +
      `Connection: Upgrade\r\n` +
      `Sec-WebSocket-Key: ${secKey}\r\n` +
      `Sec-WebSocket-Version: 13\r\n` +
      `\r\n`;

    this.socket?.write(request);
  }

  private tryConsumeHandshake() {
    const headerEnd = this.rawBuffer.indexOf('\r\n\r\n');
    if (headerEnd === -1) return;

    const headerText = this.rawBuffer.slice(0, headerEnd).toString('utf8');
    this.rawBuffer = this.rawBuffer.slice(headerEnd + 4);

    if (!/^HTTP\/1\.[01]\s+101\b/i.test(headerText)) {
      this.fail(new Error(`WebSocket upgrade failed: ${headerText.split('\r\n')[0] || 'unknown'}`));
      return;
    }

    this.handshakeDone = true;
    this.opened = true;
    this.clearTimer();
    this.opts.onOpen?.();

    if (this.rawBuffer.length > 0) {
      this.consumeFrames();
    }
  }

  private consumeFrames() {
    while (this.rawBuffer.length >= 2) {
      const b0 = this.rawBuffer[0];
      const b1 = this.rawBuffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.rawBuffer.length < 4) return;
        payloadLen = this.rawBuffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.rawBuffer.length < 10) return;
        const hi = this.rawBuffer.readUInt32BE(2);
        const lo = this.rawBuffer.readUInt32BE(6);
        payloadLen = hi * 0x100000000 + lo;
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (this.rawBuffer.length < offset + maskLen + payloadLen) return;

      let payload = this.rawBuffer.slice(offset + maskLen, offset + maskLen + payloadLen);
      if (masked) {
        const mask = this.rawBuffer.slice(offset, offset + 4);
        const unmasked = Buffer.alloc(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i % 4];
        }
        payload = unmasked;
      }

      this.rawBuffer = this.rawBuffer.slice(offset + maskLen + payloadLen);

      if (opcode === 0x8) {
        // Close frame
        this.close();
        return;
      } else if (opcode === 0x9) {
        // Ping -> Pong
        this.sendFrame(0x0a, payload);
      } else if (opcode === 0x0a) {
        // Pong (ignore)
      } else if (opcode === 0x01 || opcode === 0x02 || opcode === 0x00) {
        if (opcode !== 0x00) {
          this.fragmentOpcode = opcode;
          this.fragmentChunks = [payload];
        } else {
          this.fragmentChunks.push(payload);
        }

        if (fin) {
          const full = Buffer.concat(this.fragmentChunks);
          this.fragmentChunks = [];
          if (this.fragmentOpcode === 0x01 || opcode === 0x01) {
            this.opts.onMessage?.(full.toString('utf8'));
          }
        }
      }
    }
  }

  private sendFrame(opcode: number, payloadBuf: Buffer) {
    if (!this.socket || this.closed || !this.opened) return;
    const len = payloadBuf.length;
    const headerSize = len < 126 ? 2 : len < 65536 ? 4 : 10;
    const frame = Buffer.alloc(headerSize + 4 + len);
    frame[0] = 0x80 | (opcode & 0x0f);

    if (len < 126) {
      frame[1] = 0x80 | len;
    } else if (len < 65536) {
      frame[1] = 0x80 | 126;
      frame.writeUInt16BE(len, 2);
    } else {
      frame[1] = 0x80 | 127;
      frame.writeUInt32BE(Math.floor(len / 0x100000000), 2);
      frame.writeUInt32BE(len >>> 0, 6);
    }

    const maskOffset = headerSize;
    for (let i = 0; i < 4; i++) {
      frame[maskOffset + i] = Math.floor(Math.random() * 256);
    }
    for (let i = 0; i < len; i++) {
      frame[maskOffset + 4 + i] = payloadBuf[i] ^ frame[maskOffset + (i % 4)];
    }

    this.socket.write(frame);
  }

  send(text: string) {
    this.sendFrame(0x01, Buffer.from(text, 'utf8'));
  }

  isOpen(): boolean {
    return this.opened && !this.closed;
  }

  close() {
    this.clearTimer();
    const wasOpened = this.opened;
    this.opened = false;
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket?.destroy();
    } catch {}
    this.socket = null;
    if (wasOpened) {
      this.opts.onClose?.();
    }
  }
}
