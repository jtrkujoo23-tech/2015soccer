import { useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  CareerSavePayload,
  ManualSaveSlotId,
  SaveSlotId,
} from '../game/careerStorage';
import { Club, GameSettings } from '../game/types';
import {
  FM_HIGHLIGHT_DIRECTOR_MODES,
  STADIUM_3D_PRESETS,
} from '../game/match3dEngine';
import { PWAInstallButton } from './PWAInstallBanner';
import { SaveLoadSlotsPanel } from './SaveLoadHubModal';

interface SettingsViewProps {
  settings: GameSettings;
  clubs: Club[];
  userClubId: string;
  saveSlots: Record<SaveSlotId, CareerSavePayload | null>;
  currentClubSummary: {
    clubName: string;
    seasonLabel: string;
    weekNumber: number;
    totalWeeks: number;
    leagueRank: number;
    leaguePoints: number;
  };
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onChangeUserClub: (clubId: string) => void;
  onSaveToStorage: () => { ok: boolean; message: string };
  onSaveToSlot: (
    slotId: SaveSlotId,
    customLabel?: string
  ) => { ok: boolean; message: string };
  onLoadPayload: (payload: CareerSavePayload, sourceSlotId?: SaveSlotId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  onImportPayloadToSlot: (
    slotId: ManualSaveSlotId,
    payload: CareerSavePayload
  ) => { ok: boolean; message: string };
  onResetSeason: () => void;
  onOpenFmClubBrowser?: () => void;
  isStandalone?: boolean;
  onBackToTitle?: () => void;
}

export function SettingsView({
  settings,
  clubs,
  userClubId,
  saveSlots,
  currentClubSummary,
  onUpdateSettings,
  onChangeUserClub,
  onSaveToStorage,
  onSaveToSlot,
  onLoadPayload,
  onDeleteSlot,
  onImportPayloadToSlot,
  onResetSeason,
  onOpenFmClubBrowser,
  isStandalone = false,
  onBackToTitle,
}: SettingsViewProps) {
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [confirmResetSeason, setConfirmResetSeason] = useState<boolean>(false);

  const notify = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => {
      setSavedNotice((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  return (
    <div
      data-testid={
        isStandalone ? 'standalone-settings-page' : 'career-settings-page'
      }
      className={`w-full h-full overflow-y-auto overflow-x-hidden bg-[#060C18] ${
        isStandalone ? 'min-h-[100dvh]' : ''
      }`}
    >
      {isStandalone && onBackToTitle && (
        <header className="sticky top-0 z-30 h-14 bg-[#08101E]/95 backdrop-blur-md border-b border-white/[0.08] px-3 sm:px-6 flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="standalone-settings-back-btn"
            onClick={() => {
              soundEngine.playUiClick();
              onBackToTitle();
            }}
            className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs sm:text-sm font-semibold text-white flex items-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            <span aria-hidden="true">←</span>
            <span>Kembali ke Menu Utama</span>
          </button>
          <span className="text-[11px] font-mono text-sky-400 hidden sm:inline">
            Pengaturan Sistem Global
          </span>
        </header>
      )}
      <div
        className={`max-w-[1140px] mx-auto flex flex-col gap-4 p-2.5 sm:p-5 ${
          isStandalone ? 'pb-8' : 'pb-20 md:pb-6'
        }`}
      >
        {/* Header */}
        <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl px-3.5 sm:px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 sm:gap-4 shadow-xl">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-wide">
              Pengaturan Sistem &amp; Simulasi
            </h2>
            <p className="text-xs text-slate-400">
              Konfigurasi audio stadion, visual lapangan 2D, tingkat kesulitan, dan penyimpanan karier
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton compact />
            {!isStandalone && (
              <>
                <button
                  type="button"
                  data-testid="btn-save-career"
                  onClick={() => {
                    const res = onSaveToStorage();
                    soundEngine.playUiClick(res.ok ? 1.2 : 0.8);
                    notify(res.message);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  💾 Simpan Karier
                </button>
                {confirmResetSeason ? (
                  <div className="flex items-center gap-1.5 bg-rose-500/10 border border-rose-500/35 rounded-xl px-2.5 py-1">
                    <span className="text-[11px] text-rose-200 font-medium whitespace-nowrap">
                      Ulangi dari Pekan 1?
                    </span>
                    <button
                      type="button"
                      data-testid="confirm-reset-season-btn"
                      onClick={() => {
                        soundEngine.playUiClick(0.9);
                        setConfirmResetSeason(false);
                        onResetSeason();
                        notify(
                          'Karier berhasil di-reset ke Musim 2014/15 (Pekan 1).'
                        );
                      }}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      Ya, Ulangi
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetSeason(false)}
                      className="min-h-[36px] px-2 py-1 rounded-lg bg-white/[0.08] text-slate-300 text-xs cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="btn-reset-season"
                    onClick={() => {
                      soundEngine.playUiClick(0.95);
                      setConfirmResetSeason(true);
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#060C17] hover:bg-white/[0.08] text-slate-200 font-semibold text-xs border border-white/10 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    ↺ Ulangi Musim
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {savedNotice && (
          <div
            role="status"
            className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl px-4 py-2.5 text-xs font-mono text-emerald-300"
          >
            {savedNotice}
          </div>
        )}

        {/* Career Save Slots, Auto-Save & Export/Import JSON Manager */}
        <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl">
          <div className="mb-3">
            <h3 className="font-display text-lg font-bold text-white">
              Manajemen Slot Save &amp; Backup Karier (.JSON)
            </h3>
            <p className="text-xs text-slate-400">
              {isStandalone
                ? 'Muat karier dari Auto-Save, 3 Slot Save, atau impor file cadangan .json langsung dari Menu Utama'
                : 'Simpan seluruh progres Liga, Liga Champions, Piala Domestik, Piala Dunia, dan Rekor ke Auto-Save, 3 Slot Save, atau file cadangan'}
            </p>
          </div>
          <SaveLoadSlotsPanel
            slots={saveSlots}
            canSaveCurrentCareer={!isStandalone}
            currentClubSummary={isStandalone ? undefined : currentClubSummary}
            onSaveToSlot={onSaveToSlot}
            onLoadPayload={onLoadPayload}
            onDeleteSlot={onDeleteSlot}
            onImportPayloadToSlot={onImportPayloadToSlot}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. Audio & Sound Effects */}
          <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between shadow-xl">
            <div>
              <h3 className="font-display text-lg font-bold text-white mb-3">
                Audio &amp; Efek Suara Stadion
              </h3>

              <div className="space-y-3.5 text-xs">
                <div className="flex items-center justify-between bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                  <div>
                    <div className="font-semibold text-white">
                      Status Suara Master
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Efek peluit wasit, umpan bola, dan sorak gol
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !settings.muted;
                      soundEngine.setMuted(nextMuted);
                      onUpdateSettings({ muted: nextMuted });
                    }}
                    className={`px-3.5 py-1.5 rounded-xl font-mono font-bold transition-colors cursor-pointer ${
                      !settings.muted
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    }`}
                  >
                    {!settings.muted ? 'AKTIF' : 'MUTED'}
                  </button>
                </div>

                <div className="flex items-center justify-between bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                  <div>
                    <div className="font-semibold text-white">
                      Soundtrack Orkestra &amp; Tema Kompetisi (FM Lounge / UCL / Piala Dunia)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Musik orkestra sinematik &amp; ambient lounge manajer di Menu Utama, Karier, Liga Champions, &amp; Timnas
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-background-music"
                    onClick={() => {
                      const next = settings.backgroundMusic === false;
                      soundEngine.setMusicEnabled(next);
                      soundEngine.playUiClick();
                      onUpdateSettings({ backgroundMusic: next });
                    }}
                    className={`px-3.5 py-1.5 rounded-xl font-mono font-bold transition-colors cursor-pointer shrink-0 ${
                      settings.backgroundMusic !== false
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-white/[0.06] text-slate-400'
                    }`}
                  >
                    {settings.backgroundMusic !== false ? 'AKTIF' : 'NONAKTIF'}
                  </button>
                </div>

                <div className="flex items-center justify-between bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                  <div>
                    <div className="font-semibold text-white">
                      Atmosfer Penonton Stadion (2D Live)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Gemuruh tribun, reaksi penyelamatan kiper, &amp; sorak gol saat laga 2D berlangsung
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-crowd-ambience"
                    onClick={() => {
                      const next = settings.crowdAmbience === false;
                      soundEngine.setCrowdEnabled(next);
                      soundEngine.playUiClick();
                      onUpdateSettings({ crowdAmbience: next });
                    }}
                    className={`px-3.5 py-1.5 rounded-xl font-mono font-bold transition-colors cursor-pointer shrink-0 ${
                      settings.crowdAmbience !== false
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-white/[0.06] text-slate-400'
                    }`}
                  >
                    {settings.crowdAmbience !== false ? 'AKTIF' : 'NONAKTIF'}
                  </button>
                </div>

                <div className="flex items-center justify-between bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                  <div>
                    <div className="font-semibold text-white">
                      Komentar Audio (Voice Commentary)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Suara komentator pertandingan otomatis saat gol, peluang emas, kartu, &amp; VAR
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-voice-commentary"
                    onClick={() => {
                      const next = settings.voiceCommentary === false;
                      soundEngine.setVoiceCommentaryEnabled(next);
                      soundEngine.playUiClick();
                      onUpdateSettings({ voiceCommentary: next });
                    }}
                    className={`px-3.5 py-1.5 rounded-xl font-mono font-bold transition-colors cursor-pointer shrink-0 ${
                      settings.voiceCommentary !== false
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-white/[0.06] text-slate-400'
                    }`}
                  >
                    {settings.voiceCommentary !== false ? 'AKTIF' : 'NONAKTIF'}
                  </button>
                </div>

                <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="settings-volume-slider"
                      className="font-semibold text-white"
                    >
                      Volume Efek Suara Stadion
                    </label>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {settings.masterVolume}%
                    </span>
                  </div>
                  <input
                    id="settings-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    value={settings.masterVolume}
                    onChange={(e) => {
                      const vol = Number(e.target.value);
                      soundEngine.setVolume(vol);
                      onUpdateSettings({ masterVolume: vol });
                    }}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-white/[0.07] flex items-center gap-2">
              <span className="text-xs text-slate-400 mr-auto">
                Uji Efek Suara:
              </span>
              <button
                type="button"
                onClick={() => soundEngine.playWhistle(false)}
                className="px-3 py-1.5 rounded-lg bg-[#060C17] hover:bg-white/[0.08] border border-white/10 text-xs text-white cursor-pointer"
              >
                🔊 Peluit
              </button>
              <button
                type="button"
                onClick={() => soundEngine.playKick(true)}
                className="px-3 py-1.5 rounded-lg bg-[#060C17] hover:bg-white/[0.08] border border-white/10 text-xs text-white cursor-pointer"
              >
                🔊 Tendangan
              </button>
              <button
                type="button"
                onClick={() => soundEngine.playGoalFanfare()}
                className="px-3 py-1.5 rounded-lg bg-[#060C17] hover:bg-white/[0.08] border border-white/10 text-xs text-amber-300 cursor-pointer"
              >
                🔊 Fanfare Gol
              </button>
            </div>
          </div>

          {/* 2. 2D Pitch Simulation & Visual HUD Settings */}
          <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-5 shadow-xl">
            <h3 className="font-display text-lg font-bold text-white mb-3">
              Visual Lapangan 2D &amp; Kecepatan Simulasi
            </h3>

            <div className="space-y-2.5 text-xs">
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-white">
                    Kecepatan Default Simulasi 2D
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Kecepatan awal saat membuka layar pertandingan
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-[#0A1324] p-1 rounded-xl border border-white/[0.07] font-mono">
                  {([1, 2, 4] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({ defaultSimSpeed: spd });
                      }}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                        settings.defaultSimSpeed === spd
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              {(
                [
                  {
                    key: 'showTacticalMeshLines',
                    title: 'Garis Jaring Taktik Formasi',
                    desc: 'Menampilkan garis konektivitas antar pemain di lapangan 2D',
                  },
                  {
                    key: 'showPlayerNamesOnPitch',
                    title: 'Label Nama Pemain di Lapangan',
                    desc: 'Menampilkan nama punggung pemain di bawah keping token 2D',
                  },
                  {
                    key: 'showPassVectorLines',
                    title: 'Garis Vektor Umpan & Tembakan',
                    desc: 'Menampilkan indikator lintasan saat bola diumpan atau ditembak',
                  },
                  {
                    key: 'autoShowWeekToast',
                    title: 'Ringkasan Skor Pekan Otomatis',
                    desc: 'Menampilkan rekap skor liga setelah pekan selesai disimulasikan',
                  },
                ] as const
              ).map((toggle) => {
                const active = settings[toggle.key];
                return (
                  <div
                    key={toggle.key}
                    className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-white">
                        {toggle.title}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {toggle.desc}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({ [toggle.key]: !active });
                      }}
                      className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-white/[0.06] text-slate-400'
                      }`}
                    >
                      {active ? 'AKTIF' : 'NONAKTIF'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2B. Display Mode: 2D Default & Optional 3D Stadium */}
          <div
            data-testid="settings-3d-stadium-card"
            className="md:col-span-2 bg-[#0A1324] border border-sky-500/25 rounded-2xl p-5 shadow-xl space-y-4"
          >
            {(() => {
              const activeDirectorMode = settings.fmDirectorMode || 'FULL_2D';
              const is3DEnabled =
                Boolean(settings.enableOptional3D) &&
                activeDirectorMode !== 'FULL_2D';
              const isTitle3D = Boolean(settings.enableTitle3DBackground);
              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">
                        📋 Mode Tampilan Pertandingan: 2D Default &amp; 3D (Opsional)
                      </h3>
                      <p className="text-xs text-slate-400">
                        Secara default pertandingan berjalan dalam mode 2D Taktis yang sangat ringan &amp; bebas lag. Mode 3D tersedia sebagai pilihan opsional kapan saja.
                      </p>
                    </div>
                    <span
                      data-testid="settings-active-render-badge"
                      className={`px-2.5 py-1 rounded-lg border font-mono text-[10px] font-bold ${
                        is3DEnabled
                          ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                          : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                      }`}
                    >
                      {is3DEnabled ? '3D OPSIONAL AKTIF' : 'MODE 2D DEFAULT AKTIF'}
                    </span>
                  </div>

                  {/* Primary 2D Default vs 3D Optional Master Selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <button
                      type="button"
                      data-testid="settings-mode-2d-default"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({
                          enableOptional3D: false,
                          fmDirectorMode: 'FULL_2D',
                        });
                        notify('Mode Default 2D aktif (ringan & cepat tanpa beban 3D).');
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        !is3DEnabled
                          ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-lg'
                          : 'bg-[#060C17] border-white/[0.08] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">
                          📋 Mode 2D Taktis (Default)
                        </span>
                        {!is3DEnabled && (
                          <span className="px-2 py-0.5 rounded bg-emerald-400 text-slate-950 font-mono text-[10px] font-black">
                            AKTIF
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1">
                        Paling ringan, hemat baterai, dan 60 FPS stabil di semua HP/Android. 3D tidak dimuat saat laga.
                      </p>
                    </button>

                    <button
                      type="button"
                      data-testid="settings-mode-3d-optional"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({
                          enableOptional3D: true,
                          fmDirectorMode:
                            activeDirectorMode !== 'FULL_2D'
                              ? activeDirectorMode
                              : 'AUTO_KEY_3D',
                        });
                        notify('Mode 3D Opsional diaktifkan.');
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        is3DEnabled
                          ? 'bg-sky-500/20 border-sky-400 text-white shadow-lg'
                          : 'bg-[#060C17] border-white/[0.08] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">
                          🎥 Stadion 3D (Opsional)
                        </span>
                        {is3DEnabled && (
                          <span className="px-2 py-0.5 rounded bg-sky-400 text-slate-950 font-mono text-[10px] font-black">
                            AKTIF
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1">
                        Aktifkan stadion &amp; pemain 3D saat highlight gol/tembakan atau sepanjang pertandingan.
                      </p>
                    </button>
                  </div>

                  {/* Optional Title Screen 3D Background Toggle */}
                  <div className="flex items-center justify-between gap-3 bg-[#060C17] border border-white/[0.07] rounded-xl px-3.5 py-2.5 text-xs">
                    <div>
                      <div className="font-semibold text-white">
                        Latar Stadion 3D di Menu Utama (Opsional)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Default nonaktif (latar 2D ringan) agar startup aplikasi lebih cepat
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="settings-toggle-title-3d"
                      onClick={() => {
                        soundEngine.playUiClick();
                        const next = !isTitle3D;
                        onUpdateSettings({ enableTitle3DBackground: next });
                        notify(
                          next
                            ? 'Latar 3D Menu Utama (opsional) diaktifkan.'
                            : 'Latar Menu Utama kembali ke mode 2D ringan.'
                        );
                      }}
                      className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold shrink-0 transition-colors cursor-pointer ${
                        isTitle3D
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-white/[0.06] text-slate-300 hover:text-white'
                      }`}
                    >
                      {isTitle3D ? '3D AKTIF' : '2D RINGAN'}
                    </button>
                  </div>

                  {/* Optional 3D Customization Panel (Expanded cleanly when 3D Optional is ON) */}
                  {is3DEnabled && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1 border-t border-white/[0.07]">
                      {/* FM Highlight Mode */}
                      <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3 space-y-2">
                        <div className="font-semibold text-white">
                          Mode Sutradara Highlight 2D ↔ 3D
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {FM_HIGHLIGHT_DIRECTOR_MODES.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              data-testid={`settings-fm-mode-${m.id}`}
                              title={m.description}
                              onClick={() => {
                                soundEngine.playUiClick();
                                onUpdateSettings({
                                  enableOptional3D: m.id !== 'FULL_2D',
                                  fmDirectorMode: m.id,
                                });
                                notify(`Mode Tampilan disimpan: ${m.fullLabel}`);
                              }}
                              className={`px-2.5 py-2 rounded-xl text-left border transition-colors cursor-pointer ${
                                activeDirectorMode === m.id
                                  ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                                  : 'bg-[#0A1324] text-slate-300 border-white/[0.07] hover:text-white'
                              }`}
                            >
                              <div className="text-[11px] font-bold">
                                {m.shortLabel}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Preferred 3D Camera Angle */}
                      <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3 space-y-2">
                        <div className="font-semibold text-white">
                          Sudut Kamera 3D Favorit (Opsional)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: '3D_BROADCAST', label: '🎥 TV Broadcast' },
                              { id: '3D_DYNAMIC', label: '⚡ Sideline' },
                              { id: '3D_BEHIND_GOAL', label: '🥅 Belakang Gawang' },
                              { id: '3D_TACTICAL', label: '🚁 Helikopter' },
                              { id: '3D_FREE_ORBIT', label: '🕹️ Bebas Orbit' },
                            ] as const
                          ).map((cam) => (
                            <button
                              key={cam.id}
                              type="button"
                              data-testid={`settings-3d-cam-${cam.id}`}
                              onClick={() => {
                                soundEngine.playUiClick();
                                onUpdateSettings({
                                  preferred3DCamera: cam.id,
                                });
                                notify(
                                  `Kamera 3D default disimpan: ${cam.label}`
                                );
                              }}
                              className={`px-2 py-2 rounded-xl text-[10px] font-bold border transition-colors cursor-pointer ${
                                (settings.preferred3DCamera ||
                                  '3D_BROADCAST') === cam.id
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                                  : 'bg-[#0A1324] text-slate-300 border-white/[0.07] hover:text-white'
                              }`}
                            >
                              {cam.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Stadium Architecture */}
                      <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3 space-y-2">
                        <div className="font-semibold text-white">
                          Arsitektur Stadion 3D (Opsional)
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {STADIUM_3D_PRESETS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              data-testid={`settings-stadium-arch-${preset.id}`}
                              onClick={() => {
                                soundEngine.playUiClick();
                                onUpdateSettings({ stadiumArch3D: preset.id });
                                notify(
                                  `Stadion 3D default disimpan: ${preset.name}`
                                );
                              }}
                              className={`p-2 rounded-xl text-left border transition-colors cursor-pointer ${
                                (settings.stadiumArch3D ||
                                  'ROYAL_CATHEDRAL') === preset.id
                                  ? 'bg-sky-500/25 border-sky-400 text-white'
                                  : 'bg-[#0A1324] border-white/[0.07] text-slate-300 hover:text-white'
                              }`}
                            >
                              <div className="text-[11px] font-bold">
                                {preset.name}
                              </div>
                              <div className="text-[9px] text-slate-400 truncate">
                                {preset.subtitle}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Turf Pattern & Lighting */}
                      <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3 space-y-2.5">
                        <div>
                          <div className="font-semibold text-white mb-1.5">
                            Pola Rumput Stadion 3D
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                { id: 'CLASSIC_STRIPES', label: 'Garis Klasik' },
                                { id: 'CHECKERED_GRID', label: 'Kotak Catur' },
                                {
                                  id: 'CONCENTRIC_CIRCLES',
                                  label: 'Lingkaran',
                                },
                              ] as const
                            ).map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  onUpdateSettings({ turfPattern3D: t.id });
                                  notify(
                                    `Pola rumput 3D disimpan: ${t.label}`
                                  );
                                }}
                                className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                  (settings.turfPattern3D ||
                                    'CLASSIC_STRIPES') === t.id
                                    ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                                    : 'bg-[#0A1324] text-slate-300 border-white/[0.07]'
                                }`}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <div className="font-semibold text-white mb-1.5">
                            Pencahayaan Stadion 3D
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                {
                                  id: 'NIGHT_FLOODLIGHTS',
                                  label: '🌙 Malam UCL',
                                },
                                { id: 'GOLDEN_DUSK', label: '🌅 Senja Emas' },
                                { id: 'SUNNY_DAY', label: '☀️ Siang Cerah' },
                              ] as const
                            ).map((l) => (
                              <button
                                key={l.id}
                                type="button"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  onUpdateSettings({ lightingMode3D: l.id });
                                  notify(
                                    `Pencahayaan 3D disimpan: ${l.label}`
                                  );
                                }}
                                className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                  (settings.lightingMode3D ||
                                    'NIGHT_FLOODLIGHTS') === l.id
                                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                                    : 'bg-[#0A1324] text-slate-300 border-white/[0.07]'
                                }`}
                              >
                                {l.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {/* 3. Career Management & Difficulty */}
          <div className="md:col-span-2 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-5 shadow-xl">
            <h3 className="font-display text-lg font-bold text-white mb-3">
              Karier Manajer &amp; Tingkat Kesulitan AI
            </h3>

            <div
              className={`grid grid-cols-1 ${
                isStandalone ? '' : 'md:grid-cols-2'
              } gap-4 text-xs`}
            >
              {!isStandalone && (
                <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <label
                        htmlFor="settings-switch-club"
                        className="block font-semibold text-white mb-0.5"
                      >
                        Klub Manajer Saat Ini
                      </label>
                      <p className="text-[11px] text-slate-400">
                        Pindah melatih klub mana pun dari 5 Liga Top Eropa ({clubs.length}{' '}
                        Klub) tanpa kehilangan progres musim
                      </p>
                    </div>
                    {onOpenFmClubBrowser && (
                      <button
                        type="button"
                        data-testid="settings-open-fm-club-picker"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onOpenFmClubBrowser();
                        }}
                        className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                      >
                        🏟️ Direktori Klub FM ▾
                      </button>
                    )}
                  </div>
                  <select
                    id="settings-switch-club"
                    value={userClubId}
                    onChange={(e) => {
                      soundEngine.playUiClick();
                      onChangeUserClub(e.target.value);
                      notify('Klub manajer aktif berhasil diganti!');
                    }}
                    className="w-full bg-[#0A1324] border border-white/10 rounded-xl px-3 py-2 text-white font-semibold"
                  >
                    {clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.shortName}) — {c.leagueId}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3.5">
                <div className="font-semibold text-white mb-1">
                  Tingkat Kesulitan Simulasi Taktik
                </div>
                <p className="text-[11px] text-slate-400 mb-2.5">
                  Memengaruhi agresivitas taktik AI lawan di Liga Domestik &amp; Liga Champions
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'CASUAL', label: 'Santai' },
                      { id: 'REALISTIC_2015', label: 'Realistis 2015' },
                      { id: 'HARDCORE', label: 'Ekstrem' },
                    ] as const
                  ).map((diff) => (
                    <button
                      key={diff.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({ difficulty: diff.id });
                      }}
                      className={`min-h-[40px] py-2 px-2 rounded-xl font-semibold text-center transition-colors cursor-pointer ${
                        settings.difficulty === diff.id
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.07]'
                      }`}
                    >
                      {diff.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
