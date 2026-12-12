import React, { useState } from 'react';
import { soundEngine } from '../game/audio';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PUBLIC_APK_DOWNLOAD_URL =
  'https://europa-tactica-2015.surge.sh/Europa-Tactica-2015.apk';
export const PUBLIC_SOURCE_ZIP_URL =
  'https://europa-tactica-2015.surge.sh/Europa-Tactica-2015-Source-Code.zip';
export const PUBLIC_WEB_APP_URL = 'https://europa-tactica-2015.surge.sh';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  const handleOpenModal = () => {
    soundEngine.playUiClick();
    setShowGuideModal(true);
  };

  return (
    <>
      <div
        className={
          compact
            ? 'flex items-center gap-1.5 shrink-0'
            : isInstalled
              ? 'w-full'
              : 'grid grid-cols-2 gap-2.5 w-full'
        }
      >
        <a
          href={PUBLIC_APK_DOWNLOAD_URL}
          target="_blank"
          rel="noopener noreferrer"
          download="Europa-Tactica-2015.apk"
          data-testid="btn-download-apk"
          onClick={() => soundEngine.playUiClick()}
          className={
            compact
              ? 'h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg sm:rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-300 font-semibold text-[11px] sm:text-xs flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap'
              : 'w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap'
          }
          title="Unduh file Europa-Tactica-2015.apk"
        >
          <svg
            className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
            />
          </svg>
          <span>{compact ? 'APK' : 'Download APK'}</span>
        </a>

        {!isInstalled && (
          <button
            type="button"
            data-testid="btn-pwa-install"
            onClick={async () => {
              soundEngine.playUiClick();
              if (isInstallable) {
                await install();
              } else {
                handleOpenModal();
              }
            }}
            className={
              compact
                ? 'hidden sm:flex h-9 px-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 font-semibold text-xs items-center gap-1.5 transition-colors cursor-pointer shrink-0'
                : 'w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap'
            }
            title="Unduh Aplikasi Android & Info Pemasangan"
          >
            <span>{isInstallable ? 'Install Aplikasi' : 'Aplikasi Web'}</span>
          </button>
        )}
      </div>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0A1324] border border-white/10 p-5 shadow-2xl space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <span className="text-[11px] font-semibold text-emerald-400">
                  Aplikasi Android &amp; Mode Offline (PWA)
                </span>
                <h3 className="font-display text-xl font-bold text-white">
                  Pasang Europa Tactica
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-slate-300 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-[#060C17] border border-emerald-500/30 rounded-xl p-3.5 space-y-2">
                <div className="font-semibold text-emerald-400 flex items-center justify-between">
                  <span>1. Aplikasi Android (.APK)</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Siap Pasang
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Unduh paket instalasi Android untuk bermain langsung dalam mode layar penuh di ponsel atau tablet.
                </p>
                <a
                  href={PUBLIC_APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  download="Europa-Tactica-2015.apk"
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  ⬇ Unduh Europa-Tactica-2015.apk
                </a>
              </div>

              <div className="bg-[#060C17] border border-sky-500/30 rounded-xl p-3.5 space-y-2">
                <div className="font-semibold text-sky-400 flex items-center justify-between">
                  <span>2. Aplikasi Web Layar Penuh (PWA)</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Bisa Offline
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {isIOS ? (
                    <>
                      Buka{' '}
                      <strong>
                        {typeof window !== 'undefined'
                          ? window.location.origin
                          : PUBLIC_WEB_APP_URL}
                      </strong>{' '}
                      di Safari, ketuk{' '}
                      <strong>Bagikan (Share)</strong> lalu pilih{' '}
                      <strong>Tambah ke Layar Utama</strong>.
                    </>
                  ) : (
                    <>
                      Tambahkan game ini ke layar utama melalui menu browser{' '}
                      <strong>(⋮) → Instal Aplikasi / Tambah ke Layar Utama</strong>{' '}
                      agar berjalan lancar tanpa koneksi internet.
                    </>
                  )}
                </p>
                {isInstallable && (
                  <button
                    type="button"
                    onClick={async () => {
                      soundEngine.playUiClick();
                      await install();
                      setShowGuideModal(false);
                    }}
                    className="w-full py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    📲 Pasang Aplikasi Sekarang
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white font-semibold text-xs transition-colors cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => null;
