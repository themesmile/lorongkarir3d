import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  Crown,
  Eye,
  PanelRightOpen,
  PartyPopper,
  Star,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StudioPanel } from './components/StudioPanel';
import { soundSynth } from './game/audio';
import { createDummyAvatarDataUrl } from './game/avatars';
import {
  CareerHallGameEngine,
  type CareerCompletedEvent,
  type EngineHudSnapshot,
  type ProjectedLabel,
} from './game/engine';
import {
  CAREER_CATALOG,
  type CareerId,
  type ClientToServerEvent,
  type ServerToClientEvent,
  type TikTokConnectionState,
} from './shared/catalog';

const VisitorAvatar: React.FC<{
  src: string;
  alt: string;
  seed?: number;
  isVip?: boolean;
  isNpc?: boolean;
}> = ({ src, alt, seed = 1, isVip, isNpc }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const resolvedSrc = failed ? createDummyAvatarDataUrl(seed, alt) : src;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-8 w-8 rounded-full object-cover shadow-md ring-2 ${
        isVip
          ? 'ring-amber-400'
          : isNpc
            ? 'ring-emerald-400'
            : 'ring-white'
      }`}
    />
  );
};

interface TickerFeedItem {
  id: string;
  user: string;
  text: string;
  accentHex: string;
}

interface CareerCardPopup {
  id: string;
  cardCode: string;
  username: string;
  avatarUrl: string;
  seed: number;
  careerId: CareerId;
  careerName: string;
  surpriseMessage: string;
  level: number;
  isVip: boolean;
}

const LEVEL_STORAGE_KEY = 'karir_live_visitor_levels_v1';

function loadStoredVisitorLevels(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(LEVEL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        clean[key] = Math.floor(val);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveStoredVisitorLevels(levels: Record<string, number>): void {
  try {
    window.localStorage.setItem(LEVEL_STORAGE_KEY, JSON.stringify(levels));
  } catch {
    // Ignore storage quota errors
  }
}

function formatCareerCode(username: string): string {
  let h = 1000;
  for (let i = 0; i < username.length; i++) {
    h = (h * 31 + username.charCodeAt(i)) % 9000;
  }
  return `KRR-${String(1000 + Math.abs(h)).slice(0, 4)}`;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CareerHallGameEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const [cleanMode, setCleanMode] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [showTopPanel, setShowTopPanel] = useState(false);
  const [showBottomPanel, setShowBottomPanel] = useState(false);

  const [tiktokStatus, setTiktokStatus] = useState<TikTokConnectionState>('connecting');
  const [tiktokUsername, setTiktokUsername] = useState('bluepitox');
  const [statusMessage, setStatusMessage] = useState(
    'Menghubungkan otomatis ke TikTok Live @bluepitox...',
  );
  const [viewerCount, setViewerCount] = useState(0);

  const [muted, setMuted] = useState(false);
  const [zoom, setZoom] = useState(1.0);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [hud, setHud] = useState<EngineHudSnapshot>({
    totalEntered: 0,
    visitorCount: 3,
    counts: { pengusaha: 0, karyawan: 0, pns: 0 },
    lastHighlight: 'Menunggu pengunjung live masuk aula...',
  });

  const [feed, setFeed] = useState<TickerFeedItem[]>([
    {
      id: 'ready_1',
      user: 'AULA KARIR',
      text: 'Join, komentar, like, atau gift langsung masuk 3 lorong karir acak!',
      accentHex: '#eab308',
    },
  ]);

  const visitorLevelsRef = useRef<Record<string, number>>({});
  const [careerCardQueue, setCareerCardQueue] = useState<CareerCardPopup[]>([]);

  useEffect(() => {
    visitorLevelsRef.current = loadStoredVisitorLevels();
  }, []);

  const pushFeed = useCallback((item: TickerFeedItem) => {
    setFeed((prev) => [item, ...prev].slice(0, 3));
  }, []);

  const handleCareerCompleted = useCallback(
    (ev: CareerCompletedEvent) => {
      const cleanUsername = ev.username.replace(/^@+/, '') || 'TamuLive';
      const key = cleanUsername.toLowerCase();
      const nextCount = (visitorLevelsRef.current[key] ?? 0) + 1;
      visitorLevelsRef.current[key] = nextCount;
      saveStoredVisitorLevels(visitorLevelsRef.current);

      const level = Math.min(5, Math.max(1, nextCount));
      const careerDef = CAREER_CATALOG[ev.careerId];

      pushFeed({
        id: `done_${ev.id}_${Date.now()}`,
        user: cleanUsername,
        text: `masuk ${careerDef.corridorTitle}!`,
        accentHex: careerDef.accentHex,
      });

      setCareerCardQueue((prev) => [
        ...prev,
        {
          id: `card_${ev.id}_${Date.now()}`,
          cardCode: formatCareerCode(cleanUsername),
          username: cleanUsername,
          avatarUrl: ev.avatarUrl,
          seed: ev.seed,
          careerId: ev.careerId,
          careerName: careerDef.corridorTitle,
          surpriseMessage: ev.surpriseMessage,
          level,
          isVip: ev.isVip,
        },
      ]);
    },
    [pushFeed],
  );

  const activeCareerCard = careerCardQueue[0] ?? null;

  useEffect(() => {
    if (!activeCareerCard) return;
    const timer = window.setTimeout(() => {
      setCareerCardQueue((prev) => prev.slice(1));
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [activeCareerCard]);

  // Mount isolated Three.js Perspective Canvas once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new CareerHallGameEngine(mount, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onLabelsUpdate: (nextLabels) => setLabels(nextLabels),
      onCareerCompleted: handleCareerCompleted,
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleCareerCompleted]);

  // WebSocket client connection to Express + tiktok-live-connector backend
  useEffect(() => {
    let active = true;
    let reconnectTimer = 0;

    const connectWs = () => {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerToClientEvent;
          const engine = engineRef.current;

          if (msg.type === 'tiktok:status') {
            setTiktokStatus(msg.status);
            if (msg.uniqueId) setTiktokUsername(msg.uniqueId);
            if (msg.message) setStatusMessage(msg.message);
          } else if (msg.type === 'tiktok:join') {
            engine?.handleLiveVisitorActivity({
              id: `join_${msg.timestamp}_${msg.username}`,
              username: msg.username,
              nickname: msg.nickname,
              avatarUrl: msg.avatarUrl,
              source: 'join',
              isVip: false,
            });
            pushFeed({
              id: `join_${msg.timestamp}_${msg.username}`,
              user: msg.username.replace(/^@+/, ''),
              text: 'bergabung & lompat masuk aula!',
              accentHex: '#0284c7',
            });
          } else if (msg.type === 'tiktok:chat') {
            engine?.handleLiveVisitorActivity({
              id: msg.id,
              username: msg.username,
              nickname: msg.nickname,
              avatarUrl: msg.avatarUrl,
              source: 'chat',
              isVip: false,
              commentText: msg.comment,
            });
            pushFeed({
              id: msg.id,
              user: msg.username.replace(/^@+/, ''),
              text: msg.comment ? `chat: ${msg.comment}` : 'berkomentar & masuk aula!',
              accentHex: '#4f46e5',
            });
          } else if (msg.type === 'tiktok:gift') {
            engine?.handleLiveVisitorActivity({
              id: msg.id,
              username: msg.username,
              nickname: msg.nickname,
              avatarUrl: msg.avatarUrl,
              source: 'gift',
              isVip: true,
              giftName: msg.giftName,
            });
            pushFeed({
              id: msg.id,
              user: msg.username.replace(/^@+/, ''),
              text: `kirim ${msg.giftName} x${msg.repeatCount} (VIP)`,
              accentHex: '#eab308',
            });
          } else if (msg.type === 'tiktok:like') {
            engine?.handleLiveVisitorActivity({
              id: `like_${msg.timestamp}_${msg.username}`,
              username: msg.username,
              nickname: msg.nickname,
              avatarUrl: msg.avatarUrl,
              source: 'like',
              isVip: false,
            });
          } else if (msg.type === 'tiktok:social') {
            engine?.handleLiveVisitorActivity({
              id: `soc_${msg.timestamp}_${msg.username}`,
              username: msg.username,
              nickname: msg.nickname,
              avatarUrl: msg.avatarUrl,
              source: msg.action,
              isVip: false,
            });
            pushFeed({
              id: `soc_${msg.timestamp}_${msg.username}`,
              user: msg.username.replace(/^@+/, ''),
              text: msg.action === 'share' ? 'bagikan Live & masuk aula!' : 'ikuti & masuk aula!',
              accentHex: '#ec4899',
            });
          } else if (msg.type === 'tiktok:stats') {
            setViewerCount(msg.viewerCount);
          }
        } catch {
          // Ignore malformed ws frame
        }
      };

      socket.onclose = () => {
        if (!active) return;
        reconnectTimer = window.setTimeout(connectWs, 2500);
      };
    };

    connectWs();

    return () => {
      active = false;
      clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [pushFeed]);

  const sendWs = useCallback((payload: ClientToServerEvent) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const handleConnectTikTok = useCallback(
    (username: string) => {
      const clean = username.trim().replace(/^@+/, '');
      if (!clean) return;
      setTiktokUsername(clean);
      sendWs({
        type: 'tiktok:connect',
        uniqueId: clean,
      });
    },
    [sendWs],
  );

  const handleDisconnectTikTok = useCallback(() => {
    sendWs({ type: 'tiktok:disconnect' });
  }, [sendWs]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundSynth.setMuted(next);
      return next;
    });
  }, []);

  const handleZoomChange = useCallback((nextZoom: number) => {
    setZoom(nextZoom);
    engineRef.current?.setZoom(nextZoom);
  }, []);

  const handleStudioButtonClick = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setCleanMode((prev) => !prev);
    } else {
      setCleanMode(false);
      setMobilePanelOpen((prev) => !prev);
    }
  }, []);

  // Unlock Web Audio on first interaction & handle M / H shortcuts
  useEffect(() => {
    const unlockAudio = () => soundSynth.unlock();
    const onKeyDown = (e: KeyboardEvent) => {
      soundSynth.unlock();
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA';
      if (isInput) return;

      if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'h' || e.key === 'H') {
        setCleanMode((prev) => !prev);
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleToggleMute]);

  return (
    <div className="relative flex h-dvh w-screen items-center justify-center gap-6 overflow-hidden bg-[#070b14] p-0 sm:p-4">
      {/* PORTRAIT 9:16 TIKTOK LIVE STAGE */}
      <div className="relative flex h-full w-auto max-w-full aspect-[9/16] flex-col overflow-hidden bg-[#0c1220] shadow-[0_0_60px_rgba(15,23,42,0.85)] sm:h-[min(96dvh,920px)] sm:rounded-3xl sm:border sm:border-slate-700/80">
        {/* Isolated 3D WebGL Canvas Mount */}
        <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

        {/* Projected 3D-to-2D Character Labels & Balloon Surprise Speech */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {labels.map((label) => {
            const isGoldPns = label.surpriseCareerId === 'pns';
            return (
              <div
                key={label.id}
                style={{
                  left: `${label.xPct}%`,
                  top: `${label.yPct}%`,
                  transform: 'translate(-50%, -100%)',
                }}
                className="absolute flex flex-col items-center gap-1 will-change-transform"
              >
                {label.subtitle && label.isSurpriseBalloon && (
                  <div className="animate-surprise-pop flex flex-col items-center">
                    <div
                      style={{ borderColor: label.accentHex }}
                      className={`max-w-[190px] rounded-2xl border-2 px-2.5 py-1.5 text-center shadow-xl ${
                        isGoldPns
                          ? 'bg-amber-50 text-amber-950'
                          : 'bg-white text-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1 text-[9px] font-extrabold tracking-wide uppercase">
                        <PartyPopper
                          className="h-3 w-3 shrink-0"
                          style={{ color: label.accentHex }}
                        />
                        <span style={{ color: isGoldPns ? '#b45309' : label.accentHex }}>
                          {label.surpriseCareerId === 'pengusaha'
                            ? 'Surprise Pengusaha'
                            : label.surpriseCareerId === 'karyawan'
                              ? 'Surprise Karyawan'
                              : 'Surprise PNS'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] font-bold leading-tight">
                        {label.subtitle}
                      </p>
                    </div>
                    <div
                      style={{ borderTopColor: label.accentHex }}
                      className="h-0 w-0 border-x-[6px] border-t-[7px] border-x-transparent"
                    />
                  </div>
                )}

                {label.subtitle && !label.isSurpriseBalloon && (
                  <div
                    style={{ borderColor: label.accentHex }}
                    className="max-w-[165px] truncate rounded-lg border bg-white/95 px-2 py-0.5 text-[10px] font-bold text-slate-900 shadow-md"
                  >
                    {label.isVip && <Crown className="mr-1 inline h-2.5 w-2.5 text-amber-500" />}
                    {label.subtitle}
                  </div>
                )}

                {label.avatarUrl && (
                  <VisitorAvatar
                    src={label.avatarUrl}
                    alt={label.title}
                    seed={label.seed}
                    isVip={label.isVip}
                    isNpc={label.isNpc}
                  />
                )}

                <div
                  className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-bold tracking-tight shadow ${
                    label.isVip
                      ? 'bg-amber-400 text-slate-950'
                      : label.isNpc
                        ? 'bg-slate-900/90 text-white'
                        : 'bg-white/95 text-slate-900'
                  }`}
                >
                  {label.title}
                </div>
              </div>
            );
          })}
        </div>

        {/* TOP HUD (Optional via StudioPanel) */}
        {showTopPanel && (
          <header className="pointer-events-none relative z-10 flex flex-col gap-1.5 p-2.5">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-white shadow-lg">
              <div className="min-w-0">
                <div className="font-display truncate text-xs font-bold tracking-tight text-white">
                  AULA 3 LORONG KARIR
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-semibold text-slate-300">
                  <span
                    className={
                      tiktokStatus === 'connected'
                        ? 'text-emerald-300'
                        : tiktokStatus === 'connecting'
                          ? 'text-amber-300'
                          : 'text-slate-400'
                    }
                  >
                    {tiktokStatus === 'connected' ? 'Live' : tiktokStatus === 'connecting' ? 'Menghubungkan' : 'Siaga'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">@{tiktokUsername || 'bluepitox'}</span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <div className="text-right">
                  <div className="flex items-center justify-end gap-1 text-[9px] font-bold tracking-wider text-slate-400">
                    <Users className="h-3 w-3 text-sky-400" />
                    <span>Penonton</span>
                  </div>
                  <div className="font-display text-sm font-extrabold text-sky-300 tabular-nums">
                    {viewerCount > 0 ? viewerCount : hud.visitorCount}
                  </div>
                </div>
                <div className="h-6 w-px bg-slate-800" />
                <div className="text-right">
                  <div className="text-[9px] font-bold tracking-wider text-slate-400">
                    Masuk Karir
                  </div>
                  <div className="font-display text-sm font-extrabold text-amber-300 tabular-nums">
                    {hud.counts.pengusaha + hud.counts.karyawan + hud.counts.pns}
                  </div>
                </div>
              </div>
            </div>

            {/* Clean unboxed career tallies */}
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/88 px-3 py-1 text-[10px] font-bold text-slate-200 tabular-nums">
              <span className="flex items-center gap-1 text-[#93abff]">
                <Briefcase className="h-3 w-3 text-[#5b7cff]" />
                Pengusaha: {hud.counts.pengusaha}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="flex items-center gap-1 text-[#d4a5ff]">
                <Building2 className="h-3 w-3 text-[#a855f7]" />
                Karyawan: {hud.counts.karyawan}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="flex items-center gap-1 text-amber-300">
                <Award className="h-3 w-3" />
                PNS: {hud.counts.pns}
              </span>
            </div>
          </header>
        )}

        {/* Open Center Viewport */}
        <div className="pointer-events-none flex-1" />

        {/* KARTU UCAPAN KARIR POPUP (Muncul 5 detik setelah balon surprise di lorong) */}
        {activeCareerCard && (
          <div className="pointer-events-none absolute inset-x-3 top-[13%] z-20 mx-auto max-w-[330px]">
            <div
              className={`animate-surprise-pop overflow-hidden rounded-2xl border-2 bg-white text-slate-900 shadow-[0_18px_45px_rgba(15,23,42,0.35)] ${
                activeCareerCard.careerId === 'pns'
                  ? 'border-amber-400'
                  : activeCareerCard.careerId === 'pengusaha'
                    ? 'border-[#3856B6]'
                    : 'border-[#380071]'
              }`}
            >
              {/* Card Top Header */}
              <div
                className={`flex items-center justify-between px-3 py-1.5 text-[10px] font-extrabold tracking-wider uppercase ${
                  activeCareerCard.careerId === 'pns'
                    ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-amber-950'
                    : activeCareerCard.careerId === 'pengusaha'
                      ? 'bg-[#3856B6] text-white'
                      : 'bg-[#380071] text-white'
                }`}
              >
                <span className="flex items-center gap-1">
                  <PartyPopper className="h-3.5 w-3.5" />
                  {activeCareerCard.careerName}
                </span>
                <span className="tabular-nums opacity-90">{activeCareerCard.cardCode}</span>
              </div>

              {/* Card Body */}
              <div className="bg-white p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-slate-900">
                      Selamat kak{' '}
                      <span
                        className={
                          activeCareerCard.careerId === 'pns'
                            ? 'text-amber-600'
                            : activeCareerCard.careerId === 'pengusaha'
                              ? 'text-[#3856B6]'
                              : 'text-[#380071]'
                        }
                      >
                        @{activeCareerCard.username}
                      </span>
                      !
                    </div>
                    <p className="mt-1 text-[11px] font-semibold leading-snug text-slate-700">
                      {activeCareerCard.surpriseMessage}
                    </p>
                  </div>

                  <div className="shrink-0">
                    <img
                      src={activeCareerCard.avatarUrl}
                      alt={activeCareerCard.username}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        const fallback = createDummyAvatarDataUrl(
                          activeCareerCard.seed,
                          activeCareerCard.username,
                        );
                        if (img.src !== fallback) img.src = fallback;
                      }}
                      className={`h-14 w-14 rounded-full object-cover shadow-md ring-2 ${
                        activeCareerCard.careerId === 'pns'
                          ? 'ring-amber-400'
                          : activeCareerCard.careerId === 'pengusaha'
                            ? 'ring-[#3856B6]'
                            : 'ring-[#380071]'
                      }`}
                    />
                  </div>
                </div>

                {/* Career Motto & Level */}
                <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <span className="text-[10px] font-bold text-slate-700">
                    {CAREER_CATALOG[activeCareerCard.careerId].tagline}
                  </span>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-3 w-3 ${
                          star <= activeCareerCard.level
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM TICKER & QUICK ACTION STRIP (Optional via StudioPanel) */}
        {showBottomPanel && (
          <footer className="relative z-10 flex flex-col gap-1.5 p-2.5">
            <div className="pointer-events-none flex flex-col gap-1">
              {feed.map((entry, idx) => (
                <div
                  key={entry.id}
                  style={{ opacity: idx === 0 ? 1 : idx === 1 ? 0.8 : 0.6 }}
                  className="flex items-start gap-1.5 rounded-lg border border-slate-800/90 bg-slate-950/90 px-2.5 py-1 text-[11px] shadow"
                >
                  <span
                    className="mt-1 h-2 w-2 shrink-0 rounded-sm"
                    style={{ backgroundColor: entry.accentHex }}
                  />
                  <span className="shrink-0 font-bold text-white">{entry.user}</span>
                  <span className="truncate text-slate-300">{entry.text}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/92 px-2.5 py-1.5">
              <span className="truncate text-[10px] font-semibold text-amber-300">
                Join, chat, like &amp; gift langsung masuk lorong karir acak!
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <PWAInstallButton compact />
                <button
                  type="button"
                  onClick={handleToggleMute}
                  title="Mute / Unmute (M)"
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700"
                >
                  {muted ? (
                    <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
                {cleanMode ? (
                  <button
                    type="button"
                    onClick={() => setCleanMode(false)}
                    title="Tampilkan Panel Studio (H)"
                    className="flex h-6 items-center gap-1 rounded-md bg-blue-600 px-2 text-[10px] font-bold text-white hover:bg-blue-500"
                  >
                    <Eye className="h-3 w-3" />
                    <span>Studio</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMobilePanelOpen((p) => !p)}
                    className="flex h-6 items-center gap-1 rounded-md bg-blue-600 px-2 text-[10px] font-bold text-white hover:bg-blue-500 lg:hidden"
                  >
                    <PanelRightOpen className="h-3 w-3" />
                    <span>Studio</span>
                  </button>
                )}
              </div>
            </div>
          </footer>
        )}

        {/* Keep Studio button always visible when bottom panel is hidden */}
        {!showBottomPanel && (
          <button
            type="button"
            onClick={handleStudioButtonClick}
            title="Panel Studio"
            className="absolute bottom-2.5 right-2.5 z-30 flex items-center gap-1 rounded-lg border border-blue-500/70 bg-blue-600/95 px-2.5 py-1.5 text-[10px] font-bold text-white shadow-lg transition hover:bg-blue-500"
          >
            <PanelRightOpen className="h-3.5 w-3.5" />
            <span>Studio</span>
          </button>
        )}
      </div>

      {/* Mobile slide-drawer backdrop */}
      {!cleanMode && mobilePanelOpen && (
        <div
          onClick={() => setMobilePanelOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/60 lg:hidden"
        />
      )}

      {/* STREAMER STUDIO PANEL (Outside 9:16 frame on desktop, slide drawer on mobile) */}
      {!cleanMode && (
        <div
          className={`${
            mobilePanelOpen
              ? 'fixed inset-y-3 right-3 z-40 flex w-[min(360px,92vw)]'
              : 'hidden lg:flex'
          } h-full items-center`}
        >
          <StudioPanel
            tiktokStatus={tiktokStatus}
            tiktokUsername={tiktokUsername}
            statusMessage={statusMessage}
            muted={muted}
            zoom={zoom}
            showTopPanel={showTopPanel}
            showBottomPanel={showBottomPanel}
            onConnect={handleConnectTikTok}
            onDisconnect={handleDisconnectTikTok}
            onToggleMute={handleToggleMute}
            onChangeZoom={handleZoomChange}
            onToggleTopPanel={() => setShowTopPanel((p) => !p)}
            onToggleBottomPanel={() => setShowBottomPanel((p) => !p)}
            onSetAllPanelsVisible={(visible) => {
              setShowTopPanel(visible);
              setShowBottomPanel(visible);
            }}
            onToggleCleanMode={() => {
              setCleanMode(true);
              setMobilePanelOpen(false);
            }}
            onCloseMobilePanel={() => setMobilePanelOpen(false)}
          />
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
