const { app, BrowserWindow, globalShortcut, Tray, Menu, dialog } = require('electron');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { autoUpdater } = require('electron-updater');
const cors = require('cors');
const { keyboard, Key } = require('@nut-tree-fork/nut-js');
const os = require('os');

// ==========================================
// EXPRESS SUNUCUSU & TOTP (30s PIN) Lojik
// ==========================================
const server = express();
const port = 3000;

server.disable('x-powered-by');
server.use(cors({
    origin: (origin, callback) => {
        // Native mobil istemciler (Origin yok) ve Electron UI (file:// / null) serbest; tarayıcı web siteleri engelli
        if (!origin || origin === 'null' || origin.startsWith('file://')) {
            return callback(null, true);
        }
        return callback(null, false);
    }
}));
server.use(express.json());

let CURRENT_PIN = '';
let PREVIOUS_PIN = '';
let pinExpiresAt = 0;

function generatePin() {
    PREVIOUS_PIN = CURRENT_PIN;
    CURRENT_PIN = crypto.randomInt(1000, 10000).toString();
    pinExpiresAt = Date.now() + 30000;
}

// İlk PIN'i oluştur
generatePin();

// Her 30 saniyede bir PIN'i yenile
setInterval(() => {
    if (Date.now() >= pinExpiresAt) {
        generatePin();
    }
}, 500);

function isLoopbackIp(remoteAddress) {
    return remoteAddress === '127.0.0.1' || remoteAddress === '::1' || remoteAddress === '::ffff:127.0.0.1';
}

// Masaüstü UI için PIN ve mod endpoint'leri (yalnızca bu bilgisayardan erişilebilir)
server.get('/api/pin', (req, res) => {
    const remoteIp = req.socket?.remoteAddress || req.ip || '';
    if (!isLoopbackIp(remoteIp)) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    res.json({
        pin: CURRENT_PIN,
        timeRemaining: Math.max(0, pinExpiresAt - Date.now()),
        connectionMode,
        connectedCount: VALID_TOKENS.size
    });
});

server.post('/api/mode', (req, res) => {
    const remoteIp = req.socket?.remoteAddress || req.ip || '';
    if (!isLoopbackIp(remoteIp)) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    const nextMode = req.body?.mode;
    if (nextMode !== 'single' && nextMode !== 'multi') {
        return res.status(400).json({ success: false, message: 'Invalid mode' });
    }
    const previousMode = connectionMode;
    connectionMode = nextMode;
    if (nextMode === 'single' && previousMode !== 'single') {
        VALID_TOKENS.clear();
    }
    res.json({
        success: true,
        connectionMode,
        connectedCount: VALID_TOKENS.size
    });
});

server.post('/api/disconnect_all', (req, res) => {
    const remoteIp = req.socket?.remoteAddress || req.ip || '';
    if (!isLoopbackIp(remoteIp)) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    VALID_TOKENS.clear();
    res.json({
        success: true,
        connectionMode,
        connectedCount: 0
    });
});

// AĞ TARAMASI (DISCOVERY)
function getLocalIp() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name] || []) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return '127.0.0.1';
}

server.get('/api/discovery', (req, res) => {
    res.json({
        hostname: os.hostname(),
        ip: getLocalIp(),
        requiresAuth: true,
        serverTime: Date.now()
    });
});

// Kimlik Doğrulama, X25519 Eşleşme & HMAC İstek İmzalama
const VALID_TOKENS = new Map(); // tokenId -> { ip, secret, createdAt }
const PAIR_CHALLENGES = new Map(); // challenge -> { ip, privateKey, expiresAt }
const USED_NONCES = new Map(); // `${tokenId}:${nonce}` -> expiresAt
const MAX_TOKENS = 50;
const CHALLENGE_TTL_MS = 60000;
const MAX_CLOCK_DRIFT_MS = 30000;
const X25519_SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex');
let connectionMode = 'single'; // 'single' (varsayılan) | 'multi'
const FAILED_ATTEMPTS = new Map();
const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 60000;
const LOCKOUT_MS = 60000;

function getClientKey(req) {
    return req.socket?.remoteAddress || req.ip || 'unknown';
}

function getLockoutRemainingSeconds(clientKey) {
    const record = FAILED_ATTEMPTS.get(clientKey);
    if (!record) return 0;
    const now = Date.now();
    if (record.lockedUntil && now < record.lockedUntil) {
        return Math.ceil((record.lockedUntil - now) / 1000);
    }
    if (now - record.firstAttemptAt > ATTEMPT_WINDOW_MS) {
        FAILED_ATTEMPTS.delete(clientKey);
    }
    return 0;
}

