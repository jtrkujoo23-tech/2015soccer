import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGooglePopup, signOutFirebase } from './firebase';
import { CompetitionsView } from './components/CompetitionsView';
import { CreateCustomPlayerView } from './components/CreateCustomPlayerView';
import { DomesticCupView } from './components/DomesticCupView';
import {
  ClubBadge,
  CountryFlag,
  GlobalTeamProfileModal,
  LeagueLogo,
} from './components/EmblemsAndCards';
import { MatchPitch2D } from './components/MatchPitch2D';
import { MatchReplayModal } from './components/MatchReplayModal';
import { NewsCenterModal } from './components/NewsCenterModal';
import { PWAInstallButton } from './components/PWAInstallBanner';
import { QuickMatchMultiplayerView } from './components/QuickMatchMultiplayerView';
import { SaveLoadHubModal } from './components/SaveLoadHubModal';
import { SettingsView } from './components/SettingsView';
import { SquadAbilitiesView } from './components/SquadAbilitiesView';
import { TacticsBoardView } from './components/TacticsBoardView';
import { TitleStadium3D } from './components/TitleStadium3D';
import { TransferAndTrainingView } from './components/TransferAndTrainingView';

const SportsTvStudio3D = lazy(() =>
  import('./components/SportsTvStudio3D').then((m) => ({
    default: m.SportsTvStudio3D,
  }))
);
import {
  AllTimeRecordsAndBallonDorView,
  AutoDrawNotificationModal,
  SeasonEndBallonDorModal,
  WorldCupView,
} from './components/WorldCupAndRecordsView';
import { soundEngine } from './game/audio';
import {
  CustomPlayerRecord,
  deleteCustomPlayerRecord,
  loadSavedCustomPlayers,
  mergeCustomPlayersIntoClubs,
  removeCustomPlayerFromClubs,
  saveCustomPlayersList,
  upsertCustomPlayerRecord,
} from './game/customPlayers';
import { createInitialClubs2015, LEAGUE_META } from './game/data2015';
import {
  createInitialDomesticCups,
  cupMatchToFixture,
  DomesticCupCompetition,
  findUserActiveDomesticCupMatch,
  getDomesticCupRoundWeekMilestone,
  resolveLiveDomesticCupMatchWithClubs,
  syncDomesticCupsAndClubsWithSeasonWeek,
} from './game/domesticCups';
import {
  applySlotDrop,
  applySmartFormationSwitch,
  autoFillVacantFormationSlots,
  detectFormationShapeFromLineup,
  getClubLineupMap,
  syncPlayersWithLineup,
} from './game/formations';
import { extractRoomCodeFromInput } from './game/quickMatch';
import {
  IntlTournamentType,
  nationalTeamToClub,
} from './game/nationalTeamsEngine';
import {
  archiveCompletedSeason,
  AutoDrawNotification,
  buildUclGroupDrawNotification,
  buildUclKnockoutDrawNotification,
  CareerHistoryArchive,
  createInitialCareerArchive,
  createInitialWorldCup,
  formatSeasonLabel,
  getCareerWeekRealCalendarLabel,
  INTL_TOURNAMENT_BRAND_REGISTRY,
  simulateNextWorldCupStage,
  WorldCupState,
} from './game/recordsAndWorldCup';
import {
  calculateStandings,
  calculateTeamStrength,
  ensureUclKnockoutFixtures,
  generateSeasonSchedule,
  getDisplayShortName,
  performUclGroupDraw,
  performUclKnockoutDraw,
  rebuildUclGroupFixtures,
  resetClubsForFreshSeason,
  runNpcTransferWindowActivity,
  simulateMatchFixture,
} from './game/rules';
import {
  ALL_SAVE_SLOTS,
  CareerSavePayload,
  CareerSaveState,
  deleteCareerSlot,
  getDefaultSlotLabel,
  listCareerSaveSlots,
  ManualSaveSlotId,
  saveCareerToSlot,
  SaveSlotId,
} from './game/careerStorage';
import { applyEndOfSeasonClubBudgets } from './game/transferMarket';
import {
  Club,
  Fixture,
  FmSlotId,
  GameSettings,
  GameShellState,
  LeagueId,
  LiveMatchOverridePayload,
  ManagerTab,
  Player,
  SeasonCalendarWeek,
  TeamTactics,
  TransferLogEntry,
} from './game/types';

import { saveMatch3DPreferences } from './game/match3dEngine';

const STORAGE_KEY_SETTINGS = 'europa_tactica_2015_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 75,
  muted: false,
  backgroundMusic: true,
  crowdAmbience: true,
  voiceCommentary: true,
  defaultSimSpeed: 1,
  matchDurationPace: 'STANDARD',
  showTacticalMeshLines: true,
  showPlayerNamesOnPitch: true,
  showPassVectorLines: true,
  autoShowWeekToast: true,
  difficulty: 'REALISTIC_2015',
  displayModeVersion: 2,
  enableOptional3D: false,
  enableTitle3DBackground: false,
  fmDirectorMode: 'FULL_2D',
  preferred3DCamera: '3D_BROADCAST',
  stadiumArch3D: 'ROYAL_CATHEDRAL',
  turfPattern3D: 'CLASSIC_STRIPES',
  lightingMode3D: 'NIGHT_FLOODLIGHTS',
  autoGoalReplay3D: true,
};

function normalizeDisplaySettings(
  raw?: Partial<GameSettings> | null
): GameSettings {
  const merged: GameSettings = {
    ...DEFAULT_SETTINGS,
    ...(raw || {}),
  };
  const isLegacyDisplayMode = (raw?.displayModeVersion ?? 1) < 2;
  if (isLegacyDisplayMode || raw?.enableOptional3D !== true) {
    merged.enableOptional3D = false;
    merged.enableTitle3DBackground = false;
    merged.fmDirectorMode = 'FULL_2D';
  }
  merged.displayModeVersion = 2;
  return merged;
}

