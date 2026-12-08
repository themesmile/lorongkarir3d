import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  TikTokLiveConnection,
  WebcastEvent,
  ControlEvent,
  userAgentToDevicePreset,
} from 'tiktok-live-connector';
import {
  type ClientToServerEvent,
  type ServerToClientEvent,
  type TikTokConnectionState,
} from './src/shared/catalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DEFAULT_TIKTOK_USERNAME = 'bluepitox';

const app = express();
app.use(express.json());

let activeConnection: TikTokLiveConnection | null = null;
let currentStatus: TikTokConnectionState = 'disconnected';
let currentUniqueId = DEFAULT_TIKTOK_USERNAME;
let currentRoomId = '';
let statusMessage = `Menghubungkan ke @${DEFAULT_TIKTOK_USERNAME}...`;
let manualDisconnect = false;
let autoRetryTimer: NodeJS.Timeout | null = null;
let eventSeq = 0;
let presetCursor = 0;

const ROTATING_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/128.0.2739.79',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15',
];

const ROTATING_LOCATIONS = [
  { lang_country: 'id-ID', lang: 'id', country: 'ID', tz_name: 'Asia/Jakarta' },
  { lang_country: 'en-SG', lang: 'en', country: 'SG', tz_name: 'Asia/Singapore' },
  { lang_country: 'en-US', lang: 'en', country: 'US', tz_name: 'America/New_York' },
  { lang_country: 'ms-MY', lang: 'ms', country: 'MY', tz_name: 'Asia/Kuala_Lumpur' },
  { lang_country: 'en-GB', lang: 'en', country: 'GB', tz_name: 'Europe/London' },
];

const ROTATING_SCREENS = [
  { screen_width: 1920, screen_height: 1080 },
  { screen_width: 1536, screen_height: 864 },
  { screen_width: 2560, screen_height: 1440 },
  { screen_width: 1440, screen_height: 900 },
];

function nextClientPresets() {
  const idx = presetCursor++;
  return {
    device: userAgentToDevicePreset(ROTATING_USER_AGENTS[idx % ROTATING_USER_AGENTS.length]),
    location: ROTATING_LOCATIONS[idx % ROTATING_LOCATIONS.length],
    screen: ROTATING_SCREENS[idx % ROTATING_SCREENS.length],
  };
}

function nextId(prefix: string): string {
  eventSeq += 1;
  return `${prefix}_${Date.now()}_${eventSeq}`;
}

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  try {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  } catch {
    // Ignore malformed upgrade URLs
  }
});