function recordFailedAttempt(clientKey) {
    const now = Date.now();
    let record = FAILED_ATTEMPTS.get(clientKey);
    if (!record || now - record.firstAttemptAt > ATTEMPT_WINDOW_MS) {
        record = { count: 1, firstAttemptAt: now, lockedUntil: 0 };
    } else {
        record.count += 1;
    }
    if (record.count >= MAX_FAILED_ATTEMPTS) {
        record.lockedUntil = now + LOCKOUT_MS;
    }
    FAILED_ATTEMPTS.set(clientKey, record);

    if (FAILED_ATTEMPTS.size > 500) {
        for (const [k, v] of FAILED_ATTEMPTS.entries()) {
            if (now > v.lockedUntil && now - v.firstAttemptAt > ATTEMPT_WINDOW_MS) {
                FAILED_ATTEMPTS.delete(k);
            }
        }
    }
    return record.lockedUntil > now ? Math.ceil((record.lockedUntil - now) / 1000) : 0;
}

function isValidPin(providedPin) {
    if (typeof providedPin !== 'string' || !/^\d{4}$/.test(providedPin)) {
        return false;
    }
    if (providedPin === CURRENT_PIN) return true;
    return PREVIOUS_PIN !== '' && providedPin === PREVIOUS_PIN;
}

function hasOtherConnectedDevice(clientKey) {
    for (const entry of VALID_TOKENS.values()) {
        if (entry.ip !== clientKey) {
            return true;
        }
    }
    return false;
}

function revokeTokensForIp(clientKey) {
    for (const [token, entry] of VALID_TOKENS.entries()) {
        if (entry.ip === clientKey) {
            VALID_TOKENS.delete(token);
        }
    }
}

function issueToken(clientKey) {
    revokeTokensForIp(clientKey);
    const tokenId = crypto.randomBytes(16).toString('hex');
    const secret = crypto.randomBytes(32).toString('hex');
    while (VALID_TOKENS.size >= MAX_TOKENS) {
        const oldest = VALID_TOKENS.keys().next().value;
        VALID_TOKENS.delete(oldest);
    }
    VALID_TOKENS.set(tokenId, { ip: clientKey, secret, createdAt: Date.now() });
    return { tokenId, secret };
}

function pruneChallengesAndNonces(now) {
    if (PAIR_CHALLENGES.size > 50) {
        for (const [k, v] of PAIR_CHALLENGES.entries()) {
            if (now >= v.expiresAt) PAIR_CHALLENGES.delete(k);
        }
    }
    if (USED_NONCES.size > 300) {
        for (const [k, exp] of USED_NONCES.entries()) {
            if (now >= exp) USED_NONCES.delete(k);
        }
    }
}

function computeX25519SharedHex(privateKey, clientPubHex) {
    if (typeof clientPubHex !== 'string' || !/^[0-9a-f]{64}$/i.test(clientPubHex)) {
        return null;
    }
    try {
        const peerPubKey = crypto.createPublicKey({
            key: Buffer.concat([X25519_SPKI_PREFIX, Buffer.from(clientPubHex, 'hex')]),
            format: 'der',
            type: 'spki'
        });
        const shared = crypto.diffieHellman({ privateKey, publicKey: peerPubKey });
        const hex = shared.toString('hex');
        if (/^0+$/.test(hex)) return null;
        return hex;
    } catch {
        return null;
    }
}

function xorBuffers(a, b) {
    const len = Math.min(a.length, b.length);
    const out = Buffer.alloc(len);
    for (let i = 0; i < len; i++) {
        out[i] = a[i] ^ b[i];
    }
    return out;
}

function verifySignedPinProof(sharedSecretHex, challenge, pinProofHex) {
    if (typeof pinProofHex !== 'string' || !/^[0-9a-f]{64}$/i.test(pinProofHex)) {
        return false;
    }
    const providedBuf = Buffer.from(pinProofHex, 'hex');
    const sharedBuf = Buffer.from(sharedSecretHex, 'hex');
    const candidates = [CURRENT_PIN];
    if (PREVIOUS_PIN !== '') candidates.push(PREVIOUS_PIN);

    for (const candidate of candidates) {
        if (!isValidPin(candidate)) continue;
        const expected = crypto
            .createHmac('sha256', sharedBuf)
            .update(`PIN:${candidate}:${challenge}`)
            .digest();
        if (expected.length === providedBuf.length && crypto.timingSafeEqual(expected, providedBuf)) {
            return true;
        }
    }
    return false;
}

