import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initNativeAndroidShell } from './game/nativeBridge.ts';

initNativeAndroidShell();

async function clearStaleCachesAndReload() {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => {})));
    }
  } catch {
    // ignore cleanup failures
  }
  window.location.reload();
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    try {
      const flag = 'et2015_chunk_reload_attempted';
      if (!window.sessionStorage.getItem(flag)) {
        window.sessionStorage.setItem(flag, '1');
        void clearStaleCachesAndReload();
      }
    } catch {
      window.location.reload();
    }
  });
}

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then(async (registrations) => {
      if (registrations.length > 0) {
        await Promise.all(
          registrations.map((reg) => reg.unregister().catch(() => {}))
        );
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k).catch(() => {})));
        }
      }
    })
    .catch(() => {});
}

interface RootErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  RootErrorBoundaryState
> {
  state: RootErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi gangguan saat memuat game.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Europa Tactica fatal render error:', error);
  }

  handleResetAllAndReload = async () => {
    try {
      window.localStorage.removeItem('europa_tactica_2015_settings_v1');
      window.localStorage.removeItem('europa_tactica_2015_save_v1_autosave');
      window.localStorage.removeItem('et2015_real_player_photos_v2');
    } catch {
      // ignore storage errors
    }
    await clearStaleCachesAndReload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div
        style={{
          minHeight: '100dvh',
          backgroundColor: '#09111E',
          color: '#F1F5F9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            width: '100%',
            backgroundColor: '#0A1324',
            border: '1px solid rgba(52, 211, 153, 0.35)',
            borderRadius: '16px',
            padding: '20px',
            boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
          }}
        >
          <div style={{ fontSize: '12px', color: '#34D399', fontWeight: 700 }}>
            EUROPA TACTICA 2015
          </div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, marginTop: '6px' }}>
            Pemulihan Tampilan Game
          </h2>
          <p
            style={{
              fontSize: '13px',
              color: '#94A3B8',
              marginTop: '8px',
              lineHeight: 1.5,
            }}
          >
            Terjadi gangguan cache atau data sesi saat membuka halaman:{' '}
            <code style={{ color: '#FBBF24' }}>{this.state.errorMessage}</code>
          </p>
          <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
            <button
              type="button"
              onClick={() => void clearStaleCachesAndReload()}
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#10B981',
                color: '#060C18',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Muat Ulang &amp; Bersihkan Cache
            </button>
            <button
              type="button"
              onClick={() => void this.handleResetAllAndReload()}
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.2)',
                backgroundColor: '#1E293B',
                color: '#F1F5F9',
                fontWeight: 600,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              Reset Sesi
            </button>
          </div>
        </div>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
