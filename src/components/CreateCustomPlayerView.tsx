import { useEffect, useMemo, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  calculateOverallFromAbilities,
  createDraftCustomPlayer,
  CUSTOM_PLAYER_ARCHETYPES,
  CUSTOM_TRAIT_CATALOG,
  CustomPlayerArchetypeId,
  CustomPlayerRecord,
  estimateCustomPlayerValueAndWage,
  generateRandomCustomAppearance,
  NATIONALITY_PRESETS,
} from '../game/customPlayers';
import { LEAGUE_META } from '../game/data2015';
import {
  BODY_BUILD_OPTIONS,
  BOOT_COLOR_PRESETS,
  computePlayerBmi,
  EYE_COLOR_PRESETS,
  FACIAL_HAIR_OPTIONS,
  HAIR_COLORS,
  HAIR_STYLE_OPTIONS,
  resolvePlayerAppearance,
  SKIN_PALETTE,
} from '../game/playerPortraits';
import {
  Club,
  Player,
  PlayerAbilities,
  PlayerBodyBuild,
  PlayerCustomAppearance,
  PlayerHairColorTone,
  PlayerPreferredFoot,
  PlayerSleeveLength,
  PlayerSockHeight,
  PlayerWristTape,
  PositionRole,
} from '../game/types';
import { ClubBadge, CountryFlag } from './EmblemsAndCards';
import { Player3DEditorPreview } from './Player3DEditorPreview';
import { PlayerPortrait } from './PlayerPortrait';

interface CreateCustomPlayerViewProps {
  clubs: Club[];
  userClubId: string;
  customPlayers: CustomPlayerRecord[];
  onSaveCustomPlayer: (
    record: CustomPlayerRecord,
    assignAsStarter: boolean
  ) => void;
  onDeleteCustomPlayer: (playerId: string) => void;
  isStandalone?: boolean;
  enableOptional3D?: boolean;
  onBackToTitle?: () => void;
  onGoToSquad?: () => void;
}

const POSITION_OPTIONS: PositionRole[] = [
  'GK',
  'LB',
  'CB',
  'RB',
  'CDM',
  'CM',
  'CAM',
  'LW',
  'RW',
  'ST',
];

const CELEBRATION_OPTIONS: { id: string; label: string }[] = [
  { id: 'SIUU_JUMP', label: '⚡ Siuuu Jump' },
  { id: 'KNEE_SLIDE', label: '🔥 Knee Slide' },
  { id: 'BACKFLIP_SALTO', label: '🤸 Backflip Salto' },
  { id: 'CORNER_DANCE', label: '🕺 Corner Dance' },
  { id: 'ZEN_MEDITATION', label: '🧘 Zen Meditation' },
  { id: 'ARCHER_BOW', label: '🏹 Archer Bow' },
  { id: 'AIRPLANE_RUN', label: '✈️ Airplane Run' },
  { id: 'FIST_PUMP', label: '💪 Fist Pump' },
  { id: 'HEART_CROWD', label: '❤️ Heart Crowd' },
  { id: 'EAR_CUP_TAUNT', label: '👂 Ear Cup Taunt' },
];

const ABILITY_FIELDS: {
  key: keyof PlayerAbilities;
  label: string;
  short: string;
}[] = [
  { key: 'pace', label: 'Kecepatan (Pace)', short: 'PAC' },
  { key: 'shooting', label: 'Tembakan (Shooting)', short: 'SHO' },
  { key: 'passing', label: 'Umpan (Passing)', short: 'PAS' },
  { key: 'dribbling', label: 'Dribbling & Kontrol', short: 'DRI' },
  { key: 'defending', label: 'Bertahan / Refleks GK', short: 'DEF' },
  { key: 'physical', label: 'Fisik & Duel Badan', short: 'PHY' },
  { key: 'vision', label: 'Visi & Kreativitas', short: 'VIS' },
  { key: 'stamina', label: 'Stamina & Daya Tahan', short: 'STA' },
  { key: 'penalty_taking', label: 'Eksekusi Penalti', short: 'PEN' },
];

type StudioTab = 'IDENTITY' | 'FACE' | 'BODY' | 'GEAR' | 'ATTRIBUTES';