const requirePin = (req, res, next) => {
    const clientKey = getClientKey(req);
    const lockoutSec = getLockoutRemainingSeconds(clientKey);
    if (lockoutSec > 0) {
        return res.status(429).json({
            success: false,
            message: 'Çok fazla hatalı deneme! Lütfen bekleyin.',
            retryAfterSeconds: lockoutSec
        });
    }

    const tokenId = req.headers['x-auth-id'];
    const tsRaw = req.headers['x-auth-ts'];
    const nonce = req.headers['x-auth-nonce'];
    const sigHex = req.headers['x-auth-sig'];

    const entry = typeof tokenId === 'string' ? VALID_TOKENS.get(tokenId) : null;
    const tsNum = Number(tsRaw);
    const now = Date.now();

    if (
        entry &&
        typeof nonce === 'string' &&
        nonce.length > 0 &&
        nonce.length <= 64 &&
        typeof sigHex === 'string' &&
        /^[0-9a-f]{64}$/i.test(sigHex) &&
        Number.isFinite(tsNum)
    ) {
        const expectedSig = crypto
            .createHmac('sha256', Buffer.from(entry.secret, 'hex'))
            .update(`${req.method.toUpperCase()}:${req.originalUrl}:${tsRaw}:${nonce}`)
            .digest();

        if (crypto.timingSafeEqual(expectedSig, Buffer.from(sigHex, 'hex'))) {
            if (Math.abs(now - tsNum) > MAX_CLOCK_DRIFT_MS) {
                return res.status(401).json({
                    success: false,
                    code: 'TIMESTAMP_EXPIRED',
                    serverTime: now,
                    message: 'İstek zaman aşımına uğradı.'
                });
            }
            pruneChallengesAndNonces(now);
            const nonceKey = `${tokenId}:${nonce}`;
            if (!USED_NONCES.has(nonceKey)) {
                USED_NONCES.set(nonceKey, now + MAX_CLOCK_DRIFT_MS);
                FAILED_ATTEMPTS.delete(clientKey);
                entry.ip = clientKey;
                return next();
            }
        }
    }

    const lockedFor = recordFailedAttempt(clientKey);
    if (lockedFor > 0) {
        return res.status(429).json({
            success: false,
            message: 'Çok fazla hatalı deneme! 1 dakika bekleyin.',
            retryAfterSeconds: lockedFor
        });
    }
    return res.status(401).json({ success: false, message: 'Yetkisiz erişim!' });
};

// Ephemeral X25519 Eşleşme Başlangıcı (Challenge)
server.get('/api/pair/challenge', (req, res) => {
    const clientKey = getClientKey(req);
    const lockoutSec = getLockoutRemainingSeconds(clientKey);
    if (lockoutSec > 0) {
        return res.status(429).json({
            success: false,
            message: 'Çok fazla hatalı deneme! Lütfen bekleyin.',
            retryAfterSeconds: lockoutSec
        });
    }

    const now = Date.now();
    pruneChallengesAndNonces(now);

    let activeForIp = 0;
    for (const item of PAIR_CHALLENGES.values()) {
        if (item.ip === clientKey && now < item.expiresAt) activeForIp++;
    }
    if (activeForIp >= 10 || PAIR_CHALLENGES.size >= 200) {
        for (const [k, v] of PAIR_CHALLENGES.entries()) {
            if (v.ip === clientKey) {
                PAIR_CHALLENGES.delete(k);
                break;
            }
        }
    }

    const challenge = crypto.randomBytes(16).toString('hex');
    const kp = crypto.generateKeyPairSync('x25519');
    const serverPub = kp.publicKey.export({ type: 'spki', format: 'der' }).subarray(12).toString('hex');
    PAIR_CHALLENGES.set(challenge, {
        ip: clientKey,
        privateKey: kp.privateKey,
        expiresAt: now + CHALLENGE_TTL_MS
    });

    return res.json({
        challenge,
        serverPub,
        serverTime: now
    });
});

