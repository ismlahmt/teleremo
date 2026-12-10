import TcpSocket from 'react-native-tcp-socket';
import * as Network from 'expo-network';
import { Buffer } from 'buffer';
import { DiscoveredTV, TVProtocol } from './types';

function fetchWithTimeout(url: string, timeoutMs = 1300): Promise<Response> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout')), timeoutMs);
    fetch(url)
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

function checkTcpPort(host: string, port: number, timeoutMs = 1100): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false;
    let sock: any = null;

    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        sock?.destroy();
      } catch {}
      resolve(ok);
    };

    const timer = setTimeout(() => finish(false), timeoutMs);

    try {
      sock = TcpSocket.createConnection({ host, port, connectTimeout: timeoutMs } as any, () => {
        finish(true);
      });
      sock.on('error', () => finish(false));
      sock.on('close', () => finish(false));
    } catch {
      finish(false);
    }
  });
}

function buildMdnsPtrQuery(serviceDomain: string): Buffer {
  // Standard DNS header: ID=0, Flags=0, QDCOUNT=1
  const header = [0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
  const labels = serviceDomain.split('.').filter(Boolean);
  const qname: number[] = [];
  for (const label of labels) {
    const bytes = Buffer.from(label, 'utf8');
    qname.push(bytes.length, ...bytes);
  }
  qname.push(0x00);
  // QTYPE=PTR (12), QCLASS=IN (1)
  const footer = [0x00, 0x0c, 0x00, 0x01];
  return Buffer.from([...header, ...qname, ...footer]);
}

function extractXmlTag(xml: string, tag: string): string | undefined {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([^<]+)</${tag}>`, 'i'));
  return m?.[1]?.trim();
}

function brandLabelForProtocol(protocol: TVProtocol): string {
  switch (protocol) {
    case 'samsung':
    case 'samsung_encrypted':
    case 'samsung_legacy':
      return 'Samsung';
    case 'lg':
      return 'LG webOS';
    case 'androidtv':
      return 'Android / Google TV';
    case 'roku':
      return 'Roku';
  }
}

/**
 * Probes a specific LAN IP to determine whether it runs Samsung, LG webOS, Android TV, or Roku.
 */
export async function probeTvAtIp(
  ip: string,
  ssdpLocation?: string,
  ssdpText = ''
): Promise<DiscoveredTV | null> {
  // 1. Check UPnP/DLNA XML friendlyName & manufacturer if LOCATION header was provided
  let friendlyName: string | undefined;
  let manufacturer = '';
  if (ssdpLocation) {
    try {
      const xmlRes = await fetchWithTimeout(ssdpLocation, 1400);
      const xml = await xmlRes.text();
      friendlyName = extractXmlTag(xml, 'friendlyName');
      manufacturer = (extractXmlTag(xml, 'manufacturer') || '') + ' ' + (extractXmlTag(xml, 'modelDescription') || '');
    } catch {
      // Ignore XML fetch failure
    }
  }

  // 2. Samsung REST endpoint (:8001/api/v2/)
  try {
    const res = await fetchWithTimeout(`http://${ip}:8001/api/v2/`, 1200);
    if (res.ok) {
      const data: any = await res.json();
      const name = data?.device?.name || data?.name || friendlyName || 'Samsung Smart TV';
      const has8002 = await checkTcpPort(ip, 8002, 900);
      let protocol: TVProtocol = 'samsung';
      if (!has8002) {
        const has8080 = await checkTcpPort(ip, 8080, 900);
        const has8000 = await checkTcpPort(ip, 8000, 900);
        if (has8080 && has8000) {
          protocol = 'samsung_encrypted';
        }
      }
      return {
        ip,
        name,
        protocol,
        brandLabel: 'Samsung',
        model: data?.device?.modelName,
      };
    }
  } catch {
    // Not Samsung REST on 8001
  }

  // 3. Roku ECP (:8060/query/device-info)
  try {
    const res = await fetchWithTimeout(`http://${ip}:8060/query/device-info`, 1200);
    if (res.ok) {
      const xml = await res.text();
      if (xml.includes('<device-info>')) {
        const name =
          extractXmlTag(xml, 'user-device-name') ||
          extractXmlTag(xml, 'friendly-device-name') ||
          extractXmlTag(xml, 'model-name') ||
          friendlyName ||
          'Roku TV';
        return { ip, name, protocol: 'roku', brandLabel: 'Roku' };
      }
    }
  } catch {
    // Not Roku
  }

  // 4. Parallel TCP port probing for Android TV, LG webOS, and Samsung WSS/Legacy
  const [hasAtv6466, hasAtv6467, hasLg3001, hasLg3000, hasSam8002, hasSam55000] = await Promise.all([
    checkTcpPort(ip, 6466),
    checkTcpPort(ip, 6467),
    checkTcpPort(ip, 3001),
    checkTcpPort(ip, 3000),
    checkTcpPort(ip, 8002),
    checkTcpPort(ip, 55000),
  ]);

  if (hasSam8002 || hasSam55000) {
    return {
      ip,
      name: friendlyName || 'Samsung Smart TV',
      protocol: hasSam8002 ? 'samsung' : 'samsung_legacy',
      brandLabel: 'Samsung',
    };
  }

  if (hasLg3001 || hasLg3000) {
    return {
      ip,
      name: friendlyName || 'LG webOS TV',
      protocol: 'lg',
      brandLabel: 'LG webOS',
    };
  }

  if (hasAtv6466 || hasAtv6467) {
    return {
      ip,
      name: friendlyName || 'Android / Google TV',
      protocol: 'androidtv',
      brandLabel: 'Android / Google TV',
    };
  }

  // Fallback hint ONLY if manufacturer/SSDP explicitly indicates a known TV brand
  const hint = `${manufacturer} ${ssdpText}`.toLowerCase();
  if (/webos|lg electronics|lge/.test(hint)) {
    return { ip, name: friendlyName || `LG TV (${ip})`, protocol: 'lg', brandLabel: 'LG webOS' };
  }
  if (/samsung|tizen/.test(hint)) {
    return { ip, name: friendlyName || `Samsung TV (${ip})`, protocol: 'samsung', brandLabel: 'Samsung' };
  }
  if (/roku/.test(hint)) {
    return { ip, name: friendlyName || `Roku TV (${ip})`, protocol: 'roku', brandLabel: 'Roku' };
  }
  if (/bravia|android\s?tv|google\s?tv|chromecast|shield|mi\s?box|philips|tcl|hisense/.test(hint)) {
    return {
      ip,
      name: friendlyName || `Android TV (${ip})`,
      protocol: 'androidtv',
      brandLabel: brandLabelForProtocol('androidtv'),
    };
  }

  return null;
}

