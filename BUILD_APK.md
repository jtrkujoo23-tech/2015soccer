# Panduan Build APK Android — Europa Tactica 2015

Proyek ini sudah dilengkapi **Capacitor Android** (`android/`) dan **GitHub Actions auto-build** (`.github/workflows/build-android-apk.yml`).

## Cara 1: Otomatis Tanpa PC (GitHub Actions — Paling Mudah)
1. Export / push proyek ini ke repository **GitHub** kamu (branch `main` atau `master`).
2. Buka repository di GitHub, lalu klik tab **Actions**.
3. Pilih workflow **Build Android APK** (otomatis berjalan saat push, atau klik tombol **Run workflow**).
4. Tunggu ~2–3 menit sampai selesai (centang hijau), lalu scroll ke bagian **Artifacts** dan unduh **`Europa-Tactica-2015-APK`**.
5. Ekstrak file ZIP tersebut dan install **`Europa-Tactica-2015.apk`** langsung di HP Android kamu.

> **Opsional (Release APK bertanda tangan Play Store):**
> Tambahkan 4 repository secrets di GitHub (`Settings > Secrets and variables > Actions`):
> `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Workflow akan otomatis ikut membuat `Europa-Tactica-2015-release.apk`.

## Cara 2: Build Lokal di PC (Android Studio)
1. Pastikan sudah terpasang **Node.js 22**, **Java 21**, dan **Android Studio**.
2. Jalankan perintah berikut di terminal:
   ```bash
   npm install
   npm run android:sync
   npm run android:open
   ```
3. Di Android Studio, pilih menu **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
4. File APK akan tersedia di `android/app/build/outputs/apk/debug/app-debug.apk`.
