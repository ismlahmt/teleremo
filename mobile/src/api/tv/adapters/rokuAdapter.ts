import { TVAdapter, TVConnectOptions, TVProtocol, UniversalKey } from '../types';

const ROKU_KEY_MAP: Record<UniversalKey, string> = {
  POWER: 'PowerOff',
  SOURCE: 'InputTuner',
  NUM_0: 'Lit_0',
  NUM_1: 'Lit_1',
  NUM_2: 'Lit_2',
  NUM_3: 'Lit_3',
  NUM_4: 'Lit_4',
  NUM_5: 'Lit_5',
  NUM_6: 'Lit_6',
  NUM_7: 'Lit_7',
  NUM_8: 'Lit_8',
  NUM_9: 'Lit_9',
  MINUS: 'Lit_-',
  PRECH: 'Back',
  VOL_UP: 'VolumeUp',
  VOL_DOWN: 'VolumeDown',
  MUTE: 'VolumeMute',
  CH_LIST: 'Info',
  CH_UP: 'ChannelUp',
  CH_DOWN: 'ChannelDown',
  MENU: 'Home',
  HOME: 'Home',
  GUIDE: 'Info',
  TOOLS: 'Info',
  INFO: 'Info',
  UP: 'Up',
  DOWN: 'Down',
  LEFT: 'Left',
  RIGHT: 'Right',
  OK: 'Select',
  BACK: 'Back',
  EXIT: 'Home',
  REWIND: 'Rev',
  PAUSE: 'Play',
  FF: 'Fwd',
  PLAY: 'Play',
  STOP: 'Play',
};

export class RokuAdapter implements TVAdapter {
  public readonly protocol: TVProtocol = 'roku';
  private connected = false;
  private disposed = false;

  constructor(private readonly opts: TVConnectOptions) {}

  connect() {
    this.disposed = false;
    this.connected = false;
    const timer = setTimeout(() => {
      if (!this.connected && !this.disposed) {
        this.opts.onError(new Error('Roku TV connection timed out'));
      }
    }, 2500);

    fetch(`http://${this.opts.ip}:8060/query/device-info`)
      .then((res) => {
        clearTimeout(timer);
        if (this.disposed) return;
        if (!res.ok) {
          this.opts.onError(new Error(`Roku returned HTTP ${res.status}`));
          return;
        }
        this.connected = true;
        this.opts.onConnected({ protocol: 'roku' });
      })
      .catch((err) => {
        clearTimeout(timer);
        if (!this.disposed) {
          this.opts.onError(err instanceof Error ? err : new Error(String(err)));
        }
      });
  }

  sendKey(key: UniversalKey) {
    if (!this.connected || this.disposed) return;
    const rokuKey = ROKU_KEY_MAP[key];
    if (!rokuKey) return;
    fetch(`http://${this.opts.ip}:8060/keypress/${rokuKey}`, { method: 'POST' }).catch(() => {});
  }

  isConnected(): boolean {
    return this.connected;
  }

  disconnect() {
    this.disposed = true;
    this.connected = false;
  }
}
