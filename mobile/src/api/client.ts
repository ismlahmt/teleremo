import axios from 'axios';
import { store } from '../store';
import { generateRequestNonce, hmacSha256Hex } from '../utils/cryptoLite';

interface StoredAuth {
  id: string;
  key: string;
  offset?: number;
}

const runtimeClockOffsets: Record<string, number> = {};

export function updateClockOffset(ip: string, serverTime?: number) {
  if (typeof serverTime === 'number' && Number.isFinite(serverTime)) {
    runtimeClockOffsets[ip] = serverTime - Date.now();
  }
}

function parseStoredAuth(rawToken: string): StoredAuth | null {
  if (!rawToken) return null;
  try {
    const parsed = JSON.parse(rawToken);
    if (parsed && typeof parsed.id === 'string' && typeof parsed.key === 'string') {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function buildSignedHeaders(endpoint: string, auth: StoredAuth, offsetMs: number) {
  const ts = String(Math.round(Date.now() + offsetMs));
  const nonce = generateRequestNonce();
  const payload = `POST:/api/${endpoint}:${ts}:${nonce}`;
  const sig = hmacSha256Hex(auth.key, payload);
  return {
    'X-Auth-Id': auth.id,
    'X-Auth-Ts': ts,
    'X-Auth-Nonce': nonce,
    'X-Auth-Sig': sig,
  };
}

export const sendCommand = async (endpoint: string) => {
  const state = store.getState().settings;
  const ip = state.serverIp;
  if (!ip) {
    throw new Error('IP adresi girilmedi!');
  }

  const auth = parseStoredAuth(state.savedTokens[ip] || '');
  if (!auth) {
    throw new Error('Cihaz eşleşmesi bulunamadı veya güncellenmesi gerekiyor.');
  }

  const url = `http://${ip}:3000/api/${endpoint}`;
  const initialOffset = runtimeClockOffsets[ip] ?? auth.offset ?? 0;

  try {
    const response = await axios.post(url, {}, {
      timeout: 3000,
      headers: buildSignedHeaders(endpoint, auth, initialOffset),
    });
    return response.data;
  } catch (error: any) {
    const errData = error?.response?.data;
    if (
      error?.response?.status === 401 &&
      errData?.code === 'TIMESTAMP_EXPIRED' &&
      typeof errData?.serverTime === 'number'
    ) {
      const syncedOffset = errData.serverTime - Date.now();
      runtimeClockOffsets[ip] = syncedOffset;
      const retryRes = await axios.post(url, {}, {
        timeout: 3000,
        headers: buildSignedHeaders(endpoint, auth, syncedOffset),
      });
      return retryRes.data;
    }
    console.error('API Error:', error);
    throw error;
  }
};
