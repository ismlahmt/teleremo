import { TlsWebSocket } from '../tlsWebSocket';
import { TVAdapter, TVConnectOptions, TVProtocol, UniversalKey } from '../types';

const LG_PERMISSIONS = [
  'LAUNCH',
  'LAUNCH_WEBAPP',
  'APP_TO_APP',
  'CLOSE',
  'TEST_OPEN',
  'TEST_PROTECTED',
  'CONTROL_AUDIO',
  'CONTROL_DISPLAY',
  'CONTROL_INPUT_JOYSTICK',
  'CONTROL_INPUT_MEDIA_RECORDING',
  'CONTROL_INPUT_MEDIA_PLAYBACK',
  'CONTROL_INPUT_TV',
  'CONTROL_POWER',
  'CONTROL_MOUSE_AND_KEYBOARD',
  'READ_APP_STATUS',
  'READ_CURRENT_CHANNEL',
  'READ_INPUT_DEVICE_LIST',
  'READ_NETWORK_STATE',
  'READ_RUNNING_APPS',
  'READ_TV_CHANNEL_LIST',
  'WRITE_NOTIFICATION_TOAST',
  'READ_POWER_STATE',
  'READ_COUNTRY_INFO',
];

const LG_POINTER_BUTTONS: Partial<Record<UniversalKey, string>> = {
  UP: 'UP',
  DOWN: 'DOWN',
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
  OK: 'ENTER',
  HOME: 'HOME',
  BACK: 'BACK',
  EXIT: 'EXIT',
  MENU: 'MENU',
  INFO: 'INFO',
  GUIDE: 'GUIDE',
  TOOLS: 'MENU',
  SOURCE: 'INPUT',
  CH_LIST: 'GUIDE',
  NUM_0: '0',
  NUM_1: '1',
  NUM_2: '2',
  NUM_3: '3',
  NUM_4: '4',
  NUM_5: '5',
  NUM_6: '6',
  NUM_7: '7',
  NUM_8: '8',
  NUM_9: '9',
  VOL_UP: 'VOLUMEUP',
  VOL_DOWN: 'VOLUMEDOWN',
  MUTE: 'MUTE',
  CH_UP: 'CHANNELUP',
  CH_DOWN: 'CHANNELDOWN',
  PLAY: 'PLAY',
  PAUSE: 'PAUSE',
  STOP: 'STOP',
  REWIND: 'REWIND',
  FF: 'FASTFORWARD',
};

const LG_SSAP_ENDPOINTS: Partial<Record<UniversalKey, string>> = {
  POWER: 'ssap://system/turnOff',
  VOL_UP: 'ssap://audio/volumeUp',
  VOL_DOWN: 'ssap://audio/volumeDown',
  CH_UP: 'ssap://tv/channelUp',
  CH_DOWN: 'ssap://tv/channelDown',
  PLAY: 'ssap://media.controls/play',
  PAUSE: 'ssap://media.controls/pause',
  STOP: 'ssap://media.controls/stop',
  REWIND: 'ssap://media.controls/rewind',
  FF: 'ssap://media.controls/fastForward',
};

