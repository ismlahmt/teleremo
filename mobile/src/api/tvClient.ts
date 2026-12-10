import { SamsungAdapter } from './tv/adapters/samsungAdapter';
import { LgAdapter } from './tv/adapters/lgAdapter';
import { AndroidTvAdapter } from './tv/adapters/androidTvAdapter';
import { RokuAdapter } from './tv/adapters/rokuAdapter';
import { probeTvAtIp } from './tv/tvDiscovery';
import { ClientIdentity, TVAdapter, TVConnectOptions, TVProtocol, UniversalKey } from './tv/types';

export type { DiscoveredTV, TVProtocol, UniversalKey, ClientIdentity } from './tv/types';
export { scanForTVs, probeTvAtIp } from './tv/tvDiscovery';

type StatusListener = (connected: boolean, protocol: TVProtocol | null) => void;

function createAdapter(protocol: TVProtocol, opts: TVConnectOptions): TVAdapter {
  switch (protocol) {
    case 'samsung':
    case 'samsung_encrypted':
    case 'samsung_legacy':
      return new SamsungAdapter(opts);
    case 'lg':
      return new LgAdapter(opts);
    case 'androidtv':
      return new AndroidTvAdapter(opts);
    case 'roku':
      return new RokuAdapter(opts);
  }
}

class UniversalTVClient {
  private adapter: TVAdapter | null = null;
  private activeIp = '';
  private activeProtocol: TVProtocol | null = null;
  private connected = false;
  private connecting = false;
  private statusListeners = new Set<StatusListener>();

  subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.connected, this.activeProtocol);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private notifyStatus() {
    for (const listener of this.statusListeners) {
      listener(this.connected, this.activeProtocol);
    }
  }

  isConnected(): boolean {
    return this.connected && Boolean(this.adapter?.isConnected());
  }

  isConnectedTo(ip: string): boolean {
    return this.isConnected() && this.activeIp === ip;
  }

  getActiveProtocol(): TVProtocol | null {
    return this.activeProtocol;
  }

  async connect(opts: TVConnectOptions) {
    const { ip } = opts;
    if (!ip) {
      opts.onError(new Error('Missing TV IP'));
      return;
    }

    // Reuse an already-live connection to the same TV instead of opening duplicate sockets
    if (this.isConnectedTo(ip) && (!opts.protocol || opts.protocol === this.activeProtocol)) {
      opts.onConnected({ protocol: this.activeProtocol!, token: opts.savedToken });
      return;
    }

    this.disconnect();
    this.activeIp = ip;
    this.connecting = true;

    let protocol = opts.protocol;
    if (!protocol) {
      try {
        const probed = await probeTvAtIp(ip);
        protocol = probed?.protocol;
      } catch {}
    }

    // Abort if another connect() or disconnect() happened while probing
    if (this.activeIp !== ip || !this.connecting) {
      return;
    }

    // If probing didn't conclusively match, try Samsung -> Android TV -> LG -> Roku sequence
    const candidates: TVProtocol[] = protocol
      ? [protocol]
      : ['samsung', 'androidtv', 'lg', 'roku'];

    this.tryProtocolSequence(candidates, 0, opts);
  }

  private tryProtocolSequence(candidates: TVProtocol[], idx: number, opts: TVConnectOptions) {
    if (idx >= candidates.length) {
      this.connecting = false;
      this.connected = false;
      this.activeProtocol = null;
      this.notifyStatus();
      opts.onError(new Error('Could not connect using any supported TV protocol'));
      return;
    }

    const proto = candidates[idx];
    let settled = false;

    const adapter = createAdapter(proto, {
      ...opts,
      protocol: proto,
      onConnected: (info) => {
        settled = true;
        this.connecting = false;
        this.connected = true;
        this.activeProtocol = info.protocol;
        this.notifyStatus();
        opts.onConnected(info);
      },
      onPinRequired: (info) => {
        settled = true;
        this.connecting = true;
        this.activeProtocol = info.protocol;
        opts.onPinRequired?.(info);
      },
      onPinError: (err) => {
        opts.onPinError?.(err);
      },
      onDisconnected: () => {
        this.connected = false;
        this.connecting = false;
        this.notifyStatus();
        opts.onDisconnected?.();
      },
      onError: (err) => {
        if (settled || idx + 1 >= candidates.length) {
          this.connecting = false;
          this.connected = false;
          this.notifyStatus();
          opts.onError(err);
        } else {
          this.adapter = null;
          this.tryProtocolSequence(candidates, idx + 1, opts);
        }
      },
    });

    this.adapter = adapter;
    adapter.connect();
  }

  submitPin(pin: string) {
    this.adapter?.submitPin?.(pin);
  }

  sendKey(key: UniversalKey) {
    if (!this.adapter || !this.connected) return;
    this.adapter.sendKey(key);
  }

  disconnect() {
    this.connecting = false;
    this.connected = false;
    this.activeIp = '';
    this.activeProtocol = null;
    if (this.adapter) {
      this.adapter.disconnect();
      this.adapter = null;
    }
    this.notifyStatus();
  }
}

export const tvClient = new UniversalTVClient();