// Eşleşme (Pairing) Endpoint'i (Şifreli X25519 + HMAC Kanıtı)
server.post('/api/verify_pin', (req, res) => {
    const clientKey = getClientKey(req);
    const lockoutSec = getLockoutRemainingSeconds(clientKey);
    if (lockoutSec > 0) {
        return res.status(429).json({
            success: false,
            message: 'Çok fazla hatalı deneme! Lütfen bekleyin.',
            retryAfterSeconds: lockoutSec
        });
    }

    const { challenge, clientPub, pinProof } = req.body || {};
    const now = Date.now();
    const challengeEntry = typeof challenge === 'string' ? PAIR_CHALLENGES.get(challenge) : null;
    if (challengeEntry) {
        PAIR_CHALLENGES.delete(challenge);
    }

    const sharedSecretHex =
        challengeEntry && challengeEntry.ip === clientKey && now < challengeEntry.expiresAt
            ? computeX25519SharedHex(challengeEntry.privateKey, clientPub)
            : null;

    if (sharedSecretHex && verifySignedPinProof(sharedSecretHex, challenge, pinProof)) {
        FAILED_ATTEMPTS.delete(clientKey);
        if (connectionMode === 'single' && VALID_TOKENS.size >= 1 && hasOtherConnectedDevice(clientKey)) {
            return res.status(403).json({
                success: false,
                code: 'SINGLE_DEVICE_LOCKED',
                message: 'Tek cihaz modu aktif! Başka bir cihaz zaten bağlı.'
            });
        }
        const { tokenId, secret } = issueToken(clientKey);
        const keyMask = crypto.createHash('sha256').update(`${sharedSecretHex}:${challenge}:key`).digest();
        const encryptedKey = xorBuffers(Buffer.from(secret, 'hex'), keyMask).toString('hex');
        return res.json({
            success: true,
            tokenId,
            encryptedKey,
            serverTime: now
        });
    }

    const lockedFor = recordFailedAttempt(clientKey);
    if (lockedFor > 0) {
        return res.status(429).json({
            success: false,
            message: 'Çok fazla hatalı deneme! 1 dakika bekleyin.',
            retryAfterSeconds: lockedFor
        });
    }
    return res.status(401).json({ success: false, message: 'Hatalı PIN Kodu!' });
});

server.use('/api/media', requirePin);
server.use('/api/system', requirePin);

const pressKey = async (key) => {
    try { await keyboard.type(key); } catch (e) { console.error(e); }
};

const pressKeyCombination = async (modifiers, key) => {
    try {
        await keyboard.pressKey(...modifiers);
        await keyboard.type(key);
        await keyboard.releaseKey(...modifiers);
    } catch (e) { console.error(e); }
};

// Oynatma
server.post('/api/media/play_pause', async (req, res) => {
    await pressKey(Key.Space);
    res.send({ success: true });
});

server.post('/api/media/forward', async (req, res) => {
    await pressKey(Key.Right);
    res.send({ success: true });
});

server.post('/api/media/backward', async (req, res) => {
    await pressKey(Key.Left);
    res.send({ success: true });
});

// SONRAKİ / ÖNCEKİ (YouTube uyumlu Shift + N / Shift + P)
server.post('/api/media/next', async (req, res) => {
    await pressKeyCombination([Key.LeftShift], Key.N);
    res.send({ success: true, message: 'Shift+N' });
});

server.post('/api/media/prev', async (req, res) => {
    await pressKeyCombination([Key.LeftShift], Key.P);
    res.send({ success: true, message: 'Shift+P' });
});

// Ses 
server.post('/api/media/vol_up', async (req, res) => {
    await pressKey(Key.Up);
    res.send({ success: true });
});

server.post('/api/media/vol_down', async (req, res) => {
    await pressKey(Key.Down);
    res.send({ success: true });
});

server.post('/api/media/mute', async (req, res) => {
    await pressKey(Key.M);
    res.send({ success: true });
});

server.post('/api/system/vol_up', async (req, res) => {
    await pressKey(Key.AudioVolUp);
    res.send({ success: true });
});

server.post('/api/system/vol_down', async (req, res) => {
    await pressKey(Key.AudioVolDown);
    res.send({ success: true });
});

server.post('/api/system/mute', async (req, res) => {
    await pressKey(Key.AudioMute);
    res.send({ success: true });
});

// SMART ALT+TAB Lojik
let altTabTimeout = null;

server.post('/api/system/alt_tab', async (req, res) => {
    try {
        if (!altTabTimeout) {
            // İlk basışta Alt tuşuna basılı tut
            await keyboard.pressKey(Key.LeftAlt);
        } else {
            // Zamanlayıcıyı sıfırla (parmak hala basıyor demek)
            clearTimeout(altTabTimeout);
        }
        
        // Her dokunuşta Tab'a bas-çek yap
        await keyboard.type(Key.Tab);
        
        // 1.5 saniye boyunca yeni basış gelmezse Alt'ı bırak
        altTabTimeout = setTimeout(async () => {
            await keyboard.releaseKey(Key.LeftAlt);
            altTabTimeout = null;
        }, 1500);

        res.send({ success: true });
    } catch (e) {
        console.error(e);
        res.status(500).send({ success: false });
    }
});

