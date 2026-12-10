import TcpSocket from 'react-native-tcp-socket';
import { Buffer } from 'buffer';
import {
  ANDROID_TV_KEYCODES,
  ProtobufStreamReader,
  encodePairingConfiguration,
  encodePairingOption,
  encodePairingRequest,
  encodePairingSecret,
  encodeRemoteConfigure,
  encodeRemoteKeyInject,
  encodeRemotePingResponse,
  encodeRemoteSetActive,
  parsePairingMessage,
  parseRemoteMessage,
} from '../protoLite';
import { computeAndroidTvPairingSecret, generateClientIdentityAsync } from '../tvCert';
import { ClientIdentity, TVAdapter, TVConnectOptions, TVProtocol, UniversalKey } from '../types';

export class AndroidTvAdapter implements TVAdapter {
  public readonly protocol: TVProtocol = 'androidtv';
  private remoteSocket: any = null;
  private pairingSocket: any = null;
  private identity: ClientIdentity | null = null;
  private connected = false;
  private disposed = false;
  private awaitingPin = false;

  constructor(private readonly opts: TVConnectOptions) {
    this.identity = opts.clientIdentity ?? null;
  }

  async connect() {
    this.disposed = false;
    this.connected = false;
    try {
      if (!this.identity) {
        this.identity = await generateClientIdentityAsync();
      }
      if (this.disposed) return;
      this.connectRemotePort(true);
    } catch (err: any) {
      if (!this.disposed) {
        this.opts.onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  }

  private connectRemotePort(allowPairingFallback: boolean) {
    if (this.disposed || !this.identity) return;
    const reader = new ProtobufStreamReader();
    let configured = false;
    let settled = false;

    const sock = TcpSocket.connectTLS(
      {
        host: this.opts.ip,
        port: 6466,
        cert: this.identity.cert,
        key: this.identity.key,
        rejectUnauthorized: false,
        connectTimeout: 3500,
      } as any,
      () => {
        if (this.disposed) {
          sock.destroy();
        }
      }
    );

    this.remoteSocket = sock;

    const startupTimer = setTimeout(() => {
      if (!configured && !settled && !this.disposed) {
        settled = true;
        try {
          sock.destroy();
        } catch {}
        if (allowPairingFallback) {
          this.connectPairingPort();
        } else {
          this.opts.onError(new Error('Android TV remote connection timed out'));
        }
      }
    }, 3500);

    sock.on('data', (chunk: Buffer | string) => {
      if (this.disposed) return;
      const bytes = new Uint8Array(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const messages = reader.push(bytes);

      for (const payload of messages) {
        const msg = parseRemoteMessage(payload);
        if (msg.hasRemoteConfigure && !configured) {
          sock.write(encodeRemoteConfigure());
          sock.write(encodeRemoteSetActive(622));
        }
        if ((msg.hasRemoteSetActive || msg.hasRemoteConfigure) && !configured) {
          configured = true;
          settled = true;
          clearTimeout(startupTimer);
          this.connected = true;
          this.opts.onConnected({
            protocol: 'androidtv',
            clientIdentity: this.identity ?? undefined,
          });
        }
        if (msg.pingVal1 !== undefined) {
          sock.write(encodeRemotePingResponse(msg.pingVal1));
        }
      }
    });

    sock.on('error', (err: any) => {
      clearTimeout(startupTimer);
      if (this.disposed) return;
      if (!configured && !settled) {
        settled = true;
        if (allowPairingFallback) {
          this.connectPairingPort();
        } else {
          this.opts.onError(err instanceof Error ? err : new Error(String(err)));
        }
      } else if (this.connected) {
        this.connected = false;
        this.opts.onDisconnected?.();
      }
    });

    sock.on('close', () => {
      clearTimeout(startupTimer);
      const wasConnected = this.connected;
      this.connected = false;
      if (this.disposed) return;
      if (!configured && !settled) {
        settled = true;
        if (allowPairingFallback) {
          this.connectPairingPort();
        } else {
          this.opts.onError(new Error('Android TV rejected TLS connection'));
        }
      } else if (wasConnected) {
        this.opts.onDisconnected?.();
      }
    });
  }

  private connectPairingPort() {
    if (this.disposed || !this.identity) return;
    const reader = new ProtobufStreamReader();
    let pinPrompted = false;
    let paired = false;

    const sock = TcpSocket.connectTLS(
      {
        host: this.opts.ip,
        port: 6467,
        cert: this.identity.cert,
        key: this.identity.key,
        rejectUnauthorized: false,
        connectTimeout: 4000,
      } as any,
      () => {
        if (this.disposed) {
          sock.destroy();
          return;
        }
        sock.write(encodePairingRequest('Teleremo', 'teleremo'));
      }
    );

    this.pairingSocket = sock;

    const connectTimer = setTimeout(() => {
      if (!pinPrompted && !paired && !this.disposed) {
        try {
          sock.destroy();
        } catch {}
        this.opts.onError(new Error('Android TV pairing port 6467 timed out'));
      }
    }, 5000);

    sock.on('data', (chunk: Buffer | string) => {
      if (this.disposed) return;
      const bytes = new Uint8Array(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const messages = reader.push(bytes);

      for (const payload of messages) {
        const msg = parsePairingMessage(payload);
        if (msg.status && msg.status !== 200) {
          if (this.awaitingPin) {
            this.opts.onPinError?.(new Error(`Pairing rejected (status ${msg.status})`));
          } else {
            this.opts.onError(new Error(`Android TV pairing error (${msg.status})`));
          }
          continue;
        }

        if (msg.hasPairingRequestAck) {
          sock.write(encodePairingOption());
        } else if (msg.hasOptions) {
          sock.write(encodePairingConfiguration());
        } else if (msg.hasConfigurationAck) {
          clearTimeout(connectTimer);
          pinPrompted = true;
          this.awaitingPin = true;
          this.opts.onPinRequired?.({ protocol: 'androidtv', pinLength: 6, alphanumeric: true });
        } else if (msg.hasSecretAck) {
          paired = true;
          this.awaitingPin = false;
          try {
            sock.destroy();
          } catch {}
          this.pairingSocket = null;
          this.connectRemotePort(false);
        }
      }
    });

    sock.on('error', (err: any) => {
      clearTimeout(connectTimer);
      if (this.disposed || paired) return;
      this.awaitingPin = false;
      this.opts.onError(err instanceof Error ? err : new Error(String(err)));
    });

    sock.on('close', () => {
      clearTimeout(connectTimer);
      if (this.disposed || paired) return;
      if (this.awaitingPin) {
        this.awaitingPin = false;
        this.opts.onPinError?.(new Error('Android TV closed pairing session'));
      } else if (!pinPrompted) {
        this.opts.onError(new Error('Could not open Android TV pairing port 6467'));
      }
    });
  }

  submitPin(pin: string) {
    if (this.disposed || !this.pairingSocket || !this.identity) return;
    try {
      const peerCert = this.pairingSocket.getPeerCertificate();
      const secret = computeAndroidTvPairingSecret(this.identity.cert, peerCert, pin);
      this.pairingSocket.write(encodePairingSecret(secret));
    } catch (err: any) {
      this.opts.onPinError?.(err instanceof Error ? err : new Error(String(err)));
    }
  }

  sendKey(key: UniversalKey) {
    if (!this.connected || !this.remoteSocket || this.disposed) return;
    const keyCode = ANDROID_TV_KEYCODES[key];
    if (!keyCode) return;
    this.remoteSocket.write(encodeRemoteKeyInject(keyCode, 3));
  }

  isConnected(): boolean {
    return this.connected;
  }

  disconnect() {
    this.disposed = true;
    this.connected = false;
    this.awaitingPin = false;
    try {
      this.pairingSocket?.destroy();
    } catch {}
    this.pairingSocket = null;
    try {
      this.remoteSocket?.destroy();
    } catch {}
    this.remoteSocket = null;
  }
}
