import TcpSocket from 'react-native-tcp-socket';
import { encode as btoa } from 'base-64';
import { TlsWebSocket } from '../tlsWebSocket';
import { TVAdapter, TVConnectOptions, TVProtocol, UniversalKey } from '../types';

const SAMSUNG_KEY_MAP: Record<UniversalKey, string> = {
  POWER: 'KEY_POWER',
  SOURCE: 'KEY_SOURCE',
  NUM_0: 'KEY_0',
  NUM_1: 'KEY_1',
  NUM_2: 'KEY_2',
  NUM_3: 'KEY_3',
  NUM_4: 'KEY_4',
  NUM_5: 'KEY_5',
  NUM_6: 'KEY_6',
  NUM_7: 'KEY_7',
  NUM_8: 'KEY_8',
  NUM_9: 'KEY_9',
  MINUS: 'KEY_MINUS',
  PRECH: 'KEY_PRECH',
  VOL_UP: 'KEY_VOLUP',
  VOL_DOWN: 'KEY_VOLDOWN',
  MUTE: 'KEY_MUTE',
  CH_LIST: 'KEY_CH_LIST',
  CH_UP: 'KEY_CHUP',
  CH_DOWN: 'KEY_CHDOWN',
  MENU: 'KEY_MENU',
  HOME: 'KEY_HOME',
  GUIDE: 'KEY_GUIDE',
  TOOLS: 'KEY_TOOLS',
  INFO: 'KEY_INFO',
  UP: 'KEY_UP',
  DOWN: 'KEY_DOWN',
  LEFT: 'KEY_LEFT',
  RIGHT: 'KEY_RIGHT',
  OK: 'KEY_ENTER',
  BACK: 'KEY_RETURN',
  EXIT: 'KEY_EXIT',
  REWIND: 'KEY_REWIND',
  PAUSE: 'KEY_PAUSE',
  FF: 'KEY_FF',
  PLAY: 'KEY_PLAY',
  STOP: 'KEY_STOP',
};

const serializeLegacyString = (str: string, isBase64: boolean): number[] => {
  const payloadStr = isBase64 ? btoa(str) : str;
  const bytes: number[] = [];
  for (let i = 0; i < payloadStr.length; i++) {
    bytes.push(payloadStr.charCodeAt(i));
  }
  return [bytes.length, 0x00, ...bytes];
};

const serializeRawBytes = (bytes: number[]): number[] => [bytes.length, 0x00, ...bytes];