server.listen(port, '0.0.0.0', () => {
    console.log(`Express sunucusu ${port} portunda çalışıyor.`);
});

// ==========================================
// ELECTRON MASAÜSTÜ UYGULAMASI (UI)
// ==========================================
function createWindow() {
    const win = new BrowserWindow({
        width: 400,
        height: 560,
        resizable: false,
        autoHideMenuBar: true,
        webPreferences: {
            nodeIntegration: false
        }
    });

    win.loadFile('index.html');

    // Pencere kapatılınca destroy etme, sadece gizle (sunucu çalışmaya devam eder)
    win.on('close', (event) => {
        if (!app.isQuitting) {
            event.preventDefault();
            win.hide();
        }
    });

    return win;
}

let tray = null;
let mainWindow = null;
let manualUpdateCheck = false;

function createOrFocusWindow() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
        return;
    }
    mainWindow = createWindow();
}

app.whenReady().then(() => {
    // Tray icon settings
    // Packaged app'te icon ASAR dışında (asarUnpack), dev'de ise __dirname içinde
    const iconPath = app.isPackaged
        ? path.join(process.resourcesPath, 'app.asar.unpacked', 'icon.png')
        : path.join(__dirname, 'icon.png');
    tray = new Tray(iconPath);
    const contextMenu = Menu.buildFromTemplate([
        { label: 'Teleremo Sunucusu Çalışıyor', enabled: false },
        { type: 'separator' },
        { label: 'Aç', click: () => createOrFocusWindow() },
        { type: 'separator' },
        { label: 'Güncellemeleri Denetle', click: () => {
            manualUpdateCheck = true;
            try {
                autoUpdater.checkForUpdatesAndNotify().catch((e) => {
                    manualUpdateCheck = false;
                    console.error('Güncelleme hatası:', e);
                    dialog.showErrorBox('Teleremo', 'Güncelleme denetlenemedi. İnternet bağlantınızı kontrol edin.');
                });
            } catch(e) {
                manualUpdateCheck = false;
                console.error('Güncelleme hatası:', e);
                dialog.showErrorBox('Teleremo', 'Güncelleme denetlenemedi.');
            }
        }},
        { label: 'Kapat', click: () => {
            app.isQuitting = true;
            app.quit();
        }}
    ]);
    tray.setToolTip('Teleremo - Sunucu Çalışıyor');
    tray.setContextMenu(contextMenu);

    // Çift tıkla pencereyi aç/kapat
    tray.on('double-click', () => createOrFocusWindow());

    // Auto Updater — hata yakalama ile
    autoUpdater.on('error', (err) => {
        console.error('AutoUpdater hatası:', err);
        if (manualUpdateCheck) {
            manualUpdateCheck = false;
            dialog.showErrorBox('Teleremo', 'Güncelleme sırasında bir hata oluştu.');
        }
    });

    autoUpdater.on('update-not-available', () => {
        if (manualUpdateCheck) {
            manualUpdateCheck = false;
            dialog.showMessageBox({
                type: 'info',
                title: 'Teleremo',
                message: `Şu anda en güncel sürümü kullanıyorsunuz (${app.getVersion()}).`
            });
        }
    });

    autoUpdater.on('update-available', (info) => {
        console.log('Güncelleme bulundu, indiriliyor...', info?.version);
        if (manualUpdateCheck) {
            manualUpdateCheck = false;
            dialog.showMessageBox({
                type: 'info',
                title: 'Teleremo',
                message: `Yeni sürüm bulundu (${info?.version || ''}). Arka planda indiriliyor; bitince otomatik kurulacaktır.`
            });
        }
    });

    autoUpdater.on('update-downloaded', () => {
        console.log('Güncelleme indirildi, kuruluma geçiliyor...');
        app.isQuitting = true;
        autoUpdater.quitAndInstall(true, true);
    });

    app.on('before-quit', () => {
        app.isQuitting = true;
    });

    try {
        autoUpdater.checkForUpdatesAndNotify().catch((e) => console.error('Güncelleme kontrolü başarısız:', e));
    } catch(e) {
        console.error('Güncelleme kontrolü başarısız:', e);
    }

    mainWindow = createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            mainWindow = createWindow();
        }
    });
});

// Tray app: pencere kapatılınca uygulama kapanmaz, tray'den devam eder
app.on('window-all-closed', () => {
    // Sadece macOS dışında ve kullanıcı "Kapat" menüsüne tıkladıysa kapat
    if (process.platform !== 'darwin' && app.isQuitting) {
        app.quit();
    }
    // Aksi takdirde sadece pencere gizlenir, sunucu çalışmaya devam eder
});