export default function App() {
  const isAutostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const initialRoomCode = useMemo(() => {
    if (typeof window === 'undefined') return undefined;
    const raw = new URLSearchParams(window.location.search).get('room');
    const clean = extractRoomCodeFromInput(raw || '');
    return clean.length >= 4 ? clean : undefined;
  }, []);

  const hasSavedQuickMatchRoom = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = window.sessionStorage.getItem('et2015_qm_active_room');
      return Boolean(saved && saved.trim().length >= 4);
    } catch {
      return false;
    }
  }, []);

  const [shellState, setShellState] = useState<GameShellState>(
    isAutostart
      ? 'playing'
      : initialRoomCode || hasSavedQuickMatchRoom
        ? 'quick_match'
        : 'title'
  );
  const [activeTab, setActiveTab] = useState<ManagerTab>('PITCH_MATCH');
  const [quickLeagueId, setQuickLeagueId] = useState<LeagueId | undefined>(
    undefined
  );

  const [settings, setSettings] = useState<GameSettings>(() => {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        const normalized = normalizeDisplaySettings(parsed);
        if ((parsed?.displayModeVersion ?? 1) < 2) {
          saveMatch3DPreferences({
            enableOptional3D: false,
            fmDirectorMode: 'FULL_2D',
          });
        }
        return normalized;
      }
    } catch {
      // ignore storage read errors
    }
    return DEFAULT_SETTINGS;
  });

  const [customPlayers, setCustomPlayers] = useState<CustomPlayerRecord[]>(() =>
    loadSavedCustomPlayers()
  );

  const [clubs, setClubs] = useState<Club[]>(() => {
    const initial = mergeCustomPlayersIntoClubs(
      createInitialClubs2015(),
      loadSavedCustomPlayers()
    );
    return performUclGroupDraw(initial, 20140828).updatedClubs;
  });
  const [userClubId, setUserClubId] = useState<string>('barcelona');

  const initialSchedule = useMemo(() => {
    const c = performUclGroupDraw(createInitialClubs2015(), 20140828)
      .updatedClubs;
    return generateSeasonSchedule(c);
  }, []);

  const [calendar, setCalendar] = useState<SeasonCalendarWeek[]>(
    initialSchedule.calendar
  );
  const [fixtures, setFixtures] = useState<Fixture[]>(
    initialSchedule.fixtures
  );
  const [currentWeekIdx, setCurrentWeekIdx] = useState<number>(0);
  const [weekSummaryBanner, setWeekSummaryBanner] = useState<string | null>(
    'Undian Fase Grup Liga Champions 2014/15 telah dirilis.'
  );
  const [showInboxModal, setShowInboxModal] = useState<boolean>(false);
  const [lastReadInboxWeek, setLastReadInboxWeek] = useState<number | null>(
    null
  );
  const [showMobileMoreSheet, setShowMobileMoreSheet] = useState<boolean>(false);
  const [careerArchive, setCareerArchive] = useState<CareerHistoryArchive>(() =>
    createInitialCareerArchive()
  );
  const [worldCup, setWorldCup] = useState<WorldCupState>(() =>
    createInitialWorldCup(createInitialClubs2015(), 20140713, 'idn')
  );
  const [domesticCups, setDomesticCups] = useState<DomesticCupCompetition[]>(
    () => createInitialDomesticCups(createInitialClubs2015(), 20140915)
  );
  const [autoDrawModal, setAutoDrawModal] =
    useState<AutoDrawNotification | null>(null);
  const [saveSlots, setSaveSlots] = useState<
    Record<SaveSlotId, CareerSavePayload | null>
  >(() => listCareerSaveSlots());
  const [showSaveLoadModal, setShowSaveLoadModal] = useState<boolean>(false);
  const [tvEpisodeMemory, setTvEpisodeMemory] = useState<string | undefined>(
    undefined
  );
  const [transferLog, setTransferLog] = useState<TransferLogEntry[]>([]);
  const [shortlistPlayerIds, setShortlistPlayerIds] = useState<string[]>([]);
  const [lastTrainedWeek, setLastTrainedWeek] = useState<number | null>(null);
  const [hasDirtyCareerProgress, setHasDirtyCareerProgress] = useState<boolean>(
    isAutostart
  );
  const [hasCustomDatabaseEdits, setHasCustomDatabaseEdits] =
    useState<boolean>(false);
  const [confirmStartFreshCareer, setConfirmStartFreshCareer] =
    useState<boolean>(false);
  const [confirmPauseReset, setConfirmPauseReset] = useState<boolean>(false);
  const [showClubBrowserModal, setShowClubBrowserModal] =
    useState<boolean>(false);
  const [clubBrowserLeague, setClubBrowserLeague] = useState<
    LeagueId | 'ALL'
  >('LA_LIGA');
  const [clubBrowserSearch, setClubBrowserSearch] = useState<string>('');
  const [titleCloudUser, setTitleCloudUser] = useState<User | null>(null);
  const [titleAuthBusy, setTitleAuthBusy] = useState<boolean>(false);
  const [titleAuthError, setTitleAuthError] = useState<string | null>(null);
  const hasActiveCareerSessionRef = useRef<boolean>(isAutostart);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setTitleCloudUser(user);
    });
    return () => unsub();
  }, []);

  const handleTitleGoogleSignIn = useCallback(async () => {
    if (titleAuthBusy) return;
    soundEngine.playUiClick();
    setTitleAuthBusy(true);
    setTitleAuthError(null);
    try {
      const user = await signInWithGooglePopup();
      setTitleCloudUser(user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      if (
        msg.includes('popup-closed-by-user') ||
        msg.includes('cancelled-popup-request')
      ) {
        setTitleAuthError('Login Google dibatalkan sebelum selesai.');
      } else if (msg.includes('popup-blocked')) {
        setTitleAuthError(
          'Pop-up login Google diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.'
        );
      } else if (msg.includes('unauthorized-domain')) {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
        setTitleAuthError(
          `Domain (${host}) belum diizinkan pada Firebase Auth Authorized Domains.`
        );
      } else {
        setTitleAuthError(
          'Gagal masuk dengan Google. Pastikan pop-up diizinkan lalu coba lagi.'
        );
      }
    } finally {
      setTitleAuthBusy(false);
    }
  }, [titleAuthBusy]);

  const handleTitleGoogleSignOut = useCallback(async () => {
    if (titleAuthBusy) return;
    soundEngine.playUiClick();
    setTitleAuthBusy(true);
    setTitleAuthError(null);
    try {
      await signOutFirebase();
      setTitleCloudUser(null);
    } finally {
      setTitleAuthBusy(false);
    }
  }, [titleAuthBusy]);

  // Sync game state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = shellState;
  }, [shellState]);

  // Keep sound engine in sync with settings
  useEffect(() => {
    soundEngine.setMuted(settings.muted);
    soundEngine.setVolume(settings.masterVolume);
    soundEngine.setMusicEnabled(settings.backgroundMusic !== false);
    soundEngine.setCrowdEnabled(settings.crowdAmbience !== false);
    soundEngine.setVoiceCommentaryEnabled(settings.voiceCommentary !== false);
  }, [
    settings.muted,
    settings.masterVolume,
    settings.backgroundMusic,
    settings.crowdAmbience,
    settings.voiceCommentary,
  ]);

  // Unlock browser AudioContext smoothly on first user interaction
  useEffect(() => {
    const unlock = () => soundEngine.unlockAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next: GameSettings = {
        ...prev,
        ...patch,
        displayModeVersion: 2,
      };
      if (
        patch.fmDirectorMode === 'AUTO_KEY_3D' ||
        patch.fmDirectorMode === 'AUTO_EXTENDED_3D' ||
        patch.fmDirectorMode === 'FULL_3D'
      ) {
        next.enableOptional3D = true;
      } else if (patch.fmDirectorMode === 'FULL_2D') {
        next.enableOptional3D = false;
      } else if (patch.enableOptional3D === false) {
        next.fmDirectorMode = 'FULL_2D';
      } else if (
        patch.enableOptional3D === true &&
        (!next.fmDirectorMode || next.fmDirectorMode === 'FULL_2D')
      ) {
        next.fmDirectorMode = 'AUTO_KEY_3D';
      }

      if (typeof patch.muted === 'boolean') {
        soundEngine.setMuted(patch.muted);
      }
      if (typeof patch.masterVolume === 'number') {
        soundEngine.setVolume(patch.masterVolume);
      }
      if (typeof patch.backgroundMusic === 'boolean') {
        soundEngine.setMusicEnabled(patch.backgroundMusic);
      }
      if (typeof patch.crowdAmbience === 'boolean') {
        soundEngine.setCrowdEnabled(patch.crowdAmbience);
      }
      if (typeof patch.voiceCommentary === 'boolean') {
        soundEngine.setVoiceCommentaryEnabled(patch.voiceCommentary);
      }
      if (
        typeof patch.enableOptional3D === 'boolean' ||
        patch.fmDirectorMode ||
        patch.preferred3DCamera ||
        patch.stadiumArch3D ||
        patch.turfPattern3D ||
        patch.lightingMode3D ||
        typeof patch.autoGoalReplay3D === 'boolean'
      ) {
        saveMatch3DPreferences({
          ...(typeof next.enableOptional3D === 'boolean'
            ? { enableOptional3D: next.enableOptional3D }
            : {}),
          ...(next.fmDirectorMode
            ? { fmDirectorMode: next.fmDirectorMode }
            : {}),
          ...(patch.preferred3DCamera
            ? { preferred3DCamera: patch.preferred3DCamera }
            : {}),
          ...(patch.stadiumArch3D ? { stadiumArch: patch.stadiumArch3D } : {}),
          ...(patch.turfPattern3D ? { turfPattern: patch.turfPattern3D } : {}),
          ...(patch.lightingMode3D
            ? { lightingMode: patch.lightingMode3D }
            : {}),
          ...(typeof patch.autoGoalReplay3D === 'boolean'
            ? { autoGoalReplay: patch.autoGoalReplay3D }
            : {}),
        });
      }
      return next;
    });
  }, []);

  const buildCareerSnapshot = useCallback(
    (overrides?: Partial<CareerSaveState>): CareerSaveState => ({
      userClubId,
      clubs,
      calendar,
      fixtures,
      currentWeekIdx,
      domesticCups,
      worldCup,
      careerArchive,
      weekSummaryBanner,
      lastReadInboxWeek,
      settings,
      transferLog,
      shortlistPlayerIds,
      lastTrainedWeek,
      ...overrides,
    }),
    [
      userClubId,
      clubs,
      calendar,
      fixtures,
      currentWeekIdx,
      domesticCups,
      worldCup,
      careerArchive,
      weekSummaryBanner,
      lastReadInboxWeek,
      settings,
      transferLog,
      shortlistPlayerIds,
      lastTrainedWeek,
    ]
  );

  const handleSaveCareerToSlot = useCallback(
    (
      slotId: SaveSlotId,
      customLabel?: string,
      overrides?: Partial<CareerSaveState>
    ): { ok: boolean; message: string } => {
      const snap = buildCareerSnapshot(overrides);
      const res = saveCareerToSlot(slotId, snap, { label: customLabel });
      if (res.ok) {
        setSaveSlots(listCareerSaveSlots());
        return {
          ok: true,
          message: `✓ Karier berhasil disimpan ke ${res.data.metadata.label} (${res.data.metadata.clubName} · Pkn ${res.data.metadata.weekNumber}/${res.data.metadata.totalWeeks}).`,
        };
      }
      return { ok: false, message: res.error };
    },
    [buildCareerSnapshot]
  );

  const handleLoadCareerPayload = useCallback(
    (payload: CareerSavePayload) => {
      const cs = payload.careerState;
      setClubs(cs.clubs);
      setUserClubId(cs.userClubId);
      setCalendar(cs.calendar);
      setFixtures(cs.fixtures);
      setCurrentWeekIdx(cs.currentWeekIdx);
      setDomesticCups(cs.domesticCups);
      setWorldCup(cs.worldCup);
      setCareerArchive(cs.careerArchive);
      setLastReadInboxWeek(cs.lastReadInboxWeek);
      const normalizedLoadedSettings = normalizeDisplaySettings(cs.settings);
      setSettings(normalizedLoadedSettings);
      setTransferLog(Array.isArray(cs.transferLog) ? cs.transferLog : []);
      setShortlistPlayerIds(
        Array.isArray(cs.shortlistPlayerIds) ? cs.shortlistPlayerIds : []
      );
      setLastTrainedWeek(
        typeof cs.lastTrainedWeek === 'number' ? cs.lastTrainedWeek : null
      );
      try {
        window.localStorage.setItem(
          STORAGE_KEY_SETTINGS,
          JSON.stringify(normalizedLoadedSettings)
        );
      } catch {
        // ignore storage quota errors
      }
      saveMatch3DPreferences({
        enableOptional3D: Boolean(normalizedLoadedSettings.enableOptional3D),
        fmDirectorMode: normalizedLoadedSettings.enableOptional3D
          ? normalizedLoadedSettings.fmDirectorMode || 'AUTO_KEY_3D'
          : 'FULL_2D',
      });
      setAutoDrawModal(null);
      setShowSaveLoadModal(false);
      setConfirmStartFreshCareer(false);
      setConfirmPauseReset(false);
      hasActiveCareerSessionRef.current = true;
      setHasDirtyCareerProgress(true);
      setWeekSummaryBanner(
        `✓ Karier dimuat: ${payload.metadata.clubName} (Musim ${payload.metadata.seasonLabel} · Pekan ${payload.metadata.weekNumber}/${payload.metadata.totalWeeks})`
      );
      setActiveTab('PITCH_MATCH');
      setShellState('playing');
    },
    []
  );

  const handleDeleteCareerSlot = useCallback((slotId: SaveSlotId) => {
    deleteCareerSlot(slotId);
    setSaveSlots(listCareerSaveSlots());
  }, []);

  const handleImportPayloadToSlot = useCallback(
    (
      slotId: ManualSaveSlotId,
      payload: CareerSavePayload
    ): { ok: boolean; message: string } => {
      const res = saveCareerToSlot(slotId, payload.careerState, {
        label: payload.metadata.label || getDefaultSlotLabel(slotId),
      });
      if (res.ok) {
        setSaveSlots(listCareerSaveSlots());
        return {
          ok: true,
          message: `✓ File berhasil disimpan ke ${getDefaultSlotLabel(slotId)} (${res.data.metadata.clubName}).`,
        };
      }
      return { ok: false, message: res.error };
    },
    []
  );

  const handleSaveToStorage = useCallback((): {
    ok: boolean;
    message: string;
  } => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY_SETTINGS,
        JSON.stringify(settings)
      );
    } catch {
      // ignore storage quota errors
    }
    hasActiveCareerSessionRef.current = true;
    return handleSaveCareerToSlot('autosave');
  }, [settings, handleSaveCareerToSlot]);

  const userClub = useMemo(
    () => clubs.find((c) => c.id === userClubId) || clubs[0],
    [clubs, userClubId]
  );

  const [appReplayFixtureId, setAppReplayFixtureId] = useState<string | null>(
    null
  );

  const activeSeasonLabel = formatSeasonLabel(careerArchive.currentSeasonYear);

  const currentCalendarWeek =
    calendar[currentWeekIdx] || calendar[calendar.length - 1];

  // Ensure UCL knockout fixtures exist if groups/QF/SF are completed
  const syncedFixtures = useMemo(
    () => ensureUclKnockoutFixtures(clubs, fixtures),
    [clubs, fixtures]
  );

  // Find the active match for the user's club ONLY if the user actually plays this week
  const activeWeekFixtures = useMemo(
    () =>
      syncedFixtures.filter(
        (f) => f.calendarWeek === currentCalendarWeek.week
      ),
    [syncedFixtures, currentCalendarWeek.week]
  );

  const userActiveMatch = useMemo(
    () =>
      activeWeekFixtures.find(
        (f) => f.homeClubId === userClubId || f.awayClubId === userClubId
      ),
    [activeWeekFixtures, userClubId]
  );

  const [activeCupStageInMainPitch, setActiveCupStageInMainPitch] =
    useState<boolean>(false);
  const [lastCompletedCupMatchId, setLastCompletedCupMatchId] = useState<
    string | null
  >(null);

  const userPlayableCupTie = useMemo(() => {
    const tie = findUserActiveDomesticCupMatch(domesticCups, userClubId);
    if (!tie) return null;
    const milestone = getDomesticCupRoundWeekMilestone(
      tie.match.round,
      tie.match
    );
    if (currentCalendarWeek.week < milestone) return null;
    return tie;
  }, [domesticCups, userClubId, currentCalendarWeek.week]);

  const completedCupTieForMainPitch = useMemo(() => {
    if (!lastCompletedCupMatchId) return null;
    for (const cup of domesticCups) {
      if (
        cup.uefaSuperCup?.match.id === lastCompletedCupMatchId &&
        cup.uefaSuperCup.match.played
      ) {
        return { cup, match: cup.uefaSuperCup.match };
      }
      if (
        cup.superCup?.match.id === lastCompletedCupMatchId &&
        cup.superCup.match.played
      ) {
        return { cup, match: cup.superCup.match };
      }
      const m = cup.matches.find((x) => x.id === lastCompletedCupMatchId);
      if (m && m.played) return { cup, match: m };
    }
    return null;
  }, [domesticCups, lastCompletedCupMatchId]);

  const regularWeekPlayed =
    activeWeekFixtures.length > 0 && activeWeekFixtures.every((f) => f.played);

  const isMainPitchShowingCupTie = Boolean(
    (activeCupStageInMainPitch || (!userActiveMatch && regularWeekPlayed)) &&
      (userPlayableCupTie || completedCupTieForMainPitch)
  );

  const activeMainPitchCupTie =
    completedCupTieForMainPitch || userPlayableCupTie;

  const activeMainPitchCupFixture = useMemo(() => {
    if (!isMainPitchShowingCupTie || !activeMainPitchCupTie) return null;
    return cupMatchToFixture(
      activeMainPitchCupTie.match,
      activeMainPitchCupTie.cup
    );
  }, [isMainPitchShowingCupTie, activeMainPitchCupTie]);

  const userPlaysThisWeek =
    Boolean(userActiveMatch) || Boolean(activeMainPitchCupFixture);
  const activeWeekPlayed =
    regularWeekPlayed && !userPlayableCupTie;

  const featuredFixture = useMemo(() => {
    if (activeMainPitchCupFixture) return activeMainPitchCupFixture;
    return userActiveMatch || activeWeekFixtures[0] || syncedFixtures[0];
  }, [
    activeMainPitchCupFixture,
    userActiveMatch,
    activeWeekFixtures,
    syncedFixtures,
  ]);

  const homeClub = useMemo(
    () =>
      clubs.find((c) => c.id === featuredFixture?.homeClubId) || clubs[0],
    [clubs, featuredFixture]
  );
  const awayClub = useMemo(
    () =>
      clubs.find((c) => c.id === featuredFixture?.awayClubId) || clubs[1],
    [clubs, featuredFixture]
  );

  const handleStartFreshCareer = useCallback(
    (preserveCustomEdits: boolean) => {
      soundEngine.playWhistle(false);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const baseClubs =
        preserveCustomEdits && hasCustomDatabaseEdits
          ? resetClubsForFreshSeason(clubs)
          : mergeCustomPlayersIntoClubs(
              createInitialClubs2015(),
              loadSavedCustomPlayers()
            );
      const drawn = performUclGroupDraw(baseClubs, Date.now()).updatedClubs;
      const freshSchedule = generateSeasonSchedule(drawn);
      const freshArchive = createInitialCareerArchive();
      const freshCups = createInitialDomesticCups(drawn, Date.now());
      const startBanner =
        '🎱 Musim 2014/15 baru dimulai! Undian Grup Liga Champions telah dilakukan secara otomatis.';
      setClubs(drawn);
      setCalendar(freshSchedule.calendar);
      setFixtures(freshSchedule.fixtures);
      setCurrentWeekIdx(0);
      setCareerArchive(freshArchive);
      setDomesticCups(freshCups);
      setLastReadInboxWeek(null);
      setTvEpisodeMemory(undefined);
      setTransferLog([]);
      setShortlistPlayerIds([]);
      setLastTrainedWeek(null);
      setWeekSummaryBanner(startBanner);
      setConfirmStartFreshCareer(false);
      setConfirmPauseReset(false);
      if (!preserveCustomEdits) {
        setHasCustomDatabaseEdits(false);
      }
      hasActiveCareerSessionRef.current = true;
      setHasDirtyCareerProgress(false);
      saveCareerToSlot('autosave', {
        userClubId,
        clubs: drawn,
        calendar: freshSchedule.calendar,
        fixtures: freshSchedule.fixtures,
        currentWeekIdx: 0,
        domesticCups: freshCups,
        worldCup,
        careerArchive: freshArchive,
        weekSummaryBanner: startBanner,
        lastReadInboxWeek: null,
        settings,
        transferLog: [],
        shortlistPlayerIds: [],
        lastTrainedWeek: null,
      });
      setSaveSlots(listCareerSaveSlots());
      setActiveTab('PITCH_MATCH');
      setShellState('playing');
      setAutoDrawModal(
        buildUclGroupDrawNotification(drawn, userClubId, '2014/15')
      );
    },
    [clubs, hasCustomDatabaseEdits, settings, userClubId, worldCup]
  );

  const handleResetCareer = useCallback(() => {
    soundEngine.playUiClick(0.9);
    handleStartFreshCareer(false);
  }, [handleStartFreshCareer]);

  // Archive completed season into All-Time Records & Ballon d'Or History and launch the next season
  const handleStartNextSeason = useCallback(() => {
    const nextArchive = archiveCompletedSeason(careerArchive, clubs, fixtures);
    const nextSeasonLbl = formatSeasonLabel(nextArchive.currentSeasonYear);

    const resetPlayersClubs: Club[] = clubs.map((c) => ({
      ...c,
      players: c.players.map((p) => ({
        ...p,
        condition: 100,
        morale: 92,
        suspendedMatches: 0,
        stats: {
          apps: 0,
          goals: 0,
          assists: 0,
          cleanSheets: 0,
          shots: 0,
          shotsOnTarget: 0,
          passesAttempted: 0,
          passesCompleted: 0,
          dribblesAttempted: 0,
          dribblesCompleted: 0,
          tacklesWon: 0,
          yellowCards: 0,
          ratingSum: 0,
          manOfTheMatch: 0,
        },
      })),
    }));

    const budgetRollover = applyEndOfSeasonClubBudgets(
      resetPlayersClubs,
      fixtures,
      domesticCups
    );
    const userBudgetSummary = budgetRollover.summariesByClubId[userClubId];

    const drawnClubs = performUclGroupDraw(
      budgetRollover.updatedClubs,
      nextArchive.currentSeasonYear * 1000 + 77
    ).updatedClubs;
    const nextSchedule = generateSeasonSchedule(drawnClubs);

    setCareerArchive(nextArchive);
    setClubs(drawnClubs);
    setCalendar(nextSchedule.calendar);
    setFixtures(nextSchedule.fixtures);
    setCurrentWeekIdx(0);
    setLastTrainedWeek(null);
    setDomesticCups(
      createInitialDomesticCups(
        drawnClubs,
        nextArchive.currentSeasonYear * 1000 + 91,
        {
          previousFixtures: fixtures,
          previousDomesticCups: domesticCups,
        }
      )
    );
    setShellState('playing');
    setActiveTab('PITCH_MATCH');
    setAutoDrawModal(
      buildUclGroupDrawNotification(drawnClubs, userClubId, nextSeasonLbl)
    );
    setWeekSummaryBanner(
      `🏆 Selamat datang di Musim ${nextSeasonLbl}! Seluruh rekor gol & Ballon d'Or diarsipkan${
        userBudgetSummary
          ? ` · Kas Transfer Baru: €${userBudgetSummary.projectedNextBudgetMillion.toFixed(1)}M`
          : ''
      }.`
    );
  }, [careerArchive, clubs, domesticCups, fixtures, userClubId]);

  // Domestic Cups live 2D result handler (round advancement runs automatically with season weeks)

  const handleCompleteLiveCupMatch = useCallback(
    (
      cupId: string,
      matchId: string,
      liveOverride?: LiveMatchOverridePayload
    ) => {
      const synced = resolveLiveDomesticCupMatchWithClubs(
        domesticCups,
        clubs,
        cupId,
        Date.now(),
        userClubId,
        liveOverride ? { matchId, ...liveOverride } : undefined
      );
      setDomesticCups(synced.cups);
      setClubs(synced.clubs);
    },
    [domesticCups, clubs, userClubId]
  );

  // Sync competition music theme with active view / tournament screen
  useEffect(() => {
    if (shellState === 'world_cup') {
      soundEngine.setMusicTheme('WORLD_CUP');
    } else if (shellState === 'quick_match') {
      soundEngine.setMusicTheme('UCL');
    } else if (
      shellState === 'title' ||
      shellState === 'standalone_settings' ||
      shellState === 'standalone_create_player'
    ) {
      soundEngine.setMusicTheme('CAREER_LOUNGE');
    } else if (shellState === 'playing') {
      if (
        activeTab === 'CHAMPIONS_LEAGUE' ||
        (activeTab === 'PITCH_MATCH' &&
          featuredFixture?.competition.startsWith('UCL_'))
      ) {
        soundEngine.setMusicTheme('UCL');
      } else if (
        activeTab === 'DOMESTIC_CUPS' ||
        (activeTab === 'PITCH_MATCH' &&
          featuredFixture?.competition === 'DOMESTIC_CUP')
      ) {
        soundEngine.setMusicTheme('DOMESTIC_CUP');
      } else if (activeTab === 'TV_STUDIO') {
        soundEngine.setMusicTheme('NONE');
      } else {
        soundEngine.setMusicTheme('CAREER_LOUNGE');
      }
    } else {
      soundEngine.setMusicTheme('CAREER_LOUNGE');
    }
  }, [shellState, activeTab, featuredFixture?.competition]);

  const preserveUserTeamTactics = useCallback(
    (freshState: WorldCupState, prevState: WorldCupState): WorldCupState => {
      const prevTeamMap = new Map(prevState.teams.map((t) => [t.id, t]));
      return {
        ...freshState,
        teams: freshState.teams.map((t) => {
          const prevTeam = prevTeamMap.get(t.id);
          if (!prevTeam) return t;
          const syncedPlayers = syncPlayersWithLineup(
            t.players,
            prevTeam.lineup,
            prevTeam.tactics.formation
          );
          const nextTeam = {
            ...t,
            tactics: prevTeam.tactics,
            lineup: prevTeam.lineup,
            players: syncedPlayers,
          };
          return {
            ...nextTeam,
            overall: calculateTeamStrength(nationalTeamToClub(nextTeam)).overall,
          };
        }),
      };
    },
    []
  );

  // World Cup & International Mode handlers
  const handleSelectWorldCupTeam = useCallback(
    (teamId: string) => {
      setWorldCup((prev) => {
        const selectedTeam = prev.teams.find((t) => t.id === teamId);
        if (!selectedTeam) return prev;
        const anyMatchPlayed = prev.matches.some((m) => m.played);
        if (
          prev.tournamentType === 'WORLD_CUP_FINALS' &&
          !anyMatchPlayed &&
          !selectedTeam.group
        ) {
          return preserveUserTeamTactics(
            createInitialWorldCup(
              clubs,
              Date.now(),
              teamId,
              'WORLD_CUP_FINALS'
            ),
            prev
          );
        }
        const updatedNotification = !anyMatchPlayed
          ? prev.tournamentType === 'WORLD_CUP_FULL' && selectedTeam.qualGroup
            ? `🌍 Babak Kualifikasi Piala Dunia (48 Negara)! Timnas ${selectedTeam.name} berada di Zona ${selectedTeam.qualGroup} — Top 2 lolos ke Putaran Final!`
            : selectedTeam.group
              ? `🎱 ${prev.editionLabel}: Timnas ${selectedTeam.name} berada di Grup ${selectedTeam.group}.`
              : `ℹ️ Timnas ${selectedTeam.name} tidak terdaftar sebagai peserta regional ${prev.editionLabel}.`
          : prev.drawNotification;
        return {
          ...prev,
          userTeamId: teamId,
          drawNotification: updatedNotification,
        };
      });
    },
    [clubs, preserveUserTeamTactics]
  );

  const handleSelectIntlTournament = useCallback(
    (tournamentType: IntlTournamentType) => {
      setWorldCup((prev) =>
        preserveUserTeamTactics(
          createInitialWorldCup(clubs, Date.now(), prev.userTeamId, tournamentType),
          prev
        )
      );
    },
    [clubs, preserveUserTeamTactics]
  );

  const handleSimulateNextWorldCupStage = useCallback(
    (liveOverride?: LiveMatchOverridePayload) => {
      setWorldCup((prev) => {
        const { nextState, newlyScoredByPlayerId } = simulateNextWorldCupStage(
          prev,
          Date.now(),
          liveOverride
        );
        if (Object.keys(newlyScoredByPlayerId).length > 0) {
          setCareerArchive((arch) => {
            const nextWcGoals = { ...arch.worldCupPlayerGoals };
            for (const [pid, g] of Object.entries(newlyScoredByPlayerId)) {
              nextWcGoals[pid] = (nextWcGoals[pid] || 0) + g;
            }
            return {
              ...arch,
              worldCupPlayerGoals: nextWcGoals,
            };
          });
        }
        return nextState;
      });
    },
    []
  );

  const handleRedrawWorldCup = useCallback(() => {
    setWorldCup((prev) =>
      preserveUserTeamTactics(
        createInitialWorldCup(
          clubs,
          Date.now(),
          prev.userTeamId,
          prev.tournamentType
        ),
        prev
      )
    );
  }, [clubs, preserveUserTeamTactics]);

  const handleUpdateWorldCupTactics = useCallback(
    (patch: Partial<TeamTactics>) => {
      setWorldCup((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => {
          if (t.id !== prev.userTeamId) return t;
          const clubProxy = nationalTeamToClub(t);
          const nextTactics = { ...t.tactics, ...patch };
          if (patch.formation) {
            const changed = applySmartFormationSwitch(
              clubProxy,
              patch.formation
            );
            const nextTeam = {
              ...t,
              tactics: nextTactics,
              lineup: changed.lineup,
              players: changed.players,
            };
            return {
              ...nextTeam,
              overall: calculateTeamStrength(nationalTeamToClub(nextTeam)).overall,
            };
          }
          const nextTeam = { ...t, tactics: nextTactics };
          return {
            ...nextTeam,
            overall: calculateTeamStrength(nationalTeamToClub(nextTeam)).overall,
          };
        }),
      }));
    },
    []
  );

  const handleDropWorldCupPlayerToSlot = useCallback(
    (draggedPlayerId: string, targetSlotId: FmSlotId) => {
      setWorldCup((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => {
          if (t.id !== prev.userTeamId) return t;
          const clubProxy = nationalTeamToClub(t);
          const res = applySlotDrop(clubProxy, draggedPlayerId, targetSlotId);
          const nextTeam = { ...t, lineup: res.lineup, players: res.players };
          return {
            ...nextTeam,
            overall: calculateTeamStrength(nationalTeamToClub(nextTeam)).overall,
          };
        }),
      }));
    },
    []
  );

  const handleSwapWorldCupPlayers = useCallback(
    (playerAId: string, playerBId: string) => {
      setWorldCup((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => {
          if (t.id !== prev.userTeamId) return t;
          const clubProxy = nationalTeamToClub(t);
          const pA = clubProxy.players.find((p) => p.id === playerAId);
          const pB = clubProxy.players.find((p) => p.id === playerBId);
          if (!pA || !pB) return t;

          const currentLineup = { ...getClubLineupMap(clubProxy) };
          let slotA: FmSlotId | undefined;
          let slotB: FmSlotId | undefined;
          for (const [s, pid] of Object.entries(currentLineup) as [
            FmSlotId,
            string | undefined,
          ][]) {
            if (pid === playerAId) slotA = s;
            if (pid === playerBId) slotB = s;
          }

          if (slotA && slotB) {
            currentLineup[slotA] = playerBId;
            currentLineup[slotB] = playerAId;
          } else if (slotA && !slotB) {
            currentLineup[slotA] = playerBId;
          } else if (!slotA && slotB) {
            currentLineup[slotB] = playerAId;
          }

          const syncedPlayers = syncPlayersWithLineup(
            clubProxy.players,
            currentLineup,
            clubProxy.tactics.formation
          );
          const nextTeam = { ...t, lineup: currentLineup, players: syncedPlayers };
          return {
            ...nextTeam,
            overall: calculateTeamStrength(nationalTeamToClub(nextTeam)).overall,
          };
        }),
      }));
    },
    []
  );

  const handleAutoFillWorldCupLineup = useCallback(() => {
    setWorldCup((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => {
        if (t.id !== prev.userTeamId) return t;
        const clubProxy = nationalTeamToClub(t);
        const res = autoFillVacantFormationSlots(clubProxy);
        const nextTeam = { ...t, lineup: res.lineup, players: res.players };
        return {
          ...nextTeam,
          overall: calculateTeamStrength(nationalTeamToClub(nextTeam)).overall,
        };
      }),
    }));
  }, []);

  // Update tactics for user's club (Smart formation switch keeps all 11 starters on pitch)
  const handleUpdateUserTactics = useCallback(
    (patch: Partial<TeamTactics>) => {
      setClubs((prev) =>
        prev.map((c) => {
          if (c.id !== userClubId) return c;
          const nextTactics = { ...c.tactics, ...patch };
          if (patch.formation) {
            const changed = applySmartFormationSwitch(c, patch.formation);
            return {
              ...c,
              tactics: nextTactics,
              lineup: changed.lineup,
              players: changed.players,
            };
          }
          return { ...c, tactics: nextTactics };
        })
      );
    },
    [userClubId]
  );

  // Drop a player onto any of the 20 FM Master Grid slots (Rule 3 & 4: empty = move, occupied = swap)
  const handleDropPlayerToSlot = useCallback(
    (draggedPlayerId: string, targetSlotId: FmSlotId) => {
      setClubs((prev) =>
        prev.map((c) => {
          if (c.id !== userClubId) return c;
          const res = applySlotDrop(c, draggedPlayerId, targetSlotId);
          return { ...c, lineup: res.lineup, players: res.players };
        })
      );
    },
    [userClubId]
  );

  // Auto-fill any vacant active formation slots from the bench
  const handleAutoFillLineup = useCallback(() => {
    setClubs((prev) =>
      prev.map((c) => {
        if (c.id !== userClubId) return c;
        const res = autoFillVacantFormationSlots(c);
        return { ...c, lineup: res.lineup, players: res.players };
      })
    );
  }, [userClubId]);

  // Swap two players in user's squad (Starter <-> Starter or Starter <-> Bench)
  const handleSwapPlayers = useCallback(
    (playerAId: string, playerBId: string) => {
      setClubs((prev) =>
        prev.map((c) => {
          if (c.id !== userClubId) return c;
          const pA = c.players.find((p) => p.id === playerAId);
          const pB = c.players.find((p) => p.id === playerBId);
          if (!pA || !pB) return c;

          const currentLineup = { ...getClubLineupMap(c) };
          let slotA: FmSlotId | undefined;
          let slotB: FmSlotId | undefined;
          for (const [s, pid] of Object.entries(currentLineup) as [
            FmSlotId,
            string | undefined,
          ][]) {
            if (pid === playerAId) slotA = s;
            if (pid === playerBId) slotB = s;
          }

          if (slotA && slotB) {
            currentLineup[slotA] = playerBId;
            currentLineup[slotB] = playerAId;
          } else if (slotA && !slotB) {
            currentLineup[slotA] = playerBId;
          } else if (!slotA && slotB) {
            currentLineup[slotB] = playerAId;
          }

          const syncedPlayers = syncPlayersWithLineup(
            c.players,
            currentLineup,
            c.tactics.formation
          );
          return { ...c, lineup: currentLineup, players: syncedPlayers };
        })
      );
    },
    [userClubId]
  );

  // ==================== CUSTOM PLAYER STUDIO HANDLERS ====================
  const handleSaveCustomPlayer = useCallback(
    (record: CustomPlayerRecord, assignAsStarter: boolean) => {
      const normalizedRecord: CustomPlayerRecord = {
        ...record,
        assignAsStarter,
        player: {
          ...record.player,
          isCustomCreated: true,
        },
      };
      const nextRecords = upsertCustomPlayerRecord(
        customPlayers,
        normalizedRecord
      );
      setCustomPlayers(nextRecords);
      saveCustomPlayersList(nextRecords);
      if (shellState === 'standalone_create_player') {
        setHasCustomDatabaseEdits(true);
      } else {
        setHasDirtyCareerProgress(true);
      }
      setClubs((prev) => mergeCustomPlayersIntoClubs(prev, nextRecords));
      const targetClub = clubs.find((c) => c.id === normalizedRecord.clubId);
      setWeekSummaryBanner(
        `✨ Pemain Custom "${normalizedRecord.player.name}" (OVR ${normalizedRecord.player.overall2015}) resmi bergabung ke ${
          targetClub?.name || 'klub tujuan'
        }${assignAsStarter ? ' sebagai Starting XI' : ''}!`
      );
    },
    [clubs, customPlayers, shellState]
  );

  const handleDeleteCustomPlayer = useCallback(
    (playerId: string) => {
      const nextRecords = deleteCustomPlayerRecord(customPlayers, playerId);
      setCustomPlayers(nextRecords);
      saveCustomPlayersList(nextRecords);
      setClubs((prev) => removeCustomPlayerFromClubs(prev, playerId));
      setWeekSummaryBanner('🗑️ Pemain custom telah dihapus dari daftar.');
    },
    [customPlayers]
  );

  const handleApplyTransferSuccess = useCallback(
    (updatedClubs: Club[], entry: TransferLogEntry) => {
      setClubs(updatedClubs);
      setTransferLog((prev) => [entry, ...prev]);
      setShortlistPlayerIds((prev) =>
        prev.filter((pid) => pid !== entry.playerId)
      );
      setHasDirtyCareerProgress(true);
      setWeekSummaryBanner(
        `💼 Transfer Resmi: ${entry.playerName} (${entry.fromClubShort} → ${entry.toClubShort}) · €${entry.feeMillion.toFixed(1)}M`
      );
    },
    []
  );

  const handleToggleShortlist = useCallback((playerId: string) => {
    setShortlistPlayerIds((prev) =>
      prev.includes(playerId)
        ? prev.filter((id) => id !== playerId)
        : [...prev, playerId]
    );
  }, []);

  const handleApplyTrainingResult = useCallback(
    (updatedClub: Club, trainedWeek: number) => {
      setClubs((prev) =>
        prev.map((c) => (c.id === updatedClub.id ? updatedClub : c))
      );
      setLastTrainedWeek(trainedWeek);
      setHasDirtyCareerProgress(true);
      setWeekSummaryBanner(
        `🏋️ Sesi latihan tim ${updatedClub.shortName} Pekan ${trainedWeek} selesai dilaksanakan.`
      );
    },
    []
  );

  const handleApplyUclGroupDraw = useCallback(
    (drawnClubs: Club[]) => {
      setClubs(drawnClubs);
      setFixtures((prev) =>
        rebuildUclGroupFixtures(drawnClubs, prev, calendar)
      );
      const uClub = drawnClubs.find((c) => c.id === userClubId);
      setWeekSummaryBanner(
        `🎱 Hasil Undian Resmi UCL diterapkan! ${
          uClub?.inChampionsLeague
            ? `${uClub.name} berada di Grup ${uClub.uclGroup}.`
            : 'Jadwal 6 Grup A–F telah diperbarui.'
        }`
      );
    },
    [calendar, userClubId]
  );

  const handleApplyUclKnockoutDraw = useCallback(
    (stage: 'UCL_R16' | 'UCL_QF' | 'UCL_SF', seed?: number) => {
      setFixtures((prev) => {
        const synced = ensureUclKnockoutFixtures(clubs, prev);
        return performUclKnockoutDraw(clubs, synced, stage, seed);
      });
      const label =
        stage === 'UCL_R16'
          ? 'Babak 16 Besar'
          : stage === 'UCL_QF'
          ? 'Perempat Final'
          : 'Semifinal';
      setWeekSummaryBanner(
        `🎱 Undian Fase Gugur (${label}) UEFA Champions League telah diacak ulang!`
      );
    },
    [clubs]
  );

  // Simulate all matches of the CURRENT calendar week ONLY (never auto-simulates the next week!)
  const handleCompleteMatchday = useCallback(
    (liveOverride?: LiveMatchOverridePayload) => {
      const workingFixtures = ensureUclKnockoutFixtures(clubs, fixtures);
      const targetWeek = currentCalendarWeek.week;
      const weekUnplayed = workingFixtures.filter(
        (f) => f.calendarWeek === targetWeek && !f.played
      );

      // Guard: If current week is already played, do NOT jump to and simulate the next week!
      if (weekUnplayed.length === 0) {
        return;
      }

      let nextClubs = [...clubs];
      let nextFixtures = [...workingFixtures];
      const summaryResults: string[] = [];

      weekUnplayed.forEach((fix, idx) => {
        const hClub = nextClubs.find((c) => c.id === fix.homeClubId)!;
        const aClub = nextClubs.find((c) => c.id === fix.awayClubId)!;
        const isUserMatch = Boolean(
          userActiveMatch && fix.id === userActiveMatch.id
        );

        const simResult = simulateMatchFixture(
          fix,
          hClub,
          aClub,
          targetWeek * 1000 + idx * 37 + hClub.reputation2015,
          isUserMatch ? liveOverride : undefined,
          userClubId,
          workingFixtures
        );

        nextFixtures = nextFixtures.map((f) =>
          f.id === fix.id ? simResult.updatedFixture : f
        );
        nextClubs = nextClubs.map((c) => {
          if (c.id === hClub.id)
            return { ...c, players: simResult.updatedHomePlayers };
          if (c.id === aClub.id)
            return { ...c, players: simResult.updatedAwayPlayers };
          return c;
        });

        summaryResults.push(
          `${hClub.shortName} ${simResult.updatedFixture.homeGoals}-${simResult.updatedFixture.awayGoals} ${aClub.shortName}`
        );
      });

      // If user's club is NOT participating in this competition week, recover squad stamina (+10)
      if (!userActiveMatch) {
        nextClubs = nextClubs.map((c) =>
          c.id === userClubId
            ? {
                ...c,
                players: c.players.map((p) => ({
                  ...p,
                  condition: Math.min(100, p.condition + 10),
                })),
              }
            : c
        );
      }

      nextFixtures = ensureUclKnockoutFixtures(nextClubs, nextFixtures);

      // Automatic Knockout Stage Draws & Immediate Notification Popups!
      let autoDrawNotif: AutoDrawNotification | null = null;
      if (targetWeek === 2) {
        autoDrawNotif = buildUclGroupDrawNotification(
          nextClubs,
          userClubId,
          formatSeasonLabel(careerArchive.currentSeasonYear)
        );
      } else if (targetWeek === 13) {
        nextFixtures = performUclKnockoutDraw(
          nextClubs,
          nextFixtures,
          'UCL_R16',
          20150014 + careerArchive.currentSeasonYear
        );
        autoDrawNotif = buildUclKnockoutDrawNotification(
          'UCL_R16',
          nextClubs,
          nextFixtures,
          userClubId,
          14
        );
      } else if (targetWeek === 14) {
        nextFixtures = performUclKnockoutDraw(
          nextClubs,
          nextFixtures,
          'UCL_QF',
          20150016 + careerArchive.currentSeasonYear
        );
        autoDrawNotif = buildUclKnockoutDrawNotification(
          'UCL_QF',
          nextClubs,
          nextFixtures,
          userClubId,
          16
        );
      } else if (targetWeek === 16) {
        nextFixtures = performUclKnockoutDraw(
          nextClubs,
          nextFixtures,
          'UCL_SF',
          20150018 + careerArchive.currentSeasonYear
        );
        autoDrawNotif = buildUclKnockoutDrawNotification(
          'UCL_SF',
          nextClubs,
          nextFixtures,
          userClubId,
          18
        );
      } else if (targetWeek === 18) {
        autoDrawNotif = buildUclKnockoutDrawNotification(
          'UCL_FINAL',
          nextClubs,
          nextFixtures,
          userClubId,
          20
        );
      }

      const targetWeekMeta =
        calendar.find((w) => w.week === targetWeek) || currentCalendarWeek;

      const npcTransferRes = runNpcTransferWindowActivity(
        nextClubs,
        userClubId,
        targetWeek,
        201500 + careerArchive.currentSeasonYear * 19 + targetWeek
      );
      nextClubs = npcTransferRes.clubs;

      const cupSync = syncDomesticCupsAndClubsWithSeasonWeek(
        domesticCups,
        nextClubs,
        targetWeek,
        userClubId,
        201500 + careerArchive.currentSeasonYear * 13 + targetWeek
      );

      const nextCalendar = calendar.map((w) =>
        w.week === targetWeek ? { ...w, completed: true } : w
      );

      const npcLogEntries: TransferLogEntry[] = npcTransferRes.transfers.map(
        (tr, trIdx) => {
          const fromC = cupSync.clubs.find((c) => c.id === tr.fromClubId);
          const toC = cupSync.clubs.find((c) => c.id === tr.toClubId);
          return {
            id: `tr-npc-${careerArchive.currentSeasonYear}-${targetWeek}-${trIdx}-${tr.playerName}`,
            week: targetWeek,
            seasonLabel: formatSeasonLabel(careerArchive.currentSeasonYear),
            playerId: `${tr.toClubId}-${tr.playerName}`,
            playerName: tr.playerName,
            position: tr.position,
            overall: tr.overall,
            fromClubId: tr.fromClubId,
            fromClubName: fromC?.name || tr.fromClubShort,
            fromClubShort: tr.fromClubShort,
            toClubId: tr.toClubId,
            toClubName: toC?.name || tr.toClubShort,
            toClubShort: tr.toClubShort,
            feeMillion: tr.feeMillion,
            initiatedBy: 'NPC_AI',
          };
        }
      );
      const nextTransferLog =
        npcLogEntries.length > 0
          ? [...npcLogEntries, ...transferLog]
          : transferLog;

      setClubs(cupSync.clubs);
      setFixtures(nextFixtures);
      setDomesticCups(cupSync.cups);
      setCalendar(nextCalendar);
      if (npcLogEntries.length > 0) {
        setTransferLog(nextTransferLog);
      }

      const transferNote =
        npcTransferRes.transfers.length > 0
          ? ` | 💼 Bursa Transfer AI (${npcTransferRes.transfers.length}): ${npcTransferRes.transfers[0].playerName} (${npcTransferRes.transfers[0].fromClubShort} → ${npcTransferRes.transfers[0].toClubShort})`
          : '';

      let nextBanner = weekSummaryBanner;
      if (autoDrawNotif) {
        setAutoDrawModal(autoDrawNotif);
        nextBanner = `🎱 ${autoDrawNotif.title} — ${autoDrawNotif.userHighlightText}${transferNote}`;
        setWeekSummaryBanner(nextBanner);
      } else if (settings.autoShowWeekToast) {
        nextBanner = `Hasil ${targetWeekMeta.label}: ${summaryResults.slice(0, 6).join(' · ')}${transferNote}`;
        setWeekSummaryBanner(nextBanner);
      }

      hasActiveCareerSessionRef.current = true;
      setHasDirtyCareerProgress(true);
      handleSaveCareerToSlot('autosave', undefined, {
        clubs: cupSync.clubs,
        fixtures: nextFixtures,
        domesticCups: cupSync.cups,
        calendar: nextCalendar,
        weekSummaryBanner: nextBanner,
        transferLog: nextTransferLog,
      });

      if (targetWeek === 20) {
        setTimeout(() => {
          setShellState('gameover');
        }, 450);
      }
    },
    [
      clubs,
      domesticCups,
      fixtures,
      currentCalendarWeek,
      calendar,
      userActiveMatch,
      settings.autoShowWeekToast,
      userClubId,
      careerArchive.currentSeasonYear,
      weekSummaryBanner,
      transferLog,
      handleSaveCareerToSlot,
    ]
  );

  // Advance to the next calendar week WITHOUT simulating its matches (loads next week at 0-0 SIAP KICK-OFF)
  const handleAdvanceToNextWeek = useCallback(() => {
    const workingFixtures = ensureUclKnockoutFixtures(clubs, fixtures);
    const currentWeekUnplayed = workingFixtures.filter(
      (f) => f.calendarWeek === currentCalendarWeek.week && !f.played
    );

    // Guard: Cannot advance to next week if current week's match hasn't been played yet
    if (currentWeekUnplayed.length > 0) {
      setActiveTab('PITCH_MATCH');
      return;
    }

    // If a playable Domestic Cup (Copa) tie is open this week, transition main pitch directly to it!
    if (userPlayableCupTie) {
      setLastCompletedCupMatchId(null);
      setActiveCupStageInMainPitch(true);
      setActiveTab('PITCH_MATCH');
      return;
    }

    setActiveCupStageInMainPitch(false);
    setLastCompletedCupMatchId(null);

    const nextIdx = calendar.findIndex(
      (w, idx) => idx > currentWeekIdx && !w.completed
    );
    if (nextIdx >= 0) {
      setFixtures(workingFixtures);
      setCurrentWeekIdx(nextIdx);
      setWeekSummaryBanner(null);
      setActiveTab('PITCH_MATCH');
      return;
    }

    const anyUncompletedIdx = calendar.findIndex((w) => !w.completed);
    if (anyUncompletedIdx >= 0) {
      setFixtures(workingFixtures);
      setCurrentWeekIdx(anyUncompletedIdx);
      setWeekSummaryBanner(null);
      setActiveTab('PITCH_MATCH');
    } else {
      setShellState('gameover');
    }
  }, [
    clubs,
    fixtures,
    currentCalendarWeek.week,
    calendar,
    currentWeekIdx,
    userPlayableCupTie,
  ]);

  // Global Keyboard Shortcuts (Context-Aware)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (appReplayFixtureId) {
          e.preventDefault();
          setAppReplayFixtureId(null);
          return;
        }
        if (showSaveLoadModal) {
          e.preventDefault();
          setShowSaveLoadModal(false);
          return;
        }
        if (showInboxModal) {
          e.preventDefault();
          setShowInboxModal(false);
          return;
        }
        if (autoDrawModal) {
          e.preventDefault();
          setAutoDrawModal(null);
          return;
        }
        if (
          shellState === 'standalone_settings' ||
          shellState === 'standalone_create_player'
        ) {
          e.preventDefault();
          soundEngine.playUiClick();
          setShellState('title');
          return;
        }
      }

      if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const muted = soundEngine.toggleMute();
        handleUpdateSettings({ muted });
        return;
      }

      if (shellState === 'playing' || shellState === 'paused') {
        if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
          e.preventDefault();
          soundEngine.playUiClick();
          setConfirmPauseReset(false);
          setShellState((prev) => (prev === 'paused' ? 'playing' : 'paused'));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    shellState,
    showSaveLoadModal,
    showInboxModal,
    autoDrawModal,
    appReplayFixtureId,
    handleUpdateSettings,
  ]);

  // Calculate User Club League Standing for HUD & Modals
  const userLeagueStandings = useMemo(() => {
    const leagueClubs = clubs.filter((c) => c.leagueId === userClub.leagueId);
    const leagueFixes = syncedFixtures.filter(
      (f) => f.competition === userClub.leagueId
    );
    return calculateStandings(leagueClubs, leagueFixes);
  }, [clubs, syncedFixtures, userClub.leagueId]);

  const userStandingRow = useMemo(
    () =>
      userLeagueStandings.find((r) => r.clubId === userClubId) ||
      userLeagueStandings[0],
    [userLeagueStandings, userClubId]
  );
  const userRank = useMemo(
    () =>
      userLeagueStandings.findIndex((r) => r.clubId === userClubId) + 1 || 1,
    [userLeagueStandings, userClubId]
  );

  const userStrength = useMemo(
    () => calculateTeamStrength(userClub),
    [userClub]
  );

  // Top scorer across Europe for sidebar quick badge
  const currentTopScorer = useMemo(() => {
    const all = clubs.flatMap((c) =>
      c.players.map((p) => ({ player: p, club: c }))
    );
    all.sort(
      (a, b) =>
        b.player.stats.goals - a.player.stats.goals ||
        b.player.abilities.shooting - a.player.abilities.shooting
    );
    return all[0];
  }, [clubs]);

  // Auto-Save active career changes ONLY when inside an active career session
  useEffect(() => {
    if (!hasActiveCareerSessionRef.current) return;
    if (
      shellState === 'title' ||
      shellState === 'standalone_settings' ||
      shellState === 'standalone_create_player' ||
      shellState === 'quick_match'
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      const snap = buildCareerSnapshot();
      const res = saveCareerToSlot('autosave', snap);
      if (res.ok) {
        setSaveSlots(listCareerSaveSlots());
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [shellState, buildCareerSnapshot]);

  // Keep settings persisted independently
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY_SETTINGS,
        JSON.stringify(settings)
      );
    } catch {
      // ignore
    }
  }, [settings]);

  const latestSavedCareer = useMemo(() => {
    const occupied = ALL_SAVE_SLOTS.map((id) => saveSlots[id]).filter(
      (item): item is CareerSavePayload => item !== null
    );
    if (occupied.length === 0) return null;
    occupied.sort((a, b) => {
      const tA = Date.parse(a.metadata.savedAt) || 0;
      const tB = Date.parse(b.metadata.savedAt) || 0;
      if (tB !== tA) return tB - tA;
      return a.metadata.slotId === 'autosave' ? -1 : 1;
    });
    return occupied[0];
  }, [saveSlots]);

  const currentClubSummary = useMemo(
    () => ({
      clubName: userClub.name,
      seasonLabel: activeSeasonLabel,
      weekNumber: currentCalendarWeek.week,
      totalWeeks: calendar.length,
      leagueRank: userRank,
      leaguePoints: userStandingRow?.points || 0,
    }),
    [
      userClub.name,
      activeSeasonLabel,
      currentCalendarWeek.week,
      calendar.length,
      userRank,
      userStandingRow?.points,
    ]
  );

  const saveLoadModalNode = showSaveLoadModal ? (
    <SaveLoadHubModal
      slots={saveSlots}
      canSaveCurrentCareer={
        shellState !== 'title' || hasActiveCareerSessionRef.current
      }
      currentClubSummary={currentClubSummary}
      onSaveToSlot={(slotId, label) => handleSaveCareerToSlot(slotId, label)}
      onLoadPayload={handleLoadCareerPayload}
      onDeleteSlot={handleDeleteCareerSlot}
      onImportPayloadToSlot={handleImportPayloadToSlot}
      onClose={() => setShowSaveLoadModal(false)}
    />
  ) : null;

  const globalTeamProfileModalNode = (
    <GlobalTeamProfileModal
      clubs={clubs}
      worldCup={worldCup}
      fixtures={syncedFixtures}
    />
  );

  const fmClubPickerModalNode = showClubBrowserModal ? (
    <div
      data-testid="fm-club-picker-modal"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
      onClick={() => setShowClubBrowserModal(false)}
    >
      <div
        className="w-full max-w-4xl max-h-[88dvh] bg-[#081120] border border-emerald-400/35 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 py-3.5 bg-[#0A1628] border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold">
              FOOTBALL MANAGER DOSSIER · 8 LIGA RESMI EROPA ({clubs.length} KLUB)
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
              Pilih Klub &amp; Kompetisi Karier Manajer
            </h3>
          </div>
          <button
            type="button"
            data-testid="close-fm-club-picker"
            onClick={() => setShowClubBrowserModal(false)}
            className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 hover:text-white font-bold text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* League Tabs + Search Bar */}
        <div className="px-4 py-2.5 bg-[#060C17] border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
            {(
              [
                { id: 'LA_LIGA' as const, label: 'La Liga' },
                { id: 'PREMIER_LEAGUE' as const, label: 'Premier League' },
                { id: 'SERIE_A' as const, label: 'Serie A' },
                { id: 'BUNDESLIGA' as const, label: 'Bundesliga' },
                { id: 'EURO_ELITE' as const, label: 'Ligue 1' },
                { id: 'PRIMEIRA_LIGA' as const, label: 'Primeira Liga' },
                { id: 'EREDIVISIE' as const, label: 'Eredivisie' },
                { id: 'SUPER_LIG' as const, label: 'Süper Lig' },
                { id: 'ALL' as const, label: `Semua (${clubs.length})` },
              ]
            ).map((lg) => {
              const active = clubBrowserLeague === lg.id;
              return (
                <button
                  key={lg.id}
                  type="button"
                  data-testid={`fm-league-filter-${lg.id.toLowerCase()}`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setClubBrowserLeague(lg.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-emerald-500 text-slate-950 shadow'
                      : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.07]'
                  }`}
                >
                  {lg.id !== 'ALL' && (
                    <LeagueLogo competitionId={lg.id} size="xs" />
                  )}
                  <span>{lg.label}</span>
                </button>
              );
            })}
          </div>
          <input
            type="search"
            data-testid="fm-club-search-input"
            value={clubBrowserSearch}
            onChange={(e) => setClubBrowserSearch(e.target.value)}
            placeholder="Cari klub, pelatih, stadion..."
            className="w-full sm:w-56 bg-[#0A1324] border border-white/15 focus:border-emerald-400 rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none"
          />
        </div>

        {/* Visual Grid of FM Club Cards */}
        <div className="p-3 sm:p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {clubs
            .filter((c) => {
              if (
                clubBrowserLeague !== 'ALL' &&
                c.leagueId !== clubBrowserLeague
              ) {
                return false;
              }
              if (clubBrowserSearch.trim()) {
                const q = clubBrowserSearch.trim().toLowerCase();
                return (
                  c.name.toLowerCase().includes(q) ||
                  c.shortName.toLowerCase().includes(q) ||
                  c.manager2015.toLowerCase().includes(q) ||
                  c.stadium.toLowerCase().includes(q) ||
                  c.country.toLowerCase().includes(q)
                );
              }
              return true;
            })
            .sort((a, b) => b.reputation2015 - a.reputation2015)
            .map((c) => {
              const isSelected = c.id === userClubId;
              const clubStarters = c.players.filter((p) => p.isStarter);
              const clubStars = [...clubStarters]
                .sort((a, b) => b.overall2015 - a.overall2015)
                .slice(0, 3);
              return (
                <button
                  key={c.id}
                  type="button"
                  data-testid={`fm-club-card-${c.id}`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setUserClubId(c.id);
                    setShowClubBrowserModal(false);
                  }}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-emerald-500/15 border-emerald-400 shadow-lg'
                      : 'bg-[#0A1324]/90 hover:bg-white/[0.06] border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClubBadge club={c} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display text-base font-bold text-white truncate">
                            {c.name}
                          </span>
                          {isSelected && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-mono text-[9px] font-bold">
                              AKTIF
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate mt-0.5">
                          <CountryFlag
                            country={c.country}
                            className="w-3.5 h-2.5 shrink-0"
                          />
                          <span className="truncate">
                            {(LEAGUE_META[c.leagueId] || LEAGUE_META.LA_LIGA).name} · {c.manager2015}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono">
                      <div className="text-xs font-bold text-amber-400">
                        OVR {c.reputation2015}
                      </div>
                      <div className="text-[10px] text-emerald-400">
                        {c.tactics.formation}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[10px] font-mono">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold">
                        €{Math.round(c.budgetMillion)}M
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded border ${
                          c.inChampionsLeague
                            ? 'bg-sky-500/15 border-sky-400/35 text-sky-300'
                            : 'bg-white/[0.04] border-white/10 text-slate-400'
                        }`}
                      >
                        {c.inChampionsLeague
                          ? `UCL Grup ${c.uclGroup}`
                          : 'Domestik'}
                      </span>
                    </div>
                    <span className="text-amber-300/90 truncate">
                      ★{' '}
                      {clubStars
                        .map((p) => getDisplayShortName(p.name))
                        .join(', ')}
                    </span>
                  </div>
                </button>
              );
            })}
        </div>
      </div>
    </div>
  ) : null;

  // ==================== 1. TITLE SCREEN STAGE (FM 2024 CAREER HUB) ====================
  if (shellState === 'title') {
    const starters = userClub.players.filter((p) => p.isStarter);
    const topStars = [...starters]
      .sort((a, b) => b.overall2015 - a.overall2015)
      .slice(0, 3);
    const activeLeagueClubs = clubs.filter(
      (c) => c.leagueId === userClub.leagueId
    );

    return (
      <main className="relative w-full h-[100dvh] overflow-y-auto overflow-x-hidden bg-[#060B14] select-none flex items-start sm:items-center justify-center p-2.5 sm:p-4">
        {settings.enableTitle3DBackground ? (
          <TitleStadium3D
            primaryColor={userClub.primaryColor}
            secondaryColor={userClub.secondaryColor}
          />
        ) : (
          <div
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none overflow-hidden"
            style={{
              background: `radial-gradient(ellipse 85% 55% at 50% 18%, ${userClub.primaryColor}26 0%, rgba(16,185,129,0.08) 42%, rgba(6,11,20,0.98) 85%)`,
            }}
          >
            <svg
              className="absolute inset-0 w-full h-full opacity-[0.07]"
              viewBox="0 0 1200 800"
              preserveAspectRatio="xMidYMid slice"
            >
              <rect
                x="140"
                y="90"
                width="920"
                height="620"
                fill="none"
                stroke="#34d399"
                strokeWidth="3"
              />
              <line
                x1="600"
                y1="90"
                x2="600"
                y2="710"
                stroke="#34d399"
                strokeWidth="2.5"
              />
              <circle
                cx="600"
                cy="400"
                r="95"
                fill="none"
                stroke="#34d399"
                strokeWidth="2.5"
              />
              <rect
                x="140"
                y="230"
                width="145"
                height="340"
                fill="none"
                stroke="#34d399"
                strokeWidth="2"
              />
              <rect
                x="915"
                y="230"
                width="145"
                height="340"
                fill="none"
                stroke="#34d399"
                strokeWidth="2"
              />
            </svg>
          </div>
        )}

        {/* Smooth Radial Vignette so 3D Stadium shines behind the centered glass card */}
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 38%, rgba(6,11,20,0.45) 0%, rgba(6,11,20,0.88) 70%, rgba(6,11,20,0.97) 100%)',
          }}
        />

        <div className="relative z-10 w-full max-w-lg mx-auto my-auto py-1.5 flex flex-col items-center text-center">
          {/* Minimalist Brand Header */}
          <div className="inline-flex items-center justify-center gap-1.5 text-[10px] sm:text-[11px] font-mono tracking-[0.1em] sm:tracking-[0.2em] text-emerald-400 uppercase mb-0.5 whitespace-nowrap">
            <span>SEASON {activeSeasonLabel}</span>
            <span className="text-slate-600">·</span>
            <span>FOOTBALL MANAGER EDITION</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-none mb-3 sm:mb-4">
            EUROPA TACTICA
          </h1>

          {/* Google / Gmail Account Bar (Cloud Multiplayer) */}
          <div className="w-full mb-2.5 bg-[#0A1324]/92 border border-sky-400/30 rounded-xl px-3.5 py-2.5 shadow-lg flex flex-col gap-1.5 text-left">
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    titleCloudUser ? 'bg-emerald-400' : 'bg-slate-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-sky-300 font-bold">
                    {titleCloudUser ? 'AKUN GOOGLE CLOUD AKTIF' : 'AKUN GOOGLE / GMAIL (CLOUD)'}
                  </div>
                  <div className="text-xs text-slate-200 truncate">
                    {titleCloudUser
                      ? titleCloudUser.email || titleCloudUser.displayName || 'Terhubung'
                      : 'Masuk Gmail untuk Quick Match lintas perangkat'}
                  </div>
                </div>
              </div>
              {titleCloudUser ? (
                <button
                  type="button"
                  data-testid="title-google-signout-btn"
                  disabled={titleAuthBusy}
                  onClick={() => void handleTitleGoogleSignOut()}
                  className="shrink-0 min-h-[34px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Keluar
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="title-google-signin-btn"
                  disabled={titleAuthBusy}
                  onClick={() => void handleTitleGoogleSignIn()}
                  className="shrink-0 min-h-[34px] px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-bold shadow cursor-pointer"
                >
                  {titleAuthBusy ? 'Menghubungkan...' : 'Masuk Gmail / Google'}
                </button>
              )}
            </div>
            {titleAuthError && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/40 text-[11px] text-rose-200">
                <span>⚠ {titleAuthError}</span>
                <button
                  type="button"
                  onClick={() => setTitleAuthError(null)}
                  className="text-[10px] underline shrink-0 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            )}
          </div>

          {/* FM 2024 Style Club & League Selection Dossier Card */}
          <div className="w-full bg-[#0A1324]/92 border border-slate-800/90 rounded-2xl p-3.5 sm:p-5 shadow-2xl space-y-3 text-left">
            {/* Hidden native select synced for automated test compatibility */}
            <label htmlFor="title-club-select" className="sr-only">
              Pilih Klub
            </label>
            <select
              id="title-club-select"
              value={userClubId}
              onChange={(e) => {
                soundEngine.playUiClick();
                setUserClubId(e.target.value);
              }}
              className="sr-only"
            >
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.tactics.formation} · OVR {c.reputation2015})
                </option>
              ))}
            </select>

            {/* FM League Filter Strip (8 Official European Leagues) */}
            <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-slate-800/80">
              {(
                [
                  { id: 'LA_LIGA' as const, short: 'La Liga' },
                  { id: 'PREMIER_LEAGUE' as const, short: 'EPL' },
                  { id: 'SERIE_A' as const, short: 'Serie A' },
                  { id: 'BUNDESLIGA' as const, short: 'Bundesliga' },
                  { id: 'EURO_ELITE' as const, short: 'Ligue 1' },
                  { id: 'PRIMEIRA_LIGA' as const, short: 'Primeira' },
                  { id: 'EREDIVISIE' as const, short: 'Eredivisie' },
                  { id: 'SUPER_LIG' as const, short: 'Süper Lig' },
                ]
              ).map((lg) => {
                const isCurrentLeague = userClub.leagueId === lg.id;
                return (
                  <button
                    key={lg.id}
                    type="button"
                    data-testid={`title-league-pill-${lg.id.toLowerCase()}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      const firstInLeague = clubs.find(
                        (c) => c.leagueId === lg.id
                      );
                      if (firstInLeague) {
                        setUserClubId(firstInLeague.id);
                      }
                      setClubBrowserLeague(lg.id);
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-mono font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1 ${
                      isCurrentLeague
                        ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300'
                        : 'bg-slate-950/70 border border-white/[0.06] text-slate-400 hover:text-white'
                    }`}
                  >
                    <LeagueLogo competitionId={lg.id} size="xs" />
                    <span>{lg.short}</span>
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="btn-open-fm-club-picker"
                onClick={() => {
                  soundEngine.playUiClick();
                  setClubBrowserLeague(userClub.leagueId);
                  setShowClubBrowserModal(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-[10px] sm:text-[11px] font-mono font-bold whitespace-nowrap cursor-pointer shrink-0 ml-auto"
              >
                🔍 {clubs.length} Klub ▾
              </button>
            </div>

            {/* Active Club Dossier Header (Clickable to open full FM 50-Club Browser) */}
            <div
              onClick={() => {
                soundEngine.playUiClick();
                setClubBrowserLeague(userClub.leagueId);
                setShowClubBrowserModal(true);
              }}
              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950/75 hover:bg-slate-900/90 border border-slate-800/90 hover:border-emerald-500/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ClubBadge club={userClub} size="lg" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-mono">
                    <CountryFlag
                      country={userClub.country}
                      className="w-3.5 h-2.5"
                    />
                    <span className="truncate">
                      {(LEAGUE_META[userClub.leagueId] || LEAGUE_META.LA_LIGA).name}
                    </span>
                  </div>
                  <div className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight truncate">
                    {userClub.name}
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    {userClub.stadium} · Manajer: {userClub.manager2015}
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <LeagueLogo competitionId={userClub.leagueId} size="sm" />
                <span className="text-[10px] font-mono text-emerald-400 font-semibold">
                  Ganti Klub ▾
                </span>
              </div>
            </div>

            {/* Horizontal Quick-Pick Club Strip for Active League */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {activeLeagueClubs.map((c) => {
                const active = c.id === userClubId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-testid={`title-quick-club-${c.id}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setUserClubId(c.id);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400 text-white shadow'
                        : 'bg-slate-950/60 border-white/[0.06] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ClubBadge club={c} size="xs" />
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {c.shortName}
                    </span>
                    <span className="text-[10px] font-mono text-amber-400 font-bold">
                      {c.reputation2015}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 4-Column FM Dossier Telemetry Strip */}
            <div className="grid grid-cols-4 divide-x divide-slate-800/80 py-2 border-y border-slate-800/80 text-center font-mono tabular-nums">
              <div>
                <div className="text-[10px] text-slate-400">OVR TIM</div>
                <div className="text-base sm:text-lg font-bold text-amber-400 mt-0.5">
                  {userStrength.overall}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">FORMASI</div>
                <div className="text-base sm:text-lg font-bold text-emerald-400 mt-0.5">
                  {userClub.tactics.formation}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">ANGGARAN</div>
                <div className="text-sm sm:text-base font-bold text-emerald-300 mt-0.5">
                  €{Math.round(userClub.budgetMillion)}M
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">EROPA</div>
                <div className="text-xs sm:text-sm font-bold text-sky-400 mt-1">
                  {userClub.inChampionsLeague
                    ? `UCL ${userClub.uclGroup}`
                    : 'Domestik'}
                </div>
              </div>
            </div>

            {/* Clean Key Players Line */}
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Bintang Utama</span>
              <span className="font-medium text-amber-300 truncate">
                {topStars
                  .map((p) => `${getDisplayShortName(p.name)} ${p.overall2015}`)
                  .join(' · ')}
              </span>
            </div>

            {/* Primary & Secondary Actions */}
            <div className="pt-1 space-y-2.5">
              {latestSavedCareer && (
                <button
                  type="button"
                  data-testid="title-continue-career-btn"
                  onClick={() => {
                    soundEngine.playWhistle(false);
                    handleLoadCareerPayload(latestSavedCareer);
                  }}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg transition-transform active:scale-98 cursor-pointer text-left flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-display text-lg font-bold leading-tight tracking-wide">
                      LANJUTKAN KARIER
                    </div>
                    <div className="text-[11px] font-mono text-slate-900/90 font-semibold truncate tabular-nums">
                      {latestSavedCareer.metadata.clubName} · Musim{' '}
                      {latestSavedCareer.metadata.seasonLabel} · Pkn{' '}
                      {latestSavedCareer.metadata.weekNumber}/
                      {latestSavedCareer.metadata.totalWeeks}
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold shrink-0">
                    Lanjut →
                  </span>
                </button>
              )}

              {confirmStartFreshCareer ? (
                <div
                  data-testid="title-confirm-new-career"
                  className="rounded-xl bg-amber-500/10 border border-amber-400/40 p-3 space-y-2.5"
                >
                  <p className="text-xs text-amber-200 font-medium leading-relaxed">
                    Mulai karier baru sebagai pelatih{' '}
                    <strong className="text-white">{userClub.name}</strong> dari
                    Pekan 1 Musim 2014/15? Auto-Save lama akan diganti.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="confirm-start-new-career-btn"
                      onClick={() => handleStartFreshCareer(true)}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Ya, Mulai Baru
                    </button>
                    <button
                      type="button"
                      data-testid="cancel-start-new-career-btn"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setConfirmStartFreshCareer(false);
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  data-testid="start-club-career-btn"
                  onClick={() => {
                    if (latestSavedCareer || hasDirtyCareerProgress) {
                      soundEngine.playUiClick();
                      setConfirmStartFreshCareer(true);
                    } else {
                      handleStartFreshCareer(true);
                    }
                  }}
                  className={`w-full min-h-[48px] py-3 rounded-xl font-display font-bold tracking-wider transition-transform active:scale-98 cursor-pointer text-center ${
                    latestSavedCareer
                      ? 'bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 text-lg'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xl shadow-lg py-3.5'
                  }`}
                >
                  {latestSavedCareer ? 'MULAI KARIER BARU' : 'MULAI KARIER'}
                </button>
              )}

              <button
                type="button"
                data-testid="start-world-cup-mode-btn"
                onClick={() => {
                  soundEngine.playWhistle(false);
                  setConfirmStartFreshCareer(false);
                  setShellState('world_cup');
                }}
                className="w-full min-h-[48px] py-3 px-3 rounded-xl bg-gradient-to-r from-amber-400/20 via-amber-500/15 to-amber-400/20 hover:from-amber-400/30 hover:to-amber-400/30 border border-amber-400/50 text-amber-300 font-display text-base sm:text-lg font-bold tracking-wide transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span aria-hidden="true">🌍</span>
                <span>MODE PIALA DUNIA (TIMNAS)</span>
              </button>

              <button
                type="button"
                data-testid="start-quick-match-mode-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  setConfirmStartFreshCareer(false);
                  setShellState('quick_match');
                }}
                className="w-full min-h-[48px] py-3 px-3 rounded-xl bg-gradient-to-r from-sky-500/20 via-emerald-500/15 to-sky-500/20 hover:from-sky-500/30 hover:to-emerald-500/30 border border-sky-400/50 text-sky-200 font-display text-sm sm:text-base font-bold tracking-wide transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span aria-hidden="true">⚡</span>
                <span>QUICK MATCH MULTIPLAYER (1–4 PEMAIN)</span>
              </button>

              <button
                type="button"
                data-testid="title-open-create-player"
                onClick={() => {
                  soundEngine.playUiClick();
                  setConfirmStartFreshCareer(false);
                  setShellState('standalone_create_player');
                }}
                className="w-full min-h-[48px] py-3 px-3 rounded-xl bg-gradient-to-r from-emerald-500/25 via-teal-500/20 to-amber-500/20 hover:from-emerald-500/35 hover:to-amber-500/30 border border-emerald-400/55 text-emerald-200 font-display text-sm sm:text-base font-bold tracking-wide transition-all cursor-pointer flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(16,185,129,0.16)]"
              >
                <span aria-hidden="true">✨</span>
                <span>
                  {settings.enableOptional3D
                    ? 'BUAT PEMAIN CUSTOM (STUDIO 3D)'
                    : 'BUAT PEMAIN CUSTOM'}
                </span>
                {customPlayers.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-400/25 border border-emerald-300/40 text-emerald-100 text-[11px] font-bold">
                    {customPlayers.length}
                  </span>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="title-open-saveload-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSaveSlots(listCareerSaveSlots());
                    setShowSaveLoadModal(true);
                  }}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-sky-500/35 text-sky-300 hover:text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer text-center"
                >
                  Muat / Slot Save Karier
                </button>
                <button
                  type="button"
                  data-testid="title-open-settings"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setConfirmStartFreshCareer(false);
                    setShellState('standalone_settings');
                  }}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-200 hover:text-white font-medium text-xs sm:text-sm transition-colors cursor-pointer text-center"
                >
                  Pengaturan
                </button>
              </div>
              <PWAInstallButton />
            </div>
          </div>
        </div>
        {fmClubPickerModalNode}
        {saveLoadModalNode}
        {globalTeamProfileModalNode}
      </main>
    );
  }

  // ==================== 1A. STANDALONE SETTINGS & DATABASE EDITOR PAGES ====================
  if (shellState === 'standalone_settings') {
    return (
      <>
        <SettingsView
          isStandalone
          onBackToTitle={() => setShellState('title')}
          settings={settings}
          clubs={clubs}
          userClubId={userClubId}
          saveSlots={saveSlots}
          currentClubSummary={currentClubSummary}
          onUpdateSettings={handleUpdateSettings}
          onChangeUserClub={(clubId) => setUserClubId(clubId)}
          onSaveToStorage={handleSaveToStorage}
          onSaveToSlot={(slotId, label) => handleSaveCareerToSlot(slotId, label)}
          onLoadPayload={handleLoadCareerPayload}
          onDeleteSlot={handleDeleteCareerSlot}
          onImportPayloadToSlot={handleImportPayloadToSlot}
          onResetSeason={handleResetCareer}
        />
        {saveLoadModalNode}
        {globalTeamProfileModalNode}
      </>
    );
  }

  if (shellState === 'standalone_create_player') {
    return (
      <>
        <CreateCustomPlayerView
          isStandalone
          enableOptional3D={Boolean(settings.enableOptional3D)}
          onBackToTitle={() => setShellState('title')}
          clubs={clubs}
          userClubId={userClubId}
          customPlayers={customPlayers}
          onSaveCustomPlayer={handleSaveCustomPlayer}
          onDeleteCustomPlayer={handleDeleteCustomPlayer}
        />
        {globalTeamProfileModalNode}
      </>
    );
  }

  // ==================== 1B. STANDALONE NATIONAL TEAM & WORLD CUP MODE SHELL ====================
  if (shellState === 'world_cup') {
    return (
      <>
        <WorldCupView
          worldCup={worldCup}
          settings={settings}
          onSelectUserTeam={handleSelectWorldCupTeam}
          onSelectTournament={handleSelectIntlTournament}
          onSimulateNextStage={handleSimulateNextWorldCupStage}
          onRedrawTournament={handleRedrawWorldCup}
          onUpdateTeamTactics={handleUpdateWorldCupTactics}
          onSwapPlayers={handleSwapWorldCupPlayers}
          onDropPlayerToSlot={handleDropWorldCupPlayerToSlot}
          onAutoFillLineup={handleAutoFillWorldCupLineup}
          onDismissNotification={() =>
            setWorldCup((prev) => ({ ...prev, drawNotification: null }))
          }
          onSwitchToClubCareer={() => {
            hasActiveCareerSessionRef.current = true;
            setShellState('playing');
          }}
          onBackToTitle={() => setShellState('title')}
        />
        {saveLoadModalNode}
        {globalTeamProfileModalNode}
      </>
    );
  }

  // ==================== 1C. QUICK MATCH MULTIPLAYER (UP TO 4 PLAYERS + NPC) ====================
  if (shellState === 'quick_match') {
    return (
      <>
        <QuickMatchMultiplayerView
          onBackToTitle={() => setShellState('title')}
          initialRoomCode={initialRoomCode}
          initialClubId={userClubId}
          settings={settings}
        />
        {globalTeamProfileModalNode}
      </>
    );
  }

  // ==================== 2. PRO FOOTBALL MANAGER PLAYING SHELL ====================
  const userDetectedFormation = detectFormationShapeFromLineup(
    getClubLineupMap(userClub),
    userClub.tactics.formation
  );

  const NAV_ITEMS: {
    id: ManagerTab;
    label: string;
    group: 'CLUB' | 'COMPETITION' | 'SYSTEM';
    badge?: string;
    iconPath: string;
  }[] = [
    {
      id: 'PITCH_MATCH',
      label: 'Laga & Lapangan',
      group: 'CLUB',
      badge: '2D',
      iconPath:
        'M3 5v14h18V5H3zm8 12H5v-4h4v-2H5V7h6v10zm8 0h-6V7h6v4h-4v2h4v4z',
    },
    {
      id: 'TACTICS',
      label: 'Taktik & Formasi',
      group: 'CLUB',
      badge: userDetectedFormation.shortLabel,
      iconPath:
        'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z',
    },
    {
      id: 'SQUAD',
      label: 'Skuad & Radar',
      group: 'CLUB',
      iconPath:
        'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
    },
    {
      id: 'TRANSFER_HUB',
      label: 'Bursa & Latihan',
      group: 'CLUB',
      badge: `€${Math.round(userClub.budgetMillion)}M`,
      iconPath:
        'M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z',
    },
    {
      id: 'LEAGUES',
      label: 'Klasemen Liga',
      group: 'COMPETITION',
      badge: `#${userRank}`,
      iconPath:
        'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2z',
    },
    {
      id: 'DOMESTIC_CUPS',
      label: 'Piala Domestik',
      group: 'COMPETITION',
      badge: 'CUP',
      iconPath:
        'M18 4h-2V2H8v2H6C4.9 4 4 4.9 4 6v2c0 2.21 1.79 4 4 4h.28A5.01 5.01 0 0 0 11 14.9V18H8v2h8v-2h-3v-3.1A5.01 5.01 0 0 0 15.72 12H16c2.21 0 4-1.79 4-4V6c0-1.1-.9-2-2-2z',
    },
    {
      id: 'CHAMPIONS_LEAGUE',
      label: 'Liga Champions',
      group: 'COMPETITION',
      iconPath:
        'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
    },
    {
      id: 'HALL_OF_FAME',
      label: 'Rekor & Ballon d’Or',
      group: 'COMPETITION',
      badge: 'ALL-TIME',
      iconPath:
        'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2z',
    },
    {
      id: 'STATS',
      label: 'Pusat Statistik',
      group: 'COMPETITION',
      iconPath: 'M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z',
    },
    {
      id: 'TV_STUDIO',
      label: settings.enableOptional3D ? 'Studio TV 3D' : 'Studio TV',
      group: 'COMPETITION',
      badge: settings.enableOptional3D ? '3D' : 'TV',
      iconPath:
        'M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z',
    },
    {
      id: 'CREATE_PLAYER',
      label: 'Buat Pemain Custom',
      group: 'SYSTEM',
      badge:
        customPlayers.length > 0
          ? `${customPlayers.length}`
          : settings.enableOptional3D
          ? '3D'
          : 'BARU',
      iconPath:
        'M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
    },
    {
      id: 'SETTINGS',
      label: 'Pengaturan',
      group: 'SYSTEM',
      iconPath:
        'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
    },
  ];

  const MOBILE_BOTTOM_TABS = NAV_ITEMS.filter((item) =>
    [
      'PITCH_MATCH',
      'TACTICS',
      'SQUAD',
      'LEAGUES',
      'DOMESTIC_CUPS',
      'CHAMPIONS_LEAGUE',
      'HALL_OF_FAME',
    ].includes(item.id)
  );

  const canSimulateMore =
    currentWeekIdx < calendar.length - 1 ||
    !calendar[calendar.length - 1].completed;

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#060C17] flex flex-col select-none text-slate-100">
      {/* ==================== PRO MANAGER TOP APP BAR ==================== */}
      <header className="h-12 sm:h-13 shrink-0 bg-[#08101E]/95 backdrop-blur-md border-b border-white/[0.07] px-2 sm:px-5 flex items-center justify-between gap-1 sm:gap-2 z-30">
        {/* Zone 1: Club Identity & Season Status */}
        <button
          type="button"
          title="Pengaturan Klub"
          onClick={() => {
            soundEngine.playUiClick();
            setActiveTab('SETTINGS');
          }}
          className="flex items-center gap-1.5 sm:gap-2 hover:opacity-90 transition-opacity cursor-pointer min-w-0 flex-1 overflow-hidden"
        >
          <ClubBadge club={userClub} size="sm" />
          <div className="text-left min-w-0 flex-1">
            <div className="font-display text-sm sm:text-lg font-bold text-white leading-none flex items-center gap-1.5 truncate">
              <span className="sm:hidden truncate">{userClub.shortName}</span>
              <span className="hidden sm:inline truncate">{userClub.name}</span>
              <CountryFlag
                country={userClub.country}
                className="w-3.5 h-2.5 hidden sm:inline-block shrink-0"
              />
            </div>
            <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 leading-tight mt-0.5 truncate tabular-nums">
              <span className="text-emerald-400 font-semibold">#{userRank}</span>
              <span className="mx-0.5 sm:mx-1 text-slate-600">·</span>
              <span>{userStandingRow?.points || 0} Pts</span>
              <span className="mx-0.5 sm:mx-1 text-slate-600">·</span>
              <span>
                <span className="sm:hidden">P{currentCalendarWeek.week}/{calendar.length}</span>
                <span className="hidden sm:inline">
                  Pkn {currentCalendarWeek.week}/{calendar.length} ·{' '}
                  <span className="text-sky-300">
                    {
                      getCareerWeekRealCalendarLabel(
                        currentCalendarWeek.week,
                        careerArchive.currentSeasonYear
                      ).monthYearLabel
                    }
                  </span>
                </span>
              </span>
            </div>
          </div>
        </button>

        {/* Zone 2: Quick Utility & Matchday Action Controls */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            data-testid="header-btn-auto-draw"
            title="Lihat Hasil Undian Liga Champions"
            onClick={() => {
              soundEngine.playUiClick();
              const seasonLbl = formatSeasonLabel(
                careerArchive.currentSeasonYear
              );
              if (
                syncedFixtures.some((f) => f.competition === 'UCL_FINAL')
              ) {
                setAutoDrawModal(
                  buildUclKnockoutDrawNotification(
                    'UCL_FINAL',
                    clubs,
                    syncedFixtures,
                    userClubId,
                    20
                  )
                );
              } else if (
                syncedFixtures.some((f) => f.competition === 'UCL_SF')
              ) {
                setAutoDrawModal(
                  buildUclKnockoutDrawNotification(
                    'UCL_SF',
                    clubs,
                    syncedFixtures,
                    userClubId,
                    18
                  )
                );
              } else if (
                syncedFixtures.some((f) => f.competition === 'UCL_QF')
              ) {
                setAutoDrawModal(
                  buildUclKnockoutDrawNotification(
                    'UCL_QF',
                    clubs,
                    syncedFixtures,
                    userClubId,
                    16
                  )
                );
              } else if (
                syncedFixtures.some((f) => f.competition === 'UCL_R16')
              ) {
                setAutoDrawModal(
                  buildUclKnockoutDrawNotification(
                    'UCL_R16',
                    clubs,
                    syncedFixtures,
                    userClubId,
                    14
                  )
                );
              } else {
                setAutoDrawModal(
                  buildUclGroupDrawNotification(clubs, userClubId, seasonLbl)
                );
              }
            }}
            className="hidden lg:flex h-9 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            <span>🎱</span>
            <span>Undian</span>
          </button>

          <button
            type="button"
            data-testid="header-btn-saveload"
            title="Simpan / Muat Slot Karier (Auto-Save, 3 Slot & JSON)"
            onClick={() => {
              soundEngine.playUiClick();
              setSaveSlots(listCareerSaveSlots());
              setShowSaveLoadModal(true);
            }}
            className="h-7 sm:h-9 px-2 sm:px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>💾</span>
            <span className="hidden sm:inline">Slot Save</span>
          </button>

          <button
            type="button"
            data-testid="btn-manager-inbox"
            onClick={() => {
              soundEngine.playUiClick();
              setLastReadInboxWeek(currentCalendarWeek.week);
              setShowInboxModal(true);
            }}
            className="h-7 sm:h-9 px-2 sm:px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 text-[11px] sm:text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Berita</span>
            {lastReadInboxWeek !== currentCalendarWeek.week && (
              <span className="px-1 sm:px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 font-mono text-[10px] font-bold">
                3
              </span>
            )}
          </button>

          {activeWeekPlayed ? (
            <button
              type="button"
              data-testid="header-btn-next-week"
              onClick={() => {
                soundEngine.playUiClick(1.1);
                handleAdvanceToNextWeek();
              }}
              className="h-7 sm:h-9 px-2 sm:px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[11px] sm:text-xs tracking-wide transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1 shadow-sm shrink-0"
            >
              <span className="sm:hidden">Lanjut →</span>
              <span className="hidden sm:inline">Pekan Berikutnya →</span>
            </button>
          ) : activeTab !== 'PITCH_MATCH' ? (
            <button
              type="button"
              data-testid="header-btn-go-match"
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('PITCH_MATCH');
              }}
              className="h-7 sm:h-9 px-2 sm:px-3.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-semibold text-[11px] sm:text-xs tracking-wide transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1 shrink-0"
            >
              <span>⚽</span>
              <span>{userPlaysThisWeek ? 'Laga' : 'Jadwal'}</span>
            </button>
          ) : null}

          <button
            type="button"
            tabIndex={-1}
            aria-label={
              settings.muted ? 'Nyalakan Suara (M)' : 'Bisukan Suara (M)'
            }
            onClick={(e) => {
              e.currentTarget.blur();
              const next = soundEngine.toggleMute();
              if (!next) soundEngine.unlockAudio();
              handleUpdateSettings({ muted: next });
            }}
            className="hidden sm:flex w-9 h-9 rounded-lg bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] items-center justify-center text-slate-300 cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
              {settings.muted ? (
                <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
              ) : (
                <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Menu Jeda (P)"
            onClick={(e) => {
              e.currentTarget.blur();
              soundEngine.playUiClick();
              setShellState((s) => (s === 'paused' ? 'playing' : 'paused'));
            }}
            className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current">
              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
            </svg>
          </button>
        </div>
      </header>

      {/* ==================== DESKTOP SIDEBAR + MAIN WORKSPACE ==================== */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Pro Manager Desktop Sidebar */}
        <aside
          aria-label="Menu Navigasi Manajer FM"
          className="hidden md:flex md:w-52 shrink-0 bg-[#08101E] border-r border-white/[0.07] flex-col justify-between p-3 overflow-y-auto"
        >
          <div role="tablist" className="space-y-4 w-full">
            {(
              [
                { id: 'CLUB', title: 'Manajemen Tim' },
                { id: 'COMPETITION', title: 'Kompetisi Eropa' },
                { id: 'SYSTEM', title: 'Data & Sistem' },
              ] as const
            ).map((grp) => (
              <div key={grp.id} className="space-y-1">
                <div className="px-2.5 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  {grp.title}
                </div>
                {NAV_ITEMS.filter((item) => item.group === grp.id).map(
                  (item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        data-testid={`nav-tab-${item.id.toLowerCase()}`}
                        aria-selected={isActive}
                        onClick={(e) => {
                          soundEngine.unlockAudio();
                          soundEngine.playUiClick();
                          setActiveTab(item.id);
                          e.currentTarget.blur();
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-all whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                            : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <svg
                            viewBox="0 0 24 24"
                            className="w-4 h-4 fill-current shrink-0"
                          >
                            <path d={item.iconPath} />
                          </svg>
                          <span className="truncate">{item.label}</span>
                        </div>
                        {item.badge && (
                          <span
                            className={`text-[10px] font-mono tabular-nums ${
                              isActive
                                ? 'text-slate-950 font-bold'
                                : 'text-slate-500'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  }
                )}
              </div>
            ))}
          </div>

          {/* Next Matchday Fixture Card + Return to Main Menu in Sidebar Footer */}
          <div className="pt-3 border-t border-white/[0.07] space-y-2">
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-2.5 space-y-1">
              <div className="text-[10px] font-medium text-slate-400 flex items-center justify-between">
                <span>
                  Pekan {currentCalendarWeek.week} ·{' '}
                  <span className="text-sky-300 font-mono">
                    {
                      getCareerWeekRealCalendarLabel(
                        currentCalendarWeek.week,
                        careerArchive.currentSeasonYear
                      ).monthYearLabel
                    }
                  </span>
                </span>
                <span className="font-mono text-emerald-400">
                  {userPlaysThisWeek ? '2D' : 'JEDA'}
                </span>
              </div>
              <div className="text-[9px] font-mono text-amber-300/90 truncate">
                📅{' '}
                {
                  getCareerWeekRealCalendarLabel(
                    currentCalendarWeek.week,
                    careerArchive.currentSeasonYear
                  ).calendarPhaseTag
                }
              </div>
              {userPlaysThisWeek ? (
                <div className="mt-1 flex items-center justify-between gap-1.5 text-xs font-semibold text-white">
                  <span className="flex items-center gap-1 truncate">
                    <ClubBadge club={homeClub} size="xs" />
                    <span>{homeClub.shortName}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">VS</span>
                  <span className="flex items-center gap-1 truncate">
                    <span>{awayClub.shortName}</span>
                    <ClubBadge club={awayClub} size="xs" />
                  </span>
                </div>
              ) : (
                <div className="mt-1 text-[11px] font-medium text-amber-300 truncate">
                  {userClub.shortName} tidak bertanding pekan ini
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="sidebar-back-to-title-btn"
              onClick={() => {
                soundEngine.playUiClick();
                setShellState('title');
              }}
              className="w-full px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 hover:text-white text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5 truncate">
                <span>🏠</span>
                <span className="truncate">Menu Utama</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400">→</span>
            </button>
          </div>
        </aside>

        {/* Active Workspace Viewport */}
        <main className="flex-1 min-w-0 min-h-0 overflow-hidden relative bg-[#060C17] flex flex-col">
          {/* In-Flow Non-Blocking Matchday / Draw Summary Strip (Never overlaps bottom cards or tables) */}
          {weekSummaryBanner &&
            activeTab !== 'PITCH_MATCH' &&
            activeTab !== 'TV_STUDIO' && (
              <div
                data-testid="week-summary-strip"
                className="shrink-0 bg-[#0A1426]/95 border-b border-emerald-500/30 px-3 sm:px-5 py-1.5 text-[11px] sm:text-xs font-mono text-emerald-300 flex items-center justify-between gap-2.5"
              >
                <span className="leading-snug break-words min-w-0 flex-1">
                  {weekSummaryBanner}
                </span>
                <button
                  type="button"
                  aria-label="Tutup ringkasan pekan"
                  onClick={() => setWeekSummaryBanner(null)}
                  className="text-slate-400 hover:text-white px-1.5 py-0.5 rounded bg-white/[0.05] cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
            )}

          <div className="flex-1 min-h-0 relative overflow-hidden">
          {userPlaysThisWeek && featuredFixture && (
            <div
              className={
                activeTab === 'PITCH_MATCH' ? 'w-full h-full' : 'hidden'
              }
            >
              <MatchPitch2D
                fixture={featuredFixture}
                homeClub={homeClub}
                awayClub={awayClub}
                clubs={clubs}
                allFixtures={
                  activeMainPitchCupFixture && activeMainPitchCupTie
                    ? activeMainPitchCupTie.cup.matches.map((m) =>
                        cupMatchToFixture(m, activeMainPitchCupTie.cup)
                      )
                    : syncedFixtures
                }
                userClubId={userClubId}
                settings={settings}
                seasonLabel={activeSeasonLabel}
                isTabActive={activeTab === 'PITCH_MATCH'}
                completedActionLabel={
                  userPlayableCupTie &&
                  (!activeMainPitchCupFixture ||
                    completedCupTieForMainPitch?.match.id !==
                      userPlayableCupTie.match.id)
                    ? `🏆 Lanjut ke ${
                        userPlayableCupTie.match.id.includes('-supercup-')
                          ? userPlayableCupTie.match.roundLabel
                          : `${userPlayableCupTie.cup.name} (${userPlayableCupTie.match.roundLabel})`
                      } →`
                    : 'Pekan Berikutnya →'
                }
                onUpdateUserTactics={handleUpdateUserTactics}
                onCompleteMatchday={(liveOverride) => {
                  if (activeMainPitchCupFixture && activeMainPitchCupTie) {
                    setLastCompletedCupMatchId(activeMainPitchCupTie.match.id);
                    handleCompleteLiveCupMatch(
                      activeMainPitchCupTie.cup.cupId,
                      activeMainPitchCupTie.match.id,
                      liveOverride
                    );
                  } else {
                    handleCompleteMatchday(liveOverride);
                  }
                }}
                onAdvanceToNextWeek={handleAdvanceToNextWeek}
                onOpenTacticsModal={() => setActiveTab('TACTICS')}
              />
            </div>
          )}

          {!userPlaysThisWeek && activeTab === 'PITCH_MATCH' && (
            <div
              data-testid="non-participating-week-card"
              className="w-full h-full overflow-y-auto p-3 sm:p-6 flex flex-col items-center justify-start sm:justify-center"
            >
              <div className="w-full max-w-2xl bg-[#0A1324] border border-amber-400/30 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 my-auto">
                <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <ClubBadge club={userClub} size="md" />
                    <div className="min-w-0">
                      <div className="text-[10px] sm:text-[11px] font-mono font-bold text-amber-400 uppercase tracking-wider truncate">
                        PEKAN {currentCalendarWeek.week}/{calendar.length} ·{' '}
                        {currentCalendarWeek.label}
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight truncate">
                        {userClub.name} Tidak Bermain di Kompetisi Ini
                      </h2>
                    </div>
                  </div>
                  <LeagueLogo
                    competitionId={
                      currentCalendarWeek.competitionType !== 'LEAGUE'
                        ? 'UCL'
                        : userClub.leagueId
                    }
                    size="sm"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-[#060C17] border border-white/[0.07] space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  <p>
                    <strong className="text-white">{userClub.name}</strong> tidak
                    terjadwal tampil pada{' '}
                    <span className="text-amber-300 font-semibold">
                      {currentCalendarWeek.label}
                    </span>
                    . Skuad menjalani sesi pemulihan kebugaran sambil menunggu
                    pekan berikutnya.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                      ✓ Pemulihan Fisik Skuad (+10% Stamina)
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-slate-300">
                      {activeWeekFixtures.length} Laga Kompetisi Lain Pekan Ini
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  {!activeWeekPlayed ? (
                    <button
                      type="button"
                      data-testid="btn-sim-non-participating-week"
                      onClick={() => {
                        soundEngine.playWhistle(true);
                        handleCompleteMatchday();
                      }}
                      className="flex-1 py-3 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 font-display text-base sm:text-lg font-bold tracking-wide cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span>⏭️ Lanjutkan Pekan Kompetisi Ini →</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="btn-advance-after-rest-week"
                      onClick={() => {
                        soundEngine.playUiClick(1.1);
                        handleAdvanceToNextWeek();
                      }}
                      className="flex-1 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-base sm:text-lg font-bold tracking-wide cursor-pointer text-center"
                    >
                      Lanjut ke Pekan Berikutnya →
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="btn-open-transfer-hub"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActiveTab('TRANSFER_HUB');
                    }}
                    className="py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer text-center"
                  >
                    💼 Bursa &amp; Latihan Tim
                  </button>
                </div>

                {activeWeekFixtures.length > 0 && (
                  <div className="pt-2 border-t border-white/[0.07] space-y-2">
                    <div className="text-[11px] font-mono text-slate-400 uppercase">
                      {activeWeekPlayed
                        ? `Hasil Pertandingan ${currentCalendarWeek.label}`
                        : `Jadwal Pertandingan ${currentCalendarWeek.label}`}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                      {activeWeekFixtures.map((fx) => {
                        const h = clubs.find((c) => c.id === fx.homeClubId);
                        const a = clubs.find((c) => c.id === fx.awayClubId);
                        return (
                          <div
                            key={fx.id}
                            className="px-2.5 py-1.5 rounded-lg bg-[#060C17] border border-white/[0.06] flex items-center justify-between text-[11px] gap-2"
                          >
                            <span className="text-slate-200 truncate">
                              {h?.shortName} vs {a?.shortName}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`font-mono font-bold ${
                                  fx.played ? 'text-emerald-400' : 'text-slate-500'
                                }`}
                              >
                                {fx.played
                                  ? `${fx.homeGoals} - ${fx.awayGoals}`
                                  : 'Belum'}
                              </span>
                              {fx.played && (
                                <button
                                  type="button"
                                  data-testid={`btn-week-replay-${fx.id}`}
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    setAppReplayFixtureId(fx.id);
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[10px] font-bold text-emerald-300 cursor-pointer"
                                >
                                  🎬 Replay 2D
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'TACTICS' && (
            <TacticsBoardView
              club={userClub}
              onUpdateTactics={handleUpdateUserTactics}
              onSwapPlayers={handleSwapPlayers}
              onDropPlayerToSlot={handleDropPlayerToSlot}
              onAutoFillLineup={handleAutoFillLineup}
            />
          )}

          {activeTab === 'SQUAD' && (
            <SquadAbilitiesView
              clubs={clubs}
              userClubId={userClubId}
              fixtures={syncedFixtures}
              enableOptional3D={Boolean(settings.enableOptional3D)}
            />
          )}

          {activeTab === 'TRANSFER_HUB' && (
            <TransferAndTrainingView
              clubs={clubs}
              userClubId={userClubId}
              currentWeek={currentCalendarWeek.week}
              seasonLabel={activeSeasonLabel}
              transferLog={transferLog}
              shortlistPlayerIds={shortlistPlayerIds}
              lastTrainedWeek={lastTrainedWeek}
              onApplyTransferSuccess={handleApplyTransferSuccess}
              onToggleShortlist={handleToggleShortlist}
              onApplyTrainingResult={handleApplyTrainingResult}
              onOpenTacticsTab={() => setActiveTab('TACTICS')}
            />
          )}

          <div
            className={
              activeTab === 'DOMESTIC_CUPS' ? 'w-full h-full' : 'hidden'
            }
          >
            <DomesticCupView
              cups={domesticCups}
              clubs={clubs}
              userClubId={userClubId}
              currentSeasonWeek={currentCalendarWeek.week}
              enableOptional3D={Boolean(settings.enableOptional3D)}
            />
          </div>

          {(activeTab === 'LEAGUES' ||
            activeTab === 'CHAMPIONS_LEAGUE' ||
            activeTab === 'STATS') && (
            <CompetitionsView
              mode={activeTab}
              clubs={clubs}
              fixtures={syncedFixtures}
              userClubId={userClubId}
              seasonLabel={activeSeasonLabel}
              initialLeagueId={quickLeagueId}
              enableOptional3D={Boolean(settings.enableOptional3D)}
              onSimulateNextWeek={handleAdvanceToNextWeek}
              canSimulateMore={canSimulateMore}
              onApplyUclGroupDraw={handleApplyUclGroupDraw}
              onApplyUclKnockoutDraw={handleApplyUclKnockoutDraw}
            />
          )}

          {activeTab === 'HALL_OF_FAME' && (
            <AllTimeRecordsAndBallonDorView
              clubs={clubs}
              fixtures={syncedFixtures}
              archive={careerArchive}
              userClubId={userClubId}
              enableOptional3D={Boolean(settings.enableOptional3D)}
            />
          )}

          {activeTab === 'CREATE_PLAYER' && (
            <CreateCustomPlayerView
              enableOptional3D={Boolean(settings.enableOptional3D)}
              clubs={clubs}
              userClubId={userClubId}
              customPlayers={customPlayers}
              onSaveCustomPlayer={handleSaveCustomPlayer}
              onDeleteCustomPlayer={handleDeleteCustomPlayer}
              onGoToSquad={() => setActiveTab('SQUAD')}
            />
          )}

          {activeTab === 'SETTINGS' && (
            <SettingsView
              settings={settings}
              clubs={clubs}
              userClubId={userClubId}
              saveSlots={saveSlots}
              currentClubSummary={currentClubSummary}
              onUpdateSettings={handleUpdateSettings}
              onChangeUserClub={(clubId) => setUserClubId(clubId)}
              onSaveToStorage={handleSaveToStorage}
              onSaveToSlot={(slotId, label) =>
                handleSaveCareerToSlot(slotId, label)
              }
              onLoadPayload={handleLoadCareerPayload}
              onDeleteSlot={handleDeleteCareerSlot}
              onImportPayloadToSlot={handleImportPayloadToSlot}
              onResetSeason={handleResetCareer}
              onOpenFmClubBrowser={() => {
                setClubBrowserLeague(userClub.leagueId);
                setShowClubBrowserModal(true);
              }}
            />
          )}

          {activeTab === 'TV_STUDIO' && (
            <Suspense
              fallback={
                <div className="w-full h-full bg-[#050A14] flex items-center justify-center text-xs font-mono text-sky-300">
                  {settings.enableOptional3D
                    ? 'Menyiapkan Studio TV Olahraga 3D...'
                    : 'Menyiapkan Studio TV Olahraga...'}
                </div>
              }
            >
              <SportsTvStudio3D
                clubs={clubs}
                fixtures={syncedFixtures}
                calendar={calendar}
                currentWeekIdx={currentWeekIdx}
                userClubId={userClubId}
                seasonLabel={activeSeasonLabel}
                settings={settings}
                transferLog={transferLog}
                previousEpisodeSummary={tvEpisodeMemory}
                onUpdateEpisodeSummary={setTvEpisodeMemory}
                onBackToPitch={() => setActiveTab('PITCH_MATCH')}
              />
            </Suspense>
          )}
          </div>
        </main>
      </div>

      {/* ==================== MOBILE MORE SHEET (STATS / EDITOR / SETTINGS / WORLD CUP / DRAW) ==================== */}
      {showMobileMoreSheet && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] flex flex-col justify-end pb-14"
          onClick={() => setShowMobileMoreSheet(false)}
        >
          <div
            data-testid="mobile-more-sheet"
            className="mx-2 mb-2 rounded-2xl bg-[#0A1324] border border-white/12 p-3 shadow-2xl space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-1 border-b border-white/[0.07]">
              <span className="text-[11px] font-mono font-bold text-slate-300 uppercase tracking-wider">
                Menu Lainnya · Musim {activeSeasonLabel}
              </span>
              <button
                type="button"
                onClick={() => setShowMobileMoreSheet(false)}
                className="text-xs text-slate-400 hover:text-white px-2 py-0.5 rounded bg-white/[0.05] cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="mobile-more-transfer-hub"
                onClick={() => {
                  soundEngine.playUiClick();
                  setActiveTab('TRANSFER_HUB');
                  setShowMobileMoreSheet(false);
                }}
                className={`col-span-2 p-2.5 rounded-xl border text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer ${
                  activeTab === 'TRANSFER_HUB'
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#060C17] border-white/[0.08] text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span>💼</span>
                  <span>Bursa Transfer &amp; Latihan Tim</span>
                </span>
                <span className="font-mono text-[11px] text-emerald-400">
                  €{Math.round(userClub.budgetMillion)}M
                </span>
              </button>

              <button
                type="button"
                data-testid="mobile-more-tv-studio"
                onClick={() => {
                  soundEngine.unlockAudio();
                  soundEngine.playUiClick();
                  setActiveTab('TV_STUDIO');
                  setShowMobileMoreSheet(false);
                }}
                className={`p-2.5 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                  activeTab === 'TV_STUDIO'
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                    : 'bg-[#060C17] border-white/[0.08] text-slate-200'
                }`}
              >
                <span>📺</span>
                <span>{settings.enableOptional3D ? 'Studio TV 3D' : 'Studio TV'}</span>
              </button>

              <button
                type="button"
                data-testid="mobile-more-stats"
                onClick={() => {
                  soundEngine.playUiClick();
                  setActiveTab('STATS');
                  setShowMobileMoreSheet(false);
                }}
                className={`p-2.5 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                  activeTab === 'STATS'
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#060C17] border-white/[0.08] text-slate-200'
                }`}
              >
                <span>📊</span>
                <span>Pusat Statistik</span>
              </button>

              <button
                type="button"
                data-testid="mobile-more-inbox"
                onClick={() => {
                  soundEngine.playUiClick();
                  setShowMobileMoreSheet(false);
                  setLastReadInboxWeek(currentCalendarWeek.week);
                  setShowInboxModal(true);
                }}
                className="p-2.5 rounded-xl border bg-[#060C17] border-white/[0.08] text-slate-200 text-left text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <span>📰</span>
                <span>Koran &amp; Berita</span>
              </button>

              <button
                type="button"
                data-testid="mobile-more-saveload"
                onClick={() => {
                  soundEngine.playUiClick();
                  setShowMobileMoreSheet(false);
                  setSaveSlots(listCareerSaveSlots());
                  setShowSaveLoadModal(true);
                }}
                className="p-2.5 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer bg-sky-500/10 border-sky-400/35 text-sky-300"
              >
                <span>💾</span>
                <span>Simpan / Muat Slot</span>
              </button>

              <button
                type="button"
                data-testid="mobile-more-settings"
                onClick={() => {
                  soundEngine.playUiClick();
                  setActiveTab('SETTINGS');
                  setShowMobileMoreSheet(false);
                }}
                className={`p-2.5 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                  activeTab === 'SETTINGS'
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#060C17] border-white/[0.08] text-slate-200'
                }`}
              >
                <span>⚙️</span>
                <span>Pengaturan</span>
              </button>

              <button
                type="button"
                data-testid="mobile-more-draw"
                onClick={() => {
                  soundEngine.playUiClick();
                  setShowMobileMoreSheet(false);
                  if (syncedFixtures.some((f) => f.competition === 'UCL_FINAL')) {
                    setAutoDrawModal(
                      buildUclKnockoutDrawNotification(
                        'UCL_FINAL',
                        clubs,
                        syncedFixtures,
                        userClubId,
                        20
                      )
                    );
                  } else if (
                    syncedFixtures.some((f) => f.competition === 'UCL_SF')
                  ) {
                    setAutoDrawModal(
                      buildUclKnockoutDrawNotification(
                        'UCL_SF',
                        clubs,
                        syncedFixtures,
                        userClubId,
                        18
                      )
                    );
                  } else if (
                    syncedFixtures.some((f) => f.competition === 'UCL_QF')
                  ) {
                    setAutoDrawModal(
                      buildUclKnockoutDrawNotification(
                        'UCL_QF',
                        clubs,
                        syncedFixtures,
                        userClubId,
                        16
                      )
                    );
                  } else if (
                    syncedFixtures.some((f) => f.competition === 'UCL_R16')
                  ) {
                    setAutoDrawModal(
                      buildUclKnockoutDrawNotification(
                        'UCL_R16',
                        clubs,
                        syncedFixtures,
                        userClubId,
                        14
                      )
                    );
                  } else {
                    setAutoDrawModal(
                      buildUclGroupDrawNotification(
                        clubs,
                        userClubId,
                        activeSeasonLabel
                      )
                    );
                  }
                }}
                className="p-2.5 rounded-xl border bg-[#060C17] border-white/[0.08] text-slate-200 text-left text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <span>🎱</span>
                <span>Undian UCL</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="mobile-more-back-to-title"
              onClick={() => {
                soundEngine.playUiClick();
                setShowMobileMoreSheet(false);
                setShellState('title');
              }}
              className="w-full p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 hover:text-white font-semibold text-xs flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <span>🏠</span>
                <span>Kembali ke Menu Utama</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400">→</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== MOBILE BOTTOM NAVIGATION DOCK (7 TABS + MENU LAINNYA) ==================== */}
      <nav
        aria-label="Navigasi Bawah Mobile FM"
        className="md:hidden h-14 shrink-0 bg-[#08101E]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-8 px-0.5 z-30"
      >
        {MOBILE_BOTTOM_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`mobile-nav-${tab.id.toLowerCase()}`}
              onClick={() => {
                soundEngine.playUiClick();
                setShowMobileMoreSheet(false);
                setActiveTab(tab.id);
              }}
              className={`relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                isActive
                  ? 'text-emerald-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 inset-x-1.5 h-0.5 rounded-full bg-emerald-400" />
              )}
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                <path d={tab.iconPath} />
              </svg>
              <span className="text-[9px] leading-none whitespace-nowrap">
                {tab.id === 'PITCH_MATCH'
                  ? 'Laga'
                  : tab.id === 'TACTICS'
                  ? 'Taktik'
                  : tab.id === 'SQUAD'
                  ? 'Skuad'
                  : tab.id === 'LEAGUES'
                  ? 'Liga'
                  : tab.id === 'DOMESTIC_CUPS'
                  ? 'Piala'
                  : tab.id === 'CHAMPIONS_LEAGUE'
                  ? 'UCL'
                  : 'Rekor'}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          data-testid="mobile-nav-more"
          aria-expanded={showMobileMoreSheet}
          onClick={() => {
            soundEngine.playUiClick();
            setShowMobileMoreSheet((v) => !v);
          }}
          className={`relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
            showMobileMoreSheet ||
            activeTab === 'TRANSFER_HUB' ||
            activeTab === 'TV_STUDIO' ||
            activeTab === 'STATS' ||
            activeTab === 'CREATE_PLAYER' ||
            activeTab === 'SETTINGS'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {(activeTab === 'TRANSFER_HUB' ||
            activeTab === 'TV_STUDIO' ||
            activeTab === 'STATS' ||
            activeTab === 'CREATE_PLAYER' ||
            activeTab === 'SETTINGS') && (
            <span className="absolute top-0 inset-x-1.5 h-0.5 rounded-full bg-emerald-400" />
          )}
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
            <path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z" />
          </svg>
          <span className="text-[9px] leading-none whitespace-nowrap">Menu</span>
        </button>
      </nav>

      {/* ==================== 3 KORAN BERITA MANAJER MODAL ==================== */}
      {showInboxModal && (
        <NewsCenterModal
          clubs={clubs}
          fixtures={syncedFixtures}
          userClub={userClub}
          homeClub={homeClub}
          awayClub={awayClub}
          featuredFixture={userActiveMatch || featuredFixture}
          userPlaysThisWeek={userPlaysThisWeek}
          userRank={userRank}
          userStandingRow={userStandingRow}
          currentCalendarWeek={currentCalendarWeek}
          calendar={calendar}
          totalWeeks={calendar.length}
          currentTopScorer={currentTopScorer}
          seasonLabel={activeSeasonLabel}
          domesticCups={domesticCups}
          careerArchive={careerArchive}
          transferLog={transferLog}
          onClose={() => setShowInboxModal(false)}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      )}

      {/* ==================== 3. PAUSE MODAL ==================== */}
      {shellState === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-modal-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-[#0A1324] border border-white/10 rounded-2xl p-6 shadow-2xl">
            <div className="text-xs font-medium text-emerald-400">
              Menu Jeda Manajer · Musim {activeSeasonLabel}
            </div>
            <h2
              id="pause-modal-title"
              className="font-display text-3xl font-bold text-white mt-0.5"
            >
              {userClub.name}
            </h2>

            <div className="grid grid-cols-3 divide-x divide-white/[0.08] my-5 py-3 border-y border-white/[0.08] font-mono text-center tabular-nums">
              <div>
                <div className="text-[10px] text-slate-400">POSISI</div>
                <div className="text-xl font-bold text-emerald-400 mt-0.5">
                  #{userRank}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">POIN</div>
                <div className="text-xl font-bold text-white mt-0.5">
                  {userStandingRow?.points || 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">PEKAN</div>
                <div className="text-xl font-bold text-amber-400 mt-0.5">
                  {currentCalendarWeek.week}/{calendar.length}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setShellState('playing');
                }}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                Lanjutkan Permainan
              </button>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setActiveTab('STATS');
                    setShellState('playing');
                  }}
                  className="py-2.5 px-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 font-medium text-xs transition-colors cursor-pointer truncate"
                >
                  Pusat Statistik
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setActiveTab('TRANSFER_HUB');
                    setShellState('playing');
                  }}
                  className="py-2.5 px-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 font-medium text-xs transition-colors cursor-pointer truncate"
                >
                  Bursa Transfer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setActiveTab('SETTINGS');
                    setShellState('playing');
                  }}
                  className="py-2.5 px-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 font-medium text-xs transition-colors cursor-pointer truncate"
                >
                  Pengaturan
                </button>
              </div>

              <button
                type="button"
                data-testid="pause-open-saveload-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSaveSlots(listCareerSaveSlots());
                  setShowSaveLoadModal(true);
                }}
                className="w-full py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 font-bold text-xs transition-colors cursor-pointer"
              >
                💾 Simpan / Muat Slot Karier
              </button>

              {confirmPauseReset ? (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 space-y-2">
                  <div className="text-[11px] text-rose-200 font-medium text-center">
                    Reset seluruh karier kembali ke Pekan 1 Musim 2014/15?
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="confirm-pause-reset-btn"
                      onClick={() => {
                        setConfirmPauseReset(false);
                        handleResetCareer();
                      }}
                      className="min-h-[40px] py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs cursor-pointer"
                    >
                      Ya, Reset Karier
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmPauseReset(false)}
                      className="min-h-[40px] py-2 rounded-xl bg-white/[0.08] text-slate-200 font-semibold text-xs cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="pause-reset-career-btn"
                  onClick={() => {
                    soundEngine.playUiClick(0.95);
                    setConfirmPauseReset(true);
                  }}
                  className="w-full py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 font-medium text-xs transition-colors cursor-pointer"
                >
                  Reset Karier (2014/15)
                </button>
              )}
              <button
                type="button"
                data-testid="pause-back-to-title-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  setConfirmPauseReset(false);
                  setShellState('title');
                }}
                className="w-full py-2.5 rounded-xl bg-transparent hover:bg-white/[0.04] text-slate-400 hover:text-white font-medium text-xs transition-colors cursor-pointer"
              >
                Kembali ke Menu Utama
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 4. AUTOMATIC DRAW NOTIFICATION MODAL ==================== */}
      {autoDrawModal && (
        <AutoDrawNotificationModal
          notification={autoDrawModal}
          onClose={() => setAutoDrawModal(null)}
          onOpenUclTab={() => setActiveTab('CHAMPIONS_LEAGUE')}
        />
      )}

      {/* ==================== 5. SEASON END BALLON D'OR GALA & SUMMARY MODAL ==================== */}
      {shellState === 'gameover' && (
        <SeasonEndBallonDorModal
          clubs={clubs}
          fixtures={syncedFixtures}
          userClub={userClub}
          userRank={userRank}
          userPoints={userStandingRow?.points || 0}
          userGf={userStandingRow?.gf || 0}
          userGa={userStandingRow?.ga || 0}
          seasonLabel={formatSeasonLabel(careerArchive.currentSeasonYear)}
          seasonYear={careerArchive.currentSeasonYear}
          domesticCups={domesticCups}
          onStartNextSeason={handleStartNextSeason}
          onInspectRecords={() => {
            setShellState('playing');
            setActiveTab('HALL_OF_FAME');
          }}
          onResetFreshCareer={handleResetCareer}
          onPlaySummerTournament={(tournamentType) => {
            handleSelectIntlTournament(tournamentType);
            setShellState('world_cup');
          }}
        />
      )}
      {(() => {
        if (!appReplayFixtureId) return null;
        const targetFix = syncedFixtures.find(
          (f) => f.id === appReplayFixtureId && f.played
        );
        if (!targetFix) return null;
        const hc = clubs.find((c) => c.id === targetFix.homeClubId);
        const ac = clubs.find((c) => c.id === targetFix.awayClubId);
        if (!hc || !ac) return null;
        return (
          <MatchReplayModal
            fixture={targetFix}
            homeClub={hc}
            awayClub={ac}
            enableOptional3D={Boolean(settings.enableOptional3D)}
            onClose={() => setAppReplayFixtureId(null)}
          />
        );
      })()}
      {fmClubPickerModalNode}
      {saveLoadModalNode}
      {globalTeamProfileModalNode}
    </div>
  );
}
