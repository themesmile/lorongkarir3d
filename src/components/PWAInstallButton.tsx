import React, { useState } from 'react';
import { Download, MonitorDown, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide when already running as an installed desktop/mobile standalone app
  if (isInstalled) {
    return null;
  }

  // Native 1-click Chrome / Edge install when beforeinstallprompt is available
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'flex h-6 items-center gap-1 rounded-md bg-emerald-600 px-2 text-[10px] font-bold text-white transition hover:bg-emerald-500'
            : 'flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500'
        }
      >
        <Download className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        <span>{compact ? 'Install App' : 'Install Aplikasi di PC (Chrome)'}</span>
      </button>
    );
  }

  // Compact HUD strip only shows when native 1-click prompt is ready
  if (compact) {
    return null;
  }

  // Inside StudioPanel: also offer helpful Chrome PC / iOS install guide when prompt hasn't fired yet
  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide((v) => !v)}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-blue-500 hover:bg-slate-700"
      >
        {isIOS ? <Share className="h-3.5 w-3.5 text-sky-400" /> : <MonitorDown className="h-3.5 w-3.5 text-emerald-400" />}
        <span>{isIOS ? 'Pasang di iPhone / iPad' : 'Install Jadi Aplikasi PC (Chrome)'}</span>
      </button>

      {showGuide && (
        <div className="mt-2 rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-[11px] leading-relaxed text-slate-300">
          <div className="mb-1 flex items-center justify-between font-bold text-white">
            <span>{isIOS ? 'Panduan Safari iOS' : 'Cara Install di Google Chrome PC'}</span>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {isIOS ? (
            <p>
              Ketuk ikon <strong>Bagikan (Share)</strong> di Safari lalu pilih{' '}
              <strong>Tambah ke Layar Utama</strong>.
            </p>
          ) : isInIframe ? (
            <p>
              Buka aplikasi ini di <strong>tab penuh Google Chrome</strong> (di luar frame pratinjau), lalu klik ikon{' '}
              <strong>Install</strong> di sebelah kanan kolom alamat Chrome atau menu{' '}
              <strong>⋮ &rarr; Simpan dan bagikan &rarr; Install halaman sebagai aplikasi</strong>.
            </p>
          ) : (
            <p>
              Klik ikon <strong>Install (Monitor + Panah)</strong> di ujung kanan address bar Google Chrome, atau buka menu{' '}
              <strong>⋮ &rarr; Simpan dan bagikan &rarr; Install TokoLive24</strong> untuk menjadikannya aplikasi desktop mandiri.
            </p>
          )}
        </div>
      )}
    </>
  );
};