export function CreateCustomPlayerView({
  clubs,
  userClubId,
  customPlayers,
  onSaveCustomPlayer,
  onDeleteCustomPlayer,
  isStandalone = false,
  enableOptional3D = false,
  onBackToTitle,
  onGoToSquad,
}: CreateCustomPlayerViewProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('IDENTITY');
  const [selectedArchetype, setSelectedArchetype] =
    useState<CustomPlayerArchetypeId>('WONDERKID_ST');
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [targetClubId, setTargetClubId] = useState<string>(
    clubs.some((c) => c.id === userClubId) ? userClubId : clubs[0]?.id || 'barcelona'
  );
  const [clubSearch, setClubSearch] = useState<string>('');
  const [assignAsStarter, setAssignAsStarter] = useState<boolean>(true);
  const [draftPlayer, setDraftPlayer] = useState<Player>(() =>
    createDraftCustomPlayer('WONDERKID_ST', {
      name: '',
      nationality: 'IDN',
    })
  );
  const [numberInput, setNumberInput] = useState<string>('9');
  const [ageInput, setAgeInput] = useState<string>('18');
  const [pinPreview3D, setPinPreview3D] = useState<boolean>(true);
  const showOptional3D = Boolean(enableOptional3D);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const targetClub = useMemo(
    () => clubs.find((c) => c.id === targetClubId) || clubs[0],
    [clubs, targetClubId]
  );

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    if (!q) return clubs;
    return clubs.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        (LEAGUE_META[c.leagueId]?.name || '').toLowerCase().includes(q)
    );
  }, [clubs, clubSearch]);

  const previewPlayer: Player = useMemo(
    () => ({
      ...draftPlayer,
      name: draftPlayer.name.trim() || 'PEMAIN CUSTOM',
    }),
    [draftPlayer]
  );

  const resolvedApp = resolvePlayerAppearance(previewPlayer);
  const bmiInfo = computePlayerBmi(resolvedApp.heightCm, resolvedApp.weightKg);
  const valuation = estimateCustomPlayerValueAndWage(
    draftPlayer.overall2015,
    draftPlayer.age
  );

  const pushNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const patchAppearance = (patch: Partial<PlayerCustomAppearance>) => {
    setDraftPlayer((prev) => ({
      ...prev,
      customAppearance: {
        ...resolvePlayerAppearance(prev),
        ...(prev.customAppearance || {}),
        ...patch,
        useCustomFace: true,
      },
    }));
  };

  const handleApplyArchetype = (archetypeId: CustomPlayerArchetypeId) => {
    soundEngine.playUiClick(1.06);
    setSelectedArchetype(archetypeId);
    const fresh = createDraftCustomPlayer(archetypeId, {
      id: draftPlayer.id,
      name: draftPlayer.name,
      nationality: draftPlayer.nationality,
    });
    setDraftPlayer(fresh);
    setNumberInput(String(fresh.number));
    setAgeInput(String(fresh.age));
  };

  const handlePositionChange = (pos: PositionRole) => {
    soundEngine.playUiClick(1.02);
    setDraftPlayer((prev) => {
      const nextOvr = calculateOverallFromAbilities(pos, prev.abilities);
      return {
        ...prev,
        position: pos,
        overall2015: nextOvr,
        customAppearance: {
          ...resolvePlayerAppearance(prev),
          ...(prev.customAppearance || {}),
          useCustomFace: true,
          gloves: pos === 'GK' ? true : prev.customAppearance?.gloves ?? false,
        },
      };
    });
  };

  const handleAbilityChange = (key: keyof PlayerAbilities, val: number) => {
    const clamped = Math.max(40, Math.min(99, Math.round(val)));
    setDraftPlayer((prev) => {
      const nextAbilities: PlayerAbilities = {
        ...prev.abilities,
        [key]: clamped,
      };
      return {
        ...prev,
        abilities: nextAbilities,
        overall2015: calculateOverallFromAbilities(prev.position, nextAbilities),
      };
    });
  };

  const handleApplyOvrTier = (targetOvr: number) => {
    soundEngine.playUiClick(1.1);
    setDraftPlayer((prev) => {
      const currentOvr = Math.max(45, prev.overall2015);
      const delta = targetOvr - currentOvr;
      const nextAbilities: PlayerAbilities = {
        pace: Math.max(40, Math.min(99, prev.abilities.pace + delta)),
        shooting: Math.max(40, Math.min(99, prev.abilities.shooting + delta)),
        passing: Math.max(40, Math.min(99, prev.abilities.passing + delta)),
        dribbling: Math.max(40, Math.min(99, prev.abilities.dribbling + delta)),
        defending: Math.max(40, Math.min(99, prev.abilities.defending + delta)),
        physical: Math.max(40, Math.min(99, prev.abilities.physical + delta)),
        vision: Math.max(40, Math.min(99, prev.abilities.vision + delta)),
        stamina: Math.max(40, Math.min(99, prev.abilities.stamina + delta)),
        penalty_taking: Math.max(
          40,
          Math.min(99, prev.abilities.penalty_taking + delta)
        ),
      };
      return {
        ...prev,
        abilities: nextAbilities,
        overall2015: calculateOverallFromAbilities(prev.position, nextAbilities),
      };
    });
  };

  const handleToggleTrait = (trait: string) => {
    soundEngine.playUiClick(1.03);
    setDraftPlayer((prev) => {
      const exists = prev.traits.includes(trait);
      if (exists) {
        return { ...prev, traits: prev.traits.filter((t) => t !== trait) };
      }
      if (prev.traits.length >= 4) {
        pushNotice('error', 'Maksimal 4 trait spesial per pemain custom.');
        return prev;
      }
      return { ...prev, traits: [...prev.traits, trait] };
    });
  };

  const handleRandomizeLook = () => {
    soundEngine.playUiClick(1.14);
    const randomApp = generateRandomCustomAppearance(draftPlayer.position);
    setDraftPlayer((prev) => ({
      ...prev,
      customAppearance: randomApp,
    }));
    pushNotice(
      'success',
      showOptional3D
        ? `Tampilan 3D diacak (${randomApp.heightCm} cm / ${randomApp.weightKg} kg)!`
        : `Tampilan pemain diacak (${randomApp.heightCm} cm / ${randomApp.weightKg} kg)!`
    );
  };

  const handleStartBrandNew = () => {
    soundEngine.playUiClick(1.0);
    setEditingRecordId(null);
    setSelectedArchetype('WONDERKID_ST');
    const fresh = createDraftCustomPlayer('WONDERKID_ST', {
      name: '',
      nationality: 'IDN',
    });
    setDraftPlayer(fresh);
    setNumberInput(String(fresh.number));
    setAgeInput(String(fresh.age));
    setActiveTab('IDENTITY');
  };

  const handleLoadOwnCustomPlayer = (rec: CustomPlayerRecord) => {
    soundEngine.playUiClick(1.05);
    setEditingRecordId(rec.id);
    setSelectedArchetype(rec.archetypeId);
    setTargetClubId(rec.clubId);
    setAssignAsStarter(rec.assignAsStarter ?? true);
    setDraftPlayer({
      ...rec.player,
      abilities: { ...rec.player.abilities },
      traits: [...rec.player.traits],
      customAppearance: rec.player.customAppearance
        ? { ...rec.player.customAppearance, useCustomFace: true }
        : { useCustomFace: true },
    });
    setNumberInput(String(rec.player.number));
    setAgeInput(String(rec.player.age));
    setActiveTab('IDENTITY');
    pushNotice('success', `Memuat pemain custom "${rec.player.name}" untuk diubah.`);
  };

  const handleSave = () => {
    const cleanName = draftPlayer.name.trim();
    if (cleanName.length < 2) {
      soundEngine.playUiClick(0.75);
      setActiveTab('IDENTITY');
      pushNotice('error', 'Masukkan nama pemain custom terlebih dahulu (minimal 2 huruf).');
      return;
    }

    const finalId =
      editingRecordId ||
      `custom_player_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const finalPlayer: Player = {
      ...draftPlayer,
      id: finalId,
      name: cleanName,
      nationality: (draftPlayer.nationality || 'IDN').trim().toUpperCase().slice(0, 3) || 'IDN',
      number: Math.max(1, Math.min(99, Math.round(draftPlayer.number || 9))),
      age: Math.max(16, Math.min(40, Math.round(draftPlayer.age || 19))),
      overall2015: calculateOverallFromAbilities(
        draftPlayer.position,
        draftPlayer.abilities
      ),
      isCustomCreated: true,
      customAppearance: {
        ...resolvePlayerAppearance(draftPlayer),
        ...(draftPlayer.customAppearance || {}),
        useCustomFace: true,
      },
    };

    const record: CustomPlayerRecord = {
      id: finalId,
      clubId: targetClub.id,
      archetypeId: selectedArchetype,
      createdAt: Date.now(),
      player: finalPlayer,
    };

    soundEngine.playWhistle(false);
    onSaveCustomPlayer(record, assignAsStarter);

    pushNotice(
      'success',
      editingRecordId
        ? `Pemain custom "${finalPlayer.name}" (#${finalPlayer.number}) berhasil diperbarui di ${targetClub.name}!`
        : `🎉 "${finalPlayer.name}" (${finalPlayer.position} · OVR ${finalPlayer.overall2015}) resmi bergabung ke ${targetClub.name}${assignAsStarter ? ' sebagai STARTER' : ''}!`
    );

    // Prepare a fresh blank draft immediately if they just created a new player
    if (!editingRecordId) {
      const nextNum = finalPlayer.number >= 99 ? 10 : finalPlayer.number + 1;
      const nextDraft = createDraftCustomPlayer(selectedArchetype, {
        name: '',
        nationality: finalPlayer.nationality,
        number: nextNum,
      });
      setDraftPlayer(nextDraft);
      setNumberInput(String(nextDraft.number));
      setAgeInput(String(nextDraft.age));
    }
  };

  return (
    <div
      data-testid="create-custom-player-view"
      className={
        isStandalone
          ? 'w-full h-[100dvh] overflow-y-auto overflow-x-hidden bg-[#060b16] text-slate-100 select-auto'
          : 'w-full h-full overflow-y-auto overflow-x-hidden bg-[#060C18] text-slate-100 select-auto'
      }
    >
      {isStandalone && onBackToTitle && (
        <header className="sticky top-0 z-30 h-14 bg-[#08101E]/95 backdrop-blur-md border-b border-white/[0.08] px-3 sm:px-6 flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="create-player-back-btn"
            onClick={() => {
              soundEngine.playUiClick();
              onBackToTitle();
            }}
            className="min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs sm:text-sm font-semibold text-white flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer shrink-0"
          >
            <span aria-hidden="true">←</span>
            <span className="sm:hidden">Menu</span>
            <span className="hidden sm:inline">Kembali ke Menu Utama</span>
          </button>
          <span className="text-[11px] font-mono text-emerald-400 hidden md:inline">
            {showOptional3D
              ? `Studio Buat Pemain Custom 3D (${customPlayers.length} Tersimpan)`
              : `Studio Buat Pemain Custom (${customPlayers.length} Tersimpan)`}
          </span>
          <button
            type="button"
            data-testid="header-quick-save-custom-player"
            onClick={handleSave}
            className="lg:hidden min-h-[38px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black tracking-wide transition-colors cursor-pointer shrink-0 shadow"
          >
            💾 {editingRecordId ? 'Simpan' : 'Buat Pemain'}
          </button>
        </header>
      )}
      <div
        className={`max-w-7xl mx-auto space-y-4 px-3 sm:px-6 py-4 ${
          isStandalone ? 'pb-16' : 'pb-24 md:pb-10'
        }`}
      >
        {/* TOP HEADER BAR */}
        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xl">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold tracking-wider uppercase">
                {showOptional3D
                  ? 'CREATE-A-PLAYER 3D STUDIO'
                  : 'CREATE-A-PLAYER 2D STUDIO'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-semibold">
                {customPlayers.length} Pemain Custom Tersimpan
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-black tracking-tight text-white">
              {editingRecordId
                ? `Ubah Pemain Custom: ${draftPlayer.name || 'Draft'}`
                : 'Buat Pemain Custom Baru (Dari Nol)'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              {showOptional3D
                ? 'Ciptakan pemain original Anda sendiri lengkap dengan wajah 3D, postur tubuh, tinggi & berat badan, sepatu, selebrasi, hingga atribut — otomatis tersimpan di Karier & Quick Match!'
                : 'Ciptakan pemain original Anda sendiri lengkap dengan wajah custom, postur tubuh, tinggi & berat badan, sepatu, selebrasi, hingga atribut — otomatis tersimpan di Karier & Quick Match!'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {editingRecordId && (
              <button
                type="button"
                data-testid="btn-new-blank-custom-player"
                onClick={handleStartBrandNew}
                className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer transition-colors"
              >
                + Buat Pemain Baru Lagi
              </button>
            )}
            {!isStandalone && onGoToSquad && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onGoToSquad();
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer transition-colors"
              >
                Lihat Skuad Klub →
              </button>
            )}
          </div>
        </div>

        {/* NOTIFICATION BANNER */}
        {notice && (
          <div
            data-testid="create-player-notice"
            className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold border flex items-center justify-between ${
              notice.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs opacity-75 hover:opacity-100 ml-3 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* MAIN SPLIT-SCREEN STUDIO — 3D Stage follows scroll smoothly on BOTH mobile & desktop */}
        {(() => {
          const identityAndQuickControls = (
            <div className="space-y-3">
              {/* LIVE 2D IDENTITY CARD */}
              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 flex items-center gap-3">
                <div className="shrink-0">
                  <PlayerPortrait
                    player={previewPlayer}
                    primaryColor={targetClub.primaryColor}
                    secondaryColor={targetClub.secondaryColor}
                    size="md"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black">
                      {draftPlayer.position}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      #{draftPlayer.number}
                    </span>
                    <CountryFlag country={draftPlayer.nationality} className="w-4 h-3" />
                    <span className="text-[11px] text-slate-400">
                      {draftPlayer.age} thn
                    </span>
                  </div>
                  <div className="text-sm sm:text-base font-display font-black text-white truncate mt-0.5">
                    {draftPlayer.name.trim() || 'Ketik Nama Pemain...'}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                    <ClubBadge club={targetClub} size="xs" />
                    <span className="truncate">{targetClub.name}</span>
                    <span>·</span>
                    <span className="text-emerald-300 font-semibold">
                      €{valuation.marketValueM}M
                    </span>
                  </div>
                </div>
                <div className="text-center px-2.5 py-1.5 rounded-xl bg-gradient-to-b from-amber-500/25 to-amber-600/10 border border-amber-400/40 shrink-0">
                  <div className="text-[9px] font-bold text-amber-300 uppercase">
                    OVR
                  </div>
                  <div
                    data-testid="custom-player-ovr-badge"
                    className="text-xl font-display font-black text-amber-300 leading-none"
                  >
                    {draftPlayer.overall2015}
                  </div>
                </div>
              </div>

              {/* QUICK HEIGHT & WEIGHT SLIDERS + BMI */}
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                    Postur Cepat &amp; BMI
                  </span>
                  <span className="text-[11px] font-bold text-emerald-300">
                    BMI {bmiInfo.bmi.toFixed(1)} · {bmiInfo.categoryLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">Tinggi Badan</span>
                      <span className="font-mono font-bold text-white">
                        {resolvedApp.heightCm} cm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={155}
                      max={206}
                      value={resolvedApp.heightCm}
                      data-testid="create-slider-height"
                      onChange={(e) =>
                        patchAppearance({ heightCm: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">Berat Badan</span>
                      <span className="font-mono font-bold text-white">
                        {resolvedApp.weightKg} kg
                      </span>
                    </div>
                    <input
                      type="range"
                      min={54}
                      max={108}
                      value={resolvedApp.weightKg}
                      data-testid="create-slider-weight"
                      onChange={(e) =>
                        patchAppearance({ weightKg: Number(e.target.value) })
                      }
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="btn-randomize-custom-player"
                    onClick={handleRandomizeLook}
                    className="flex-1 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer transition-colors"
                  >
                    🎲 Acak Wajah &amp; Postur
                  </button>
                  <button
                    type="button"
                    onClick={handleStartBrandNew}
                    className="py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    ↺ Reset Draft
                  </button>
                </div>
              </div>

              {/* PRIMARY SAVE / CREATE CTA */}
              <button
                type="button"
                data-testid="btn-submit-custom-player"
                onClick={handleSave}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-display font-black text-sm sm:text-base tracking-wide shadow-lg shadow-emerald-500/20 cursor-pointer transition-all"
              >
                {editingRecordId
                  ? `💾 SIMPAN PERUBAHAN KE ${targetClub.shortName}`
                  : `✨ BUAT & MASUKKAN KE ${targetClub.name.toUpperCase()}`}
              </button>
            </div>
          );

          const stickyPositionClass = pinPreview3D
            ? isStandalone
              ? 'sticky top-14 lg:top-16 z-20'
              : 'sticky top-0 lg:top-4 z-20'
            : '';

          return (
            <div className="relative flex flex-col lg:grid lg:grid-cols-12 gap-3 lg:gap-4 items-start">
              {/* STICKY PREVIEW STAGE (Default 2D Avatar & Kit Card; Optional 3D when enabled in Settings) */}
              <div className={`w-full lg:col-span-5 ${stickyPositionClass}`}>
                <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-2 sm:p-3 space-y-2.5 shadow-xl">
                  {showOptional3D ? (
                    <Player3DEditorPreview
                      player={previewPlayer}
                      club={targetClub}
                      isPinned={pinPreview3D}
                      onTogglePin={() => {
                        soundEngine.playUiClick(1.05);
                        setPinPreview3D((v) => !v);
                      }}
                      compactOnMobile={!isDesktopViewport}
                      suggestedCameraFocus={
                        activeTab === 'FACE' ? 'HEAD_CLOSEUP' : 'FULL_BODY'
                      }
                      liveBadgeText={`${draftPlayer.position} · OVR ${draftPlayer.overall2015}`}
                    />
                  ) : (
                    <div
                      data-testid="custom-player-2d-stage"
                      className="relative rounded-xl border border-slate-800 bg-gradient-to-b from-[#0C192E] via-[#091224] to-[#060C18] p-3 sm:p-4 overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-mono font-bold">
                            PRATINJAU 2D
                          </span>
                          <span className="text-[11px] font-mono font-bold text-slate-200">
                            {draftPlayer.position} · OVR {draftPlayer.overall2015}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick(1.05);
                            setPinPreview3D((v) => !v);
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer"
                        >
                          {pinPreview3D ? '📌 Tersemat' : '📌 Sematkan'}
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row lg:flex-col items-center gap-3.5 py-3">
                        <div className="relative flex items-center justify-center">
                          <div
                            className="absolute inset-0 rounded-full blur-xl opacity-30"
                            style={{ backgroundColor: targetClub.primaryColor }}
                          />
                          <PlayerPortrait
                            player={previewPlayer}
                            primaryColor={targetClub.primaryColor}
                            secondaryColor={targetClub.secondaryColor}
                            size="lg"
                          />
                        </div>

                        <div className="w-full space-y-2 text-center sm:text-left lg:text-center">
                          <div className="flex items-center justify-center sm:justify-start lg:justify-center gap-2">
                            <ClubBadge club={targetClub} size="xs" />
                            <span className="text-xs font-bold text-white truncate">
                              {targetClub.name}
                            </span>
                            <span className="text-xs font-mono text-emerald-300">
                              #{draftPlayer.number}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-center sm:justify-start lg:justify-center gap-1.5 text-[10px] font-mono">
                            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                              {resolvedApp.heightCm} cm · {resolvedApp.weightKg} kg
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                              Postur {resolvedApp.bodyBuild}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 flex items-center gap-1">
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-white/40 inline-block"
                                style={{ backgroundColor: resolvedApp.bootColor }}
                              />
                              Sepatu
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {isDesktopViewport && identityAndQuickControls}
                </div>
              </div>

              {/* RIGHT / SCROLLABLE COLUMN: MOBILE QUICK CARD + 5 CREATION TABS + SAVED LIST */}
              <div className="w-full lg:col-span-7 space-y-3">
                {!isDesktopViewport && (
                  <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-3 shadow-xl">
                    {identityAndQuickControls}
                  </div>
                )}

                <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
                  {/* TAB BAR */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 bg-slate-950/90 p-1.5 rounded-xl border border-slate-800">
              {(
                [
                  { id: 'IDENTITY', label: '🪪 Identitas' },
                  { id: 'FACE', label: showOptional3D ? '👤 Wajah 3D' : '👤 Wajah' },
                  { id: 'BODY', label: '💪 Postur' },
                  {
                    id: 'GEAR',
                    label: showOptional3D ? '👟 Sepatu & 3D' : '👟 Sepatu & Gaya',
                  },
                  { id: 'ATTRIBUTES', label: '⚡ Atribut' },
                ] as { id: StudioTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`create-tab-${tab.id.toLowerCase()}`}
                  onClick={() => {
                    soundEngine.playUiClick(1.04);
                    setActiveTab(tab.id);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-emerald-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB 1: IDENTITY, ARCHETYPE & TARGET CLUB */}
            {activeTab === 'IDENTITY' && (
              <div className="space-y-4">
                {/* ARCHETYPE PRESET SELECTOR */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    1. Pilih Tipe / Archetype Awal (Opsional)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {CUSTOM_PLAYER_ARCHETYPES.map((arch) => {
                      const active = selectedArchetype === arch.id;
                      return (
                        <button
                          key={arch.id}
                          type="button"
                          data-testid={`archetype-${arch.id}`}
                          onClick={() => handleApplyArchetype(arch.id)}
                          className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                            active
                              ? 'bg-emerald-500/15 border-emerald-400/60 text-white'
                              : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black">
                              {arch.label}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-bold text-emerald-300">
                              {arch.position}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {arch.tagline}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* NAME, NUMBER, AGE */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                      Nama Lengkap Pemain *
                    </label>
                    <input
                      type="text"
                      maxLength={28}
                      value={draftPlayer.name}
                      data-testid="input-custom-player-name"
                      onChange={(e) =>
                        setDraftPlayer((prev) => ({
                          ...prev,
                          name: e.target.value,
                        }))
                      }
                      placeholder="Contoh: Rizky Pratama / Arda Putra"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 focus:outline-none text-sm font-semibold text-white select-text"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                      No. Punggung
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      value={numberInput}
                      data-testid="input-custom-player-number"
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                        setNumberInput(raw);
                        if (raw !== '') {
                          const parsed = Math.max(1, Math.min(99, Number(raw)));
                          setDraftPlayer((prev) => ({ ...prev, number: parsed }));
                        }
                      }}
                      onBlur={() => {
                        const clamped = Math.max(
                          1,
                          Math.min(99, Number(numberInput) || draftPlayer.number || 9)
                        );
                        setNumberInput(String(clamped));
                        setDraftPlayer((prev) => ({ ...prev, number: clamped }));
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 focus:outline-none text-sm font-mono font-bold text-white select-text"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                      Usia (16–40)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      value={ageInput}
                      data-testid="input-custom-player-age"
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                        setAgeInput(raw);
                        if (raw !== '') {
                          const num = Number(raw);
                          if (num >= 16 && num <= 40) {
                            setDraftPlayer((prev) => ({ ...prev, age: num }));
                          }
                        }
                      }}
                      onBlur={() => {
                        const clamped = Math.max(
                          16,
                          Math.min(40, Number(ageInput) || draftPlayer.age || 18)
                        );
                        setAgeInput(String(clamped));
                        setDraftPlayer((prev) => ({ ...prev, age: clamped }));
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 focus:outline-none text-sm font-mono font-bold text-white select-text"
                    />
                  </div>
                </div>

                {/* POSITION CHIPS */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-300 uppercase">
                    Posisi Bermain
                  </label>
                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                    {POSITION_OPTIONS.map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        data-testid={`pos-btn-${pos}`}
                        onClick={() => handlePositionChange(pos)}
                        className={`py-2 rounded-lg text-xs font-black transition-all cursor-pointer border ${
                          draftPlayer.position === pos
                            ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                            : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>

                {/* NATIONALITY PICKER */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-slate-300 uppercase">
                      Kebangsaan / Negara
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-400">Kode FIFA:</span>
                      <input
                        type="text"
                        maxLength={3}
                        value={draftPlayer.nationality}
                        onChange={(e) =>
                          setDraftPlayer((prev) => ({
                            ...prev,
                            nationality: e.target.value.toUpperCase(),
                          }))
                        }
                        className="w-16 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono font-bold uppercase text-center text-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                    {NATIONALITY_PRESETS.map((nat) => (
                      <button
                        key={nat.code}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick(1.02);
                          setDraftPlayer((prev) => ({
                            ...prev,
                            nationality: nat.code,
                          }));
                        }}
                        className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                          draftPlayer.nationality === nat.code
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <CountryFlag country={nat.code} className="w-4 h-3" />
                        <span className="truncate">{nat.code}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* TARGET CLUB SELECTOR */}
                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
                      Klub Tujuan (80 Klub Eropa)
                    </label>
                    <input
                      type="text"
                      value={clubSearch}
                      onChange={(e) => setClubSearch(e.target.value)}
                      placeholder="Cari klub / liga..."
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:border-emerald-400 focus:outline-none w-44"
                    />
                  </div>
                  <select
                    value={targetClubId}
                    data-testid="select-custom-player-club"
                    onChange={(e) => setTargetClubId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm font-semibold text-white focus:border-emerald-400 focus:outline-none"
                  >
                    {filteredClubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({LEAGUE_META[c.leagueId]?.name || c.leagueId})
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={assignAsStarter}
                      data-testid="checkbox-assign-starter"
                      onChange={(e) => setAssignAsStarter(e.target.checked)}
                      className="w-4 h-4 accent-emerald-400 rounded cursor-pointer"
                    />
                    <span>
                      {showOptional3D ? (
                        <>
                          <strong>Langsung masukkan ke Starting XI (Starter)</strong> menggantikan pemain seposisi agar langsung tampil di pertandingan 3D!
                        </>
                      ) : (
                        <>
                          <strong>Langsung masukkan ke Starting XI (Starter)</strong> menggantikan pemain seposisi agar langsung tampil di pertandingan!
                        </>
                      )}
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* TAB 2: FACE, HAIR & HEAD MORPHS */}
            {activeTab === 'FACE' && (
              <div className="space-y-4">
                {/* SKIN TONE */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 uppercase">
                    Warna Kulit (7 Nada)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {SKIN_PALETTE.map((tone, idx) => (
                      <button
                        key={tone.base}
                        type="button"
                        onClick={() => patchAppearance({ skinToneIndex: idx })}
                        className={`w-9 h-9 rounded-full border-2 transition-transform cursor-pointer ${
                          resolvedApp.skinToneIndex === idx
                            ? 'border-emerald-400 scale-110 shadow-lg'
                            : 'border-slate-700 hover:scale-105'
                        }`}
                        style={{ backgroundColor: tone.base }}
                        title={tone.label}
                      />
                    ))}
                  </div>
                </div>

                {/* HAIR STYLE */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 uppercase">
                    {showOptional3D
                      ? 'Gaya Rambut 3D (11 Model)'
                      : 'Gaya Rambut (11 Model)'}
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {HAIR_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patchAppearance({ hairStyle: opt.id })}
                        className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                          resolvedApp.hairStyle === opt.id
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* HAIR COLOR */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 uppercase">
                    Warna Rambut
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(HAIR_COLORS) as PlayerHairColorTone[]).map(
                      (toneKey) => (
                        <button
                          key={toneKey}
                          type="button"
                          onClick={() =>
                            patchAppearance({ hairColorTone: toneKey })
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                            resolvedApp.hairColorTone === toneKey
                              ? 'bg-emerald-500/20 border-emerald-400 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/30"
                            style={{ backgroundColor: HAIR_COLORS[toneKey].color }}
                          />
                          <span>{HAIR_COLORS[toneKey].label}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* FACIAL HAIR & EYE COLOR */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-300 uppercase">
                      Janggut &amp; Kumis
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {FACIAL_HAIR_OPTIONS.map((fh) => (
                        <button
                          key={fh.id}
                          type="button"
                          onClick={() => patchAppearance({ facialHair: fh.id })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            resolvedApp.facialHair === fh.id
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                              : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                        >
                          {fh.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-300 uppercase">
                      Warna Mata &amp; Ketebalan Alis
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {EYE_COLOR_PRESETS.map((eye) => (
                        <button
                          key={eye.hex}
                          type="button"
                          onClick={() => patchAppearance({ eyeColor: eye.hex })}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                            resolvedApp.eyeColor === eye.hex
                              ? 'border-emerald-400 scale-110'
                              : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: eye.hex }}
                          title={eye.label}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {([1, 2, 3] as (1 | 2 | 3)[]).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => patchAppearance({ eyebrowWeight: w })}
                          className={`py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            resolvedApp.eyebrowWeight === w
                              ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          Alis {w === 1 ? 'Tipis' : w === 2 ? 'Sedang' : 'Tebal'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* FACIAL MORPH SLIDERS */}
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2.5">
                  <div className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
                    {showOptional3D
                      ? 'Sculpting Struktur Wajah 3D'
                      : 'Sculpting Struktur Wajah'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        label: 'Lebar Rahang',
                        val: resolvedApp.jawWidth,
                        min: 0.85,
                        max: 1.18,
                        step: 0.01,
                        onChange: (v: number) => patchAppearance({ jawWidth: v }),
                      },
                      {
                        label: 'Tulang Pipi',
                        val: resolvedApp.cheekboneWidth,
                        min: 0.85,
                        max: 1.18,
                        step: 0.01,
                        onChange: (v: number) =>
                          patchAppearance({ cheekboneWidth: v }),
                      },
                      {
                        label: 'Panjang Dagu',
                        val: resolvedApp.chinLength,
                        min: -0.5,
                        max: 0.5,
                        step: 0.02,
                        onChange: (v: number) =>
                          patchAppearance({ chinLength: v }),
                      },
                      {
                        label: 'Ukuran Hidung',
                        val: resolvedApp.noseSize,
                        min: 0.85,
                        max: 1.18,
                        step: 0.01,
                        onChange: (v: number) => patchAppearance({ noseSize: v }),
                      },
                      {
                        label: 'Ukuran Mata',
                        val: resolvedApp.eyeSize,
                        min: 0.85,
                        max: 1.18,
                        step: 0.01,
                        onChange: (v: number) => patchAppearance({ eyeSize: v }),
                      },
                      {
                        label: 'Sudut Alis (Serius ↔ Santai)',
                        val: resolvedApp.browAngle,
                        min: -1,
                        max: 1,
                        step: 0.05,
                        onChange: (v: number) => patchAppearance({ browAngle: v }),
                      },
                      {
                        label: 'Ekspresi Mulut (Tegas ↔ Senyum)',
                        val: resolvedApp.mouthExpression,
                        min: -0.5,
                        max: 1,
                        step: 0.05,
                        onChange: (v: number) =>
                          patchAppearance({ mouthExpression: v }),
                      },
                    ].map((item) => (
                      <div key={item.label}>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-slate-400">{item.label}</span>
                          <span className="font-mono font-bold text-slate-200">
                            {item.val.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={item.min}
                          max={item.max}
                          step={item.step}
                          value={item.val}
                          onChange={(e) => item.onChange(Number(e.target.value))}
                          className="w-full accent-emerald-400 cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: BODY PROPORTIONS & FOOTEDNESS */}
            {activeTab === 'BODY' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 uppercase">
                    Tipe Postur Tubuh (Body Build)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {BODY_BUILD_OPTIONS.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() =>
                          patchAppearance({
                            bodyBuild: b.id as PlayerBodyBuild,
                            shoulderWidth: b.shoulderWidth,
                            chestMass: b.chestMass,
                            waistWidth: b.waistWidth,
                            legMuscle: b.legMuscle,
                          })
                        }
                        className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                          resolvedApp.bodyBuild === b.id
                            ? 'bg-emerald-500/20 border-emerald-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div className="text-xs font-black">{b.label}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {b.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* MUSCLE SLIDERS */}
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {[
                    {
                      label: 'Lebar Bahu',
                      val: resolvedApp.shoulderWidth,
                      min: 0.85,
                      max: 1.2,
                      onChange: (v: number) =>
                        patchAppearance({ shoulderWidth: v }),
                    },
                    {
                      label: 'Massa Dada',
                      val: resolvedApp.chestMass,
                      min: 0.85,
                      max: 1.22,
                      onChange: (v: number) => patchAppearance({ chestMass: v }),
                    },
                    {
                      label: 'Lebar Pinggang',
                      val: resolvedApp.waistWidth,
                      min: 0.85,
                      max: 1.18,
                      onChange: (v: number) => patchAppearance({ waistWidth: v }),
                    },
                    {
                      label: 'Otot Paha & Betis',
                      val: resolvedApp.legMuscle,
                      min: 0.85,
                      max: 1.2,
                      onChange: (v: number) => patchAppearance({ legMuscle: v }),
                    },
                  ].map((m) => (
                    <div key={m.label}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300 font-semibold">
                          {m.label}
                        </span>
                        <span className="font-mono font-bold text-emerald-300">
                          {Math.round(m.val * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={m.min}
                        max={m.max}
                        step={0.01}
                        value={m.val}
                        onChange={(e) => m.onChange(Number(e.target.value))}
                        className="w-full accent-emerald-400 cursor-pointer"
                      />
                    </div>
                  ))}
                </div>

                {/* FOOTEDNESS, WEAK FOOT, SKILL MOVES */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="text-[11px] font-bold text-slate-300 uppercase">
                      Kaki Dominan
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'RIGHT', label: 'Kanan' },
                          { id: 'LEFT', label: 'Kiri' },
                          { id: 'BOTH', label: '2 Kaki' },
                        ] as { id: PlayerPreferredFoot; label: string }[]
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => patchAppearance({ preferredFoot: f.id })}
                          className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            resolvedApp.preferredFoot === f.id
                              ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="flex justify-between text-[11px] font-bold text-slate-300 uppercase">
                      <span>Weak Foot</span>
                      <span className="text-amber-300">
                        {'★'.repeat(resolvedApp.weakFootStars)}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => patchAppearance({ weakFootStars: star })}
                          className={`py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                            resolvedApp.weakFootStars === star
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-slate-900 text-slate-400 border-slate-700'
                          }`}
                        >
                          {star}★
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="flex justify-between text-[11px] font-bold text-slate-300 uppercase">
                      <span>Skill Moves</span>
                      <span className="text-sky-300">
                        {'★'.repeat(resolvedApp.skillMovesStars)}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => patchAppearance({ skillMovesStars: star })}
                          className={`py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                            resolvedApp.skillMovesStars === star
                              ? 'bg-sky-400 text-slate-950 border-sky-300'
                              : 'bg-slate-900 text-slate-400 border-slate-700'
                          }`}
                        >
                          {star}★
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: BOOTS, ACCESSORIES & 3D GOAL CELEBRATION */}
            {activeTab === 'GEAR' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 uppercase">
                    {showOptional3D
                      ? 'Warna Sepatu 3D (8 Koleksi)'
                      : 'Warna Sepatu (8 Koleksi)'}
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {BOOT_COLOR_PRESETS.map((boot) => (
                      <button
                        key={boot.hex}
                        type="button"
                        onClick={() => patchAppearance({ bootColor: boot.hex })}
                        className={`p-2 rounded-xl border flex items-center gap-2 text-xs font-bold cursor-pointer ${
                          resolvedApp.bootColor === boot.hex
                            ? 'bg-emerald-500/20 border-emerald-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: boot.hex }}
                        />
                        <span className="truncate">{boot.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 uppercase">
                    {showOptional3D
                      ? 'Selebrasi Gol 3D Andalan (10 Gaya)'
                      : 'Selebrasi Gol Andalan (10 Gaya)'}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {CELEBRATION_OPTIONS.map((cel) => (
                      <button
                        key={cel.id}
                        type="button"
                        onClick={() =>
                          patchAppearance({ goalCelebration: cel.id })
                        }
                        className={`py-2 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          resolvedApp.goalCelebration === cel.id
                            ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {cel.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* ACCESSORIES */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="text-[11px] font-bold text-slate-300 uppercase">
                      Lengan Jersey
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'SHORT', label: 'Pendek' },
                          { id: 'LONG', label: 'Panjang' },
                        ] as { id: PlayerSleeveLength; label: string }[]
                      ).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => patchAppearance({ sleeveLength: s.id })}
                          className={`py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                            resolvedApp.sleeveLength === s.id
                              ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="text-[11px] font-bold text-slate-300 uppercase">
                      Tinggi Kaos Kaki
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'LOW', label: 'Rendah' },
                          { id: 'STANDARD', label: 'Normal' },
                          { id: 'HIGH', label: 'Tinggi' },
                        ] as { id: PlayerSockHeight; label: string }[]
                      ).map((sk) => (
                        <button
                          key={sk.id}
                          type="button"
                          onClick={() => patchAppearance({ sockHeight: sk.id })}
                          className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            resolvedApp.sockHeight === sk.id
                              ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          {sk.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="text-[11px] font-bold text-slate-300 uppercase">
                      Wrist Tape
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'NONE', label: 'Tidak' },
                          { id: 'LEFT', label: 'Kiri' },
                          { id: 'RIGHT', label: 'Kanan' },
                          { id: 'BOTH', label: 'Keduanya' },
                        ] as { id: PlayerWristTape; label: string }[]
                      ).map((wt) => (
                        <button
                          key={wt.id}
                          type="button"
                          onClick={() => patchAppearance({ wristTape: wt.id })}
                          className={`py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            resolvedApp.wristTape === wt.id
                              ? 'bg-sky-400 text-slate-950 border-sky-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          {wt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    {
                      label: '🎀 Headband',
                      checked: Boolean(resolvedApp.headband),
                      onToggle: () =>
                        patchAppearance({ headband: !resolvedApp.headband }),
                    },
                    {
                      label: '🧤 Sarung Tangan',
                      checked: Boolean(resolvedApp.gloves),
                      onToggle: () =>
                        patchAppearance({ gloves: !resolvedApp.gloves }),
                    },
                    {
                      label: '👕 Baju Dimasukkan',
                      checked: Boolean(resolvedApp.shirtTucked),
                      onToggle: () =>
                        patchAppearance({ shirtTucked: !resolvedApp.shirtTucked }),
                    },
                  ].map((toggle) => (
                    <button
                      key={toggle.label}
                      type="button"
                      onClick={toggle.onToggle}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                        toggle.checked
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {toggle.label}: {toggle.checked ? 'ON' : 'OFF'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 5: ATTRIBUTES & TRAITS */}
            {activeTab === 'ATTRIBUTES' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/75 border border-slate-800 rounded-xl p-3">
                  <div>
                    <div className="text-xs font-bold text-slate-300">
                      Preset Level Kekuatan Cepat
                    </div>
                    <div className="text-[11px] text-slate-400">
                      OVR otomatis dihitung dari 9 atribut di bawah sesuai posisi ({draftPlayer.position})
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Prospek 76', ovr: 76 },
                      { label: 'Starter 84', ovr: 84 },
                      { label: 'Bintang 90', ovr: 90 },
                      { label: 'Legenda 96', ovr: 96 },
                    ].map((tier) => (
                      <button
                        key={tier.ovr}
                        type="button"
                        onClick={() => handleApplyOvrTier(tier.ovr)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer transition-colors"
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ABILITY_FIELDS.map((field) => {
                    const val = draftPlayer.abilities[field.key];
                    const colorClass =
                      val >= 88
                        ? 'text-emerald-300'
                        : val >= 78
                          ? 'text-sky-300'
                          : val >= 65
                            ? 'text-amber-300'
                            : 'text-slate-400';
                    return (
                      <div
                        key={field.key}
                        className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5"
                      >
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-300 font-semibold">
                            {field.label}
                          </span>
                          <span className={`font-mono font-black ${colorClass}`}>
                            {val}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={40}
                          max={99}
                          value={val}
                          onChange={(e) =>
                            handleAbilityChange(
                              field.key,
                              Number(e.target.value)
                            )
                          }
                          className="w-full accent-emerald-400 cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* TRAITS */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-300 uppercase">
                      Trait Spesial Pemain (Pilih maks. 4)
                    </label>
                    <span className="text-[11px] font-mono text-emerald-300">
                      {draftPlayer.traits.length}/4 dipilih
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CUSTOM_TRAIT_CATALOG.map((trait) => {
                      const selected = draftPlayer.traits.includes(trait);
                      return (
                        <button
                          key={trait}
                          type="button"
                          onClick={() => handleToggleTrait(trait)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-all ${
                            selected
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {selected ? '✓ ' : '+ '}
                          {trait}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
                </div>

                {/* MY CREATED CUSTOM PLAYERS LIST (inside right scrollable column so desktop sticky 3D stage never gets pushed off-screen!) */}
                <div
                  data-testid="my-custom-players-list"
                  className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm sm:text-base font-display font-black text-white">
                        ⭐ Daftar Pemain Custom Buatan Saya ({customPlayers.length})
                      </h2>
                      <p className="text-xs text-slate-400">
                        Semua pemain yang Anda buat di sini tersimpan permanen di browser dan otomatis muncul di Karier &amp; Quick Match.
                      </p>
                    </div>
                  </div>

                  {customPlayers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center text-xs sm:text-sm text-slate-400">
                      {showOptional3D ? (
                        <>
                          Belum ada pemain custom yang dibuat. Ketik nama pemain di atas, atur wajah &amp; postur 3D-nya, lalu klik <strong className="text-emerald-300">✨ BUAT &amp; MASUKKAN KE KLUB</strong>!
                        </>
                      ) : (
                        <>
                          Belum ada pemain custom yang dibuat. Ketik nama pemain di atas, atur wajah &amp; posturnya, lalu klik <strong className="text-emerald-300">✨ BUAT &amp; MASUKKAN KE KLUB</strong>!
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {customPlayers.map((rec) => {
                        const club = clubs.find((c) => c.id === rec.clubId) || clubs[0];
                        const app = resolvePlayerAppearance(rec.player);
                        return (
                          <div
                            key={rec.id}
                            data-testid={`custom-player-card-${rec.id}`}
                            className="bg-slate-950/85 border border-slate-800 hover:border-emerald-500/40 rounded-xl p-3 flex items-center gap-3 transition-colors"
                          >
                            <PlayerPortrait
                              player={rec.player}
                              primaryColor={club.primaryColor}
                              secondaryColor={club.secondaryColor}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                                  {rec.player.position}
                                </span>
                                <span className="text-xs font-black text-amber-300">
                                  OVR {rec.player.overall2015}
                                </span>
                                <CountryFlag country={rec.player.nationality} className="w-4 h-3" />
                              </div>
                              <div className="text-sm font-bold text-white truncate">
                                #{rec.player.number} {rec.player.name}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                                <ClubBadge club={club} size="xs" />
                                <span>{club.shortName}</span>
                                <span>·</span>
                                <span>
                                  {app.heightCm}cm / {app.weightKg}kg
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-col gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleLoadOwnCustomPlayer(rec)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-sky-500/30 border border-slate-700 text-[11px] font-bold text-sky-200 cursor-pointer"
                              >
                                Ubah
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playUiClick(0.85);
                                  if (editingRecordId === rec.id) {
                                    handleStartBrandNew();
                                  }
                                  onDeleteCustomPlayer(rec.player.id);
                                  pushNotice(
                                    'success',
                                    `Pemain custom "${rec.player.name}" dihapus dari daftar.`
                                  );
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-rose-500/30 border border-rose-500/30 text-[11px] font-bold text-rose-300 cursor-pointer"
                              >
                                Hapus
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
