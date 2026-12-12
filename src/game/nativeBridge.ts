import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

let initialized = false;

/**
 * Initializes native Android shell behaviors (status bar, splash screen, hardware back button)
 * strictly when running inside the Capacitor APK container. No-op on standard web browsers.
 */
export function initNativeAndroidShell(): void {
  if (initialized) return;
  initialized = true;

  if (!Capacitor.isNativePlatform()) {
    return;
  }

  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: '#060C18' }).catch(() => {});
  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});

  // Ensure splash screen fades cleanly once React mounts
  window.setTimeout(() => {
    void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {});
  }, 180);

  // Gracefully handle Android hardware/gesture back button
  void CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      void CapApp.minimizeApp().catch(() => {
        void CapApp.exitApp().catch(() => {});
      });
    }
  }).catch(() => {});
}