export class SamsungAdapter implements TVAdapter {
  public protocol: TVProtocol = 'samsung';
  private ws: TlsWebSocket | null = null;
  private tcpClient: any = null;
  private connected = false;
  private disposed = false;
  private activeToken?: string;
  private authTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly opts: TVConnectOptions) {
    this.activeToken = opts.savedToken;
  }

  connect() {
    this.disposed = false;
    this.connected = false;
    // Try secure WSS 8002 first (2018+ Tizen TVs reject 8001 and require WSS + token)
    this.tryWebSocket(true, 8002, () => {
      // Fallback to unencrypted WS 8001 (2016-2017 Tizen TVs)
      this.tryWebSocket(false, 8001, () => {
        // Fallback to Legacy TCP 55000 (pre-2016 Samsung TVs)
        this.tryLegacyTcp();
      });
    });
  }

  private clearAuthTimer() {
    if (this.authTimer) {
      clearTimeout(this.authTimer);
      this.authTimer = null;
    }
  }

  private buildWsPath(): string {
    const encodedName = encodeURIComponent(btoa('Teleremo'));
    const tokenPart = this.activeToken ? `&token=${encodeURIComponent(this.activeToken)}` : '';
    return `/api/v2/channels/samsung.remote.control?name=${encodedName}${tokenPart}`;
  }

  private tryWebSocket(secure: boolean, port: number, onFallback: () => void) {
    if (this.disposed) return;

    let handshakeAcked = false;
    let opened = false;

    const sock = new TlsWebSocket({
      host: this.opts.ip,
      port,
      path: this.buildWsPath(),
      secure,
      connectTimeoutMs: 3500,
      onOpen: () => {
        if (this.disposed) {
          sock.close();
          return;
        }
        opened = true;
        // Wait up to 20s for user to accept the TV permission popup and receive ms.channel.connect
        this.clearAuthTimer();
        this.authTimer = setTimeout(() => {
          if (!handshakeAcked && !this.disposed) {
            sock.close();
            this.opts.onError(new Error('Samsung TV authorization timed out'));
          }
        }, 20000);
      },
      onMessage: (text) => {
        if (this.disposed) return;
        try {
          const msg = JSON.parse(text);
          if (msg?.event === 'ms.channel.connect') {
            handshakeAcked = true;
            this.clearAuthTimer();
            const newToken = msg?.data?.token ? String(msg.data.token) : this.activeToken;
            if (newToken) this.activeToken = newToken;
            this.connected = true;
            this.protocol = 'samsung';
            this.opts.onConnected({ protocol: 'samsung', token: newToken });
          } else if (
            msg?.event === 'ms.channel.unauthorized' ||
            msg?.event === 'ms.channel.timeOut'
          ) {
            this.clearAuthTimer();
            sock.close();
            this.opts.onError(new Error(`Samsung TV rejected connection: ${msg.event}`));
          }
        } catch {
          // Ignore non-JSON frames
        }
      },
      onError: () => {
        this.clearAuthTimer();
        if (this.disposed) return;
        if (!opened && !handshakeAcked) {
          onFallback();
        } else if (handshakeAcked) {
          const wasConnected = this.connected;
          this.connected = false;
          if (wasConnected) this.opts.onDisconnected?.();
        } else {
          this.opts.onError(new Error('Samsung TV closed before confirming access'));
        }
      },
      onClose: () => {
        this.clearAuthTimer();
        const wasConnected = this.connected;
        this.connected = false;
        if (this.disposed) return;
        if (!handshakeAcked) {
          if (!opened) {
            onFallback();
          } else {
            this.opts.onError(new Error('Samsung TV closed connection without authorization'));
          }
        } else if (wasConnected) {
          this.opts.onDisconnected?.();
        }
      },
    });

    this.ws = sock;
    sock.connect();
  }

  private tryLegacyTcp() {
    if (this.disposed) return;
    let settled = false;

    const failLegacy = (err: Error) => {
      if (settled || this.disposed) return;
      settled = true;
      this.connected = false;
      try {
        this.tcpClient?.destroy();
      } catch {}
      this.tcpClient = null;
      this.opts.onError(err);
    };

    try {
      const client = TcpSocket.createConnection(
        {
          port: 55000,
          host: this.opts.ip,
          connectTimeout: 3000,
        } as any,
        () => {
          if (this.disposed) {
            client.destroy();
            return;
          }
          const payload = [
            0x64,
            0x00,
            ...serializeLegacyString('Teleremo Mobile', true),
            ...serializeLegacyString('00-00-00-00-00-00', true),
            ...serializeLegacyString('Teleremo', true),
          ];
          const packet = [0x00, 0x00, 0x00, ...serializeRawBytes(payload)];
          client.write(new Uint8Array(packet));
        }
      );

      this.tcpClient = client;

      const legacyTimer = setTimeout(() => {
        if (!settled) {
          failLegacy(new Error('Legacy Samsung TV handshake timeout'));
        }
      }, 10000);

      client.on('data', (chunk: any) => {
        if (settled || this.disposed) return;
        const bytes = new Uint8Array(chunk);
        // Samsung Legacy TV sends 0x64 0x00 0x01 when allowed, 0x64 0x00 0x00 when denied
        for (let i = 0; i < bytes.length - 2; i++) {
          if (bytes[i] === 0x64 && bytes[i + 1] === 0x00) {
            if (bytes[i + 2] === 0x01) {
              settled = true;
              clearTimeout(legacyTimer);
              this.protocol = 'samsung_legacy';
              this.connected = true;
              this.opts.onConnected({ protocol: 'samsung_legacy' });
              return;
            } else if (bytes[i + 2] === 0x00) {
              clearTimeout(legacyTimer);
              failLegacy(new Error('Legacy Samsung TV access denied'));
              return;
            }
          }
        }
      });

      client.on('error', (err: any) => {
        clearTimeout(legacyTimer);
        if (!settled) {
          failLegacy(err instanceof Error ? err : new Error(String(err)));
        }
      });

      client.on('close', () => {
        clearTimeout(legacyTimer);
        const wasConnected = this.connected;
        this.connected = false;
        this.tcpClient = null;
        if (!settled) {
          failLegacy(new Error('Legacy Samsung TV closed connection'));
        } else if (wasConnected && !this.disposed) {
          this.opts.onDisconnected?.();
        }
      });
    } catch (err: any) {
      failLegacy(err instanceof Error ? err : new Error(String(err)));
    }
  }

  sendKey(key: UniversalKey) {
    if (!this.connected || this.disposed) return;
    const samsungKey = SAMSUNG_KEY_MAP[key];
    if (!samsungKey) return;

    if (this.protocol === 'samsung' && this.ws?.isOpen()) {
      this.ws.send(
        JSON.stringify({
          method: 'ms.remote.control',
          params: {
            Cmd: 'Click',
            DataOfCmd: samsungKey,
            Option: 'false',
            TypeOfRemote: 'SendRemoteKey',
          },
        })
      );
    } else if (this.protocol === 'samsung_legacy' && this.tcpClient) {
      const payload = [0x00, 0x00, 0x00, ...serializeLegacyString(samsungKey, true)];
      const packet = [0x00, 0x00, 0x00, ...serializeRawBytes(payload)];
      this.tcpClient.write(new Uint8Array(packet));
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  disconnect() {
    this.disposed = true;
    this.connected = false;
    this.clearAuthTimer();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.tcpClient) {
      try {
        this.tcpClient.destroy();
      } catch {}
      this.tcpClient = null;
    }
  }
}