function broadcast(payload: ServerToClientEvent): void {
  const serialized = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

function sendTo(client: WebSocket, payload: ServerToClientEvent): void {
  if (client.readyState === WebSocket.OPEN) {
    client.send(JSON.stringify(payload));
  }
}

function setStatus(
  status: TikTokConnectionState,
  uniqueId: string,
  message?: string,
  roomId?: string,
): void {
  currentStatus = status;
  currentUniqueId = uniqueId;
  if (roomId !== undefined) currentRoomId = roomId;
  if (message !== undefined) statusMessage = message;

  broadcast({
    type: 'tiktok:status',
    status: currentStatus,
    uniqueId: currentUniqueId,
    roomId: currentRoomId || undefined,
    message: statusMessage,
  });
}

function scheduleReconnect(uniqueId: string, delayMs = 15000, attempt = 0): void {
  if (autoRetryTimer) {
    clearTimeout(autoRetryTimer);
    autoRetryTimer = null;
  }
  if (manualDisconnect || !uniqueId) return;
  autoRetryTimer = setTimeout(() => {
    autoRetryTimer = null;
    if (!manualDisconnect && currentStatus !== 'connected' && currentStatus !== 'connecting') {
      void connectToTikTok(uniqueId, attempt);
    }
  }, delayMs);
}

async function disconnectTikTok(reason?: string): Promise<void> {
  if (autoRetryTimer) {
    clearTimeout(autoRetryTimer);
    autoRetryTimer = null;
  }
  if (activeConnection) {
    const conn = activeConnection;
    activeConnection = null;
    try {
      await conn.disconnect();
    } catch {
      // Ignore cleanup errors
    }
  }
  currentRoomId = '';
  setStatus('disconnected', currentUniqueId, reason ?? 'Koneksi TikTok Live diputus.');
}

function extractAvatarUrl(user: {
  avatarThumb?: { urlList?: string[] };
  avatarMedium?: { urlList?: string[] };
  avatarLarge?: { urlList?: string[] };
  profilePictureUrl?: string;
} | undefined): string | undefined {
  const candidates = [
    ...(user?.avatarThumb?.urlList ?? []),
    ...(user?.avatarMedium?.urlList ?? []),
    ...(user?.avatarLarge?.urlList ?? []),
    user?.profilePictureUrl ?? '',
  ];
  for (const url of candidates) {
    if (typeof url === 'string' && /^https?:\/\//i.test(url.trim())) {
      return url.trim();
    }
  }
  return undefined;
}

function extractUserHandle(user: {
  displayId?: string;
  nickname?: string;
  id?: string;
  avatarThumb?: { urlList?: string[] };
  avatarMedium?: { urlList?: string[] };
  avatarLarge?: { urlList?: string[] };
  profilePictureUrl?: string;
} | undefined): { username: string; nickname: string; avatarUrl?: string } {
  const handle = user?.displayId?.trim() || user?.nickname?.trim() || 'TamuLive';
  const nickname = user?.nickname?.trim() || handle;
  return {
    username: handle.startsWith('@') ? handle.slice(1) : handle,
    nickname,
    avatarUrl: extractAvatarUrl(user),
  };
}

function formatTikTokError(err: unknown): string {
  if (!err) return 'Terjadi kendala koneksi TikTok.';
  if (err instanceof Error) return err.message || err.name;
  if (typeof err === 'string') return err;
  if (typeof err === 'object') {
    const obj = err as {
      exception?: unknown;
      info?: unknown;
      message?: unknown;
    };
    const excMsg = obj.exception ? formatTikTokError(obj.exception) : '';
    const infoStr = typeof obj.info === 'string' ? obj.info : '';
    const msgStr = typeof obj.message === 'string' ? obj.message : '';
    if (excMsg && infoStr) return `${infoStr}: ${excMsg}`;
    if (excMsg) return excMsg;
    if (msgStr) return msgStr;
    if (infoStr) return infoStr;
    try {
      return JSON.stringify(err);
    } catch {
      return 'Terjadi kendala koneksi TikTok.';
    }
  }
  return String(err);
}

async function connectToTikTok(rawUniqueId: string, attempt = 0): Promise<void> {
  const cleanId = rawUniqueId.trim().replace(/^@+/, '');
  if (!cleanId) {
    setStatus('error', '', 'Masukkan username TikTok yang valid terlebih dahulu.');
    return;
  }

  manualDisconnect = false;
  await disconnectTikTok();
  setStatus('connecting', cleanId, `Menghubungkan ke live @${cleanId}...`);

  const connection = new TikTokLiveConnection(cleanId, {
    processInitialData: false,
    enableExtendedGiftInfo: false,
    fetchRoomInfoOnConnect: true,
    clientPresets: nextClientPresets(),
  });

  activeConnection = connection;

  connection.on(ControlEvent.CONNECTED, (state) => {
    if (activeConnection !== connection) return;
    setStatus(
      'connected',
      cleanId,
      `Terhubung ke TikTok Live @${cleanId}`,
      state.roomId || '',
    );
  });

  connection.on(ControlEvent.DISCONNECTED, (ev) => {
    if (activeConnection !== connection) return;
    activeConnection = null;
    setStatus(
      'disconnected',
      cleanId,
      ev?.reason ? `Terputus: ${ev.reason}` : 'Koneksi TikTok Live terputus.',
    );
    scheduleReconnect(cleanId);
  });

  connection.on(ControlEvent.ERROR, (err) => {
    if (activeConnection !== connection) return;
    const msg = formatTikTokError(err);
    if (!/offline|isn't online|not live|failed to retrieve room id|DEVICE_BLOCKED|Rate Limited|Timed out/i.test(msg)) {
      console.log(`[TikTokLive] @${cleanId}: ${msg}`);
    }
  });

  connection.on(WebcastEvent.STREAM_END, () => {
    if (activeConnection !== connection) return;
    void disconnectTikTok(`Siaran langsung @${cleanId} telah berakhir.`);
  });

  // Semua komentar chat langsung memicu pengunjung masuk tanpa syarat
  connection.on(WebcastEvent.CHAT, (data) => {
    if (activeConnection !== connection) return;
    const text = (data.content || '').trim();
    const { username, nickname, avatarUrl } = extractUserHandle(data.user);
    broadcast({
      type: 'tiktok:chat',
      id: nextId('chat'),
      username,
      nickname,
      avatarUrl,
      comment: text,
      timestamp: Date.now(),
    });
  });

  connection.on(WebcastEvent.GIFT, (data) => {
    if (activeConnection !== connection) return;
    const isComboInProgress = Boolean(data.gift?.combo) && data.repeatEnd === 0;
    if (isComboInProgress) return;

    const { username, nickname, avatarUrl } = extractUserHandle(data.user);
    const giftName = data.gift?.name || 'Gift Spesial';
    const diamondCount = Math.max(1, data.gift?.diamondCount || 1);
    const repeatCount = Math.max(1, data.repeatCount || 1);

    broadcast({
      type: 'tiktok:gift',
      id: nextId('gift'),
      username,
      nickname,
      avatarUrl,
      giftName,
      diamondCount: diamondCount * repeatCount,
      repeatCount,
      timestamp: Date.now(),
    });
  });

  connection.on(WebcastEvent.LIKE, (data) => {
    if (activeConnection !== connection) return;
    const { username, nickname, avatarUrl } = extractUserHandle(data.user);
    broadcast({
      type: 'tiktok:like',
      username,
      nickname,
      avatarUrl,
      count: Math.max(1, data.count || 1),
      totalLikes: Number(data.total || 0),
      timestamp: Date.now(),
    });
  });

  connection.on(WebcastEvent.MEMBER, (data) => {
    if (activeConnection !== connection) return;
    const { username, nickname, avatarUrl } = extractUserHandle(data.user);
    broadcast({
      type: 'tiktok:join',
      username,
      nickname,
      avatarUrl,
      timestamp: Date.now(),
    });
  });

  connection.on(WebcastEvent.SOCIAL, (data) => {
    if (activeConnection !== connection) return;
    const { username, nickname, avatarUrl } = extractUserHandle(data.user);
    const actionStr = (data.action || '').toLowerCase();
    const action: 'follow' | 'share' = actionStr.includes('share') ? 'share' : 'follow';
    broadcast({
      type: 'tiktok:social',
      username,
      nickname,
      avatarUrl,
      action,
      timestamp: Date.now(),
    });
  });

  connection.on(WebcastEvent.ROOM_USER, (data) => {
    if (activeConnection !== connection) return;
    const viewerCount = Number(data.total || 0);
    if (!Number.isNaN(viewerCount)) {
      broadcast({
        type: 'tiktok:stats',
        viewerCount,
      });
    }
  });

  try {
    const state = await connection.connect();
    if (activeConnection === connection) {
      setStatus(
        'connected',
        cleanId,
        `Terhubung ke TikTok Live @${cleanId}`,
        state.roomId || '',
      );
    }
  } catch (err) {
    if (activeConnection !== connection) return;
    activeConnection = null;
    const rawMsg = formatTikTokError(err);
    if (/DEVICE_BLOCKED/i.test(rawMsg) && attempt < 2) {
      setStatus(
        'connecting',
        cleanId,
        `Mencoba profil perangkat baru untuk terhubung ke @${cleanId}...`,
      );
      scheduleReconnect(cleanId, 1200, attempt + 1);
      return;
    }

    const friendly = /offline|isn't online|not live/i.test(rawMsg)
      ? `Akun @${cleanId} sedang belum live. Mencoba hubungkan ulang otomatis setiap 15 detik...`
      : /DEVICE_BLOCKED/i.test(rawMsg)
        ? `Koneksi WebSocket @${cleanId} dibatasi sementara. Mencoba ulang otomatis...`
        : `Menunggu @${cleanId} (${rawMsg}). Mencoba ulang otomatis...`;
    setStatus('error', cleanId, friendly);
    scheduleReconnect(cleanId, 15000, 0);
  }
}

wss.on('connection', (socket) => {
  sendTo(socket, {
    type: 'tiktok:status',
    status: currentStatus,
    uniqueId: currentUniqueId,
    roomId: currentRoomId || undefined,
    message: statusMessage,
  });

  socket.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as ClientToServerEvent;
      if (msg.type === 'tiktok:connect') {
        manualDisconnect = false;
        void connectToTikTok(msg.uniqueId);
      } else if (msg.type === 'tiktok:disconnect') {
        manualDisconnect = true;
        void disconnectTikTok('Koneksi TikTok Live dihentikan.');
      }
    } catch {
      // Ignore malformed client messages
    }
  });
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    tiktokStatus: currentStatus,
    uniqueId: currentUniqueId,
    roomId: currentRoomId,
  });
});

async function startServer(): Promise<void> {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : true,
        ws: { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Aula 3 Lorong Karir Live server running on http://0.0.0.0:${PORT}`);
    void connectToTikTok(DEFAULT_TIKTOK_USERNAME);
  });
}

void startServer();
