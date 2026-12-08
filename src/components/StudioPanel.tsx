import React, { useEffect, useState } from 'react';
import {
  Radio,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  ZoomIn,
  Eye,
  EyeOff,
  PanelTop,
  PanelBottom,
  X,
} from 'lucide-react';
import type { TikTokConnectionState } from '../shared/catalog';
import { PWAInstallButton } from './PWAInstallButton';

interface StudioPanelProps {
  tiktokStatus: TikTokConnectionState;
  tiktokUsername: string;
  statusMessage: string;
  muted: boolean;
  zoom: number;
  showTopPanel: boolean;
  showBottomPanel: boolean;
  onConnect: (username: string) => void;
  onDisconnect: () => void;
  onToggleMute: () => void;
  onChangeZoom: (zoom: number) => void;
  onToggleTopPanel: () => void;
  onToggleBottomPanel: () => void;
  onSetAllPanelsVisible: (visible: boolean) => void;
  onToggleCleanMode: () => void;
  onCloseMobilePanel?: () => void;
}

export const StudioPanel: React.FC<StudioPanelProps> = ({
  tiktokStatus,
  tiktokUsername,
  statusMessage,
  muted,
  zoom,
  showTopPanel,
  showBottomPanel,
  onConnect,
  onDisconnect,
  onToggleMute,
  onChangeZoom,
  onToggleTopPanel,
  onToggleBottomPanel,
  onSetAllPanelsVisible,
  onToggleCleanMode,
  onCloseMobilePanel,
}) => {
  const [inputHandle, setInputHandle] = useState(tiktokUsername || 'bluepitox');

  useEffect(() => {
    if (tiktokUsername) {
      setInputHandle(tiktokUsername);
    }
  }, [tiktokUsername]);

  const isConnected = tiktokStatus === 'connected';
  const isConnecting = tiktokStatus === 'connecting';
  const anyPanelHidden = !showTopPanel || !showBottomPanel;

  const handleSubmitConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (isConnected) {
      onDisconnect();
    } else {
      onConnect(inputHandle);
    }
  };

  return (
    <aside className="studio-scroll flex h-full w-full flex-col gap-4 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/95 p-4 text-slate-100 shadow-2xl lg:w-[360px] lg:max-h-[calc(100dvh-2rem)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <h2 className="font-display text-base font-bold tracking-tight text-white">
            Panel TikTok Studio
          </h2>
          <p className="text-xs text-slate-400">
            Aula 3 Lorong Karir · Perspektif 9:16
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Nyalakan Suara (M)' : 'Bisukan Suara (M)'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
          </button>
          <button
            type="button"
            onClick={onToggleCleanMode}
            title="Sembunyikan Panel Studio (H)"
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-slate-200 transition hover:border-amber-400 hover:text-amber-300 lg:flex"
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>Bersih</span>
          </button>
          {onCloseMobilePanel && (
            <button
              type="button"
              onClick={onCloseMobilePanel}
              title="Tutup Slide Panel Studio"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 transition hover:border-slate-500 hover:bg-slate-700 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 1. TikTok-Live-Connector Panel */}
      <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-300">
            <Radio className="h-3.5 w-3.5 text-rose-500" />
            Koneksi TikTok Live
          </span>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-bold ${
              isConnected
                ? 'text-emerald-300'
                : isConnecting
                  ? 'text-amber-300'
                  : tiktokStatus === 'error'
                    ? 'text-rose-300'
                    : 'text-slate-400'
            }`}
          >
            {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {isConnected
              ? 'Live Terhubung'
              : isConnecting
                ? 'Menghubungkan'
                : tiktokStatus === 'error'
                  ? 'Menunggu Live'
                  : 'Siaga'}
          </span>
        </div>

        <form onSubmit={handleSubmitConnect} className="flex gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
              @
            </span>
            <input
              type="text"
              value={inputHandle}
              onChange={(e) => setInputHandle(e.target.value)}
              placeholder="username_tiktok"
              disabled={isConnected || isConnecting}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-6 pr-2.5 text-xs font-medium text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none disabled:opacity-60"
            />
          </div>
          <button
            type="submit"
            disabled={isConnecting}
            className={`rounded-lg px-3 py-2 text-xs font-bold text-white transition whitespace-nowrap shrink-0 ${
              isConnected
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-blue-600 hover:bg-blue-500 disabled:opacity-50'
            }`}
          >
            {isConnected ? 'Putus' : isConnecting ? '...' : 'Hubung'}
          </button>
        </form>

        <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
          {statusMessage}
        </p>
      </section>

      {/* 2. Tampilan Panel Informasi (Atas & Bawah) */}
      <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-bold tracking-wide text-slate-300">
            Tampilan Panel Layar
          </span>
          <button
            type="button"
            onClick={() => onSetAllPanelsVisible(anyPanelHidden)}
            className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200 transition hover:border-blue-500 hover:text-blue-300"
          >
            {anyPanelHidden ? 'Tampilkan Semua' : 'Sembunyikan Semua'}
          </button>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={onToggleTopPanel}
            className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-left transition hover:border-slate-700"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <PanelTop className="h-3.5 w-3.5 text-sky-400" />
              Panel Informasi Atas
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                showTopPanel ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {showTopPanel ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              {showTopPanel ? 'Tampil' : 'Sembunyi'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleBottomPanel}
            className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-left transition hover:border-slate-700"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <PanelBottom className="h-3.5 w-3.5 text-amber-400" />
              Panel Informasi Bawah
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                showBottomPanel ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {showBottomPanel ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              {showBottomPanel ? 'Tampil' : 'Sembunyi'}
            </span>
          </button>
        </div>

        <p className="mt-2 text-[10px] text-slate-400">
          Saat semua panel disembunyikan, tombol <span className="font-bold text-slate-200">Studio</span> tetap tampil di pojok kanan bawah layar.
        </p>
      </section>

      {/* 3. Alur 3 Lorong Karir Tanpa Syarat */}
      <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div className="mb-2 text-xs font-bold tracking-wide text-slate-300">
          Cara Kerja 3 Lorong Karir
        </div>
        <div className="space-y-2 text-[11px] leading-relaxed text-slate-300">
          <p>
            Penonton asli dari live <span className="font-bold text-white">@{tiktokUsername || 'bluepitox'}</span> yang Join, Komentar bebas, Tap Like, Gift, atau Follow langsung masuk aula tanpa syarat apa pun.
          </p>
          <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 text-slate-300">
            <div className="font-bold text-amber-300">Alur Otomatis Penonton:</div>
            <div className="mt-1 space-y-1 text-slate-300">
              <div>1. Masuk aula &amp; lompat-lompat gembira di zona tengah.</div>
              <div>2. Memilih acak: Pengusaha, Karyawan, atau PNS.</div>
              <div>3. Balon surprise ucapan &amp; Kartu Karir muncul di lorong.</div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Camera Framing for TikTok Live Studio */}
      <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-300">
          <span className="flex items-center gap-1.5">
            <ZoomIn className="h-3.5 w-3.5 text-blue-400" />
            Zoom Kamera Perspektif 9:16
          </span>
          <span className="tabular-nums text-slate-400">{zoom.toFixed(2)}x</span>
        </div>
        <input
          type="range"
          min="0.82"
          max="1.30"
          step="0.02"
          value={zoom}
          onChange={(e) => onChangeZoom(parseFloat(e.target.value))}
          className="w-full accent-blue-500"
        />
        <p className="mt-2 text-[11px] text-slate-400">
          Tip TikTok Live Studio: Tekan tombol <span className="font-bold text-slate-200">Bersih</span> (atau huruf <kbd className="rounded bg-slate-800 px-1 py-0.5 text-[10px]">H</kbd>) untuk menyembunyikan panel sebelum Window Capture.
        </p>
      </section>

      {/* 5. Install Aplikasi Desktop Chrome (PWA) */}
      <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div className="mb-2 text-xs font-bold tracking-wide text-slate-300">
          Aplikasi PC (Google Chrome)
        </div>
        <PWAInstallButton />
      </section>
    </aside>
  );
};
