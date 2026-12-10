export type TVProtocol = 'samsung' | 'samsung_encrypted' | 'samsung_legacy' | 'lg' | 'androidtv' | 'roku';

export type UniversalKey =
  | 'POWER'
  | 'SOURCE'
  | 'NUM_0'
  | 'NUM_1'
  | 'NUM_2'
  | 'NUM_3'
  | 'NUM_4'
  | 'NUM_5'
  | 'NUM_6'
  | 'NUM_7'
  | 'NUM_8'
  | 'NUM_9'
  | 'MINUS'
  | 'PRECH'
  | 'VOL_UP'
  | 'VOL_DOWN'
  | 'MUTE'
  | 'CH_LIST'
  | 'CH_UP'
  | 'CH_DOWN'
  | 'MENU'
  | 'HOME'
  | 'GUIDE'
  | 'TOOLS'
  | 'INFO'
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'OK'
  | 'BACK'
  | 'EXIT'
  | 'REWIND'
  | 'PAUSE'
  | 'FF'
  | 'PLAY'
  | 'STOP';

export interface DiscoveredTV {
  ip: string;
  name: string;
  protocol: TVProtocol;
  brandLabel: string;
  model?: string;
}

export interface ClientIdentity {
  cert: string;
  key: string;
}

export interface TVConnectCallbacks {
  onConnected: (info: { protocol: TVProtocol; token?: string; clientIdentity?: ClientIdentity }) => void;
  onPinRequired?: (info: { protocol: TVProtocol; pinLength?: number; alphanumeric?: boolean }) => void;
  onPinError?: (err: Error) => void;
  onDisconnected?: () => void;
  onError: (err: Error) => void;
}

export interface TVConnectOptions extends TVConnectCallbacks {
  ip: string;
  protocol?: TVProtocol;
  savedToken?: string;
  clientIdentity?: ClientIdentity;
}

export interface TVAdapter {
  readonly protocol: TVProtocol;
  connect(): void;
  submitPin?(pin: string): void;
  sendKey(key: UniversalKey): void;
  disconnect(): void;
  isConnected(): boolean;
}