export class LgAdapter implements TVAdapter {
  public readonly protocol: TVProtocol = 'lg';
  private ws: TlsWebSocket | null = null;
  private pointerWs: TlsWebSocket | null = null;
  private connected = false;
  private disposed = false;
  private reqSeq = 1;
  private muteState = false;
  private clientKey?: string;
  private authTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly opts: TVConnectOptions) {
    this.clientKey = opts.savedToken;
  }

  connect() {
    this.disposed = false;
    this.connected = false;
    this.tryConnect(true, 3001, () => {
      this.tryConnect(false, 3000, () => {
        this.opts.onError(new Error('Could not reach LG webOS TV on ports 3001 or 3000'));
      });
    });
  }

  private clearAuthTimer() {
    if (this.authTimer) {
      clearTimeout(this.authTimer);
      this.authTimer = null;
    }
  }

  private tryConnect(secure: boolean, port: number, onFallback: () => void) {
    if (this.disposed) return;
    let opened = false;
    let registered = false;

    const sock = new TlsWebSocket({
      host: this.opts.ip,
      port,
      path: '/',
      secure,
      connectTimeoutMs: 3500,
      onOpen: () => {
        if (this.disposed) {
          sock.close();
          return;
        }
        opened = true;
        const payload: Record<string, unknown> = {
          forcePairing: false,
          pairingType: 'PROMPT',
          manifest: {
            manifestVersion: 1,
            appVersion: '26.1.0',
            permissions: LG_PERMISSIONS,
            signatures: [
              {
                signatureVersion: 1,
                signature:
                  'eyJhbGdvcml0aG0iOiJSU0EtU0hBMjU2Iiwia2V5SWQiOiJ0ZXN0LXNpZ25pbmctY2VydCIsInNpZ25hdHVyZVZlcnNpb24iOjF9',
              },
            ],
          },
        };
        if (this.clientKey) {
          payload['client-key'] = this.clientKey;
        }
        sock.send(
          JSON.stringify({
            type: 'register',
            id: 'register_0',
            payload,
          })
        );

        this.clearAuthTimer();
        this.authTimer = setTimeout(() => {
          if (!registered && !this.disposed) {
            sock.close();
            this.opts.onError(new Error('LG webOS pairing confirmation timed out'));
          }
        }, 25000);
      },
      onMessage: (text) => {
        if (this.disposed) return;
        try {
          const msg = JSON.parse(text);
          if (msg.type === 'registered' && msg.id === 'register_0') {
            registered = true;
            this.clearAuthTimer();
            const newKey = msg.payload?.['client-key'] ? String(msg.payload['client-key']) : this.clientKey;
            if (newKey) this.clientKey = newKey;
            // Request pointer input socket for D-Pad, Home, Back, Menu, Numbers
            sock.send(
              JSON.stringify({
                id: 'pointer_req',
                type: 'request',
                uri: 'ssap://com.webos.service.networkinput/getPointerInputSocket',
              })
            );
          } else if (msg.id === 'pointer_req') {
            const socketPath: string | undefined = msg.payload?.socketPath;
            if (socketPath) {
              this.openPointerSocket(socketPath, () => {
                if (!this.connected && !this.disposed) {
                  this.connected = true;
                  this.opts.onConnected({ protocol: 'lg', token: this.clientKey });
                }
              });
            } else if (!this.connected && !this.disposed) {
              this.connected = true;
              this.opts.onConnected({ protocol: 'lg', token: this.clientKey });
            }
          } else if (msg.type === 'error' && msg.id === 'register_0') {
            this.clearAuthTimer();
            sock.close();
            this.opts.onError(new Error(msg.error || 'LG pairing rejected'));
          }
        } catch {
          // Ignore malformed frame
        }
      },
      onError: (err) => {
        this.clearAuthTimer();
        if (this.disposed) return;
        if (!opened && !registered) {
          onFallback();
        } else if (this.connected) {
          this.connected = false;
          this.opts.onDisconnected?.();
        } else {
          this.opts.onError(err);
        }
      },
      onClose: () => {
        this.clearAuthTimer();
        const wasConnected = this.connected;
        this.connected = false;
        if (this.disposed) return;
        if (!registered) {
          if (!opened) {
            onFallback();
          } else {
            this.opts.onError(new Error('LG TV closed connection before registration'));
          }
        } else if (wasConnected) {
          this.opts.onDisconnected?.();
        }
      },
    });

    this.ws = sock;
    sock.connect();
  }

  private openPointerSocket(socketUrl: string, onReady: () => void) {
    try {
      const match = socketUrl.match(/^(wss?):\/\/([^:/]+)(?::(\d+))?(\/.*)$/i);
      if (!match) {
        onReady();
        return;
      }
      const secure = match[1].toLowerCase() === 'wss';
      const host = match[2];
      const port = match[3] ? Number(match[3]) : secure ? 3001 : 3000;
      const path = match[4] || '/';

      const pSock = new TlsWebSocket({
        host,
        port,
        path,
        secure,
        connectTimeoutMs: 3500,
        onOpen: () => {
          onReady();
        },
        onError: () => {
          onReady();
        },
        onClose: () => {
          if (this.pointerWs === pSock) {
            this.pointerWs = null;
          }
        },
      });
      this.pointerWs = pSock;
      pSock.connect();
    } catch {
      onReady();
    }
  }

  private sendSsap(uri: string, payload?: Record<string, unknown>) {
    if (!this.ws?.isOpen()) return;
    this.ws.send(
      JSON.stringify({
        id: `cmd_${this.reqSeq++}`,
        type: 'request',
        uri,
        ...(payload ? { payload } : {}),
      })
    );
  }

  sendKey(key: UniversalKey) {
    if (!this.connected || this.disposed) return;

    const ssapUri = LG_SSAP_ENDPOINTS[key];
    if (ssapUri) {
      this.sendSsap(ssapUri);
      return;
    }

    if (key === 'MUTE' && !this.pointerWs?.isOpen()) {
      this.muteState = !this.muteState;
      this.sendSsap('ssap://audio/setMute', { mute: this.muteState });
      return;
    }

    const pointerBtn = LG_POINTER_BUTTONS[key];
    if (pointerBtn && this.pointerWs?.isOpen()) {
      this.pointerWs.send(`type:button\nname:${pointerBtn}\n\n`);
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  disconnect() {
    this.disposed = true;
    this.connected = false;
    this.clearAuthTimer();
    this.pointerWs?.close();
    this.pointerWs = null;
    this.ws?.close();
    this.ws = null;
  }
}