export interface ScanCallbacks {
  onFound: (tvs: DiscoveredTV[]) => void;
  onComplete: (tvs: DiscoveredTV[]) => void;
  onError: (err: Error) => void;
}

/**
 * Scans the local Wi-Fi network using both SSDP (UPnP) and mDNS (_androidtvremote2._tcp)
 * to discover Samsung, LG webOS, Android TV / Google TV, and Roku devices.
 */
export async function scanForTVs(callbacks: ScanCallbacks): Promise<() => void> {
  const localIp = await Network.getIpAddressAsync();
  if (!localIp || localIp === '0.0.0.0') {
    throw new Error('NO_WIFI');
  }

  const udp = require('react-native-udp');
  const ssdpSocket = udp.createSocket({ type: 'udp4', reuseAddress: true });
  let mdnsSocket: any = null;
  try {
    mdnsSocket = udp.createSocket({ type: 'udp4', reuseAddress: true });
  } catch {
    mdnsSocket = null;
  }

  const seenIps = new Set<string>();
  const discovered: DiscoveredTV[] = [];
  let finished = false;

  const considerCandidate = (ip: string, location?: string, rawText = '') => {
    if (!ip || ip === localIp || seenIps.has(ip) || finished) return;
    seenIps.add(ip);

    probeTvAtIp(ip, location, rawText)
      .then((tv) => {
        if (!tv || finished) return;
        const idx = discovered.findIndex((item) => item.ip === tv.ip);
        if (idx >= 0) {
          discovered[idx] = tv;
        } else {
          discovered.push(tv);
        }
        callbacks.onFound([...discovered]);
      })
      .catch(() => {});
  };

  ssdpSocket.bind(0, '0.0.0.0', () => {
    try {
      const mSearch = Buffer.from(
        'M-SEARCH * HTTP/1.1\r\n' +
          'HOST: 239.255.255.250:1900\r\n' +
          'MAN: "ssdp:discover"\r\n' +
          'MX: 3\r\n' +
          'ST: ssdp:all\r\n' +
          '\r\n'
      );
      ssdpSocket.send(mSearch, 0, mSearch.length, 1900, '239.255.255.250');
      ssdpSocket.send(mSearch, 0, mSearch.length, 1900, '255.255.255.255');
    } catch {}
  });

  ssdpSocket.on('message', (msg: any, rinfo: any) => {
    const text = msg.toString();
    if (text.includes('HTTP/1.1 200 OK') && rinfo?.address) {
      const locMatch = text.match(/LOCATION:\s*(http:\/\/[^\r\n]+)/i);
      considerCandidate(rinfo.address, locMatch?.[1]?.trim(), text);
    }
  });

  ssdpSocket.on('error', () => {});

  if (mdnsSocket) {
    mdnsSocket.bind(0, '0.0.0.0', () => {
      try {
        const atvQuery = buildMdnsPtrQuery('_androidtvremote2._tcp.local');
        const castQuery = buildMdnsPtrQuery('_googlecast._tcp.local');
        mdnsSocket.send(atvQuery, 0, atvQuery.length, 5353, '224.0.0.251');
        mdnsSocket.send(castQuery, 0, castQuery.length, 5353, '224.0.0.251');
      } catch {}
    });

    mdnsSocket.on('message', (_msg: any, rinfo: any) => {
      if (rinfo?.address) {
        considerCandidate(rinfo.address);
      }
    });

    mdnsSocket.on('error', () => {});
  }

  const cleanup = () => {
    if (finished) return;
    finished = true;
    try {
      ssdpSocket.close();
    } catch {}
    try {
      mdnsSocket?.close();
    } catch {}
  };

  const timer = setTimeout(() => {
    cleanup();
    callbacks.onComplete([...discovered]);
  }, 4500);

  return () => {
    clearTimeout(timer);
    cleanup();
  };
}
