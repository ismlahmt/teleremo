import TcpSocket from 'react-native-tcp-socket';
import { encode as btoa } from 'base-64';
import { TlsWebSocket } from '../tlsWebSocket';
import {
  encryptCompanionCommand,
  generateServerAcknowledge,
  generateServerHello,
  parseClientAcknowledge,
  parseClientHello,
} from '../samsungCrypto';
import { TVAdapter, TVConnectOptions, TVProtocol, UniversalKey } from '../types';

const SAMSUNG_USER_ID = '654321';
const SAMSUNG_APP_ID = '12345';
const SAMSUNG_DEVICE_ID = '7e509404-9d7c-46b4-8f6a-e2a9668ad184';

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

interface EncryptedSessionData {
  type: 'samsung_encrypted';
  token: string;
  sessionId: string;
}

function parseEncryptedToken(raw?: string): EncryptedSessionData | null {
  if (!raw || !raw.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed?.type === 'samsung_encrypted' &&
      typeof parsed.token === 'string' &&
      typeof parsed.sessionId === 'string'
    ) {
      return parsed;
    }
  } catch {}
  return null;
}

function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 2500
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('HTTP Timeout')), timeoutMs);
    fetch(url, init)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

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
  private encryptedSession: EncryptedSessionData | null = null;
  private awaitingEncryptedPin = false;
  private authTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly opts: TVConnectOptions) {
    this.encryptedSession = parseEncryptedToken(opts.savedToken);
    this.activeToken = this.encryptedSession ? undefined : opts.savedToken;
    if (opts.protocol === 'samsung_encrypted') {
      this.protocol = 'samsung_encrypted';
    }
  }

  connect() {
    this.disposed = false;
    this.connected = false;
    this.awaitingEncryptedPin = false;

    if (this.opts.protocol === 'samsung_encrypted') {
      this.tryEncrypted();
      return;
    }

    if (this.opts.protocol === 'samsung_legacy') {
      this.tryLegacyTcp();
      return;
    }

    // 1. Try secure WSS 8002 first (2018+ Tizen TVs)
    this.tryWebSocket(true, 8002, async () => {
      if (this.disposed) return;
      // 2. Check for 2014-2015 H/J/JU Encrypted TV (ports 8080/8000) before unencrypted 8001,
      // because 2015 J-series opens 8001 MSF channel yet ignores ms.remote.control keys on 8001.
      const isEncryptedModel = await this.probeEncryptedSupport();
      if (this.disposed) return;
      if (isEncryptedModel) {
        this.tryEncrypted();
        return;
      }

      // 3. Fallback to unencrypted WS 8001 (2016-2017 Tizen TVs)
      this.tryWebSocket(false, 8001, () => {
        // 4. Fallback to Legacy TCP 55000 (pre-2014 C/D/E/F Samsung TVs)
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

  private async probeEncryptedSupport(): Promise<boolean> {
    try {
      const res = await fetchWithTimeout(
        `http://${this.opts.ip}:8080/ws/apps/CloudPINPage`,
        {},
        1300
      );
      if (res.ok) return true;
    } catch {}
    try {
      const res = await fetchWithTimeout(
        `http://${this.opts.ip}:8000/socket.io/1/?t=${Date.now()}`,
        {},
        1300
      );
      if (res.ok) return true;
    } catch {}
    return false;
  }

  private async tryEncrypted() {
    if (this.disposed) return;
    if (this.encryptedSession) {
      const ok = await this.openEncryptedSocket(this.encryptedSession);
      if (ok || this.disposed) return;
      // Saved session expired or invalid -> fall back to fresh 4-digit PIN pairing
      this.encryptedSession = null;
    }
    await this.startEncryptedPairing();
  }

  private pairingUrl(step: number, extra = ''): string {
    return (
      `http://${this.opts.ip}:8080/ws/pairing?step=${step}` +
      `&app_id=${SAMSUNG_APP_ID}&device_id=${SAMSUNG_DEVICE_ID}${extra}`
    );
  }

  private async startEncryptedPairing() {
    try {
      let pinAlreadyOnTv = false;
      try {
        const checkRes = await fetchWithTimeout(
          `http://${this.opts.ip}:8080/ws/apps/CloudPINPage`,
          {},
          2500
        );
        const page = await checkRes.text();
        const match = page.match(/state>([^<>]*)<\/state>/i);
        if (match && match[1].toLowerCase() !== 'stopped') {
          pinAlreadyOnTv = true;
        }
      } catch {}

      if (!pinAlreadyOnTv) {
        await fetchWithTimeout(
          `http://${this.opts.ip}:8080/ws/apps/CloudPINPage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: 'pin4',
          },
          3000
        );
      }

      if (this.disposed) return;
      this.awaitingEncryptedPin = true;
      this.protocol = 'samsung_encrypted';
      this.opts.onPinRequired?.({
        protocol: 'samsung_encrypted',
        pinLength: 4,
        alphanumeric: false,
      });
    } catch (err: any) {
      if (!this.disposed) {
        this.opts.onError(
          err instanceof Error ? err : new Error('Could not display PIN on Samsung TV')
        );
      }
    }
  }

  async submitPin(pin: string) {
    if (!this.awaitingEncryptedPin || this.disposed) return;
    const cleanPin = pin.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      this.opts.onPinError?.(new Error('Invalid 4-digit PIN'));
      return;
    }

    try {
      // Step 0: initialize pairing session
      await fetchWithTimeout(this.pairingUrl(0, '&type=1'), {}, 3500);
      if (this.disposed) return;

      // Step 1: ServerHello encrypted with SHA1(pin)
      const hello = generateServerHello(SAMSUNG_USER_ID, cleanPin);
      const step1Body =
        '{"auth_Data":{"auth_type":"SPC","GeneratorServerHello":"' +
        hello.serverHelloHex +
        '"}}';
      const step1Res = await fetchWithTimeout(
        this.pairingUrl(1),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: step1Body,
        },
        4000
      );
      const step1Text = await step1Res.text();
      if (this.disposed) return;

      const chMatch = step1Text.match(
        /request_id.*?(\d).*?GeneratorClientHello.*?:.*?(\d[0-9a-zA-Z]*)/i
      );
      if (!chMatch) {
        this.opts.onPinError?.(new Error('Invalid response from Samsung TV'));
        return;
      }

      const parsedHello = parseClientHello(chMatch[2], hello.aesKey, SAMSUNG_USER_ID);
      if (!parsedHello) {
        this.opts.onPinError?.(new Error('Wrong PIN code'));
        return;
      }

      // Step 2: Acknowledge exchange -> obtain session_id
      const serverAck = generateServerAcknowledge(parsedHello.skPrime);
      const step2Body =
        '{"auth_Data":{"auth_type":"SPC","request_id":"0","ServerAckMsg":"' +
        serverAck +
        '"}}';
      const step2Res = await fetchWithTimeout(
        this.pairingUrl(2),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: step2Body,
        },
        4000
      );
      const step2Text = await step2Res.text();
      if (this.disposed) return;

      let authData = step2Text;
      try {
        const json = JSON.parse(step2Text);
        authData = json.auth_data || '';
      } catch {}

      if (!authData) {
        // PIN window expired; re-open PIN screen on TV
        await this.startEncryptedPairing();
        this.opts.onPinError?.(new Error('PIN window expired, please try the new PIN'));
        return;
      }

      const ackMatch = authData.match(
        /ClientAckMsg.*?:.*?(\d[0-9a-zA-Z]*).*?session_id.*?(\d+)/i
      );
      if (!ackMatch || !parseClientAcknowledge(ackMatch[1], parsedHello.skPrime)) {
        this.opts.onPinError?.(new Error('Samsung TV acknowledgment failed'));
        return;
      }

      const sessionId = ackMatch[2];
      // Dismiss CloudPINPage on TV screen
      try {
        await fetchWithTimeout(
          `http://${this.opts.ip}:8080/ws/apps/CloudPINPage/run`,
          { method: 'DELETE' },
          2500
        );
      } catch {}

      if (this.disposed) return;
      this.awaitingEncryptedPin = false;

      const sessionData: EncryptedSessionData = {
        type: 'samsung_encrypted',
        token: parsedHello.tokenHex,
        sessionId,
      };
      this.encryptedSession = sessionData;

      const opened = await this.openEncryptedSocket(sessionData);
      if (!opened && !this.disposed) {
        this.opts.onError(new Error('Paired with Samsung TV, but port 8000 socket failed'));
      }
    } catch (err: any) {
      if (!this.disposed) {
        this.opts.onPinError?.(
          err instanceof Error ? err : new Error('Samsung pairing failed')
        );
      }
    }
  }

  private openEncryptedSocket(sessionData: EncryptedSessionData): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.disposed) {
        resolve(false);
        return;
      }

      fetchWithTimeout(
        `http://${this.opts.ip}:8000/socket.io/1/?t=${Date.now()}`,
        {},
        2500
      )
        .then((res) => res.text())
        .then((text) => {
          if (this.disposed) {
            resolve(false);
            return;
          }
          const sid = text.split(':')[0]?.trim();
          if (!sid) {
            resolve(false);
            return;
          }

          let settled = false;
          const sock = new TlsWebSocket({
            host: this.opts.ip,
            port: 8000,
            path: `/socket.io/1/websocket/${sid}`,
            secure: false,
            connectTimeoutMs: 3500,
            onOpen: () => {
              if (this.disposed) {
                sock.close();
                resolve(false);
                return;
              }
              sock.send('1::/com.samsung.companion');
              settled = true;
              this.protocol = 'samsung_encrypted';
              this.connected = true;
              this.opts.onConnected({
                protocol: 'samsung_encrypted',
                token: JSON.stringify(sessionData),
              });
              resolve(true);
            },
            onMessage: (msg) => {
              // Reply to Socket.IO v0.9 heartbeat frames
              if (msg === '2::' || msg.startsWith('2::')) {
                sock.send('2::');
              }
            },
            onError: () => {
              const wasConn = this.connected;
              this.connected = false;
              if (!settled) {
                settled = true;
                resolve(false);
              } else if (wasConn && !this.disposed) {
                this.opts.onDisconnected?.();
              }
            },
            onClose: () => {
              const wasConn = this.connected;
              this.connected = false;
              if (!settled) {
                settled = true;
                resolve(false);
              } else if (wasConn && !this.disposed) {
                this.opts.onDisconnected?.();
              }
            },
          });

          this.ws = sock;
          sock.connect();
        })
        .catch(() => resolve(false));
    });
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

    if (
      this.protocol === 'samsung_encrypted' &&
      this.ws?.isOpen() &&
      this.encryptedSession
    ) {
      const cmdJson = JSON.stringify({
        method: 'POST',
        body: {
          plugin: 'RemoteControl',
          param1: 'uuid:12345',
          param2: 'Click',
          param3: samsungKey,
          param4: false,
          api: 'SendRemoteKey',
          version: '1.000',
        },
      });
      const frame = encryptCompanionCommand(
        this.encryptedSession.token,
        this.encryptedSession.sessionId,
        cmdJson
      );
      this.ws.send(frame);
    } else if (this.protocol === 'samsung' && this.ws?.isOpen()) {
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
    this.awaitingEncryptedPin = false;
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
